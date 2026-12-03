import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Canvas, CanvasPart, Thing } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOAT_TYPES } from '../scripts/game/world/_ships.ts';
import { cannonSheet, cannonSheetEj } from '../scripts/game/world/cannons.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('world-windows');

/**
 * The windows of ships, cannons, moongates, the fishmongers' orders and the
 * staff's Who, as a player is shown them and answers them: High Seas' ship
 * facing, Security Settings and its access list, Reset Security, dry docking,
 * abandoning and renaming; the cannons' windows of High Seas and Endless
 * Journey; the public moongates' list; a fishmonger's Quest Offer and
 * destroying its crate; and the players in the game. Each is held to the
 * golden `goldens/windows/world-windows.txt`.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const TOKUNO = BOAT_TYPES.find((type) => type.deed === 'tokuno ship deed')!;
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};
type Part = [itemId: number, x: number, y: number, z: number, flags: number];

/** A Tokuno galleon's twelve multis, and a boat of before's four (five tiles across, eleven long). */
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
  for (let facing = 0; facing < 4; facing++) {
    const parts: Part[] = [];
    for (let x = -2; x <= 2; x++)
      for (let y = -5; y <= 5; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
    multis.set(facing, parts);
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

/** Water at -5 everywhere, but grass at the west edge (x 0 to 6). */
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

interface Menus {
  menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
}

async function harbour(era: EraKey = 'hs') {
  const s = scene();
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  const { index, data } = mulFiles(shipMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.content = {
    ...s.world.content,
    regions: [
      { name: 'Covetous', map: 0, kind: 'dungeon', guarded: false, rects: [[0, 0, 7, 10]] },
    ],
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const press = (
    m: Mobile,
    button: number,
    switches: number[] = [],
    text: Record<number, string> = {},
  ): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    answerGump(m, serial, open.typeId, {
      button,
      switches,
      text: new Map(Object.entries(text).map(([k, v]) => [Number(k), v])),
    });
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  /** Puts a ship on the water from its deed, facing north (the second of West, North, South, East). */
  const launch = (m: Mobile, deed: string, at: { x: number; y: number }) => {
    const made = being(m).give(deed, 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, 2);
    s.pick(m, at);
    return [...s.world.houses.values()].at(-1)!;
  };
  const aboard = (m: Mobile, x: number, y: number) => s.world.relocate(m, { x, y, z: -5 });
  const run = (entries: { cliloc: number; run: () => void }[], cliloc: number): void => {
    const entry = entries.find((one) => one.cliloc === cliloc);
    assert.ok(entry, `${cliloc} is offered`);
    entry.run();
  };
  return { s, being, service, press, settle, launch, aboard, run };
}

describe("High Seas' ship windows", () => {
  test("a galleon's Security Settings, its access list, granting access and Reset Security", async () => {
    const { s, being, service, press, settle, launch, aboard, run } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    const pilot = s.world.mobilesInRange(0, 30, 30, 10).find((m) => m.npc)!;
    aboard(captain, 30, 31);
    const boats = (): Menus => service<Menus>('boats');
    const access = () =>
      (
        s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as {
          access?: Record<string, unknown>;
        }
      ).access;
    run(boats().menu(being(captain), being(pilot)), 1149786); // Security Settings
    press(captain, 1102); // Public: PASSENGER
    press(captain, 1003); // Party counts: When I am a Party Member (a new ship has Never)
    assert.equal(access()?.['public'], 'passenger');
    assert.equal(access()?.['partyCounts'], 'members');
    press(captain, 2000); // ACCESS LIST (nobody)
    press(captain, 1); // MAIN MENU
    const friend = s.person(2, 'Friend', 31, 31);
    aboard(friend, 31, 31);
    // Access is granted from the other's own menu, the owner standing on the ship.
    run(boats().menu(being(captain), being(friend)), 1116566); // Ship Access
    press(captain, 4); // CREW
    assert.deepEqual(access()?.['list'], { [String(friend.serial)]: 'crew' });
    press(captain, 8); // ACCESS LIST: the friend
    press(captain, 2); // the friend's row, to Grant Access
    press(captain, 3); // PASSENGER
    assert.deepEqual(access()?.['list'], { [String(friend.serial)]: 'passenger' });
    press(captain, 8); // ACCESS LIST
    press(captain, 2); // the friend's row
    press(captain, 1); // REMOVE FROM LIST
    assert.deepEqual(access()?.['list'], {});
    run(boats().menu(being(captain), being(pilot)), 1060700); // Reset Security
    await settle();
    press(captain, 2); // Cancel
    await settle();
    run(boats().menu(being(captain), being(pilot)), 1060700);
    await settle();
    press(captain, 1); // Okay
    await settle();
    // Renamed by its pilot; dry docked from ashore.
    run(boats().menu(being(captain), being(pilot)), 1111680); // Rename Ship
    await settle();
    press(captain, 1, [], { 1: 'The Gull' });
    await settle();
    assert.equal(
      (s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as { name?: string }).name,
      'The Gull',
    );
    s.world.relocate(captain, { x: 10, y: 30, z: 0 });
    s.world.relocate(friend, { x: 10, y: 31, z: 0 });
    service<{ setHits(ship: number, hits: number): void }>('boats').setHits(ship.serial, 100000);
    run(boats().menu(being(captain), being(pilot)), 1116520); // Dry Dock
    await settle();
    press(captain, 2); // Cancel
    await settle();
    assert.equal(s.world.houses.has(ship.serial), true, 'still on the water');
  });

  test('a harbor master abandons a ship, asked first', async () => {
    const { s, being, service, press, settle, launch, run } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    const master = s.npcs.spawn('harbormaster', { map: 0, x: 31, y: 60, z: 0 }, 0)!;
    run(service<Menus>('boats').menu(being(captain), being(master)), 1150110); // Abandon Ship
    await settle();
    press(captain, 2); // CANCEL
    await settle();
    assert.equal(s.clilocs(captain).at(-1), 1042021, 'Cancelled.');
  });
});

describe('the cannons', () => {
  async function engagement(era: EraKey) {
    const h = await harbour(era);
    const captain = h.s.person(1, 'Captain', 18, 60, { [skill('Mining')]: 100 });
    const ours = h.launch(captain, 'tokuno ship deed', { x: 18, y: 30 });
    h.aboard(captain, 19, 27);
    const deploy = (deed: string): ItemRecord => {
      const made = h.being(captain).give(deed, 1)!;
      h.s.scripts.use(captain, h.s.world.items.get(made.serial)!);
      h.s.pick(captain, { x: 20, y: 27 });
      const serial = h.service<{ of(ship: number): number[] }>('cannons').of(ours.serial)[0];
      assert.ok(serial, 'deployed');
      return h.s.world.items.get(serial)!;
    };
    return { ...h, captain, deploy };
  }

  test("High Seas': CLEAN, CHARGE, LOAD and PRIME, each told as it goes", async () => {
    const { s, being, press, captain, deploy } = await engagement('hs');
    const cannon = deploy('light ship cannon deed');
    s.scripts.use(captain, cannon);
    press(captain, 1); // CLEAN
    press(captain, 2); // CHARGE: no powder
    being(captain).give('light powder charge', 1);
    press(captain, 2);
    s.clock.advance(1600);
    press(captain, 0);
  });

  test("Endless Journey's: PREP, and the window as the cannon stands", async () => {
    const { s, being, press, captain, deploy } = await engagement('ej');
    const cannon = deploy('culverin deed');
    s.scripts.use(captain, cannon);
    press(captain, 1); // PREP, with no ramrod
    s.clock.advance(4100);
    being(captain).give('ramrod', 1);
    s.scripts.use(captain, cannon);
    press(captain, 0);
  });
});

describe("the cannons' windows in every state", () => {
  /** What the client is sent of a window: its layout and lines, where it opens, its kind. */
  const sent = (canvas: Canvas) => {
    const { layout } = canvasLayout(canvas, undefined);
    return {
      layout: layout.toString(),
      lines: [...layout.lines],
      at: canvas.at,
      kind: canvas.kind,
    };
  };

  test("High Seas': as the window was drawn by hand, for every step done or not", () => {
    // The window as it was drawn by hand, before it was drawn from a view.
    const old = (v: {
      position: number;
      cleaned: boolean;
      charged: boolean;
      ammo?: number;
      primed: boolean;
      canLight: boolean;
      actions: number[];
    }): Canvas => {
      const [white, green, red] = [0xffffff, 5057, 28776];
      const loaded = v.ammo !== undefined;
      const label = (y: number, cliloc: number, color: number, args?: string) => ({
        x: 45,
        y,
        cliloc,
        width: 100,
        height: 16,
        color,
        ...(args ? { args } : {}),
      });
      return {
        width: 300,
        height: 200,
        frame: 2620,
        kind: 0x4361,
        at: [50, 50],
        parts: [
          { x: 0, y: 10, cliloc: 1149614 + v.position, width: 300, height: 16, color: 21758 },
          label(40, 1149626, white),
          label(60, v.charged ? 1149629 : 1149630, white),
          label(80, loaded ? 1149629 : 1149635, white),
          label(100, !v.primed ? 1149637 : v.canLight ? 1149638 : 1149629, white),
          { ...label(40, v.cleaned ? 1149627 : 1149628, v.cleaned ? green : red), x: 150 },
          { ...label(60, v.charged ? 1149631 : 1149632, v.charged ? green : red), x: 150 },
          loaded
            ? { ...label(80, 1114057, green, `#${v.ammo}`), x: 150 }
            : { ...label(80, 1149636, red), x: 150 },
          { ...label(100, v.primed ? 1149640 : 1149639, v.primed ? green : red), x: 150 },
          ...(['clean', 'charge', 'load', 'prime'] as const).map((button, i): CanvasPart => ({
            x: 10,
            y: 40 + i * 20,
            button,
            art: [0xfa5, 0xfa7],
            id: i + 1,
          })),
          ...v.actions
            .slice()
            .reverse()
            .map((cliloc, i) => ({
              x: 10,
              y: 170 - i * 16,
              cliloc,
              width: 285,
              height: 20,
              color: i === 0 ? 29315 : 12684,
            })),
        ],
      };
    };
    for (const bits of Array.from({ length: 32 }, (_, n) => n)) {
      const view = {
        position: bits % 7,
        cleaned: (bits & 1) > 0,
        charged: (bits & 2) > 0,
        ...((bits & 4) > 0 ? { ammo: 1095804 } : {}),
        primed: (bits & 8) > 0,
        canLight: (bits & 16) > 0,
        actions: [1149653, 1149646, 1149649, 1149652].slice(0, bits % 5),
      };
      assert.deepEqual(sent(cannonSheet(view).canvas()), sent(old(view)), `state ${bits}`);
    }
  });

  test("Endless Journey's: as the window was drawn by hand, readied or not", () => {
    const old = (v: {
      position: number;
      ready: boolean;
      charged: boolean;
      ammo?: number;
      primed: boolean;
      actions: number[];
    }): Canvas => {
      const [white, gold, green, red] = [0x7fff, 0x7fe7, 0x1fe7, 0x7ce7];
      const line = (x: number, y: number, cliloc: number, color: number, args?: string) => ({
        x,
        y,
        cliloc,
        width: x === 10 ? 230 : 115,
        height: 18,
        color,
        ...(args ? { args } : {}),
      });
      const button = (y: number, name: string, id: number): CanvasPart => ({
        x: 10,
        y,
        button: name,
        art: [0xfa5, 0xfa7],
        id,
      });
      return {
        width: 250,
        height: 175,
        frame: 0x6db,
        kind: 0x4362,
        at: [100, 100],
        parts: [
          line(10, 10, 1149614 + v.position, 0x3dff),
          { ...line(115, 35, 1158934, gold), width: 70 },
          ...(v.ready
            ? [
                button(35, 'unload', 8),
                { ...line(45, 35, 1149985, white), width: 70 },
                button(89, 'fire', 6),
                { ...line(45, 89, 1149638, white), width: 70 },
              ]
            : [button(35, 'prep', 1), { ...line(45, 35, 1158890, white), width: 70 }]),
          line(115, 53, v.charged ? 1149631 : 1149632, v.charged ? green : red),
          v.ammo !== undefined
            ? line(115, 71, 1114057, green, `#${v.ammo}`)
            : line(115, 71, 1149636, red),
          line(115, 89, v.primed ? 1149640 : 1149639, v.primed ? green : red),
          ...v.actions.map((cliloc, i) =>
            line(10, 112 + i * 18, cliloc, i === v.actions.length - 1 ? gold : 0x3def),
          ),
        ],
      };
    };
    for (const bits of Array.from({ length: 16 }, (_, n) => n)) {
      const view = {
        position: bits % 7,
        ready: (bits & 1) > 0,
        charged: (bits & 2) > 0,
        ...((bits & 4) > 0 ? { ammo: 1095804 } : {}),
        primed: (bits & 8) > 0,
        actions: [1149641, 1149646, 1149652].slice(0, bits % 4),
      };
      assert.deepEqual(sent(cannonSheetEj(view).canvas()), sent(old(view)), `state ${bits}`);
    }
  });
});

describe('the public moongates', () => {
  test('every gate of every open facet; one chosen', async () => {
    const s = scene();
    s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
    for (const [id, name] of ['Trammel', 'Ilshenar', 'Malas', 'Tokuno', 'TerMur'].entries())
      s.world.maps.set(id + 1, {
        id: id + 1,
        name,
        fileIndex: id + 1,
        width: 7168,
        height: 4096,
        tiles: undefined,
      });
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const m = s.person(1, 'M', 1336, 1998);
    const gate = s.world.items.create(0x0f6c, { kind: 'world', map: 0, x: 1336, y: 1997, z: 0 });
    s.world.items.setData(gate, { kind: 'public moongate' });
    s.scripts.use(m, gate);
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    // OKAY with Trammel's Moonglow (Felucca's page is first, where the gate stands; Trammel's second).
    answerGump(m, serial, open.typeId, { button: 1, switches: [100], text: new Map() });
    assert.deepEqual([m.map, m.x, m.y], [1, 4467, 1283]);
  });
});

describe("a fishmonger's order", () => {
  test('its Quest Offer accepted; its crate destroyed, asked first', async () => {
    const s = scene();
    s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        fishmonger: s.world.content.creatures['skeleton']!,
      },
    };
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const britain = s.scripts.engine.makeCreature(
      'fishmonger',
      { map: 0, x: 1482, y: 1754, z: 0 },
      0,
    )!;
    s.scripts.engine.makeCreature('fishmonger', { map: 0, x: 4406, y: 1049, z: 0 }, 0);
    const fisher = s.person(1, 'Fisher', 1483, 1754, { [skill('Fishing')]: 50 });
    const hold = being(fisher).drop(0x0e75, 1)!;
    s.world.services.set('boats', {
      status: () => ({
        ships: [{ serial: 999, owner: 1, map: 0, x: 1490, y: 1760, sort: 'galleon' }],
      }),
      holdOf: () => hold.serial,
    } as never);
    const fishing = s.world.services.get('professional-fishing') as unknown as {
      talk(by: Being, monger: Being): void;
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
    };
    const press = (button: number): void => {
      const [serial, open] = [...fisher.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'a window is open');
      s.answer(fisher, serial, open.typeId, button);
    };
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    withLuck(0, () => fishing.talk(being(fisher), britain));
    press(1); // Accept
    withLuck(0, () => fishing.talk(being(fisher), britain));
    press(1); // Close
    const crate = hold.contents().find((thing) => thing.kind === 'fishing crate')!;
    fishing.thingMenu(being(fisher), crate)[0]!.run();
    await settle();
    press(2); // Cancel
    await settle();
    assert.equal(crate.exists, true);
    fishing.thingMenu(being(fisher), crate)[0]!.run();
    await settle();
    press(1); // Okay
    await settle();
    assert.equal(crate.exists, false, 'destroyed');
  });
});

describe('the players in the game', () => {
  test('[who: each with where they are', async () => {
    const s = scene();
    await s.scripts.load(null);
    const gm = s.person(1, 'Staff', 30, 30);
    gm.accessLevel = 2;
    for (const [n, name] of ['Zed', 'Anna', 'Moss'].entries()) s.person(2 + n, name, 40 + n, 30);
    assert.equal(s.scripts.command(gm, '[who'), true);
    const [serial, open] = [...gm.gumps.entries()].at(-1)!;
    s.answer(gm, serial, open.typeId, 0);
  });
});
