import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOAT_TYPES } from '../scripts/game/world/_ships.ts';
import {
  accessListSheet,
  grantSheet,
  securitySheet,
  shipPlacementSheet,
} from '../scripts/game/world/boats.ts';
import { scene } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * High Seas' ship windows as the game draws them: the placement window's
 * four facings two by two, and the Passenger and Crew Manifest (Security
 * Settings, the access list and Grant Access, reached for a player from their
 * menu's Ship Access), with the game's words and button numbers.
 */

const layoutOf = (sheet: { canvas(): Parameters<typeof canvasLayout>[0] }): string =>
  canvasLayout(sheet.canvas(), undefined).layout.toString();
const linesOf = (sheet: { canvas(): Parameters<typeof canvasLayout>[0] }): string[] => [
  ...canvasLayout(sheet.canvas(), undefined).layout.lines,
];

const TOKUNO = BOAT_TYPES.find((type) => type.deed === 'tokuno ship deed')!;
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};
type Part = [itemId: number, x: number, y: number, z: number, flags: number];

function shipMultis(): Map<number, Part[]> {
  const multis = new Map<number, Part[]>();
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = -9; y <= 9; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579 + facing + stage * 10, 0, 0);
      fit(0x14fa, 2, -2, 7);
      fit(0x14fa, -2, -2, 7);
      fit(37650 + facing * 2 + stage * 10, 0, 7, 1);
      fit(37239 + facing * 10 + stage * 100, 0, 4);
      TOKUNO.cannons!.forEach(([x, y], i) => fit(37324 + i + facing * 10 + stage * 100, x, y));
      multis.set(0x30 + stage * 4 + facing, parts);
    }
  return multis;
}

function mulFiles(multis: Map<number, Part[]>): { index: Buffer; data: Buffer } {
  const top = Math.max(...multis.keys()) + 1;
  const index = Buffer.alloc(top * 12);
  for (let i = 0; i < top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of [...multis].sort((a, b) => a[0] - b[0])) {
    const data = Buffer.alloc(parts.length * 16);
    parts.forEach(([itemId, x, y, z, flags], i) => {
      data.writeUInt16LE(itemId, i * 16);
      data.writeInt16LE(x, i * 16 + 2);
      data.writeInt16LE(y, i * 16 + 4);
      data.writeInt16LE(z, i * 16 + 6);
      data.writeUInt32LE(flags, i * 16 + 8);
    });
    index.writeInt32LE(offset, id * 12);
    index.writeInt32LE(data.length, id * 12 + 4);
    chunks.push(data);
    offset += data.length;
  }
  return { index, data: Buffer.concat(chunks) };
}

function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

interface Boats {
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
  levelFor(ship: number, who: Being): string;
}

async function harbour(era: EraKey = 'hs') {
  const s = scene();
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  const { index, data } = mulFiles(shipMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const boats = () => s.world.services.get('boats') as unknown as Boats;
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    answerGump(m, serial, open.typeId, { button, switches: [], text: new Map() });
  };
  const access = (ship: number) =>
    (s.world.scriptData.get('boats')?.get(`boat:${ship}`) as { access?: Record<string, unknown> })
      .access;
  return { s, being, boats, press, access };
}

