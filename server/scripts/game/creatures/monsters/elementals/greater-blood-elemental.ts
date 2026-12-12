import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * A blood elemental. Goes for people on sight, casts spells.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater blood elemental', {
  name: 'a blood elemental',
  bodies: [159],
  hits: [900, 1000],
  damage: [17, 27],
  str: 550,
  dex: 75,
  int: 290,
  stepSeconds: 0.4,
  wrestling: 115,
  tactics: 110,
  skills: {
    'Evaluating Intelligence': 115,
    Magery: 90,
    Meditation: 130,
    'Resisting Spells': 117.5,
  },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [40, 50],
    cold: [40, 50],
    poison: [50, 60],
    energy: [40, 50],
  },
  damageTypes: { physical: 0, poison: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 278,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich'), ...lootPack('filthy rich')],
  onDeath: shameDrops,
  since: 'hs',
});
