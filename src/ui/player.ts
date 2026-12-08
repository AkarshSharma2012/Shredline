// The player: 3D stage on top, scrolling tab, transport and practice tools.
import { h, fmtTime } from './dom'
import { icon } from './icons'
import { Stage } from '../stage/stage'
import { Engine } from '../app/engine'
import { settings, update, isFavourite, toggleFavourite, recordProgress } from '../app/store'
import { haptic } from '../app/native'
import { tickToMs, barAt, type Timeline } from '../core/timeline'
import { toast } from './sheet'
import * as tools from './tools'
import type { Mode } from './mode'
import { loadPhoto } from './photo'
import { attachOrbit } from './orbit'

export interface SongSource {
  id: string
  title: string
  artist: string
  tex?: string
  bytes?: Uint8Array
}

export interface Loop {
  startBar: number
  endBar: number // inclusive
  trainer: { on: boolean; from: number; step: number; to: number }
}

export class Player {
  readonly el: HTMLElement
  readonly stage: Stage
  readonly engine: Engine
  readonly stageWrap: HTMLElement
  tl: Timeline | null = null
  loop: Loop | null = null
  mix: 'band' | 'guitar' | 'backing' = 'band'
  scale: { root: number; scale: string } | null = null
  mode: Mode | null = null
  /** When set, the stage shows this tick instead of the player position (Learn mode). */
  tickOverride: number | null = null
  private canvas: HTMLCanvasElement
  private tabStrip: HTMLElement
  private playBtn: HTMLButtonElement
  private timeEl: HTMLElement
  private scrub: HTMLElement
  private fill: HTMLElement
  private knob: HTMLElement
  private loopBand: HTMLElement
  private loading: HTMLElement
  private toolBtns: Record<string, HTMLButtonElement> = {}
  private raf = 0
  private lastTick = 0
  private dead = false
  private ro: ResizeObserver
  private partBtn: HTMLButtonElement

  constructor(
    readonly song: SongSource,
    private onBack: () => void,
  ) {
    this.canvas = h('canvas', { 'aria-label': '3D guitar view' })
    this.loading = h('div', { class: 'loading' }, 'Tuning up…')
    this.stageWrap = h('div', { class: 'stage-wrap' }, this.canvas, this.loading)
    const tabInner = h('div')
    this.tabStrip = h('div', { class: 'tabstrip' + (settings.showTab ? '' : ' hidden'), 'aria-label': 'Tab' }, tabInner)
    this.playBtn = h('button', { class: 'playbtn', id: 'play', 'aria-label': 'Play' }, icon('play', 24))
    this.timeEl = h('span', { class: 'time num' }, '0:00 / 0:00')
    this.fill = h('div', { class: 'fill' })
    this.knob = h('div', { class: 'knob' })
    this.loopBand = h('div', { class: 'loopband', hidden: true })
    this.scrub = h('div', { class: 'scrub', role: 'slider', 'aria-label': 'Song position', tabindex: '0' }, h('div', { class: 'rail' }), this.loopBand, this.fill, this.knob)
    this.partBtn = h('button', { class: 'part-btn', id: 'part-btn', onclick: () => tools.partSheet(this) }, 'Lead', icon('chevron', 14))
    const fav = h('button', { class: 'icon-btn fav' + (isFavourite(song.id) ? ' on' : ''), 'aria-label': 'Favourite', 'aria-pressed': String(isFavourite(song.id)) }, icon(isFavourite(song.id) ? 'starOn' : 'star'))
    fav.addEventListener('click', () => {
      const on = toggleFavourite(song.id)
      haptic()
      fav.classList.toggle('on', on)
      fav.setAttribute('aria-pressed', String(on))
      fav.replaceChildren(icon(on ? 'starOn' : 'star'))
      toast(on ? 'Added to favourites' : 'Removed from favourites')
    })

    const tool = (id: string, ic: string, label: string, fn: () => void) => {
      const b = h('button', { class: 'tool', id: 'tool-' + id, onclick: fn }, icon(ic, 22), h('span', { class: 'lbl' }, label))
      this.toolBtns[id] = b
      return b
    }
    const toolRow = h(
      'div',
      { class: 'tools', role: 'toolbar', 'aria-label': 'Practice tools' },
      tool('learn', 'learn', 'Learn', () => this.startMode('learn')),
      tool('playmode', 'target', 'Play', () => this.startMode('play')),
      tool('speed', 'speed', '100%', () => tools.speedSheet(this)),
      tool('loop', 'loop', 'Loop', () => tools.loopSheet(this)),
      tool('mix', 'music', 'Band', () => tools.mixSheet(this)),
      tool('tone', 'knob', 'Tone', () => tools.toneSheet(this)),
      tool('labels', 'tag', 'Frets', () => tools.labelSheet(this)),
      tool('scales', 'grid', 'Scales', () => tools.scaleSheet(this)),
      tool('view', 'view', 'View', () => tools.viewSheet(this)),
    )
    this.el = h(
      'div',
      { class: 'player' },
      h(
        'header',
        { class: 'topbar' },
        h('button', { class: 'icon-btn', id: 'back', 'aria-label': 'Back to songs', onclick: () => this.onBack() }, icon('back')),
        h('div', { class: 't' }, h('b', {}, song.title), this.partBtn),
        h('button', { class: 'icon-btn', id: 'tool-look', 'aria-label': 'Look: finish, stage and effects', onclick: () => tools.lookSheet(this) }, icon('pick')),
        h('button', { class: 'icon-btn', id: 'tool-export', 'aria-label': 'Make a video', onclick: () => tools.exportSheet(this) }, icon('film')),
        fav,
      ),
      this.stageWrap,
      this.tabStrip,
      h('div', { class: 'dock' }, h('div', { class: 'transport' }, this.playBtn, this.scrub, this.timeEl), toolRow),
    )

    this.stage = new Stage(this.canvas, { quality: settings.quality })
    this.stage.cameraMode = settings.camera
    this.stage.setLook(settings.look)
    if (settings.look.stage === 'photo') loadPhoto().then((img) => img && !this.dead && this.stage.setPhoto(img))
    this.engine = new Engine(tabInner, this.tabStrip)
    this.engine.on('loaded', (tl) => this.onTimeline(tl))
    this.engine.on('state', (p) => {
      this.playBtn.replaceChildren(icon(p ? 'pause' : 'play', 24))
      this.playBtn.setAttribute('aria-label', p ? 'Pause' : 'Play')
      this.mode?.onState?.(p)
    })
    this.engine.on('ready', () => {
      this.loading.hidden = true
      this.engine.speed = settings.progress[song.id]?.speed ?? 1
      this.refreshTools()
    })
    this.engine.on('finished', () => this.mode?.onFinished?.())
    this.playBtn.addEventListener('click', () => this.toggle())
    this.bindScrub()
    attachOrbit(this.stage, this.canvas, this.stageWrap)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(this.stageWrap)
    const part = settings.progress[song.id]?.part ?? 0
    this.engine.load({ tex: song.tex, bytes: song.bytes }, part)
    recordProgress(song.id, { lastPlayed: Date.now() })
    this.frame()
  }

