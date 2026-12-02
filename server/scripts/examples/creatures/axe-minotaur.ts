import { creature } from '@uojs/server/scripting';

/**
 * A minotaur with a great axe: a creature whose art is the shard's own.
 * Goes for people on sight.
 *
 * Its body, 32, is one the client has no art for. A client shows it only with
 * animation files that have it (anim.idx and anim.mul with body 32 added,
 * named in ClassicUO's files_override); a client without them shows nothing
 * where it stands. It has walking, standing and attack frames, and none for
 * dying: its corpse is not drawn.
 */
export default creature('axe-minotaur', {
  name: 'a minotaur axeman',
  bodies: [32],
  hits: [180, 220],
  damage: [12, 18],
  str: 240,
  dex: 80,
  int: 40,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 85,
  armor: 30,
  aggroRange: 10,
  sound: 427,
  gold: [120, 180],
});
