import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import './styles/app.css'
import { Library } from './ui/library'
import { Player, type SongSource } from './ui/player'
import { BUILTIN } from './songs'
import { songs, settings, update } from './app/store'
import { importBytes, importShared, ImportError } from './app/importer'
import { initNative } from './app/native'
import { openSettings, openPaste } from './ui/settings'
import { closeSheet, toast } from './ui/sheet'
import { runTour, LIBRARY_TOUR, PLAYER_TOUR } from './ui/tutorial'
import { h } from './ui/dom'

const root = document.getElementById('app')!
let player: Player | null = null

const fileInput = h('input', {
  type: 'file',
  hidden: true,
  accept: '.gp,.gp3,.gp4,.gp5,.gpx,.gp7,.mid,.midi,.musicxml,.xml,.mxl,.txt,.tab,application/octet-stream,audio/midi,audio/x-midi',
}) as HTMLInputElement
document.body.append(fileInput)

const library = new Library({
  open: (id) => openSong(id),
  openFile: () => fileInput.click(),
  paste: () => openPaste((s) => (library.refresh(), openSong('user:' + s.id))),
  settings: () => openSettings({ replayTutorial: () => runTour(LIBRARY_TOUR, () => {}) }),
})
root.append(library.el)

fileInput.addEventListener('change', async () => {
  const f = fileInput.files?.[0]
  fileInput.value = ''
  if (!f) return
  try {
    const s = await importBytes(new Uint8Array(await f.arrayBuffer()), f.name)
    toast(`Added "${s.title}"`)
    library.refresh()
    library.setTab('mine')
    openSong('user:' + s.id)
  } catch (e) {
    toast(e instanceof ImportError ? e.message : 'That file could not be opened.', 5000)
  }
})

async function resolve(id: string): Promise<SongSource | null> {
  if (id.startsWith('builtin:')) {
    const b = BUILTIN.find((s) => 'builtin:' + s.id === id)
    return b ? { id, title: b.title, artist: b.artist, tex: b.tex } : null
  }
  const s = await songs.get(id.slice(5))
  if (!s) return null
  return typeof s.data === 'string' ? { id, title: s.title, artist: s.artist, tex: s.data } : { id, title: s.title, artist: s.artist, bytes: s.data }
}

async function openSong(id: string, push = true) {
  const src = await resolve(id)
  if (!src) return toast('That song is no longer on this device.')
  player?.destroy()
  player = new Player(src, () => history.back())
  library.el.hidden = true
  root.append(player.el)
  if (push) history.pushState({ song: id }, '', '#' + encodeURIComponent(id))
  if (!settings.playerTourDone) {
    setTimeout(() => runTour(PLAYER_TOUR, () => update({ playerTourDone: true })), 600)
  }
}

function closePlayer() {
  player?.destroy()
  player = null
  library.el.hidden = false
  library.refresh()
}

addEventListener('popstate', () => {
  if (player && !history.state?.song) closePlayer()
})

/** Android back button: close what's on top, one layer at a time. */
function back(): boolean {
  if (closeSheet()) return true
  if (player?.back()) return true
  if (player) {
    history.back()
    return true
  }
  return false
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') back()
  if (e.key === ' ' && player && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    player.toggle()
  }
})

initNative(async (items) => {
  try {
    const added = await importShared(items)
    if (!added.length) return
    toast(added.length === 1 ? `Added "${added[0].title}"` : `Added ${added.length} tabs`)
    library.refresh()
    openSong('user:' + added[0].id)
  } catch (e) {
    toast(e instanceof ImportError ? e.message : 'That could not be opened in Shredline.', 5000)
  }
}, back)

// Deep link to a song (also restores the player after a reload).
const hash = decodeURIComponent(location.hash.slice(1))
if (hash.startsWith('builtin:') || hash.startsWith('user:')) {
  history.replaceState(null, '', location.pathname + location.search)
  openSong(hash)
} else if (!settings.tutorialDone) {
  setTimeout(() => runTour(LIBRARY_TOUR, () => update({ tutorialDone: true })), 400)
}