  private onTimeline(tl: Timeline) {
    this.tl = tl
    this.stage.setSong(tl, this.engine.drums)
    this.stage.notes.labels = settings.labels
    this.applyOrientation()
    if (this.scale) this.stage.notes.showScale(this.scale.root, this.scale.scale)
    const part = this.engine.parts[this.engine.track]
    this.partBtn.firstChild!.textContent = part ? part.name : 'Part'
    for (const s of this.scrub.querySelectorAll('.sec')) s.remove()
    for (const b of tl.bars) {
      if (!b.section || b.index === 0) continue
      const m = h('div', { class: 'sec' })
      m.style.left = (b.tick / tl.endTick) * 100 + '%'
      this.scrub.insertBefore(m, this.fill)
    }
    this.mode?.onTimeline?.(tl)
    this.drawLoop()
  }

  applyOrientation() {
    const r = this.stageWrap.getBoundingClientRect()
    this.stage.setOrientation(r.height > r.width * 1.1, settings.lefty, !settings.lowEBottom)
  }

  private resize() {
    const r = this.stageWrap.getBoundingClientRect()
    if (!r.width || !r.height) return
    const pr = settings.quality === 'high' ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.25)
    this.stage.resize(r.width, r.height, pr)
    this.applyOrientation()
  }

  toggle() {
    if (!this.engine.ready) return toast('Still loading the sounds…')
    if (this.mode?.blocksTransport) return
    haptic()
    this.engine.toggle()
  }

  get tick() {
    return this.tickOverride ?? this.engine.tick
  }

  get endMs() {
    return this.tl ? tickToMs(this.tl.tempo, this.tl.endTick) : 0
  }

  private frame = () => {
    if (this.dead) return
    this.raf = requestAnimationFrame(this.frame)
    const tick = this.tick
    if (this.tl) {
      // Speed trainer: each time the loop wraps, nudge the speed up.
      if (this.loop?.trainer.on && this.engine.playing && tick < this.lastTick - 480) {
        const t = this.loop.trainer
        const next = Math.min(t.to, Math.round((this.engine.speed + t.step) * 100) / 100)
        if (next > this.engine.speed) {
          this.engine.speed = next
          this.refreshTools()
          toast(`Speed ${Math.round(next * 100)}%`, 1200)
        }
      }
      this.lastTick = tick
      const p = Math.min(1, tick / Math.max(1, this.tl.endTick))
      this.fill.style.width = p * 100 + '%'
      this.knob.style.left = p * 100 + '%'
      this.timeEl.textContent = `${fmtTime(tickToMs(this.tl.tempo, tick))} / ${fmtTime(this.endMs)}`
      this.scrub.setAttribute('aria-valuenow', String(Math.round(p * 100)))
    }
    this.stage.render(tick, !this.engine.playing)
    this.mode?.frame?.(tick)
  }

  private bindScrub() {
    const seekTo = (clientX: number) => {
      if (!this.tl || this.mode?.blocksTransport) return
      const r = this.scrub.getBoundingClientRect()
      const p = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
      this.engine.seek(p * this.tl.endTick)
      this.lastTick = p * this.tl.endTick
    }
    let dragging = false
    this.scrub.addEventListener('pointerdown', (e) => {
      dragging = true
      this.scrub.setPointerCapture(e.pointerId)
      seekTo(e.clientX)
    })
    this.scrub.addEventListener('pointermove', (e) => dragging && seekTo(e.clientX))
    this.scrub.addEventListener('pointerup', () => (dragging = false))
    this.scrub.addEventListener('keydown', (e) => {
      if (!this.tl) return
      const bar = barAt(this.tl.bars, this.engine.tick)
      const to = e.key === 'ArrowRight' ? bar + 1 : e.key === 'ArrowLeft' ? bar - 1 : null
      if (to === null) return
      e.preventDefault()
      const b = this.tl.bars[Math.max(0, Math.min(this.tl.bars.length - 1, to))]
      this.engine.seek(b.tick)
    })
  }

  setLoop(loop: Loop | null) {
    this.loop = loop
    if (loop && this.tl) {
      const a = this.tl.bars[loop.startBar]
      const b = this.tl.bars[loop.endBar]
      this.engine.setLoop({ start: a.tick, end: b.tick + b.dur })
      if (loop.trainer.on) this.engine.speed = loop.trainer.from
    } else this.engine.setLoop(null)
    this.drawLoop()
    this.refreshTools()
  }

  private drawLoop() {
    const tl = this.tl
    this.loopBand.hidden = !this.loop || !tl
    if (!this.loop || !tl) return
    const a = tl.bars[this.loop.startBar]
    const b = tl.bars[this.loop.endBar]
    this.loopBand.style.left = (a.tick / tl.endTick) * 100 + '%'
    this.loopBand.style.width = ((b.tick + b.dur - a.tick) / tl.endTick) * 100 + '%'
  }

  setSpeed(v: number) {
    this.engine.speed = v
    recordProgress(this.song.id, { speed: v })
    this.refreshTools()
  }

  setTrack(i: number) {
    this.engine.setTrack(i)
    recordProgress(this.song.id, { part: i })
  }

  refreshTools() {
    const t = this.toolBtns
    const set = (id: string, label: string, on = false) => {
      const b = t[id]
      if (!b) return
      b.querySelector('.lbl')!.textContent = label
      b.classList.toggle('on', on)
    }
    set('speed', `${Math.round(this.engine.speed * 100)}%`, this.engine.speed !== 1)
    set('loop', this.loop ? `Bars ${this.tl?.bars[this.loop.startBar]?.number}–${this.tl?.bars[this.loop.endBar]?.number}` : 'Loop', !!this.loop)
    set('mix', { band: 'Band', guitar: 'Solo', backing: 'Backing' }[this.mix], this.mix !== 'band')
    set('labels', { fret: 'Frets', finger: 'Fingers', none: 'No labels' }[settings.labels])
    set('scales', this.scale ? 'Scale on' : 'Scales', !!this.scale)
    set('view', { follow: 'Follow', wide: 'Wide', close: 'Close' }[settings.camera])
  }

  setShowTab(on: boolean) {
    update({ showTab: on })
    this.tabStrip.classList.toggle('hidden', !on)
  }

  async startMode(kind: 'learn' | 'play') {
    if (!this.tl || !this.engine.ready) return toast('Still loading the sounds…')
    if (this.tl.percussion) return toast('Pick a guitar or bass part first.')
    this.mode?.stop()
    this.engine.pause()
    if (kind === 'learn') {
      const { LearnMode } = await import('./learn')
      this.mode = new LearnMode(this)
    } else {
      const { PlayMode } = await import('./play')
      this.mode = new PlayMode(this)
    }
    await this.mode.start()
  }

  endMode() {
    this.mode = null
    this.tickOverride = null
    this.stage.notes.waitingBeat = null
    this.engine.setMix(this.mix)
  }

  /** Back button: close a mode first, then leave. */
  back(): boolean {
    if (this.mode) {
      this.mode.stop()
      return true
    }
    return false
  }

  destroy() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.mode?.stop()
    this.ro.disconnect()
    this.engine.destroy()
    this.stage.dispose()
    this.el.remove()
  }
}
