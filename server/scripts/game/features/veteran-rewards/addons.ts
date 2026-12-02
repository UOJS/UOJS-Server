import {
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  Sheet,
  accessWindow,
  confirmDialog,
  optionMenu,
  previews,
  windowKind,
  type Choice,
} from '../../_ui/index.ts';
import type { Addons } from '../../housing/addons.ts';
import type { Houses } from '../../housing/houses.ts';
import { PACKAGES, convertLevel } from '../treasure-maps/_forgotten-treasures.ts';
import {
  ANKH_EVERY,
  BENCH_CHARGES,
  BENCH_TRADES,
  CANNON_BURSTS,
  CANNON_CHARGES,
  CANNON_SOUNDS,
  CART_GEMS,
  CART_GRANITE,
  CART_INGOTS,
  GOLEM_EVERY,
  GOLEM_SLOTS,
  LOCKER_HOLDS,
  RUG_FACETS,
  SHEEP_BARE,
  SHEEP_FULL,
  SHEEP_GIVES,
  STATION_CHARGES,
  STORES,
  STUMP_LOGS,
  TOTEM_ESSENCES,
  accrue,
  cannonAim,
  golemScalar,
  REWARD_ADDONS,
  rewardAddonOf,
  type Look,
  type RewardAddonType,
  type StoreKind,
} from './_addons.ts';

/**
 * The veterans' house add-ons that work, of the years they came in
 * (_addons.ts has their pieces; game/features/veteran-rewards/items-addons.ts their
 * deeds and pieces):
 *
 * - **Placing and re-deeding.** A deed is used from the pack (1062334); one
 *   with looks to choose from asks which (the reward's own chooser), then
 *   where, and every piece must stand inside a house its user owns or
 *   co-owns, on the floor and clear, away from the door, as any add-on does
 *   (game/housing/addons.ts), a wall banner against its wall. It is then an add-on of the
 *   house: chopped by the owner or whoever placed it, it goes back as its
 *   deed (500461), keeping what it holds and its veteran's year, and a house
 *   coming down leaves it as that deed too.
 * - **Mondain's Legacy, Publish 42 (23 August 2006)**: the **decorative
 *   cannon**, facing any of four ways: used from within two tiles (1076766)
 *   it fires at a spot ahead of it, within a third of the way to either side,
 *   beyond two tiles (1076215) and within fourteen (1076203), in sight
 *   (1049630), with a burst and a bang, a charge a shot; with none it asks
 *   for "a full keg of explosion potions" (1076198) and takes one, lesser,
 *   plain or greater, for 5, 10 or 15 charges (1076196, 1076199).
 * - **Publish 55 (10 September 2008)**: the **tree stumps** ("Each gives 10
 *   random logs a day, storing up to 100": plain or one of the six woods),
 *   the **mining carts** ("An ore cart gives 10 ingots a day (max 100
 *   stored). A gem cart gives 5 gems a day (max 50 stored)"), each used from
 *   within two tiles, in sight and at about its height, by the house's
 *   friends (1061637), ten or five at a time (1094719, 1094724, 1094723;
 *   empty 1094720, 1094725; a full pack 1078837); the **wall banners**, thirty
 *   to choose by their pictures, "can be dyed" (a dye tub, by a co-owner of
 *   its house); the **ankh of sacrifice**, facing south or east: a ghost
 *   coming within a pace of it, or choosing Resurrect from its menu, is
 *   offered life ("Lets blues and reds self-resurrect in accessible houses,
 *   with a 1-hour cooldown per player": 1079265, 1079263), and its menu locks
 *   and unlocks karma as a shrine's does; the **potted cactus** ("places a
 *   random potted cactus (one of 6 types) in the backpack") and the
 *   **brazier** ("a random tall or short brazier ... decorative and a heat
 *   source"), which, locked down, a co-owner of the house lights and puts out
 *   (502692, 502436); it is a fire to cook over either way (game/crafting/crafting.ts).
 * - **High Seas**: the **sheep statue** (Publish 73), as a stump of wool and
 *   the four leathers, and shown shorn while it has none; the **rugs** of the
 *   skull, the rose and the dolphin (Publish 69, the smaller size Publish
 *   69.3), each a treasure map of the first four levels for a random facet,
 *   a seed, or a message in a bottle a week, ten at most, to the house's
 *   owner or whoever placed it (1072223, or the bank 1072224); **Davies'
 *   Locker** (Publish 79), holding up to five hundred treasure maps, SOSes
 *   and messages in bottles (1153564, 1153565) dropped on it or added from
 *   its window, each taken out again from the window by whoever its access
 *   level lets in (co-owners at first; Set Access Level), and keeping them as
 *   its deed; the **garden shed** (Publish 79), whose shed and barrel hold
 *   things for whoever its access level lets in, and leave what they hold on
 *   the floor when re-deeded; the **lighthouse** (Publish 85): its deed is
 *   its claimer's account's (1154595), placed under open sky (1154596), and
 *   "Recovers any ship except rowboats that are linked to the lighthouse":
 *   a ship of that account that decays is found dry docked in the house's
 *   moving crate, "All weapons will be saved" from its hold and its cannons
 *   kept, "All other items will be destroyed" (game/world/boats.ts); the **gadgetry
 *   table** (Publish 85): used from within three tiles in the house by
 *   whoever its access level lets in (its owner at first), "Grants an
 *   advanced tinkered golem", "Takes 3 slots", "Only control one at a time"
 *   (1154576, and none stabled 1154577), "Having the Tinker skill will assist
 *   making the golem more powerful", "Can claim one every 24 hours"
 *   (1154578).
 * - **The craft stations**: the sewing machine and smithing press (Publish
 *   88: "house-addons that can be used in conjunction with the tailoring and
 *   blacksmithy skill", "will hold 5000 charges of their respective tools",
 *   "Add charges ... by dropping sewing kits on the stool" or "smith's
 *   hammers, sledge hammers, or tongs on the crates", "Runic, Ancient, or
 *   specialty crafting tools cannot be added", "Security can be set on the
 *   power tool"), and from Time of Legends the spinning lathe and fletching
 *   station (Publish 91), the BBQ smoker and alchemy station (Publish 95) and
 *   the enchanted writing desk (Publish 98.2: "an Inscription house addon
 *   that stores up to 5000 charges"). Turned on and off from the tool's menu
 *   (1155742), used from within two tiles by whoever its level lets in, it
 *   is its trade's tool, a charge a try; the smithing press is an anvil and
 *   forge besides (game/crafting/crafting.ts). Tools dropped on the tool or its stool or
 *   crates give it their uses (1155741; full 1155740; another trade's
 *   1074836).
 * - **The koi pond** (Publish 98.2): small, medium or large, to look at.
 * - **Endless Journey.** Publish 104 (19 March 2019): the **tinker bench**
 *   ("A power tool for tinkering that stores up to 5000 charges"), a craft
 *   station as the others are; the **water wheel** ("can be placed on
 *   existing water features like the koi pond. It functions as a water
 *   source": it may stand on a koi pond's water, and a recipe that needs
 *   water may be made beside it, game/crafting/crafting.ts); the **repair bench** ("stores
 *   and uses repair deeds from all crafting systems, with up to 500 charges
 *   per skill"): its window (1158860) shows each trade's skill and charges;
 *   Add Charges (1153100) takes a repair service contract, or every one in a
 *   container, of a skill the bench already holds of that trade or of any
 *   while it holds none (1158866 otherwise; 1158778 full; 1158865 neither),
 *   and the contracts are used up; a trade's button mends something in the
 *   pack at the bench's skill, a charge a try, as the contract would; its
 *   house's owner may clear a trade's charges (1158874, 1158873). Used from
 *   within two tiles by whom its access level lets in (its owner at first).
 *   Publish 108 (24 March 2020): the **glass kiln** and the **enchanted
 *   sculpting tool**, craft stations of Glassblowing ("with heat source
 *   function": no forge is wanted beside it) and Masonry, of blowpipes and
 *   mason's tools; and the **enchanted granite cart** ("produces 2 granite
 *   every 24 hours, holds up to 20 units, and can be hued"), two of one
 *   granite of the nine at a time (Granite: ~1_COUNT~, 1159435), by whom its
 *   access level lets in, and dyed whole by a co-owner. Publish 110 (16 March
 *   2021): the **Gargish Totem of Essence** ("Produces Imbuing Essences at
 *   1/week up to 10"; dyed whole as the cart is), an essence of ten at a
 *   time to its house's owner or whoever placed it (1159557, 1150083 when it
 *   has none), from within two tiles, in sight and about its height.
 *
 * Mended from the reference: the granite cart keeps no more than its twenty, the totem
 * no more than its ten (not ten at most at a time, without end); the repair bench's deed
 * says each trade's charges against its own name; the kiln, sculpting tool and granite
 * cart face the way the client's art says they do. A store fills by every day (or week) it has
 * stood, not by one each time the world is saved, nor restarted by each
 * use; the gadgetry table builds its first golem at once and takes three
 * hands, as the publish says; the cannon finds a full keg of explosion
 * potions wherever it is in the pack, and spends no charge it does not have;
 * a rug says when it has nothing to give. Not followed: the cactus's and
 * brazier's later choice of look ("will NOT go in Publish 55", and no later
 * publish dates one).
 *
 * Staff: "[rewardaddons", the panel's World page (Veterans' add-ons),
 * `GET /api/world` `rewardAddons`, `POST /api/world/reward-addons`. Told:
 * reward-addons.harvested, .fired, .recharged, .charged, .golem, .raised,
 * .recovered.
 */

