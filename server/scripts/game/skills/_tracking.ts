import type { Being } from '@uojs/server/scripting';

/**
 * What a tracker knows of their quarry, from Samurai Empire on: whom they chose to track, and where that one stood
 * then, kept on the tracker (tracking.ts). The farther the quarry has moved
 * since, the more a ninja's Backstab, Death Strike and Surprise Attack make
 * of it (the bonus forgets what it knew once asked, as of Publish 40).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface TrackInfo {
  target: number;
  map: number;
  x: number;
  y: number;
}

export const trackInfoOf = (tracker: Being): TrackInfo | undefined =>
  tracker.data['trackInfo'] as TrackInfo | undefined;

/**
 * How far, in tiles, the tracked quarry has moved since it was chosen;
 * nothing for any other. What was known is forgotten. From Mondain's Legacy
 * on it is at most ten and a tenth of the tracker's Tracking.
 */
export function stalkingBonus(tracker: Being, target: Being): number {
  const info = trackInfoOf(tracker);
  if (!info || info.target !== target.serial || info.map !== target.map) return 0;
  delete tracker.data['trackInfo'];
  const bonus = Math.hypot(info.x - target.x, info.y - target.y);
  return tracker.engine.era.atLeast('ml')
    ? Math.min(bonus, 10 + tracker.skill('Tracking') / 10)
    : bonus;
}
