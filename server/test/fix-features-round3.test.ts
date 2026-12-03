import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { EraKey } from '../src/world/eras.ts';
import { leasingWindow } from '../scripts/game/features/new-magincia/_bazaar-windows.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The third pass over the 3 December audit's feature hand-offs: a perched
 * parrot named by a co-owner of its house, a treasure dig broken off by
 * something used, the bazaar's Stall Leasing buttons in the game's colours,
 * and the Strange Contraption in the Solen hives.
 */

// ---- a perched parrot's name -------------------------------------------------------------------

async function home() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('ml', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
  return { s, owner, being: s.scripts.being(owner) };
}

test("a perched parrot may be renamed by its house's owner, not by a stranger, and not outside a house", async () => {
  const { s, owner, being } = await home();
  const perchDeed = being.give('parrot perch', 1)!;
  s.scripts.use(owner, s.world.items.get(perchDeed.serial)!);
  s.pick(owner, { x: 40, y: 39 });
  const perch = [...s.world.items.all()]
    .map((one) => s.scripts.thing(one))
    .find((one) => one.data['parrotPerch'] === true && one.exists)!;
  const pet = being.give('pet parrot', 1)!;
  s.scripts.use(owner, s.world.items.get(pet.serial)!);
  s.pick(owner, s.world.items.get(perch.serial)!);
  const sat = s.scripts.engine.creatures().find((one) => one.kind === 'perchedparrot')!;
  assert.ok(sat, 'it sits');
  const parrot = s.scripts.being(s.world.mobiles.get(sat.serial)!);
  assert.equal(being.mayRename(parrot), true, 'the owner may');
  const stranger = s.scripts.being(s.person(2, 'Stranger', 41, 40));
  assert.equal(stranger.mayRename(parrot), false, 'a stranger may not');
  // One out in the open, in no house: nobody but staff.
  const loose = s.scripts.engine.makeCreature('perchedparrot', { map: 0, x: 10, y: 10, z: 0 }, 0)!;
  assert.equal(being.mayRename(s.scripts.being(s.world.mobiles.get(loose.serial)!)), false);
});

// ---- a treasure dig broken off by something used ---------------------------------------------

test('a treasure dig stops without a word when the digger uses something meanwhile', async () => {
  const s = scene();
  const skeleton = s.world.content.creatures['skeleton']!;
  s.world.content = {
    ...s.world.content,
    treasure: [{ x: 40, y: 30 }],
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(
        [
          'lich',
          'ogrelord',
          'dreadspider',
          'airelemental',
          'fireelemental',
          'mongbat',
          'ratman',
          'headlessone',
          'zombie',
        ].map((kind) => [kind, { ...skeleton, name: `a ${kind}` }]),
      ),
    },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const hunts = s.world.services.get('treasure-maps') as unknown as {
    make(into: Thing, level: number, facet: number): Thing | undefined;
    decode(map: Thing, by: Being): void;
    beginDig(map: Thing, by: Being): void;
  };
  const chests = (): ItemRecord[] =>
    [...s.world.items.all()].filter((i) => i.data?.kind === 'treasure chest');
  const hunter: Mobile = s.person(1, 'Hunter', 36, 30, {
    [SKILL_NAMES.indexOf('Cartography')]: 100,
    [SKILL_NAMES.indexOf('Mining')]: 100,
  });
  s.give(hunter, 0x0f39);
  const being = s.scripts.being(hunter);
  const map = hunts.make(being.pack!, 1, 0)!;
  withLuck(0, () => hunts.decode(map, being));
  hunts.beginDig(map, being);
  s.pick(hunter, { x: 38, y: 30 });
  for (let i = 0; i < 3; i++) s.clock.advance(1000);
  const before = s.clilocs(hunter).length;
  assert.ok(being.takeAction(), 'something used');
  for (let i = 0; i < 30; i++) s.clock.advance(1000);
  assert.equal(chests().length, 0, 'no chest');
  assert.equal(map.data['completed'], undefined, 'the map not used up');
  assert.equal(s.clilocs(hunter).length, before, 'nothing said');
  // Left alone, the same dig goes through.
  hunts.beginDig(map, being);
  s.pick(hunter, { x: 38, y: 30 });
  for (let i = 0; i < 30; i++) s.clock.advance(1000);
  assert.equal(map.data['completed'], true, 'dug up undisturbed');
});

// ---- the bazaar's Stall Leasing --------------------------------------------------------------

test("Stall Leasing's MY STALL LEASE and MY BID MATCHING are grey to the stall's renter and orange to anyone else, as the game draws them", () => {
  const GRAY = 0xc618;
  const ORANGE = 0x4100;
  const colourOf = (owner: boolean, cliloc: number): unknown =>
    (
      leasingWindow({
        stall: 'A-1',
        tenant: owner ? { you: true } : { none: true },
        days: 7,
        owner,
      }).parts.find((part) => (part as { cliloc?: number }).cliloc === cliloc) as { color?: number }
    ).color;
  for (const cliloc of [1150557, 1150540]) {
    assert.equal(colourOf(true, cliloc), GRAY, `${cliloc} to its renter`);
    assert.equal(colourOf(false, cliloc), ORANGE, `${cliloc} to another`);
  }
  assert.equal(colourOf(true, 1150556), ORANGE, 'MY STALL BID is orange to all');
});

// ---- the Strange Contraption -----------------------------------------------------------------

const AT = { x: 5668, y: 1925 };
const BIG = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
];
interface Contraption {
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  status(): {
    placed: { map: number; pieces: number }[];
    removedByStaff: boolean;
    waiting: { serial: number }[];
  };
  remove(byStaff?: boolean): number;
  place(byStaff?: boolean): number;
}

