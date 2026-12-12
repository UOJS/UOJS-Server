import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * An eternal gazer. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('eternal gazer', {
  name: 'an eternal gazer',
  bodies: [22],
  hits: [7250, 7600],
  damage: [18, 21],
  str: 525,
  dex: 145,
  int: 450,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 123,
  anatomy: 83,
  skills: { 'Evaluating Intelligence': 125, Magery: 125, 'Resisting Spells': 132.5 },
  armor: 50,
  resists: {
    physical: [65, 75],
    fire: [60, 70],
    cold: [70, 75],
    poison: [65, 75],
    energy: [65, 75],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 377,
  abilities: [castsSpells()],
  loot: [...lootPack('rich', 3)],
  onDeath: shameDrops,
  since: 'hs',
});
