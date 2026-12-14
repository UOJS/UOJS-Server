import {
  item,
  system,
  type Being,
  type Creature,
  type Shard,
  type Thing,
} from '@uojs/server/scripting';

/**
 * The plague beast lord's dissection, from Lord Blackthorn's Revenge (the Plague of Despair, 2002):
 * how a plague beast mutation core is cut out of a living lord.
 *
 * - **Held fast.** Struck by the Paralyze spell (`order('paralyzed', caster)`), the lord's flesh
 *   hardens: "The plague beast's amorphous flesh hardens and becomes immobilized" (1071920). It is
 *   held for two minutes, tinted 0x480, fights nobody, and nothing harms it; the caster stops
 *   fighting. Held, double-clicked, it resists being torn open (1071917).
 * - **Cut open.** A blade used on it from two tiles or nearer (`order('carve', by)`, or the service's
 *   `carve`) opens it to that one alone: "You slice through the plague beast's amorphous tissue"
 *   (1071904), and those near see who did (1071919). It now dissolves within a minute at most
 *   (its two minutes, or a minute from the cut, whichever ends first). Fifteen seconds before the
 *   end it begins to bubble (1071921), with the sounds of its dissolving at ten and five; at the
 *   end it is free again, and dies if it was cut open. Anyone else is told it is being used by
 *   someone else (500365); from further than two tiles, that it is too far away (500446).
 * - **Its innards** open in a window of their own (the plague beast's, graphic 0x261B), laid out
 *   as the game lays them: a beating heart, the innards, the core's organ with its four fleshy
 *   receptacles (hued 0x2B, 0x42, 0x54 and 0x60), six organs of three sorts (a rock organ, an iron
 *   maiden organ, or the rubble of one) and the backup organ. Four of the seven hide a brain, one of
 *   each receptacle's hue.
 *   - A rock organ and the backup organ are cut open with scissors (three seconds; 1071897, and
 *     1071898 once cut). A blade is "too crude an implement" (1071896).
 *   - An iron maiden organ is opened by double-clicking it.
 *   - The rubble of an organ has four veins: one is of the organ's own hue. Cut the other three with
 *     scissors (three seconds each; 1071899, 1071900) and it opens; cut that one and a cloud of
 *     greater poison bursts out and the beast dissolves into goo (1071901).
 *   - The backup organ holds a diseased gland. Rip it out, put a healthy gland (a plague beast's)
 *     into the sac where it was, and three seconds on the organ heals, and two more on it opens.
 *   - A brain ripped from a rock organ, the rubble of one or the backup organ leaves a wound that
 *     bleeds (1071914; a gland 1071895). In four and a half seconds it has bled the beast to death,
 *     unless a bandage patches it (1071916).
 *   - Each brain put in the receptacle of its own hue (1071913): with all four placed and no wound
 *     bleeding (1071922 while one does), the core opens and the mutation core lies below it.
 *   - Scissors cut the mutation core free into the cutter's pack (1071906), and a second later the
 *     beast dissolves.
 * - The innards' pieces stay in its window: they cannot be put down elsewhere, carried off or
 *   traded. The beast dissolves with nothing on its body.
 *
 * Kept over a restart: who opened it and when it dissolves (by the game's clock, in its `data`), the
 * innards and each organ's state (on the window's container). What was under way when the shard
 * went down (a cut, a heal, a wound bleeding) goes on from where it stood.
 *
 * The tools are other systems': the Paralyze spell orders the lord `paralyzed`, a blade orders it
 * `carve` (or asks this service `carve` of an organ), scissors and bandages ask the service
 * (`scissor`, `bandage`). Its API read `dissections` lists the lords held for dissection; its events
 * are `opened`, `core-taken` and `dissolved`.
 */

export const LORD = 'plaguebeastlord';
export const INNARD = 'plague beast innards';
export const INNARDS_PACK = 'plague beast backpack';
export const MUTATION_CORE = 'plague beast mutation core';
/** A plague beast's healthy gland (game/items/creature-finds.ts). */
export const HEALTHY_GLAND = 'plague beast gland';

const MSG_HUE = 0x3b2;
const BRAIN = 0x1cf0;
const GLAND = 0x1cef;
const RECEPTACLE = 0x9df;
const BLOOD_STARTING = 0x122c;
const BLOOD_LAST = 0x122a;
const PATCHED = 0x1765;
const VEIN_A = 0x1b1b;
const VEIN_B = 0x1b1c;
const BRAIN_HUES = [0x2b, 0x42, 0x54, 0x60] as const;
const RUBBLE_HUES = [0xd, 0x17, 0x2b, 0x42, 0x54, 0x5d] as const;
const REACH = 2;
/** How long the lord is held by the spell, and how soon after the cut it dissolves at most, in seconds. */
const HELD = 120;
const AFTER_CUT = 60;
/** How often its clock looks at what is due, in seconds. */
const TICK = 0.5;

/** The lord's `data`: when it was held, its whole seconds to dissolving from then, the last second told, who cut it open and its innards' window. */
const HELD_AT = 'plague held at';
const DEADLINE = 'plague deadline';
const TOLD = 'plague told';
const OPENER = 'plague opener';
const PACK = 'plague pack';

type OrganType = 'rock' | 'maiden' | 'rubble' | 'backup' | 'main';

/** One organ, kept on the innards' window: where it lies, whether it is open, the brain it hides and what it is doing. */
interface Organ {
  type: OrganType;
  x: number;
  y: number;
  brainHue: number;
  opened: boolean;
  /** Its item, for those that are seen (the rubble and the core's organ are not). */
  serial?: number;
  /** The rubble's hue, and how many veins of another hue are still to be cut. */
  hue?: number;
  veins?: number;
  /** The core's organ: how many brains are in their receptacles. */
  brains?: number;
  /** The backup organ: the gland in its sac (the diseased one, or a healthy one put there), if any. */
  gland?: number;
  /** What it is doing, when that is done (the game's clock), and for whom. */
  due?: { what: 'open' | 'heal' | 'reveal'; at: number; by?: number };
}

