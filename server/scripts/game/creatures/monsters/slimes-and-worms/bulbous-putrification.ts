import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A bulbous putrification, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bulbous putrification', {
  name: 'a bulbous putrification',
  since: 'ml',
  bodies: [775],
  hue: 0x55c,
  hits: [1211, 1231],
  damage: [22, 29],
  str: 778,
  dex: 57,
  int: 55,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 116,
  anatomy: 110,
  skills: { 'Resisting Spells': 59.8, Poisoning: 80 },
  resists: {
    physical: [55, 65],
    fire: [40, 50],
    cold: [40, 50],
    poison: [55, 70],
    energy: [50, 60],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 357,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('filthy rich', 5)],
});