export interface RewardAddons {
  useDeed(deed: Thing, by: Being): void;
  usePiece(piece: Thing, by: Being): void;
  receive(piece: Thing, given: Thing, by: Being): boolean;
  deedTooltip(deed: Thing): readonly TooltipLine[];
  pieceTooltip(piece: Thing): readonly TooltipLine[];
  openShed(shed: Thing, by: Being): void;
  fillShed(shed: Thing, given: Thing, by: Being): boolean;
  useCactusDeed(deed: Thing, by: Being): void;
  useBrazierDeed(deed: Thing, by: Being): void;
  useBrazier(brazier: Thing, by: Being): void;
  /** Asked by game/housing/addons.ts: one of these chopped, and its house coming down (what its deed is to keep). */
  chopped(by: Being, piece: Thing): void;
  falling(pieces: readonly Thing[], by: number): Record<string, unknown> | undefined;
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; ghosts?: boolean; run: () => void }[];
  /** Asked by game/crafting/crafting.ts of a station's tool: why someone may not craft with it now, as a cliloc; nothing if they may. */
  stationProblem(tool: Thing, by: Being): number | undefined;
  /** Asked by game/items/dyes.ts: a dye tub used on a wall banner dyes the whole of it, for a co-owner of its house. Nothing for what is no banner. */
  dyePlaced(thing: Thing, by: Being, hue: number): boolean | undefined;
  /** Asked by game/world/boats.ts: the house of the lighthouse an account's ships are linked to, if one stands. */
  lighthouseHouse(account: string | undefined): number | undefined;
  /** Asked by game/world/boats.ts as a ship is put out, and dry docked: what the owner is told of their lighthouse. */
  shipPlaced(by: Being, rowboat: boolean): void;
  shipDocked(by: Being): void;
  /** Told by game/world/boats.ts: a ship lost to decay was found and laid in a lighthouse's house's moving crate. */
  shipRecovered(owner: number, house: number, docked: Thing): void;
  status(): RewardAddonsStatus;
  staff(action: string, body?: Record<string, unknown>): string | { error: string };
}

export interface RewardAddonsStatus {
  placed: {
    serial: number;
    deed: string;
    behaviour: string;
    map: number;
    x: number;
    y: number;
    z: number;
    house: number | null;
    /** A stump's, cart's, sheep's or rug's store, and the most it keeps. */
    held: number | null;
    most: number | null;
    /** A cannon's charges, a station's charges and whether it is on, a locker's maps, a lighthouse's account, when a gadgetry table may next build. */
    charges: number | null;
    on: boolean | null;
    maps: number | null;
    account: string | null;
    nextGolem: string | null;
  }[];
  /** The braziers burning. */
  braziers: number;
}

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
/** A thing kept in Davies' Locker: what it was, its colour and name, and all it knew. */
interface Kept {
  kind: string;
  hue: number;
  name?: string;
  data: Record<string, unknown>;
}

const PIECE = 'reward addon piece';
const STATION_REACH = 2;
const OPTION_WINDOW = windowKind(0x7d10, import.meta.url, "a reward add-on's look"),
  BANNER_WINDOW = windowKind(0x7d11, import.meta.url, 'a wall banner chosen'),
  LOCKER_WINDOW = windowKind(0x7d12, import.meta.url, "Davies' Locker"),
  KEG_WINDOW = windowKind(0x7d13, import.meta.url, 'the decorative cannon recharged'),
  ACCESS_WINDOW = windowKind(0x7d14, import.meta.url, "a reward add-on's Set Access"),
  BENCH_WINDOW = windowKind(0x7d15, import.meta.url, 'the repair bench'),
  BENCH_CLEAR_WINDOW = windowKind(0x7d16, import.meta.url, 'the repair bench cleared'),
  RESURRECTION_WINDOW = windowKind(0x7d17, import.meta.url, 'the ankh of sacrifice');
const PER_PAGE = 10;

// ---- the windows, drawn from plain values ---------------------------------------------

/** A reward's looks to choose from, by name: the game's menu of options. */
const looksMenu = (type: RewardAddonType) =>
  optionMenu<{ look: number }, 'cancel'>({
    kind: OPTION_WINDOW,
    title: type.question ?? 1080392, // Select your choice from the menu below.
    cancel: { value: 'cancel' },
    options: type.looks.map((look, i) => ({
      value: { look: i },
      label: typeof look.name === 'number' ? { cliloc: look.name } : look.name,
    })),
  });

/** The wall banners by their pictures, six to a page the client turns. */
function bannersSheet(type: RewardAddonType): Sheet<{ look: number }> {
  const sheet = new Sheet<{ look: number }>({
    width: 525,
    height: 265,
    frame: 0,
    kind: BANNER_WINDOW,
    at: [150, 50],
  });
  sheet.panel(25, 0, 500, 265, 0xa28).text(70, 12, 'Choose a Wall Banner:', 0x3e3);
  const pages = Math.ceil(type.looks.length / 6);
  for (let page = 0; page < pages; page++) {
    sheet.page(page + 1);
    for (let n = 0; n < 6; n++) {
      const index = page * 6 + n;
      const look = type.looks[index];
      if (!look) break;
      const x = 55 + n * 75;
      look.pieces.forEach((piece, i) =>
        sheet.item(x + i * 20, 70 + (look.wall?.dx === -1 ? 40 - i * 20 : i * 20), piece.graphic),
      );
      sheet.button(x + 15, 50, { look: index }, [0x845, 0x846]);
    }
    if (page > 0) sheet.turn(70, 205, page, [0x8af, 0x8af]);
    if (page < pages - 1) sheet.turn(455, 205, page + 2, [0x8b0, 0x8b0]);
  }
  return sheet;
}

/** The decorative cannon recharged from a full keg of explosion potions: how many charges it will give. */
const kegSheet = (charges: number) =>
  new Sheet<'cancel' | 'recharge'>({
    width: 291,
    height: 133,
    frame: 0,
    kind: KEG_WINDOW,
    at: [50, 50],
  })
    .panel(0, 0, 291, 133, 0x13be)
    .tiled(5, 5, 280, 100, 0xa40)
    // You will need a full keg of explosion potions to recharge the cannon.  Your keg will provide ~1_CHARGES~ charges.
    .cliloc(9, 9, 272, 100, 1076196, { args: String(charges), color: 0x7fff })
    .button(5, 107, 'cancel', [0xfb1, 0xfb2])
    .cliloc(40, 109, 100, 20, 1060051, 0x7fff) // CANCEL
    .button(160, 107, 'recharge', [0xfb7, 0xfb8])
    .cliloc(195, 109, 90, 20, 1076197, 0x7fff); // Recharge

/** A ghost beside the ankh of sacrifice, offered life. */
const resurrectionSheet = () =>
  confirmDialog({
    kind: RESURRECTION_WINDOW,
    title: 'Resurrection',
    text: 'It is possible for you to be resurrected at this shrine. Do you wish to try?',
    yes: 'Come back to life now',
    no: 'Remain a ghost for now',
    stack: true,
  });

/** What a repair bench holds of each trade: the skill of its deeds and how many charges. */
export type BenchView = Readonly<Record<string, { skill: number; charges: number }>>;
type BenchPress = 'add' | { mend: string } | { clear: string };

/** The Repair Bench: each trade's skill and charges, a button to mend at it and one to clear it, and Add Charges. */
function benchSheet(bench: BenchView): Sheet<BenchPress> {
  const sheet = new Sheet<BenchPress>({
    width: 370,
    height: 470,
    frame: 0,
    kind: BENCH_WINDOW,
    at: [100, 100],
  });
  sheet
    .panel(0, 0, 370, 470, 0x6db)
    .picture(82, 0, 0x6e4)
    .cliloc(10, 10, 350, 18, 1114513, { args: '#1158860', color: 0 }) // Repair Bench
    .cliloc(70, 57, 120, 20, 1114513, { args: '#1158878', color: 0x7fe0 }) // Skill
    .cliloc(213, 57, 190, 20, 1158879, 0x7fe0); // Charges
  BENCH_TRADES.forEach((one, i) => {
    const y = 97 + i * 45;
    const held = bench[one.trade] ?? { skill: 0, charges: 0 };
    sheet
      .item(20, y - 12, one.picture)
      .button(70, y, { mend: one.trade }, [0x15e1, 0x15e5])
      .text(113, y, held.skill.toFixed(1), 0x5f)
      .text(218, y, String(held.charges), 0x5f)
      .button(318, y, { clear: one.trade }, [0x2716, 0x2716]);
  });
  return sheet.button(70, 407, 'add', [0x15e1, 0x15e5]).cliloc(95, 407, 200, 30, 1153100, 0x7fff); // Add Charges
}

/** Whether to clear every charge of a trade (the client's word for it) from the bench. */
const benchClearSheet = (trade: number) =>
  new Sheet<'cancel' | 'ok'>({
    width: 291,
    height: 113,
    frame: 0,
    kind: BENCH_CLEAR_WINDOW,
    at: [340, 340],
  })
    .panel(0, 0, 291, 113, 0x13be)
    .tiled(5, 5, 280, 80, 0xa40)
    // Are you sure you wish to remove all the ~1_SKILL~ charges from the bench?...
    .cliloc(9, 9, 272, 80, 1158874, { args: `#${trade}`, color: 0x7fff })
    .button(5, 87, 'cancel', [0xfb1, 0xfb2])
    .cliloc(40, 89, 100, 20, 1060051, 0x7fff) // CANCEL
    .button(160, 87, 'ok', [0xfb7, 0xfb8])
    .cliloc(195, 89, 120, 20, 1006044, 0x7fff); // OK

/** A map kept in Davies' Locker, as its row shows it. */
export interface LockerRow {
  /** Its index among all kept. */
  index: number;
  facet: string;
  /** Its level, and its state, by the client's words. */
  level: number;
  /** Its spot, as the client's "~1_val~ ~2_val~" is filled; nothing where it is not known. */
  where?: string;
  status: number;
}
/** Davies' Locker, as plain values: the page's maps, how many in all, and which page of how many. */
export interface LockerView {
  rows: readonly LockerRow[];
  count: number;
  page: number;
  pages: number;
}
type LockerPress = 'add' | 'back' | 'next' | { get: number };

