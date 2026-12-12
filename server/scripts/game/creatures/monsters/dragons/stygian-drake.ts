import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * Stygian Drake, from Stygian Abyss on. Goes for people on sight, casts spells, sends back what is summoned against it.
 * It can be tamed, by a tamer of 85 or better. Its body yields 10 meat, 22 hides.
 * It carries three of a reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stygian drake', {
  name: 'Stygian Drake',
  since: 'sa',
  bodies: [1422],
  hue: 0x8000,
  hits: [480, 510],
  damage: [11, 17],
  str: 810,
  dex: 105,
  int: 425,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 100,
  skills: {
    'Resisting Spells': 100,
    'Detecting Hidden': 75,
    Magery: 100,
    'Evaluating Intelligence': 100,
  },
  armor: 46,
  resists: {
    physical: [55, 65],
    fire: [60, 70],
    cold: [30, 40],
    poison: [30, 40],
    energy: [60, 70],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  dispels: true,
  taming: 85,
  petSlots: 4,
  carves: { meat: 10, hides: 22, scales: { amount: 2, colour: 'yellow' }, dragonBlood: 8 },
  sound: 362,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('medium scrolls', 2), { item: REAGENTS, amount: 3 }],
});
