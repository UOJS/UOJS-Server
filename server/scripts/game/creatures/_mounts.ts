/**
 * What stands for each creature that can be ridden, while it is: the item on
 * its rider's mount layer, by the creature's body (each
 * mount's body and item, and those of the mounts with more than one body).
 * The client draws the rider on the creature this item names.
 */
export const MOUNT_ITEMS: ReadonlyMap<number, number> = new Map([
  // Horses.
  [0xc8, 0x3e9f],
  [0xe2, 0x3ea0],
  [0xe4, 0x3ea1],
  [0xcc, 0x3ea2],
  // Ostards: desert, frenzied, forest.
  [0xd2, 0x3ea3],
  [0xda, 0x3ea4],
  [0xdb, 0x3ea5],
  // The ridable llama.
  [0xdc, 0x3ea6],
  // Nightmares, the dread warhorse and the dark steed; the silver steed.
  [0x74, 0x3ea7],
  [0xb1, 0x3eb5],
  [0xb2, 0x3ea9],
  [0xb3, 0x3eb7],
  [0x75, 0x3ea8],
  // The war horses of the factions.
  [0x76, 0x3eb2],
  [0x77, 0x3eb1],
  [0x78, 0x3eaf],
  [0x79, 0x3eb0],
  // The unicorn, the ki-rin, the sea horse.
  [0x7a, 0x3eb4],
  [0x84, 0x3ead],
  [0x90, 0x3eb3],
  // Fire beetle, ridgebacks, fire steed.
  [0xa9, 0x3e95],
  [0xbb, 0x3eba],
  [0xbc, 0x3eb8],
  [0xbe, 0x3e9e],
  // Hiryu, reptalon, cu sidhe.
  [0xf3, 0x3e94],
  [0x114, 0x3e90],
  [0x115, 0x3e91],
  // Beetle, skeletal mount and hell steed, swamp dragons.
  [0x317, 0x3ebc],
  [0x319, 0x3ebb],
  [0x31a, 0x3ebd],
  [0x31f, 0x3ebe],
  // Palomino, and later ones.
  [0x580, 0x3ecd],
  [0x4e6, 0x3ec7],
  [0x4e7, 0x3ec8],
  [0x57f, 0x3ecb],
  [0x582, 0x3ecc],
  [0x5a0, 0x3ecf],
  [0x5a1, 0x3ed0],
  [0x5e6, 0x3ed1],
  // Endless Journey's capybara (game/features/store-items/index.ts).
  [0x5f7, 0x3ed3],
  // The juvenile umbrascale, hatched from its egg in the game's latest years.
  [0x581, 0x3edd],
]);
