import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { CITIES, type CityKey } from '../city-loyalty/_data.ts';
import type { SeasonalEvent } from '../seasonal-events/_data.ts';
import { WATER_LAND, isWaterStatic } from '../../world/_ships.ts';
import {
  BEACON_CANNONS,
  BEACON_CANNON_GRAPHICS,
  BEACON_GRAPHIC,
  BEACON_HITS,
  BEACON_LAMP,
  BEACON_PARTS,
  BEACON_REWARD_RANGE,
  BEACON_SHOT,
  CARGO_GRAPHICS,
  BEACON_SPAWN,
  BEACON_Z,
  CAPTAIN_CARGO_CHANCE,
  CARGO_CHANCE,
  CARGO_LOVE,
  CLEAR,
  DOUBLOON_CAP,
  FIRE_SECONDS,
  GOODS,
  GUNNER_BEHIND,
  GUNNER_KINDS,
  HOLD_CARGO,
  HULL_SHARE,
  MERCHANT_KIND,
  MERCHANT_SPOT,
  MOST_SPAWN,
  MYTHICAL_HUE,
  NEAR_STRIKER,
  PIRATE_SHIELD_RECIPE,
  PLACE_TRIES,
  QUALITIES,
  QUALITY,
  REWARDS,
  SHIP_NAMES,
  SINK_SECONDS,
  SINK_STEPS,
  SPAWN_CHECK_SECONDS,
  SPAWN_RANGE,
  SPAWN_SECONDS,
  TREASURY_OTHER,
  TREASURY_OWN,
  ZONES,
  beaconLine,
  qualityOf,
  type Cargo,
  type CargoQuality,
} from './_data.ts';
import {
  confirmSheet,
  confirmThen,
  itemLore,
  previews,
  windowKind,
  type ConfirmOptions,
} from '../../_ui/index.ts';
import {
  claimQuestion,
  showRewardsList,
  showTurnIn,
  tradePreviews,
  type RewardRow,
} from '../_turn-in.ts';

// ---- the windows --------------------------------------------------------------------------------

const SELL_WINDOW = windowKind(0x7f76, import.meta.url, 'cargo sold to the Black Market');
const MARKET_WINDOW = windowKind(0x7f77, import.meta.url, "the Black Market's pirate loot");
const BUY_WINDOW = windowKind(0x7f78, import.meta.url, 'pirate loot bought');
const TRITON_WINDOW = windowKind(0x7f79, import.meta.url, 'a Triton statue redeemed');

/** Pirate loot as the Black Market's list shows it. */
const REWARD_ROWS: readonly RewardRow<string>[] = REWARDS.map((one) => ({
  key: one.key,
  graphic: one.graphic,
  ...(one.hue ? { hue: one.hue } : {}),
  name: one.name,
  cost: one.cost,
}));
const SELL = { title: { cliloc: 1158912 }, verb: 'Sell' }; // Sell Maritime Trade Cargo
const MARKET = {
  title: { cliloc: 1158918 }, // Maritime Black Market
  verb: 'Buy',
  balance: (doubloons: number) => `Your Doubloons: ${doubloons.toLocaleString('en')}`, // 1158916
};
const buyOf = (reward: { name: string; cost: number; graphic: number; hue?: number }) =>
  claimQuestion({
    kind: BUY_WINDOW,
    title: 'Buy this?',
    text: `${reward.name} costs ${reward.cost.toLocaleString('en')} doubloons.`,
    reward,
  });
const tritonQuestion: ConfirmOptions = {
  title: 'Claim your pet?',
  text: 'The statue will become a Triton who serves you.',
  item: { graphic: 0xa2d8, hue: 2713 },
  kind: TRITON_WINDOW,
};
/** The mysterious statue's lore, to a grandmaster carpenter (the game's own window). */
const statueLore = () =>
  itemLore({
    at: [100, 100],
    item: { graphic: 0xa2c6, x: 35 },
    title: { cliloc: 1158935 }, // Mysterious Statue
    subtitle: { cliloc: 1158936 }, // Purchased from a Pirate Merchant
    body: { cliloc: 1158937, color: 0xc63 },
  });

tradePreviews('rising tide black market', {
  turnIn: { ...SELL, graphics: CARGO_GRAPHICS, kind: SELL_WINDOW },
  rewards: { ...MARKET, rewards: REWARD_ROWS, kind: MARKET_WINDOW },
  claim: (reward) => buyOf({ ...reward, name: typeof reward.name === 'string' ? reward.name : '' }),
  description:
    "Rising Tide's Black Market Merchant: maritime trade cargo sold for doubloons, his pirate loot bought with them.",
  file: import.meta.url,
});
previews(
  'triton statue',
  { 'redeemed?': () => confirmSheet(tritonQuestion) },
  {
    description: "Rising Tide's Triton statue: redeeming it for the pet it holds is asked first.",
    file: import.meta.url,
  },
);
previews(
  'mysterious statue',
  { 'its lore': statueLore },
  {
    description: "Rising Tide's mysterious statue: its lore, told to a grandmaster carpenter.",
    file: import.meta.url,
  },
);

