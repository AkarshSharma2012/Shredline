// The 3D guitar: an original offset double-cut body, a tapered neck with real fret spacing,
// pearl inlays, wound and plain strings, and hardware. Units are centimetres.
// The neck lies along +x (nut at 0), strings spread along y (lowest string at -y), face up +z.
import * as THREE from 'three'
import { finishTexture, flakeTexture, logoTexture, woodTexture } from './textures'
import { HARDWARE, finishFor, type Look } from './looks'

export interface NeckSpec {
  strings: number
  scale: number
  frets: number
  bass: boolean
}

export function specFor(tuning: number[]): NeckSpec {
  const bass = tuning.length <= 5 && tuning[0] < 36
  return { strings: tuning.length, scale: bass ? 86.4 : 64.8, frets: bass ? 20 : 22, bass }
}

const BODY_POINTS: [number, number][] = [
  [23.5, 0], [21.5, -9], [14, -15.8], [4, -16.6], [-5, -12.8], [-12, -12.6], [-19, -11.6], [-22.5, -8.4],
  [-20.5, -6.0], [-17.5, -4.4], [-17.5, 4.4], [-22, 6.6], [-26.5, 9.6], [-24.5, 12.8], [-17, 13.3],
  [-8, 13.4], [2, 16.6], [13, 16.4], [21.5, 9.5],
]

export class Guitar {
  readonly group = new THREE.Group()
  readonly strings: THREE.Mesh[] = []
  readonly stringMats: THREE.MeshStandardMaterial[] = []
  private disposables: { dispose(): void }[] = []
  private bodyMat!: THREE.MeshPhysicalMaterial
  private headMat!: THREE.MeshPhysicalMaterial
  private boardMat!: THREE.MeshStandardMaterial
  private hwMat!: THREE.MeshStandardMaterial
  readonly neckEnd: number
  readonly bodyCenter: number

  constructor(readonly spec: NeckSpec, look: Look) {
    this.neckEnd = this.fretX(spec.frets) + 1.2
    this.bodyCenter = spec.scale + (spec.bass ? 19 : 15) - 23.5 * (spec.bass ? 1.15 : 1)
    this.build()
    this.setLook(look)
  }

  // ---------- geometry helpers used by the note layer ----------
  fretX(n: number) {
    return this.spec.scale * (1 - 2 ** (-n / 12))
  }
  spread(x: number) {
    const s = this.spec.strings
    const nut = this.spec.bass ? 3.9 : 3.5 * (s / 6) ** 0.85
    const bridge = this.spec.bass ? 5.8 : 5.2 * (s / 6) ** 0.9
    return nut + (bridge - nut) * (x / this.spec.scale)
  }
  stringY(s: number, x: number) {
    const n = this.spec.strings
    return (s / (n - 1) - 0.5) * this.spread(x)
  }
  stringZ(x: number) {
    return 0.22 + 0.55 * (x / this.spec.scale)
  }
  boardWidth(x: number) {
    return this.spread(x) + 0.95
  }
  /** Where a fingertip goes for a fret: just behind the fret wire. Open strings sit over the nut. */
  noteX(fret: number) {
    if (fret <= 0) return -0.55
    return this.fretX(fret) - 0.42 * (this.fretX(fret) - this.fretX(fret - 1))
  }

  private track<T extends { dispose(): void }>(x: T) {
    this.disposables.push(x)
    return x
  }

