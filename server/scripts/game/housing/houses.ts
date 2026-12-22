import {
  system,
  type Being,
  type Spot,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import {
  Sheet,
  accessWindow,
  button,
  confirmDialog,
  dataTable,
  escapeMarkup,
  live,
  menu,
  noticeSheet,
  noticeThen,
  previews,
  sample,
  text,
  window,
  windowKind,
  type Answer,
  type Choice,
  type Laid,
} from '../_ui/index.ts';
import { CONVERTS, FOUNDATIONS, foundationOf, type Foundation } from './_foundations.ts';
import { onInnerSide, shutRow } from './_doors.ts';
import { bankBalance, payFromBank, payIntoBank } from '../economy/_bank.ts';
import { bedHeight } from '../features/store-items/_data.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';
import {
  CONTEST_HOUSES,
  contestHouseOf,
  keepOrCastle,
  type ContestHouse,
} from './_contest-houses.ts';

/**
 * Player housing, in every era this server offers. From Age of Shadows on the placement tool also
 * sells foundations, for houses built to their owner's own design, and a
 * classic house may be made one ("Convert Into Customizable House"); the
 * design tool is house-design.ts. From Endless Journey its Classic Houses
 * list the contest castles and keeps too (contest-houses.ts), and a keep or
 * castle may be swapped for another of its kind ("Securely Replace This
 * House").
 *
 * A house is bought as a deed (from an architect before Age of Shadows), or
 * from Age of Shadows on placed with an architect's placement tool and paid
 * for from the bank. Used, either shows the house's outline on the cursor;
 * it stands where it is placed if the ground there is fit: off the roads, out
 * of towns and dungeons, off Ilshenar and the lost lands, clear of other
 * buildings with a yard about it. One house to an account.
 *
 * From High Seas' Publish 69 (16 December 2010) a house's friends, access and
 * ban lists hold 250 each (140 from Age of Shadows, 50 before; the access
 * list had no limit), and nobody is a co-owner of more than ten houses.
 *
 * Its owner may make co-owners and friends, ban people (and, from Age of
 * Shadows on, keep it private, open only to those on its access list),
 * rename it, change its locks, make it public or private, change its sign,
 * hand it to another, or pull it down for the deed (or, placed with the
 * tool, for its price in the bank). All from its sign. Before Age of
 * Shadows its doors are locked, and open with its keys (two, one in the
 * pack and one in the bank; the owner needs one as anyone does) or from
 * inside; from Age of Shadows on there are
 * no keys and the doors open to whoever may come in. Whoever may not come in
 * (the banned, and from Age of Shadows on anyone not on a private house's
 * list) is stopped at its edge with "You may not enter." (501284); from
 * Samurai Empire on without a word.
 *
 * Inside, friends say "I wish to lock this down" (and "release this"),
 * co-owners "I wish to secure this" (a container, with a level of who may use
 * it: from Samurai Empire on, an owner ranked above ronin in a guild may give
 * it to the members of their guild), the owner "I wish to unsecure this"; "I wish to place a trash barrel",
 * "I wish to place a strongbox", "remove thyself" and "I ban thee" too. What
 * is locked down stays put and never decays, up to the house's limit; what a
 * friend puts into a locked-down container is locked down with it, and
 * nobody else puts anything in one. A strongbox is its co-owner's alone (the
 * owner's neither), is not released, and goes when they are a co-owner no
 * longer, leaving what it held where it stood. From High Seas on the owner,
 * inside, may Retrieve what is locked down or secure from its menu, into
 * their pack.
 *
 * Whoever comes into the game inside a house that would no longer let them
 * in is put outside, below the sign. From Age of Shadows on one who has
 * attacked another player in the last thirty seconds walks into no house,
 * and is shown its sign as a stranger is.
 *
 * A house left alone decays over five days, worse and worse, and falls
 * when it is gone: its things are left loose. From Mondain's Legacy it
 * decays by stages of random length instead: like new for an hour, slightly,
 * somewhat, fairly and greatly worn for a day to two each, in danger of
 * collapsing for twelve hours to a day; its stage, and when the next comes
 * by the game's clock, are kept over a restart. A friend opening its door, or
 * anyone using its sign (from Mondain's Legacy on, a friend), refreshes it.
 * From Age of Shadows on each account's newest house never decays while the
 * account is played: once none of its characters has been in the game for
 * the shard's `inactiveDays` (0, never, unless the shard sets it; the game has 180) the house
 * is condemned, nothing refreshes it, and it falls five days after that was
 * found unless one of the account comes back, which makes it whole again.
 *
 * An owner's character deleted, each house of theirs passes to another
 * character of the same account where one is left (before Age of Shadows
 * with new locks, both keys in their bank); where none is and it has
 * co-owners it is condemned, decaying from then in any era with nothing to
 * refresh it, so that they may take their things out; else it is pulled down
 * at once, nothing given back. Whoever is deleted leaves every house's lists.
 * Staff pulling a house down from the panel go through the same checks and
 * clean-up as its owner's demolish, the hour's wait and the refund aside.
 *
 * From Mondain's Legacy on a house holds a fifth more (storage and
 * lockdowns), and from High Seas (Publish 68, 12 October 2010) two fifths
 * more; a friend of it may be ejected, and it cannot be demolished in
 * the hour after it is built (1080178).
 *
 * From Age of Shadows on a house has a moving crate when there is something to keep for its owner:
 * what was locked down, secure or added on when the house was made
 * customizable (add-ons as their deeds), what a new design left no room for,
 * an unpaid vendor's goods (game/economy/player-vendors.ts). The crate is kept out of
 * sight, packed twenty things to a packing box, until the owner, inside,
 * has it brought out from the sign ("Relocate Moving Crate"); then it stands
 * at their feet for five minutes. Only the owner may take from it, nobody may
 * put anything in (1061145), and it goes when it is empty. What it holds
 * (not its packing boxes) counts against the house's storage, as the sign's
 * "Used by Moving Crate" says. A house with a
 * crate, vendors rented out in it, or a vendor's goods unclaimed, cannot be
 * pulled down (1062679, 1062680, 1062681).
 *
 * What is known of each house beyond what the server keeps (its lists, its
 * lockdowns and secures, its keys, its age) is in the system's store.
 * Offered as "houses".
 */

/** A classic house: its deed, its multi, where its centre is from the cursor, and what it holds. */
interface HouseType {
  deed: string;
  multi: number;
  offset: { x: number; y: number; z: number };
  price: number;
  /** Before Age of Shadows: lockdowns and secures. */
  lockdowns: number;
  secures: number;
  /** From Age of Shadows on: what the placement tool asks, and its storage and lockdowns. */
  cost: number;
  storage: number;
  aosLockdowns: number;
  /** Not sold as a deed. */
  unsold?: true;
}

const small = (deed: string, multi: number, cost: number): HouseType => ({
  deed,
  multi,
  offset: { x: 0, y: 4, z: 0 },
  price: 43800,
  lockdowns: 425,
  secures: 3,
  cost,
  storage: 489,
  aosLockdowns: 244,
});
export const HOUSE_TYPES: readonly HouseType[] = [
  small('stone-and-plaster house deed', 0x64, 36750),
  small('field stone house deed', 0x66, 36750),
  small('small brick house deed', 0x68, 36500),
  small('wooden house deed', 0x6a, 35000),
  small('wood-and-plaster house deed', 0x6c, 36500),
  small('thatched-roof cottage deed', 0x6e, 36500),
  {
    deed: 'stone workshop deed',
    multi: 0xa0,
    offset: { x: -1, y: 4, z: 0 },
    price: 60600,
    lockdowns: 425,
    secures: 3,
    cost: 50250,
    storage: 489,
    aosLockdowns: 244,
  },
  {
    deed: 'marble workshop deed',
    multi: 0xa2,
    offset: { x: -1, y: 4, z: 0 },
    price: 63000,
    lockdowns: 425,
    secures: 3,
    cost: 52250,
    storage: 489,
    aosLockdowns: 244,
  },
  {
    deed: 'small tower deed',
    multi: 0x98,
    offset: { x: 3, y: 4, z: 0 },
    price: 88500,
    lockdowns: 580,
    secures: 4,
    cost: 73250,
    storage: 667,
    aosLockdowns: 333,
  },
  {
    deed: 'sandstone patio house deed',
    multi: 0x9c,
    offset: { x: -1, y: 4, z: 0 },
    price: 90900,
    lockdowns: 850,
    secures: 6,
    cost: 76250,
    storage: 1265,
    aosLockdowns: 632,
  },
  {
    deed: 'log cabin deed',
    multi: 0x9a,
    offset: { x: 1, y: 6, z: 0 },
    price: 97800,
    lockdowns: 1100,
    secures: 8,
    cost: 81250,
    storage: 1265,
    aosLockdowns: 632,
  },
  {
    deed: 'two-story villa deed',
    multi: 0x9e,
    offset: { x: 3, y: 6, z: 0 },
    price: 136500,
    lockdowns: 1100,
    secures: 8,
    cost: 113500,
    storage: 1265,
    aosLockdowns: 632,
  },
  {
    deed: 'brick house deed',
    multi: 0x74,
    offset: { x: -1, y: 7, z: 0 },
    price: 144500,
    lockdowns: 1100,
    secures: 8,
    cost: 131250,
    storage: 1576,
    aosLockdowns: 788,
  },
  {
    deed: 'large patio house deed',
    multi: 0x8c,
    offset: { x: -4, y: 7, z: 0 },
    price: 152800,
    lockdowns: 1100,
    secures: 8,
    cost: 129000,
    storage: 1576,
    aosLockdowns: 788,
  },
  {
    deed: 'large marble house deed',
    multi: 0x96,
    offset: { x: -4, y: 7, z: 0 },
    price: 192000,
    lockdowns: 1370,
    secures: 10,
    cost: 160250,
    storage: 1576,
    aosLockdowns: 788,
  },
  {
    deed: 'two-story wood-and-plaster house deed',
    multi: 0x76,
    offset: { x: -3, y: 7, z: 0 },
    price: 192400,
    lockdowns: 1370,
    secures: 10,
    cost: 162500,
    storage: 1576,
    aosLockdowns: 788,
  },
  {
    deed: 'two-story stone-and-plaster house deed',
    multi: 0x78,
    offset: { x: -3, y: 7, z: 0 },
    price: 192400,
    lockdowns: 1370,
    secures: 10,
    cost: 162750,
    storage: 1576,
    aosLockdowns: 788,
    unsold: true,
  },
  {
    deed: 'tower deed',
    multi: 0x7a,
    offset: { x: 0, y: 7, z: 0 },
    price: 433200,
    lockdowns: 2119,
    secures: 15,
    cost: 366250,
    storage: 2437,
    aosLockdowns: 1218,
  },
  {
    deed: 'small stone keep deed',
    multi: 0x7c,
    offset: { x: 0, y: 11, z: 0 },
    price: 665200,
    lockdowns: 2625,
    secures: 18,
    cost: 562500,
    storage: 3019,
    aosLockdowns: 1509,
  },
  {
    deed: 'castle deed',
    multi: 0x7e,
    offset: { x: 0, y: 16, z: 0 },
    price: 1022800,
    lockdowns: 4076,
    secures: 28,
    cost: 865000,
    storage: 4688,
    aosLockdowns: 2344,
  },
];
/** A foundation as a house type: no deed, and from Age of Shadows on only. */
const asType = (one: Foundation): HouseType => ({
  deed: one.name,
  multi: one.multi,
  offset: { x: 0, y: one.offsetY, z: 0 },
  price: 0,
  lockdowns: 0,
  secures: 0,
  cost: one.cost,
  storage: one.storage,
  aosLockdowns: one.lockdowns,
  unsold: true,
});
/** An Endless Journey contest castle or keep as a house type (_contest-houses.ts): no deed, holding what a classic castle or keep holds. */
const asContest = (one: ContestHouse): HouseType => ({
  deed: one.name,
  multi: one.multi,
  offset: { x: 0, y: one.kind === 'keep' ? 11 : 16, z: 0 },
  price: 0,
  lockdowns: 0,
  secures: 0,
  cost: one.cost,
  storage: one.kind === 'keep' ? 3019 : 4688,
  aosLockdowns: one.kind === 'keep' ? 1509 : 2344,
  unsold: true,
});
const typeOf = (multi: number): HouseType | undefined =>
  HOUSE_TYPES.find((type) => type.multi === multi) ??
  (foundationOf(multi) ? asType(foundationOf(multi)!) : undefined) ??
  (contestHouseOf(multi) ? asContest(contestHouseOf(multi)!) : undefined);
/** A boat is a multi too, of these numbers, and the boats system's (game/world/boats.ts), not a house. */
export const isBoatMulti = (multi: number): boolean => multi >= 0x00 && multi <= 0x17;

/**
 * Who may use a secure container. "guild", the members of the owner's guild, is from Samurai Empire on;
 * "alliance", the members of the owner's guild and of the guilds allied to it, from Endless Journey
 * (Publish 106: "A new container security setting, 'Alliance,' gives access to Guild and Alliance
 * members", 1159161).
 */
type SecureLevel = 'owner' | 'co-owner' | 'friend' | 'guild' | 'alliance' | 'anyone';
const LEVELS: readonly SecureLevel[] = [
  'owner',
  'co-owner',
  'friend',
  'guild',
  'alliance',
  'anyone',
];
/** The new guild system's (game/social/guilds-se.ts): whether two are of one guild, and someone's rank in theirs. */
type GuildRanks = {
  sameGuild?(a: number, b: number): boolean;
  sameAlliance?(a: number, b: number): boolean;
  rankOf?(serial: number): number | undefined;
  guildOf?(who: Being): { id: string } | undefined;
  relation?(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
};

/** How long after attacking another player someone is kept out of what is secured in a house, in seconds. */
const COMBAT_HEAT_SECONDS = 30;

interface HouseData {
  coOwners: number[];
  friends: number[];
  bans: number[];
  access: number[];
  public: boolean;
  /** Before Age of Shadows: the value its keys and doors share; nothing for a public house. */
  keyValue?: number;
  /** Locked-down things, by serial, with who locked each down. */
  lockdowns: Record<string, number>;
  /** Secure containers, by serial: who secured it, and who may use it. */
  secures: Record<string, { by: number; level: SecureLevel }>;
  builtOn: number;
  lastRefreshed: number;
  lastTraded?: number;
  /** Placed with the tool: what it cost, given back when it is pulled down. Placed from a deed: the deed's kind. */
  price: number;
  deed?: string;
  visits: number;
  trash?: number;
  strongboxes: Record<string, number>;
  /** From Age of Shadows on: the house's moving crate, when it has one, and when it goes out of sight again after being brought out. */
  crate?: number;
  crateHidesAt?: number;
  /** From Endless Journey: condemned as it came into danger of collapsing, until refreshed. */
  condemned?: boolean;
  /** From Age of Shadows on: when its owner's account was found to have gone unplayed, in milliseconds since 1970; it decays from then, until one of the account comes back. */
  lapsedAt?: number;
  /**
   * When its owner's character was deleted with no other character of their account to take it, in milliseconds
   * since 1970: it stands condemned for its co-owners to take their things away, decays from then whatever the era,
   * and nothing refreshes it.
   */
  ownerGone?: number;
  /**
   * From Mondain's Legacy, while it decays: how worn it is, by the stage it has come to (0 like new, to 5 in danger
   * of collapsing and 6 fallen, as `CONDITIONS` lists them), and when it comes to the next, by the game's clock
   * (`engine.now()`, in seconds), which runs on over a restart.
   */
  stage?: number;
  nextStageAt?: number;
}

const MAX_CO_OWNERS = 15;
/** From High Seas: the most houses one may be a co-owner of. */
const HS_CO_OWNED = 10;
const DECAY_MS = 5 * 24 * 3600 * 1000;
/** How worn a house is when it is in danger of collapsing. */
const DANGER = 0.95;
const HOUR_MS = 3600 * 1000;
/**
 * From Mondain's Legacy a house decays by stages of random length: like new for an hour, each of slightly, somewhat,
 * fairly and greatly worn a day to two, in danger of collapsing twelve hours to a day; then it falls. In hours, the
 * least and most of each stage; and how worn each stage counts as, against `CONDITIONS`.
 */
const STAGE_HOURS: readonly (readonly [number, number])[] = [
  [1, 1],
  [24, 48],
  [24, 48],
  [24, 48],
  [24, 48],
  [12, 24],
];
const STAGE_WEAR: readonly number[] = [0, 0.005, 0.25, 0.5, 0.75, 0.95, 1];
const FALLEN_STAGE = STAGE_WEAR.length - 1;
const CONDITIONS: readonly [number, string][] = [
  [0.005, 'like new'],
  [0.25, 'slightly worn'],
  [0.5, 'somewhat worn'],
  [0.75, 'fairly worn'],
  [0.95, 'greatly worn'],
  [1, 'in danger of collapsing'],
];
const ROADS: readonly [number, number][] = [
  [0x71, 0x78],
  [0xe8, 0xeb],
  [0x7ae, 0x7b1],
  [0x3ff4, 0x3ff4],
  [0x3ff8, 0x3ffb],
  [0x442, 0x479],
  [0x501, 0x510],
  [0x9, 0x15],
  [0x150, 0x15c],
];
/** Whether a kind of ground is a road, where no house may stand and no treasure lies. */
export const isRoad = (land: number): boolean =>
  ROADS.some(([low, high]) => land >= low && land <= high);
const STRONGBOX = 0x0e80;
const TRASH_BARREL = 0x0e77;
const MAX_SLOPE = 6;

export interface Houses {
  /** Builds a house just north of someone, theirs: for staff. */
  build(by: Being, multi: number, name: string): { ok: boolean; text: string } | undefined;
  /** Pulls down the house someone is standing in or next to. Its name, or nothing if there was none. */
  demolishNear(by: Being): string | undefined;
  /** Whether a door opens to someone; why not, if it does not. */
  doorProblem(door: Thing, by: Being): string | number | undefined;
  /** Before Age of Shadows, the value of the key that locks and unlocks a house's door (game/items/keys.ts); nothing for a public house, from Age of Shadows, and for what is no house's door. */
  doorKey(door: Thing): number | undefined;
  /** Who secured a secure container in a house, by serial; nothing for what is not secure in a house. */
  securedBy(thing: Thing): number | undefined;
  useDeed(deed: Thing, by: Being): void;
  usePlacementTool(tool: Thing, by: Being): void;
  useSign(sign: Thing, by: Being): void;
  /** What a single click on the sign shows: its name, and before Age of Shadows its condition above it. */
  signLook(sign: Thing): string | readonly string[] | undefined;
  /** From Age of Shadows, the lines of a house sign's tooltip: the house's name, owner, publicity and condition. */
  signTooltip(sign: Thing): TooltipLine[];
  /** What a house deed is worth to a real estate broker: four fifths of its price. */
  deedValue(deed: Thing): number | undefined;
  /** Whether someone stands inside a house they are a friend of, a co-owner of, or own. */
  /** Whether someone stands inside a house they are a friend of, a co-owner of, or own. */
  isFriendIn(who: Being): boolean;
  /** Whether someone owns a house (or, from Age of Shadows on, another character of their account does), or is staff. */
  owns(by: Being, house: number): boolean;
  /** Whether someone owns or co-owns a house, or is staff: who may place add-ons in it (addons.ts). */
  coOwns(by: Being, house: number): boolean;
  /** Whether someone is a friend of a house (or a co-owner, or its owner, or staff): who may place a player vendor in it before Age of Shadows (game/economy/player-vendors.ts). */
  befriends(by: Being, house: number): boolean;
  /** Whether a house is public: open to all, as a shop must be. */
  isPublic(house: number): boolean;
  /** What a thing's menu offers of the house's: a locked-down runebook's Set Access, from Age of Shadows. */
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  /** Whether someone is banned from a house. */
  bans(by: Being, house: number): boolean;
  /** Puts someone standing in a house outside it, below its sign, where the banned are put. False if they stand in none. */
  putOutside(who: Being): boolean;
  /** Whether someone may come into a house: before Age of Shadows anyone not banned, from it a private house only those on its lists. */
  hasAccess(by: Being, house: number): boolean;
  /**
   * Whether someone may use what is secured in a house at an access level: staff always; from Age of Shadows on not one
   * who has lately attacked another player (`combatRestricted`); then by the level, Guild Members being the owner's guild.
   */
  secureAccess(
    by: Being,
    house: number,
    level: 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone',
  ): boolean;
  /**
   * Whether someone may use a thing locked down in a house, by the level its Set Access was given (its kind's first
   * level, or `atFirst`, until one is; whoever locked it down always may). True of what is locked down in no house, and
   * before Age of Shadows. A kind this file lists in `SET_ACCESS` has Set Access on its menu when locked down.
   */
  lockedAccess(
    by: Being,
    thing: Thing,
    atFirst?: 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone',
  ): boolean;
  /** From Age of Shadows on, a player who has attacked another player in the last thirty seconds, not of their guild nor of one at war with it. */
  combatRestricted(by: Being, house: number): boolean;
  /** What a house is worth, given back when it is pulled down (from Age of Shadows on), and set anew when a design is committed. */
  priceOf(house: number): number;
  setPrice(house: number, price: number): void;
  /** What is locked down or secure on a house's floor, and its trash barrel. */
  keptIn(house: number): Thing[];
  /** Lets something locked down or secure go, and packs it in the house's moving crate. */
  toCrate(house: number, thing: Thing): void;
  /**
   * Lets something locked down or secure go where it is (and what is in it),
   * from whichever house holds it, as "release" does: no longer fixed, and no
   * longer counted against the house's storage. For what a system takes out
   * of a house by its own right (a reward reclaimed). Whether it was kept.
   */
  release(thing: Thing): boolean;
  /** Packs something in a house's moving crate (made if it has none), gold as gold. */
  dropInCrate(house: number, thing: Thing | { gold: number }): void;
  /** The houses in danger of collapsing now (Endless Journey's trade ministers tell of them, house-collapse.ts). */
  inDanger(): { serial: number; name: string; map: number; x: number; y: number }[];
  /** From Age of Shadows on, how much more of its storage a house has (a steward takes 125, game/features/cleanup-britannia/index.ts). */
  storageLeft(house: number): number;
  /** Outside a house, below its sign: where the banned are put. */
  banSpotOf(house: number): Required<Spot> | undefined;
  /**
   * Bans a character from a house by serial, in the game or not, as a player
   * bulletin board's "Banish Poster" does (game/social/player-bulletin-boards.ts): why
   * not, as a cliloc, or nothing once done. Not a friend, co-owner or owner
   * (1060750), not past the list's limit of 50, or 140 from Age of Shadows on
   * (501355), not one already banned (501356). Whoever bans is the caller's to
   * have checked; nobody is put out.
   */
  banish(house: number, serial: number): number | undefined;
  /**
   * Staff pulling a house down from outside the game (the panel's and the API's demolish): refused, with why, as
   * its owner's demolish would be for vendors rented out or their goods unclaimed, an auction or a guildstone;
   * otherwise pulled down with the same clean-up as in the game, nothing given back.
   */
  demolishForStaff(house: number): { ok: boolean; text: string };
  /**
   * The house (or ship) a thing is part of, by serial: what lies within one (locked down, secure, an add-on, a
   * strongbox, the trash barrel, or loose), its doors and sign, and its moving crate with its packing boxes.
   */
  ofHouse(thing: Thing): number | undefined;
}

// ---- the windows ------------------------------------------------------------------

const SIGN_WINDOW = windowKind(0x6f00, import.meta.url, "a house's sign and its lists");
const PLACEMENT_WINDOW = windowKind(0x6f01, import.meta.url, 'the house placement tool');
const HOUSE_CONFIRM = windowKind(0x6f02, import.meta.url, 'a house confirmation');
const HOUSE_NOTICE = windowKind(0x6f03, import.meta.url, 'a house notice');
const TRANSFER_OFFER = windowKind(0x6f04, import.meta.url, 'a house offered to another');
const REPLACE_WINDOW = windowKind(0x6f06, import.meta.url, 'Secure House Replacement');
const SECURE_ACCESS_WINDOW = windowKind(0x6f07, import.meta.url, "a secure container's Set Access");
const BOOK_ACCESS_WINDOW = windowKind(
  0x6f08,
  import.meta.url,
  "a locked-down runebook's Set Access",
);

/** The house's lists of people, as the sign's window names them. */
export type HouseList = 'co-owners' | 'friends' | 'bans' | 'access';
/** Age of Shadows' sign window's five pages, chosen by the buttons down its top left. */
export type SignTab = 'information' | 'security' | 'storage' | 'customize' | 'ownership';
/**
 * A page of pictures of Age of Shadows' sign window, to choose one by: the sign types of a public house, and a
 * customizable house's sign hanger, signpost and foundation style (house-design.ts).
 */
export type SignPicker = 'sign types' | 'hangers' | 'posts' | 'styles';
/** A page of the sign's window drawn by the server: a tab's, one of the lists (to read, or to remove from), or one of pictures to choose from. */
export type SignPage = SignTab | { list: HouseList; remove?: true } | { pick: SignPicker };

/** Everything a house's sign window shows, as plain values. */
export interface SignView {
  /** Age of Shadows' window, of five pages; before it, the window of three the client turns. */
  aos: boolean;
  /** From Age of Shadows until Time of Legends: the sign itself is drawn top left, and the tabs stand beside it. */
  picture?: boolean;
  name: string;
  owner: string;
  /** Who is looking: the game's window offers what each may do. */
  role: 'owner' | 'co-owner' | 'friend';
  public: boolean;
  visits: number;
  /** Before Age of Shadows: what is locked down and secure, and the most of each. */
  lockdowns: number;
  maxLockdowns: number;
  secures: number;
  maxSecures: number;
  /** From Age of Shadows: built to its owner's design; how it is refreshed; when built and last traded; its worth. */
  custom: boolean;
  decay: 'automatic' | 'grandfathered' | 'condemned';
  builtOn: string;
  lastTraded: string;
  value: number;
  storage: {
    /** How much more a house holds than it did, in hundredths: 20 from Mondain's Legacy, 40 from High Seas. */
    bonus: number;
    most: number;
    crate: number;
    lockdowns: number;
    secures: number;
    left: number;
    mostLockdowns: number;
    lockdownsLeft: number;
    /** Its vendors and the most it may have, where the vendors' system says. */
    vendors?: { used: number; most: number };
  };
  /** What the Customize page offers its owner: Convert, Securely Replace (from Endless Journey; never before), Relocate Moving Crate. */
  convert: boolean;
  replace?: boolean;
  crate: boolean;
  /** The design tool's buttons offered (house-design.ts), by their words. */
  designs: readonly string[];
  /** From Age of Shadows: the sign types a public house's owner may choose from, as this expansion has them. */
  signs: readonly number[];
  /** The pictures of the design tool's choices offered (house-design.ts): the hangers, signposts and foundation styles. */
  pictures: Readonly<Partial<Record<Exclude<SignPicker, 'sign types'>, readonly number[]>>>;
  /** Who is on each list, in order. */
  lists: Readonly<Record<HouseList, readonly string[]>>;
}

/** What the sign's window's buttons stand for. */
export type SignPress =
  | 'close'
  | 'rename'
  | 'eject'
  | 'banish'
  | 'locks'
  | 'publicity'
  | 'make private'
  | 'make public'
  | 'sign type'
  | 'sign chosen'
  | 'transfer'
  | 'demolish'
  | 'convert'
  | 'replace'
  | 'crate'
  | { page: SignTab }
  | { view: HouseList }
  | { add: HouseList }
  | { removing: HouseList }
  | { clear: HouseList }
  | { remove: HouseList; at: number }
  | { removeTicked: HouseList }
  | { design: string }
  | { chose: SignPicker; at: number };

/** The design tool's buttons (house-design.ts) where the Customize page has them: its words, its place, its number. */
const DESIGN_BUTTONS: readonly [label: string, y: number, id: number, cliloc: number][] = [
  ['Customize This House', 160, 21, 1060765],
  ['Change House Sign Hanger', 230, 66, 1060762],
  ['Change Signpost', 250, 81, 1060763],
  ['Change Foundation Style', 280, 96, 1062004],
];

/**
 * A house's name as its sign shows it, in the game's lines of up to ten
 * letters, six at most: words run on to a line while they fit, and a word too
 * long for one is broken.
 */
function signLines(name: string): string[] {
  const value = name.trim();
  if (value.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of value.split(' ')) {
    const joined = current.length === 0 ? word : `${current} ${word}`;
    if (joined.length < 10) current = joined;
    else if (joined.length === 10) {
      lines.push(joined);
      if (lines.length === 6) return lines;
      current = '';
    } else if (word.length <= 10) {
      lines.push(current);
      if (lines.length === 6) return lines;
      current = word;
    } else {
      let rest = joined;
      while (rest.length >= 10) {
        lines.push(rest.slice(0, 10));
        if (lines.length === 6) return lines;
        rest = rest.slice(10);
      }
      current = rest;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

/** The sign's picture (100) with the house's name across it, as the window before Age of Shadows draws it. */
function drawSign<T>(sheet: Sheet<T>, name: string): void {
  sheet.picture(130, 0, 100);
  const lines = signLines(name);
  lines.forEach((line, i) =>
    sheet.text(
      130 + Math.trunc((143 - line.length * 8) / 2),
      Math.trunc((101 - lines.length * 14) / 2) + i * 14,
      line,
      0,
    ),
  );
}

/** The sign before Age of Shadows to one who is no friend of the house: its picture and name alone. */
export function signPictureSheet(name: string): Sheet<never> {
  const sheet = new Sheet<never>({
    width: 420,
    height: 430,
    frame: 0,
    kind: SIGN_WINDOW,
    at: [20, 30],
  });
  drawSign(sheet, name);
  return sheet;
}

/** The sign's picture top left with the house's name across it, as Age of Shadows' window has it until Time of Legends. */
function drawAosSign<T>(sheet: Sheet<T>, name: string): void {
  sheet.picture(10, 10, 100);
  const lines = signLines(name);
  lines.forEach((line, i) =>
    sheet.text(
      10 + Math.trunc((160 - line.length * 8) / 2),
      Math.trunc((114 - lines.length * 14) / 2) + i * 14,
      line,
      0,
    ),
  );
}

/** The sign from Age of Shadows until Time of Legends to one who is no friend of the house: its picture and name alone. */
export function aosSignPictureSheet(name: string): Sheet<never> {
  const sheet = new Sheet<never>({
    width: 420,
    height: 440,
    frame: 0,
    kind: SIGN_WINDOW,
    at: [50, 40],
  });
  drawAosSign(sheet, name);
  return sheet;
}

/**
 * The house's sign before Age of Shadows, as the game draws it: the sign
 * and its name, and three pages the client turns (INFO, FRIENDS and
 * OPTIONS). Its buttons keep the game's numbers, for players' macros:
 * Change this house's name 1, the co-owners 2 to 5, the friends 6 to 9, Ban
 * 10, Eject 11, the bans 12 and 13, Transfer 14, Demolish 15, the locks 16,
 * public or private 17; EXIT is the client's close (0). Change the sign type
 * is 19: the sign's pictures are a window of their own here.
 */
export function preAosSignSheet(view: SignView): Sheet<SignPress> {
  const sheet = new Sheet<SignPress>({ width: 420, height: 430, kind: SIGN_WINDOW, at: [20, 30] });
  sheet.panel(10, 10, 400, 410, 3000);
  drawSign(sheet, view.name);
  const reply = (x: number, y: number, value: SignPress, id: number): void =>
    void sheet.button(x, y, value, [2714, 2715], { id });
  sheet
    .cliloc(55, 103, 75, 20, 1011233) // INFO
    .turn(20, 103, 1)
    .cliloc(170, 103, 75, 20, 1011234) // FRIENDS
    .turn(135, 103, 2)
    .cliloc(295, 103, 75, 20, 1011235) // OPTIONS
    .turn(260, 103, 3)
    .cliloc(295, 390, 75, 20, 1011441) // EXIT
    .button(260, 390, 'close', [4005, 4007], { id: 0 })
    .cliloc(55, 390, 200, 20, 1011236) // Change this house's name!
    .button(20, 390, 'rename', [4005, 4007], { id: 1 });

  sheet
    .page(1)
    .cliloc(20, 135, 100, 20, 1011242) // Owned By:
    .html(120, 135, 100, 20, escapeMarkup(view.owner))
    .cliloc(20, 170, 275, 20, 1011237) // Number of locked down items:
    .html(320, 170, 50, 20, String(view.lockdowns))
    .cliloc(20, 190, 275, 20, 1011238) // Maximum locked down items:
    .html(320, 190, 50, 20, String(view.maxLockdowns))
    .cliloc(20, 210, 275, 20, 1011239) // Number of secure containers:
    .html(320, 210, 50, 20, String(view.secures))
    .cliloc(20, 230, 275, 20, 1011240) // Maximum number of secure containers:
    .html(320, 230, 50, 20, String(view.maxSecures))
    .cliloc(20, 260, 400, 20, 1018032) // This house is properly placed.
    .cliloc(20, 280, 400, 20, 1018035); // This house is of modern design.
  if (view.public)
    sheet
      .cliloc(20, 305, 275, 20, 1011241) // Number of visits this building has had:
      .html(320, 305, 50, 20, String(view.visits));

  sheet.page(2);
  const friends: readonly [number, number, number, SignPress, number][] = [
    [45, 130, 1011266, { view: 'co-owners' }, 2], // View Co-Owner List
    [45, 150, 1011267, { add: 'co-owners' }, 3], // Add a Co-Owner
    [45, 170, 1018036, { removing: 'co-owners' }, 4], // Remove a Co-Owner
    [45, 190, 1011268, { clear: 'co-owners' }, 5], // Clear Co-Owner List
    [225, 130, 1011243, { view: 'friends' }, 6], // View Friends List
    [225, 150, 1011244, { add: 'friends' }, 7], // Add a Friend
    [225, 170, 1018037, { removing: 'friends' }, 8], // Remove a Friend
    [225, 190, 1011245, { clear: 'friends' }, 9], // Clear Friend List
    [120, 215, 1011258, 'banish', 10], // Ban someone from the house
    [120, 235, 1011259, 'eject', 11], // Eject someone from the house
    [120, 255, 1011260, { view: 'bans' }, 12], // View Ban List
    [120, 275, 1011261, { removing: 'bans' }, 13], // Lift a Ban
  ];
  for (const [x, y, cliloc, value, id] of friends) {
    sheet.cliloc(x, y, x === 45 ? 150 : x === 225 ? 155 : 280, 20, cliloc);
    reply(x - 25, y, value, id);
  }

  sheet
    .page(3)
    .cliloc(45, 150, 355, 30, 1011248) // Transfer ownership of the house
    .button(20, 150, 'transfer', [2714, 2715], { id: 14 })
    .cliloc(45, 180, 355, 30, 1011249) // Demolish the house and get a deed back
    .button(20, 180, 'demolish', [2714, 2715], { id: 15 });
  if (!view.public)
    sheet
      .cliloc(45, 210, 355, 30, 1011247) // Change the house locks
      .button(20, 210, 'locks', [2714, 2715], { id: 16 })
      .cliloc(45, 240, 350, 90, 1011253) // Declare this building to be public. This will make your front door unlockable.
      .button(20, 240, 'publicity', [2714, 2715], { id: 17 });
  else {
    sheet
      .cliloc(45, 210, 350, 30, 1011250) // Change the sign type
      .turn(20, 210, 4, [2714, 2715])
      .cliloc(45, 240, 350, 30, 1011252) // Declare this building to be private.
      .button(20, 240, 'publicity', [2714, 2715], { id: 17 });
    // The sign types, a round button to each numbered from 1: the shop signs, then the guild signs a page on.
    const signPage = (
      page: number,
      first: number,
      count: number,
      down: number,
      words: number,
      to: number,
      art: [number, number],
    ): void => {
      sheet.page(page);
      for (let i = 0; i < count; i++) {
        const [x, y] = [Math.trunc(i / down) * 50, (i % down) * 35];
        sheet
          .radio(53 + x, 137 + y, `sign ${first + i}`, { art: [210, 211], id: first + i + 1 })
          .item(60 + x, 130 + y, PRE_AOS_SIGNS[first + i]!);
      }
      sheet
        .cliloc(200, 305, 129, 20, words)
        .turn(350, 305, to, art)
        .cliloc(200, 340, 355, 30, 1011277) // Okay that is fine.
        .button(350, 340, 'sign chosen', [4005, 4007], { id: 18 });
    };
    signPage(4, 0, 24, 4, 1011254, 5, [252, 253]); // Guild sign choices
    signPage(5, 24, 29, 5, 1011255, 4, [250, 251]); // Shop sign choices
  }
  return sheet;
}

/** Before Age of Shadows, the sign types a public house's owner may choose from: 24 shop signs and 29 guild signs. */
export const PRE_AOS_SIGNS: readonly number[] = Array.from({ length: 53 }, (_, i) => 2980 + i * 2);
/** From Age of Shadows, the 54 sign types; from Mondain's Legacy the library's and the beekeeper's besides. */
export const AOS_SIGNS: readonly number[] = Array.from({ length: 54 }, (_, i) => 2980 + i * 2);
export const ML_SIGNS: readonly number[] = [...AOS_SIGNS, 2966, 3140];

/**
 * The pages of pictures of Age of Shadows' sign window, as the game lays each out: where its pictures stand, how many
 * to a page and how many pages, its row of the game's button numbers, and where the picture sits from its button.
 * The sign types are 18 to a page, or 24 from Mondain's Legacy, when there are 56 of them.
 */
const PICKER_PAGES: Readonly<
  Record<
    SignPicker,
    {
      row: number;
      per: (count: number) => number;
      pages: (count: number) => number;
      at: (j: number) => [x: number, y: number];
      dx: number;
    }
  >
> = {
  'sign types': {
    row: 9,
    per: (count) => (count > 54 ? 24 : 18),
    pages: (count) => Math.ceil(count / (count > 54 ? 24 : 18)),
    at: (j) => [30 + (j % 6) * 60, 130 + Math.trunc(j / 6) * 60],
    dx: 20,
  },
  hangers: {
    row: 7,
    per: () => 6,
    pages: () => 0,
    at: (j) => [50 + (j % 3) * 100, 180 + Math.trunc(j / 3) * 80],
    dx: 20,
  },
  styles: {
    row: 8,
    per: () => 15,
    pages: () => 2,
    at: (j) => [15 + (j % 5) * 80, 150 + Math.trunc(j / 5) * 80],
    dx: 25,
  },
  posts: {
    row: 14,
    per: () => 16,
    pages: () => 3,
    at: (j) => [15 + (j % 8) * 50, 130 + Math.trunc(j / 8) * 110],
    dx: 10,
  },
};

/** Each list's titles in the window before Age of Shadows, to read it and to remove from it; and in Age of Shadows', its heading. */
const LIST_TITLES: Readonly<Record<HouseList, { read: number; remove: number; aos: number }>> = {
  'co-owners': { read: 1011275, remove: 1011274, aos: 1060730 }, // Co-owners of the house / Remove a co-owner from the house / CO-OWNER LIST
  friends: { read: 1011273, remove: 1011272, aos: 1060731 }, // Friends of the house / Remove a friend from the house / FRIENDS LIST
  bans: { read: 1011271, remove: 1011269, aos: 1060733 }, // Enemies of the house / Lift a ban from the house / BAN LIST
  access: { read: 1060732, remove: 1060732, aos: 1060732 }, // ACCESS LIST
};

/** A list's names as the windows show them: the banned as "Account of" each, for a ban holds against a whole account. */
const listNames = (view: SignView, which: HouseList): readonly string[] =>
  which === 'bans' ? view.lists.bans.map((name) => `Account of ${name}`) : view.lists[which];

/**
 * A list of the house's people before Age of Shadows, as the game draws it:
 * sixteen names to a page the client turns (fifteen, each with a box to
 * tick numbered from 0 as the game numbers them, to remove some), Remove
 * now! (1), and Return to the previous menu,
 * which is the client's close (0) and leads back to the sign.
 */
export function preAosListSheet(
  view: SignView,
  which: HouseList,
  remove: boolean,
): Sheet<SignPress> {
  const sheet = new Sheet<SignPress>({ width: 420, height: 430, kind: SIGN_WINDOW, at: [20, 30] });
  sheet
    .panel(10, 10, 400, 410, 3000)
    .button(20, 388, 'close', [4005, 4007], { id: 0 })
    .cliloc(55, 388, 300, 20, 1011104); // Return to the previous menu.
  if (remove)
    sheet
      .button(20, 365, { removeTicked: which }, [4005, 4007], { id: 1 })
      .cliloc(55, 365, 300, 20, 1011270); // Remove now!
  sheet.cliloc(20, 20, 350, 20, remove ? LIST_TITLES[which].remove : LIST_TITLES[which].read);
  const per = remove ? 15 : 16;
  listNames(view, which).forEach((name, i) => {
    if (i % per === 0) {
      // The game puts each page's Next on the page before it.
      if (i !== 0) sheet.turn(370, 20, i / per + 1);
      sheet.page(i / per + 1);
      if (i !== 0) sheet.turn(340, 20, i / per, [4014, 4016]);
    }
    const y = (remove ? 52 : 55) + (i % per) * 20;
    // Each box to tick is the game's switch for its name's place in the list, from 0.
    if (remove) sheet.check(34, y, String(i), false, [0xd2, 0xd3], { id: i });
    sheet.text(55, y, name, 0);
  });
  return sheet;
}

/** Age of Shadows' window's colours: its words, the page open, what may not be done, a warning; and its lines of names. */
const LABEL = 0x7fff;
const SELECTED = 0x421f;
const DISABLED = 0x4210;
const WARNING = 0x7e10;
const LABEL_HUE = 0x481;

/** The game's number for a button of Age of Shadows' sign window: 1 + 15 for each in its row, and its row. */
const signId = (row: number, index: number): number => 1 + index * 15 + row;

/** The tabs down the top left of Age of Shadows' sign window, each with its words. */
const SIGN_TABS: readonly [SignTab, number][] = [
  ['information', 1060668], // INFORMATION
  ['security', 1060669], // SECURITY
  ['storage', 1060670], // STORAGE
  ['customize', 1060671], // CUSTOMIZE
  ['ownership', 1060672], // OWNERSHIP
];

/**
 * The house's sign from Age of Shadows on, as the game draws it: five pages
 * the server turns, the lists among them, on the dark panels of the
 * standard frame. What may not be done is in grey with no button. Its
 * buttons keep the game's numbers (1 + 15 for each in its row, and its row),
 * for players' macros: the tabs 2 to 62, Banish 1 or Grant Access 31, Lift a
 * Ban 16 or Revoke Access 46, the Security page's from 4, the Customize
 * page's from 6, the Ownership page's from 7, a name removed from 11; CLOSE
 * is the client's close (0).
 */
export function aosSignSheet(view: SignView, page: SignPage): Sheet<SignPress> {
  const sheet = new Sheet<SignPress>({ width: 420, height: 440, kind: SIGN_WINDOW, at: [50, 40] });
  const owner = view.role === 'owner';
  const coOwner = owner || view.role === 'co-owner';
  const labelled = (
    x: number,
    y: number,
    value: SignPress,
    id: number,
    cliloc: number,
    may = true,
  ) => {
    if (may) sheet.button(x, y, value, [4005, 4007], { id });
    sheet.cliloc(x + 35, y, 240, 20, cliloc, may ? LABEL : DISABLED);
  };
  const line = (y: number, cliloc: number, value: string, x = 250, width = 200): void =>
    void sheet.cliloc(20, y, width, 20, cliloc, SELECTED).text(x, y, value, LABEL_HUE);
  for (const [y, height] of [
    [10, 100],
    [120, 260],
    [390, 40],
  ] as const)
    sheet.tiled(10, y, 400, height, 2624).alpha(10, y, 400, height);
  labelled(250, 410, 'close', 0, 1060675); // CLOSE

  if (view.public) {
    labelled(10, 390, 'banish', signId(0, 0), 1060674); // Banish
    labelled(10, 410, { removing: 'bans' }, signId(0, 1), 1011261); // Lift a Ban
  } else {
    labelled(10, 390, { add: 'access' }, signId(0, 2), 1060676); // Grant Access
    labelled(10, 410, { removing: 'access' }, signId(0, 3), 1060677); // Revoke Access
  }
  if (view.picture) drawAosSign(sheet, view.name);
  const tabsAt = view.picture ? 150 : 10;
  SIGN_TABS.forEach(([tab, cliloc], i) => {
    const open = page === tab;
    sheet
      .button(tabsAt, 10 + i * 20, { page: tab }, [open ? 4006 : 4005, 4007], {
        id: signId(1, i),
      })
      .cliloc(tabsAt + 45, 10 + i * 20, 200, 20, cliloc, open ? SELECTED : LABEL);
  });

  if (page === 'information') {
    sheet.cliloc(20, 130, 200, 20, 1011242, LABEL).text(210, 130, view.owner, LABEL_HUE); // Owned By:
    sheet
      .cliloc(20, 170, 380, 20, 1018032, SELECTED) // This house is properly placed.
      .cliloc(20, 190, 380, 20, 1018035, SELECTED) // This house is of modern design.
      .cliloc(20, 210, 380, 20, view.custom ? 1060681 : 1060680, SELECTED) // This is a (pre | custom)-built house.
      .cliloc(20, 230, 380, 20, view.public ? 1060678 : 1060679, SELECTED); // This house is (open to the public | private).
    const decay = { automatic: 1062209, grandfathered: 1062208, condemned: 1062207 }[view.decay];
    sheet.cliloc(20, 250, 380, 20, decay, view.decay === 'condemned' ? WARNING : SELECTED);
    line(290, 1060692, view.builtOn); // Built On:
    line(310, 1060693, view.lastTraded); // Last Traded:
    line(330, 1061793, view.value.toLocaleString('en-US')); // House Value
    line(360, 1011241, String(view.visits), 350, 300); // Number of visits this building has had:
  } else if (page === 'security') {
    labelled(10, 130, { view: 'co-owners' }, signId(3, 0), 1011266, coOwner); // View Co-Owner List
    labelled(10, 150, { add: 'co-owners' }, signId(3, 1), 1011267, owner); // Add a Co-Owner
    labelled(10, 170, { removing: 'co-owners' }, signId(3, 2), 1018036, owner); // Remove a Co-Owner
    labelled(10, 190, { clear: 'co-owners' }, signId(3, 3), 1011268, owner); // Clear Co-Owner List
    labelled(10, 220, { view: 'friends' }, signId(3, 4), 1011243); // View Friends List
    labelled(10, 240, { add: 'friends' }, signId(3, 5), 1011244, coOwner); // Add a Friend
    labelled(10, 260, { removing: 'friends' }, signId(3, 6), 1018037, coOwner); // Remove a Friend
    labelled(10, 280, { clear: 'friends' }, signId(3, 7), 1011245, coOwner); // Clear Friend List
    if (view.public) {
      labelled(10, 310, { view: 'bans' }, signId(3, 8), 1011260); // View Ban List
      labelled(10, 330, { clear: 'bans' }, signId(3, 9), 1060698); // Clear Ban List
      labelled(210, 130, 'make private', signId(3, 12), 1060695, owner); // Change to Private
      sheet.cliloc(245, 150, 240, 20, 1060694, SELECTED); // Change to Public
    } else {
      labelled(10, 310, { view: 'access' }, signId(3, 10), 1060699); // View Access List
      labelled(10, 330, { clear: 'access' }, signId(3, 11), 1060700); // Clear Access List
      sheet.cliloc(245, 130, 240, 20, 1060695, SELECTED); // Change to Private
      labelled(210, 150, 'make public', signId(3, 13), 1060694, owner); // Change to Public
    }
  } else if (page === 'storage') {
    const { storage } = view;
    const count = (y: number, cliloc: number, value: string): void =>
      void sheet.cliloc(10, y, 300, 20, cliloc, LABEL).text(310, y, value, LABEL_HUE);
    sheet.cliloc(10, 130, 400, 20, 1060682, LABEL); // HOUSE STORAGE SUMMARY
    if (storage.bonus > 0) count(150, 1072519, `${storage.bonus}%`); // Increased Storage
    count(170, 1060683, String(storage.most)); // Maximum Secure Storage
    count(190, 1060685, String(storage.crate)); // Used by Moving Crate
    count(210, 1060686, String(storage.lockdowns)); // Used by Lockdowns
    count(230, 1060688, String(storage.secures)); // Used by Secure Containers
    count(250, 1060689, String(storage.left)); // Available Storage
    count(290, 1060690, String(storage.mostLockdowns)); // Maximum Lockdowns
    count(310, 1060691, String(storage.lockdownsLeft)); // Available Lockdowns
    if (storage.vendors) count(350, 1062391, `${storage.vendors.used} / ${storage.vendors.most}`); // Vendor Count
  } else if (page === 'customize') {
    labelled(10, 120, 'convert', signId(5, 0), 1060759, view.convert); // Convert Into Customizable House
    if (view.replace !== undefined)
      labelled(10, 140, 'replace', signId(5, 8), 1060004, view.replace); // Securely Replace This House
    labelled(10, 180, 'crate', signId(5, 2), 1060760, view.crate); // Relocate Moving Crate
    labelled(10, 210, 'sign type', signId(5, 3), 1060761, owner && view.public); // Change House Sign
    for (const [label, y, id, cliloc] of DESIGN_BUTTONS)
      labelled(10, y, { design: label }, id, cliloc, view.designs.includes(label));
    labelled(10, 310, 'rename', signId(5, 7), 1060764, coOwner); // Rename House
  } else if (page === 'ownership') {
    labelled(10, 130, 'demolish', signId(6, 0), 1061794, owner && !view.crate); // Demolish House
    labelled(10, 150, 'transfer', signId(6, 1), 1061797, owner); // Trade House
    labelled(10, 190, 'transfer', signId(6, 2), 1061798, false); // Make Primary
  } else if ('pick' in page) {
    // Pictures to choose one of, a button to each, over the pages the game gives them (with a button to the next).
    const which = page.pick;
    const pictures = which === 'sign types' ? view.signs : (view.pictures[which] ?? []);
    const lay = PICKER_PAGES[which];
    const per = lay.per(pictures.length);
    const pages = lay.pages(pictures.length);
    const draw = (from: number): void => {
      for (let j = 0; j < per && from + j < pictures.length; j++) {
        const [x, y] = lay.at(j);
        sheet
          .button(x, y, { chose: which, at: from + j }, [4005, 4007], {
            id: signId(lay.row, from + j),
          })
          .item(x + lay.dx, y, pictures[from + j]!);
      }
    };
    if (pages === 0) draw(0);
    for (let i = 0; i < pages; i++) {
      sheet.page(i + 1);
      // The styles' two pages turn back with the game's other arrow; the rest go round to the first.
      if (which === 'styles' && i === 1) sheet.turn(10, 360, 1, [4014, 4016]);
      else sheet.turn(10, 360, ((i + 1) % pages) + 1);
      draw(i * per);
    }
  } else {
    // A list: its names two columns of ten to a page the client turns, each with a button where they may be removed.
    const which = page.list;
    const row = { 'co-owners': 10, friends: 11, bans: 12, access: 13 }[which];
    sheet.cliloc(10, 120, 400, 20, LIST_TITLES[which].aos, LABEL);
    let last = 0;
    listNames(view, which).forEach((name, i) => {
      const [x, y, at] = [Math.trunc((i % 20) / 10) * 200, (i % 10) * 20, 1 + Math.trunc(i / 20)];
      if (at !== last) {
        if (last !== 0) sheet.turn(40, 360, at);
        sheet.page(at);
        if (last !== 0) sheet.turn(10, 360, last, [4014, 4016]);
        last = at;
      }
      if (page.remove)
        sheet.button(10 + x, 150 + y, { remove: which, at: i }, [4005, 4007], {
          id: signId(row, i),
        });
      sheet.text((page.remove ? 45 : 10) + x, 150 + y, `* ${name}`, LABEL_HUE);
    });
  }
  return sheet;
}

/** The sign's window for a view, at a page: Age of Shadows' or the window before it. */
export const signSheet = (view: SignView, page: SignPage = 'information'): Sheet<SignPress> =>
  view.aos
    ? aosSignSheet(view, page)
    : typeof page === 'object' && 'list' in page
      ? preAosListSheet(view, page.list, page.remove === true)
      : preAosSignSheet(view);

/** A house as the placement tool and Secure House Replacement offer it. */
export interface HouseOffer {
  name: string;
  storage: number;
  lockdowns: number;
  cost: number;
}
export type OfferPress = { pick: number } | { page: number } | 'back';

/** The placement tool's three kinds of house, as its first window offers them. */
export type PlacementKind = 'classic' | 'two' | 'three';
const PLACEMENT_KINDS: readonly [PlacementKind, string][] = [
  ['classic', 'Classic Houses'], // 1060390
  ['two', '2-Story Customizable Houses'], // 1060391
  ['three', '3-Story Customizable Houses'], // 1060392
];

/** The placement tool's first window: which kind of house. */
export function placementSheet(): Laid<PlacementKind> {
  return window<PlacementKind>(
    { title: 'House Placement Tool', width: 320, kind: PLACEMENT_WINDOW, gap: 'm' },
    menu<PlacementKind>({
      items: PLACEMENT_KINDS.map(([value, label]) => ({ value, label })),
    }),
  );
}

/**
 * Houses to choose one of, each with what it holds and costs, and the bank
 * balance it is paid from, over pages: the placement tool's (with Back) and
 * Secure House Replacement's (with Close).
 */
export function offersSheet(options: {
  title: string;
  balance: number;
  offers: readonly HouseOffer[];
  page: number;
  foot: string;
  kind: number;
}): Laid<OfferPress> {
  const { offers } = options;
  return window<OfferPress>(
    { title: options.title, width: 520, kind: options.kind, gap: 'm' },
    text(`Bank Balance: ${options.balance.toLocaleString('en-US')}`, { tone: 'gold' }),
    dataTable<HouseOffer, OfferPress>({
      columns: [
        { width: 'fit' },
        { title: 'House' },
        { title: 'Storage', width: 'fit', align: 'end' },
        { title: 'Lockdowns', width: 'fit', align: 'end' },
        { title: 'Gold', width: 'fit', align: 'end' },
      ],
      rows: offers,
      page: options.page,
      stripes: true,
      pager: { turn: (to) => ({ page: to }) },
      cells: (one) => [
        button<OfferPress>({ pick: offers.indexOf(one) }, { tooltip: 1011036 }),
        text(one.name, { crop: true, width: 'grow' }),
        text(String(one.storage)),
        text(String(one.lockdowns)),
        text(one.cost.toLocaleString('en-US'), { tone: 'gold' }),
      ],
      empty: text('There are no houses to offer.', { tone: 'muted' }),
    }),
    button<OfferPress>('back', { look: 'back', label: options.foot }),
  );
}

/** The game's words for each level of who may use what is secured in a house. */
const ACCESS_WORDS: Readonly<Record<SecureLevel, number>> = {
  owner: 1061277, // Owner Only
  'co-owner': 1061278, // Co-Owners
  friend: 1061279, // Friends
  guild: 1063455, // Guild Members
  alliance: 1159161, // Alliance Members
  anyone: 1061626, // Anyone
};

/** Set Access in the house look: the levels offered, the one in force lit, the house's owner named; a row more for each of Guild and Alliance Members. */
export function houseAccessSheet(options: {
  levels: readonly SecureLevel[];
  now: SecureLevel;
  owner: string;
  kind: number;
}): Laid<SecureLevel> {
  const choices: readonly Choice<SecureLevel>[] = options.levels.map((one) => [
    one,
    ACCESS_WORDS[one],
  ]);
  return accessWindow<SecureLevel>({
    look: 'house',
    kind: options.kind,
    choices,
    now: options.now,
    owner: options.owner,
    extra: 20 * options.levels.filter((one) => one === 'guild' || one === 'alliance').length,
  });
}

/** The words of the house's confirmations and notices, as the game says them (the client's number beside each). */
const SAID = {
  placing:
    'Placing this house will condemn any and all of your other houses that you may have. Do you wish to place it?',
  demolish:
    'If you demolish your house, all of the items in it will be left for anyone to take. Are you sure?',
  convert:
    'You are about to turn your house into a customizable house. You will be refunded the value of this house, and then be charged the cost of the equivalent customizable dirt lot. All of your possessions in the house will be transported to a Moving Crate. Deed-based house add-ons will be converted back into deeds. Your house will be leveled to its foundation, and you will be able to build new walls, windows, doors, and stairs. Are you sure you wish to continue?', // 1060013
  replace:
    'You are about to swap your house into another classic house. You will be refunded or charged the value of this house. All your possessions in the house will be transported to a Moving Crate. Deed-based house add-ons will be converted back into deeds. Vendors and barkeeps will also be stored in the Moving Crate. Are you sure you wish to continue?', // 1158658
  rented: 'You cannot perform this action while you still have vendors rented out in this house.', // 1062395
  special:
    'The house cannot be swapped when certain special house add-ons including aquariums, raised garden beds, house_only items, goza mats, and special temporary add-ons are present in the house. Please re-deed or remove the special add-ons before swapping the house.', // 1158659
  converted:
    'You have successfully replaced your original house with a new house. The value of the replaced house has been deposited into your bank box. All of the items in your original house have been relocated to a Moving Crate in the new house. Any deed-based house add-ons have been converted back into deeds.', // 1060012
  replaced:
    'You have successfully replaced your original house with a new house. The value of the replaced house has been deposited into your bank box. All of the items in your original house have been relocated to a Moving Crate in the new house. Any deed-based house add-ons have been converted back into deeds. Vendors and barkeeps in the house, if any, have been stored in the Moving Crate as well.', // 1060012
} as const;

/** A confirmation of the house's, in the shard's theme. */
const houseConfirm = (title: string, said: string): Laid<boolean> =>
  confirmDialog({ title, text: said, kind: HOUSE_CONFIRM });
/** A notice of the house's, in the shard's theme. */
const houseNoticeOptions = (said: string) => ({ title: 'Notice', text: said, kind: HOUSE_NOTICE });
const houseNotice = (said: string) => noticeSheet(houseNoticeOptions(said));
/** The offer of a house to another, who agrees or not. */
const transferOffer = (from: string, house: string): Laid<boolean> =>
  confirmDialog({
    title: 'House transfer',
    text: `${from} would like to give you ${house}. Do you accept?`,
    kind: TRANSFER_OFFER,
  });

// ---- its previews ------------------------------------------------------------------

/** A sample house's sign, for the previews. */
const sampleSign = (changes: Partial<SignView> = {}): SignView => {
  const names = sample.names(6);
  return {
    aos: true,
    name: 'The Wayfarer Inn',
    owner: names[0] ?? 'Odessa',
    role: 'owner',
    public: false,
    visits: 0,
    lockdowns: 12,
    maxLockdowns: 425,
    secures: 1,
    maxSecures: 3,
    custom: false,
    decay: 'grandfathered',
    builtOn: '2026-11-02 14:05:31',
    lastTraded: '',
    value: 36750,
    storage: {
      bonus: 0,
      most: 489,
      crate: 0,
      lockdowns: 12,
      secures: 9,
      left: 468,
      mostLockdowns: 244,
      lockdownsLeft: 231,
      vendors: { used: 1, most: 10 },
    },
    convert: true,
    crate: false,
    designs: [],
    signs: AOS_SIGNS,
    pictures: {},
    lists: {
      'co-owners': names.slice(1, 2),
      friends: names.slice(2, 5),
      bans: names.slice(5, 6),
      access: names.slice(3, 5),
    },
    ...changes,
  };
};
const PRE_AOS: Partial<SignView> = { aos: false };
/** A customizable house's choices on the sign, as Time of Legends offers them (house-design.ts has them by expansion). */
const SAMPLE_HANGERS = [2968, 2970, 2972, 2974, 2976, 2978];
const SAMPLE_POSTS = [
  9, 29, 54, 90, 147, 169, 177, 204, 251, 257, 263, 298, 347, 353, 424, 441, 466, 514, 553, 600,
  601, 602, 603, 660, 666, 672, 898, 970, 974, 982, 11212, 11720, 11186, 13788, 13849, 17190, 16796,
  16733, 16663, 20758, 19214, 39603, 39809,
];
const SAMPLE_STYLES = [
  20, 189, 765, 65, 101, 11767, 11771, 11207, 11715, 11181, 13938, 13942, 16806, 16732, 19208,
  39614, 39888,
];
const MANY = sample.names(30);

previews(
  'house sign',
  {
    owner: {
      draw: () => preAosSignSheet(sampleSign(PRE_AOS)),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'view' in pressed
          ? { window: 'house lists', preview: 'friends' }
          : typeof pressed === 'object' && pressed !== null && 'removing' in pressed
            ? { window: 'house lists', preview: 'remove friends' }
            : pressed === 'demolish'
              ? { window: 'house confirmations', preview: 'demolish' }
              : undefined,
    },
    'public, visited': () =>
      preAosSignSheet(sampleSign({ ...PRE_AOS, public: true, visits: 412, role: 'friend' })),
    'a long name': () =>
      preAosSignSheet(
        sampleSign({ ...PRE_AOS, name: 'The Lighthouse at the End of the Long World Road' }),
      ),
    'to a stranger': () => signPictureSheet('The Wayfarer Inn'),
  },
  {
    description:
      "A house's sign before Age of Shadows, double-clicked: INFO, FRIENDS and OPTIONS, which the client turns, and a public house's sign types; to one who is no friend of the house, the sign alone.",
    file: import.meta.url,
  },
);
previews(
  'house lists',
  {
    friends: () => preAosListSheet(sampleSign(PRE_AOS), 'friends', false),
    'remove friends': () => preAosListSheet(sampleSign(PRE_AOS), 'friends', true),
    'bans, over two pages': () =>
      preAosListSheet(
        sampleSign({ ...PRE_AOS, lists: { ...sampleSign().lists, bans: MANY } }),
        'bans',
        false,
      ),
    'remove co-owners, over two pages': () =>
      preAosListSheet(
        sampleSign({ ...PRE_AOS, lists: { ...sampleSign().lists, 'co-owners': MANY } }),
        'co-owners',
        true,
      ),
    empty: () =>
      preAosListSheet(
        sampleSign({ ...PRE_AOS, lists: { ...sampleSign().lists, friends: [] } }),
        'friends',
        false,
      ),
  },
  {
    description:
      "A house's lists before Age of Shadows, from its sign's FRIENDS page: to read, and to tick and remove.",
    file: import.meta.url,
  },
);
const tabLeads = (pressed: unknown) =>
  typeof pressed === 'object' && pressed !== null && 'page' in pressed
    ? String((pressed as { page: SignTab }).page)
    : undefined;
previews(
  'house sign, Age of Shadows',
  {
    information: { draw: () => aosSignSheet(sampleSign(), 'information'), leads: tabLeads },
    security: {
      draw: () => aosSignSheet(sampleSign(), 'security'),
      leads: (pressed) =>
        tabLeads(pressed) ??
        (typeof pressed === 'object' && pressed !== null && 'removing' in pressed
          ? 'remove friends'
          : typeof pressed === 'object' && pressed !== null && 'view' in pressed
            ? 'co-owners'
            : undefined),
    },
    storage: { draw: () => aosSignSheet(sampleSign(), 'storage'), leads: tabLeads },
    customize: {
      draw: () => aosSignSheet(sampleSign(), 'customize'),
      leads: (pressed) =>
        tabLeads(pressed) ??
        (pressed === 'convert'
          ? { window: 'house confirmations', preview: 'convert' }
          : pressed === 'sign type'
            ? 'sign types'
            : undefined),
    },
    ownership: {
      draw: () => aosSignSheet(sampleSign(), 'ownership'),
      leads: (pressed) =>
        tabLeads(pressed) ??
        (pressed === 'demolish'
          ? { window: 'house confirmations', preview: 'demolish' }
          : undefined),
    },
    'co-owners': () => aosSignSheet(sampleSign(), { list: 'co-owners' }),
    'remove friends': () => aosSignSheet(sampleSign(), { list: 'friends', remove: true }),
    'a friend, public, condemned': () =>
      aosSignSheet(
        sampleSign({
          role: 'friend',
          public: true,
          decay: 'condemned',
          lastTraded: '2026-11-20 09:12:00',
          value: 29_643_750,
        }),
        'security',
      ),
    'a custom house, High Seas': () =>
      aosSignSheet(
        sampleSign({
          custom: true,
          convert: false,
          replace: false,
          crate: true,
          designs: DESIGN_BUTTONS.map(([label]) => label),
          storage: { ...sampleSign().storage, bonus: 40 },
        }),
        'customize',
      ),
    'its storage, High Seas': () =>
      aosSignSheet(
        sampleSign({ storage: { ...sampleSign().storage, bonus: 40, vendors: undefined } }),
        'storage',
      ),
    'a keep, Endless Journey': () =>
      aosSignSheet(sampleSign({ convert: false, replace: true, public: true }), 'customize'),
    'bans, over two pages': () =>
      aosSignSheet(sampleSign({ public: true, lists: { ...sampleSign().lists, bans: MANY } }), {
        list: 'bans',
        remove: true,
      }),
    'sign types': () => aosSignSheet(sampleSign({ public: true }), { pick: 'sign types' }),
    "sign types, Mondain's Legacy": () =>
      aosSignSheet(sampleSign({ public: true, signs: ML_SIGNS }), { pick: 'sign types' }),
    'sign hangers': () =>
      aosSignSheet(sampleSign({ custom: true, pictures: { hangers: SAMPLE_HANGERS } }), {
        pick: 'hangers',
      }),
    signposts: () =>
      aosSignSheet(sampleSign({ custom: true, pictures: { posts: SAMPLE_POSTS } }), {
        pick: 'posts',
      }),
    'foundation styles': () =>
      aosSignSheet(sampleSign({ custom: true, pictures: { styles: SAMPLE_STYLES } }), {
        pick: 'styles',
      }),
  },
  {
    description:
      "A house's sign from Age of Shadows on: INFORMATION, SECURITY, STORAGE, CUSTOMIZE and OWNERSHIP, its lists, and the pictures of sign types, hangers, signposts and foundation styles to choose from, each a page the server draws.",
    file: import.meta.url,
  },
);
const SAMPLE_OFFERS: readonly HouseOffer[] = [
  { name: 'stone-and-plaster house', storage: 489, lockdowns: 244, cost: 36750 },
  { name: 'small tower', storage: 667, lockdowns: 333, cost: 73250 },
  { name: 'two-story wood-and-plaster house', storage: 1576, lockdowns: 788, cost: 162500 },
  { name: 'castle', storage: 4688, lockdowns: 2344, cost: 865000 },
];
previews(
  'house placement tool',
  {
    kinds: { draw: () => placementSheet(), leads: { classic: 'classic houses' } },
    'classic houses': {
      draw: () =>
        offersSheet({
          title: 'Classic Houses',
          balance: 1_250_000,
          offers: SAMPLE_OFFERS,
          page: 0,
          foot: 'Back',
          kind: PLACEMENT_WINDOW,
        }),
      leads: (pressed) =>
        pressed === 'back'
          ? 'kinds'
          : typeof pressed === 'object' && pressed !== null && 'pick' in pressed
            ? { window: 'house confirmations', preview: 'placing' }
            : undefined,
    },
    'many, over pages': () =>
      offersSheet({
        title: 'Classic Houses',
        balance: 0,
        offers: Array.from({ length: 60 }, (_, i) => ({
          name: `${sample.name(i)}'s ${i % 2 ? 'keep' : 'castle'} of the long contest name`,
          storage: 3019 + i,
          lockdowns: 1509 + i,
          cost: 29_643_750 + i * 1000,
        })),
        page: 1,
        foot: 'Back',
        kind: PLACEMENT_WINDOW,
      }),
    'Secure House Replacement': () =>
      offersSheet({
        title: 'Secure House Replacement',
        balance: 40_000_000,
        offers: SAMPLE_OFFERS.slice(3),
        page: 0,
        foot: 'Close',
        kind: REPLACE_WINDOW,
      }),
  },
  {
    description:
      "An architect's house placement tool from Age of Shadows: the kinds of house, then the houses of one, each paid for from the bank; and a keep's or castle's Secure House Replacement.",
    file: import.meta.url,
  },
);
previews(
  'house confirmations',
  {
    placing: () => houseConfirm('Placing a house', SAID.placing),
    demolish: () => houseConfirm('Demolish house', SAID.demolish),
    convert: () => houseConfirm('Warning', SAID.convert),
    replace: () => houseConfirm('Warning', SAID.replace),
    'a house offered': () => transferOffer('Odessa', 'The Wayfarer Inn'),
    'vendors rented out': () => houseNotice(SAID.rented),
    'special add-ons': () => houseNotice(SAID.special),
    converted: () => houseNotice(SAID.converted),
  },
  {
    description:
      "What a house's sign asks before it is placed, pulled down, made customizable or replaced; the offer of a house to another; and what it tells after.",
    file: import.meta.url,
  },
);
previews(
  'house set access',
  {
    'a secure container': () =>
      houseAccessSheet({
        levels: ['owner', 'co-owner', 'friend', 'anyone'],
        now: 'owner',
        owner: 'Odessa',
        kind: SECURE_ACCESS_WINDOW,
      }),
    'Guild Members, from Samurai Empire': () =>
      houseAccessSheet({
        levels: ['owner', 'co-owner', 'friend', 'guild', 'anyone'],
        now: 'guild',
        owner: 'Odessa',
        kind: SECURE_ACCESS_WINDOW,
      }),
    'Alliance Members, from Endless Journey': () =>
      houseAccessSheet({
        levels: ['owner', 'co-owner', 'friend', 'guild', 'alliance', 'anyone'],
        now: 'anyone',
        owner: 'Odessa',
        kind: BOOK_ACCESS_WINDOW,
      }),
  },
  {
    description:
      'Set Access of what is secured in a house ("I wish to secure this"), and of a runebook or runic atlas locked down in one.',
    file: import.meta.url,
  },
);

/** The systems told when a thing is locked down or let go (`lockChanged`). */
const LOCK_WATCHERS = ['cleanup-britannia'];

export default system(
  'houses',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    every,
    onSpeech,
    onGive,
    forbid,
    after,
    onHandle,
    onStore,
    onLogin,
    on,
  }) => {
    const aos = (): boolean => engine.era.atLeast('aos');
    const mine = settings({
      inactiveDays: {
        label: 'Days away before a house is condemned',
        help: "From Age of Shadows on an account's newest house never decays while the account is played. Once none of its characters has been in the game for this many days the house is condemned, and collapses five days later unless one of them comes back. 0 never condemns one; the game has 180.",
        type: 'number',
        default: 0,
        min: 0,
        max: 3650,
        unit: 'days',
      },
    });
    /** Whether someone is held to Endless Journey's free account's limits (game/social/endless-accounts.ts). */
    const endless = (who: Being): boolean =>
      use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true;
    /** How many a house's friends, bans (and, from High Seas, access) list may hold: 50, 140 from Age of Shadows, 250 from High Seas' Publish 69. */
    const listLimit = (): number => (engine.era.atLeast('hs') ? 250 : aos() ? 140 : 50);
    /** How many houses someone is a co-owner of. */
    const coOwnedBy = (who: Being): number =>
      engine
        .allHouses()
        .filter((house) => dataOf(house.serial)?.coOwners.includes(who.serial) === true).length;
    const ml = (): boolean => engine.era.atLeast('ml');
    /** Endless Journey's contest castles and keeps (contest-houses.ts). */
    const contestHouses = () =>
      use<{ founded(house: number): void; available(multi: number): boolean }>('contest-houses');
    /** A house's storage and lockdowns from Age of Shadows on: a fifth more from Mondain's Legacy on, and another fifth of the first from High Seas. */
    const bonus = (): number => (engine.era.atLeast('hs') ? 1.4 : ml() ? 1.2 : 1);
    const storageMost = (type: HouseType | undefined): number =>
      Math.floor((type?.storage ?? 0) * bonus());
    const lockdownsMost = (type: HouseType | undefined): number =>
      Math.floor((type?.aosLockdowns ?? 0) * bonus());
    const dataOf = (house: number): HouseData | undefined => store.get<HouseData>(`house:${house}`);
    const save = (house: number, data: HouseData): void => store.set(`house:${house}`, data);
    const fresh = (price: number, deed?: string): HouseData => ({
      coOwners: [],
      friends: [],
      bans: [],
      access: [],
      public: false,
      lockdowns: {},
      secures: {},
      builtOn: Date.now(),
      lastRefreshed: Date.now(),
      price,
      ...(deed ? { deed } : {}),
      visits: 0,
      strongboxes: {},
    });
    const houseRecord = (serial: number) => engine.house(serial);
    /** The record and its data together; a house built by staff before this system kept data gets fresh data. */
    const houseOf = (
      serial: number | undefined,
    ): { house: NonNullable<ReturnType<typeof houseRecord>>; data: HouseData } | undefined => {
      const house = serial === undefined ? undefined : houseRecord(serial);
      if (!house || isBoatMulti(house.multi)) return undefined;
      let data = dataOf(house.serial);
      if (!data) save(house.serial, (data = fresh(0)));
      return { house, data };
    };
    const houseAtSpot = (at: Spot): number | undefined => engine.houseAt(at)?.serial;
    const inside = (who: Being, house: number): boolean => houseAtSpot(who) === house;

    // ---- who is who ---------------------------------------------------------

    // The characters on someone's account, they in the game or not. Looked up from the one acting, mostly in the
    // game, so the other may be logged out: an owner away still has their other characters.
    const accountMates = (serial: number): readonly number[] => {
      const account = shard.being(serial)?.account ?? engine.accountOfCharacter(serial);
      return account === undefined ? [] : engine.charactersOf(account);
    };
    const sameAccount = (a: number, b: number): boolean => accountMates(b).includes(a);
    const isOwner = (who: Being, house: { owner: number }): boolean =>
      who.isStaff || who.serial === house.owner || (aos() && sameAccount(house.owner, who.serial));
    const isCoOwner = (who: Being, house: { owner: number }, data: HouseData): boolean =>
      isOwner(who, house) ||
      data.coOwners.includes(who.serial) ||
      sameAccount(house.owner, who.serial) ||
      data.coOwners.some((one) => sameAccount(one, who.serial));
    const isFriend = (who: Being, house: { owner: number }, data: HouseData): boolean =>
      isCoOwner(who, house, data) || data.friends.includes(who.serial);
    const isBanned = (who: Being, house: { owner: number }, data: HouseData): boolean => {
      if (who.isStaff || who.serial === house.owner) return false;
      if (data.bans.includes(who.serial)) return true;
      // Their account looked up once, however long the list.
      const mates = data.bans.length > 0 ? accountMates(who.serial) : [];
      return data.bans.some((one) => mates.includes(one));
    };
    const hasAccess = (who: Being, house: { owner: number }, data: HouseData): boolean =>
      isFriend(who, house, data) || data.access.includes(who.serial);
    /** Whether someone may come in: before Age of Shadows anyone not banned; from it, a private house only to those with access. */
    const mayEnter = (who: Being, house: { owner: number }, data: HouseData): boolean => {
      if (who.isStaff) return true;
      // A pet goes where its master may; a creature of nobody's keeps out of a private house from Age of Shadows on, and of no other.
      if (!who.isPlayer)
        return who.masterSerial !== undefined
          ? mayEnterAsPet(who, house, data)
          : !aos() || data.public;
      if (isBanned(who, house, data)) return false;
      // An Endless Journey account's houses are "Public Houses Only" (Publish 99), its own too.
      if (aos() && !data.public && endless(who)) return false;
      return !aos() || data.public || hasAccess(who, house, data);
    };
    const mayEnterAsPet = (pet: Being, house: { owner: number }, data: HouseData): boolean => {
      const master = pet.masterSerial !== undefined ? shard.being(pet.masterSerial) : undefined;
      return master !== undefined && mayEnter(master, house, data);
    };
    /** Outside, below its sign: where the banned are put. */
    const banSpot = (houseSerial: number): Required<Spot> | undefined => {
      const sign =
        engine.fittingsOf(houseSerial).find((thing) => SIGN_GRAPHICS.has(thing.graphic)) ??
        engine.fittingsOf(houseSerial).at(-1);
      if (!sign?.spot || sign.map === undefined) return undefined;
      return {
        map: sign.map,
        x: sign.spot.x,
        y: sign.spot.y + 1,
        z:
          engine.standableZ({ map: sign.map, x: sign.spot.x, y: sign.spot.y + 1 }) ??
          sign.spot.z ??
          0,
      };
    };
    const putOut = (who: Being, houseSerial: number): void => {
      const spot = banSpot(houseSerial);
      if (spot) engine.teleport(who, spot);
    };

    // ---- building -------------------------------------------------------------

    /** Whether a house may be placed, as far as this server knows its ground: why not, as a cliloc, or nothing. */
    function placementProblem(
      multi: number,
      centre: Required<Spot>,
      by?: Being,
    ): number | string | undefined {
      const found = engine.footprint(multi, centre);
      if (!found) return engine.buildingsKnown ? 1043287 : 'Building needs the client data files.';
      // A foundation has a row of steps along its south edge.
      const steps = foundationOf(multi)
        ? [...new Set(found.tiles.map((tile) => tile.x))].map((x) => ({
            x,
            y: centre.y + found.maxY + 1,
          }))
        : [];
      const plan = {
        ...found,
        tiles: [...found.tiles, ...steps],
        reach: [...found.reach, ...steps],
      };
      if (centre.map === 2) return 501265; // Housing can not be created in this area.
      const map = engine.mapSize(centre.map);
      if (
        plan.reach.some(({ x, y }) => x < 1 || y < 1 || x >= map.width - 1 || y >= map.height - 1)
      )
        return 1043287;
      // New Magincia's plots, from High Seas: built on by whoever holds the plot's writ of lease, or by anyone once it is let go (game/features/new-magincia/index.ts).
      const leased =
        by !== undefined &&
        use<{
          letsBuild(by: Being, map: number, tiles: readonly { x: number; y: number }[]): boolean;
        }>('new-magincia')?.letsBuild(by, centre.map, plan.tiles) === true;
      const stepTiles = new Set(steps.map(({ x, y }) => `${x},${y}`));
      for (const tile of plan.tiles) {
        const at = { map: centre.map, x: tile.x, y: tile.y };
        if (centre.map === 0 && tile.x >= 5120 && tile.y >= 2304) return 501265; // the lost lands
        if (engine.placeAt(at) && !leased) return 501265; // Housing can not be created in this area.
        // Nor in a faction's stronghold (game/features/factions/index.ts).
        if (use<{ inStronghold(spot: Spot): boolean }>('factions')?.inStronghold(at)) return 501265;
        // Nor at High Seas' Sea Market or the Tokuno Docks (game/features/sea-market/index.ts).
        if (use<{ noHousing(spot: Spot): boolean }>('sea-market')?.noHousing(at)) return 501265;
        // Nor within a champion spawn (game/features/champion-spawns/index.ts).
        if (use<{ within(spot: Spot): boolean }>('champion-spawns')?.within(at)) return 501265;
        if (engine.houseAt(at)) return 1043287;
        // The house rests flat on the ground: under its walls the ground is at its height exactly; under a foundation's
        // steps it is no higher than that.
        const ground = engine.standableZ(at);
        if (ground === undefined) return 1043287;
        if (stepTiles.has(`${tile.x},${tile.y}`) ? ground > centre.z : ground !== centre.z)
          return 1043287;
        const land = engine.groundAt(at);
        if (land && (isRoad(land.land) || land.fixtures.length > 0)) return 1043287;
        if (shard.thingsAt({ ...at, z: ground }).some((thing) => !thing.movable)) return 1043287;
      }
      // Its border, every tile about it: no ground that cannot be crossed, no road, nothing of the map's nor fixed in
      // place that cannot be walked through, nor anything to stand on rising more than two above the house's floor.
      const covered = new Set(plan.tiles.map(({ x, y }) => `${x},${y}`));
      const border = new Map<string, { x: number; y: number }>();
      for (const tile of plan.tiles)
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            const key = `${tile.x + dx},${tile.y + dy}`;
            if (!covered.has(key)) border.set(key, { x: tile.x + dx, y: tile.y + dy });
          }
      for (const { x, y } of border.values()) {
        const at = { map: centre.map, x, y };
        const land = engine.groundAt(at);
        if (!land) continue;
        if (engine.landInfo(land.land).impassable || isRoad(land.land)) return 1043287;
        if (land.fixtures.some((graphic) => engine.tileInfo(graphic).impassable)) return 1043287;
        const surfaces = land.fixtures.filter((graphic) => engine.tileInfo(graphic).surface);
        const floor =
          surfaces.length > 0 ? engine.floorBelow({ ...at, z: centre.z + 127 }) : undefined;
        if (
          floor !== undefined &&
          floor + Math.max(...surfaces.map((graphic) => engine.tileInfo(graphic).height)) >
            centre.z + 2
        )
          return 1043287;
        for (const thing of shard.thingsAt(at)) {
          if (thing.movable) continue;
          const info = engine.tileInfo(thing.graphic);
          if (info.impassable) return 1043287;
          if (info.surface && (thing.spot?.z ?? 0) + info.height > centre.z + 2) return 1043287;
        }
      }
      // A yard: nothing of another house within five tiles north or south, and one east or west.
      for (const tile of plan.tiles) {
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -5; dy <= 5; dy++)
            if (engine.houseAt({ map: centre.map, x: tile.x + dx, y: tile.y + dy })) return 1043287;
      }
      return undefined;
    }

    /** Why someone may not build where they would, beyond the ground: on Ter Mur, from Stygian Abyss on, one not a Noble of the Gargoyle Queen (game/people/queens-loyalty.ts). */
    const builderProblem = (by: Being, at: Required<Spot>): string | undefined =>
      by.isStaff
        ? undefined
        : use<{ buildProblem(who: Being, at: Spot): string | undefined }>(
            'queens-loyalty',
          )?.buildProblem(by, at);

    /** How many houses an account has (staff have no limit). */
    const ownsHouse = (who: Being): boolean => {
      if (who.isStaff) return false;
      const theirs = who.account ? engine.charactersOf(who.account) : [who.serial];
      return [...theirs, who.serial].some((one) =>
        engine.housesOf(one).some((house) => !isBoatMulti(house.multi)),
      );
    };

    /** Raises a house of a type at a spot, for someone: its keys before Age of Shadows. */
    function raise(
      by: Being,
      type: HouseType,
      centre: Required<Spot>,
      price: number,
      deed?: string,
    ): number | undefined {
      // Whoever and whatever is in the way is moved out of it.
      const plan = engine.footprint(type.multi, centre);
      // A contest house's fittings and sign are its own system's to make (contest-houses.ts).
      const contest = contestHouseOf(type.multi) !== undefined;
      const made = engine.raiseHouse(
        by,
        type.multi,
        centre,
        'An Unnamed House',
        contest ? { bare: true } : undefined,
      );
      if (!made) return undefined;
      if (contest) contestHouses()?.founded(made.serial);
      const data = fresh(price, deed);
      if (!aos()) {
        data.keyValue = 1 + Math.floor(Math.random() * 0xfffffffe);
        giveKeys(by, made.serial, data.keyValue);
      }
      save(made.serial, data);
      // A foundation's bare plot, sign and post (house-design.ts).
      if (foundationOf(type.multi))
        use<{ founded(house: number, by: Being): void }>('house-design')?.founded(made.serial, by);
      // Whatever lay loose where it now stands is put out of doors, below the sign, as anyone standing there is: not
      // the house's own doors, sign and the like.
      const spot = banSpot(made.serial);
      const fittings = new Set(engine.fittingsOf(made.serial).map((one) => one.serial));
      for (const tile of plan?.tiles ?? []) {
        for (const who of shard.at({ map: centre.map, x: tile.x, y: tile.y, z: centre.z }))
          if (!who.is(by)) putOut(who, made.serial);
        if (spot)
          for (const thing of shard.thingsAt({ map: centre.map, x: tile.x, y: tile.y }))
            if (thing.movable && !thing.fixed && !thing.hidden && !fittings.has(thing.serial))
              thing.place(spot);
      }
      // A writ of lease used for a New Magincia plot is spent with it (game/features/new-magincia/index.ts).
      use<{ built(by: Being, map: number, tiles: readonly { x: number; y: number }[]): void }>(
        'new-magincia',
      )?.built(by, centre.map, plan?.tiles ?? []);
      engine.announce('house.placed', {
        ...engine.describe(by),
        house: made.name,
        serial: made.serial,
      });
      return made.serial;
    }

    function giveKeys(to: Being, house: number, value: number): void {
      for (const where of [to.pack, engine.showBankBox(to)]) {
        if (!where) continue;
        const before = new Set(where.contents().map((thing) => thing.serial));
        where.add('house key', 1);
        const key = where.contents().find((thing) => !before.has(thing.serial));
        key?.set('keyValue', value);
        key?.set('house', house);
      }
    }

    /** Takes away every key to a house: from someone's pack, bank and key rings. */
    function takeKeys(from: Being | undefined, value: number | undefined): void {
      if (!from || value === undefined) return;
      const sweep = (where: Thing | undefined): void => {
        for (const thing of where?.contents() ?? []) {
          if (thing.kind === 'house key' && thing.data['keyValue'] === value) thing.remove();
          else if (thing.kind === 'key ring') {
            // The ring's other keys stay as they were: what each is, where to, and its description, kept in step.
            const keys = (thing.data['keys'] as number[] | undefined) ?? [];
            if (!keys.includes(value)) continue;
            for (const field of ['keys', 'houses', 'kinds', 'descriptions']) {
              const kept = thing.data[field] as unknown[] | undefined;
              if (kept)
                thing.set(
                  field,
                  kept.filter((_, i) => keys[i] !== value),
                );
            }
          } else if (thing.isContainer) sweep(thing);
        }
      };
      sweep(from.pack);
      sweep(engine.showBankBox(from));
    }

    function useDeed(deed: Thing, by: Being): void {
      const type = HOUSE_TYPES.find((one) => one.deed === deed.kind);
      if (!type) return;
      if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (endless(by)) return by.tellCliloc(1111864); // Endless Journey account players may not place, trade, receive, or own a house.
      by.tellCliloc(1010433); // House placement cancellation could result in a 60 second delay in the return of your deed.
      by.pickPlacement(type.multi, type.offset, (spot) => {
        if (!spot || !deed.exists || !deed.holder?.is(by)) return;
        const centre = {
          map: spot.map,
          x: spot.x - type.offset.x,
          y: spot.y - type.offset.y,
          z: spot.z - type.offset.z,
        };
        const problem =
          builderProblem(by, centre) ??
          (by.isStaff ? undefined : placementProblem(type.multi, centre, by));
        if (problem !== undefined)
          return typeof problem === 'number' ? by.tellCliloc(problem) : by.tell(problem);
        if (ownsHouse(by)) return by.tellCliloc(501271); // You already own a house, you may not place another!
        if (raise(by, type, centre, 0, type.deed) !== undefined) deed.consume(1);
      });
    }

    /** From Age of Shadows on: the placement tool's window, the classic houses and the two- and three-storey foundations. */
    function usePlacementTool(tool: Thing, by: Being): void {
      if (!tool.holder?.is(by)) return by.tellCliloc(1042001);
      if (endless(by)) return by.tellCliloc(1111864); // Endless Journey account players may not place, trade, receive, or own a house.
      placementSheet().showThen(by, (answer) => {
        const kind = answer?.pressed;
        if (!kind || !tool.exists) return;
        // From Endless Journey the contest castles and keeps follow the classic houses, those the client files have.
        const list =
          kind === 'classic'
            ? [
                ...HOUSE_TYPES,
                ...CONTEST_HOUSES.filter((one) => contestHouses()?.available(one.multi)).map(
                  asContest,
                ),
              ]
            : FOUNDATIONS.filter((one) => one.storeys === (kind === 'two' ? 2 : 3)).map(asType);
        housesOf(tool, by, list, PLACEMENT_KINDS.find(([one]) => one === kind)?.[1] ?? '');
      });
    }

    /** A house type as the placement tool and Secure House Replacement offer it: what it holds, from this era on, and costs. */
    const offerOf = (type: HouseType): HouseOffer => ({
      name: type.deed.replace(/ deed$/, ''),
      storage: storageMost(type),
      lockdowns: lockdownsMost(type),
      cost: type.cost,
    });

    /** Houses to choose one of over pages, with the bank balance: called back with the one chosen, or told of Back (or Close). */
    function chooseHouse(
      by: Being,
      options: { title: string; list: readonly HouseType[]; foot: string; kind: number },
      chosen: (type: HouseType) => void,
      back?: () => void,
    ): void {
      live<number, OfferPress>(by, {
        state: 0,
        draw: (page) =>
          offersSheet({
            title: options.title,
            balance: bankBalance(by),
            offers: options.list.map(offerOf),
            page,
            foot: options.foot,
            kind: options.kind,
          }),
        answer: ({ pressed }) => {
          if (pressed === 'back') return void back?.();
          if ('page' in pressed) return pressed.page;
          const type = options.list[pressed.pick];
          if (type) chosen(type);
          return undefined;
        },
      });
    }

    /** One category's houses, each at its price from the bank. */
    function housesOf(tool: Thing, by: Being, list: readonly HouseType[], title: string): void {
      chooseHouse(
        by,
        { title, list, foot: 'Back', kind: PLACEMENT_WINDOW },
        (type) => {
          if (tool.exists) place(tool, by, type);
        },
        () => usePlacementTool(tool, by),
      );
    }

    /** A house of a type placed with the tool: aimed, confirmed, paid for from the bank. */
    function place(tool: Thing, by: Being, type: HouseType): void {
      by.pickPlacement(type.multi, type.offset, async (spot) => {
        if (!spot) return usePlacementTool(tool, by);
        const centre = {
          map: spot.map,
          x: spot.x - type.offset.x,
          y: spot.y - type.offset.y,
          z: spot.z - type.offset.z,
        };
        if (centre.map === 3 && keepOrCastle(type.multi) !== undefined)
          return by.tellCliloc(1061122); // Castles and keeps cannot be created here.
        const problem =
          builderProblem(by, centre) ??
          (by.isStaff ? undefined : placementProblem(type.multi, centre, by));
        if (problem !== undefined)
          return typeof problem === 'number' ? by.tellCliloc(problem) : by.tell(problem);
        by.tellCliloc(1011576); // This is a valid location.
        const sure = await houseConfirm('Placing a house', SAID.placing).show(by);
        if (sure?.pressed !== true) return;
        if ((by.isStaff ? undefined : placementProblem(type.multi, centre, by)) !== undefined)
          return by.tellCliloc(1043287);
        if (ownsHouse(by)) return by.tellCliloc(501271);
        if (!by.isStaff && !payFromBank(by, type.cost)) return by.tellCliloc(1060646); // You do not have the funds available in your bank box to purchase this house.
        raise(by, type, centre, by.isStaff ? 0 : type.cost);
      });
    }

    // ---- doors ----------------------------------------------------------------

    /**
     * Whether someone uses a house's door from the inside. The front door, the house's southernmost, asks
     * which side of it they stand on: its steps and porch are the house's too, but are outside.
     */
    function behind(door: Thing, by: Being, house: number): boolean {
      const spot = door.spot;
      if (!spot || !inside(by, house)) return false;
      const rowOf = (one: Thing): number =>
        one.spot ? shutRow({ graphic: one.graphic, y: one.spot.y }) : -Infinity;
      if (rowOf(door) < Math.max(...doorsOf(house).map(rowOf))) return true;
      return (
        onInnerSide({ graphic: door.graphic, x: spot.x, y: spot.y, z: spot.z ?? 0 }, by) ?? true
      );
    }

    function doorProblem(door: Thing, by: Being): string | number | undefined {
      // A door of the house's own, or a crafted one locked down in it (crafted-doors.ts).
      const owned =
        engine.houseOf(door) ??
        (door.data['houseOnly'] === true &&
        door.data['lockedDown'] !== undefined &&
        door.spot &&
        door.map !== undefined
          ? engine.houseAt({ map: door.map, ...door.spot })
          : undefined);
      const found = houseOf(owned?.serial);
      if (!found) return undefined;
      const { house, data } = found;
      if (by.isStaff) return undefined;
      if (isFriend(by, house, data)) refresh(house.serial, by);
      if (!aos()) {
        // Unlocked with its key, it opens to anyone until it is locked again (game/items/keys.ts).
        if (data.keyValue === undefined || door.data['unlocked'] === true) return undefined;
        // Anyone may shut one left open.
        if (engine.doorIsOpen(door) === true) return undefined;
        if (hasKey(by, data.keyValue)) {
          by.tellCliloc(501282); // You quickly unlock, open, and relock the door
          return undefined;
        }
        if (behind(door, by, house.serial)) {
          by.tellCliloc(501280); // That is locked, but is usable from the inside.
          return undefined;
        }
        return 502503; // That is locked.
      }
      return mayEnter(by, house, data) ? undefined : 1061637; // You are not allowed to access this.
    }

    const hasKey = (by: Being, value: number): boolean => {
      const look = (where: Thing | undefined): boolean =>
        (where?.contents() ?? []).some(
          (thing) =>
            (thing.kind === 'house key' && thing.data['keyValue'] === value) ||
            (thing.kind === 'key ring' &&
              ((thing.data['keys'] as number[] | undefined) ?? []).includes(value)) ||
            (thing.isContainer && look(thing)),
        );
      return look(by.pack);
    };

    /**
     * Before Age of Shadows, the value of a house's door's key: every door of a private house is locked by it from the
     * first, and the key turns it either way (game/items/keys.ts). Changing the locks gives the doors the new value and
     * leaves each as it was, locked or not, as the game does.
     */
    function doorKey(door: Thing): number | undefined {
      if (aos() || engine.doorIsOpen(door) === undefined) return undefined;
      const found = houseOf(engine.houseOf(door)?.serial);
      return found && !found.data.public ? found.data.keyValue : undefined;
    }

    /** A house's doors: what of its fittings is a door. */
    const doorsOf = (houseSerial: number): Thing[] =>
      engine.fittingsOf(houseSerial).filter((one) => engine.doorIsOpen(one) !== undefined);

    // ---- decay ----------------------------------------------------------------

    /**
     * From Age of Shadows on, whether a house's owner's account has gone
     * unplayed: none of its characters in the game for the shard's
     * `inactiveDays` (0 for never, the default; the game has 180). Never so for an
     * owner with no account the server knows of.
     */
    function lapsed(ownerSerial: number): boolean {
      if (!aos() || mine.inactiveDays <= 0) return false;
      const owner = shard.being(ownerSerial);
      if (owner && !owner.gone) return false;
      const account = engine.accountOfCharacter(ownerSerial);
      if (account === undefined) return false;
      if (engine.charactersOf(account).some((one) => shard.being(one)?.isPlayer === true))
        return false;
      const seen = engine.accountLastSeen(account);
      return seen !== undefined && Date.now() - seen > mine.inactiveDays * 24 * HOUR_MS;
    }

    /**
     * How worn a house is, from 0 (new) to 1 (fallen); nothing for one that never decays. Before Mondain's Legacy by
     * how long since it was last refreshed, from it by the stage it has come to.
     */
    function wear(houseSerial: number): number | undefined {
      const worn = wornByTime(houseSerial);
      if (worn === undefined || !ml()) return worn;
      return STAGE_WEAR[stageOf(houseSerial, worn)];
    }

    /** The stage a decaying house has come to, from Mondain's Legacy: as kept, or, before it has one, as its time since it was refreshed would have it. */
    function stageOf(houseSerial: number, worn: number): number {
      const kept = dataOf(houseSerial)?.stage;
      if (kept !== undefined) return Math.min(FALLEN_STAGE, Math.max(0, kept));
      const at = CONDITIONS.findIndex(([below]) => worn < below);
      return at < 0 ? FALLEN_STAGE : at;
    }

    /** How long a stage lasts this time, in seconds: at random between its least and most. */
    const stageSeconds = (stage: number): number => {
      const [least, most] = STAGE_HOURS[stage] ?? [0, 0];
      return (least + Math.random() * (most - least)) * 3600;
    };

    /**
     * From Mondain's Legacy, a house decaying comes to its next stage once the time of the one it is at is up (one
     * stage at a time, as the minute's round comes); one that no longer decays forgets its stages, to start again like
     * new when it does.
     */
    function advanceStage(houseSerial: number): void {
      const data = dataOf(houseSerial);
      if (!data) return;
      const worn = wornByTime(houseSerial);
      if (worn === undefined || !ml()) {
        if (data.stage === undefined && data.nextStageAt === undefined) return;
        const { stage: _stage, nextStageAt: _next, ...kept } = data;
        void _stage;
        void _next;
        return save(houseSerial, kept);
      }
      const now = engine.now();
      const at = stageOf(houseSerial, worn);
      const due = data.nextStageAt === undefined || now >= data.nextStageAt;
      if (data.stage !== undefined && (!due || at >= FALLEN_STAGE)) return;
      const stage = data.stage === undefined ? at : at + 1;
      const { nextStageAt: _next, ...rest } = data;
      void _next;
      save(houseSerial, {
        ...rest,
        stage,
        ...(stage < FALLEN_STAGE ? { nextStageAt: now + stageSeconds(stage) } : {}),
      });
    }

    /** How worn a house is by its time since it was last refreshed (the five days before Mondain's Legacy); nothing for one that never decays. */
    function wornByTime(houseSerial: number): number | undefined {
      const found = houseOf(houseSerial);
      if (!found) return undefined;
      // Its owner deleted, none of their account to take it: condemned, in any era, from then.
      if (found.data.ownerGone !== undefined) return (Date.now() - found.data.ownerGone) / DECAY_MS;
      const owner = shard.being(found.house.owner);
      if (owner?.isStaff) return undefined;
      if (aos()) {
        // A house whose owner's account has gone unplayed is condemned: it decays from when that was found, and nothing refreshes it.
        if (lapsed(found.house.owner))
          return found.data.lapsedAt === undefined
            ? 0
            : (Date.now() - Math.max(found.data.lapsedAt, found.data.lastRefreshed)) / DECAY_MS;
        // Each account's newest house is refreshed of itself.
        const account = owner?.account ?? engine.accountOfCharacter(found.house.owner);
        const theirs = account ? engine.charactersOf(account) : [found.house.owner];
        const newest = [...new Set(theirs)]
          .flatMap((one) => engine.housesOf(one))
          .filter((one) => !isBoatMulti(one.multi))
          .sort((a, b) => a.serial - b.serial)
          .sort(
            (a, b) =>
              (dataOf(b.serial)?.lastTraded ?? dataOf(b.serial)?.builtOn ?? 0) -
              (dataOf(a.serial)?.lastTraded ?? dataOf(a.serial)?.builtOn ?? 0),
          )[0];
        if (newest?.serial === houseSerial) return undefined;
      }
      return (Date.now() - found.data.lastRefreshed) / DECAY_MS;
    }
    const conditionOf = (houseSerial: number): string => {
      const worn = wear(houseSerial);
      if (worn === undefined) return 'ageless';
      return CONDITIONS.find(([below]) => worn < below)?.[1] ?? 'in danger of collapsing';
    };

    function refresh(houseSerial: number, by?: Being): void {
      const data = dataOf(houseSerial);
      if (!data) return;
      // A house condemned for its owner's account going unplayed is refreshed by nobody but that account coming back.
      const record = houseRecord(houseSerial);
      if (record && lapsed(record.owner)) return;
      // Nor is one whose owner was deleted.
      if (data.ownerGone !== undefined) return;
      // From Mondain's Legacy, worn past like new by its stage.
      const worn = ml() ? (wear(houseSerial) ?? 0) : (Date.now() - data.lastRefreshed) / DECAY_MS;
      const {
        condemned: _condemned,
        lapsedAt: _lapsedAt,
        stage: _stage,
        nextStageAt: _next,
        ...kept
      } = data;
      void _condemned;
      void _lapsedAt;
      void _stage;
      void _next;
      save(houseSerial, { ...kept, lastRefreshed: Date.now() });
      if (by && worn >= 0.005) by.tellCliloc(1043293); // Your house's age and contents have been refreshed.
    }

    every(60, () => {
      for (const house of engine.allHouses()) {
        if (isBoatMulti(house.multi)) continue;
        // An owner's account found unplayed: the house decays from now. One of the account back in the game: it no longer does.
        const kept = dataOf(house.serial);
        const away = lapsed(house.owner);
        if (kept && away && kept.lapsedAt === undefined) {
          save(house.serial, { ...kept, lapsedAt: Date.now() });
          shard.log(
            `the house "${house.name}" is condemned: its owner's account has gone unplayed`,
          );
        } else if (kept && !away && kept.lapsedAt !== undefined) refresh(house.serial);
        advanceStage(house.serial);
        markSign(house.serial);
        const worn = wear(house.serial);
        // From Endless Journey (Publish 108) a condemned house is private, its lists cleared: one whose owner's account has gone unplayed, or one in danger of collapsing.
        if (
          worn !== undefined &&
          worn < 1 &&
          engine.era.atLeast('ej') &&
          (worn >= DANGER || (away && aos()) || kept?.ownerGone !== undefined)
        )
          condemn(house.serial);
        if (worn !== undefined && worn >= 1) {
          // A house with vendors rented out in it, or a vendor's goods unclaimed, waits to be pulled down rather than falling.
          const vendors = use<{
            rentedIn(house: number): boolean;
            inventoriesIn(house: number): number;
          }>('player-vendors');
          if (vendors?.rentedIn(house.serial) || (vendors?.inventoriesIn(house.serial) ?? 0) > 0)
            continue;
          shard.log(`the house "${house.name}" has collapsed`);
          // From Endless Journey its ground is fenced and what lay in it packed into barrels (house-collapse.ts).
          const collapse = engine.era.atLeast('ej')
            ? use<{
                fallen(plan: {
                  map: number;
                  z: number;
                  tiles: readonly { x: number; y: number }[];
                  name: string;
                  owner: number;
                }): void;
              }>('house-collapse')
            : undefined;
          const plot = collapse ? engine.footprint(house.multi, house) : undefined;
          const crate = crateOf(house.serial);
          pullDown(house.serial);
          // Its moving crate, left below the sign outside the house's ground, is packed with the rest.
          const inside = plot?.tiles
            .map((tile) => ({
              map: house.map,
              ...tile,
              z: engine.standableZ({ map: house.map, ...tile }),
            }))
            .find((tile): tile is Required<Spot> => tile.z !== undefined);
          if (collapse && crate?.exists && inside) crate.place(inside);
          if (collapse && plot)
            collapse.fallen({
              map: house.map,
              z: house.z,
              tiles: plot.tiles,
              name: house.name,
              owner: house.owner,
            });
        }
      }
    });

    /**
     * Endless Journey's condemning (Publish 108: "When a house is condemned,
     * the house will become private, all access will be removed, and the
     * Friend and Co-owner lists will be cleared"). A house is condemned once,
     * when its owner's account is found to have gone unplayed, or as it comes
     * into danger of collapsing; refreshed, it is no longer, but its lists
     * stay cleared.
     */
    function condemn(houseSerial: number): void {
      const found = houseOf(houseSerial);
      if (!found || found.data.condemned) return;
      save(houseSerial, {
        ...found.data,
        condemned: true,
        public: false,
        access: [],
        friends: [],
        coOwners: [],
      });
      dropStrongboxes(houseSerial);
      engine.announce('house.condemned', {
        house: houseSerial,
        name: found.house.name,
        owner: found.house.owner,
      });
    }

    /** A strongbox taken away, and what its co-owner kept in it left where it stood. */
    function destroyBox(box: Thing): void {
      const at = box.spot && box.map !== undefined ? { map: box.map, ...box.spot } : undefined;
      if (at) for (const held of box.contents()) held.place(at);
      box.remove();
    }

    /**
     * The strongboxes of those who are co-owners no longer go, each leaving
     * what it held where it stood; and whatever else they had secured in the
     * house is `heir`'s to release from then on (whoever took them off the
     * list), or the owner's.
     */
    function dropStrongboxes(houseSerial: number, heir?: Being): void {
      const found = houseOf(houseSerial);
      if (!found) return;
      const { house, data } = found;
      const still = (serial: number): boolean =>
        serial === house.owner ||
        data.coOwners.includes(serial) ||
        data.coOwners.some((one) => sameAccount(one, serial)) ||
        sameAccount(house.owner, serial);
      const strongboxes = { ...data.strongboxes };
      const secures = { ...data.secures };
      let changed = false;
      for (const [who, serial] of Object.entries(data.strongboxes)) {
        if (still(Number(who))) continue;
        const box = shard.thing(serial);
        if (box?.exists) destroyBox(box);
        delete strongboxes[who];
        delete secures[String(serial)];
        changed = true;
      }
      const boxes = new Set(Object.values(strongboxes));
      for (const [key, kept] of Object.entries(secures)) {
        if (boxes.has(Number(key)) || still(kept.by)) continue;
        secures[key] = { ...kept, by: heir?.serial ?? house.owner };
        changed = true;
      }
      if (changed) save(houseSerial, { ...data, strongboxes, secures });
    }

    /** Lets everything locked down go, and takes the house away. */
    function pullDown(houseSerial: number): void {
      letEverythingGo(houseSerial);
      engine.razeHouse(houseSerial);
    }

    /**
     * What a house kept is let go, as it comes down: add-ons and mannequins left as their deeds, what was locked
     * down or secure loose, strongboxes and the trash barrel gone, the moving crate and its packing boxes left where
     * they stand for anyone; and what this system knew of the house forgotten.
     */
    function letEverythingGo(houseSerial: number): void {
      // Its add-ons are left as their deeds, where they stood (addons.ts).
      use<{ houseFalling(house: number): void }>('addons')?.houseFalling(houseSerial);
      use<{ houseFalling(house: number): void }>('house-design')?.houseFalling(houseSerial);
      // Its mannequins are left as their deeds, what they wore at their feet (game/features/mannequins/index.ts).
      use<{ houseFalling(house: number): void }>('mannequins')?.houseFalling(houseSerial);
      const data = dataOf(houseSerial);
      // Its moving crate is left where it is, for anyone, as everything else is.
      const crate = data?.crate !== undefined ? shard.thing(data.crate) : undefined;
      if (crate?.exists) {
        bringOut(crate);
        crate.setFixed(false);
        crate.set('movingCrate', undefined);
        // Its packing boxes too: marked as the house's, nobody could take from them once it was gone.
        for (const box of crate.contents()) {
          if (box.data['movingCrate'] === undefined) continue;
          box.setFixed(false);
          box.set('movingCrate', undefined);
          box.set('packingBox', undefined);
        }
      }
      if (data) {
        for (const serial of [...Object.keys(data.lockdowns), ...Object.keys(data.secures)]) {
          const thing = shard.thing(Number(serial));
          if (!thing?.exists) continue;
          thing.setFixed(false);
          markLocked(thing, undefined);
          thing.set('secure', undefined);
        }
        // A strongbox goes, and what its co-owner kept in it is left where it stood; the trash barrel goes with its trash.
        for (const serial of Object.values(data.strongboxes)) {
          const box = shard.thing(serial);
          if (box?.exists) destroyBox(box);
        }
        shard.thing(data.trash ?? 0)?.remove();
      }
      store.delete(`house:${houseSerial}`);
    }

    // A house taken away by other means than this system's (it has forgotten those it pulled down itself): what it
    // kept is let go all the same, so that nothing stays fixed, hidden or remembered for a house that is no more.
    on('house.demolished', (event) => {
      const serial = Number(event['serial']);
      if (Number.isInteger(serial) && dataOf(serial) !== undefined) letEverythingGo(serial);
    });

    // ---- the sign -------------------------------------------------------------

    // The sign before a house, and the sign types it may be changed for (the library's and the beekeeper's among them).
    const SIGN_GRAPHICS = new Set([
      0x0bd1,
      0x0bd2,
      ...Array.from({ length: 108 }, (_, i) => 0x0ba3 + i),
      2966,
      3140,
    ]);

    /**
     * What a single click on the sign shows: the house's name, and before Age of Shadows, above it, how worn the
     * house is ("This house is slightly worn."), unless it never decays.
     */
    function signLook(sign: Thing): string | readonly string[] | undefined {
      const owned = engine.houseOf(sign);
      if (!owned) return undefined;
      if (aos() || wear(owned.serial) === undefined) return owned.name;
      return [`This house is ${conditionOf(owned.serial)}.`, owned.name];
    }

    /** The sign's tooltip, from Age of Shadows: the house's name and owner, open to the public or not, and its condition. */
    function signTooltip(sign: Thing): TooltipLine[] {
      const found = houseOf(engine.houseOf(sign)?.serial);
      if (!found) return [];
      const { house, data } = found;
      const lines: TooltipLine[] = [
        { cliloc: 1061639, args: house.name }, // Name: ~1_NAME~
        { cliloc: 1061640, args: shard.nameOf(house.owner) ?? 'nobody' }, // Owner: ~1_OWNER~
        { cliloc: data.public ? 1061641 : 1061642 }, // This House is Open to the Public / This is a Private Home
      ];
      if (demolitionPending(house.serial))
        lines.push({ cliloc: 1062497 }); // Demolition Pending
      else {
        const worn = wear(house.serial);
        // Condition: This structure is like new (1043010) ... in danger of collapsing (1043015); nothing while it is ageless.
        if (worn !== undefined) {
          const at = CONDITIONS.findIndex(([below]) => worn < below);
          lines.push({
            cliloc: 1062028,
            args: `#${1043010 + (at < 0 ? CONDITIONS.length - 1 : at)}`,
          });
        }
      }
      return lines;
    }

    /** What the sign's tooltip shows of a house, kept on the sign, so that a change shows: its name, owner, publicity and condition. */
    function markSign(houseSerial: number): void {
      if (!aos()) return;
      for (const sign of engine.fittingsOf(houseSerial)) {
        if (!SIGN_GRAPHICS.has(sign.graphic)) continue;
        const shows = signTooltip(sign)
          .map((line) => `${line.cliloc}:${line.args ?? ''}`)
          .join('|');
        if (sign.data['shows'] !== shows) sign.set('shows', shows);
      }
    }

    function useSign(sign: Thing, by: Being): void {
      const found = houseOf(engine.houseOf(sign)?.serial);
      if (!found) return;
      const { house, data } = found;
      // Anyone using the sign refreshes the house; from Mondain's Legacy on only a friend of it.
      if (!ml() || isFriend(by, house, data)) refresh(house.serial);
      // One fresh from attacking another player is shown no more of it than a stranger is.
      if (!isFriend(by, house, data) || combatRestricted(by, house.serial)) {
        // To one who is no friend of the house the sign is shown with the house's name across it, until Time of Legends.
        if (!aos()) signPictureSheet(house.name).showThen(by, () => undefined);
        else if (!engine.era.atLeast('tol'))
          aosSignPictureSheet(house.name).showThen(by, () => undefined);
        return by.tell(`${house.name}, owned by ${shard.nameOf(house.owner) ?? 'nobody'}.`);
      }
      if (!aos()) by.tellCliloc(501293); // Welcome back to the house, friend!
      signMenu(sign, by, house.serial);
    }

    /** Each of the sign's lists, by the house's data it is. */
    const FIELDS = {
      'co-owners': 'coOwners',
      friends: 'friends',
      bans: 'bans',
      access: 'access',
    } as const satisfies Record<HouseList, keyof HouseData>;

    /**
     * The design tool's buttons for the sign's Customize page (house-design.ts): Customize This House runs, the others
     * turn the sign to a page of their pictures, each choice made by its place there.
     */
    type DesignButton = {
      label: string;
      run?: () => void;
      pick?: {
        which: Exclude<SignPicker, 'sign types'>;
        pictures: readonly number[];
        choose(index: number): boolean;
      };
    };
    const designButtons = (by: Being, houseSerial: number): DesignButton[] =>
      use<{ signButtons(by: Being, house: number): DesignButton[] }>('house-design')?.signButtons(
        by,
        houseSerial,
      ) ?? [];

    /** When something was, as the sign's Age of Shadows window says it: the year, month and day, and the time. */
    const when = (at: number | undefined): string =>
      at === undefined ? '' : new Date(at).toISOString().slice(0, 19).replace('T', ' ');

    /** Everything a house's sign shows someone, as plain values. */
    function signViewOf(by: Being, houseSerial: number): SignView | undefined {
      const found = houseOf(houseSerial);
      if (!found) return undefined;
      const { house, data } = found;
      const type = typeOf(house.multi);
      const counts = storageOf(houseSerial, data);
      const names = (serials: readonly number[]): string[] =>
        serials.map((serial) => shard.nameOf(serial) ?? '?');
      const owner = isOwner(by, house);
      const most = storageMost(type);
      const mostLockdowns = lockdownsMost(type);
      const vendors = use<{ vendorRoom?(house: number): { used: number; most: number } }>(
        'player-vendors',
      )?.vendorRoom?.(houseSerial);
      return {
        aos: aos(),
        ...(aos() && !engine.era.atLeast('tol') ? { picture: true } : {}),
        name: house.name,
        owner: shard.nameOf(house.owner) ?? '(unowned)',
        role: owner ? 'owner' : isCoOwner(by, house, data) ? 'co-owner' : 'friend',
        public: data.public,
        visits: data.visits,
        lockdowns: counts.lockdowns,
        maxLockdowns: type?.lockdowns ?? 0,
        secures: counts.secures,
        maxSecures: type?.secures ?? 0,
        custom: foundationOf(house.multi) !== undefined,
        decay:
          data.condemned || data.ownerGone !== undefined || lapsed(house.owner)
            ? 'condemned'
            : wear(houseSerial) === undefined
              ? 'automatic'
              : 'grandfathered',
        builtOn: when(data.builtOn),
        lastTraded: when(data.lastTraded),
        value: data.price,
        storage: {
          bonus: Math.round((bonus() - 1) * 100),
          most,
          crate: counts.crate,
          lockdowns: counts.storage - counts.secured - counts.crate,
          secures: counts.secured,
          left: Math.max(0, most - counts.storage),
          mostLockdowns,
          lockdownsLeft: Math.max(0, mostLockdowns - counts.lockdowns),
          ...(vendors ? { vendors } : {}),
        },
        convert:
          owner && aos() && CONVERTS[house.multi] !== undefined && !foundationOf(house.multi),
        // From Endless Journey (Publish 101) a keep or castle may be swapped for another of its kind (1060004).
        ...(engine.era.atLeast('ej')
          ? { replace: owner && keepOrCastle(house.multi) !== undefined }
          : {}),
        crate: owner && aos() && crateOf(houseSerial) !== undefined,
        designs: designButtons(by, houseSerial).map((one) => one.label),
        signs: ml() ? ML_SIGNS : AOS_SIGNS,
        pictures: Object.fromEntries(
          designButtons(by, houseSerial).flatMap((one) =>
            one.pick ? [[one.pick.which, one.pick.pictures]] : [],
          ),
        ),
        lists: {
          'co-owners': names(data.coOwners),
          friends: names(data.friends),
          bans: names(data.bans),
          access: names(data.access),
        },
      };
    }

    /**
     * The house's sign, at a page (from Age of Shadows; before it the lists
     * are windows of their own): every press checked again against the house
     * as it is then, and that they stand within 18 of the sign, alive and a
     * friend of the house.
     */
    function signMenu(
      sign: Thing,
      by: Being,
      houseSerial: number,
      page: SignPage = 'information',
    ): void {
      const view = signViewOf(by, houseSerial);
      const drawn = houseOf(houseSerial)?.data;
      if (!view || !drawn) return;
      // Who was on each list as it was drawn, for the names pressed or ticked.
      const shown = Object.fromEntries(
        Object.entries(FIELDS).map(([list, field]) => [list, [...drawn[field]]]),
      ) as Record<HouseList, number[]>;
      signSheet(view, page).showThen(by, (answer) => {
        const now = houseOf(houseSerial);
        if (!now || by.dead || !sign.spot || by.distanceTo(sign.spot) > 18) return;
        if (!isFriend(by, now.house, now.data) || combatRestricted(by, houseSerial)) return;
        // Before Age of Shadows a list's Return to the previous menu is the client's close: either goes back to the sign.
        if (!answer)
          return typeof page === 'object' && !aos() ? signMenu(sign, by, houseSerial) : undefined;
        signPressed(sign, by, houseSerial, page, answer, shown);
      });
    }

    function signPressed(
      sign: Thing,
      by: Being,
      houseSerial: number,
      page: SignPage,
      answer: Answer<SignPress>,
      shown: Record<HouseList, number[]>,
    ): void {
      const { house, data } = houseOf(houseSerial)!;
      const owner = isOwner(by, house);
      const back = (to: SignPage = page): void => signMenu(sign, by, houseSerial, to);
      /** Where the sign goes back to after a list is changed: the Security page from Age of Shadows. */
      const home: SignPage = aos() ? 'security' : 'information';
      /** Not theirs to do: before Age of Shadows the game says why; from it, the button was not there to press. */
      const refused = (cliloc: number): void => {
        if (!aos()) by.tellCliloc(cliloc);
      };
      const pressed = answer.pressed;
      if (typeof pressed === 'object') {
        if ('page' in pressed) return aos() ? back(pressed.page) : undefined;
        if ('design' in pressed) {
          const found = designButtons(by, houseSerial).find((one) => one.label === pressed.design);
          if (found?.pick) return back({ pick: found.pick.which });
          return found?.run?.();
        }
        if ('chose' in pressed) {
          if (pressed.chose === 'sign types') {
            const graphic = (ml() ? ML_SIGNS : AOS_SIGNS)[pressed.at];
            if (!aos() || !owner || !data.public || graphic === undefined) return;
            engine.setGraphic(sign, graphic);
            return back('customize');
          }
          const found = designButtons(by, houseSerial).find(
            (one) => one.pick?.which === pressed.chose,
          );
          if (found?.pick?.choose(pressed.at)) back('customize');
          return;
        }
        if ('view' in pressed) {
          if (!mayList(by, houseSerial, pressed.view, 'view')) return;
          return back({ list: pressed.view });
        }
        if ('add' in pressed) return addTo(sign, by, houseSerial, pressed.add);
        if ('removing' in pressed) {
          if (!mayList(by, houseSerial, pressed.removing, 'remove')) return;
          return back({ list: pressed.removing, remove: true });
        }
        if ('clear' in pressed) {
          if (!mayList(by, houseSerial, pressed.clear, 'clear')) return;
          clearList(by, houseSerial, pressed.clear);
          return back(home);
        }
        const [which, serials] =
          'remove' in pressed
            ? [pressed.remove, [shown[pressed.remove][pressed.at]]]
            : [
                pressed.removeTicked,
                shown[pressed.removeTicked].filter((_, i) => answer.on(String(i))),
              ];
        if (!mayList(by, houseSerial, which, 'remove')) return;
        const gone = serials.filter((one): one is number => one !== undefined);
        const left = removeFrom(by, houseSerial, which, gone);
        // Some taken off and some left, the list again; else back to the sign.
        return back(left > 0 && gone.length > 0 ? { list: which, remove: true } : home);
      }
      switch (pressed) {
        case 'close':
          return;
        case 'rename': {
          // From Age of Shadows on a co-owner's to do, where a friend has no button for it; before, any friend's.
          if (aos() && !isCoOwner(by, house, data)) return;
          by.tellCliloc(501302); // What dost thou wish the sign to say?
          return by.promptThen((typed) => {
            const name = typed?.trim();
            const again = houseOf(houseSerial);
            if (
              name &&
              again &&
              (aos()
                ? isCoOwner(by, again.house, again.data)
                : isFriend(by, again.house, again.data))
            ) {
              engine.setHouse(houseSerial, { name: name.slice(0, 60) });
              markSign(houseSerial);
              by.tell('Sign changed.');
            }
            back();
          });
        }
        case 'eject':
          if (aos()) return;
          return eject(by, houseSerial, false);
        case 'banish':
          if (aos() && !data.public) return;
          return eject(by, houseSerial, true);
        case 'locks':
          if (aos()) return;
          if (data.public) return by.tellCliloc(501669); // Public houses are always unlocked.
          if (!owner) return refused(501303); // Only the house owner may change the house locks.
          changeLocks(by, houseSerial);
          return back();
        case 'publicity':
          if (aos()) return;
          if (!owner) return refused(501307); // Only the house owner may do this.
          return setPublic(by, houseSerial, !data.public);
        case 'make private':
        case 'make public': {
          const made = pressed === 'make public';
          if (!aos() || !owner || data.public === made) return;
          setPublic(by, houseSerial, made);
          return back('security');
        }
        case 'sign type':
          // From Age of Shadows, the sign types are a page of the sign's own.
          if (!aos() || !owner || !data.public) return;
          return back({ pick: 'sign types' });
        case 'sign chosen': {
          // Before Age of Shadows, Okay that is fine. with the round button of a sign type on.
          if (aos()) return;
          if (!owner) return refused(501307); // Only the house owner may do this.
          if (!data.public) return;
          const graphic = PRE_AOS_SIGNS.find((_, i) => answer.on(`sign ${i}`));
          if (graphic !== undefined) engine.setGraphic(sign, graphic);
          return;
        }
        case 'transfer':
          if (!owner) return refused(501310); // Only the house owner may do this.
          return void transfer(sign, by, houseSerial);
        case 'demolish':
          if (!owner) return refused(501320); // Only the house owner may do this.
          return void demolish(by, houseSerial);
        case 'convert':
          return void convert(by, houseSerial);
        case 'replace':
          return void replace(by, houseSerial);
        case 'crate':
          if (!owner) return;
          return relocateCrate(by, houseSerial);
      }
    }

    /**
     * Whether someone may read, add to, remove from or clear one of a house's
     * lists: the co-owners its owner, the friends a co-owner, the bans and the
     * access list any friend. From Age of Shadows the access list is a private
     * house's and the bans a public one's (each may be read and cleared
     * either way), and only a co-owner reads the co-owners. Before Age of
     * Shadows the game says why not.
     */
    function mayList(
      by: Being,
      houseSerial: number,
      which: HouseList,
      act: 'view' | 'add' | 'remove' | 'clear',
    ): boolean {
      const found = houseOf(houseSerial);
      if (!found) return false;
      const { house, data } = found;
      const refuse = (cliloc: number): false => {
        if (!aos()) by.tellCliloc(cliloc);
        return false;
      };
      if (!isFriend(by, house, data)) return false;
      if (which === 'access') return aos() && (act === 'view' || act === 'clear' || !data.public);
      if (which === 'bans') return !aos() || data.public || act === 'view' || act === 'clear';
      if (act === 'view') return which !== 'co-owners' || !aos() || isCoOwner(by, house, data);
      if (which === 'co-owners')
        return (
          isOwner(by, house) ||
          // Only the house owner may add Co-owners. / Only the house owner may remove co-owners.
          refuse(act === 'add' ? 501327 : act === 'remove' ? 501329 : 501330)
        );
      return (
        isCoOwner(by, house, data) ||
        // Only the house owner may add friends. / Only the house owner may remove friends.
        refuse(act === 'add' ? 501316 : act === 'remove' ? 501318 : 501319)
      );
    }

    /** A list cleared, and those no longer let in put out. */
    function clearList(by: Being, houseSerial: number, which: HouseList): void {
      const found = houseOf(houseSerial);
      if (!found) return;
      save(houseSerial, { ...found.data, [FIELDS[which]]: [] });
      if (which === 'co-owners') dropStrongboxes(houseSerial, by);
      by.tellCliloc(
        which === 'bans'
          ? 1060754 // All bans for this house have been lifted.
          : which === 'access'
            ? 1061843 // This house's Access List has been cleared.
            : which === 'friends'
              ? 501332 // All friends have been removed from this house.
              : 501333, // All co-owners have been removed from this house.
      );
      if (which === 'access')
        for (const who of shard.players())
          if (inside(who, houseSerial) && !mayEnter(who, found.house, houseOf(houseSerial)!.data))
            putOut(who, houseSerial);
    }

    /** Some taken off a list, and those no longer let in put out: how many are left on it. */
    function removeFrom(
      by: Being,
      houseSerial: number,
      which: HouseList,
      serials: readonly number[],
    ): number {
      const found = houseOf(houseSerial);
      if (!found) return 0;
      const field = FIELDS[which];
      const left = found.data[field].filter((one) => !serials.includes(one));
      if (serials.length === 0) return left.length;
      save(houseSerial, { ...found.data, [field]: left });
      if (which === 'co-owners') {
        dropStrongboxes(houseSerial, by);
        for (const serial of serials) shard.being(serial)?.tellCliloc(501300); // You have been removed as a house co-owner.
      }
      by.tellCliloc(
        which === 'friends'
          ? 501298
          : which === 'co-owners'
            ? 501299
            : which === 'access'
              ? 1050051
              : 501297,
      );
      if (which === 'access')
        for (const serial of serials) {
          const gone = shard.being(serial);
          if (
            gone &&
            inside(gone, houseSerial) &&
            !mayEnter(gone, found.house, houseOf(houseSerial)!.data)
          )
            putOut(gone, houseSerial);
        }
      return left.length;
    }

    /** Someone aimed at and added to a list (to the bans: banned and put out, as "I ban thee"); the list shown after. */
    function addTo(sign: Thing, by: Being, houseSerial: number, which: HouseList): void {
      const found = houseOf(houseSerial);
      if (!found || !mayList(by, houseSerial, which, 'add')) return;
      if (which === 'bans') return eject(by, houseSerial, true);
      const { house } = found;
      by.tellCliloc(which === 'co-owners' ? 501328 : which === 'friends' ? 501317 : 1060711);
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          const now = houseOf(houseSerial)?.data;
          if (!now || !target) return;
          const field = FIELDS[which];
          if (!target.isPlayer) return by.tellCliloc(which === 'friends' ? 501371 : 501362);
          // An Endless Journey account may be no co-owner, and a friend only for a wall safe's security (Publish 99).
          if (which === 'co-owners' && endless(target)) return by.tellCliloc(1111864);
          if (isOwner(target, house) || now[field].includes(target.serial))
            return by.tellCliloc(which === 'friends' ? 501369 : 501367);
          if (which === 'co-owners' && now.coOwners.length >= MAX_CO_OWNERS)
            return by.tellCliloc(501368);
          // From High Seas' Publish 69 one may be a co-owner of ten houses at most.
          if (which === 'co-owners' && engine.era.atLeast('hs') && coOwnedBy(target) >= HS_CO_OWNED)
            return by.tell('That person is a co-owner of as many houses as anyone may be.');
          if (which === 'friends' && now.friends.length >= listLimit())
            return by.tellCliloc(501375); // Your friends list is full!
          if (which === 'access' && engine.era.atLeast('hs') && now.access.length >= listLimit())
            return by.tell('The access list for this house is full.');
          // A co-owner is not also a friend.
          save(houseSerial, {
            ...now,
            [field]: [...now[field], target.serial],
            ...(which === 'co-owners'
              ? { friends: now.friends.filter((one) => one !== target.serial) }
              : {}),
          });
          by.tellCliloc(which === 'co-owners' ? 501343 : which === 'friends' ? 501337 : 1060735);
          if (which === 'co-owners') target.tellCliloc(501343);
          if (which === 'friends') target.tellCliloc(501337); // You have been made a friend of this house
          signMenu(sign, by, houseSerial, { list: which });
        },
        undefined,
        { ground: false },
      );
    }

    /** "Remove thyself", or "I ban thee": someone inside is put out, and banned. */
    function eject(by: Being, houseSerial: number, ban: boolean): void {
      const found = houseOf(houseSerial);
      if (!found) return;
      if (!isFriend(by, found.house, found.data)) return;
      if (ban && aos() && !found.data.public) return by.tellCliloc(1062521); // You cannot ban someone from a private house. Revoke their access instead.
      by.tellCliloc(ban ? 501325 : 501326); // Target the individual to ban from this house. / Target the individual to eject from this house.
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          const now = houseOf(houseSerial);
          if (!target || !now) return;
          if (target.isStaff && target.staffRank >= by.staffRank) return by.tellCliloc(501346); // Uh oh...a bigger boot may be required!
          // From Mondain's Legacy on a friend may be put out too, but never banned.
          if ((ban || !ml()) && isFriend(target, now.house, now.data)) return by.tellCliloc(501348); // You cannot eject a friend of the house!
          if (target.shop) return by.tellCliloc(501351); // You cannot eject a vendor.
          if (!inside(target, houseSerial)) return by.tellCliloc(501352); // You may not eject someone who is not in your house!
          if (ban) {
            if (now.data.bans.length >= listLimit()) return by.tellCliloc(501355);
            if (now.data.bans.includes(target.serial)) return by.tellCliloc(501356);
            save(houseSerial, { ...now.data, bans: [...now.data.bans, target.serial] });
            by.tellCliloc(1042839); // The player has been banned from the house.
            target.tellCliloc(501340); // You have been banned from this house.
          } else {
            by.tellCliloc(1042840); // The player has been ejected.
            target.tellCliloc(501341); // You have been ejected from this house.  If you persist in entering, you may be banned from the house.
          }
          putOut(target, houseSerial);
        },
        undefined,
        { ground: false },
      );
    }

    function setPublic(by: Being, houseSerial: number, made: boolean): void {
      setPublicity(by, houseSerial, made);
      markSign(houseSerial);
    }

    function setPublicity(by: Being, houseSerial: number, made: boolean): void {
      const found = houseOf(houseSerial);
      if (!found || !isOwner(by, found.house)) return;
      const data = { ...found.data, public: made };
      if (made) {
        // Public: no keys, and the doors' locks taken off, so that they stand unlocked should it be made private again.
        takeKeys(shard.being(found.house.owner), data.keyValue);
        delete data.keyValue;
        for (const door of doorsOf(houseSerial)) door.set('unlocked', true);
        save(houseSerial, data);
        by.tellCliloc(501886); // This house is now public. Friends of the house may now have vendors working out of this building.
        for (const who of shard.players())
          if (inside(who, houseSerial) && isBanned(who, found.house, data))
            putOut(who, houseSerial);
      } else {
        // Not while vendors work in it; nor while vendors' rental contracts are locked down in it, nor while one of its auction safes holds an auction.
        if (
          (use<{ vendorsIn?(house: number): Being[] }>('player-vendors')?.vendorsIn?.(houseSerial)
            .length ?? 0) > 0
        )
          return by.tellCliloc(501887); // You have vendors working out of this building. It cannot be declared private until there are no vendors in place.
        if (
          (use<{ contractsIn(house: number): Thing[] }>('player-vendors')?.contractsIn(houseSerial)
            .length ?? 0) > 0
        )
          return by.tellCliloc(1062351); // You cannot currently take this action because you have vendor contracts locked down in your home.  You must remove them first.
        if (use<{ activeIn?(house: number): boolean }>('auction-safe')?.activeIn?.(houseSerial))
          return by.tellCliloc(1156453); // You cannot currently take this action because you have auction safes locked down in your home. You must remove them first.
        save(houseSerial, data);
        changeLocks(by, houseSerial);
        by.tellCliloc(501888); // This house is now private.
        for (const sign of engine.fittingsOf(houseSerial))
          if (SIGN_GRAPHICS.has(sign.graphic) && sign.graphic !== 0x0bd2)
            engine.setGraphic(sign, 0x0bd2);
        if (aos())
          for (const who of shard.players())
            if (inside(who, houseSerial) && !mayEnter(who, found.house, data))
              putOut(who, houseSerial);
      }
    }

    /** Before Age of Shadows: new locks, and new keys in the owner's pack and bank. */
    function changeLocks(by: Being, houseSerial: number): void {
      const found = houseOf(houseSerial);
      if (!found || aos()) return;
      if (found.data.public) return by.tellCliloc(501669); // Public houses are always unlocked.
      const owner = shard.being(found.house.owner) ?? by;
      takeKeys(owner, found.data.keyValue);
      const keyValue = 1 + Math.floor(Math.random() * 0xfffffffe);
      save(houseSerial, { ...found.data, keyValue });
      giveKeys(owner, houseSerial, keyValue);
      by.tellCliloc(501306); // The locks on your front door have been changed, and new master keys have been placed in your bank and your backpack.
    }

    /** Whether a house has an auction safe with something on show, an auction running, or a win unclaimed (auction-safe.ts): it is neither traded nor pulled down. */
    const auctionRunning = (houseSerial: number): boolean =>
      use<{ activeIn?(house: number): boolean }>('auction-safe')?.activeIn?.(houseSerial) ?? false;

    /** Whether a house has worn away but stands, waiting to be pulled down, for vendors rented out in it or a vendor's goods unclaimed. */
    function demolitionPending(houseSerial: number): boolean {
      const worn = wear(houseSerial);
      if (worn === undefined || worn < 1) return false;
      const vendors = use<{
        rentedIn(house: number): boolean;
        inventoriesIn(house: number): number;
      }>('player-vendors');
      return (
        (vendors?.rentedIn(houseSerial) ?? false) || (vendors?.inventoriesIn(houseSerial) ?? 0) > 0
      );
    }

    /** To another player, who agrees: the lists are cleared (co-owners, friends, bans and access), the locks changed. */
    async function transfer(sign: Thing, by: Being, houseSerial: number): Promise<void> {
      /** From Age of Shadows on, a house with its owner's own vendors in it (those not rented) is not traded. */
      const ownVendors = (): boolean =>
        aos() &&
        (use<{ vendorsIn?(house: number, which?: 'personal' | 'rented'): Being[] }>(
          'player-vendors',
        )?.vendorsIn?.(houseSerial, 'personal').length ?? 0) > 0;
      if (ownVendors()) return by.tellCliloc(1062467); // You cannot trade this house while you still have personal vendors inside.
      if (auctionRunning(houseSerial)) return by.tellCliloc(1156453); // You cannot currently take this action because you have auction safes locked down in your home. You must remove them first.
      if (demolitionPending(houseSerial)) return by.tellCliloc(1005321); // This house has been marked for demolition, and it cannot be transferred.
      by.tellCliloc(501309); // Target the person to whom you wish to give this house.
      by.pickThen(
        async (picked) => {
          const target = picked?.being;
          const found = houseOf(houseSerial);
          if (!found || !target) return;
          if (!target.isPlayer) return by.tellCliloc(501384); // Only a player can own a house!
          if (target.is(by)) return by.tellCliloc(1005330); // You cannot transfer a house to yourself, silly.
          if (endless(target)) return by.tellCliloc(1111864); // Endless Journey account players may not place, trade, receive, or own a house.
          if (ownsHouse(target)) return by.tellCliloc(501388); // You cannot transfer ownership to another house owner or co-owner!
          const nearSign = (who: Being): boolean =>
            sign.spot !== undefined && who.distanceTo(sign.spot) <= 2 && !inside(who, houseSerial);
          if (!nearSign(by) || !nearSign(target)) return by.tellCliloc(1062067); // In order to transfer the house, you and the recipient must both be outside the building and within two paces of the house sign.
          by.tellCliloc(1005326); // Please wait while the other player verifies the transfer.
          const agreed = await transferOffer(by.name, found.house.name).show(target);
          const again = houseOf(houseSerial);
          if (agreed?.pressed === true && again && ownVendors()) return by.tellCliloc(1062467);
          if (agreed?.pressed === true && again && auctionRunning(houseSerial))
            return by.tellCliloc(1156453);
          if (agreed?.pressed === true && again && demolitionPending(houseSerial))
            return by.tellCliloc(1005321);
          if (
            agreed?.pressed !== true ||
            !again ||
            // Given to another, or changed hands, while this offer stood: it is no longer theirs to give.
            again.house.owner !== found.house.owner ||
            !isOwner(by, again.house) ||
            !nearSign(by) ||
            !nearSign(target) ||
            ownsHouse(target) ||
            endless(target)
          )
            return by.tell('The transfer did not take place.');
          takeKeys(shard.being(again.house.owner), again.data.keyValue);
          engine.setHouse(houseSerial, { owner: target.serial });
          const data: HouseData = {
            ...again.data,
            bans: [],
            friends: [],
            coOwners: [],
            access: [],
            lastTraded: Date.now(),
          };
          delete data.keyValue;
          save(houseSerial, data);
          dropStrongboxes(houseSerial);
          if (!aos() && !data.public) changeLocks(target, houseSerial);
          markSign(houseSerial);
          by.tellCliloc(501338); // You have transferred ownership of the house.
          target.tellCliloc(501339); // You are now the owner of this house.
        },
        undefined,
        { ground: false },
      );
    }

    /** Why a house may not be pulled down, by its owner or by staff: what is rented out or waits in it, an auction, a guildstone. */
    function demolishProblem(houseSerial: number): { cliloc: number; text: string } | undefined {
      const vendors = use<{
        rentedIn(house: number): boolean;
        inventoriesIn(house: number): number;
      }>('player-vendors');
      const rented = vendors?.rentedIn(houseSerial) ?? false;
      const unclaimed = (vendors?.inventoriesIn(houseSerial) ?? 0) > 0;
      if (rented && unclaimed)
        return {
          cliloc: 1062679, // You cannot do that that while you still have contract vendors or unclaimed contract vendor inventory in your house.
          text: 'It has contract vendors rented out in it, and a contract vendor inventory unclaimed.',
        };
      if (rented)
        return {
          cliloc: 1062680, // You cannot do that that while you still have contract vendors in your house.
          text: 'It has contract vendors rented out in it.',
        };
      if (unclaimed)
        return {
          cliloc: 1062681, // You cannot do that that while you still have unclaimed contract vendor inventory in your house.
          text: 'It has a contract vendor inventory unclaimed.',
        };
      if (auctionRunning(houseSerial))
        return {
          cliloc: 1156453, // You cannot currently take this action because you have auction safes locked down in your home. You must remove them first.
          text: 'It has an auction safe with an auction running, or a win unclaimed.',
        };
      if (use<{ stoneIn?(house: number): boolean }>('guilds')?.stoneIn?.(houseSerial))
        return {
          cliloc: 501389, // You cannot redeed a house with a guildstone inside.
          text: 'It has a guildstone inside.',
        };
      return undefined;
    }

    /**
     * Staff pulling a house down from outside the game (the panel, the API): the same checks as its owner's
     * demolish but the hour's wait, and the same clean-up. Nothing is given back: no deed, no price. Its moving
     * crate, if it has one, is left below its sign for anyone, as a fallen house's is.
     */
    function demolishForStaff(houseSerial: number): { ok: boolean; text: string } {
      const found = houseOf(houseSerial);
      if (!found) return { ok: false, text: 'There is no such house.' };
      const problem = demolishProblem(houseSerial);
      if (problem)
        return { ok: false, text: `"${found.house.name}" cannot be demolished. ${problem.text}` };
      const crate = crateOf(houseSerial) !== undefined;
      takeKeys(shard.being(found.house.owner), found.data.keyValue);
      pullDown(houseSerial);
      return {
        ok: true,
        text: `"${found.house.name}" was demolished. What was locked down or secure in it is loose, its add-ons are deeds${crate ? ', and its moving crate is left below where its sign stood' : ''}.`,
      };
    }

    // ---- a character deleted ------------------------------------------------------------

    /**
     * A character deleted (the game's character list, or staff) leaves its houses as the game does: each passes to
     * another character of the same account, where one is left (before Age of Shadows with new locks, its keys in
     * the new owner's bank); else, where it has co-owners, it stands condemned, decaying from then with nothing to
     * refresh it, so that they may take their things away; else it is pulled down at once, as a demolished house
     * is, but with nothing given back. Whatever lists of other houses the character was on, it is on no longer.
     */
    function characterGone(serial: number): void {
      const account = engine.accountOfCharacter(serial);
      const heir =
        account === undefined
          ? undefined
          : engine
              .charactersOf(account)
              .filter((one) => one !== serial && engine.character(one) !== undefined)
              .at(-1);
      for (const house of engine.allHouses()) {
        if (isBoatMulti(house.multi)) continue;
        const found = houseOf(house.serial);
        if (!found) continue;
        const { data } = found;
        const off = (list: number[]): number[] => list.filter((one) => one !== serial);
        if (house.owner !== serial) {
          if (
            ![data.coOwners, data.friends, data.bans, data.access].some((l) => l.includes(serial))
          )
            continue;
          save(house.serial, {
            ...data,
            coOwners: off(data.coOwners),
            friends: off(data.friends),
            bans: off(data.bans),
            access: off(data.access),
          });
          dropStrongboxes(house.serial);
          continue;
        }
        if (heir !== undefined) {
          let kept: HouseData = {
            ...data,
            coOwners: off(data.coOwners),
            friends: off(data.friends),
          };
          if (!aos() && !kept.public) {
            const keyValue = 1 + Math.floor(Math.random() * 0xfffffffe);
            kept = { ...kept, keyValue };
            const online = shard.being(heir);
            if (online?.isPlayer && !online.gone) giveKeys(online, house.serial, keyValue);
            else {
              const bank = engine.bankBoxOf(heir);
              for (let i = 0; i < 2; i++) {
                const before = new Set(bank?.contents().map((thing) => thing.serial) ?? []);
                bank?.add('house key', 1);
                const key = bank?.contents().find((thing) => !before.has(thing.serial));
                key?.set('keyValue', keyValue);
                key?.set('house', house.serial);
              }
            }
          }
          save(house.serial, kept);
          engine.setHouse(house.serial, { owner: heir });
          dropStrongboxes(house.serial);
          markSign(house.serial);
          shard.log(
            `the house "${house.name}" passed to ${engine.character(heir)?.name ?? 'another character'} of its owner's account, its owner deleted`,
          );
          continue;
        }
        if (data.coOwners.some((one) => one !== serial)) {
          save(house.serial, {
            ...data,
            friends: off(data.friends),
            ownerGone: Date.now(),
          });
          markSign(house.serial);
          shard.log(`the house "${house.name}" is condemned: its owner was deleted`);
          continue;
        }
        shard.log(`the house "${house.name}" was pulled down: its owner was deleted`);
        pullDown(house.serial);
      }
    }
    on('character.deleted', (event) => {
      const serial = Number(event['serial']);
      if (Number.isInteger(serial)) characterGone(serial);
    });

    async function demolish(by: Being, houseSerial: number): Promise<void> {
      const found = houseOf(houseSerial);
      if (!found || !isOwner(by, found.house)) return;
      if (aos() && crateOf(houseSerial)) return;
      const problem = demolishProblem(houseSerial);
      if (problem) return by.tellCliloc(problem.cliloc);
      // From Mondain's Legacy on a house cannot be pulled down in the first hour after it is built.
      if (ml() && !by.isStaff && Date.now() <= found.data.builtOn + HOUR_MS)
        return by.tellCliloc(1080178); // You must wait one hour between each house demolition.
      const sure = await houseConfirm('Demolish house', SAID.demolish).show(by);
      const again = houseOf(houseSerial);
      if (sure?.pressed !== true || !again || !isOwner(by, again.house)) return;
      if (auctionRunning(houseSerial)) return by.tellCliloc(1156453);
      if (!by.isStaff) {
        const bank = engine.showBankBox(by);
        const type = typeOf(again.house.multi);
        if (aos() && again.data.price > 0) {
          payIntoBank(by, again.data.price, 'house');
          by.tellCliloc(1060397, undefined, { args: String(again.data.price) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
        } else if (type) bank.add(again.data.deed ?? type.deed, 1);
      }
      takeKeys(shard.being(again.house.owner), again.data.keyValue);
      pullDown(houseSerial);
    }

    // ---- the moving crate ------------------------------------------------------------

    const CRATE = 0x0e3d;
    /** A backpack: what the moving crate is while it is out of sight. */
    const STOWED = 0x0e75;
    const PACKING_BOX = 0x09a8;
    const PER_BOX = 20;
    const CRATE_SHOWN_MS = 5 * 60 * 1000;
    const crateOf = (houseSerial: number): Thing | undefined => {
      const serial = dataOf(houseSerial)?.crate;
      const crate = serial !== undefined ? shard.thing(serial) : undefined;
      return crate?.exists ? crate : undefined;
    };
    /** Out of sight, in a look that can be walked over: a hidden crate would still stop whoever steps below the sign. */
    const stow = (crate: Thing): void => {
      crate.setHidden(true);
      engine.setGraphic(crate, STOWED);
    };
    const bringOut = (crate: Thing): void => {
      engine.setGraphic(crate, CRATE);
      crate.setHidden(false);
    };
    /** The house a moving crate (or a packing box in one) is a house's, if it is one. */
    const crateHouse = (thing: Thing): number | undefined => {
      for (let at: Thing | undefined = thing; at; at = at.container)
        if (typeof at.data['movingCrate'] === 'number') return at.data['movingCrate'] as number;
      return undefined;
    };

    /** A house's crate, made where the banned are put, out of sight, if it has none. */
    function crateFor(houseSerial: number): Thing | undefined {
      const kept = crateOf(houseSerial);
      if (kept) return kept;
      const spot = banSpot(houseSerial);
      const data = dataOf(houseSerial);
      if (!spot || !data) return undefined;
      const crate = shard.create(CRATE, spot);
      if (!crate) return undefined;
      crate.setHue(0x8a5);
      crate.rename('Packing Crate'); // 1061690
      crate.setFixed(true);
      stow(crate);
      crate.setHolds(1_000_000);
      crate.set('movingCrate', houseSerial);
      save(houseSerial, { ...data, crate: crate.serial, crateHidesAt: undefined });
      return crate;
    }

    /** Something into the moving crate: onto a pile of the same in a box, or into a box with room, or a new box in the next free place. */
    function dropInCrate(houseSerial: number, what: Thing | { gold: number }): void {
      const crate = crateFor(houseSerial);
      if (!crate) return;
      const boxes = crate.contents().filter((one) => one.data['packingBox'] === true);
      if (!('serial' in what)) {
        let gold = what.gold;
        while (gold > 0) {
          const pile = Math.min(gold, 60000);
          const coins = shard.create('gold', banSpot(houseSerial) ?? { map: 0, x: 0, y: 0 }, pile);
          if (coins) dropInCrate(houseSerial, coins);
          gold -= pile;
        }
        return;
      }
      const thing = what;
      if (thing.stacks && thing.hue === 0 && Object.keys(thing.data).length === 0) {
        for (const box of boxes) {
          const pile = box
            .contents()
            .find(
              (one) =>
                !one.isContainer &&
                one.graphic === thing.graphic &&
                one.hue === 0 &&
                Object.keys(one.data).length === 0,
            );
          if (pile) {
            box.add(thing.graphic, thing.amount);
            thing.remove();
            return;
          }
        }
      }
      const roomy = boxes.find((box) => box.contents().length < PER_BOX);
      if (roomy) return void thing.putIn(roomy);
      const box = shard.create(PACKING_BOX, banSpot(houseSerial) ?? { map: 0, x: 0, y: 0 });
      if (!box) return;
      box.rename('Packing Crate');
      box.setFixed(true);
      box.setHolds(1_000_000);
      box.set('packingBox', true);
      box.set('movingCrate', houseSerial);
      const taken = new Set(boxes.map((one) => `${one.inside?.x},${one.inside?.y}`));
      let at: { x: number; y: number } | undefined;
      for (let row = 0; row < 3 && !at; row++)
        for (let column = 0; column < 5 && !at; column++)
          if (!taken.has(`${44 + column * 25},${65 + row * 25}`))
            at = { x: 44 + column * 25, y: 65 + row * 25 };
      box.putIn(crate, at);
      thing.putIn(box);
    }

    /** Lets something locked down or secure go, and packs it in the crate. */
    /** Lets something locked down or secure in a house go (and whatever is in it), where it is. */
    function letGo(houseSerial: number, thing: Thing): void {
      const data = dataOf(houseSerial);
      if (data) {
        const lockdowns = { ...data.lockdowns };
        const secures = { ...data.secures };
        const strongboxes = Object.fromEntries(
          Object.entries(data.strongboxes).filter(([, serial]) => serial !== thing.serial),
        );
        const free = (one: Thing): void => {
          delete lockdowns[String(one.serial)];
          delete secures[String(one.serial)];
          markLocked(one, undefined);
          one.set('secure', undefined);
          for (const inner of one.contents()) free(inner);
        };
        free(thing);
        save(houseSerial, {
          ...data,
          lockdowns,
          secures,
          strongboxes,
          ...(data.trash === thing.serial ? { trash: undefined } : {}),
        });
      }
      thing.setFixed(false);
      thing.setHidden(false);
    }

    function toCrate(houseSerial: number, thing: Thing): void {
      letGo(houseSerial, thing);
      dropInCrate(houseSerial, thing);
    }

    /** "Relocate Moving Crate": brought out at the owner's feet, inside the house, for five minutes. */
    function relocateCrate(by: Being, houseSerial: number): void {
      const crate = crateOf(houseSerial);
      const data = dataOf(houseSerial);
      if (!crate || !data) return;
      if (!inside(by, houseSerial)) return by.tellCliloc(502092); // You must be in your house to do this.
      crate.place({ map: by.map, x: by.x, y: by.y, z: by.z });
      bringOut(crate);
      save(houseSerial, { ...data, crateHidesAt: Date.now() + CRATE_SHOWN_MS });
    }

    /** The moving crate tidied away: empty boxes go, an empty crate goes, and the rest goes out of sight. */
    function tidyCrate(houseSerial: number, hide: boolean): void {
      const crate = crateOf(houseSerial);
      const data = dataOf(houseSerial);
      if (!data || data.crate === undefined) return;
      if (crate)
        for (const box of crate.contents())
          if (box.data['packingBox'] === true && box.contents().length === 0) box.remove();
      if (!crate || crate.contents().length === 0) {
        crate?.remove();
        save(houseSerial, { ...data, crate: undefined, crateHidesAt: undefined });
        return;
      }
      if (hide) {
        stow(crate);
        const spot = banSpot(houseSerial);
        if (spot) crate.place(spot);
        save(houseSerial, { ...data, crateHidesAt: undefined });
      }
    }

    // Those put away before they were given a look that can be walked over.
    for (const house of engine.allHouses()) {
      const crate = crateOf(house.serial);
      if (crate && crate.graphic === CRATE && dataOf(house.serial)?.crateHidesAt === undefined)
        stow(crate);
    }
    every(30, () => {
      for (const house of engine.allHouses()) {
        const data = dataOf(house.serial);
        if (data?.crate === undefined) continue;
        tidyCrate(house.serial, data.crateHidesAt !== undefined && data.crateHidesAt <= Date.now());
      }
    });

    // Only the owner takes from it; nobody puts anything in.
    forbid('lift', (by, thing) => {
      const house = thing.container
        ? crateHouse(thing.container)
        : typeof thing.data['movingCrate'] === 'number'
          ? (thing.data['movingCrate'] as number)
          : undefined;
      if (house === undefined || by.isStaff) return undefined;
      return owns(by, house) ? undefined : 'You may not take that.';
    });
    forbid('use', (by, thing) => {
      const house = crateHouse(thing);
      if (house === undefined || by.isStaff || owns(by, house)) return undefined;
      return 'You may not use that.';
    });
    forbid('put', (by, { into }) => {
      if (!('graphic' in into) || crateHouse(into) === undefined || by.isStaff) return undefined;
      by.tellCliloc(1061145); // You cannot place items into a house moving crate.
      return ' ';
    });
    // Once something has been taken out, an empty box or crate goes.
    onHandle((_by, thing, how, from) => {
      if (how !== 'lift' || !from) return;
      const house = crateHouse(from);
      if (house !== undefined) after(0, () => tidyCrate(house, false));
      void thing;
    });

    // ---- making a classic house customizable -------------------------------------------

    /** A classic house made customizable: the old house's price back, the foundation's paid, everything kept in the crate, and the lists carried over. */
    async function convert(by: Being, houseSerial: number): Promise<void> {
      const found = houseOf(houseSerial);
      if (!found || !aos() || !isOwner(by, found.house)) return;
      const to = CONVERTS[found.house.multi];
      const foundation = to && foundationOf(to.multi);
      if (!to || !foundation) return;
      // A foundation the world's client files do not have cannot be raised.
      if (
        !engine.footprint(to.multi, {
          map: found.house.map,
          x: found.house.x + to.dx,
          y: found.house.y + to.dy,
          z: found.house.z,
        })
      )
        return by.tellCliloc(1043287); // The house could not be created here.  Either something is blocking the house, or the house would not be on valid terrain.
      if (use<{ rentedIn(house: number): boolean }>('player-vendors')?.rentedIn(houseSerial))
        return void noticeThen(by, houseNoticeOptions(SAID.rented), () => undefined);
      // On Ter Mur only a Noble of the Gargoyle Queen may, as only a Noble may place a house there.
      if (builderProblem(by, found.house) !== undefined)
        return by.tell(
          "You can't resize a house in Ter Mur unless you have at least 10000 loyalty to the Gargoyle Queen.",
        ); // 1113714
      /* You are about to turn your house into a customizable house. You will be refunded the value of this house, and then be charged the cost of the equivalent customizable dirt lot.
       * All of your possessions in the house will be transported to a Moving Crate. Deed-based house add-ons will be converted back into deeds. Vendors and barkeeps will also be stored in the Moving Crate.
       * Your house will be leveled to its foundation, and you will be able to build new walls, windows, doors, and stairs. Are you sure you wish to continue? */
      const sure = await houseConfirm('Warning', SAID.convert).show(by);
      const again = houseOf(houseSerial);
      if (sure?.pressed !== true || !again || !isOwner(by, again.house)) return;
      const cost = foundation.cost - again.data.price;
      if (!by.isStaff) {
        if (cost > 0) {
          if (!payFromBank(by, cost)) return by.tellCliloc(1061624); // You do not have enough funds in your bank to cover the difference between your old house and your new one.
          by.tellCliloc(1060398, undefined, { args: String(cost) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        } else if (cost < 0) {
          payIntoBank(by, -cost, 'house');
          by.tellCliloc(1060397, undefined, { args: String(-cost) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
        }
      }
      const made = rebuild(by, houseSerial, to.multi, { dx: to.dx, dy: to.dy }, foundation.cost);
      if (made === undefined) return;
      engine.announce('house.converted', {
        ...engine.describe(by),
        from: houseSerial,
        house: made,
        multi: to.multi,
      });
      /* You have successfully replaced your original house with a new house. The value of the replaced house has been deposited into your bank box.
       * All of the items in your original house have been relocated to a Moving Crate in the new house. Any deed-based house add-ons have been converted back into deeds. */
      noticeThen(by, houseNoticeOptions(SAID.converted), () => undefined);
    }

    // ---- replacing a keep or castle -----------------------------------------------------

    /**
     * From Endless Journey (Publish 101, "as options house conversion"): the
     * owner of a keep or castle, classic or of the contest, swaps it from its
     * sign for another of its kind, the classic one or a contest design the
     * world has, at that house's price less what this one cost (uo.com: "the
     * initial cost of that will be deducted from your cost"), or its
     * difference given back. Everything goes as when a house is made
     * customizable: what is kept to the moving crate, add-ons as deeds, the
     * lists and age carried over. Not while vendors are rented out in it
     * (1062395), nor with the add-ons that hold things, a steward or a
     * commission vendor in it (1158659; uo.com: "aquariums, raised garden
     * beds, house-only items ... stewards, contract vendors"), nor where the
     * new design would cover another house or something fixed in place
     * beyond the old one's walls ("no blocking objects within courtyards").
     */
    async function replace(by: Being, houseSerial: number): Promise<void> {
      const found = houseOf(houseSerial);
      if (!found || !engine.era.atLeast('ej') || !isOwner(by, found.house)) return;
      const kind = keepOrCastle(found.house.multi);
      if (!kind) return;
      const notice = (said: string): void =>
        void noticeThen(by, houseNoticeOptions(said), () => undefined);
      if (use<{ rentedIn(house: number): boolean }>('player-vendors')?.rentedIn(houseSerial))
        return notice(SAID.rented);
      if (holdsSpecial(houseSerial)) return notice(SAID.special);
      const sure = await houseConfirm('Warning', SAID.replace).show(by);
      const again = houseOf(houseSerial);
      if (sure?.pressed !== true || !again || !isOwner(by, again.house)) return;
      const classic = HOUSE_TYPES.find((type) => keepOrCastle(type.multi) === kind);
      const choices = [
        ...(classic ? [classic] : []),
        ...CONTEST_HOUSES.filter(
          (one) => one.kind === kind && contestHouses()?.available(one.multi),
        ).map(asContest),
      ].filter((type) => type.multi !== again.house.multi);
      chooseHouse(
        by,
        { title: 'Secure House Replacement', list: choices, foot: 'Close', kind: REPLACE_WINDOW },
        (type) => swap(by, houseSerial, type, notice),
      );
    }

    /** A keep or castle replaced by another of its kind, chosen in Secure House Replacement. */
    function swap(
      by: Being,
      houseSerial: number,
      type: HouseType,
      notice: (said: string) => void,
    ): void {
      const now = houseOf(houseSerial);
      if (!now || !isOwner(by, now.house)) return;
      if (use<{ rentedIn(house: number): boolean }>('player-vendors')?.rentedIn(houseSerial))
        return notice(SAID.rented);
      if (holdsSpecial(houseSerial)) return notice(SAID.special);
      if (!by.isStaff && replaceProblem(houseSerial, type.multi)) return by.tellCliloc(1043287); // The house could not be created here.  Either something is blocking the house, or the house would not be on valid terrain.
      const cost = type.cost - now.data.price;
      if (!by.isStaff) {
        if (cost > 0) {
          if (!payFromBank(by, cost)) return by.tellCliloc(1061624); // You do not have enough funds in your bank to cover the difference between your old house and your new one.
          by.tellCliloc(1060398, undefined, { args: String(cost) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        } else if (cost < 0) {
          payIntoBank(by, -cost, 'house');
          by.tellCliloc(1060397, undefined, { args: String(-cost) }); // ~1_AMOUNT~ gold has been deposited into your bank box.
        }
      }
      const made = rebuild(by, houseSerial, type.multi, { dx: 0, dy: 0 }, type.cost);
      if (made === undefined) return;
      engine.announce('house.replaced', {
        ...engine.describe(by),
        from: houseSerial,
        house: made,
        multi: type.multi,
        cost,
      });
      notice(SAID.replaced);
    }

    /** What keeps a house from being swapped: an add-on that holds things (an aquarium, a raised garden bed, a garden shed), a steward or a commission vendor. */
    function holdsSpecial(houseSerial: number): boolean {
      const addons = use<{ ofHouse(house: number): Thing[][] }>('addons');
      if (
        (addons?.ofHouse(houseSerial) ?? []).some((pieces) =>
          pieces.some((one) => one.isContainer || bedHeight(one.graphic) !== undefined),
        )
      )
        return true;
      const counted = (system: string): number =>
        use<{ storageIn?(house: number): number }>(system)?.storageIn?.(houseSerial) ?? 0;
      return counted('cleanup-britannia') > 0 || counted('player-vendors') > 0;
    }

    /** Whether another design would stand where this house does: nothing of another house nor fixed in place under it beyond the old walls, and ground to stand on. */
    function replaceProblem(houseSerial: number, multi: number): boolean {
      const house = houseRecord(houseSerial);
      const plan = house && engine.footprint(multi, house);
      if (!house || !plan) return true;
      const fittings = new Set(engine.fittingsOf(houseSerial).map((one) => one.serial));
      for (const tile of plan.tiles) {
        const at = { map: house.map, x: tile.x, y: tile.y };
        const under = engine.houseAt(at);
        if (under && under.serial !== houseSerial) return true;
        if (under) continue;
        const ground = engine.standableZ(at);
        if (ground === undefined || Math.abs(ground - house.z) > MAX_SLOPE) return true;
        if (
          shard
            .thingsAt({ ...at, z: ground })
            .some((thing) => !thing.movable && !fittings.has(thing.serial))
        )
          return true;
      }
      return false;
    }

    /**
     * A house raised anew in place of another (made customizable, or a keep or
     * castle replaced): what was kept in it, and its add-ons as deeds, packed
     * in the new house's moving crate, the trash barrel gone; its lists, age,
     * visits and crate carried over; who and what stood loose in it put out of
     * doors; its vendors moved into the new one. Its serial, or nothing.
     */
    function rebuild(
      by: Being,
      houseSerial: number,
      multi: number,
      offset: { dx: number; dy: number },
      price: number,
    ): number | undefined {
      const to = { multi, ...offset };
      // MoveAllToCrate: what is kept in the house, and the add-ons as deeds; the trash barrel goes.
      const again = houseOf(houseSerial);
      if (!again) return undefined;
      const old = again.house;
      const kept = [...Object.keys(again.data.lockdowns), ...Object.keys(again.data.secures)]
        .map((serial) => shard.thing(Number(serial)))
        .filter((thing): thing is Thing => thing?.exists === true && thing.spot !== undefined);
      const rentals =
        use<{ contractsIn(house: number): Thing[] }>('player-vendors')?.contractsIn(houseSerial) ??
        [];
      shard.thing(again.data.trash ?? 0)?.remove();
      const addons = use<{
        ofHouse(house: number): Thing[][];
        takeOff(
          piece: Thing,
          settle?: boolean,
        ):
          | {
              deed: string;
              by: number;
              hue: number;
              deedData?: Record<string, unknown>;
              answers?: string;
            }
          | undefined;
      }>('addons');
      const deeds: Thing[] = [];
      // What an add-on held (an elven chest's things) goes to the crate with the rest.
      const held: Thing[] = [];
      for (const pieces of addons?.ofHouse(houseSerial) ?? []) {
        const first = pieces[0];
        for (const piece of pieces) held.push(...piece.contents());
        const taken = first && addons?.takeOff(first, true);
        const deed = taken
          ? shard.create(taken.deed, banSpot(houseSerial) ?? { map: old.map, x: old.x, y: old.y })
          : undefined;
        if (!deed) continue;
        if (taken?.hue) deed.setHue(taken.hue);
        for (const [key, value] of Object.entries(taken?.deedData ?? {})) deed.set(key, value);
        // The system that placed it is told which deed was left (a statue kept by its deed).
        if (taken?.answers)
          use<{ deedLeft?(deed: Thing, by: number): void }>(taken.answers)?.deedLeft?.(
            deed,
            taken.by,
          );
        deeds.push(deed);
      }
      // What is locked down inside a locked-down container is let go with it.
      const free = (thing: Thing): void => {
        thing.setFixed(false);
        markLocked(thing, undefined);
        thing.set('secure', undefined);
        for (const inner of thing.contents())
          if (inner.data['lockedDown'] !== undefined) free(inner);
      };
      for (const thing of [...kept, ...rentals]) {
        free(thing);
        thing.place(banSpot(houseSerial) ?? { map: old.map, x: old.x, y: old.y });
      }
      const loose = engine
        .beingsNear({ map: old.map, x: old.x, y: old.y }, 24)
        .filter((who) => engine.houseAt(who)?.serial === houseSerial);
      const vendors = new Set(
        (
          use<{ standingIn(house: number): Being[] }>('player-vendors')?.standingIn(houseSerial) ??
          []
        ).map((one) => one.serial),
      );
      const oldData = again.data;
      store.delete(`house:${houseSerial}`);
      engine.razeHouse(houseSerial);
      const centre = { map: old.map, x: old.x + to.dx, y: old.y + to.dy, z: old.z };
      const contest = contestHouseOf(to.multi) !== undefined;
      const made = engine.raiseHouse(
        shard.being(old.owner) ?? by,
        to.multi,
        centre,
        old.name,
        contest ? { bare: true } : undefined,
      );
      if (!made) return undefined;
      const data: HouseData = {
        ...fresh(price),
        coOwners: oldData.coOwners,
        friends: oldData.friends,
        bans: oldData.bans,
        access: oldData.access,
        public: oldData.public,
        builtOn: oldData.builtOn,
        ...(oldData.lastTraded !== undefined ? { lastTraded: oldData.lastTraded } : {}),
        visits: oldData.visits,
        ...(oldData.crate !== undefined ? { crate: oldData.crate } : {}),
      };
      save(made.serial, data);
      const keptCrate = data.crate !== undefined ? shard.thing(data.crate) : undefined;
      if (keptCrate?.exists) keptCrate.set('movingCrate', made.serial);
      for (const box of keptCrate?.contents() ?? []) box.set('movingCrate', made.serial);
      // A foundation's bare plot (house-design.ts); a contest house's doors, teleporters and sign (contest-houses.ts).
      if (foundationOf(to.multi))
        use<{ founded(house: number, by: Being): void }>('house-design')?.founded(made.serial, by);
      if (contest) contestHouses()?.founded(made.serial);
      for (const thing of [...kept, ...rentals, ...deeds, ...held])
        if (thing.exists) dropInCrate(made.serial, thing);
      use<{ rehouse(from: number, to: number): void }>('player-vendors')?.rehouse(
        houseSerial,
        made.serial,
      );
      const spot = banSpot(made.serial);
      // What lay loose in the old house is put out of doors.
      const plot = engine.footprint(to.multi, centre);
      for (const tile of plot?.tiles ?? [])
        for (const thing of shard.thingsAt({ map: centre.map, x: tile.x, y: tile.y }))
          if (thing.movable && !thing.hidden && spot) thing.place(spot);
      for (const who of loose) {
        if (vendors.has(who.serial)) {
          if (engine.houseAt(who)?.serial !== made.serial) engine.teleport(who, spot ?? centre);
          else engine.teleport(who, { map: who.map, x: who.x, y: who.y, z: centre.z + 7 });
        } else if (spot) engine.teleport(who, spot);
      }
      return made.serial;
    }

    // ---- lockdowns and secures ------------------------------------------------

    /** What a house holds: lockdowns, secures, and from Age of Shadows on its storage. */
    function storageOf(
      _house: number,
      data: HouseData,
    ): { lockdowns: number; secures: number; storage: number; secured: number; crate: number } {
      const itemsIn = (thing: Thing | undefined): number =>
        (thing?.contents() ?? []).reduce((sum, one) => sum + 1 + itemsIn(one), 0);
      let lockdowns = 0;
      let storage = 0;
      for (const serial of Object.keys(data.lockdowns)) {
        const thing = shard.thing(Number(serial));
        if (!thing?.exists) continue;
        lockdowns += 1;
        storage += 1;
      }
      // What the secure containers take, they and what is in them; one that is gone takes nothing. Before Age of Shadows
      // a secure container takes 125 lockdowns and one of the house's secures, but a co-owner's strongbox one lockdown and no secure.
      let secured = 0;
      let secures = 0;
      const boxes = new Set(Object.values(data.strongboxes));
      for (const serial of Object.keys(data.secures)) {
        const thing = shard.thing(Number(serial));
        if (!thing?.exists) continue;
        secured += 1 + itemsIn(thing);
        const strongbox = boxes.has(Number(serial));
        lockdowns += aos() || strongbox ? 1 : 125;
        if (!strongbox) secures += 1;
      }
      storage += secured;
      // What commission vendors hold counts against storage.
      const commission =
        use<{ storageIn?(house: number): number }>('player-vendors')?.storageIn?.(_house) ?? 0;
      storage += commission;
      lockdowns += commission;
      // A Clean Up Britannia steward takes 125 of the storage (game/features/cleanup-britannia/index.ts).
      storage +=
        use<{ storageIn?(house: number): number }>('cleanup-britannia')?.storageIn?.(_house) ?? 0;
      // What the moving crate holds counts against storage too: everything in it, but not its packing boxes.
      const packed = crateOf(_house);
      const crate = packed
        ? itemsIn(packed) -
          packed.contents().filter((one) => one.data['packingBox'] === true).length
        : 0;
      storage += crate;
      return { lockdowns, secures, storage, secured, crate };
    }

    const thingHouse = (thing: Thing): number | undefined => {
      const at =
        thing.spot && thing.map !== undefined ? { map: thing.map, ...thing.spot } : undefined;
      if (at) return houseAtSpot(at);
      for (let inside = thing.container; inside; inside = inside.container)
        if (inside.spot && inside.map !== undefined)
          return houseAtSpot({ map: inside.map, ...inside.spot });
      return undefined;
    };

    /**
     * Marks a thing locked down by someone, or no longer: the one place it is
     * written. A system that shows something of a thing's being locked down is
     * told (the Clean Up beehive's bees, game/features/cleanup-britannia/index.ts).
     */
    function markLocked(thing: Thing, by: number | undefined): void {
      const was = thing.data['lockedDown'] !== undefined;
      thing.set('lockedDown', by);
      if (was !== (by !== undefined))
        for (const name of LOCK_WATCHERS)
          use<{ lockChanged?(thing: Thing, locked: boolean): void }>(name)?.lockChanged?.(
            thing,
            by !== undefined,
          );
    }

    /** Whether a thing is a piece of an add-on (addons.ts), which stays fixed in place whatever is done with it. */
    const isAddonPiece = (thing: Thing): boolean => thing.data['addon'] !== undefined;
    /** How many things a container holds, however deep. */
    const itemsWithin = (thing: Thing): number =>
      thing.contents().reduce((sum, one) => sum + 1 + itemsWithin(one), 0);

    function lockDown(by: Being, houseSerial: number): void {
      by.tellCliloc(502097); // Lock what down?
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          const found = houseOf(houseSerial);
          if (!thing || !found || !isFriend(by, found.house, found.data)) return;
          if (endless(by)) return by.tellCliloc(1111865); // Endless Journey account players do not have access to that level of house security.
          if (thing.holder || thingHouse(thing) !== houseSerial) return by.tellCliloc(1005525); // That is not in your house.
          if (
            found.data.lockdowns[String(thing.serial)] !== undefined ||
            found.data.secures[String(thing.serial)]
          )
            return by.tellCliloc(1005526); // That is already locked down.
          if (!thing.movable) return by.tellCliloc(1005377); // You cannot lock that down
          for (let up = thing.container; up; up = up.container) {
            if (found.data.secures[String(up.serial)]) return by.tellCliloc(501737); // You need not lock down items in a secure container.
            if (found.data.lockdowns[String(up.serial)] === undefined) return by.tellCliloc(501736); // You must lockdown the container first!
          }
          const type = typeOf(found.house.multi);
          const counts = storageOf(houseSerial, found.data);
          // A container counts with all it holds, however deep: each is locked down with it.
          const adding = 1 + itemsWithin(thing);
          const over = aos()
            ? counts.lockdowns + adding > lockdownsMost(type) ||
              counts.storage + adding > storageMost(type)
            : counts.lockdowns + adding > (type?.lockdowns ?? 0);
          if (over && !by.isStaff) return by.tellCliloc(1005379); // That would exceed the maximum lock down limit for this house
          const lockdowns = { ...found.data.lockdowns };
          const lock = (one: Thing): void => {
            lockdowns[String(one.serial)] = by.serial;
            one.setFixed(true);
            markLocked(one, by.serial);
            for (const inner of one.contents()) lock(inner);
          };
          lock(thing);
          save(houseSerial, { ...found.data, lockdowns });
          thing.say('(locked down)', 0x3b2);
          by.tellCliloc(501721); // Locked down!
        },
        undefined,
        { ground: false },
      );
    }

    function release(by: Being, houseSerial: number): void {
      by.tellCliloc(502100); // Choose the item you wish to release
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          const found = houseOf(houseSerial);
          if (!thing || !found) return;
          const key = String(thing.serial);
          const secured = found.data.secures[key];
          const locker = found.data.lockdowns[key];
          // A strongbox stays where it was placed, its co-owner's, until they are a co-owner no longer.
          if (Object.values(found.data.strongboxes).includes(thing.serial)) return;
          if (secured) {
            if (secured.by !== by.serial && !isOwner(by, found.house))
              return by.tellCliloc(1010418); // You did not lock this down, and you are not able to release this.
            const secures = { ...found.data.secures };
            delete secures[key];
            save(houseSerial, { ...found.data, secures });
            if (!isAddonPiece(thing)) thing.setFixed(false);
            thing.set('secure', undefined);
            return by.tellCliloc(501656); // (no longer secure)
          }
          if (locker === undefined) return by.tellCliloc(501722); // That isn't locked down...
          if (locker !== by.serial && !sameAccount(locker, by.serial) && !isOwner(by, found.house))
            return by.tellCliloc(1010418);
          if (thing.container && found.data.lockdowns[String(thing.container.serial)] !== undefined)
            return by.tellCliloc(1080387); // You cannot release an item inside a locked down container.
          const lockdowns = { ...found.data.lockdowns };
          const free = (one: Thing): void => {
            delete lockdowns[String(one.serial)];
            one.setFixed(false);
            markLocked(one, undefined);
            for (const inner of one.contents()) free(inner);
          };
          free(thing);
          save(houseSerial, { ...found.data, lockdowns });
          thing.say('(no longer locked down)', 0x3b2);
        },
        undefined,
        { ground: false },
      );
    }

    function secure(by: Being, houseSerial: number): void {
      by.tellCliloc(502103); // Choose the item you wish to secure
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          const found = houseOf(houseSerial);
          if (!thing || !found || !isCoOwner(by, found.house, found.data)) return;
          if (endless(by)) return by.tellCliloc(1111865); // Endless Journey account players do not have access to that level of house security.
          if (!thing.isContainer) return lockDown(by, houseSerial);
          if (!thing.spot || thingHouse(thing) !== houseSerial) return by.tellCliloc(1010423); // You cannot secure this, place it on the ground first.
          if (
            found.data.lockdowns[String(thing.serial)] !== undefined ||
            found.data.secures[String(thing.serial)]
          )
            return by.tellCliloc(1010550); // This is already locked down and cannot be secured.
          // What is fixed in place is not theirs to secure (the moving crate, the trash barrel, a thing on show), but for an add-on that holds things.
          if (!thing.movable && !isAddonPiece(thing)) return by.tellCliloc(1010424); // You cannot secure this.
          const type = typeOf(found.house.multi);
          const counts = storageOf(houseSerial, found.data);
          if (!by.isStaff) {
            if (!aos() && counts.secures >= (type?.secures ?? 0))
              return by.tellCliloc(1008142, undefined, { args: String(type?.secures ?? 0) }); // The maximum number of secure items has been reached :
            if (!aos() && counts.lockdowns + 125 >= (type?.lockdowns ?? 0))
              return by.tellCliloc(1005379);
            if (aos() && counts.lockdowns + 1 > lockdownsMost(type)) return by.tellCliloc(1005379);
            if (aos() && counts.storage + 1 + itemsWithin(thing) > storageMost(type))
              return by.tellCliloc(1061839); // This action would exceed the secure storage limit of the house.
          }
          save(houseSerial, {
            ...found.data,
            secures: {
              ...found.data.secures,
              [String(thing.serial)]: { by: by.serial, level: 'owner' },
            },
          });
          thing.setFixed(true);
          thing.set('secure', 'owner');
          thing.say('(locked down & secure)', 0x3b2);
          setLevel(by, houseSerial, thing);
        },
        undefined,
        { ground: false },
      );
    }

    function setLevel(by: Being, houseSerial: number, thing: Thing): void {
      // "Guild Members" is offered to an owner ranked above ronin in a guild, from Samurai Empire on, as the game's Set Access window has it.
      const here = houseOf(houseSerial);
      const guilds = use<GuildRanks>('guilds');
      const guildOffered =
        engine.era.atLeast('se') &&
        here !== undefined &&
        isOwner(by, here.house) &&
        (guilds?.rankOf?.(by.serial) ?? 0) >= 1;
      const kept = here?.data.secures[String(thing.serial)];
      if (!here || !kept) return;
      houseAccessSheet({
        levels: LEVELS.filter(
          (level) =>
            (level !== 'guild' || guildOffered) &&
            (level !== 'alliance' || (guildOffered && engine.era.atLeast('ej'))),
        ),
        now: kept.level,
        owner: shard.nameOf(here.house.owner) ?? '',
        kind: SECURE_ACCESS_WINDOW,
      }).showThen(by, (answer) => {
        const found = houseOf(houseSerial);
        const level = answer?.pressed;
        const now = found?.data.secures[String(thing.serial)];
        if (!found || !now) return;
        if (!level || level === now.level) return by.tellCliloc(1061281); // Access level unchanged.
        save(houseSerial, {
          ...found.data,
          secures: { ...found.data.secures, [String(thing.serial)]: { ...now, level } },
        });
        thing.set('secure', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    /** From Age of Shadows on, a player who has attacked another player in the last thirty seconds, not of their guild nor of one at war with it. */
    function combatRestricted(by: Being, houseSerial: number): boolean {
      const found = houseOf(houseSerial);
      if (!found || !aos() || !by.isPlayer || by.isStaff || shard.being(found.house.owner)?.isStaff)
        return false;
      const guilds = use<GuildRanks>('guilds');
      for (const [serial, quarrel] of by.quarrels.aggressed) {
        if (!quarrel.player || engine.now() - quarrel.at >= COMBAT_HEAT_SECONDS) continue;
        const defender = shard.being(serial);
        if (!defender || defender.dead) continue;
        const [ours, theirs] = [guilds?.guildOf?.(by), guilds?.guildOf?.(defender)];
        if (
          !ours ||
          !theirs ||
          (ours.id !== theirs.id && guilds?.relation?.(by, defender) !== 'enemy')
        )
          return true;
      }
      return false;
    }

    /** Whether someone may use what is secured in a house at an access level (houses' secureAccess). */
    function secureAccess(by: Being, houseSerial: number, level: SecureLevel): boolean {
      const found = houseOf(houseSerial);
      if (!found) return false;
      if (by.isStaff) return true;
      if (combatRestricted(by, houseSerial)) return false;
      switch (level) {
        case 'anyone':
          return true;
        case 'friend':
          return isFriend(by, found.house, found.data);
        case 'co-owner':
          return isCoOwner(by, found.house, found.data);
        case 'guild':
          return (
            use<GuildRanks>('guilds')?.sameGuild?.(by.serial, found.house.owner) === true ||
            isOwner(by, found.house)
          );
        case 'alliance':
          return (
            use<GuildRanks>('guilds')?.sameAlliance?.(by.serial, found.house.owner) === true ||
            use<GuildRanks>('guilds')?.sameGuild?.(by.serial, found.house.owner) === true ||
            isOwner(by, found.house)
          );
        default:
          return isOwner(by, found.house);
      }
    }

    /** Whether someone may use a secure container, or a locked-down one, or what is in one. */
    function containerProblem(thing: Thing, by: Being): number | undefined {
      if (by.isStaff) return undefined;
      for (let at: Thing | undefined = thing; at; at = at.container) {
        const houseSerial = at.spot ? thingHouse(at) : undefined;
        const found = houseOf(houseSerial);
        if (!found) continue;
        const kept = found.data.secures[String(at.serial)];
        // An Endless Journey account "may not access containers, safe logout or stacks of items within a public house" (1158290): a wall safe is no container of the house's.
        if (
          (at.isContainer || at.stackable) &&
          (kept || found.data.lockdowns[String(at.serial)] !== undefined) &&
          endless(by)
        )
          return 1158290;
        if (kept) {
          // A strongbox opens to the co-owner whose it is and to nobody else, the house's owner included.
          if (Object.values(found.data.strongboxes).includes(at.serial))
            return kept.by === by.serial && isCoOwner(by, found.house, found.data)
              ? undefined
              : 501647; // That is secure.
          // Whoever secured it may always use it; anyone else as its level allows.
          const ok = kept.by === by.serial || secureAccess(by, found.house.serial, kept.level);
          return ok ? undefined : 501647; // That is secure.
        }
        // Before Age of Shadows a locked-down container opens only to co-owners.
        if (
          !aos() &&
          at.isContainer &&
          found.data.lockdowns[String(at.serial)] !== undefined &&
          !isCoOwner(by, found.house, found.data)
        )
          return 501647;
      }
      return undefined;
    }

    forbid('use', (by, thing) => {
      const problem = containerProblem(thing, by);
      if (problem !== undefined) by.tellCliloc(problem);
      return problem !== undefined ? ' ' : undefined;
    });
    forbid('lift', (by, thing) => {
      const problem = thing.container ? containerProblem(thing.container, by) : undefined;
      return problem !== undefined ? 'That is secure.' : undefined;
    });
    // Nor put on a pile locked down in a house: no logs, ingots or other stackable things on one (Publish 99).
    forbid('put', (by, { into }) => {
      if (!('graphic' in into) || by.isStaff || !endless(by)) return undefined;
      const problem = containerProblem(into, by);
      if (problem === undefined) return undefined;
      by.tellCliloc(problem);
      return ' ';
    });

    // What goes into a locked-down container is locked down with it: put there by a friend of the house, within the house's limits.
    forbid('put', (by, { thing, into }) => {
      if (!('graphic' in into) || by.isStaff) return undefined;
      const box = into.isContainer ? into : into.container;
      if (!box) return undefined;
      const found = houseOf(thingHouse(box));
      if (!found || found.data.lockdowns[String(box.serial)] === undefined) return undefined;
      if (found.data.lockdowns[String(thing.serial)] !== undefined) return undefined;
      if (!isFriend(by, found.house, found.data)) return ' ';
      const contract = (one: Thing): boolean =>
        one.kind === 'vendor rental contract' || one.contents().some(contract);
      if (contract(thing)) {
        by.tellCliloc(1062492); // You cannot place a rental contract in a locked down container.
        return ' ';
      }
      // A pile put onto a pile of its kind is one thing still.
      if (!into.isContainer) return undefined;
      const type = typeOf(found.house.multi);
      const counts = storageOf(found.house.serial, found.data);
      const adding = 1 + itemsWithin(thing);
      const over = aos()
        ? counts.lockdowns + adding > lockdownsMost(type) ||
          counts.storage + adding > storageMost(type)
        : counts.lockdowns + adding > (type?.lockdowns ?? 0);
      if (!over) return undefined;
      by.tellCliloc(1005379); // That would exceed the maximum lock down limit for this house
      return ' ';
    });
    onStore((by, thing, container) => {
      const found = houseOf(thingHouse(container));
      if (!found || found.data.lockdowns[String(container.serial)] === undefined) return;
      if (found.data.lockdowns[String(thing.serial)] !== undefined) return;
      const lockdowns = { ...found.data.lockdowns };
      const lock = (one: Thing): void => {
        lockdowns[String(one.serial)] = by.serial;
        one.setFixed(true);
        markLocked(one, by.serial);
        for (const inner of one.contents()) lock(inner);
      };
      lock(thing);
      save(found.house.serial, { ...found.data, lockdowns });
    });

    // From Age of Shadows on, nothing goes into a secure container that would take the house past its storage.
    forbid('put', (by, { thing, into }) => {
      if (!aos() || !('graphic' in into) || by.isStaff) return undefined;
      for (let at: Thing | undefined = into; at; at = at.container) {
        if (!at.spot) continue;
        const found = houseOf(thingHouse(at));
        if (!found || !found.data.secures[String(at.serial)]) return undefined;
        // Moved about within the same secure container, it takes no more room.
        for (let up = thing.container; up; up = up.container)
          if (up.serial === at.serial) return undefined;
        const left =
          storageMost(typeOf(found.house.multi)) -
          storageOf(found.house.serial, found.data).storage;
        // A pile put onto a pile of its kind is one thing still.
        const more = into.isContainer ? 1 + itemsWithin(thing) : 0;
        if (more <= left) return undefined;
        by.tellCliloc(1061839); // This action would exceed the secure storage limit of the house.
        return ' ';
      }
      return undefined;
    });

    // ---- coming in ------------------------------------------------------------

    forbid('step', (who, to) => {
      const houseSerial = houseAtSpot(to);
      if (houseSerial === undefined || inside(who, houseSerial)) return undefined;
      const found = houseOf(houseSerial);
      if (!found || mayEnter(who, found.house, found.data)) {
        // A public house counts whoever comes in, its owner aside.
        if (found && found.data.public && who.isPlayer && !isOwner(who, found.house))
          save(houseSerial, { ...found.data, visits: found.data.visits + 1 });
        return undefined;
      }
      // An Endless Journey account is told why (Publish 99).
      if (who.isPlayer && !found.data.public && endless(who)) {
        who.tellCliloc(1158410); // Endless Journey account players may not have access to private houses.
        return ' ';
      }
      // From Samurai Empire on they are kept out without a word.
      if (!engine.era.atLeast('se')) who.tellCliloc(501284); // You may not enter.
      return ' ';
    });
    // From Age of Shadows on, one who has lately attacked another player finds no shelter in a house, their own included.
    forbid('step', (who, to) => {
      const houseSerial = houseAtSpot(to);
      if (houseSerial === undefined || inside(who, houseSerial)) return undefined;
      if (!who.isPlayer || !combatRestricted(who, houseSerial)) return undefined;
      who.tellCliloc(1061637); // You are not allowed to access this.
      return ' ';
    });

    // From Age of Shadows on a private house keeps creatures out too: a pet whose master it would not let in, and whatever is nobody's.
    forbid('creatureStep', (who, to) => {
      if (!aos()) return undefined;
      const houseSerial = houseAtSpot(to);
      if (houseSerial === undefined || inside(who, houseSerial)) return undefined;
      const found = houseOf(houseSerial);
      if (!found || found.data.public) return undefined;
      return mayEnter(who, found.house, found.data) ? undefined : true;
    });

    /**
     * One who comes into the game inside a house that would no longer let
     * them in (banned since, off its access list, or the house gone private)
     * is put outside, below its sign, as at its edge. A spell or a gate
     * already sets its traveller down there (game/magic/magic.ts).
     */
    onLogin((player) => {
      if (player.isStaff) return;
      const here = houseAtSpot(player);
      const found = houseOf(here);
      const spot = here !== undefined ? banSpot(here) : undefined;
      if (!found || !spot || houseAtSpot(spot) === here) return;
      if (mayEnter(player, found.house, found.data)) return;
      engine.teleport(player, spot);
      if (!found.data.public && aos() && endless(player))
        player.tellCliloc(1158410); // Endless Journey account players may not have access to private houses.
      else if (!engine.era.atLeast('se')) player.tellCliloc(501284); // You may not enter.
    });

    // ---- speech inside ----------------------------------------------------------

    const SAYINGS: readonly [RegExp, number, (by: Being, house: number) => void][] = [
      [/i wish to lock this down/i, 0x23, lockDown],
      [/i wish to release this/i, 0x24, release],
      [/i wish to secure this/i, 0x25, secure],
      [/i wish to unsecure this/i, 0x26, release],
      [/i wish to place a strongbox/i, 0x27, (by, house) => placeBox(by, house, 'strongbox')],
      [/i wish to place a trash barrel/i, 0x28, (by, house) => placeBox(by, house, 'trash')],
      [/remove thyself/i, 0x33, (by, house) => eject(by, house, false)],
      [/i ban thee/i, 0x34, (by, house) => eject(by, house, true)],
    ];

    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const houseSerial = houseAtSpot(speaker);
      const found = houseOf(houseSerial);
      if (!found || houseSerial === undefined || !isFriend(speaker, found.house, found.data))
        return;
      for (const [pattern, keyword, act] of SAYINGS)
        if (keywords.includes(keyword) || pattern.test(text)) return act(speaker, houseSerial);
    });

    function placeBox(by: Being, houseSerial: number, which: 'strongbox' | 'trash'): void {
      const found = houseOf(houseSerial);
      if (!found) return;
      if (!isCoOwner(by, found.house, found.data)) return by.tellCliloc(1010587); // You are not a co-owner of this house.
      const nearDoor = engine
        .fittingsOf(houseSerial)
        .some(
          (thing) =>
            thing.spot && by.distanceTo(thing.spot) <= 1 && !SIGN_GRAPHICS.has(thing.graphic),
        );
      if (which === 'strongbox') {
        if (isOwner(by, found.house) && !by.isStaff) return by.tellCliloc(502109); // Owners do not get a strongbox of their own.
        if (
          found.data.strongboxes[String(by.serial)] &&
          shard.thing(found.data.strongboxes[String(by.serial)]!)?.exists
        )
          return by.tellCliloc(502112); // You already have a strongbox
        if (nearDoor) return by.tellCliloc(502113); // You cannot place a strongbox near a door or near steps.
        // It takes a lockdown of the house's.
        const type = typeOf(found.house.multi);
        const counts = storageOf(houseSerial, found.data);
        if (
          !by.isStaff &&
          counts.lockdowns + 1 > (aos() ? lockdownsMost(type) : (type?.lockdowns ?? 0))
        )
          return by.tellCliloc(1005379); // That would exceed the maximum lock down limit for this house
        const box = shard.create(STRONGBOX, { map: by.map, x: by.x, y: by.y, z: by.z });
        if (!box) return;
        // Made on the ground, then put on the floor they stand on.
        box.place({ map: by.map, x: by.x, y: by.y, z: by.z });
        box.setFixed(true);
        box.rename(`a strongbox (${by.name})`);
        save(houseSerial, {
          ...found.data,
          strongboxes: { ...found.data.strongboxes, [String(by.serial)]: box.serial },
          secures: {
            ...found.data.secures,
            [String(box.serial)]: { by: by.serial, level: 'owner' },
          },
        });
        return by.tellCliloc(502111); // You place a strongbox.
      }
      if (found.data.trash && shard.thing(found.data.trash)?.exists) return by.tellCliloc(502117); // You already have a trash barrel!
      if (nearDoor) return by.tellCliloc(502120); // You cannot place a trash barrel near a door or near steps.
      const barrel = shard.create(TRASH_BARREL, { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!barrel) return;
      barrel.place({ map: by.map, x: by.x, y: by.y, z: by.z });
      barrel.setFixed(true);
      barrel.rename('a trash barrel');
      barrel.set('trash', true);
      save(houseSerial, { ...found.data, trash: barrel.serial });
      by.tellCliloc(502121); // You have a new trash barrel. Three minutes after you put something in the barrel, the trash will be emptied.  Be forewarned, this is permanent!
    }

    // A trash barrel empties three minutes after something goes in.
    const emptying = new Set<number>();
    every(5, () => {
      for (const house of engine.allHouses()) {
        const barrel = shard.thing(dataOf(house.serial)?.trash ?? 0);
        if (!barrel?.exists || barrel.contents().length === 0 || emptying.has(barrel.serial))
          continue;
        emptying.add(barrel.serial);
        after(180, () => {
          emptying.delete(barrel.serial);
          // From High Seas, what is thrown away counts for Clean Up Britannia (game/features/cleanup-britannia/index.ts), which empties it.
          const cleanup = use<{ empty(barrel: Thing): void }>('cleanup-britannia');
          if (cleanup) cleanup.empty(barrel);
          else for (const thing of barrel.contents()) thing.remove();
        });
      }
    });

    // ---- staff ----------------------------------------------------------------

    function build(
      by: Being,
      multi: number,
      name: string,
    ): { ok: boolean; text: string } | undefined {
      const asked = engine.footprint(multi, by);
      if (!asked)
        return engine.buildingsKnown
          ? undefined
          : { ok: false, text: 'Building needs the client data files.' };
      // Centred so that its front edge is two tiles north of where they stand.
      const centre = { map: by.map, x: by.x, y: by.y - asked.maxY - 2, z: by.z };
      const plan = engine.footprint(multi, centre);
      if (!plan) return undefined;
      const map = engine.mapSize(by.map);
      if (
        plan.reach.some(({ x, y }) => x < 1 || y < 1 || x >= map.width - 1 || y >= map.height - 1)
      )
        return { ok: false, text: 'That would be off the map.' };
      for (const tile of plan.tiles) {
        const at = { map: by.map, x: tile.x, y: tile.y };
        if (engine.houseAt(at)) return { ok: false, text: 'Another building is in the way.' };
        const ground = engine.standableZ(at);
        if (ground === undefined || Math.abs(ground - centre.z) > MAX_SLOPE)
          return { ok: false, text: 'The ground there is not fit to build on.' };
        if (shard.at(at).length > 0) return { ok: false, text: 'Someone is standing in the way.' };
      }
      // A contest castle or keep with its doors, teleporters and sign (contest-houses.ts).
      const contest = contestHouseOf(multi) !== undefined && contestHouses() !== undefined;
      const house = engine.raiseHouse(
        by,
        multi,
        centre,
        name.slice(0, 60),
        contest ? { bare: true } : undefined,
      );
      if (house && contest) contestHouses()?.founded(house.serial);
      if (house) {
        // Locked as any house is, with keys for whoever built it, before Age of Shadows.
        const data = fresh(0);
        if (!aos()) {
          data.keyValue = 1 + Math.floor(Math.random() * 0xfffffffe);
          giveKeys(by, house.serial, data.keyValue);
        }
        save(house.serial, data);
      }
      return house
        ? { ok: true, text: `Built "${house.name}" (0x${house.serial.toString(16)}).` }
        : undefined;
    }

    function demolishNear(by: Being): string | undefined {
      let found;
      for (let reach = 0; reach <= 3 && !found; reach++) {
        for (const [dx, dy] of [
          [0, 0],
          [0, -reach],
          [0, reach],
          [-reach, 0],
          [reach, 0],
        ] as const)
          found ??= engine.houseAt({ map: by.map, x: by.x + dx, y: by.y + dy });
      }
      if (!found) return undefined;
      pullDown(found.serial);
      return found.name;
    }

    const deedValue = (deed: Thing): number | undefined => {
      const type = HOUSE_TYPES.find((one) => one.deed === deed.kind);
      return type ? Math.trunc(type.price * 0.8) : undefined;
    };

    // ---- the real estate broker ------------------------------------------------

    const isBroker = (who: Being): boolean => !who.isPlayer && who.kind === 'realestatebroker';

    // A deed given to a broker is bought, for four fifths of its price, into the bank.
    onGive((giver, receiver, thing) => {
      if (!isBroker(receiver) || !giver.isPlayer) return undefined;
      const value = deedValue(thing);
      if (value === undefined) return undefined;
      payIntoBank(giver, value, 'house deed');
      giver.tellCliloc(1008000, receiver, { args: String(value) }); // For the deed I have placed gold in your bankbox :
      return true;
    });

    // "Appraise": what a deed is worth.
    onSpeech((speaker, text) => {
      if (!speaker.isPlayer || !/\bappraise\b/i.test(text)) return;
      const broker = speaker.nearby(12).find(isBroker);
      if (!broker) return;
      speaker.tellCliloc(500608, broker); // Which deed would you like appraised?
      speaker.pickThen(
        (picked) => {
          const value = picked?.thing ? deedValue(picked.thing) : undefined;
          if (value === undefined) return speaker.tellCliloc(500609, broker); // I can't appraise things I know nothing about...
          speaker.tellCliloc(1008001, broker, { args: String(value) }); // I will pay you gold for this deed :
          speaker.tellCliloc(500610, broker); // Simply hand me the deed if you wish to sell it.
        },
        undefined,
        { ground: false },
      );
    });

    const isFriendIn = (who: Being): boolean => {
      const found = houseOf(houseAtSpot(who));
      return found !== undefined && isFriend(who, found.house, found.data);
    };
    const owns = (by: Being, house: number): boolean => {
      const found = houseOf(house);
      return found !== undefined && isOwner(by, found.house);
    };
    const coOwns = (by: Being, house: number): boolean => {
      const found = houseOf(house);
      return found !== undefined && isCoOwner(by, found.house, found.data);
    };
    const befriends = (by: Being, house: number): boolean => {
      const found = houseOf(house);
      return found !== undefined && isFriend(by, found.house, found.data);
    };
    const isPublic = (house: number): boolean => houseOf(house)?.data.public === true;
    const bans = (by: Being, house: number): boolean => {
      const found = houseOf(house);
      return found !== undefined && isBanned(by, found.house, found.data);
    };
    const hasAccessTo = (by: Being, house: number): boolean => {
      const found = houseOf(house);
      return found !== undefined && mayEnter(by, found.house, found.data);
    };
    const keptIn = (house: number): Thing[] => {
      const data = dataOf(house);
      if (!data) return [];
      const serials = [...Object.keys(data.lockdowns), ...Object.keys(data.secures)].map(Number);
      if (data.trash !== undefined) serials.push(data.trash);
      return serials
        .map((serial) => shard.thing(serial))
        .filter((thing): thing is Thing => thing?.exists === true && thing.spot !== undefined);
    };
    // ---- a locked-down runebook's access (from Age of Shadows) ----------------------

    /**
     * "Set Access" on a runebook or runic atlas locked down in a house, from
     * Age of Shadows: for the house's owner, or whoever locked it down (or
     * another character of their account). Who may use it (game/magic/runebook.ts).
     */
    /**
     * From Endless Journey (Publish 106: "Players can use a context menu to
     * move containers within their house. Containers must be secured again
     * after moving"): a secure container's Relocate Container (1159158), for
     * whoever may release it. Aimed at a spot of the same house's floor, the
     * container is released there (1159160, 1159159).
     */
    function relocateMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!engine.era.atLeast('ej') || !thing.isContainer || !thing.spot || isAddonPiece(thing))
        return [];
      const houseSerial = thingHouse(thing);
      const found = houseOf(houseSerial);
      const secured = found?.data.secures[String(thing.serial)];
      if (!found || houseSerial === undefined || !secured) return [];
      if (!viewer.isStaff && secured.by !== viewer.serial && !isOwner(viewer, found.house))
        return [];
      return [
        {
          cliloc: 1159158, // Relocate Container
          range: 2,
          run: () => relocate(viewer, thing, houseSerial),
        },
      ];
    }
    function relocate(by: Being, thing: Thing, houseSerial: number): void {
      by.tellCliloc(1159160); // Target the location that you wish to relocate this container. Once selected the container will no longer be secured.
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          const found = houseOf(houseSerial);
          const key = String(thing.serial);
          if (!spot || !found || !thing.exists || !found.data.secures[key] || isAddonPiece(thing))
            return;
          const at = { map: thing.map ?? by.map, x: spot.x, y: spot.y };
          const z = spot.z ?? engine.standableZ(at);
          if (z === undefined || engine.houseAt({ ...at, z })?.serial !== houseSerial)
            return by.tellCliloc(1010423); // You cannot secure this, place it on the ground first.
          if (by.distanceTo(at) > 12) return by.tellCliloc(500446); // That is too far away.
          const secures = { ...found.data.secures };
          delete secures[key];
          save(houseSerial, { ...found.data, secures });
          thing.setFixed(false);
          thing.set('secure', undefined);
          thing.place({ ...at, z });
          by.tellCliloc(1159159); // This container has been released and is no longer secure.
          engine.announce('house.container.relocated', {
            ...engine.describe(by),
            house: houseSerial,
            container: thing.serial,
            x: at.x,
            y: at.y,
          });
        },
        undefined,
        { ground: true },
      );
    }

    /**
     * The kinds of thing that, locked down in a house from Age of Shadows on,
     * have a Set Access of their own, and the level each has at first: a book
     * of runes its co-owners, a moonstone crystal its owner alone.
     */
    const SET_ACCESS: Readonly<Record<string, SecureLevel>> = {
      runebook: 'co-owner',
      'runic atlas': 'co-owner',
      'moonstone crystal': 'owner',
      // The mahjong game's Set Security (game/items/mahjong.ts).
      'mahjong game': 'co-owner',
      // A book to write in, its owner's alone at first (game/items/books.ts).
      book: 'owner',
      // The jewelry box, its co-owners' at first (game/features/holiday-gifts/index.ts).
      'jewelry box': 'co-owner',
    };
    /** A thing's Set Access at first, if it has one: by its kind, and any book its owner's alone. */
    const accessAtFirst = (thing: Thing): SecureLevel | undefined =>
      (thing.kind !== undefined ? SET_ACCESS[thing.kind] : undefined) ??
      (use<{ isBook(thing: Thing): boolean }>('books')?.isBook(thing) ? 'owner' : undefined);

    /**
     * Whether someone may use a thing locked down in a house, by the level
     * its Set Access was given (`atFirst`, or its kind's, until one is): the
     * house must let them in. True of a thing locked down in no house, and
     * before Age of Shadows, when a locked-down thing has no level.
     */
    function lockedAccess(by: Being, thing: Thing, atFirst?: SecureLevel): boolean {
      if (by.isStaff || !aos() || thing.data['lockedDown'] === undefined) return true;
      const houseSerial = thingHouse(thing);
      const found = houseOf(houseSerial);
      if (!found || houseSerial === undefined) return true;
      // Whoever locked it down may always use it.
      const locker = found.data.lockdowns[String(thing.serial)];
      if (locker === by.serial && isFriend(by, found.house, found.data)) return true;
      const level =
        (thing.data['access'] as SecureLevel | undefined) ??
        atFirst ??
        accessAtFirst(thing) ??
        'co-owner';
      return mayEnter(by, found.house, found.data) && secureAccess(by, houseSerial, level);
    }

    /**
     * From High Seas on, Retrieve (1153880) on what is locked down or secure
     * in a house, for its owner standing in it: let go and put in their
     * pack. It is how a thing is taken out of a locked-down container
     * without letting the whole container go.
     */
    function retrieveMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!engine.era.atLeast('hs') || viewer.dead || thing.holder || isAddonPiece(thing))
        return [];
      const houseSerial = thingHouse(thing);
      const found = houseOf(houseSerial);
      if (!found || houseSerial === undefined || !isOwner(viewer, found.house)) return [];
      const key = String(thing.serial);
      const kept = (data: HouseData): boolean =>
        (data.lockdowns[key] !== undefined || data.secures[key] !== undefined) &&
        !Object.values(data.strongboxes).includes(thing.serial);
      if (!kept(found.data)) return [];
      return [
        {
          cliloc: 1153880, // Retrieve
          range: 8,
          run: () => {
            const now = houseOf(houseSerial);
            if (!now || !thing.exists || thing.holder || !kept(now.data)) return;
            if (viewer.dead || !inside(viewer, houseSerial) || !isOwner(viewer, now.house))
              return viewer.tellCliloc(1153882); // You do not own that.
            const pack = viewer.pack;
            if (!pack || !pack.canHold(thing)) return viewer.tellCliloc(1153881); // Your pack cannot hold this
            const lockdowns = { ...now.data.lockdowns };
            const secures = { ...now.data.secures };
            const free = (one: Thing): void => {
              delete lockdowns[String(one.serial)];
              delete secures[String(one.serial)];
              one.setFixed(false);
              markLocked(one, undefined);
              one.set('secure', undefined);
              for (const inner of one.contents()) free(inner);
            };
            free(thing);
            save(houseSerial, { ...now.data, lockdowns, secures });
            thing.putIn(pack);
          },
        },
      ];
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      const relocating = relocateMenu(viewer, thing);
      const retrieving = [...relocating, ...retrieveMenu(viewer, thing)];
      const atFirst = accessAtFirst(thing);
      if (!aos() || atFirst === undefined) return retrieving;
      const houseSerial = thingHouse(thing);
      const found = houseOf(houseSerial);
      const locker = found?.data.lockdowns[String(thing.serial)];
      if (!found || houseSerial === undefined || locker === undefined) return retrieving;
      if (
        !viewer.isStaff &&
        !isOwner(viewer, found.house) &&
        locker !== viewer.serial &&
        !sameAccount(locker, viewer.serial)
      )
        return retrieving;
      return [
        ...retrieving,
        {
          cliloc: 6203, // Set Access
          range: 6,
          run: () =>
            houseAccessSheet({
              levels: LEVELS.filter(
                (level) =>
                  (level !== 'guild' || engine.era.atLeast('se')) &&
                  (level !== 'alliance' || engine.era.atLeast('ej')),
              ),
              now: (thing.data['access'] as SecureLevel | undefined) ?? atFirst,
              owner: shard.nameOf(found.house.owner) ?? '',
              kind: BOOK_ACCESS_WINDOW,
            }).showThen(viewer, (answer) => {
              const level = answer?.pressed;
              if (!level || !thing.exists) return;
              const now = (thing.data['access'] as SecureLevel | undefined) ?? atFirst;
              if (level === now) return viewer.tellCliloc(1061281); // Access level unchanged.
              thing.set('access', level === atFirst ? undefined : level);
              viewer.tellCliloc(1061280); // New access level set.
            }),
        },
      ];
    }

    provide('houses', {
      thingMenu,
      build,
      demolishNear,
      doorProblem,
      doorKey,
      securedBy(thing: Thing): number | undefined {
        return houseOf(thingHouse(thing))?.data.secures[String(thing.serial)]?.by;
      },
      useDeed,
      usePlacementTool,
      useSign,
      signLook,
      signTooltip,
      deedValue,
      isFriendIn,
      owns,
      coOwns,
      befriends,
      isPublic,
      bans,
      putOutside: (who: Being) => {
        const house = houseAtSpot(who);
        if (house === undefined || !banSpot(house)) return false;
        putOut(who, house);
        return true;
      },
      hasAccess: hasAccessTo,
      secureAccess,
      lockedAccess,
      combatRestricted,
      priceOf: (house: number) => houseOf(house)?.data.price ?? 0,
      setPrice: (house: number, price: number) => {
        const found = houseOf(house);
        if (found) save(house, { ...found.data, price: Math.max(0, price) });
      },
      keptIn,
      toCrate,
      release(thing: Thing): boolean {
        if (isAddonPiece(thing)) return false;
        // The house it is in (or the one whose records hold it, should it have been moved out by other means).
        const house =
          thingHouse(thing) ??
          engine.allHouses().find((one) => {
            const data = dataOf(one.serial);
            const key = String(thing.serial);
            return data !== undefined && (key in data.lockdowns || key in data.secures);
          })?.serial;
        const kept =
          thing.data['lockedDown'] !== undefined ||
          thing.data['secure'] !== undefined ||
          (house !== undefined &&
            (String(thing.serial) in (dataOf(house)?.lockdowns ?? {}) ||
              String(thing.serial) in (dataOf(house)?.secures ?? {})));
        if (!kept) return false;
        if (house !== undefined) letGo(house, thing);
        else {
          thing.setFixed(false);
          markLocked(thing, undefined);
          thing.set('secure', undefined);
        }
        return true;
      },
      dropInCrate,
      /** The houses in danger of collapsing now: for Endless Journey's trade ministers (house-collapse.ts). */
      inDanger: () =>
        engine.allHouses().filter((house) => {
          if (isBoatMulti(house.multi)) return false;
          const worn = wear(house.serial);
          return worn !== undefined && worn >= DANGER;
        }),
      storageLeft(house: number): number {
        const found = houseOf(house);
        if (!found) return 0;
        return storageMost(typeOf(found.house.multi)) - storageOf(house, found.data).storage;
      },
      banSpotOf: banSpot,
      banish(house: number, serial: number): number | undefined {
        const found = houseOf(house);
        if (!found) return undefined;
        const { data } = found;
        // Someone not in the game is judged by the house's lists and the accounts of its owner and co-owners.
        const who = shard.being(serial);
        const mates = who ? [] : accountMates(serial); // their account looked up once
        const friend = who
          ? isFriend(who, found.house, data)
          : serial === found.house.owner ||
            data.coOwners.includes(serial) ||
            data.friends.includes(serial) ||
            mates.includes(found.house.owner) ||
            data.coOwners.some((one) => mates.includes(one));
        if (friend) return 1060750; // That person is a friend, co-owner, or owner of this house, and therefore cannot be banished!
        if (data.bans.length >= listLimit()) return 501355; // The ban limit for this house has been reached!
        if (who ? isBanned(who, found.house, data) : data.bans.includes(serial)) return 501356; // This person is already banned!
        save(house, { ...data, bans: [...data.bans, serial] });
        return undefined;
      },
      demolishForStaff,
      ofHouse(thing: Thing): number | undefined {
        const within = thingHouse(thing) ?? crateHouse(thing) ?? engine.houseOf(thing)?.serial;
        if (within !== undefined) return within;
        // Kept by a house's records though it stands outside it.
        const key = String(thing.serial);
        return engine.allHouses().find((house) => {
          const data = dataOf(house.serial);
          return (
            data !== undefined &&
            (key in data.lockdowns ||
              key in data.secures ||
              data.trash === thing.serial ||
              Object.values(data.strongboxes).includes(thing.serial))
          );
        })?.serial;
      },
    } satisfies Houses);
  },
  'Player housing: deeds and the placement tool, keys, the sign menu, co-owners, friends, bans and access, lockdowns and secures, and decay.',
);
