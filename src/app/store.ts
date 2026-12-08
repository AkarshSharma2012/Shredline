// Settings in localStorage, imported songs in IndexedDB. Nothing leaves the device.
import { DEFAULT_LOOK, type Look } from '../stage/looks'
import type { LabelMode } from '../stage/notes'
import type { CameraMode } from '../stage/stage'

export interface Settings {
  look: Look
  labels: LabelMode
  lowEBottom: boolean
  lefty: boolean
  camera: CameraMode
  quality: 'high' | 'low'
  haptics: boolean
  watermark: boolean
  latencyMs: number
  showTab: boolean
  tutorialDone: boolean
  playerTourDone: boolean
  favourites: string[]
  progress: Record<string, { best?: number; speed?: number; lastPlayed?: number; part?: number }>
}

const KEY = 'shredline.settings.v1'

export const DEFAULTS: Settings = {
  look: DEFAULT_LOOK,
  labels: 'fret',
  lowEBottom: true,
  lefty: false,
  camera: 'follow',
  quality: 'high',
  haptics: true,
  watermark: true,
  latencyMs: 90,
  showTab: true,
  tutorialDone: false,
  playerTourDone: false,
  favourites: [],
  progress: {},
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return structuredClone(DEFAULTS)
    const s = JSON.parse(raw)
    return {
      ...structuredClone(DEFAULTS),
      ...s,
      look: { ...DEFAULT_LOOK, ...s.look, effects: { ...DEFAULT_LOOK.effects, ...(s.look?.effects ?? {}) } },
    }
  } catch {
    return structuredClone(DEFAULTS)
  }
}

type Listener = (s: Settings) => void
const listeners = new Set<Listener>()
export const settings: Settings = load()

export function update(patch: Partial<Settings> | ((s: Settings) => void)) {
  if (typeof patch === 'function') patch(settings)
  else Object.assign(settings, patch)
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    /* storage full or private mode: settings stay for this session */
  }
  for (const l of listeners) l(settings)
}

export function subscribe(l: Listener) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function isFavourite(id: string) {
  return settings.favourites.includes(id)
}

export function toggleFavourite(id: string) {
  update((s) => {
    s.favourites = s.favourites.includes(id) ? s.favourites.filter((f) => f !== id) : [...s.favourites, id]
  })
  return isFavourite(id)
}

export function recordProgress(id: string, p: Partial<Settings['progress'][string]>) {
  update((s) => {
    const cur = s.progress[id] ?? {}
    s.progress[id] = { ...cur, ...p, best: Math.max(cur.best ?? 0, p.best ?? 0) || undefined }
  })
}

// ---------- imported songs ----------

export interface StoredSong {
  id: string
  title: string
  artist: string
  kind: 'gp' | 'midi' | 'text'
  data: Uint8Array | string // file bytes, or alphaTex for text and MIDI imports
  source?: string // where it came from, e.g. gprotab:/en/tabs/artist/song
  addedAt: number
}

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('shredline', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('songs', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const r = fn(d.transaction('songs', mode).objectStore('songs'))
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export const songs = {
  all: async () => ((await tx('readonly', (s) => s.getAll())) as StoredSong[]).sort((a, b) => b.addedAt - a.addedAt),
  get: (id: string) => tx('readonly', (s) => s.get(id)) as Promise<StoredSong | undefined>,
  put: (song: StoredSong) => tx('readwrite', (s) => s.put(song)),
  remove: (id: string) => tx('readwrite', (s) => s.delete(id)),
}
