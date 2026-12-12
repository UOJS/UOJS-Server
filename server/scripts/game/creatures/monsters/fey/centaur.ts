import { creature, lootPack } from '@uojs/server/scripting';
import { CENTAUR_NAMES, namedFrom } from '../humanoids/_tribal-names.ts';

/**
 * A centaur. Fights only when it is attacked, shooting its bow from a distance.
 * Its body yields 1 meat, 8 hides.
 * It carries eighty to ninety arrows, and its bow is left on its body.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('centaur', {
  name: 'a centaur',
  bodies: [101],
  hits: [130, 172],
  damage: [13, 24],
  str: 251,
  dex: 182,
  int: 96,
  stepSeconds: 0.4,
  wrestling: 98,
  tactics: 95,
  anatomy: 105,
  skills: { Archery: 97.6, 'Resisting Spells': 65.2 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [35, 45],
    cold: [25, 35],
    poison: [45, 55],
    energy: [35, 45],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { meat: 1, hides: 8 },
  sound: 679,
  loot: [
    ...lootPack('rich'),
    ...lootPack('average'),
    ...lootPack('gems'),
    { item: 'arrow', amount: [80, 90] },
    { item: 'bow' },
  ],
  onSpawn: namedFrom(CENTAUR_NAMES),
});
