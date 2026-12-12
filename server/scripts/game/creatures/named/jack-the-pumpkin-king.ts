import { creature, castsSpells, lootPack, type Creature } from '@uojs/server/scripting';
import type { SorcerersDungeon } from '../../features/sorcerers-dungeon/index.ts';

/**
 * Jack the Pumpkin King, of the Treasures of the Sorcerer's Dungeon (Publish
 * 98): the leader of the last of its nine rooms
 * (game/features/sorcerers-dungeon/index.ts raises him). A mage and necromancer in
 * a cloth ninja hood, bone armour, thigh boots and a scepter; goes for
 * whoever is nearest, and always reckoned a murderer. Whoever strikes him
 * is struck back for 8 to 20 of physical harm, a pumpkin seen to fly at
 * them, and one time in twenty, a second on, one to three cursed jack o'
 * lanterns fall about them ("cut the pumpkins he drops with a sharp
 * implement to release small piles of coins"; uncut, each hatches an
 * undead). No poison up to deadly harms him.
 *
 * His numbers are his minions': 8,000 hits and 21 to 27 of harm, with
 * 16,000 fame (one reference server's; the other gives him the Dark
 * Father's 26,000 hits, from whom it says his pumpkins were taken, and no
 * note gives any).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const sorcerers = (self: Creature): SorcerersDungeon | undefined =>
  self.engine.service<SorcerersDungeon>('sorcerers-dungeon');

export default creature('jack the pumpkin king', {
  name: 'Jack',
  bodies: [0x190],
  hue: 0x83ea,
  hits: [8000, 8000],
  damage: [21, 27],
  str: 500,
  dex: 200,
  int: 1200,
  stepSeconds: 0.4,
  wrestling: 135,
  tactics: 105,
  anatomy: 25,
  skills: {
    'Resisting Spells': 120,
    Parrying: 25,
    Magery: 120,
    'Evaluating Intelligence': 120,
    Necromancy: 120,
    'Spirit Speak': 120,
    Meditation: 120,
    Focus: 75,
  },
  resists: {
    physical: [70, 80],
    fire: [70, 80],
    cold: [70, 80],
    poison: [60, 70],
    energy: [40, 50],
  },
  fame: 16000,
  karma: -16000,
  notoriety: 'murderer',
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  wears: [
    [0x278f, 6, 1281], // a cloth ninja hood
    [0x144f, 13, 1175], // a bone chest
    [0x144e, 19, 1175], // bone arms
    [0x1450, 7, 1175], // bone gloves
    [0x1711, 3, 0], // thigh boots
    [0x26bc, 1, 0], // a scepter
  ],
  onSpawn(self) {
    self.setTitle('the Pumpkin King');
  },
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  onHurt(self, by) {
    sorcerers(self)?.jackHurt(self, by);
  },
  since: 'tol',
});
