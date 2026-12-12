import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An ice snake: a white snake of the cold places. Goes for people on sight.
 * A quarter of its bite is physical, a quarter cold and half poison. Its
 * body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ice snake', {
  name: 'an ice snake',
  bodies: [52],
  hue: 0x480,
  hits: [42, 54],
  damage: [4, 12],
  str: 48,
  dex: 40,
  int: 28,
  stepSeconds: 0.4,
  wrestling: 46.7,
  tactics: 46.7,
  skills: { 'Resisting Spells': 17.5 },
  armor: 30,
  resists: { physical: [20, 25], cold: [80, 90], poison: [60, 70], energy: [30, 40] },
  damageTypes: { physical: 25, cold: 25, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 900,
  karma: -900,
  carves: { meat: 1 },
  sound: 219,
  loot: lootPack('meager'),
});
