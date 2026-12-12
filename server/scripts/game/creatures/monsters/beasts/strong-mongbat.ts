import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A mongbat. Goes for people on sight.
 * It can be tamed, by a tamer of 71.1 or better. Its body yields 1 meat, 6 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('strong mongbat', {
  name: 'a mongbat',
  bodies: [39],
  hits: [4, 6],
  damage: [5, 7],
  str: 8,
  dex: 32,
  int: 10,
  stepSeconds: 0.4,
  wrestling: 28,
  tactics: 43,
  skills: { 'Resisting Spells': 22.6 },
  armor: 10,
  resists: { physical: [15, 25] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 71.1,
  carves: { meat: 1, hides: 6 },
  sound: 422,
  loot: [...lootPack('poor')],
});
