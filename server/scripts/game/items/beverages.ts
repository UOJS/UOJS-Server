import { system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Quests } from '../quests/_quests.ts';
import { poisonSortOf, poisonWith } from '../combat/_poison-sorts.ts';

/**
 * Drink, in every era this
 * server offers: the rules are the same before Age of Shadows and from it on.
 *
 * Ale, cider, liquor, milk, wine and water come in bottles (five drinks, and
 * thrown away once drunk), jugs (ten, the same), glass mugs and pitchers
 * (five), and ceramic mugs, pewter mugs and goblets (one). What a vessel
 * holds and how much is kept with it (`content`, `quantity`); one that was
 * never touched holds what its picture shows, full, as a vendor's does. A
 * glass mug or a pitcher shows what is in it; a mug or a goblet does not.
 *
 * - Used full, it asks what to use it on: oneself, to drink a mouthful;
 *   another vessel that is empty, to pour into it; anything else, and it
 *   cannot be poured there.
 * - Used empty (a mug, a goblet, a glass mug or a pitcher; a bottle or a jug
 *   is gone once empty), it asks what to fill it from: another vessel, all
 *   it holds that will go in; or a water trough, which never runs dry.
 * - Each vessel must be in the pack or within two paces and in sight; one
 *   fixed in place that cannot be filled must be locked down in a house.
 * - A drink quenches thirst a little (to twenty at most; thirst falls a point
 *   every five minutes) and anything but milk and water makes one drunk:
 *   ale by one, wine by two, cider by three, liquor by four, to sixty at
 *   most. Every five seconds a drunk loses a point of stamina and of mana,
 *   sobers by a point one time in ten, and one time in four says *hic* and,
 *   if not riding, turns about and heaves; at nothing they feel sober. How
 *   drunk someone is is kept with them (`bac`), so it carries on after
 *   they come back into the game, held to sixty when they log in.
 * - A drink that was poisoned poisons whoever drinks it, and the poison goes
 *   with it when it is poured.
 *
 * Coffee, green tea and hot cocoa (Publish 88, High Seas' years) are made in
 * a ceramic mug by a cook beside a steam powered beverage maker (game/crafting/crafting.ts,
 * features/holiday-gifts/items.ts): "a mug of coffee". Used, such a mug is sipped at
 * once (1155739), as a mouthful of anything else is drunk.
 *
 * From Endless Journey the Ultima Store's pieces are water too (game/features/store-items): a
 * metal tub never runs dry, as a trough; a wash basin holds five of water poured into it (only
 * water goes in, as much as there is room for; it looks full while any is in it) and gives it out
 * without a word; a decorative wishing well fills an empty vessel to the brim once it is locked
 * down in a house (1114298 till then). Water drawn from any of them carries no poison.
 *
 * From Mondain's Legacy (Publish 53) a cow is milked with an empty pitcher,
 * mug or goblet used on it, within two paces: four times, and then no more
 * for a day (1080198); a tamed one by its owner alone (1071182).
 *
 * From Mondain's Legacy too, barrels, tubs and buckets of water: a hundred
 * drinks, fifty and twenty-five. One of the towns' barrels, once it is empty,
 * becomes a barrel of water when water is poured in it, and is the town's
 * barrel again (and fills with wares again) when the water is gone. Tubs and
 * buckets are no one's to sell or make: staff put them out ("water tub",
 * "water bucket", "water barrel"). With water in it, one is fixed where it
 * stands, holds nothing else and does not open; an empty vessel is filled
 * from it. From Stygian Abyss (Publish 66) an axe destroys one, outside a
 * house; a town's barrel only loses its water. That publish's pitchers of
 * forty drinks, filled at a trough, are left out: a pitcher holds five.
 *
 * Water is not had from the sea or a lake or a trough that is part of the
 * map: only from a placed trough (houses' add-ons), the store's pieces, a
 * barrel, tub or bucket of water, or another vessel.
 *
 * Offered as "beverages".
 */

export type Drink =
  'ale' | 'cider' | 'liquor' | 'milk' | 'wine' | 'water' | 'coffee' | 'green tea' | 'hot cocoa';
