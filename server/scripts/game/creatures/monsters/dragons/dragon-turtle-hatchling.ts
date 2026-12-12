import { castsSpells, creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A dragon turtle hatchling (Time of Legends, Publish 90): "Takes 5 control
 * slots", "Equal in power to a greater dragon", "Available from the Dragon
 * Turtle Champ spawn": hatched from the Dragon Turtle's egg (an incubator's,
 * as a chicken lizard's, game/features/battle-chickens/). Fights only when it is
 * attacked, casts spells and breathes fire; its move is Bleed Attack
 * (game/creatures/_creature-moves.ts). It can be tamed by a tamer of 104.7 or better. Its
 * body yields 4 meat, and four dragon turtle scutes besides while it was no
 * one's (game/items/blade.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dragon turtle hatchling', {
  name: 'a dragon turtle hatchling',
  bodies: [1294],
  hits: [550, 850],
  damage: [24, 33],
  str: 600,
  dex: 60,
  int: 600,
  stepSeconds: 0.4,
  wrestling: 145,
  tactics: 115,
  skills: { 'Resisting Spells': 135, Magery: 135, 'Evaluating Intelligence': 109.5 },
  resists: {
    physical: [65, 85],
    fire: [80, 90],
    cold: [50, 55],
    poison: [60, 60],
    energy: [70, 75],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  fame: 16000,
  karma: -16000,
  taming: 104.7,
  petSlots: 5,
  carves: { meat: 4 },
  sound: 362,
  abilities: [castsSpells(), fireBreath()],
  loot: [...lootPack('average', 3)],
  // Its scutes are carved only from one that was no one's.
  onDeath(self, _killer, corpse) {
    if (self.masterSerial === undefined) corpse?.set('unowned', true);
  },
  since: 'tol',
});
