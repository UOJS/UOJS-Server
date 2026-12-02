/**
 * High Seas' Exodus Encounter (Publish 79, 27 November 2012): its places,
 * its keys, its artifacts and the Nexus's puzzle, as numbers and tables for
 * game/features/exodus/index.ts and game/features/exodus/items.ts.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const ILSHENAR = 2;
export const FELUCCA = 0;
export const TRAMMEL = 1;

/** What used to be Ver Lor Reg, in Ilshenar, where Clockwork Exodus waits: four rectangles. */
export const VER_LOR_REG: readonly (readonly [number, number, number, number])[] = [
  [824, 552, 32, 176],
  [752, 576, 72, 128],
  [856, 576, 48, 128],
  [904, 624, 24, 32],
];
/** The Exodus Dungeon of Ilshenar, where his minions fight Lord Dupre's men. */
export const EXODUS_DUNGEON: readonly [number, number, number, number] = [1832, 16, 248, 200];

export const within = (
  rects: readonly (readonly [number, number, number, number])[],
  x: number,
  y: number,
): boolean => rects.some(([rx, ry, w, h]) => x >= rx && y >= ry && x < rx + w && y < ry + h);
export const inVerLorReg = (map: number, x: number, y: number): boolean =>
  map === ILSHENAR && within(VER_LOR_REG, x, y);
export const inExodusDungeon = (map: number, x: number, y: number): boolean =>
  map === ILSHENAR && within([EXODUS_DUNGEON], x, y);

/** Where Clockwork Exodus stands, and how far he keeps from it. */
export const EXODUS_SPOT = { x: 854, y: 642, z: -40 } as const;
export const EXODUS_RANGE = 4;
/** Where those who complete the ritual are carried, in Ver Lor Reg. */
export const RITUAL_DESTINATION = { x: 764, y: 640, z: 0 } as const;
/** The Arch Zealot, outside what used to be Ver Lor Reg. */
export const ARCH_ZEALOT_SPOT = { x: 946, y: 641, z: -79 } as const;

/**
 * Ilshenar's shrines, one of which those still in Ver Lor Reg when the ten
 * minutes after Exodus's fall are up are sent to at random.
 */
export const ILSHENAR_SHRINES: readonly { x: number; y: number; z: number }[] = [
  { x: 1217, y: 469, z: -13 }, // Compassion
  { x: 720, y: 1356, z: -60 }, // Honesty
  { x: 748, y: 728, z: -29 }, // Honor
  { x: 287, y: 1016, z: 0 }, // Humility
  { x: 987, y: 1007, z: -35 }, // Justice
  { x: 1175, y: 1287, z: -30 }, // Sacrifice
  { x: 1532, y: 1341, z: -3 }, // Spirituality
  { x: 527, y: 218, z: -44 }, // Valor
];

/**
 * The shrines of Trammel and Felucca a summoning altar may be built on, each
 * at the spot its tome is raised: every shrine but Chaos's, and at
 * Spirituality the "satellite" shrine before it.
 */
export const RITUAL_SHRINES: readonly { name: string; x: number; y: number; z: number }[] = [
  { name: 'Compassion', x: 1858, y: 875, z: 12 },
  { name: 'Honesty', x: 4209, y: 564, z: 60 },
  { name: 'Honor', x: 1727, y: 3528, z: 15 },
  { name: 'Humility', x: 4274, y: 3697, z: 12 },
  { name: 'Justice', x: 1301, y: 634, z: 28 },
  { name: 'Sacrifice', x: 3355, y: 290, z: 16 },
  { name: 'Spirituality', x: 1606, y: 2490, z: 20 },
  { name: 'Valor', x: 2492, y: 3931, z: 17 },
];
/** How near a shrine's spot one must stand to build on it. */
export const SHRINE_REACH = 10;
/** The shrine's own tiles, which the altar must be built upon. */
export const isShrineTile = (graphic: number): boolean => graphic >= 0x149f && graphic <= 0x14d6;

