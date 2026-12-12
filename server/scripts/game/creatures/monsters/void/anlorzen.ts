import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * An anlorzen. Goes on sight for those whose karma is above nothing, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * It carries five daemon bones.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('anlorzen', {
  name: 'an anlorzen',
  since: 'sa',
  bodies: [11],
  hits: [300, 400],
  damage: [15, 18],
  str: 675,
  dex: 733,
  int: 925,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 50,
  skills: { 'Resisting Spells': 45.1 },
  armor: 56,
  resists: {
    physical: [40, 50],
    fire: [40, 50],
    cold: [30, 50],
    poison: [100, 100],
    energy: [40, 60],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  poisonImmune: 4,
  sound: 1170,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('filthy rich'), { item: 'daemon bone', amount: 5 }],
});
