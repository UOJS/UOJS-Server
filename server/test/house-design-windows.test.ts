import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('house-design-windows');

/**
 * The windows of a house built to its own design (house-design.ts), on a
 * foundation raised by staff and made ready to design, so that no window of
 * the houses' own is among them: the commit confirmation, as the game sends
 * it; the sign's Customize page's hangers, posts and styles; a teleporter's Set Access; and the
 * notice that refuses customizing.
 */

const GOLD = 0x0eed;
const FOUNDATION = 0x13ec;
const DARK_WALL = 10;
const STEP = 0x0751;
const TELEPORTER = 0x181d;

/** multi.idx and multi.mul with a 7x7 foundation: its border alone, as the client's are. */
function multiFiles(): MultiData {
  const foundation: [number, number, number, number, number][] = [];
  for (let x = -3; x <= 3; x++)
    for (let y = -3; y <= 3; y++)
      if (Math.abs(x) === 3 || Math.abs(y) === 3) foundation.push([0x63, x, y, 0, 1]);
  const index = Buffer.alloc((FOUNDATION + 1) * 12);
  for (let i = 0; i <= FOUNDATION; i++) index.writeInt32LE(-1, i * 12);
  const data = Buffer.alloc(foundation.length * 16);
  foundation.forEach(([itemId, x, y, z, flags], i) => {
    data.writeUInt16LE(itemId, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  index.writeInt32LE(0, FOUNDATION * 12);
  index.writeInt32LE(data.length, FOUNDATION * 12 + 4);
  return MultiData.parse(index, data);
}

/** The test's tile data, with the walls of the design tool as tall as the client's. */
function withWalls(base: TileData | undefined): TileData {
  const walls = new Set([DARK_WALL, 0x63, 0x64, 0x65, 0x66]);
  const over = Object.create(base ?? null) as TileData;
  over.itemHeight = (id: number) => (walls.has(id) ? 20 : (base?.itemHeight(id) ?? 0));
  over.itemCalcHeight = (id: number) => (walls.has(id) ? 20 : (base?.itemCalcHeight(id) ?? 0));
  over.itemFlag = (id: number) => (walls.has(id) ? 0x10 | 0x40 : (base?.itemFlag(id) ?? 0));
  over.itemWeight = (id: number) => base?.itemWeight(id) ?? 0;
  over.itemQuality = (id: number) => base?.itemQuality(id) ?? 0;
  over.itemName = (id: number) => base?.itemName(id) ?? '';
  return over;
}

interface Design {
  founded(house: number, by: Being): void;
  command(who: Being, code: number, numbers: readonly number[]): void;
  signButtons(by: Being, house: number): { label: string; run: () => void }[];
  isDesigning(who: Being): boolean;
}

async function plot() {
  const s = scene();
  s.world.multis = multiFiles();
  s.world.tileData = withWalls(s.world.tileData);
  s.world.setEra('aos', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const being = (who: Mobile): Being => s.scripts.being(who);
  const design = (): Design => s.world.services.get('house-design') as unknown as Design;
  const owner = s.person(1, 'Owner', 40, 50);
  const houses = s.world.services.get('houses') as unknown as {
    build(by: Being, multi: number, name: string): { ok: boolean; text: string } | undefined;
  };
  assert.equal(houses.build(being(owner), FOUNDATION, 'a plot')?.ok, true);
  const house = [...s.world.houses.values()][0]!;
  design().founded(house.serial, being(owner));
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  /** Presses a button of the last window they were sent. */
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const run = (label: string): void => {
    const found = design()
      .signButtons(being(owner), house.serial)
      .find((one) => one.label === label);
    assert.ok(found, `the sign offers ${label}`);
    found.run();
  };
  return { s, owner, house, being, design, settle, press, run };
}

describe("the windows of a house built to its owner's design", () => {
  test('committing asks first, with the bank balance, the old value and the cost; too little in the bank, it is refused; a design smaller gives back', async () => {
    const { s, owner, house, being, design, settle, press, run } = await plot();
    run('Customize This House');
    assert.equal(design().isDesigning(being(owner)), true);
    design().command(being(owner), 0x06, [DARK_WALL, 0, -2]);
    design().command(being(owner), 0x06, [DARK_WALL, 1, -2]);
    // Nothing in the bank: the window says it cannot be paid for, and OKAY is refused.
    design().command(being(owner), 0x04, []);
    press(owner, 1); // OKAY
    await settle();
    assert.equal(s.clilocs(owner).at(-1), 1061903);
    assert.equal(design().isDesigning(being(owner)), true, 'still designing');
    // Cancelled, nothing is committed.
    being(owner).bankBox.add(GOLD, 5000);
    design().command(being(owner), 0x04, []);
    press(owner, 2); // CANCEL
    await settle();
    assert.equal(design().isDesigning(being(owner)), true);
    // With the gold, it is.
    design().command(being(owner), 0x04, []);
    press(owner, 1);
    await settle();
    assert.equal(design().isDesigning(being(owner)), false);
    assert.equal(being(owner).bankBox.gold, 5000 - 1000);
    // Two of its steps taken away: the window says what comes back.
    s.world.relocate(owner, { x: house.x, y: house.y + 1, z: 7 });
    run('Customize This House');
    design().command(being(owner), 0x05, [STEP, 1, 4, 0]);
    design().command(being(owner), 0x05, [STEP, 2, 4, 0]);
    design().command(being(owner), 0x04, []);
    press(owner, 1);
    await settle();
    assert.equal(s.clilocs(owner).at(-1), 1060397, 'deposited into the bank box');
  });

  test("the sign's Customize page: a hanger, a signpost over pages and a foundation style, each chosen from a page of the sign's own, by the game's numbers", async () => {
    const { s, owner, house, press } = await plot();
    const record = () =>
      s.world.scriptData.get('house-design')?.get(`foundation:${house.serial}`) as {
        hanger: number;
        post?: number;
        postGraphic: number;
        style: string;
      };
    const sign = s.scripts.engine.fittingsOf(house.serial).find((one) => one.graphic === 0x0bd2)!;
    assert.ok(sign, 'the sign');
    const customize = (): void => {
      s.world.relocate(owner, { map: 0, x: sign.spot!.x, y: sign.spot!.y + 1, z: 0 });
      s.scripts.use(owner, s.world.items.get(sign.serial)!);
      press(owner, 47); // CUSTOMIZE
    };
    // The hangers (66): the fifth, 1 + 15 x 4 + 7; the Customize page again.
    customize();
    press(owner, 66);
    assert.deepEqual(
      lastButtons(s, owner).slice(-6),
      [7, 22, 37, 52, 67, 82].map((id) => id + 1),
    );
    press(owner, 68);
    assert.equal(s.world.items.get(record().hanger)?.itemId, 2976);
    assert.ok(lastButtons(s, owner).includes(66), 'the Customize page again');
    // Closed, nothing changes.
    press(owner, 66);
    press(owner, 0);
    assert.equal(s.world.items.get(record().hanger)?.itemId, 2976);
    // The signposts (81), thirty over two of three pages before Mondain's Legacy: the seventeenth, on the second.
    customize();
    press(owner, 81);
    assert.equal(lastButtons(s, owner).filter((id) => (id - 1) % 15 === 14).length, 30);
    press(owner, 1 + 16 * 15 + 14);
    const post = s.world.items.get(record().post!);
    assert.equal(record().postGraphic, 466, 'the seventeenth post');
    assert.equal(post?.itemId, 466, 'standing under the sign');
    // The styles (96): Dark Wood, the first of five before Mondain's Legacy.
    customize();
    press(owner, 96);
    assert.equal(lastButtons(s, owner).filter((id) => (id - 1) % 15 === 8).length, 5);
    press(owner, 9);
    assert.equal(record().style, 'darkwood');
  });

  test("a teleporter's access level is set by the house's owner from its menu", async () => {
    const { s, owner, house, being, design, settle, press, run } = await plot();
    being(owner).bankBox.add(GOLD, 5000);
    run('Customize This House');
    design().command(being(owner), 0x06, [TELEPORTER, -2, -2]);
    design().command(being(owner), 0x06, [TELEPORTER, 2, 0]);
    design().command(being(owner), 0x04, []);
    press(owner, 1);
    await settle();
    const teleporter = s.scripts.engine
      .fittingsOf(house.serial)
      .find((one) => one.kind === 'house teleporter')!;
    assert.ok(teleporter);
    const menu = s.world.services.get('house-design') as unknown as {
      thingMenu(viewer: Being, thing: unknown): { cliloc: number; run(): void }[];
    };
    const stranger = s.person(2, 'Stranger', 30, 30);
    assert.deepEqual(menu.thingMenu(being(stranger), teleporter), [], "not another's");
    const choose = (button: number): void => {
      const entry = menu.thingMenu(being(owner), teleporter)[0]!;
      assert.equal(entry.cliloc, 6203);
      entry.run();
      press(owner, button);
    };
    // Owner Only, Co-Owners, Friends, Anyone.
    choose(4);
    assert.equal(s.clilocs(owner).at(-1), 1061281, 'Access level unchanged.');
    choose(3);
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    assert.equal(teleporter.data['level'], 'friend');
  });

  test('Customize This House is refused while vendors are rented out in the house', async () => {
    const { s, owner, being, design, run } = await plot();
    const vendors = s.world.services.get('player-vendors') as unknown as {
      rentedIn(house: number): boolean;
    };
    const rentedIn = vendors.rentedIn;
    vendors.rentedIn = () => true;
    try {
      run('Customize This House');
    } finally {
      vendors.rentedIn = rentedIn;
    }
    assert.equal(design().isDesigning(being(owner)), false);
    assert.equal(owner.gumps.size, 1, 'the notice');
  });
});

/** The numbers of the buttons of the last window someone was sent, in order. */
function lastButtons(s: ReturnType<typeof scene>, who: Mobile): number[] {
  const sent = s.packets(who, 0xb0).at(-1);
  assert.ok(sent, 'a window was sent');
  const length = sent.readUInt16BE(19);
  const layout = sent.subarray(21, 21 + length).toString('latin1');
  return [...layout.matchAll(/\{ button \d+ \d+ \d+ \d+ 1 0 (\d+) \}/g)].map((m) => Number(m[1]));
}
