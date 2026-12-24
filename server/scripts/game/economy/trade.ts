import { client, system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import { checksIn, worthOf, writeCheck } from './bank-check.ts';
import { platinumAndGold, type AccountGold } from './account-gold.ts';
import { sayCliloc } from '../people/_people.ts';
import type { Guards } from '../law/guards.ts';
import { blessBook, looksLikeSpellbook } from '../magic/spellbook.ts';

/**
 * Shops and the bank: everything where gold changes hands with the world.
 *
 * The prices and ranges are the pre-AOS game's. What is ours:
 *
 * - A vendor's wares are things on a shelf the vendor carries, which is what
 *   the client needs to see anyway. The vendor is saved, as every creature
 *   is, but its shelves are not kept over a restart: the first time it is
 *   asked to trade after one they are laid out afresh, full, and otherwise it
 *   restocks every ten minutes.
 * - From Age of Shadows on there is an economy: a vendor
 *   keeps five hundred of anything that piles up, its price goes up a gold
 *   for every thousand bought from that vendor and down a gold for every
 *   thousand sold to it (never below two), and the vendor buys it back at
 *   three quarters of what it asks. What a vendor has bought and sold is
 *   saved with the vendor, so its prices hold over a restart; a vendor
 *   spawned afresh starts from its list.
 * - Things sold to a vendor are destroyed, not put up for resale.
 * - Every purchase and sale is checked thing by thing against what the server
 *   knows: the client names serials and amounts, and nothing else it says is
 *   believed. Gold is taken only after the whole purchase is known to be
 *   affordable, so a purchase never half-happens.
 * - The bank box is something the character carries, saved like anything
 *   else they own. It can be reached only while standing where it was
 *   opened; taking a step closes it.
 * - What is in the bank is its gold and its bank checks (economy/bank-check.ts),
 *   as a banker counts them: a balance, a withdrawal and a purchase
 *   paid from the bank all spend the gold first and then the checks. "Check
 *   5000" has a banker write a check of so much (5,000 to 1,000,000) into
 *   the bank box, from its gold. A banker does no business with a criminal:
 *   no balance, withdrawal or check (500389), nor their bank box (500378).
 * - A murderer is not served where guards keep the peace, in the vendor's
 *   town or their own: "I shall not treat with scum like thee!" (501522),
 *   and the menu's Buy and Sell are greyed out. A banker there pays them no
 *   heed and greys out Open Bankbox, but on a map of Felucca's rules, where
 *   a murderer's bank is open to them.
 *   A vendor buys nothing that is blessed, insured or not to be moved. Gold paid
 *   into the bank (a player vendor's takings) goes in so: a pile under 5,000, a check from there up to
 *   a million, and checks of a million for more.
 * - From Time of Legends (Publish 90) the bank is the account's currency
 *   account first (account-gold.ts): it is counted in the balance (said in
 *   platinum and gold, with the secure account), paid from before the box's
 *   coins and checks, and paid into; opening the bank moves the box's gold
 *   and checks into it and shows the Bank Actions window; and bankers write
 *   no more checks.
 *
 * Who keeps a shop, and what is in it, is said by each shopkeeper's own
 * script (game/creatures). A shop is a list of things by name.
 */

/** How close a player must be to ask a vendor for trade, and to finish a trade already begun. */
const ASK_RANGE = 4;
/** How close the context menu's entries work from; further off they are shown greyed out. */
const MENU_VENDOR_RANGE = 8;
const DEAL_RANGE = 10;
const BANK_RANGE = 12;
const MAX_LINES = 100;
/** The most of one unstackable thing bought at once: each becomes its own item. */
const MAX_SEPARATE = 20;
const GOLD = 0x0eed;
/** A bank check's graphic, for whether a box has room for one. */
const CHECK = 0x14f0;
const SOUND_COINS = 0x32;

/** Context menu entries, as numbers in the client's string table: "Buy", "Sell", "Open Bankbox". */
const CLILOC_BUY = 3006103;
const CLILOC_SELL = 3006104;
const CLILOC_BANK = 3006105;
/** Systems that may add to someone's menu, each with a `menu(viewer, target)` among what it offers: item insurance on one's own, a pack animal's pack. A shard's system of either name takes its place. */
const MENU_SYSTEMS = [
  'insurance',
  'pets',
  'pack-animals',
  'stables',
  'bulk-orders',
  'player-vendors',
  'escorts',
  'hirelings',
  'hair-stylists',
  'sphynx',
  'quests',
  'ml-quests',
  'collections',
  // The champion titles' toggle before Stygian Abyss, and its titles menu from it (game/social/titles.ts).
  'titles',
  'queens-loyalty',
  // High Seas' loyalty cities: a guard captain's banners, a Minister of Trade's orders, Slim the Fence.
  'city-loyalty',
  'city-trades',
  'boats',
  'sea-market',
  // High Seas' vendor search, on one's own menu (Publish 85.4).
  'vendor-search',
  // High Seas' revamped dungeons: the Void Pool's battle, the mysterious wisp's shop, the Arch Zealot's lore, the Agents of the Crown.
  'void-pool',
  'despise',
  'exodus-encounter',
  'exploring-the-deep',
  'blackthorn-dungeon',
  // The Treasures of Doom's Carey: turning in Artifacts of Doom and claiming rewards (game/features/treasures-of-doom/index.ts).
  'treasures-of-doom',
  // High Seas' Huntmaster of Skara Brae: his permits and rewards.
  'huntmaster',
  // High Seas' Clean Up Britannia: a steward's owner's entries (game/features/cleanup-britannia/index.ts).
  'cleanup-britannia',
  // A mannequin's owner's entries (game/features/mannequins/index.ts).
  'mannequins',
  // Time of Legends' "Trade" on another player (account-gold.ts).
  'account-gold',
  // Time of Legends' "Exit Shadowguard", on one's own (game/features/shadowguard/index.ts).
  'shadowguard',
  // Time of Legends' Hal: turning in Artifacts of the Kotl and claiming rewards (game/features/kotl-city/index.ts).
  'kotl-city',
  // Time of Legends' Researcher outside the Sorcerer's Dungeon: the artifacts, the rewards, tithing and karma (game/features/sorcerers-dungeon/index.ts).
  'sorcerers-dungeon',
  // Endless Journey's Black Market Merchant: selling maritime trade cargo, buying pirate loot (game/features/rising-tide/index.ts).
  'rising-tide',
  // Endless Journey's Researcher at the camp before Khaldun: the artifacts, the rewards, tithing and karma (game/features/treasures-of-khaldun/index.ts).
  'treasures-of-khaldun',
  // A veteran's character statue's Demolish, and a tinker's Recharge of a weapon engraving tool (game/features/veteran-rewards/reward-items.ts).
  'veteran-reward-items',
  // Endless Journey's Vault Manager: Open, Rent and Claim Vault, Vault Actions and Vault Locations (game/features/account-vaults/index.ts).
  'account-vaults',
  // Endless Journey's town criers: posting to the Town Cryer and changing its greeting (game/features/town-cryer/index.ts).
  'town-cryer',
  // Endless Journey's Fellowship Adept: Browse the Fellowship Shop (game/features/forsaken-foes/index.ts).
  'forsaken-foes',
  // Justice's protection: Cancel Protection on a protected player's own menu (game/social/virtues.ts).
  'virtues',
];
/** The systems asked what can be done with a thing: a treasure map, a dug-up chest. */
const THING_MENU_SYSTEMS = [
  'boats',
  // A vendor search map's Open Map, Teleport To Vendor and Open Container (vendor-search.ts).
  'vendor-search',
  'cannons',
  'sea-market',
  'sea-fishing',
  'professional-fishing',
  'treasure-maps',
  'player-vendors',
  'game-boards',
  // The mahjong game's Reset Game (game/items/mahjong.ts).
  'mahjong',
  'shrines',
  'translocation',
  'quest-collector',
  'plants',
  'house-design',
  'ninja-weapons',
  'bulk-order-books',
  'player-bulletin-boards',
  'gathering',
  'battle-chickens',
  'staining',
  'seed-box',
  // High Seas' loyalty cities: a city stone's government, a trade order crate's.
  'city-loyalty',
  'city-trades',
  // A dungeon's hitching post's Stable and Claim All (game/creatures/stables.ts).
  'stables',
  // The Solen hives' Strange Contraption switch's Use This Device (features/solen-hives/contraption.ts).
  'strange-contraption',
  // High Seas' revamped dungeons: a wisp orb's Release and Conscript (game/features/despise/index.ts), the Exodus tome altar's ritual (game/features/exodus/index.ts).
  'despise',
  'exodus-encounter',
  'exploring-the-deep',
  'blackthorn-dungeon',
  // A trash barrel's Appraise for Cleanup (game/features/cleanup-britannia/index.ts).
  'cleanup-britannia',
  // Time of Legends' fermentation barrel, a cook's bulk order reward (game/features/bulk-orders/rewards.ts).
  'bulk-order-rewards',
  // A locked-down runebook's Set Access, from Age of Shadows (game/housing/houses.ts); from Endless Journey a secure container's Relocate Container.
  'houses',
  // Mondain's Legacy's aquariums: Examine Aquarium, Collect Reward, View events and the rest; a fish bowl's Remove creature (game/features/aquariums/index.ts).
  'aquariums',
  // Time of Legends' wall safe's Set Access (account-gold.ts), an auction safe's and its map's (game/housing/auction-safe.ts).
  'account-gold',
  'auction-safe',
  // Time of Legends' Toggle Repair Mode on a trade's tools (game/crafting/crafting.ts).
  'crafting',
  // A crystal portal's Set Access Level, a bracelet of binding's Activate, Search, Bind and Inscribe (game/features/veteran-rewards/reward-items.ts).
  'veteran-reward-items',
  // A craft station's Toggle: On/Off and Set Access Level, the ankh of sacrifice's Resurrect and Lock Karma (game/features/veteran-rewards/addons.ts).
  'reward-addons',
  // Endless Journey's auctioned vault's Vault Contents (game/features/account-vaults/index.ts).
  'account-vaults',
  // Endless Journey's telescope's Set Access, locked down in a house (game/features/astronomy/index.ts).
  'astronomy',
  // Time of Legends' Artisan Festival rewards' Rotate (game/features/artisan-festival/index.ts).
  'artisan-festival',
  // The 2018 holiday gift's candlelit sign's Change Sign Text and Toggle (game/features/holiday-gifts/index.ts), the recipe book's Name Book and Set Access Level (game/crafting/recipe-books.ts).
  'holiday-gifts',
  'recipe-books',
  // Endless Journey's 22nd to 24th anniversary gifts' Rotate (game/features/anniversary-gifts/ej.ts).
  'anniversary-gifts-ej',
  // Endless Journey's Book of Lore's Set Access Level, locked down in a house (game/features/books-of-lore/index.ts).
  'books-of-lore',
  // Endless Journey's store items: a guildstone's Update Guild Information, the pet whistle's Link Bonded Pet (game/features/store-items/index.ts).
  'store-items',
  // A house's hitching post's Stable, Claim All and Set Access Level, from Mondain's Legacy (game/housing/house-hitching-posts.ts).
  'house-hitching-posts',
  // Mondain's Legacy's salvage bag: Salvage All, Salvage Ingots and Salvage Cloth (game/items/bags.ts).
  'salvage-bag',
  // New Magincia's bazaar: a stall sign's Shop Recall Rune (game/features/new-magincia/bazaar.ts).
  'magincia-bazaar',
  // Time of Legends' Book of Masteries: Switch Mastery (game/skills/masteries.ts).
  'masteries',
];

/** What a thing's menu offers; `ghosts` for an entry the dead may choose too (an ankh's Resurrect), which is all a ghost is shown. */
type ThingMenu = {
  thingMenu?(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; ghosts?: boolean; run: () => void }[];
};

/** Speech keyword numbers from the client's speech.mul. */
const KEYWORD_VENDOR_BUY = 0x3c;
const KEYWORD_VENDOR_SELL = 0x14d;

/** What a name in a shop's list turned out to be. */
interface Named {
  graphic: number;
  kind?: string;
  /** A creature sold as a pet, by its kind: made beside the buyer as theirs. */
  creature?: string;
  hue?: number;
  label?: string;
}

/** One line of a shop once its name has been looked up. */
interface StockEntry extends Named {
  price: number;
  sell?: number;
  stock?: number;
  /** Only from a vendor standing on this map: Tokuno's wares. */
  map?: number;
  /** Not from a vendor standing on this map: a Ter Mur shopkeeper's own wares, which it sells the gargoyles' in place of. */
  notOn?: number;
  /** Only from a vendor standing in one of these regions a script marked out, between bars: High Seas' galleons, at the Sea Market and the Tokuno Docks. */
  area?: string;
}

/** A vendor's list with every name looked up, and how things stood when it was. */
interface Resolved {
  version: number;
  stock: StockEntry[];
  alsoBuys: (Named & { sell: number })[];
}

interface Shop {
  /** The shelves the client must be shown: wares, and the (empty) resale shelf it also insists on. */
  wares: Thing;
  resale: Thing;
  /** What each ware on display is, by the display thing's serial. */
  lines: Map<number, { thing: Thing; entry: StockEntry }>;
  restockAt: number;
  /** The lookup of names this shop was laid out from; a newer one means the shelves are laid out afresh. */
  version: number;
  /** The map its keeper stood on when it was laid out: some wares are only sold on one (Tokuno's). */
  map: number;
}

interface TradeLine {
  serial: number;
  amount: number;
}

type Listing = NonNullable<Being['shop']>;

export default system(
  'trade',
  ({ engine, shard, settings, provide, onSpeech, use }) => {
    const mine = settings({
      restockMinutes: {
        label: 'How often shopkeepers restock',
        type: 'number',
        default: 10,
        min: 1,
        max: 1440,
        unit: 'minutes',
      },
      stock: {
        label: 'How many of a thing a shop keeps',
        help: "Where the shopkeeper's own script does not say.",
        type: 'number',
        default: 20,
        min: 1,
        max: 999,
      },
      largestWithdrawal: {
        label: 'Most gold a banker hands over at once',
        help: "Five thousand before Mondain's Legacy, sixty thousand from it on.",
        type: 'number',
        default: 5000,
        byEra: { ml: 60000 },
        min: 1,
        max: 60000,
        unit: 'gold',
      },
      economy: {
        label: 'Prices follow trade',
        help: 'Age of Shadows has it: what piles up is kept by the five hundred, gets dearer as it is bought and cheaper as it is sold back, and is bought back at three quarters of its price.',
        type: 'boolean',
        default: false,
        byEra: { aos: true },
      },
      economyStock: {
        label: 'How many of a thing that piles up a shop keeps, with prices following trade',
        type: 'number',
        default: 500,
        min: 1,
        max: 9999,
      },
      economyStep: {
        label: "Bought or sold for a gold's change in price, with prices following trade",
        type: 'number',
        default: 1000,
        min: 1,
        max: 1_000_000,
      },
    });

    /**
     * What a vendor has had bought from it and sold to it, by line, while
     * prices follow trade: kept in the vendor's own data, saved with it.
     */
    type Ledger = Readonly<Record<string, { readonly bought: number; readonly sold: number }>>;
    const LEDGER = 'tradeLedger';
    const lineKey = (what: Named): string =>
      `${what.graphic}:${what.kind ?? ''}${what.hue ? `:${what.hue}` : ''}`;
    const ledgerOf = (vendor: Being, what: Named): { bought: number; sold: number } => {
      const line = (vendor.data[LEDGER] as Ledger | undefined)?.[lineKey(what)];
      return { bought: line?.bought ?? 0, sold: line?.sold ?? 0 };
    };
    /** Counts so many of a line bought from a vendor or sold to it: the vendor's ledger set anew, so the save sees it. */
    const enter = (vendor: Being, what: Named, side: 'bought' | 'sold', amount: number): void => {
      const line = ledgerOf(vendor, what);
      line[side] += amount;
      vendor.data[LEDGER] = {
        ...((vendor.data[LEDGER] as Ledger | undefined) ?? {}),
        [lineKey(what)]: line,
      };
    };
    /** Whether a line's price follows trade: with the economy on, for what piles up. */
    const economic = (entry: Named): boolean => mine.economy && engine.stacks(entry.graphic);
    /** What a line costs from this vendor before a shard's adjustments: its listed price, moved by trade where prices follow it. */
    const asking = (vendor: Being, entry: StockEntry): number => {
      if (!economic(entry)) return entry.price;
      const { bought, sold } = ledgerOf(vendor, entry);
      return Math.max(
        2,
        entry.price + Math.floor(bought / mine.economyStep) - Math.floor(sold / mine.economyStep),
      );
    };
    /** How many of a line a shop keeps. */
    const stockFor = (entry: StockEntry): number =>
      economic(entry) ? mine.economyStock : (entry.stock ?? mine.stock);

    const shops = new Map<number, Shop>();
    const resolved = new WeakMap<Listing, Resolved>();
    const unknown = new Set<string>();

    // ---- speech ---------------------------------------------------------------

    /** Something a player said aloud. Vendors and bankers within earshot may act on it. */
    function heard(speaker: Being, text: string, keywords: readonly number[]): void {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.toLowerCase();

      const buying = keywords.includes(KEYWORD_VENDOR_BUY) || /\bvendor buy\b/.test(said);
      const selling = keywords.includes(KEYWORD_VENDOR_SELL) || /\bvendor sell\b/.test(said);
      // "Alys buy" speaks to one vendor by name; "vendor buy" to whichever is nearest.
      const named = /\b(buy|sell)\b/.exec(said)?.[1];
      if (buying || selling || named) {
        const vendor = speaker.nearby(ASK_RANGE).find((one) => {
          if (one.isPlayer || !one.shop) return false;
          return (
            buying || selling || said.startsWith((one.name.split(' ')[0] ?? '').toLowerCase() + ' ')
          );
        });
        if (vendor)
          return buying || (!selling && named === 'buy')
            ? showWares(speaker, vendor)
            : offerToBuy(speaker, vendor);
      }

      if (!/\b(bank|balance|withdraw|check)\b/.test(said)) return;
      const banker = speaker.nearby(BANK_RANGE).find((one) => !one.isPlayer && one.banker);
      // A murderer in a guarded town is not heard, but on Felucca's rules.
      if (!banker || bankScum(speaker, banker)) return;
      const withdrawal = /\bwithdraw\s+(\d{1,9})\b/.exec(said);
      const check = /\bcheck\s+(\d{1,9})\b/.exec(said);
      const accounts = accountGold();
      // A banker does no business with a criminal, and will not open their box.
      if (speaker.criminal) {
        if (withdrawal || check || /\bbalance\b/.test(said))
          return banker.say('I will not do business with a criminal!');
        if (/\bbank\b/.test(said)) return bankFor(speaker, banker);
        return;
      }
      if (withdrawal) withdraw(speaker, banker, Number(withdrawal[1]));
      else if (check && accounts?.on() && speaker.account)
        banker.say('We no longer offer a checking service.');
      else if (check) writeCheckFor(speaker, banker, Number(check[1]));
      else if (/\bbalance\b/.test(said) && accounts?.on() && speaker.account) {
        // In platinum and gold, what the account holds (the box's coins and checks put in it first), and the secure account.
        accounts.convertBank(speaker);
        const { platinum, gold } = platinumAndGold(balance(speaker));
        // The balance in platinum and gold, then the secure account's.
        sayCliloc(
          banker,
          1155855,
          `${platinum.toLocaleString('en-US')}\t${gold.toLocaleString('en-US')}`,
        );
        sayCliloc(banker, 1155848, accounts.secure(speaker).toLocaleString('en-US'));
      } else if (/\bbalance\b/.test(said))
        banker.say(`Thy current bank balance is ${balance(speaker)} gold.`);
      else if (/\bbank\b/.test(said)) openBank(speaker);
    }
    onSpeech(heard);

    // ---- context menus -------------------------------------------------------------

    /**
     * Whether a vendor will not deal with someone: a murderer, where guards keep the peace, in the
     * vendor's town or theirs. Never staff, and never at a faction's own shopkeeper. The guards judge
     * it (game/law/guards.ts), so the menu, speech and the shop windows all agree with their rules.
     */
    const scum = (who: Being, vendor: Being): boolean =>
      use<Guards>('guards')?.vendorAccess(who, vendor) === false;
    /** Whether a banker will not deal with someone: as a vendor will not, but never on a map of Felucca's rules. */
    const bankScum = (who: Being, banker: Being): boolean =>
      scum(who, banker) && engine.maps().find((one) => one.id === who.map)?.trammelRules === true;

    /** What clicking on someone offers, in the order shown, an entry greyed out where `enabled` is false. Speech and the menu lead to the same thing. */
    function menuOf(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      // What other systems offer in a menu: one's own (item insurance, from Age of Shadows on), a pack animal's (its pack).
      const others = MENU_SYSTEMS.flatMap(
        (name) =>
          use<{
            menu?(
              viewer: Being,
              target: Being,
            ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
          }>(name)?.menu?.(viewer, target) ?? [],
      );
      if (target.isPlayer) return others;
      if (target.shop) {
        const served = !scum(viewer, target);
        return [
          ...others,
          {
            cliloc: CLILOC_BUY,
            range: MENU_VENDOR_RANGE,
            enabled: served,
            run: () => showWares(viewer, target),
          },
          {
            cliloc: CLILOC_SELL,
            range: MENU_VENDOR_RANGE,
            enabled: served,
            run: () => offerToBuy(viewer, target),
          },
          // A banker who sells (contracts, commodity deeds) still keeps the bank.
          ...(target.banker
            ? [
                {
                  cliloc: CLILOC_BANK,
                  range: BANK_RANGE,
                  enabled: !bankScum(viewer, target),
                  run: () => bankFor(viewer, target),
                },
              ]
            : []),
        ];
      }
      if (target.banker)
        return [
          ...others,
          {
            cliloc: CLILOC_BANK,
            range: BANK_RANGE,
            enabled: !bankScum(viewer, target),
            run: () => bankFor(viewer, target),
          },
        ];
      return others;
    }

    /** The client asked what can be done with something it clicked. Nothing is sent when the answer is nothing. */
    /** What can be done with a thing, by whoever is asked, and how far it is from them: wherever it lies, or whoever carries it. */
    function thingMenuOf(
      viewer: Being,
      thing: Thing,
    ):
      | {
          entries: { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
          distance: number;
        }
      | undefined {
      const at = thing.holder ?? (thing.spot && thing.map === viewer.map ? thing.spot : undefined);
      if (!at || (thing.holder && thing.holder.map !== viewer.map)) return undefined;
      const entries = THING_MENU_SYSTEMS.flatMap(
        (name) => use<ThingMenu>(name)?.thingMenu?.(viewer, thing) ?? [],
      ).filter((entry) => !viewer.dead || entry.ghosts === true);
      return { entries, distance: viewer.distanceTo(at) };
    }

    function showMenu(viewer: Being, serial: number): void {
      const target = shard.being(serial);
      const thing = target ? undefined : shard.thing(serial);
      if (thing && viewer.isPlayer) {
        const menu = thingMenuOf(viewer, thing);
        if (menu && menu.entries.length > 0)
          engine.contextMenu(
            viewer,
            thing,
            menu.entries.map((entry) => ({
              cliloc: entry.cliloc,
              enabled: entry.enabled !== false && menu.distance <= entry.range,
            })),
          );
        return;
      }
      if (!viewer.isPlayer || viewer.dead || !target || target.map !== viewer.map) return;
      const entries = menuOf(viewer, target);
      if (entries.length === 0) return;
      engine.contextMenu(
        viewer,
        target,
        entries.map((entry) => ({
          cliloc: entry.cliloc,
          enabled: entry.enabled !== false && viewer.distanceTo(target) <= entry.range,
        })),
      );
    }

    /** The client picked an entry. It is checked again here: the menu may be old, and a client can send anything. */
    function chooseMenu(viewer: Being, serial: number, index: number): void {
      const target = shard.being(serial);
      const thing = target ? undefined : shard.thing(serial);
      if (thing && viewer.isPlayer) {
        const menu = thingMenuOf(viewer, thing);
        const entry = menu?.entries[index];
        if (menu && entry && entry.enabled !== false && menu.distance <= entry.range) entry.run();
        return;
      }
      if (!viewer.isPlayer || viewer.dead || !target || target.map !== viewer.map) return;
      const entry = menuOf(viewer, target)[index];
      if (entry && entry.enabled !== false && viewer.distanceTo(target) <= entry.range) entry.run();
    }

    // ---- what a shop holds ------------------------------------------------------

    /**
     * A vendor's list with its names looked up. A name nothing is known by is
     * said once in the log and left off the shelves; the rest of the shop is
     * unaffected. Looked up again whenever the scripts have been read again,
     * since a name may have come to mean a different thing.
     */
    function stockOf(listing: Listing): Resolved {
      const version = engine.namesVersion;
      const known = resolved.get(listing);
      if (known && known.version === version) return known;
      const find = (name: string): Named | undefined => {
        const found = engine.named(name);
        if (!found && !unknown.has(name)) {
          unknown.add(name);
          shard.warn(
            `a vendor lists "${name}", which is not the name of anything; it is left off the shelves`,
          );
        }
        return found;
      };
      const fresh: Resolved = { version, stock: [], alsoBuys: [] };
      // A ware listed twice is on the shelves once: the first of them, where it is sold in the same places.
      const stocked = (entry: StockEntry): void => {
        const repeat = fresh.stock.some(
          (one) =>
            one.graphic === entry.graphic &&
            one.kind === entry.kind &&
            one.creature === entry.creature &&
            (one.hue ?? 0) === (entry.hue ?? 0) &&
            one.map === entry.map &&
            one.notOn === entry.notOn &&
            one.area === entry.area,
        );
        if (!repeat) fresh.stock.push(entry);
      };
      for (const ware of listing.sells) {
        // A ware of a later expansion is not on the shelves before it.
        if (ware.since && !engine.era.atLeast(ware.since)) continue;
        if (ware.until && engine.era.atLeast(ware.until)) continue;
        // A ware of the shop lists is known by its graphic and hue.
        if (typeof ware.item === 'number') {
          stocked({
            graphic: ware.item,
            ...(ware.hue ? { hue: ware.hue } : {}),
            price: ware.price,
            ...(ware.buys !== undefined ? { sell: ware.buys } : {}),
            ...(ware.stock !== undefined ? { stock: ware.stock } : {}),
            ...(ware.map !== undefined ? { map: ware.map } : {}),
            ...(ware.notOn !== undefined ? { notOn: ware.notOn } : {}),
            ...(ware.area !== undefined ? { area: ware.area } : {}),
          });
          continue;
        }
        // A creature sold as a pet is shown by its figurine.
        const name = ware.item;
        const creature =
          ware.shows !== undefined &&
          engine.creatureKinds().includes(name.toLowerCase().replaceAll(' ', ''))
            ? name.toLowerCase().replaceAll(' ', '')
            : undefined;
        const found = creature
          ? { graphic: ware.shows as number, creature, label: name }
          : find(name);
        if (found)
          stocked({
            ...found,
            // A ware of a kind in a colour of its own: boat paint.
            ...(ware.hue ? { hue: ware.hue } : {}),
            price: ware.price,
            ...(ware.buys !== undefined ? { sell: ware.buys } : {}),
            ...(ware.stock !== undefined ? { stock: ware.stock } : {}),
            ...(ware.map !== undefined ? { map: ware.map } : {}),
            ...(ware.notOn !== undefined ? { notOn: ware.notOn } : {}),
            ...(ware.area !== undefined ? { area: ware.area } : {}),
          });
      }
      for (const [name, sell] of Object.entries(listing.alsoBuys ?? {})) {
        const found = find(name);
        if (found) fresh.alsoBuys.push({ ...found, sell });
      }
      for (const line of listing.alsoBuysGraphics ?? []) {
        if (
          (line.since && !engine.era.atLeast(line.since)) ||
          (line.until && engine.era.atLeast(line.until))
        )
          continue;
        fresh.alsoBuys.push({ graphic: line.graphic, sell: line.price });
      }
      resolved.set(listing, fresh);
      return fresh;
    }

    /** What a vendor has of its list where it stands: a ware of one map only (Tokuno's) from a vendor on that map, and one kept off a map (a Ter Mur shopkeeper's own) from a vendor elsewhere. */
    const waresOf = (vendor: Being, listing: Listing): StockEntry[] =>
      stockOf(listing).stock.filter(
        (entry) =>
          (entry.map === undefined || entry.map === vendor.map) &&
          entry.notOn !== vendor.map &&
          (entry.area === undefined || entry.area.split('|').some((name) => vendor.in(name))),
      );

    /** Whether a thing is what a line of a shop means: the same graphic, and the same scripted kind or none. */
    const isOne = (what: Named, thing: Thing): boolean =>
      thing.graphic === what.graphic && thing.madeAs === what.kind;
    /** What the client is told a thing is called: the scripted kind's own name, or its own number for the graphic. */
    const called = (what: Named): string => what.label ?? engine.clientNameOf(what.graphic);
    /** A price as this vendor gives it to this player, once a shard's scripts have had their say: a whole number, and never nothing. */
    const priced = (
      what: 'buyPrice' | 'sellPrice',
      player: Being,
      vendor: Being,
      price: number,
    ): number => {
      const now = engine.adjusted(what, player, vendor, price);
      return Math.max(1, Math.round(Number.isFinite(now) ? now : price));
    };

    function shopOf(vendor: Being, listing: Listing): Shop {
      let shop = shops.get(vendor.serial);
      const stock = stockOf(listing);
      const here = waresOf(vendor, listing);
      // Shelves laid out from an older lookup of the names, or lost with their keeper, or on another map, are laid out again.
      if (
        !shop ||
        shop.version !== stock.version ||
        !shop.wares.exists ||
        shop.map !== vendor.map
      ) {
        const { wares, resale, shown } = engine.layShelves(
          vendor,
          here.map((entry) => ({
            graphic: entry.graphic,
            amount: stockFor(entry),
            ...(entry.hue !== undefined ? { hue: entry.hue } : {}),
          })),
        );
        shop = {
          wares,
          resale,
          lines: new Map(),
          restockAt: 0,
          version: stock.version,
          map: vendor.map,
        };
        here.forEach((entry, i) => {
          const thing = shown[i];
          if (thing) shop?.lines.set(thing.serial, { thing, entry });
        });
        shops.set(vendor.serial, shop);
      }
      const now = engine.now();
      if (now >= shop.restockAt) {
        for (const { thing, entry } of shop.lines.values()) thing.setAmount(stockFor(entry));
        shop.restockAt = now + mine.restockMinutes * 60;
      }
      return shop;
    }

    // ---- buying from a vendor -------------------------------------------------

    /** "Vendor buy": shows the player what the vendor has. */
    function showWares(buyer: Being, vendor: Being): void {
      const listing = vendor.shop;
      if (!listing || !buyer.isPlayer) return;
      // A rule of the shard's own may keep this vendor from dealing with them; the vendor says why.
      if (scum(buyer, vendor)) return sayCliloc(vendor, 501522); // I shall not treat with scum like thee!
      const forbidden = engine.forbidden('buy', buyer, vendor);
      if (forbidden !== undefined) return vendor.say(forbidden);
      const shop = shopOf(vendor, listing);
      // A line that has sold out is left off: the client shows at least one of anything listed.
      const lines = [...shop.lines.values()].filter((line) => line.thing.amount > 0);
      if (lines.length === 0) return vendor.say('I am sold out for now. Come back later.');
      engine.openShop(
        buyer,
        vendor,
        shop,
        lines.map((line) => ({
          thing: line.thing,
          price: priced('buyPrice', buyer, vendor, asking(vendor, line.entry)),
          name: called(line.entry),
        })),
      );
      // The shop window shows the buyer's gold from their status.
      buyer.refreshStatus();
      vendor.say('Greetings. Have a look around.');
    }

    /** The client's answer to the shop window: what it wants, by the thing on display and how many. */
    function buy(buyer: Being, vendorSerial: number, wanted: readonly TradeLine[]): void {
      const vendor = shard.being(vendorSerial);
      const listing = vendor?.shop;
      if (!vendor || !buyer.isPlayer) return;
      const done = (): void => engine.endTrade(buyer, vendor);
      // One who keeps no shop ends the trade as any other refusal does.
      if (!listing) return done();
      // Turned murderer while the shop was open, in a guarded town.
      if (scum(buyer, vendor)) return (sayCliloc(vendor, 501522), done()); // I shall not treat with scum like thee!
      if (
        buyer.dead ||
        vendor.map !== buyer.map ||
        buyer.distanceTo(vendor) > DEAL_RANGE ||
        wanted.length > MAX_LINES
      )
        return done();
      if (engine.forbidden('buy', buyer, vendor) !== undefined) return done();

      const shop = shopOf(vendor, listing);
      const chosen: { thing: Thing; entry: StockEntry; amount: number; price: number }[] = [];
      let total = 0;
      for (const line of wanted) {
        const stocked = shop.lines.get(line.serial);
        if (!stocked || chosen.some((c) => c.thing.serial === stocked.thing.serial)) continue;
        const most = engine.stacks(stocked.entry.graphic)
          ? stocked.thing.amount
          : Math.min(stocked.thing.amount, MAX_SEPARATE);
        const amount = Math.min(most, Math.floor(line.amount));
        if (!(amount >= 1)) continue;
        const price = priced('buyPrice', buyer, vendor, asking(vendor, stocked.entry));
        chosen.push({ ...stocked, amount, price });
        total += price * amount;
      }
      if (chosen.length === 0) {
        vendor.say('Thou hast bought nothing!');
        return done();
      }
      // Animals take their places among the buyer's hands.
      const pets = use<{
        handsFull(master: Being): number;
        readonly hands: number;
        adopt(pet: Creature, master: Being): void;
      }>('pets');
      const wantsHands = chosen.reduce((sum, c) => sum + (c.entry.creature ? c.amount : 0), 0);
      if (wantsHands > 0 && (!pets || pets.handsFull(buyer) + wantsHands > pets.hands)) {
        buyer.tellCliloc(1049607); // You have too many followers to control that creature.
        return done();
      }

      // Staff are not charged, so they can stock a test character without minting gold first.
      const free = buyer.isStaff;
      // From High Seas, Honesty takes something off the whole purchase, told once it is bought (game/social/honesty.ts).
      const discount = free
        ? 0
        : (use<{ discount(buyer: Being, total: number): number }>('honesty')?.discount(
            buyer,
            total,
          ) ?? 0);
      const gross = total;
      total -= discount;
      const pack = buyer.pack;
      const purse = pack?.gold ?? 0;
      // Their bank box, if they have ever had one: it is not made for the asking.
      const box = buyer.worn().find(({ layer }) => layer === client.layers.bank)?.thing;
      // And from Time of Legends their account's gold.
      const banked = (box ? worthIn(box) : 0) + (accountGold()?.balance(buyer) ?? 0);
      if (!free && total > purse + banked) {
        vendor.say('Begging thy pardon, but thou canst not afford that.');
        return done();
      }
      // Paid for before it is handed over, the purse first and the bank for the rest; whatever
      // then cannot be made is given back below, so that nothing is paid for and not had.
      let fromPurse = 0;
      let fromBank = 0;
      if (!free) {
        fromPurse = Math.min(total, purse);
        fromBank = total - fromPurse;
        if (fromPurse > 0 && !pack?.takeGold(fromPurse)) {
          vendor.say('Begging thy pardon, but thou canst not afford that.');
          return done();
        }
        if (fromBank > 0 && !takeFromBank(buyer, fromBank)) {
          giveGold(buyer, fromPurse);
          vendor.say('Begging thy pardon, but thou canst not afford that.');
          return done();
        }
      }

      let atFeet = false;
      /** What was asked for and could not be made, at the price asked. */
      let unmade = 0;
      const had: { entry: StockEntry; amount: number }[] = [];
      for (const { thing, entry, amount, price } of chosen) {
        let got = 0;
        if (entry.creature) {
          for (let i = 0; i < amount; i++) {
            const made = engine.makeCreature(
              entry.creature,
              { map: buyer.map, x: buyer.x, y: buyer.y, z: buyer.z },
              1,
            );
            if (!made) continue;
            pets?.adopt(made, buyer);
            got++;
          }
        } else {
          const stackable = engine.stacks(entry.graphic);
          // One pile, or so many separate things; each goes in the pack if it fits and at the buyer's feet if not.
          for (let i = 0; i < (stackable ? 1 : amount); i++) {
            const count = stackable ? amount : 1;
            // A thing of a scripted kind is made as that kind; a plain thing is simply made.
            const what = entry.kind ?? entry.graphic;
            let made: Thing | undefined;
            if (pack !== undefined && pack.fits(entry.graphic, count)) made = pack.add(what, count);
            else {
              made = buyer.drop(what, count);
              if (made) atFeet = true;
            }
            if (!made) continue;
            // A plain spellbook is made by its look: blessed, as every one is (game/magic/spellbook.ts).
            if (entry.kind === undefined && looksLikeSpellbook(entry.graphic)) blessBook(made);
            got += count;
            // In the colour it was shown in (a thing apart: a pile takes the colour of what it joins).
            if (entry.hue && !stackable) made.setHue(entry.hue);
          }
        }
        // Only what was handed over leaves the shelf.
        if (got > 0) {
          thing.setAmount(thing.amount - got);
          if (economic(entry)) enter(vendor, entry, 'bought', got);
          had.push({ entry, amount: got });
        }
        unmade += (amount - got) * price;
      }
      // What could not be made is given back, less its share of any discount: to the bank as far
      // as it came from there, the rest to the purse.
      const refund = free || gross <= 0 ? 0 : Math.min(total, Math.floor((unmade * total) / gross));
      if (refund > 0) {
        const toBank = Math.min(refund, fromBank);
        const back = toBank > 0 ? depositInBank(buyer, toBank) : 0;
        giveGold(buyer, refund - back);
        fromBank -= toBank;
        total -= refund;
      }
      if (had.length === 0) {
        buyer.refreshStatus();
        vendor.say('Thou hast bought nothing!');
        return done();
      }
      if (atFeet) buyer.tell('Your backpack cannot hold it all. The rest is at your feet.');

      buyer.hear(SOUND_COINS);
      buyer.refreshStatus();
      if (free)
        vendor.say(
          'I would not presume to charge thee anything. Here are the goods you requested.',
        );
      else if (fromBank > 0)
        vendor.say(
          `The total of thy purchase is ${total} gold, ${fromBank} of which has been withdrawn from your bank account. My thanks for the patronage.`,
        );
      else vendor.say(`The total of thy purchase is ${total} gold. My thanks for the patronage.`);
      if (discount > 0) buyer.tellCliloc(1151517, undefined, { args: String(discount) }); // Tales of your honesty have reached my ears and earned you a discount of ~1_val~ gold.
      engine.announce('vendor.bought', {
        buyer: engine.describe(buyer),
        vendor: vendor.name,
        total: free ? 0 : total,
        items: had.map((c) => ({
          itemId: c.entry.graphic,
          amount: c.amount,
          ...(c.entry.kind !== undefined ? { kind: c.entry.kind } : {}),
        })),
      });
      done();
    }

    // ---- selling to a vendor --------------------------------------------------

    /**
     * What the vendor pays for one of a thing, if it buys them. A thing of a
     * scripted kind is not taken for the plain thing it looks like, nor the
     * other way about. Where prices follow trade and the vendor sells the
     * thing too, three quarters of what it asks.
     */
    function offerFor(vendor: Being, listing: Listing, thing: Thing): number | undefined {
      const stock = stockOf(listing);
      const sold = waresOf(vendor, listing).find((entry) => isOne(entry, thing));
      if (sold && sold.sell !== undefined && economic(sold))
        return Math.max(1, Math.floor(asking(vendor, sold) * 0.75));
      return sold?.sell ?? stock.alsoBuys.find((entry) => isOne(entry, thing))?.sell;
    }

    /** Whether the vendor would take this thing off the seller, and for how much each. */
    function sellable(
      seller: Being,
      vendor: Being,
      listing: Listing,
      thing: Thing,
    ): number | undefined {
      const pack = seller.pack;
      if (!pack || thing.serial === pack.serial || !thing.isWithin(pack)) return undefined;
      // A container is sold empty or not at all, so nothing is sold by accident inside it.
      if (thing.contents().length > 0) return undefined;
      // A quest item is not for sale (game/quests/ml-quests.ts).
      if (thing.questItem) return undefined;
      // Nor what stays with its owner when they die (blessed, as a new character's things are before Age of Shadows, or insured), nor what cannot be moved.
      if (thing.data['blessed'] === true || thing.data['insured'] === true || !thing.movable)
        return undefined;
      // Nor what is in a trade order's crate (Publish 87; game/features/city-loyalty/city-trades.ts).
      for (let up = thing.container; up && up.serial !== pack.serial; up = up.container)
        if (up.kind === 'trade order crate') return undefined;
      return offerFor(vendor, listing, thing);
    }

    /** "Vendor sell": shows the player which of their things the vendor will buy. */
    function offerToBuy(seller: Being, vendor: Being): void {
      const listing = vendor.shop;
      if (!listing || !seller.isPlayer) return;
      if (scum(seller, vendor)) return sayCliloc(vendor, 501522); // I shall not treat with scum like thee!
      const forbidden = engine.forbidden('sell', seller, vendor);
      if (forbidden !== undefined) return vendor.say(forbidden);

      const offers: { thing: Thing; price: number; name: string }[] = [];
      const look = (inside: Thing, depth: number): void => {
        for (const thing of inside.contents()) {
          const worth = sellable(seller, vendor, listing, thing);
          const price =
            worth === undefined ? undefined : priced('sellPrice', seller, vendor, worth);
          if (price !== undefined && offers.length < MAX_LINES - 1)
            offers.push({ thing, price, name: thing.clientName });
          else if (depth < 16 && thing.isContainer) look(thing, depth + 1);
        }
      };
      const pack = seller.pack;
      if (pack) look(pack, 0);
      if (offers.length === 0) return vendor.say('You have nothing I would be interested in.');
      engine.offerSale(seller, vendor, offers);
    }

    /** The client's answer to the sell window: which things, and how many of each. */
    function sell(seller: Being, vendorSerial: number, offered: readonly TradeLine[]): void {
      const vendor = shard.being(vendorSerial);
      const listing = vendor?.shop;
      if (!vendor || !seller.isPlayer) return;
      const done = (): void => engine.endTrade(seller, vendor);
      if (!listing) return done();
      if (scum(seller, vendor)) return (sayCliloc(vendor, 501522), done()); // I shall not treat with scum like thee!
      if (
        seller.dead ||
        vendor.map !== seller.map ||
        seller.distanceTo(vendor) > DEAL_RANGE ||
        offered.length >= MAX_LINES
      )
        return done();
      if (engine.forbidden('sell', seller, vendor) !== undefined) return done();

      const sold: { itemId: number; amount: number }[] = [];
      const seen = new Set<number>();
      let total = 0;
      for (const line of offered) {
        const thing = shard.thing(line.serial);
        if (!thing || seen.has(thing.serial)) continue;
        seen.add(thing.serial);
        const worth = sellable(seller, vendor, listing, thing);
        const price = worth === undefined ? undefined : priced('sellPrice', seller, vendor, worth);
        const amount = Math.min(thing.amount, Math.floor(line.amount));
        if (price === undefined || !(amount >= 1)) continue;
        total += price * amount;
        // Sold back to a vendor that sells it, it makes it that much cheaper.
        const selling = waresOf(vendor, listing).find((entry) => isOne(entry, thing));
        if (selling && economic(selling)) enter(vendor, selling, 'sold', amount);
        sold.push({ itemId: thing.graphic, amount });
        thing.consume(amount);
      }
      if (sold.length === 0) return done();

      if (total > 0) seller.pack?.add(GOLD, total);
      seller.hear(SOUND_COINS);
      seller.refreshStatus();
      vendor.say(`Here is thy ${total} gold. A pleasure doing business.`);
      engine.announce('vendor.sold', {
        seller: engine.describe(seller),
        vendor: vendor.name,
        vendorSerial: vendor.serial,
        total,
        items: sold,
      });
      done();
    }

    // ---- the bank -------------------------------------------------------------

    function openBank(owner: Being): void {
      if (!owner.isPlayer) return;
      const box = engine.showBankBox(owner);
      // From Time of Legends the box's gold and checks go into the account, which is what the bank holds.
      const accounts = accountGold();
      const counting = accounts?.on() === true && owner.account !== undefined;
      if (counting) accounts.convertBank(owner);
      owner.tell(
        `Bank container has ${box.contents().length} items, ${counting ? balance(owner) : box.gold} gold.`,
      );
      engine.openBank(owner);
      if (counting) accounts.bankActions(owner);
      engine.announce('bank.opened', engine.describe(owner));
    }

    /** A banker asked for someone's bank box: opened, but not to a criminal. */
    function bankFor(owner: Being, banker: Being): void {
      if (bankScum(owner, banker)) return;
      if (owner.criminal) return banker.say('Thou art a criminal and cannot access thy bank box.');
      openBank(owner);
    }

    function withdraw(owner: Being, banker: Being, amount: number): void {
      const pack = owner.pack;
      if (!pack || amount < 1) return;
      if (amount > mine.largestWithdrawal)
        return banker.say('Thou canst not withdraw so much at one time!');
      if (balance(owner) < amount)
        return banker.say('Ah, art thou trying to fool me? Thou hast not so much gold!');
      if (!pack.fits(GOLD, amount)) return banker.say('Your backpack cannot hold anything else.');
      takeFromBank(owner, amount);
      pack.add(GOLD, amount);
      owner.refreshStatus();
      banker.say('Thou hast withdrawn gold from thy account.');
    }

    // ---- what is in the bank: its gold and its checks ---------------------------

    /** The gold and the worth of the checks in a container, however deep. */
    const worthIn = (box: Thing): number =>
      box.gold + checksIn(box).reduce((sum, check) => sum + worthOf(check), 0);

    /** The currency account, from Time of Legends (account-gold.ts). */
    const accountGold = () => use<AccountGold>('account-gold');

    /** What someone has in the bank, checks and all, and from Time of Legends their account's gold. */
    const balance = (owner: Being): number =>
      worthIn(owner.bankBox) + (accountGold()?.balance(owner) ?? 0);

    /** Takes so much from someone's bank: its account's gold first (Time of Legends), then the box's gold, then its checks. False, and nothing taken, if there is not so much. */
    function takeFromBank(owner: Being, amount: number): boolean {
      const box = owner.bankBox;
      if (amount < 0 || balance(owner) < amount) return false;
      let left = amount;
      const accounts = accountGold();
      const fromAccount = Math.min(left, accounts?.balance(owner) ?? 0);
      if (fromAccount > 0 && accounts?.withdraw(owner, fromAccount, 'bank')) left -= fromAccount;
      if (worthIn(box) < left) return false;
      const fromGold = Math.min(left, box.gold);
      if (fromGold > 0) box.takeGold(fromGold);
      left -= fromGold;
      for (const check of checksIn(box)) {
        if (left <= 0) break;
        const worth = worthOf(check);
        if (worth <= left) {
          left -= worth;
          check.remove();
        } else {
          check.set('worth', worth - left);
          left = 0;
        }
      }
      owner.refreshStatus();
      return true;
    }

    /** Gives someone gold back: into their pack if it will hold it, at their feet if not. */
    function giveGold(owner: Being, amount: number): void {
      if (amount <= 0) return;
      const pack = owner.pack;
      if (pack?.fits(GOLD, amount)) pack.add(GOLD, amount);
      else owner.drop(GOLD, amount);
      owner.refreshStatus();
    }

    /**
     * Puts gold into someone's bank: a pile
     * under 5,000, a check for what is more, in checks of a million at most,
     * for as long as the box has room. How much went in.
     */
    function depositInBank(owner: Being, amount: number): number {
      // From Time of Legends, into the account.
      if (amount > 0 && accountGold()?.deposit(owner, Math.floor(amount), 'bank'))
        return Math.floor(amount);
      const box = owner.bankBox;
      let left = Math.floor(amount);
      while (left > 0) {
        const part = left < 5000 ? left : Math.min(left, 1_000_000);
        if (!box.fits(part < 5000 ? GOLD : CHECK, part < 5000 ? part : 1)) break;
        if (part < 5000) box.add(GOLD, part);
        else writeCheck(box, part);
        left -= part;
      }
      owner.refreshStatus();
      return Math.floor(amount) - Math.max(0, left);
    }

    /** "Check 5000": a banker writes a check of so much, into the bank box, from its gold. */
    function writeCheckFor(owner: Being, banker: Being, amount: number): void {
      if (owner.criminal) return banker.say('I will not do business with a criminal!');
      if (amount < 5000)
        return banker.say('We cannot create checks for such a paltry amount of gold!');
      if (amount > 1_000_000)
        return banker.say('Our policies prevent us from creating checks worth that much!');
      const box = owner.bankBox;
      if (!box.fits(CHECK, 1))
        return banker.say("There's not enough room in your bankbox for the check!");
      if (box.gold < amount)
        return banker.say('Ah, art thou trying to fool me? Thou hast not so much gold!');
      box.takeGold(amount);
      writeCheck(box, amount);
      banker.say(`Into your bank box I have placed a check in the amount of: ${amount}`);
      engine.announce('bank.check', { ...engine.describe(owner), amount });
    }

    /** What any vendor in the world asks for one of a thing, by its graphic and scripted kind: the least of them; nothing if none sells it. */
    function priceOf(graphic: number, kind?: string): number | undefined {
      let least: number | undefined;
      for (const vendor of engine.creatures()) {
        const listing = vendor.shop;
        if (!listing) continue;
        for (const entry of waresOf(vendor, listing)) {
          if (entry.graphic !== graphic || entry.kind !== kind) continue;
          least = Math.min(least ?? Infinity, entry.price);
        }
      }
      return least;
    }

    provide('trade', {
      heard,
      showMenu,
      chooseMenu,
      buy,
      sell,
      priceOf,
      balance,
      takeFromBank,
      depositInBank,
    });
  },
  'Buying from and selling to shopkeepers, and the bank.',
);
