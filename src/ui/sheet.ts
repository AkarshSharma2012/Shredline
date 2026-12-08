import { h } from './dom'
import { icon } from './icons'

let current: { close: () => void } | null = null

/** Bottom sheet on phones, centred panel on wide screens. One at a time. */
export function openSheet(title: string, body: HTMLElement | ((close: () => void) => HTMLElement), opts: { onClose?: () => void } = {}) {
  current?.close()
  const scrim = h('div', { class: 'scrim' })
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Close' }, icon('close'))
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title })
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    scrim.classList.remove('open')
    sheet.classList.remove('open')
    setTimeout(() => {
      scrim.remove()
      sheet.remove()
    }, 170)
    if (current?.close === close) current = null
    opts.onClose?.()
  }
  const content = typeof body === 'function' ? body(close) : body
  content.classList.add('sheet-body')
  sheet.append(h('div', { class: 'sheet-head' }, h('h2', {}, title), closeBtn), content)
  scrim.addEventListener('click', close)
  closeBtn.addEventListener('click', close)
  document.body.append(scrim, sheet)
  requestAnimationFrame(() => {
    scrim.classList.add('open')
    sheet.classList.add('open')
  })
  current = { close }
  return close
}

export function closeSheet() {
  if (!current) return false
  current.close()
  return true
}

let toastTimer = 0
export function toast(msg: string, ms = 2600) {
  let el = document.querySelector<HTMLElement>('.toast')
  if (!el) {
    el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' })
    document.body.append(el)
  }
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), ms)
}

/** Segmented control. */
export function seg<T extends string | number>(options: { value: T; label: string }[], value: T, onChange: (v: T) => void) {
  const wrap = h('div', { class: 'seg', role: 'group' })
  const render = (v: T) => {
    for (const b of wrap.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === String(v)))
  }
  for (const o of options) {
    const b = h('button', { 'data-v': String(o.value), type: 'button' }, o.label)
    b.addEventListener('click', () => {
      render(o.value)
      onChange(o.value)
    })
    wrap.append(b)
  }
  render(value)
  return wrap
}

export function toggleRow(label: string, value: boolean, onChange: (v: boolean) => void) {
  const input = h('input', { type: 'checkbox', class: 'switch', role: 'switch' }) as HTMLInputElement
  input.checked = value
  input.addEventListener('change', () => onChange(input.checked))
  return h('label', { class: 'toggle-row' }, h('span', {}, label), input)
}

export function field(label: string, ...kids: (Node | string)[]) {
  return h('div', { class: 'field' }, h('span', { class: 'label' }, label), ...kids)
}
