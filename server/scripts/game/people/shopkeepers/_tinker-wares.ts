import { ware } from '../_townsperson.ts';

/**
 * A tinker's list, as the game has it: clocks, sextants and their parts,
 * keys and lockpicks, boards and iron, the tools of every trade, and four
 * instruments, and from Mondain's Legacy the statuette engraving tool
 * (Publish 53), with what a tinker pays for each where it buys them back (the
 * third number) and how many it stocks where that is not twenty (the
 * fourth). The tinkers sell it, and others the game gives the same list
 * besides their own: Frazer, the golem crafter, the vagabond, Amelia of New
 * Haven and Aliabeth of the Royal City. The game's three keys are one key
 * here.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the people who sell it add these.
 */
export const TINKER_WARES = [
  ware('clock', 22, 11),
  ware('nails', 3, 1),
  ware('clock parts', 3, 1),
  ware('axle gears', 3, 1),
  ware('gears', 2, 1),
  ware('hinge', 2, 1),
  ware('sextant', 13, 6),
  ware('sextant parts', 5, 2),
  ware('axle', 2, 1),
  ware('springs', 3, 1),
  ware('key', 8, 1),
  ware('key ring', 8),
  ware('lockpick', 12, 6),
  ware("tinker's tools", 7, 3),
  ware('board', 3, 1),
  ware('iron ingot', 5, undefined, 16),
  ware('sewing kit', 3, 1),
  ware('draw knife', 10, 5),
  ware('froe', 10, 5),
  ware('scorp', 10, 5),
  ware('inshave', 10, 5),
  ware('butcher knife', 13, 6),
  ware('scissors', 11, 6),
  ware('tongs', 13, 7, 14),
  ware('dovetail saw', 12, 6),
  ware('saw', 15, 7),
  ware('hammer', 17, 3),
  ware("smith's hammer", 23, 11),
  ware('shovel', 12, 6),
  ware('moulding plane', 11, 6),
  ware('jointing plane', 10, 6),
  ware('smoothing plane', 11, 6),
  ware('pickaxe', 25, 16),
  ware('drums', 21, 10),
  ware('tambourine', 21, 10),
  ware('lap harp', 21, 10),
  ware('lute', 21, 10),
  // Publish 53 (June 2008): "Statuette engraving tools will be available, sold by NPC tinkers."
  ware('statuette engraving tool', 1253, undefined, undefined, 'ml'),
];

/**
 * What those whose trade is tinkering sell besides the list: the fletcher's
 * tools, scribe's pen and hatchet, this server's own, so that every trade's
 * tool can be bought; and from Stygian Abyss on the clippers (Publish 60:
 * "Tinkers now sell clippers", which names no price: priced as the shovel).
 */
export const TINKERS_OWN = [
  ware("fletcher's tools", 2, 1),
  ware("scribe's pen", 8, 4),
  ware('hatchet', 25, 12),
  ware('clippers', 12, 6, undefined, 'sa'),
];
