import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Clan Ribbon Plague Rat, from Stygian Abyss on, of the Cavern of the Discarded. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('clan ribbon plague rat', {
  name: 'Clan Ribbon Plague Rat',
  since: 'sa',
  bodies: [238],
  hue: 0x34,
  hits: [92, 92],
  damage: [4, 8],
  str: 59,
  dex: 51,
  int: 17,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 34,
  skills: { 'Resisting Spells': 30 },
  armor: 6,
  resists: {
    physical: [30, 40],
    poison: [5, 10],
    fire: [20, 30],
    cold: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  flees: 0.1,
  carves: { meat: 1 },
  sound: 204,
  loot: [...lootPack('poor')],
});
