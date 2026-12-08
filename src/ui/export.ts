// Video export sheet and the background progress card.
import { h } from './dom'
import { icon } from './icons'
import { openSheet, seg, toggleRow, field, toast } from './sheet'
import { settings, update } from '../app/store'
import { saveVideo, shareVideo } from '../app/native'
import { renderVideo, ExportCancelled, type Aspect } from '../app/video'
import { currentPhoto } from './photo'
import { tickToMs } from '../core/timeline'
import type { Player } from './player'

let running = false

export function openExport(p: Player) {
  const tl = p.tl
  if (!tl) return
  if (running) return toast('A video is already rendering.')
  let aspect: Aspect = '9:16'
  let height: 720 | 1080 = 1080
  let fps: 30 | 60 = 60
  let useLoop = !!p.loop
  let guitarOnly = p.mix === 'guitar'
  openSheet('Make a video', (close) => {
    const lenNote = h('p', { class: 'hint' })
    const updateLen = () => {
      const r = useLoop && p.loop ? loopRange(p) : null
      const ms = r ? tickToMs(tl.tempo, r.end) - tickToMs(tl.tempo, r.start) : tickToMs(tl.tempo, tl.endTick)
      lenNote.textContent = `${Math.round(ms / 1000)} s of video. It renders in the background, so you can keep playing.`
    }
    updateLen()
    return h(
      'div',
      {},
      field('Shape', seg<Aspect>([{ value: '9:16', label: 'Vertical' }, { value: '1:1', label: 'Square' }, { value: '16:9', label: 'Wide' }], aspect, (v) => (aspect = v))),
      field('Quality', seg<number>([{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }], height, (v) => (height = v as 720 | 1080))),
      field('Frame rate', seg<number>([{ value: 30, label: '30 fps' }, { value: 60, label: '60 fps' }], fps, (v) => (fps = v as 30 | 60))),
      p.loop ? toggleRow('Only the looped bars', useLoop, (v) => ((useLoop = v), updateLen())) : null,
      toggleRow('Guitar only (no band)', guitarOnly, (v) => (guitarOnly = v)),
      toggleRow('Small Shredline tag in the corner', settings.watermark, (v) => update({ watermark: v })),
      lenNote,
      h(
        'button',
        {
          class: 'btn primary wide',
          id: 'export-go',
          onclick: () => {
            close()
            start(p, { aspect, height, fps, range: useLoop && p.loop ? loopRange(p) : null, guitarOnly })
          },
        },
        icon('film', 20),
        'Render video',
      ),
    )
  })
}

function loopRange(p: Player) {
  const tl = p.tl!
  const l = p.loop!
  return { start: tl.bars[l.startBar].tick, end: tl.bars[l.endBar].tick + tl.bars[l.endBar].dur }
}

async function start(p: Player, o: { aspect: Aspect; height: 720 | 1080; fps: 30 | 60; range: { start: number; end: number } | null; guitarOnly: boolean }) {
  running = true
  const signal = { cancelled: false }
  const pct = h('span', { class: 'num' }, '0%')
  const bar = h('i')
  const cancel = h('button', { class: 'btn ghost', onclick: () => (signal.cancelled = true) }, 'Cancel')
  const card = h(
    'div',
    { class: 'job', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'row' }, h('b', { class: 'grow' }, 'Rendering video'), pct),
    h('div', { class: 'bar' }, bar),
    h('div', { class: 'row' }, h('span', { class: 'grow muted' }, p.song.title), cancel),
  )
  document.body.append(card)
  const part = p.engine.parts[p.engine.track]?.name ?? ''
  try {
    const out = await renderVideo(
      p.engine,
      p.tl!,
      p.engine.drums,
      {
        ...o,
        watermark: settings.watermark,
        look: settings.look,
        photo: currentPhoto(),
        labels: settings.labels,
        camera: settings.camera,
        lefty: settings.lefty,
        lowEBottom: settings.lowEBottom,
        title: p.song.title,
        part,
      },
      (f) => {
        pct.textContent = Math.round(f * 100) + '%'
        bar.style.width = f * 100 + '%'
      },
      signal,
    )
    const name = `shredline-${p.song.title.replace(/[^\w]+/g, '-').toLowerCase()}-${o.aspect.replace(':', 'x')}.${out.ext}`
    card.replaceChildren(
      h('div', { class: 'row' }, h('b', { class: 'grow' }, 'Video ready'), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => card.remove() }, icon('close', 18))),
      h('span', { class: 'muted' }, `${(out.bytes.length / 1048576).toFixed(1)} MB · ${o.height}p · ${o.fps} fps`),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn grow', id: 'export-save', onclick: async () => toast(await saveVideo(out.bytes, name, out.mime).catch(() => 'Could not save the video')) }, icon('download', 18), 'Save'),
        h('button', { class: 'btn primary grow', onclick: () => shareVideo(out.bytes, name, out.mime).catch(() => toast('Sharing was cancelled')) }, icon('share', 18), 'Share'),
      ),
    )
  } catch (e) {
    card.remove()
    if (e instanceof ExportCancelled) toast('Video cancelled')
    else toast('The video could not be made: ' + ((e as Error).message || 'unknown error'), 5000)
  } finally {
    running = false
  }
}
