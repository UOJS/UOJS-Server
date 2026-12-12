import { creature, lootPack } from '@uojs/server/scripting';
import { graspingClaw } from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * A gallusaurus, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * strong biped thought to be of relation to the modern chicken with razor
 * sharp talons" ("The Gallusaurus can no longer be mounted"). Goes for
 * people on sight. Its claws leave its foe more open to blows (Grasping
 * Claw, game/features/valley-of-eodon/_creatures.ts); its move is Block (game/creatures/_creature-moves.ts), by its
 * Bushido. It can be tamed by a tamer of 102 or better, for three of the
 * five slots. Its body yields 3 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gallusaurus', {
  name: 'a gallusaurus',
  bodies: [1286],
  hits: [700, 900],
  damage: [11, 17],
  str: 494,
  dex: 162,
  int: 248,
  stepSeconds: 0.4,
  wrestling: 86,
  tactics: 85,
  skills: { 'Resisting Spells': 75, 'Detecting Hidden': 30, Bushido: 115 },
  resists: {
    physical: [50, 60],
    fire: [20, 30],
    cold: [20, 30],
    poison: [60, 70],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 8100,
  karma: -8100,
  treasureLevel: 1,
  taming: 102,
  eats: ['meat'],
  petSlots: 3,
  carves: { meat: 3 },
  sound: 629,
  abilities: [graspingClaw()],
  loot: [...lootPack('filthy rich')],
  since: 'tol',
});
