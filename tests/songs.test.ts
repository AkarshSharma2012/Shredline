import { describe, expect, it } from 'vitest'
import * as at from '@coderline/alphatab'
import { BUILTIN } from '../src/songs'
import { buildTimeline } from '../src/core/timeline'

at.Logger.logLevel = at.LogLevel.None

function diagnostics(tex: string) {
  try {
    at.importer.ScoreLoader.loadAlphaTex(tex)
    return ''
  } catch (e: any) {
    const x = e.inner ?? e
    return [...(x.lexerDiagnostics?.items ?? []), ...(x.parserDiagnostics?.items ?? []), ...(x.semanticDiagnostics?.items ?? [])]
      .filter((d: any) => d.severity >= 2)
      .map((d: any) => `${d.message} @${d.start?.line}:${d.start?.col}`)
      .join('\n')
  }
}

describe.each(BUILTIN)('$title', (song) => {
  it('parses', () => {
    expect(diagnostics(song.tex)).toBe('')
  })

  it('has full bars in every track', () => {
    const score = at.importer.ScoreLoader.loadAlphaTex(song.tex)
    const problems: string[] = []
    for (const track of score.tracks) {
      expect(track.staves[0].bars.length).toBe(score.masterBars.length)
      track.staves[0].bars.forEach((bar, i) => {
        const want = bar.masterBar.calculateDuration()
        const got = bar.voices[0].beats.reduce((s, b) => s + b.playbackDuration, 0)
        if (got !== want) problems.push(`${track.name} bar ${i + 1}: ${got} of ${want}`)
      })
    }
    expect(problems).toEqual([])
  })

  it('keeps notes on the neck', () => {
    const score = at.importer.ScoreLoader.loadAlphaTex(song.tex)
    const tl = buildTimeline(score, 0)
    expect(tl.notes.length).toBeGreaterThan(20)
    for (const n of tl.notes) {
      expect(n.fret).toBeGreaterThanOrEqual(0)
      expect(n.fret).toBeLessThanOrEqual(22)
      expect(n.finger).toBeGreaterThanOrEqual(0)
    }
  })
})
