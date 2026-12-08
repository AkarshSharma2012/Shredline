// Pure logic for hearing notes: pitch maths, the Learn-mode "did they play it" gate and
// Play-mode timing judgements. No audio APIs here, so it can be unit tested.

export const freqToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440)
export const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12)

export interface PitchFrame {
  t: number // ms
  midi: number | null // detected pitch, fractional; null when nothing clear
  level: number // RMS 0..1
}

/**
 * Learn mode gate: passes once a pitch within `cents` of any target has been heard for `holdMs`.
 * Chords pass on any of their notes, since one microphone hears one clear pitch at a time.
 */
export class NoteGate {
  private since: number | null = null
  constructor(
    public targets: number[],
    public cents = 50,
    public holdMs = 80,
  ) {}

  matches(midi: number) {
    return this.targets.some((t) => Math.abs(midi - t) * 100 <= this.cents)
  }

  /** Feed one frame; returns true when the note counts as played. */
  push(f: PitchFrame): boolean {
    if (f.midi !== null && this.matches(f.midi)) {
      if (this.since === null) this.since = f.t
      return f.t - this.since >= this.holdMs
    }
    this.since = null
    return false
  }

  /** Cents away from the nearest target, for the tuning needle. */
  offset(midi: number): number {
    let best = Infinity
    for (const t of this.targets) if (Math.abs(midi - t) < Math.abs(best)) best = midi - t
    return best * 100
  }
}

/** Finds note starts: a jump in level, or a new stable pitch while sounding. */
export class OnsetDetector {
  private lastLevel = 0
  private lastPitch: number | null = null
  private lastOnset = -1e9
  constructor(
    public threshold = 0.012,
    public minGapMs = 70,
  ) {}

  push(f: PitchFrame): { t: number; midi: number | null } | null {
    const jump = f.level > this.threshold && f.level > this.lastLevel * 1.6
    const newPitch = f.midi !== null && this.lastPitch !== null && Math.abs(f.midi - this.lastPitch) > 0.7 && f.level > this.threshold
    this.lastLevel = f.level * 0.6 + this.lastLevel * 0.4
    const prevPitch = this.lastPitch
    if (f.midi !== null) this.lastPitch = f.midi
    else if (f.level < this.threshold * 0.5) this.lastPitch = null
    if ((jump || newPitch) && f.t - this.lastOnset >= this.minGapMs) {
      this.lastOnset = f.t
      return { t: f.t, midi: f.midi ?? prevPitch }
    }
    return null
  }
}

export type Judgement = 'perfect' | 'good' | 'ok' | 'miss'

export interface Target {
  id: number
  ms: number // when it should be played, in wall-clock ms
  pitches: number[]
}

export interface Hit {
  id: number
  judgement: Judgement
  deltaMs: number // + late, - early
}

export const WINDOWS = { perfect: 45, good: 90, ok: 150 }
export const POINTS: Record<Judgement, number> = { perfect: 100, good: 70, ok: 40, miss: 0 }

/**
 * Play mode scorer. Each onset is matched to the closest unjudged target within the ok window
 * whose pitch matches (pitch is optional when the detector could not name it).
 */
export class TimingJudge {
  private next = 0
  readonly hits: Hit[] = []
  constructor(public targets: Target[], public cents = 70) {}

  onset(ms: number, midi: number | null): Hit | null {
    let best = -1
    let bestD = Infinity
    for (let i = this.next; i < this.targets.length; i++) {
      const t = this.targets[i]
      const d = ms - t.ms
      if (d > WINDOWS.ok) continue
      if (d < -WINDOWS.ok) break
      if (this.hits.some((h) => h.id === t.id)) continue
      const pitchOk = midi === null || t.pitches.some((p) => Math.abs(p - midi) * 100 <= this.cents)
      if (!pitchOk) continue
      if (Math.abs(d) < Math.abs(bestD)) {
        best = i
        bestD = d
      }
    }
    if (best < 0) return null
    const ad = Math.abs(bestD)
    const judgement: Judgement = ad <= WINDOWS.perfect ? 'perfect' : ad <= WINDOWS.good ? 'good' : 'ok'
    const hit = { id: this.targets[best].id, judgement, deltaMs: bestD }
    this.hits.push(hit)
    return hit
  }

  /** Marks targets that went past the window without a hit. Returns newly missed ids. */
  advance(nowMs: number): number[] {
    const missed: number[] = []
    while (this.next < this.targets.length && this.targets[this.next].ms < nowMs - WINDOWS.ok) {
      const t = this.targets[this.next]
      if (!this.hits.some((h) => h.id === t.id)) {
        this.hits.push({ id: t.id, judgement: 'miss', deltaMs: 0 })
        missed.push(t.id)
      }
      this.next++
    }
    return missed
  }

  /** @param partial the take was stopped early: count only notes that have come round. */
  summary(partial = false) {
    const count = (j: Judgement) => this.hits.filter((h) => h.judgement === j).length
    const total = (partial ? this.hits.length : this.targets.length) || 1
    const points = this.hits.reduce((s, h) => s + POINTS[h.judgement], 0)
    let streak = 0
    let best = 0
    for (const h of [...this.hits].sort((a, b) => a.id - b.id)) {
      streak = h.judgement === 'miss' ? 0 : streak + 1
      best = Math.max(best, streak)
    }
    const timed = this.hits.filter((h) => h.judgement !== 'miss')
    const avg = timed.length ? timed.reduce((s, h) => s + h.deltaMs, 0) / timed.length : 0
    return {
      accuracy: Math.round(points / total),
      perfect: count('perfect'),
      good: count('good'),
      ok: count('ok'),
      miss: total - timed.length,
      bestStreak: best,
      avgOffsetMs: Math.round(avg),
    }
  }
}
