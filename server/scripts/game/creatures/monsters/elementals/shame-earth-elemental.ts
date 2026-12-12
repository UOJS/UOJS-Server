import { creature, lootPack } from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';

/**
 * An earth elemental. Goes for people on sight.
 * Slain in Shame it may leave crystals of Shame (game/features/shame/index.ts).
 * No bleeding harms it. It carries fertile dirt, a mandrake root and iron ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shame earth elemental', {
  name: 'an earth elemental',
  bodies: [14],
  hits: [300, 400],
  damage: [11, 13],
  str: 141,
  dex: 76,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 83,
  tactics: 78,
  skills: { 'Resisting Spells': 75 },
  armor: 34,
  resists: {
    physical: [30, 35],
    fire: [25, 30],
    cold: [25, 30],
    poison: [25, 30],
    energy: [20, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  loot: [
    ...lootPack('rich'),
    { item: 0x0f81, amount: [1, 4] }, // fertile dirt
    { item: 'mandrake root' },
    { item: 'iron ore', amount: 5 },
  ],
  onDeath: shameDrops,
  since: 'hs',
});