  private build() {
    const { spec } = this
    const g = this.group
    const L = spec.scale

    this.bodyMat = this.track(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06 }))
    this.headMat = this.track(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08 }))
    this.boardMat = this.track(new THREE.MeshStandardMaterial({ roughness: 0.62 }))
    this.hwMat = this.track(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2 }))
    const neckMat = this.track(new THREE.MeshStandardMaterial({ map: woodTexture('mahogany'), roughness: 0.55, color: '#c9a27a' }))
    const fretMat = this.track(new THREE.MeshStandardMaterial({ color: '#d8d6d0', metalness: 1, roughness: 0.22 }))
    const nutMat = this.track(new THREE.MeshStandardMaterial({ color: '#ebe3cf', roughness: 0.4 }))
    const pearl = this.track(
      new THREE.MeshPhysicalMaterial({ color: '#f3efe4', roughness: 0.2, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 620 }),
    )
    const black = this.track(new THREE.MeshStandardMaterial({ color: '#0e0e10', roughness: 0.45 }))

    // Fretboard and neck: tapered prisms.
    const prism = (x0: number, x1: number, w0: number, w1: number, zTop: number, zBot: number) => {
      const geo = new THREE.BufferGeometry()
      const v = [
        [x0, -w0 / 2, zBot], [x1, -w1 / 2, zBot], [x1, w1 / 2, zBot], [x0, w0 / 2, zBot],
        [x0, -w0 / 2, zTop], [x1, -w1 / 2, zTop], [x1, w1 / 2, zTop], [x0, w0 / 2, zTop],
      ]
      const faces = [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]
      const pos: number[] = []
      const uv: number[] = []
      for (const f of faces) {
        for (const i of [f[0], f[1], f[2], f[0], f[2], f[3]]) {
          pos.push(...v[i])
          uv.push((v[i][0] - x0) / (x1 - x0), v[i][1] / Math.max(w0, w1) + 0.5)
        }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.computeVertexNormals()
      return this.track(geo)
    }
    const board = new THREE.Mesh(prism(-0.25, this.neckEnd, this.boardWidth(0), this.boardWidth(this.neckEnd), 0, -0.6), this.boardMat)
    g.add(board)
    const neck = new THREE.Mesh(prism(-0.25, this.neckEnd + 1.4, this.boardWidth(0) - 0.05, this.boardWidth(this.neckEnd + 1.4) - 0.05, -0.6, -2.8), neckMat)
    g.add(neck)

    // Frets.
    const fretGeo = this.track(new THREE.CylinderGeometry(0.085, 0.085, 1, 10, 1))
    for (let n = 1; n <= spec.frets; n++) {
      const x = this.fretX(n)
      const m = new THREE.Mesh(fretGeo, fretMat)
      m.scale.y = this.boardWidth(x) - 0.05
      m.position.set(x, 0, 0.02)
      m.rotation.set(0, 0, 0)
      g.add(m)
    }
    const nut = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.5, 1, 0.5)), nutMat)
    nut.scale.y = this.boardWidth(0)
    nut.position.set(-0.25, 0, 0.12)
    g.add(nut)

    // Inlays.
    const dot = this.track(new THREE.CircleGeometry(spec.bass ? 0.42 : 0.33, 28))
    const mid = (n: number) => (this.fretX(n) + this.fretX(n - 1)) / 2
    for (const n of [3, 5, 7, 9, 15, 17, 19, 21]) {
      if (n > spec.frets) continue
      const d = new THREE.Mesh(dot, pearl)
      d.position.set(mid(n), 0, 0.003)
      g.add(d)
    }
    for (const n of [12, 24]) {
      if (n > spec.frets) continue
      for (const side of [-1, 1]) {
        const d = new THREE.Mesh(dot, pearl)
        d.position.set(mid(n), side * this.spread(mid(n)) * 0.28, 0.003)
        g.add(d)
      }
    }

    // Body.
    const curve = new THREE.SplineCurve(BODY_POINTS.map(([x, y]) => new THREE.Vector2(x * (spec.bass ? 1.15 : 1), y * (spec.bass ? 1.08 : 1))).concat([new THREE.Vector2(BODY_POINTS[0][0] * (spec.bass ? 1.15 : 1), 0)]))
    const shape = new THREE.Shape(curve.getPoints(220))
    const bodyGeo = this.track(
      new THREE.ExtrudeGeometry(shape, { depth: 3.6, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.9, bevelSegments: 5, curveSegments: 4 }),
    )
    bodyGeo.computeBoundingBox()
    const bb = bodyGeo.boundingBox!
    const uv = bodyGeo.getAttribute('uv') as THREE.BufferAttribute
    const p = bodyGeo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y))
    const body = new THREE.Mesh(bodyGeo, this.bodyMat)
    body.position.set(this.bodyCenter, 0, -1.2 - 3.6 - 0.7)
    g.add(body)

    // Headstock, angled back from the nut.
    const head = new THREE.Group()
    head.position.set(-0.4, 0, -0.35)
    head.rotation.y = -0.17
    g.add(head)
    const n = spec.strings
    const hw = (spec.bass ? 1.5 : 1.15) * (n / 6) ** 0.6
    const outline: [number, number][] = [
      [0, -2.3], [-3, -3.3], [-10, -4.7], [-17, -5.3], [-19.6, -3.9], [-20.3, -0.4], [-19.7, 3.9], [-16.6, 5.7], [-9, 4.9], [-3, 3.3], [0, 2.3],
    ]
    const headShape = new THREE.Shape(new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x * hw, y * hw))).getPoints(120))
    const headGeo = this.track(new THREE.ExtrudeGeometry(headShape, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.15, bevelSegments: 2 }))
    const headMesh = new THREE.Mesh(headGeo, this.headMat)
    headMesh.position.z = -1.3
    head.add(headMesh)
    const logo = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(8 * hw, 2 * hw)),
      this.track(new THREE.MeshStandardMaterial({ map: logoTexture(), transparent: true, metalness: 0.7, roughness: 0.3 })),
    )
    logo.position.set(-11 * hw, 0, 0.14)
    head.add(logo)

    // Tuners: posts on the face, buttons off the edge.
    const postGeo = this.track(new THREE.CylinderGeometry(0.32, 0.36, 1.3, 16))
    const bushGeo = this.track(new THREE.CylinderGeometry(0.55, 0.55, 0.25, 20))
    const keyGeo = this.track(new THREE.BoxGeometry(1.1, 0.4, 0.8))
    const shaftGeo = this.track(new THREE.CylinderGeometry(0.14, 0.14, 1.0, 8))
    const low = Math.ceil(n / 2)
    const posts: THREE.Vector3[] = []
    for (let s = 0; s < n; s++) {
      const bottom = s < low
      const k = bottom ? low - 1 - s : s - low
      const x = (-5 - k * (n > 6 ? 3.6 : 4.4)) * hw
      const edge = (bottom ? -1 : 1) * (Math.abs(x) < 4 ? 3.4 : 4.5 + Math.min(1, Math.abs(x) / 17)) * hw * 0.9
      const y = edge - (bottom ? -1 : 1) * 1.1
      const bush = new THREE.Mesh(bushGeo, this.hwMat)
      bush.rotation.x = Math.PI / 2
      bush.position.set(x, y, 0.13)
      const post = new THREE.Mesh(postGeo, this.hwMat)
      post.rotation.x = Math.PI / 2
      post.position.set(x, y, 0.75)
      const out = bottom ? -1 : 1
      const key = new THREE.Mesh(keyGeo, this.hwMat)
      key.position.set(x, y + out * 2.2 * hw, -0.65)
      const shaft = new THREE.Mesh(shaftGeo, this.hwMat)
      shaft.position.set(x, y + out * 1.4 * hw, -0.65)
      head.add(bush, post, key, shaft)
      posts.push(new THREE.Vector3(x, y, 1.0))
    }

    // Strings.
    const radii = spec.bass ? [0.13, 0.11, 0.09, 0.065, 0.055] : [0.062, 0.05, 0.04, 0.03, 0.022, 0.018, 0.015]
    g.updateMatrixWorld(true)
    for (let s = 0; s < n; s++) {
      const r = radii[Math.min(radii.length - 1, spec.bass ? s : Math.max(0, s - (n - 6)))]
      const wound = spec.bass || s < n - 2
      const mat = this.track(
        new THREE.MeshStandardMaterial({ color: wound ? '#bdb5a6' : '#d7d6d2', metalness: 1, roughness: wound ? 0.42 : 0.25, emissive: '#000000' }),
      )
      this.stringMats.push(mat)
      const a = new THREE.Vector3(-0.3, this.stringY(s, 0), this.stringZ(0))
      const b = new THREE.Vector3(L + 0.4, this.stringY(s, L), this.stringZ(L))
      const m = this.segment(a, b, r, mat, 48)
      this.strings.push(m)
      g.add(m)
      // Past the nut to the tuner post.
      const post = head.localToWorld(posts[s].clone())
      g.add(this.segment(new THREE.Vector3(-0.3, this.stringY(s, 0) * 0.92, this.stringZ(0)), post, r, mat, 4))
      // Past the bridge to the tailpiece.
      g.add(this.segment(b, new THREE.Vector3(L + 5.6, this.stringY(s, L) * 0.95, 0.15), r, mat, 4))
    }

    // Hardware on the body.
    const bodyTop = -1.2
    const bridge = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.3, this.spread(L) + 2.4, 0.9)), this.hwMat)
    bridge.position.set(L + 0.4, 0, bodyTop + 0.45 + this.stringZ(L) - 0.1)
    const tail = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.55, this.spread(L) + 2.2, 6, 16)), this.hwMat)
    tail.rotation.z = 0
    tail.position.set(L + 5.6, 0, bodyTop + 0.9)
    g.add(bridge, tail)
    for (const post of [-1, 1]) {
      const stud = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.5, 0.5, 1.6, 16)), this.hwMat)
      stud.rotation.x = Math.PI / 2
      stud.position.set(L + 0.4, post * (this.spread(L) / 2 + 1.6), bodyTop + 0.5)
      g.add(stud)
    }
    const pickupGeo = this.track(new THREE.BoxGeometry(3.9, this.spread(L) + 2.4, 1.2))
    const ringGeo = this.track(new THREE.BoxGeometry(4.6, this.spread(L) + 3.4, 0.5))
    const poleGeo = this.track(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12))
    for (const px of [L - 4.6, this.neckEnd + 3.4]) {
      const ring = new THREE.Mesh(ringGeo, black)
      ring.position.set(px, 0, bodyTop + 0.25)
      const pu = new THREE.Mesh(pickupGeo, black)
      pu.position.set(px, 0, bodyTop + 0.8)
      g.add(ring, pu)
      for (let s = 0; s < n; s++) {
        for (const off of [-0.9, 0.9]) {
          const pole = new THREE.Mesh(poleGeo, this.hwMat)
          pole.rotation.x = Math.PI / 2
          pole.position.set(px + off, this.stringY(s, px), bodyTop + 1.42)
          g.add(pole)
        }
      }
    }
    const knobGeo = this.track(new THREE.CylinderGeometry(1.0, 1.1, 1.3, 28))
    const capGeo = this.track(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 28))
    for (const [kx, ky] of [[8.5, -11.5], [13, -8.8], [3.5, -13.8]]) {
      const knob = new THREE.Mesh(knobGeo, black)
      knob.rotation.x = Math.PI / 2
      knob.position.set(L + kx, ky, bodyTop + 0.65)
      const cap = new THREE.Mesh(capGeo, this.hwMat)
      cap.rotation.x = Math.PI / 2
      cap.position.set(L + kx, ky, bodyTop + 1.33)
      g.add(knob, cap)
    }
    const sw = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.12, 0.18, 2.2, 10)), this.hwMat)
    sw.rotation.x = Math.PI / 2 + 0.35
    sw.position.set(this.bodyCenter - 19, 11.2, bodyTop + 1.0)
    g.add(sw)

    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
  }

  private segment(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, segs: number) {
    const len = a.distanceTo(b)
    const geo = this.track(new THREE.CylinderGeometry(r, r, len, 8, segs, true))
    const m = new THREE.Mesh(geo, mat)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    return m
  }

  setLook(look: Look) {
    const f = finishFor(look)
    this.applyAcrylic(f.texture === 'acrylic' ? f : null)
    const tex = f.texture === 'acrylic' ? null : finishTexture(f.texture, f.color)
    this.bodyMat.map = tex
    this.bodyMat.color.set('#ffffff')
    this.bodyMat.metalness = f.metal
    this.bodyMat.roughness = f.rough
    this.bodyMat.roughnessMap = f.metal > 0 ? flakeTexture() : null
    this.bodyMat.clearcoatRoughness = f.metal > 0 ? 0.04 : 0.06
    this.bodyMat.needsUpdate = true
    this.headMat.color.set(f.headstock === 'black' ? '#0c0c0e' : f.texture === 'solid' ? f.color : '#0c0c0e')
    this.headMat.metalness = f.headstock === 'match' ? f.metal : 0
    this.headMat.roughness = 0.3
    this.boardMat.map = woodTexture((look.fretboard as 'rosewood' | 'ebony' | 'maple') || 'rosewood')
    this.boardMat.color.set(look.fretboard === 'maple' ? '#f0d9ad' : '#ffffff')
    this.boardMat.needsUpdate = true
    const hw = HARDWARE.find((h) => h.id === look.hardware) ?? HARDWARE[0]
    this.hwMat.color.set(hw.color)
    this.hwMat.roughness = hw.rough
  }

  /** Real acrylic: transmissive, IOR 1.49, tinted by depth, glassy surface. */
  private applyAcrylic(f: { color: string; depth?: number; rough: number } | null) {
    const m = this.bodyMat
    if (f) {
      m.transmission = 1
      m.thickness = 4.4
      m.ior = 1.49
      m.attenuationColor.set(f.color)
      m.attenuationDistance = f.depth ?? 40
      m.specularIntensity = 1
      m.clearcoat = 0.6
      m.dispersion = 0.25
      m.envMapIntensity = 1.4
    } else {
      m.transmission = 0
      m.thickness = 0
      m.ior = 1.5
      m.attenuationDistance = Infinity
      m.clearcoat = 1
      m.dispersion = 0
      m.envMapIntensity = 1
    }
    m.needsUpdate = true
  }

  dispose() {
    for (const d of this.disposables) d.dispose()
    this.group.removeFromParent()
  }
}
