import { creature, lootPack, type CreatureScript } from '@uojs/server/scripting';
import { graspingClaw } from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * The wild tigers of the Valley of Eodon (Time of Legends, Publish 90): the
 * orange, the white (2500) and the black (1175). "Wild Tiger: Takes 2
 * control slots. Power level between a nightmare and a dreadmare." Each goes
 * for people on sight; half its swings ready a Bleed Attack
 * (game/creatures/_creature-moves.ts), and its claws leave its foe more open to blows
 * (Grasping Claw, game/features/valley-of-eodon/_creatures.ts). It can be tamed by a tamer of 95.1
 * or better, for two of the five slots, though not ridden. Its body yields 2
 * meat, and four pelts of its colour besides while it was no one's ("You cut
 * away some pelts, but they remain on the corpse.", game/items/blade.ts): tiger pelts,
 * white tiger pelts ("Fixed issue where white tiger pelts could be obtained
 * without killing white tigers", Publish 91) or black. Left out, as from
 * every creature here: the peculiar seed of Mondain's Legacy's plants that a
 * third of them carry.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const tiger = (name: string, hue?: number): CreatureScript => ({
  name,
  bodies: [1254, 1255],
  ...(hue !== undefined ? { hue } : {}),
  hits: [352, 450],
  damage: [18, 24],
  str: 525,
  dex: 106,
  int: 129,
  stepSeconds: 0.4,
  wrestling: 92,
  tactics: 101,
  skills: { 'Resisting Spells': 94 },
  resists: {
    physical: [56, 75],
    fire: [21, 40],
    cold: [55, 64],
    poison: [30, 40],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 11000,
  karma: -11000,
  treasureLevel: 1,
  taming: 95.1,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 2 },
  sounds: { idle: 0x673, anger: 0x670, hurt: 0x672, death: 0x671 },
  abilities: [graspingClaw()],
  loot: [...lootPack('rich')],
  // Its pelts are carved only from one that was no one's.
  onDeath(self, _killer, corpse) {
    if (self.masterSerial === undefined) corpse?.set('unowned', true);
  },
  since: 'tol',
});

export default [
  creature('wild tiger', tiger('a wild tiger')),
  creature('wild white tiger', tiger('a wild white tiger', 2500)),
  creature('wild black tiger', tiger('a wild black tiger', 1175)),
];