/** Davies' Locker: the maps kept, ten to a page the server turns, each to take out; ADD MAPS. */
function lockerSheet(view: LockerView): Sheet<LockerPress> {
  const blue = 0x99ff,
    aqua = 0x03ef,
    yellow = 0xffe0;
  const sheet = new Sheet<LockerPress>({
    width: 600,
    height: 480,
    frame: 0,
    kind: LOCKER_WINDOW,
    at: [50, 50],
  });
  sheet
    .picture(0, 0, 0x5c1)
    .cliloc(0, 10, 600, 20, 1153552, aqua) // Davies' Locker
    .cliloc(30, 35, 40, 20, 1153554, blue) // Get
    .cliloc(75, 35, 90, 20, 1153555, blue) // Facet
    .cliloc(170, 35, 200, 20, 1153556, blue) // Level
    .cliloc(365, 35, 105, 20, 1153557, blue) // Coords
    .cliloc(470, 35, 120, 20, 1153558, blue) // Status
    .cliloc(40, 428, 200, 20, 1153560, { args: `${view.count}\t${LOCKER_HOLDS}`, color: blue }) // Maps: ~1_NUM~ of ~2_MAX~
    .cliloc(40, 450, 200, 20, 1153561, { args: `${view.page + 1}\t${view.pages}`, color: blue }) // Page ~1_CUR~ of ~2_MAX~
    .cliloc(380, 427, 72, 20, 1153553, yellow) // ADD MAPS
    .button(340, 428, 'add', [4011, 4013])
    .cliloc(377, 450, 40, 20, 1153562, yellow) // PAGE
    .button(340, 450, 'back', [4014, 4016])
    .button(502, 450, 'next', [4005, 4007]);
  view.rows.forEach((one, i) => {
    const y = 72 + i * 35;
    sheet
      .button(45, y + 3, { get: one.index }, [1209, 1210])
      .text(80, y, one.facet, 0x35)
      .cliloc(175, y, 190, 20, one.level, yellow);
    if (one.where !== undefined)
      sheet.cliloc(370, y, 100, 20, 1060847, { args: one.where, color: yellow }); // ~1_val~ ~2_val~
    else sheet.cliloc(370, y, 100, 20, 1153569, yellow); // Unknown
    sheet.cliloc(475, y, 100, 20, one.status, yellow);
  });
  return sheet;
}

const SAMPLE_BENCH: BenchView = {
  Blacksmithy: { skill: 100, charges: 12 },
  Tailoring: { skill: 90, charges: 3 },
};
const sampleLocker = (count: number, page: number): LockerView => ({
  rows: Array.from({ length: Math.min(PER_PAGE, count - page * PER_PAGE) }, (_, i) => ({
    index: page * PER_PAGE + i,
    facet: ['Felucca', 'Trammel', 'Ilshenar', 'Malas', 'Tokuno'][i % 5]!,
    level: 1158992 + (i % 5),
    ...(i % 3 === 0 ? {} : { where: `${1000 + i * 37}\t${800 + i * 11}` }),
    status: [1153570, 1153571, 1153580, 1153581, 1153582][i % 5]!,
  })),
  count,
  page,
  pages: Math.max(1, Math.ceil(count / PER_PAGE)),
});
previews(
  'veteran reward add-on',
  {
    'its looks': () =>
      looksMenu(REWARD_ADDONS.find((one) => one.looks.length > 2 && !one.pictures)!),
    'wall banners': () => bannersSheet(REWARD_ADDONS.find((one) => one.pictures)!),
  },
  {
    description:
      "A veteran's house add-on deed with looks to choose from: by name, or the wall banners by their pictures.",
    file: import.meta.url,
  },
);
previews(
  'decorative cannon recharged',
  { 'a full keg': () => kegSheet(10) },
  {
    description:
      'The decorative cannon, spent, and a full keg of explosion potions in the pack: how many charges it will give.',
    file: import.meta.url,
  },
);
previews(
  'ankh of sacrifice',
  { offered: resurrectionSheet },
  {
    description:
      "A ghost coming near a house's ankh of sacrifice: whether to come back to life there (once an hour).",
    file: import.meta.url,
  },
);
previews(
  'repair bench',
  {
    charged: {
      draw: () => benchSheet(SAMPLE_BENCH),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'clear' in pressed
          ? 'cleared'
          : undefined,
    },
    empty: () => benchSheet({}),
    cleared: () => benchClearSheet(BENCH_TRADES[0]!.cliloc),
  },
  {
    description:
      "The repair bench: each trade's repair contracts as charges to mend at it, added and cleared by its owner.",
    file: import.meta.url,
  },
);
previews(
  "davies' locker",
  {
    'a few maps': () => lockerSheet(sampleLocker(4, 0)),
    'the second page': () => lockerSheet(sampleLocker(23, 1)),
    empty: () => lockerSheet(sampleLocker(0, 0)),
  },
  {
    description:
      "Davies' Locker: the treasure maps, messages in bottles and SOSes kept in it, each to take out again.",
    file: import.meta.url,
  },
);

const random = (n: number): number => Math.floor(Math.random() * n);
const pickOne = <T>(list: readonly T[]): T => list[random(list.length)]!;
const between = (low: number, high: number): number => low + random(high - low + 1);

