import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A lizardman. Goes for people on sight, fights from a distance.
 * Its body yields 1 meat, 12 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lizardman defender', {
  name: 'a lizardman',
  bodies: [35, 36],
  hue: 0x79d,
  hits: [1100, 1157],
  damage: [10, 15],
  str: 169,
  dex: 107,
  int: 54,
  stepSeconds: 0.4,
  wrestling: 108,
  tactics: 108,
  skills: { 'Resisting Spells': 77.6 },
  armor: 28,
  resists: { physical: [50, 60], fire: [50, 60], cold: [50, 60], poison: [50, 60] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { meat: 1, hides: 12 },
  sound: 417,
  loot: [...lootPack('meager')],
  since: 'hs',
});
