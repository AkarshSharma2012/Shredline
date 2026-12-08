// Plain-text (ASCII) guitar and bass tabs -> alphaTex.
// Rhythm is not written in text tabs, so it is read from spacing: each bar is split into
// sixteenths (or thirty-seconds when busy) and note columns snap to the nearest slot.

const NOTE_NAMES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
const STANDARD: Record<number, number[]> = {
  4: [28, 33, 38, 43], // bass E1 A1 D2 G2
  5: [23, 28, 33, 38, 43], // 5-string bass
  6: [40, 45, 50, 55, 59, 64], // guitar E2 .. E4
  7: [35, 40, 45, 50, 55, 59, 64],
  8: [30, 35, 40, 45, 50, 55, 59, 64],
}
const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export interface TextTabResult {
  tex: string
  bars: number
  strings: number
  tuning: number[] // lowest string first
  bass: boolean
}

export class TabParseError extends Error {}

const TAB_LINE = /^\s*([A-Ga-g][#b]?)?\s*[|:]?\s*[-\d|hpbrx/\\~()^.vsSt*=<>]{6,}\s*\|?\s*$/

function isTabLine(line: string) {
  if (!TAB_LINE.test(line)) return false
  const dashes = (line.match(/-/g) || []).length
  return dashes >= 4 && dashes >= line.trim().length * 0.35
}

interface System {
  labels: (string | null)[]
  rows: string[]
}

function findSystems(text: string): System[] {
  const lines = text.replace(/\t/g, '    ').split(/\r?\n/)
  const systems: System[] = []
  let cur: string[] = []
  const flush = () => {
    if (cur.length >= 4 && cur.length <= 8) {
      const labels: (string | null)[] = []
      const rows: string[] = []
      for (const l of cur) {
        const m = l.match(/^\s*([A-Ga-g][#b]?)?\s*[|:]?/)!
        labels.push(m[1] ?? null)
        rows.push(l.slice(m[0].length).replace(/\s+$/, ''))
      }
      systems.push({ labels, rows })
    }
    cur = []
  }
  for (const l of lines) {
    if (isTabLine(l)) cur.push(l)
    else flush()
  }
  flush()
  return systems
}

function tuningFor(labels: (string | null)[]): number[] {
  const n = labels.length
  const std = (STANDARD[n] ?? STANDARD[6]).slice()
  // Labels run high to low (top line is the highest string).
  const low = labels.slice().reverse()
  return std.map((pitch, i) => {
    const lab = low[i]
    if (!lab) return pitch
    let pc = NOTE_NAMES[lab[0].toLowerCase()]
    if (lab[1] === '#') pc += 1
    if (lab[1] === 'b') pc -= 1
    pc = (pc + 12) % 12
    let best = pitch
    let bestD = 99
    for (let d = -5; d <= 5; d++) {
      if ((((pitch + d) % 12) + 12) % 12 === pc && Math.abs(d) < bestD) {
        best = pitch + d
        bestD = Math.abs(d)
      }
    }
    return best
  })
}

interface Tok {
  col: number
  fret: number | null // null = dead note
  effects: string[]
}

/** Reads the note tokens of one string row inside a bar. */
function readRow(row: string): Tok[] {
  const toks: Tok[] = []
  let i = 0
  while (i < row.length) {
    const ch = row[i]
    if (/\d/.test(ch)) {
      let j = i + 1
      if (j < row.length && /\d/.test(row[j]) && Number(row.slice(i, j + 1)) <= 24) j++
      toks.push({ col: i, fret: Number(row.slice(i, j)), effects: [] })
      i = j
      // Techniques written right after the fret.
      while (i < row.length) {
        const c = row[i]
        if (c === 'h' || c === 'p') toks[toks.length - 1].effects.push('h')
        else if (c === '/' || c === '\\' || c === 's') toks[toks.length - 1].effects.push('sl')
        else if (c === '~' || c === 'v') {
          if (!toks[toks.length - 1].effects.includes('v')) toks[toks.length - 1].effects.push('v')
        } else if (c === 'b') {
          const m = row.slice(i + 1).match(/^\(?(\d{1,2})\)?(r\(?(\d{1,2})\)?)?/)
          const t = toks[toks.length - 1]
          if (m && t.fret !== null) {
            const up = Math.max(1, Number(m[1]) - t.fret)
            const pts = m[2] ? `0 ${up * 2} 0` : `0 ${up * 2}`
            t.effects.push(`b (${pts})`)
            i += m[0].length
          } else if (t.fret !== null) t.effects.push('b (0 4)')
        } else if (c === 'r' || c === ')' || c === '(') {
          // release written separately or ghost brackets: nothing to add
        } else break
        i++
      }
      continue
    }
    if (ch === 'x' || ch === 'X') toks.push({ col: i, fret: null, effects: [] })
    i++
  }
  return toks
}

function splitBars(rows: string[]): string[][] {
  const width = Math.max(...rows.map((r) => r.length))
  const padded = rows.map((r) => r.padEnd(width, '-'))
  const cuts: number[] = []
  for (let c = 0; c < width; c++) {
    let bars = 0
    for (const r of padded) if (r[c] === '|') bars++
    if (bars >= Math.ceil(rows.length / 2)) cuts.push(c)
  }
  const out: string[][] = []
  let start = 0
  for (const c of [...cuts, width]) {
    const seg = padded.map((r) => r.slice(start, c).replace(/\|/g, '-'))
    if (seg[0].length >= 2 && seg.some((r) => /[\dxX]/.test(r))) out.push(seg)
    else if (seg[0].length >= 6) out.push(seg)
    start = c + 1
  }
  return out
}

const DURATIONS: [number, string][] = [
  [32, '1'],
  [24, '2{d}'],
  [16, '2'],
  [12, '4{d}'],
  [8, '4'],
  [6, '8{d}'],
  [4, '8'],
  [3, '16{d}'],
  [2, '16'],
  [1, '32'],
]

/** Splits a length in 32nd notes into alphaTex durations, largest first. */
export function splitDuration(units32: number): string[] {
  const out: string[] = []
  let left = units32
  for (const [u, d] of DURATIONS) {
    while (left >= u) {
      out.push(d)
      left -= u
    }
  }
  return out
}

function texDur(d: string) {
  // "4{d}" -> ".4{d}"
  return '.' + d
}

export function parseTextTab(text: string, opts: { title?: string; tempo?: number } = {}): TextTabResult {
  const systems = findSystems(text)
  if (!systems.length) throw new TabParseError('No tab lines found. Paste lines like e|--0--3--|, one per string.')
  const strings = systems[0].rows.length
  const tuning = tuningFor(systems[0].labels)
  const bass = strings <= 5 && tuning[0] < 36
  const barTexts: string[] = []

  for (const sys of systems) {
    if (sys.rows.length !== strings) continue
    for (const bar of splitBars(sys.rows)) {
      const width = bar[0].length
      // Gather note columns across strings.
      const cols = new Map<number, { s: number; t: Tok }[]>()
      bar.forEach((row, s) => {
        for (const t of readRow(row)) {
          const list = cols.get(t.col) ?? []
          list.push({ s, t })
          cols.set(t.col, list)
        }
      })
      // Two-digit frets on one string next to single digits on another share a column.
      const keys = [...cols.keys()].sort((a, b) => a - b)
      const merged: { col: number; notes: { s: number; t: Tok }[] }[] = []
      for (const k of keys) {
        const last = merged[merged.length - 1]
        const notes = cols.get(k)!
        if (last && k - last.col <= 1 && !notes.some((n) => last.notes.some((m) => m.s === n.s))) last.notes.push(...notes)
        else merged.push({ col: k, notes })
      }
      if (!merged.length) {
        barTexts.push('r.1')
        continue
      }
      const slots = merged.length > 16 ? 32 : 16
      const unit = 32 / slots
      const pos: number[] = []
      for (const m of merged) {
        let p = Math.round((m.col / Math.max(1, width - 1)) * slots)
        p = Math.min(p, slots - 1)
        if (pos.length && p <= pos[pos.length - 1]) p = pos[pos.length - 1] + 1
        pos.push(p)
      }
      // Too many columns for the grid: squeeze evenly.
      if (pos[pos.length - 1] >= slots) pos.forEach((_, i) => (pos[i] = Math.floor((i * slots) / pos.length)))
      const parts: string[] = []
      if (pos[0] > 0) for (const d of splitDuration(pos[0] * unit)) parts.push('r' + texDur(d))
      merged.forEach((m, i) => {
        const len = ((i + 1 < pos.length ? pos[i + 1] : slots) - pos[i]) * unit
        const durs = splitDuration(len)
        const notes = m.notes
          .sort((a, b) => a.s - b.s)
          .map(({ s, t }) => {
            const fx = t.effects.length ? `{${t.effects.join(' ')}}` : ''
            return `${t.fret === null ? 'x' : t.fret}.${s + 1}${fx}`
          })
        const head = notes.length === 1 ? notes[0] : `(${notes.join(' ')})`
        parts.push(head + texDur(durs[0]))
        for (const d of durs.slice(1)) parts.push('r' + texDur(d))
      })
      barTexts.push(parts.join(' '))
    }
  }
  if (!barTexts.length) throw new TabParseError('Found tab lines but no notes in them.')

  const high = tuning.slice().reverse()
  const name = (p: number) => PITCH_NAMES[p % 12] + (Math.floor(p / 12) - 1)
  const title = (opts.title || 'Pasted tab').replace(/"/g, "'")
  const tex =
    `\\title "${title}" \\tempo ${Math.round(opts.tempo ?? 100)}\n` +
    `\\track "${bass ? 'Bass' : 'Guitar'}" \\instrument ${bass ? 33 : 29}\n` +
    `\\tuning (${high.map(name).join(' ')})\n` +
    barTexts.join(' |\n') +
    ' |'
  return { tex, bars: barTexts.length, strings, tuning, bass }
}
