import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { library, lifeDrain } from '../../_monster-abilities.ts';

/**
 * A nightmare fairy, the first leader of the Treasures of the Sorcerer's
 * Dungeon's rooms. Goes for people on sight, casts spells; its blows leech
 * life, and it drains the life of those about it (game/creatures/_monster-abilities.ts).
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('nightmare fairy', {
  name: 'a nightmare fairy',
  bodies: [176],
  hue: 0x776,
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
  sound: 1127,
  abilities: [castsSpells(), library('LifeLeech'), lifeDrain()],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
});
