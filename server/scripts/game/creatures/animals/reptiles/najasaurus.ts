import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A najasaurus, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * legless reptile thought to be of relation to the modern day snake with a
 * venomous bite". Goes for people on sight; its bite poisons, lethal, and no
 * poison harms it. It can be tamed by a tamer of 102 or better, for two of
 * the five slots.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('najasaurus', {
  name: 'a najasaurus',
  bodies: [1289],
  hits: [737, 854],
  damage: [13, 24],
  str: 254,
  dex: 185,
  int: 31,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 88,
  skills: { 'Resisting Spells': 170, Poisoning: 95, 'Detecting Hidden': 50 },
  resists: {
    physical: [45, 55],
    fire: [50, 60],
    cold: [45, 55],
    poison: [100, 100],
    energy: [35, 45],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 17000,
  karma: -17000,
  treasureLevel: 2,
  taming: 102,
  eats: ['meat'],
  petSlots: 2,
  poisonImmune: 4,
  sound: 219,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('filthy rich')],
  since: 'tol',
});
