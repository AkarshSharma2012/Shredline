// Scales and where they sit on the neck.

export const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const SCALES: Record<string, { name: string; steps: number[] }> = {
  minorPent: { name: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
  majorPent: { name: 'Major pentatonic', steps: [0, 2, 4, 7, 9] },
  blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10] },
  minor: { name: 'Natural minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  major: { name: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  harmonicMinor: { name: 'Harmonic minor', steps: [0, 2, 3, 5, 7, 8, 11] },
  dorian: { name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { name: 'Phrygian', steps: [0, 1, 3, 5, 7, 8, 10] },
  mixolydian: { name: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10] },
}

export interface ScaleDot {
  string: number
  fret: number
  root: boolean
  degree: number // index into the scale steps
}

/** Every fret on every string that belongs to the scale. */
export function scaleDots(root: number, scale: string, tuning: number[], frets = 22): ScaleDot[] {
  const steps = SCALES[scale]?.steps ?? SCALES.minorPent.steps
  const out: ScaleDot[] = []
  tuning.forEach((open, s) => {
    for (let f = 0; f <= frets; f++) {
      const pc = (((open + f - root) % 12) + 12) % 12
      const degree = steps.indexOf(pc)
      if (degree >= 0) out.push({ string: s, fret: f, root: pc === 0, degree })
    }
  })
  return out
}

/**
 * Splits the scale into box shapes: one per scale tone on the lowest string, each covering
 * the notes within a four- or five-fret span from there.
 */
export function scaleShapes(root: number, scale: string, tuning: number[], frets = 22): { start: number; dots: ScaleDot[] }[] {
  const dots = scaleDots(root, scale, tuning, frets)
  const starts = dots.filter((d) => d.string === 0 && d.fret <= 12).map((d) => d.fret)
  return starts.map((start) => ({
    start,
    dots: dots.filter((d) => d.fret >= start && d.fret <= start + 4),
  }))
}

/** Best-guess key of a song from its notes: the major/minor key whose scale covers the most notes. */
export function guessKey(midiNotes: number[]): { root: number; minor: boolean } {
  if (!midiNotes.length) return { root: 4, minor: true }
  const hist = new Array(12).fill(0)
  for (const m of midiNotes) hist[m % 12]++
  let best = { root: 4, minor: true, score: -1 }
  for (let r = 0; r < 12; r++) {
    for (const minor of [true, false]) {
      const steps = minor ? SCALES.minor.steps : SCALES.major.steps
      let score = 0
      for (const st of steps) score += hist[(r + st) % 12]
      score += hist[r] * 0.5 // the root itself shows up a lot
      if (score > best.score) best = { root: r, minor, score }
    }
  }
  return { root: best.root, minor: best.minor }
}
