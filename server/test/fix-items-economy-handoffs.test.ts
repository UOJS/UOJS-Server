import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, EraKey, Thing, TooltipLine } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { SLAYERS } from '../scripts/game/items/_slayers.ts';
import { draw, heldIn, potionIn, setHeld } from '../scripts/game/items/potion-keg.ts';
import { FLOOR, SIGN, DOOR_CLOSED, TEST_HOUSE, WALL, testTerrain } from './support/terrain.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The second pass's hand-offs to items and economy: the loot packs'
 * instrument that slays, Cancel Protection on one's own menu, the guards'
 * judgement of murderers greying a shopkeeper's Buy and Sell, a perched
 * parrot's age, a keg drawn on from outside, water from the Ultima Store's
 * well, metal tub and wash basin, and the broadsword that carves.
 */

/** The loot instruments' graphics: drums, harp, lap harp, lute, tambourine, tambourine with tassels. */
const INSTRUMENTS = [0x0e9c, 0x0eb1, 0x0eb2, 0x0eb3, 0x0e9d, 0x0e9e];
const [TASSEL, FLUTE] = [0x0e9e, 0x2805];

async function world(era: EraKey, s: Scene = scene()) {
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  return { s, being, thing, service, ground };
}

/** A creature's body, as the fight leaves it: what it was. */
const body = (w: Awaited<ReturnType<typeof world>>, creature: string): Thing => {
  const corpse = w.thing(w.ground(0x0e75, 10, 10));
  corpse.set('creature', creature);
  return corpse;
};

type Maker = { instrument(into: Thing, killer?: Being): Thing | undefined };

describe("the loot packs' instrument that slays", () => {
  test('before Age of Shadows: one of the six, a slayer by the creature it lay in, silver for any other', async () => {
    const w = await world('t2a');
    const maker = w.service<Maker>('magic-items');
    // A lich's body holds the slayers of orcs, ogres, trolls and their like.
    const made = maker.instrument(body(w, 'lich'));
    assert.ok(made, 'an instrument');
    assert.ok(INSTRUMENTS.includes(made.graphic), made.name);
    const repond = SLAYERS.get('ogre trashing')?.group;
    assert.ok(
      repond && SLAYERS.get(String(made.data['slayer']))?.group === repond,
      String(made.data['slayer']),
    );
    assert.equal(made.data['quality'], undefined, 'of plain quality');
    const rabbit = maker.instrument(body(w, 'rabbit'));
    assert.equal(rabbit?.data['slayer'], 'silver');
    // The last of the list: no bamboo flute before Samurai Empire.
    const last = withLuck(0.999, () => maker.instrument(body(w, 'orc')));
    assert.equal(last?.graphic, TASSEL);
  });

  test('from Age of Shadows any slayer, whatever the creature; the bamboo flute among them from Samurai Empire', async () => {
    const aos = await world('aos');
    const made = aos.service<Maker>('magic-items').instrument(body(aos, 'rabbit'));
    assert.ok(made && SLAYERS.has(String(made.data['slayer'])), String(made?.data['slayer']));
    // Its tooltip says which.
    const lines = aos
      .service<{ item(t: Thing): TooltipLine[] }>('tooltips')
      .item(made)
      .map((line) => line.cliloc);
    assert.ok(
      lines.includes(SLAYERS.get(String(made.data['slayer']))!.slayer.title),
      String(lines),
    );
    const last = withLuck(0.999, () =>
      aos.service<Maker>('magic-items').instrument(body(aos, 'orc')),
    );
    assert.equal(last?.graphic, TASSEL, 'no flute in Age of Shadows');
    const se = await world('se');
    const flute = withLuck(0.999, () =>
      se.service<Maker>('magic-items').instrument(body(se, 'orc')),
    );
    assert.equal(flute?.graphic, FLUTE);
    assert.ok(SLAYERS.has(String(flute?.data['slayer'])));
  });
});

