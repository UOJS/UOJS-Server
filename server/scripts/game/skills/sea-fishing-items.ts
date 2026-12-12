import { item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import {
  COMMON_FISH,
  CRUSTACEAN_WEIGHT,
  FISH_PIES,
  FISH_WEIGHT,
  hookCondition,
  isCrustacean,
  pieHue,
  RARE_FISH,
  steakHue,
} from './_sea-fish.ts';
import type { SeaFishing } from './sea-fishing.ts';

/**
 * High Seas' fishing things (game/skills/sea-fishing.ts and fishing-items.ts),
 * from High Seas on: the common fish of the shore, the deep sea and the
 * dungeons, and the crabs and lobsters of the traps (commodities that pile
 * up, ten stones a fish, two a crab or lobster); the rare and legendary fish,
 * each its own with who caught it and when, and of its own weight; their
 * steaks and meats; the sixteen fish pies (piling up, as from Publish 80);
 * the seasonings the pies take; bait, the three fishing hooks, lobster traps
 * and the lava lobster trap; fish oil; the cracked lava rocks, geodes, lava
 * rocks, stone pavers and stone footwear that lava fishing brings up; and
 * the fabled fishing net.
 */
const sea = (by: Being): SeaFishing | undefined => by.engine.service<SeaFishing>('sea-fishing');
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Gives a thing one of its looks, at random, as it is made. */
const looks = (thing: Thing, graphics: readonly number[]): void => {
  const graphic = pick(graphics);
  if (graphic !== thing.graphic) thing.engine.setGraphic(thing, graphic);
};

const common: ItemKind[] = COMMON_FISH.map((fish) =>
  item(fish.key, {
    name: fish.key,
    graphic: fish.graphics[0]!,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', fish.cliloc);
      thing.set('weight', isCrustacean(fish.key) ? CRUSTACEAN_WEIGHT : FISH_WEIGHT);
      looks(thing, fish.graphics);
    },
  }),
);

/** A rare fish's tooltip: who caught it, and when. */
const caught = (thing: Thing) => {
  const lines = [{ cliloc: 1070857, args: String(thing.data['fisher'] ?? 'An Unknown Fisher') }]; // Caught by ~1_fisherman~
  const when = thing.data['caught'];
  if (typeof when === 'number')
    lines.push({ cliloc: 1042971, args: `[${new Date(when).toLocaleDateString('en-US')}]` });
  return lines;
};

const rare: ItemKind[] = RARE_FISH.map((fish) =>
  item(fish.key, {
    name: fish.key,
    graphic: fish.graphics[0]!,
    hue: fish.hue,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', fish.cliloc);
      thing.set('weight', fish.crustacean ? CRUSTACEAN_WEIGHT : FISH_WEIGHT);
      thing.set('rareFish', true);
      looks(thing, fish.graphics);
    },
    tooltip: caught,
  }),
);

const steaks: ItemKind[] = RARE_FISH.flatMap((fish) =>
  fish.steak
    ? [
        item(fish.steak.key, {
          name: fish.steak.key,
          // A steak is a raw fish steak to cook; a crab's or lobster's meat is meat.
          graphic: fish.crustacean ? 4159 : 0x097a,
          hue: steakHue(fish),
          since: 'hs',
          onCreate: (thing) => thing.set('cliloc', fish.steak!.cliloc),
        }),
      ]
    : [],
);

const pies: ItemKind[] = FISH_PIES.map((pie) =>
  item(pie.key, {
    name: pie.key,
    graphic: 0x1041,
    hue: pieHue(pie),
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', pie.cliloc),
    onUse: (thing, by) => sea(by)?.eatPie(thing, by),
    tooltip: () => [{ cliloc: pie.says, args: String(pie.amount) }],
  }),
);

/** What the cooks of the Sea Market's tavern sell for the pies, and the ginger they take. */
const seasonings: ItemKind[] = (
  [
    ['mento seasoning', 1116299, 2454, 95],
    ['samuels secret sauce', 1116338, 2463, 1461],
    ['dark truffle', 1116300, 3352, 1908],
    ['fresh ginger', 1031235, 11235, 0],
  ] as const
).map(([key, cliloc, graphic, hue]) =>
  item(key, {
    name: key,
    graphic,
    ...(hue ? { hue } : {}),
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', cliloc),
  }),
);

const fishOil = item('fish oil flask', {
  name: 'a fish oil flask',
  graphic: 7192,
  hue: 2404,
  since: 'hs',
  onCreate: (thing) => thing.set('cliloc', 1150863),
  onUse: (thing, by) => sea(by)?.useOil(thing, by),
});

const bait = item('bait', {
  name: 'bait',
  graphic: 2454,
  since: 'hs',
  onUse: (thing, by) => sea(by)?.useBait(thing, by),
  onLook: (thing) => thing.engine.service<SeaFishing>('sea-fishing')?.baitName(thing),
  tooltip: (thing) => [{ cliloc: 1116466, args: String(Number(thing.data['uses'] ?? 1)) }], // amount: ~1_val~
});

