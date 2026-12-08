// Microphone input: one pitch + level reading per animation frame.
import { PitchDetector } from 'pitchy'
import { freqToMidi, type PitchFrame } from '../core/listen'

export class MicDeniedError extends Error {}

export class Mic {
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private buf = new Float32Array(2048)
  private detector = PitchDetector.forFloat32Array(2048)
  stream: MediaStream | null = null

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new MicDeniedError('This device has no microphone access.')
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    } catch (e) {
      throw new MicDeniedError((e as Error).name === 'NotAllowedError' ? 'denied' : 'unavailable')
    }
    this.ctx = new AudioContext()
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 2048
    src.connect(this.analyser)
    this.detector.minVolumeDecibels = -48
  }

  /** Output + input latency the browser reports, in ms. */
  get latencyMs() {
    if (!this.ctx) return 0
    return ((this.ctx.baseLatency || 0) + ((this.ctx as AudioContext & { outputLatency?: number }).outputLatency || 0)) * 1000
  }

  read(): PitchFrame {
    const t = performance.now()
    if (!this.analyser || !this.ctx) return { t, midi: null, level: 0 }
    this.analyser.getFloatTimeDomainData(this.buf)
    let sum = 0
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i]
    const level = Math.sqrt(sum / this.buf.length)
    const [hz, clarity] = this.detector.findPitch(this.buf, this.ctx.sampleRate)
    const midi = clarity > 0.88 && hz > 35 && hz < 1500 ? freqToMidi(hz) : null
    return { t, midi, level }
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.ctx?.close().catch(() => {})
    this.ctx = null
    this.analyser = null
    this.stream = null
  }
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const noteName = (m: number) => NAMES[((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 1)
