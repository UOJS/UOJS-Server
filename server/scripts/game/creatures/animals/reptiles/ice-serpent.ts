import { creature, lootPack } from '@uojs/server/scripting';
import { BODY_PART_OR_BONES } from '../../_tokuno-creatures.ts';

/**
 * A giant ice serpent. Goes for people on sight.
 * Its body yields 4 meat, 15 hides.
 * It carries a body part or bones, and from Age of Shadows one in forty a glacial staff.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ice serpent', {
  name: 'a giant ice serpent',
  bodies: [89],
  hits: [130, 147],
  damage: [7, 17],
  str: 231,
  dex: 38,
  int: 76,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 78,
  anatomy: 39,
  skills: { 'Resisting Spells': 32.6 },
  armor: 32,
  resists: { physical: [30, 35], cold: [80, 90], poison: [15, 25], energy: [10, 20] },
  damageTypes: { physical: 10, cold: 90 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 4, hides: 15 },
  sound: 219,
  loot: [
    ...lootPack('meager'),
    BODY_PART_OR_BONES,
    { item: 'glacial staff', chance: 0.025, since: 'aos' },
  ],
});