/** Where the six organs lie, by sort (rock, iron maiden, rubble), as the game lays them out. */
const POSITIONS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [275, 85],
    [360, 111],
    [375, 184],
    [332, 228],
    [141, 105],
    [189, 75],
  ],
  [
    [274, 34],
    [327, 89],
    [354, 168],
    [304, 225],
    [113, 86],
    [189, 75],
  ],
  [
    [276, 79],
    [369, 117],
    [372, 192],
    [336, 230],
    [141, 116],
    [189, 75],
  ],
];
const SORTS: readonly OrganType[] = ['rock', 'maiden', 'rubble'];

/** The innards that only lie there, by graphic, hue and place. */
const INNARDS: readonly (readonly [graphic: number, hue: number, x: number, y: number])[] = [
  [0x1cf6, 0x0, 227, 128],
  [0x1d10, 0x0, 251, 128],
  [0x1fbe, 0x21, 240, 83],
  [0x1d06, 0x0, 283, 91],
  [0x1faf, 0x21, 315, 107],
  [0x1fb9, 0x21, 289, 87],
  [0x9e7, 0x21, 304, 96],
  [0x1b1a, 0x66d, 335, 102],
  [0x1d10, 0x0, 338, 146],
  [0x1fb3, 0x21, 358, 167],
  [0x1d0b, 0x0, 357, 155],
  [0x9e7, 0x21, 339, 184],
  [0x1b1a, 0x66d, 157, 172],
  [0x1d11, 0x0, 147, 157],
  [0x1fb9, 0x21, 121, 131],
  [0x9e7, 0x21, 166, 176],
  [0x1d0b, 0x0, 122, 138],
  [0x1d0d, 0x0, 118, 150],
  [0x1fb3, 0x21, 97, 123],
  [0x1d08, 0x0, 115, 113],
  [0x9e7, 0x21, 109, 109],
  [0x9e7, 0x21, 91, 122],
  [0x9e7, 0x21, 94, 160],
  [0x1b19, 0x66d, 170, 121],
  [0x1faf, 0x21, 161, 111],
  [0x1d0b, 0x0, 158, 112],
  [0x9e7, 0x21, 159, 101],
  [0x1d10, 0x0, 132, 177],
  [0x1d0e, 0x0, 110, 178],
  [0x1fb3, 0x21, 95, 194],
  [0x1faf, 0x21, 154, 203],
  [0x1b1a, 0x66d, 110, 237],
  [0x9e7, 0x21, 111, 171],
  [0x9e7, 0x21, 90, 197],
  [0x9e7, 0x21, 166, 205],
  [0x9e7, 0x21, 96, 242],
  [0x1d10, 0x0, 334, 196],
  [0x1d0b, 0x0, 322, 270],
];
const HEART = { graphic: 0x1363, hue: 0x21, x: 229, y: 104 } as const;
const BACKUP = { x: 129, y: 214 } as const;
const MAIN = { x: 240, y: 161 } as const;

/**
 * What each graphic covers within its window, as the client draws it (least x and y, most x and
 * y): what a thing dropped in the window lands on, by its middle.
 */
const BOUNDS: Readonly<Record<number, readonly [number, number, number, number]>> = {
  0x1229: [0, 1, 42, 36],
  0x122a: [2, 1, 42, 26],
  0x122b: [8, 1, 31, 24],
  0x122c: [22, 1, 41, 6],
  0x1249: [15, 1, 74, 71],
  0x124d: [30, 1, 57, 74],
  0x134f: [6, 1, 44, 75],
  0x1350: [0, 1, 44, 81],
  0x1351: [0, 1, 37, 73],
  0x135f: [13, 1, 43, 30],
  0x1360: [0, 0, 36, 36],
  0x1362: [0, 0, 41, 44],
  0x1363: [3, 1, 41, 33],
  0x1365: [11, 1, 34, 21],
  0x1366: [10, 1, 31, 20],
  0x1367: [8, 1, 43, 32],
  0x1765: [11, 1, 42, 32],
  0x1775: [2, 1, 37, 41],
  0x1777: [2, 1, 24, 26],
  0x177a: [1, 1, 43, 56],
  0x1b19: [13, 1, 33, 27],
  0x1b1a: [11, 1, 31, 27],
  0x1b1b: [12, 1, 32, 17],
  0x1b1c: [12, 1, 32, 17],
  0x1cef: [14, 1, 31, 9],
  0x1cf0: [16, 1, 29, 12],
  0x1cf2: [6, 1, 44, 27],
  0x1cf6: [7, 1, 33, 44],
  0x1d04: [0, 1, 44, 38],
  0x1d06: [0, 1, 44, 18],
  0x1d08: [12, 1, 39, 41],
  0x1d0b: [4, 0, 24, 44],
  0x1d0d: [3, 0, 42, 21],
  0x1d0e: [4, 1, 30, 43],
  0x1d10: [8, 1, 29, 43],
  0x1d11: [2, 1, 38, 29],
  0x1d12: [13, 1, 44, 40],
  0x1da3: [0, 1, 35, 8],
  0x1faf: [0, 0, 35, 34],
  0x1fb3: [15, 0, 44, 31],
  0x1fb4: [10, 0, 44, 35],
  0x1fb9: [0, 0, 74, 57],
  0x1fbe: [0, 0, 88, 87],
  0x3ba: [0, 1, 29, 38],
  0x3bb: [12, 1, 35, 33],
  0x9df: [18, 1, 34, 17],
  0x9e7: [16, 1, 30, 15],
};

/** The world as the dissection's system sees it, kept when the system is read, and how it keeps account of the windows open. */
let world: Shard | undefined;
let remember: ((pack: number) => void) | undefined;

const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

// ---- the lord -----------------------------------------------------------------------------------

/** Whether a lord is held for dissection. */
export const held = (lord: Being): boolean => typeof lord.data[HELD_AT] === 'number';

/** The window of a lord's innards, once it has been cut open. */
export function innardsOf(lord: Being): Thing | undefined {
  const serial = lord.data[PACK];
  if (typeof serial !== 'number' || !world) return undefined;
  const pack = world.thing(serial);
  return pack?.exists && pack.kind === INNARDS_PACK ? pack : undefined;
}

/** The lord a window of innards is of, if it still lives and holds them. */
function lordOf(pack: Thing | undefined): Creature | undefined {
  if (!pack || !world) return undefined;
  const lord = world.creature(Number(pack.data['lord']), LORD);
  return lord && !lord.dead && lord.data[PACK] === pack.serial ? lord : undefined;
}

