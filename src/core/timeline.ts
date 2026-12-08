// Turns an alphaTab score track into a flat, playback-ordered list of notes the stage can draw.
// Ticks are alphaTab MIDI ticks (960 per quarter) in playback order, so repeats are expanded.
import * as at from '@coderline/alphatab'
import { assignFingers } from './fingering'

export const TICKS_PER_QUARTER = 960

export interface NoteEv {
  id: number
  beat: number // index into Timeline.beats
  tick: number
  dur: number
  string: number // 0 = lowest-pitched string
  fret: number
  midi: number
  bend: number // largest bend in semitones, 0 when none
  bendRelease: boolean // bend comes back down before the note ends
  slideTo: number | null // fret the note slides to
  legato: 'h' | 'p' | null // this note is sounded by a hammer-on or pull-off from the previous one
  vibrato: boolean
  dead: boolean
  palmMute: boolean
  harmonic: boolean
  tied: boolean // continues the previous note, not re-picked
  finger: number // 0 open, 1 index .. 4 little
}

export interface BeatEv {
  index: number
  tick: number
  dur: number
  bar: number // playback bar index
  notes: NoteEv[]
  ref: at.model.Beat // the score beat, for the tab cursor and "hear it"
}

export interface BarEv {
  index: number // playback order
  number: number // printed bar number, 1-based
  tick: number
  dur: number
  section: string | null
}

export interface TempoPoint {
  tick: number
  bpm: number
  ms: number
}

export interface Timeline {
  beats: BeatEv[]
  notes: NoteEv[]
  bars: BarEv[]
  tempo: TempoPoint[]
  tuning: number[] // midi pitch per string, lowest string first
  endTick: number
  percussion: boolean
}

export function tickToMs(tempo: TempoPoint[], tick: number): number {
  let p = tempo[0]
  for (let i = 1; i < tempo.length && tempo[i].tick <= tick; i++) p = tempo[i]
  return p.ms + ((tick - p.tick) * 60000) / (p.bpm * TICKS_PER_QUARTER)
}

export function msToTick(tempo: TempoPoint[], ms: number): number {
  let p = tempo[0]
  for (let i = 1; i < tempo.length && tempo[i].ms <= ms; i++) p = tempo[i]
  return p.tick + ((ms - p.ms) * p.bpm * TICKS_PER_QUARTER) / 60000
}

export function bpmAt(tempo: TempoPoint[], tick: number): number {
  let p = tempo[0]
  for (let i = 1; i < tempo.length && tempo[i].tick <= tick; i++) p = tempo[i]
  return p.bpm
}

/** Playback order of master bars with their start tick, using alphaTab's own MIDI generator. */
export function playbackOrder(score: at.model.Score) {
  const midi = new at.midi.MidiFile()
  const gen = new at.midi.MidiFileGenerator(score, null, new at.midi.AlphaSynthMidiFileHandler(midi))
  gen.generate()
  return gen.tickLookup.masterBars.map((m) => ({
    masterBar: m.masterBar,
    start: m.start,
    end: m.end,
    tempo: m.tempo,
    changes: m.tempoChanges.map((c) => ({ tick: c.tick, bpm: c.tempo })),
  }))
}

