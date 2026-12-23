import { ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';
import { Layer, type ItemRecord } from './item.ts';
import type { TileData } from './tile-data.ts';
import { atLeast, type EraKey } from './eras.ts';

/** What an item of a given graphic can do. */
export interface ItemTraits {
  /** Layer it is worn on, or 0 if it cannot be worn. */
  layer: number;
  container: boolean;
  stackable: boolean;
}

const F_GENERIC = 0x800;
const F_CONTAINER = 0x200000;
const F_WEARABLE = 0x400000;

/** Graphics the server itself hands out, so they work even without client data. */
export const ItemId = {
  backpack: 0x0e75,
  gold: 0x0eed,
  dagger: 0x0f52,
  shirt: 0x1517,
  pants: 0x152e,
  shoes: 0x170f,
  shortHair: 0x203b,
  corpse: 0x2006,
  robe: 0x1f03,
  sandals: 0x170d,
  blackPearl: 0x0f7a,
  bloodmoss: 0x0f7b,
  garlic: 0x0f84,
  ginseng: 0x0f85,
  mandrakeRoot: 0x0f86,
  nightshade: 0x0f88,
  sulfurousAsh: 0x0f8c,
  spidersSilk: 0x0f8d,
} as const;

const BUILT_IN: ReadonlyMap<number, ItemTraits> = new Map([
  [ItemId.backpack, { layer: Layer.backpack, container: true, stackable: false }],
  [ItemId.gold, { layer: 0, container: false, stackable: true }],
  // Silver coins, the factions' money, pile up as gold does.
  [0x0ef0, { layer: 0, container: false, stackable: true }],
  // Daemon bones, which Doom's creatures carry, pile up too.
  [0x0f80, { layer: 0, container: false, stackable: true }],
  // Zoogi fungus, which solens carry, and the powder of translocation made of it.
  [0x26b7, { layer: 0, container: false, stackable: true }],
  [0x26b8, { layer: 0, container: false, stackable: true }],
  [ItemId.dagger, { layer: Layer.oneHanded, container: false, stackable: false }],
  [ItemId.shirt, { layer: Layer.shirt, container: false, stackable: false }],
  [ItemId.pants, { layer: Layer.pants, container: false, stackable: false }],
  [ItemId.shoes, { layer: Layer.shoes, container: false, stackable: false }],
  // Ore, ingots, hides and cut leather pile up, as the client data has them.
  ...[0x19b7, 0x19b8, 0x19b9, 0x19ba, 0x1bf2, 0x1079, 0x1078, 0x1081, 0x1082].map(
    (material): [number, ItemTraits] => [material, { layer: 0, container: false, stackable: true }],
  ),
  ...[
    0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d, 0x0f78, 0x0f7d, 0x0f8a, 0x0f8e,
    0x0f8f,
  ].map((reagent): [number, ItemTraits] => [
    reagent,
    { layer: 0, container: false, stackable: true },
  ]),
]);

/** The bank box is a container whatever the client data says about its graphic. */
const BANK_BOX = 0x0e7c;
/** So is a secure trade's box. */
const TRADE_BOX = 0x1e5e;

/**
 * Mondain's Legacy's furniture that holds things, which carpenters make: the
 * fancy elven armoire (both ways), and the first piece of the arcane
 * bookshelf, the ornate elven chest and the elven dresser, each placed from
 * its deed; and Stygian Abyss's incubator. Containers whatever the client
 * data says of them.
 */
const ML_CONTAINERS: ReadonlySet<number> = new Set([
  0x2d07, 0x2d08, 0x3084, 0x3086, 0x3098, 0x309a, 0x30e4, 0x30e6, 0x407c, 0x407d,
]);

/**
 * High Seas' galleons' cargo holds, each way the ship faces and as it is
 * damaged: the Orc's, the Gargoyle's, the Tokuno's and the Britannian's
 * (whose hold has no third stage). The client's data has them as containers;
 * they are, whatever data is loaded.
 */
const GALLEON_HOLDS: ReadonlySet<number> = new Set([
  31117, 31617, 30117, 30617, 32217, 32417, 31817, 32018, 33017, 33217, 32617, 32817, 33994, 34297,
  33387, 33692, 34902, 34598, 19003, 35506, 36084, 35100, 36386, 36688, 37239, 37374, 36969, 37104,
  37971, 38106, 37701, 37836, 38569, 38434, 38709, 38849, 23594, 23540, 23648, 23702, 25130, 25076,
  25184, 25238,
]);

/**
 * High Seas' Clean Up Britannia rewards that hold things (the scripts'
 * game/features/cleanup-britannia/index.ts): the chest of drawers and the footed one, the
 * mailbox each way and full or empty, the cleanup trash barrel, and the 16th
 * anniversary's enormous Venus flytrap (game/features/anniversary-gifts/), a trash can.
 * Containers whatever the client data says of them.
 */
/**
 * The holiday gift boxes (containers.cfg: 0x102), and from Time of Legends the Artisan Festival's Special
 * Gift (0x9E1A, a gift box to look at, given its window): containers whatever the client's data says.
 */
const GIFT_BOXES: Readonly<Record<number, number>> = {
  0x232a: 0x102,
  0x232b: 0x102,
  0x9e1a: 0x102,
  // Time of Legends' holiday gift boxes (the scripts' game/features/holiday-gifts/): the cube, cylinder, octagon, rectangle (each way) and the rare one, each with its own window; and the 2017 gift's jewelry box, each way, a wooden box's.
  0x46a2: 0x11b,
  0x46a3: 0x11c,
  0x46a4: 0x11d,
  0x46a5: 0x11e,
  0x46a6: 0x11e,
  0x46a7: 0x11f,
  0x9f1c: 0x3e,
  0x9f1d: 0x3e,
};
const CLEANUP_CONTAINERS: Readonly<Record<number, number>> = {
  0x0a2c: 0x51,
  0x0a30: 0x48,
  0x4141: 0x11a,
  0x4142: 0x11a,
  0x4143: 0x11a,
  0x4144: 0x11a,
  0x0fae: 0x3e,
  // The 16th anniversary's enormous Venus flytrap, each way (Publish 83), a trash can of Clean Up Britannia's: a corpse's window.
  0x9967: 0x09,
  0x9968: 0x09,
};

/**
 * The heritage items that hold things (the scripts' game/features/heritage-items/): the
 * sacrificial altar and the boiling cauldron (a corpse's window), the vanity
 * (a dresser's), the Fountain of Life (its own), each way it faces, and the
 * Quiver of Infinity (a quiver's). Containers whatever the client data says.
 */
const HERITAGE_CONTAINERS: Readonly<Record<number, number>> = {
  0x2a9b: 0x09,
  0x2a9c: 0x09,
  0x2068: 0x09,
  0x207a: 0x09,
  0x0a3c: 0x51,
  0x0a44: 0x51,
  0x2ac0: 0x484,
  0x2ac3: 0x484,
  0x2b02: 0x108,
};

/** The Huntmaster's satchels and bushels (Endless Journey, the scripts' game/features/huntmaster/items-ej.ts), each way: a backpack's window. */
const HUNT_SATCHELS: ReadonlySet<number> = new Set([
  0xa272, 0xa273, 0xa274, 0xa275, 0xa7ac, 0xa7ad, 0xa7ae, 0xa7af,
]);

/** Rising Tide's pirate chest (Endless Journey, Publish 110), shut and open, each way it faces: a chest's window. */
const PIRATE_CHEST: ReadonlySet<number> = new Set([0xa639, 0xa63a, 0xa63b, 0xa63c]);

/** Endless Journey's veteran's spellbook and runebook straps (Publish 110), each way they lie: containers of books, a backpack's window. */
const BOOK_STRAPS: ReadonlySet<number> = new Set([0xa71f, 0xa720, 0xa721, 0xa722]);
/** Endless Journey's Ultima Store containers (game/features/store-items/), each with its window: the pie safe and china cabinet, the specimen shelves, the feedbag and the soulstone vessel. */
const STORE_CONTAINERS: Readonly<Record<number, number>> = {
  0xa29b: 0x4f,
  0xa29d: 0x4f,
  0xa29f: 0x4f,
  0xa2a1: 0x4f,
  0xa5e8: 0x4d,
  0xa5e9: 0x4d,
  0xa4e3: 0x3e,
  0xa4e4: 0x3e,
  // The soulstone vessel: its own window for a client that has it (SOULSTONE_VESSEL), a backpack's for an older one.
  0xa73f: 0x3c,
};

/** The Enchanted Soulstone Vessel (Endless Journey, Publish 110) and the window of its own a client new enough draws. */
const SOULSTONE_VESSEL = { graphic: 0xa73f, gump: 0x9d54 } as const;

/** A veteran's garden shed (High Seas): the shed and its barrel, facing south and east, each with its own window. */
const GARDEN_SHED: Readonly<Record<number, number>> = {
  0x4be7: 0x10b,
  0x4beb: 0x10b,
  0x4be9: 0x3e,
  0x4bed: 0x3e,
};

/** The heaps of bones a player's corpse becomes; they hold what the corpse held. */
export const isBones = (itemId: number): boolean => itemId >= 0x0eca && itemId <= 0x0ed2;

const NOTHING: ItemTraits = { layer: 0, container: false, stackable: false };

/**
 * Graphics the client's data marks as piling up that piled up only from High
 * Seas' Publish 80 (12 December 2012): "Fruit Bowls, Barrel Staves, Barrel
 * Lids, Gingerbread Cookies, and Runed Switches are now stackable". Before,
 * each is a thing of its own.
 */
export const STACKABLE_FROM_PUBLISH_80: ReadonlySet<number> = new Set([
  0x2d4f, // fruit bowl
  0x1eb1, // barrel staves
  0x1db8, // barrel lid
  0x2be1, // gingerbread cookie
  0x2be2,
  0x2f61, // runed switch
]);

/** Weapons the client's data puts in one hand that the game has always held in both. */
export const HELD_IN_BOTH: ReadonlySet<number> = new Set([
  0x0f47, // battle axe
  0x0f48,
  0x0f4f, // crossbow
  0x0f50,
  0x13b1, // bow
  0x13b2,
  0x13fc, // heavy crossbow
  0x13fd,
  0x1438, // war hammer
  0x1439,
  0x2d23, // war cleaver
  0x2d2f,
  0x48c0, // gargish war hammer
  0x48c1,
]);

/** Traits from the client's tiledata when it is loaded, otherwise from the built-in list; with the era, as they were in it. */
export function itemTraits(
  tileData: TileData | undefined,
  itemId: number,
  era?: EraKey,
): ItemTraits {
  const traits = tileTraits(tileData, itemId);
  if (
    traits.stackable &&
    era !== undefined &&
    !atLeast(era, 'hs') &&
    STACKABLE_FROM_PUBLISH_80.has(itemId)
  )
    return { ...traits, stackable: false };
  return traits;
}

/** How many are in an item's pile: its amount, but for a corpse, whose amount is the body it shows and not a count. */
export const pileOf = (item: ItemRecord): number =>
  item.itemId === ItemId.corpse ? 1 : item.amount;

function tileTraits(tileData: TileData | undefined, itemId: number): ItemTraits {
  if (
    itemId === ItemId.corpse ||
    itemId === BANK_BOX ||
    itemId === TRADE_BOX ||
    isBones(itemId) ||
    ML_CONTAINERS.has(itemId) ||
    GALLEON_HOLDS.has(itemId) ||
    CLEANUP_CONTAINERS[itemId] !== undefined ||
    GIFT_BOXES[itemId] !== undefined ||
    GARDEN_SHED[itemId] !== undefined ||
    HERITAGE_CONTAINERS[itemId] !== undefined ||
    PIRATE_CHEST.has(itemId) ||
    BOOK_STRAPS.has(itemId) ||
    STORE_CONTAINERS[itemId] !== undefined ||
    HUNT_SATCHELS.has(itemId)
  )
    return { layer: 0, container: true, stackable: false };
  if (!tileData)
    return HELD_IN_BOTH.has(itemId)
      ? { ...NOTHING, layer: Layer.twoHanded }
      : (BUILT_IN.get(itemId) ?? NOTHING);
  const flags = tileData.itemFlag(itemId);
  return {
    layer: HELD_IN_BOTH.has(itemId)
      ? Layer.twoHanded
      : (flags & F_WEARABLE) !== 0
        ? tileData.itemQuality(itemId)
        : 0,
    container: (flags & F_CONTAINER) !== 0,
    stackable: (flags & F_GENERIC) !== 0,
  };
}

/** Window the client opens for a container graphic. Tiledata does not hold this. */
const CONTAINER_GUMPS: Readonly<Record<number, number>> = {
  0x0e75: 0x3c, // backpack
  0x2006: 0x09, // corpse
  0x0e79: 0x3c, // pouch
  0x0e76: 0x3d, // bag
  0x2256: 0x3d, // small bag ball
  0x2257: 0x3d, // large bag ball
  0x0e7a: 0x3f, // square basket
  0x0e7d: 0x43, // wooden box
  0x09aa: 0x43,
  0x0e7e: 0x44, // small crate
  0x09a9: 0x44,
  0x0e3e: 0x44, // medium crate
  0x0e3f: 0x44,
  0x0e7c: 0x4a, // metal chest
  0x09ab: 0x4a,
  0x0e80: 0x4b, // metal box
  0x09a8: 0x4b,
  0x0e7f: 0x3e, // keg
  // Bookcases, which the towns' libraries fill (ServUO's containers.cfg).
  ...Object.fromEntries(
    [0x0a97, 0x0a98, 0x0a99, 0x0a9a, 0x0a9b, 0x0a9c, 0x0a9d, 0x0a9e].map((id) => [id, 0x4d]),
  ),
  0x0e42: 0x49, // wooden chest
  0x0e43: 0x49,
  0x0e40: 0x42, // metal chest
  0x0e41: 0x42,
  0x0e3c: 0x44, // crate
  0x0e3d: 0x44,
  0x0e77: 0x3e, // barrel
  // Samurai Empire's chests, cabinets and armoires, which carpenters make (ServUO's containers.cfg;
  // the foot locker's own window, 0x10B, is its class's, as ServUO's WoodenFootLocker sets it).
  ...Object.fromEntries([0x2857, 0x2858].map((id) => [id, 0x105])),
  ...Object.fromEntries([0x285b, 0x285c].map((id) => [id, 0x106])),
  ...Object.fromEntries([0x285d, 0x285e, 0x2859, 0x285a].map((id) => [id, 0x107])),
  ...Object.fromEntries([0x24db, 0x24dc].map((id) => [id, 0x108])),
  ...Object.fromEntries([0x280b, 0x280c].map((id) => [id, 0x109])),
  ...Object.fromEntries([0x280f, 0x2810].map((id) => [id, 0x10a])),
  ...Object.fromEntries([0x280d, 0x280e, 0x2811, 0x2812].map((id) => [id, 0x10b])),
  ...Object.fromEntries([0x2815, 0x2816, 0x2817, 0x2818].map((id) => [id, 0x10c])),
  ...Object.fromEntries([0x2813, 0x2814].map((id) => [id, 0x10d])),
  // Mondain's Legacy's furniture (ML_CONTAINERS): the fancy elven armoire, the arcane bookshelf, the ornate elven chest
  // and the elven dresser, each its class's window in ServUO.
  0x2d07: 0x4e,
  0x2d08: 0x4e,
  0x3084: 0x107,
  0x3086: 0x107,
  0x3098: 0x10c,
  0x309a: 0x10c,
  0x30e4: 0x51,
  0x30e6: 0x51,
  // Stygian Abyss's baskets, which tinkers weave, and the gargish chest, which carpenters make (ServUO's containers.cfg).
  ...Object.fromEntries(
    [0x0990, 0x09ac, 0x09b1, 0x24d7, 0x24d8, 0x24dd, 0x1882].map((id) => [id, 0x41]),
  ),
  ...Object.fromEntries([0x24d5, 0x24d6, 0x24d9, 0x24da].map((id) => [id, 0x3f])),
  0x4025: 0x42,
  0x4026: 0x42,
  // Stygian Abyss's incubator, which carpenters make, both ways: its own window.
  0x407c: 0x484,
  0x407d: 0x484,
  // Mondain's Legacy's quiver (both its looks), whose window is a quiver's.
  0x2fb7: 0x108,
  0x3171: 0x108,
  // High Seas' galleons' cargo holds (GALLEON_HOLDS), each with the window of a ship's hold.
  ...Object.fromEntries([...GALLEON_HOLDS].map((id) => [id, 0x4c])),
  // The game boards, whose windows are the boards themselves (ServUO's containers.cfg).
  0x0fa6: 0x91a, // chessboard, checker board
  0x0e1c: 0x92e, // backgammon
  0x0fad: 0x92e,
  // Clean Up Britannia's (CLEANUP_CONTAINERS), each with its own window.
  ...CLEANUP_CONTAINERS,
  ...GIFT_BOXES,
  ...GARDEN_SHED,
  ...HERITAGE_CONTAINERS,
  ...STORE_CONTAINERS,
  ...Object.fromEntries([...PIRATE_CHEST].map((id) => [id, 0x49])),
  // Endless Journey's ship cannons, whose magazines the client opens with a window of their own: the culverin's and
  // carronade's looks (the light and heavy cannons' before), and the blundercannon's.
  ...Object.fromEntries(
    [16918, 16919, 16920, 16921, 16922, 16923, 16924, 16925, 41664, 41665, 41666, 41667].map(
      (id) => [id, 0x9ce7],
    ),
  ),
  // Endless Journey's account vaults, both ways, which open as the wooden chest they hold did (a wooden chest's window).
  0x9fe7: 0x49,
  0x9fe8: 0x49,
  // The plague beast lord's innards, opened when it is cut open: the window of its opened belly (500 by 375, the
  // innards laid within 60,33 to 460,348).
  0x261b: 0x2a63,
};

/** The window a container opens as, by its graphic, as every client has it (`containerGumpFor` for one client). */
export function containerGump(itemId: number): number {
  return CONTAINER_GUMPS[itemId] ?? (isBones(itemId) ? 0x09 : 0x3c);
}

/**
 * The window a container opens as for the client it is shown to, where windows differ by client: the soulstone
 * vessel's own for a client that has it, a backpack's for an older one, or a client that said no version.
 */
export function containerGumpFor(itemId: number, version: ClientVersion | undefined): number {
  if (itemId === SOULSTONE_VESSEL.graphic && supports(version, ProtocolChange.soulstoneVesselGump))
    return SOULSTONE_VESSEL.gump;
  return containerGump(itemId);
}

/** The sound of a thing put down on the ground or on a pile, when it has none of its own (`ownDropSound`). */
export const DROP_SOUND = 0x42;
/** A bag's or a backpack's, the sound of anything put in a container not named here. */
const BAG_DROP_SOUND = 0x48;
/** A basket's. */
const BASKET_DROP_SOUND = 0x4f;

const each = (sound: number | null, ids: readonly number[]): [number, number | null][] =>
  ids.map((id) => [id, sound]);

/**
 * The sound a container makes when something is put in it, by its graphic: a bag's for any not named. Chests, boxes,
 * crates, barrels, bookcases and furniture make the sound of wood; baskets their own; a game board none.
 */
const CONTAINER_DROP_SOUNDS: ReadonlyMap<number, number | null> = new Map([
  ...each(
    BASKET_DROP_SOUND,
    [
      0x0e7a, 0x24d5, 0x24d6, 0x24d9, 0x24da, 0x0990, 0x09ac, 0x09b1, 0x24d7, 0x24d8, 0x24dd,
      0x1882, 0x24db, 0x24dc,
    ],
  ),
  ...each(null, [0x0fa6, 0x0e1c, 0x0fad]),
  ...each(DROP_SOUND, [
    // A corpse and the bones it becomes.
    ItemId.corpse,
    ...[0x0eca, 0x0ecb, 0x0ecc, 0x0ecd, 0x0ece, 0x0ecf, 0x0ed0, 0x0ed1, 0x0ed2],
    // Barrels and kegs, chests, boxes and crates.
    ...[0x0e77, 0x0e7f, 0x0e40, 0x0e41, 0x4025, 0x4026, 0xa304, 0xa305, 0xa306, 0xa307, 0xa308],
    ...[0xa309, 0x0e7d, 0x09aa, 0x0e7e, 0x09a9, 0x0e3c, 0x0e3d, 0x0e3e, 0x0e3f, 0x0e42, 0x0e43],
    ...[0x0e7c, 0x09ab, 0xa30a, 0xa30b, 0x0e80, 0x09a8],
    // Dressers, drawers, armoires and bookcases.
    ...[0x0a30, 0x0a38, 0x0a2c, 0x0a34, 0x0a4c, 0x0a4d, 0x0a50, 0x0a51, 0x0a4e, 0x0a4f, 0x0a52],
    ...[0x0a53, 0xa2a0, 0xa29f, 0xa2a1, 0xa2a2],
    ...[0x0a97, 0x0a98, 0x0a99, 0x0a9a, 0x0a9b, 0x0a9c, 0x0a9d, 0x0a9e],
    // A ship's hold, a secure trade's box, a gift box.
    ...[0x3e65, 0x3e93, 0x3eae, 0x3eb9, TRADE_BOX, 0x232a, 0x232b],
    // Samurai Empire's chests, cabinets and armoires.
    ...[0x2857, 0x2858, 0x285b, 0x285c, 0x285d, 0x285e, 0x2859, 0x285a, 0x280b, 0x280c, 0x280f],
    ...[0x2810, 0x280d, 0x280e, 0x2811, 0x2812, 0x2815, 0x2816, 0x2817, 0x2818, 0x2813, 0x2814],
    // Mondain's Legacy's furniture (but the incubator, a bag's), the elven washbasins with drawers, the simple
    // elven armoire, the decorative box and the rarewood chest.
    ...[...ML_CONTAINERS].filter((id) => id !== 0x407c && id !== 0x407d),
    ...[0x30e0, 0x30e2, 0x2d05, 0x2d06, 0x2df3, 0x2df4, 0x2df1, 0x2df2],
    // High Seas' galleons' holds, the veteran's garden shed, the holiday stockings.
    ...GALLEON_HOLDS,
    ...[0x4be7, 0x4beb, 0x4be9, 0x4bed, 0x2bd9, 0x2bda, 0x2bdb, 0x2bdc],
    // The heritage boiling cauldron, vanity and Fountain of Life; the alchemist's bookshelf.
    ...[0x2068, 0x207a, 0x0a3c, 0x0a44, 0x2ac0, 0x2ac3, 0x4c24, 0x4c25],
  ]),
  // The heritage sacrificial altar, and a plague beast's innards.
  ...each(0x2e4, [0x2a9b, 0x2a9c]),
  [0x261b, 0x23f],
]);

/** The sound of something put in a container of this graphic, or undefined for one that makes none (a game board). */
export function containerDropSound(itemId: number): number | undefined {
  const sound = CONTAINER_DROP_SOUNDS.get(itemId);
  return sound === undefined ? BAG_DROP_SOUND : (sound ?? undefined);
}

/** The sound of something picked up, heard by whoever picks it up; a game board's pieces (0x3584 to 0x3591) make none. */
export function liftSound(itemId: number): number | undefined {
  return itemId >= 0x3584 && itemId <= 0x3591 ? undefined : 0x57;
}

/** The factions' silver. */
const SILVER = 0x0ef0;

/** A sound of its own something makes put down, wherever: coins clink, more as there are more of them. */
export function ownDropSound(item: ItemRecord): number | undefined {
  if (item.itemId !== ItemId.gold && item.itemId !== SILVER) return undefined;
  return item.amount <= 1 ? 0x2e4 : item.amount <= 5 ? 0x2e5 : 0x2e6;
}
