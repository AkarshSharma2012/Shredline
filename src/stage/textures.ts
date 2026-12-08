// Procedural textures, drawn once on canvases. Nothing here is a photo or a borrowed asset.
import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function canvasTex(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, r: () => number) => void, srgb = true) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  draw(ctx, rng(key.length * 7919 + w))
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

/** Long-grain wood for necks and fretboards. Grain runs along x. */
export function woodTexture(kind: 'rosewood' | 'ebony' | 'maple' | 'mahogany') {
  const base = { rosewood: '#3a2117', ebony: '#141110', maple: '#d8b47c', mahogany: '#5a2a18' }[kind]
  const line = { rosewood: 'rgba(15,6,3,', ebony: 'rgba(40,34,30,', maple: 'rgba(150,100,50,', mahogany: 'rgba(30,10,4,' }[kind]
  return canvasTex('wood-' + kind, 1024, 128, (ctx, r) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 1024, 128)
    for (let i = 0; i < 140; i++) {
      const y = r() * 128
      const a = 0.08 + r() * 0.22
      ctx.strokeStyle = line + a + ')'
      ctx.lineWidth = 0.5 + r() * 1.6
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= 1024; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.004 + i) * 2.5 + (r() - 0.5) * 1.2)
      ctx.stroke()
    }
    // pores
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = line + (0.15 + r() * 0.25) + ')'
      ctx.fillRect(r() * 1024, r() * 128, 2 + r() * 5, 0.8)
    }
  })
}

/** Figured maple stripes ("flame"), used under translucent finishes. */
function flame(ctx: CanvasRenderingContext2D, r: () => number, w: number, h: number, alpha: number) {
  for (let i = 0; i < 90; i++) {
    const x = r() * w
    const width = 4 + r() * 14
    const g = ctx.createLinearGradient(x - width, 0, x + width, 0)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.5, `rgba(255,235,200,${alpha * (0.4 + r() * 0.6)})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.save()
    ctx.translate(x, h / 2)
    ctx.rotate((r() - 0.5) * 0.25)
    ctx.translate(-x, -h / 2)
    ctx.fillRect(x - width, 0, width * 2, h)
    ctx.restore()
  }
}

/** Body top texture for a finish. UVs map the body's bounding box. */
export function finishTexture(id: string, color: string) {
  return canvasTex('finish-' + id + color, 1024, 768, (ctx, r) => {
    const w = 1024
    const h = 768
    if (id === 'burst' || id === 'tiger') {
      ctx.fillStyle = id === 'burst' ? '#c8791f' : '#c98a3a'
      ctx.fillRect(0, 0, w, h)
      flame(ctx, r, w, h, id === 'tiger' ? 0.35 : 0.2)
      if (id === 'burst') {
        const g = ctx.createRadialGradient(w * 0.55, h / 2, h * 0.12, w * 0.55, h / 2, w * 0.62)
        g.addColorStop(0, 'rgba(230,150,50,0)')
        g.addColorStop(0.45, 'rgba(150,40,15,0.55)')
        g.addColorStop(0.75, 'rgba(60,8,4,0.92)')
        g.addColorStop(1, 'rgba(18,4,2,1)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
      } else {
        const g = ctx.createRadialGradient(w * 0.55, h / 2, h * 0.2, w * 0.55, h / 2, w * 0.7)
        g.addColorStop(0, 'rgba(0,0,0,0)')
        g.addColorStop(1, 'rgba(60,25,5,0.6)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
      }
    } else {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, w, h)
      // Very soft edge darkening so solid colours read as lacquered wood, not flat plastic.
      const g = ctx.createRadialGradient(w * 0.55, h / 2, h * 0.3, w * 0.55, h / 2, w * 0.75)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.28)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
  })
}

/** Metallic flake normal-ish roughness map for sparkle finishes. */
export function flakeTexture() {
  return canvasTex(
    'flake',
    512,
    512,
    (ctx, r) => {
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 26000; i++) {
        const v = Math.floor(60 + r() * 140)
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(r() * 512, r() * 512, 1.4, 1.4)
      }
    },
    false,
  )
}

/** Headstock brand plate: the app name engraved in silver on transparent. */
export function logoTexture() {
  return canvasTex('logo', 512, 128, (ctx) => {
    ctx.clearRect(0, 0, 512, 128)
    ctx.font = '700 78px "Barlow Condensed", "Arial Narrow", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const g = ctx.createLinearGradient(0, 20, 0, 108)
    g.addColorStop(0, '#f4f1ea')
    g.addColorStop(0.5, '#a9a59c')
    g.addColorStop(1, '#e2ddd2')
    ctx.fillStyle = g
    ctx.save()
    ctx.translate(256, 66)
    ctx.scale(1, 1)
    ctx.fillText('SHREDLINE', 0, 0)
    ctx.restore()
  })
}

/** Text label for a note marker. */
export function labelTexture(text: string, fg = '#fff7ec', size = 128) {
  return canvasTex('label-' + text + fg, size, size, (ctx) => {
    ctx.clearRect(0, 0, size, size)
    ctx.font = `700 ${Math.round(size * (text.length > 2 ? 0.42 : 0.62))}px "Barlow Condensed", "Arial Narrow", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = fg
    ctx.fillText(text, size / 2, size / 2 + size * 0.04)
  })
}

