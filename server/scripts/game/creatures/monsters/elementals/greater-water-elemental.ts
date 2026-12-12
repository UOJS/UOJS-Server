import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A water elemental. Goes for people on sight, casts spells.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater water elemental', {
  name: 'a water elemental',
  bodies: [16],
  hits: [500, 600],
  damage: [14, 16],
  str: 450,
  dex: 155,
  int: 130,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Evaluating Intelligence': 95, Magery: 100, 'Resisting Spells': 105 },
  armor: 40,
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [50, 60],
    poison: [70, 80],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  sound: 278,
  abilities: [castsSpells()],
  loot: [...lootPack('rich')],
  onDeath: shameDrops,
  since: 'hs',
});
