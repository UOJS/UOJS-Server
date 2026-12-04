import { creature } from '@uojs/server/scripting';

/**
 * A mannequin, from High Seas (Publish 72 is the first word of it: "can no
 * longer be placed outside of a home"), and from Time of Legends a 2015
 * holiday gift (Publish 91: "A special NPC that you can use to store or
 * showcase armor and weapons in your house"). Placed from its deed by
 * game/features/mannequins/index.ts, which answers for it. It cannot be hurt
 * and never moves; it stands in the pale grey of a mannequin.
 */
export default creature('mannequin', {
  name: 'a Mannequin',
  bodies: [400],
  hue: 1828,
  hits: [100, 100],
  str: 100,
  dex: 100,
  int: 25,
  damage: [1, 1],
  aggroRange: 0,
  invulnerable: true,
  since: 'hs',
});
