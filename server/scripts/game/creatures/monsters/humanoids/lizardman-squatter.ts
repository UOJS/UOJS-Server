import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A lizardman. Goes for people on sight.
 * Its body yields 1 meat, 12 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lizardman squatter', {
  name: 'a lizardman',
  bodies: [35, 36],
  hits: [787, 869],
  damage: [10, 15],
  str: 122,
  dex: 102,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 108,
  tactics: 108,
  skills: { 'Resisting Spells': 62.6 },
  armor: 28,
  resists: { physical: [60, 70], fire: [50, 60], cold: [50, 60], poison: [50, 60] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1, hides: 12 },
  sound: 417,
  loot: [...lootPack('meager')],
  since: 'hs',
});
