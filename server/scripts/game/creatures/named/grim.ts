import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Grim, from Mondain's Legacy on. Goes for people on sight, breathes fire.
 * Its body yields 10 meat, 20 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('grim', {
  name: 'Grim',
  since: 'ml',
  bodies: [60, 61],
  hue: 0x6d0,
  hits: [1762, 2502],
  damage: [17, 25],
  str: 554,
  dex: 303,
  int: 318,
  stepSeconds: 0.4,
  wrestling: 115,
  tactics: 112,
  anatomy: 117,
  skills: { 'Resisting Spells': 110.7 },
  armor: 54,
  resists: {
    physical: [55, 60],
    fire: [62, 68],
    cold: [52, 57],
    poison: [30, 40],
    energy: [40, 44],
  },
  damageTypes: { physical: 80, fire: 20 },
  aggroRange: 10,
  carves: {
    meat: 10,
    hides: 20,
    scales: { amount: 2, colour: 'red', byBody: { 60: 'yellow' } },
    dragonBlood: 8,
  },
  sound: 362,
  abilities: [fireBreath()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('filthy rich', 3),
    ...lootPack('medium scrolls'),
    ...lootPack('high scrolls', 2),
  ],
});
