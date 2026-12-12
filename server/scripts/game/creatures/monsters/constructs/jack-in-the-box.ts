import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Jack in the box, the second leader of the Treasures of the Sorcerer's
 * Dungeon's rooms. Goes for people on sight, casts spells, and readies Armor
 * Ignore and Bleed Attack (game/creatures/_creature-moves.ts).
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('jack in the box', {
  name: 'jack in the box',
  bodies: [1428],
  hits: [8000, 8000],
  damage: [21, 27],
  str: 250,
  dex: 175,
  int: 750,
  stepSeconds: 0.4,
  wrestling: 135,
  tactics: 105,
  anatomy: 25,
  skills: {
    Necromancy: 120,
    'Spirit Speak': 120,
    'Resisting Spells': 120,
    Parrying: 25,
    Magery: 120,
    'Evaluating Intelligence': 120,
    Meditation: 120,
  },
  resists: {
    physical: [70, 80],
    fire: [70, 80],
    cold: [70, 80],
    poison: [60, 70],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sounds: { idle: 0x218, anger: 0x26c, attack: 0x232, hurt: 0x140, death: 0x211 },
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
});
