// Play mode: the band plays, you play the part, the microphone scores each note's timing.
import { h } from './dom'
import { icon } from './icons'
import { openSheet, toggleRow, toast } from './sheet'
import { Mic, MicDeniedError } from '../app/mic'
import { OnsetDetector, TimingJudge, type Judgement, type Target } from '../core/listen'
import { tickToMs, barAt } from '../core/timeline'
import { settings, recordProgress } from '../app/store'
import { haptic, saveVideo, shareVideo, isNative, openAppSettings } from '../app/native'
import type { Player } from './player'
import type { Mode } from './mode'

export class PlayMode implements Mode {
  blocksTransport = true
  private mic = new Mic()
  private hearing = false
  private judge: TimingJudge | null = null
  private onsets = new OnsetDetector()
  private hud!: HTMLElement
  private scoreEl!: HTMLElement
  private streakEl!: HTMLElement
  private judgeEl!: HTMLElement
  private countEl: HTMLElement | null = null
  private startTick = 0
  private endTick = 0
  private running = false
  private streak = 0
  private film = false
  private camEl: HTMLVideoElement | null = null
  private camStream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private comp: HTMLCanvasElement | null = null
  private judgeTimer = 0
  private guide = false

  constructor(private p: Player) {}

  start() {
    return new Promise<void>((resolve) => {
      openSheet(
        'Play mode',
        (close) =>
          h(
            'div',
            {},
            h('p', { class: 'hint' }, 'The band plays and you play the part on the neck. Shredline listens and scores your timing on every note. Headphones help it hear your guitar over the band.'),
            toggleRow('Film me while I play', this.film, (v) => (this.film = v)),
            toggleRow('Play my part quietly as a guide', this.guide, (v) => (this.guide = v)),
            h('button', { class: 'btn primary wide', id: 'play-go', onclick: () => ((this.armed = true), close()) }, icon('play', 20), 'Count me in'),
          ),
        {
          onClose: () => {
            if (this.armed) this.begin().then(resolve)
            else {
              this.stop()
              resolve()
            }
          },
        },
      )
    })
  }
  private armed = false

  private async begin() {
    const tl = this.p.tl!
    const loop = this.p.loop
    // Start where you are (or the loop), never in a long run of rests before the part comes in.
    const firstNote = tl.beats.length ? tl.beats[0].tick : 0
    const here = tl.bars[barAt(tl.bars, Math.max(this.p.engine.tick, firstNote))]
    const lead = here.index > 0 && here.tick >= firstNote ? here : tl.bars[Math.max(0, barAt(tl.bars, firstNote) - 1)]
    this.startTick = loop ? tl.bars[loop.startBar].tick : lead.tick
    this.endTick = loop ? tl.bars[loop.endBar].tick + tl.bars[loop.endBar].dur : tl.endTick
    if (loop) this.p.engine.setLoop(null)
    try {
      await this.mic.start()
      this.hearing = true
    } catch (e) {
      const denied = e instanceof MicDeniedError && e.message === 'denied'
      openSheet('Microphone is off', (close) =>
        h(
          'div',
          {},
          h('p', { class: 'hint' }, denied ? 'Play mode needs the microphone to score you. You can still play along without a score.' : 'No microphone found. You can still play along without a score.'),
          isNative && denied ? h('button', { class: 'btn wide', onclick: () => (openAppSettings(), close()) }, 'Open app settings') : null,
        ),
      )
    }
    if (this.film) await this.startCamera()
    this.buildHud()
    const speed = this.p.engine.speed
    const targets: Target[] = []
    for (const b of tl.beats) {
      if (b.tick < this.startTick || b.tick >= this.endTick) continue
      const ns = b.notes.filter((n) => !n.tied && !n.dead)
      if (!ns.length) continue
      targets.push({ id: b.index, ms: tickToMs(tl.tempo, b.tick) / speed, pitches: ns.flatMap((n) => [n.midi, n.midi + n.bend]) })
    }
    this.judge = new TimingJudge(targets)
    this.p.engine.setMix(this.guide ? 'band' : 'backing')
    if (this.guide && this.p.engine.score) this.p.engine.api.changeTrackVolume([this.p.engine.score.tracks[this.p.engine.track]], 0.3)
    this.p.engine.seek(this.startTick)
    await this.countIn(tl.tempo[0].bpm * speed)
    if (this.p.mode !== this) return
    this.running = true
    this.p.engine.play()
    if (this.film) this.startRecording()
  }

