import { castsSpells, creature, lootPack } from '@uojs/server/scripting';

/**
 * A killer pumpkin, of the pumpkin patches of autumn from Time of Legends
 * on: a pumpkin with a face cut in it, in either of its two shapes, and
 * quick. Goes for people on sight, casts as a mage and a necromancer, and
 * sends back what is summoned against it. It carries a wrapped candy.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pumpkin head', {
  name: 'a killer pumpkin',
  bodies: [1246, 1247],
  hits: [500, 500],
  damage: [10, 15],
  str: 350,
  dex: 125,
  int: 250,
  stepSeconds: 0.2,
  wrestling: 80,
  tactics: 100,
  skills: {
    'Detecting Hidden': 100,
    'Evaluating Intelligence': 100,
    Magery: 160,
    Meditation: 120,
    Necromancy: 100,
    'Spirit Speak': 120,
    'Resisting Spells': 100,
  },
  armor: 49,
  resists: { physical: 55, fire: 50, cold: 50, poison: 65, energy: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  dispels: true,
  fame: 5000,
  karma: -5000,
  sound: 268,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2), { item: 'wrapped candy' }],
  since: 'tol',
});
