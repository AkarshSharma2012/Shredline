// Practice tool sheets for the player.
import { h } from './dom'
import { openSheet, seg, toggleRow, field, toast } from './sheet'
import { settings, update } from '../app/store'
import { TONES } from '../app/engine'
import { KEYS, SCALES, guessKey } from '../core/scales'
import { FINISHES, FRETBOARDS, HARDWARE, STAGES, EFFECTS, type StageId } from '../stage/looks'
import { haptic } from '../app/native'
import { barAt } from '../core/timeline'
import { savePhoto } from './photo'
import type { Player } from './player'

export function partSheet(p: Player) {
  openSheet('Part', (close) => {
    const list = h('div', { class: 'list' })
    for (const part of p.engine.parts) {
      const b = h(
        'button',
        { 'aria-pressed': String(part.index === p.engine.track) },
        h('span', { class: 'grow' }, part.name),
        h('small', {}, part.percussion ? 'Drums' : `${part.strings} strings`),
      )
      b.addEventListener('click', () => {
        if (part.percussion) return toast('Drums play along, but there is nothing to show on a guitar neck.')
        p.setTrack(part.index)
        haptic()
        close()
      })
      list.append(b)
    }
    return h('div', {}, list, h('p', { class: 'hint' }, 'The neck shows the part you pick. The rest of the band keeps playing.'))
  })
}

export function speedSheet(p: Player) {
  openSheet('Speed', () => {
    const readout = h('span', { class: 'readout num' }, Math.round(p.engine.speed * 100) + '%')
    const range = h('input', { type: 'range', min: '25', max: '150', step: '5', value: String(Math.round(p.engine.speed * 100)), 'aria-label': 'Speed percent' }) as HTMLInputElement
    const apply = (v: number) => {
      range.value = String(v)
      readout.textContent = v + '%'
      p.setSpeed(v / 100)
    }
    range.addEventListener('input', () => apply(Number(range.value)))
    return h(
      'div',
      {},
      h('div', { class: 'row' }, h('div', { class: 'grow' }, range), readout),
      seg([50, 75, 90, 100].map((v) => ({ value: v, label: v + '%' })), Math.round(p.engine.speed * 100), apply),
      h('p', { class: 'hint' }, 'The tempo changes, the pitch stays where it is.'),
    )
  })
}

export function loopSheet(p: Player) {
  const tl = p.tl
  if (!tl) return
  openSheet('Loop', (close) => {
    const cur = barAt(tl.bars, p.engine.tick)
    const loop = p.loop ?? { startBar: cur, endBar: Math.min(tl.bars.length - 1, cur + 1), trainer: { on: false, from: 0.6, step: 0.05, to: 1 } }
    const opt = (sel: number) =>
      tl.bars.map((b) => {
        const o = h('option', { value: String(b.index) }, `Bar ${b.number}${b.section ? ' · ' + b.section : ''}`)
        if (b.index === sel) o.setAttribute('selected', '')
        return o
      })
    const from = h('select', { 'aria-label': 'First bar' }, ...opt(loop.startBar)) as HTMLSelectElement
    const to = h('select', { 'aria-label': 'Last bar' }, ...opt(loop.endBar)) as HTMLSelectElement
    let trainer = { ...loop.trainer }
    const trainerFrom = h('input', { type: 'range', min: '30', max: '95', step: '5', value: String(Math.round(trainer.from * 100)), 'aria-label': 'Start speed' }) as HTMLInputElement
    const trainerOut = h('span', { class: 'readout num' }, Math.round(trainer.from * 100) + '%')
    trainerFrom.addEventListener('input', () => {
      trainer.from = Number(trainerFrom.value) / 100
      trainerOut.textContent = trainerFrom.value + '%'
    })
    const trainerBox = h('div', { class: 'field', hidden: !trainer.on }, h('span', { class: 'label' }, 'Start at, then add 5% each clean pass up to 100%'), h('div', { class: 'row' }, h('div', { class: 'grow' }, trainerFrom), trainerOut))
    const apply = () => {
      let a = Number(from.value)
      let b = Number(to.value)
      if (b < a) [a, b] = [b, a]
      p.setLoop({ startBar: a, endBar: b, trainer })
      if (!p.engine.playing) p.engine.play()
      close()
    }
    return h(
      'div',
      {},
      h('div', { class: 'row' }, h('div', { class: 'grow field' }, h('label', {}, 'From'), from), h('div', { class: 'grow field' }, h('label', {}, 'To'), to)),
      seg(
        [1, 2, 4].map((n) => ({ value: n, label: n === 1 ? 'This bar' : `${n} bars` })),
        0,
        (n) => {
          from.value = String(cur)
          to.value = String(Math.min(tl.bars.length - 1, cur + n - 1))
        },
      ),
      toggleRow('Speed trainer', trainer.on, (on) => {
        trainer = { ...trainer, on }
        trainerBox.hidden = !on
      }),
      trainerBox,
      h(
        'div',
        { class: 'row' },
        p.loop ? h('button', { class: 'btn grow', onclick: () => (p.setLoop(null), close()) }, 'Stop looping') : null,
        h('button', { class: 'btn primary grow', id: 'loop-go', onclick: apply }, 'Loop these bars'),
      ),
    )
  })
}