describe("High Seas' ship placement window", () => {
  test('a 220 by 170 frame, the words over a box, WEST and NORTH then SOUTH and EAST, numbered 1 to 4', () => {
    assert.equal(
      layoutOf(shipPlacementSheet()),
      [
        '{ resizepic 0 0 5054 220 170 }',
        '{ resizepic 10 10 3000 200 150 }',
        '{ xmfhtmlgump 20 20 180 70 1116329 1 0 }',
        '{ xmfhtmlgump 55 100 50 25 1116330 0 0 }{ button 20 100 4005 4007 1 0 1 }',
        '{ xmfhtmlgump 150 100 50 25 1116331 0 0 }{ button 115 100 4005 4007 1 0 2 }',
        '{ xmfhtmlgump 55 125 50 25 1116332 0 0 }{ button 20 125 4005 4007 1 0 3 }',
        '{ xmfhtmlgump 150 125 50 25 1116333 0 0 }{ button 115 125 4005 4007 1 0 4 }',
      ].join(''),
    );
    assert.deepEqual(shipPlacementSheet().canvas().at, [0, 0]);
  });

  test('each button is its facing: NORTH (2) faces north, EAST (4) east', async () => {
    const { s, being, press } = await harbour();
    for (const [button, facing, x, serial] of [
      [2, 0, 18, 1],
      [4, 1, 40, 2],
    ] as const) {
      // One ship to a captain: a captain for each.
      const captain = s.person(serial, `Captain ${serial}`, 3, 60 + serial);
      const deed = being(captain).give('tokuno ship deed', 1)!;
      s.scripts.use(captain, s.world.items.get(deed.serial)!);
      press(captain, button);
      s.pick(captain, { x, y: 30 });
      const ship = [...s.world.houses.values()].at(-1)!;
      assert.equal(
        (s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as { facing: number }).facing,
        facing,
      );
    }
  });
});

