import { item } from '@uojs/server/scripting';

/**
 * The game's plain jewellery, by name: made by its name, each is the
 * plain item of its graphic, as if made by the graphic, and is whatever every
 * item of that graphic is. A kind of item described by hand under the same
 * name is that one instead.
 *
 * `race` is the one people who may wear it (the elves' from Mondain's
 * Legacy, the gargoyles' from Stygian Abyss), and `gargoyles: false` says a
 * gargoyle may not put it on.
 *
 * Written by tools/content-extract (--item-scripts), afresh each time.
 */
export default [
  item('beads', { graphic: 0x108b, plain: true }),
  item('gargish amulet', {
    graphic: 0x4d0b,
    armour: 28,
    resists: { physical: 1, fire: 2, cold: 2, poison: 2, energy: 3 },
    material: 'Chainmail',
    meditation: 0,
    race: 'gargoyle',
    since: 'sa',
    plain: true,
  }),
  item('gargish bracelet', { graphic: 0x4211, race: 'gargoyle', since: 'sa', plain: true }),
  item('gargish earrings', {
    graphic: 0x4213,
    armour: 28,
    resists: { physical: 1, fire: 2, cold: 2, poison: 2, energy: 3 },
    material: 'Chainmail',
    meditation: 0,
    race: 'gargoyle',
    since: 'sa',
    plain: true,
  }),
  item('gargish necklace', {
    graphic: 0x4210,
    armour: 28,
    resists: { physical: 1, fire: 2, cold: 2, poison: 2, energy: 3 },
    material: 'Chainmail',
    meditation: 0,
    race: 'gargoyle',
    since: 'sa',
    plain: true,
  }),
  item('gargish ring', { graphic: 0x4212, race: 'gargoyle', since: 'sa', plain: true }),
  item('gargish stone amulet', {
    graphic: 0x4d0a,
    armour: 40,
    resists: { physical: 1, fire: 2, cold: 2, poison: 2, energy: 3 },
    material: 'Stone',
    meditation: 0,
    race: 'gargoyle',
    since: 'sa',
    plain: true,
  }),
  item('gold bead necklace', { graphic: 0x1089, plain: true }),
  item('gold bracelet', { graphic: 0x1086, plain: true }),
  item('gold earrings', { graphic: 0x1087, plain: true }),
  item('gold necklace', { graphic: 0x1088, plain: true }),
  item('gold ring', { graphic: 0x108a, plain: true }),
  item('necklace', { graphic: 0x1085, plain: true }),
  item('octopus necklace', { graphic: 0xa349, since: 'ej', plain: true }),
  item('silver bead necklace', { graphic: 0x1f05, plain: true }),
  item('silver bracelet', { graphic: 0x1f06, plain: true }),
  item('silver earrings', { graphic: 0x1f07, plain: true }),
  item('silver necklace', { graphic: 0x1f08, plain: true }),
  item('silver ring', { graphic: 0x1f09, plain: true }),
];
