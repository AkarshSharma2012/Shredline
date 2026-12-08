import { describe, expect, it } from 'vitest'
import * as at from '@coderline/alphatab'
import { parseTextTab, splitDuration, TabParseError } from '../src/core/texttab'
import { buildTimeline } from '../src/core/timeline'

at.Logger.logLevel = at.LogLevel.None

const riff = `Some riff - by me
e|----------------|----------------|
B|----------------|----------------|
G|----------------|-------5h7------|
D|--------2---2---|---5/7-----7b9--|
A|----3-------3---|-0--------------|
E|-0----------0---|----------------|
`

function load(text: string) {
  const r = parseTextTab(text, { title: 'Test', tempo: 120 })
  const score = at.importer.ScoreLoader.loadAlphaTex(r.tex)
  return { r, score, tl: buildTimeline(score, 0) }
}

describe('text tab parser', () => {
  it('splits durations into notatable values', () => {
    expect(splitDuration(32)).toEqual(['1'])
    expect(splitDuration(12)).toEqual(['4{d}'])
    expect(splitDuration(10)).toEqual(['4', '16'])
  })

  it('reads strings, frets and bars', () => {
    const { r, tl } = load(riff)
    expect(r.strings).toBe(6)
    expect(r.bars).toBe(2)
    expect(tl.tuning).toEqual([40, 45, 50, 55, 59, 64])
    const first = tl.notes[0]
    expect(first.string).toBe(0)
    expect(first.fret).toBe(0)
    expect(first.midi).toBe(40)
    // A string fret 3 = C3
    expect(tl.notes[1].midi).toBe(48)
  })

  it('places notes in time from their spacing', () => {
    const { tl } = load(riff)
    const ticks = tl.notes.filter((n) => n.tick < 3840).map((n) => n.tick)
    // Columns 1, 5, 9, 13 of 16 -> roughly every quarter note.
    expect(ticks[0]).toBeLessThan(ticks[1])
    expect(tl.bars).toHaveLength(2)
    expect(tl.bars[1].tick).toBe(3840)
  })

  it('keeps techniques', () => {
    const { tl } = load(riff)
    const bar2 = tl.notes.filter((n) => n.tick >= 3840)
    expect(bar2.find((n) => n.fret === 5 && n.string === 2)?.slideTo).toBe(7)
    expect(bar2.find((n) => n.fret === 7 && n.string === 3)?.legato).toBe('h')
    const bent = bar2.find((n) => n.bend > 0)
    expect(bent?.fret).toBe(7)
    expect(bent?.bend).toBe(2)
  })

  it('reads bass tabs and drop tunings', () => {
    const bass = `G|----------|\nD|----------|\nA|-----3----|\nE|-0------5-|`
    const b = load(bass)
    expect(b.r.bass).toBe(true)
    expect(b.tl.tuning).toEqual([28, 33, 38, 43])
    const drop = `e|-----|\nB|-----|\nG|-----|\nD|-----|\nA|-----|\nD|-0---|`
    expect(load(drop).tl.tuning[0]).toBe(38)
  })

  it('rejects text with no tab', () => {
    expect(() => parseTextTab('just some lyrics\nand chords G C D')).toThrow(TabParseError)
  })
})
