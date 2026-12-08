// Song search: finds Guitar Pro tabs on gprotab.net and downloads the one you pick.
// Only runs when you search or tap, like a browser would. In the APK, Capacitor's native HTTP
// fetches the pages; a plain browser blocks this (no CORS), so the web demo explains that.
import { isNative } from './native'

const BASE = 'https://gprotab.net'

export interface TabHit {
  title: string
  artist: string
  version: number // 1 for the first upload, 2.. for alternatives
  path: string // /en/tabs/artist/song
}

export class SearchError extends Error {}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()

const cap = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase())

/** Parses a gprotab.net search page. Exported for tests. */
export function parseResults(html: string): TabHit[] {
  const out: TabHit[] = []
  const seen = new Set<string>()
  const row = /class="tab-band">([^<]*)<\/a>\s*<a href="(\/en\/tabs\/[^"/]+\/[^"/]+)" class="tab-name">([^<]*)<\/a>/g
  for (const m of html.matchAll(row)) {
    const path = m[2]
    if (seen.has(path)) continue
    seen.add(path)
    const raw = decode(m[3])
    const v = raw.match(/^(.*?)\s+(\d{1,3})$/)
    out.push({ artist: cap(decode(m[1])), title: cap(v ? v[1] : raw), version: v ? Number(v[2]) : 1, path })
  }
  return out
}

/** Best matches first: artist words in the query, then the original upload before alternatives. */
export function rank(hits: TabHit[], query: string): TabHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const score = (h: TabHit) => {
    const a = h.artist.toLowerCase()
    const t = h.title.toLowerCase()
    let s = 0
    for (const w of words) {
      if (a.includes(w)) s += 2
      if (t.includes(w)) s += 3
    }
    if (a === 'unknown' || a.startsWith('unknown')) s -= 3
    return s - h.version * 0.01
  }
  return hits.map((h) => ({ h, s: score(h) })).sort((x, y) => y.s - x.s).map((x) => x.h)
}

export function canSearch() {
  return isNative
}

export async function searchTabs(query: string): Promise<TabHit[]> {
  const q = query.trim()
  if (q.length < 2) throw new SearchError('Type at least two letters.')
  let html: string
  try {
    const res = await fetch(`${BASE}/en/search?q=${encodeURIComponent(q)}`)
    if (!res.ok) throw new Error(String(res.status))
    html = await res.text()
  } catch {
    throw new SearchError(canSearch() ? 'Could not reach the tab library. Check your connection and try again.' : 'Song search works in the Android app. In the browser, open a Guitar Pro file instead.')
  }
  return rank(parseResults(html), q)
}

export async function downloadTab(hit: TabHit): Promise<{ bytes: Uint8Array; name: string }> {
  let res: Response
  try {
    res = await fetch(`${BASE}${hit.path}?download`)
  } catch {
    throw new SearchError('Could not download that tab. Check your connection and try again.')
  }
  if (!res.ok) throw new SearchError('That tab is not available right now. Try another version.')
  const bytes = new Uint8Array(await res.arrayBuffer())
  const disp = res.headers.get('content-disposition') ?? ''
  const name = disp.match(/filename="?([^";]+)"?/)?.[1] ?? `${hit.artist} - ${hit.title}.gp5`
  return { bytes, name }
}
