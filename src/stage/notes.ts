// Draws the song on the neck: upcoming notes close in with a ring, played notes light up where
// the finger goes, strings glow and blur while they ring. Everything is a function of the tick,
// so the live view and the video export draw identical frames.
import * as THREE from 'three'
import type { Guitar } from './guitar'
import { beatAt, tickToMs, type NoteEv, type Timeline } from '../core/timeline'
import { labelTexture } from './textures'
import { scaleDots } from '../core/scales'

export const ACCENT = new THREE.Color('#ff4d1f')
const GHOST = new THREE.Color('#f3e6d2')
const CORRECT = new THREE.Color('#7fd18b')

export type LabelMode = 'fret' | 'finger' | 'none'

interface Marker {
  group: THREE.Group
  disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  rim: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  label: THREE.Sprite
  tag: THREE.Sprite
}

const ribbonVert = `
varying vec2 vUv;
uniform float amp;
uniform float base;
void main() {
  vUv = uv;
  vec3 p = position;
  float env = sin(3.14159265 * uv.x);
  p.y *= base + amp * env;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const ribbonFrag = `
varying vec2 vUv;
uniform vec3 color;
uniform float opacity;
void main() {
  float a = 1.0 - abs(vUv.y * 2.0 - 1.0);
  gl_FragColor = vec4(color, pow(a, 1.6) * opacity);
}`

export class NoteLayer {
  readonly group = new THREE.Group()
  private markers: Marker[] = []
  private ribbons: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []
  private scaleGroup = new THREE.Group()
  private geo: { dispose(): void }[] = []
  labels: LabelMode = 'fret'
  lookAheadTicks = 1920
  /** Learn mode: the beat waiting to be played, and whether it was just played right. */
  waitingBeat: number | null = null
  correctFlash = 0

  constructor(
    private guitar: Guitar,
    private tl: Timeline,
  ) {
    const disc = new THREE.CircleGeometry(0.62, 40)
    const rim = new THREE.RingGeometry(0.62, 0.78, 40)
    const ring = new THREE.RingGeometry(0.9, 1.0, 48)
    const ribbon = new THREE.PlaneGeometry(1, 1, 48, 1)
    this.geo.push(disc, rim, ring, ribbon)
    for (let i = 0; i < 40; i++) {
      const g = new THREE.Group()
      const m: Marker = {
        group: g,
        disc: new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, toneMapped: false, depthWrite: false })),
        rim: new THREE.Mesh(rim, new THREE.MeshBasicMaterial({ color: '#1a0d08', transparent: true, depthWrite: false })),
        ring: new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, toneMapped: false, depthWrite: false })),
        label: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })),
        tag: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })),
      }
      m.label.scale.set(1.15, 1.15, 1)
      m.label.position.z = 0.05
      m.tag.scale.set(1.3, 1.3, 1)
      m.tag.position.set(0, 1.25, 0.05)
      m.ring.position.z = 0.01
      g.add(m.rim, m.disc, m.ring, m.label, m.tag)
      g.visible = false
      g.renderOrder = 10
      this.group.add(g)
      this.markers.push(m)
    }
    for (let s = 0; s < guitar.spec.strings; s++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: ribbonVert,
        fragmentShader: ribbonFrag,
        uniforms: { amp: { value: 0 }, base: { value: 0.1 }, color: { value: new THREE.Color('#ffd6a8') }, opacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      const r = new THREE.Mesh(ribbon, mat)
      r.visible = false
      this.ribbons.push(r)
      this.group.add(r)
    }
    this.group.add(this.scaleGroup)
  }

  setTimeline(tl: Timeline) {
    this.tl = tl
  }

  /** Scale overlay: pearl-grey dots, roots ringed. Pass null to hide. */
  showScale(root: number | null, scale = 'minorPent') {
    this.scaleGroup.clear()
    if (root === null) return
    const g = this.guitar
    const dots = scaleDots(root, scale, this.tl.tuning, g.spec.frets)
    const disc = new THREE.CircleGeometry(0.42, 28)
    const ring = new THREE.RingGeometry(0.46, 0.6, 28)
    this.geo.push(disc, ring)
    const dotMat = new THREE.MeshBasicMaterial({ color: '#d9d2c4', transparent: true, opacity: 0.5, depthWrite: false })
    const rootMat = new THREE.MeshBasicMaterial({ color: '#ffb38f', transparent: true, opacity: 0.85, depthWrite: false })
    this.geo.push(dotMat, rootMat)
    for (const d of dots) {
      const x = g.noteX(d.fret)
      const m = new THREE.Mesh(disc, d.root ? rootMat : dotMat)
      m.position.set(x, g.stringY(d.string, x), g.stringZ(x) + 0.03)
      this.scaleGroup.add(m)
      if (d.root) {
        const r = new THREE.Mesh(ring, rootMat)
        r.position.copy(m.position)
        this.scaleGroup.add(r)
      }
    }
  }

  private label(n: NoteEv) {
    if (n.dead) return '×'
    if (this.labels === 'none') return ''
    if (this.labels === 'finger') return n.fret === 0 ? 'O' : String(n.finger)
    return String(n.fret)
  }

  private tagFor(n: NoteEv) {
    if (n.legato) return n.legato.toUpperCase()
    if (n.bend >= 1.75) return 'FULL'
    if (n.bend > 0) return n.bend <= 0.6 ? '¼' : '½'
    if (n.slideTo !== null) return n.slideTo > n.fret ? 'SL↑' : 'SL↓'
    if (n.harmonic) return 'HARM'
    if (n.palmMute) return 'PM'
    if (n.vibrato) return '~'
    return ''
  }

  /** Song-ms between two ticks. */
  private ms(a: number, b: number) {
    return tickToMs(this.tl.tempo, b) - tickToMs(this.tl.tempo, a)
  }

  /** Returns the notes that started within the last frame window, for effects. */
  update(tick: number) {
    const g = this.guitar
    const tl = this.tl
    for (const m of this.markers) m.group.visible = false
    const strength = new Array(g.spec.strings).fill(0)
    const ringFret = new Array(g.spec.strings).fill(0)
    if (tl.percussion || !tl.notes.length) {
      this.applyStrings(strength, ringFret)
      return
    }

    // Window: notes still sounding (up to 4 bars back) through the look-ahead.
    let i = Math.max(0, beatAt(tl.beats, tick - 3840 * 2) - 1)
    let used = 0
    const learn = this.waitingBeat
    for (; i < tl.beats.length && used < this.markers.length; i++) {
      const beat = tl.beats[i]
      if (beat.tick > tick + this.lookAheadTicks) break
      for (const n of beat.notes) {
        if (used >= this.markers.length) break
        const end = n.tick + Math.max(n.dur, 240)
        const fadeMs = tick > end ? this.ms(end, tick) : 0
        if (fadeMs > 180) continue
        if (n.tied && tick >= n.tick) continue
        const m = this.markers[used++]
        const upcoming = tick < n.tick
        const waiting = learn !== null && n.beat === learn
        const since = upcoming ? 0 : this.ms(n.tick, tick)
        const progress = upcoming ? 0 : Math.min(1, (tick - n.tick) / Math.max(1, n.dur))

        // Position: slides glide, bends push the string sideways.
        let fret = n.fret
        let x = g.noteX(fret)
        if (!upcoming && n.slideTo !== null) {
          const e = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
          x = x + (g.noteX(n.slideTo) - x) * e
          fret = n.slideTo
        }
        let y = g.stringY(n.string, x)
        if (!upcoming && n.bend > 0) {
          const up = n.bendRelease ? Math.sin(Math.PI * Math.min(1, progress * 1.1)) : Math.min(1, progress * 2.2)
          y += (n.string < g.spec.strings / 2 ? 1 : -1) * n.bend * 0.32 * up
        }
        if (!upcoming && n.vibrato) y += Math.sin(since * 0.038) * 0.12
        m.group.position.set(x, y, g.stringZ(x) + 0.08)
        m.group.visible = true

        const dm = m.disc.material
        const rm = m.ring.material
        if (upcoming && !waiting) {
          const a = (n.tick - tick) / this.lookAheadTicks // 1 far .. 0 now
          dm.color.copy(GHOST)
          dm.opacity = 0.16 + (1 - a) * 0.22
          m.rim.material.opacity = 0.35
          m.ring.visible = true
          m.ring.scale.setScalar(0.62 + a * 1.7)
          rm.color.copy(ACCENT)
          rm.opacity = (1 - a) * 0.95
          m.group.scale.setScalar(0.9)
        } else {
          m.ring.visible = waiting
          const pop = 1 + 0.32 * Math.max(0, 1 - since / 140)
          const fade = 1 - fadeMs / 180
          dm.color.copy(waiting && this.correctFlash > 0 ? CORRECT : ACCENT)
          dm.opacity = fade
          m.rim.material.opacity = 0.9 * fade
          m.group.scale.setScalar(waiting ? 1.1 + Math.sin(performance.now() * 0.006) * 0.06 : pop)
          if (waiting) {
            m.ring.scale.setScalar(1.25)
            rm.color.copy(ACCENT)
            rm.opacity = 0.6
          }
          if (!waiting && fade > 0) {
            const amp = Math.exp(-since / 650) * fade * (n.palmMute || n.dead ? 0.3 : 1)
            if (amp > strength[n.string]) {
              strength[n.string] = amp
              ringFret[n.string] = fret
            }
          }
        }
        const text = this.label(n)
        m.label.visible = !!text
        if (text) {
          const sm = m.label.material
          const tex = labelTexture(text, upcoming && !waiting ? '#2a160d' : '#fff8ef')
          if (sm.map !== tex) {
            sm.map = tex
            sm.needsUpdate = true
          }
          sm.opacity = upcoming && !waiting ? 0.75 : dm.opacity
        }
        const tag = this.tagFor(n)
        m.tag.visible = !!tag
        if (tag) {
          const sm = m.tag.material
          const tex = labelTexture(tag, '#ffcfb8')
          if (sm.map !== tex) {
            sm.map = tex
            sm.needsUpdate = true
          }
          sm.opacity = upcoming ? 0.55 : dm.opacity
        }
      }
    }
    this.applyStrings(strength, ringFret)
  }

  private applyStrings(strength: number[], ringFret: number[]) {
    const g = this.guitar
    strength.forEach((a, s) => {
      g.stringMats[s].emissive.copy(ACCENT).multiplyScalar(a * 0.5)
      const r = this.ribbons[s]
      r.visible = a > 0.02
      if (!r.visible) return
      const x0 = ringFret[s] > 0 ? g.fretX(ringFret[s]) : 0
      const x1 = g.spec.scale
      const a3 = new THREE.Vector3(x0, g.stringY(s, x0), g.stringZ(x0))
      const b3 = new THREE.Vector3(x1, g.stringY(s, x1), g.stringZ(x1))
      r.position.copy(a3).add(b3).multiplyScalar(0.5)
      r.scale.set(a3.distanceTo(b3), 1, 1)
      r.rotation.set(0, 0, Math.atan2(b3.y - a3.y, b3.x - a3.x))
      r.material.uniforms.amp.value = a * 0.55
      r.material.uniforms.base.value = 0.12
      r.material.uniforms.opacity.value = a * 0.55
    })
  }

  dispose() {
    for (const d of this.geo) d.dispose()
    for (const m of this.markers) {
      m.disc.material.dispose()
      m.rim.material.dispose()
      m.ring.material.dispose()
      m.label.material.dispose()
      m.tag.material.dispose()
    }
    for (const r of this.ribbons) r.material.dispose()
    this.group.removeFromParent()
  }
}
