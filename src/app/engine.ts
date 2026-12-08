// Wraps alphaTab: loads scores, renders the scrolling tab, and plays the band through its synth.
import * as at from '@coderline/alphatab'
import { bpmAt, buildTimeline, isDrums, TICKS_PER_QUARTER, type Timeline } from '../core/timeline'

export const TONES = [
  { program: 27, name: 'Clean' },
  { program: 26, name: 'Jazz' },
  { program: 29, name: 'Crunch' },
  { program: 30, name: 'Lead' },
  { program: 25, name: 'Acoustic' },
  { program: 24, name: 'Nylon' },
  { program: 33, name: 'Bass, fingers' },
  { program: 34, name: 'Bass, pick' },
]

export type Mix = 'band' | 'guitar' | 'backing'

const asset = (p: string) => new URL(p, document.baseURI).href

export class Engine {
  readonly api: at.AlphaTabApi
  score: at.model.Score | null = null
  track = 0
  timeline: Timeline | null = null
  drums: Timeline[] = []
  playing = false
  ready = false
  private lastTick = 0
  private lastWall = 0
  private mix: Mix = 'band'
  private onLoaded: ((tl: Timeline) => void)[] = []
  private onStateCbs: ((playing: boolean) => void)[] = []
  private onReadyCbs: (() => void)[] = []
  private onFinishedCbs: (() => void)[] = []
  private onSeekCbs: ((tick: number) => void)[] = []

  constructor(tabEl: HTMLElement, scrollEl: HTMLElement) {
    this.api = new at.AlphaTabApi(tabEl, {
      core: { fontDirectory: asset('font/'), useWorkers: true, logLevel: at.LogLevel.Error },
      display: {
        layoutMode: at.LayoutMode.Horizontal,
        staveProfile: at.StaveProfile.Tab,
        scale: 0.9,
        resources: {
          staffLineColor: '#3b3833',
          barSeparatorColor: '#4a4640',
          barNumberColor: '#8f877c',
          mainGlyphColor: '#ece8e1',
          secondaryGlyphColor: '#a39d94',
          scoreInfoColor: '#a39d94',
          tablatureFont: '600 13px Barlow, sans-serif',
          effectFont: '500 12px Barlow, sans-serif',
          markerFont: '600 13px Barlow, sans-serif',
          barNumberFont: '500 11px Barlow, sans-serif',
        },
      },
      player: {
        playerMode: at.PlayerMode.EnabledSynthesizer,
        soundFont: asset('soundfont/sonivox.sf3'),
        scrollElement: scrollEl,
        scrollMode: at.ScrollMode.Continuous,
        enableCursor: true,
        enableUserInteraction: true,
      },
    } as at.json.SettingsJson)
    const api = this.api
    const E = at.NotationElement
    for (const el of [E.ScoreTitle, E.ScoreSubTitle, E.ScoreArtist, E.ScoreAlbum, E.ScoreWords, E.ScoreMusic, E.ScoreWordsAndMusic, E.ScoreCopyright, E.GuitarTuning, E.TrackNames, E.ChordDiagrams])
      api.settings.notation.elements.set(el, false)
    api.updateSettings()
    api.playerReady.on(() => {
      this.ready = true
      this.onReadyCbs.forEach((f) => f())
    })
    api.playerPositionChanged.on((e) => {
      this.lastTick = e.currentTick
      this.lastWall = performance.now()
      if (e.isSeek) this.onSeekCbs.forEach((f) => f(e.currentTick))
    })
    api.playerStateChanged.on((e) => {
      this.playing = e.state === 1
      this.lastWall = performance.now()
      this.onStateCbs.forEach((f) => f(this.playing))
    })
    api.playerFinished.on(() => this.onFinishedCbs.forEach((f) => f()))
    api.scoreLoaded.on((score) => {
      this.score = score
      this.track = Math.min(this.track, score.tracks.length - 1)
      if (score.tracks[this.track] && isDrums(score.tracks[this.track])) this.track = Math.max(0, score.tracks.findIndex((t) => !isDrums(t)))
      this.drums = score.tracks.filter(isDrums).map((t) => buildTimeline(score, t.index))
      this.rebuild()
    })
    api.midiLoaded.on(() => this.applyMix())
  }

  on(ev: 'loaded', f: (tl: Timeline) => void): void
  on(ev: 'state', f: (playing: boolean) => void): void
  on(ev: 'ready' | 'finished', f: () => void): void
  on(ev: 'seek', f: (tick: number) => void): void
  on(ev: string, f: (...a: never[]) => void) {
    if (ev === 'loaded') this.onLoaded.push(f as (tl: Timeline) => void)
    if (ev === 'state') this.onStateCbs.push(f as (p: boolean) => void)
    if (ev === 'ready') this.onReadyCbs.push(f as () => void)
    if (ev === 'finished') this.onFinishedCbs.push(f as () => void)
    if (ev === 'seek') this.onSeekCbs.push(f as (t: number) => void)
  }

