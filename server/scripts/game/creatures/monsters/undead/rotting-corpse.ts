import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A rotting corpse. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rotting corpse', {
  name: 'a rotting corpse',
  bodies: [155],
  hits: [1200, 1200],
  damage: [8, 10],
  str: 326,
  dex: 75,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 100,
  skills: { Poisoning: 120, 'Resisting Spells': 250 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [20, 30],
    cold: [50, 70],
    poison: [40, 50],
    energy: [20, 30],
  },
  damageTypes: { physical: 0, cold: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 471,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('filthy rich', 2)],
});
