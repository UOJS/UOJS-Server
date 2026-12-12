import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A fire rabbit. Fights only when it is attacked.
 * Its body yields 1 meat, 1 hides.
 * One in two leaves an animal pheromone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire rabbit', {
  name: 'a fire rabbit',
  bodies: [205],
  hue: 0x550,
  hits: [2500, 2500],
  damage: [10, 15],
  str: 130,
  dex: 4500,
  int: 2500,
  stepSeconds: 0.2,
  wrestling: 80,
  tactics: 0,
  anatomy: 0,
  skills: { 'Resisting Spells': 200 },
  armor: 4,
  resists: {
    physical: [45, 45],
    fire: [100, 100],
    cold: [40, 40],
    poison: [46, 46],
    energy: [46, 46],
  },
  damageTypes: { physical: 0, fire: 100 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 1 },
  sounds: { attack: 0xc9, hurt: 0xca, death: 0xcb },
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich', 3),
    { item: 'animal pheromone', chance: 0.5 },
  ],
});
