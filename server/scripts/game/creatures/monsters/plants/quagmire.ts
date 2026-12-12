import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A quagmire, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('quagmire', {
  name: 'a quagmire',
  since: 'ml',
  bodies: [789],
  hits: [91, 105],
  damage: [10, 14],
  str: 116,
  dex: 76,
  int: 43,
  stepSeconds: 0.8,
  wrestling: 70,
  tactics: 55,
  skills: { 'Resisting Spells': 70.1 },
  armor: 32,
  resists: {
    physical: [50, 60],
    fire: [10, 20],
    cold: [10, 20],
    poison: [100, 100],
    energy: [20, 30],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 352,
  sounds: { anger: 0x161 },
  abilities: [poisonBite({ level: 4, chance: 0.1 })],
  loot: [...lootPack('average')],
});
