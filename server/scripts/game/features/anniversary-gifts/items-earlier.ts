import { item, type Being, type EraKey, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { Addons } from '../../housing/addons.ts';
import type { Food } from '../../items/food.ts';
import { CAKE_SLICES, FIRE_PIT, SIXTEENTH_PLANTS, TICKETS } from './_data.ts';
import { gameTime, timeOfDay } from '../../items/clocks.ts';
import {
  button,
  column,
  grid,
  item as picture,
  previews,
  row,
  text,
  window,
  windowKind,
} from '../../_ui/index.ts';

/**
 * The things of the anniversary gifts before Time of Legends
 * (game/features/anniversary-gifts/index.ts gives them, each in its era):
 *
 * - Mondain's Legacy's 9th (Publish 43): the crystal and shadow furniture's
 *   deeds (game/housing/addons.ts), the shadow fire pit lit and put out from
 *   within three paces, and the crystal and shadow tokens (1076592, 1076594),
 *   which, used from the pack and confirmed (1076597), give a box of all the
 *   crystal (1076712) or shadow (1076713) furniture.
 * - Stygian Abyss's 12th (Publish 61): its gift ticket (1113931), the 12th
 *   anniversary cake, and the potted silver sapling replica (1113925).
 * - High Seas' 13th (Publish 68.3) and 14th (Publish 72): their tickets
 *   (1149922, 1151617); the small, large and white grandfather clocks, which
 *   tell the time and, locked down, "chime on the hour" (items.ts);
 *   the ancient stone, Grecian, modern stone and oak barrel planters; the
 *   13th Anniversary Fruit Basket.
 * - The 15th (Publish 78): the anniversary muffins, "just for something to go
 *   boom", and the 15th Anniversary Cake "Decorated by" its owner, of "10
 *   pieces of cake each", cut a slice at a time, gone with the last.
 * - The 16th (Publish 83): the silver serving tray (1154422, "In Commemoration
 *   Of Sixteen Wonderful Years!"), and the plant deed (1154424), which asks for
 *   one of the four potted plants of its year, each turned south or east.
 * - The 17th (Publish 86): the marble bar's countertops, one a container, and
 *   its sink, "filled with water from a water pitcher" poured into it; the bar
 *   sign, lit by double-clicking it.
 *
 * The tickets and tokens are blessed; the rest is not.
 */

interface Gifts {
  useTicket(ticket: Thing, by: Being): void;
  useFurnitureToken(token: Thing, by: Being): void;
  trackClock(clock: Thing): void;
}
const gifts = (thing: Thing): Gifts | undefined => thing.engine.service<Gifts>('anniversary-gifts');

function named(
  key: string,
  graphic: number,
  cliloc: number,
  since: EraKey,
  more: Partial<ItemScript> & { blessed?: boolean } = {},
) {
  const { blessed, ...script } = more;
  return item(key, {
    graphic,
    since,
    ...script,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (blessed) thing.set('blessed', true);
      script.onCreate?.(thing);
    },
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? cliloc) }),
  });
}

/** How far it is: nothing where it is carried by them. */
function reach(thing: Thing, by: Being): number {
  const holder = thing.holder;
  if (holder) return holder.is(by) ? 0 : Infinity;
  const spot = thing.spot;
  return spot && thing.map === by.map ? by.distanceTo({ ...spot, map: by.map }) : Infinity;
}
const inPack = (thing: Thing, by: Being): boolean =>
  by.pack !== undefined && thing.isWithin(by.pack);

// ---- the 9th: the shadow fire pit and the tokens -----------------------------------------

/** Lights or puts out the whole fire pit a piece is of: each piece three on, or back. */
function toggleFirePit(piece: Thing, by: Being): void {
  if (reach(piece, by) > 3) return by.tellCliloc(1019045); // I can't reach that.
  const pieces = by.engine.service<Addons>('addons')?.piecesOf(piece) ?? [piece];
  const lit = !FIRE_PIT.includes(piece.graphic as (typeof FIRE_PIT)[number]);
  for (const one of pieces) {
    const graphic = lit ? one.graphic - 3 : one.graphic + 3;
    if (graphic >= FIRE_PIT[0] && graphic <= FIRE_PIT[2] + 3) by.engine.setGraphic(one, graphic);
  }
}
const firePits = FIRE_PIT.map((graphic, i) =>
  item(`shadow fire pit ${i + 1}`, {
    graphic,
    alsoGraphics: [graphic + 3],
    since: 'ml',
    onCreate: (piece) => piece.set('cliloc', 1076680), // Shadow Fire Pit
    onLook: () => ({ cliloc: 1076680 }),
    onUse: toggleFirePit,
  }),
);

