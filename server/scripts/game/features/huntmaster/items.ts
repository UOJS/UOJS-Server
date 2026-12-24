import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Huntmaster } from './index.ts';
import { SPECIES } from './_data.ts';

/**
 * The Huntmaster's Challenge's things, from High Seas' Publish 88
 * (game/features/huntmaster/index.ts): the hunting permit, the trophy a taxidermist
 * makes of one, the trophies on display in the Ranger's Guild, and the
 * rewards: the Harvester's Blade, the Horn of Plenty and what it gives (the
 * Thanksgiving foods, the potted coffee plant and its pods, the roasting pig
 * on a spit; from Time of Legends the buffet and formal dining tables, add-ons
 * of game/housing/addons-items.ts), from Time of Legends the deed of a two-piece trophy, the Huntmaster's Champion title deed and the Ranger's Guild
 * sashes. What using each does is the system's.
 */
const hunt = (by: Being): Huntmaster | undefined => by.engine.service<Huntmaster>('huntmaster');
const lines =
  (which: Parameters<Huntmaster['lines']>[1]) =>
  (thing: Thing): TooltipLine[] =>
    thing.engine.service<Huntmaster>('huntmaster')?.lines(thing, which) ?? [];
const named = (cliloc: number) => (thing: Thing) => {
  if (thing.data['cliloc'] === undefined) thing.set('cliloc', cliloc);
};

/** A dish that is cut into so many pieces, one each double-click, before it is gone. */
const dish = (key: string, graphic: number, cliloc: number, pieces: number, cut?: number) =>
  item(key, {
    graphic,
    since: 'hs',
    onCreate: (thing) => {
      named(cliloc)(thing);
      if (thing.data['pieces'] === undefined) thing.set('pieces', pieces);
      if (cut !== undefined) thing.set('cut', cut);
    },
    onLook: () => ({ cliloc }),
    onUse: (thing, by) => hunt(by)?.cutDish(thing, by),
    tooltip: (thing) => [{ cliloc: 1153515, args: String(Number(thing.data['pieces'] ?? 0)) }], // ~1_COUNT~ pieces
  });
/** A food of the season, filling by so much. */
const food = (key: string, graphic: number, cliloc: number, fill: number) =>
  item(key, {
    graphic,
    since: 'hs',
    onCreate: (thing) => {
      named(cliloc)(thing);
      thing.set('fill', fill);
    },
    onLook: () => ({ cliloc }),
    onUse: (thing, by) => hunt(by)?.eat(thing, by),
  });

