// Look around the guitar: drag to orbit the spot that's playing, pinch or scroll to zoom,
// double-tap (or the Reset button) to glide back. A short coast after a flick gives it weight.
import type { Stage } from '../stage/stage'
import { h } from './dom'
import { icon } from './icons'

const YAW = 1.9
const PITCH_UP = 1.05
const PITCH_DOWN = 0.9

export function attachOrbit(stage: Stage, surface: HTMLElement, wrap: HTMLElement) {
  const o = stage.orbit
  const pts = new Map<number, { x: number; y: number }>()
  let pinch = 0
  let vx = 0
  let vy = 0
  let coast = 0
  let anim = 0
  let lastTap = 0
  let moved = 0

  const reset = h('button', { class: 'btn view-reset', id: 'view-reset', hidden: true, 'aria-label': 'Reset the view' }, icon('restart', 18), 'Reset view')
  wrap.append(reset)
  const sync = () => {
    reset.hidden = Math.abs(o.yaw) < 0.02 && Math.abs(o.pitch) < 0.02 && Math.abs(o.zoom - 1) < 0.02
  }
  const clamp = () => {
    o.yaw = Math.max(-YAW, Math.min(YAW, o.yaw))
    o.pitch = Math.max(-PITCH_DOWN, Math.min(PITCH_UP, o.pitch))
    o.zoom = Math.max(0.35, Math.min(2.6, o.zoom))
    sync()
  }
  const stopAnims = () => {
    cancelAnimationFrame(coast)
    cancelAnimationFrame(anim)
  }
  const glideHome = () => {
    stopAnims()
    const from = { ...o }
    const t0 = performance.now()
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / 320)
      const e = 1 - (1 - t) ** 3
      o.yaw = from.yaw * (1 - e)
      o.pitch = from.pitch * (1 - e)
      o.zoom = from.zoom + (1 - from.zoom) * e
      sync()
      if (t < 1) anim = requestAnimationFrame(step)
    }
    anim = requestAnimationFrame(step)
  }
  reset.addEventListener('click', glideHome)

  surface.addEventListener('pointerdown', (e) => {
    stopAnims()
    surface.setPointerCapture(e.pointerId)
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    moved = 0
    vx = vy = 0
    if (pts.size === 2) {
      const [a, b] = [...pts.values()]
      pinch = Math.hypot(a.x - b.x, a.y - b.y)
    }
  })
  surface.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    moved += Math.abs(dx) + Math.abs(dy)
    if (pts.size === 1) {
      vx = dx
      vy = dy
      o.yaw -= dx * 0.0065
      o.pitch += dy * 0.0055
      clamp()
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch > 0) o.zoom *= pinch / dist
      pinch = dist
      clamp()
    }
  })
  const up = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return
    pts.delete(e.pointerId)
    pinch = 0
    if (pts.size) return
    // Double tap without dragging: go home.
    const now = performance.now()
    if (moved < 6) {
      if (now - lastTap < 320) glideHome()
      lastTap = now
      return
    }
    // Coast after a flick.
    const step = () => {
      vx *= 0.9
      vy *= 0.9
      o.yaw -= vx * 0.0065
      o.pitch += vy * 0.0055
      clamp()
      if (Math.abs(vx) + Math.abs(vy) > 0.3) coast = requestAnimationFrame(step)
    }
    coast = requestAnimationFrame(step)
  }
  surface.addEventListener('pointerup', up)
  surface.addEventListener('pointercancel', up)
  surface.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      o.zoom *= Math.exp(e.deltaY * 0.0012)
      clamp()
    },
    { passive: false },
  )
  return { reset: glideHome }
}