export function mixSheet(p: Player) {
  openSheet('Mix', (close) =>
    h(
      'div',
      {},
      h(
        'div',
        { class: 'list' },
        ...(
          [
            ['band', 'Full band', 'Every part in the file'],
            ['guitar', 'Just this part', 'Hear only what the neck shows'],
            ['backing', 'Backing track', 'Everything except this part, so you play it'],
          ] as const
        ).map(([v, name, note]) => {
          const b = h('button', { 'aria-pressed': String(p.mix === v) }, h('span', { class: 'grow' }, name, h('br'), h('small', {}, note)))
          b.addEventListener('click', () => {
            p.mix = v
            p.engine.setMix(v)
            p.refreshTools()
            haptic()
            close()
          })
          return b
        }),
      ),
      toggleRow('Metronome click', false, (on) => (p.engine.metronome = on)),
    ),
  )
}

export function toneSheet(p: Player) {
  openSheet('Tone', (close) => {
    const list = h('div', { class: 'list' })
    for (const t of TONES) {
      const b = h('button', { 'aria-pressed': String(p.engine.tone === t.program) }, h('span', { class: 'grow' }, t.name))
      b.addEventListener('click', () => {
        p.engine.setTone(t.program)
        haptic()
        close()
        toast(`${t.name} tone`)
      })
      list.append(b)
    }
    return h('div', {}, list)
  })
}

export function labelSheet(p: Player) {
  openSheet('Note labels', () =>
    h(
      'div',
      {},
      seg(
        [
          { value: 'fret', label: 'Fret numbers' },
          { value: 'finger', label: 'Fingers' },
          { value: 'none', label: 'None' },
        ],
        settings.labels,
        (v) => {
          update({ labels: v })
          p.stage.notes.labels = v
          p.refreshTools()
        },
      ),
      h('p', { class: 'hint' }, 'Fingers: 1 index, 2 middle, 3 ring, 4 little, O open string.'),
    ),
  )
}

export function scaleSheet(p: Player) {
  const tl = p.tl
  if (!tl) return
  const guess = guessKey(tl.notes.map((n) => n.midi))
  const cur = p.scale ?? { root: guess.root, scale: guess.minor ? 'minorPent' : 'majorPent' }
  openSheet('Scales on the neck', () => {
    const key = h('select', { 'aria-label': 'Key' }, ...KEYS.map((k, i) => h('option', { value: String(i), selected: i === cur.root }, k))) as HTMLSelectElement
    const sc = h('select', { 'aria-label': 'Scale' }, ...Object.entries(SCALES).map(([id, s]) => h('option', { value: id, selected: id === cur.scale }, s.name))) as HTMLSelectElement
    const apply = () => {
      p.scale = { root: Number(key.value), scale: sc.value }
      p.stage.notes.showScale(p.scale.root, p.scale.scale)
      p.refreshTools()
    }
    key.addEventListener('change', apply)
    sc.addEventListener('change', apply)
    const show = toggleRow('Show on the neck', !!p.scale, (on) => {
      if (on) apply()
      else {
        p.scale = null
        p.stage.notes.showScale(null)
        p.refreshTools()
      }
    })
    return h(
      'div',
      {},
      show,
      h('div', { class: 'row' }, h('div', { class: 'grow field' }, h('label', {}, 'Key'), key), h('div', { class: 'grow field' }, h('label', {}, 'Scale'), sc)),
      h('p', { class: 'hint' }, `This song looks like ${KEYS[guess.root]} ${guess.minor ? 'minor' : 'major'}. Roots are ringed.`),
    )
  })
}