  load(src: { tex?: string; bytes?: Uint8Array }, track = 0) {
    this.track = track
    this.ready = false
    this.lastTick = 0
    if (src.tex) this.api.tex(src.tex, [track])
    else if (src.bytes) this.api.load(src.bytes, [track])
  }

  /** Parses a file without the player, to validate imports. */
  static parse(src: { tex?: string; bytes?: Uint8Array }) {
    const settings = new at.Settings()
    return src.tex ? at.importer.ScoreLoader.loadAlphaTex(src.tex, settings) : at.importer.ScoreLoader.loadScoreFromBytes(src.bytes!, settings)
  }

  private rebuild() {
    if (!this.score) return
    this.timeline = buildTimeline(this.score, this.track)
    this.onLoaded.forEach((f) => f(this.timeline!))
  }

  get parts() {
    return (this.score?.tracks ?? []).map((t) => ({
      index: t.index,
      name: t.name || `Part ${t.index + 1}`,
      percussion: isDrums(t),
      strings: t.staves[0].tuning.length,
    }))
  }

  setTrack(index: number) {
    if (!this.score || index === this.track) return
    this.track = index
    this.api.renderTracks([this.score.tracks[index]])
    this.rebuild()
    this.applyMix()
  }

  setMix(mix: Mix) {
    this.mix = mix
    this.applyMix()
  }

  private applyMix() {
    const s = this.score
    if (!s) return
    const mine = s.tracks[this.track]
    const others = s.tracks.filter((t) => t !== mine)
    this.api.changeTrackSolo(s.tracks, false)
    this.api.changeTrackMute(s.tracks, false)
    if (this.mix === 'guitar') this.api.changeTrackSolo([mine], true)
    if (this.mix === 'backing') this.api.changeTrackMute([mine], true)
    if (this.mix === 'band' && others.length) this.api.changeTrackVolume(others, 1)
  }

  get tone() {
    return this.score?.tracks[this.track]?.playbackInfo.program ?? 29
  }

  setTone(program: number) {
    const t = this.score?.tracks[this.track]
    if (!t) return
    t.playbackInfo.program = program
    const tick = this.tick
    this.api.loadMidiForScore()
    this.api.tickPosition = tick
  }

  get speed() {
    return this.api.playbackSpeed
  }
  set speed(v: number) {
    this.api.playbackSpeed = v
  }

  setLoop(range: { start: number; end: number } | null) {
    if (range) {
      this.api.playbackRange = { startTick: range.start, endTick: range.end } as at.synth.PlaybackRange
      this.api.isLooping = true
      if (this.tick < range.start || this.tick >= range.end) this.seek(range.start)
    } else {
      this.api.playbackRange = null
      this.api.isLooping = false
    }
  }

  play() {
    if (this.ready) this.api.play()
  }
  pause() {
    this.api.pause()
  }
  toggle() {
    if (this.ready) this.api.playPause()
  }
  stop() {
    this.api.stop()
  }
  seek(tick: number) {
    this.api.tickPosition = Math.max(0, Math.round(tick))
    this.lastTick = this.api.tickPosition
    this.lastWall = performance.now()
  }

  /** Current tick, smoothed between the synth's position updates. */
  get tick() {
    if (!this.playing || !this.timeline) return this.lastTick
    const bpm = bpmAt(this.timeline.tempo, this.lastTick)
    const rate = (bpm * TICKS_PER_QUARTER * this.api.playbackSpeed) / 60000
    const t = this.lastTick + Math.min(250, performance.now() - this.lastWall) * rate
    return Math.min(t, this.timeline.endTick)
  }

  set metronome(on: boolean) {
    this.api.metronomeVolume = on ? 1 : 0
  }
  set countIn(on: boolean) {
    this.api.countInVolume = on ? 1 : 0
  }

  playBeat(beat: at.model.Beat) {
    this.api.playBeat(beat)
  }

  /** Moves the tab cursor without playing. */
  showBeat(tick: number) {
    this.seek(tick)
  }

  async exportAudio(opts: { sampleRate: number; range?: { start: number; end: number } | null; guitarOnly: boolean }) {
    const o = new at.synth.AudioExportOptions()
    o.sampleRate = opts.sampleRate
    o.masterVolume = 1
    o.metronomeVolume = 0
    if (opts.range) o.playbackRange = { startTick: opts.range.start, endTick: opts.range.end } as at.synth.PlaybackRange
    if (opts.guitarOnly && this.score) for (const t of this.score.tracks) o.trackVolume.set(t.index, t.index === this.track ? 1 : 0)
    return this.api.exportAudio(o)
  }

  destroy() {
    this.api.destroy()
  }
}
