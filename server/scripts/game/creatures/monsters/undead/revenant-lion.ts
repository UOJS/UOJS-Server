import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { BODY_PART_OR_BONES, NECRO_REAGENTS, packEach } from '../../_tokuno-creatures.ts';

/**
 * A Revenant Lion, of Tokuno, from Samurai Empire on. Goes for people on
 * sight, casts spells, poisons with half its blows (greater). No poison up
 * to greater harms it. It carries six to eight necromancer's reagents, each
 * of one at random, and a body part or bones.
 * It makes Bleed Attacks of its own (game/creatures/_creature-moves.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('revenant lion', {
  name: 'a Revenant Lion',
  bodies: [251],
  hits: [251, 280],
  damage: [18, 24],
  str: 301,
  dex: 166,
  int: 91,
  stepSeconds: 0.4,
  wrestling: 84,
  tactics: 70,
  skills: {
    'Evaluating Intelligence': 85.1,
    Magery: 85.1,
    Poisoning: 125.1,
    'Resisting Spells': 80.1,
  },
  resists: {
    physical: [40, 60],
    fire: [20, 30],
    cold: [50, 60],
    poison: [55, 65],
    energy: [40, 50],
  },
  damageTypes: { physical: 30, cold: 30, poison: 10, energy: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 2,
  sounds: { idle: 0x517, anger: 0x518, attack: 0x516, hurt: 0x519, death: 0x515 },
  abilities: [castsSpells(), poisonBite({ level: 2, chance: 0.5 })],
  since: 'se',
  loot: [...lootPack('rich', 2), ...lootPack('medium scrolls', 2), BODY_PART_OR_BONES],
  onDeath(_self, _killer, corpse) {
    packEach(corpse, NECRO_REAGENTS, 6 + Math.floor(Math.random() * 3));
  },
});
