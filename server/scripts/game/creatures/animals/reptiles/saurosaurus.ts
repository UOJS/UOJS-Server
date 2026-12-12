import { creature, lootPack } from '@uojs/server/scripting';
import { lifeLeech } from '../../../features/valley-of-eodon/_creatures.ts';
import { tailSwipe } from '../../_stygian-creatures.ts';

/**
 * A saurosaurus, of the Valley of Eodon (Time of Legends, Publish 90): "A
 * winged biped with razor sharp claws and a dangerous tail". Goes for people
 * on sight. Its tail swipe stuns or confuses, and its blows may draw its
 * foe's life to mend it (Life Leech, game/features/valley-of-eodon/_creatures.ts); its move is
 * Concussion Blow (game/creatures/_creature-moves.ts). It can be tamed by a tamer of 102 or
 * better, for three of the five slots, and the taming costs it half its
 * stats and hit points. Its body yields 5 meat and 11 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('saurosaurus', {
  name: 'a saurosaurus',
  bodies: [1291],
  hits: [1321, 1468],
  damage: [21, 28],
  str: 813,
  dex: 211,
  int: 422,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 115,
  anatomy: 55,
  skills: { 'Resisting Spells': 80, 'Detecting Hidden': 80, Parrying: 85, Focus: 120 },
  resists: {
    physical: [75, 85],
    fire: [80, 90],
    cold: [45, 55],
    poison: [35, 45],
    energy: [45, 55],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 11000,
  karma: -11000,
  treasureLevel: 2,
  taming: 102,
  eats: ['meat'],
  petSlots: 3,
  statLossAfterTame: true,
  carves: { meat: 5, hides: 11, dragonBlood: 8 },
  sound: 362,
  abilities: [tailSwipe(), lifeLeech()],
  loot: [...lootPack('filthy rich', 3)],
  since: 'tol',
});