/** The drinks vessels of every sort may hold. */
export const DRINKS: readonly Drink[] = ['ale', 'cider', 'liquor', 'milk', 'wine', 'water'];
/** High Seas' drinks, made only in a ceramic mug (game/crafting/crafting.ts), and poured as any other. */
export const MUG_DRINKS: readonly Drink[] = ['coffee', 'green tea', 'hot cocoa'];

/** A sort of vessel: how much it holds, whether it can be filled, and its pictures empty and with each drink. */
export interface Vessel {
  name: string;
  /** What it is called with a drink in it, before the drink's name: "a pitcher of". */
  of: string;
  /** What it is called empty. */
  empty: string;
  most: number;
  fillable: boolean;
  /** Its pictures when empty; none for one thrown away once drunk. */
  emptyGraphics: readonly number[];
  /** Its pictures with each drink, the first the one it takes; nothing where its picture does not change. */
  full?: Partial<Record<Drink, readonly number[]>>;
  /** Its pictures whatever it holds, for one whose picture does not change. */
  same?: readonly number[];
  /** What one holds that was never touched, where its picture is shared by several drinks: a jug is of cider. */
  untouched?: Drink;
}

const span = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const VESSELS: readonly Vessel[] = [
  {
    name: 'bottle',
    of: 'a bottle of',
    empty: 'an empty bottle',
    most: 5,
    fillable: false,
    emptyGraphics: [],
    full: {
      ale: [0x099f],
      cider: [0x099f],
      liquor: [0x099b],
      milk: [0x099b],
      wine: [0x09c7],
      water: [0x099b],
    },
  },
  {
    name: 'jug',
    of: 'a jug of',
    empty: 'an empty jug',
    most: 10,
    fillable: false,
    emptyGraphics: [],
    untouched: 'cider',
    full: Object.fromEntries(DRINKS.map((drink) => [drink, [0x09c8]])),
  },
  {
    name: 'ceramic mug',
    of: 'a ceramic mug of',
    empty: 'a ceramic mug',
    most: 1,
    fillable: true,
    emptyGraphics: [],
    same: [...span(0x0995, 0x0999), 0x09ca],
  },
  {
    name: 'pewter mug',
    of: 'a pewter mug with',
    empty: 'a pewter mug',
    most: 1,
    fillable: true,
    emptyGraphics: [],
    same: span(0x0fff, 0x1002),
  },
  {
    name: 'goblet',
    of: 'a goblet of',
    empty: 'a goblet',
    most: 1,
    fillable: true,
    emptyGraphics: [],
    same: [0x099a, 0x09b3, 0x09bf, 0x09cb],
  },
  {
    name: 'glass mug',
    of: 'a mug of',
    empty: 'a mug',
    most: 5,
    fillable: true,
    emptyGraphics: span(0x1f81, 0x1f84),
    full: {
      ale: [0x09ee, 0x09ef],
      cider: span(0x1f7d, 0x1f80),
      liquor: span(0x1f85, 0x1f88),
      milk: span(0x1f89, 0x1f8c),
      wine: span(0x1f8d, 0x1f90),
      water: span(0x1f91, 0x1f94),
    },
  },
  {
    name: 'pitcher',
    of: 'a pitcher of',
    empty: 'a pitcher',
    most: 5,
    fillable: true,
    emptyGraphics: [0x0ff6, 0x0ff7, 0x09a7],
    full: {
      ale: [0x1f95, 0x1f96],
      cider: [0x1f97, 0x1f98],
      liquor: [0x1f99, 0x1f9a],
      milk: [0x09f0, 0x09ad],
      wine: [0x1f9b, 0x1f9c],
      water: [0x1f9d, 0x1f9e, 0x0ff8, 0x0ff9],
    },
  },
];

/** The picture a vessel of each graphic shows, and the drink it holds untouched: the first vessel and drink a graphic belongs to. */
export const BEVERAGE_GRAPHICS: ReadonlyMap<number, { vessel: Vessel; drink?: Drink }> = (() => {
  const found = new Map<number, { vessel: Vessel; drink?: Drink }>();
  for (const vessel of VESSELS) {
    for (const graphic of [...vessel.emptyGraphics, ...(vessel.same ?? [])])
      if (!found.has(graphic)) found.set(graphic, { vessel });
    for (const drink of [...(vessel.untouched ? [vessel.untouched] : []), ...DRINKS])
      for (const graphic of vessel.full?.[drink] ?? [])
        if (!found.has(graphic)) found.set(graphic, { vessel, drink });
  }
  return found;
})();