  private async countIn(bpm: number) {
    const beat = 60000 / bpm
    this.countEl = h('div', { class: 'countin num' })
    this.p.stageWrap.append(this.countEl)
    const ctx = new AudioContext()
    for (let n = 4; n >= 1; n--) {
      if (this.p.mode !== this) break
      this.countEl.textContent = String(n)
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = n === 4 ? 1500 : 1000
      g.gain.setValueAtTime(0.3, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08)
      o.connect(g).connect(ctx.destination)
      o.start()
      o.stop(ctx.currentTime + 0.1)
      haptic('tick')
      await new Promise((r) => setTimeout(r, beat))
    }
    ctx.close()
    this.countEl.remove()
    this.countEl = null
  }

  private buildHud() {
    this.scoreEl = h('b', { class: 'num' }, '0')
    this.streakEl = h('b', { class: 'num' }, '0')
    this.judgeEl = h('div', { class: 'judge' })
    this.hud = h(
      'div',
      { class: 'hud', role: 'region', 'aria-label': 'Play mode' },
      h(
        'div',
        { class: 'row' },
        h('div', { class: 'score-line grow' }, h('div', {}, this.scoreEl, h('span', {}, 'points')), h('div', {}, this.streakEl, h('span', {}, 'streak'))),
        this.hearing ? null : h('span', { class: 'muted' }, 'Not scoring'),
        h('button', { class: 'btn ghost', id: 'play-stop', onclick: () => this.finish() }, 'Stop'),
      ),
    )
    this.p.stageWrap.append(this.hud, this.judgeEl)
  }

  private show(j: Judgement, delta: number) {
    const words: Record<Judgement, string> = { perfect: 'Perfect', good: delta > 0 ? 'Good, a bit late' : 'Good, a bit early', ok: delta > 0 ? 'Late' : 'Early', miss: 'Missed' }
    this.judgeEl.className = 'judge show ' + j
    this.judgeEl.textContent = words[j]
    clearTimeout(this.judgeTimer)
    this.judgeTimer = window.setTimeout(() => this.judgeEl.classList.remove('show'), 380)
  }

  frame(tick: number) {
    if (!this.running || !this.judge) return
    const tl = this.p.tl!
    const speed = this.p.engine.speed
    const nowMs = tickToMs(tl.tempo, tick) / speed
    if (this.hearing) {
      const f = this.mic.read()
      const on = this.onsets.push(f)
      if (on) {
        const heardAt = nowMs - (performance.now() - on.t) - settings.latencyMs
        const hit = this.judge.onset(heardAt, on.midi)
        if (hit) {
          this.streak++
          this.show(hit.judgement, hit.deltaMs)
          if (hit.judgement === 'perfect') haptic('tick')
        }
      }
      const missed = this.judge.advance(nowMs - settings.latencyMs)
      if (missed.length) {
        this.streak = 0
        this.show('miss', 0)
      }
      this.scoreEl.textContent = String(this.judge.hits.reduce((a, h2) => a + ({ perfect: 100, good: 70, ok: 40, miss: 0 })[h2.judgement], 0))
      this.streakEl.textContent = String(this.streak)
    }
    if (this.comp) this.drawComposite()
    if (tick >= this.endTick - 1) this.finish()
  }

  onFinished() {
    if (this.running) this.finish()
  }

  // ---------- filming ----------

