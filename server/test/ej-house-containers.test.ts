import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { LUNA_BANKER, type LunaTrashCan } from '../scripts/game/world/luna-trash-can.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Endless Journey's Publish 106 in houses: a secure container's Relocate
 * Container, the Alliance Members security level, and the Luna bank's trash
 * can.
 */

const CHEST = 0x0e42;

async function home(era: EraKey = 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  s.world.traits = ((traits) => (graphic: number) =>
    graphic === CHEST ? { layer: 0, container: true, stackable: false } : traits(graphic))(
    s.world.traits.bind(s.world),
  );
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 39, y: 39, z: 0 });
  /** Secures the chest, at a level by its row in the window (1 Owner Only). */
  const secure = async (who: Mobile, row: number): Promise<void> => {
    s.say(who, 'I wish to secure this');
    s.pick(who, chest);
    await settle();
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, row);
  };
  return { s, owner, chest, secure, settle };
}

describe('Publish 106: containers in houses', () => {
  test("a secure container's Relocate Container moves it within the house, no longer secure", async () => {
    const h = await home();
    await h.secure(h.owner, 1);
    const thing = h.s.scripts.thing(h.chest);
    assert.equal(thing.data['secure'], 'owner');
    const houses = h.s.world.services.get('houses') as unknown as {
      thingMenu(viewer: unknown, thing: unknown): { cliloc: number; run(): void }[];
    };
    const being = h.s.scripts.being(h.owner);
    const entry = houses.thingMenu(being, thing).find((one) => one.cliloc === 1159158);
    assert.ok(entry, 'Relocate Container');
    // A stranger is offered nothing.
    const stranger = h.s.person(2, 'Stranger', 41, 40);
    assert.equal(
      houses.thingMenu(h.s.scripts.being(stranger), thing).some((one) => one.cliloc === 1159158),
      false,
    );
    entry.run();
    assert.ok(h.s.clilocs(h.owner).includes(1159160));
    h.s.pick(h.owner, { x: 41, y: 39 });
    assert.ok(h.s.clilocs(h.owner).includes(1159159));
    assert.deepEqual([thing.spot?.x, thing.spot?.y], [41, 39]);
    assert.equal(thing.data['secure'], undefined);
    assert.equal(thing.fixed, false);
    assert.ok(h.s.events.some((one) => one.type === 'house.container.relocated'));
  });

  test('none before Endless Journey', async () => {
    const h = await home('tol');
    await h.secure(h.owner, 1);
    const houses = h.s.world.services.get('houses') as unknown as {
      thingMenu(viewer: unknown, thing: unknown): { cliloc: number }[];
    };
    assert.equal(
      houses
        .thingMenu(h.s.scripts.being(h.owner), h.s.scripts.thing(h.chest))
        .some((one) => one.cliloc === 1159158),
      false,
    );
  });

  test("Alliance Members: the owner's guild and the guilds allied to it, from Endless Journey", async () => {
    const h = await home();
    const ally = h.s.person(3, 'Ally', 41, 40);
    const stranger = h.s.person(4, 'Stranger', 41, 40);
    const guild = (members: number[], alliance?: string) => ({
      name: `G${members[0]}`,
      abbreviation: `G${members[0]}`,
      charter: '',
      website: '',
      type: 'standard',
      leader: members[0],
      members,
      candidates: [],
      accepted: [],
      allies: [],
      enemies: [],
      declarations: [],
      invitations: [],
      stone: 0,
      lastFealty: 0,
      ranks: Object.fromEntries(members.map((one) => [String(one), 4])),
      ...(alliance ? { alliance } : {}),
    });
    h.s.world.setScriptData('guilds', 'guild:a', guild([1], 'alliance:pact'));
    h.s.world.setScriptData('guilds', 'guild:b', guild([3], 'alliance:pact'));
    h.s.world.setScriptData('guilds', 'guild:c', guild([4]));
    h.s.world.setScriptData('guilds', 'alliance:pact', {
      name: 'Pact',
      leader: 'a',
      members: ['a', 'b'],
      pending: [],
    });
    const guilds = h.s.world.services.get('guilds') as unknown as {
      sameAlliance(a: number, b: number): boolean;
    };
    assert.equal(guilds.sameAlliance(1, 3), true);
    assert.equal(guilds.sameAlliance(1, 4), false);
    // Owner Only, Co-Owners, Friends, Guild Members, Alliance Members, Anyone.
    await h.secure(h.owner, 5);
    assert.equal(h.s.scripts.thing(h.chest).data['secure'], 'alliance');
    assert.equal(h.s.world.forbidden?.('use', ally, h.chest), undefined, 'an ally opens it');
    assert.notEqual(h.s.world.forbidden?.('use', stranger, h.chest), undefined);
  });
});

describe("Publish 106: the Luna bank's trash can", () => {
  test('a Clean Up Britannia trash barrel beside the banker on Malas, from Endless Journey', async () => {
    const s = scene([
      { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
      { id: 3, name: 'Malas', fileIndex: 3, width: 2560, height: 2048 },
    ]);
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(1100);
    const can = s.world.services.get('luna-trash-can') as unknown as LunaTrashCan;
    const serial = can.serial()!;
    assert.ok(serial);
    const thing = s.scripts.thing(s.world.items.get(serial)!);
    assert.equal(thing.kind, 'cleanup trash barrel');
    assert.equal(thing.map, LUNA_BANKER.map);
    assert.equal(thing.spot?.x, LUNA_BANKER.x + 1);
    assert.equal(can.place(), serial, 'placed once');
  });
});
