import { creature, lootPack } from '@uojs/server/scripting';
import { colossalBlow, fromEra } from '../../_monster-abilities.ts';

/**
 * A blackthorn juggernaut. Goes for people on sight.
 * No poison up to lethal harms it. Its body yields 1 meat.
 * From Samurai Empire its colossal blows stun (game/creatures/_monster-abilities.ts).
 * One in ten carries a power crystal, and four in ten a clockwork assembly.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('juggernaut', {
  name: 'a blackthorn juggernaut',
  bodies: [768],
  hits: [181, 240],
  damage: [12, 19],
  str: 351,
  dex: 61,
  int: 76,
  stepSeconds: 0.6,
  wrestling: 95,
  tactics: 95,
  anatomy: 95,
  skills: { 'Resisting Spells': 145.1 },
  armor: 70,
  resists: {
    physical: [65, 75],
    fire: [35, 45],
    cold: [35, 45],
    poison: [15, 25],
    energy: [10, 20],
  },
  damageTypes: { physical: 50, fire: 25, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  carves: { meat: 1 },
  sounds: { attack: 0x23b, hurt: 0x140, death: 0x423 },
  abilities: [fromEra('se', colossalBlow())],
  loot: [
    ...lootPack('rich'),
    ...lootPack('gems'),
    { item: 'power crystal', chance: 0.1 },
    { item: 'clockwork assembly', chance: 0.4 },
  ],
});
