import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Ship Rat. Goes for people on sight.
 * Its body yields 1 meat, 6 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ship rat', {
  name: 'Ship Rat',
  bodies: [215],
  hits: [26, 39],
  damage: [4, 8],
  str: 53,
  dex: 56,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  armor: 18,
  resists: { physical: [15, 20], fire: [5, 10], poison: [25, 35] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 6 },
  sound: 392,
  loot: [...lootPack('poor')],
  since: 'hs',
});
