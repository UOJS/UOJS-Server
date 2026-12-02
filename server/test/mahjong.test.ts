import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The mahjong game (Age of Shadows), driven as the client drives it: packet
 * 0xDA both ways. Each packet the server sends is read here as the original
 * client reads it: 0xDA, its whole length in two bytes (the client's table
 * has 0xDA as a packet of its own length), the game's serial, a zero, what
 * it is, and then that sub-packet's fields, which must fill it exactly.
 */

const u32 = (n: number): number[] => [
  (n >>> 24) & 0xff,
  (n >>> 16) & 0xff,
  (n >>> 8) & 0xff,
  n & 0xff,
];
const i16 = (n: number): number[] => [(n >> 8) & 0xff, n & 0xff];

/** A request from the client's window. */
function request(game: number, sub: number, ...body: number[]): Uint8Array {
  const length = 9 + body.length;
  return Uint8Array.from([0xda, length >> 8, length & 0xff, ...u32(game), 0, sub, ...body]);
}
/** Moving a tile: its number, the way it was and will be turned, face up or not, where it was and where it goes. */
const moveTile = (
  number: number,
  direction: number,
  up: boolean,
  x: number,
  y: number,
): number[] => [
  number,
  0,
  direction,
  0,
  up ? 1 : 0,
  ...i16(0),
  ...i16(0),
  0,
  ...i16(y),
  ...i16(x),
  0,
];

function header(p: Buffer, game: number, sub: number): void {
  assert.equal(p[0], 0xda);
  assert.equal(p.readUInt16BE(1), p.length, 'the length is the whole packet');
  assert.equal(p.readUInt32BE(3), game, "the game's serial");
  assert.equal(p[7], 0);
  assert.equal(p[8], sub);
}

interface Seat {
  serial: number;
  dealer: boolean;
  seat: number;
  score: number;
  open: boolean;
  name: string;
  away: boolean;
}
/** 0x02: a count, then 45 bytes for each seat listed. */
function readPlayers(p: Buffer, game: number): Seat[] {
  header(p, game, 0x02);
  assert.equal(p[9], 0);
  const count = p[10]!;
  assert.equal(p.length, 11 + 45 * count);
  return Array.from({ length: count }, (_, i) => {
    const at = 11 + 45 * i;
    assert.ok([1, 2].includes(p[at + 4]!), 'dealer 1, other 2');
    assert.equal(p.readUInt16BE(at + 10), 0);
    assert.equal(p[at + 12], 0);
    return {
      serial: p.readUInt32BE(at),
      dealer: p[at + 4] === 1,
      seat: p[at + 5]!,
      score: p.readInt32BE(at + 6),
      open: p[at + 13] === 1,
      name: p
        .subarray(at + 14, at + 44)
        .toString('latin1')
        .replace(/\0+$/, ''),
      away: p[at + 44] === 1,
    };
  });
}
/** 0x05: 25 bytes in all. */
function readGeneral(p: Buffer, game: number) {
  header(p, game, 0x05);
  assert.equal(p.length, 25);
  assert.equal(p.readUInt16BE(9), 0);
  assert.equal(p[11], 0);
  return {
    options: p[12]!,
    dice: [p[13]!, p[14]!],
    wind: p[15]!,
    dealer: { y: p.readInt16BE(16), x: p.readInt16BE(18), direction: p[20]! },
    wall: { y: p.readInt16BE(21), x: p.readInt16BE(23) },
  };
}
interface TileSeen {
  number: number;
  face: number;
  x: number;
  y: number;
  level: number;
  direction: number;
  up: boolean;
}
const readTileAt = (p: Buffer, at: number): TileSeen => {
  assert.ok([0, 0x10].includes(p[at + 8]!));
  return {
    number: p[at]!,
    face: p[at + 1]!,
    y: p.readInt16BE(at + 2),
    x: p.readInt16BE(at + 4),
    level: p[at + 6]!,
    direction: p[at + 7]!,
    up: p[at + 8] === 0x10,
  };
};
/** 0x04: a count in two bytes, then 9 bytes for each tile. */
function readTiles(p: Buffer, game: number): TileSeen[] {
  header(p, game, 0x04);
  const count = p.readUInt16BE(9);
  assert.equal(p.length, 11 + 9 * count);
  return Array.from({ length: count }, (_, i) => readTileAt(p, 11 + 9 * i));
}
/** 0x03: one tile, 18 bytes in all. */
function readTile(p: Buffer, game: number): TileSeen {
  header(p, game, 0x03);
  assert.equal(p.length, 18);
  return readTileAt(p, 9);
}

