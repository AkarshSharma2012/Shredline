// Left-hand fingering and string choice.
import type { BeatEv } from './timeline'

/**
 * Fills in finger numbers (1 index .. 4 little, 0 open) where the file gave none.
 * Keeps a hand position (the fret under the index finger) and only moves it when a beat
 * does not fit under four fingers.
 */
export function assignFingers(beats: BeatEv[]) {
  let pos = 1
  for (const b of beats) {
    const fretted = b.notes.filter((n) => n.fret > 0 && !n.dead)
    if (fretted.length) {
      const lo = Math.min(...fretted.map((n) => n.fret))
      const hi = Math.max(...fretted.map((n) => n.fret))
      if (lo < pos) pos = lo
      else if (hi > pos + 3) pos = Math.max(lo, hi - 3)
      // A wide stretch still starts on the index finger.
      if (hi - lo > 3) pos = lo
    }
    for (const n of b.notes) {
      if (n.finger >= 0) continue
      if (n.fret === 0 || n.dead) n.finger = 0
      else n.finger = Math.min(4, Math.max(1, n.fret - pos + 1))
    }
  }
}

export interface Placement {
  string: number
  fret: number
}

/**
 * Picks strings and frets for a chord of MIDI pitches near the hand position.
 * Returns null for notes that cannot be placed (too low or too many notes).
 */
export function placeChord(pitches: number[], tuning: number[], pos: number, maxFret = 22): (Placement | null)[] {
  const sorted = pitches.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p)
  const result: (Placement | null)[] = pitches.map(() => null)
  let best: Placement[] | null = null
  let bestCost = Infinity
  const used = new Set<number>()
  const pick: Placement[] = []

  const cost = (list: Placement[]) => {
    const fretted = list.filter((x) => x.fret > 0).map((x) => x.fret)
    let c = 0
    for (const x of list) c += x.fret === 0 ? 0.5 : Math.abs(x.fret - pos) * 0.6 + x.fret * 0.04
    if (fretted.length) c += Math.max(0, Math.max(...fretted) - Math.min(...fretted) - 3) * 4
    return c
  }

  const walk = (k: number) => {
    if (k === sorted.length) {
      const c = cost(pick)
      if (c < bestCost) {
        bestCost = c
        best = pick.map((x) => ({ ...x }))
      }
      return
    }
    for (let s = 0; s < tuning.length; s++) {
      if (used.has(s)) continue
      const fret = sorted[k].p - tuning[s]
      if (fret < 0 || fret > maxFret) continue
      used.add(s)
      pick.push({ string: s, fret })
      walk(k + 1)
      pick.pop()
      used.delete(s)
    }
  }

  // Large chords: keep the six lowest notes playable.
  if (sorted.length > tuning.length) sorted.length = tuning.length
  walk(0)
  if (best) (best as Placement[]).forEach((pl, k) => (result[sorted[k].i] = pl))
  else {
    // Fall back to placing notes one by one.
    for (const { p, i } of sorted) {
      for (let s = tuning.length - 1; s >= 0; s--) {
        const fret = p - tuning[s]
        if (fret >= 0 && fret <= maxFret && !used.has(s)) {
          used.add(s)
          result[i] = { string: s, fret }
          break
        }
      }
    }
  }
  return result
}
