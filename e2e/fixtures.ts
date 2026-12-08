// Builds test inputs: a Guitar Pro 7 file, a MIDI file, and a WAV of a plucked B2
// that stands in for a real guitar at the fake microphone.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import * as at from '@coderline/alphatab'
import tonejs from '@tonejs/midi'
const { Midi } = tonejs

export const FIX = join(process.cwd(), 'test-results', 'fixtures')

function wav(path: string, seconds: number, midi: number, every: number) {
  const sr = 48000
  const n = sr * seconds
  const data = new Int16Array(n)
  const hz = 440 * 2 ** ((midi - 69) / 12)
  for (let i = 0; i < n; i++) {
    const t = (i % (sr * every)) / sr
    let v = 0
    for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * hz * h * (i / sr)) * (0.7 / h) * Math.exp(-t * (1.2 + h))
    data[i] = Math.max(-32767, Math.min(32767, v * 0.55 * 32767))
  }
  const buf = Buffer.alloc(44 + data.byteLength)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + data.byteLength, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sr, 24)
  buf.writeUInt32LE(sr * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(data.byteLength, 40)
  Buffer.from(data.buffer).copy(buf, 44)
  writeFileSync(path, buf)
}

export default function setup() {
  mkdirSync(FIX, { recursive: true })
  at.Logger.logLevel = at.LogLevel.None
  const tex = String.raw`\title "Fixture Riff" \artist "Test" \tempo 110
\track "Guitar" \instrument 29
:8 0.6 3.6 5.6 3.6 :4 (5.5 7.4) (3.5 5.4) | :8 0.6 3.6 5.6 7.6 :2 (5.5 7.4 7.3) |
\track "Bass" \instrument 33 \tuning (G2 D2 A1 E1)
:2 0.4 3.4 | :2 0.4 5.3 |`
  const score = at.importer.ScoreLoader.loadAlphaTex(tex)
  writeFileSync(join(FIX, 'riff.gp'), new at.exporter.Gp7Exporter().export(score, null))

  const m = new Midi()
  m.header.setTempo(120)
  m.header.name = 'Fixture MIDI'
  const g = m.addTrack()
  g.name = 'Lead'
  g.instrument.number = 29
  ;[52, 55, 57, 59, 62, 64, 62, 59].forEach((p, i) => g.addNote({ midi: p, time: i * 0.25, duration: 0.25 }))
  writeFileSync(join(FIX, 'riff.mid'), Buffer.from(m.toArray()))

  if (!existsSync(join(FIX, 'b2.wav'))) wav(join(FIX, 'b2.wav'), 12, 47, 0.4)
}