async function table() {
  const s = scene();
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const game = s.scripts.createItem('mahjong game', { kind: 'world', map: 0, x: 30, y: 30, z: 0 })!;
  assert.ok(game, 'a mahjong game is made by its name');
  const ann = s.person(1, 'Ann', 31, 30);
  const bob = s.person(2, 'Bob', 29, 30);
  const cat = s.person(3, 'Cat', 30, 31);
  const dan = s.person(4, 'Dan', 30, 29);
  const eve = s.person(5, 'Eve', 31, 31);
  const da = (who: Mobile): Buffer[] => s.packets(who, 0xda);
  const last = (who: Mobile, sub: number): Buffer | undefined =>
    da(who)
      .filter((p) => p[8] === sub)
      .at(-1);
  const send = (who: Mobile, sub: number, ...body: number[]): void =>
    void s.scripts.packet(who, 0xda, request(game.serial, sub, ...body));
  const board = () =>
    s.scripts.thing(game).data['mahjong'] as {
      tiles: [number, number, number, number, number, number][];
      seats: number[];
      scores: number[];
      dealerAt: number;
      dice: [number, number];
    };
  return { s, game, ann, bob, cat, dan, eve, da, last, send, board };
}

describe('the mahjong game', () => {
  test('four sit down and a fifth watches; each is sent the window, the seats, the table and the tiles', async () => {
    const { s, game, ann, bob, cat, dan, eve, da, last, board } = await table();
    // The wall: 136 tiles, each of the 34 faces four times, face down.
    const faces = board().tiles.map((tile) => tile[0]);
    assert.equal(faces.length, 136);
    for (let face = 1; face <= 34; face++)
      assert.equal(faces.filter((f) => f === face).length, 4, `face ${face}`);

    s.scripts.use(ann, game);
    assert.deepEqual(
      da(ann).map((p) => p[8]),
      [0x19, 0x02, 0x05, 0x04],
      'join, players, general, tiles',
    );
    header(da(ann)[0]!, game.serial, 0x19);
    assert.equal(da(ann)[0]!.length, 9);
    assert.deepEqual(readPlayers(last(ann, 0x02)!, game.serial), [
      { serial: 1, dealer: true, seat: 0, score: 30000, open: false, name: 'Ann', away: false },
    ]);
    const general = readGeneral(last(ann, 0x05)!, game.serial);
    assert.deepEqual(
      { ...general, dice: undefined },
      {
        options: 0,
        dice: undefined,
        wind: 0,
        dealer: { x: 300, y: 300, direction: 0 },
        wall: { x: 335, y: 335 },
      },
    );
    for (const d of general.dice) assert.ok(d >= 1 && d <= 6);
    const tiles = readTiles(last(ann, 0x04)!, game.serial);
    assert.equal(tiles.length, 136);
    assert.ok(
      tiles.every((tile) => tile.face === 0 && !tile.up),
      'every tile face down',
    );
    assert.deepEqual(tiles[0], {
      number: 0,
      face: 0,
      x: 165,
      y: 110,
      level: 0,
      direction: 0,
      up: false,
    });
    assert.deepEqual(tiles[17], {
      number: 17,
      face: 0,
      x: 165,
      y: 115,
      level: 1,
      direction: 0,
      up: false,
    });
    assert.deepEqual(tiles[34], {
      number: 34,
      face: 0,
      x: 530,
      y: 165,
      level: 0,
      direction: 1,
      up: false,
    });
    assert.equal(s.clilocs(ann).at(-1), 1062773, 'Ann has entered the game as the dealer.');

    s.scripts.use(bob, game);
    s.scripts.use(cat, game);
    s.scripts.use(dan, game);
    assert.equal(s.clilocs(ann).at(-1), 1062772, 'Dan has entered the game as a player.');
    assert.deepEqual(
      readPlayers(last(ann, 0x02)!, game.serial).map((seat) => [seat.name, seat.seat, seat.score]),
      [
        ['Ann', 0, 30000],
        ['Bob', 1, 0],
        ['Cat', 2, 0],
        ['Dan', 3, 0],
      ],
      "others' scores are hidden",
    );
    assert.deepEqual(board().seats, [1, 2, 3, 4]);

    // A fifth watches: the window, but no seat and no word to the table.
    const toldAnn = s.clilocs(ann).length;
    s.scripts.use(eve, game);
    assert.deepEqual(
      da(eve).map((p) => p[8]),
      [0x19, 0x02, 0x05, 0x04],
    );
    assert.equal(s.clilocs(ann).length, toldAnn);
    assert.equal(readPlayers(last(eve, 0x02)!, game.serial).length, 4);

    // Too far off, nobody joins.
    const far = s.person(6, 'Far', 40, 40);
    s.scripts.use(far, game);
    assert.equal(da(far).length, 0);
  });

  test('a tile is moved and turned face up into a hand; others see its back until the hand is made public', async () => {
    const { s, game, ann, bob, cat, dan, eve, last, send, board } = await table();
    for (const who of [ann, bob, cat, dan, eve]) s.scripts.use(who, game);
    const watcher = eve;

    // A tile under another does not move.
    send(ann, 0x17, ...moveTile(0, 0, true, 200, 0));
    assert.deepEqual(board().tiles[0]!.slice(1, 3), [165, 110]);
    // Nor into another's hand (Bob's, along the right side).
    send(ann, 0x17, ...moveTile(17, 1, true, 640, 300));
    assert.deepEqual(board().tiles[17]!.slice(1, 3), [165, 115]);
    // Nor off the table.
    send(ann, 0x17, ...moveTile(17, 0, true, 660, 300));
    assert.deepEqual(board().tiles[17]!.slice(1, 3), [165, 115]);

    // Into her own hand, along the top, face up.
    const face = board().tiles[17]![0];
    send(ann, 0x17, ...moveTile(17, 0, true, 200, 0));
    assert.deepEqual(board().tiles[17], [face, 200, 0, 0, 0, 1]);
    assert.deepEqual(readTile(last(ann, 0x03)!, game.serial), {
      number: 17,
      face,
      x: 200,
      y: 0,
      level: 0,
      direction: 0,
      up: true,
    });
    assert.equal(readTile(last(bob, 0x03)!, game.serial).face, 0, 'Bob sees only its back');
    assert.equal(readTile(last(watcher, 0x03)!, game.serial).face, 0, 'so does one watching');
    // Tile 0 is free now, and goes onto the table's middle face up: everyone sees it.
    send(bob, 0x17, ...moveTile(0, 0, true, 300, 400));
    assert.equal(readTile(last(ann, 0x03)!, game.serial).face, board().tiles[0]![0]);
    // Laid on it, another is a level higher, and the one beneath is held fast.
    send(bob, 0x17, ...moveTile(18, 0, false, 305, 405));
    assert.equal(board().tiles[18]![3], 1);
    send(bob, 0x17, ...moveTile(0, 0, true, 100, 400));
    assert.deepEqual(board().tiles[0]!.slice(1, 3), [300, 400]);

    // Ann makes her hand public: all are sent the tiles afresh, and see it.
    send(ann, 0x16, 0, 0, 0, 1);
    assert.equal(s.clilocs(ann).at(-1), 1062775, 'Your hand is publicly viewable.');
    assert.equal(readTiles(last(bob, 0x04)!, game.serial)[17]!.face, face);
    send(ann, 0x16, 0, 0, 0, 0);
    assert.equal(readTiles(last(bob, 0x04)!, game.serial)[17]!.face, 0);
    // Spectator Vision, from the dealer: one watching sees every hand.
    send(ann, 0x11, 0, 0, 0, 0x2);
    assert.equal(s.clilocs(watcher).at(-1), 1062715, 'The dealer has enabled Spectator Vision.');
    assert.equal(readGeneral(last(bob, 0x05)!, game.serial).options, 0x2);
    assert.equal(readTiles(last(watcher, 0x04)!, game.serial)[17]!.face, face);
    assert.deepEqual(
      s.scripts.thing(game).ownTooltip,
      [{ cliloc: 1062717 }],
      'Spectator Vision Enabled',
    );
  });

  test('points are given, scores shown and evened out; the dice are rolled; the deal is handed on', async () => {
    const { s, game, ann, bob, cat, last, send, board } = await table();
    for (const who of [ann, bob, cat]) s.scripts.use(who, game);
    send(ann, 0x0a, 1, ...u32(1000));
    assert.deepEqual(board().scores, [29000, 31000, 30000, 30000]);
    assert.equal(s.clilocs(cat).at(-1), 1062774, 'Ann gives Bob 1000 points.');
    assert.equal(readPlayers(last(bob, 0x02)!, game.serial)[1]!.score, 31000, 'Bob sees his own');
    // Never taking: nothing below one, nor more than one has, nor to an empty seat.
    send(ann, 0x0a, 1, ...u32(-5000));
    send(ann, 0x0a, 2, ...u32(40000));
    send(ann, 0x0a, 3, ...u32(10));
    assert.deepEqual(board().scores, [29000, 31000, 30000, 30000]);
    // Shown to all, by the dealer; then evened out.
    send(bob, 0x11, 0, 0, 0, 0x1);
    assert.equal(
      readGeneral(last(cat, 0x05)!, game.serial).options,
      0,
      'only the dealer sets the options',
    );
    send(ann, 0x11, 0, 0, 0, 0x1);
    assert.equal(s.clilocs(cat).at(-1), 1062777, 'The dealer has enabled score display.');
    assert.deepEqual(
      readPlayers(last(cat, 0x02)!, game.serial).map((seat) => seat.score),
      [29000, 31000, 30000, 30000],
      'an empty seat is listed too while scores are shown',
    );
    send(ann, 0x0d);
    assert.deepEqual(board().scores, [30000, 30000, 30000, 30000]);
    assert.equal(
      s.clilocs(bob).at(-1),
      1062697,
      'The dealer redistributes the score sticks evenly.',
    );

    withLuck(0.99, () => send(cat, 0x0b));
    assert.deepEqual(readGeneral(last(ann, 0x05)!, game.serial).dice, [6, 6]);
    assert.equal(s.clilocs(ann).at(-1), 1062695, 'Cat rolls the dice and gets a 6 and a 6!');

    // The dealer's indicator, and the wall break's, kept on the table.
    send(ann, 0x18, 1, 2, ...i16(100), ...i16(200));
    assert.deepEqual(readGeneral(last(bob, 0x05)!, game.serial).dealer, {
      x: 200,
      y: 100,
      direction: 1,
    });
    assert.equal(readGeneral(last(bob, 0x05)!, game.serial).wind, 2);
    send(ann, 0x15, ...i16(660), ...i16(10));
    assert.deepEqual(
      readGeneral(last(bob, 0x05)!, game.serial).wall,
      { x: 335, y: 335 },
      'not off the table',
    );
    send(ann, 0x15, ...i16(50), ...i16(60));
    assert.deepEqual(readGeneral(last(bob, 0x05)!, game.serial).wall, { x: 60, y: 50 });

    send(ann, 0x0f, 1);
    assert.equal(board().dealerAt, 1);
    assert.equal(s.clilocs(cat).at(-1), 1062698, 'Bob is assigned the dealer.');
    assert.deepEqual(
      readPlayers(last(cat, 0x02)!, game.serial).map((seat) => seat.dealer),
      [false, true, false, false],
    );
    send(ann, 0x0d);
    assert.equal(s.clilocs(cat).at(-1), 1062698, 'Ann is no longer the dealer');
  });

  test('the dealer rebuilds the wall, once in five seconds; Reset Game, when nobody plays, starts afresh', async () => {
    const { s, game, ann, bob, eve, last, send, board } = await table();
    s.scripts.use(ann, game);
    s.scripts.use(bob, game);
    const realNow = Date.now;
    let now = realNow() + 60_000;
    Date.now = () => now;
    try {
      send(ann, 0x17, ...moveTile(17, 0, true, 200, 0));
      send(bob, 0x0c);
      assert.deepEqual(board().tiles[17]!.slice(1, 3), [200, 0], 'not the dealer');
      send(ann, 0x0c);
      assert.deepEqual(board().tiles[17]!.slice(1, 3), [165, 115]);
      assert.equal(s.clilocs(bob).at(-1), 1062696, 'The dealer rebuilds the wall.');
      assert.equal(readTiles(last(bob, 0x04)!, game.serial)[17]!.x, 165);
      send(ann, 0x17, ...moveTile(17, 0, true, 200, 0));
      send(ann, 0x0c);
      assert.deepEqual(board().tiles[17]!.slice(1, 3), [200, 0], 'too soon');

      const trade = s.world.services.get('mahjong') as unknown as {
        thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run(): void }[];
      };
      const menu = () => trade.thingMenu(s.scripts.being(eve), s.scripts.thing(game));
      assert.deepEqual(menu(), [], 'not while anyone plays');
      send(ann, 0x0a, 1, ...u32(500));
      send(bob, 0x06);
      assert.equal(s.clilocs(ann).at(-1), 1062762, 'Bob has left the game.');
      assert.deepEqual(menu(), [], 'Ann still plays');
      send(ann, 0x06);
      const [reset] = menu();
      assert.equal(reset?.cliloc, 3006162, 'Reset Game');
      now += 5_000;
      reset!.run();
      assert.deepEqual(board().seats, [0, 0, 0, 0]);
      assert.deepEqual(board().scores, [30000, 30000, 30000, 30000]);
      assert.deepEqual(board().tiles[17]!.slice(1, 3), [165, 115]);
      // Ann comes back to a fresh game, and is its dealer again.
      s.scripts.use(ann, game);
      assert.deepEqual(
        readPlayers(last(ann, 0x02)!, game.serial).map((seat) => seat.name),
        ['Ann'],
      );
    } finally {
      Date.now = realNow;
    }
  });

  test('a player who walks off or leaves the world leaves the game; the deal passes on and one watching sits down', async () => {
    const { s, game, ann, bob, cat, dan, eve, last, send, board, da } = await table();
    for (const who of [ann, bob, cat, dan, eve]) s.scripts.use(who, game);
    // Ann, the dealer, walks off: her window is closed, she keeps her seat, and Bob deals.
    s.world.relocate(ann, { map: 0, x: 40, y: 30, z: 0 });
    header(last(ann, 0x1a)!, game.serial, 0x1a);
    assert.equal(last(ann, 0x1a)!.length, 9);
    assert.equal(board().dealerAt, 1);
    assert.equal(s.clilocs(bob).at(-1), 1062698, 'Bob is assigned the dealer.');
    assert.ok(s.clilocs(bob).includes(1062762), 'Ann has left the game.');
    const seats = readPlayers(last(cat, 0x02)!, game.serial);
    assert.deepEqual(
      seats.map((seat) => [seat.name, seat.away, seat.dealer]),
      [
        ['Ann', true, false],
        ['Bob', false, true],
        ['Cat', false, false],
        ['Dan', false, false],
      ],
    );
    // She comes back to her seat.
    s.world.relocate(ann, { map: 0, x: 31, y: 30, z: 0 });
    s.scripts.use(ann, game);
    assert.equal(board().seats[0], 1);
    assert.equal(readPlayers(last(ann, 0x02)!, game.serial)[0]!.away, false);

    // Dan leaves the world: his seat is kept, he is no longer at the table.
    dan.client = undefined;
    s.world.events.emit('player.leave', { serial: dan.serial, name: dan.name });
    assert.ok(s.clilocs(bob).includes(1062762));
    assert.equal(readPlayers(last(bob, 0x02)!, game.serial)[3]!.away, true);

    // The dealer relieves Dan of his seat: Eve, who watched, takes it.
    const before = da(eve).length;
    send(bob, 0x10, 3);
    assert.equal(
      s.clilocs(cat).includes(1062699),
      true,
      'Dan is relieved from the game by the dealer.',
    );
    assert.equal(board().seats[3], 5);
    assert.equal(s.clilocs(cat).at(-1), 1062772, 'Eve has entered the game as a player.');
    assert.deepEqual(
      da(eve)
        .slice(before)
        .map((p) => p[8]),
      [0x02, 0x05, 0x04],
      'no second window',
    );
    // A dealer may not relieve themselves.
    send(bob, 0x10, 1);
    assert.equal(board().seats[1], 2);
  });

  test('a game is kept over a restart: its table, seats and scores; nobody is at it', async () => {
    const { s, game, ann, bob, send, board } = await table();
    s.scripts.use(ann, game);
    s.scripts.use(bob, game);
    send(ann, 0x0a, 1, ...u32(250));
    send(ann, 0x17, ...moveTile(17, 0, true, 200, 0));
    const kept = board();
    const again = s.restart();
    const item: ItemRecord = again.world.items.get(game.serial)!;
    const data = again.scripts.thing(item).data['mahjong'] as typeof kept;
    assert.deepEqual(data.scores, kept.scores);
    assert.deepEqual(data.seats, [1, 2, 0, 0]);
    assert.deepEqual(data.tiles, kept.tiles);
    const back = again.enter(ann.serial);
    again.scripts.use(back, item);
    const seats = readPlayers(
      again
        .packets(back, 0xda)
        .filter((p) => p[8] === 0x02)
        .at(-1)!,
      game.serial,
    );
    assert.deepEqual(
      seats.map((seat) => [seat.name, seat.away, seat.score]),
      [
        ['Ann', false, 29750],
        ['Bob', true, 0],
      ],
    );
  });
});