export default system(
  'reward-addons',
  ({ engine, shard, store, provide, use, onArrive, onLogout, every, command }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const addons = (): Addons | undefined => use<Addons>('addons');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const spotOf = (thing: Thing): Required<Spot> | undefined =>
      thing.spot && thing.map !== undefined
        ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
        : undefined;
    const houseOf = (thing: Thing): number | undefined => {
      const at = spotOf(thing);
      return at ? engine.houseAt(at)?.serial : undefined;
    };

    // ---- what is placed ------------------------------------------------------------------------

    /** Every placed one, by the serial of its first piece. */
    const placedList = (): number[] => store.get<number[]>('placed') ?? [];
    const remember = (head: number): void =>
      store.set('placed', [...placedList().filter((one) => one !== head), head]);
    const forget = (head: number): void =>
      store.set(
        'placed',
        placedList().filter((one) => one !== head),
      );

    /** The first piece of the add-on a piece is of, with its type and look. */
    function headOf(piece: Thing): { head: Thing; type: RewardAddonType; look: Look } | undefined {
      const head = shard.thing(Number(piece.data['addon'] ?? piece.serial));
      const type = rewardAddonOf(head?.data['rewardAddon'] as string | undefined);
      if (!head?.exists || !type) return undefined;
      const look = type.looks[Number(head.data['look'] ?? 0)] ?? type.looks[0]!;
      return { head, type, look };
    }
    const piecesOf = (head: Thing): Thing[] => addons()?.piecesOf(head) ?? [head];
    const levelOf = (head: Thing, fallback: Level): Level =>
      (head.data['level'] as Level | undefined) ?? fallback;
    const DEFAULT_LEVEL: Partial<Record<string, Level>> = {
      station: 'co-owner',
      locker: 'co-owner',
      shed: 'co-owner',
      gadgetry: 'owner',
      repair: 'owner',
      granite: 'owner',
    };
    /** Whether someone may use one by its access level, in the house it stands in. */
    function mayUse(head: Thing, by: Being, behaviour: string): boolean {
      if (by.isStaff) return true;
      const house = houseOf(head);
      return (
        house !== undefined &&
        houses()?.secureAccess(by, house, levelOf(head, DEFAULT_LEVEL[behaviour] ?? 'owner')) ===
          true
      );
    }
    const ownerOrPlacer = (head: Thing, by: Being): boolean => {
      const house = houseOf(head);
      return (
        by.isStaff ||
        (house !== undefined && houses()?.owns(by, house) === true) ||
        addons()?.placedBy(head) === by.serial
      );
    };

    // ---- the stores ------------------------------------------------------------------------

    const storeKindOf = (type: RewardAddonType, look: Look): StoreKind | undefined =>
      type.behaviour === 'stump'
        ? 'stump'
        : type.behaviour === 'cart'
          ? look.sort === 'gems'
            ? 'gems'
            : look.sort === 'granite'
              ? 'granite'
              : 'ore'
          : type.behaviour === 'sheep'
            ? 'sheep'
            : type.behaviour === 'rug'
              ? 'rug'
              : type.behaviour === 'totem'
                ? 'totem'
                : undefined;
    /** A store as it is now, brought up to date and saved. */
    function heldNow(head: Thing, kind: StoreKind): number {
      const was = Number(head.data['held'] ?? 0);
      const since = Number(head.data['since'] ?? Date.now());
      const now = accrue(kind, was, since, Date.now());
      if (now.held !== was) head.set('held', now.held);
      if (now.since !== since || head.data['since'] === undefined) head.set('since', now.since);
      if (kind === 'sheep') showSheep(head, now.held);
      return now.held;
    }
    const showSheep = (head: Thing, held: number): void => {
      const look = held > 0 ? SHEEP_FULL : SHEEP_BARE;
      if (head.graphic !== look) engine.setGraphic(head, look);
    };

    /** In reach as a stump's or a cart's: within two tiles, in sight, and within a step of its height. */
    const inReach = (piece: Thing, by: Being): boolean => {
      const at = spotOf(piece);
      return (
        at !== undefined &&
        at.map === by.map &&
        by.distanceTo(at) <= 2 &&
        by.lineTo(piece) &&
        Math.abs(by.z - at.z) < 3
      );
    };

    function harvest(
      head: Thing,
      piece: Thing,
      by: Being,
      type: RewardAddonType,
      look: Look,
    ): void {
      const kind = storeKindOf(type, look)!;
      if (!inReach(piece, by)) return by.tellCliloc(1019045); // I can't reach that.
      const house = houseOf(head);
      // The granite cart, by its access level (its owner at first); the others, the house's friends.
      if (
        kind === 'granite'
          ? !mayUse(head, by, 'granite')
          : !by.isStaff && (house === undefined || !houses()?.secureAccess(by, house, 'friend'))
      )
        return by.tellCliloc(1061637); // You are not allowed to access this.
      const held = heldNow(head, kind);
      if (held <= 0) return by.tellCliloc(kind === 'stump' ? 1094720 : 1094725); // There are no more logs available. / There are no more resources available at this time.
      const amount = Math.min(STORES[kind].take, held);
      const what =
        kind === 'stump'
          ? pickOne(STUMP_LOGS)
          : kind === 'ore'
            ? pickOne(CART_INGOTS)
            : kind === 'gems'
              ? pickOne(CART_GEMS)
              : kind === 'granite'
                ? pickOne(CART_GRANITE)
                : pickOne(SHEEP_GIVES);
      const made = by.pack?.add(what, amount, { apart: true });
      if (!made) return by.tellCliloc(1078837); // Your backpack is full! Please make room and try again.
      head.set('held', held - amount);
      if (kind === 'sheep') showSheep(head, held - amount);
      const words = {
        stump: 1094719,
        ore: 1094724,
        gems: 1094723,
        sheep: 1151834,
        granite: 1159435,
      } as const;
      // Logs: ~1_COUNT~ (what is left) / Ore: / Gems: (what was taken) / Resources: / Granite: (what is left)
      piece.sayCliloc(
        words[kind as 'stump' | 'ore' | 'gems' | 'sheep' | 'granite'],
        String(kind === 'ore' || kind === 'gems' ? amount : held - amount),
      );
      shard.emit('harvested', {
        ...engine.describe(by),
        addon: head.serial,
        deed: type.deed,
        what,
        amount,
      });
    }

    function rugGift(head: Thing, by: Being, type: RewardAddonType): void {
      const house = engine.houseAt(by)?.serial;
      if (house === undefined || house !== houseOf(head) || !ownerOrPlacer(head, by))
        return by.tellCliloc(502092); // You must be in your house to do this.
      const held = heldNow(head, 'rug');
      if (held <= 0) return by.tellCliloc(1094725); // There are no more resources available at this time.
      const into = (container: Thing): Thing | undefined =>
        type.gives === 'map'
          ? use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
              'treasure-maps',
            )?.make(container, between(1, 4), pickOne(RUG_FACETS))
          : container.add(type.gives === 'seed' ? 'seed' : 'message in a bottle', 1, {
              apart: true,
            });
      let made = by.pack?.fits(0x14ec, 1) ? into(by.pack) : undefined;
      if (made)
        by.tellCliloc(1072223); // An item has been placed in your backpack.
      else {
        made = into(by.bankBox);
        if (made) by.tellCliloc(1072224); // An item has been placed in your bank box.
      }
      if (!made) return;
      head.set('held', held - 1);
      shard.emit('harvested', {
        ...engine.describe(by),
        addon: head.serial,
        deed: type.deed,
        what: made.kind ?? type.gives ?? '',
        amount: 1,
      });
    }

    // ---- choosing and placing --------------------------------------------------------------

    /** The reward's chooser: a button and a name for each look. */
    function chooseLook(by: Being, type: RewardAddonType, then: (index: number) => void): void {
      looksMenu(type).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (typeof pressed === 'object' && type.looks[pressed.look]) then(pressed.look);
      });
    }

    /** The wall banners by their pictures, six to a page. */
    function chooseBanner(by: Being, type: RewardAddonType, then: (index: number) => void): void {
      bannersSheet(type).showThen(by, (answer) => {
        const index = answer?.pressed.look;
        if (index !== undefined && type.looks[index]) then(index);
      });
    }

    function useDeed(deed: Thing, by: Being): void {
      const type = rewardAddonOf(deed.kind);
      if (!type) return;
      if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      if (type.behaviour === 'lighthouse') {
        const account = deed.data['account'];
        // Bound to its claimer's account the first time it is used, where the claim did not bind it.
        if (account === undefined && by.account) deed.set('account', by.account);
        else if (account !== by.account && !by.isStaff) return by.tellCliloc(1154595); // Your account is not linked to this lighthouse.
      }
      const go = (index: number): void => {
        if (!deed.exists || !inPack(deed, by)) return;
        place(deed, by, type, index);
      };
      if (type.looks.length === 1) return go(0);
      if (type.pictures) return chooseBanner(by, type, go);
      chooseLook(by, type, go);
    }

    /** Whether a house's own pieces stand above a spot: a roof, or a floor overhead. */
    function roofed(at: Required<Spot>, house: number): boolean {
      const one = engine.allHouses().find((h) => h.serial === house);
      if (!one) return false;
      const pieces =
        engine.houseDesign(house)?.pieces ?? engine.multiPieces(one.multi)?.pieces ?? [];
      return pieces.some(
        (piece) =>
          one.x + piece.x === at.x && one.y + piece.y === at.y && one.z + piece.z > at.z + 2,
      );
    }

    /** The water of a house's water feature: a koi pond's (and what else is a water source). */
    const WATERS = new Set<number>([
      ...(rewardAddonOf('koi pond deed')?.looks.flatMap((look) =>
        look.pieces.map((one) => one.graphic),
      ) ?? []),
    ]);
    /**
     * Where a water wheel may stand: as any add-on may, or on the water of a
     * water feature in a house its user owns or co-owns, where nothing but the
     * water is in the way.
     */
    function onWater(
      by: Being,
      at: Required<Spot>,
    ): { problem: number } | { house: number } | undefined {
      const fit = addons()?.fitProblem(by, at, undefined, 0, true);
      if (!fit || !('problem' in fit) || fit.problem !== 500269) return fit;
      const house = engine.houseAt(at);
      if (!house || !houses()?.coOwns(by, house.serial)) return fit;
      const water = shard
        .thingsAt(at)
        .filter((thing) => !thing.movable && Math.abs((thing.spot?.z ?? at.z) - at.z) < 16);
      if (water.length === 0 || !water.every((thing) => WATERS.has(thing.graphic))) return fit;
      if (shard.at(at).some((who) => Math.abs(who.z - at.z) < 16)) return fit;
      return { house: house.serial };
    }

    function place(deed: Thing, by: Being, type: RewardAddonType, index: number): void {
      const look = type.looks[index]!;
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !deed.exists) return;
          if (!inPack(deed, by)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
          const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
          let house: number | undefined;
          const seen = new Set<string>();
          for (const piece of look.pieces) {
            const key = `${piece.dx},${piece.dy}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const at = { map: by.map, x: spot.x + piece.dx, y: spot.y + piece.dy, z };
            // On whatever floor of the house was picked.
            const fit = type.onWater
              ? onWater(by, at)
              : addons()?.fitProblem(by, at, look.wall, 0, true);
            if (!fit) return;
            if ('problem' in fit) return by.tellCliloc(fit.problem);
            if (house !== undefined && fit.house !== house) return by.tellCliloc(500269); // You cannot build that there.
            house = fit.house;
            // A lighthouse stands under open sky.
            if (type.behaviour === 'lighthouse' && roofed(at, fit.house))
              return by.tellCliloc(500269);
          }
          if (house === undefined) return;
          const made: Thing[] = [];
          for (const piece of look.pieces) {
            const at = {
              map: by.map,
              x: spot.x + piece.dx,
              y: spot.y + piece.dy,
              z: z + (piece.dz ?? 0),
            };
            const kind =
              piece.role === 'shed'
                ? 'garden shed'
                : piece.role === 'barrel'
                  ? 'garden shed barrel'
                  : PIECE;
            const thing = shard.create(kind, at);
            if (!thing) {
              for (const done of made) done.remove();
              return by.tellCliloc(500269);
            }
            // At its own height: a koi pond's water and a gem cart's gems lie above the floor.
            thing.place(at);
            if (thing.graphic !== piece.graphic) engine.setGraphic(thing, piece.graphic);
            const cliloc = piece.cliloc ?? type.pieceCliloc;
            if (cliloc !== undefined) thing.set('cliloc', cliloc);
            if (piece.role) thing.set('role', piece.role);
            made.push(thing);
          }
          const head = made[0]!;
          head.set('rewardAddon', type.deed);
          head.set('look', index);
          // A station's tool is its trade's tool to game/crafting/crafting.ts.
          if (type.trade) head.set('stationTrade', type.trade);
          // What the deed kept comes back with it.
          for (const key of [
            'held',
            'since',
            'charges',
            'uses',
            'maps',
            'account',
            'level',
            'bench',
          ])
            if (deed.data[key] !== undefined) head.set(key, deed.data[key]);
          if (type.dyeable && deed.hue) for (const one of made) one.setHue(deed.hue);
          // A store fills by the days it stands: the days its deed lay in a pack are not counted.
          const kind = storeKindOf(type, look);
          if (kind) head.set('since', Date.now());
          if (type.behaviour === 'sheep') showSheep(head, Number(head.data['held'] ?? 0));
          const year = deed.data['rewardYear'];
          addons()?.adopt(made, type.deed, house, by, {
            answers: 'reward-addons',
            ...(typeof year === 'number' ? { deedData: { rewardYear: year } } : {}),
          });
          deed.remove();
          remember(head.serial);
          if (type.behaviour === 'lighthouse') by.tellCliloc(1154596); // Ships placed by this account will now be linked to this lighthouse when they decay. Lost ships will be  found in your house moving crate.
        },
        undefined,
        { ground: true },
      );
    }

    /** What a placed one's deed is to keep: its year, and what it holds. */
    function keptOf(head: Thing, type: RewardAddonType, look: Look): Record<string, unknown> {
      const kept: Record<string, unknown> = {};
      const kind = storeKindOf(type, look);
      if (kind) {
        kept['held'] = heldNow(head, kind);
        kept['since'] = head.data['since'];
      }
      for (const key of ['charges', 'uses', 'maps', 'account', 'level', 'bench'])
        if (head.data[key] !== undefined) kept[key] = head.data[key];
      return kept;
    }

    function chopped(by: Being, piece: Thing): void {
      const found = headOf(piece);
      if (!found) return;
      const { head, type, look } = found;
      if (!ownerOrPlacer(head, by)) return by.tellCliloc(1113134); // You can only redeed items in your own house!
      const kept = keptOf(head, type, look);
      const at = spotOf(head);
      const taken = addons()?.takeOff(head);
      if (!taken) return;
      forget(head.serial);
      if (at) engine.soundAt(at, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      const deed = by.give(type.deed, 1);
      if (deed) {
        for (const [key, value] of Object.entries({ ...(taken.deedData ?? {}), ...kept }))
          deed.set(key, value);
        deed.set('blessed', true);
        if (type.dyeable && taken.hue) deed.setHue(taken.hue);
      }
      engine.announce('house.addon.redeeded', {
        ...engine.describe(by),
        addon: type.deed.replace(/ deed$/, ''),
        house: taken.house,
      });
    }

    function falling(pieces: readonly Thing[]): Record<string, unknown> | undefined {
      const found = pieces[0] ? headOf(pieces[0]) : undefined;
      if (!found) return undefined;
      forget(found.head.serial);
      return { ...keptOf(found.head, found.type, found.look), blessed: true };
    }

    // ---- using a placed one ------------------------------------------------------------------

    function usePiece(piece: Thing, by: Being): void {
      const found = headOf(piece);
      if (!found || !by.isPlayer) return;
      const { head, type, look } = found;
      if (by.dead) {
        if (type.behaviour === 'ankh') offerLife(by, head);
        return;
      }
      switch (type.behaviour) {
        case 'stump':
        case 'cart':
        case 'sheep':
          return harvest(head, piece, by, type, look);
        case 'rug':
          return rugGift(head, by, type);
        case 'cannon':
          return useCannon(head, by, look);
        case 'station':
          if (piece.data['role'] === 'tool') return useStation(head, by);
          return;
        case 'locker':
          if (!within(by, head, 2)) return by.tellCliloc(500446); // That is too far away.
          if (!mayUse(head, by, 'locker')) return by.tellCliloc(503301); // You don't have permission to do that.
          return showLocker(head, by, 0);
        case 'gadgetry':
          return buildGolem(head, piece, by);
        case 'totem':
          return takeEssence(head, piece, by);
        case 'repair':
          return openBench(head, by);
        default:
          return;
      }
    }

    /** Within so many tiles of any piece of it. */
    const within = (by: Being, head: Thing, range: number): boolean =>
      piecesOf(head).some((one) => {
        const at = spotOf(one);
        return at !== undefined && at.map === by.map && by.distanceTo(at) <= range;
      });

    function receive(piece: Thing, given: Thing, by: Being): boolean {
      const found = headOf(piece);
      if (!found) return false;
      const { head, type } = found;
      if (type.behaviour === 'station') return chargeStation(head, given, by, type);
      if (type.behaviour === 'locker') return addToLocker(head, given, by);
      if (type.behaviour === 'repair') {
        if (!within(by, head, 2)) return (by.tellCliloc(500325), false); // I am too far away to do that.
        if (!mayUse(head, by, 'repair')) return (by.tellCliloc(1061637), false); // You are not allowed to access this.
        addToBench(head, given, by);
        return false;
      }
      return false;
    }

    // ---- the cannon ------------------------------------------------------------------------

    const findKeg = (by: Being): Thing | undefined => {
      const look = (container: Thing): Thing | undefined => {
        for (const thing of container.contents()) {
          if (
            thing.kind === 'potion keg' &&
            thing.data['held'] === 100 &&
            CANNON_CHARGES[String(thing.data['potion'])] !== undefined
          )
            return thing;
          const deeper = thing.isContainer ? look(thing) : undefined;
          if (deeper) return deeper;
        }
        return undefined;
      };
      return by.pack ? look(by.pack) : undefined;
    };

    function useCannon(head: Thing, by: Being, look: Look): void {
      const at = spotOf(head);
      if (!at || by.distanceTo(at) > 2) return by.tellCliloc(1076766); // That is too far away.
      if (Number(head.data['charges'] ?? 0) > 0) {
        return by.pickThen(
          (picked) => {
            const target = picked?.spot ?? picked?.thing?.spot ?? picked?.being;
            if (!target || !head.exists) return;
            const charges = Number(head.data['charges'] ?? 0);
            if (charges <= 0) return;
            const spot = { map: by.map, x: target.x, y: target.y, z: target.z ?? at.z };
            if (!by.lineTo(spot)) return by.tellCliloc(1049630); // You cannot see that target!
            const aim = cannonAim(look.facing ?? 'south', spot.x - at.x, spot.y - at.y);
            if (aim === 'near') return by.tellCliloc(1076215); // Cannon must be aimed farther away.
            if (aim === 'off') return by.tellCliloc(1076203); // Target out of range.
            engine.sparkle(spot, pickOne(CANNON_BURSTS), pickOne(CANNON_SOUNDS));
            for (let more = random(3); more > 0; more--)
              engine.sparkle(
                { ...spot, x: spot.x + between(-1, 1), y: spot.y + between(-1, 1) },
                pickOne(CANNON_BURSTS),
                0,
              );
            head.set('charges', charges - 1);
            shard.emit('fired', { ...engine.describe(by), addon: head.serial, left: charges - 1 });
          },
          undefined,
          { ground: true },
        );
      }
      const keg = findKeg(by);
      if (!keg) return by.tellCliloc(1076198); // You do not have a full keg of explosion potions needed to recharge the cannon.
      const gives = CANNON_CHARGES[String(keg.data['potion'])]!;
      kegSheet(gives).showThen(by, (answer) => {
        if (answer?.pressed !== 'recharge' || !head.exists) return;
        if (!keg.exists || !inPack(keg, by) || keg.data['held'] !== 100)
          return by.tellCliloc(1076198);
        head.set('charges', gives);
        keg.remove();
        by.tellCliloc(1076199); // Your cannon is recharged.
        shard.emit('recharged', { ...engine.describe(by), addon: head.serial, charges: gives });
      });
    }

    // ---- the ankh of sacrifice ---------------------------------------------------------------

    function offerLife(ghost: Being, head: Thing): void {
      if (!ghost.dead || !ghost.isPlayer) return;
      if (!within(ghost, head, 2)) return ghost.tellCliloc(500446); // That is too far away.
      const next = Number(ghost.saved['ankhOfSacrifice'] ?? 0);
      if (next > Date.now()) {
        const left = next - Date.now();
        return left >= 60_000
          ? ghost.tellCliloc(1079265, undefined, { args: String(Math.round(left / 60_000)) }) // You must wait ~1_minutes~ minutes before you can use this item.
          : ghost.tellCliloc(1079263, undefined, { args: String(Math.ceil(left / 1000)) }); // You must wait ~1_seconds~ seconds before you can use this item.
      }
      resurrectionSheet().showThen(ghost, (answer) => {
        if (answer?.pressed !== true || !ghost.dead || !head.exists) return;
        if (engine.standableZ({ map: ghost.map, x: ghost.x, y: ghost.y }) === undefined)
          return ghost.tellCliloc(502391); // Thou can not be resurrected there!
        if (Number(ghost.saved['ankhOfSacrifice'] ?? 0) > Date.now()) return;
        ghost.save('ankhOfSacrifice', Date.now() + ANKH_EVERY);
        ghost.sound(0x214);
        if (engine.resurrect(ghost)) ghost.effect(0x376a, { speed: 10, duration: 16 });
        shard.emit('raised', { ...engine.describe(ghost), addon: head.serial });
      });
    }

    /** The ghosts within a pace of an ankh of sacrifice when they last arrived anywhere, offered life only on coming near. */
    const nearAnkh = new Set<number>();
    onLogout((who) => void nearAnkh.delete(who.serial));
    onArrive((who) => {
      if (!who.isPlayer || !who.dead) return void nearAnkh.delete(who.serial);
      const found = engine
        .thingsNear(who, 1)
        .map((thing) => (thing.kind === PIECE ? headOf(thing) : undefined))
        .find((one) => one?.type.behaviour === 'ankh');
      const was = nearAnkh.has(who.serial);
      if (found) nearAnkh.add(who.serial);
      else nearAnkh.delete(who.serial);
      if (found && !was) offerLife(who, found.head);
    });

    // ---- the craft stations ------------------------------------------------------------------

    function stationProblem(tool: Thing, by: Being): number | undefined {
      const found = headOf(tool);
      if (!found || found.type.behaviour !== 'station' || found.head.data['on'] !== true)
        return 1061637; // You are not allowed to access this.
      const at = spotOf(tool);
      if (!at || at.map !== by.map || by.distanceTo(at) > STATION_REACH) return 500325; // I am too far away to do that.
      if (!mayUse(found.head, by, 'station')) return 1061637;
      if (Number(found.head.data['uses'] ?? 0) <= 0) return 1044038; // You have worn out your tool!
      return undefined;
    }

    function useStation(head: Thing, by: Being): void {
      if (head.data['on'] !== true) return;
      const at = spotOf(head);
      if (!at || by.distanceTo(at) > STATION_REACH) return by.tellCliloc(500325); // I am too far away to do that.
      if (!mayUse(head, by, 'station')) return head.sayCliloc(1061637, undefined, 0x3e9); // You are not allowed to access this.
      use<{ open(by: Being, tool: Thing): void }>('crafting')?.open(by, head);
    }

    function turnStation(head: Thing, by: Being): void {
      const look = headOf(head)?.look;
      const tool = look?.pieces.find((piece) => piece.role === 'tool');
      if (!tool) return;
      const on = head.data['on'] !== true;
      head.set('on', on ? true : undefined);
      engine.setGraphic(head, on ? (tool.active ?? tool.graphic) : tool.graphic);
      if (on) by.sound(84);
    }

    function chargeStation(head: Thing, given: Thing, by: Being, type: RewardAddonType): boolean {
      if (!mayUse(head, by, 'station')) {
        by.tellCliloc(1061637); // You are not allowed to access this.
        return false;
      }
      const crafting = use<{ tradeOf(tool: Thing): string | undefined }>('crafting');
      // A plain tool of the trade: no runic, ancient or other special one.
      if (
        (given.kind !== 'craft tool' && given.kind !== 'blowpipe') ||
        crafting?.tradeOf(given) !== type.trade
      ) {
        by.tellCliloc(1074836); // The container cannot hold that type of object.
        return false;
      }
      const uses = Number(head.data['uses'] ?? 0);
      if (uses >= STATION_CHARGES) {
        by.tellCliloc(1155740); // Adding this to the power tool would put it over the max number of charges the tool can hold.
        return false;
      }
      const has =
        typeof given.data['uses'] === 'number'
          ? given.data['uses']
          : Number(engine.settingsOf('system', 'crafting')['toolUses'] ?? 50);
      const adding = Math.min(has, STATION_CHARGES - uses);
      head.set('uses', uses + adding);
      if (has - adding <= 0) given.remove();
      else given.set('uses', has - adding);
      by.tellCliloc(1155741); // Charges have been added to the power tool.
      const at = spotOf(head);
      if (at) engine.soundAt(at, 0x42);
      shard.emit('charged', { ...engine.describe(by), addon: head.serial, uses: uses + adding });
      return false;
    }

    // ---- the Gargish Totem of Essence ------------------------------------------------------------

    function takeEssence(head: Thing, piece: Thing, by: Being): void {
      const at = spotOf(piece);
      if (
        !at ||
        at.map !== by.map ||
        by.distanceTo(at) > 2 ||
        !by.lineTo(piece) ||
        Math.abs(by.z - at.z) >= 3
      )
        return by.tellCliloc(1019045); // I can't reach that.
      const house = engine.houseAt(by)?.serial;
      if (house === undefined || house !== houseOf(head) || !ownerOrPlacer(head, by))
        return by.tellCliloc(502092); // You must be in your house to do this.
      const held = heldNow(head, 'totem');
      if (held <= 0) return by.tellCliloc(1150083); // There are currently no resources to collect.
      const what = pickOne(TOTEM_ESSENCES);
      const made = by.pack?.add(what, 1, { apart: true });
      if (!made) return by.tellCliloc(1078837); // Your backpack is full! Please make room and try again.
      head.set('held', held - 1);
      by.tellCliloc(1159557); // Essences have been placed in your backpack.
      shard.emit('harvested', {
        ...engine.describe(by),
        addon: head.serial,
        deed: 'gargish totem of essence deed',
        what,
        amount: 1,
      });
    }

    // ---- the repair bench --------------------------------------------------------------------

    /** What a bench holds of each trade: the skill of its deeds and how many. */
    type Bench = Record<string, { skill: number; charges: number }>;
    const benchOf = (head: Thing): Bench => ({
      ...((head.data['bench'] as Bench | undefined) ?? {}),
    });

    function openBench(head: Thing, by: Being): void {
      if (!within(by, head, 2)) return by.tellCliloc(500325); // I am too far away to do that.
      if (houseOf(head) === undefined || engine.houseAt(by)?.serial !== houseOf(head))
        return by.tellCliloc(502092); // You must be in your house to do this.
      if (!mayUse(head, by, 'repair')) return head.sayCliloc(1061637, undefined, 0x3e9); // You are not allowed to access this.
      benchSheet(benchOf(head)).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (!pressed || !head.exists) return;
        if (!within(by, head, 2)) return by.tellCliloc(500295); // You are too far away to do that.
        if (!mayUse(head, by, 'repair')) return by.tellCliloc(1061637);
        if (pressed === 'add') {
          by.tellCliloc(1158871); // Which repair deed or container of repair deeds do you wish to add to the repair bench?
          return by.pickThen(
            (picked) => {
              const thing = picked?.thing;
              if (thing && head.exists) addToBench(head, thing, by);
              if (head.exists && within(by, head, 2)) openBench(head, by);
            },
            undefined,
            { ground: false },
          );
        }
        const trade = 'mend' in pressed ? pressed.mend : pressed.clear;
        if (!BENCH_TRADES.some((one) => one.trade === trade)) return;
        if ('mend' in pressed) return mendAtBench(head, by, trade);
        return clearBench(head, by, trade);
      });
    }

    /** One contract, or every one in a container, into a bench: false when it was none. */
    function addToBench(head: Thing, given: Thing, by: Being): void {
      const isContract = (thing: Thing): boolean => thing.kind === 'repair service contract';
      const one = (contract: Thing, loud: boolean): void => {
        const trade = String(contract.data['trade'] ?? '');
        const skill = Number(contract.data['skill'] ?? 0);
        if (!BENCH_TRADES.some((t) => t.trade === trade)) {
          if (loud) by.tellCliloc(1158865); // That is not a valid repair contract or container.
          return;
        }
        const bench = benchOf(head);
        const held = bench[trade] ?? { skill: 0, charges: 0 };
        if (held.charges >= BENCH_CHARGES) {
          by.tellCliloc(1158778); // This would exceed the maximum charges allowed on this magic item.
          return;
        }
        if (held.charges > 0 && held.skill !== skill) {
          if (loud) by.tellCliloc(1158866); // The repair bench contains deeds that do not match the skill of the deed you are trying to add.
          return;
        }
        bench[trade] = { skill, charges: held.charges + 1 };
        head.set('bench', bench);
        contract.remove();
      };
      if (isContract(given)) {
        if (!given.holder?.is(by) && !within(by, head, 2)) return by.tellCliloc(500446); // That is too far away.
        return one(given, true);
      }
      if (given.isContainer && (given.holder?.is(by) || given.isWithin(by.pack!))) {
        const contracts = given.contents().filter(isContract);
        if (contracts.length === 0) return by.tellCliloc(1158865);
        for (const contract of contracts) one(contract, false);
        return;
      }
      by.tellCliloc(1158865);
    }

    function mendAtBench(head: Thing, by: Being, trade: string): void {
      const held = benchOf(head)[trade];
      if (!held || held.charges <= 0) return by.tellCliloc(1044038); // You have worn out your tool!
      by.tellCliloc(1044276); // Target an item to repair.
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing || !head.exists) return;
          if (!within(by, head, 2)) return by.tellCliloc(500295); // You are too far away to do that.
          const now = benchOf(head);
          const charge = now[trade];
          if (!charge || charge.charges <= 0) return by.tellCliloc(1044038);
          const tried =
            use<{ benchMend(by: Being, trade: string, thing: Thing, skill: number): boolean }>(
              'crafting',
            )?.benchMend(by, trade, thing, charge.skill) ?? false;
          if (!tried) return;
          now[trade] = { ...charge, charges: charge.charges - 1 };
          head.set('bench', now);
          shard.emit('repaired', {
            ...engine.describe(by),
            addon: head.serial,
            trade,
            item: thing.serial,
            charges: charge.charges - 1,
          });
        },
        undefined,
        { ground: false },
      );
    }

    function clearBench(head: Thing, by: Being, trade: string): void {
      const house = houseOf(head);
      if (!by.isStaff && (house === undefined || !houses()?.owns(by, house)))
        return by.tellCliloc(1005213); // You can't do that
      const cliloc = BENCH_TRADES.find((one) => one.trade === trade)!.cliloc;
      benchClearSheet(cliloc).showThen(by, (answer) => {
        if (answer?.pressed !== 'ok' || !head.exists) return;
        const bench = benchOf(head);
        delete bench[trade];
        head.set('bench', bench);
        by.tellCliloc(1158873, undefined, { args: `#${cliloc}` }); // You clear all the ~1_SKILL~ charges from the bench.
        openBench(head, by);
      });
    }

    // ---- Davies' Locker ------------------------------------------------------------------------

    const keptMaps = (head: Thing): Kept[] => [
      ...((head.data['maps'] as Kept[] | undefined) ?? []),
    ];
    const LOCKER_KINDS = new Set(['treasure map', 'sos', 'message in a bottle']);

    function addToLocker(head: Thing, given: Thing, by: Being): boolean {
      if (!mayUse(head, by, 'locker')) {
        by.tellCliloc(503301); // You don't have permission to do that.
        return false;
      }
      if (!within(by, head, 2)) {
        by.tellCliloc(3000268); // that is too far away.
        return false;
      }
      if (!LOCKER_KINDS.has(given.kind ?? '')) {
        by.tellCliloc(1153564); // That is not a treasure map or message in a bottle.
        return false;
      }
      const maps = keptMaps(head);
      if (maps.length >= LOCKER_HOLDS) {
        by.tellCliloc(1153565); // The locker is full
        return false;
      }
      maps.push({
        kind: given.kind!,
        hue: given.hue,
        ...(given.named ? { name: given.name } : {}),
        data: { ...given.data },
      });
      head.set('maps', maps);
      return true;
    }

    const facetName = (one: Kept): string => {
      const target = one.data['target'] as { map?: number } | undefined;
      const map = one.kind === 'sos' ? (target?.map ?? 1) : Number(one.data['facet'] ?? 1);
      return engine.mapName(map);
    };
    const levelWords = (one: Kept): number => {
      if (one.kind !== 'treasure map') return 1153568; // S-O-S
      const level = Number(one.data['level'] ?? 1);
      // Publish 105's five: Stash (1158992) to Trove.
      if (one.data['ej'] === true && level >= 1) return 1158991 + level;
      return level >= 1 ? 1153572 + level : 1153569;
    };
    /** From Endless Journey a kept map not completed is of Publish 105's levels, as the world's maps are (game/features/treasure-maps/index.ts). */
    const hunts = ():
      { modernise(map: Thing): boolean; refreshName(map: Thing): void } | undefined =>
      use('treasure-maps');
    function moderniseKept(head: Thing): void {
      if (!engine.era.atLeast('ej')) return;
      const maps = keptMaps(head);
      let changed = false;
      for (const one of maps) {
        if (
          one.kind !== 'treasure map' ||
          one.data['ej'] === true ||
          one.data['completed'] === true
        )
          continue;
        const old = Number(one.data['level'] ?? 1);
        one.data = {
          ...one.data,
          ej: true,
          level: convertLevel(old),
          ...(old > 0 ? { package: PACKAGES[random(PACKAGES.length)]! } : {}),
        };
        delete one.name;
        changed = true;
      }
      if (changed) head.set('maps', maps);
    }
    const whereOf = (one: Kept): string | undefined => {
      if (one.kind === 'treasure map') {
        const chest = one.data['chest'] as [number, number] | undefined;
        return one.data['decoder'] !== undefined && chest ? `${chest[0]}\t${chest[1]}` : undefined;
      }
      const target = one.data['target'] as { x: number; y: number } | undefined;
      return one.kind === 'sos' && target ? `${target.x}\t${target.y}` : undefined;
    };
    const statusWords = (one: Kept): number =>
      one.kind === 'message in a bottle'
        ? 1153570 // Unopened
        : one.kind === 'sos'
          ? 1153571 // Opened
          : one.data['completed'] === true
            ? 1153582 // Completed
            : one.data['decoder'] !== undefined
              ? 1153581 // Decoded
              : 1153580; // Not Decoded

    function showLocker(head: Thing, by: Being, page: number): void {
      moderniseKept(head);
      const maps = keptMaps(head);
      const pages = Math.max(1, Math.ceil(maps.length / PER_PAGE));
      const now = Math.max(0, Math.min(page, pages - 1));
      lockerSheet({
        rows: maps.slice(now * PER_PAGE, now * PER_PAGE + PER_PAGE).map((one, i) => {
          const where = whereOf(one);
          return {
            index: now * PER_PAGE + i,
            facet: facetName(one),
            level: levelWords(one),
            ...(where !== undefined ? { where } : {}),
            status: statusWords(one),
          };
        }),
        count: maps.length,
        page: now,
        pages,
      }).showThen(by, (answer) => {
        if (!answer || !head.exists || !mayUse(head, by, 'locker')) return;
        const pressed = answer.pressed;
        if (pressed === 'add') {
          by.tellCliloc(1153563); // Target maps in your backpack or a sub-container to add them to the Locker. When done, press ESC.
          return addTarget(head, by, now);
        }
        if (pressed === 'back') return showLocker(head, by, now - 1);
        if (pressed === 'next') return showLocker(head, by, now + 1);
        takeFromLocker(head, by, pressed.get, maps[pressed.get]);
        return showLocker(head, by, now);
      });
    }

    function addTarget(head: Thing, by: Being, page: number): void {
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing || !head.exists) return showLocker(head, by, page);
          if (!inPack(thing, by))
            by.tellCliloc(1054107); // This item must be in your backpack.
          else if (addToLocker(head, thing, by)) thing.remove();
          addTarget(head, by, page);
        },
        undefined,
        { ground: false },
      );
    }

    /** Takes out the map that was shown on the row pressed: found again by what it is, since another may have added or taken one meanwhile. */
    function takeFromLocker(
      head: Thing,
      by: Being,
      row: number,
      shown: ReturnType<typeof keptMaps>[number] | undefined,
    ): void {
      const maps = keptMaps(head);
      const same = (one: (typeof maps)[number] | undefined): boolean =>
        one !== undefined && JSON.stringify(one) === JSON.stringify(shown);
      const index = same(maps[row]) ? row : maps.findIndex(same);
      const one = maps[index];
      if (!one || !by.pack) return;
      const made = by.pack.add(one.kind, 1, { apart: true });
      if (!made) return by.tellCliloc(1078837); // Your backpack is full! Please make room and try again.
      for (const [key, value] of Object.entries(one.data)) made.set(key, value);
      if (one.hue) made.setHue(one.hue);
      if (one.name) made.rename(one.name);
      else if (made.kind === 'treasure map') hunts()?.refreshName(made);
      maps.splice(index, 1);
      head.set('maps', maps);
    }

    // ---- the gadgetry table ------------------------------------------------------------------

    function buildGolem(head: Thing, piece: Thing, by: Being): void {
      const at = spotOf(piece);
      if (!at || by.distanceTo(at) > 3) return by.tellCliloc(1019045); // I can't reach that.
      if (engine.houseAt(by) === undefined) return by.tellCliloc(502092); // You must be in your house to do this.
      if (!mayUse(head, by, 'gadgetry')) return by.tellCliloc(1061637); // You are not allowed to access this.
      const pets = use<{
        handsFull(master: Being): number;
        readonly hands: number;
        petsOf(master: Being): Being[];
        stalled(master: Being): { id: number }[];
        adopt(pet: Creature, master: Being): void;
        idOf(pet: Being): number | undefined;
      }>('pets');
      if (!pets) return;
      if (pets.handsFull(by) + GOLEM_SLOTS > pets.hands) return by.tellCliloc(1049607); // You have too many followers to control that creature.
      if (pets.petsOf(by).some((pet) => isGolem(pet))) return by.tellCliloc(1154576); // You cannot build another golem at this time because you are currently in control of one.
      const mine = store.get<Record<string, number[]>>('golems') ?? {};
      const stalled = new Set(pets.stalled(by).map((one) => one.id));
      if ((mine[by.serial] ?? []).some((id) => stalled.has(id))) return by.tellCliloc(1154577); // You cannot build another golem at this time because you have one in the stables.
      if (Number(head.data['nextGolem'] ?? 0) > Date.now()) return by.tellCliloc(1154578); // A golem can only be built once every 24 hours.
      const golem = shard.spawn('gadgetry table golem', { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!golem) return;
      const scalar = golemScalar(by.skill('Tinkering'));
      const str = between(Math.floor(550 * scalar), Math.floor(600 * scalar));
      golem.setBaseStat('str', str);
      golem.setBaseStat('dex', between(Math.floor(125 * scalar), Math.floor(150 * scalar)));
      golem.setBaseStat('int', between(Math.floor(200 * scalar), Math.floor(225 * scalar)));
      golem.setHitsMax(50 + Math.floor(str / 2));
      golem.setHits(50 + Math.floor(str / 2));
      pets.adopt(golem, by);
      const id = pets.idOf(golem);
      if (id !== undefined)
        store.set('golems', { ...mine, [by.serial]: [...(mine[by.serial] ?? []), id].slice(-20) });
      head.set('nextGolem', Date.now() + GOLEM_EVERY);
      by.sound(0x241);
      shard.emit('golem', { ...engine.describe(by), addon: head.serial, golem: golem.serial, str });
    }
    const isGolem = (pet: Being): boolean => /gadgetry ?table ?golem/.test(pet.kind ?? '');

    // ---- the garden shed ---------------------------------------------------------------------

    /** The shed's first piece, whose level it keeps, for either of its containers. */
    const shedHead = (part: Thing): Thing | undefined => {
      const found = headOf(part);
      return found?.type.behaviour === 'shed' ? found.head : undefined;
    };
    function openShed(shed: Thing, by: Being): void {
      const head = shedHead(shed);
      if (!head) return by.isStaff ? by.lookIn(shed) : undefined;
      if (!mayUse(head, by, 'shed')) return by.tellCliloc(1061637); // You are not allowed to access this.
      by.lookIn(shed);
    }
    function fillShed(shed: Thing, given: Thing, by: Being): boolean {
      const head = shedHead(shed);
      if (!head || !mayUse(head, by, 'shed')) {
        by.tellCliloc(1061637);
        return false;
      }
      if (!shed.fits(given.graphic, given.amount)) {
        by.tellCliloc(1080017); // That container cannot hold more items.
        return false;
      }
      return given.putIn(shed);
    }

    // ---- the access level ----------------------------------------------------------------------

    function setLevel(head: Thing, by: Being, behaviour: string): void {
      const choices: readonly Choice<Level>[] = [
        ['owner', 1061277], // Owner Only
        ['co-owner', 1061278], // Co-Owners
        ['friend', 1061279], // Friends
        ['guild', 1063455], // Guild Members
        ['anyone', 1061626], // Anyone
      ];
      const now = levelOf(head, DEFAULT_LEVEL[behaviour] ?? 'owner');
      accessWindow({ look: 'simple', kind: ACCESS_WINDOW, choices, now }).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || !head.exists || level === now) return by.tellCliloc(1061281); // Access level unchanged.
        head.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; ghosts?: boolean; run: () => void }[] {
      if (!viewer.isPlayer) return [];
      const found =
        thing.kind === PIECE || thing.kind === 'garden shed' || thing.kind === 'garden shed barrel'
          ? headOf(thing)
          : undefined;
      if (!found) return [];
      const { head, type } = found;
      if (type.behaviour === 'ankh') {
        const fame = use<{
          karmaLocked(who: Being): boolean;
          setKarmaLocked(who: Being, locked: boolean): void;
        }>('fame');
        const locked = fame?.karmaLocked(viewer) ?? false;
        return [
          {
            cliloc: locked ? 3006197 : 3006196, // Unlock Karma / Lock Karma
            range: 2,
            enabled: !viewer.dead,
            run: () => {
              if (!within(viewer, head, 2)) return viewer.tellCliloc(500446); // That is too far away.
              fame?.setKarmaLocked(viewer, !locked);
              viewer.tellCliloc(!locked ? 1060192 : 1060191); // Your karma has been locked. / unlocked.
            },
          },
          {
            cliloc: 3006195, // Resurrect
            range: 2,
            enabled: viewer.dead,
            ghosts: true,
            run: () => offerLife(viewer, head),
          },
        ];
      }
      const entries: { cliloc: number; range: number; run: () => void }[] = [];
      if (
        type.behaviour === 'station' &&
        thing.data['role'] === 'tool' &&
        mayUse(head, viewer, 'station')
      )
        entries.push({ cliloc: 1155742, range: 8, run: () => turnStation(head, viewer) }); // Toggle: On/Off
      // The granite cart is a cart whose access is set as the craft stations' is.
      const access = found.look.sort === 'granite' ? 'granite' : type.behaviour;
      if (
        ['station', 'locker', 'gadgetry', 'shed', 'repair', 'granite'].includes(access) &&
        ownerOrPlacer(head, viewer)
      )
        entries.push({
          cliloc: 3006203,
          range: 6,
          run: () => setLevel(head, viewer, access),
        }); // Set Access Level
      return entries;
    }

    // ---- tooltips --------------------------------------------------------------------------

    function deedTooltip(deed: Thing): readonly TooltipLine[] {
      const type = rewardAddonOf(deed.kind);
      if (!type) return [];
      if (type.behaviour === 'station')
        return [{ cliloc: 1060584, args: String(Number(deed.data['uses'] ?? 0)) }]; // uses remaining: ~1_val~
      if (type.behaviour === 'cannon')
        return [{ cliloc: 1076207, args: String(Number(deed.data['charges'] ?? 0)) }]; // Remaining Charges: ~1_val~
      if (type.behaviour === 'locker')
        return [{ cliloc: 1153648, args: String(((deed.data['maps'] as Kept[]) ?? []).length) }]; // ~1_COUNT~ maps
      if (type.behaviour === 'repair') return [benchLine(deed.data['bench'] as Bench | undefined)];
      return [];
    }
    /** A bench's charges of each trade, as its deed's tooltip lists them: Tinkering (none here), Blacksmithing, Carpentry, Tailoring, Fletching, Masonry, Glassblowing. */
    const benchLine = (bench: Bench | undefined): TooltipLine => ({
      cliloc: 1158899,
      args: [
        'Tinkering',
        'Blacksmithy',
        'Carpentry',
        'Tailoring',
        'BowFletching',
        'Masonry',
        'Glassblowing',
      ]
        .map((trade) => String(bench?.[trade]?.charges ?? 0))
        .join('\t'),
    });

    function pieceTooltip(piece: Thing): readonly TooltipLine[] {
      const found = headOf(piece);
      if (!found) return [];
      const { head, type, look } = found;
      const kind = storeKindOf(type, look);
      if (kind) {
        const held = accrue(
          kind,
          Number(head.data['held'] ?? 0),
          Number(head.data['since'] ?? Date.now()),
          Date.now(),
        ).held;
        const words =
          kind === 'rug'
            ? type.gives === 'map'
              ? 1150101 // Treasure Maps: ~1_val~
              : type.gives === 'seed'
                ? 1150102 // Seeds: ~1_val~
                : 1150103 // Messages in Bottles: ~1_val~
            : {
                stump: 1094719,
                ore: 1094724,
                gems: 1094723,
                sheep: 1151834,
                granite: 1159435, // Granite: ~1_COUNT~
                totem: 1159590, // Essences: ~1_COUNT~
              }[kind];
        return [{ cliloc: words, args: String(held) }];
      }
      if (type.behaviour === 'cannon')
        return [{ cliloc: 1076207, args: String(Number(head.data['charges'] ?? 0)) }];
      if (type.behaviour === 'station' && piece.data['role'] === 'tool')
        return [{ cliloc: 1060584, args: String(Number(head.data['uses'] ?? 0)) }];
      if (type.behaviour === 'locker')
        return [{ cliloc: 1153648, args: String(keptMaps(head).length) }];
      if (type.behaviour === 'repair') return [benchLine(benchOf(head))];
      return [];
    }

    // ---- the wall banner's dye -------------------------------------------------------------

    function dyePlaced(thing: Thing, by: Being, hue: number): boolean | undefined {
      const found = thing.kind === PIECE ? headOf(thing) : undefined;
      if (found?.type.behaviour !== 'banner' && !found?.type.dyeable) return undefined;
      const house = houseOf(found.head);
      if (!by.isStaff && (house === undefined || !houses()?.coOwns(by, house))) {
        by.tellCliloc(501023); // You must be the owner to use this item.
        return false;
      }
      for (const one of piecesOf(found.head)) one.setHue(hue);
      return true;
    }

    // ---- the lighthouse ------------------------------------------------------------------------

    function lighthouseHouse(account: string | undefined): number | undefined {
      if (!account) return undefined;
      for (const serial of placedList()) {
        const head = shard.thing(serial);
        if (!head?.exists || head.data['rewardAddon'] !== 'lighthouse deed') continue;
        if (head.data['account'] !== account) continue;
        const house = houseOf(head);
        if (house !== undefined) return house;
      }
      return undefined;
    }
    function shipPlaced(by: Being, rowboat: boolean): void {
      if (lighthouseHouse(by.account) === undefined) return;
      by.tellCliloc(rowboat ? 1154597 : 1154592); // Failed to link to lighthouse. / You have linked your boat lighthouse.
    }
    function shipDocked(by: Being): void {
      if (lighthouseHouse(by.account) !== undefined) by.tellCliloc(1154594); // You have unlinked your ship from your lighthouse.
    }
    function shipRecovered(owner: number, house: number, docked: Thing): void {
      shard.emit('recovered', {
        owner,
        name: shard.nameOf(owner) ?? '',
        house,
        docked: docked.serial,
      });
    }

    // ---- the cactus and the brazier ------------------------------------------------------------

    const carryYear = (from: Thing, to: Thing): void => {
      if (typeof from.data['rewardYear'] === 'number')
        to.set('rewardYear', from.data['rewardYear']);
    };
    function useCactusDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      const made = by.pack?.add('reward potted cactus', 1, { apart: true });
      if (!made) return by.tellCliloc(1078837); // Your backpack is full! Please make room and try again.
      engine.setGraphic(made, 0x1e0f + random(6));
      carryYear(deed, made);
      deed.remove();
    }
    function useBrazierDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1042038);
      const made = by.pack?.add('reward brazier', 1, { apart: true });
      if (!made) return by.tellCliloc(1078837);
      if (Math.random() < 0.5) engine.setGraphic(made, 0x19bb);
      carryYear(deed, made);
      deed.remove();
    }

    const litBraziers = (): number[] => store.get<number[]>('braziers') ?? [];
    const flameAt = (brazier: Thing): Required<Spot> | undefined => {
      const at = spotOf(brazier);
      return at ? { ...at, z: at.z + engine.tileInfo(brazier.graphic).height + 2 } : undefined;
    };
    function putOut(brazier: Thing): void {
      const flame = shard.thing(Number(brazier.data['flame'] ?? 0));
      if (flame?.exists) flame.remove();
      brazier.set('flame', undefined);
      store.set(
        'braziers',
        litBraziers().filter((serial) => serial !== brazier.serial),
      );
    }
    function useBrazier(brazier: Thing, by: Being): void {
      const at = spotOf(brazier);
      if (at && (at.map !== by.map || by.distanceTo(at) > 2)) return by.tellCliloc(1019045); // I can't reach that.
      if (brazier.data['lockedDown'] === undefined || !at) return by.tellCliloc(502692); // This must be in a house and be locked down to work.
      const house = engine.houseAt(by)?.serial;
      if (house === undefined || !houses()?.coOwns(by, house)) return by.tellCliloc(502436); // That is not accessible.
      if (brazier.data['flame'] !== undefined) return putOut(brazier);
      const spot = flameAt(brazier)!;
      const flame = shard.create('reward brazier flame', spot);
      if (!flame) return;
      flame.place(spot);
      flame.setFixed(true);
      brazier.set('flame', flame.serial);
      brazier.set('flameAt', [at.x, at.y, at.z]);
      store.set('braziers', [...litBraziers(), brazier.serial]);
    }
    /** A brazier no longer locked down where it was lit goes out. */
    function tendBraziers(): void {
      for (const serial of litBraziers()) {
        const brazier = shard.thing(serial);
        const at = brazier ? spotOf(brazier) : undefined;
        const was = brazier?.data['flameAt'] as [number, number, number] | undefined;
        if (
          brazier?.exists &&
          at &&
          brazier.data['lockedDown'] !== undefined &&
          was &&
          was[0] === at.x &&
          was[1] === at.y &&
          was[2] === at.z
        )
          continue;
        if (brazier) putOut(brazier);
        else
          store.set(
            'braziers',
            litBraziers().filter((one) => one !== serial),
          );
      }
    }
    every(10, tendBraziers);

    // The sheep statues show whether they have wool, as days go by.
    every(600, () => {
      for (const serial of placedList()) {
        const head = shard.thing(serial);
        if (!head?.exists) {
          forget(serial);
          continue;
        }
        if (head.data['rewardAddon'] === 'sheep statue deed') heldNow(head, 'sheep');
      }
    });

    // ---- for staff --------------------------------------------------------------------------

    function status(): RewardAddonsStatus {
      return {
        placed: placedList().flatMap((serial) => {
          const head = shard.thing(serial);
          const found = head ? headOf(head) : undefined;
          const at = head ? spotOf(head) : undefined;
          if (!found || !at) return [];
          const kind = storeKindOf(found.type, found.look);
          const next = Number(found.head.data['nextGolem'] ?? 0);
          const b = found.type.behaviour;
          return [
            {
              serial,
              deed: found.type.deed,
              behaviour: b,
              ...at,
              house: houseOf(found.head) ?? null,
              held: kind
                ? accrue(
                    kind,
                    Number(found.head.data['held'] ?? 0),
                    Number(found.head.data['since'] ?? Date.now()),
                    Date.now(),
                  ).held
                : null,
              most: kind ? STORES[kind].most : null,
              charges:
                b === 'cannon'
                  ? Number(found.head.data['charges'] ?? 0)
                  : b === 'station'
                    ? Number(found.head.data['uses'] ?? 0)
                    : b === 'repair'
                      ? Object.values(benchOf(found.head)).reduce(
                          (sum, one) => sum + one.charges,
                          0,
                        )
                      : null,
              on: b === 'station' ? found.head.data['on'] === true : null,
              maps: b === 'locker' ? keptMaps(found.head).length : null,
              account:
                b === 'lighthouse'
                  ? ((found.head.data['account'] as string | undefined) ?? null)
                  : null,
              nextGolem:
                b === 'gadgetry' && next > Date.now() ? new Date(next).toISOString() : null,
            },
          ];
        }),
        braziers: litBraziers().length,
      };
    }

    function staff(action: string, body: Record<string, unknown> = {}): string | { error: string } {
      if (!engine.era.atLeast('ml'))
        return { error: "The veterans' house add-ons are from Mondain's Legacy on." };
      if (action !== 'fill') return { error: 'Say the action: fill.' };
      const serial = Number(body['serial']);
      const head = placedList().includes(serial) ? shard.thing(serial) : undefined;
      const found = head ? headOf(head) : undefined;
      if (!found) return { error: "There is no placed veteran's add-on of that serial." };
      const kind = storeKindOf(found.type, found.look);
      if (kind) {
        found.head.set('held', STORES[kind].most);
        found.head.set('since', Date.now());
        if (kind === 'sheep') showSheep(found.head, STORES[kind].most);
        return `Filled it: ${STORES[kind].most}.`;
      }
      if (found.type.behaviour === 'station') {
        found.head.set('uses', STATION_CHARGES);
        return `Charged it: ${STATION_CHARGES}.`;
      }
      if (found.type.behaviour === 'cannon') {
        found.head.set('charges', CANNON_CHARGES['greater explosion potion']);
        return `Charged it: ${CANNON_CHARGES['greater explosion potion']}.`;
      }
      if (found.type.behaviour === 'gadgetry') {
        found.head.set('nextGolem', undefined);
        return 'It may build a golem now.';
      }
      return { error: 'That one holds nothing to fill.' };
    }

    command('rewardaddons', {
      access: 'gm',
      usage: 'rewardaddons',
      help: "says how many of the veterans' house add-ons are placed, of each kind, and how many braziers burn",
      run(by) {
        const s = status();
        const counts = new Map<string, number>();
        for (const one of s.placed) counts.set(one.deed, (counts.get(one.deed) ?? 0) + 1);
        by.tell(
          s.placed.length === 0
            ? `No veteran's house add-on is placed; ${s.braziers} braziers burn.`
            : `${[...counts].map(([deed, n]) => `${n} ${deed.replace(/ deed$/, '')}`).join(', ')}; ${s.braziers} braziers burn.`,
        );
      },
    });

    provide('reward-addons', {
      useDeed,
      usePiece,
      receive,
      deedTooltip,
      pieceTooltip,
      openShed,
      fillShed,
      useCactusDeed,
      useBrazierDeed,
      useBrazier,
      chopped,
      falling: (pieces: readonly Thing[]) => falling(pieces),
      thingMenu,
      stationProblem,
      dyePlaced,
      lighthouseHouse,
      shipPlaced,
      shipDocked,
      shipRecovered,
      status,
      staff,
    } satisfies RewardAddons);
  },
  {
    about:
      "The veterans' house add-ons that work: the decorative cannon, tree stumps, wall banners, mining carts, ankh of sacrifice, potted cactus and brazier (Mondain's Legacy); the sheep statue, rugs, Davies' Locker, garden shed, lighthouse, gadgetry table, sewing machine and smithing press (High Seas); the spinning lathe, fletching station, BBQ smoker, alchemy station, writing desk and koi pond (Time of Legends); the tinker bench, water wheel, repair bench, glass kiln, enchanted sculpting tool, enchanted granite cart and Gargish Totem of Essence (Endless Journey).",
    since: 'ml',
  },
);
