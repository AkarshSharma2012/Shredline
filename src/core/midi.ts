// Standard MIDI files -> alphaTex. Guitar and bass parts get strings and frets picked for them,
// drums keep their General MIDI drum numbers, everything else plays as written.
import { Midi } from '@tonejs/midi'
import { placeChord } from './fingering'

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const GUITAR = [40, 45, 50, 55, 59, 64]
const BASS = [28, 33, 38, 43]
const MAX_TRACKS = 8

type Kind = 'guitar' | 'bass' | 'drums' | 'other'

export interface MidiImport {
  tex: string
  title: string
  tracks: { name: string; kind: Kind }[]
}

export class MidiParseError extends Error {}

const pitchName = (p: number) => NAMES[p % 12] + (Math.floor(p / 12) - 1)

/** 32nd-note lengths -> alphaTex durations. */
function durs(len32: number): string[] {
  const table: [number, string][] = [
    [32, '1'], [24, '2{d}'], [16, '2'], [12, '4{d}'], [8, '4'], [6, '8{d}'], [4, '8'], [3, '16{d}'], [2, '16'], [1, '32'],
  ]
  const out: string[] = []
  let left = len32
  for (const [u, d] of table) while (left >= u) { out.push(d); left -= u }
  return out
}

function kindOf(channel: number, program: number, name: string): Kind {
  if (channel === 9) return 'drums'
  if (program >= 32 && program <= 39) return 'bass'
  if (program >= 24 && program <= 31) return 'guitar'
  if (/bass/i.test(name)) return 'bass'
  if (/gtr|guitar|lead|rhythm/i.test(name)) return 'guitar'
  return 'other'
}

export function parseMidi(bytes: Uint8Array, fallbackTitle = 'MIDI file'): MidiImport {
  let midi: Midi
  try {
    midi = new Midi(bytes)
  } catch {
    throw new MidiParseError('This file is not a readable MIDI file.')
  }
  const ppq = midi.header.ppq || 480
  const ts = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4]
  const [num, den] = ts.length === 2 && ts[0] > 0 && ts[1] > 0 ? ts : [4, 4]
  const slot = ppq / 8 // a 32nd note
  const barSlots = Math.round((num * 32) / den)
  const barTicks = barSlots * slot

  const used = midi.tracks.filter((t) => t.notes.length).slice(0, MAX_TRACKS)
  if (!used.length) throw new MidiParseError('This MIDI file has no notes in it.')
  const lastTick = Math.max(...used.map((t) => Math.max(...t.notes.map((n) => n.ticks + n.durationTicks))))
  const barCount = Math.min(400, Math.max(1, Math.ceil(lastTick / barTicks)))

  // Tempo changes, snapped to bar starts.
  const tempoAtBar = new Map<number, number>()
  for (const t of midi.header.tempos) tempoAtBar.set(Math.floor(t.ticks / barTicks), Math.round(t.bpm))
  const firstTempo = Math.round(midi.header.tempos[0]?.bpm ?? 120)

  // Guitar-like parts first so the main part is the default.
  const order: Kind[] = ['guitar', 'bass', 'other', 'drums']
  const parts = used
    .map((t, i) => ({ t, kind: kindOf(t.channel, t.instrument.number, t.name), i }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.i - b.i)

  const title = (midi.header.name || fallbackTitle).replace(/"/g, "'").slice(0, 80)
  let tex = `\\title "${title}" \\tempo ${firstTempo}\n`
  const names = new Set<string>()

  for (const { t, kind } of parts) {
    let name = (t.name || t.instrument.name || kind).replace(/"/g, "'").trim().slice(0, 30) || kind
    while (names.has(name)) name += ' 2'
    names.add(name)
    const tuning = kind === 'bass' ? BASS : GUITAR
    const program = kind === 'drums' ? 'percussion \\articulation defaults' : String(t.instrument.number)
    tex += `\\track "${name}" \\instrument ${program}\n`
    if (kind === 'guitar' || kind === 'bass') tex += `\\tuning (${tuning.slice().reverse().map(pitchName).join(' ')})\n`
    else if (kind === 'other') tex += `\\tuning piano\n`

    // Group note starts into 32nd slots.
    const onsets = new Map<number, { pitch: number; end: number }[]>()
    for (const n of t.notes) {
      const s = Math.round(n.ticks / slot)
      const e = Math.max(s + 1, Math.round((n.ticks + n.durationTicks) / slot))
      const list = onsets.get(s) ?? []
      if (!list.some((x) => x.pitch === n.midi)) list.push({ pitch: n.midi, end: e })
      onsets.set(s, list)
    }
    const starts = [...onsets.keys()].sort((a, b) => a - b)
    let pos = 3
    const bars: string[] = []
    let k = 0
    for (let b = 0; b < barCount; b++) {
      const b0 = b * barSlots
      const b1 = b0 + barSlots
      const parts: string[] = []
      if (b === 0 && (num !== 4 || den !== 4)) parts.push(`\\ts ${num} ${den}`)
      if (tempoAtBar.has(b) && b > 0) parts.push(`\\tempo ${tempoAtBar.get(b)}`)
      let cursor = b0
      while (k < starts.length && starts[k] < b1) {
        const s = starts[k]
        if (s > cursor) for (const d of durs(s - cursor)) parts.push(`r.${d}`)
        const next = k + 1 < starts.length ? Math.min(starts[k + 1], b1) : b1
        const notes = onsets.get(s)!
        const longest = Math.max(...notes.map((n) => n.end))
        const len = Math.max(1, Math.min(next, longest, b1) - s)
        let head = ''
        if (kind === 'drums') {
          const ps = notes.map((n) => String(n.pitch))
          head = ps.length > 1 ? `(${ps.join(' ')})` : ps[0]
        } else if (kind === 'other') {
          const ps = notes.map((n) => pitchName(n.pitch))
          head = ps.length > 1 ? `(${ps.join(' ')})` : ps[0]
        } else {
          const pl = placeChord(notes.map((n) => n.pitch), tuning, pos)
          const ok = pl.filter((p): p is NonNullable<typeof p> => !!p)
          if (ok.length) {
            const fretted = ok.filter((p) => p.fret > 0)
            if (fretted.length) pos = Math.min(...fretted.map((p) => p.fret))
            const ns = ok.map((p) => `${p.fret}.${tuning.length - p.string}`)
            head = ns.length > 1 ? `(${ns.join(' ')})` : ns[0]
          }
        }
        const ds = durs(len)
        if (kind === 'drums') {
          // "36.8" would read as fret 36 on string 8, so drum hits take a duration prefix.
          const plain = ds[0].replace('{d}', '')
          const extra = ds[0].includes('{d}') ? Number(plain) * 2 : 0
          parts.push(`:${plain} ${head}`)
          if (extra) parts.push(`r.${extra}`)
        } else parts.push(head ? `${head}.${ds[0]}` : `r.${ds[0]}`)
        for (const d of ds.slice(1)) parts.push(`r.${d}`)
        cursor = s + len
        k++
      }
      if (cursor < b1) for (const d of durs(b1 - cursor)) parts.push(`r.${d}`)
      bars.push(parts.join(' '))
    }
    tex += bars.join(' |\n') + ' |\n'
  }
  return { tex, title, tracks: parts.map((p) => ({ name: p.t.name, kind: p.kind })) }
}
