import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  button,
  classicConfirm,
  entry,
  grid,
  previews,
  reader,
  row,
  text,
  window,
  windowKind,
  type Laid,
  type Sheet,
} from '../../_ui/index.ts';
import type { CityLoyalty } from './index.ts';
import { CITIES, CITY_KEYS, cityOf, type CityKey } from './_data.ts';
import type { KrampusEncounter } from '../krampus/index.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';

/**
 * City Trades and the trade orders, from High Seas on: what each loyalty
 * city's Minister of Trade asks of its people (index.ts places him at
 * the docks, with his crate and hitching post beside him).
 *
 * Donations (Publish 77, 13 July 2012). Into the crate go the city's
 * needs, a stack or a bag at once (a bag's window asks how many of each it
 * holds to give): boards and ingots, hides and cut leather, raw rib cuts,
 * bread, raw fish steaks, ten points of love each; crabs, lobsters and
 * potions, fifteen; bows and crossbows, twenty (1152926; 1152927 for what it
 * does not want; 1152928 used). The hitching post takes one's own tamed
 * dog, cat, cow, goat, horse, sheep, pig or chicken, ten (1152936, 1152929,
 * 1152930). Double-clicked, the minister lists what he wants (1152962,
 * 1152963). All donations are final.
 *
 * Trade orders (the Traders quest, Publish 86, 25 September 2014, as
 * Publishes 87 and 88 left it). From his menu (Get Trade Order, 1114453) a
 * minister offers a crate of goods for another loyalty city, chosen at
 * random (1114454, 1114455, 1151721): up to five kinds ("Up to five items in
 * varying quantities"), one more possible for each 25 orders delivered, of
 * what the shopkeepers of his own city sell for under 5,000 (not drink nor
 * animals), no two of one name (Publish 87), five, ten, fifteen or twenty of
 * each; one order at a time (1151722). The crate (1151737 its city,
 * NO-TRADE, its contents' counts, 24 hours to deliver, 1153090) holds a
 * thousand stones (Publish 88; 550 from Publish 87) at a quarter of their
 * weight, takes only what it asks for and no more of it (1151725, 1151726),
 * and what is in it no shopkeeper buys (Publish 87). From its menu one fills
 * it from the pack (1154908: not what stacks, is insured or blessed, which
 * go in by hand) or gives it up, the goods going back to the pack (1151727,
 * 1151728). It stays in its carrier's pack (1076254), and is not traded
 * (1076256). Its carrier may not "magically teleport except for using public
 * moongates": no recall, gate or sacred journey (1151733), no Gate Travel's
 * moongate (1151733), no teleporter (the dungeons' stairs, the ferries, the
 * towns' teleport tiles, the Solen holes) and no house teleporter (1151733);
 * carried off by a public moongate the order has gone no distance, and
 * turning it in then gives nothing (no gold to the treasury, no love or
 * hate, no reward), though it is taken and counted, and its karma (a
 * minister's hundred, Slim's hundred taken) comes as ever. Outside a guarded town, five minutes after the last, an
 * ambush may come (a quarter of the time the first time, a twentieth after;
 * 1155479, 1049330): three to five trolls, ettins, giant spiders and
 * brigands, or at sea serpents, deep sea serpents, krakens and water
 * elementals, each an "Ambusher" (1155480), gone ten minutes after it was
 * last attacked; each killed by the carrier adds 500 gold to the order, up
 * to 25,000. Turned in to the minister of the city named (Turn in a trade
 * order, 1151729; 1151730, 1151731, 1151738, 1151732): to the treasury of
 * the city it came from, three times the goods' price, ten for every tile of
 * the way and the ambushes', and at least 10,000 (1154761); 150 love from
 * both cities; 100 karma, none while karma is locked (Publish 88); a reward
 * in the pack (1073621): resources (40 or more ingots, leather or boards of
 * any colour, or a tenth as many imbuing ingredients) or a scroll of
 * transcendence of up to a point, and one time in a hundred one of the nine
 * city books of Adamu Edom or a shop sign. The scroll comes up in the draw
 * as the resources do. The first order a player takes brings them a mysterious note
 * (1151734, 1151735) that tells of Slim the Fence, in the taverns of Ocllo,
 * Nujel'm and Serpent's Hold on Felucca: he takes any filled order
 * (1151736), for 25 hate from both cities and 100 karma lost, and gives a
 * skeleton key, a magic item or a scroll of transcendence, and one time in
 * twenty an expired casino voucher, forged artwork, his little black book or
 * his shadow veil. Titles, of the title window: Trader (an order delivered),
 * Exporter (25), Broker (50), Tycoon (100), Magnate (150), and Smuggler (50
 * to Slim). Each order delivered is counted on the stone of the city it came
 * from.
 *
 * From Endless Journey, while the Krampus encounter runs (game/features/krampus/index.ts,
 * Publish 103), a crate is a gift box, the ambushers are its icy waves and
 * then Krampus, none come while he comes or stands, and no order is given
 * then (1158790); each order delivered counts towards him.
 *
 * Kept: each player's trading with their character (`cityTrades`), the
 * order with its crate. Told: city-trades.order (taken, delivered, fenced,
 * cancelled, expired) and city-trades.donated.
 *
 * From Endless Journey's Publish 107 (3 December 2019) "Endless Journey
 * accounts can no longer participate in Trade Quests"
 * (game/social/endless-accounts.ts): a minister offers an Endless Journey account no
 * order (1158189). Donations are anyone's.
 *
 * Offered as "city-trades".
 */

const DAY = 86_400_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const CRATE_GRAPHICS = [0x0e3c, 0x0e3d, 0x0e3e, 0x0e3f];
const RANGE = 5;
const LAND_AMBUSHERS = ['troll', 'ettin', 'giantspider', 'brigand'];
const SEA_AMBUSHERS = ['seaserpent', 'deepseaserpent', 'kraken', 'waterelemental'];
const TITLES = [
  [1, 1151739], // Trader
  [25, 1151741], // Exporter
  [50, 1151743], // Broker
  [100, 1151745], // Tycoon
  [150, 1155481], // Magnate
] as const;
const SMUGGLER = 1151747;

