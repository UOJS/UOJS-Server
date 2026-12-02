import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Gathering } from '../../crafting/gathering.ts';
import type { Huntmaster } from './index.ts';

/**
 * The Huntmaster's Challenge's things of Endless Journey (game/features/huntmaster/index.ts
 * gives them for a point):
 *
 * - Publish 102 (16 October 2018): the miner's satchel ("50% weight reduction;
 *   holds ore, ingots, granite, and saltpeter") and the lumberjack's satchel
 *   ("holds logs and boards"); the Harvester's Axe, a two-handed axe (a
 *   gargoyle's axe for gargoyles) that "magically transforms logs into boards,
 *   can be recharged with a runed switch": a thousand charges, one for each
 *   chop it turns to boards (game/crafting/gathering.ts); and the barbecue dishes its recipes
 *   teach: the hamburger, the hot dog and the sausage (the cooking recipes'
 *   ingredients are the content folder's).
 * - Publish 106 (17 September 2019): the grilled serpent steak, BBQ dino ribs
 *   and waku chicken its recipes teach, and what they take: raw serpent
 *   steak ("harvested from sea serpents with a bladed object") and raw dino
 *   ribs ("harvested from dinosaurs", game/items/blade.ts), fresh seasoning ("dried herbs
 *   & salt (purchasable from the sea market)", game/crafting/crafting.ts), and salt, which
 *   the Sea Market's tavern keeper sells; and the bake-kitsune hat ("Can be
 *   imbued with exceptional bonus", "Base Resists: 1, 3, 8, 3, 9"), made
 *   exceptional.
 * - Publish 111 (22 September 2021): the fisherman's bushel, for the sea's
 *   fish, and the trapper's bushel, for crabs and lobsters, each of 50% weight
 *   reduction as the satchels are.
 *
 * And Mondain's Legacy's runed switch, which a carpenter makes: used on a
 * talisman whose charges are spent (and from Endless Journey on a Harvester's
 * Axe), it recharges it and is used up (1075100); a talisman with charges
 * left is refused (1075099), anything else is no target (1046439).
 *
 * What each satchel and bushel takes is the system's (items.ts).
 */
const hunt = (thing: Thing): Huntmaster | undefined =>
  thing.engine.service<Huntmaster>('huntmaster');
const named = (cliloc: number) => (thing: Thing) => {
  if (thing.data['cliloc'] === undefined) thing.set('cliloc', cliloc);
};

/** The axe's charges when new or recharged. */
export const AXE_CHARGES = 1000;
/** What a satchel's or bushel's contents weigh less by, in a hundred. */
const SATCHEL_REDUCTION = 50;

/** A satchel or bushel: a container of its look, its contents half their weight. */
const satchel = (key: string, graphic: number, alsoGraphics: number[], cliloc: number) =>
  item(key, {
    graphic,
    alsoGraphics,
    since: 'ej',
    onCreate: (thing) => {
      named(cliloc)(thing);
      if (thing.data['weightReduction'] === undefined)
        thing.set('weightReduction', SATCHEL_REDUCTION);
    },
    onLook: () => ({ cliloc }),
    tooltip: (thing): TooltipLine[] => [
      { cliloc: 1072210, args: String(Number(thing.data['weightReduction'] ?? 0)) }, // Weight reduction: ~1_PERCENTAGE~%
    ],
  });

/** A dish of the barbecue, filling by so much. */
const dish = (key: string, graphic: number, cliloc: number, fill: number) =>
  item(key, {
    graphic,
    since: 'ej',
    onCreate: (thing) => {
      named(cliloc)(thing);
      thing.set('fill', fill);
    },
    onLook: () => ({ cliloc }),
    onUse: (thing, by) => hunt(thing)?.eat(thing, by),
  });

/** A thing of the kitchen, by its words. */
const ingredient = (key: string, graphic: number, cliloc: number, hue = 0, weight?: number) =>
  item(key, {
    graphic,
    ...(hue ? { hue } : {}),
    since: 'ej',
    onCreate: (thing) => {
      named(cliloc)(thing);
      if (weight !== undefined) thing.set('weight', weight);
    },
    onLook: () => ({ cliloc }),
  });