/** The window of innards a piece lies in, however deep, or (held in hand) was taken from. */
function packOf(piece: Thing): Thing | undefined {
  if (piece.container?.kind === INNARDS_PACK) return piece.container;
  const serial = piece.data['pack'];
  return typeof serial === 'number' ? world?.thing(serial) : undefined;
}

/**
 * Whether someone may work on the lord: staff always; anyone else from two tiles or nearer
 * (or told it is too far), if nobody else has cut it open (or told someone else is using it),
 * while it is held.
 */
export function accessible(lord: Being, who: Being): boolean {
  if (who.staffRank > 0) return true;
  const opener = lord.data[OPENER];
  if (who.distanceTo(lord) > REACH)
    who.tellCliloc(500446, lord, { hue: MSG_HUE }); // That is too far away.
  else if (typeof opener === 'number' && opener !== who.serial)
    who.tellCliloc(500365, lord, { hue: MSG_HUE }); // That is being used by someone else
  else if (held(lord)) return true;
  return false;
}

/** Holds a lord fast where it stands, as the Paralyze spell does to one: two minutes to dissect it in. */
export function paralyzed(lord: Creature, caster: Being | undefined): void {
  if (lord.dead || lord.kind !== LORD) return;
  // One already cut open is past holding again.
  if (typeof lord.data[OPENER] === 'number') return;
  lord.data[HELD_AT] = lord.engine.now();
  lord.data[DEADLINE] = HELD;
  lord.data[TOLD] = -1;
  holdFast(lord);
  lord.stopFighting();
  if (caster && !caster.dead) caster.setWarMode(false);
  lord.sayCliloc(1071920, { hue: MSG_HUE }); // * The plague beast's amorphous flesh hardens and becomes immobilized *
  tick(lord);
}

/** What holding it means, which is not saved: it stands, tinted. */
function holdFast(lord: Creature): void {
  lord.setFrozen(true);
  lord.setHue(0x480);
}

/** Lets a held lord go: it fights again, and is its own colour unless it was cut open. */
function unfreeze(lord: Creature): void {
  lord.setFrozen(false);
  lord.setParalyzed(false);
  if (typeof lord.data[OPENER] !== 'number') lord.setHue();
  for (const key of [HELD_AT, DEADLINE, TOLD]) delete lord.data[key];
}

/** It dissolves into goo: free, and dead, with nothing on it. */
function dissolve(lord: Creature): void {
  unfreeze(lord);
  if (!lord.dead) lord.slay();
}

/** A blade cuts a held lord open: its innards are laid out in a window only the cutter sees. */
export function carve(lord: Creature, by: Being): boolean {
  if (typeof lord.data[OPENER] === 'number' || !accessible(lord, by) || !world) return false;
  const pack = world.create(INNARDS_PACK, { map: lord.map, x: lord.x, y: lord.y, z: lord.z });
  if (!pack) return false;
  pack.setFixed(true);
  pack.setSeenBy([by.serial]);
  pack.set('lord', lord.serial);
  remember?.(pack.serial);
  lord.data[OPENER] = by.serial;
  lord.data[PACK] = pack.serial;
  // It dissolves within a minute of the cut, or sooner if its two minutes end first.
  const since = Math.floor(lord.engine.now() - Number(lord.data[HELD_AT]));
  lord.data[DEADLINE] = Math.min(since + AFTER_CUT, Number(lord.data[DEADLINE]));
  layOut(pack);
  for (const near of lord.nearby(12))
    if (near.isPlayer && !near.is(by))
      near.tellCliloc(1071919, lord, { hue: MSG_HUE, args: by.name }); // * ~1_VAL~ slices through the plague beast's amorphous tissue *
  by.tellCliloc(1071904, by, { hue: 0x21 }); // * You slice through the plague beast's amorphous tissue *
  lord.engine.later(0, () => pack.exists && by.lookIn(pack));
  world.emit('opened', { lord: lord.serial, ...lord.engine.describe(by) });
  return true;
}

/** The lord's clock, each half second (the system's): its dissolving, told second by second, and whatever its innards have due. */
function tick(lord: Creature): void {
  if (lord.dead || lord.gone || !held(lord)) return;
  const now = lord.engine.now();
  const deadline = Number(lord.data[DEADLINE]);
  const second = Math.floor(now - Number(lord.data[HELD_AT]));
  const opened = typeof lord.data[OPENER] === 'number';
  for (let count = Number(lord.data[TOLD]) + 1; count <= second; count++) {
    lord.data[TOLD] = count;
    if (count + 15 === deadline) {
      if (opened) lord.sayCliloc(1071921, { hue: MSG_HUE }); // * The plague beast begins to bubble and dissolve! *
      lord.sound(0x103);
    } else if (count + 10 === deadline) lord.sound(0x21);
    else if (count + 5 === deadline) lord.sound(0x1c2);
    else if (count >= deadline) {
      if (opened) {
        world?.emit('dissolved', { lord: lord.serial, why: 'time' });
        dissolve(lord);
      } else unfreeze(lord);
      return;
    } else if (count % 15 === 0) lord.sound(0x1bf);
  }
  const pack = innardsOf(lord);
  if (pack) {
    beat(lord, pack);
    dueWork(lord, pack, now);
  }
}

/** The heart beats: it swells with one sound and settles with another, a beat in a second and a half. */
const beats = new Map<number, number>();
function beat(lord: Creature, pack: Thing): void {
  const heart = world?.thing(Number(pack.data['heart']));
  if (!heart?.exists) return;
  const phase = ((beats.get(heart.serial) ?? -1) + 1) % 3;
  beats.set(heart.serial, phase);
  if (phase === 1) {
    lord.engine.setGraphic(heart, 0x1367);
    lord.sound(0x11f);
  } else if (phase === 2) {
    lord.engine.setGraphic(heart, 0x1363);
    lord.sound(0x120);
  }
}

// ---- the innards --------------------------------------------------------------------------------

const organsOf = (pack: Thing): Organ[] => (pack.data['organs'] as Organ[] | undefined) ?? [];
function saveOrgans(pack: Thing, organs: Organ[]): void {
  pack.set(
    'organs',
    organs.map((one) => ({ ...one })),
  );
}

