// Original songs written for Shredline.
import { bars, chord, drums, repeat, times } from './helpers'

// ---------- Ember Run: a galloping E minor riff with a short solo ----------
const gallop = (n = 3) => Array.from({ length: n }, () => `0.6{pm}.8 0.6{pm}.16 0.6{pm}.16`).join(' ')
const C5 = '3.5 5.4'
const D5 = '5.5 7.4'
const B5 = '2.5 4.4'
const E5 = '0.6 2.5 2.4'
const riffA = gallop() + ` ${chord(C5)}.8 ${chord(D5)}.8`
const riffB = gallop() + ` ${chord(B5)}.4`
const emberRhythm = bars(
  '\\section "Riff" ' + riffA, riffA, riffA, riffB,
  riffA, riffA, riffA, riffB,
  '\\section "Solo" ' + times(chord(C5, 'pm'), 8, 8), times(chord(D5, 'pm'), 8, 8), times(chord(E5, 'pm'), 8, 8), times(chord(B5, 'pm'), 8, 8),
  '\\section "Riff" ' + riffA, riffA, riffB,
  chord(E5, 'v') + '.1',
)
const emberLead = bars(
  'r.1', 'r.1', 'r.1', 'r.1',
  '5.2.4 8.2.8 7.2.8 5.2.4 3.2.4',
  '5.2{v}.2 4.3.4 3.2.4',
  '8.2.4 5.1.8 7.1.8 3.1{b (0 4)}.4 3.1.4',
  '7.2{v}.2 r.2',
  '12.3{h}.8 14.3.8 12.2.8 15.2.8 12.1.8 15.1.8 12.1.8 15.2.8',
  '15.2{b (0 4)}.2 12.1{v}.2',
  '15.1.16 12.1.16 15.2.16 12.2.16 15.1.16 12.1.16 15.2.16 12.2.16 14.3.16 12.3.16 14.4.16 12.4.16 14.4.16 12.4.16 14.5.16 12.5.16',
  '14.4{sl}.4 12.4.4 14.5{v}.2',
  'r.1', 'r.1', 'r.1',
  chord('12.1 12.2', 'v') + '.1',
)
const bassGallop = (n: string) => Array.from({ length: 3 }, () => `${n}.8 ${n}.16 ${n}.16`).join(' ')
const emberBassA = bassGallop('0.4') + ' 3.3.8 5.3.8'
const emberBassB = bassGallop('0.4') + ' 2.3.4'
const emberBass = bars(
  emberBassA, emberBassA, emberBassA, emberBassB,
  emberBassA, emberBassA, emberBassA, emberBassB,
  times('3.3', 8, 8), times('5.3', 8, 8), times('0.4', 8, 8), times('2.3', 8, 8),
  emberBassA, emberBassA, emberBassB,
  '0.4.1',
)
const gallopDrums = drums('k+h - k k s+h - k k k+h - k k s+h - k k', 16)
const gallopCrash = drums('k+c - k k s+h - k k k+h - k k s+h - k k', 16)
const rock = drums('k+h h s+h h k+h k+h s+h h')
const emberDrums = bars(
  gallopCrash, ...repeat(gallopDrums, 3), gallopCrash, ...repeat(gallopDrums, 3),
  drums('k+c h s+h h k+h k+h s+h h'), rock, rock, drums('k+h h s+h h s s s s'),
  gallopCrash, gallopDrums, gallopDrums,
  drums('k+c', 1),
)
export const emberRun = String.raw`\title "Ember Run" \artist "Shredline original"
\track "Riff" \instrument 30
\tempo 150
` + emberRhythm + String.raw`
\track "Lead" \instrument 30
` + emberLead + String.raw`
\track "Bass" \instrument 34
\tuning (G2 D2 A1 E1)
` + emberBass + String.raw`
\track "Drums" \instrument percussion \articulation defaults
` + emberDrums