  private async startCamera() {
    try {
      this.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: false })
      this.camEl = h('video', { class: 'selfcam', muted: true, playsinline: true, autoplay: true }) as HTMLVideoElement
      this.camEl.srcObject = this.camStream
      this.p.stageWrap.append(this.camEl)
      await this.camEl.play().catch(() => {})
    } catch {
      this.film = false
      toast('Camera is off, so this take will not be filmed.')
    }
  }

  private startRecording() {
    const src = this.p.stage.renderer.domElement
    const portrait = src.height > src.width
    this.comp = document.createElement('canvas')
    this.comp.width = portrait ? 720 : 1280
    this.comp.height = portrait ? 1280 : 720
    const stream = this.comp.captureStream(30)
    const audio = this.mic.stream?.getAudioTracks()[0]
    if (audio) stream.addTrack(audio)
    const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
    this.recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 })
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data)
    this.recorder.start(1000)
  }

  private drawComposite() {
    const c = this.comp!
    const ctx = c.getContext('2d')!
    const src = this.p.stage.renderer.domElement
    const s = Math.max(c.width / src.width, c.height / src.height)
    ctx.drawImage(src, (c.width - src.width * s) / 2, (c.height - src.height * s) / 2, src.width * s, src.height * s)
    if (this.camEl && this.camEl.videoWidth) {
      const w = c.width * 0.3
      const hh = w * (4 / 3)
      const x = c.width - w - 24
      const y = c.height - hh - 24
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, w, hh, 10)
      ctx.clip()
      ctx.translate(x + w, y)
      ctx.scale(-1, 1)
      const vs = Math.max(w / this.camEl.videoWidth, hh / this.camEl.videoHeight)
      ctx.drawImage(this.camEl, (w - this.camEl.videoWidth * vs) / 2, (hh - this.camEl.videoHeight * vs) / 2, this.camEl.videoWidth * vs, this.camEl.videoHeight * vs)
      ctx.restore()
    }
    if (settings.watermark) {
      ctx.font = '600 22px "Barlow Condensed", sans-serif'
      ctx.fillStyle = 'rgba(236,232,225,0.7)'
      ctx.fillText('SHREDLINE', 24, 40)
    }
  }

  private async stopRecording(): Promise<{ bytes: Uint8Array; mime: string } | null> {
    const r = this.recorder
    if (!r) return null
    const done = new Promise<void>((res) => (r.onstop = () => res()))
    if (r.state !== 'inactive') r.stop()
    await done
    const mime = r.mimeType || 'video/webm'
    const blob = new Blob(this.chunks, { type: mime })
    this.recorder = null
    this.comp = null
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime }
  }

  // ---------- end ----------

  private async finish() {
    if (!this.running && !this.judge) return this.stop()
    this.running = false
    this.p.engine.pause()
    const clip = await this.stopRecording()
    const stoppedEarly = this.p.engine.tick < this.endTick - 960
    const s = this.judge?.summary(stoppedEarly)
    const judge = this.judge
    this.judge = null
    this.stop()
    if (s && this.hearing && judge && judge.hits.length) recordProgress(this.p.song.id, { best: s.accuracy })
    openSheet('Your take', (close) => {
      const body = h('div', {})
      if (s && this.hearing) {
        const off = s.avgOffsetMs
        body.append(
          h('div', { class: 'big-score num' }, `${s.accuracy}%`),
          h(
            'div',
            { class: 'results' },
            ...(
              [
                ['perfect', s.perfect],
                ['good', s.good],
                ['early/late', s.ok],
                ['missed', s.miss],
              ] as const
            ).map(([k, v]) => h('div', {}, h('b', { class: 'num' }, String(v)), h('span', {}, k))),
          ),
          h('p', { class: 'hint' }, s.perfect + s.good + s.ok === 0 ? 'No notes heard. Check that the microphone is allowed and near the guitar, or use headphones so the band does not drown it out.' : `Best streak ${s.bestStreak}. ${Math.abs(off) < 15 ? 'Your timing sits right on the beat.' : `On average you play ${Math.abs(off)} ms ${off > 0 ? 'late' : 'early'}.`}`),
        )
      } else body.append(h('p', { class: 'hint' }, 'Take finished.'))
      if (clip) {
        const ext = clip.mime.includes('mp4') ? 'mp4' : 'webm'
        const name = `shredline-${this.p.song.title.replace(/[^\w]+/g, '-').toLowerCase()}-take.${ext}`
        body.append(
          h(
            'div',
            { class: 'row' },
            h('button', { class: 'btn grow', onclick: async () => toast(await saveVideo(clip.bytes, name, clip.mime)) }, icon('download', 20), 'Save video'),
            h('button', { class: 'btn grow', onclick: () => shareVideo(clip.bytes, name, clip.mime).catch(() => toast('Sharing was cancelled')) }, icon('share', 20), 'Share'),
          ),
        )
      }
      body.append(h('button', { class: 'btn primary wide', onclick: () => (close(), this.p.startMode('play')) }, icon('restart', 20), 'Go again'))
      return body
    })
  }

  stop() {
    this.running = false
    clearTimeout(this.judgeTimer)
    this.mic.stop()
    this.camStream?.getTracks().forEach((t) => t.stop())
    this.camEl?.remove()
    this.hud?.remove()
    this.judgeEl?.remove()
    this.countEl?.remove()
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop()
    if (this.p.mode === this) {
      this.p.engine.pause()
      this.p.endMode()
      if (this.p.loop) this.p.setLoop(this.p.loop)
    }
  }
}
