import { creature } from '@uojs/server/scripting';
import { BODY_PART_OR_BONES } from '../../_tokuno-creatures.ts';

/**
 * A cursed soul. Fights only when it is attacked, and leaves a body part or
 * bones. The cursed souls of Haochi's Trials (game/features/dojo-quests/haochi.ts)
 * are these: it is one creature, in every era.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cursed soul', {
  name: 'a cursed soul',
  bodies: [3],
  hits: [10, 20],
  damage: [3, 7],
  str: 30,
  dex: 50,
  int: 20,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 10,
  skills: { 'Resisting Spells': 10 },
  resists: { physical: [15, 20], fire: [8, 12] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 471,
  fame: 200,
  karma: -200,
  loot: [BODY_PART_OR_BONES],
});
