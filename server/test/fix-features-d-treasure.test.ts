import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The 3 December audit's treasure-map fixes: the dig's reach, the client's
 * own names (the facet and the finder on a click, not in the name), a dig
 * broken off by a skill used or a spell begun, a quest map's extra thing in
 * an Endless Journey chest too, and the official Remove the chest window.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SHOVEL = 0x0f39;

interface Hunts {
  make(
    into: Thing,
    level: number,
    facet: number,
    options?: { ej?: boolean; package?: string },
  ): Thing | undefined;
  decode(map: Thing, by: Being): void;
  beginDig(map: Thing, by: Being): void;
  looks(map: Thing): string | { cliloc: number; args?: string } | undefined;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
}

/** The test client's tiledata, with Publish 105's chests and bags as containers. */
function withNewArt(base: TileData): TileData {
  const containers = new Set([0xa304, 0xa306, 0xa308, 0xa32f, 0xa331, 0xa333]);
  return new Proxy(base, {
    get(target, key) {
      if (key === 'itemFlag')
        return (id: number) => (containers.has(id) ? 0x200000 : target.itemFlag(id));
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

async function field(era?: 'aos' | 'ej') {
  const s = scene();
  if (era === 'ej') {
    const terrain = testTerrain();
    s.world.tileData = withNewArt(terrain.data);
    s.world.map(0).tiles = terrain.tiles;
  }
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
          'bloodelemental',
          'daemon',
          'eldergazer',
          'lichlord',
          'poisonelemental',
          'mongbat',
          'ratman',
          'headlessone',
          'zombie',
          'grubber',
        ].map((kind) => [kind, { ...skeleton, name: `a ${kind}` }]),
      ),
    },
  };
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const hunts = s.world.services.get('treasure-maps') as unknown as Hunts;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const chests = (): ItemRecord[] =>
    [...s.world.items.all()].filter((i) => i.data?.kind === 'treasure chest');
  const hunter = s.person(1, 'Hunter', 36, 30, {
    [skill('Cartography')]: 100,
    [skill('Mining')]: 100,
  });
  s.give(hunter, SHOVEL);
  return { s, hunts, being, chests, hunter };
}

describe('treasure maps, as the audit of 3 December left them', () => {
  test('a spot more than six tiles from the digger is too far away; within six, the dig begins', async () => {
    const { s, hunts, being, chests, hunter } = await field();
    const map = hunts.make(being(hunter).pack!, 3, 0)!;
    withLuck(0, () => hunts.decode(map, being(hunter)));
    s.world.relocate(hunter, { map: 0, x: 20, y: 30, z: 0 });
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 40, y: 30 });
    assert.equal(s.clilocs(hunter).at(-1), 500446, 'That is too far away.');
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    assert.equal(chests().length, 0, 'no chest raised from afar');
    s.world.relocate(hunter, { map: 0, x: 36, y: 30, z: 0 });
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 40, y: 30 });
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    assert.equal(chests().length, 1, 'four tiles off, it rises');
  });

  test("a map is called by the client's names; a click adds its facet, and once found its finder", async () => {
    const { s, hunts, being, hunter } = await field();
    const map = hunts.make(being(hunter).pack!, 3, 0)!;
    assert.equal(map.name, 'a tattered, adeptly drawn treasure map', '1041513');
    assert.deepEqual(hunts.looks(map), {
      cliloc: 1041522,
      args: '#1041513\t \t#1041502',
    });
    withLuck(0, () => hunts.decode(map, being(hunter)));
    assert.equal(map.name, 'an adeptly drawn treasure map', '1041519');
    assert.deepEqual(hunts.looks(map), { cliloc: 1041519 });
    const six = hunts.make(being(hunter).pack!, 6, 0)!;
    assert.equal(six.name, 'a tattered, ingeniously drawn treasure map', '1063452');
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    assert.equal(map.data['completed'], true);
    assert.equal(map.name, 'an adeptly drawn treasure map', 'the finder is not in the name');
    assert.equal(hunts.looks(map), 'an adeptly drawn treasure map completed by Hunter');
  });

  test('a skill used while digging stops the dig without a word; before Endless Journey so does a spell begun', async () => {
    const { s, hunts, being, chests, hunter } = await field();
    const map = hunts.make(being(hunter).pack!, 3, 0)!;
    withLuck(0, () => hunts.decode(map, being(hunter)));
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 3; i++) s.clock.advance(1000);
    being(hunter).waitBeforeSkill(10);
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    assert.equal(chests().length, 0, 'no chest');
    assert.equal(map.data['completed'], undefined, 'the map not used up');
    // Again, and a spell begun.
    s.clock.advance(11_000);
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 3; i++) s.clock.advance(1000);
    assert.ok(being(hunter).cast('Night Sight'), 'the spell begun');
    for (let i = 0; i < 600; i++) s.clock.advance(50);
    assert.equal(chests().length, 0, 'the spell stopped it');
    assert.equal(map.data['completed'], undefined);
  });

  test("an Endless Journey quest map's chest holds the quest's thing besides its treasure", async () => {
    const { s, hunts, being, chests, hunter } = await field('ej');
    const map = hunts.make(being(hunter).pack!, 2, 0, { ej: true, package: 'warrior' })!;
    map.set('chest', [40, 30]);
    map.set('decoder', hunter.serial);
    map.set('chestAlso', 'stasis chamber activator');
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 35; i++) s.clock.advance(1000);
    const chest = chests()[0];
    assert.ok(chest, 'the chest has risen');
    assert.ok(
      s.scripts
        .thing(chest)
        .contents()
        .some((one) => one.kind === 'stasis chamber activator'),
      'with the activator',
    );
  });

  test("Remove the chest is the game's window: 240 square on 2620, the client's four lines, only its buttons close it", async () => {
    const { s, hunts, being, chests, hunter } = await field();
    const map = hunts.make(being(hunter).pack!, 1, 0)!;
    withLuck(0, () => hunts.decode(map, being(hunter)));
    hunts.beginDig(map, being(hunter));
    s.pick(hunter, { x: 38, y: 30 });
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    const chest = s.scripts.thing(chests()[0]!);
    const entry = hunts.thingMenu(being(hunter), chest).find((one) => one.cliloc === 3006149)!;
    entry.run();
    const packet = s.packets(hunter, 0xb0).at(-1);
    assert.ok(packet, 'the window is sent');
    const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    assert.match(layout, /\{ resizepic 30 0 2620 240 240 \}/);
    assert.match(layout, /\{ noclose \}/);
    for (const cliloc of [1048125, 1048126, 1048127, 1006045])
      assert.ok(layout.includes(String(cliloc)), `${cliloc} shown`);
    assert.match(layout, /\{ button 40 153 4005 4007 1 0 1 \}/);
    assert.match(layout, /\{ button 40 195 4005 4007 1 0 2 \}/);
  });
});
