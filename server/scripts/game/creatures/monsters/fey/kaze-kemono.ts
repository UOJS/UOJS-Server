import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { flurryForce, library } from '../../_monster-abilities.ts';

/**
 * A kaze kemono, of Tokuno, from Samurai Empire on. Goes for people on
 * sight, casts spells. Its Conductive Blast and Flurry Force weaken its
 * foe's energy and physical resistance (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('kaze kemono', {
  name: 'a kaze kemono',
  bodies: [196],
  hits: [251, 330],
  damage: [15, 20],
  str: 238,
  dex: 128,
  int: 103,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 60,
  anatomy: 30,
  skills: { 'Resisting Spells': 117.6, Magery: 100.1 },
  resists: {
    physical: [50, 70],
    fire: [30, 60],
    cold: [30, 60],
    poison: [50, 70],
    energy: [60, 80],
  },
  damageTypes: { physical: 70, fire: 10, cold: 10, poison: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 655,
  since: 'se',
  abilities: [castsSpells(), library('ConductiveBlast'), flurryForce()],
  loot: [...lootPack('rich', 3)],
});
