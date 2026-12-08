import { describe, expect, it } from 'vitest'
import * as at from '@coderline/alphatab'
import { Midi } from '@tonejs/midi'
import { parseMidi, MidiParseError } from '../src/core/midi'
import { buildTimeline } from '../src/core/timeline'
import { placeChord } from '../src/core/fingering'

at.Logger.logLevel = at.LogLevel.None

function makeMidi() {
  const m = new Midi()
  m.header.setTempo(100)
  const g = m.addTrack()
  g.name = 'Lead'
  g.instrument.number = 30
  // E2, G2, A2 quarter notes, then an E minor power chord.
  const q = 60 / 100
  ;[40, 43, 45].forEach((p, i) => g.addNote({ midi: p, time: i * q, duration: q }))
  g.addNote({ midi: 40, time: 3 * q, duration: q })
  g.addNote({ midi: 47, time: 3 * q, duration: q })
  const b = m.addTrack()
  b.name = 'Bass'
  b.instrument.number = 33
  b.addNote({ midi: 28, time: 0, duration: 4 * q })
  const d = m.addTrack()
  d.channel = 9
  d.name = 'Drums'
  ;[0, 1, 2, 3].forEach((i) => d.addNote({ midi: i % 2 ? 38 : 36, time: i * q, duration: q / 2 }))
  return new Uint8Array(m.toArray())
}

describe('MIDI import', () => {
  it('builds guitar, bass and drum tracks', () => {
    const r = parseMidi(makeMidi(), 'Demo')
    const score = at.importer.ScoreLoader.loadAlphaTex(r.tex)
    expect(score.tracks.map((t) => t.staves[0].isPercussion)).toEqual([false, false, true])
    expect(score.tempo).toBe(100)
    const lead = buildTimeline(score, 0)
    expect(lead.notes.slice(0, 3).map((n) => n.midi)).toEqual([40, 43, 45])
    expect(lead.notes.slice(0, 3).map((n) => n.tick)).toEqual([0, 960, 1920])
    const chord = lead.beats[3].notes.map((n) => n.midi).sort()
    expect(chord).toEqual([40, 47])
    const bass = buildTimeline(score, 1)
    expect(bass.tuning).toEqual([28, 33, 38, 43])
    expect(bass.notes[0]).toMatchObject({ string: 0, fret: 0, midi: 28 })
  })

  it('rejects files that are not MIDI', () => {
    expect(() => parseMidi(new Uint8Array([1, 2, 3, 4]))).toThrow(MidiParseError)
  })
})

describe('chord placement', () => {
  it('keeps a chord under one hand', () => {
    // G major barre shape at fret 3: G2 D3 G3 B3 D4 G4
    const pl = placeChord([43, 50, 55, 59, 62, 67], [40, 45, 50, 55, 59, 64], 3)
    const frets = pl.map((p) => p!.fret)
    expect(Math.max(...frets) - Math.min(...frets.filter((f) => f > 0))).toBeLessThanOrEqual(3)
    expect(new Set(pl.map((p) => p!.string)).size).toBe(6)
  })
})
