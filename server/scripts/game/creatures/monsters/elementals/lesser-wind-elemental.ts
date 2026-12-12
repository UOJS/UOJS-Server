import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A wind elemental. Goes for people on sight, casts spells.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lesser wind elemental', {
  name: 'a wind elemental',
  bodies: [13],
  hue: 0x83e5,
  hits: [2500, 2600],
  damage: [15, 17],
  str: 415,
  dex: 205,
  int: 185,
  stepSeconds: 0.2,
  wrestling: 70,
  tactics: 70,
  skills: { 'Resisting Spells': 70, Magery: 70, 'Evaluating Intelligence': 70 },
  resists: {
    physical: [65, 75],
    fire: [55, 65],
    cold: [55, 65],
    poison: [100, 100],
    energy: [60, 75],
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
