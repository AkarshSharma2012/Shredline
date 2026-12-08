// In the Hall of the Mountain King (Edvard Grieg, 1875). Arrangement for Shredline.
// The melody climbs through four tempos, the way the original speeds up.
import { bars, chord, drums, repeat, times } from './helpers'

// Melody, E minor phrase then the same phrase on the fifth (B minor).
const mE = [
  '2.4.8 4.4.8 5.4.8 2.3.8 4.3.8 5.4.8 4.3.4',
  '3.3.8 4.4.8 3.3.4 2.3.8 3.4.8 2.3.4',
  '2.4.8 4.4.8 5.4.8 2.3.8 4.3.8 5.4.8 4.3.8 5.2.8',
  '3.2.8 4.3.8 5.4.8 4.3.8 3.2{v}.2',
]
const mB = [
  '4.3.8 2.2.8 3.2.8 5.2.8 2.1.8 3.2.8 2.1.4',
  '6.2.8 2.2.8 6.2.4 5.2.8 1.2.8 5.2.4',
  '4.3.8 2.2.8 3.2.8 5.2.8 2.1.8 3.2.8 2.1.8 7.1.8',
  '5.1.8 2.1.8 3.2.8 2.1.8 5.1{v}.2',
]
const E5 = '0.6 2.5 2.4'
const Fs5 = '2.6 4.5 4.4'
const G5 = '3.6 5.5 5.4'
const B5 = '2.5 4.4 4.3'
const Cs5 = '4.5 6.4 6.3'
const D5 = '5.5 7.4 7.3'
const chugs = (c: string) => times(chord(c, 'pm'), 8, 8)
const rhythmE = [E5, Fs5, E5, G5].map(chugs)
const rhythmB = [B5, Cs5, B5, D5].map(chugs)
const bassE = ['0.4', '2.4', '0.4', '3.4'].map((n) => times(n, 8, 8))
const bassB = ['2.3', '4.3', '2.3', '5.3'].map((n) => times(n, 8, 8))

const groove = drums('k+h h s+h h k+h k+h s+h h')
const grooveCrash = drums('k+c h s+h h k+h k+h s+h h')
const fast = drums('k+h k+h s+h k+h k+h k+h s+h k+h')
const fastCrash = drums('k+c k+h s+h k+h k+h k+h s+h k+h')
const sparse = drums('k+h h h h k+h h h h')

const lead = bars(
  '\\section "Creep" \\tempo 108 ' + mE[0], mE[1], mE[2], mE[3], mB[0], mB[1], mB[2], mB[3],
  '\\section "March" \\tempo 132 ' + mE[0], mE[1], mE[2], mE[3], mB[0], mB[1], mB[2], mB[3],
  '\\section "Chase" \\tempo 160 ' + mE[0], mE[1], mE[2], mE[3], mB[0], mB[1], mB[2], mB[3],
  '\\section "Hall" \\tempo 188 ' + mE[0], mE[1], mE[0], mE[1],
  chord(E5, 'v') + '.1',
)
const rest8 = repeat('r.1', 8)
const rhythm = bars(...rest8, ...rhythmE, ...rhythmB, ...rhythmE, ...rhythmB, rhythmE[0], rhythmE[1], rhythmE[0], rhythmE[1], chord(E5, 'v') + '.1')
const bass = bars(...['0.4', '2.4', '0.4', '3.4'].map((n) => times(n, 4, 4)), ...['2.3', '4.3', '2.3', '5.3'].map((n) => times(n, 4, 4)), ...bassE, ...bassB, ...bassE, ...bassB, bassE[0], bassE[1], bassE[0], bassE[1], '0.4.1')
const drum = bars(
  ...repeat(sparse, 8),
  grooveCrash, ...repeat(groove, 3), grooveCrash, ...repeat(groove, 3),
  fastCrash, ...repeat(fast, 3), fastCrash, ...repeat(fast, 3),
  fastCrash, fast, fastCrash, fast,
  drums('k+c', 1),
)

export const mountainKing = String.raw`\title "Hall of the Mountain King" \artist "Edvard Grieg (1875), arranged for Shredline"
\track "Lead" \instrument 30
` + lead + String.raw`
\track "Rhythm" \instrument 29
` + rhythm + String.raw`
\track "Bass" \instrument 34
\tuning (G2 D2 A1 E1)
` + bass + String.raw`
\track "Drums" \instrument percussion \articulation defaults
` + drum
