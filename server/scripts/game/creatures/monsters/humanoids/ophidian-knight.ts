import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { namedFrom } from './_tribal-names.ts';

/**
 * An ophidian knight. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its body yields 2 meat.
 * It carries a lesser poison potion.
 * Each is called 'an ophidian knight-errant' or 'an ophidian avenger', as the game names them.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ophidian knight', {
  name: 'an ophidian knight',
  bodies: [86],
  hits: [266, 342],
  damage: [16, 19],
  str: 506,
  dex: 171,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { Poisoning: 70.1, 'Resisting Spells': 72.6 },
  armor: 40,
  resists: {
    physical: [35, 40],
    fire: [30, 40],
    cold: [35, 45],
    poison: [90, 100],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { meat: 2 },
  sound: 634,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('rich', 2), { item: 'lesser poison potion' }],
  onSpawn: namedFrom(['an ophidian knight-errant', 'an ophidian avenger']),
});