/** Puts a piece in the window at a place: of an organ (by its number) if said, and loose (to be lifted) if said. */
function addPiece(
  pack: Thing,
  graphic: number,
  hue: number,
  x: number,
  y: number,
  options: { organ?: number; loose?: boolean; part?: string } = {},
): Thing | undefined {
  const piece = pack.add(INNARD, 1, { apart: true });
  if (!piece) return undefined;
  if (piece.graphic !== graphic) piece.engine.setGraphic(piece, graphic);
  if (hue) piece.setHue(hue);
  piece.putIn(pack, { x, y });
  piece.setFixed(!options.loose);
  piece.set('pack', pack.serial);
  if (options.organ !== undefined) piece.set('organ', options.organ);
  if (options.part) piece.set('part', options.part);
  if (options.loose) pack.set('loose', [...((pack.data['loose'] as number[]) ?? []), piece.serial]);
  return piece;
}

/** Lays out a lord's innards as the game does, its organs and brains placed at random. */
function layOut(pack: Thing): void {
  for (const [graphic, hue, x, y] of INNARDS) addPiece(pack, graphic, hue, x, y);
  const heart = addPiece(pack, HEART.graphic, HEART.hue, HEART.x, HEART.y, { part: 'heart' });
  if (heart) pack.set('heart', heart.serial);
  const organs: Organ[] = [];
  for (let i = 0; i < 6; i++) {
    const sort = i === 5 ? 0 : random(3);
    const [x, y] = POSITIONS[sort]![i]!;
    organs.push({ type: SORTS[sort]!, x, y, brainHue: 0, opened: false });
  }
  organs.push({ type: 'backup', x: BACKUP.x, y: BACKUP.y, brainHue: 0, opened: false });
  // The four brains, one of each receptacle's hue, in four of the seven.
  const without = organs.map((_, i) => i);
  for (const hue of BRAIN_HUES) {
    const at = random(without.length);
    organs[without[at]!]!.brainHue = hue;
    without.splice(at, 1);
  }
  organs.push({ type: 'main', x: MAIN.x, y: MAIN.y, brainHue: 0, opened: false, brains: 0 });
  for (const [index, organ] of organs.entries()) {
    const seen: Partial<Record<OrganType, readonly [number, number]>> = {
      rock: [0x177a, 0x60],
      maiden: [0x124d, 0x0],
      backup: [0x1362, 0x6],
    };
    const look = seen[organ.type];
    if (look) {
      const made = addPiece(pack, look[0], look[1], organ.x, organ.y, {
        organ: index,
        part: 'organ',
      });
      organ.serial = made?.serial;
    }
  }
  saveOrgans(pack, organs);
  for (const [index, organ] of organs.entries()) begin(pack, organ, index);
  saveOrgans(pack, organs);
}

/** What lies on an organ from the first: the rubble's pieces and veins, the backup organ's and the core's. */
function begin(pack: Thing, organ: Organ, index: number): void {
  const at = (
    graphic: number,
    hue: number,
    dx: number,
    dy: number,
    part?: string,
  ): Thing | undefined =>
    addPiece(pack, graphic, hue, organ.x + dx, organ.y + dy, { organ: index, part });
  if (organ.type === 'rubble') {
    const hue = pick(RUBBLE_HUES);
    organ.hue = hue;
    organ.veins = 3;
    at(0x3bb, hue, 0, 0);
    at(0x3ba, hue, 4, 6);
    at(0x3ba, hue, -6, 17);
    const own = random(4);
    const other = (): number => {
      for (let i = 0; i < 20; i++) {
        const one = pick(RUBBLE_HUES);
        if (one !== hue) return one;
      }
      return 0xd;
    };
    const veins: readonly (readonly [number, number, number])[] = [
      [VEIN_A, -23, -3],
      [VEIN_B, 19, 4],
      [VEIN_A, 21, 27],
      [VEIN_A, 10, 40],
    ];
    for (const [i, [graphic, dx, dy]] of veins.entries())
      at(graphic, i === own ? hue : other(), dx, dy, 'vein');
  } else if (organ.type === 'backup') {
    for (const [graphic, dx, dy] of [
      [VEIN_A, 16, 39],
      [VEIN_A, 39, 49],
      [VEIN_A, 39, 48],
      [VEIN_A, 44, 42],
      [0x1cf2, 20, 34],
      [0x135f, 47, 58],
      [0x1360, 70, 68],
    ] as const)
      at(graphic, 0x42, dx, dy, 'sac');
  } else if (organ.type === 'main') {
    // The four receptacles, each with what leads to it, and the core's organ itself.
    for (const [graphic, hue, dx, dy] of [
      [VEIN_A, 0x42, -36, -2],
      [0x1fb3, 0x42, -42, 0],
      [RECEPTACLE, 0x42, -53, -7],
      [VEIN_B, 0x54, 29, 9],
      [0x1d06, 0x54, 18, -2],
      [RECEPTACLE, 0x54, 36, -1],
      [0x1d10, 0x2b, -36, 47],
      [VEIN_B, 0x2b, -24, 62],
      [RECEPTACLE, 0x2b, -41, 74],
      [VEIN_A, 0x60, 39, 56],
      [0x1fb4, 0x60, 34, 52],
      [RECEPTACLE, 0x60, 45, 71],
      [0x1351, 0x15, 23, 0],
      [0x134f, 0x15, -22, 0],
      [0x1350, 0x15, 0, 0],
    ] as const)
      at(graphic, hue, dx, dy);
  }
}

/** A brain of its organ's hue, loose to be lifted, or where there is none a wound that bleeds. */
function brainOrBlood(
  pack: Thing,
  organ: Organ,
  index: number,
  brain: readonly [number, number],
  blood: readonly [number, number],
): void {
  if (organ.brainHue > 0)
    addPiece(pack, BRAIN, organ.brainHue, organ.x + brain[0], organ.y + brain[1], {
      organ: index,
      loose: true,
    });
  else wound(pack, organ, index, blood);
}

/** A wound where a brain was, or where none was: it bleeds the beast to death unless patched. */
function wound(pack: Thing, organ: Organ, index: number, at: readonly [number, number]): void {
  const blood = addPiece(pack, BLOOD_STARTING, 0, organ.x + at[0], organ.y + at[1], {
    organ: index,
    part: 'blood',
  });
  if (!blood) return;
  blood.set('bleeds', 3);
  blood.set('bleedAt', blood.engine.now() + 1.5);
}

