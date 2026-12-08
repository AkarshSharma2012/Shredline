// Learn mode: the song waits on each note until the microphone hears it.
import { h } from './dom'
import { icon } from './icons'
import { openSheet, toast } from './sheet'
import { Mic, MicDeniedError, noteName } from '../app/mic'
import { NoteGate } from '../core/listen'
import { beatAt, type BeatEv } from '../core/timeline'
import { haptic, isNative, openAppSettings } from '../app/native'
import type { Player } from './player'
import type { Mode } from './mode'

/** "low E", "A", ... "high E": a name shared by two strings gets low/high. */
const STRING_NAMES = (tuning: number[]) => {
  const names = tuning.map((m) => noteName(m).replace(/\d/, ''))
  return names.map((n, i) => (names.filter((x) => x === n).length > 1 ? (i === names.indexOf(n) ? 'low ' : 'high ') + n : n))
}

export class LearnMode implements Mode {
  blocksTransport = true
  private mic = new Mic()
  private hearing = false
  private beats: BeatEv[] = []
  private i = 0
  private gate: NoteGate | null = null
  private hud!: HTMLElement
  private needle!: HTMLElement
  private heard!: HTMLElement
  private levelBar!: HTMLElement
  private title!: HTMLElement
  private detail!: HTMLElement
  private count!: HTMLElement
  private hint!: HTMLElement
  private waitingSince = 0
  private passedAt = 0
  private played = 0
  private endTick = Infinity

  constructor(private p: Player) {}

  async start() {
    const tl = this.p.tl!
    this.beats = tl.beats.filter((b) => b.notes.some((n) => !n.tied && !n.dead))
    if (!this.beats.length) {
      toast('This part has no notes to learn.')
      return this.stop()
    }
    const loop = this.p.loop
    const from = loop ? tl.bars[loop.startBar].tick : this.p.engine.tick
    if (loop) this.endTick = tl.bars[loop.endBar].tick + tl.bars[loop.endBar].dur
    this.i = Math.min(this.beats.length - 1, Math.max(0, beatAt(this.beats, from - 1)))
    this.buildHud()
    try {
      await this.mic.start()
      this.hearing = true
    } catch (e) {
      this.hearing = false
      this.noMic(e instanceof MicDeniedError ? e.message : 'unavailable')
    }
    this.goto(this.i)
  }

