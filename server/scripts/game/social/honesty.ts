import {
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { isRoad } from '../housing/houses.ts';
import { lootArms } from '../items/_loot-arms.ts';
import type { Virtues } from './virtues.ts';

/**
 * Honesty, from High Seas on (Publish 72, 21 September 2011: "As you travel
 * the lands of Trammel and Felucca, you may find lost items").
 *
 * - Lost items lie about Felucca and Trammel (a thousand at once, half on
 *   each, as the setting says): weapons, armour, hats and shields of the
 *   random item generator (Publish 73 gave them its magic: a budget of 100
 *   to 1,000), in the open country only: on passable ground that is not
 *   water nor road, never in a town, a dungeon, a champion's spawn or a house,
 *   nor within five tiles of one. Each says "lost item (Return to gain
 *   Honesty)" (1151520). They lie and decay as anything else does; the
 *   country is looked over every minute and what has gone is made again,
 *   two hundred at a time.
 * - Picked up, a lost item has three hours to be handed in (1151536), its
 *   tooltip saying the minutes left (1151914); then it is no longer one, and
 *   whoever holds it keeps it ("Finders keepers, losers weepers!", 1151519).
 *   It belongs to someone of one of the virtue towns (Britain, Minoc, New
 *   Magincia, Trinsic, Jhelom, Moonglow, Skara Brae and Yew): one of the
 *   shopkeepers standing in that town on the facet it is taken up on, chosen
 *   when it is first picked up or examined.
 * - Forensic Evaluation on it (41 points, checked from 41 to 100) tells the
 *   town it is from (1151522); from 61 points also whose it is (1151521).
 * - The lost and found box in each of those towns' banks, on Felucca and on
 *   Trammel, takes a lost item for 30 points of Honesty, 60 in its owner's
 *   own town (1151523), and says of anything else that it is not a lost item
 *   (1151530). Given to its owner (within two tiles), it is worth 120, with
 *   the owner's thanks (1151516); another shopkeeper says it is not theirs
 *   (1151515).
 * - A path gained is told ("You have gained a path in Honesty!"); one on the
 *   highest path is told so instead (1153771, Publish 80).
 * - Honesty is a merchant's discount (the virtues' tells the virtue window
 *   so): a tenth off a whole purchase from any shopkeeper for a Seeker, a
 *   fifth for a Follower, three tenths for a Knight, not shown in the shop
 *   window but told once it is bought (1151517; game/economy/trade.ts asks `discount`).
 *
 * What is done differently: the owner is found among the shopkeepers of the
 * town the item is said to be from, not by a few random draws among every
 * shopkeeper in the world, which could find nobody (and then could not name
 * an owner without failing). A failed Forensic Evaluation says it learnt
 * nothing (501001), as the skill does elsewhere, where nothing was said. The
 * discount is in whole gold. What Felucca adds, and its fights, are Vice vs
 * Virtue's (Publish 86).
 *
 * Staff: "[honesty" to say how it stands, with boxes, unboxes, generate,
 * spawn (at their feet) or clear; and the panel and the API. Offered as
 * "honesty".
 */

/** The towns a lost item may be from, as their regions are named, with what they are called. */
const TOWNS: readonly { region: string; name: string }[] = [
  { region: 'Britain', name: 'Britain' },
  { region: 'Minoc', name: 'Minoc' },
  { region: 'Magincia', name: 'New Magincia' },
  { region: 'Trinsic', name: 'Trinsic' },
  { region: 'Jhelom', name: 'Jhelom' },
  { region: 'Moonglow', name: 'Moonglow' },
  { region: 'Skara Brae', name: 'Skara Brae' },
  { region: 'Yew', name: 'Yew' },
];
/** The lost and found boxes, in each virtue town's bank, on Felucca and Trammel alike. */
const BOXES: readonly Required<Omit<Spot, 'map'>>[] = [
  { x: 1809, y: 2825, z: 0 }, // Trinsic
  { x: 1323, y: 3768, z: 0 }, // Jhelom
  { x: 3784, y: 2247, z: 20 }, // New Magincia
  { x: 591, y: 2144, z: 0 }, // Skara Brae
  { x: 1648, y: 1603, z: 20 }, // Britain
  { x: 2509, y: 544, z: 0 }, // Minoc
  { x: 4463, y: 1156, z: 0 }, // Moonglow
  { x: 650, y: 824, z: 0 }, // Yew
];
const FELUCCA = 0,
  TRAMMEL = 1;
const BOX_KIND = 'lost and found box';
/** Hours a lost item may be handed in once picked up. */
const HOURS = 3;
/** The most made at one look over the country, and how many spots are tried for each. */
const BATCH = 200,
  TRIES = 30;
/**
 * What has gone is counted every five seconds, and made again one at a time before the
 * next count, two hundred a minute at most. A spot anywhere in the country is mostly on a part of the
 * map not in memory, read from the disk as it is tried: seventeen made in one go held the server
 * for a whole tick.
 */
const SPREAD_SECONDS = 5,
  SPREAD = Math.ceil(BATCH / (60 / SPREAD_SECONDS)),
  ONE_SECONDS = 0.2;
/** Points: in a box, in the owner's own town's box, to the owner. */
const POINTS = { box: 30, home: 60, owner: 120 } as const;
/** A merchant's discount by the path of Honesty: none, Seeker, Follower, Knight. */
const DISCOUNT = [0, 0.1, 0.2, 0.3] as const;

/** What a lost item knows of itself. */
interface Lost {
  /** The town it is from, by region, once chosen. */
  town?: string;
  owner?: number;
  ownerName?: string;
  /** When it was first picked up (ms), from which it has three hours. */
  picked?: number;
}

export interface HonestyStatus {
  /** Whether lost items are made, and how many are kept lying. */
  enabled: boolean;
  target: number;
  /** Lost items lying in the country, and those picked up and still to be handed in. */
  lying: number;
  carried: number;
  byFacet: { felucca: number; trammel: number };
  /** Lost and found boxes standing, of the sixteen. */
  boxes: number;
  /** Lost items handed in since the count began: to boxes, in owners' towns, to owners. */
  returned: { box: number; home: number; owner: number };
  /** Lost items that ran out of time in someone's hands. */
  expired: number;
}

export interface Honesty {
  status(): HonestyStatus;
  /** Whether a thing is a lost item still to be handed in. */
  isLost(thing: Thing): boolean;
  tooltip(thing: Thing): TooltipLine[];
  /** Forensic Evaluation on a thing: true if it was a lost item, and it has been told what was found. */
  forensics(by: Being, thing: Thing, points: number): boolean;
  /** A lost and found box given something: true if it was a lost item, taken. */
  turnIn(box: Thing, given: Thing, by: Being): boolean;
  /** What a whole purchase is cheaper by for someone, in gold. */
  discount(buyer: Being, total: number): number;
  /** Staff: puts up whichever boxes are not standing; how many. */
  placeBoxes(): number;
  /** Staff: takes every box away; how many. */
  removeBoxes(): number;
  /** Staff: makes lost items up to the setting's number (a batch at most); how many. */
  generate(): number;
  /** Staff: a lost item at a spot, whatever lies there. */
  spawnAt(spot: Required<Spot>): Thing | undefined;
  /** Staff: takes away every lost item lying in the country; how many. */
  clear(): number;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const townNamed = (region: string | undefined): string =>
  TOWNS.find((one) => one.region === region)?.name ?? 'an unknown place';

export default system(
  'honesty',
  ({ engine, shard, store, settings, provide, use, every, after, command, onHandle, onGive }) => {
    const mine = settings({
      lostItems: {
        label: 'Lost items in the country',
        help: 'How many lost items are kept lying about Felucca and Trammel for Honesty, as High Seas had (a thousand). 0 makes none.',
        type: 'number',
        default: 1000,
        min: 0,
        max: 5000,
      },
      trammel: {
        label: 'Lost items on Trammel too',
        help: 'Half of them on Trammel, as the game had; off, all on Felucca (as a shard of Felucca alone has them).',
        type: 'boolean',
        default: true,
      },
    });

    const hs = (): boolean => engine.era.atLeast('hs');
    const virtues = (): Virtues | undefined => use<Virtues>('virtues');
    const lostOf = (thing: Thing): Lost | undefined => {
      const lost = thing.data['honesty'];
      return lost && typeof lost === 'object' ? (lost as Lost) : undefined;
    };
    const isLost = (thing: Thing): boolean => thing.exists && lostOf(thing) !== undefined;
    const serials = (): number[] => store.get<number[]>('items') ?? [];
    const boxSerials = (): number[] => store.get<number[]>('boxes') ?? [];
    const counts = (): HonestyStatus['returned'] & { expired: number } => ({
      box: 0,
      home: 0,
      owner: 0,
      expired: 0,
      ...(store.get<Partial<HonestyStatus['returned'] & { expired: number }>>('counts') ?? {}),
    });
    const count = (what: 'box' | 'home' | 'owner' | 'expired'): void => {
      const now = counts();
      now[what] += 1;
      store.set('counts', now);
    };
    const lying = (thing: Thing): boolean =>
      thing.spot !== undefined && thing.holder === undefined && thing.container === undefined;
    const facetOpen = (map: number): boolean =>
      engine.maps().some((one) => one.id === map && one.open);

    // ---- where a lost item may lie ---------------------------------------------------

    /** Open country: passable ground that is not water or road, out of towns, dungeons, champions' spawns and houses, and five tiles from any house. */
    function fit(map: number, x: number, y: number): Required<Spot> | undefined {
      // A town or a dungeon first: that is known without reading the map.
      const place = engine.placeAt({ map, x, y });
      if (place && (place.kind === 'town' || place.kind === 'dungeon')) return undefined;
      const ground = engine.groundAt({ map, x, y });
      if (!ground) return undefined;
      const land = engine.landInfo(ground.land);
      if (land.impassable || isRoad(ground.land) || /water|lava|void/i.test(land.name))
        return undefined;
      const z = engine.standableZ({ map, x, y });
      if (z === undefined) return undefined;
      const spot = { map, x, y, z };
      if (use<{ within(spot: Spot): boolean }>('champion-spawns')?.within(spot)) return undefined;
      for (let dx = -5; dx <= 5; dx++)
        for (let dy = -5; dy <= 5; dy++)
          if (engine.houseAt({ map, x: x + dx, y: y + dy, z })) return undefined;
      return spot;
    }

    function randomSpot(map: number): Required<Spot> | undefined {
      const size = engine.mapSize(map);
      // Felucca and Trammel are 5,120 by 4,096 to this (the lost lands beyond are dungeons and caves).
      const width = Math.min(size.width, 5120),
        height = Math.min(size.height, 4096);
      for (let i = 0; i < TRIES; i++) {
        const spot = fit(map, random(width), random(height));
        if (spot) return spot;
      }
      return undefined;
    }

    // ---- the lost items ----------------------------------------------------------------

    /** Makes a lost item at a spot: a weapon, armour, hat or shield of the random item generator's magic. */
    function spawnAt(spot: Required<Spot>): Thing | undefined {
      const arms = lootArms(engine, spot.map, false);
      const pool = [...arms.weapon, ...arms.ranged, ...arms.armour, ...arms.hat, ...arms.shield];
      if (pool.length === 0) return undefined;
      const thing = shard.create(pool[random(pool.length)]!, spot);
      if (!thing) return undefined;
      thing.place(spot);
      const loot = use<{
        generate(thing: Thing, options: { budget: number; luck?: number; exact?: boolean }): void;
      }>('loot-revamp');
      loot?.generate(thing, { budget: between(100, 1000), luck: 0, exact: true });
      thing.set('honesty', {} satisfies Lost);
      store.set('items', [...serials(), thing.serial]);
      return thing;
    }

    /** How many lost items the country is short of. */
    function missing(): number {
      const standing = serials().filter((serial) => {
        const thing = shard.thing(serial);
        return thing !== undefined && isLost(thing) && lying(thing);
      }).length;
      return Math.max(0, mine.lostItems - standing);
    }

    /** Makes one somewhere in the country, if a spot is found for it. */
    function makeOne(): boolean {
      const facets = [FELUCCA, ...(mine.trammel ? [TRAMMEL] : [])].filter(facetOpen);
      if (facets.length === 0) return false;
      const spot = randomSpot(facets[random(facets.length)]!);
      return spot !== undefined && spawnAt(spot) !== undefined;
    }

    function generate(): number {
      if (!hs()) return 0;
      let made = 0;
      for (let wanted = Math.min(BATCH, missing()); wanted > 0; wanted--) if (makeOne()) made++;
      if (made > 0) shard.emit('generated', { made });
      return made;
    }

    function clear(): number {
      let taken = 0;
      const kept: number[] = [];
      for (const serial of serials()) {
        const thing = shard.thing(serial);
        if (!thing || !isLost(thing)) continue;
        if (lying(thing)) {
          thing.remove();
          taken++;
        } else kept.push(serial);
      }
      store.set('items', kept);
      return taken;
    }

    /** Chooses where a lost item is from, and whose it is: a shopkeeper standing in that town on this facet. */
    /**
     * The shopkeepers standing in each town, by facet and town, as last looked for: once in
     * five minutes at most, all at one look, where it was every creature in the world at each
     * lost item picked up. Those kept are checked still to be there as they are asked for.
     */
    let keepersKept: { at: number; byTown: Map<string, number[]> } | undefined;
    const KEEPERS_SECONDS = 300;
    const isKeeper = (one: Being | undefined, map: number): one is Being =>
      one !== undefined && !one.isPlayer && !one.dead && one.shop !== undefined && one.map === map;
    function keepersIn(town: string, map: number): Being[] {
      const now = engine.now();
      const key = `${map}:${town}`;
      const kept = keepersKept && now - keepersKept.at < KEEPERS_SECONDS ? keepersKept : undefined;
      const still = (kept?.byTown.get(key) ?? [])
        .map((serial) => shard.being(serial))
        .filter((one): one is Being => isKeeper(one, map));
      if (kept && still.length > 0) return still;
      const byTown = new Map<string, number[]>();
      for (const one of shard.everyone()) {
        if (one.isPlayer || one.dead || one.shop === undefined) continue;
        const place = engine.placeAt({ map: one.map, x: one.x, y: one.y, z: one.z })?.name;
        if (place === undefined) continue;
        const at = `${one.map}:${place}`;
        byTown.set(at, [...(byTown.get(at) ?? []), one.serial]);
      }
      keepersKept = { at: now, byTown };
      return (byTown.get(key) ?? [])
        .map((serial) => shard.being(serial))
        .filter((one): one is Being => isKeeper(one, map));
    }

    function assignOwner(thing: Thing, map: number): Lost {
      const lost = { ...(lostOf(thing) ?? {}) };
      if (lost.town === undefined) lost.town = TOWNS[random(TOWNS.length)]!.region;
      if (lost.owner === undefined) {
        const keepers = keepersIn(lost.town, map);
        const owner = keepers[random(keepers.length)];
        if (owner) {
          lost.owner = owner.serial;
          lost.ownerName = owner.name;
        }
      }
      thing.set('honesty', lost);
      return lost;
    }

    const mapOf = (thing: Thing, by?: Being): number =>
      thing.holder?.map ?? thing.map ?? by?.map ?? 0;

    // Picked up: three hours begin, and it is somebody's.
    onHandle((by, thing, how) => {
      if (how !== 'lift' || !by.isPlayer || !isLost(thing)) return;
      const lost = lostOf(thing)!;
      if (lost.picked !== undefined) return;
      const now = assignOwner(thing, by.map);
      thing.set('honesty', { ...now, picked: Date.now() });
      thing.set('honestyMinutes', HOURS * 60);
      by.tellCliloc(1151536); // You have three hours to turn this item in for Honesty credit, otherwise it will cease to be a quest item.
    });

    /** Its time up: no longer a lost item, and the one holding it keeps it. */
    function expire(thing: Thing): void {
      thing.set('honesty', undefined);
      thing.set('honestyMinutes', undefined);
      count('expired');
      const holder = thing.holder;
      if (holder?.isPlayer) holder.tellCliloc(1151519); // You claim the item as your own.  Finders keepers, losers weepers!
    }

    every(5, () => {
      const kept: number[] = [];
      let changed = false;
      for (const serial of serials()) {
        const thing = shard.thing(serial);
        const lost = thing && isLost(thing) ? lostOf(thing) : undefined;
        if (!thing || !lost) {
          changed = true;
          continue;
        }
        if (lost.picked !== undefined) {
          const left = Math.trunc((lost.picked + HOURS * 3_600_000 - Date.now()) / 60_000);
          if (left < 0) {
            expire(thing);
            changed = true;
            continue;
          }
          // The minutes left change its tooltip.
          if (thing.data['honestyMinutes'] !== left) thing.set('honestyMinutes', left);
        }
        kept.push(serial);
      }
      if (changed) store.set('items', kept);
    });

    // The country looked over, and what has gone made again; the boxes kept standing. Only
    // where Felucca is the size of its country (not a little map made for a trial).
    const country = (): boolean => {
      if (!hs() || mine.lostItems <= 0) return false;
      const size = engine.mapSize(FELUCCA);
      return size.width >= 5120 && size.height >= 4096;
    };
    const tend = (): void => {
      if (country()) placeBoxes();
    };
    every(60, tend);
    after(1, tend);
    // Whether the last count's are still being made, and how many of them have been.
    let making = false,
      made = 0;
    /** Makes the next of a count's, the rest after it one at a time, and with the last tells of them all. */
    function makeNext(owed: number): void {
      // Asked again at each: staff may have laid some meanwhile, or the setting be another.
      const short = country() && missing() > 0;
      making = short && owed > 1;
      // Before this one is made, so that one that fails does not end the rest.
      if (making) after(ONE_SECONDS, () => makeNext(owed - 1), { canWait: true });
      try {
        if (short && makeOne()) made++;
      } finally {
        if (!making && made > 0) {
          const all = made;
          made = 0;
          shard.emit('generated', { made: all });
        }
      }
    }
    every(SPREAD_SECONDS, () => {
      if (!making) makeNext(SPREAD);
    });

    function tooltip(thing: Thing): TooltipLine[] {
      if (!hs() || !isLost(thing)) return [];
      const minutes = thing.data['honestyMinutes'];
      return [
        ...(lostOf(thing)?.picked !== undefined && typeof minutes === 'number'
          ? [{ cliloc: 1151914, args: String(minutes) }] // Minutes remaining for credit: ~1_val~
          : []),
        { cliloc: 1151520 }, // lost item (Return to gain Honesty)
      ];
    }

    // ---- Forensic Evaluation -------------------------------------------------------------

    function forensics(by: Being, thing: Thing, points: number): boolean {
      if (!hs() || !isLost(thing)) return false;
      if (points < 41) {
        by.tellCliloc(501003); // You notice nothing unusual.
        return true;
      }
      const lost = assignOwner(thing, mapOf(thing, by));
      if (!by.checkSkill('Forensic Evaluation', (points - 41) / 59)) {
        by.tellCliloc(501001); // You cannot determine anything useful.
        return true;
      }
      const town = townNamed(lost.town);
      if (points >= 61 && lost.ownerName)
        by.tellCliloc(1151521, undefined, { args: `${lost.ownerName}\t${town}` }); // This item belongs to ~1_val~ who lives in ~2_val~.
      else by.tellCliloc(1151522, undefined, { args: town }); // You find seeds from a familiar plant stuck to the item which suggests that this item is from ~1_val~.
      return true;
    }

    // ---- handing it in ---------------------------------------------------------------------

    /** Honesty earned, and told: a path gained, or the highest path reached already. */
    function earn(who: Being, points: number): 'none' | 'gained' | 'path' {
      const v = virtues();
      if (!v) return 'none';
      if (v.level(who, 'honesty') === 3) {
        who.tellCliloc(1153771); // You have achieved the highest path in Honesty and can no longer gain any further.
        return 'none';
      }
      const before = v.level(who, 'honesty');
      v.award(who, 'honesty', points);
      if (v.level(who, 'honesty') === before) return 'gained';
      who.tell('You have gained a path in Honesty!');
      return 'path';
    }

    function turnIn(box: Thing, given: Thing, by: Being): boolean {
      if (!hs() || !isLost(given)) {
        by.tellCliloc(1151530, box); // This is not a lost item.
        return false;
      }
      const lost = lostOf(given)!;
      const at = box.spot;
      const town =
        at && box.map !== undefined ? engine.placeAt({ ...at, map: box.map })?.name : undefined;
      const home = lost.town !== undefined && town === lost.town;
      const points = home ? POINTS.home : POINTS.box;
      by.tellCliloc(1151523, box); // You place the item in the lost and found.  You have gained some Honesty!
      const path = earn(by, points) === 'path';
      given.set('honesty', undefined);
      count(home ? 'home' : 'box');
      shard.emit('returned', {
        ...engine.describe(by),
        to: home ? 'home' : 'box',
        town: townNamed(town),
        points,
        path,
      });
      return true;
    }

    onGive((giver, receiver, thing) => {
      if (!hs() || receiver.isPlayer || !giver.isPlayer || !isLost(thing)) return undefined;
      if (giver.distanceTo(receiver) > 2) return undefined;
      const lost = lostOf(thing)!;
      if (lost.owner !== receiver.serial) {
        if (receiver.shop !== undefined) giver.tellCliloc(1151515, receiver); // No thank you, that isn't mine.
        return undefined;
      }
      giver.tellCliloc(1151516, receiver); // Oh, thank you! I am so glad to get this back!  I will tell everyone of your honesty.
      // A Knight already at the highest path is told only that, not that they gained.
      const earned = earn(giver, POINTS.owner);
      if (earned === 'gained') giver.tell('You have gained in Honesty.');
      const path = earned === 'path';
      thing.set('honesty', undefined);
      count('owner');
      shard.emit('returned', {
        ...engine.describe(giver),
        to: 'owner',
        town: townNamed(lost.town),
        owner: receiver.name,
        points: POINTS.owner,
        path,
      });
      return true;
    });

    // ---- the boxes ---------------------------------------------------------------------------

    function placeBoxes(): number {
      if (!hs()) return 0;
      const standing = boxSerials().filter((serial) => shard.thing(serial)?.exists);
      let made = 0;
      for (const map of [FELUCCA, TRAMMEL]) {
        if (!facetOpen(map)) continue;
        for (const at of BOXES) {
          const spot = { map, ...at };
          if (
            standing.some((serial) => {
              const box = shard.thing(serial);
              return box?.map === map && box.spot?.x === at.x && box.spot.y === at.y;
            })
          )
            continue;
          const box = shard.create(BOX_KIND, spot);
          if (!box) continue;
          box.place(spot);
          box.setFixed(true);
          standing.push(box.serial);
          made++;
        }
      }
      store.set('boxes', standing);
      return made;
    }

    function removeBoxes(): number {
      let taken = 0;
      for (const serial of boxSerials()) {
        const box = shard.thing(serial);
        if (box?.exists) {
          box.remove();
          taken++;
        }
      }
      store.delete('boxes');
      return taken;
    }

    // ---- the discount ------------------------------------------------------------------------

    function discount(buyer: Being, total: number): number {
      if (!hs() || !buyer.isPlayer || total <= 0) return 0;
      const level = virtues()?.level(buyer, 'honesty') ?? 0;
      return Math.trunc(total * DISCOUNT[level]);
    }

    // ---- for staff -----------------------------------------------------------------------------

    function status(): HonestyStatus {
      let lyingCount = 0,
        carried = 0,
        felucca = 0,
        trammel = 0;
      for (const serial of serials()) {
        const thing = shard.thing(serial);
        if (!thing || !isLost(thing)) continue;
        if (lying(thing)) {
          lyingCount++;
          if (thing.map === FELUCCA) felucca++;
          else if (thing.map === TRAMMEL) trammel++;
        } else carried++;
      }
      const { expired, ...returned } = counts();
      return {
        enabled: hs() && mine.lostItems > 0,
        target: mine.lostItems,
        lying: lyingCount,
        carried,
        byFacet: { felucca, trammel },
        boxes: boxSerials().filter((serial) => shard.thing(serial)?.exists).length,
        returned,
        expired,
      };
    }

    command('honesty', {
      access: 'gm',
      usage: 'honesty [boxes | unboxes | generate | spawn | clear]',
      help: "says how Honesty's lost items stand; with boxes puts up the lost and found boxes, unboxes takes them away, generate makes lost items now, spawn makes one at your feet, clear takes away those lying about",
      run(by, args) {
        if (!hs()) return by.tell("Honesty's lost items are from High Seas on.");
        switch (args[0]) {
          case 'boxes':
            return by.tell(`Put up ${placeBoxes()} lost and found boxes.`);
          case 'unboxes':
            return by.tell(`Took away ${removeBoxes()} lost and found boxes.`);
          case 'generate':
            return by.tell(`Made ${generate()} lost items.`);
          case 'spawn': {
            const made = spawnAt({ map: by.map, x: by.x, y: by.y, z: by.z });
            return by.tell(made ? 'A lost item lies at your feet.' : 'Nothing could be made here.');
          }
          case 'clear':
            return by.tell(`Took away ${clear()} lost items.`);
        }
        const s = status();
        by.tell(
          `Honesty: ${s.lying} lost items lying (${s.byFacet.felucca} on Felucca, ${s.byFacet.trammel} on Trammel) of ${s.target}, ${s.carried} carried; ${s.boxes} lost and found boxes; handed in ${s.returned.box + s.returned.home} to boxes (${s.returned.home} in their owners' towns) and ${s.returned.owner} to owners; ${s.expired} ran out of time.`,
        );
      },
    });

    provide('honesty', {
      status,
      isLost,
      tooltip,
      forensics,
      turnIn,
      discount,
      placeBoxes,
      removeBoxes,
      generate,
      spawnAt,
      clear,
    } satisfies Honesty);
  },
  {
    since: 'hs',
    about:
      "Honesty from High Seas on (Publish 72): lost items about Felucca and Trammel, handed to the virtue towns' lost and found boxes or their owners, Forensic Evaluation of them, and the merchants' discount.",
  },
);