export default [
  item('hunting permit', {
    graphic: 0x14f0,
    since: 'hs',
    onCreate: named(1155704), // Hunting Permit
    onLook: () => ({ cliloc: 1155704 }),
    onUse: (thing, by) => hunt(by)?.usePermit(thing, by),
    tooltip: lines('permit'),
  }),
  // What a taxidermist makes of a permit: the beast as it is shown in the guild, to stand in a house.
  item('hunt trophy', {
    graphic: 0x9a26,
    since: 'hs',
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? 1123486) }),
    tooltip: lines('trophy'),
  }),
  // From Time of Legends, the trophy of two pieces (the myrmidex larvae's and the najasaurus's): a deed, placed in a
  // house as an add-on (index.ts), and each piece with the permit's lines.
  item('hunt trophy deed', {
    graphic: 0x14f0,
    since: 'tol',
    onLook: (thing) => {
      const kill = thing.data['kill'] as { species?: string } | undefined;
      const species = SPECIES.find((one) => one.key === kill?.species);
      return { cliloc: species?.trophyCliloc ?? 1123960 };
    },
    onUse: (thing, by) => hunt(by)?.useTrophyDeed(thing, by),
    tooltip: lines('trophy'),
  }),
  item('hunt trophy piece', {
    graphic: 0x9c00,
    since: 'tol',
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? 1123960) }),
    tooltip: lines('trophy'),
  }),
  // The Ranger's Guild's display of each beast: its month's best kill.
  item('hunting display trophy', {
    graphic: 0x9a26,
    since: 'hs',
    onLook: (thing) => ({ cliloc: Number(thing.data['cliloc'] ?? 1015242) }),
    tooltip: lines('display'),
  }),
  item("huntmaster's title deed", {
    graphic: 0x14f0,
    since: 'hs',
    onCreate: named(1155604), // A Deed for a Reward Title
    onLook: () => ({ cliloc: 1155604 }),
    onUse: (thing, by) => hunt(by)?.useTitleDeed(thing, by),
    tooltip: () => [{ cliloc: 1114057, args: '#1155727' }], // Huntmaster's Champion
  }),
  item('horn of plenty', {
    graphic: 0x46a0,
    alsoGraphics: [0x46a1],
    since: 'hs',
    onCreate: (thing) => {
      named(1153503)(thing);
      if (thing.data['uses'] === undefined) thing.set('uses', 10);
    },
    onLook: () => ({ cliloc: 1153503 }),
    onUse: (thing, by) => hunt(by)?.useHorn(thing, by),
    tooltip: (thing) => [{ cliloc: 1049116, args: String(Number(thing.data['uses'] ?? 0)) }], // [ Charges: ~1_CHARGES~ ]
  }),
  dish('sweet potato pie', 0x4c0d, 1153514, 6, 0x4c02),
  food('slice of pie', 0x4c03, 1153519, 1),
  food('mashed sweet potatoes', 0x4c05, 1153516, 1),
  dish('basket of rolls', 0x4bab, 1153518, 13),
  food('dinner roll', 0x09ea, 1153520, 1),
  dish('turkey platter', 0x4988, 1153517, 8),
  food('turkey dinner', 0x09af, 1153532, 1),
  food('roast duck', 0x09b7, 1153505, 1),
  food('roast turkey', 0x09b7, 1153507, 1),
  food('roast chicken', 0x09b7, 1153506, 1),
  food('turkey leg', 0x1608, 1153508, 1),
  food('giblet gravy', 0x1602, 1153509, 1),
  food('pulled pork platter', 0x999f, 1123351, 5),
  food('pulled pork sandwich', 0x99a0, 1123352, 3),
  item('potted coffee plant', {
    graphic: 0x9a20,
    alsoGraphics: [0x9a21, 0x9a22, 0x9a23],
    since: 'hs',
    onCreate: (thing) => {
      named(1123480)(thing);
      thing.set('weight', 5);
      if (thing.data['grownAt'] === undefined) thing.set('grownAt', Date.now());
    },
    onLook: () => ({ cliloc: 1123480 }),
    reach: 4,
    onUse: (thing, by) => hunt(by)?.usePlant(thing, by),
  }),
  item('coffee pod', {
    graphic: 0x9a24,
    alsoGraphics: [0x9a25],
    since: 'hs',
    onCreate: named(1123484),
    onLook: () => ({ cliloc: 1123484 }),
  }),
  item('roasting pig on a spit deed', {
    graphic: 0x14f0,
    since: 'hs',
    onCreate: named(1154557), // Deed for a Roasting Pig on a Spit
    onLook: () => ({ cliloc: 1154557 }),
    onUse: (thing, by) => hunt(by)?.usePigDeed(thing, by),
  }),
  item('roasting pig on a spit', {
    graphic: 0x9995,
    alsoGraphics: [0x9989],
    since: 'hs',
    onLook: () => ({ cliloc: 1123329 }),
    reach: 3,
    onUse: (thing, by) => hunt(by)?.usePig(thing, by),
  }),
  item('roasting pig logs', {
    graphic: 0x9994,
    alsoGraphics: [0x9988],
    since: 'hs',
    onLook: () => ({ cliloc: 1123328 }), // Pile of Logs
  }),
  item("harvester's blade", {
    graphic: 0x2d20,
    sameAs: 0x2d20,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1114096);
      thing.setHue(1191);
      thing.set('properties', { spellChanneling: 1 });
    },
    onLook: () => ({ cliloc: 1114096 }),
  }),
  item("ranger's guild sash", {
    graphic: 0x1541,
    alsoGraphics: [0x1542],
    sameAs: 0x1541,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1155744); // Member of the Skara Brae Ranger's Guild
      thing.set('blessed', true);
    },
    onLook: () => ({ cliloc: 1155744 }),
  }),
  item("gargish ranger's guild sash", {
    graphic: 0x46b5,
    alsoGraphics: [0x46b4],
    sameAs: 0x46b5,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1155744);
      thing.set('blessed', true);
    },
    onLook: () => ({ cliloc: 1155744 }),
  }),
];
