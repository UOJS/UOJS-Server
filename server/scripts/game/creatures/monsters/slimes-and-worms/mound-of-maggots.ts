import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A mound of maggots: what a necromancer raises from the body of a spider or
 * a terathan (Animate Dead), and a creature of the dungeons besides. Goes for
 * whatever is closest. No poison up to lethal harms it. Its numbers are
 * those from Age of Shadows on.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mound of maggots', {
  name: 'a mound of maggots',
  bodies: [319],
  hits: [61, 70],
  damage: [3, 9],
  str: 66,
  dex: 66,
  int: 10,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 50,
  resists: { physical: [90, 90], poison: [100, 100] },
  damageTypes: { physical: 50, poison: 50 },
  armor: 24,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  fame: 1000,
  karma: -1000,
  treasureLevel: 1,
  sound: 898,
  loot: [...lootPack('meager'), ...lootPack('gems')],
  since: 'aos',
});
