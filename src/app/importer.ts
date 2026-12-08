// Turns whatever the user brings (a file, pasted text, a shared link) into a stored song.
import { parseTextTab, TabParseError } from '../core/texttab'
import { parseMidi, MidiParseError } from '../core/midi'
import { Engine } from './engine'
import { songs, type StoredSong } from './store'
import { fetchShared, type SharedItem } from './native'

export class ImportError extends Error {}

const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const stripExt = (n: string) => n.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim()

function isMidi(b: Uint8Array) {
  return b[0] === 0x4d && b[1] === 0x54 && b[2] === 0x68 && b[3] === 0x64 // "MThd"
}

/** A Guitar Pro / MusicXML / MIDI file. Validates by parsing before saving. */
export async function importBytes(bytes: Uint8Array, fileName: string, meta: { title?: string; artist?: string; source?: string } = {}): Promise<StoredSong> {
  if (!bytes.length) throw new ImportError('That file is empty.')
  if (bytes.length > 20 * 1024 * 1024) throw new ImportError('That file is over 20 MB, which is too big for a tab.')
  let song: StoredSong
  if (isMidi(bytes) || /\.midi?$/i.test(fileName)) {
    try {
      const m = parseMidi(bytes, stripExt(fileName))
      Engine.parse({ tex: m.tex })
      song = { id: id(), title: m.title === 'MIDI file' ? stripExt(fileName) : m.title, artist: '', kind: 'midi', data: m.tex, addedAt: Date.now() }
    } catch (e) {
      throw new ImportError(e instanceof MidiParseError ? e.message : 'This MIDI file could not be read.')
    }
  } else {
    // Text files can hold ASCII tabs.
    const head = new TextDecoder().decode(bytes.subarray(0, 4000))
    if (/\.(txt|tab)$/i.test(fileName) || (/[eEbBgGdDaA]\|?-{3,}/.test(head) && !/[\x00-\x08]/.test(head))) {
      return importText(new TextDecoder().decode(bytes), stripExt(fileName))
    }
    try {
      const score = Engine.parse({ bytes })
      song = {
        id: id(),
        title: meta.title || score.title || stripExt(fileName) || 'Untitled tab',
        artist: meta.artist || score.artist || '',
        kind: 'gp',
        data: bytes,
        source: meta.source,
        addedAt: Date.now(),
      }
    } catch {
      throw new ImportError('Shredline reads Guitar Pro (.gp, .gpx, .gp3 to .gp5), MusicXML and MIDI files. This one could not be opened.')
    }
  }
  await songs.put(song)
  return song
}

export async function importText(text: string, title: string, tempo = 100): Promise<StoredSong> {
  try {
    const r = parseTextTab(text, { title, tempo })
    Engine.parse({ tex: r.tex })
    const song: StoredSong = { id: id(), title: title || 'Pasted tab', artist: '', kind: 'text', data: r.tex, addedAt: Date.now() }
    await songs.put(song)
    return song
  } catch (e) {
    if (e instanceof TabParseError) throw new ImportError(e.message)
    throw new ImportError('The tab could not be read. Check that each string is on its own line, like e|--0--3--|.')
  }
}

function decodeEntities(s: string) {
  const t = document.createElement('textarea')
  t.innerHTML = s
  return t.value
}

/** Pulls tab-looking text out of a web page: <pre> blocks and [tab] sections. */
export function tabsInHtml(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)) out.push(decodeEntities(m[1].replace(/<[^>]+>/g, '')))
  const unescaped = decodeEntities(html).replace(/\\r\\n|\\n/g, '\n').replace(/\\"/g, '"')
  for (const m of unescaped.matchAll(/\[tab\]([\s\S]*?)\[\/tab\]/gi)) out.push(m[1].replace(/\[\/?ch\]/g, ''))
  return out
}

async function importUrl(url: string, nameHint?: string): Promise<StoredSong> {
  let got
  try {
    got = await fetchShared(url)
  } catch {
    throw new ImportError('Could not open that link. Copy the tab text and use Paste a tab instead.')
  }
  const name = nameHint || decodeURIComponent(url.split('/').pop()?.split('?')[0] ?? '') || 'Shared tab'
  if (!/html|text\/plain/.test(got.type) && !/\.html?$/i.test(name)) return importBytes(got.bytes, name)
  const text = new TextDecoder().decode(got.bytes)
  const title = (text.match(/<title>([^<]*)<\/title>/i)?.[1] ?? stripExt(name)).replace(/\s*[|·-].*$/, '').trim() || 'Shared tab'
  const blocks = /html/.test(got.type) ? tabsInHtml(text) : [text]
  let best: { text: string; bars: number } | null = null
  for (const b of blocks) {
    try {
      const r = parseTextTab(b, { title })
      if (!best || r.bars > best.bars) best = { text: b, bars: r.bars }
    } catch {
      /* not a tab */
    }
  }
  if (!best) throw new ImportError('No tab found on that page. Copy the tab text and use Paste a tab instead.')
  return importText(best.text, decodeEntities(title))
}

/** Items shared into the app from Android. */
export async function importShared(items: SharedItem[]): Promise<StoredSong[]> {
  const done: StoredSong[] = []
  for (const it of items) {
    if (it.base64) {
      const bin = atob(it.base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      done.push(await importBytes(bytes, it.name ?? 'Shared file'))
    } else if (it.text) {
      const url = it.text.match(/https?:\/\/\S+/)?.[0]
      if (url && it.text.trim().length < url.length + 120) done.push(await importUrl(url))
      else done.push(await importText(it.text, it.name ?? 'Shared tab'))
    }
  }
  return done
}