/** The keys to the ritual: one of each, for every member of the party. */
export const KEYS = [
  'exodus summoning alter',
  'exodus summoning rite',
  'robeof rite',
  'exodus sacrifical dagger',
] as const;
/** A key's chance from a fighter of Dupre's or of Exodus's, a supply cache, and the like. */
export const KEY_CHANCE = 0.1;
export const CHEST_KEY_CHANCE = 0.2;
/** How long a key lasts once made: a week. */
export const KEY_LIFESPAN = 7 * 24 * 3600;
/** The wall clock in seconds, by which a lasting thing's end is kept: the game's clock begins again each time the server starts. */
export const wallSeconds = (): number => Math.floor(Date.now() / 1000);
/** A lasting thing's end by the wall clock: one kept by the game's clock (a small number) has what it had left by it. */
export const expiryOf = (expires: number, clock: number): number =>
  expires < 1_000_000_000 ? wallSeconds() + Math.max(0, Math.round(expires - clock)) : expires;
/** How long the summoning tome stands once raised: seven minutes. */
export const TOME_LIFESPAN = 7 * 60;
/** How near the owner each member must stand to begin the ritual. */
export const RITUAL_RANGE = 5;

/** Exodus's join gate: none may join once he is below this share of his health, until he is back to the other. */
export const GATE_CLOSES = 0.6;
export const GATE_OPENS = 0.75;
/**
 * Whether a party may be carried to Exodus now: while he has three quarters
 * of his health, or more than three fifths and has not been brought below
 * three fifths since he last had three quarters.
 */
export function gateOpen(hits: number, hitsMax: number, lowest: number): boolean {
  return (
    hits >= hitsMax * GATE_OPENS ||
    (hits >= hitsMax * GATE_CLOSES && lowest >= hitsMax * GATE_CLOSES)
  );
}
/** The lowest he has been brought to since he was last at three quarters: what the gate remembers after a blow. */
export function lowestAfter(hits: number, hitsMax: number, lowest: number): number {
  if (hits >= hitsMax * GATE_OPENS) return hitsMax;
  return Math.min(lowest, hits);
}

/** After Exodus falls: a warning at eight minutes, everyone out at ten, and he returns. */
export const WARNING_SECONDS = 8 * 60;
export const RETURN_SECONDS = 10 * 60;

/** Clockwork Exodus's artifacts: one of the ten, a fifth of the time, to one who fought him. */
export const ARTIFACT_CHANCE = 0.2;
export const EXODUS_ARTIFACTS = [
  'scroll of valiant commendation',
  'bracers of alchemical devastation',
  'gargish alchemical devastation bracers',
  'hygieias amulet',
  'asclepius',
  'gargish asclepius',
  'clockwork leggings',
  'gargish clockwork leggings',
  'dupres sword',
  'gargish dupres sword',
] as const;
/** The gold that rains about where he falls: on every tile within eight, 500 to 1,000 a tile. */
export const GOLD_RAIN_RANGE = 8;
export const GOLD_RAIN: readonly [number, number] = [500, 1000];

/** The death vortex he sends after those who move: three within three tiles, fifteen seconds each. */
export const VORTICES = 3;
export const VORTEX_SECONDS = 15;
/** What a vortex takes of one beside it: three fifths of their mana, or seven tenths of their stamina. */
export const VORTEX_MANA = 0.6;
export const VORTEX_STAMINA = 0.7;

/** The Exodus Dungeon's twelve supply caches, each kept within fifty tiles of its spot. */
export const CHEST_SPOTS: readonly { x: number; y: number; z: number }[] = [
  { x: 1985, y: 116, z: -28 },
  { x: 2036, y: 176, z: -28 },
  { x: 1892, y: 107, z: -28 },
  { x: 1996, y: 164, z: -28 },
  { x: 2051, y: 140, z: -28 },
  { x: 1932, y: 53, z: -26 },
  { x: 1933, y: 163, z: -28 },
  { x: 2071, y: 106, z: -28 },
  { x: 2019, y: 105, z: -28 },
  { x: 1972, y: 59, z: -28 },
  { x: 2044, y: 65, z: -28 },
  { x: 1933, y: 91, z: -28 },
];
export const CHEST_RANGE = 50;
/** A cache found lasts five minutes; another is hidden five to ten minutes after one goes. */
export const CHEST_FOUND_SECONDS = 5 * 60;
export const CHEST_RESPAWN: readonly [number, number] = [5 * 60, 10 * 60];