/** An organ opens: what it held comes to light. */
function open(pack: Thing, organs: Organ[], index: number): void {
  const organ = organs[index]!;
  const lord = lordOf(pack);
  const at = (
    graphic: number,
    hue: number,
    dx: number,
    dy: number,
    part?: string,
  ): Thing | undefined =>
    addPiece(pack, graphic, hue, organ.x + dx, organ.y + dy, { organ: index, part });
  switch (organ.type) {
    case 'rock':
      organ.opened = true;
      lord?.sound(0x50);
      at(0x1775, 0x60, 3, 5);
      at(0x1777, 0x1, 10, 14);
      brainOrBlood(pack, organ, index, [1, 24], [-7, 24]);
      break;
    case 'maiden': {
      const item = organ.serial === undefined ? undefined : world?.thing(organ.serial);
      if (item?.exists) item.engine.setGraphic(item, 0x1249);
      lord?.sound(0x187);
      at(0x1d0d, 0x0, 22, 3);
      at(0x1d12, 0x0, 15, 18);
      at(0x1da3, 0x21, 26, 46);
      if (organ.brainHue > 0)
        addPiece(pack, BRAIN, organ.brainHue, organ.x + 22, organ.y + 29, {
          organ: index,
          loose: true,
        });
      organ.opened = true;
      break;
    }
    case 'rubble':
      at(0x1777, 0x1, 5, 14);
      brainOrBlood(pack, organ, index, [-5, 22], [-13, 25]);
      organ.opened = true;
      break;
    case 'backup': {
      organ.opened = true;
      lord?.sound(0x50);
      at(0x1363, 0xf, -3, 3);
      at(0x1365, 0x1, -3, 10);
      const gland = addPiece(pack, GLAND, 0x3f, organ.x - 4, organ.y + 16, {
        organ: index,
        loose: true,
      });
      organ.gland = gland?.serial;
      break;
    }
    case 'main': {
      at(0x1363, 0x1, 0, 22);
      at(0x1d04, 0xd, 0, 22);
      const core = pack.add(MUTATION_CORE, 1, { apart: true });
      if (core) {
        core.putIn(pack, { x: organ.x, y: organ.y + 34 });
        core.setFixed(true);
        core.set('cut', false);
        core.set('pack', pack.serial);
      }
      lord?.sound(0x21);
      lord?.sound(0x166);
      organ.opened = true;
      break;
    }
  }
}

/** Works through what is due: organs opening, a gland healing, wounds bleeding. True if the lord died of it. */
function dueWork(lord: Creature, pack: Thing, now: number): boolean {
  const organs = organsOf(pack);
  let changed = false;
  for (const [index, organ] of organs.entries()) {
    const due = organ.due;
    if (!due || due.at > now) continue;
    delete organ.due;
    changed = true;
    if (due.what === 'open') open(pack, organs, index);
    else if (due.what === 'heal') {
      // The healthy gland takes: the sac is whole again, and two seconds on it opens.
      for (const piece of pack.contents())
        if (piece.data['organ'] === index && piece.data['part'] === 'sac') piece.setHue(0x6);
      organ.due = { what: 'reveal', at: now + 2 };
    } else if (due.what === 'reveal') {
      addPiece(pack, 0x1367, 0xf, organ.x + 55, organ.y + 61, { organ: index });
      addPiece(pack, 0x1366, 0x1, organ.x + 57, organ.y + 66, { organ: index });
      if (organ.brainHue > 0)
        addPiece(pack, BRAIN, organ.brainHue, organ.x + 55, organ.y + 69, {
          organ: index,
          loose: true,
        });
    }
  }
  if (changed) saveOrgans(pack, organs);
  // Veins being cut.
  for (const piece of pack.contents()) {
    const cutAt = piece.data['cutAt'];
    if (piece.data['part'] !== 'vein' || typeof cutAt !== 'number' || cutAt > now) continue;
    piece.set('cutAt', undefined);
    if (veinCut(lord, pack, piece, world?.being(Number(piece.data['cutBy'])))) return true;
  }
  // Wounds bleeding.
  for (const piece of pack.contents()) {
    const bleedAt = piece.data['bleedAt'];
    if (piece.data['part'] !== 'blood' || typeof bleedAt !== 'number' || bleedAt > now) continue;
    if (hemorrhage(lord, piece)) return true;
  }
  return false;
}

/** A wound bleeds on: lower each time, and the third time the beast has bled to death. */
function hemorrhage(lord: Creature, blood: Thing): boolean {
  if (blood.graphic === PATCHED) return false;
  const left = Number(blood.data['bleeds'] ?? 0) - 1;
  blood.set('bleeds', left);
  blood.set('bleedAt', left > 0 ? Number(blood.data['bleedAt']) + 1.5 : undefined);
  lord.sound(0x25);
  if (blood.graphic === BLOOD_LAST) {
    world?.emit('dissolved', { lord: lord.serial, why: 'bled' });
    dissolve(lord);
    return true;
  }
  if (blood.graphic === BLOOD_STARTING) move(blood, 8, -10);
  blood.engine.setGraphic(blood, blood.graphic - 1);
  return false;
}

/** Moves a piece within its window. */
function move(piece: Thing, dx: number, dy: number): void {
  const inside = piece.inside;
  const pack = piece.container;
  if (inside && pack) piece.putIn(pack, { x: inside.x + dx, y: inside.y + dy });
}

/** A vein is cut through. One of the organ's own hue poisons the cutter and dissolves the beast. True if it did. */
function veinCut(lord: Creature, pack: Thing, vein: Thing, by: Being | undefined): boolean {
  vein.set('cut', true);
  vein.engine.setGraphic(vein, vein.graphic === VEIN_B ? VEIN_A : VEIN_B);
  lord.sound(0x199);
  const organs = organsOf(pack);
  const index = vein.data['organ'];
  const organ = typeof index === 'number' ? organs[index] : undefined;
  if (organ?.type !== 'rubble') return false;
  if (vein.hue !== organ.hue) {
    if (!organ.opened && (organ.veins ?? 0) > 0) {
      organ.veins = (organ.veins ?? 0) - 1;
      if (organ.veins === 0) open(pack, organs, index as number);
      saveOrgans(pack, organs);
    }
    return false;
  }
  if (by) {
    by.tellCliloc(1071901, by, { hue: MSG_HUE }); // * As you cut the vein, a cloud of poison is expelled ... the plague beast dissolves into a puddle of goo *
    by.poison(2, by);
    by.sound(0x22f);
  }
  world?.emit('dissolved', { lord: lord.serial, why: 'poison vein' });
  dissolve(lord);
  return true;
}

