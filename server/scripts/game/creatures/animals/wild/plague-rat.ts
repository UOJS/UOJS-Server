import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Clan Ribbon Plague Rat. Goes for people on sight.
 * Its body yields 1 meat, 6 hides.
 * It came with Stygian Abyss, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('plague rat', {
  name: 'a Clan Ribbon Plague Rat',
  since: 'sa',
  bodies: [215],
  hue: 0x6ae,
  hits: [92, 92],
  damage: [4, 8],
  str: 59,
  dex: 51,
  int: 17,
  stepSeconds: 0.4,
  wrestling: 43,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  armor: 38,
  resists: { physical: [35, 40], fire: [20, 25], cold: [25, 35], energy: [35, 40] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 6 },
  sound: 392,
  loot: [...lootPack('rich')],
});