/** The entries of the last context menu sent: each number and whether it may be chosen. */
function lastMenu(s: Scene, who: Mobile): { cliloc: number; enabled: boolean }[] {
  const packet = s
    .packets(who, 0xbf)
    .filter((one) => one.readUInt16BE(3) === 0x14)
    .at(-1);
  assert.ok(packet, 'a context menu');
  const count = packet.readUInt8(11);
  // The older layout: position, number less 3,000,000, flags; the newer: the whole number, position, flags.
  const old = packet.readUInt16BE(5) === 1;
  return Array.from({ length: count }, (_, i) =>
    old
      ? {
          cliloc: 3_000_000 + packet.readUInt16BE(14 + i * 6),
          enabled: (packet.readUInt16BE(16 + i * 6) & 1) === 0,
        }
      : {
          cliloc: packet.readUInt32BE(12 + i * 8),
          enabled: (packet.readUInt16BE(18 + i * 8) & 1) === 0,
        },
  );
}

type Trade = { showMenu(viewer: Being, serial: number): void };

describe("the menus of one's self and a shopkeeper", () => {
  test("Cancel Protection is on a protected player's own menu", async () => {
    const w = await world('se');
    const [knight, ward] = [w.s.person(1, 'Knight', 30, 30), w.s.person(2, 'Ward', 31, 30)];
    w.service<{ award(who: Being, virtue: string, amount: number): boolean }>('virtues').award(
      w.being(knight),
      'justice',
      21000,
    );
    w.s.world.virtueRequest?.(knight, knight.serial, 109, []);
    w.s.pick(knight, ward);
    const [serial, open] = [...ward.gumps.entries()].at(-1)!;
    w.s.answer(ward, serial, open.typeId, 1); // Yes
    w.service<Trade>('trade').showMenu(w.being(ward), ward.serial);
    assert.ok(
      lastMenu(w.s, ward).some((entry) => entry.cliloc === 3006157),
      'Cancel Protection',
    );
  });

  test("a murderer finds a guarded town's shopkeeper's Buy and Sell greyed; a faction's own shopkeeper's are not", async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Lawful', guarded: true, rects: [[0, 0, 30, 30]] }],
    };
    const w = await world('aos', s);
    const killer = s.person(1, 'Killer', 20, 20);
    const shop = w.s.scripts.engine.makeCreature('provisioner', { map: 0, x: 21, y: 20, z: 0 }, 0)!;
    const faction = w.s.scripts.engine.makeCreature(
      'factionreagentvendor',
      { map: 0, x: 20, y: 21, z: 0 },
      0,
    )!;
    const trade = w.service<Trade>('trade');
    const greyed = (serial: number): boolean[] => {
      trade.showMenu(w.being(killer), serial);
      return lastMenu(s, killer)
        .filter((entry) => entry.cliloc === 3006103 || entry.cliloc === 3006104)
        .map((entry) => !entry.enabled);
    };
    assert.deepEqual(greyed(shop.serial), [false, false], 'an innocent is served');
    killer.kills = 5;
    assert.deepEqual(greyed(shop.serial), [true, true], 'Buy and Sell greyed');
    assert.deepEqual(
      greyed(faction.serial),
      [false, false],
      "a faction's shopkeeper trades with anyone",
    );
    // Staff are always served.
    killer.accessLevel = 2;
    assert.deepEqual(greyed(shop.serial), [false, false]);
  });
});

describe('a perched parrot', () => {
  test("its tooltip says how many weeks old it is, from Mondain's Legacy", async () => {
    const w = await world('ml');
    const made = w.s.scripts.engine.makeCreature(
      'perchedparrot',
      { map: 0, x: 20, y: 20, z: 0 },
      0,
    )!;
    made.data['birth'] = Date.now() - 3 * 7 * 86_400_000 - 60_000;
    const lines = w.service<{ being(who: Being): TooltipLine[] }>('tooltips').being(made);
    assert.ok(
      lines.some((line) => line.cliloc === 1072627 && line.args === '3'),
      JSON.stringify(lines),
    );
  });
});

