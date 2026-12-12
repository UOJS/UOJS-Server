import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * An air elemental. Goes for people on sight, casts spells.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater air elemental', {
  name: 'an air elemental',
  bodies: [13],
  hue: 0x4001,
  hits: [800, 900],
  damage: [15, 17],
  str: 283,
  dex: 176,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 110,
  skills: { 'Evaluating Intelligence': 110, Magery: 110, 'Resisting Spells': 110 },
  armor: 40,
  resists: {
    physical: [75, 85],
    fire: [55, 65],
    cold: [55, 65],
    poison: [55, 65],
    energy: [45, 55],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 655,
  abilities: [castsSpells()],
  loot: [...lootPack('rich', 2)],
  onDeath: shameDrops,
  since: 'hs',
});