/** The three hooks: a lava hook, a dredging hook and a junk proof hook, each with its colour and words. */
const hooks: ItemKind[] = (
  [
    ['lava hook', 1150888, 2075],
    ['dredging hook', 1150890, 33],
    ['junk proof hook', 1150883, 99],
  ] as const
).map(([key, cliloc, hue]) =>
  item(key, {
    name: key,
    graphic: 19268,
    alsoGraphics: [19269],
    hue,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (thing.data['uses'] === undefined) thing.set('uses', 50);
    },
    onUse: (thing, by) => sea(by)?.useHook(thing, by),
    tooltip: (thing) => [
      { cliloc: 1149847, args: `#${hookCondition(Number(thing.data['uses'] ?? 50))}` }, // Condition: ~1_val~
    ],
  }),
);
const traps: ItemKind[] = (['lobster trap', 'lava lobster trap'] as const).map((key) =>
  item(key, {
    name: key,
    graphic: 17615,
    alsoGraphics: [17616, 17611],
    since: 'hs',
    // Pulled up from as far as it may be thrown (TRAP_RANGE in sea-fishing.ts), off shore or a deck.
    reach: 6,
    onUse: (thing, by) => sea(by)?.useTrap(thing, by),
    onLook: (thing) => thing.engine.service<SeaFishing>('sea-fishing')?.trapName(thing),
    onReceive: () => false,
  }),
);

// ---- lava fishing's finds ----------------------------------------------------------------

const STONE_FOOTWEAR: Readonly<Record<number, { name: string; weight: number }>> = {
  5899: { name: 'boots', weight: 3 },
  5900: { name: 'boots', weight: 3 },
  5901: { name: 'sandals', weight: 1 },
  5902: { name: 'sandals', weight: 1 },
  5903: { name: 'shoes', weight: 2 },
  5904: { name: 'shoes', weight: 2 },
  5905: { name: 'thigh boots', weight: 4 },
  5906: { name: 'thigh boots', weight: 4 },
};
/** What stone footwear is, by its look. */
export const stoneFootwearName = (graphic: number): string =>
  STONE_FOOTWEAR[graphic]?.name ?? 'foot wear';
const stoneFootwear = item('stone footwear', {
  name: 'stone footwear',
  graphic: 5899,
  alsoGraphics: [5900, 5901, 5902, 5903, 5904, 5905, 5906],
  since: 'hs',
  onCreate(thing) {
    looks(thing, [5899, 5900, 5901, 5902, 5903, 5904, 5905, 5906]);
    thing.set('weight', STONE_FOOTWEAR[thing.graphic]?.weight ?? 2);
  },
  onLook: (thing) => ({ cliloc: 1151095, args: stoneFootwearName(thing.graphic) }), // stone ~1_token~
  onEquip: (thing, by) => sea(by)?.stoneShod(thing, by),
});

const crackedRocks: ItemKind[] = (
  [
    ['cracked lava rock south', 19279],
    ['cracked lava rock east', 19275],
  ] as const
).map(([key, graphic]) =>
  item(key, {
    name: 'a cracked lava rock',
    graphic,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1098151),
  }),
);
const GEODE_HUES = [2658, 2659, 2660, 2654] as const;
const geodes: ItemKind[] = (
  [
    ['geode south', [19277, 19278], 1098145],
    ['geode east', [19273, 19274], 1098145],
    ['geode shard south', [19276], 1098148],
    ['geode shard east', [19272], 1098148],
  ] as const
).map(([key, graphics, cliloc]) =>
  item(key, {
    name: key.startsWith('geode shard') ? 'a geode shard' : 'a geode',
    graphic: graphics[0],
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      looks(thing, graphics);
      thing.setHue(pick(GEODE_HUES));
    },
  }),
);
const lavaRock = item('lava rock', {
  name: 'a lava rock',
  graphic: 4964,
  hue: 1175,
  since: 'hs',
  onCreate(thing) {
    thing.set('cliloc', 1151166);
    looks(thing, [4964, 4965, 4966, 4967, 4968, 4969]);
  },
});
const stonePaver = item('stone paver', {
  name: 'a stone paver',
  graphic: 18396,
  since: 'hs',
  onCreate(thing) {
    thing.set('cliloc', 1097277);
    thing.set('weight', 5);
    looks(thing, [18396, 18397, 18398, 18399, 18400, 18405, 18652, 18653, 18654, 18655]);
  },
});

/**
 * The fabled fishing net, found in an ancient wreck's chest: cast as a
 * special net is, it draws up four more sea monsters and a leviathan; from
 * High Seas one time in eight Osiredon in the leviathan's place.
 */
const fabledNet = item('fabled fishing net', {
  name: 'a fabled fishing net',
  graphic: 0x0dca,
  hue: 0x481,
  since: 'aos',
  onCreate(thing) {
    thing.set('cliloc', 1063451);
    thing.set('weight', 15);
  },
  onUse: (thing, by) =>
    by.engine.service<{ useNet(net: Thing, by: Being): void }>('fishing')?.useNet(thing, by),
});

export default [
  ...common,
  ...rare,
  ...steaks,
  ...pies,
  ...seasonings,
  fishOil,
  bait,
  ...hooks,
  ...traps,
  stoneFootwear,
  ...crackedRocks,
  ...geodes,
  lavaRock,
  stonePaver,
  fabledNet,
];
