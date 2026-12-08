// Carol of the Bells (Mykola Leontovych, "Shchedryk", 1916). Arrangement for Shredline, in 3/4.
import { bars, chord, drums, repeat, times } from './helpers'

const bell = '3.1.4 2.1.8 3.1.8 0.1.4' // G F# G E, the four-note ostinato
const bellHigh = '15.1.4 14.1.8 15.1.8 12.1.4'
const climb = [
  '7.1.4 7.1.8 5.1.8 3.1.4',
  '5.1.4 5.1.8 7.1.8 5.1.4',
  '3.1.4 3.1.8 2.1.8 0.1.4',
  '2.1.4 3.1.8 5.1.8 7.1.4',
  '12.1.4 12.1.8 10.1.8 8.1.4',
  '10.1.4 10.1.8 12.1.8 10.1.4',
  '8.1.4 8.1.8 7.1.8 5.1.4',
  '7.1{v}.2{d}',
]
const E5 = '0.6 2.5 2.4'
const D5 = '5.5 7.4 7.3'
const C5 = '3.5 5.4 5.3'
const B5 = '2.5 4.4 4.3'
const walk = [E5, D5, C5, B5]
const held = walk.map((c) => chord(c) + '.2{d}')
const chug = walk.map((c) => times(chord(c, 'pm'), 6, 8))
const bassWalk = ['2.2', '0.2', '3.3', '2.3']

const waltz = drums('k+h h s+h h k+h h')
const waltzCrash = drums('k+c h s+h h k+h h')
const drive = drums('k+h k+h s+h k+h k+h s+h')
const driveCrash = drums('k+c k+h s+h k+h k+h s+h')

const lead = bars(
  ...repeat('r.2{d}', 8),
  '\\section "Bells"  ' + bellHigh, ...repeat(bellHigh, 7),
  '\\section "Choir" ' + climb[0], ...climb.slice(1),
  '\\section "Storm" ' + bellHigh, ...repeat(bellHigh, 6),
  chord('12.1 12.2', 'v') + '.2{d}',
)
const rhythm = bars(
  '\\section "Intro" ' + bell, ...repeat(bell, 7),
  ...repeat(bell, 8),
  ...held, ...held,
  ...chug, ...chug.slice(0, 3),
  chord(E5, 'v') + '.2{d}',
)
const bassLine = (n: string) => n + '.2{d}'
const bass = bars(
  ...repeat('r.2{d}', 4), ...bassWalk.map(bassLine),
  ...bassWalk.map(bassLine), ...bassWalk.map(bassLine),
  ...bassWalk.map(bassLine), ...bassWalk.map(bassLine),
  ...bassWalk.map((n) => times(n, 6, 8)), ...bassWalk.slice(0, 3).map((n) => times(n, 6, 8)),
  '2.2.2{d}',
)
const drum = bars(
  ...repeat(drums('h h h h h h'), 4), ...repeat(drums('k+h h h h h h'), 4),
  waltzCrash, ...repeat(waltz, 3), waltzCrash, ...repeat(waltz, 3),
  waltzCrash, ...repeat(waltz, 3), waltzCrash, ...repeat(waltz, 3),
  driveCrash, ...repeat(drive, 3), driveCrash, ...repeat(drive, 2),
  drums('k+c', 2) + ' r.4',
)

export const carol = String.raw`\title "Carol of the Bells" \artist "Mykola Leontovych (1916), arranged for Shredline"
\track "Lead" \instrument 30
\ts 3 4 \tempo 152
` + lead + String.raw`
\track "Rhythm" \instrument 27
\ts 3 4
` + rhythm + String.raw`
\track "Bass" \instrument 34
\tuning (G2 D2 A1 E1)
\ts 3 4
` + bass + String.raw`
\track "Drums" \instrument percussion \articulation defaults
\ts 3 4
` + drum
