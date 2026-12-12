import { creature, lootPack } from '@uojs/server/scripting';
import {
  dragonTurtleBreath,
  dragonTurtleBubbles,
} from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * The Dragon Turtle, champion of the Valley of Eodon's champion spawn (Time
 * of Legends, Publish 90: game/features/champion-spawns/index.ts raises it, on Ter Mur and on
 * Felucca). "The Dragon Turtle prefers a sandy habitat nearby to water and
 * is known for having an appetite for berries." Goes for people on sight and
 * breathes fire (a sixth of its health, two hundred at most); its bubbles
 * roll out about it and strip whom they catch of a resistance, it shoots
 * them at its foes, and it draws players to its side
 * (game/features/valley-of-eodon/_creatures.ts; "Champion Dragon Turtle bubbles correctly applies
 * effects and damage", Publish 91). Its move is Dismount (game/creatures/_creature-moves.ts).
 * Its body yields 1 meat and 33 hides, and eighteen dragon turtle scutes
 * besides ("You cut away some scoots, but they remain on the corpse.",
 * game/items/blade.ts). Its own artifact is the Dragon Turtle egg ("The Dragon Turtle
 * egg will drop via the Dragon Turtle Champ spawn"), from which its hatchling
 * hatches. It has no skull.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dragon turtle', {
  name: 'a dragon turtle',
  bodies: [1288],
  hits: [60000, 60000],
  damage: [25, 37],
  str: 775,
  dex: 213,
  int: 525,
  stepSeconds: 0.2,
  wrestling: 226,
  tactics: 155,
  skills: { 'Resisting Spells': 105 },
  resists: {
    physical: [75, 85],
    fire: [65, 75],
    cold: [70, 75],
    poison: [100, 100],
    energy: [65, 75],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 11000,
  karma: -11000,
  treasureLevel: 5,
  carves: { meat: 1, hides: 33 },
  sound: 362,
  abilities: [dragonTurtleBreath(), dragonTurtleBubbles()],
  loot: [...lootPack('super boss', 3)],
  since: 'tol',
});
