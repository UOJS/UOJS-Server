import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A garish gingerman. Goes for people on sight, casts spells.
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('garish gingerman', {
  name: 'a garish gingerman',
  bodies: [14],
  hue: 0x5b5,
  hits: [8000, 8000],
  damage: [21, 27],
  str: 400,
  dex: 150,
  int: 1200,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 100,
  skills: { 'Evaluating Intelligence': 120, Magery: 120, Meditation: 100, 'Resisting Spells': 200 },
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [80, 90],
    poison: [60, 70],
    energy: [100, 100],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 268,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
});