export function buildTimeline(score: at.model.Score, trackIndex: number): Timeline {
  const track = score.tracks[trackIndex]
  const staff = track.staves[0]
  const order = playbackOrder(score)
  const tuning = [...staff.tuning].reverse()
  const percussion = isDrums(track)

  // Tempo map in playback ticks.
  const raw: { tick: number; bpm: number }[] = []
  for (const m of order) {
    raw.push({ tick: m.start, bpm: m.tempo })
    for (const c of m.changes) raw.push(c)
  }
  raw.sort((a, b) => a.tick - b.tick)
  const tempo: TempoPoint[] = []
  for (const r of raw) {
    const last = tempo[tempo.length - 1]
    if (last && last.bpm === r.bpm) continue
    if (last && last.tick === r.tick) {
      last.bpm = r.bpm
      continue
    }
    const ms = last ? last.ms + ((r.tick - last.tick) * 60000) / (last.bpm * TICKS_PER_QUARTER) : 0
    tempo.push({ tick: r.tick, bpm: r.bpm, ms })
  }
  if (!tempo.length) tempo.push({ tick: 0, bpm: score.tempo || 120, ms: 0 })
  if (tempo[0].tick > 0) tempo.unshift({ tick: 0, bpm: tempo[0].bpm, ms: 0 })

  const beats: BeatEv[] = []
  const notes: NoteEv[] = []
  const bars: BarEv[] = []
  let endTick = 0

  order.forEach((m, barIndex) => {
    const mb = m.masterBar
    bars.push({
      index: barIndex,
      number: mb.index + 1,
      tick: m.start,
      dur: m.end - m.start,
      section: mb.section ? mb.section.text || mb.section.marker || null : null,
    })
    endTick = Math.max(endTick, m.end)
    const bar = staff.bars[mb.index]
    if (!bar) return
    const offset = m.start - mb.start
    for (const voice of bar.voices) {
      for (const beat of voice.beats) {
        if (beat.isRest || beat.isEmpty || !beat.notes.length) continue
        const tick = beat.absolutePlaybackStart + offset
        const be: BeatEv = { index: beats.length, tick, dur: beat.playbackDuration, bar: barIndex, notes: [], ref: beat }
        for (const n of beat.notes) {
          if (!percussion && (n.fret < 0 || n.string < 1)) continue
          const bendPeak = n.hasBend ? Math.max(...n.bendPoints!.map((p) => p.value)) / 2 : 0
          const lastBend = n.hasBend ? n.bendPoints![n.bendPoints!.length - 1].value / 2 : 0
          const ev: NoteEv = {
            id: notes.length,
            beat: be.index,
            tick,
            dur: beat.playbackDuration,
            string: percussion ? 0 : n.string - 1,
            fret: percussion ? 0 : n.fret,
            midi: n.realValue,
            bend: bendPeak,
            bendRelease: bendPeak > 0 && lastBend < bendPeak,
            slideTo: n.slideTarget ? n.slideTarget.fret : n.slideOutType ? Math.max(0, n.fret + (n.slideOutType === 4 || n.slideOutType === 5 ? -3 : 2)) : null,
            legato: n.isHammerPullDestination ? (n.hammerPullOrigin && n.hammerPullOrigin.fret > n.fret ? 'p' : 'h') : null,
            vibrato: n.vibrato !== 0,
            dead: n.isDead,
            palmMute: n.isPalmMute,
            harmonic: n.harmonicType !== 0,
            tied: n.isTieDestination,
            finger: n.leftHandFinger >= 1 ? n.leftHandFinger : -1,
          }
          be.notes.push(ev)
          notes.push(ev)
        }
        if (be.notes.length) beats.push(be)
      }
    }
  })

  beats.sort((a, b) => a.tick - b.tick)
  beats.forEach((b, i) => {
    b.index = i
    for (const n of b.notes) n.beat = i
  })
  notes.sort((a, b) => a.tick - b.tick || a.string - b.string)
  notes.forEach((n, i) => (n.id = i))
  if (!percussion) assignFingers(beats)
  return { beats, notes, bars, tempo, tuning, endTick, percussion }
}

/** Drum tracks: flagged as percussion, or on MIDI channel 10 (older Guitar Pro files). */
export function isDrums(track: at.model.Track) {
  return track.staves[0].isPercussion || track.playbackInfo.primaryChannel === 9
}

/** Index of the first beat at or after the tick (binary search). */
export function beatAt(beats: BeatEv[], tick: number): number {
  let lo = 0
  let hi = beats.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (beats[mid].tick < tick) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function barAt(bars: BarEv[], tick: number): number {
  for (let i = bars.length - 1; i >= 0; i--) if (bars[i].tick <= tick) return i
  return 0
}