/**
 * Rising Tide, from Endless Journey (Publish 104, 19 March 2019: "Players
 * fight ships and a fortified plunderbeacon to recover Maritime Trade Cargo.
 * Cargo can be sold to the Pirate Merchant on Buc's Den for doubloons, or
 * delivered to a City Trade minister to fund the city's treasury"), with the
 * Black Market's rewards of its months and of Publish 110's "Pirates Life"
 * (16 March 2021).
 *
 * - **The plunderbeacons.** "The Guild ... has deployed Plunderbeacons on
 *   most of Britannia's major shipping routes": five in the waters south of
 *   Britannia on each of Felucca and Trammel and three in each of four
 *   stretches about the Tokuno Islands (_data.ts), each in deep water
 *   with fifteen tiles clear about it, put back a minute after one is sunk.
 *   Each is built of its pieces about a lighthouse, the beacon, of 70,000 hit
 *   points struck as a creature is (game/combat/damageable.ts). Eight blundercannons
 *   along its north and south sides each have an orc gunner behind them, who
 *   never moves; three culverins face each of east and west. While any
 *   gunner lives, every cannon fires every two seconds at a player's galleon
 *   in its way that is not severely damaged (a seventh of 5,000 to its hull;
 *   "those 25 pounders hit hard!"), and the beacon takes no harm ("Guardians
 *   must be removed first"). Its creatures, water elementals, sea serpents
 *   and deep sea serpents, five at most, come all five as a player first
 *   draws near and thirty to sixty seconds apart after, about it or about
 *   whoever last struck it, each keeping within ten tiles of where it came. Sunk ("ships can use cannon
 *   broadsides to sink the structure", game/world/cannons.ts), each who struck it from
 *   within twenty tiles has a Mythical cargo (1158907); it sinks a step every
 *   three seconds and is gone, its gunners and creatures with it.
 * - **Maritime trade cargo** (features/rising-tide/items.ts): one time in ten from one
 *   of a beacon's gunners or creatures to the slayer (1158907); from the
 *   pirates' and merchants' ships, one time in ten from a crewman's corpse and
 *   a third from a captain's, two in each hold (an Orc ship's three, half the
 *   time four: game/features/npc-ships/index.ts). Grandmaster mostly, Exalted till a third and
 *   Legendary one time in twenty; Mythical from a beacon alone. Each is of one
 *   of eight goods and bound for one of the nine loyalty cities.
 * - **The Black Market Merchant**, "the Pirate", outside Buccaneer's Den's
 *   bank on Felucca and Trammel, buys it (1158912, "Sell Maritime Trade
 *   Cargo"): 100 to 200 doubloons a Grandmaster's, 500 to 600 an Exalted's,
 *   1,000 to 1,100 a Legendary's and 10,000 a Mythical's (1158910, "You have
 *   ~1_COUNT~ doubloons!"). "He caps your doubloon balance at 300,000": he
 *   buys no more until some are spent. "Buy Pirate Loot" (1158913), or a
 *   double-click, lists his rewards (1158918, 1158916, 1158917), each paid for
 *   once it is in the pack. They are kept on each character.
 * - **The minister.** A City Trade minister's crate takes cargo (game/features/city-loyalty/city-trades.ts):
 *   a thousand times its doubloons in gold to the treasury of the city it is
 *   bound for, five hundred to another's; and fifty points of love.
 * - **The rewards** (the merchant's page; _data.ts): its months'
 *   titles (Powder Monkey, Botswain, Sailing Master, Quartermaster), the wood
 *   carving named after a famous ship or one of the shard's, the shoulder
 *   parrot named for its buyer, the blundercannon (game/world/cannons.ts), the
 *   decorative dragon cannon (game/housing/addons.ts), the mysterious statue, the Triton,
 *   the pirate wall map and the Whips of Plundering; and Publish 110's
 *   Fellowship medallions, pirate chest, peculiar coconut, titles (Landlubber,
 *   Sea Wasp, First Mate, Pirate Lord), Hook's treasure map, orchids, the
 *   Pirate Shield's recipe and Hook's Shield. Every one is had in Endless
 *   Journey, as by the era's end.
 *
 * It runs while the "Rising Tide" setting says: on (the default, as it
 * stayed on) or off. While it runs the merchant stands and the beacons are
 * kept; when it stops they are taken away. Staff: "[risingtide", the
 * panel's World page, POST /api/world/rising-tide.
 *
 * Not followed from the reference servers: the reward items kept in the
 * merchant's pack, where a thief could take them; a Mythical cargo to one
 * damager at random, half the time (the other gives one to each); no
 * doubloon cap; Hook's treasure map as a thing of their own (the page lists
 * it, "not yet active").
 *
 * Told: rising-tide.cargo, .sold, .donated, .reward, .beacon (placed),
 * .sunk, .placed, .removed. Kept: each player's doubloons (on the
 * character), the beacons and the merchant's spawners (the store). Offered
 * as "rising-tide".
 */

