// Music-reactive effects. Each one is a pure function of song time plus the hits so far,
// seeded per event, so a frame at time t always looks the same (live or exported).
import * as THREE from 'three'
import { dotTexture } from './textures'

const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export interface HitEvent {
  ms: number // song time
  pos: THREE.Vector3 // world position
  seed: number
  power: number // 0..1
}

function points(count: number, size: number, color: string, blending: THREE.Blending = THREE.AdditiveBlending) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(count), 1))
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: dotTexture() }, color: { value: new THREE.Color(color) }, size: { value: size }, scale: { value: 600 } },
    vertexShader: `
      attribute float alpha; varying float vA; uniform float size; uniform float scale;
      void main() { vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 color; varying float vA;
      void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`,
    transparent: true,
    depthWrite: false,
    blending,
  })
  const p = new THREE.Points(geo, mat)
  p.frustumCulled = false
  return p
}

export class Effects {
  readonly group = new THREE.Group()
  private sparks = points(700, 0.55, '#ffb070')
  private embers = points(90, 0.7, '#ff7a3a')
  private snow = points(260, 0.9, '#f4f1ea', THREE.NormalBlending)
  private rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
  private bolt: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>
  flash = 0 // 0..1, read by the stage to light the backdrop

  constructor() {
    const rg = new THREE.BufferGeometry()
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(320 * 6), 3))
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#9fb0c8', transparent: true, opacity: 0.35, depthWrite: false }))
    this.rain.frustumCulled = false
    const bg = new THREE.BufferGeometry()
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3))
    this.bolt = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: '#eef2ff', transparent: true, opacity: 0, toneMapped: false }))
    this.bolt.frustumCulled = false
    this.group.add(this.sparks, this.embers, this.snow, this.rain, this.bolt)
  }

  /**
   * @param t song ms
   * @param center world point the camera looks at
   * @param size half-extent of the view around center (world units)
   */
  update(
    t: number,
    on: Record<string, boolean>,
    hits: HitEvent[],
    crashes: number[],
    energy: number,
    center: THREE.Vector3,
    size: number,
  ) {
    // Sparks: 14 per hit, 650 ms of life, falling to screen-down (-y in world).
    {
      const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute
      const alpha = this.sparks.geometry.getAttribute('alpha') as THREE.BufferAttribute
      let k = 0
      if (on.sparks) {
        for (const h of hits) {
          const age = (t - h.ms) / 1000
          if (age < 0 || age > 0.65) continue
          const n = Math.round(8 + 10 * h.power)
          for (let i = 0; i < n && k < pos.count; i++, k++) {
            const s = h.seed * 31 + i
            const ang = rand(s) * Math.PI * 2
            const sp = 5 + rand(s + 1) * 14
            const vx = Math.cos(ang) * sp
            const vy = Math.sin(ang) * sp * 0.7 + 6
            const vz = 3 + rand(s + 2) * 9
            pos.setXYZ(k, h.pos.x + vx * age, h.pos.y + vy * age - 30 * age * age, h.pos.z + vz * age)
            alpha.setX(k, (1 - age / 0.65) ** 1.5 * (0.6 + rand(s + 3) * 0.4))
          }
        }
      }
      for (; k < pos.count; k++) alpha.setX(k, 0)
      pos.needsUpdate = true
      alpha.needsUpdate = true
    }

    // Embers drift up behind the guitar; more of them when the song is busy.
    {
      const pos = this.embers.geometry.getAttribute('position') as THREE.BufferAttribute
      const alpha = this.embers.geometry.getAttribute('alpha') as THREE.BufferAttribute
      const H = size * 2.6
      for (let i = 0; i < pos.count; i++) {
        const sp = 3 + rand(i + 9) * 5
        const y = ((rand(i) * H + (t / 1000) * sp) % H) - H / 2
        const x = (rand(i + 50) - 0.5) * size * 3.4 + Math.sin(t / 900 + i) * 1.5
        pos.setXYZ(i, center.x + x, center.y + y, -8 - rand(i + 70) * 30)
        const flick = 0.6 + 0.4 * Math.sin(t / 120 + i * 3)
        const visible = on.embers && rand(i + 7) < 0.25 + energy * 0.75
        alpha.setX(i, visible ? flick * (1 - Math.abs(y) / (H / 2)) * 0.9 : 0)
      }
      pos.needsUpdate = true
      alpha.needsUpdate = true
    }

    // Snow: slow flakes falling across the whole view.
    {
      const pos = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute
      const alpha = this.snow.geometry.getAttribute('alpha') as THREE.BufferAttribute
      const H = size * 2.8
      for (let i = 0; i < pos.count; i++) {
        const sp = 2 + rand(i + 3) * 3
        const y = H / 2 - ((rand(i + 11) * H + (t / 1000) * sp) % H)
        const x = (rand(i + 21) - 0.5) * size * 3.6 + Math.sin(t / 1400 + i * 1.7) * 2
        pos.setXYZ(i, center.x + x, center.y + y, 4 + rand(i + 31) * -38)
        alpha.setX(i, on.snow ? 0.55 + rand(i) * 0.45 : 0)
      }
      pos.needsUpdate = true
      alpha.needsUpdate = true
    }

    // Rain streaks.
    {
      this.rain.visible = !!on.storm
      if (on.storm) {
        const pos = this.rain.geometry.getAttribute('position') as THREE.BufferAttribute
        const H = size * 2.8
        for (let i = 0; i < pos.count / 2; i++) {
          const sp = 60 + rand(i) * 40
          const y = H / 2 - ((rand(i + 5) * H + (t / 1000) * sp) % H)
          const x = (rand(i + 15) - 0.5) * size * 3.6
          const z = 6 - rand(i + 25) * 45
          pos.setXYZ(i * 2, center.x + x, center.y + y, z)
          pos.setXYZ(i * 2 + 1, center.x + x - 0.8, center.y + y - 3.2, z)
        }
        pos.needsUpdate = true
      }
    }

    // Lightning on crashes (and every so often in a storm).
    this.flash = 0
    this.bolt.material.opacity = 0
    if (on.lightning || on.storm) {
      const strikes = crashes.slice()
      if (on.storm) for (let k = Math.floor(t / 7000) - 1; k <= Math.floor(t / 7000); k++) if (k >= 0) strikes.push(k * 7000 + rand(k) * 5000)
      for (const c of strikes) {
        const age = t - c
        if (age < 0 || age > 420) continue
        const f = Math.exp(-age / 110) * (age < 60 || (age > 90 && age < 150) ? 1 : 0.45)
        if (f > this.flash) {
          this.flash = f
          if (age < 170) this.drawBolt(c, center, size)
          this.bolt.material.opacity = age < 170 ? 1 - age / 170 : 0
        }
      }
    }
  }

  private drawBolt(seed: number, center: THREE.Vector3, size: number) {
    const pos = this.bolt.geometry.getAttribute('position') as THREE.BufferAttribute
    let x = center.x + (rand(seed) - 0.5) * size * 2.4
    let y = center.y + size * 1.4
    const z = -60
    const step = (size * 2.2) / pos.count
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, x, y, z)
      x += (rand(seed + i * 3) - 0.5) * step * 2.4
      y -= step * (0.6 + rand(seed + i * 5) * 0.8)
    }
    pos.needsUpdate = true
  }

  hideBolt() {
    this.bolt.material.opacity = 0
  }

  setPixelScale(px: number) {
    for (const p of [this.sparks, this.embers, this.snow]) (p.material as THREE.ShaderMaterial).uniforms.scale.value = px
  }

  dispose() {
    for (const p of [this.sparks, this.embers, this.snow]) {
      p.geometry.dispose()
      ;(p.material as THREE.Material).dispose()
    }
    this.rain.geometry.dispose()
    this.rain.material.dispose()
    this.bolt.geometry.dispose()
    this.bolt.material.dispose()
  }
}
