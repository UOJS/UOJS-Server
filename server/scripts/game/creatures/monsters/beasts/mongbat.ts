import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A mongbat. Goes for people on sight.
 * It can be tamed, by a tamer of -18.9 or better. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mongbat', {
  name: 'a mongbat',
  bodies: [39],
  hits: [4, 6],
  damage: [1, 2],
  str: 8,
  dex: 32,
  int: 10,
  stepSeconds: 0.4,
  wrestling: 8,
  tactics: 8,
  skills: { 'Resisting Spells': 9.6 },
  armor: 10,
  resists: { physical: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: -18.9,
  carves: { meat: 1 },
  sound: 422,
  loot: [...lootPack('poor')],
});
