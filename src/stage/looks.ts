// Guitar finishes, woods, hardware and stage presets. Pure data, shared by UI and renderer.

export interface Finish {
  id: string
  name: string
  color: string // swatch and base colour
  texture: 'solid' | 'burst' | 'tiger' | 'acrylic'
  metal: number // 0 lacquer .. 1 metallic flake
  rough: number
  headstock: 'match' | 'black'
  /** Acrylic only: how far light travels before taking on the tint (cm). */
  depth?: number
}

export const FINISHES: Finish[] = [
  { id: 'clear', name: 'Clear acrylic', color: '#f2f5f7', texture: 'acrylic', metal: 0, rough: 0.04, headstock: 'black', depth: 60 },
  { id: 'smoke', name: 'Smoke acrylic', color: '#3b3d42', texture: 'acrylic', metal: 0, rough: 0.05, headstock: 'black', depth: 5 },
  { id: 'ember-acrylic', name: 'Ember acrylic', color: '#ff5a26', texture: 'acrylic', metal: 0, rough: 0.05, headstock: 'black', depth: 7 },
  { id: 'midnight', name: 'Midnight', color: '#0d0d10', texture: 'solid', metal: 0, rough: 0.28, headstock: 'match' },
  { id: 'burst', name: 'Cherry burst', color: '#8a2414', texture: 'burst', metal: 0, rough: 0.3, headstock: 'black' },
  { id: 'arctic', name: 'Aged white', color: '#e7e1d3', texture: 'solid', metal: 0, rough: 0.32, headstock: 'match' },
  { id: 'seafoam', name: 'Seafoam', color: '#86bba5', texture: 'solid', metal: 0, rough: 0.3, headstock: 'match' },
  { id: 'gold', name: 'Gold flake', color: '#b8923c', texture: 'solid', metal: 0.75, rough: 0.38, headstock: 'black' },
  { id: 'ember', name: 'Ember flake', color: '#b23a16', texture: 'solid', metal: 0.6, rough: 0.36, headstock: 'match' },
  { id: 'tiger', name: 'Tiger maple', color: '#c98a3a', texture: 'tiger', metal: 0, rough: 0.3, headstock: 'black' },
  { id: 'oxblood', name: 'Oxblood', color: '#4a0f12', texture: 'solid', metal: 0, rough: 0.3, headstock: 'match' },
]

export const FRETBOARDS = [
  { id: 'rosewood', name: 'Rosewood' },
  { id: 'ebony', name: 'Ebony' },
  { id: 'maple', name: 'Maple' },
] as const

export const HARDWARE = [
  { id: 'chrome', name: 'Chrome', color: '#d9dadc', rough: 0.18 },
  { id: 'black', name: 'Black', color: '#1c1c1f', rough: 0.35 },
  { id: 'gold', name: 'Gold', color: '#d4b26a', rough: 0.22 },
] as const

export const STAGES = [
  { id: 'club', name: 'Club', note: 'Brick wall, bare bulbs' },
  { id: 'arena', name: 'Arena', note: 'Light rig and haze' },
  { id: 'studio', name: 'Studio', note: 'Wood slats, one lamp' },
  { id: 'blackout', name: 'Blackout', note: 'Just you and a spotlight' },
  { id: 'photo', name: 'Your photo', note: 'Any picture as the backdrop' },
] as const

export const EFFECTS = [
  { id: 'sparks', name: 'Sparks on every note' },
  { id: 'lightning', name: 'Lightning on big hits' },
  { id: 'storm', name: 'Rainstorm' },
  { id: 'embers', name: 'Rising embers' },
  { id: 'snow', name: 'Holiday snow and lights' },
  { id: 'haze', name: 'Light beams in haze' },
] as const

export type StageId = (typeof STAGES)[number]['id']
export type EffectId = (typeof EFFECTS)[number]['id']

export interface Look {
  finish: string
  customColor: string | null
  fretboard: string
  hardware: string
  stage: StageId
  effects: Record<EffectId, boolean>
}

export const DEFAULT_LOOK: Look = {
  finish: 'clear',
  customColor: null,
  fretboard: 'rosewood',
  hardware: 'chrome',
  stage: 'club',
  effects: { sparks: true, lightning: true, storm: false, embers: true, snow: false, haze: true },
}

export function finishFor(look: Look): Finish {
  if (look.customColor) return { id: 'custom', name: 'Custom', color: look.customColor, texture: 'solid', metal: 0.2, rough: 0.3, headstock: 'match' }
  return FINISHES.find((f) => f.id === look.finish) ?? FINISHES[0]
}
