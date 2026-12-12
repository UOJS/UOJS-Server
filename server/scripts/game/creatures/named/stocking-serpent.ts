import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { library } from '../_monster-abilities.ts';

/**
 * A stocking serpent. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its vicious bite festers
 * (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stocking serpent', {
  name: 'a stocking serpent',
  bodies: [1289],
  hue: 0x5b3,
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
  sound: 219,
  abilities: [poisonBite({ level: 4, chance: 0.5 }), library('ViciousBite')],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
});
