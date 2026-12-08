// Small builders that keep the song files readable.

const DRUM: Record<string, number> = { k: 36, s: 38, h: 42, o: 46, c: 49, r: 51, t: 48, m: 45, f: 41, x: 37 }

/** Drum bar from tokens like "k+h h s+h -" (one token per step, '-' = rest). */
export function drums(pattern: string, step = 8): string {
  const toks = pattern.trim().split(/\s+/)
  return `:${step} ` + toks.map((t) => (t === '-' ? 'r' : t.includes('+') ? `(${t.split('+').map((d) => DRUM[d]).join(' ')})` : String(DRUM[t]))).join(' ')
}

/** Power chord / chord with the same effect on every note: chord('0.6 2.5', 'pm') */
export function chord(notes: string, fx = '') {
  const ns = notes.trim().split(/\s+/).map((n) => (fx ? `${n}{${fx}}` : n))
  return ns.length === 1 ? ns[0] : `(${ns.join(' ')})`
}

/** Repeats one beat `n` times with a duration. */
export function times(beat: string, n: number, dur: number | string) {
  return Array.from({ length: n }, () => `${beat}.${dur}`).join(' ')
}

export const bars = (...b: string[]) => b.join(' |\n') + ' |'
export const repeat = (bar: string, n: number) => Array.from({ length: n }, () => bar)

const GUITAR = [64, 59, 55, 50, 45, 40] // alphaTex string 1..6
const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** "A#3" -> 58 */
export function pitch(name: string): number {
  const m = name.match(/^([A-G])(#|b)?(-?\d)$/)
  if (!m) throw new Error('bad pitch ' + name)
  return NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12
}

/** Places a run of pitches in one hand position (frets lo..lo+4) and returns alphaTex notes. */
export function run(names: string, lo: number, dur: number | string): string {
  return names
    .trim()
    .split(/\s+/)
    .map((n) => {
      const p = pitch(n)
      let best: { s: number; f: number; cost: number } | null = null
      GUITAR.forEach((open, i) => {
        const f = p - open
        if (f < 0 || f > 22) return
        const cost = f < lo ? lo - f : f > lo + 4 ? f - lo - 4 : 0
        if (!best || cost < best.cost) best = { s: i + 1, f, cost }
      })
      if (!best) throw new Error('cannot place ' + n)
      const b = best as { s: number; f: number }
      return `${b.f}.${b.s}`
    })
    .map((x, i) => (i === 0 ? `:${dur} ${x}` : x))
    .join(' ')
}
