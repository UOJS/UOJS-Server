import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { RATMAN_NAMES, namedFrom } from './_tribal-names.ts';

/**
 * A ratman. Goes for people on sight, casts spells.
 * Its body yields 1 meat, 8 hides. It rummages through corpses.
 * It carries six of a reagent.
 * One in fifty carries a stone statue or bust.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ratman mage', {
  name: 'a ratman',
  bodies: [143],
  hits: [88, 108],
  damage: [7, 14],
  str: 163,
  dex: 116,
  int: 198,
  stepSeconds: 0.4,
  wrestling: 63,
  tactics: 63,
  skills: { 'Evaluating Intelligence': 75.1, Magery: 75.1, 'Resisting Spells': 77.6 },
  armor: 44,
  resists: {
    physical: [40, 45],
    fire: [10, 20],
    cold: [10, 20],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1, hides: 8 },
  sound: 437,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('low scrolls'),
    { item: REAGENTS, amount: 6 },
    {
      item: [0x139a, 0x1227, 0x139b, 0x1226, 0x139c, 0x1224, 0x1225, 0x12cb, 0x12ca],
      chance: 0.02,
    },
  ],
  onSpawn: namedFrom(RATMAN_NAMES),
});