describe('a potion keg drawn on', () => {
  test('draw takes from it, and its name and weight follow; too many is refused', async () => {
    const w = await world('aos');
    const p = w.s.person(1, 'P', 20, 20);
    const keg = w.being(p).give('potion keg', 1)!;
    setHeld(keg, 'greater heal potion', 2);
    assert.equal(keg.name, 'a keg of greater heal potions');
    assert.equal(draw(keg, 3), false, 'not that many');
    assert.equal(heldIn(keg), 2);
    assert.equal(draw(keg, 1, w.being(p)), true);
    assert.equal(heldIn(keg), 1);
    assert.equal(keg.data['weight'], 20);
    assert.equal(draw(keg, 1), true);
    assert.equal(potionIn(keg), undefined);
    assert.equal(keg.name, 'a specially lined keg for potions');
  });
});

/** The test house made wide: floor nine tiles each way from its centre, walled round, its door on the south. */
function wideHouse(radius = 9): { index: Buffer; data: Buffer } {
  const parts: [number, number, number, number, number][] = [[1, 0, 0, 0, 0]];
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++) {
      parts.push([FLOOR, x, y, 0, 1]);
      const edge = Math.abs(x) === radius || Math.abs(y) === radius;
      if (edge && !(x === 0 && y === radius)) parts.push([WALL, x, y, 0, 1]);
    }
  parts.push([DOOR_CLOSED, 0, radius, 0, 0], [SIGN, radius, radius + 1, 0, 0]);
  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([id, x, y, z, flags], i) => {
    data.writeUInt16LE(id, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  const index = Buffer.alloc((TEST_HOUSE + 1) * 12);
  for (let i = 0; i <= TEST_HOUSE; i++) index.writeInt32LE(-1, i * 12);
  index.writeInt32LE(0, TEST_HOUSE * 12);
  index.writeInt32LE(data.length, TEST_HOUSE * 12 + 4);
  return { index, data };
}

type Beverages = {
  stateOf(thing: Thing): { drink?: string; quantity: number } | undefined;
  fill(thing: Thing, drink: string, quantity: number): void;
};

describe("water from the Ultima Store's pieces", () => {
  async function home() {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = wideHouse();
    s.world.multis = MultiData.parse(index, data);
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    const w = await world('ej', s);
    const pat = s.person(1, 'Pat', 48, 50);
    const deed = w.being(pat).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 48, y: 40 });
    const house = [...s.world.houses.values()][0]!;
    s.world.relocate(pat, { x: house.x, y: house.y, z: 0 });
    const beverages = w.service<Beverages>('beverages');
    /** An empty pitcher in Pat's pack, used and aimed at something. */
    const pitcher = (): Thing => {
      const one = w.being(pat).give(0x0ff6, 1)!;
      beverages.fill(one, 'water', 0);
      return one;
    };
    const fillFrom = (vessel: Thing, from: ItemRecord): void => {
      s.scripts.use(pat, s.world.items.get(vessel.serial)!);
      s.pick(pat, from);
    };
    const at = (dx: number, dy: number) => ({ map: 0, x: house.x + dx, y: house.y + dy, z: 0 });
    return { ...w, pat, house, beverages, pitcher, fillFrom, at };
  }

  test('the wishing well, aimed at, fills an empty vessel once it is locked down', async () => {
    const w = await home();
    const farm = w.being(w.pat).give('decorative farm set', 1)!;
    const well = farm.contents().find((one) => one.kind === 'decorative wishing well')!;
    well.place(w.at(0, 1));
    const vessel = w.pitcher();
    vessel.set('poison', 2);
    w.fillFrom(vessel, w.s.world.items.get(well.serial)!);
    assert.equal(w.s.clilocs(w.pat).at(-1), 1114298, 'must be locked down');
    assert.equal(w.beverages.stateOf(vessel)?.quantity, 0);
    well.set('lockedDown', w.pat.serial);
    w.fillFrom(vessel, w.s.world.items.get(well.serial)!);
    assert.equal(w.s.clilocs(w.pat).at(-1), 1010089, 'You fill the container with water.');
    assert.equal(w.beverages.stateOf(vessel)?.drink, 'water');
    assert.equal(w.beverages.stateOf(vessel)?.quantity, 5);
    assert.equal(vessel.data['poison'], undefined, 'no poison in it');
  });

  test('a metal tub never runs dry', async () => {
    const w = await home();
    const tub = w.s.world.items.create(0xa4e0, { kind: 'world', ...w.at(1, 0) });
    for (let i = 0; i < 3; i++) {
      const vessel = w.pitcher();
      w.fillFrom(vessel, tub);
      assert.equal(w.beverages.stateOf(vessel)?.drink, 'water');
      assert.equal(w.beverages.stateOf(vessel)?.quantity, 5);
    }
    assert.equal(w.s.clilocs(w.pat).at(-1), 1010089);
  });

  test('a wash basin holds five of water poured into it, looks full while it has any, gives it out, and keeps it over a restart', async () => {
    const w = await home();
    const made = w.s.world.items.create(41645, { kind: 'world', ...w.at(-1, 0) });
    const basin = {
      serial: made.serial,
      get data() {
        return w.s.world.items.get(made.serial)?.data;
      },
      get itemId() {
        return w.s.world.items.get(made.serial)?.itemId;
      },
    } as ItemRecord;
    // Empty, it gives nothing and says nothing.
    const mug = w.pitcher();
    w.fillFrom(mug, basin);
    assert.equal(w.beverages.stateOf(mug)?.quantity, 0);
    assert.equal(w.s.clilocs(w.pat).at(-1), 500837, 'nothing said after "Fill from what?"');
    // Wine does not go in.
    const wine = w.pitcher();
    w.beverages.fill(wine, 'wine', 5);
    w.s.scripts.use(w.pat, w.s.world.items.get(wine.serial)!);
    w.s.pick(w.pat, basin);
    assert.equal(w.s.clilocs(w.pat).at(-1), 500846, "Can't pour it there.");
    // Water does, up to five.
    const water = w.pitcher();
    w.beverages.fill(water, 'water', 3);
    w.s.scripts.use(w.pat, w.s.world.items.get(water.serial)!);
    w.s.pick(w.pat, basin);
    assert.equal(basin.data?.props?.['quantity'], 3);
    assert.equal(basin.itemId, 41647, 'it looks full');
    assert.equal(w.beverages.stateOf(water)?.quantity, 0);
    w.beverages.fill(water, 'water', 5);
    w.s.scripts.use(w.pat, w.s.world.items.get(water.serial)!);
    w.s.pick(w.pat, basin);
    assert.equal(basin.data?.props?.['quantity'], 5);
    assert.equal(w.beverages.stateOf(water)?.quantity, 3, 'only what there was room for');
    w.s.scripts.use(w.pat, w.s.world.items.get(water.serial)!);
    w.s.pick(w.pat, basin);
    assert.equal(w.s.clilocs(w.pat).at(-1), 500848, 'already full');
    // Over a restart it keeps what it holds.
    const after = w.s.restart();
    await after.scripts.load(null);
    const kept = after.world.items.get(basin.serial)!;
    const held = (): unknown =>
      (after.world.items.get(made.serial)?.data?.props as Record<string, unknown> | undefined)?.[
        'quantity'
      ];
    assert.equal(held(), 5);
    assert.equal(kept.itemId, 41647);
    // A mug of five drawn from it empties it, without a word.
    const pat = after.enter(w.pat.serial);
    const bev = after.world.services.get('beverages') as unknown as Beverages;
    const empty = after.scripts.being(pat).give(0x0ff6, 1)!;
    bev.fill(empty, 'water', 0);
    const words = after.clilocs(pat).length;
    after.scripts.use(pat, after.world.items.get(empty.serial)!);
    after.pick(pat, kept);
    assert.equal(bev.stateOf(empty)?.quantity, 5);
    assert.equal(held(), undefined);
    assert.equal(after.world.items.get(made.serial)?.itemId, 41645, 'empty again');
    assert.ok(!after.clilocs(pat).slice(words).includes(1010089));
  });
});

describe('a broadsword', () => {
  test('is a blade for carving by its kind, and is still called a broadsword', async () => {
    const w = await world('aos');
    const p = w.s.person(1, 'P', 20, 20);
    const sword = w.being(p).give(0x0f5e, 1)!;
    assert.equal(sword.kind, 'blade');
    // A kind for every one of a graphic gives no name of its own: the sword keeps the client's.
    assert.notEqual(sword.name, 'blade');
    assert.equal(sword.clientName, w.s.scripts.engine.clientNameOf(0x0f5e));
  });
});
