import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Cave Troll. Goes for people on sight.
 * Its body yields 2 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('cave troll wrong', {
  name: 'a Cave Troll',
  bodies: [53, 54],
  hue: 0x2a2,
  hits: [2136, 2136],
  damage: [8, 14],
  str: 118,
  dex: 58,
  int: 65,
  stepSeconds: 0.4,
  wrestling: 138,
  tactics: 126,
  skills: { 'Resisting Spells': 87.4 },
  armor: 40,
  resists: {
    physical: [76, 76],
    fire: [55, 55],
    cold: [72, 72],
    poison: [75, 75],
    energy: [50, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 2 },
  sound: 461,
  loot: [...lootPack('average')],
  since: 'hs',
});
