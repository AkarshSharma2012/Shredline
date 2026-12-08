// Renders a song to an MP4: frames from a second, off-screen stage, audio from the synth.
// Runs in small slices so the app stays usable while it works.
import {
  Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioSampleSource, AudioSample,
  QUALITY_HIGH, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec,
} from 'mediabunny'
import { Stage } from '../stage/stage'
import { msToTick, tickToMs, type Timeline } from '../core/timeline'
import type { Engine } from './engine'
import type { Look } from '../stage/looks'
import type { LabelMode } from '../stage/notes'
import type { CameraMode } from '../stage/stage'

export type Aspect = '9:16' | '1:1' | '16:9'

export interface VideoOptions {
  aspect: Aspect
  height: 720 | 1080
  fps: 30 | 60
  range: { start: number; end: number } | null // ticks
  guitarOnly: boolean
  watermark: boolean
  look: Look
  photo: HTMLImageElement | null
  labels: LabelMode
  camera: CameraMode
  lefty: boolean
  lowEBottom: boolean
  title: string
  part: string
}

export class ExportCancelled extends Error {}

function sizeFor(aspect: Aspect, height: number) {
  const short = height
  if (aspect === '9:16') return { w: short, h: Math.round((short * 16) / 9) }
  if (aspect === '1:1') return { w: short, h: short }
  return { w: Math.round((short * 16) / 9), h: short }
}

const even = (n: number) => n - (n % 2)

