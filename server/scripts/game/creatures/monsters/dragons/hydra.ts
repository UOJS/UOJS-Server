import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A hydra, from Mondain's Legacy on. Goes for people on sight, breathes fire.
 * Its body yields 19 meat, 40 hides.
 * It leaves a hydra scale.
 * One in five leaves a pet parrot, and one in twenty Thorvald's medallion.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hydra', {
  name: 'a hydra',
  since: 'ml',
  bodies: [265],
  hits: [1484, 1500],
  damage: [21, 26],
  str: 815,
  dex: 112,
  int: 111,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 105,
  anatomy: 78,
  skills: { 'Resisting Spells': 91 },
  resists: {
    physical: [65, 75],
    fire: [70, 81],
    cold: [25, 35],
    poison: [35, 43],
    energy: [36, 45],
  },
  damageTypes: { physical: 60, fire: 10, cold: 10, poison: 10, energy: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 19, hides: 40 },
  sound: 362,
  abilities: [fireBreath()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 3),
    { item: 'hydra scale' },
    { item: 'pet parrot', chance: 0.2 },
    { item: 'thorvalds medallion', chance: 0.05 },
  ],
});