const furnitureTokens = (
  [
    ['crystal token', 0x3678, 1076592, 1076716],
    ['shadow token', 0x3679, 1076594, 1076717],
  ] as const
).map(([key, graphic, cliloc, promo]) =>
  named(key, graphic, cliloc, 'ml', {
    blessed: true,
    onUse: (token, by) => gifts(token)?.useFurnitureToken(token, by),
    tooltip: () => [{ cliloc: 1070998, args: `#${promo}` }], // Use this to redeem<br>your ~1_PROMO~
  }),
);

// ---- the tickets ----------------------------------------------------------------------------

const tickets = Object.entries(TICKETS).map(([key, ticket]) =>
  named(
    key,
    0x14ef,
    ticket.year === 12 ? 1113931 : ticket.year === 13 ? 1149922 : 1151617,
    ticket.year === 12 ? 'sa' : 'hs',
    { blessed: true, onUse: (one, by) => gifts(one)?.useTicket(one, by) },
  ),
);

// ---- food: the cakes, the fruit basket and the muffins -----------------------------------

/** Eaten as a food is, filling as much as it says. */
const eat = (thing: Thing, by: Being): void => {
  if (reach(thing, by) > 1) return by.tellCliloc(500446); // That is too far away.
  by.engine.service<Food>('food')?.eat(by, thing);
};
const twelfthCake = named('twelfth anniversary cake', 0x469f, 1096951, 'sa', {
  onCreate: (cake) => cake.set('fill', 10),
  onUse: eat,
});
const fruitBasket = named('thirteenth anniversary fruit basket', 0x0993, 1149911, 'hs', {
  onCreate: (basket) => basket.set('fill', 5),
  onUse: eat,
});

/** Publish 78: "just for something to go boom". Used, it bursts where it is, harming nobody. */
const muffin = named('anniversary muffin', 0x09ea, 1153145, 'hs', {
  onUse(muffin, by) {
    if (reach(muffin, by) > 1) return by.tellCliloc(500446);
    const at = muffin.holder ?? muffin.spot;
    by.engine.sparkle(
      { map: by.map, x: at?.x ?? by.x, y: at?.y ?? by.y, z: at?.z ?? by.z },
      0x36bd,
      0x307,
    );
    muffin.consume(1);
  },
});

const cakeSlice = named('fifteenth anniversary cake slice', 0x4ba4, 1098236, 'hs', {
  onCreate: (slice) => slice.set('fill', 3),
  onUse: eat,
});
/** "10 pieces of cake each": cut a slice into the pack; the cake is gone with its last. */
const fifteenthCake = named('fifteenth anniversary cake', 0x4ba3, 1153150, 'hs', {
  onCreate: (cake) => cake.set('slices', CAKE_SLICES),
  onUse(cake, by) {
    if (reach(cake, by) > 1) return by.tellCliloc(500446);
    const left = Number(cake.data['slices'] ?? CAKE_SLICES);
    const slice = by.give('fifteenth anniversary cake slice', 1);
    if (!slice) return by.tellCliloc(500720); // You don't have enough room in your backpack!
    by.sound(0x248);
    if (left <= 1) cake.remove();
    else {
      cake.set('slices', left - 1);
      by.showAfresh();
    }
  },
  tooltip: (cake) => [{ cliloc: 1153151, args: String(cake.data['slices'] ?? CAKE_SLICES) }], // Slices: ~1_amt~
});

// ---- the clocks and the planters ----------------------------------------------------------

/** Tells the time, as a clock does. */
function tellTime(clock: Thing, by: Being): void {
  const { hours, minutes } = gameTime(by.map, by.x);
  by.tellCliloc(timeOfDay(hours), clock);
  by.tellCliloc(1042958, clock, {
    args: `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')}`,
  }); // ~1_TIME~ to be exact
}
const clocks = (
  [
    ['small grandfather clock', 0x44d5, [0x44d9], 1149901],
    ['large grandfather clock', 0x44dd, [0x44e1], 1149902],
    ['white grandfather clock', 0x48d4, [], 1149903],
  ] as const
).map(([key, graphic, also, cliloc]) =>
  named(key, graphic, cliloc, 'hs', {
    alsoGraphics: also,
    onCreate: (clock) => gifts(clock)?.trackClock(clock),
    onUse: tellTime,
  }),
);
const planters = (
  [
    ['ancient stone planter', 0x44ef, 1149905],
    ['grecian planter', 0x44f0, 1149906],
    ['modern stone planter', 0x44f1, 1149907],
    ['oak barrel planter', 0x44f2, 1149908],
  ] as const
).map(([key, graphic, cliloc]) => named(key, graphic, cliloc, 'hs'));

const silverSapling = named('silver sapling replica', 0x42c8, 1113925, 'sa');

// ---- the 16th: the tray and the plants -------------------------------------------------------

