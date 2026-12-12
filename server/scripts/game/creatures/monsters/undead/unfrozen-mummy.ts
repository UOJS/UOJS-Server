import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * An unfrozen mummy, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * It may leave a pet parrot, by two chances of one in ten.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('unfrozen mummy', {
  name: 'an unfrozen mummy',
  since: 'ml',
  bodies: [155],
  hue: 0x480,
  hits: [1500, 1500],
  damage: [16, 20],
  str: 475,
  dex: 225,
  int: 825,
  stepSeconds: 0.8,
  wrestling: 95,
  tactics: 100,
  skills: { 'Resisting Spells': 250, Magery: 55, 'Evaluating Intelligence': 55, Meditation: 80 },
  resists: {
    physical: [35, 40],
    fire: [20, 30],
    cold: [60, 80],
    poison: [20, 30],
    energy: [70, 80],
  },
  damageTypes: { physical: 0, energy: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 471,
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 2),
    ...lootPack('ultra rich', 2),
    ...lootPack('high scrolls', 2),
    ...lootPack('medium scrolls'),
    { item: 'pet parrot', chance: 0.1 },
    { item: 'pet parrot', chance: 0.1 },
  ],
  // Its body holds broken crystals, for the Prism of Light's altar: 60 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.6) corpse?.add('broken crystals');
  },
});