/** Slim's three taverns on Felucca. */
export const SLIM_SPOTS = [
  { town: 'Ocllo', x: 3674, y: 2648, z: 0 },
  { town: "Nujel'm", x: 3765, y: 1219, z: 0 },
  { town: "Serpent's Hold", x: 3017, y: 3452, z: 15 },
] as const;

/** What the crate takes, each kind by what it is and the love it is worth. */
export const DONATIONS: readonly { label: string; graphics: readonly number[]; love: number }[] = [
  {
    label: 'boards',
    graphics: [
      0x1bd7, 0x1bd8, 0x1bd9, 0x1bda, 0x1bdb, 0x1bdc, 0x1bdd, 0x1bde, 0x1bdf, 0x1be0, 0x1be1,
      0x1be2,
    ],
    love: 10,
  },
  {
    label: 'ingots',
    graphics: [
      0x1be3, 0x1be4, 0x1be5, 0x1be6, 0x1be7, 0x1be8, 0x1be9, 0x1bea, 0x1beb, 0x1bec, 0x1bed,
      0x1bee, 0x1bef, 0x1bf0, 0x1bf1, 0x1bf2, 0x1bf3, 0x1bf4,
    ],
    love: 10,
  },
  { label: 'hides', graphics: [0x1078, 0x1079], love: 10 },
  { label: 'cut leather', graphics: [0x1081, 0x1082], love: 10 },
  { label: 'raw rib cuts', graphics: [0x09f1], love: 10 },
  { label: 'bread', graphics: [0x103b, 0x103c], love: 10 },
  { label: 'raw fish steaks', graphics: [0x097a], love: 10 },
  {
    label: 'crabs and lobsters',
    graphics: [
      0x44d1, 0x44d2, 0x44d3, 0x44d4, 0x44d5, 0x44d6, 0x44d7, 0x44d8, 0x44d9, 0x44da, 0x44db,
      0x44dc, 0x4306, 0x4307,
    ],
    love: 15,
  },
  {
    label: 'potions',
    graphics: [0x0f06, 0x0f07, 0x0f08, 0x0f09, 0x0f0a, 0x0f0b, 0x0f0c, 0x0f0d, 0x0f0e],
    love: 15,
  },
  { label: 'bows', graphics: [0x13b1, 0x13b2], love: 20 },
  { label: 'crossbows', graphics: [0x0f4f, 0x0f50], love: 20 },
];
/** And the hitching post, its animals. */
export const ANIMALS = ['dog', 'cat', 'cow', 'goat', 'horse', 'sheep', 'pig', 'chicken'];

interface Detail {
  label: string;
  graphic: number;
  kind?: string;
  hue?: number;
  amount: number;
  worth: number;
}
interface Order {
  origin: CityKey;
  destination: CityKey;
  distance: number;
  kills: number;
  lastAmbush?: number;
  expires: number;
  details: Detail[];
  /** Carried through a public moongate: it has gone no distance, and gives nothing when turned in. */
  forfeit?: boolean;
}
interface Trading {
  completed?: number;
  slim?: number;
  canceled?: number;
  distance?: number;
  /** The order now being carried: its crate. */
  crate?: number;
  noted?: boolean;
}

const bare = (kind: string | undefined): string => (kind ?? '').toLowerCase().replace(/\s+/g, '');
const thousands = (n: number): string => Math.floor(n).toLocaleString('en-US');
const pickOne = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const between = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

// ---- the windows --------------------------------------------------------------------------------------

/** The notes read: the minister's, Slim's. */
const NOTE_WINDOW = windowKind(0x6c10, import.meta.url, "the Minister of Trade's and Slim's notes");
/** A trade order offered, cancelled; a bag's donations. */
const TRADE_WINDOW = windowKind(0x6c11, import.meta.url, 'a trade order');
const BOOK_WINDOW = windowKind(0x6c12, import.meta.url, 'a city book of Adamu Edom');

/** The Minister of Trade, double-clicked: what he wants of the city's people. */
export const ministerNote = (): Sheet<never> =>
  reader({
    kind: NOTE_WINDOW,
    width: 500,
    height: 400,
    at: [40, 40],
    frame: 9380,
    title: { x: 30, y: 50, cliloc: 1152962, width: 400, height: 16, color: 0x4800 }, // City Trade Minister
    body: { x: 30, y: 80, cliloc: 1152963, width: 440, height: 300, color: 0x001f },
  });

/** An Offer For a Trade Order (Get Trade Order): I Accept!, or Cancel. */
export const tradeOffer = (): Sheet<boolean> =>
  classicConfirm({
    kind: TRADE_WINDOW,
    width: 370,
    height: 420,
    at: [100, 100],
    frame: 9300,
    parts: [
      { x: 10, y: 30, cliloc: 1114454, width: 350, height: 18, color: 0x3442 }, // An Offer For a trade Order
      { x: 10, y: 61, cliloc: 1114455, width: 350, height: 162, color: 0x10 },
      { x: 10, y: 225, cliloc: 1151721, width: 350, height: 90, color: 0x3442 },
      { x: 10, y: 390, agree: true, art: [4005, 4007] },
      { x: 50, y: 390, cliloc: 1049011, width: 100, height: 20, color: 0x10 }, // I Accept!
      { x: 330, y: 390, agree: false, art: [4017, 4019] },
      { x: 220, y: 390, cliloc: 1006045, width: 100, height: 20, color: 0x4000 }, // Cancel
    ],
  });

/** A trade order given up, from its crate's menu: asked first. */
export const cancelOrderConfirm = (): Sheet<boolean> =>
  classicConfirm({
    kind: TRADE_WINDOW,
    width: 291,
    height: 93,
    at: [100, 100],
    frame: 0x13be,
    parts: [
      { x: 9, y: 9, cliloc: 1151728, width: 272, height: 60, color: 0x7fff }, // Are you sure you wish to cancel this trade order?...
      { x: 160, y: 67, agree: true, art: [0xfb7, 0xfb8] },
      { x: 195, y: 69, cliloc: 1006044, width: 120, height: 20, color: 0x7fff }, // OKAY
      { x: 5, y: 67, agree: false, art: [0xfb1, 0xfb2] },
      { x: 40, y: 69, cliloc: 1060051, width: 100, height: 20, color: 0x7fff }, // CANCEL
    ],
  });