/** A placed water trough: a source of water that never runs dry. */
const TROUGHS = span(0x0b41, 0x0b44);
/** The Ultima Store's metal tub, either way it faces: water that never runs dry, as a trough's. */
const TUBS = [0xa4e0, 0xa4e2];
/** The Ultima Store's wash basin, each way it faces: its basin empty, and with water in it. */
const BASINS: readonly { empty: number; full: number }[] = [
  { empty: 41645, full: 41647 },
  { empty: 41652, full: 41654 },
];
/** How much water a wash basin holds. */
const BASIN_MOST = 5;
const basinOf = (thing: Thing): { empty: number; full: number } | undefined =>
  BASINS.find((one) => one.empty === thing.graphic || one.full === thing.graphic);
const basinHeld = (basin: Thing): number =>
  typeof basin.data['quantity'] === 'number' ? basin.data['quantity'] : 0;
/** What water is kept in: its look empty and full, and how many drinks it holds. */
export const WATER_BUTTS: readonly { kind: string; empty: number; full: number; most: number }[] = [
  { kind: 'water barrel', empty: 0x0e77, full: 0x154d, most: 100 },
  { kind: 'water tub', empty: 0x0e83, full: 0x0e7b, most: 50 },
  { kind: 'water bucket', empty: 0x14e0, full: 0x2004, most: 25 },
];
/** The towns' barrels (game/world/fillable-containers.ts) take water once they are empty, as a water barrel does. */
const isTownBarrel = (thing: Thing): boolean =>
  (thing.data['fillable'] as { box?: unknown } | undefined)?.box === 'FillableBarrel';
const buttOf = (thing: Thing): (typeof WATER_BUTTS)[number] | undefined =>
  isTownBarrel(thing) ? WATER_BUTTS[0] : WATER_BUTTS.find((one) => one.kind === thing.kind);
const buttHeld = (butt: Thing): number =>
  typeof butt.data['water'] === 'number' ? butt.data['water'] : 0;
/** A cow gives four pails, and is dry for a day after the last. */
const MILKINGS = 4;
const MILK_AGAIN_MS = 86_400_000;
const BAC: Partial<Record<Drink, number>> = { ale: 1, wine: 2, cider: 3, liquor: 4 };
const MOST_DRUNK = 60;
const MOST_QUENCHED = 20;
const MOUNT = 25;

export interface BeverageState {
  vessel: Vessel;
  drink: Drink | undefined;
  quantity: number;
}

export interface Beverages {
  /** What a thing holds, if it is a vessel for drink. */
  stateOf(thing: Thing): BeverageState | undefined;
  /** Fills a vessel with so much of a drink, or empties it (a bottle or jug that is emptied is gone). */
  fill(thing: Thing, drink: Drink | undefined, quantity: number): void;
  /** Double-clicked: drinks, pours or fills, by what is picked. */
  use(by: Being, thing: Thing): void;
  /** How drunk someone is, from 0 to 60, and how thirsty (20 is quenched). */
  bacOf(who: Being): number;
  thirstOf(who: Being): number;
  /** What a vessel is called, as it is now. */
  nameOf(thing: Thing): string | undefined;
  tooltip(thing: Thing): TooltipLine[];
  /** How much water a barrel, tub or bucket of water holds, and setting it (staff's, made full). */
  waterIn(butt: Thing): number | undefined;
  setWater(butt: Thing, held: number): void;
  /** An axe taken to a barrel, tub or bucket of water: true if it was one. */
  chop(by: Being, butt: Thing): boolean;
  /**
   * Lets another system take a drink poured onto something that is not a
   * vessel: true if it has dealt with it (and emptied the vessel as far as it
   * should, with `fill`). The Solen Matriarch's water vats (game/features/solen-hives/index.ts).
   */
  onPour(hook: (by: Being, vessel: Thing, into: Thing, state: BeverageState) => boolean): void;
}

