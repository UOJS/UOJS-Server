import { creature, lootPack } from '@uojs/server/scripting';
import { BODY_PART_OR_BONES } from '../../_tokuno-creatures.ts';

/**
 * A zombie. Goes for people on sight.
 * No poison up to regular harms it.
 * It carries a body part or bones.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('zombie', {
  name: 'a zombie',
  bodies: [3],
  hits: [28, 42],
  damage: [3, 7],
  str: 58,
  dex: 41,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 43,
  tactics: 43,
  skills: { 'Resisting Spells': 27.6 },
  armor: 18,
  resists: { physical: [15, 20], cold: [20, 30], poison: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 1,
  sound: 471,
  loot: [...lootPack('meager'), BODY_PART_OR_BONES],
});