/** The mysterious note of a first trade order: Slim the Fence, and where he is found. */
export const slimNote = (): Sheet<never> =>
  reader({
    kind: NOTE_WINDOW,
    width: 404,
    height: 325,
    at: [100, 100],
    frame: 9380,
    body: {
      x: 37,
      y: 50,
      cliloc: 1151735,
      width: 340,
      height: 225,
      color: 0xc63,
      scroll: true,
    },
  });

/** One of Adamu Edom's city books, read: its words in the client's, on the book's picture. */
export const cityBook = (content: number): Sheet<never> =>
  reader({
    kind: BOOK_WINDOW,
    width: 500,
    height: 700,
    at: [150, 150],
    frame: 0,
    picture: { picture: 30236, x: 0, y: 0 },
    body: { x: 110, y: 30, cliloc: content, width: 350, height: 630 },
  });

/** A bag dropped into the minister's crate: what of each kind the city takes it holds. */
export interface DonateView {
  groups: readonly { label: string; count: number }[];
}

/** How many of each kind in a bag to give, each in a box by its name (`n0`, `n1`...): Donate, or Cancel. */
export function donateWindow(view: DonateView): Laid<'donate' | 'cancel'> {
  return window<'donate' | 'cancel'>(
    { title: 'Donate to the City', width: 340, kind: TRADE_WINDOW, gap: 'm' },
    text('How many of each would you give? All donations are final.', { wrap: true }),
    grid(
      { columns: [{ share: 1 }, 80], gaps: ['m', 's'], width: 'grow' },
      view.groups.flatMap((group, i) => [
        text(`${group.label} (${group.count})`, { crop: true }),
        entry(`n${i}`, { value: String(group.count), limit: 7 }),
      ]),
    ),
    row(
      { justify: 'between', width: 'grow' },
      button('donate', { look: 'okay', label: 'Donate' }),
      button('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );
}

previews(
  'trade minister',
  {
    'his note': () => ministerNote(),
    'a trade order offered': () => tradeOffer(),
  },
  {
    description:
      "A loyalty city's Minister of Trade: what he wants, and a trade order offered from his menu.",
    file: import.meta.url,
  },
);
previews(
  'trade order cancelled',
  { asked: () => cancelOrderConfirm() },
  { description: "A trade order given up, from its crate's menu.", file: import.meta.url },
);
previews(
  'trade readings',
  {
    "Slim's note": () => slimNote(),
    'the book of Britain': () => cityBook(1151754),
  },
  {
    description:
      "The mysterious note of a first trade order, and a city book of Adamu Edom, one of a trade order's rare rewards.",
    file: import.meta.url,
  },
);
previews(
  'city donation',
  {
    'a bag of three kinds': () =>
      donateWindow({
        groups: [
          { label: 'ingots', count: 120 },
          { label: 'boards', count: 45 },
          { label: 'crabs and lobsters', count: 6 },
        ],
      }),
    'every kind': () =>
      donateWindow({
        groups: DONATIONS.map((kind, i) => ({ label: kind.label, count: (i + 1) * 10 })),
      }),
  },
  {
    description:
      "A bag dropped into a Minister of Trade's crate: how many of each it holds to give.",
    file: import.meta.url,
  },
);

export default system(
  'city-trades',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    onLogin,
    onLogout,
    onPlaced,
    onDeath,
    onHurt,
    forbid,
    command,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const loyalty = (): CityLoyalty | undefined => use<CityLoyalty>('city-loyalty');
    const krampus = (): KrampusEncounter | undefined => use<KrampusEncounter>('krampus-encounter');
    const now = (): number => Date.now();

    const tradingOf = (saved: Readonly<Record<string, unknown>>): Trading => {
      const kept = saved['cityTrades'];
      return kept && typeof kept === 'object' ? { ...(kept as Trading) } : {};
    };
    const trading = (who: Being): Trading => tradingOf(who.saved);
    const saveTrading = (who: Being, t: Trading): void => who.save('cityTrades', t);
    const crateOf = (who: Being): Thing | undefined => {
      const serial = trading(who).crate;
      const crate = serial === undefined ? undefined : shard.thing(serial);
      return crate?.exists && crate.kind === 'trade order crate' ? crate : undefined;
    };
    const orderOf = (crate: Thing): Order | undefined => crate.data['order'] as Order | undefined;
    const isMinister = (who: Being): boolean => !who.isPlayer && bare(who.kind) === 'trademinister';
    const isSlim = (who: Being): boolean => !who.isPlayer && bare(who.kind) === 'slimthefence';
    const cityOfMinister = (minister: Being): CityKey | undefined => {
      const at = loyalty()?.cityAt(minister);
      if (at) return at.key;
      let best: CityKey | undefined;
      let far = Infinity;
      for (const c of CITIES) {
        const spot = loyalty()?.ministerSpot(c.key);
        if (!spot || spot.map !== minister.map) continue;
        const d = minister.distanceTo(spot);
        if (d < far) [best, far] = [c.key, d];
      }
      return far <= 20 ? best : undefined;
    };

    // ---- the minister --------------------------------------------------------------------------

    function useMinister(minister: Creature, by: Being): void {
      if (!hs() || by.distanceTo(minister) > 4) return;
      ministerNote().showThen(by, () => undefined);
    }
    function offer(by: Being, minister: Being): void {
      if (use<EndlessAccounts>('endless-accounts')?.refuse(by) === true) return;
      tradeOffer().showThen(by, (answer) => {
        if (answer?.pressed !== true) return;
        if (by.distanceTo(minister) > RANGE) return by.tellCliloc(500295); // You are too far away to do that.
        takeOrder(by, minister);
      });
    }

    /** What the shopkeepers of a city sell that an order may ask for. */
    function waresOf(city: CityKey): Omit<Detail, 'amount'>[] {
      const kinds = new Set(engine.creatureKinds().map(bare));
      const seen = new Set<string>();
      const wares: Omit<Detail, 'amount'>[] = [];
      for (const vendor of engine.creatures()) {
        if (vendor.isPlayer || !vendor.shop || loyalty()?.cityAt(vendor)?.key !== city) continue;
        for (const ware of vendor.shop.sells) {
          if (ware.price >= 5000 || ware.price <= 0) continue;
          if (ware.since && !engine.era.atLeast(ware.since)) continue;
          if (ware.until && engine.era.atLeast(ware.until)) continue;
          const name = typeof ware.item === 'string' ? ware.item : undefined;
          if (name && kinds.has(bare(name))) continue; // an animal
          if (
            name &&
            /\b(ale|wine|liquor|cider|mead|water|milk|beverage|pitcher|jug|mug|goblet)\b/i.test(
              name,
            )
          )
            continue; // drink
          const found = name
            ? engine.named(name)
            : { graphic: ware.item as number, ...(ware.hue ? { hue: ware.hue } : {}) };
          if (!found) continue;
          const key = `${found.kind ?? found.graphic}:${found.hue ?? 0}`;
          if (seen.has(key)) continue;
          seen.add(key);
          wares.push({
            label: name ?? `#${engine.clientNameOf(found.graphic)}`,
            graphic: found.graphic,
            ...(found.kind && found.kind !== name
              ? { kind: found.kind }
              : found.kind
                ? { kind: found.kind }
                : {}),
            ...(found.hue ? { hue: found.hue } : {}),
            worth: ware.price,
          });
        }
      }
      return wares;
    }
    function takeOrder(by: Being, minister: Being): void {
      if (use<EndlessAccounts>('endless-accounts')?.refuse(by) === true) return;
      const origin = cityOfMinister(minister);
      if (!origin || !by.pack) return;
      if (crateOf(by)) return void by.tellCliloc(1151722, minister); // It appears you are already delivering a trade order...
      // From Endless Journey, while Krampus comes or stands no order is given (game/features/krampus/index.ts).
      const halted = krampus()?.halted();
      if (halted)
        return void by.tellCliloc(halted.cliloc, minister, { hue: 1150, args: halted.args });
      const destination = pickOne(CITY_KEYS.filter((one) => one !== origin));
      const there = loyalty()?.ministerSpot(destination);
      const here = loyalty()?.ministerSpot(origin);
      const distance =
        there && here ? Math.floor(Math.hypot(there.x - here.x, there.y - here.y)) : 0;
      const t = trading(by);
      // Up to five kinds, more with more orders delivered (Publish 86), no two of one name (Publish 87).
      const most = Math.min(5, Math.max(1, Math.floor((t.completed ?? 0) / 25) + 1));
      const wares = waresOf(origin);
      if (wares.length === 0) return void by.tell('There are no trades available at this time.');
      const left = wares.filter((w, i) => wares.findIndex((x) => x.label === w.label) === i);
      const count = Math.min(between(1, most), left.length);
      const details: Detail[] = [];
      while (details.length < count) {
        const [ware] = left.splice(Math.floor(Math.random() * left.length), 1);
        details.push({ ...ware!, amount: pickOne([5, 10, 15, 20]) });
      }
      const crate = by.pack.add('trade order crate', 1, { apart: true });
      if (!crate) return void by.tellCliloc(1114456); // Your backpack cannot hold the Trade Order...
      engine.setGraphic(crate, pickOne(CRATE_GRAPHICS));
      // While the Krampus encounter runs, "Trade crates were replaced with gift boxes" (Publish 103).
      const gift = krampus()?.crateLook();
      if (gift) {
        engine.setGraphic(crate, gift.graphic);
        crate.setHue(gift.hue);
        crate.set('nameLine', { cliloc: gift.cliloc });
      }
      const order: Order = {
        origin,
        destination,
        distance,
        kills: 0,
        expires: now() + DAY,
        details,
      };
      crate.set('order', order);
      crate.set('owner', by.serial);
      crate.set('weightReduction', 75);
      // A thousand stones (Publish 88; 550 from Publish 87 until then).
      crate.setHolds(1000);
      const first = !t.noted;
      saveTrading(by, { ...t, crate: crate.serial, noted: true });
      lastSpot.set(by.serial, { map: by.map, x: by.x, y: by.y });
      if (first) {
        by.pack.add('mysterious note', 1);
        by.tellCliloc(1151734, by, { hue: 1150 }); // *A passerby slips a rolled bit of parchment into your hand...*
      }
      shard.emit('order', { ...engine.describe(by), what: 'taken', origin, destination, distance });
    }

    // ---- the crate -------------------------------------------------------------------------------

    const matches = (thing: Thing, d: Detail): boolean =>
      d.kind && thing.kind
        ? thing.kind === d.kind
        : thing.graphic === d.graphic && (d.hue === undefined || thing.hue === d.hue);
    const holding = (crate: Thing, d: Detail): number =>
      crate
        .contents()
        .filter((one) => matches(one, d))
        .reduce((sum, one) => sum + one.amount, 0);
    const fulfilled = (crate: Thing): boolean => {
      const o = orderOf(crate);
      return o !== undefined && o.details.every((d) => holding(crate, d) >= d.amount);
    };
    function crateReceive(crate: Thing, given: Thing, by: Being): boolean {
      const o = orderOf(crate);
      if (!o) return false;
      const d = o.details.find((one) => matches(given, one));
      if (!d) {
        by.tellCliloc(1151725); // This trade order does not require this item.
        return false;
      }
      if (holding(crate, d) + given.amount > d.amount) {
        by.tellCliloc(1151726); // You are trying to add too many of this item to the trade order. Only add the required quantity
        return false;
      }
      return given.putIn(crate);
    }
    function fillFromPack(crate: Thing, by: Being): void {
      const o = orderOf(crate);
      if (!o || !by.pack || !crate.isWithin(by.pack)) return;
      // Not what stacks, is insured or is blessed (Publish 86): those go in by hand.
      const left = (one: Thing): boolean =>
        one.stacks || one.data['insured'] === true || one.data['blessed'] === true;
      for (const d of o.details)
        for (const one of by.pack.contents())
          if (
            !one.isWithin(crate) &&
            one.serial !== crate.serial &&
            !left(one) &&
            matches(one, d)
          ) {
            const room = d.amount - holding(crate, d);
            if (room <= 0) break;
            const part = one.amount > room ? one.split(room) : one;
            if (part) part.putIn(crate);
          }
    }
    function cancel(crate: Thing, owner: Being | undefined, why: 'cancelled' | 'expired'): void {
      const o = orderOf(crate);
      if (owner?.pack) for (const one of crate.contents()) one.putIn(owner.pack);
      if (owner) {
        const t = trading(owner);
        saveTrading(owner, {
          ...t,
          crate: undefined,
          ...(why === 'cancelled' ? { canceled: (t.canceled ?? 0) + 1 } : {}),
        });
        shard.emit('order', {
          ...engine.describe(owner),
          what: why,
          origin: o?.origin,
          destination: o?.destination,
        });
      }
      crate.remove();
    }
    function crateMenu(viewer: Being, crate: Thing) {
      if (!viewer.pack || !crate.isWithin(viewer.pack)) return [];
      return [
        { cliloc: 1154908, range: 3, run: () => fillFromPack(crate, viewer) }, // Fill from pack
        {
          cliloc: 1151727, // cancel trade order
          range: 3,
          run: () =>
            cancelOrderConfirm().showThen(viewer, (answer) => {
              if (
                answer?.pressed === true &&
                crate.exists &&
                viewer.pack &&
                crate.isWithin(viewer.pack)
              )
                cancel(crate, viewer, 'cancelled');
            }),
        },
      ];
    }
    function crateTooltip(crate: Thing): TooltipLine[] {
      const o = orderOf(crate);
      if (!o) return [];
      const lines: TooltipLine[] = [
        { cliloc: 1151737, args: `#${cityOf(o.destination)!.cliloc}` }, // Destination City: ~1_city~
        { cliloc: 1076255 }, // NO-TRADE
        { cliloc: 1072210, args: '75' }, // Weight reduction: ~1_PERCENTAGE~%
        ...o.details.map((d, i) => ({
          cliloc: 1116453 + i,
          args: `${d.label}\t${holding(crate, d)}\t${d.amount}`,
        })), // ~1_val~: ~2_val~/~3_val~
      ];
      if (o.expires > now())
        lines.push({
          cliloc: 1153090,
          args: String(Math.max(1, Math.floor((o.expires - now()) / HOUR))),
        }); // Lifespan: ~1_val~ hours
      return lines;
    }
    // The crate stays in its carrier's pack, and is never traded.
    const anOrder = (thing: Thing): boolean => thing.kind === 'trade order crate';
    forbid('drop', (_by, thing) => (anOrder(thing) ? 'That item cannot be dropped.' : undefined)); // 1076254
    forbid('put', (by, { thing, into }) => {
      if (!anOrder(thing)) return undefined;
      if ('isPlayer' in into) return 'That item cannot be dropped.';
      return by.pack && into.serial === by.pack.serial ? undefined : 'That item cannot be dropped.';
    });
    forbid(
      'trade',
      (_by, { thing }) =>
        thing && (anOrder(thing) || thing.contents().some(anOrder))
          ? 'That item cannot be traded.'
          : undefined, // 1076256
    );
    // No magic travel while carrying one.
    forbid('cast', (caster, spell) =>
      crateOf(caster) && ['recall', 'gate travel', 'sacred journey'].includes(spell.toLowerCase())
        ? 'You cannot do that while carrying a Trade Order.' // 1151733
        : undefined,
    );

    // ---- turning in ------------------------------------------------------------------------------

    async function turnIn(by: Being, to: Being): Promise<void> {
      if (!crateOf(by)) return;
      by.tellCliloc(1151730); // Target the trade order you wish to turn in.
      const picked = await by.pick();
      // The cursor put away, or its holder gone: nothing more is asked.
      if (!picked || by.gone || to.gone) return;
      const crate = picked.thing;
      if (!crate || crate.kind !== 'trade order crate' || crate.data['owner'] !== by.serial) {
        by.tellCliloc(1151731); // That is not a valid trade order. Please try again.
        return turnIn(by, to);
      }
      if (by.map !== to.map || by.distanceTo(to) > RANGE) return by.tellCliloc(500295); // You are too far away to do that.
      if (isSlim(to)) fence(by, to, crate);
      else deliver(by, to, crate);
    }
    function deliver(by: Being, minister: Being, crate: Thing): boolean {
      const o = orderOf(crate);
      const here = cityOfMinister(minister);
      if (!o) return false;
      if (!by.isStaff && here !== o.destination) {
        by.tellCliloc(1151738, minister, { args: `#${cityOf(o.destination)!.nameCliloc}` }); // Begging thy pardon, but those goods are destined for the City of ~1_city~
        return false;
      }
      if (!fulfilled(crate)) {
        by.tellCliloc(1151732, minister); // This trade order has not been fulfilled...
        return false;
      }
      const cities = loyalty();
      // An order carried through a public moongate has gone no distance: it is taken, and counted, and that is all.
      const gold = o.forfeit
        ? 0
        : Math.max(
            10_000,
            o.details.reduce((sum, d) => sum + d.worth * 3, 0) +
              o.distance * 10 +
              Math.min(25_000, o.kills * 500),
          );
      if (gold > 0 && cities) {
        cities.addToTreasury(o.origin, gold, by);
        by.tellCliloc(1154761, undefined, {
          args: `${thousands(gold)}\t${cityOf(o.origin)!.name}`,
        }); // ~1_val~ gold has been deposited into the ~2_NAME~ City treasury for your efforts!
      }
      if (!o.forfeit) {
        cities?.awardLove(by, o.origin, 150);
        cities?.awardLove(by, o.destination, 150);
      }
      cities?.countTrade(o.origin);
      const t = trading(by);
      const completed = (t.completed ?? 0) + 1;
      saveTrading(by, {
        ...t,
        crate: undefined,
        completed,
        distance: (t.distance ?? 0) + (o.forfeit ? 0 : o.distance),
      });
      for (const [at, title] of TITLES) if (completed === at) grantTitle(by, title);
      krampus()?.delivered(by, { forfeit: o.forfeit === true });
      crate.remove();
      if (by.pack && !o.forfeit) {
        reward(by.pack, o);
        by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      }
      use<{ awardKarma(who: Being, offset: number): void }>('fame')?.awardKarma(by, 100);
      shard.emit('order', {
        ...engine.describe(by),
        what: 'delivered',
        origin: o.origin,
        destination: o.destination,
        gold,
        forfeit: o.forfeit === true,
      });
      return true;
    }
    function fence(by: Being, slim: Being, crate: Thing): boolean {
      const o = orderOf(crate);
      if (!o) return false;
      if (!fulfilled(crate)) {
        by.tellCliloc(1151732, slim);
        return false;
      }
      if (!o.forfeit) {
        loyalty()?.awardHate(by, o.origin, 25);
        loyalty()?.awardHate(by, o.destination, 25);
      }
      const t = trading(by);
      const slimCount = (t.slim ?? 0) + 1;
      saveTrading(by, {
        ...t,
        crate: undefined,
        slim: slimCount,
        distance: (t.distance ?? 0) + (o.forfeit ? 0 : o.distance),
      });
      if (slimCount === 50) grantTitle(by, SMUGGLER);
      by.tellCliloc(1151736, slim); // Haha! These goods will fetch me quite a bit o' coin! Thanks fer yer help!...
      crate.remove();
      if (by.pack && !o.forfeit) {
        slimReward(by.pack, o);
        by.tellCliloc(1073621);
      }
      use<{ awardKarma(who: Being, offset: number): void }>('fame')?.awardKarma(by, -100);
      shard.emit('order', {
        ...engine.describe(by),
        what: 'fenced',
        origin: o.origin,
        destination: o.destination,
      });
      return true;
    }
    function grantTitle(who: Being, title: number): void {
      const held = Array.isArray(who.saved['rewardTitles'])
        ? (who.saved['rewardTitles'] as number[])
        : [];
      if (held.includes(title)) return;
      who.save('rewardTitles', [...held, title]);
      who.tellCliloc(1073625, undefined, { args: `#${title}` }); // The title "~1_TITLE~" has been bestowed upon you.
      who.showAfresh();
    }
    function transcendence(into: Thing): void {
      const scroll = into.add('scroll of transcendence', 1, { apart: true });
      const skills = engine.skillNames();
      scroll?.set('skill', skills[Math.floor(Math.random() * skills.length)]!);
      scroll?.set('value', between(1, 10) / 10);
    }
    function reward(into: Thing, o: Order): void {
      if (Math.random() < 0.01) {
        if (Math.random() < 0.5) {
          const book = into.add('loyalty book', 1, { apart: true });
          book?.set('city', pickOne(CITY_KEYS));
        } else into.add('reward sign', 1, { apart: true });
        return;
      }
      if (Math.random() >= 0.5) return transcendence(into);
      const amount = 40 + (o.details.length > 1 ? between(10, o.details.length * 20) : 0);
      const roll = Math.floor(Math.random() * 4);
      if (roll === 0)
        into.add(
          pickOne([
            'iron ingot',
            'dull copper ingot',
            'shadow iron ingot',
            'copper ingot',
            'bronze ingot',
            'gold ingot',
            'agapite ingot',
            'verite ingot',
            'valorite ingot',
          ]),
          amount,
        );
      else if (roll === 1)
        into.add(
          pickOne(['leather', 'spined leather', 'horned leather', 'barbed leather']),
          amount,
        );
      else if (roll === 2)
        into.add(
          pickOne([
            'board',
            'oak board',
            'ash board',
            'yew board',
            'bloodwood board',
            'heartwood board',
            'frostwood board',
          ]),
          amount,
        );
      else
        into.add(
          pickOne(['magical residue', 'enchanted essence', 'relic fragment']),
          Math.max(1, Math.floor(amount / 10)),
        );
    }
    function slimReward(into: Thing, _o: Order): void {
      if (Math.random() < 0.05) {
        into.add(
          pickOne(['expired voucher', 'forged artwork', 'little black book', 'slims shadow veil']),
          1,
          { apart: true },
        );
        return;
      }
      const roll = Math.floor(Math.random() * 3);
      if (roll === 0) into.add('skeleton key', 1);
      else if (roll === 1)
        use<{
          make(
            into: Thing,
            magic: { properties: number; intensity: readonly [number, number] },
          ): Thing | undefined;
        }>('magic-items')?.make(into, { properties: 5, intensity: [30, 100] });
      else transcendence(into);
    }

    // ---- donations ---------------------------------------------------------------------------------

    const donationOf = (thing: Thing) =>
      DONATIONS.find((one) => one.graphics.includes(thing.graphic));
    const cityOfFixture = (thing: Thing): CityKey | undefined =>
      cityOf(thing.data['city'] as string | undefined)?.key;
    function ministerNear(thing: Thing): Being | undefined {
      const at = thing.spot ? { ...thing.spot, map: thing.map ?? 0 } : undefined;
      return at ? engine.beingsNear(at, 4).find(isMinister) : undefined;
    }
    const say = (fixture: Thing, to: Being, cliloc: number): void => {
      const minister = ministerNear(fixture);
      to.tellCliloc(cliloc, minister);
    };
    function crateDonate(crate: Thing, given: Thing, by: Being): boolean {
      const city = cityOfFixture(crate);
      if (!city || !hs()) return false;
      if (given.isContainer) {
        void donateBag(crate, given, by, city);
        return false;
      }
      // From Endless Journey, Rising Tide's maritime trade cargo, for the treasury (game/features/rising-tide/index.ts).
      if (given.kind === 'maritime trade cargo') {
        const taken = use<{
          donateCargo(crate: Thing, city: CityKey, cargo: Thing, by: Being): boolean;
        }>('rising-tide')?.donateCargo(crate, city, given, by);
        if (taken)
          say(crate, by, 1152926); // The City thanks you for your generosity!
        else say(crate, by, 1152927);
        return taken === true;
      }
      const kind = donationOf(given);
      if (!kind) {
        say(crate, by, 1152927); // Your generosity is appreciated but the City does not require this item.
        return false;
      }
      const love = kind.love * given.amount;
      given.remove();
      loyalty()?.awardLove(by, city, love);
      say(crate, by, 1152926); // The City thanks you for your generosity!
      shard.emit('donated', { ...engine.describe(by), city, what: kind.label, love });
      return true;
    }
    async function donateBag(crate: Thing, bag: Thing, by: Being, city: CityKey): Promise<void> {
      const groups = DONATIONS.map((kind) => ({
        kind,
        things: bag.contents().filter((one) => kind.graphics.includes(one.graphic)),
      })).filter((g) => g.things.length > 0);
      if (groups.length === 0) return say(crate, by, 1152927);
      const answer = await donateWindow({
        groups: groups.map((g) => ({
          label: g.kind.label,
          count: g.things.reduce((sum, one) => sum + one.amount, 0),
        })),
      }).show(by);
      if (answer?.pressed !== 'donate' || !crate.exists) return;
      let love = 0;
      groups.forEach((g, i) => {
        let want = Math.max(0, Math.floor(Number(answer.text[`n${i}`] ?? 0)) || 0);
        for (const one of g.things) {
          if (want <= 0 || !one.exists || !one.isWithin(bag)) continue;
          const part = one.amount > want ? one.split(want) : one;
          if (!part) continue;
          want -= part.amount;
          love += g.kind.love * part.amount;
          part.remove();
        }
      });
      if (love <= 0) return;
      loyalty()?.awardLove(by, city, love);
      say(crate, by, 1152926);
      shard.emit('donated', { ...engine.describe(by), city, what: 'a bag', love });
    }
    async function usePost(post: Thing, by: Being): Promise<void> {
      const city = cityOfFixture(post);
      if (!city || !hs()) return;
      by.tellCliloc(1152936); // Which animal do you wish to donate?
      const picked = await by.pick();
      const animal = picked?.being as Creature | undefined;
      if (!animal || animal.isPlayer || animal.summoned || animal.masterSerial !== by.serial)
        return say(post, by, 1152930); // Erm. Uhh. I don't think that'd enjoy the stables much...
      if (by.distanceTo(animal) > 3) return by.tellCliloc(500251);
      if (
        !ANIMALS.some(
          (one) => bare(animal.kind) === bare(one) || bare(animal.kind).endsWith(bare(one)),
        )
      )
        return say(post, by, 1152929); // That does not look like an animal the City is in need of.
      engine.remove(animal);
      loyalty()?.awardLove(by, city, 10);
      say(post, by, 1152926);
      shard.emit('donated', { ...engine.describe(by), city, what: bare(animal.kind), love: 10 });
    }

    // ---- the carrier: travel, ambushes, the order's hours ----------------------------------------------

    const lastSpot = new Map<number, Required<Pick<Spot, 'x' | 'y'>> & { map: number }>();
    /** The ambushers about, each gone at its time: of the moment, so not saved (none outlasts a restart). */
    const ambushers = new Map<number, { owner: number; until: number }>();
    /** Further than this in one go is no step, no ship's turn and no blow's throw: it is a gate. */
    const GATE_LEAP = 16;
    // Carried off by a public moongate (the one way of magic left them): the order has gone no distance.
    // A carrier's every coming to a tile is looked at, so that running, riding or sailing fast is never taken for it.
    onPlaced((who) => {
      const was = lastSpot.get(who.serial);
      if (!was) return;
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (
        was.map === who.map &&
        Math.max(Math.abs(was.x - who.x), Math.abs(was.y - who.y)) <= GATE_LEAP
      )
        return;
      const crate = crateOf(who);
      const o = crate ? orderOf(crate) : undefined;
      if (crate && o && !o.forfeit) crate.set('order', { ...o, forfeit: true });
    });
    onLogout(({ serial }) => void lastSpot.delete(serial));
    every(10, () => {
      if (!hs()) return;
      for (const who of shard.players()) {
        const crate = crateOf(who);
        if (!crate) {
          lastSpot.delete(who.serial);
          continue;
        }
        const o = orderOf(crate);
        if (!o) continue;
        if (o.expires <= now()) {
          cancel(crate, who, 'expired');
          continue;
        }
        if (!lastSpot.has(who.serial))
          lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
        maybeAmbush(who, crate);
      }
      for (const [serial, a] of ambushers)
        if (a.until <= now()) {
          const one = shard.being(serial);
          if (one) engine.remove(one);
          ambushers.delete(serial);
        }
    });
    function maybeAmbush(who: Being, crate: Thing): void {
      const o = orderOf(crate)!;
      if (o.lastAmbush !== undefined && o.lastAmbush + 5 * MINUTE > now()) return;
      if (who.dead || engine.placeAt(who)?.guarded) return;
      const chance = o.lastAmbush === undefined ? 0.25 : 0.05;
      if (Math.random() >= chance) return;
      crate.set('order', { ...o, lastAmbush: now() });
      ambush(who);
    }
    function ambush(who: Being, only?: readonly string[]): number {
      const wet =
        use<{ shipOf(who: Being): number | undefined }>('boats')?.shipOf(who) !== undefined;
      // While the Krampus encounter runs, its icy waves and Krampus himself, and none while he comes or stands (game/features/krampus/index.ts).
      const kinds =
        only ?? krampus()?.ambushers(who, wet) ?? (wet ? SEA_AMBUSHERS : LAND_AMBUSHERS);
      if (kinds.length === 0) return 0;
      const count = between(3, 5);
      let made = 0;
      who.unhide();
      for (let i = 0; i < count; i++) {
        const one = engine.spawnAt(pickOne(kinds), who, 4, { passing: true });
        if (!one) continue;
        ambushers.set(one.serial, { owner: who.serial, until: now() + 10 * MINUTE });
        one.data['ambusher'] = true;
        one.attack(who);
        made++;
      }
      who.tellCliloc(1155479, who, { hue: 1150 }); // *Your keen senses alert you to an incoming ambush of attackers!*
      who.tellCliloc(1049330, undefined, { hue: 0x22 }); // You have been ambushed! Fight for your honor!!!
      return made;
    }
    // An ambusher stays ten minutes from the last time it was attacked (Publish 86).
    onHurt((who) => {
      const a = ambushers.get(who.serial);
      if (a) a.until = now() + 10 * MINUTE;
    });
    onDeath((victim, killer) => {
      const a = ambushers.get(victim.serial);
      if (!a) return;
      ambushers.delete(victim.serial);
      const by = killer?.master ?? killer;
      if (!by?.isPlayer) return;
      const crate = crateOf(by);
      const o = crate ? orderOf(crate) : undefined;
      if (crate && o) crate.set('order', { ...o, kills: o.kills + 1 });
    });
    onLogin((who) => {
      const crate = crateOf(who);
      const o = crate ? orderOf(crate) : undefined;
      if (crate && o && o.expires <= now()) cancel(crate, who, 'expired');
      else if (crate) lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      else if (trading(who).crate !== undefined)
        saveTrading(who, { ...trading(who), crate: undefined });
    });

    // ---- Slim, the books and the note ------------------------------------------------------------------

    function placeSlim(): number {
      if (!engine.maps().some((one) => one.id === 0 && one.open)) return 0;
      const kept = (store.get<number[]>('slim') ?? []).filter((id) =>
        engine.spawners(0).some((s) => s.id === id),
      );
      let made = 0;
      for (const spot of SLIM_SPOTS) {
        const size = engine.maps().find((one) => one.id === 0);
        if (!size || spot.x >= size.width || spot.y >= size.height) continue;
        if (
          engine
            .spawners(0)
            .some((s) => s.kind === 'slimthefence' && s.x === spot.x && s.y === spot.y)
        )
          continue;
        const z = engine.standableZ({ map: 0, x: spot.x, y: spot.y }) ?? spot.z;
        kept.push(
          engine.addSpawner({
            kind: 'slimthefence',
            count: 1,
            map: 0,
            x: spot.x,
            y: spot.y,
            z,
            range: 0,
            respawnSeconds: 60,
          }).id,
        );
        made++;
      }
      store.set('slim', kept);
      return made;
    }
    function removeSlim(): number {
      let taken = 0;
      for (const id of store.get<number[]>('slim') ?? []) if (engine.removeSpawner(id)) taken++;
      store.delete('slim');
      return taken;
    }
    function readNote(by: Being): void {
      slimNote().showThen(by, () => undefined);
    }
    const BOOKS: Readonly<Record<CityKey, { title: number; content: number }>> = {
      britain: { title: 1153726, content: 1151754 },
      yew: { title: 1153933, content: 1152698 },
      jhelom: { title: 1153934, content: 1153436 },
      moonglow: { title: 1153935, content: 1153437 },
      trinsic: { title: 1153727, content: 1151755 },
      minoc: { title: 1153728, content: 1152317 },
      'new magincia': { title: 1153008, content: 1153723 },
      vesper: { title: 1153012, content: 1153724 },
      'skara brae': { title: 0, content: 1153725 },
    };
    function readBook(book: Thing, by: Being): void {
      const b = BOOKS[(book.data['city'] as CityKey) ?? 'britain'] ?? BOOKS.britain;
      if (!by.pack || !book.isWithin(by.pack)) return;
      cityBook(b.content).showThen(by, () => undefined);
    }
    const bookTooltip = (book: Thing): TooltipLine[] => {
      const b = BOOKS[(book.data['city'] as CityKey) ?? 'britain'] ?? BOOKS.britain;
      return [
        ...(b.title > 0 ? [{ cliloc: b.title }] : []),
        { cliloc: 1154760, args: 'Adamu Edom' },
      ]; // By: ~1_NAME~
    };

    // ---- menus, the panel -----------------------------------------------------------------------------

    function menu(viewer: Being, target: Being) {
      if (!hs() || viewer.dead || target.isPlayer) return [];
      const has = crateOf(viewer) !== undefined;
      if (isMinister(target))
        return [
          {
            cliloc: 1114453,
            range: RANGE,
            enabled: !has,
            run: () => !crateOf(viewer) && offer(viewer, target),
          }, // Get Trade Order
          { cliloc: 1151729, range: 3, enabled: has, run: () => void turnIn(viewer, target) }, // Turn in a trade order
        ];
      if (isSlim(target))
        return [
          { cliloc: 1151729, range: 3, enabled: has, run: () => void turnIn(viewer, target) },
        ];
      return [];
    }
    function thingMenu(viewer: Being, thing: Thing) {
      if (!hs() || viewer.dead) return [];
      if (thing.kind === 'trade order crate') return crateMenu(viewer, thing);
      return [];
    }
    function status() {
      const orders: {
        serial: number;
        name: string;
        origin: CityKey;
        destination: CityKey;
        distance: number;
        forfeit: boolean;
        kills: number;
        filled: boolean;
        expires: number;
      }[] = [];
      for (const who of shard.players()) {
        const crate = crateOf(who);
        const o = crate ? orderOf(crate) : undefined;
        if (crate && o)
          orders.push({
            serial: who.serial,
            name: who.name,
            origin: o.origin,
            destination: o.destination,
            distance: o.distance,
            forfeit: o.forfeit === true,
            kills: o.kills,
            filled: fulfilled(crate),
            expires: o.expires,
          });
      }
      return {
        slim: (store.get<number[]>('slim') ?? []).length,
        orders,
        ambushers: ambushers.size,
      };
    }
    const of = (saved: Readonly<Record<string, unknown>>) => {
      const t = tradingOf(saved);
      return {
        completed: t.completed ?? 0,
        slim: t.slim ?? 0,
        canceled: t.canceled ?? 0,
        distance: t.distance ?? 0,
        carrying: t.crate !== undefined,
      };
    };
    /** Staff: a player's order taken away, its goods back in their pack. */
    function cancelOrder(who: Being): boolean {
      const crate = crateOf(who);
      if (!crate) return false;
      cancel(crate, who, 'cancelled');
      return true;
    }

    command('tradeorder', {
      access: 'gm',
      usage: 'tradeorder',
      help: 'gives you a trade order of the nearest loyalty city, as its Minister of Trade would',
      run(by) {
        const minister = engine.beingsNear(by, 12).find(isMinister);
        if (!minister) return by.tell('Stand near a Minister of Trade.');
        takeOrder(by, minister);
      },
    });

    provide('city-trades', {
      carrying: (who: Being): boolean => crateOf(who) !== undefined,
      isAmbusher: (who: Being): boolean => ambushers.has(who.serial),
      useMinister,
      menu,
      thingMenu,
      crateReceive,
      crateTooltip,
      crateDonate,
      usePost: (post: Thing, by: Being) => void usePost(post, by),
      readNote,
      readBook,
      bookTooltip,
      placeSlim,
      removeSlim,
      status,
      of,
      cancelOrder,
      // For the tests and staff.
      takeOrder,
      deliver,
      fence,
      fulfilled,
      ambush,
    });
  },
  {
    since: 'hs',
    about:
      "City Trades and the trade orders, from High Seas on (Publishes 77 and 86): the Ministers of Trade's crates and hitching posts for donations, the trade orders carried between the loyalty cities and their ambushes, Slim the Fence, and the traders' titles.",
  },
);