/** Soft round dot used for bokeh, sparks and embers. */
export function dotTexture() {
  return canvasTex('dot', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
}

/** Disc with a crisp edge, for out-of-focus stage lights. */
export function bokehTexture() {
  return canvasTex('bokeh', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 62)
    g.addColorStop(0, 'rgba(255,255,255,0.55)')
    g.addColorStop(0.82, 'rgba(255,255,255,0.7)')
    g.addColorStop(0.94, 'rgba(255,255,255,0.95)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(64, 64, 62, 0, Math.PI * 2)
    ctx.fill()
  })
}

/** Backdrop walls. */
export function wallTexture(kind: 'brick' | 'slats' | 'curtain') {
  return canvasTex('wall-' + kind, 1024, 1024, (ctx, r) => {
    if (kind === 'brick') {
      ctx.fillStyle = '#1b1210'
      ctx.fillRect(0, 0, 1024, 1024)
      const bh = 34
      const bw = 92
      for (let row = 0; row < 1024 / bh + 1; row++) {
        const off = row % 2 ? bw / 2 : 0
        for (let x = -bw; x < 1024 + bw; x += bw) {
          const v = 40 + r() * 28
          ctx.fillStyle = `rgb(${v + 22},${v * 0.55},${v * 0.42})`
          ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4)
          ctx.fillStyle = `rgba(0,0,0,${r() * 0.35})`
          ctx.fillRect(x + off + 2 + r() * 40, row * bh + 2, 20 + r() * 40, bh - 4)
        }
      }
    } else if (kind === 'slats') {
      ctx.fillStyle = '#120d0a'
      ctx.fillRect(0, 0, 1024, 1024)
      for (let x = 0; x < 1024; x += 32) {
        const v = 48 + r() * 20
        ctx.fillStyle = `rgb(${v},${v * 0.68},${v * 0.45})`
        ctx.fillRect(x + 4, 0, 22, 1024)
      }
    } else {
      for (let x = 0; x < 1024; x++) {
        const v = 14 + Math.sin(x * 0.06) * 8 + Math.sin(x * 0.013) * 6
        ctx.fillStyle = `rgb(${v + 6},${v * 0.5},${v * 0.5})`
        ctx.fillRect(x, 0, 1, 1024)
      }
    }
  })
}

export function photoTexture(img: HTMLImageElement) {
  const c = document.createElement('canvas')
  const w = 1280
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w) || 720
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.filter = 'blur(3px) brightness(0.55) saturate(0.9)'
  ctx.drawImage(img, 0, 0, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