/** Whether any wound in the beast still bleeds. */
const bleeding = (pack: Thing): boolean =>
  pack.contents().some((one) => one.data['part'] === 'blood' && one.graphic !== PATCHED);

/** Whether a piece is a brain, a gland (the diseased one, or a healthy one) or a receptacle. */
const isBrain = (piece: Thing): boolean => piece.kind === INNARD && piece.graphic === BRAIN;
const isGland = (piece: Thing): boolean => piece.graphic === GLAND;

/** A piece has been lifted from its organ: ripped out, with what follows (a wound, a brain less in its receptacle). */
function lifted(by: Being, piece: Thing, pack: Thing): void {
  const index = piece.data['organ'];
  if (typeof index !== 'number') return;
  const organs = organsOf(pack);
  const organ = organs[index];
  if (!organ) return;
  let ripped = false;
  switch (organ.type) {
    case 'rock':
      if (isBrain(piece)) {
        wound(pack, organ, index, [-7, 24]);
        ripped = true;
      }
      break;
    case 'rubble':
      if (isBrain(piece)) {
        wound(pack, organ, index, [-13, 25]);
        ripped = true;
      }
      break;
    case 'backup':
      if (isBrain(piece)) {
        wound(pack, organ, index, [47, 72]);
        ripped = true;
      } else if (isGland(piece)) {
        delete organ.gland;
        ripped = true;
      }
      break;
    case 'maiden':
      ripped = isBrain(piece) || isGland(piece);
      break;
    case 'main':
      if (isBrain(piece)) organ.brains = (organ.brains ?? 0) - 1;
      ripped = true;
      break;
  }
  if (!ripped) return;
  saveOrgans(pack, organs);
  by.tellCliloc(isGland(piece) ? 1071895 : 1071914, undefined, { hue: MSG_HUE }); // * You rip the organ out of the plague beast's flesh *
  piece.set('organ', undefined);
  by.sound(0x1ca);
}

/** Something has been put down on a piece of the innards: an organ may take it. */
function droppedOn(by: Being, given: Thing, onto: Thing, pack: Thing): void {
  const index = onto.data['organ'];
  if (typeof index !== 'number' || onto.data['part'] === 'organ') return;
  const organs = organsOf(pack);
  const organ = organs[index];
  const lord = lordOf(pack);
  if (!organ || !lord) return;
  let took = false;
  if (organ.type === 'backup') {
    if (onto.hue === 0x1 && organ.gland === undefined && given.kind === HEALTHY_GLAND) {
      organ.gland = given.serial;
      organ.due = { what: 'heal', at: lord.engine.now() + 3 };
      by.tell('* You place the healthy gland inside the organ sac *');
      given.setFixed(true);
      given.set('pack', pack.serial);
      lord.sound(0x20);
      took = true;
    }
  } else if (organ.type === 'main') {
    if (!organ.opened && onto.graphic === RECEPTACLE && given.hue === onto.hue) {
      organ.brains = (organ.brains ?? 0) + 1;
      by.tellCliloc(1071913, by, { hue: 0x34 }); // You place the organ in the fleshy receptacle near the core.
      lord.sound(0x1ba);
      took = true;
      if (bleeding(pack))
        by.tellCliloc(1071922, by, { hue: 0x34 }); // The plague beast is still bleeding from open wounds.  You must seal any bleeding wounds before the core will open!
      else if (organ.brains === 4) open(pack, organs, index);
    }
  }
  if (!took) return;
  if (given.kind === INNARD) given.set('organ', index);
  saveOrgans(pack, organs);
}

/** The piece a thing put down in the window lands on, by the thing's middle: the last laid there first. */
function landsOn(pack: Thing, put: Thing): Thing | undefined {
  const at = put.inside;
  const own = BOUNDS[put.graphic];
  if (!at || !own) return undefined;
  const cx = at.x + own[0] + Math.floor((own[2] - own[0] + 1) / 2);
  const cy = at.y + own[1] + Math.floor((own[3] - own[1] + 1) / 2);
  const pieces = pack.contents();
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i]!;
    if (piece.serial === put.serial || piece.kind !== INNARD || piece.data['part'] === 'organ')
      continue;
    const bounds = BOUNDS[piece.graphic];
    const where = piece.inside;
    if (!bounds || !where) continue;
    const x = where.x + bounds[0];
    const y = where.y + bounds[1];
    if (
      cx >= x &&
      cx <= x + (bounds[2] - bounds[0] + 1) &&
      cy >= y &&
      cy <= y + (bounds[3] - bounds[1] + 1)
    )
      return piece;
  }
  return undefined;
}

// ---- the tools ----------------------------------------------------------------------------------