// ---------- Night Drive: clean arpeggios under a slow, bendy lead ----------
const arp = {
  Am: '0.5.8 2.4.8 2.3.8 1.2.8 0.1.8 1.2.8 2.3.8 2.4.8',
  F: '1.6.8 3.4.8 2.3.8 1.2.8 0.1.8 1.2.8 2.3.8 3.4.8',
  C: '3.5.8 2.4.8 0.3.8 1.2.8 0.1.8 1.2.8 0.3.8 2.4.8',
  G: '3.6.8 2.5.8 0.4.8 0.3.8 0.2.8 3.1.8 0.2.8 0.3.8',
}
const nightRhythm = bars(
  '\\section "Cruise" ' + arp.Am, arp.F, arp.C, arp.G,
  '\\section "Lights" ' + arp.Am, arp.F, arp.C, arp.G,
  arp.Am, arp.F, arp.G, arp.Am,
  chord('0.5 2.4 2.3 1.2 0.1', 'v') + '.1',
)
const nightLead = bars(
  'r.1', 'r.1', 'r.1', 'r.1',
  'r.4 5.1.8 8.1.8 7.1{sl}.4 10.1.4',
  '10.1{v}.2 8.1.8 7.1.8 5.1.4',
  '8.2{b (0 4)}.4 5.1.4 5.2{h}.8 8.2.8 5.2.4',
  '7.3{sl}.4 9.3.4 9.3{v}.2',
  'r.4 5.1.8 8.1.8 10.1{b (0 4)}.4 12.1.4',
  '13.1.8 12.1.8 10.1.8 12.1{h}.8 13.1.4 12.1.4',
  '10.1.4 8.1.4 7.1{sl}.4 5.1.4',
  '5.1{v}.1',
  'r.1',
)
const nightBass = bars(
  '0.3.1', '1.4.1', '3.3.1', '3.4.1',
  '0.3.2 0.3.4 0.3.4', '1.4.2 1.4.4 1.4.4', '3.3.2 3.3.4 3.3.4', '3.4.2 3.4.4 3.4.4',
  '0.3.2 0.3.4 0.3.4', '1.4.2 1.4.4 1.4.4', '3.4.2 3.4.4 3.4.4', '0.3.1',
  '0.3.1',
)
const softGroove = drums('k+h h x+h h k+h k+h x+h h')
const nightDrums = bars(
  ...repeat(drums('h h h h h h h h'), 4),
  ...repeat(softGroove, 7), drums('k+h h s+h h s s s s'),
  drums('k+c', 1),
)
export const nightDrive = String.raw`\title "Night Drive" \artist "Shredline original"
\track "Arpeggios" \instrument 27
\tempo 92
` + nightRhythm + String.raw`
\track "Lead" \instrument 29
` + nightLead + String.raw`
\track "Bass" \instrument 33
\tuning (G2 D2 A1 E1)
` + nightBass + String.raw`
\track "Drums" \instrument percussion \articulation defaults
` + nightDrums

// ---------- First Chords: four open chords, strummed in quarters ----------
const G = chord('3.6 2.5 0.4 0.3 0.2 3.1')
const Em = chord('0.6 2.5 2.4 0.3 0.2 0.1')
const C = chord('3.5 2.4 0.3 1.2 0.1')
const D = chord('0.4 2.3 3.2 2.1')
const strum = (c: string) => times(c, 4, 4)
const firstChords = bars(
  '\\section "Verse" ' + strum(G), strum(Em), strum(C), strum(D),
  strum(G), strum(Em), strum(C), strum(D),
  '\\section "Again" ' + strum(G), strum(Em), strum(C), strum(D),
  `${G}.1`,
)
const firstBass = bars(
  ...repeat(['3.4.2 3.4.2', '0.4.2 0.4.2', '3.3.2 3.3.2', '0.2.2 0.2.2'].join(' |\n'), 3),
  '3.4.1',
)
const firstDrums = bars(...repeat(drums('k+h h s+h h k+h h s+h h'), 12), drums('k+c', 1))
export const firstSong = String.raw`\title "First Chords" \artist "Shredline original"
\track "Chords" \instrument 25
\tempo 84
` + firstChords + String.raw`
\track "Bass" \instrument 33
\tuning (G2 D2 A1 E1)
` + firstBass + String.raw`
\track "Drums" \instrument percussion \articulation defaults
` + firstDrums
