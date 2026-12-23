import {
  item,
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { skillBonusesOf } from '../items/_properties.ts';
import type { AuctionSafes } from '../housing/auction-safe.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';
import {
  Sheet,
  confirmSheet,
  confirmThen,
  live,
  pageButtons,
  paged,
  previews,
  sample,
  table,
  type Cell,
  type ConfirmOptions,
} from '../_ui/index.ts';
import {
  CATEGORIES,
  CRITERIA,
  CRITERION,
  SKILL_WORDS,
  type CategoryKey,
  type Criterion,
} from './_vendor-search.ts';

/**
 * The vendor search, from High Seas: Publish 85.4 brought it to every shard
 * on 20 March 2014 (it was tried on the test shard with Publish 85.3), and
 * Publish 86 (25 September 2014) gave it the window it has here, with its
 * categories and the drawbacks of that publish's loot.
 *
 * - "Search Vendors" (1154679) is on a living player's own menu. It works
 *   only somewhere safe (1154680): within a guarded town, in a house where
 *   they are a friend or more, or anywhere they could leave the game at once
 *   (an inn).
 * - The window (Vendor Search Query, 1154508) has a line for an item's name,
 *   whose every word must be in the name (the name of what a commodity deed
 *   holds, or its metal or wood, counts), and a button for each category:
 *   the price range (a least and a most, 0 and 175,000,000 until set),
 *   miscellaneous, equipment (what it is worn on), combat, casting, damage
 *   type, hit spells and areas, resists, stats, three of slayers, the skill a
 *   weapon is used with, six groups of skills, and how the results are sorted
 *   (by price, low to high or high to low). A criterion with a box wants at
 *   least the number typed in it (nothing typed is one), and the skills by
 *   how much the thing raises them. What is chosen is listed on the right,
 *   each with a button to take it off; twenty at most (1154681). Clear
 *   Search Criteria takes them all off. What is chosen is kept with the
 *   character for the next search. Nothing chosen, there is nothing to
 *   search for (1154586); nothing found, it says so (1154587).
 * - What is searched is every player vendor's goods: each thing for sale, at
 *   its price, and what is inside a container sold whole, at the
 *   container's price (said so in the results). Nothing free nor not for
 *   sale, nor of a vendor whose owner has opted it out of the search.
 * - The results (Vendor Search Results, 1154509), five to a page: a picture
 *   of each, which shows its properties as the pointer rests on it, its
 *   price, the facet, and Create Map: a vendor map, put in the pack
 *   (1154690) if the thing is still for sale (1154643), one for each thing in
 *   any half hour.
 * - A vendor map (Map to Vendor ~1_Name~: ~2_Shop~) shows where the vendor
 *   is, and says so in its tooltip with the facet (1154639), or that it is no
 *   longer for sale (1154700). It is blessed, cannot be traded, is destroyed
 *   when dropped (500424), is no rune to recall by and is no map for a
 *   mapmaker; it is gone after half an hour, and at a restart. Its menu:
 *   Open Map; Teleport To Vendor (1154558), while the thing is for sale,
 *   which for 1,000 gold (from the pack, then the bank, 1060398) takes them
 *   to the vendor, outside its house below the sign (1070905), and lets
 *   them come back once (Return to Previous Location, 1154636) within the
 *   half hour, after which the map is gone; and Open Container Containing
 *   Item (1154699), within eighteen paces of the vendor. Teleporting is not
 *   for the criminal, those in a fight, the overloaded or the dead, nor out of
 *   or into where magic may not carry anyone; going, they must be somewhere
 *   safe, as for searching, and able to pay (1154672).
 *
 * What is done differently: the window shows one category at a time, its
 * button asking for it afresh, where the client's own had a page for each
 * (a window here holds at most thirty-two boxes to type in, and the
 * categories have more). The return trip is free, where it asked for the
 * fare again; the twenty-first criterion is refused, where it was also
 * added; Energy Resonance's line is its own, and Hit Point Increase's.
 * A vendor not in a house is reached beside it. Pets do not come along.
 * The Magincia Bazaar's stalls are not searched (they never were).
 *
 * From Endless Journey (Publish 107, 3 December 2019: "New auctions setup
 * using the auction safe will now be searchable in Vendor Search") the
 * window has an Auction Item category (1159353): chosen, the search looks
 * through the auctions running at houses' auction safes that were set up
 * since, by the same criteria, each at its Buy Now price, or its current bid
 * where it has none, in place of the vendors' goods (Non Auction Item,
 * 1159354, goes back to them). A map made from such a result leads to the
 * safe's house, named for it and the thing ("Map to Vendor ~1_Name~:
 * ~2_Shop~"), for as long as the thing is up at the safe. The auction
 * vaults of Britain Commons, which no player set up, are not searched.
 *
 * From Endless Journey's Publish 110 (16 March 2021) "All item name searches
 * are now limited up to three words" (the rest are left off), and an Endless Journey
 * account (game/social/endless-accounts.ts) "can no longer use the item name search"
 * (a name typed is not kept) and has "a 60-second cooldown between
 * searches" (1155888, the client's words for a wait, as no others are known).
 *
 * Offered as "vendor-search": `search(criteria)` for staff and the API,
 * `criteria()`, `canSearch(who)` and `status()`. Its events are
 * `vendor-search.searched`, `.map`, `.teleported` and `.returned`.
 */

/** One criterion chosen, by its key, and the least it asks for where it takes a number. */
export interface SearchDetail {
  key: string;
  value?: number;
}

/** What is searched for. */
export interface SearchCriteria {
  /** Words that must all be in the name. */
  name?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'low' | 'high';
  details?: readonly SearchDetail[];
  /** From Endless Journey: the auction safes' auctions in place of the vendors' goods. */
  auction?: boolean;
}

/** One thing found. */
export interface SearchResult {
  vendor: {
    serial: number;
    name: string;
    shop: string;
    house: number | null;
    map: number;
    x: number;
    y: number;
    z: number;
  };
  item: { serial: number; itemId: number; hue: number; amount: number; name: string };
  price: number;
  /** Inside a container sold whole, at the container's price. */
  inContainer: boolean;
  facet: string;
  /** Up at an auction safe (from Endless Journey): `vendor` is then the safe, named for its house. */
  auction: boolean;
}

export interface VendorSearchStatus {
  /** Whether it is of the world's era (from High Seas). */
  open: boolean;
  /** How many vendors stand, and how many things they have for sale between them. */
  vendors: number;
  goods: number;
  /** The vendor maps out now. */
  maps: {
    serial: number;
    holder: number | null;
    holderName: string | null;
    vendor: number;
    vendorName: string;
    item: number;
    forSale: boolean;
    expires: string;
    /** Where it will take its holder back to, once they have teleported. */
    returnTo: { map: number; x: number; y: number; z: number } | null;
  }[];
}

export interface VendorSearch {
  search(criteria: SearchCriteria): SearchResult[];
  /** Every criterion there is to search by. */
  criteria(): { key: string; category: CategoryKey; label: number; takesValue: boolean }[];
  canSearch(who: Being): boolean;
  /** Opens the search window before someone, if they may search where they stand. */
  open(who: Being): void;
  status(): VendorSearchStatus;
}

interface Goods {
  vendor: Being;
  shop: string;
  house: number | undefined;
  goods: { thing: Thing; price: number; inContainer: boolean }[];
}
interface PlayerVendors {
  allGoods(): Goods[];
  wares(thing: Thing): { vendor: Being; price?: number; unsearched?: true } | undefined;
  openTo(by: Being, thing: Thing): boolean;
}
interface Houses {
  isFriendIn(who: Being): boolean;
  befriends(by: Being, house: number): boolean;
  banSpotOf(house: number): Required<Spot> | undefined;
}
interface Bank {
  balance(owner: Being): number;
  takeFromBank(owner: Being, amount: number): boolean;
}
interface Maps {
  show(
    map: Thing,
    facet: number,
    bounds: readonly [number, number, number, number],
    width: number,
    height: number,
  ): void;
  pinWorld(map: Thing, x: number, y: number): void;
  open(map: Thing, by: Being): void;
}
type Menu = { cliloc: number; range: number; enabled?: boolean; run: () => void }[];

const MAP = 0x14ec;
const TELEPORT_COST = 1000;
const MAP_MINUTES = 30;
/** From Endless Journey's Publish 110: an Endless Journey account's wait between searches. */
const ENDLESS_SEARCH_SECONDS = 60;
const MOST_DETAILS = 20;
const MOST_PRICE = 175_000_000;
const PER_PAGE = 5;
/** How near the vendor one must be to open the container a thing is in. */
const OPEN_RANGE = 18;
const SEARCH = 0x3ec,
  RESULTS = 0x3ed,
  CONFIRM = 0x3ee;
/** The window's colours, as 15-bit ones. */
const LABEL = 0x4bbd,
  CHOSEN = 0x6b55,
  ALERT = 0x7c00,
  CONFIRM_TEXT = 0x4e73;

/**
 * The vendor map's fare, High Seas' dark window: to the vendor for its
 * price, or back to where the map was used (`back`), at a place on a facet.
 */
function fare(
  back: boolean,
  where: string,
  facet: string,
  vendor: string | undefined,
): ConfirmOptions {
  return {
    look: 'accept',
    kind: CONFIRM,
    text: back
      ? { cliloc: 1154637, args: `${where}\t${facet}` } // Please select 'Accept' if you would like to return to ~1_loc~ (~2_facet~).  This map will be deleted after use.
      : {
          cliloc: 1154635, // Please select 'Accept' if you would like to pay ~1_cost~ gold to teleport to vendor ~2_name~...
          args: `${TELEPORT_COST}\t${vendor ?? 'Unknown'}\t${MAP_MINUTES}`,
        },
    colors: { text: CONFIRM_TEXT, cancel: CONFIRM_TEXT, accept: CONFIRM_TEXT },
  };
}

previews(
  'vendor map fare',
  {
    'to the vendor': () => confirmSheet(fare(false, '', '', sample.name(2))),
    'back again': () => confirmSheet(fare(true, "12o 30'N 45o 10'W", 'Trammel', undefined)),
  },
  {
    description: "The vendor search's map: its fare to the vendor, or back.",
    file: import.meta.url,
  },
);

/** A vendor map's colour, by the vendor's facet, as a rune of no house is. */
const MAP_HUE: Readonly<Record<number, number>> = {
  0: 0,
  1: 50,
  2: 1102,
  3: 1102,
  4: 1154,
  5: 1162,
};

/** What a player has chosen, as kept with them. */
interface Kept {
  name?: string;
  min: number;
  max: number;
  /** Whether the price range has been set: it is a criterion only then. */
  priced: boolean;
  sort: 'low' | 'high';
  details: SearchDetail[];
  /** From Endless Journey: searching the auction safes. */
  auction?: boolean;
}
/** What the search window's buttons stand for. */
type SearchPress =
  | 'cancel'
  | 'search'
  | 'clear'
  | 'price'
  | 'remove name'
  | 'remove price'
  | 'remove auction'
  | { auction: boolean }
  | { remove: number }
  | { category: CategoryKey }
  | { sort: 'low' | 'high' }
  | { add: Criterion };
const fresh = (): Kept => ({ min: 0, max: MOST_PRICE, priced: false, sort: 'low', details: [] });

const whole = (text: string | undefined): number | undefined => {
  const n = Number.parseInt((text ?? '').replaceAll(',', '').trim(), 10);
  return Number.isFinite(n) ? n : undefined;
};
const thousands = (n: number): string => n.toLocaleString('en-US');

const vendorSearch = system(
  'vendor-search',
  ({ engine, shard, provide, use, forbid, every, onLogout }) => {
    const vendors = (): PlayerVendors | undefined => use<PlayerVendors>('player-vendors');
    const houses = (): Houses | undefined => use<Houses>('houses');
    const safes = (): AuctionSafes | undefined => use<AuctionSafes>('auction-safe');
    const bank = (): Bank | undefined => use<Bank>('trade');
    const hs = (): boolean => engine.era.atLeast('hs');

    // ---- where one may search, and what is chosen ------------------------------------------

    function canSearch(who: Being): boolean {
      if (!who.isPlayer || who.dead) return false;
      if (who.town?.guarded) return true;
      if (houses()?.isFriendIn(who)) return true;
      return use<{ lingerSeconds(who: Being): number }>('logout')?.lingerSeconds(who) === 0;
    }

    function keptOf(who: Being): Kept {
      const kept = who.saved['vendorSearch'] as Partial<Kept> | undefined;
      if (!kept || typeof kept !== 'object') return fresh();
      return {
        ...fresh(),
        ...kept,
        details: Array.isArray(kept.details)
          ? kept.details.filter((one) => CRITERION.has(one.key))
          : [],
      };
    }
    const keep = (who: Being, kept: Kept): void => who.save('vendorSearch', kept);
    const isEmpty = (kept: Kept): boolean =>
      kept.details.length === 0 && !kept.priced && !kept.name && !kept.auction;
    const ej = (): boolean => engine.era.atLeast('ej');
    /** Whether someone is held to Endless Journey's free account's limits: no name search, a minute between searches. */
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    /** When each Endless Journey account's player last searched, by serial, by the game's clock. */
    const lastSearch = new Map<number, number>();
    // Kept for one who has left only while the minute still runs.
    onLogout(({ serial }) => {
      if (engine.now() - (lastSearch.get(serial) ?? -Infinity) >= ENDLESS_SEARCH_SECONDS)
        lastSearch.delete(serial);
    });

    // ---- the search ----------------------------------------------------------------------

    /** What a thing's tooltip says, by its words: the first number of each line, or nothing for a line without one. */
    function linesOf(thing: Thing): Map<number, number | undefined> {
      const lines =
        use<{ item(thing: Thing): readonly TooltipLine[] }>('tooltips')?.item(thing) ?? [];
      const found = new Map<number, number | undefined>();
      for (const line of [...lines, ...thing.ownTooltip]) {
        const number = (line.args ?? '')
          .split('\t')
          .map((part) => part.trim())
          .find((part) => /^[+-]?\d+$/.test(part));
        if (!found.has(line.cliloc) || found.get(line.cliloc) === undefined)
          found.set(line.cliloc, number === undefined ? undefined : Number(number));
      }
      return found;
    }

    /** The words a thing is known by, for the name line: its name, its kind's, its metal's or wood's, and a commodity deed's. */
    function wordsOf(thing: Thing): string {
      const held = thing.data['commodity'] as { kind?: string } | undefined;
      return [
        thing.name,
        thing.kind,
        thing.givenName,
        typeof thing.data['material'] === 'string' ? thing.data['material'] : undefined,
        held && typeof held === 'object' ? held.kind : undefined,
      ]
        .filter((one): one is string => typeof one === 'string' && one.length > 0)
        .join(' ')
        .toLowerCase();
    }

    function matches(
      criterion: Criterion,
      wanted: number,
      thing: Thing,
      map: number,
      lines: () => Map<number, number | undefined>,
    ): boolean {
      const match = criterion.match;
      const least = wanted === 0 ? 1 : wanted;
      if ('lines' in match) {
        const all = lines();
        return match.lines.some((cliloc) => {
          if (!all.has(cliloc)) return false;
          if (criterion.valued === undefined) return true;
          const number = all.get(cliloc);
          return number !== undefined && number >= least;
        });
      }
      if ('notLines' in match) return !match.notLines.some((cliloc) => lines().has(cliloc));
      if ('layer' in match) return thing.wornOn === match.layer;
      const skillName = (words: number): string | undefined =>
        engine.skillNames()[words - SKILL_WORDS];
      if ('weaponSkill' in match)
        return (
          thing.arms?.weapon !== undefined &&
          thing.arms.weapon.skill === skillName(match.weaponSkill)
        );
      if ('skill' in match) {
        const name = skillName(match.skill);
        return name !== undefined && (skillBonusesOf(thing)[name] ?? 0) >= least;
      }
      const gargish = thing.wearers.race === 'gargoyle';
      const elvish = thing.data['elfOnly'] === true || thing.wearers.race === 'elf';
      switch (match.misc) {
        case 'excludeFel':
          return map !== 0;
        case 'gargoyle':
          return gargish;
        case 'notGargoyle':
          return !gargish;
        case 'elf':
          return elvish;
        case 'notElf':
          return !elvish;
        case 'cursed':
          return thing.data['cursed'] === true;
        case 'notCursed':
          return thing.data['cursed'] !== true;
        case 'undead':
          // A silver weapon, or a talisman's undead slayer.
          return lines().has(1060479) || lines().has(1079752);
      }
    }

    function search(criteria: SearchCriteria): SearchResult[] {
      if (!hs()) return [];
      const min = Math.max(0, criteria.minPrice ?? 0);
      const max = Math.max(0, criteria.maxPrice ?? MOST_PRICE);
      const words = (criteria.name ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const details = (criteria.details ?? []).flatMap((one) => {
        const criterion = CRITERION.get(one.key);
        return criterion ? [{ criterion, value: Math.trunc(Number(one.value ?? 0)) || 0 }] : [];
      });
      const found: SearchResult[] = [];
      const fits = (thing: Thing, price: number, map: number): boolean => {
        if (!thing.exists || price <= 0 || price < min || price > max) return false;
        if (words.length > 0) {
          const known = wordsOf(thing);
          if (!words.every((word) => known.includes(word))) return false;
        }
        let lines: Map<number, number | undefined> | undefined;
        const lazily = (): Map<number, number | undefined> => (lines ??= linesOf(thing));
        return details.every(({ criterion, value }) =>
          matches(criterion, value, thing, map, lazily),
        );
      };
      if (criteria.auction) {
        if (!ej()) return [];
        for (const { safe, thing, price, house } of safes()?.searchable() ?? []) {
          const map = safe.map ?? 0;
          if (!safe.spot || !fits(thing, price, map)) continue;
          const name =
            house !== undefined ? engine.houseAt({ map, ...safe.spot })?.name : undefined;
          found.push({
            vendor: {
              serial: safe.serial,
              name: name ?? 'an auction safe',
              shop: thing.name,
              house: house ?? null,
              map,
              x: safe.spot.x,
              y: safe.spot.y,
              z: safe.spot.z ?? 0,
            },
            item: {
              serial: thing.serial,
              itemId: thing.graphic,
              hue: thing.hue,
              amount: thing.amount,
              name: thing.name,
            },
            price,
            inContainer: false,
            facet: engine.mapName(map),
            auction: true,
          });
        }
        found.sort((a, b) => (criteria.sort === 'high' ? b.price - a.price : a.price - b.price));
        return found;
      }
      for (const { vendor, shop, house, goods } of vendors()?.allGoods() ?? []) {
        for (const { thing, price, inContainer } of goods) {
          if (!fits(thing, price, vendor.map)) continue;
          found.push({
            vendor: {
              serial: vendor.serial,
              name: vendor.name,
              shop,
              house: house ?? null,
              map: vendor.map,
              x: vendor.x,
              y: vendor.y,
              z: vendor.z,
            },
            item: {
              serial: thing.serial,
              itemId: thing.graphic,
              hue: thing.hue,
              amount: thing.amount,
              name: thing.name,
            },
            price,
            inContainer,
            facet: engine.mapName(vendor.map),
            auction: false,
          });
        }
      }
      found.sort((a, b) => (criteria.sort === 'high' ? b.price - a.price : a.price - b.price));
      return found;
    }

    const searchOf = (kept: Kept): SearchCriteria => ({
      ...(kept.name ? { name: kept.name } : {}),
      ...(kept.priced ? { minPrice: kept.min, maxPrice: kept.max } : {}),
      sort: kept.sort,
      details: kept.details,
      ...(kept.auction && ej() ? { auction: true } : {}),
    });

    // ---- the search window -----------------------------------------------------------------

    function open(who: Being): void {
      if (!hs() || !who.isPlayer || who.dead) return;
      if (!canSearch(who)) return who.tellCliloc(1154680); // Before using vendor search, you must be in a justice region or a safe log-out location...
      showSearch(who, 'misc');
    }

    /** The search window, open at a category, with a word of what went wrong if anything did. */
    function showSearch(who: Being, page: CategoryKey, feedback?: number): void {
      live<CategoryKey, SearchPress>(who, {
        state: page,
        draw: (page) => searchWindow(who, page, feedback),
        answer: ({ pressed, text }, page) => {
          if (pressed !== 'cancel') answered(who, page, pressed, text);
        },
      });
    }

    function searchWindow(who: Being, page: CategoryKey, feedback?: number): Sheet<SearchPress> {
      const kept = keptOf(who);
      const sheet = new Sheet<SearchPress>({
        kind: SEARCH,
        at: [10, 10],
        width: 780,
        height: 600,
        frame: 0,
      })
        .panel(0, 0, 780, 600, 30546)
        .cliloc(10, 10, 760, 18, 1114513, { args: '#1154508', color: LABEL }) // Vendor Search Query
        .cliloc(522, 30, 246, 18, 1154546, { color: LABEL }); // Selected Search Criteria
      // What is chosen, each with a button to take it off.
      let row = 0;
      const chosen = (button: SearchPress, line: (y: number) => void): void => {
        const y = 50 + row * 22;
        sheet.button(522, y, button, [4017, 4019], { tooltip: 1154694 }); // Remove Selected Search Criteria
        line(y);
        row++;
      };
      const criterionLine = (y: number, cliloc: number, args?: string): void =>
        void sheet.cliloc(562, y, 206, 20, cliloc, {
          ...(args !== undefined ? { args } : {}),
          color: CHOSEN,
        });
      const name = kept.name;
      if (name)
        chosen('remove name', (y) =>
          sheet.html(
            562,
            y,
            206,
            20,
            `<BASEFONT COLOR=#BDB5AD>${name.replaceAll('<', '')}</BASEFONT>`,
          ),
        );
      if (kept.priced)
        chosen('remove price', (y) =>
          criterionLine(y, 1154512, `${thousands(kept.min)}\t${thousands(kept.max)}`),
        ); // Price Range: ~1_min~ - ~2_max~
      if (kept.auction && ej()) chosen('remove auction', (y) => criterionLine(y, 1159353)); // Auction Item
      kept.details.forEach((detail, i) => {
        const criterion = CRITERION.get(detail.key)!;
        const value = String(detail.value ?? 0);
        chosen({ remove: i }, (y) =>
          criterion.valued === 1060451
            ? criterionLine(y, 1060451, `#${criterion.label}\t${value}`) // ~1_skillname~ +~2_val~
            : criterion.valued !== undefined
              ? criterionLine(y, criterion.valued, value)
              : criterionLine(y, criterion.label),
        );
      });
      sheet
        .button(522, 50 + row * 22, { category: 'sort' }, [4017, 4019])
        .cliloc(562, 50 + row * 22, 215, 20, kept.sort === 'low' ? 1154696 : 1154697, {
          color: CHOSEN,
        }) // Price: Low to High / High to Low
        .cliloc(10, 30, 246, 18, 1154510, { color: LABEL }) // Item Name
        .panel(10, 50, 246, 22, 9350)
        .entry(12, 52, 242, 'name', kept.name ?? '');
      CATEGORIES.filter((category) => category.key !== 'auction' || ej()).forEach((category, i) => {
        const y = 74 + i * 22;
        sheet
          .button(10, y, { category: category.key }, [30533, 30533])
          .cliloc(50, y + 1, 215, 20, category.label, {
            ...(category.key === 'price'
              ? { args: `${thousands(kept.min)}\t${thousands(kept.max)}` }
              : {}),
            color: LABEL,
          });
      });
      sheet
        .button(10, 570, 'cancel', [0x7747, 0x7747])
        .cliloc(50, 570, 50, 20, 1150300, { color: LABEL }) // CANCEL
        .button(740, 570, 'search', [30534, 30534])
        .cliloc(630, 570, 100, 20, 1114514, { args: '#1154641', color: LABEL }) // Search
        .button(740, 550, 'clear', [30533, 30533])
        .cliloc(630, 550, 100, 20, 1114514, { args: '#1154588', color: LABEL }); // Clear Search Criteria
      if (feedback !== undefined) sheet.cliloc(110, 570, 500, 20, feedback, { color: ALERT });
      // The category asked for.
      const heading = CATEGORIES.find((one) => one.key === page)!;
      if (page === 'price') {
        sheet
          .cliloc(266, 30, 246, 18, 1154532, { color: LABEL }) // Minimum Price
          .panel(266, 50, 246, 22, 9350)
          .entry(268, 52, 242, 'min', String(kept.min))
          .cliloc(266, 74, 246, 18, 1154533, { color: LABEL }) // Maximum Price
          .panel(266, 94, 246, 22, 9350)
          .entry(268, 96, 242, 'max', String(kept.max))
          .button(266, 118, 'price', [4011, 4012])
          .cliloc(306, 118, 100, 20, 1154534, { color: LABEL }); // Add Search Criteria
      } else if (page === 'auction') {
        sheet
          .cliloc(266, 30, 246, 18, heading.label, { color: LABEL })
          .button(266, 50, { auction: false }, [30533, 30533])
          .cliloc(306, 50, 215, 20, 1159354, { color: LABEL }) // Non Auction Item
          .button(266, 72, { auction: true }, [30533, 30533])
          .cliloc(306, 72, 215, 20, 1159353, { color: LABEL }); // Auction Item
      } else if (page === 'sort') {
        sheet
          .cliloc(266, 30, 246, 18, heading.label, { color: LABEL })
          .button(266, 50, { sort: 'low' }, [30533, 30533])
          .cliloc(306, 50, 215, 20, 1154696, { color: LABEL })
          .button(266, 72, { sort: 'high' }, [30533, 30533])
          .cliloc(306, 72, 215, 20, 1154697, { color: LABEL });
      } else {
        sheet.cliloc(266, 30, 246, 18, heading.label, { color: LABEL });
        CRITERIA.filter((one) => one.category === page).forEach((criterion, i) => {
          const y = 50 + i * 22;
          sheet
            .button(266, y, { add: criterion }, [30533, 30533])
            .cliloc(306, y, 215, 20, criterion.label, { color: LABEL });
          if (criterion.valued !== undefined) {
            const had = kept.details.find((one) => one.key === criterion.key)?.value ?? 0;
            sheet
              .panel(482, y, 30, 20, 9350)
              .entry(484, y, 26, `value ${criterion.key}`, had > 0 ? String(had) : '');
          }
        });
      }
      return sheet;
    }

    function answered(
      who: Being,
      page: CategoryKey,
      pressed: Exclude<SearchPress, 'cancel'>,
      text: Readonly<Record<string, string>>,
    ): void {
      if (who.dead) return;
      if (!canSearch(who)) return who.tellCliloc(1154680); // Before using vendor search, you must be in a justice region or a safe log-out location...
      const kept = keptOf(who);
      // From Endless Journey's Publish 110 a name is three words at the most.
      const typed = (text['name'] ?? '')
        .trim()
        .slice(0, 25)
        .split(/\s+/)
        .slice(0, ej() ? 3 : undefined)
        .join(' ');
      if (endless(who)) delete kept.name;
      else if (typed) kept.name = typed;
      const again = (feedback?: number, at: CategoryKey = page): void => {
        keep(who, kept);
        showSearch(who, at, feedback);
      };
      if (typeof pressed === 'object') {
        if ('category' in pressed) return again(undefined, pressed.category);
        if ('sort' in pressed) {
          kept.sort = pressed.sort;
          return again();
        }
        if ('auction' in pressed) {
          if (pressed.auction && ej()) kept.auction = true;
          else delete kept.auction;
          return again();
        }
        if ('remove' in pressed) {
          kept.details.splice(pressed.remove, 1);
          return again();
        }
        return add(pressed.add);
      }
      if (pressed === 'search') {
        keep(who, kept);
        if (isEmpty(kept)) return showSearch(who, page, 1154586); // Please select some criteria to search for.
        if (endless(who)) {
          const last = lastSearch.get(who.serial);
          if (last !== undefined && engine.now() - last < ENDLESS_SEARCH_SECONDS)
            return showSearch(who, page, 1155888); // You must wait before using this ability again.
          lastSearch.set(who.serial, engine.now());
        }
        const results = search(searchOf(kept));
        shard.emit('searched', {
          ...engine.describe(who),
          criteria: searchOf(kept),
          found: results.length,
        });
        if (results.length === 0) return showSearch(who, page, 1154587); // No items matched your search.
        showSearch(who, page);
        return showResults(who, results);
      }
      if (pressed === 'clear') {
        keep(who, fresh());
        return showSearch(who, page);
      }
      if (pressed === 'remove auction') {
        delete kept.auction;
        return again();
      }
      if (pressed === 'remove name') {
        delete kept.name;
        return again();
      }
      if (pressed === 'remove price') {
        kept.priced = false;
        kept.min = 0;
        kept.max = MOST_PRICE;
        return again();
      }
      // Add Search Criteria, for the price range.
      const min = whole(text['min']);
      const max = whole(text['max']);
      if (min !== undefined) kept.min = Math.min(MOST_PRICE, Math.max(0, min));
      if (max !== undefined) kept.max = Math.min(MOST_PRICE, Math.max(0, max));
      kept.priced = true;
      return again();

      function add(criterion: Criterion): void {
        const had = kept.details.findIndex((one) => one.key === criterion.key);
        if (had < 0 && kept.details.length >= MOST_DETAILS) return again(1154681); // You may not add any more search criteria items.
        // Faster Casting may be asked for at -1; everything else at nothing or more.
        const value = Math.min(
          999,
          Math.max(
            criterion.key === 'castSpeed' ? -1 : 0,
            whole(text[`value ${criterion.key}`]) ?? 0,
          ),
        );
        const detail = { key: criterion.key, ...(criterion.valued !== undefined ? { value } : {}) };
        // One thing is worn on one layer: another layer chosen takes the place of the first.
        if ('layer' in criterion.match)
          kept.details = kept.details.filter((one) => !one.key.startsWith('layer:'));
        const index = kept.details.findIndex((one) => one.key === criterion.key);
        if (index >= 0) kept.details[index] = detail;
        else kept.details.push(detail);
        again();
      }
    }

    // ---- the results -------------------------------------------------------------------------

    /** Who has been given a map for which thing, in this half hour. */
    let given = new Map<number, Set<number>>();
    every(MAP_MINUTES * 60, () => void (given = new Map()));

    /** What the results' buttons stand for: a page to turn to, or a thing to make a map to. */
    type ResultPress = { page: number } | { map: SearchResult };

    /** The results, five to a page, each with a button to make a map to its vendor. */
    function showResults(who: Being, results: SearchResult[]): void {
      live<number, ResultPress>(who, {
        state: 0,
        draw: (page) => resultsWindow(results, page),
        answer: ({ pressed }) => {
          if ('page' in pressed) return pressed.page;
          makeMap(who, pressed.map);
        },
      });
    }

    function resultsWindow(results: SearchResult[], page: number): Sheet<ResultPress> {
      const view = paged(results, PER_PAGE, page);
      const sheet = new Sheet<ResultPress>({
        kind: RESULTS,
        at: [30, 30],
        width: 500,
        height: 550,
        frame: 0,
      })
        .panel(0, 0, 500, 550, 30536)
        .cliloc(50, 50, 400, 18, 1114513, { args: '#1154509', color: LABEL }); // Vendor Search Results
      const heading = (args: string, width = 102, dx = 0): Cell<ResultPress> => ({
        cliloc: 1114513,
        args,
        width,
        height: 18,
        color: LABEL,
        dx,
      });
      table(sheet, {
        titleY: 70,
        y: 101,
        rowHeight: 75,
        columns: [
          { x: 50, width: 0 },
          { x: 162, width: 102, title: heading('#1062218') }, // Price
          { x: 274, width: 102, title: heading('#1154644', 61) }, // Facet
          { x: 386, width: 0, title: heading('#1154642', 102, -41) }, // Create Map
        ],
        rows: view.rows,
        cells: ({ item: result }) => {
          const thing = shard.thing(result.item.serial);
          return [
            [
              { picture: 0x918 },
              {
                item: result.item.itemId,
                hue: result.item.hue,
                ...(thing ? { properties: thing } : {}),
                dx: 20,
                dy: 15,
              },
            ],
            result.auction
              ? [
                  { cliloc: 1159353, height: 20, color: CHOSEN }, // Auction Item
                  {
                    cliloc: 1154645, // <center>~1_val~</center>
                    args: thousands(result.price),
                    height: 52,
                    color: CHOSEN,
                    dy: 20,
                  },
                ]
              : {
                  cliloc: result.inContainer ? 1154598 : 1154645, // <center>~1_val~</center>
                  args: thousands(result.price),
                  height: 72,
                  color: CHOSEN,
                },
            { cliloc: 1114513, args: result.facet, height: 72, color: CHOSEN },
            { button: { map: result }, art: [30533, 30533] },
          ];
        },
      });
      return pageButtons(
        sheet,
        view,
        {
          next: {
            x: 430,
            y: 480,
            art: [30533, 30533],
            label: {
              x: 355,
              y: 480,
              cliloc: 1114514,
              args: '#1044045',
              width: 70,
              height: 20,
              color: LABEL,
            }, // NEXT PAGE
          },
          previous: {
            x: 50,
            y: 480,
            art: [30533, 30533],
            label: { x: 90, y: 480, cliloc: 1044044, width: 255, height: 20, color: LABEL }, // PREV PAGE
          },
          nextFirst: true,
        },
        (page) => ({ page }),
      );
    }

    /** Whether a thing is still for sale by a vendor: priced itself, or in a container that is. */
    function forSale(thing: Thing | undefined, vendorSerial: number): boolean {
      if (!thing?.exists) return false;
      const wares = vendors()?.wares(thing);
      if (!wares || wares.vendor.serial !== vendorSerial || wares.vendor.gone) return false;
      for (let at: Thing | undefined = thing, depth = 0; at && depth < 16; depth++) {
        const priced = vendors()?.wares(at)?.price;
        if (priced !== undefined) return priced > 0;
        at = at.container;
      }
      return false;
    }

    // ---- the vendor map ----------------------------------------------------------------------

    /** The maps out now, by serial: they are never saved. */
    const out = new Set<number>();
    const isMap = (thing: Thing): boolean => thing.kind === 'vendor search map';
    // Those handed out before the scripts were read again, whose half hour runs on.
    for (const map of engine.madeAs(['vendor search map'])) out.add(map.serial);
    /** Where a map leads: its vendor, or (from Endless Journey) the auction safe its thing is up at, named for the safe's house. */
    const vendorOf = (
      map: Thing,
    ):
      | { serial: number; name: string; map: number; x: number; y: number; z: number }
      | undefined => {
      if (map.data['safe'] !== undefined) {
        const safe = shard.thing(Number(map.data['safe']));
        if (!safe?.exists || !safe.spot || safe.map === undefined) return undefined;
        return {
          serial: safe.serial,
          name: String(map.data['safeName'] ?? 'an auction safe'),
          map: safe.map,
          x: safe.spot.x,
          y: safe.spot.y,
          z: safe.spot.z ?? 0,
        };
      }
      const serial = Number(map.data['vendor']);
      const vendor = Number.isFinite(serial) ? shard.being(serial) : undefined;
      return vendor && !vendor.gone ? vendor : undefined;
    };
    const itemOf = (map: Thing): Thing | undefined => shard.thing(Number(map.data['searchItem']));
    /** Whether a thing is still up at a safe's running auction. */
    const upAt = (safeSerial: number, thing: Thing | undefined): boolean => {
      const safe = shard.thing(safeSerial);
      return safe !== undefined && thing !== undefined && safes()?.onAuction(safe, thing) === true;
    };
    const onSale = (map: Thing): boolean =>
      map.data['safe'] !== undefined
        ? upAt(Number(map.data['safe']), itemOf(map))
        : forSale(itemOf(map), Number(map.data['vendor']));
    const returnOf = (map: Thing): Required<Spot> | undefined =>
      (map.data['returnTo'] as Required<Spot> | undefined) ?? undefined;
    const expired = (map: Thing): boolean => Number(map.data['expires'] ?? 0) <= Date.now();

    function makeMap(who: Being, result: SearchResult): void {
      const thing = shard.thing(result.item.serial);
      const still = result.auction
        ? upAt(result.vendor.serial, thing)
        : // Nor of a vendor taken out of the search since these results were shown.
          forSale(thing, result.vendor.serial) && !vendors()?.wares(thing!)?.unsearched;
      if (!still) return who.tellCliloc(1154643); // That item is no longer for sale.
      const vendor = result.auction ? result.vendor : shard.being(result.vendor.serial);
      if (!vendor || !thing) return who.tellCliloc(1154643);
      const mine = given.get(thing.serial) ?? new Set<number>();
      given.set(thing.serial, mine);
      if (mine.has(who.serial)) return;
      if (!who.pack?.fits(MAP, 1)) return who.tellCliloc(500720); // You don't have enough room in your backpack!
      const map = who.give('vendor search map', 1);
      if (!map) return who.tellCliloc(500720);
      const size = vendor.map === 4 ? 300 : vendor.map === 5 ? 200 : 600;
      const maps = use<Maps>('maps');
      maps?.show(
        map,
        vendor.map,
        [vendor.x - size / 2, vendor.y - size / 2, vendor.x + size / 2, vendor.y + size / 2],
        300,
        300,
      );
      maps?.pinWorld(map, vendor.x, vendor.y);
      map.set('protected', true);
      if (result.auction) {
        map.set('safe', vendor.serial);
        map.set('safeName', vendor.name);
      } else map.set('vendor', vendor.serial);
      map.set('searchItem', thing.serial);
      map.set('expires', Date.now() + MAP_MINUTES * 60_000);
      map.set('nameLine', { cliloc: 1154559, args: `${vendor.name}\t${result.vendor.shop}` }); // Map to Vendor ~1_Name~: ~2_Shop~
      map.setHue(MAP_HUE[vendor.map] ?? 0);
      out.add(map.serial);
      mine.add(who.serial);
      who.tellCliloc(1154690); // The vendor map has been placed in your backpack.
      shard.emit('map', {
        ...engine.describe(who),
        map: map.serial,
        vendor: vendor.serial,
        item: thing.serial,
        price: result.price,
      });
    }

    function coordsOf(map: Thing): [string, string] {
      const back = returnOf(map);
      const vendor = vendorOf(map);
      const at = back ?? (vendor ? { map: vendor.map, x: vendor.x, y: vendor.y } : undefined);
      if (!at) return ['an unknown location', 'Unknown'];
      const where = use<{
        coordinates(at: { map: number; x: number; y: number }): string | undefined;
      }>('fishing')?.coordinates({ map: at.map, x: at.x, y: at.y });
      return [where ?? 'an unknown location', engine.mapName(at.map)];
    }

    function tooltipOf(map: Thing): TooltipLine[] {
      const [where, facet] = coordsOf(map);
      return [
        returnOf(map)
          ? { cliloc: 1154638, args: `${where}\t${facet}` } // Return to ~1_loc~ (~2_facet~)
          : { cliloc: 1154639, args: `${where}\t${facet}` }, // Vendor Located at ~1_loc~ (~2_facet~)
        ...(onSale(map) ? [] : [{ cliloc: 1154700 }]), // Item no longer for sale.
        { cliloc: 1075269 }, // Destroyed when dropped
      ];
    }

    /** A map is gone once its half hour is up. */
    function sweep(): void {
      for (const serial of [...out]) {
        const map = shard.thing(serial);
        if (!map?.exists) out.delete(serial);
        else if (expired(map)) {
          map.remove();
          out.delete(serial);
        }
      }
    }
    every(60, sweep);

    /** Whether a map may be used: theirs, and not yet expired (an expired one goes). */
    function usable(map: Thing, by: Being): boolean {
      if (!map.exists || !map.holder?.is(by)) return false;
      if (expired(map)) {
        map.remove();
        out.delete(map.serial);
        return false;
      }
      return true;
    }

    function thingMenu(viewer: Being, thing: Thing): Menu {
      if (!isMap(thing) || !hs() || !thing.holder?.is(viewer)) return [];
      const back = returnOf(thing);
      const vendor = vendorOf(thing);
      const container = itemOf(thing)?.container;
      const near =
        vendor !== undefined &&
        container !== undefined &&
        vendor.map === viewer.map &&
        viewer.distanceTo(vendor) <= OPEN_RANGE;
      return [
        {
          cliloc: 3006150,
          range: 2,
          run: () => usable(thing, viewer) && use<Maps>('maps')?.open(thing, viewer),
        }, // Open Map
        back
          ? { cliloc: 1154636, range: 2, run: () => confirm(thing, viewer) } // Return to Previous Location
          : {
              cliloc: 1154558, // Teleport To Vendor
              range: 2,
              enabled: onSale(thing),
              run: () => (onSale(thing) ? confirm(thing, viewer) : viewer.tellCliloc(1154700)), // Item no longer for sale.
            },
        {
          cliloc: 1154699, // Open Container Containing Item
          range: 2,
          enabled: near,
          run: () => {
            const item = itemOf(thing);
            if (!usable(thing, viewer) || !item || !near) return;
            vendors()?.openTo(viewer, item);
          },
        },
      ];
    }

    function confirm(map: Thing, by: Being): void {
      if (!usable(map, by)) return;
      const back = Boolean(returnOf(map));
      const [where, facet] = coordsOf(map);
      confirmThen(by, fare(back, where, facet, vendorOf(map)?.name), (yes) => {
        if (yes) travel(map, by);
      });
    }

    /** Why magic of this sort may not carry someone now, if it may not. */
    function travelProblem(who: Being, from: Spot, to: Spot): string | undefined {
      if (who.dead) return 'You cannot do that while dead.';
      if (who.criminal) return "Thou'rt a criminal and cannot escape so easily.";
      // The heat of battle is a quarrel with another player they struck at; a fight with a monster holds no one.
      if ([...who.quarrels.aggressed.values()].some((quarrel) => quarrel.player))
        return 'Wouldst thou flee during the heat of battle??';
      if (who.overloaded) return 'Thou art too encumbered to move.';
      const magic = use<{ travelForbidden(how: string, spot: Spot): string | undefined }>('magic');
      return magic?.travelForbidden('recallFrom', from) ?? magic?.travelForbidden('recallTo', to);
    }

    /** Where the map takes someone: to the vendor's house, below its sign; back where they were (outside a house that no longer has them). */
    function destinationOf(map: Thing, by: Being): Required<Spot> | undefined {
      const back = returnOf(map);
      if (back) {
        const house = engine.houseAt(back);
        if (house && !houses()?.befriends(by, house.serial)) {
          const outside = houses()?.banSpotOf(house.serial);
          if (outside) by.tellCliloc(1070905); // Strong magics have redirected you to a safer location!
          return outside ?? back;
        }
        return back;
      }
      const vendor = vendorOf(map);
      if (!vendor) return undefined;
      const house = engine.houseAt({ map: vendor.map, x: vendor.x, y: vendor.y, z: vendor.z });
      const outside = house ? houses()?.banSpotOf(house.serial) : undefined;
      if (outside) {
        by.tellCliloc(1070905); // Strong magics have redirected you to a safer location!
        return outside;
      }
      return { map: vendor.map, x: vendor.x + 1, y: vendor.y, z: vendor.z };
    }

    function travel(map: Thing, by: Being): void {
      if (!usable(map, by)) return;
      const back = returnOf(map);
      const vendor = vendorOf(map);
      const from: Required<Spot> = { map: by.map, x: by.x, y: by.y, z: by.z };
      if (!back) {
        if (!vendor || !onSale(map)) return by.tellCliloc(1154700); // Item no longer for sale.
        if (!canSearch(by)) return by.tellCliloc(1154680); // Before using vendor search, you must be in a justice region...
        const purse = by.pack?.gold ?? 0;
        const banked = bank()?.balance(by) ?? 0;
        if (purse + banked < TELEPORT_COST) return by.tellCliloc(1154672); // You cannot afford to teleport to the vendor.
      }
      const target =
        back ?? (vendor ? { map: vendor.map, x: vendor.x, y: vendor.y, z: vendor.z } : undefined);
      if (!target) return;
      const problem = travelProblem(by, from, target);
      if (problem) return by.tell(problem);
      const to = destinationOf(map, by);
      if (!to) return;
      if (!back) {
        // The fare: from the pack, and the rest from the bank.
        const fromPurse = Math.min(by.pack?.gold ?? 0, TELEPORT_COST);
        if (fromPurse > 0) by.pack?.takeGold(fromPurse);
        const fromBank = TELEPORT_COST - fromPurse;
        if (fromBank > 0) {
          bank()?.takeFromBank(by, fromBank);
          by.tellCliloc(1060398, undefined, { args: String(fromBank) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        }
        by.refreshStatus();
      }
      engine.soundAt(from, 0x1fc);
      engine.teleport(by, { ...to, z: engine.standableZ(to) ?? to.z });
      engine.soundAt({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x1fc);
      if (back) {
        map.remove();
        out.delete(map.serial);
        shard.emit('returned', { ...engine.describe(by), to: { ...to } });
        return;
      }
      map.set('returnTo', from);
      shard.emit('teleported', {
        ...engine.describe(by),
        vendor: vendor!.serial,
        item: Number(map.data['searchItem']),
        from,
        to: { ...to },
        cost: TELEPORT_COST,
      });
    }

    // A vendor map is not to be traded.
    forbid('trade', (by, offer) => {
      const { thing } = offer;
      return thing !== undefined && (isMap(thing) || thing.contents().some(isMap)) && by.isPlayer
        ? true
        : false;
    });

    // ---- one's own menu ------------------------------------------------------------------

    function menu(viewer: Being, target: Being): Menu {
      if (!hs() || !viewer.is(target) || viewer.dead || !viewer.isPlayer) return [];
      return [{ cliloc: 1154679, range: 0, run: () => open(viewer) }]; // Search Vendors
    }

    function status(): VendorSearchStatus {
      sweep();
      const all = vendors()?.allGoods() ?? [];
      return {
        open: hs(),
        vendors: all.length,
        goods: all.reduce((sum, one) => sum + one.goods.length, 0),
        maps: [...out].flatMap((serial) => {
          const map = shard.thing(serial);
          if (!map?.exists) return [];
          const vendor = vendorOf(map);
          const back = returnOf(map);
          return [
            {
              serial,
              holder: map.holder?.serial ?? null,
              holderName: map.holder?.name ?? null,
              vendor: Number(map.data['vendor'] ?? map.data['safe']),
              vendorName: vendor?.name ?? 'Unknown',
              item: Number(map.data['searchItem']),
              forSale: onSale(map),
              expires: new Date(Number(map.data['expires'] ?? 0)).toISOString(),
              returnTo: back ? { map: back.map, x: back.x, y: back.y, z: back.z } : null,
            },
          ];
        }),
      };
    }

    provide('vendor-search', {
      search,
      criteria: () =>
        CRITERIA.map((one) => ({
          key: one.key,
          category: one.category,
          label: one.label,
          takesValue: one.valued !== undefined,
        })),
      canSearch,
      open,
      status,
      menu,
      thingMenu,
      tooltip: tooltipOf,
    } satisfies VendorSearch & Record<string, unknown>);
  },
  {
    about:
      "The vendor search, from High Seas (Publish 85.4, March 2014; its window as Publish 86 made it): a player somewhere safe searches every player vendor's goods by name, price and properties, and a vendor map takes them there for 1,000 gold, and back.",
    since: 'hs',
  },
);

/** The map the search makes: the system says what it shows and does. */
const vendorMap = item('vendor search map', {
  graphic: MAP,
  name: 'a vendor map',
  since: 'hs',
  passing: true,
  onCreate: (thing) => thing.set('blessed', true),
  onUse: (thing, by) => {
    if (!thing.holder?.is(by)) return;
    if (Number(thing.data['expires'] ?? 0) <= Date.now()) return thing.remove();
    by.engine.service<Maps>('maps')?.open(thing, by);
  },
  onDrop: (thing, by) => {
    by.tellCliloc(500424); // You destroyed the item.
    thing.remove();
  },
  tooltip: (thing) =>
    thing.engine.service<{ tooltip(map: Thing): TooltipLine[] }>('vendor-search')?.tooltip(thing) ??
    [],
});

export default [vendorSearch, vendorMap];
