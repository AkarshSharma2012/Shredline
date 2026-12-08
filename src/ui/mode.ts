import type { Timeline } from '../core/timeline'

/** Learn and Play modes take over the player while they run. */
export interface Mode {
  blocksTransport: boolean
  start(): Promise<void>
  stop(): void
  frame?(tick: number): void
  onState?(playing: boolean): void
  onFinished?(): void
  onTimeline?(tl: Timeline): void
}
