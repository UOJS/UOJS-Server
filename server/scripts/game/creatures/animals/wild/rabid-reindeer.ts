import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { library } from '../../_monster-abilities.ts';

/**
 * A rabid reindeer. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its body yields 6 meat, 15 hides.
 * Its venomous bite poisons those about it (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rabid reindeer', {
  name: 'a rabid reindeer',
  bodies: [234],
  hue: 0xa93,
  hits: [8000, 8000],
  damage: [22, 29],
  str: 800,
  dex: 150,
  int: 1200,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 100,
  anatomy: 118,
  skills: { Poisoning: 120, 'Resisting Spells': 117.5 },
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [100, 100],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { meat: 6, hides: 15 },
  sounds: { attack: 0x82, hurt: 0x83, death: 0x84 },
  abilities: [poisonBite({ level: 4, chance: 0.5 }), library('VenomousBite')],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
});