/** The Harvester's Axe, of a look: its charges, and what it does. */
const axe = (key: string, sameAs: number) =>
  item(key, {
    graphic: sameAs,
    sameAs,
    since: 'ej',
    onCreate: (thing) => {
      named(1158774)(thing); // Harvester's Axe
      if (thing.data['harvesterCharges'] === undefined) thing.set('harvesterCharges', AXE_CHARGES);
    },
    onLook: () => ({ cliloc: 1158774 }),
    // Used, it chops as any axe does (game/crafting/gathering.ts makes the boards).
    onUse: (axe, by) => axe.engine.service<Gathering>('gathering')?.begin(by, axe),
    tooltip: (thing): TooltipLine[] => [
      { cliloc: 1158775 }, // * Magically Chops Logs into Boards *
      { cliloc: 1060741, args: String(Number(thing.data['harvesterCharges'] ?? 0)) }, // charges: ~1_val~
    ],
  });

/** A runed switch used on something: a spent talisman or, from Endless Journey, a Harvester's Axe, recharged. */
function recharge(runed: Thing, by: Being): void {
  if (!by.pack || !runed.isWithin(by.pack)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
  by.pickThen(
    (picked) => {
      const target = picked?.thing;
      if (!runed.exists || !target) return;
      const engine = runed.engine;
      // From Endless Journey, a Harvester's Axe: its thousand charges again.
      if (target.data['harvesterCharges'] !== undefined && engine.era.atLeast('ej')) {
        target.set('harvesterCharges', AXE_CHARGES);
        by.tellCliloc(1075100); // The item has been recharged.
        return void runed.consume(1);
      }
      const talismans = engine.service<{
        stateOf(thing: Thing): { charges: number; maxCharges: number } | undefined;
        recharge(thing: Thing): boolean;
      }>('talismans');
      const state = talismans?.stateOf(target);
      if (!talismans || !state || state.maxCharges <= 0) return by.tellCliloc(1046439); // That is not a valid target.
      if (state.charges > 0) return by.tellCliloc(1075099); // You cannot recharge that item until all of its current charges have been used.
      talismans.recharge(target);
      by.tellCliloc(1075100); // The item has been recharged.
      runed.consume(1);
    },
    undefined,
    { ground: false },
  );
}

export default [
  satchel("miner's satchel", 0xa272, [0xa273], 1158773),
  satchel("lumberjack's satchel", 0xa274, [0xa275], 1158772),
  satchel("fisherman's bushel", 0xa7ac, [0xa7ad], 1159779),
  satchel("trapper's bushel", 0xa7ae, [0xa7af], 1159780),
  axe("harvester's axe", 0x1443),
  axe("gargish harvester's axe", 0x48b2),
  item('bake-kitsune hat', {
    graphic: 0xa42b,
    alsoGraphics: [0xa42c],
    since: 'ej',
    resists: { physical: 1, fire: 3, cold: 8, poison: 3, energy: 9 },
    onCreate: (thing) => {
      named(1126051)(thing); // bake-kitsune hat
      if (thing.data['quality'] === undefined) thing.set('quality', 'exceptional');
      if (thing.data['maxHits'] === undefined) {
        const hits = 40 + Math.floor(Math.random() * 21);
        thing.set('hits', hits);
        thing.set('maxHits', hits);
      }
    },
    onLook: () => ({ cliloc: 1126051 }),
  }),
  // The barbecue (Publish 102's, then Publish 106's).
  dish('hamburger', 0xa0da, 1125202, 2),
  dish('hot dog', 0xa0d8, 1125200, 2),
  dish('cookable sausage', 0xa0d6, 1125198, 2),
  dish('grilled serpent steak', 0xa422, 1159197, 3),
  dish('bbq dino ribs', 0xa426, 1159198, 3),
  dish('waku chicken', 0x09b7, 1159199, 3),
  ingredient('raw serpent steak', 0xa421, 1126041, 0, 0.1),
  ingredient('raw dino ribs', 0xa425, 1126045, 0, 0.1),
  ingredient('salt', 0x4c09, 1159201, 1150),
  ingredient('fresh seasoning', 0x1006, 1159200, 1150),
  item('runed switch', {
    graphic: 0x2f61,
    since: 'ml',
    onCreate: named(1072896), // runed switch
    onLook: () => ({ cliloc: 1072896 }),
    onUse: recharge,
  }),
];
