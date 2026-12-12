import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A ship bat. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ship bat', {
  name: 'a ship bat',
  bodies: [317],
  hits: [85, 96],
  damage: [4, 12],
  str: 120,
  dex: 120,
  int: 101,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 50,
  skills: { 'Resisting Spells': 82.6 },
  armor: 14,
  resists: {
    physical: [15, 20],
    fire: [15, 25],
    cold: [10, 15],
    poison: [15, 25],
    energy: [10, 15],
  },
  damageTypes: { physical: 100, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 624,
  sounds: { idle: 0x29b },
  loot: [...lootPack('poor')],
  since: 'hs',
});
