// App settings and the paste-a-tab sheet.
import { h } from './dom'
import { icon } from './icons'
import { openSheet, seg, toggleRow, field, toast } from './sheet'
import { settings, update, DEFAULTS } from '../app/store'
import { importText, ImportError } from '../app/importer'
import type { StoredSong } from '../app/store'

export function openSettings(actions: { replayTutorial: () => void }) {
  openSheet('Settings', (close) => {
    const latency = h('input', { type: 'range', min: '0', max: '250', step: '5', value: String(settings.latencyMs), 'aria-label': 'Microphone delay' }) as HTMLInputElement
    const latOut = h('span', { class: 'readout num' }, settings.latencyMs + ' ms')
    latency.addEventListener('input', () => {
      latOut.textContent = latency.value + ' ms'
      update({ latencyMs: Number(latency.value) })
    })
    return h(
      'div',
      {},
      field(
        'Note labels',
        seg(
          [
            { value: 'fret', label: 'Fret numbers' },
            { value: 'finger', label: 'Fingers' },
            { value: 'none', label: 'None' },
          ],
          settings.labels,
          (v) => update({ labels: v }),
        ),
      ),
      toggleRow('Low E string at the bottom', settings.lowEBottom, (v) => update({ lowEBottom: v })),
      toggleRow('Left-handed', settings.lefty, (v) => update({ lefty: v })),
      toggleRow('Vibrate on taps and hits', settings.haptics, (v) => update({ haptics: v })),
      toggleRow('Shredline tag on videos', settings.watermark, (v) => update({ watermark: v })),
      field(
        'Graphics',
        seg(
          [
            { value: 'high', label: 'Full detail' },
            { value: 'low', label: 'Battery saver' },
          ],
          settings.quality,
          (v) => update({ quality: v }),
        ),
      ),
      field('Play mode microphone delay', h('div', { class: 'row' }, h('div', { class: 'grow' }, latency), latOut), h('p', { class: 'hint' }, 'If Play mode calls you late when you are on the beat, raise this. Bluetooth headphones usually need 150 ms or more.')),
      h('button', { class: 'btn', onclick: () => (close(), actions.replayTutorial()) }, icon('info', 20), 'Show the tour again'),
      h(
        'button',
        {
          class: 'btn ghost',
          onclick: () => {
            update({ ...structuredClone(DEFAULTS), favourites: settings.favourites, progress: settings.progress, tutorialDone: true, playerTourDone: true })
            toast('Settings reset')
            close()
          },
        },
        'Reset settings',
      ),
      h(
        'p',
        { class: 'hint' },
        'Shredline is free and open source (MIT). It collects nothing and works offline. Tab engine: alphaTab (MPL-2.0). Sounds: Sonivox (Apache-2.0). 3D: three.js (MIT). Fonts: Barlow (OFL).',
      ),
    )
  })
}

export function openPaste(onDone: (s: StoredSong) => void) {
  openSheet('Paste a tab', (close) => {
    const title = h('input', { type: 'text', placeholder: 'Song name', 'aria-label': 'Song name', maxlength: '80' }) as HTMLInputElement
    const tempo = h('input', { type: 'number', value: '100', min: '30', max: '300', 'aria-label': 'Tempo in BPM' }) as HTMLInputElement
    const text = h('textarea', {
      'aria-label': 'Tab text',
      spellcheck: 'false',
      placeholder: 'e|-----0---3---|\nB|---1-----0---|\nG|-2-----------|\nD|-------------|\nA|-------------|\nE|-------------|',
    }) as HTMLTextAreaElement
    const err = h('p', { class: 'error', role: 'alert' })
    const go = h('button', { class: 'btn primary wide', id: 'paste-go' }, 'Play it') as HTMLButtonElement
    const paste = h('button', { class: 'btn', type: 'button' }, icon('paste', 18), 'Paste from clipboard')
    paste.addEventListener('click', async () => {
      try {
        text.value = await navigator.clipboard.readText()
      } catch {
        toast('Long-press in the box and choose Paste')
      }
    })
    go.addEventListener('click', async () => {
      err.textContent = ''
      if (!text.value.trim()) {
        err.textContent = 'Paste the tab first.'
        return
      }
      go.disabled = true
      try {
        const bpm = Math.min(300, Math.max(30, Number(tempo.value) || 100))
        const song = await importText(text.value, title.value.trim() || 'Pasted tab', bpm)
        close()
        onDone(song)
      } catch (e) {
        err.textContent = e instanceof ImportError ? e.message : 'Something went wrong reading that tab.'
      } finally {
        go.disabled = false
      }
    })
    return h(
      'div',
      {},
      h('div', { class: 'row' }, h('div', { class: 'grow field' }, h('label', {}, 'Name'), title), h('div', { class: 'field', style: 'width:96px' }, h('label', {}, 'Tempo (BPM)'), tempo)),
      h('div', { class: 'field' }, h('div', { class: 'row' }, h('label', { class: 'grow muted' }, 'Tab'), paste), text),
      h('p', { class: 'hint' }, 'Text tabs have no rhythm, so Shredline times the notes from their spacing. Bends (7b9), slides (5/7), hammer-ons (5h7) and pull-offs come through.'),
      err,
      go,
    )
  })
}