  private buildHud() {
    this.needle = h('div', { class: 'needle' })
    this.heard = h('span', { class: 'heard num' }, '')
    this.levelBar = h('i')
    this.title = h('b', {}, '')
    this.detail = h('span', { class: 'muted' }, '')
    this.count = h('span', { class: 'muted num' }, '')
    this.hint = h('p', { class: 'hint' }, 'Play the lit note. Shredline moves on when it hears it.')
    this.hud = h(
      'div',
      { class: 'hud', role: 'region', 'aria-label': 'Learn mode' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, this.title, ' ', this.detail), this.count),
      h('div', { class: 'meter', 'aria-hidden': 'true' }, h('div', { class: 'zone' }), h('div', { class: 'center' }), this.needle, this.heard),
      h('div', { class: 'level' }, this.levelBar),
      this.hint,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', id: 'learn-hear', onclick: () => this.hear() }, icon('ear', 20), 'Hear it'),
        h('button', { class: 'btn', id: 'learn-skip', onclick: () => this.pass(false) }, icon('skip', 20), 'Skip'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn ghost', id: 'learn-exit', onclick: () => this.stop() }, 'Done'),
      ),
    )
    this.p.stageWrap.append(this.hud)
  }

  private noMic(reason: string) {
    this.hint.textContent = 'No microphone, so tap "I played it" after each note.'
    const played = h('button', { class: 'btn primary', id: 'learn-played', onclick: () => this.pass(true) }, icon('check', 20), 'I played it')
    this.hud.querySelector('.row:last-child')!.prepend(played)
    openSheet('Microphone is off', (close) =>
      h(
        'div',
        {},
        h(
          'p',
          { class: 'hint' },
          reason === 'denied'
            ? 'Learn mode listens for each note through the microphone. Allow microphone access to have it check you.'
            : 'Shredline could not open a microphone on this device.',
        ),
        h(
          'div',
          { class: 'row' },
          isNative && reason === 'denied' ? h('button', { class: 'btn grow', onclick: () => (openAppSettings(), close()) }, 'Open app settings') : null,
          h('button', { class: 'btn primary grow', onclick: close }, 'Learn without it'),
        ),
      ),
    )
  }

  private goto(i: number) {
    const tl = this.p.tl!
    if (i >= this.beats.length || this.beats[i].tick >= this.endTick) return this.finish()
    this.i = i
    const beat = this.beats[i]
    const notes = beat.notes.filter((n) => !n.tied && !n.dead)
    // A bend is right when the bent pitch is reached; accept the fretted pitch too.
    const targets = notes.flatMap((n) => (n.bend > 0 ? [n.midi + n.bend, n.midi] : [n.midi]))
    this.gate = new NoteGate(targets, 50, 90)
    this.p.tickOverride = beat.tick
    this.p.stage.notes.waitingBeat = beat.index
    this.p.engine.showBeat(beat.tick)
    const names = STRING_NAMES(tl.tuning)
    const main = notes[0]
    this.title.textContent = notes.length > 1 ? `Chord: ${notes.map((n) => noteName(n.midi)).join(' ')}` : noteName(main.midi + main.bend)
    this.detail.textContent =
      notes.length > 1 ? '' : main.fret === 0 ? `· open ${names[main.string]} string` : `· ${names[main.string]} string, fret ${main.fret}${main.bend ? `, bend ${main.bend >= 2 ? 'a whole step' : 'a half step'}` : ''}`
    this.count.textContent = `${i + 1} / ${this.beats.length}`
    this.waitingSince = performance.now()
  }

  private pass(played: boolean) {
    if (played) {
      this.played++
      this.p.stage.notes.correctFlash = 1
      haptic('hit')
    }
    this.passedAt = performance.now()
    this.gate = null
    setTimeout(() => {
      this.p.stage.notes.correctFlash = 0
      if (this.p.mode === this) this.goto(this.i + 1)
    }, played ? 160 : 0)
  }

  private hear() {
    const beat = this.beats[this.i]
    if (beat) this.p.engine.playBeat(beat.ref)
    this.waitingSince = performance.now()
  }

  frame() {
    if (!this.hearing) return
    const f = this.mic.read()
    this.levelBar.style.width = Math.min(100, f.level * 600) + '%'
    if (!this.gate) return
    if (f.midi !== null) {
      const cents = Math.max(-100, Math.min(100, this.gate.offset(f.midi)))
      this.needle.style.left = 50 + cents / 2 + '%'
      this.needle.classList.toggle('good', Math.abs(cents) <= 50)
      this.heard.textContent = noteName(f.midi)
    }
    // Ignore the tail of the note just played, and anything right after pressing "Hear it".
    if (performance.now() - this.passedAt < 220) return
    if (this.gate.push(f)) this.pass(true)
    else if (performance.now() - this.waitingSince > 9000) this.hint.textContent = 'Stuck? Tap "Hear it" to listen, then try again.'
  }

  private finish() {
    const total = this.beats.length
    this.stop()
    openSheet('Nice work', (close) =>
      h(
        'div',
        {},
        h('div', { class: 'big-score num' }, `${this.played}`),
        h('p', { class: 'hint' }, `notes played${total ? ` of ${total}` : ''}. Try Play mode next to play it in time with the band.`),
        h('button', { class: 'btn primary wide', onclick: () => (close(), this.p.startMode('play')) }, 'Try Play mode'),
      ),
    )
  }

  stop() {
    this.mic.stop()
    this.hud?.remove()
    if (this.p.mode === this) this.p.endMode()
  }
}