export default system(
  'beverages',
  ({ engine, shard, provide, every, use: service }) => {
    const bacOf = (who: Being): number =>
      typeof who.saved['bac'] === 'number' ? who.saved['bac'] : 0;
    const thirstOf = (who: Being): number =>
      typeof who.saved['thirst'] === 'number' ? who.saved['thirst'] : 0;

    function stateOf(thing: Thing): BeverageState | undefined {
      const known = BEVERAGE_GRAPHICS.get(thing.graphic);
      if (!known) return undefined;
      const kept = thing.data['content'];
      const drink =
        typeof kept === 'string' && ([...DRINKS, ...MUG_DRINKS] as readonly string[]).includes(kept)
          ? (kept as Drink)
          : known.drink;
      const held = thing.data['quantity'];
      const quantity =
        typeof held === 'number' ? held : drink === undefined ? 0 : known.vessel.most;
      return {
        vessel: known.vessel,
        drink: quantity > 0 ? drink : undefined,
        quantity: drink === undefined ? 0 : quantity,
      };
    }

    const nameOf = (thing: Thing): string | undefined => {
      const state = stateOf(thing);
      if (!state) return undefined;
      // A mug of coffee, of green tea or of hot cocoa, as the client words it (1049515).
      if (state.drink && state.quantity > 0 && MUG_DRINKS.includes(state.drink))
        return `a mug of ${state.drink}`;
      return state.drink && state.quantity > 0
        ? `${state.vessel.of} ${state.drink}`
        : state.vessel.empty;
    };

    function fill(thing: Thing, drink: Drink | undefined, quantity: number): void {
      const state = stateOf(thing);
      if (!state) return;
      const { vessel } = state;
      const amount = drink === undefined ? 0 : Math.max(0, Math.min(vessel.most, quantity));
      if (amount <= 0) {
        // A bottle or a jug drunk dry is thrown away.
        if (vessel.emptyGraphics.length === 0 && !vessel.same) return thing.remove();
        if (!vessel.same && !vessel.emptyGraphics.includes(thing.graphic))
          thing.engine.setGraphic(thing, vessel.emptyGraphics[0]!);
        thing.set('content', undefined);
        thing.set('quantity', 0);
        thing.set('poison', undefined);
        thing.set('poisoner', undefined);
        thing.set('poisonSort', undefined);
      } else {
        const pictures = vessel.full?.[drink!] ?? [];
        if (!vessel.same && !pictures.includes(thing.graphic) && pictures[0] !== undefined)
          thing.engine.setGraphic(thing, pictures[0]);
        thing.set('content', drink);
        thing.set('quantity', amount);
      }
      thing.rename(nameOf(thing) ?? vessel.empty);
    }

    /** Whether someone may use a vessel. */
    function reachable(by: Being, thing: Thing, tell: boolean): boolean {
      if (!thing.exists) return false;
      const state = stateOf(thing);
      if (
        state &&
        !thing.movable &&
        !state.vessel.fillable &&
        thing.data['lockedDown'] === undefined
      ) {
        if (tell) by.tellCliloc(502946, undefined, { hue: 0x59 }); // That belongs to someone else.
        return false;
      }
      if (thing.holder?.is(by)) return true;
      const at = thing.spot ?? thing.holder;
      if (!at || thing.map !== by.map || by.distanceTo(at) > 2 || !by.lineTo(thing)) {
        if (tell) by.tellCliloc(1019045, by); // I can't reach that.
        return false;
      }
      return true;
    }

    const carryPoison = (from: Thing, to: Thing): void => {
      to.set('poison', from.data['poison']);
      to.set('poisoner', from.data['poisoner']);
      to.set('poisonSort', from.data['poisonSort']);
    };

    /** Sets how much water a wash basin holds, and so its look: full while any is in it. */
    function setBasin(basin: Thing, held: number): void {
      const looks = basinOf(basin);
      if (!looks) return;
      const amount = Math.max(0, Math.min(BASIN_MOST, held));
      basin.set('quantity', amount > 0 ? amount : undefined);
      const graphic = amount > 0 ? looks.full : looks.empty;
      if (basin.graphic !== graphic) basin.engine.setGraphic(basin, graphic);
    }

    /** Water drawn from a well, a trough, a tub or a basin: whatever poison the vessel had is gone. */
    function fillWithWater(thing: Thing, amount: number): void {
      fill(thing, 'water', amount);
      thing.set('poison', undefined);
      thing.set('poisoner', undefined);
      thing.set('poisonSort', undefined);
    }

    /** Sets how much water a barrel, tub or bucket holds: with any in it, it is fixed where it stands. */
    function setWater(butt: Thing, held: number): void {
      const looks = buttOf(butt);
      if (!looks) return;
      const amount = Math.max(0, Math.min(looks.most, held));
      butt.set('water', amount > 0 ? amount : undefined);
      const graphic = amount > 0 ? looks.full : looks.empty;
      if (butt.graphic !== graphic) butt.engine.setGraphic(butt, graphic);
      if (!isTownBarrel(butt) && butt.data['lockedDown'] === undefined) butt.setFixed(amount > 0);
    }

    /** Water poured into a barrel, tub or bucket, as much as it has room for. */
    function pourInto(by: Being, thing: Thing, butt: Thing, state: BeverageState): void {
      const looks = buttOf(butt);
      if (!looks) return;
      if (butt.holder ? !butt.holder.is(by) : !reachable(by, butt, true)) return;
      if (state.drink !== 'water') return by.tellCliloc(500842); // Can't pour that in there.
      if (butt.contents().length > 0) return by.tellCliloc(500841); // That has something in it.
      const held = buttHeld(butt);
      const moved = Math.min(looks.most - held, state.quantity);
      if (moved <= 0) return by.tellCliloc(500848); // Couldn't pour it there.  It was already full.
      // One in the pack is set down: it cannot be carried with water in it.
      if (butt.holder) butt.place({ map: by.map, x: by.x, y: by.y, z: by.z });
      setWater(butt, held + moved);
      fill(thing, state.drink, state.quantity - moved);
      by.sound(0x4e);
    }

    /** From Stygian Abyss an axe destroys one standing outside a house; a town's barrel only loses its water. */
    function chop(by: Being, butt: Thing): boolean {
      if (!engine.era.atLeast('sa') || !buttOf(butt) || !butt.spot || !by.lineTo(butt))
        return false;
      const town = isTownBarrel(butt);
      if (town && buttHeld(butt) <= 0) return false;
      if (
        butt.data['lockedDown'] !== undefined ||
        butt.data['secure'] !== undefined ||
        butt.engine.inHouse(butt)
      )
        return false;
      const at = { map: butt.map ?? by.map, ...butt.spot };
      butt.engine.soundAt(at, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      if (town) setWater(butt, 0);
      else {
        for (const held of butt.contents()) held.place(at);
        butt.remove();
      }
      return true;
    }

    /** A cow milked into an empty vessel, which it fills. */
    function milk(by: Being, thing: Thing, cow: Being, most: number): void {
      if (by.map !== cow.map || by.distanceTo(cow) > 2 || !by.lineTo(cow))
        return by.tellCliloc(1080400); // You cannot milk the cow from this location.
      if (cow.masterSerial !== undefined && cow.masterSerial !== by.serial)
        return by.tellCliloc(1071182); // The cow nimbly escapes your attempts to milk.
      const last = Number(cow.data['milked'] ?? 0);
      let left = Number(cow.data['milk'] ?? 0);
      if (left <= 0) {
        if (Date.now() < last + MILK_AGAIN_MS) return by.tellCliloc(1080198); // This cow cannot be milked now. Please wait for some time.
        left = MILKINGS;
      }
      cow.data['milk'] = left - 1;
      cow.data['milked'] = Date.now();
      fill(thing, 'milk', most);
      for (const key of ['poison', 'poisoner', 'poisonSort']) thing.set(key, undefined);
      by.tellCliloc(1080197); // You fill the container with milk.
    }

    function drink(by: Being, thing: Thing, state: BeverageState): void {
      if (by.dead) return;
      const thirst = thirstOf(by);
      if (thirst < MOST_QUENCHED) by.save('thirst', thirst + 1);
      const strength = state.drink ? (BAC[state.drink] ?? 0) : 0;
      if (strength > 0) {
        by.save('bac', Math.min(MOST_DRUNK, bacOf(by) + strength));
      }
      by.sound(Math.random() < 0.5 ? 0x30 : 0x2d6);
      const poison = thing.data['poison'];
      if (typeof poison === 'number')
        poisonWith(by, poison, shard.being(Number(thing.data['poisoner'])), poisonSortOf(thing));
      fill(thing, state.drink, state.quantity - 1);
    }

    const pourHooks: ((by: Being, vessel: Thing, into: Thing, state: BeverageState) => boolean)[] =
      [];

    function pour(
      by: Being,
      thing: Thing,
      picked: { being?: Being; thing?: Thing } | undefined,
    ): void {
      const state = stateOf(thing);
      if (!picked || !state || state.quantity <= 0 || !reachable(by, thing, false)) return;
      if (picked.being?.is(by)) return drink(by, thing, state);
      const into = picked.thing;
      const theirs = into ? stateOf(into) : undefined;
      if (into && theirs) {
        if (!reachable(by, into, true)) return;
        if (theirs.quantity >= theirs.vessel.most && theirs.drink === state.drink)
          return by.tellCliloc(500848); // Couldn't pour it there.  It was already full.
        if (theirs.quantity > 0) return by.tellCliloc(500846); // Can't pour it there.
        const moved = Math.min(theirs.vessel.most, state.quantity);
        fill(into, state.drink, moved);
        carryPoison(thing, into);
        fill(thing, state.drink, state.quantity - moved);
        return by.sound(0x4e);
      }
      // Water poured into a wash basin, as much as it has room for; nothing else goes in it.
      if (into && basinOf(into)) {
        if (!reachable(by, into, true)) return;
        const room = BASIN_MOST - basinHeld(into);
        if (room <= 0) return by.tellCliloc(500848); // Couldn't pour it there.  It was already full.
        if (state.drink !== 'water') return by.tellCliloc(500846); // Can't pour it there.
        const moved = Math.min(room, state.quantity);
        setBasin(into, basinHeld(into) + moved);
        fill(thing, state.drink, state.quantity - moved);
        return by.sound(0x4e);
      }
      if (into && engine.era.atLeast('ml') && buttOf(into)) return pourInto(by, thing, into, state);
      if (into) for (const hook of pourHooks) if (hook(by, thing, into, state)) return;
      // A pitcher of water poured on anything else (a barrel, say) does nothing, and says nothing.
      if (state.vessel.name === 'pitcher' && state.drink === 'water') return;
      by.tellCliloc(500846); // Can't pour it there.
    }

    function fillFrom(
      by: Being,
      thing: Thing,
      picked: { being?: Being; thing?: Thing; spot?: { x: number; y: number } } | undefined,
    ): void {
      const state = stateOf(thing);
      if (
        !picked ||
        !state ||
        state.quantity > 0 ||
        !state.vessel.fillable ||
        !reachable(by, thing, false)
      )
        return;
      if (picked.being?.kind === 'cow' && !picked.being.dead && engine.era.atLeast('ml'))
        return milk(by, thing, picked.being, state.vessel.most);
      const from = picked.thing;
      // Dipped into the ground for a quest: the Witch's Apprentice's swamp water (BaseBeverage, on a LandTarget).
      if (!from && !picked.being && picked.spot)
        void service<Quests>('quests')?.gather(by, {
          what: 'fill',
          at: { map: by.map, x: picked.spot.x, y: picked.spot.y },
          tool: thing,
        });
      if (!from) return;
      const theirs = stateOf(from);
      if (theirs) {
        if (theirs.quantity <= 0 || !reachable(by, from, true)) return;
        const moved = Math.min(state.vessel.most, theirs.quantity);
        fill(thing, theirs.drink, moved);
        carryPoison(from, thing);
        // What is poured keeps what it is infused with (the Treasures of Khaldun's Caddellite water).
        thing.setInfused(from.infused);
        fill(from, theirs.drink, theirs.quantity - moved);
        return;
      }
      // A barrel, tub or bucket of water gives what the vessel takes; an empty one nothing.
      if (buttOf(from) && buttHeld(from) > 0) {
        if (!reachable(by, from, true)) return;
        const moved = Math.min(state.vessel.most, buttHeld(from));
        fillWithWater(thing, moved);
        setWater(from, buttHeld(from) - moved);
        return by.sound(0x4e);
      }
      // A decorative wishing well (the Ultima Store's Farm Set) fills it to the brim, once locked down in a house.
      if (from.kind === 'decorative wishing well') {
        if (from.data['lockedDown'] === undefined || !from.engine.inHouse(from))
          return by.tellCliloc(1114298); // This must be locked down in order to use it.
        fillWithWater(thing, state.vessel.most);
        return by.tellCliloc(1010089); // You fill the container with water.
      }
      const basin = basinOf(from);
      const tub = TUBS.includes(from.graphic);
      if (!TROUGHS.includes(from.graphic) && !tub && !basin) return;
      // A wash basin with nothing in it gives nothing, and says nothing.
      if (basin && basinHeld(from) <= 0) return;
      const at = from.spot;
      if (!at || from.map !== by.map || by.distanceTo(at) > 2 || !by.lineTo(from))
        return by.tellCliloc(1019045, by); // I can't reach that.
      if (basin) {
        // A basin gives what it holds, as much as the vessel takes, without a word.
        const moved = Math.min(state.vessel.most, basinHeld(from));
        fillWithWater(thing, moved);
        setBasin(from, basinHeld(from) - moved);
        return;
      }
      // A trough or a metal tub has five hundred in it, and never fewer.
      fillWithWater(thing, state.vessel.most);
      by.tellCliloc(1010089); // You fill the container with water.
      if (tub) return;
      // From Endless Journey, the troughs of the camp before Khaldun give Caddellite infused water while its event runs (game/features/treasures-of-khaldun/index.ts).
      service<{ troughFilled(by: Being, vessel: Thing, trough: Thing): void }>(
        'treasures-of-khaldun',
      )?.troughFilled(by, thing, from);
    }

    function use(by: Being, thing: Thing): void {
      const state = stateOf(thing);
      if (!state) return;
      if (state.quantity <= 0) {
        if (!state.vessel.fillable || !reachable(by, thing, true)) return;
        by.tellCliloc(500837); // Fill from what?
        return by.pickThen((picked) => fillFrom(by, thing, picked));
      }
      if (!reachable(by, thing, true)) return;
      // A mug of coffee, green tea or hot cocoa is sipped there and then.
      if (state.drink && MUG_DRINKS.includes(state.drink) && thing.holder?.is(by)) {
        thing.sayCliloc(1155739, undefined, 0x3b2); // *You sip from the mug*
        return drink(by, thing, state);
      }
      by.tellCliloc(1010086); // What do you want to use this on?
      by.pickThen((picked) => pour(by, thing, picked));
    }

    /** How full it is, in words, for a vessel that holds more than one drink. */
    function tooltip(thing: Thing): TooltipLine[] {
      const state = stateOf(thing);
      if (!state || state.vessel.most <= 1) return [];
      const share = Math.floor((state.quantity * 100) / state.vessel.most);
      return [
        { cliloc: share <= 0 ? 1042975 : share <= 33 ? 1042974 : share <= 66 ? 1042973 : 1042972 },
      ]; // It's empty. / nearly empty. / half full. / full.
    }

    // The drunk sway, hiccup and sober up; everyone grows a little thirstier every five minutes.
    every(5, () => {
      for (const who of shard.players()) {
        const bac = bacOf(who);
        if (bac <= 0 || who.dead) continue;
        let now = Math.min(MOST_DRUNK, bac);
        if (Math.random() < 0.1) now -= 1;
        who.setStam(Math.max(0, who.stam - 1));
        who.setMana(Math.max(0, who.mana - 1));
        if (Math.floor(Math.random() * 4) === 0) {
          if (!who.worn().some(({ layer }) => layer === MOUNT)) {
            who.face(Math.floor(Math.random() * 8));
            who.animate(32, 5);
          }
          for (const watcher of who.watchers()) watcher.tellCliloc(500849, who); // *hic*
        }
        who.save('bac', Math.max(0, now));
        if (now <= 0) who.tellCliloc(500850); // You feel sober.
      }
    });
    every(300, () => {
      for (const who of shard.players()) {
        const thirst = thirstOf(who);
        if (thirst > 0) who.save('thirst', thirst - 1);
      }
    });

    provide('beverages', {
      stateOf,
      fill,
      use,
      bacOf,
      thirstOf,
      nameOf,
      tooltip,
      waterIn: (butt) => (buttOf(butt) ? buttHeld(butt) : undefined),
      setWater,
      chop,
      onPour: (hook) => void pourHooks.push(hook),
    } satisfies Beverages);
  },
  'Drink: bottles, jugs, mugs, goblets and pitchers of ale, cider, liquor, milk, wine and water, and from High Seas mugs of coffee, green tea and hot cocoa; pouring, filling from troughs, milking cows, barrels of water, thirst, and getting drunk.',
);
