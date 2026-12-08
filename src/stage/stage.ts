// The whole 3D scene: renderer, lights, backdrop, guitar, notes and effects.
// render(tick) draws one frame for a song position and is used both live and for video export.
import * as THREE from 'three'
import { Guitar, specFor } from './guitar'
import { NoteLayer } from './notes'
import { Effects, type HitEvent } from './effects'
import { bokehTexture, photoTexture, wallTexture } from './textures'
import { DEFAULT_LOOK, type Look } from './looks'
import { beatAt, tickToMs, type Timeline } from '../core/timeline'

export type CameraMode = 'follow' | 'wide' | 'close'

export interface StageOptions {
  quality: 'high' | 'low'
  preserveDrawingBuffer?: boolean
}

const rand = (s: number) => {
  const x = Math.sin(s * 91.7 + 17.3) * 43758.5453
  return x - Math.floor(x)
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 900)
  guitar!: Guitar
  notes!: NoteLayer
  readonly effects = new Effects()
  private tl: Timeline | null = null
  private crashes: number[] = []
  private look: Look = structuredClone(DEFAULT_LOOK)
  private photo: THREE.Texture | null = null
  private backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private lights = new THREE.Group()
  private beams = new THREE.Group()
  private key: THREE.SpotLight
  private pool: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  private flashLight: THREE.PointLight
  private portrait = false
  private lefty = false
  private lowETop = false
  cameraMode: CameraMode = 'follow'
  /** Free look around the playing spot: yaw/pitch in radians, zoom as a distance factor. */
  orbit = { yaw: 0, pitch: 0, zoom: 1 }
  private w = 1
  private h = 1

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, readonly opts: StageOptions) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: canvas as HTMLCanvasElement,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = opts.quality === 'high'
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#050506')

    // Reflections: a dark room with three warm softboxes, so lacquer shows highlights, not grey.
    const pm = new THREE.PMREMGenerator(this.renderer)
    const env = new THREE.Scene()
    env.background = new THREE.Color('#050404')
    const box = (w: number, h: number, x: number, y: number, z: number, c: string, i: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }))
      m.position.set(x, y, z)
      m.lookAt(0, 0, 0)
      env.add(m)
    }
    box(6, 2, -4, 5, 6, '#ffcf9a', 6)
    box(2, 6, 7, 0, 4, '#ffb070', 3)
    box(10, 1, 0, -6, 3, '#ffe2c2', 1.5)
    this.scene.environment = pm.fromScene(env, 0.02).texture
    this.scene.environmentIntensity = 0.55
    pm.dispose()

    this.scene.add(new THREE.HemisphereLight('#4a3326', '#050505', 0.55))
    this.key = new THREE.SpotLight('#ffc48a', 9000, 400, 0.62, 0.85, 1.6)
    this.key.castShadow = opts.quality === 'high'
    this.key.shadow.mapSize.set(2048, 2048)
    this.key.shadow.bias = -0.0004
    this.key.shadow.normalBias = 0.02
    this.scene.add(this.key, this.key.target)
    const rim = new THREE.DirectionalLight('#a9b8e8', 0.6)
    rim.position.set(60, -80, 30)
    this.scene.add(rim)
    this.flashLight = new THREE.PointLight('#dfe6ff', 0, 600, 1.2)
    this.scene.add(this.flashLight)

    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(700, 420), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }))
    this.backdrop.position.z = -90
    this.backdrop.receiveShadow = false
    this.pool = new THREE.Mesh(
      new THREE.CircleGeometry(80, 64),
      new THREE.MeshBasicMaterial({ color: '#ff9a4a', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, map: bokehTexture() }),
    )
    this.pool.position.z = -88
    this.scene.add(this.backdrop, this.pool, this.lights, this.beams, this.effects.group)
  }

  // ---------- setup ----------

  setSong(tl: Timeline, drumTimelines: Timeline[] = []) {
    const spec = specFor(tl.tuning)
    if (!this.guitar || this.guitar.spec.strings !== spec.strings || this.guitar.spec.bass !== spec.bass) {
      this.notes?.dispose()
      this.guitar?.dispose()
      this.guitar = new Guitar(spec, this.look)
      this.scene.add(this.guitar.group)
      this.notes = new NoteLayer(this.guitar, tl)
      this.guitar.group.add(this.notes.group)
      this.applyOrientation()
    }
    this.notes.setTimeline(tl)
    this.tl = tl
    // Big hits for lightning: crash and china cymbals, or section starts when there are no drums.
    this.crashes = []
    for (const d of drumTimelines) for (const n of d.notes) if ([49, 52, 55, 57].includes(n.midi)) this.crashes.push(tickToMs(d.tempo, n.tick))
    if (!this.crashes.length) for (const b of tl.bars) if (b.section) this.crashes.push(tickToMs(tl.tempo, b.tick))
    this.crashes.sort((a, b) => a - b)
  }

  setLook(look: Look) {
    this.look = structuredClone(look)
    this.guitar?.setLook(look)
    this.buildBackdrop()
  }

  setPhoto(img: HTMLImageElement | null) {
    this.photo?.dispose()
    this.photo = img ? photoTexture(img) : null
    this.buildBackdrop()
  }

  setOrientation(portrait: boolean, lefty: boolean, lowETop: boolean) {
    this.portrait = portrait
    this.lefty = lefty
    this.lowETop = lowETop
    this.applyOrientation()
  }

  private applyOrientation() {
    if (!this.guitar) return
    const g = this.guitar.group
    g.rotation.set(0, 0, this.portrait ? -Math.PI / 2 : 0)
    g.scale.set(this.lefty ? -1 : 1, this.lowETop ? -1 : 1, 1)
    g.updateMatrixWorld(true)
  }

  private buildBackdrop() {
    const mat = this.backdrop.material
    const stage = this.look.stage
    mat.map = null
    mat.emissiveMap = null
    mat.color.set('#ffffff')
    mat.emissive.set('#000000')
    if (stage === 'club') {
      const t = wallTexture('brick')
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(3, 1.8)
      mat.map = t
      mat.color.set('#8a6a5a')
    } else if (stage === 'studio') {
      const t = wallTexture('slats')
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(4, 1)
      mat.map = t
      mat.color.set('#9a7a5a')
    } else if (stage === 'arena') {
      mat.map = wallTexture('curtain')
      mat.color.set('#5a4040')
    } else if (stage === 'photo' && this.photo) {
      mat.map = this.photo
      mat.emissiveMap = this.photo
      mat.emissive.set('#ffffff')
      mat.emissiveIntensity = 0.9
      mat.color.set('#222222')
    } else {
      mat.color.set('#0b0a0a')
    }
    mat.needsUpdate = true

    // Practical lights on the wall, out of focus.
    this.lights.clear()
    const add = (x: number, y: number, size: number, color: string, o: number) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokehTexture(), color, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
      s.position.set(x, y, -80)
      s.scale.set(size, size, 1)
      this.lights.add(s)
    }
    if (stage === 'club') for (let i = 0; i < 9; i++) add(-150 + i * 38 + rand(i) * 14, 70 + rand(i + 3) * 30, 14 + rand(i + 5) * 8, '#ffb46b', 0.5)
    if (stage === 'arena') {
      for (let row = 0; row < 3; row++) for (let i = 0; i < 16; i++) add(-190 + i * 25 + row * 6, 100 - row * 13, 4.5 + rand(i * 3 + row) * 2.5, row === 1 ? '#ff9a50' : '#ffd29a', 0.45 + rand(i + row * 20) * 0.45)
      for (let i = 0; i < 7; i++) add(-150 + i * 50 + rand(i) * 20, -80 - rand(i + 4) * 20, 10 + rand(i + 8) * 8, '#ff6a33', 0.18)
    }
    if (stage === 'studio') add(-90, 40, 60, '#ffb46b', 0.35)
    if (this.look.effects.snow) {
      const colors = ['#fff1d6', '#ff5a3c', '#ffd27a', '#7fd18b']
      for (let i = 0; i < 26; i++) {
        const x = -170 + i * 13.5
        add(x, 110 - Math.sin((i / 25) * Math.PI) * 22, 7, colors[i % colors.length], 0.75)
      }
    }

    // Haze beams.
    this.beams.clear()
    if (this.look.effects.haze && stage !== 'photo') {
      const coneGeo = new THREE.ConeGeometry(26, 220, 32, 1, true)
      coneGeo.translate(0, -110, 0)
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(
          coneGeo,
          new THREE.ShaderMaterial({
            uniforms: { color: { value: new THREE.Color(i === 1 ? '#ff6a33' : '#ffb478') }, strength: { value: 0.09 } },
            vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
            fragmentShader: `varying float vY; uniform vec3 color; uniform float strength; void main(){ float a = clamp(1.0 + vY/220.0, 0.0, 1.0); gl_FragColor = vec4(color, a*a*strength);} `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          }),
        )
        m.position.set(-130 + i * 85, 150, -60)
        m.userData.phase = i * 1.7
        this.beams.add(m)
      }
    }
  }

  // ---------- frame ----------

  resize(w: number, h: number, pixelRatio: number) {
    this.w = w
    this.h = h
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.effects.setPixelScale((h * pixelRatio) / 2)
  }

  /** Where the camera looks along the neck (local x) and how much neck it shows. */
  private view(tick: number) {
    const g = this.guitar
    if (this.cameraMode === 'wide' || !this.tl) {
      const x0 = -22
      const x1 = g.bodyCenter + 26
      return { x: (x0 + x1) / 2, span: (x1 - x0) * 1.04 }
    }
    const tl = this.tl
    let sw = 0
    let sx = 0
    let sxx = 0
    const from = Math.max(0, beatAt(tl.beats, tick - 1920))
    for (let i = from; i < tl.beats.length; i++) {
      const b = tl.beats[i]
      if (b.tick > tick + 4800) break
      const d = (b.tick - tick - 600) / 1900
      const w = Math.exp(-d * d)
      for (const n of b.notes) {
        const x = g.noteX(Math.max(n.fret, n.slideTo ?? 0))
        sw += w
        sx += w * x
        sxx += w * x * x
      }
    }
    const fallback = g.noteX(5)
    const blend = Math.min(1, sw / 0.6)
    const mean = sw > 0 ? sx / sw : fallback
    const sd = sw > 0 ? Math.sqrt(Math.max(0, sxx / sw - mean * mean)) : 0
    const x = fallback + (mean - fallback) * blend
    let span = 22 + sd * 2.6
    if (this.cameraMode === 'close') span *= 0.66
    return { x: Math.min(Math.max(x, 6), g.bodyCenter), span: Math.min(span, 60) }
  }

  /** @param still true while paused: lightning only flashes while the music moves. */
  render(tick: number, still = false) {
    if (!this.guitar) {
      this.renderer.render(this.scene, this.camera)
      return
    }
    const tl = this.tl
    const songMs = tl ? tickToMs(tl.tempo, tick) : 0
    this.notes.update(tick)

    // Camera.
    const v = this.view(tick)
    const g = this.guitar.group
    const target = g.localToWorld(new THREE.Vector3(v.x, 0, 0.3))
    const vfov = (this.camera.fov * Math.PI) / 180
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect)
    const across = this.guitar.boardWidth(v.x) * (this.portrait ? 1.8 : 2.6)
    const dAlong = v.span / 2 / Math.tan((this.portrait ? vfov : hfov) / 2)
    const dAcross = across / 2 / Math.tan((this.portrait ? hfov : vfov) / 2)
    const d = Math.max(dAlong, dAcross)
    const off = this.portrait ? new THREE.Vector3(-0.3, -0.2, 0.93) : new THREE.Vector3(0.06, -0.4, 0.91)
    off.normalize()
    if (this.orbit.yaw || this.orbit.pitch) {
      const up = new THREE.Vector3(0, 1, 0)
      const right = new THREE.Vector3().crossVectors(up, off).normalize()
      off.applyAxisAngle(right, -this.orbit.pitch).applyAxisAngle(up, this.orbit.yaw)
    }
    off.multiplyScalar(d * this.orbit.zoom)
    this.camera.position.copy(target).add(off)
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(target)

    // Key light follows the camera target, from up and to the left.
    this.key.position.copy(target).add(new THREE.Vector3(-40, 55, 95))
    this.key.target.position.copy(target)
    this.backdrop.position.x = target.x
    this.backdrop.position.y = target.y
    this.pool.position.set(target.x + 10, target.y, -88)
    this.lights.position.set(target.x * 0.6, target.y * 0.6, 0)
    this.beams.position.set(target.x * 0.5, target.y * 0.5, 0)

    // Effects driven by the notes just played.
    const hits: HitEvent[] = []
    let energy = 0
    if (tl && !tl.percussion) {
      const lo = beatAt(tl.beats, tick - 2880)
      for (let i = Math.max(0, lo - 1); i < tl.beats.length; i++) {
        const b = tl.beats[i]
        if (b.tick > tick) break
        const ms = tickToMs(tl.tempo, b.tick)
        if (songMs - ms < 2000) energy += b.notes.length
        if (songMs - ms > 700) continue
        for (const n of b.notes) {
          if (n.tied) continue
          const x = this.guitar.noteX(n.fret)
          hits.push({ ms, seed: n.id + 1, power: Math.min(1, b.notes.length / 3 + 0.4), pos: g.localToWorld(new THREE.Vector3(x, this.guitar.stringY(n.string, x), this.guitar.stringZ(x) + 0.3)) })
        }
      }
    }
    energy = Math.min(1, energy / 14)
    this.effects.update(songMs, this.look.effects, hits, this.crashes, energy, target, v.span * 0.6)
    const f = still ? 0 : this.effects.flash
    if (still) this.effects.hideBolt()
    this.flashLight.intensity = f * 18000
    this.flashLight.position.set(target.x, target.y + 60, 40)
    this.backdrop.material.emissive.set(this.look.stage === 'photo' && this.photo ? '#ffffff' : '#000000')
    if (f > 0 && !(this.look.stage === 'photo' && this.photo)) this.backdrop.material.emissive.setRGB(f * 0.3, f * 0.31, f * 0.36)
    this.pool.material.opacity = 0.1 + energy * 0.1
    this.beams.children.forEach((b, i) => {
      b.rotation.z = Math.sin(songMs / 2600 + b.userData.phase) * 0.35 + (i - 1.5) * 0.12
      ;((b as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.strength.value = 0.05 + energy * 0.07
    })

    this.renderer.render(this.scene, this.camera)
  }

  get size() {
    return { w: this.w, h: this.h }
  }

  dispose() {
    this.notes?.dispose()
    this.guitar?.dispose()
    this.effects.dispose()
    this.renderer.dispose()
  }
}