/** Scissors used on the lord or a piece of it. Nothing if it is neither; otherwise true, all done here. */
export function scissor(
  by: Being,
  scissors: Thing,
  target: { being?: Being; thing?: Thing },
): boolean | undefined {
  const being = target.being;
  if (being?.kind === LORD) {
    if (!being.dead && accessible(being, by)) scissors.sayCliloc(1071918, undefined, MSG_HUE); // You can't cut through the plague beast's amorphous skin with scissors!
    return true;
  }
  const thing = target.thing;
  if (!thing?.exists) return undefined;
  if (thing.kind === MUTATION_CORE) {
    if (thing.data['cut'] !== false) return undefined;
    const lord = lordOf(packOf(thing));
    thing.set('cut', true);
    thing.setFixed(false);
    if (!by.pack || !thing.putIn(by.pack)) thing.place({ map: by.map, x: by.x, y: by.y, z: by.z });
    by.tellCliloc(1071906, by, { hue: 0x34 }); // * You remove the plague mutation core from the plague beast, causing it to dissolve into a pile of goo *
    by.sound(0x248);
    if (lord) {
      world?.emit('core-taken', {
        lord: lord.serial,
        core: thing.serial,
        ...by.engine.describe(by),
      });
      lord.engine.later(1, () => {
        if (!lord.dead && !lord.gone) dissolve(lord);
      });
    }
    return true;
  }
  if (thing.kind !== INNARD) return undefined;
  const pack = packOf(thing);
  const lord = lordOf(pack);
  if (!pack || !lord || !accessible(lord, by)) return true;
  const now = lord.engine.now();
  if (thing.data['part'] === 'vein') {
    if (!thing.data['cut'] && thing.data['cutAt'] === undefined) {
      thing.set('cutAt', now + 3);
      thing.set('cutBy', by.serial);
      scissors.sayCliloc(1071899, undefined, MSG_HUE); // You begin cutting through the vein.
      by.sound(0x248);
    } else scissors.sayCliloc(1071900, undefined, MSG_HUE); // This vein has already been cut.
    return true;
  }
  const index = thing.data['organ'];
  const organs = organsOf(pack);
  const organ =
    typeof index === 'number' && thing.data['part'] === 'organ' ? organs[index] : undefined;
  if (organ && (organ.type === 'rock' || organ.type === 'backup')) {
    if (!organ.opened && !organ.due) {
      organ.due = { what: 'open', at: now + 3, by: by.serial };
      saveOrgans(pack, organs);
      scissors.sayCliloc(1071897, undefined, MSG_HUE); // You carefully cut into the organ.
      by.sound(0x248);
    } else scissors.sayCliloc(1071898, undefined, MSG_HUE); // You have already cut this organ open.
  }
  return true;
}

/** A bandage used on a piece of the lord: a wound is patched (true, and one bandage is used); false for any other piece; nothing for what is not of a lord. */
export function bandage(by: Being, target: Thing): boolean | undefined {
  if (target.kind !== INNARD) return undefined;
  const pack = packOf(target);
  const lord = lordOf(pack);
  if (!pack || !lord || target.data['part'] !== 'blood' || target.graphic === PATCHED) return false;
  if (!accessible(lord, by)) return false;
  target.set('bleedAt', undefined);
  const organ = organsOf(pack)[Number(target.data['organ'])];
  if (target.graphic === BLOOD_STARTING) {
    move(target, 2 + (organ?.type === 'backup' ? 7 : 0), -9 - (organ?.type === 'rubble' ? 5 : 0));
  } else move(target, -4, -2);
  target.engine.setGraphic(target, PATCHED);
  // All four brains in place, waiting only on this wound: the core opens.
  const organs = organsOf(pack);
  const main = organs.findIndex((one) => one.type === 'main');
  if (main >= 0 && !organs[main]!.opened && (organs[main]!.brains ?? 0) >= 4 && !bleeding(pack)) {
    open(pack, organs, main);
    saveOrgans(pack, organs);
  }
  target.sayCliloc(1071916, undefined, MSG_HUE); // * You patch up the wound with a bandage *
  return true;
}

/** A blade used on the lord (cut open, if held) or a piece of it ("too crude"). Nothing if it is neither; otherwise true. */
export function carveWith(
  by: Being,
  blade: Thing,
  target: { being?: Being; thing?: Thing },
): boolean | undefined {
  if (target.being?.kind === LORD) {
    if (!target.being.dead) carve(target.being as Creature, by);
    return true;
  }
  const thing = target.thing;
  if (thing?.kind !== INNARD) return undefined;
  const pack = packOf(thing);
  const lord = lordOf(pack);
  const organ = pack ? organsOf(pack)[Number(thing.data['organ'])] : undefined;
  if (
    lord &&
    thing.data['part'] === 'organ' &&
    (organ?.type === 'rock' || organ?.type === 'backup') &&
    accessible(lord, by)
  )
    blade.sayCliloc(1071896, undefined, MSG_HUE); // This is too crude an implement for such a procedure.
  return true;
}

// ---- the lord's hooks, for its script -----------------------------------------------------------

/** The lord's hooks for the dissection, which its script calls. */
export const lordHooks = {
  onOrder(self: Creature, what: string, about: Being | undefined): void {
    if (what === 'paralyzed') paralyzed(self, about);
    else if (what === 'carve' && about) carve(self, about);
  },
  onUse(self: Creature, by: Being): void {
    if (!accessible(self, by)) return;
    const pack = innardsOf(self);
    if (typeof self.data[OPENER] === 'number' && pack) by.lookIn(pack);
    else by.tellCliloc(1071917, self, { hue: MSG_HUE }); // * You attempt to tear open the amorphous flesh, but it resists *
  },
  onSwing(self: Creature): boolean | void {
    if (held(self)) return false;
  },
  onRestore(self: Creature): void {
    if (!held(self)) return;
    holdFast(self);
  },
  onDeath(self: Creature, _killer: Being | undefined, corpse: Thing | undefined): void {
    // It dissolves into goo: nothing is left on it.
    for (const one of corpse?.contents() ?? []) one.remove();
    clearInnards(self);
  },
};

/** Takes away a lord's innards: the window, what is in it, and any piece of it held in hand. */
function clearInnards(lord: Being): void {
  const serial = lord.data[PACK];
  delete lord.data[PACK];
  delete lord.data[OPENER];
  for (const key of [HELD_AT, DEADLINE, TOLD]) delete lord.data[key];
  if (typeof serial !== 'number') return;
  const pack = world?.thing(serial);
  if (pack) removePack(pack);
}

function removePack(pack: Thing): void {
  for (const loose of (pack.data['loose'] as number[] | undefined) ?? []) {
    const piece = world?.thing(loose);
    if (piece?.exists && piece.kind === INNARD && !piece.isWithin(pack)) piece.remove();
  }
  const heart = Number(pack.data['heart']);
  beats.delete(heart);
  for (const one of pack.contents()) one.remove();
  if (pack.exists) pack.remove();
}

// ---- the kinds ----------------------------------------------------------------------------------