export interface RisingTide {
  running(): boolean;
  makeCargo(cargo: Thing): void;
  cargoName(cargo: Thing): TooltipLine | undefined;
  cargoTooltip(cargo: Thing): TooltipLine[];
  /** Makes a cargo into a container (or a pack): of a quality, if said, else one at random. */
  giveCargo(into: Thing, quality?: CargoQuality): Thing | undefined;
  /** A pirate's or merchant's hold stocked with its cargo, while the event runs: how many. */
  stockHold(hold: Thing, orc: boolean): number;
  /** A cargo dropped in a City Trade minister's crate: true if it was taken. */
  donateCargo(crate: Thing, city: CityKey, cargo: Thing, by: Being): boolean;
  sellCargo(merchant: Being, by: Being): void;
  showRewards(merchant: Being, by: Being): void;
  claim(by: Being, key: string): Thing | undefined;
  make(into: Thing, key: string, by?: Being): Thing | undefined;
  doubloonsOf(saved: Readonly<Record<string, unknown>>): number;
  useTitleDeed(deed: Thing, by: Being): void;
  flyParrot(parrot: Thing, by: Being): void;
  readStatue(statue: Thing, by: Being): void;
  redeemTriton(statue: Thing, by: Being): void;
  usePirateChest(chest: Thing, by: Being): void;
  menu(
    viewer: Being,
    target: Being,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  beingTooltip(who: Being): readonly TooltipLine[];
  /** Asked by "damageable": a blow at a beacon, and its fall. */
  struck(thing: Thing, by: Being | undefined, amount: number): number;
  destroyed(thing: Thing, by: Being | undefined): void;
  place(): number;
  remove(): number;
  /** Puts out a beacon in a zone (by its key) or at a spot: its id. */
  raiseBeacon(zone: string, at?: Required<Spot>): string | undefined;
  status(): unknown;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
  seasonalEvent(): SeasonalEvent;
}

interface Kept {
  doubloons?: number;
}
interface BeaconCannon {
  serial: number;
  facing: number;
  range: number;
  gunner?: number;
}
interface Beacon {
  id: string;
  zone: string;
  map: number;
  x: number;
  y: number;
  /** The lighthouse, struck as a creature is. */
  beacon: number;
  things: number[];
  cannons: BeaconCannon[];
  spawn: number[];
  /** Harm done to it, by whom. */
  harm: Record<string, number>;
  lastStriker?: number;
  /** When the next of its creatures may come (ms). */
  nextSpawn: number;
  /** Its first five creatures have come. */
  woken?: boolean;
  sinking?: boolean;
}
interface Placed {
  spawners: number[];
}
interface Pets {
  adopt(creature: Creature, master: Being): void;
  handsFull(master: Being): number;
  slotsOf(creature: Being): number;
  hands: number;
}
interface Loyalty {
  awardLove(who: Being, city: CityKey, amount: number, tell?: boolean): void;
  addToTreasury(city: CityKey, gold: number, by?: Being): void;
}
interface Damageable {
  make(thing: Thing, options: { hits: number; owner: string }): void;
  hitsOf(thing: Thing): { hits: number; hitsMax: number } | undefined;
}
interface Boats {
  find(serialOrPart: number): number | undefined;
  describe(ship: number): Record<string, unknown> | undefined;
  shipInfo(ship: number): { owner: number; type: { sort: string } } | undefined;
  damage(ship: number, amount: number, by?: Being): void;
  status(): { ships?: { name?: string | null }[] } | unknown;
}

const KEPT = 'risingTide';
const SECOND = 1000;
const FELUCCA = 0;
const TRAMMEL = 1;
const CORPSE = 0x2006;
/** How far from where it came one of a beacon's sea creatures keeps. */
const SPAWN_HOME = 10;
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const oneOf = <T>(list: readonly T[]): T => list[random(list.length)]!;
const bare = (kind: string): string => kind.replaceAll(' ', '').toLowerCase();

export default system(
  'rising-tide',
  ({ engine, shard, store, settings, provide, use, command, every, after, onDeath, onHandle }) => {
    const mine = settings({
      running: {
        label: 'Rising Tide',
        help: "Endless Journey's Rising Tide (Publish 104): while it runs, plunderbeacons stand in the seas, maritime trade cargo is found on the pirates' and merchants' ships and the beacons, and the Black Market Merchant at Buccaneer's Den buys it for doubloons and sells his rewards. On, as it stayed in the game, or off.",
        type: 'choice',
        default: 'on',
        options: ['off', 'on'],
      },
    });
    const ej = (): boolean => engine.era.atLeast('ej');
    // On or off, with no season: not the scheduler's, which keeps the seasons of a part of each year.
    const running = (): boolean => ej() && mine.running === 'on';
    /** The time in the world outside, in milliseconds: what is kept by it (a parrot's rest, a flight's end, a beacon's next creature) holds over a restart. */
    const now = (): number => engine.wallClock() * SECOND;
    const emit = (type: string, data: Record<string, unknown>): void => shard.emit(type, data);
    const boats = (): Boats | undefined => use<Boats>('boats');
    const damageable = (): Damageable | undefined => use<Damageable>('damageable');

    // ---- doubloons ------------------------------------------------------------------------------

    const kept = (saved: Readonly<Record<string, unknown>>): Kept =>
      (saved[KEPT] as Kept | undefined) ?? {};
    const doubloonsOf = (saved: Readonly<Record<string, unknown>>): number =>
      kept(saved).doubloons ?? 0;
    const setDoubloons = (who: Being, doubloons: number): void =>
      who.save(KEPT, doubloons > 0 ? { ...kept(who.saved), doubloons } : undefined);

    // ---- cargo ------------------------------------------------------------------------------------

    const cargoOf = (thing: Thing): Cargo | undefined => {
      const cargo = thing.data['cargo'];
      return cargo && typeof cargo === 'object' ? (cargo as Cargo) : undefined;
    };
    const isCargo = (thing: Thing): boolean => thing.kind === 'maritime trade cargo';
    function setCargo(thing: Thing, cargo: Cargo): void {
      thing.set('cargo', cargo);
      thing.setHue(
        cargo.quality === 'mythical'
          ? MYTHICAL_HUE
          : (GOODS.find((one) => one.key === cargo.goods)?.hue ?? 0),
      );
    }
    /** A new cargo, of a quality at random (or as said), its goods and city at random. */
    function makeCargo(thing: Thing, quality?: CargoQuality): void {
      setCargo(thing, {
        quality: quality ?? qualityOf(Math.random()),
        goods: oneOf(GOODS).key,
        city: oneOf(CITIES).key,
      });
    }
    function cargoName(thing: Thing): TooltipLine | undefined {
      const cargo = cargoOf(thing);
      const city = CITIES.find((one) => one.key === cargo?.city);
      return city ? { cliloc: 1158906, args: `#${city.nameCliloc}` } : undefined; // Maritime Trade Cargo Destined for ~1_CITY~
    }
    function cargoTooltip(thing: Thing): TooltipLine[] {
      const cargo = cargoOf(thing);
      const goods = GOODS.find((one) => one.key === cargo?.goods);
      return cargo && goods
        ? [{ cliloc: QUALITY[cargo.quality].cliloc, args: `#${goods.cliloc}` }]
        : [];
    }
    function giveCargo(into: Thing, quality?: CargoQuality): Thing | undefined {
      const made = into.add('maritime trade cargo', 1, { apart: true });
      if (!made) return undefined;
      if (quality) makeCargo(made, quality);
      emit('cargo', { into: into.serial, cargo: made.serial, quality: cargoOf(made)?.quality });
      return made;
    }
    /** To someone: in their pack, or at their feet. */
    function cargoTo(who: Being, quality?: CargoQuality): Thing | undefined {
      const made =
        (who.pack ? giveCargo(who.pack, quality) : undefined) ??
        who.drop('maritime trade cargo', 1);
      if (made && quality && cargoOf(made)?.quality !== quality) makeCargo(made, quality);
      if (made) who.tellCliloc(1158907); // You recover maritime trade cargo!
      return made;
    }
    function stockHold(hold: Thing, orc: boolean): number {
      if (!running()) return 0;
      const count = HOLD_CARGO + (orc ? 1 + (Math.random() < 0.5 ? 1 : 0) : 0);
      let made = 0;
      for (let i = 0; i < count; i++) if (giveCargo(hold)) made++;
      return made;
    }

    function donateCargo(crate: Thing, city: CityKey, thing: Thing, by: Being): boolean {
      const cargo = cargoOf(thing);
      if (!ej() || !cargo || !isCargo(thing)) return false;
      const loyalty = use<Loyalty>('city-loyalty');
      const [least, most] = QUALITY[cargo.quality].doubloons;
      const worth = between(least, most) * (cargo.city === city ? TREASURY_OWN : TREASURY_OTHER);
      thing.remove();
      loyalty?.addToTreasury(city, worth, by);
      loyalty?.awardLove(by, city, CARGO_LOVE);
      emit('donated', {
        ...engine.describe(by),
        city,
        bound: cargo.city,
        quality: cargo.quality,
        gold: worth,
      });
      return true;
    }

    // ---- the Black Market Merchant ----------------------------------------------------------

    const isMerchant = (who: Being): boolean =>
      !who.isPlayer && bare(who.kind ?? '') === MERCHANT_KIND;
    const cargoIn = (by: Being): Thing[] =>
      (by.pack?.contents() ?? []).filter((thing) => isCargo(thing) && cargoOf(thing));

    function sellCargo(merchant: Being, by: Being): void {
      if (!running() || by.dead || !by.isPlayer) return;
      const found = cargoIn(by);
      if (found.length === 0) return void by.tellCliloc(1158911, merchant); // Bring me maritime trade cargo and I will pay you in doubloons!
      if (doubloonsOf(by.saved) >= DOUBLOON_CAP)
        return void by.tell(
          `You hold the most doubloons I keep for anyone, ${DOUBLOON_CAP.toLocaleString('en')}: buy something before you sell me more cargo.`,
        );
      showTurnIn(by, {
        kind: SELL_WINDOW,
        ...SELL,
        things: () =>
          running() && !by.dead && by.isPlayer && doubloonsOf(by.saved) < DOUBLOON_CAP
            ? cargoIn(by)
            : undefined,
        name: (thing) =>
          `${cargoOf(thing)!.quality} cargo for ${CITIES.find((one) => one.key === cargoOf(thing)!.city)?.name ?? '?'}`,
        hand: (thing) => {
          if (!thing.exists || !thing.isWithin(by.pack!)) return false;
          if (merchant.gone || by.distanceTo(merchant) > 7) {
            by.tellCliloc(500446); // That is too far away.
            return false;
          }
          const cargo = cargoOf(thing)!;
          const [least, most] = QUALITY[cargo.quality].doubloons;
          const had = doubloonsOf(by.saved);
          if (had >= DOUBLOON_CAP) {
            sellCargo(merchant, by);
            return false;
          }
          const doubloons = Math.min(DOUBLOON_CAP, had + between(least, most));
          thing.remove();
          setDoubloons(by, doubloons);
          by.tellCliloc(1158910, undefined, { args: String(doubloons) }); // You have ~1_COUNT~ doubloons!
          emit('sold', { ...engine.describe(by), quality: cargo.quality, doubloons });
          if (cargoIn(by).length === 0) return false;
          // At the cap now: he says so, and takes no more.
          if (doubloons >= DOUBLOON_CAP) {
            sellCargo(merchant, by);
            return false;
          }
          return true;
        },
      });
    }

    function showRewards(merchant: Being, by: Being): void {
      if (!by.isPlayer || by.dead || by.distanceTo(merchant) > 5 || !ej()) return;
      showRewardsList<string>(by, {
        kind: MARKET_WINDOW,
        view: () => {
          const doubloons = doubloonsOf(by.saved);
          return {
            title: MARKET.title,
            verb: MARKET.verb,
            points: doubloons,
            balance: MARKET.balance(doubloons),
            rewards: REWARD_ROWS,
          };
        },
        chosen: (key) => {
          const reward = REWARDS.find((one) => one.key === key);
          if (!reward) return;
          confirmThen(by, buyOf(reward), (yes) => {
            if (yes && !merchant.gone && by.distanceTo(merchant) <= 7) claim(by, reward.key);
          });
        },
      });
    }

    /** A ship's name, one of the shard's named ships or one of the famous ones. */
    function shipName(): string {
      const ships =
        (boats()?.status() as { ships?: { name?: string | null }[] } | undefined)?.ships ?? [];
      const names = ships.flatMap((one) =>
        typeof one.name === 'string' && one.name ? [one.name] : [],
      );
      return oneOf(names.length > 0 ? names : SHIP_NAMES);
    }

    function make(into: Thing, key: string, by?: Being): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !into.fits(reward.graphic, 1)) return undefined;
      const made = into.add(reward.kind, 1, { apart: true });
      if (!made) return undefined;
      if (reward.title !== undefined) made.set('title', reward.title);
      if (reward.kind === 'decorative wood carving') made.set('shipName', shipName());
      if (reward.kind === 'shoulder parrot' && by) {
        const name = by.name;
        made.set('master', `${name}${/[sz]$/i.test(name) ? "'" : "'s"}`);
      }
      if (reward.kind === 'recipe scroll') made.set('recipe', PIRATE_SHIELD_RECIPE);
      return made;
    }