const tray = named('sixteenth anniversary serving tray', 0x9961, 1154422, 'hs', {
  alsoGraphics: [0x9960],
  tooltip: () => [{ cliloc: 1154442 }], // In Commemoration Of Sixteen Wonderful Years! Thank You And Happy Anniversary!
});
const plants = SIXTEENTH_PLANTS.map((plant) =>
  named(plant.key, plant.graphic, plant.cliloc, 'hs', { alsoGraphics: [plant.east] }),
);
const PLANT_WINDOW = windowKind(0x7f48, import.meta.url, "the 16th anniversary's plant deed");

/** What the plant deed's window answers with: a plant, by its place in the list, facing east or south. */
type PlantPress = { plant: number; east: boolean };

/**
 * The plant deed's window: each of the year's plants, two to a row, its
 * picture and its name, with a button for it facing south and one for it
 * facing east.
 */
const plantSheet = (plants: readonly { cliloc: number; graphic: number }[]) =>
  window<PlantPress>(
    { title: 'Choose a plant', width: 400, kind: PLANT_WINDOW, gap: 'm' },
    text('The 16th anniversary plant deed makes one of these, facing south or east.', {
      wrap: true,
    }),
    grid<PlantPress>(
      { columns: [{ share: 1 }, { share: 1 }], gaps: ['m', 'l'], width: 'grow' },
      plants.map((plant, i) =>
        column<PlantPress>(
          { gap: 's', align: 'center' },
          picture(plant.graphic, { box: [150, 130] }),
          text({ cliloc: plant.cliloc }, { width: 170, lines: 2 }),
          row<PlantPress>(
            { gap: 'l' },
            button<PlantPress>({ plant: i, east: false }, { label: 'South' }),
            button<PlantPress>({ plant: i, east: true }, { label: 'East' }),
          ),
        ),
      ),
    ),
  );

previews(
  'sixteenth anniversary plant deed',
  { 'the four plants': () => plantSheet(SIXTEENTH_PLANTS) },
  {
    description:
      "The 16th anniversary's plant deed, used from the pack: which plant, facing which way.",
    file: import.meta.url,
  },
);

const plantDeed = named('sixteenth anniversary plant deed', 0x14f0, 1154424, 'hs', {
  onUse(deed, by) {
    if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
    plantSheet(SIXTEENTH_PLANTS).showThen(by, (answer) => {
      const chosen = answer?.pressed;
      if (chosen === undefined || !deed.exists || !inPack(deed, by)) return;
      const plant = SIXTEENTH_PLANTS[chosen.plant];
      if (!plant) return;
      const made = by.give(plant.key, 1);
      if (!made) return by.tellCliloc(500720);
      if (chosen.east) by.engine.setGraphic(made, plant.east);
      deed.remove();
    });
  },
});

// ---- the 17th: the marble bar and the bar sign ------------------------------------------------

/** The sink's looks, empty and filled: south, east, north and west. */
export const SINK = [
  [0x99cb, 0x9a15],
  [0x99ca, 0x9a14],
  [0x9a16, 0x9a18],
  [0x9a17, 0x9a19],
] as const;
export const SINK_EMPTY: readonly number[] = SINK.map(([empty]) => empty);
const countertop = named('marble bar countertop', 0x99c8, 1123392, 'hs');
const counterCabinet = named('marble bar countertop cabinet', 0x99c9, 1123392, 'hs');
const sink = named('marble bar sink', SINK[0][0], 1123392, 'hs', {
  alsoGraphics: SINK.flatMap(([empty, full]) => [empty, full]).slice(1),
  // Used while filled, it is let out.
  onUse(sink, by) {
    if (reach(sink, by) > 2) return by.tellCliloc(1019045);
    const look = SINK.find(([, full]) => full === sink.graphic);
    if (look) {
      by.engine.setGraphic(sink, look[0]);
      by.sound(0x4e);
    }
  },
});
/** The bar sign's looks, out and lit: south and east. */
const BAR_SIGN = [
  [0x9a0c, 0x9a0d],
  [0x9a10, 0x9a11],
] as const;
const barSign = item('bar sign', {
  name: 'a bar sign',
  graphic: BAR_SIGN[0][0],
  since: 'hs',
  alsoGraphics: [BAR_SIGN[0][1], ...BAR_SIGN[1]],
  onUse(sign, by) {
    if (reach(sign, by) > 2) return by.tellCliloc(1019045);
    const look = BAR_SIGN.find((pair) => (pair as readonly number[]).includes(sign.graphic));
    if (look) by.engine.setGraphic(sign, sign.graphic === look[0] ? look[1] : look[0]);
  },
});

export default [
  ...firePits,
  ...furnitureTokens,
  ...tickets,
  twelfthCake,
  fruitBasket,
  muffin,
  cakeSlice,
  fifteenthCake,
  ...clocks,
  ...planters,
  silverSapling,
  tray,
  ...plants,
  plantDeed,
  countertop,
  counterCabinet,
  sink,
  barSign,
];