describe('the Passenger and Crew Manifest', () => {
  const head = { ship: 'The Gull', owner: 'Captain' };

  test("Security Settings: the head, who a party counts, the three accesses and their pages, as the game's", () => {
    const text = layoutOf(
      securitySheet(
        { public: 'passenger', party: 'none', partyCounts: 'leader', guild: 'officer' },
        head,
      ),
    );
    for (const part of [
      '{ resizepic 0 0 2620 320 385 }',
      '{ xmfhtmlgumpcolor 10 10 300 18 1149724 0 0 32751 }',
      '{ xmfhtmlgumpcolor 10 38 75 18 1149761 0 0 32767 }',
      '{ xmfhtmlgumpcolor 10 79 300 18 1149743 0 0 32767 }',
      // Never and When I am a Party Member pressable; When I am Party Leader in force.
      '{ button 55 97 4005 4007 1 0 1001 }',
      '{ gumppic 55 115 4006 }',
      '{ button 55 133 4005 4007 1 0 1003 }',
      '{ xmfhtmlgumpcolor 90 117 210 18 1149744 0 0 32767 }',
      // Public Access: its page, and the level in its colour.
      '{ xmfhtmlgumpcolor 10 158 125 18 1149731 0 0 32767 }',
      '{ button 140 156 4005 4007 0 2 0 }',
      '{ xmfhtmlgumpcolor 175 158 125 18 1149727 0 0 7423 }',
      '{ button 140 173 4005 4007 0 3 0 }',
      '{ button 140 191 4005 4007 0 4 0 }',
      '{ button 160 355 4005 4007 1 0 2000 }',
      '{ page 2 }{ resizepic 30 215 2620 190 130 }',
      // Public's page: N/A pressable (1100), PASSENGER in force, DENY ACCESS 1101.
      '{ button 40 243 4005 4007 1 0 1100 }',
      '{ gumppic 40 261 4006 }',
      '{ button 40 315 4005 4007 1 0 1101 }',
      '{ page 3 }{ resizepic 70 215 2620 190 130 }',
      '{ gumppic 80 243 4006 }',
      '{ button 80 279 4005 4007 1 0 1203 }',
      '{ page 4 }{ resizepic 110 215 2620 190 130 }',
      '{ gumppic 120 297 4006 }',
    ])
      assert.ok(text.includes(part), `${part}\nin ${text}`);
    assert.deepEqual(
      linesOf(
        securitySheet({ public: 'none', party: 'none', partyCounts: 'never', guild: 'none' }, {}),
      ),
      ['unnamed ship', 'Unknown'],
    );
  });

  test('the access list: each by name and level, ten to a page; MAIN MENU 1, the first on it 2', () => {
    const entries = Array.from({ length: 12 }, (_, i) => ({
      serial: 100 + i,
      name: `P${i}`,
      level: 'crew' as const,
    }));
    const text = layoutOf(accessListSheet(entries, head));
    for (const part of [
      '{ button 10 355 4005 4007 1 0 1 }',
      '{ xmfhtmlgumpcolor 45 357 100 18 1149777 0 0 32767 }',
      '{ page 1 }{ button 310 390 4005 4007 0 2 0 }{ button 10 79 4005 4007 1 0 2 }',
      '{ xmfhtmlgumpcolor 160 81 150 18 1149728 0 0 8167 }',
      '{ page 2 }{ button 270 390 4014 4016 0 1 0 }{ button 10 79 4005 4007 1 0 12 }',
    ])
      assert.ok(text.includes(part), `${part}\nin ${text}`);
  });

  test('Grant Access: the player, their level and what gives it; on the list or not; the levels 2 to 6, MAIN MENU 7, ACCESS LIST 8', () => {
    const text = layoutOf(
      grantSheet(
        {
          name: 'Friend',
          level: 'none',
          access: { public: 'denied', party: 'crew', guild: 'none' },
          inParty: true,
          inGuild: false,
        },
        head,
      ),
    );
    for (const part of [
      '{ xmfhtmlgumpcolor 10 79 125 18 1149763 0 0 32767 }',
      '{ xmfhtmlgumpcolor 140 97 160 18 1149725 0 0 24311 }',
      // Public: NO (deny access is no public access).
      '{ xmfhtmlgumpcolor 140 120 50 18 1149757 0 0 15855 }',
      // Party: YES, at CREW.
      '{ xmfhtmlgumpcolor 140 138 50 18 1149756 0 0 8167 }{ xmfhtmlgumpcolor 200 138 50 18 1149728 0 0 8167 }',
      '{ gumppic 65 197 4006 }{ xmfhtmlgumpcolor 100 199 200 18 1149775 0 0 15855 }',
      '{ button 65 215 4005 4007 1 0 2 }',
      '{ button 65 287 4005 4007 1 0 6 }',
      '{ button 10 355 4005 4007 1 0 7 }',
      '{ button 160 355 4005 4007 1 0 8 }',
    ])
      assert.ok(text.includes(part), `${part}\nin ${text}`);
    const listed = layoutOf(
      grantSheet(
        {
          name: 'Friend',
          level: 'officer',
          access: { public: 'none', party: 'none', guild: 'none' },
          inParty: false,
          inGuild: false,
        },
        head,
      ),
    );
    assert.ok(listed.includes('{ button 65 197 4005 4007 1 0 1 }'), 'REMOVE FROM LIST');
    assert.ok(listed.includes('{ gumppic 65 269 4006 }'), 'OFFICER in force');
  });

  test("from a player's menu, Ship Access: their level set, the list, Security Settings; only for the owner aboard", async () => {
    const { s, being, boats, press, access } = await harbour();
    const captain = s.person(1, 'Captain', 3, 60);
    const deed = being(captain).give('tokuno ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    press(captain, 2);
    s.pick(captain, { x: 18, y: 30 });
    const ship = [...s.world.houses.values()].at(-1)!.serial;
    const friend = s.person(2, 'Friend', 3, 61);
    const entry = () =>
      boats()
        .menu(being(captain), being(friend))
        .find((one) => one.cliloc === 1116566);
    assert.equal(entry(), undefined, 'not ashore');
    s.world.relocate(captain, { x: 18, y: 31, z: -5 });
    assert.equal(entry()?.range, 15, 'Ship Access, aboard');
    assert.equal(
      boats()
        .menu(being(friend), being(captain))
        .some((one) => one.cliloc === 1116566),
      false,
      'not for one who is not its owner',
    );
    entry()!.run();
    press(captain, 4); // CREW
    assert.deepEqual(access(ship)?.['list'], { [String(friend.serial)]: 'crew' });
    assert.equal(boats().levelFor(ship, being(friend)), 'crew');
    press(captain, 8); // ACCESS LIST
    press(captain, 2); // the friend
    press(captain, 1); // REMOVE FROM LIST: back to the list
    assert.deepEqual(access(ship)?.['list'], {});
    press(captain, 1); // MAIN MENU: Security Settings
    press(captain, 1102); // Public: PASSENGER
    assert.equal(access(ship)?.['public'], 'passenger');
    press(captain, 1003); // When I am a Party Member
    assert.equal(access(ship)?.['partyCounts'], 'members');
    assert.ok(captain.gumps.size > 0, 'shown again');
  });
});