export async function renderVideo(
  engine: Engine,
  tl: Timeline,
  drums: Timeline[],
  o: VideoOptions,
  onProgress: (p: number) => void,
  signal: { cancelled: boolean },
): Promise<{ bytes: Uint8Array; mime: string; ext: string }> {
  const { w: W, h: H } = sizeFor(o.aspect, o.height)
  const w = even(W)
  const hgt = even(H)
  const videoCodec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: w, height: hgt })
  const audioCodec = await getFirstEncodableAudioCodec(['aac', 'opus'])
  if (!videoCodec) throw new Error('This device cannot encode video.')

  // Off-screen stage at the output size.
  const glCanvas = document.createElement('canvas')
  const stage = new Stage(glCanvas, { quality: 'high', preserveDrawingBuffer: true })
  stage.cameraMode = o.camera
  stage.setLook(o.look)
  if (o.photo && o.look.stage === 'photo') stage.setPhoto(o.photo)
  stage.setSong(tl, drums)
  stage.notes.labels = o.labels
  stage.resize(w, hgt, 1)
  stage.setOrientation(o.aspect === '9:16', o.lefty, !o.lowEBottom)

  const comp = document.createElement('canvas')
  comp.width = w
  comp.height = hgt
  const ctx = comp.getContext('2d')!

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const video = new CanvasSource(comp, { codec: videoCodec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 })
  output.addVideoTrack(video, { frameRate: o.fps })
  const audio = audioCodec ? new AudioSampleSource({ codec: audioCodec, bitrate: 192_000 }) : null
  if (audio) output.addAudioTrack(audio)
  await output.start()

  const startTick = o.range?.start ?? 0
  const endTick = o.range?.end ?? tl.endTick
  const startMs = tickToMs(tl.tempo, startTick)
  const durMs = tickToMs(tl.tempo, endTick) - startMs + 1200 // let the last notes ring
  const frames = Math.ceil((durMs / 1000) * o.fps)

  const exporter = audio ? await engine.exportAudio({ sampleRate: 48000, range: { start: startTick, end: endTick }, guitarOnly: o.guitarOnly }) : null
  let audioSec = 0
  let audioDone = !exporter
  const pumpAudio = async (untilSec: number) => {
    while (!audioDone && audioSec < untilSec) {
      const chunk = await exporter!.render(500)
      if (!chunk || !chunk.samples.length) {
        audioDone = true
        break
      }
      const sample = new AudioSample({ data: chunk.samples, format: 'f32', numberOfChannels: 2, sampleRate: 48000, timestamp: audioSec })
      await audio!.add(sample)
      sample.close()
      audioSec += chunk.samples.length / 2 / 48000
    }
  }

  const titleUntil = 2600
  const t0 = performance.now()
  try {
    for (let f = 0; f < frames; f++) {
      if (signal.cancelled) throw new ExportCancelled()
      const tMs = (f / o.fps) * 1000
      const tick = msToTick(tl.tempo, startMs + tMs)
      stage.render(Math.min(tick, endTick + 2000))
      ctx.drawImage(glCanvas, 0, 0, w, hgt)
      drawOverlay(ctx, w, hgt, o, tMs < titleUntil ? 1 - Math.max(0, (tMs - titleUntil + 500) / 500) : 0)
      await video.add(f / o.fps, 1 / o.fps)
      if (f % o.fps === 0) await pumpAudio(f / o.fps + 1)
      if (f % 4 === 0) {
        onProgress(f / frames)
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    await pumpAudio(durMs / 1000 + 1)
    video.close()
    audio?.close()
    await output.finalize()
  } catch (e) {
    await output.cancel().catch(() => {})
    throw e
  } finally {
    exporter?.destroy()
    stage.dispose()
  }
  onProgress(1)
  console.info(`video: ${frames} frames in ${Math.round(performance.now() - t0)} ms`)
  const buf = (output.target as BufferTarget).buffer!
  return { bytes: new Uint8Array(buf), mime: 'video/mp4', ext: 'mp4' }
}

function drawOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, o: VideoOptions, titleAlpha: number) {
  const u = Math.min(w, h) / 720
  if (o.watermark) {
    ctx.save()
    ctx.globalAlpha = 0.72
    ctx.fillStyle = '#ff4d1f'
    const x = 26 * u
    const y = 26 * u
    ctx.beginPath()
    ctx.moveTo(x + 11 * u, y + 26 * u)
    ctx.bezierCurveTo(x + 6 * u, y + 20 * u, x, y + 12 * u, x, y + 7 * u)
    ctx.bezierCurveTo(x, y + 2 * u, x + 5 * u, y, x + 11 * u, y)
    ctx.bezierCurveTo(x + 17 * u, y, x + 22 * u, y + 2 * u, x + 22 * u, y + 7 * u)
    ctx.bezierCurveTo(x + 22 * u, y + 12 * u, x + 16 * u, y + 20 * u, x + 11 * u, y + 26 * u)
    ctx.fill()
    ctx.fillStyle = '#ece8e1'
    ctx.font = `700 ${24 * u}px "Barlow Condensed", sans-serif`
    ctx.textBaseline = 'middle'
    ctx.fillText('SHREDLINE', x + 32 * u, y + 13 * u)
    ctx.restore()
  }
  if (titleAlpha > 0) {
    ctx.save()
    ctx.globalAlpha = titleAlpha
    const pad = 28 * u
    ctx.fillStyle = 'rgba(11,11,12,0.82)'
    ctx.font = `600 ${30 * u}px "Barlow", sans-serif`
    const tw = ctx.measureText(o.title).width
    ctx.font = `500 ${18 * u}px "Barlow", sans-serif`
    const pw = ctx.measureText(o.part).width
    const bw = Math.max(tw, pw) + pad * 1.4
    const bh = 78 * u
    const by = h - bh - 80 * u
    ctx.fillRect(pad, by, bw, bh)
    ctx.fillStyle = '#ff4d1f'
    ctx.fillRect(pad, by, 4 * u, bh)
    ctx.fillStyle = '#ece8e1'
    ctx.textBaseline = 'alphabetic'
    ctx.font = `600 ${30 * u}px "Barlow", sans-serif`
    ctx.fillText(o.title, pad + 20 * u, by + 38 * u)
    ctx.fillStyle = '#a39d94'
    ctx.font = `500 ${18 * u}px "Barlow", sans-serif`
    ctx.fillText(o.part, pad + 20 * u, by + 63 * u)
    ctx.restore()
  }
}