export function viewSheet(p: Player) {
  openSheet('View', () =>
    h(
      'div',
      {},
      field(
        'Camera',
        seg(
          [
            { value: 'follow', label: 'Follow' },
            { value: 'close', label: 'Close' },
            { value: 'wide', label: 'Whole guitar' },
          ],
          settings.camera,
          (v) => {
            update({ camera: v })
            p.stage.cameraMode = v
            p.refreshTools()
          },
        ),
      ),
      toggleRow('Show the tab', settings.showTab, (on) => p.setShowTab(on)),
      toggleRow('Low E string at the bottom', settings.lowEBottom, (on) => {
        update({ lowEBottom: on })
        p.applyOrientation()
      }),
      toggleRow('Left-handed', settings.lefty, (on) => {
        update({ lefty: on })
        p.applyOrientation()
      }),
    ),
  )
}

export function lookSheet(p: Player) {
  openSheet('Look', () => {
    const look = structuredClone(settings.look)
    const save = () => {
      update({ look: structuredClone(look) })
      p.stage.setLook(look)
    }
    const swatches = h('div', { class: 'swatches' })
    const drawSwatches = () => {
      swatches.replaceChildren(
        ...FINISHES.map((f) => {
          const b = h('button', { class: 'swatch', 'aria-pressed': String(!look.customColor && look.finish === f.id) }, h('i'), f.name)
          const i = b.querySelector('i')!
          i.style.background = f.texture === 'acrylic' ? `linear-gradient(135deg, ${f.color}55 0%, ${f.color}22 45%, rgba(255,255,255,0.5) 50%, ${f.color}33 56%, ${f.color}66 100%)` : f.texture === 'burst' ? 'radial-gradient(circle at 55% 50%, #d98a2c 15%, #8a2414 55%, #1a0605 95%)' : f.texture === 'tiger' ? 'repeating-linear-gradient(95deg, #c98a3a 0 6px, #e0a95a 6px 9px)' : f.color
          b.addEventListener('click', () => {
            look.finish = f.id
            look.customColor = null
            save()
            drawSwatches()
            haptic()
          })
          return b
        }),
      )
    }
    drawSwatches()
    const custom = h('input', { type: 'color', value: look.customColor ?? '#2b5d4a', 'aria-label': 'Custom colour' }) as HTMLInputElement
    custom.style.cssText = 'width:44px;height:36px;padding:0;border:1px solid var(--border-strong);border-radius:6px;background:none'
    custom.addEventListener('input', () => {
      look.customColor = custom.value
      save()
      drawSwatches()
    })
    const photo = h('input', { type: 'file', accept: 'image/*', hidden: true }) as HTMLInputElement
    photo.addEventListener('change', () => {
      const f = photo.files?.[0]
      if (!f) return
      savePhoto(f)
        .then((img) => {
          p.stage.setPhoto(img)
          look.stage = 'photo'
          save()
          stageSeg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === 'photo')))
        })
        .catch((e) => toast(e.message))
    })
    const stageSeg = h('div', { class: 'list' })
    for (const s of STAGES) {
      const b = h('button', { 'data-v': s.id, 'aria-pressed': String(look.stage === s.id) }, h('span', { class: 'grow' }, s.name, h('br'), h('small', {}, s.note)))
      b.addEventListener('click', () => {
        if (s.id === 'photo') return photo.click()
        look.stage = s.id as StageId
        save()
        stageSeg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.v === s.id)))
      })
      stageSeg.append(b)
    }
    return h(
      'div',
      {},
      field('Finish', swatches, h('div', { class: 'row' }, custom, h('span', { class: 'hint' }, 'Or pick any colour'))),
      field('Fretboard', seg(FRETBOARDS.map((f) => ({ value: f.id as string, label: f.name })), look.fretboard, (v) => ((look.fretboard = v), save()))),
      field('Hardware', seg(HARDWARE.map((f) => ({ value: f.id as string, label: f.name })), look.hardware, (v) => ((look.hardware = v), save()))),
      field('Stage', stageSeg, photo),
      field('Effects', ...EFFECTS.map((e) => toggleRow(e.name, look.effects[e.id], (on) => ((look.effects[e.id] = on), save())))),
    )
  })
}

export async function exportSheet(p: Player) {
  const { openExport } = await import('./export')
  openExport(p)
}

