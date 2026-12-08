import { mountainKing } from './mountain-king'
import { carol } from './carol'
import { bumblebee } from './bumblebee'
import { emberRun, nightDrive, firstSong } from './originals'

export interface BuiltinSong {
  id: string
  title: string
  artist: string
  level: 'Easy' | 'Medium' | 'Hard'
  tex: string
}

export const BUILTIN: BuiltinSong[] = [
  { id: 'first-chords', title: 'First Chords', artist: 'Shredline original', level: 'Easy', tex: firstSong },
  { id: 'night-drive', title: 'Night Drive', artist: 'Shredline original', level: 'Medium', tex: nightDrive },
  { id: 'mountain-king', title: 'Hall of the Mountain King', artist: 'Grieg, arranged', level: 'Medium', tex: mountainKing },
  { id: 'carol', title: 'Carol of the Bells', artist: 'Leontovych, arranged', level: 'Medium', tex: carol },
  { id: 'ember-run', title: 'Ember Run', artist: 'Shredline original', level: 'Hard', tex: emberRun },
  { id: 'bumblebee', title: 'Flight of the Bumblebee', artist: 'Rimsky-Korsakov, arranged', level: 'Hard', tex: bumblebee },
]