    function claim(by: Being, key: string): Thing | undefined {
      const reward = REWARDS.find((one) => one.key === key);
      if (!reward || !ej()) return undefined;
      const had = doubloonsOf(by.saved);
      if (had < reward.cost) return void by.tellCliloc(1073122); // You don't have enough points for that!
      const made = by.pack ? make(by.pack, key, by) : undefined;
      if (!made) return void by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
      setDoubloons(by, had - reward.cost);
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      by.sound(0x5a7);
      emit('reward', { ...engine.describe(by), reward: key, cost: reward.cost });
      return made;
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (!ej() || !isMerchant(target) || !viewer.isPlayer || viewer.dead) return [];
      return [
        {
          cliloc: 1158912, // Sell Maritime Trade Cargo
          range: 2,
          enabled: running() && cargoIn(viewer).length > 0,
          run: () => sellCargo(target, viewer),
        },
        { cliloc: 1158913, range: 2, run: () => showRewards(target, viewer) }, // Buy Pirate Loot
      ];
    }
    const beingTooltip = (who: Being): readonly TooltipLine[] =>
      ej() && isMerchant(who) ? [{ cliloc: 1158914 }] : []; // Maritime Black Market Merchant

    // ---- the rewards' uses -------------------------------------------------------------------

    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return void by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const title = Number(deed.data['title'] ?? 0);
      if (!title) return;
      const titles = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      const held = Array.isArray(by.saved['rewardTitles'])
        ? (by.saved['rewardTitles'] as number[])
        : [];
      const granted = titles
        ? titles.grantTitle(by, title)
        : !held.includes(title) && (by.save('rewardTitles', [...held, title]), true);
      if (!granted) return void by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: `#${title}` }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    }

    /**
     * Parrots in flight: who each flew from, and when it comes back (ms).
     * Kept, so that one in the air at a restart, or whose master has left the
     * game, comes back to them still.
     */
    interface Flight {
      parrot: number;
      from: number;
      until: number;
    }
    const flights = (): Flight[] => store.get<Flight[]>('flights') ?? [];
    const keepFlights = (list: Flight[]): void =>
      list.length > 0 ? store.set('flights', list) : store.delete('flights');
    const PARROT = 0xa2ca;
    const PARROT_FLYING = 0xa2cc;
    const OUTER_TORSO = 22;
    function flyParrot(parrot: Thing, by: Being): void {
      const onBack = by
        .worn()
        .some(({ thing, layer }) => thing.serial === parrot.serial && layer === OUTER_TORSO);
      if (!onBack) return void by.tellCliloc(1158957); // Your parrot can't fly here.
      if (Number(parrot.data['restsUntil'] ?? 0) > now()) return void by.tellCliloc(1158956); // Your parrot is too tired to fly right now.
      const seconds = between(3, 5);
      keepFlights([
        ...flights().filter((one) => one.parrot !== parrot.serial),
        { parrot: parrot.serial, from: by.serial, until: now() + seconds * SECOND - 50 },
      ]);
      parrot.place({ map: by.map, x: by.x, y: by.y, z: by.z + 15 });
      parrot.setFixed(true);
      engine.setGraphic(parrot, PARROT_FLYING);
      after(seconds, landParrots);
    }
    /** Each parrot whose flight is over comes back; one whose master is not in the game waits in the air for them. */
    function landParrots(): void {
      const all = flights();
      const still = all.filter((flight) => flight.until > now() || !land(flight));
      if (still.length !== all.length) keepFlights(still);
    }
    /** True once the flight is over for good: landed, or the parrot is no more. */
    function land(flight: Flight): boolean {
      const parrot = shard.thing(flight.parrot);
      if (!parrot?.exists) return true;
      const who = shard.being(flight.from);
      if (!who || who.gone) {
        // A master who is away is waited for; one who is no more is not, and the parrot comes down where it is.
        if (who || engine.character(flight.from)) return false;
        parrot.setFixed(false);
        engine.setGraphic(parrot, PARROT);
        return true;
      }
      parrot.setFixed(false);
      engine.setGraphic(parrot, PARROT);
      parrot.set('restsUntil', now() + 120 * SECOND);
      // Back on the shoulder, or in the pack if something is worn there now.
      if (!who.worn().some(({ layer }) => layer === OUTER_TORSO) && who.putOn(parrot, OUTER_TORSO))
        return true;
      if (who.pack) parrot.putIn(who.pack);
      return true;
    }
    every(10, landParrots);

    function readStatue(statue: Thing, by: Being): void {
      const spot = statue.spot;
      if (!statue.holder?.is(by) && (!spot || statue.map !== by.map || by.distanceTo(spot) > 2))
        return;
      if (by.skill('Carpentry') < 100) {
        by.tellCliloc(1157693, by, { args: 'Carpentry', hue: 0x47e }); // *You lack the required ~1_SKILL~ skill to make anything of it.*
        return by.sound(by.female ? 0x31f : 0x42f);
      }
      void statueLore().show(by);
      by.sound(by.female ? 0x30b : 0x41a);
      by.tellCliloc(1157722, by, { args: 'Carpentry', hue: 0x47e }); // *Your proficiency in ~1_SKILL~ reveals more about the item*
    }

    function redeemTriton(statue: Thing, by: Being): void {
      if (!inPack(statue, by)) return void by.tellCliloc(1010095); // This must be on your person to use.
      if (by.skill('Animal Taming') < 100)
        return void by.tellCliloc(1158959, undefined, { args: '100' }); // ~1_SKILL~ Animal Taming skill is required to redeem this pet.
      confirmThen(by, tritonQuestion, (yes) => {
        if (!yes || !statue.exists || !inPack(statue, by) || by.dead) return;
        const pets = use<Pets>('pets');
        const made = engine.makeCreature('triton', { map: by.map, x: by.x, y: by.y, z: by.z }, 0);
        if (!pets || !made) return;
        if (pets.handsFull(by) + pets.slotsOf(made) > pets.hands) {
          engine.remove(made);
          return by.tellCliloc(1049607); // You have too many followers to control that creature.
        }
        pets.adopt(made as Creature, by);
        if (made.masterSerial !== by.serial) return engine.remove(made);
        statue.remove();
        emit('triton', { ...engine.describe(by), pet: made.serial });
      });
    }

    /** The pirate chest: shut 0xA639 (or 0xA63A the other way), open 0xA63B (0xA63C), its treasure showing while it stands locked down or secured. */
    const CHEST_OPEN: Readonly<Record<number, number>> = { 0xa639: 0xa63b, 0xa63a: 0xa63c };
    const CHEST_TREASURE: Readonly<Record<number, number>> = { 0xa639: 0xa63d, 0xa63a: 0xa63e };
    function usePirateChest(chest: Thing, by: Being): void {
      const spot = chest.spot;
      if (
        !chest.holder?.is(by) &&
        !chest.isWithin(by.pack!) &&
        (!spot || chest.map !== by.map || by.distanceTo(spot) > 2)
      )
        return void by.tellCliloc(500446); // That is too far away.
      const shut = Object.entries(CHEST_OPEN).find(([, open]) => open === chest.graphic)?.[0];
      const treasure = shard.thing(Number(chest.data['treasure'] ?? 0));
      if (shut !== undefined) {
        engine.setGraphic(chest, Number(shut));
        if (treasure?.exists) treasure.remove();
        chest.set('treasure', undefined);
      } else if (CHEST_OPEN[chest.graphic] !== undefined) {
        const was = chest.graphic;
        engine.setGraphic(chest, CHEST_OPEN[was]!);
        const fixed =
          !chest.holder &&
          spot &&
          (typeof chest.data['lockedDown'] === 'number' || chest.data['secure'] !== undefined);
        if (fixed) {
          const shown = shard.create(CHEST_TREASURE[was]!, {
            map: chest.map ?? 0,
            x: spot.x,
            y: spot.y,
            z: (spot.z ?? 0) + 1,
          });
          if (shown) {
            shown.setFixed(true);
            chest.set('treasure', shown.serial);
          }
        }
      }
      by.lookIn(chest);
    }
    /** A pirate chest taken up shuts, and its treasure goes: it shows only where the chest stands locked down or secured. */
    onHandle((_by, thing, how) => {
      if (how !== 'lift' || thing.kind !== 'pirate chest') return;
      const shut = Object.entries(CHEST_OPEN).find(([, open]) => open === thing.graphic)?.[0];
      if (shut !== undefined) engine.setGraphic(thing, Number(shut));
      const treasure = shard.thing(Number(thing.data['treasure'] ?? 0));
      if (treasure?.exists) treasure.remove();
      if (thing.data['treasure'] !== undefined) thing.set('treasure', undefined);
    });

    // ---- the plunderbeacons --------------------------------------------------------------------

    const beacons = (): Beacon[] => store.get<Beacon[]>('beacons') ?? [];
    const saveBeacons = (list: Beacon[]): void =>
      list.length > 0 ? store.set('beacons', list) : store.delete('beacons');
    const beaconById = (id: string): Beacon | undefined => beacons().find((one) => one.id === id);
    const update = (beacon: Beacon): void =>
      saveBeacons(beacons().map((one) => (one.id === beacon.id ? beacon : one)));
    const beaconOfThing = (thing: Thing): Beacon | undefined =>
      beacons().find((one) => one.beacon === thing.serial);
    const alive = (serial: number | undefined): Being | undefined => {
      const who = serial === undefined ? undefined : shard.being(serial);
      return who && !who.dead && !who.gone ? who : undefined;
    };
    /**
     * A beacon's gunner or creature by the serial kept of it: only one that bears the beacon's mark. They
     * are kept through a restart; a serial kept from a start before creatures were kept may be another's,
     * who bears no mark.
     */
    const ofBeacon = (serial: number | undefined, beacon: Beacon): Creature | undefined => {
      const who = shard.creature(serial);
      return who && !who.dead && !who.gone && who.data['plunderbeacon'] === beacon.id
        ? who
        : undefined;
    };
    const gunnersAlive = (beacon: Beacon): boolean =>
      beacon.cannons.some((cannon) => ofBeacon(cannon.gunner, beacon) !== undefined);
    /** A gunner behind a beacon's great cannon, who keeps to it. */
    function man(id: string, at: Required<Spot> & { map: number }): Creature | undefined {
      const gunner = engine.makeCreature(bare(oneOf(GUNNER_KINDS)), at, 0);
      if (!gunner) return undefined;
      gunner.data['cantWalk'] = true;
      gunner.data['plunderbeacon'] = id;
      use<{ soulbind?(creature: Creature): void }>('forsaken-foes')?.soulbind?.(gunner);
      return gunner;
    }
    /**
     * As the server comes up: gunners and creatures are kept, and stand as they stood. One that is gone all
     * the same (from a start before creatures were kept) is made again: a gunner at his cannon (one slain is
     * no longer kept), and a beacon whose creatures are gone wakes afresh, all five coming at once.
     */
    function manAgain(): void {
      for (const beacon of beacons()) {
        if (beacon.sinking) continue;
        let changed = false;
        const cannons = beacon.cannons.map((cannon) => {
          if (cannon.gunner === undefined || ofBeacon(cannon.gunner, beacon)) return cannon;
          changed = true;
          const spot = shard.thing(cannon.serial)?.spot;
          const [bx, by] = GUNNER_BEHIND[cannon.facing] ?? [0, 0];
          const gunner = spot
            ? man(beacon.id, { map: beacon.map, x: spot.x + bx, y: spot.y + by, z: spot.z ?? 0 })
            : undefined;
          const { gunner: _gone, ...rest } = cannon;
          return gunner ? { ...rest, gunner: gunner.serial } : rest;
        });
        const living = beacon.spawn.filter((serial) => ofBeacon(serial, beacon));
        if (living.length !== beacon.spawn.length) changed = true;
        if (changed)
          update({
            ...beacon,
            cannons,
            spawn: living,
            ...(living.length !== beacon.spawn.length ? { woken: false } : {}),
          });
      }
    }
    const mapOpen = (map: number): boolean =>
      engine.maps().some((one) => one.id === map && one.open);

    /** Deep water at a tile, with nothing on it. */
    function openWater(map: number, x: number, y: number): boolean {
      const ground = engine.groundAt({ map, x, y });
      if (!ground) return false;
      const water = WATER_LAND.has(ground.land) || ground.fixtures.some(isWaterStatic);
      if (!water || ground.fixtures.some((id) => !isWaterStatic(id))) return false;
      return engine.houseAt({ map, x, y }) === undefined;
    }
    /** A place for a beacon in a zone: deep water fifteen tiles across, clear of ships and players. */
    function placeIn(zone: (typeof ZONES)[number]): Required<Spot> | undefined {
      const [rx, ry, w, h] = zone.rect;
      for (let i = 0; i < PLACE_TRIES; i++) {
        const x = rx + CLEAR + random(Math.max(1, w - CLEAR * 2));
        const y = ry + CLEAR + random(Math.max(1, h - CLEAR * 2));
        let clear = true;
        for (let dx = -CLEAR; dx <= CLEAR && clear; dx++)
          for (let dy = -CLEAR; dy <= CLEAR && clear; dy++)
            if (!openWater(zone.map, x + dx, y + dy)) clear = false;
        if (!clear) continue;
        const near = shard
          .players()
          .some(
            (one) =>
              one.map === zone.map &&
              Math.abs(one.x - x) <= CLEAR &&
              Math.abs(one.y - y) <= CLEAR &&
              !one.isStaff,
          );
        if (!near) return { map: zone.map, x, y, z: BEACON_Z };
      }
      return undefined;
    }

    function raiseBeacon(zoneKey: string, at?: Required<Spot>): string | undefined {
      if (!ej()) return undefined;
      const zone = ZONES.find((one) => one.key === zoneKey);
      const spot = at ?? (zone && mapOpen(zone.map) ? placeIn(zone) : undefined);
      if (!spot) return undefined;
      const things: number[] = [];
      const piece = (graphic: number, dx: number, dy: number, dz: number): Thing | undefined => {
        const where = { map: spot.map, x: spot.x + dx, y: spot.y + dy, z: spot.z + dz };
        const made = shard.create(graphic, where);
        if (!made) return undefined;
        // Each piece at its own height, whatever stands beneath it.
        made.place(where);
        made.setFixed(true);
        things.push(made.serial);
        return made;
      };
      for (const [graphic, dx, dy, dz] of BEACON_PARTS) piece(graphic, dx, dy, dz);
      const light = piece(BEACON_GRAPHIC, 1, 1, 14);
      piece(BEACON_LAMP, 0, 1, 14);
      if (!light) {
        for (const serial of things) shard.thing(serial)?.remove();
        return undefined;
      }
      light.rename('a plunderbeacon');
      damageable()?.make(light, { hits: BEACON_HITS, owner: 'rising-tide' });
      const id = `${spot.map}:${spot.x}:${spot.y}:${Date.now().toString(36)}`;
      const cannons: BeaconCannon[] = [];
      for (const one of BEACON_CANNONS) {
        const [dx, dy, dz] = one.at;
        const graphics = one.massive
          ? BEACON_CANNON_GRAPHICS.massive
          : BEACON_CANNON_GRAPHICS.light;
        const cannon = piece(graphics[one.facing]!, dx, dy, dz);
        if (!cannon) continue;
        cannon.rename(one.massive ? 'a blundercannon' : 'a culverin');
        const entry: BeaconCannon = {
          serial: cannon.serial,
          facing: one.facing,
          range: one.massive ? 12 : 10,
        };
        if (one.massive) {
          const [bx, by] = GUNNER_BEHIND[one.facing]!;
          const gunner = man(id, {
            map: spot.map,
            x: spot.x + dx + bx,
            y: spot.y + dy + by,
            z: spot.z + dz,
          });
          if (gunner) entry.gunner = gunner.serial;
        }
        cannons.push(entry);
      }
      const beacon: Beacon = {
        id,
        zone: zone?.key ?? 'staff',
        map: spot.map,
        x: spot.x,
        y: spot.y,
        beacon: light.serial,
        things,
        cannons,
        spawn: [],
        harm: {},
        nextSpawn: now(),
      };
      saveBeacons([...beacons(), beacon]);
      emit('beacon', { id, zone: beacon.zone, map: spot.map, x: spot.x, y: spot.y });
      return id;
    }

    /** Takes a beacon away: its pieces, its gunners and its creatures. */
    function takeBeacon(beacon: Beacon): number {
      let taken = 0;
      for (const serial of beacon.things) {
        const thing = shard.thing(serial);
        if (thing?.exists) [taken] = [taken + 1, thing.remove()];
      }
      for (const serial of [
        ...beacon.cannons.flatMap((one) => one.gunner ?? []),
        ...beacon.spawn,
      ]) {
        const who = shard.creature(serial);
        if (who && !who.gone && who.data['plunderbeacon'] === beacon.id)
          [taken] = [taken + 1, engine.remove(who)];
      }
      saveBeacons(beacons().filter((one) => one.id !== beacon.id));
      return taken;
    }

    function struck(thing: Thing, by: Being | undefined, amount: number): number {
      const beacon = beaconOfThing(thing);
      if (!beacon || beacon.sinking) return 0;
      // Not while its gunners live.
      if (gunnersAlive(beacon)) return 0;
      const striker =
        by && !by.isPlayer && by.masterSerial !== undefined ? shard.being(by.masterSerial) : by;
      if (striker?.isPlayer) {
        beacon.harm[String(striker.serial)] = (beacon.harm[String(striker.serial)] ?? 0) + amount;
        beacon.lastStriker = striker.serial;
        update(beacon);
      }
      return amount;
    }

    function destroyed(thing: Thing, _by: Being | undefined): void {
      const beacon = beaconOfThing(thing);
      if (!beacon || beacon.sinking) return;
      const at = { map: beacon.map, x: beacon.x, y: beacon.y, z: BEACON_Z };
      let given = 0;
      for (const serial of Object.keys(beacon.harm)) {
        const who = shard.being(Number(serial));
        if (
          !who?.isPlayer ||
          who.gone ||
          who.map !== beacon.map ||
          who.distanceTo(at) > BEACON_REWARD_RANGE
        )
          continue;
        if (cargoTo(who, 'mythical')) given++;
      }
      engine.sparkle(at, 0x36cb, 0x307);
      update({ ...beacon, sinking: true });
      emit('sunk', { id: beacon.id, zone: beacon.zone, cargo: given });
      // It sinks a step every three seconds, and is gone.
      for (let step = 1; step <= SINK_STEPS; step++)
        after(step * SINK_SECONDS, () => {
          const now = beaconById(beacon.id);
          if (!now) return;
          if (step === SINK_STEPS) return void takeBeacon(now);
          for (const serial of now.things) {
            const piece = shard.thing(serial);
            if (piece?.exists && piece.spot)
              piece.place({ map: now.map, ...piece.spot, z: (piece.spot.z ?? 0) - 1 });
          }
        });
    }

    /** A beacon's cannons fire, every two seconds, while its gunners live: at a player's galleon in each one's way. */
    function fireBeacon(beacon: Beacon): void {
      if (beacon.sinking || !gunnersAlive(beacon)) return;
      const service = boats();
      if (!service) return;
      for (const cannon of beacon.cannons) {
        const thing = shard.thing(cannon.serial);
        if (!thing?.exists || !thing.spot) continue;
        const target = aimFrom(thing.spot, cannon, beacon.map, service);
        if (!target) continue;
        engine.sparkle(
          { map: beacon.map, ...thing.spot, z: (thing.spot.z ?? 0) - 3 },
          14120,
          0x664,
        );
        const gunner = ofBeacon(cannon.gunner, beacon);
        after(target.distance / 10, () => {
          service.damage(target.ship, Math.floor(BEACON_SHOT / HULL_SHARE), gunner);
          engine.sparkle(
            { map: beacon.map, ...target.tile, z: BEACON_Z },
            Math.random() < 0.5 ? 14000 : 14013,
            0x207,
          );
        });
      }
    }
    function aimFrom(
      from: { x: number; y: number },
      cannon: BeaconCannon,
      map: number,
      service: Boats,
    ): { ship: number; distance: number; tile: { x: number; y: number } } | undefined {
      for (const rank of beaconLine(from, cannon.facing, cannon.range))
        for (const tile of rank.tiles) {
          const house = engine.houseAt({ map, ...tile });
          const ship = house ? service.find(house.serial) : undefined;
          if (ship === undefined) continue;
          const info = service.shipInfo(ship);
          const described = service.describe(ship);
          if (info?.type.sort !== 'galleon' || described?.['damage'] === 'Severely') continue;
          if (!shard.being(info.owner)?.isPlayer && !engine.character(info.owner)) continue;
          return { ship, distance: rank.distance, tile };
        }
      return undefined;
    }

    /** A beacon's creatures, five at most: all five as it first wakes, then one thirty to sixty seconds after the last. */
    function spawnAt(beacon: Beacon): void {
      if (beacon.sinking) return;
      const living = beacon.spawn.filter((serial) => ofBeacon(serial, beacon));
      if (!beacon.woken) {
        update((beacon = { ...beacon, woken: true, spawn: living }));
        for (let i = living.length; i < MOST_SPAWN; i++) beacon = spawnOne(beacon) ?? beacon;
        return;
      }
      if (living.length !== beacon.spawn.length) update((beacon = { ...beacon, spawn: living }));
      if (living.length >= MOST_SPAWN || now() < beacon.nextSpawn) return;
      spawnOne(beacon);
    }
    /** One more of a beacon's creatures, in the water about it or about whoever struck it last: the beacon as it is then. */
    function spawnOne(beacon: Beacon): Beacon | undefined {
      const striker = alive(beacon.lastStriker);
      const near =
        striker &&
        striker.map === beacon.map &&
        Math.max(Math.abs(striker.x - beacon.x), Math.abs(striker.y - beacon.y)) <=
          BEACON_REWARD_RANGE
          ? { x: striker.x, y: striker.y, range: NEAR_STRIKER }
          : { x: beacon.x, y: beacon.y, range: SPAWN_RANGE };
      for (let i = 0; i < 50; i++) {
        const x = near.x - near.range + random(near.range * 2 + 1);
        const y = near.y - near.range + random(near.range * 2 + 1);
        if (!openWater(beacon.map, x, y) || shard.thingsAt({ map: beacon.map, x, y }).length > 0)
          continue;
        // In the water, where nothing could stand.
        const made = engine.makeCreature(
          bare(oneOf(BEACON_SPAWN)),
          { map: beacon.map, x, y, z: BEACON_Z },
          0,
        );
        if (!made) return undefined;
        made.data['plunderbeacon'] = beacon.id;
        // It keeps within ten tiles of where it came.
        made.setHome({ map: beacon.map, x, y, z: BEACON_Z }, SPAWN_HOME);
        // Publish 106's Soulbound, while Forsaken Foes runs (game/features/forsaken-foes/index.ts).
        use<{ soulbind?(creature: Creature): void }>('forsaken-foes')?.soulbind?.(made);
        const next: Beacon = {
          ...beacon,
          spawn: [...beacon.spawn, made.serial],
          nextSpawn: now() + between(SPAWN_SECONDS[0], SPAWN_SECONDS[1]) * SECOND,
        };
        update(next);
        return next;
      }
      return undefined;
    }

    /** Who is near enough a beacon for it to be awake: a player within its cannons' reach and more. */
    const watched = (beacon: Beacon): boolean =>
      shard
        .players()
        .some(
          (one) =>
            one.map === beacon.map &&
            Math.max(Math.abs(one.x - beacon.x), Math.abs(one.y - beacon.y)) <= 30,
        );
    let nextFire = 0;
    every(1, () => {
      if (!running()) return;
      const fire = now() >= nextFire;
      if (fire) nextFire = now() + FIRE_SECONDS * SECOND;
      for (const beacon of beacons()) {
        if (!watched(beacon)) continue;
        if (fire) fireBeacon(beacon);
        spawnAt(beaconById(beacon.id) ?? beacon);
      }
    });

    /** Each zone kept at its number of beacons, a minute at a time. */
    function fillZones(): number {
      let made = 0;
      for (const zone of ZONES) {
        if (!mapOpen(zone.map)) continue;
        const short = zone.count - beacons().filter((one) => one.zone === zone.key).length;
        for (let i = 0; i < short; i++) if (raiseBeacon(zone.key)) made++;
      }
      return made;
    }

    // ---- the slain -------------------------------------------------------------------------------

    onDeath((victim, killer) => {
      if (!running() || victim.isPlayer) return;
      const by =
        killer && !killer.isPlayer && killer.masterSerial !== undefined
          ? shard.being(killer.masterSerial)
          : killer;
      // Each player with a hand in the kill has a chance of their own; where nobody is counted, whoever slew it.
      const rights = (
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? []
      )
        .map((serial) => shard.being(serial))
        .filter((one): one is Being => one !== undefined && one.isPlayer && !one.gone);
      // A death that gives no awards gives no cargo.
      const hands = victim.noKillAwards
        ? []
        : rights.length > 0
          ? rights
          : by?.isPlayer
            ? [by]
            : [];
      // A beacon's gunner or creature: to each of them.
      const of = victim.data['plunderbeacon'];
      if (typeof of === 'string') {
        const beacon = beaconById(of);
        if (beacon)
          update({
            ...beacon,
            spawn: beacon.spawn.filter((one) => one !== victim.serial),
            // A gunner slain is kept no longer: he does not stand again when the server next comes up.
            cannons: beacon.cannons.map((cannon) => {
              if (cannon.gunner !== victim.serial) return cannon;
              const { gunner: _slain, ...rest } = cannon;
              return rest;
            }),
          });
        for (const who of hands) if (Math.random() < CARGO_CHANCE) cargoTo(who);
        return;
      }
      // A pirate's or merchant's man: into his corpse, once for each of them the chance favours.
      if (victim.data['npcShip'] === undefined || victim.noKillAwards) return;
      const captain = ['piratecaptain', 'merchantcaptain'].includes(bare(victim.kind ?? ''));
      const chance = captain ? CAPTAIN_CARGO_CHANCE : CARGO_CHANCE;
      const found = (hands.length > 0 ? hands : [undefined]).filter(() => Math.random() < chance);
      if (found.length === 0) return;
      const corpse = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === CORPSE)
        .sort((a, b) => b.serial - a.serial)[0];
      if (corpse) for (const _one of found) giveCargo(corpse);
    });

    // ---- placing and taking away -------------------------------------------------------------------

    const placed = (): Placed | undefined => store.get<Placed>('placed');
    function place(): number {
      if (placed() || !ej()) return 0;
      const spawners: number[] = [];
      for (const map of [FELUCCA, TRAMMEL])
        if (mapOpen(map))
          spawners.push(
            engine.addSpawner({
              kind: MERCHANT_KIND,
              count: 1,
              map,
              ...MERCHANT_SPOT,
              range: 0,
              respawnSeconds: 300,
            }).id,
          );
      store.set('placed', { spawners } satisfies Placed);
      const made = spawners.length + fillZones();
      emit('placed', { made });
      return made;
    }
    function remove(): number {
      let taken = 0;
      for (const id of placed()?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      for (const who of shard.everyone())
        if (isMerchant(who)) [taken] = [taken + 1, engine.remove(who)];
      for (const beacon of beacons()) taken += takeBeacon(beacon);
      const was = placed();
      store.delete('placed');
      store.delete('beacons');
      if (was) emit('removed', { taken });
      return taken;
    }
    /** What stands is what the setting says: placed while it runs, taken away when it stops; the beacons kept at their numbers. */
    function sync(): void {
      // A beacon whose lighthouse is gone some other way is no beacon: taken away, for another to come.
      for (const beacon of beacons())
        if (!beacon.sinking && !shard.thing(beacon.beacon)?.exists) takeBeacon(beacon);
      if (running() && !placed()) place();
      else if (!running() && placed()) remove();
      else if (placed()) fillZones();
    }
    after(1, () => {
      // One that was sinking as the server stopped is gone once it is up.
      for (const beacon of beacons()) if (beacon.sinking) takeBeacon(beacon);
      manAgain();
      landParrots();
      sync();
    });
    every(SPAWN_CHECK_SECONDS, sync);

    // ---- for staff -----------------------------------------------------------------------------

    function status(): unknown {
      return {
        setting: mine.running,
        running: running(),
        placed: placed() !== undefined,
        merchants: shard.everyone().filter((one) => isMerchant(one) && !one.dead).length,
        doubloonCap: DOUBLOON_CAP,
        zones: ZONES.map((zone) => ({
          key: zone.key,
          map: zone.map,
          rect: [...zone.rect],
          most: zone.count,
          beacons: beacons().filter((one) => one.zone === zone.key).length,
        })),
        beacons: beacons().map((beacon) => {
          const light = shard.thing(beacon.beacon);
          const hits = light ? damageable()?.hitsOf(light) : undefined;
          return {
            id: beacon.id,
            zone: beacon.zone,
            map: beacon.map,
            x: beacon.x,
            y: beacon.y,
            hits: hits?.hits ?? null,
            hitsMax: hits?.hitsMax ?? null,
            gunners: beacon.cannons.filter((one) => ofBeacon(one.gunner, beacon)).length,
            vulnerable: !gunnersAlive(beacon),
            spawn: beacon.spawn.filter((one) => ofBeacon(one, beacon)).length,
            sinking: beacon.sinking === true,
            strikers: Object.keys(beacon.harm).length,
          };
        }),
        rewards: REWARDS.map((one) => ({
          key: one.key,
          kind: one.kind,
          name: one.name,
          cost: one.cost,
          batch: one.batch,
        })),
        players: shard
          .players()
          .filter((who) => doubloonsOf(who.saved) > 0)
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            doubloons: doubloonsOf(who.saved),
          })),
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!ej()) return { error: 'Rising Tide is from Endless Journey on.' };
      if (action === 'place') {
        if (!running()) return { error: 'Rising Tide is not running: set its setting to on.' };
        if (placed()) return `Rising Tide is placed already (${fillZones()} beacons put out).`;
        return `Placed ${place()} of Rising Tide's merchants and beacons.`;
      }
      if (action === 'remove')
        return `Took away ${remove()} of Rising Tide's things and creatures.`;
      if (action === 'beacon') {
        const zone = typeof body['zone'] === 'string' ? body['zone'] : undefined;
        const at =
          typeof body['map'] === 'number' &&
          typeof body['x'] === 'number' &&
          typeof body['y'] === 'number'
            ? { map: body['map'], x: body['x'], y: body['y'], z: BEACON_Z }
            : undefined;
        if (!zone && !at)
          return {
            error: `Say the zone (${ZONES.map((one) => one.key).join(', ')}) or the map, x and y.`,
          };
        if (zone && !ZONES.some((one) => one.key === zone))
          return { error: `There is no zone "${zone}".` };
        const id = raiseBeacon(zone ?? 'staff', at);
        return id
          ? `A plunderbeacon stands (${id}).`
          : { error: 'There is no open deep water for it there.' };
      }
      if (action === 'sink') {
        const beacon = beaconById(String(body['id'] ?? ''));
        if (!beacon) return { error: 'There is no such beacon.' };
        return `Took away ${takeBeacon(beacon)} of the beacon's things and creatures.`;
      }
      const who = typeof body['serial'] === 'number' ? shard.being(body['serial']) : undefined;
      if (action === 'doubloons' || action === 'cargo' || action === 'reward') {
        if (!who?.isPlayer) return { error: 'There is no player of that serial in the game.' };
        if (action === 'doubloons') {
          const doubloons = body['doubloons'];
          if (typeof doubloons !== 'number' || !Number.isInteger(doubloons) || doubloons < 0)
            return { error: 'The doubloons are a whole number, nothing or more.' };
          setDoubloons(who, Math.min(DOUBLOON_CAP, doubloons));
          return `${who.name} has ${Math.min(DOUBLOON_CAP, doubloons)} doubloons.`;
        }
        if (action === 'cargo') {
          const quality = typeof body['quality'] === 'string' ? body['quality'] : undefined;
          if (quality !== undefined && !QUALITIES.includes(quality as CargoQuality))
            return { error: `The quality is one of ${QUALITIES.join(', ')}.` };
          return who.pack && giveCargo(who.pack, quality as CargoQuality | undefined)
            ? `Gave ${who.name} a maritime trade cargo.`
            : { error: 'Their pack has no room.' };
        }
        const key = typeof body['key'] === 'string' ? body['key'] : '';
        if (!REWARDS.some((one) => one.key === key))
          return { error: `The reward is one of ${REWARDS.map((one) => one.key).join(', ')}.` };
        return who.pack && make(who.pack, key, who)
          ? `Gave ${who.name} the reward.`
          : { error: 'Their pack has no room.' };
      }
      return { error: 'Say the action: place, remove, beacon, sink, doubloons, cargo or reward.' };
    }

    command('risingtide', {
      access: 'admin',
      usage: 'risingtide [place | remove | beacon <zone> | status]',
      help: "places Rising Tide's Black Market Merchants and plunderbeacons (while its setting runs it); remove takes them away; beacon puts out a plunderbeacon in a zone; status says how it stands",
      run(by, args) {
        const action = args[0] ?? 'status';
        if (action === 'status') {
          const s = status() as {
            setting: string;
            running: boolean;
            placed: boolean;
            beacons: unknown[];
          };
          return by.tell(
            `Rising Tide: the setting is ${s.setting}, and it ${s.running ? 'runs' : 'does not run'}; ${s.placed ? 'placed' : 'not placed'}; ${s.beacons.length} plunderbeacons stand.`,
          );
        }
        const said = staff(action, action === 'beacon' ? { zone: args.slice(1).join(' ') } : {});
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('rising-tide', {
      running,
      makeCargo: (cargo: Thing) => {
        if (!cargoOf(cargo)) makeCargo(cargo);
      },
      cargoName,
      cargoTooltip,
      giveCargo,
      stockHold,
      donateCargo,
      sellCargo,
      showRewards,
      claim,
      make,
      doubloonsOf,
      useTitleDeed,
      flyParrot,
      readStatue,
      redeemTriton,
      usePirateChest,
      menu,
      beingTooltip,
      struck,
      destroyed,
      place,
      remove,
      raiseBeacon,
      status,
      staff,
      seasonalEvent: (): SeasonalEvent => ({
        key: 'rising-tide',
        name: 'Rising Tide',
        since: 'ej',
        publish: 'Publish 104',
        mode: mine.running as SeasonalEvent['mode'],
        running: running(),
        season: null,
        setting: { script: 'system:rising-tide', name: 'running' },
        about:
          'Plunderbeacons in the seas and maritime trade cargo on the pirates’ and merchants’ ships; the Black Market Merchant at Buccaneer’s Den buys it for doubloons and sells his rewards, and the City Trade ministers take it for their treasuries.',
      }),
    } satisfies RisingTide);
  },
  {
    about:
      "Rising Tide, from Endless Journey (Publish 104, with Publish 110's rewards): the plunderbeacons with their gunners, cannons and sea creatures, maritime trade cargo from them and the pirates' and merchants' ships, the Black Market Merchant's doubloons and rewards, and cargo given to the City Trade ministers for their treasuries.",
    since: 'ej',
  },
);
