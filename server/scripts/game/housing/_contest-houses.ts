/**
 * Endless Journey's contest castles and keeps: the winning designs of the
 * Customizable Keep & Castle Contest, placed with the house placement tool
 * among the classic houses from Publish 101 (20 September 2018: "New designs
 * have been added to the house placement tool and as options house
 * conversion") as each round's winners came: six of the first round with
 * Publish 101, six keeps with 103, six castles with 104, six keeps with 105,
 * six castles with 106, and the last three keeps with 107. Each is a multi of
 * the era's clients (0x147E to 0x149E), its name the client's words.
 *
 * A keep holds what the classic keep holds (3,019 storage, 1,509 lockdowns),
 * a castle what the classic castle holds (4,688 and 2,344), each with the
 * era's bonus (houses.ts); the price is the placement tool's (uo.com: "converting a
 * classic keep (cost 562,500gp) to Robin's Nest (cost 25,301,250)"). The sign
 * hangs at the south-west corner of the front, on a hanger, with a post
 * beneath it for the designs whose front leaves the corner open.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export type ContestKind = 'keep' | 'castle';

export interface ContestHouse {
  readonly multi: number;
  /** Its name, by the client's words, and as they read. */
  readonly cliloc: number;
  readonly name: string;
  readonly kind: ContestKind;
  /** What the placement tool asks for it, in gold. */
  readonly cost: number;
  /** Whether a post stands beneath its sign's hanger. */
  readonly post: boolean;
  readonly publish: string;
}

const house = (
  multi: number,
  cliloc: number,
  name: string,
  kind: ContestKind,
  cost: number,
  post: boolean,
  publish: string,
): ContestHouse => ({ multi, cliloc, name, kind, cost, post, publish });

export const CONTEST_HOUSES: readonly ContestHouse[] = [
  // Publish 101 (20 September 2018).
  house(0x147e, 1158748, 'The Trinsic Keep Est.', 'keep', 29643750, false, 'Publish 101'),
  house(0x147f, 1158749, 'The Gothic Rose Castle', 'castle', 44808750, false, 'Publish 101'),
  house(0x1480, 1158750, 'The Elsa Castle', 'castle', 45450000, false, 'Publish 101'),
  house(0x1481, 1158761, 'The Spires', 'castle', 47025000, false, 'Publish 101'),
  house(0x1482, 1158760, 'The Castle of Oceania', 'castle', 48971250, false, 'Publish 101'),
  house(0x1483, 1158762, 'The Feudal Castle', 'castle', 27337500, true, 'Publish 101'),
  // Publish 103 (4 December 2018): "Six keep contest houses".
  house(0x1484, 1158850, 'The Robin’s Nest', 'keep', 25301250, false, 'Publish 103'),
  house(0x1485, 1158851, 'The Traditional Keep', 'keep', 26685000, false, 'Publish 103'),
  house(0x1486, 1158852, 'The Villa Crowley', 'keep', 21813750, true, 'Publish 103'),
  house(0x1487, 1158853, 'The Darkthorn Keep', 'keep', 27990000, false, 'Publish 103'),
  house(0x1488, 1158854, 'The Sandalwood Keep', 'keep', 23456250, true, 'Publish 103'),
  house(0x1489, 1158855, 'The Casa Moga', 'keep', 26313750, false, 'Publish 103'),
  // Publish 104 (19 March 2019): "Castle contest houses".
  house(0x148a, 1158960, "The Robin's Roost Castle", 'castle', 43863750, true, 'Publish 104'),
  house(0x148b, 1158961, 'The Camelot Castle', 'castle', 47092500, false, 'Publish 104'),
  house(0x148c, 1158962, 'The Lacrimae in Caelo Castle', 'castle', 45315000, false, 'Publish 104'),
  house(0x148d, 1158963, 'The Okinawa Castle', 'castle', 40128750, true, 'Publish 104'),
  house(0x148e, 1158964, 'The Sandstone Castle', 'castle', 48690000, true, 'Publish 104'),
  house(0x148f, 1158965, 'The Grimswind Sisters Castle', 'castle', 42142500, false, 'Publish 104'),
  // Publish 105 (18 June 2019): "Six keep contest houses".
  house(0x1490, 1159050, 'The Fortress of Lestat', 'keep', 27405000, true, 'Publish 105'),
  house(0x1491, 1159051, 'The Citadel of the Far East', 'keep', 29036250, true, 'Publish 105'),
  house(0x1492, 1159052, 'The Keep Incarcerated', 'keep', 26291250, true, 'Publish 105'),
  house(0x1493, 1159053, 'The Sally Trees Refurbished Keep', 'keep', 29688750, true, 'Publish 105'),
  house(0x1494, 1159054, 'The Desert Rose', 'keep', 21206250, true, 'Publish 105'),
  house(0x1495, 1159055, 'The Clover’s Keep', 'keep', 27360000, false, 'Publish 105'),
  // Publish 106 (17 September 2019): "castle designs".
  house(0x1496, 1159264, "The Sorcerer's Castle", 'castle', 40924500, true, 'Publish 106'),
  house(0x1497, 1159265, 'The Castle Cascade', 'castle', 48217500, false, 'Publish 106'),
  house(0x1498, 1159266, 'The House Built On The Ruins', 'castle', 42255000, true, 'Publish 106'),
  house(
    0x1499,
    1159267,
    'The Sandstone Fortress Of Grand Cross',
    'castle',
    48498750,
    false,
    'Publish 106',
  ),
  house(0x149a, 1159268, 'The Dragonstone Castle', 'castle', 39588750, true, 'Publish 106'),
  house(0x149b, 1159269, 'The Terrace Gardens', 'castle', 46136250, false, 'Publish 106'),
  // Publish 107 (3 December 2019): "Added Keep Contest winners to contest".
  house(0x149c, 1159414, 'The Keep Calm and Carry On Keep', 'keep', 23006250, true, 'Publish 107'),
  house(0x149d, 1159415, 'The Ravenloft Keep', 'keep', 24457500, false, 'Publish 107'),
  house(0x149e, 1159416, "The Queen's Retreat Keep", 'keep', 27641250, true, 'Publish 107'),
];

export const contestHouseOf = (multi: number): ContestHouse | undefined =>
  CONTEST_HOUSES.find((one) => one.multi === multi);

/** The classic keep and castle, whose kinds the contest's keeps and castles are. */
export const CLASSIC_KEEP = 0x7c;
export const CLASSIC_CASTLE = 0x7e;

/** Whether a multi is a keep or a castle, classic or of the contest; nothing for any other house. */
export const keepOrCastle = (multi: number): ContestKind | undefined =>
  multi === CLASSIC_KEEP
    ? 'keep'
    : multi === CLASSIC_CASTLE
      ? 'castle'
      : contestHouseOf(multi)?.kind;

/** Where a sign hangs from a keep's or a castle's centre (the south-west corner of its front, a storey up). */
export const signSpotOf = (kind: ContestKind): { x: number; y: number; z: number } =>
  kind === 'keep' ? { x: -11, y: 13, z: 7 } : { x: -15, y: 16, z: 7 };

/** The house teleporters a design may hold: pairs of one look, each leading to its other. */
export const isContestTeleporter = (graphic: number): boolean =>
  graphic >= 0x181d && graphic <= 0x1828;

/** The hanger the sign hangs from, and the post beneath it. */
export const SIGN_HANGER = 0x0b9e;
export const SIGN_POST = 9;
export const SIGN = 0x0bd2;
