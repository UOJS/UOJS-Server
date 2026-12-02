import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The Valley of One's things, from Time of Legends' Publish 92 (2 March 2016;
 * features/valley-of-one/index.ts gives them):
 *
 * - King Blackthorn's orders to Sir Geoffrey, carried to his camp.
 * - The five tribes' tokens of trust, had for each tribe's quest and taken
 *   to Sir Geoffrey together: the Sakkhra's Mosaic of Heluzz, the Urali's
 *   Totem of Fabozz (in their own green, as Publish 92 had it), the Jukari's
 *   Fires of Kukuzz, the Kurak's Skull of Motazz and the Barako's Skull of
 *   Aphazz. They are not quest items until marked, so one character may win
 *   one and give it to another.
 * - The bag with a unique treasure, Sir Geoffrey's reward: one of six, alike
 *   likely ("a bag with one of six randomly selected special items"): a lava
 *   rock display; a tiger rug, orange most of the time, black now and then
 *   and white rarely (the reference server's 85, 13 and 2 in a hundred); the
 *   Great Ape's banana hoard; a dragon turtle fountain; a deed for the reward
 *   title "Dinosaur Hunter"; or a pet tiger cub statuette.
 * - The deeds of the tiger rug, the banana hoard ("placed as small, medium,
 *   or large") and the fountain are house add-ons (game/housing/addons-items.ts), the rug and
 *   the fountain facing south or east.
 * - The title deed, used from the pack, grants its title once (1155605;
 *   "You already have that title!" after); it is shown from the titles
 *   menu as the collections' titles are.
 * - The pet tiger cub statuette is a tiger cub statuette, which "upon use
 *   grants the user a pet tiger cub": used the first time while locked down
 *   in a house, by one with a pet's room among their followers, a tiger cub
 *   comes out before them, theirs and bonded to them; from then on it is a
 *   statuette, turned on and off, crying out as a tiger cub does.
 */

const valley = (by: Being) =>
  by.engine.service<{
    useTitleDeed(deed: Thing, by: Being): void;
    useCubStatuette(statuette: Thing, by: Being): void;
  }>('valley-of-one');

/** A thing known by the client's words for it. */
const named = (
  kind: string,
  graphic: number,
  cliloc: number,
  more: { hue?: number; weight?: number } = {},
) =>
  item(kind, {
    graphic,
    ...(more.hue !== undefined ? { hue: more.hue } : {}),
    since: 'tol',
    onCreate: (thing) => {
      thing.set('cliloc', cliloc);
      if (more.weight !== undefined) thing.set('weight', more.weight);
    },
    onLook: () => ({ cliloc }),
  });

/** The bag's treasures, each as likely as another, and the rug's colours by chance. */
export const UNIQUE_TREASURES = [
  'lava rock display',
  'tiger rug',
  'banana hoard deed',
  'dragon turtle fountain deed',
  'dinosaur hunter title deed',
  'pet tiger cub statuette',
] as const;
/** The tiger rug's deed by a roll from 0 to 1: white two times in a hundred, black thirteen, orange the rest. */
export const tigerRugFor = (roll: number): string =>
  roll <= 0.02 ? 'white tiger rug deed' : roll < 0.15 ? 'black tiger rug deed' : 'tiger rug deed';

/** Fills a bag with one unique treasure. */
export function fillTreasureBag(bag: Thing): Thing | undefined {
  const pick = UNIQUE_TREASURES[Math.floor(Math.random() * UNIQUE_TREASURES.length)]!;
  return bag.add(pick === 'tiger rug' ? tigerRugFor(Math.random()) : pick, 1);
}

export default [
  named('king blackthorns orders', 0x2258, 1156516), // Orders from King Blackthorn to Sir Geoffrey
  named('mosaic of heluzz', 0x9ad6, 1156467, { hue: 2952 }),
  named('totem of fabozz', 0x9c9c, 1156468, { hue: 2576 }),
  named('fires of kukuzz', 0x9c4e, 1156469),
  named('skull of motazz', 0x9c73, 1156470, { hue: 2500 }),
  named('skull of aphazz', 0x2203, 1156471),
  named('lava rock display', 0x9c49, 1124033, { weight: 5 }),
  item('unique treasure bag', {
    graphic: 0xe79,
    since: 'tol',
    onCreate: (bag) => {
      bag.set('cliloc', 1156581); // A bag with a unique treasure
      fillTreasureBag(bag);
    },
    onLook: () => ({ cliloc: 1156581 }),
  }),
  item('dinosaur hunter title deed', {
    graphic: 0x14f0,
    since: 'tol',
    onCreate: (deed) => deed.set('cliloc', 1155604), // A Deed for a Reward Title
    onLook: () => ({ cliloc: 1155604 }),
    onUse: (deed, by) => valley(by)?.useTitleDeed(deed, by),
    tooltip: () => [{ cliloc: 1114057, args: 'Dinosaur Hunter' }], // ~1_val~
  }),
  item('pet tiger cub statuette', {
    graphic: 0x9ca7,
    since: 'tol',
    onCreate: (thing) => {
      thing.set('statuette', 'tiger cub statuette');
      thing.set('cliloc', 1156517); // Tiger Cub
      thing.set('blessed', true);
    },
    onLook: () => ({ cliloc: 1156517 }),
    onUse: (thing, by) => valley(by)?.useCubStatuette(thing, by),
    tooltip: (thing) => [{ cliloc: thing.data['turnedOn'] === true ? 502695 : 502696 }], // turned on / turned off
  }),
];
