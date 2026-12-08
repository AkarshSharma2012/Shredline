// First-run tour: a cut-out around one control at a time, with a short note.
import { h } from './dom'

export interface Step {
  target: string // selector
  title: string
  text: string
}

export function runTour(steps: Step[], onDone: () => void) {
  const visible = steps.filter((s) => document.querySelector(s.target))
  if (!visible.length) return onDone()
  const hole = h('div', { class: 'hole' })
  const title = h('h3')
  const text = h('p')
  const count = h('span', { class: 'steps num' })
  const next = h('button', { class: 'btn primary', id: 'tour-next' }, 'Next')
  const skip = h('button', { class: 'btn ghost', id: 'tour-skip' }, 'Skip')
  const card = h('div', { class: 'card', role: 'dialog', 'aria-live': 'polite' }, title, text, h('div', { class: 'row' }, count, skip, next))
  const root = h('div', { class: 'coach' }, hole, card)
  document.body.append(root)
  let i = 0
  const end = () => {
    root.remove()
    removeEventListener('resize', place)
    onDone()
  }
  function place() {
    const s = visible[i]
    const el = document.querySelector(s.target) as HTMLElement | null
    if (!el) return go(i + 1)
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const r = el.getBoundingClientRect()
    const pad = 6
    Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' })
    title.textContent = s.title
    text.textContent = s.text
    count.textContent = `${i + 1} of ${visible.length}`
    next.textContent = i === visible.length - 1 ? 'Got it' : 'Next'
    const cw = Math.min(320, innerWidth - 24)
    const below = r.bottom + 12 + 170 < innerHeight
    card.style.left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), innerWidth - cw - 12) + 'px'
    card.style.top = below ? r.bottom + 14 + 'px' : ''
    card.style.bottom = below ? '' : innerHeight - r.top + 14 + 'px'
  }
  function go(n: number) {
    if (n >= visible.length) return end()
    i = n
    place()
  }
  next.addEventListener('click', () => go(i + 1))
  skip.addEventListener('click', end)
  addEventListener('resize', place)
  place()
}

export const LIBRARY_TOUR: Step[] = [
  { target: '.song .open', title: 'Pick a song', text: 'Start with First Chords or Night Drive. Each song shows on a 3D guitar, note by note.' },
  { target: '#open-file', title: 'Bring your own tabs', text: 'Open Guitar Pro or MIDI files, or share a tab from your browser straight to Shredline.' },
  { target: '#paste-tab', title: 'Or paste one', text: 'Copy a text tab from anywhere and paste it in.' },
]

export const PLAYER_TOUR: Step[] = [
  { target: '#play', title: 'Play', text: 'Notes light up where your fingers go. Rings close in on the next ones.' },
  { target: '#tool-speed', title: 'Slow it down', text: 'Half speed keeps the pitch. Great for fast parts.' },
  { target: '#tool-loop', title: 'Loop the hard bit', text: 'Repeat a few bars, and let the speed trainer push you up to full speed.' },
  { target: '#tool-learn', title: 'Learn mode', text: 'The song waits on each note until it hears you play it.' },
  { target: '#tool-playmode', title: 'Play mode', text: 'Play along with the band and get scored on timing. You can film yourself too.' },
  { target: '#tool-export', title: 'Make a video', text: 'Vertical, square or wide, rendered in the background.' },
]
