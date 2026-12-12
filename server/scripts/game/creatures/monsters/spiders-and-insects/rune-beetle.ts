import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { BODY_PART_OR_BONES } from '../../_tokuno-creatures.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * A rune beetle, of Tokuno, from Samurai Empire on. Goes for people on
 * sight, casts spells, poisons with half its blows (greater). No poison up
 * to greater harms it. It can be tamed, by a tamer of 93.9 or better. It
 * carries a body part or bones.
 * It makes Bleed Attacks of its own (game/creatures/_creature-moves.ts).
 * Its Rune Corruption corrupts its foe's armour (game/creatures/_monster-abilities.ts).
 * Left out: the bonsai seed one in four carries, which this server's plants
 * do not have.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rune beetle', {
  name: 'a rune beetle',
  bodies: [244],
  hits: [301, 360],
  damage: [15, 22],
  str: 431,
  dex: 146,
  int: 413,
  stepSeconds: 0.4,
  wrestling: 74,
  tactics: 86,
  skills: {
    'Evaluating Intelligence': 112.6,
    Magery: 105.1,
    Poisoning: 130.1,
    'Resisting Spells': 102.6,
  },
  resists: {
    physical: [40, 65],
    fire: [35, 50],
    cold: [35, 50],
    poison: [75, 95],
    energy: [40, 60],
  },
  damageTypes: { physical: 20, poison: 10, energy: 70 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 93.9,
  petSlots: 3,
  poisonImmune: 2,
  sounds: { idle: 0x4e7, anger: 0x4e8, attack: 0x4e6, hurt: 0x4e9, death: 0x4e5 },
  abilities: [castsSpells(), poisonBite({ level: 2, chance: 0.5 }), library('RuneCorruption')],
  since: 'se',
  loot: [...lootPack('filthy rich', 2), ...lootPack('medium scrolls'), BODY_PART_OR_BONES],
});
