import { creature } from '@uojs/server/scripting';

/**
 * A steward, from High Seas (Publish 78, 31 August 2012), Clean Up
 * Britannia's reward of 10,000 points in the Bless Deed's place
 * (game/features/cleanup-britannia/index.ts places it from its deed and answers
 * for it): "a Steward", who stands in a public house as a mannequin does,
 * can be named and dressed, and "can be programmed with keywords to hand out
 * items to other players when they say the correct word or phrase". It
 * cannot be hurt and never moves.
 */
export default creature('cleanup steward', {
  name: 'a Steward',
  bodies: [400],
  hue: 1828,
  hits: [100, 100],
  damage: [1, 1],
  aggroRange: 0,
  invulnerable: true,
  since: 'hs',
});
