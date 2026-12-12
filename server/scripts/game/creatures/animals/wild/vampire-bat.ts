import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A vampire bat. Goes for people on sight.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vampire bat', {
  name: 'a vampire bat',
  since: 'aos',
  bodies: [317],
  hits: [55, 66],
  damage: [7, 9],
  str: 101,
  dex: 103,
  int: 38,
  stepSeconds: 0.4,
  wrestling: 43,
  tactics: 68,
  skills: { 'Resisting Spells': 82.6 },
  armor: 14,
  resists: {
    physical: [35, 45],
    fire: [15, 25],
    cold: [15, 25],
    poison: [60, 70],
    energy: [40, 50],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 624,
  sounds: { idle: 0x29b },
  loot: [...lootPack('poor')],
});
