// Flight of the Bumblebee (Nikolai Rimsky-Korsakov, 1900). Arrangement for Shredline.
// Chromatic sixteenths in one hand position: a speed workout, so start slow.
import { bars, chord, drums, repeat, run, times } from './helpers'

const dive1 = run('E5 D#5 D5 C#5 D5 C#5 C5 B4 C5 B4 A#4 A4 G#4 G4 F#4 F4', 8, 16)
const dive2 = run('E4 D#4 D4 C#4 D4 C#4 C4 B3 C4 B3 A#3 A3 G#3 G3 F#3 F3', 3, 16)
const buzzA = run('A3 G#3 G3 F#3 F3 A#3 A3 G#3 A3 G#3 G3 F#3 F3 F#3 G3 G#3', 3, 16)
const buzzD = run('D4 C#4 C4 B3 A#3 D#4 D4 C#4 D4 C#4 C4 B3 A#3 B3 C4 C#4', 3, 16)
const buzzHi = run('A4 G#4 G4 F#4 F4 A#4 A4 G#4 A4 G#4 G4 F#4 F4 F#4 G4 G#4', 4, 16)
const land = run('A3 G#3 G3 F#3 F3 F#3 G3 G#3', 3, 16) + ' 7.4{v}.4 r.4'

const A5 = '5.6 7.5 7.4'
const D5 = '5.5 7.4 7.3'
const E5 = '0.6 2.5 2.4'
const chug = (c: string) => times(chord(c, 'pm'), 8, 8)
const bassRun = (n: string) => times(n, 8, 8)

const fly = drums('k+h h s+h h k+h k+h s+h h')
const flyCrash = drums('k+c h s+h h k+h k+h s+h h')

const lead = bars(
  '\\section "Dive" ' + dive1, dive2,
  '\\section "Buzz" ' + buzzA, buzzA, buzzD, buzzD,
  '\\section "Swarm" ' + buzzHi, buzzHi, buzzA, buzzA,
  land,
)
const rhythm = bars(
  times(chord(E5), 1, 1), times(chord(E5, 'v'), 1, 1),
  chug(A5), chug(A5), chug(D5), chug(D5),
  chug(A5), chug(A5), chug(A5), chug(E5),
  chord(A5) + '.2 r.2',
)
const bass = bars(
  '0.4.1', '0.4.1',
  bassRun('0.3'), bassRun('0.3'), bassRun('0.2'), bassRun('0.2'),
  bassRun('0.3'), bassRun('0.3'), bassRun('0.3'), bassRun('0.4'),
  '0.3.2 r.2',
)
const drum = bars(
  drums('c - - - - - - -'), drums('t t m m f f s s'),
  flyCrash, fly, flyCrash, fly,
  flyCrash, fly, fly, drums('k+h k+h s+h k+h s s s s'),
  drums('k+c - - -', 4),
)

export const bumblebee = String.raw`\title "Flight of the Bumblebee" \artist "Nikolai Rimsky-Korsakov (1900), arranged for Shredline"
\track "Lead" \instrument 30
\tempo 132
` + lead + String.raw`
\track "Rhythm" \instrument 29
` + rhythm + String.raw`
\track "Bass" \instrument 34
\tuning (G2 D2 A1 E1)
` + bass + String.raw`
\track "Drums" \instrument percussion \articulation defaults
` + drum