const innards = item(INNARD, {
  name: 'plague beast innards',
  graphic: 0x1cf6,
  since: 'lbr',
  // An iron maiden organ is opened by hand.
  onUse(thing, by) {
    const pack = packOf(thing);
    const lord = lordOf(pack);
    if (!pack || !lord || thing.data['part'] !== 'organ' || !accessible(lord, by)) return;
    const organs = organsOf(pack);
    const index = Number(thing.data['organ']);
    const organ = organs[index];
    if (organ?.type !== 'maiden' || organ.opened) return;
    open(pack, organs, index);
    saveOrgans(pack, organs);
  },
  // Put down on a piece: it lies there, in the window, and the organ may take it.
  onReceive(thing, given, by) {
    const pack = packOf(thing);
    const lord = lordOf(pack);
    if (!pack || !lord || !accessible(lord, by)) return false;
    if (given.kind !== INNARD && given.kind !== HEALTHY_GLAND) return false;
    const at = thing.inside ?? { x: 0, y: 0 };
    if (!given.putIn(pack, at)) return false;
    droppedOn(by, given, thing, pack);
    return true;
  },
});

const innardsPack = item(INNARDS_PACK, {
  graphic: 0x261b,
  since: 'lbr',
  // Only the innards and a healthy gland go in, by one who may work on the beast.
  onReceive(pack, given, by) {
    const lord = lordOf(pack);
    if (!lord || !accessible(lord, by)) return false;
    if (given.kind !== INNARD && given.kind !== HEALTHY_GLAND) return false;
    return undefined;
  },
  onUse(pack, by) {
    const lord = lordOf(pack);
    if (lord && accessible(lord, by)) by.lookIn(pack);
  },
});

const mutationCore = item(MUTATION_CORE, {
  name: 'a plague beast mutation core',
  graphic: BRAIN,
  hue: 0x480,
  since: 'lbr',
  onCreate(thing) {
    thing.set('cut', true);
  },
});

const dissection = system(
  'plague-beast-dissection',
  (tools) => {
    const { engine, shard, store, forbid, onHandle, onStore, provide, api, every } = tools;
    world = shard;
    const isPiece = (thing: Thing): boolean =>
      thing.kind === INNARD || (thing.kind === HEALTHY_GLAND && packOf(thing) !== undefined);

    // Held for dissection, nothing harms the lord.
    forbid('harm', (_by, target) =>
      target.kind === LORD && held(target) ? { quiet: true } : undefined,
    );
    // A piece of the innards is lifted only by one who may work on the beast...
    forbid('lift', (by, thing) => {
      if (!isPiece(thing)) return undefined;
      const lord = lordOf(packOf(thing));
      return lord && accessible(lord, by) ? undefined : { quiet: true };
    });
    // ...and goes nowhere but back into its window.
    forbid('put', (_by, { thing, into }) => {
      if (thing.kind !== INNARD) return undefined;
      const pack = packOf(thing);
      const target = typeof (into as Thing).graphic === 'number' ? (into as Thing) : undefined;
      return pack && target && (target.serial === pack.serial || target.isWithin(pack))
        ? undefined
        : { quiet: true };
    });
    forbid('drop', (_by, thing) => (thing.kind === INNARD ? { quiet: true } : undefined));
    forbid('trade', (_by, { thing }) => (thing?.kind === INNARD ? { quiet: true } : undefined));

    onHandle((by, thing, how, from) => {
      if (how !== 'lift' || thing.kind !== INNARD || from?.kind !== INNARDS_PACK) return;
      thing.set('pack', from.serial);
      lifted(by, thing, from);
    });
    onStore((by, thing, container) => {
      if (container.kind !== INNARDS_PACK || !isPiece(thing)) return;
      const onto = landsOn(container, thing);
      if (onto) droppedOn(by, thing, onto, container);
    });

    // The clock of each lord held for dissection: kept here, so that reading the scripts again goes on with it.
    every(TICK, () => {
      for (const lord of engine.creaturesOfKind((kind) => kind === LORD))
        if (held(lord)) tick(lord);
    });

    // A window whose lord is gone (taken away by staff) goes with it.
    const PACKS = 'packs';
    remember = (serial) => store.set(PACKS, [...(store.get<number[]>(PACKS) ?? []), serial]);
    every(30, () => {
      const kept: number[] = [];
      for (const serial of store.get<number[]>(PACKS) ?? []) {
        const pack = shard.thing(serial);
        if (!pack?.exists) continue;
        if (lordOf(pack)) kept.push(serial);
        else removePack(pack);
      }
      store.set(PACKS, kept);
    });

    provide('plague-beast-dissection', {
      paralyzed: (lord: Being, caster: Being | undefined) =>
        lord.kind === LORD ? (paralyzed(lord as Creature, caster), true) : false,
      carve: carveWith,
      scissor,
      bandage,
    });

    api({
      reads: {
        dissections: {
          summary:
            'The plague beast lords held for dissection: where, who cut them open, and the seconds before they dissolve.',
          read: () =>
            engine
              .creaturesOfKind((kind) => kind === LORD)
              .filter((lord) => held(lord))
              .map((lord) => {
                const pack = innardsOf(lord);
                const main = pack ? organsOf(pack).find((one) => one.type === 'main') : undefined;
                return {
                  serial: lord.serial,
                  map: lord.map,
                  x: lord.x,
                  y: lord.y,
                  openedBy: typeof lord.data[OPENER] === 'number' ? lord.data[OPENER] : null,
                  secondsLeft: Math.max(
                    0,
                    Math.round(
                      Number(lord.data[HELD_AT]) + Number(lord.data[DEADLINE]) - engine.now(),
                    ),
                  ),
                  brainsPlaced: main?.brains ?? 0,
                  coreOpen: main?.opened ?? false,
                };
              }),
        },
      },
      events: {
        opened: 'A held plague beast lord was cut open: `lord` (serial) and who did it.',
        'core-taken':
          'A plague beast mutation core was cut free: `lord`, `core` (serial) and who took it.',
        dissolved:
          'A plague beast lord cut open dissolved: `lord` and `why` (time, bled, poison vein).',
      },
    });
  },
  {
    about:
      "The plague beast lord's dissection: held by Paralyze, cut open with a blade, its organs opened with scissors, its brains put in their receptacles and its wounds bandaged, for a plague beast mutation core.",
    since: 'lbr',
  },
);

export default [innards, innardsPack, mutationCore, dissection];