async function hives(era: EraKey) {
  const s = scene(BIG);
  // The plague beast lord's mutation core, a creature script's.
  for (const kind of await bestiary())
    if (kind.key === 'plague beast mutation core') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /contraption/i.test(String(one.where))),
    [],
  );
  s.clock.advance(1500);
  return s;
}
const piecesOf = (s: ReturnType<typeof scene>, map?: number): ItemRecord[] =>
  [...s.world.items.all()].filter(
    (one) =>
      one.place.kind === 'world' &&
      one.place.x >= AT.x - 1 &&
      one.place.x <= AT.x + 2 &&
      one.place.y >= AT.y - 1 &&
      one.place.y <= AT.y + 2 &&
      (map === undefined || one.place.map === map),
  );

test('before Age of Shadows there is no Strange Contraption', async () => {
  const s = await hives('lbr');
  assert.equal(piecesOf(s).length, 0);
  assert.equal(s.world.services.get('strange-contraption'), undefined);
});

test('from Age of Shadows the Strange Contraption stands whole on Felucca and Trammel, fixed, and once only over a restart', async () => {
  const s = await hives('aos');
  for (const map of [0, 1]) {
    const pieces = piecesOf(s, map);
    assert.equal(pieces.length, 20, `all twenty pieces on map ${map}`);
    assert.ok(
      pieces.every((one) => !s.scripts.thing(one).movable || s.scripts.thing(one).fixed),
      'none can be moved',
    );
    const lever = pieces.find((one) => one.itemId === 6434)!;
    assert.equal(s.scripts.thing(lever).name, 'a strange contraption');
    assert.ok(
      pieces.some((one) => one.itemId === 6039 && one.hue === 999),
      'the crystal, hued',
    );
  }
  const again = s.restart();
  await again.scripts.load(null);
  again.clock.advance(1500);
  assert.equal(piecesOf(again).length, 40, 'not placed twice');
  // Taken away by staff, it stays away; placed by staff, it is back.
  const service = again.world.services.get('strange-contraption') as unknown as Contraption;
  assert.equal(service.remove(true), 40);
  again.clock.advance(400_000);
  assert.equal(piecesOf(again).length, 0, 'stays away');
  assert.equal(service.place(true), 40);
  assert.equal(piecesOf(again).length, 40);
});

test('its book tells what it is for, within two tiles; its switch purifies the water for the three ingredients, 500 karma, once an hour', async () => {
  const s = await hives('aos');
  const service = s.world.services.get('strange-contraption') as unknown as Contraption;
  const m = s.person(1, 'Purifier', AT.x + 3, AT.y, {});
  const being = s.scripts.being(m);
  const book = piecesOf(s, 0).find((one) => one.itemId === 0x0ff4)!;
  const lever = s.scripts.thing(piecesOf(s, 0).find((one) => one.itemId === 6434)!);
  // The book, from afar and near.
  s.world.relocate(m, { map: 0, x: AT.x + 6, y: AT.y, z: 0 });
  s.scripts.use(m, book);
  assert.equal(s.clilocs(m).at(-1), 1019045, "I can't reach that.");
  s.world.relocate(m, { map: 0, x: AT.x + 3, y: AT.y + 2, z: 0 });
  s.scripts.use(m, book);
  const page = s.packets(m, 0xb0).at(-1);
  assert.ok(page, 'the page is shown');
  const layout = page.subarray(21, 21 + page.readUInt16BE(19)).toString('latin1');
  assert.match(layout, /\{ gumppic 0 0 500 \}/, 'an open book');
  assert.ok(layout.includes('1055141'), 'what the device is for');
  // The switch's menu, from sixteen tiles; thrown from more than two: out of reach.
  const menu = service.thingMenu(being, lever);
  assert.deepEqual(
    menu.map((one) => [one.cliloc, one.range]),
    [[3006190, 16]],
  );
  assert.deepEqual(service.thingMenu(being, s.scripts.thing(book)), [], 'only the switch has it');
  s.world.relocate(m, { map: 0, x: AT.x + 6, y: AT.y, z: 0 });
  menu[0]!.run();
  assert.equal(s.clilocs(m).at(-1), 1019045);
  s.world.relocate(m, { map: 0, x: AT.x + 3, y: AT.y, z: 0 });
  // Without the ingredients.
  assert.ok(being.give('plague beast mutation core', 1), 'a core');
  being.give('obsidian', 1);
  menu[0]!.run();
  assert.equal(s.clilocs(m).at(-1), 1055142, 'the brew is missing');
  // With all three (the brew in a bag in the pack).
  const bag = being.give('bag', 1)!;
  bag.add('moonfire brew', 1);
  const karma = Number(being.saved['karma'] ?? 0);
  menu[0]!.run();
  assert.equal(s.clilocs(m).at(-1), 1055143, 'it works');
  assert.equal(Number(being.saved['karma'] ?? 0), karma + 500);
  const left = [...s.world.items.all()].map((one) => s.scripts.thing(one).madeAs);
  for (const kind of ['plague beast mutation core', 'obsidian', 'moonfire brew'])
    assert.ok(!left.includes(kind), `${kind} taken`);
  // Again within the hour: too soon, whatever is carried.
  menu[0]!.run();
  assert.equal(s.clilocs(m).at(-1), 1060001);
  assert.equal(service.status().waiting.length, 1);
  s.clock.advance(3_601_000);
  menu[0]!.run();
  assert.equal(s.clilocs(m).at(-1), 1055142, 'an hour on, it may be thrown again');
});
