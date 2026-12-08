import * as at from '@coderline/alphatab'
import { Stage } from './stage/stage'
import { BUILTIN } from './songs'
import { buildTimeline, msToTick } from './core/timeline'
import { DEFAULT_LOOK } from './stage/looks'

const app = document.getElementById('app')!
app.innerHTML = '<canvas id="c" style="position:fixed;inset:0;width:100vw;height:100vh"></canvas>'
const canvas = document.getElementById('c') as HTMLCanvasElement
const stage = new Stage(canvas, { quality: 'high', preserveDrawingBuffer: true })
const params = new URLSearchParams(location.search)
const song = BUILTIN.find((s) => s.id === (params.get('song') ?? 'night-drive'))!
const score = at.importer.ScoreLoader.loadAlphaTex(song.tex)
const tl = buildTimeline(score, Number(params.get('track') ?? 0))
const drums = score.tracks.filter((t) => t.staves[0].isPercussion).map((t) => buildTimeline(score, t.index))
const look = structuredClone(DEFAULT_LOOK)
if (params.get('finish')) look.finish = params.get('finish')!
if (params.get('stage')) look.stage = params.get('stage') as typeof look.stage
stage.setSong(tl, drums)
stage.setLook(look)
if (params.get('cam')) stage.cameraMode = params.get('cam') as 'wide'
const resize = () => {
  stage.setOrientation(innerHeight > innerWidth, false, false)
  stage.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2))
}
addEventListener('resize', resize)
resize()
const fixed = params.get('t')
const t0 = performance.now()
const frame = () => {
  const ms = fixed ? Number(fixed) : performance.now() - t0
  stage.render(msToTick(tl.tempo, ms))
  if (!fixed) requestAnimationFrame(frame)
}
frame()
;(window as unknown as { ready: boolean; stage: Stage }).ready = true
;(window as unknown as { stage: Stage }).stage = stage
