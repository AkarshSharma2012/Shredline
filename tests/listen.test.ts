import { describe, expect, it } from 'vitest'
import { PitchDetector } from 'pitchy'
import { freqToMidi, midiToFreq, NoteGate, OnsetDetector, TimingJudge } from '../src/core/listen'
import { scaleDots, guessKey, scaleShapes } from '../src/core/scales'

/** A plucked-string-like tone: harmonics that decay, plus a little noise. */
function pluck(hz: number, sr = 48000, n = 2048) {
  const out = new Float32Array(n)
  let seed = 7
  for (let i = 0; i < n; i++) {
    const t = i / sr
    let v = 0
    for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * hz * h * t) * (0.8 / h) * Math.exp(-t * h * 3)
    seed = (seed * 16807) % 2147483647
    out[i] = v * 0.4 + ((seed / 2147483647) - 0.5) * 0.01
  }
  return out
}

describe('pitch detection on guitar range', () => {
  const det = PitchDetector.forFloat32Array(2048)
  for (const midi of [40, 45, 52, 64, 76]) {
    it(`hears MIDI ${midi}`, () => {
      const [hz, clarity] = det.findPitch(pluck(midiToFreq(midi)), 48000)
      expect(clarity).toBeGreaterThan(0.9)
      expect(Math.abs(freqToMidi(hz) - midi)).toBeLessThan(0.15)
    })
  }
})

describe('learn mode gate', () => {
  it('waits for the note to be held', () => {
    const g = new NoteGate([52], 50, 80)
    expect(g.push({ t: 0, midi: 52.1, level: 0.1 })).toBe(false)
    expect(g.push({ t: 40, midi: 52.2, level: 0.1 })).toBe(false)
    expect(g.push({ t: 90, midi: 51.9, level: 0.1 })).toBe(true)
  })
  it('ignores wrong notes and resets', () => {
    const g = new NoteGate([52])
    g.push({ t: 0, midi: 52, level: 0.1 })
    expect(g.push({ t: 50, midi: 54, level: 0.1 })).toBe(false)
    expect(g.push({ t: 100, midi: 52, level: 0.1 })).toBe(false)
    expect(g.offset(52.3)).toBeCloseTo(30)
  })
  it('accepts any note of a chord', () => {
    const g = new NoteGate([40, 47, 52], 50, 0)
    expect(g.push({ t: 0, midi: 47, level: 0.1 })).toBe(true)
  })
})

describe('onsets', () => {
  it('fires on a level jump once per pluck', () => {
    const o = new OnsetDetector()
    // A pluck that rings and decays, then a second pluck after silence.
    const frames = [0.001, 0.001, 0.2, 0.18, 0.15, 0.12, 0.002, 0.25]
    const hits = frames.map((level, i) => o.push({ t: i * 20, midi: 52, level })).filter(Boolean)
    expect(hits.map((h) => h!.t)).toEqual([40, 140])
    // Next pluck after the gap.
    expect(o.push({ t: 400, midi: 52, level: 0.4 })).not.toBeNull()
  })
})

describe('play mode timing', () => {
  const targets = [0, 500, 1000, 1500].map((ms, id) => ({ id, ms, pitches: [52] }))
  it('grades by distance from the beat', () => {
    const j = new TimingJudge(targets)
    expect(j.onset(10, 52)?.judgement).toBe('perfect')
    expect(j.onset(570, 52)?.judgement).toBe('good')
    expect(j.onset(1130, 52)?.judgement).toBe('ok')
    expect(j.onset(1500, 60)).toBeNull() // wrong note
    j.advance(2000)
    const s = j.summary()
    expect(s).toMatchObject({ perfect: 1, good: 1, ok: 1, miss: 1, bestStreak: 3 })
    expect(s.accuracy).toBe(Math.round((100 + 70 + 40) / 4))
  })
  it('does not count one pluck twice', () => {
    const j = new TimingJudge(targets)
    expect(j.onset(5, 52)).not.toBeNull()
    expect(j.onset(20, 52)).toBeNull()
  })
})

describe('scales', () => {
  const tuning = [40, 45, 50, 55, 59, 64]
  it('marks E minor pentatonic roots on open E strings', () => {
    const dots = scaleDots(4, 'minorPent', tuning, 12)
    expect(dots.find((d) => d.string === 0 && d.fret === 0)?.root).toBe(true)
    expect(dots.find((d) => d.string === 5 && d.fret === 12)?.root).toBe(true)
    expect(dots.some((d) => d.string === 0 && d.fret === 1)).toBe(false)
  })
  it('builds five pentatonic boxes', () => {
    expect(scaleShapes(9, 'minorPent', tuning).length).toBeGreaterThanOrEqual(5)
  })
  it('guesses the key of an E minor riff', () => {
    expect(guessKey([40, 43, 45, 47, 50, 52, 40, 40, 47])).toEqual({ root: 4, minor: true })
  })
})
