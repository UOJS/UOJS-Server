import { item, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The mahjong game (Age of Shadows): a box (graphic 0xFAA) that opens the
 * client's own mahjong window, spoken in packet 0xDA both ways.
 *
 * Those within five paces double-click it to join. The first four take the
 * seats, in turn from the dealer's; whoever comes after watches. The first
 * to sit is the dealer. The table is 670 by 670: a wall of 136 tiles (each
 * of the 34 faces four times, shuffled), two high on each of its four sides;
 * the dealer's indicator with its wind, the wall break indicator, and two
 * dice. A player moves and turns tiles about the table, face up or down, but
 * never into or out of another player's hand (the strip along each side); a
 * tile with another on it does not move. A face-up tile in a player's hand
 * is seen by that player alone, unless they make their hand public, or the
 * dealer has turned on Spectator Vision, which shows every hand to those
 * watching. Each player has score sticks worth 30,000 to begin with, and may
 * give some to another seated player; scores are seen by their owner alone
 * unless the dealer shows them to all. Any player rolls the dice. The dealer
 * rebuilds the wall, shares the score sticks out evenly again, turns the
 * options on and off, moves the indicators, hands the deal to another
 * player, and relieves a player of their seat (the next who watches sits
 * down). Rebuilding the wall, and resetting the game, wait five seconds
 * after the last.
 *
 * A player who walks more than five paces off, whom a house no longer lets
 * use it, or who leaves the world, leaves the game: their seat and score are
 * kept for them to come back to, and the deal passes to the next player in
 * the game; one watching simply stops. When nobody plays, Reset Game on its
 * menu clears the seats and the scores and builds the wall afresh; in a
 * house the game is a secure thing, its Set Security (co-owners at first)
 * saying who may use it.
 *
 * The table, the seats and the scores are kept with the box, over a
 * restart; who is at the table at the moment, and who watches, are not.
 *
 * The client's window is the original client's: a client that has none (one
 * that ignores packet 0xDA) shows nothing.
 */

const GRAPHIC = 0x0faa;
const KIND = 'mahjong game';
const SEATS = 4;
const BASE_SCORE = 30000;
/** How far from the game, in paces, a player or one watching may be. */
const RANGE = 5;
/** Seconds between one rebuilding of the wall, or reset, and the next. */
const RESET_WAIT = 5;
/** The table's width and height, in the window's pixels. */
const TABLE = 670;
const FACES = 34;
const RESET_GAME = 3006162; // Reset Game

/** Up, left, down, right. */
type Direction = 0 | 1 | 2 | 3;
/** North, east, south, west. */
type Wind = 0 | 1 | 2 | 3;

/** A tile: its face (1 to 34), where it lies, how high in a pile, which way it is turned, and whether it is face up. */
type Tile = [face: number, x: number, y: number, level: number, direction: Direction, up: 0 | 1];

/** What is kept with the box. */
interface Board {
  tiles: Tile[];
  /** The dealer's indicator: where, which way, and the wind it shows. */
  dealer: [x: number, y: number, direction: Direction, wind: Wind];
  /** The wall break indicator. */
  wall: [x: number, y: number];
  dice: [number, number];
  /** Who sits in each seat, by serial; 0 for an empty one. */
  seats: number[];
  scores: number[];
  /** Whether each seat's hand is open to all. */
  open: boolean[];
  dealerAt: number;
  showScores: boolean;
  spectatorVision: boolean;
  /** When the game or its wall was last reset, in the world's seconds. */
  resetAt: number;
}

/** Who is at the table at the moment, and who watches: not kept. */
interface Live {
  inGame: boolean[];
  spectators: number[];
}

interface Game {
  thing: Thing;
  b: Board;
  live: Live;
  dirty: boolean;
}

interface Dim {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ---- the table's geometry -------------------------------------------------------

const tileDim = (x: number, y: number, direction: number): Dim =>
  direction === 0 || direction === 2 ? { x, y, w: 20, h: 30 } : { x, y, w: 30, h: 20 };
const dealerDim = (x: number, y: number, direction: number): Dim =>
  direction === 0 || direction === 2 ? { x, y, w: 40, h: 20 } : { x, y, w: 20, h: 40 };
const valid = (d: Dim): boolean => d.x >= 0 && d.y >= 0 && d.x + d.w <= TABLE && d.y + d.h <= TABLE;
const overlaps = (a: Dim, b: Dim): boolean =>
  a.x < b.x + b.w && a.y < b.y + b.h && a.x + a.w > b.x && a.y + a.h > b.y;

/** The seat whose hand a piece lies in, along the table's sides: 0 the top, 1 the right, 2 the bottom, 3 the left; -1 for none. */
function handArea(d: Dim): number {
  if (d.x + d.w > 150 && d.x < 520 && d.y < 35) return 0;
  if (d.x + d.w > 635 && d.y + d.h > 150 && d.y < 520) return 1;
  if (d.x + d.w > 150 && d.x < 520 && d.y + d.h > 635) return 2;
  if (d.x < 35 && d.y + d.h > 150 && d.y < 520) return 3;
  return -1;
}

const dimOf = (tile: Tile): Dim => tileDim(tile[1], tile[2], tile[4]);

/** The highest level of the tiles a piece would lie on; -1 for the bare table. */
function levelUnder(tiles: readonly Tile[], d: Dim, except = -1): number {
  let level = -1;
  tiles.forEach((tile, i) => {
    if (i !== except && tile[3] > level && overlaps(d, dimOf(tile))) level = tile[3];
  });
  return level;
}

/** The wall: the 136 tiles shuffled, seventeen along each side, two high, face down. */
function buildWalls(): Tile[] {
  const left: number[] = [];
  for (let face = 1; face <= FACES; face++) for (let i = 0; i < 4; i++) left.push(face);
  const next = (): number => left.splice(Math.floor(Math.random() * left.length), 1)[0]!;
  const tiles: Tile[] = [];
  const across = (x: number, y: number, level: number, direction: Direction): void => {
    for (let i = 0; i < 17; i++) tiles.push([next(), x + i * 20, y, level, direction, 0]);
  };
  const down = (x: number, y: number, level: number, direction: Direction): void => {
    for (let i = 0; i < 17; i++) tiles.push([next(), x, y + i * 20, level, direction, 0]);
  };
  across(165, 110, 0, 0);
  across(165, 115, 1, 0);
  down(530, 165, 0, 1);
  down(525, 165, 1, 1);
  across(165, 530, 0, 2);
  across(165, 525, 1, 2);
  down(110, 165, 0, 3);
  down(115, 165, 1, 3);
  return tiles;
}

const die = (): number => 1 + Math.floor(Math.random() * 6);

function freshBoard(now: number): Board {
  return {
    tiles: buildWalls(),
    dealer: [300, 300, 0, 0],
    wall: [335, 335],
    dice: [die(), die()],
    seats: Array<number>(SEATS).fill(0),
    scores: Array<number>(SEATS).fill(BASE_SCORE),
    open: Array<boolean>(SEATS).fill(false),
    dealerAt: 0,
    showScores: false,
    spectatorVision: false,
    resetAt: now - RESET_WAIT,
  };
}

/** The board kept with a box, set out the first time it is asked for. */
function boardOf(thing: Thing): Board {
  const kept = thing.data['mahjong'] as Board | undefined;
  if (kept && Array.isArray(kept.tiles) && kept.tiles.length === FACES * 4)
    return structuredClone(kept);
  const made = freshBoard(thing.engine.wallClock());
  thing.set('mahjong', made);
  // The box weighs five stones.
  thing.set('weight', 5);
  return structuredClone(made);
}

// ---- the packets (0xDA) -----------------------------------------------------------

/** A packet 0xDA about a game: its serial, a zero, and what it is; the length is filled in at the end. */
class Writer {
  private readonly bytes: number[];
  constructor(game: number, sub: number) {
    this.bytes = [0xda, 0, 0];
    this.u32(game).u8(0).u8(sub);
  }
  u8(n: number): this {
    this.bytes.push(n & 0xff);
    return this;
  }
  u16(n: number): this {
    return this.u8(n >> 8).u8(n);
  }
  u32(n: number): this {
    return this.u8(n >>> 24)
      .u8(n >>> 16)
      .u8(n >>> 8)
      .u8(n);
  }
  /** Text in a field of so many bytes, as plain ASCII, padded with zeros. */
  ascii(text: string, size: number): this {
    for (let i = 0; i < size; i++) {
      const code = i < text.length ? text.charCodeAt(i) : 0;
      this.u8(code > 0x7f ? 0x3f : code);
    }
    return this;
  }
  done(): Uint8Array {
    const length = this.bytes.length;
    this.bytes[1] = (length >> 8) & 0xff;
    this.bytes[2] = length & 0xff;
    return Uint8Array.from(this.bytes);
  }
}

/** 0x19: opens the window. */
const joinPacket = (game: number): Uint8Array => new Writer(game, 0x19).done();
/** 0x1A: closes it. */
const relievePacket = (game: number): Uint8Array => new Writer(game, 0x1a).done();

// ---- the system ---------------------------------------------------------------------

export interface Mahjong {
  /** Someone has double-clicked a game: they sit down, or watch. */
  join(thing: Thing, by: Being): void;
  /** A game's menu: Reset Game, for whoever may while nobody plays. */
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
}

const mahjong = system(
  'mahjong',
  ({ engine, shard, provide, onPacket, onLogout, onPlaced }) => {
    const lives = new Map<number, Live>();
    /** The games each player is at or watches, by their serial: to find them as they move or leave. */
    const atGames = new Map<number, Set<number>>();

    const note = (player: number, game: number, on: boolean): void => {
      const games = atGames.get(player) ?? new Set<number>();
      if (on) games.add(game);
      else games.delete(game);
      if (games.size > 0) atGames.set(player, games);
      else atGames.delete(player);
    };

    const isGame = (thing: Thing | undefined): thing is Thing =>
      thing?.exists === true && thing.kind === KIND;

    function open(thing: Thing): Game {
      let live = lives.get(thing.serial);
      if (!live) {
        live = { inGame: Array<boolean>(SEATS).fill(false), spectators: [] };
        lives.set(thing.serial, live);
      }
      return { thing, b: boardOf(thing), live, dirty: false };
    }

    /** Keeps what changed, and forgets a game nobody is at. */
    function close(g: Game): void {
      if (g.dirty && g.thing.exists) g.thing.set('mahjong', g.b);
      g.dirty = false;
      if (!g.live.inGame.some(Boolean) && g.live.spectators.length === 0)
        lives.delete(g.thing.serial);
    }

    /** Where the game is in the world: where it lies, or whoever carries it. */
    function whereIs(thing: Thing): { map: number; x: number; y: number } | undefined {
      let at: Thing | undefined = thing;
      while (at) {
        if (at.holder) return { map: at.holder.map, x: at.holder.x, y: at.holder.y };
        if (at.spot) return { map: at.map ?? 0, x: at.spot.x, y: at.spot.y };
        at = at.container;
      }
      return undefined;
    }

    const accessible = (by: Being, thing: Thing): boolean =>
      engine
        .service<{ lockedAccess(by: Being, thing: Thing): boolean }>('houses')
        ?.lockedAccess(by, thing) ?? true;

    const near = (by: Being, thing: Thing): boolean => {
      const at = whereIs(thing);
      return at !== undefined && by.map === at.map && by.distanceTo(at) <= RANGE;
    };

    const present = (serial: number): Being | undefined => {
      const being = shard.being(serial);
      return being?.connected ? being : undefined;
    };

    const inGamePlayer = (g: Game, seat: number): boolean =>
      seat >= 0 && seat < SEATS && g.b.seats[seat] !== 0 && g.live.inGame[seat] === true;
    const seatOf = (g: Game, who: Being): number => g.b.seats.indexOf(who.serial);
    const isInGame = (g: Game, who: Being): boolean => inGamePlayer(g, seatOf(g, who));
    const isDealer = (g: Game, who: Being): boolean =>
      g.b.seats[g.b.dealerAt] === who.serial && inGamePlayer(g, g.b.dealerAt);

    /** Those at the table, and those watching, who are still there to be told. */
    function audience(g: Game, players: boolean, spectators: boolean): Being[] {
      const list: Being[] = [];
      if (players)
        for (let seat = 0; seat < SEATS; seat++) {
          const being = inGamePlayer(g, seat) ? present(g.b.seats[seat]!) : undefined;
          if (being) list.push(being);
        }
      if (spectators)
        for (const serial of g.live.spectators) {
          const being = present(serial);
          if (being) list.push(being);
        }
      return list;
    }

    const tellAll = (g: Game, cliloc: number, args?: string): void => {
      for (const who of audience(g, true, true))
        who.tellCliloc(cliloc, undefined, args !== undefined ? { args } : undefined);
    };

    // ---- what is sent ----------------------------------------------------------------

    /** 0x02: the seats, as the one sent it sees them. */
    function playersPacket(g: Game, to: Being): Uint8Array {
      const { b } = g;
      const entries: { seat: number; serial: number; name: string; away: boolean }[] = [];
      for (let seat = 0; seat < SEATS; seat++) {
        const serial = b.seats[seat]!;
        if (serial !== 0)
          entries.push({
            seat,
            serial,
            name: shard.nameOf(serial) ?? '',
            away: !inGamePlayer(g, seat),
          });
        else if (b.showScores) entries.push({ seat, serial: 0, name: '', away: true });
      }
      const w = new Writer(g.thing.serial, 0x02).u8(0).u8(entries.length);
      for (const entry of entries) {
        const own = entry.serial !== 0 && entry.serial === to.serial;
        w.u32(entry.serial)
          .u8(entry.serial !== 0 && b.dealerAt === entry.seat ? 0x1 : 0x2)
          .u8(entry.seat)
          .u32(b.showScores || own ? b.scores[entry.seat]! : 0)
          .u16(0)
          .u8(0)
          .u8(b.open[entry.seat] ? 1 : 0)
          .ascii(entry.name, 30)
          .u8(entry.away ? 1 : 0);
      }
      return w.done();
    }

    /** 0x05: the options, the dice and the two indicators. */
    function generalPacket(g: Game): Uint8Array {
      const { b } = g;
      return new Writer(g.thing.serial, 0x05)
        .u16(0)
        .u8(0)
        .u8((b.showScores ? 0x1 : 0) | (b.spectatorVision ? 0x2 : 0))
        .u8(b.dice[0])
        .u8(b.dice[1])
        .u8(b.dealer[3])
        .u16(b.dealer[1])
        .u16(b.dealer[0])
        .u8(b.dealer[2])
        .u16(b.wall[1])
        .u16(b.wall[0])
        .done();
    }

    /** A tile's face as the one sent it may see it: 0 for one face down, or face up in another's hidden hand. */
    function faceFor(g: Game, tile: Tile, to: Being): number {
      if (!tile[5]) return 0;
      const hand = handArea(dimOf(tile));
      const seen =
        hand < 0 ||
        g.b.open[hand] === true ||
        g.b.seats[hand] === to.serial ||
        (g.b.spectatorVision && g.live.spectators.includes(to.serial));
      return seen ? tile[0] : 0;
    }

    const writeTile = (w: Writer, g: Game, number: number, to: Being): Writer => {
      const tile = g.b.tiles[number]!;
      return w
        .u8(number)
        .u8(faceFor(g, tile, to))
        .u16(tile[2])
        .u16(tile[1])
        .u8(tile[3])
        .u8(tile[4])
        .u8(tile[5] ? 0x10 : 0);
    };

    /** 0x04: every tile. */
    function tilesPacket(g: Game, to: Being): Uint8Array {
      const w = new Writer(g.thing.serial, 0x04).u16(g.b.tiles.length);
      for (let i = 0; i < g.b.tiles.length; i++) writeTile(w, g, i, to);
      return w.done();
    }

    /** 0x03: one tile. */
    const tilePacket = (g: Game, number: number, to: Being): Uint8Array =>
      writeTile(new Writer(g.thing.serial, 0x03), g, number, to).done();

    const sendPlayers = (g: Game, players: boolean, spectators: boolean): void => {
      for (const who of audience(g, players, spectators)) who.send(playersPacket(g, who));
    };
    const sendGeneral = (g: Game, players: boolean, spectators: boolean): void => {
      const packet = generalPacket(g);
      for (const who of audience(g, players, spectators)) who.send(packet);
    };
    const sendTiles = (g: Game, players: boolean, spectators: boolean): void => {
      for (const who of audience(g, players, spectators)) who.send(tilesPacket(g, who));
    };

    // ---- the seats -------------------------------------------------------------------

    const dealerChanged = (g: Game): void => {
      const dealer = g.b.seats[g.b.dealerAt]!;
      if (dealer !== 0) tellAll(g, 1062698, shard.nameOf(dealer) ?? ''); // ~1_name~ is assigned the dealer.
    };
    const exitMessage = (g: Game, serial: number): void => {
      const name = shard.nameOf(serial);
      if (name !== undefined) tellAll(g, 1062762, name); // ~1_name~ has left the game.
    };

    /** The deal passes to the next player in the game, if its dealer is not. */
    function updateDealer(g: Game, message: boolean): void {
      if (inGamePlayer(g, g.b.dealerAt)) return;
      for (let step = 1; step < SEATS; step++) {
        const seat = (g.b.dealerAt + step) % SEATS;
        if (inGamePlayer(g, seat)) {
          g.b.dealerAt = seat;
          g.dirty = true;
          if (message) dealerChanged(g);
          return;
        }
      }
    }

    /** The first empty seat, from the dealer's round. */
    function nextSeat(g: Game): number {
      for (let step = 0; step < SEATS; step++) {
        const seat = (g.b.dealerAt + step) % SEATS;
        if (g.b.seats[seat] === 0) return seat;
      }
      return -1;
    }

    function addPlayer(g: Game, who: Being, seat: number, sendJoin: boolean): void {
      g.b.seats[seat] = who.serial;
      g.live.inGame[seat] = true;
      g.dirty = true;
      note(who.serial, g.thing.serial, true);
      updateDealer(g, false);
      if (sendJoin) who.send(joinPacket(g.thing.serial));
      sendPlayers(g, true, true);
      who.send(generalPacket(g));
      who.send(tilesPacket(g, who));
      if (g.b.dealerAt === seat)
        tellAll(g, 1062773, who.name); // ~1_name~ has entered the game as the dealer.
      else tellAll(g, 1062772, who.name); // ~1_name~ has entered the game as a player.
    }

    function addSpectator(g: Game, who: Being): void {
      if (!g.live.spectators.includes(who.serial)) g.live.spectators.push(who.serial);
      note(who.serial, g.thing.serial, true);
      who.send(joinPacket(g.thing.serial));
      who.send(playersPacket(g, who));
      who.send(generalPacket(g));
      who.send(tilesPacket(g, who));
    }

    /** The first who watches takes an empty seat, and so on while there are seats. True if any did. */
    function updateSpectators(g: Game): boolean {
      let seated = false;
      while (g.live.spectators.length > 0) {
        const seat = nextSeat(g);
        if (seat < 0) break;
        const serial = g.live.spectators.shift()!;
        const who = present(serial);
        if (!who) {
          note(serial, g.thing.serial, false);
          continue;
        }
        addPlayer(g, who, seat, false);
        seated = true;
      }
      return seated;
    }

    /** One leaves the game: a player keeps the seat, one watching is gone. */
    function leaveSeat(g: Game, seat: number): void {
      g.live.inGame[seat] = false;
      note(g.b.seats[seat]!, g.thing.serial, false);
    }

    /**
     * Whoever is no longer at the table is taken from it: a character
     * deleted loses the seat; a player gone from the world, too far off or
     * no longer let use the game leaves it (their window closed, if they are
     * still there); one watching likewise.
     */
    function checkPlayers(g: Game, gone?: number): void {
      let removed = false;
      for (let seat = 0; seat < SEATS; seat++) {
        const serial = g.b.seats[seat]!;
        if (serial === 0) continue;
        if (shard.nameOf(serial) === undefined) {
          g.b.seats[seat] = 0;
          g.dirty = true;
          leaveSeat(g, seat);
          updateDealer(g, true);
          removed = true;
          continue;
        }
        if (!g.live.inGame[seat]) continue;
        const who = serial === gone ? undefined : present(serial);
        if (!who) {
          leaveSeat(g, seat);
          exitMessage(g, serial);
          updateDealer(g, true);
          removed = true;
        } else if (!g.thing.exists || !accessible(who, g.thing) || !near(who, g.thing)) {
          leaveSeat(g, seat);
          who.send(relievePacket(g.thing.serial));
          exitMessage(g, serial);
          updateDealer(g, true);
          removed = true;
        }
      }
      for (const serial of [...g.live.spectators]) {
        const who = serial === gone ? undefined : present(serial);
        const stays =
          who !== undefined && g.thing.exists && accessible(who, g.thing) && near(who, g.thing);
        if (stays) continue;
        g.live.spectators = g.live.spectators.filter((one) => one !== serial);
        note(serial, g.thing.serial, false);
        who?.send(relievePacket(g.thing.serial));
      }
      if (removed && !updateSpectators(g)) sendPlayers(g, true, true);
    }

    function join(thing: Thing, by: Being): void {
      if (!isGame(thing) || !by.isPlayer) return;
      if (!accessible(by, thing)) return by.tellCliloc(1061637); // You are not allowed to access this.
      if (!near(by, thing)) return by.tellCliloc(500446); // That is too far away.
      const g = open(thing);
      checkPlayers(g);
      const seat = seatOf(g, by);
      if (seat >= 0) addPlayer(g, by, seat, true);
      else {
        const free = nextSeat(g);
        if (free >= 0) addPlayer(g, by, free, true);
        else addSpectator(g, by);
      }
      close(g);
    }

    /** Back to the start: everyone sent away, the seats emptied, the scores even, the wall rebuilt. */
    function resetGame(g: Game, by: Being | undefined): void {
      const now = engine.wallClock();
      if (now - g.b.resetAt < RESET_WAIT) return;
      if (by) tellAll(g, 1062771, by.name); // ~1_name~ has reset the game.
      const relieve = relievePacket(g.thing.serial);
      for (const who of audience(g, true, true)) who.send(relieve);
      for (let seat = 0; seat < SEATS; seat++)
        if (g.b.seats[seat] !== 0) note(g.b.seats[seat]!, g.thing.serial, false);
      for (const serial of g.live.spectators) note(serial, g.thing.serial, false);
      const fresh = freshBoard(now);
      // The dice, and the dealer's options, are as they were.
      g.b = {
        ...fresh,
        dice: g.b.dice,
        showScores: g.b.showScores,
        spectatorVision: g.b.spectatorVision,
        resetAt: now,
      };
      g.live.inGame = Array<boolean>(SEATS).fill(false);
      g.live.spectators = [];
      g.dirty = true;
    }

    function resetWalls(g: Game): void {
      const now = engine.wallClock();
      if (now - g.b.resetAt < RESET_WAIT) return;
      g.b.resetAt = now;
      g.b.tiles = buildWalls();
      g.dirty = true;
      sendTiles(g, true, true);
      tellAll(g, 1062696); // The dealer rebuilds the wall.
    }

    // ---- what the window asks ----------------------------------------------------------

    /** What each request reads, after the game's serial, a zero and its own number (at 9 on). */
    type Handler = (g: Game, by: Being, view: DataView) => void;
    const need = (view: DataView, bytes: number): boolean => view.byteLength >= 9 + bytes;

    const requests: Record<number, Handler> = {
      // Leave the game.
      0x06: (g, by) => {
        const seat = seatOf(g, by);
        if (seat >= 0) {
          if (!g.live.inGame[seat]) return;
          leaveSeat(g, seat);
          exitMessage(g, by.serial);
          updateDealer(g, true);
          sendPlayers(g, true, true);
        } else if (g.live.spectators.includes(by.serial)) {
          g.live.spectators = g.live.spectators.filter((one) => one !== by.serial);
          note(by.serial, g.thing.serial, false);
        }
      },
      // Give points to another seat.
      0x0a: (g, by, view) => {
        if (!isInGame(g, by) || !need(view, 5)) return;
        const to = view.getUint8(9);
        const amount = view.getInt32(10);
        const from = seatOf(g, by);
        const toSerial = to < SEATS ? g.b.seats[to]! : 0;
        // Only points one has, and never fewer than one: a gift of less would take from the other.
        if (toSerial === 0 || amount <= 0 || g.b.scores[from]! < amount) return;
        g.b.scores[from] = g.b.scores[from]! - amount;
        g.b.scores[to] = g.b.scores[to]! + amount;
        g.dirty = true;
        if (g.b.showScores) sendPlayers(g, true, true);
        else {
          by.send(playersPacket(g, by));
          const receiver = present(toSerial);
          receiver?.send(playersPacket(g, receiver));
        }
        tellAll(g, 1062774, `${by.name}\t${shard.nameOf(toSerial) ?? ''}\t${amount}`); // ~1_giver~ gives ~2_reciever~ ~3_number~ points.
      },
      // Roll the dice.
      0x0b: (g, by) => {
        if (!isInGame(g, by)) return;
        g.b.dice = [die(), die()];
        g.dirty = true;
        sendGeneral(g, true, true);
        tellAll(g, 1062695, `${by.name}\t${g.b.dice[0]}\t${g.b.dice[1]}`); // ~1_name~ rolls the dice and gets a ~2_number~ and a ~3_number~!
      },
      // The dealer rebuilds the wall.
      0x0c: (g, by) => {
        if (isDealer(g, by)) resetWalls(g);
      },
      // The dealer shares the score sticks out evenly.
      0x0d: (g, by) => {
        if (!isDealer(g, by)) return;
        g.b.scores = Array<number>(SEATS).fill(BASE_SCORE);
        g.dirty = true;
        sendPlayers(g, true, g.b.showScores);
        tellAll(g, 1062697); // The dealer redistributes the score sticks evenly.
      },
      // The dealer hands the deal to another player in the game.
      0x0f: (g, by, view) => {
        if (!isDealer(g, by) || !need(view, 1)) return;
        const seat = view.getUint8(9);
        if (!inGamePlayer(g, seat)) return;
        g.b.dealerAt = seat;
        g.dirty = true;
        sendPlayers(g, true, true);
        dealerChanged(g);
      },
      // The dealer relieves a player of their seat.
      0x10: (g, by, view) => {
        if (!isDealer(g, by) || !need(view, 1)) return;
        const seat = view.getUint8(9);
        const serial = seat < SEATS ? g.b.seats[seat]! : 0;
        if (serial === 0 || serial === by.serial) return;
        const relieved = present(serial);
        if (g.live.inGame[seat]) relieved?.send(relievePacket(g.thing.serial));
        leaveSeat(g, seat);
        g.b.seats[seat] = 0;
        g.dirty = true;
        tellAll(g, 1062699, shard.nameOf(serial) ?? ''); // ~1_name~ is relieved from the game by the dealer.
        updateDealer(g, true);
        if (!updateSpectators(g)) sendPlayers(g, true, true);
      },
      // The dealer turns the score display and Spectator Vision on or off.
      0x11: (g, by, view) => {
        if (!isDealer(g, by) || !need(view, 4)) return;
        const options = view.getUint8(12);
        const showScores = (options & 0x1) !== 0;
        const spectatorVision = (options & 0x2) !== 0;
        if (showScores !== g.b.showScores) {
          g.b.showScores = showScores;
          g.dirty = true;
          if (showScores) sendPlayers(g, true, true);
          sendGeneral(g, true, true);
          tellAll(g, showScores ? 1062777 : 1062778); // The dealer has enabled / disabled score display.
        }
        if (spectatorVision !== g.b.spectatorVision) {
          g.b.spectatorVision = spectatorVision;
          g.dirty = true;
          sendGeneral(g, true, true);
          sendTiles(g, false, true);
          tellAll(g, spectatorVision ? 1062715 : 1062716); // The dealer has enabled / disabled Spectator Vision.
        }
      },
      // The dealer moves the wall break indicator.
      0x15: (g, by, view) => {
        if (!isDealer(g, by) || !need(view, 4)) return;
        const y = view.getInt16(9);
        const x = view.getInt16(11);
        if (!valid({ x, y, w: 20, h: 20 })) return;
        g.b.wall = [x, y];
        g.dirty = true;
        sendGeneral(g, true, true);
      },
      // A player opens or hides their hand.
      0x16: (g, by, view) => {
        if (!isInGame(g, by) || !need(view, 4)) return;
        const open = view.getUint8(12) !== 0;
        const seat = seatOf(g, by);
        if (g.b.open[seat] === open) return;
        g.b.open[seat] = open;
        g.dirty = true;
        sendTiles(g, true, !g.b.spectatorVision);
        by.tellCliloc(open ? 1062775 : 1062776); // Your hand is publicly viewable. / Your hand is not publicly viewable.
      },
      // A player moves, turns or flips a tile.
      0x17: (g, by, view) => {
        if (!isInGame(g, by) || !need(view, 14)) return;
        const number = view.getUint8(9);
        const tile = g.b.tiles[number];
        if (!tile) return;
        const direction = Math.min(view.getUint8(11), 3) as Direction;
        const up = view.getUint8(13) !== 0;
        const y = view.getInt16(19);
        const x = view.getInt16(21);
        const seat = seatOf(g, by);
        const to = tileDim(x, y, direction);
        const from = handArea(dimOf(tile));
        const into = handArea(to);
        if (
          levelUnder(g.b.tiles, dimOf(tile)) > tile[3] ||
          !valid(to) ||
          (from >= 0 && from !== seat) ||
          (into >= 0 && into !== seat)
        )
          return;
        g.b.tiles[number] = [
          tile[0],
          x,
          y,
          levelUnder(g.b.tiles, to, number) + 1,
          direction,
          up ? 1 : 0,
        ];
        g.dirty = true;
        for (const who of audience(g, true, true)) who.send(tilePacket(g, number, who));
      },
      // The dealer moves or turns their indicator, or changes its wind.
      0x18: (g, by, view) => {
        if (!isDealer(g, by) || !need(view, 6)) return;
        const direction = Math.min(view.getUint8(9), 3) as Direction;
        const wind = Math.min(view.getUint8(10), 3) as Wind;
        const y = view.getInt16(11);
        const x = view.getInt16(13);
        if (!valid(dealerDim(x, y, direction))) return;
        g.b.dealer = [x, y, direction, wind];
        g.dirty = true;
        sendGeneral(g, true, true);
      },
    };

    onPacket(0xda, (player, packet) => {
      if (packet.length < 9) return true;
      const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
      const thing = shard.thing(view.getUint32(3));
      const handler = requests[view.getUint8(8)];
      if (!isGame(thing)) return true;
      const g = open(thing);
      checkPlayers(g);
      handler?.(g, player, view);
      close(g);
      return true;
    });

    /** Someone at a game, or watching, has moved or left: each of their games looks again at who is there. */
    function recheck(serial: number, gone?: number): void {
      const games = atGames.get(serial);
      if (!games) return;
      for (const gameSerial of [...games]) {
        const thing = shard.thing(gameSerial);
        if (!isGame(thing)) {
          // The game itself is gone: its window with it.
          lives.delete(gameSerial);
          note(serial, gameSerial, false);
          if (gone === undefined) present(serial)?.send(relievePacket(gameSerial));
          continue;
        }
        const g = open(thing);
        checkPlayers(g, gone);
        close(g);
      }
    }

    onPlaced((player) => recheck(player.serial));
    onLogout(({ serial }) => recheck(serial, serial));

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!isGame(thing)) return [];
      const mayReset = (): boolean => {
        if (viewer.dead || !isGame(thing) || !accessible(viewer, thing)) return false;
        const g = open(thing);
        checkPlayers(g);
        const nobody = audience(g, true, false).length === 0;
        close(g);
        return nobody;
      };
      if (!mayReset()) return [];
      return [
        {
          cliloc: RESET_GAME,
          range: 18,
          run: () => {
            if (!mayReset()) return;
            const g = open(thing);
            resetGame(g, viewer);
            close(g);
          },
        },
      ];
    }

    const api: Mahjong = { join, thingMenu };
    provide('mahjong', api);
  },
  {
    about:
      "The mahjong game: the client's own mahjong window, for four players and those watching.",
    since: 'aos',
  },
);

const game = item(KIND, {
  graphic: GRAPHIC,
  everyOne: true,
  reach: RANGE,
  since: 'aos',
  onCreate: (thing) => void boardOf(thing),
  onUse: (thing, by) => thing.engine.service<Mahjong>('mahjong')?.join(thing, by),
  tooltip: (thing) => [
    {
      cliloc: (thing.data['mahjong'] as Board | undefined)?.spectatorVision
        ? 1062717 // Spectator Vision Enabled
        : 1062718, // Spectator Vision Disabled
    },
  ],
});

export default [mahjong, game];