/** The thirty-nine broken Nexus machines of the Exodus Dungeon, and the keypunch reader. */
export const NEXUS_SPOTS: readonly (readonly [number, number, number])[] = [
  [2059, 171, -27],
  [1995, 51, -28],
  [1995, 83, -27],
  [2011, 67, -27],
  [2027, 59, -27],
  [2043, 43, -28],
  [2059, 59, -28],
  [2043, 75, -28],
  [2043, 99, -27],
  [2067, 91, -28],
  [2059, 115, -27],
  [2067, 139, -28],
  [2043, 155, -27],
  [2043, 187, -28],
  [2027, 171, -27],
  [2011, 163, -28],
  [1995, 147, -28],
  [1995, 179, -27],
  [1963, 179, -27],
  [1947, 163, -27],
  [1915, 163, -28],
  [1931, 179, -28],
  [1963, 146, -28],
  [1947, 139, -28],
  [1947, 123, -28],
  [1923, 139, -28],
  [1923, 115, -27],
  [1923, 91, -28],
  [1947, 91, -27],
  [1963, 83, -28],
  [1947, 67, -28],
  [1963, 51, -28],
  [1931, 51, -28],
  [1915, 67, -27],
  [1947, 107, -28],
  [2011, 131, -27],
  [2027, 115, -28],
  [2043, 131, -28],
  [2011, 99, -28],
];
export const KEYPUNCH_SPOT = { x: 1987, y: 88, z: -28 } as const;
/** A Nexus's thirteen pieces, by graphic and where each lies from its middle. */
export const NEXUS_PIECES: readonly (readonly [number, number, number])[] = [
  [19324, -1, 1],
  [19326, 0, 0],
  [19319, 1, 2],
  [19321, 2, 1],
  [19323, 0, 1],
  [19327, 1, -1],
  [19316, 1, 1],
  [19322, 0, -1],
  [19320, 2, 2],
  [19325, 1, 0],
  [19318, 0, 2],
  [19317, -1, 2],
];
/** A broken Nexus's colour; mended, it is its own for ten minutes. */
export const NEXUS_BROKEN_HUE = 1987;
export const NEXUS_MENDED_SECONDS = 10 * 60;
/** One at work on a Nexus holds it two minutes after their last move. */
export const NEXUS_HOLD_SECONDS = 2 * 60;
/** The punch cards the keypunch reader wants, with an exotic toolkit, for a Nexus of one's own. */
export const PUNCH_CARDS_WANTED = 50;
export const PUNCH_CARD_LIFESPAN = 6 * 3600;
export const COMPONENT_LIFESPAN = 3 * 24 * 3600;
export const TOOLKIT_LIFESPAN = 7 * 24 * 3600;
/** A mechanical component's chance from an exodus minion. */
export const COMPONENT_CHANCE = 0.2;

export interface Node {
  readonly x: number;
  readonly y: number;
}
/**
 * The way through a Nexus's grid of three to six on a side, from its top
 * left corner to its bottom right: a walk that turns at random wherever it
 * can and goes back where it cannot, ending when it reaches the corner.
 */
export function nexusPath(side: number, random: () => number = Math.random): Node[] {
  const visited = new Set<string>(['0,0']);
  const stack: Node[] = [{ x: 0, y: 0 }];
  for (;;) {
    const current = stack[stack.length - 1]!;
    const choices: Node[] = [];
    const free = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < side && y < side && !visited.has(`${x},${y}`);
    if (free(current.x - 1, current.y)) choices.push({ x: current.x - 1, y: current.y });
    if (free(current.x, current.y - 1)) choices.push({ x: current.x, y: current.y - 1 });
    if (free(current.x + 1, current.y)) choices.push({ x: current.x + 1, y: current.y });
    if (free(current.x, current.y + 1)) choices.push({ x: current.x, y: current.y + 1 });
    if (choices.length === 0) {
      stack.pop();
      continue;
    }
    const next = choices[Math.floor(random() * choices.length)]!;
    stack.push(next);
    if (next.x === side - 1 && next.y === side - 1) return stack;
    visited.add(`${next.x},${next.y}`);
  }
}
/** A failed step at the Nexus: an arc of 60, then three shocks of 20 five seconds apart, held where one stands. */
export const NEXUS_ARC = 60;
export const NEXUS_SHOCK = 20;
export const NEXUS_SHOCKS = 3;
export const NEXUS_SHOCK_SECONDS = 5;
/** Lockpicking at which the Nexus's circuit may be deciphered, and the roll: 40 and up to 80 more, under one's skill. */
export const DECIPHER_SKILL = 65;
export const decipherRoll = (random: number): number => 40 + random * 80;
