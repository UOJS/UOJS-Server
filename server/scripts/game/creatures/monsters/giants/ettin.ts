import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An ettin. Goes for people on sight.
 * Its body yields 4 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ettin', {
  name: 'an ettin',
  bodies: [18],
  hits: [82, 99],
  damage: [7, 17],
  str: 151,
  dex: 66,
  int: 43,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 60,
  skills: { 'Resisting Spells': 47.6 },
  armor: 38,
  resists: {
    physical: [35, 40],
    fire: [15, 25],
    cold: [40, 50],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 4 },
  sound: 367,
  loot: [...lootPack('meager'), ...lootPack('average'), ...lootPack('potions')],
});
