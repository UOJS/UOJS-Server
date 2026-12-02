import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { SIGN, buildMultiFiles } from './support/terrain.ts';

/**
 * Houses: who may be banned, what becomes of a strongbox, creatures at a
 * private house's edge, a house offered to two, what may be secured and how
 * much a secure container takes, and a key ring's keys when the locks change.
 * A stone-and-plaster house centred at 40, 40 (inside are 39..41 by 39..41,
 * its door at 40, 42, its sign at 42, 43), owned by the first person.
 */

const CHEST = 0x0e42;

interface HouseData {
  coOwners: number[];
  friends: number[];
  bans: number[];
  public: boolean;
  secures: Record<string, unknown>;
  strongboxes: Record<string, number>;
  visits: number;
  keyValue?: number;
  trash?: number;
}

async function town(era?: EraKey) {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.world.traits = ((traits) => (graphic: number) =>
    graphic === CHEST ? { layer: 0, container: true, stackable: false } : traits(graphic))(
    s.world.traits.bind(s.world),
  );
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const key = `house:${house.serial}`;
  const kept = (): HouseData => s.world.scriptData.get('houses')?.get(key) as HouseData;
  const edit = (change: Partial<HouseData>): void =>
    s.world.setScriptData('houses', key, { ...kept(), ...change });
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const sign = [...s.world.items.all()].find(
    (item) => item.itemId === SIGN && item.place.kind === 'world',
  )!;
  const onFloor = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  return { s, owner, house, kept, edit, press, settle, sign, onFloor };
}

describe('housing, audited', () => {
  test("a friend of the house is never banned, though from Mondain's Legacy one may be put out", async () => {
    const { s, owner, kept, edit } = await town('ml');
    const friend = s.person(2, 'Friend', 41, 46);
    edit({ public: true, friends: [friend.serial] });
    s.world.relocate(friend, { x: 41, y: 40, z: 0 });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.say(owner, 'I ban thee');
    s.pick(owner, friend);
    assert.equal(s.clilocs(owner).at(-1), 501348, 'You cannot eject a friend of the house!');
    assert.deepEqual(kept().bans, []);
    assert.deepEqual([friend.x, friend.y], [41, 40], 'where they stood');
    s.say(owner, 'remove thyself');
    s.pick(owner, friend);
    assert.equal(s.clilocs(owner).at(-1), 1042840, 'The player has been ejected.');
    assert.notDeepEqual([friend.x, friend.y], [41, 40], 'put out');
  });

  test('a house pulled down leaves what a co-owner kept in their strongbox where it stood', async () => {
    const { s, owner, kept, edit } = await town();
    const partner = s.person(2, 'Partner', 39, 39);
    edit({ coOwners: [partner.serial] });
    s.say(partner, 'I wish to place a strongbox');
    assert.equal(s.clilocs(partner).at(-1), 502111, 'You place a strongbox.');
    const box = s.world.items.get(kept().strongboxes[String(partner.serial)]!)!;
    const sword = s.world.items.create(0x0f5e, {
      kind: 'container',
      parent: box.serial,
      x: 1,
      y: 1,
    });
    const houses = s.world.services.get('houses') as unknown as {
      demolishNear(by: unknown): string | undefined;
    };
    assert.ok(
      houses.demolishNear(s.scripts.being(owner)) ?? houses.demolishNear(s.scripts.being(partner)),
    );
    assert.equal(s.world.houses.size, 0, 'the house is gone');
    assert.equal(s.world.items.get(box.serial), undefined, 'the strongbox with it');
    const left = s.world.items.get(sword.serial);
    assert.ok(left, 'what it held is not lost');
    assert.deepEqual(
      left.place.kind === 'world' ? [left.place.x, left.place.y] : [],
      [39, 39],
      'on the ground where the box stood',
    );
  });

  test('from Age of Shadows on a private house keeps out what is nobody’s and a stranger’s pet; a public one, and any house before, does not', async () => {
    for (const era of [undefined, 'aos'] as const) {
      const { s, owner, edit } = await town(era);
      const stranger = s.person(2, 'Stranger', 42, 46);
      const wolf = s.npcs.spawn('horse', { map: 0, x: 40, y: 43, z: 0 }, 0);
      const mine = s.npcs.spawn('horse', { map: 0, x: 41, y: 43, z: 0 }, 0);
      const theirs = s.npcs.spawn('horse', { map: 0, x: 39, y: 43, z: 0 }, 0);
      assert.ok(wolf && mine && theirs);
      mine.npc!.master = owner.serial;
      theirs.npc!.master = stranger.serial;
      const barred = (who: Mobile): boolean =>
        s.world.forbidden?.('creatureStep', who, { map: 0, x: 40, y: 42 }) !== undefined;
      assert.deepEqual(
        [barred(wolf), barred(mine), barred(theirs)],
        era === 'aos' ? [true, false, true] : [false, false, false],
        era ?? 'pre-AOS',
      );
      edit({ public: true });
      assert.deepEqual([barred(wolf), barred(mine), barred(theirs)], [false, false, false]);
    }
  });

  test('a house offered to two is the first taker’s: the second offer comes to nothing', async () => {
    const { s, owner, house, press, settle, sign } = await town();
    const first = s.person(2, 'First', 43, 44);
    const second = s.person(3, 'Second', 41, 44);
    s.world.relocate(owner, { x: 42, y: 44, z: 0 });
    for (const taker of [first, second]) {
      s.scripts.use(owner, sign);
      press(owner, 14); // Transfer ownership of the house
      s.pick(owner, taker);
      await settle();
      assert.equal(s.clilocs(owner).at(-1), 1005326, 'Please wait while the other player verifies');
    }
    press(first, 1); // Okay
    await settle();
    assert.equal(house.owner, first.serial, 'theirs');
    press(second, 1);
    await settle();
    assert.equal(house.owner, first.serial, 'and still theirs');
  });

  test('what is fixed in place is not secured, and so not let loose again', async () => {
    const { s, owner, kept } = await town();
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const fixed = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 39, y: 39, z: 0 });
    fixed.fixed = true;
    s.say(owner, 'I wish to secure this');
    s.pick(owner, fixed);
    assert.equal(s.clilocs(owner).at(-1), 1010424, 'You cannot secure this.');
    assert.deepEqual(Object.keys(kept().secures), []);
    assert.equal(fixed.fixed, true);
  });

  test('from Age of Shadows on a secure container takes no more than the house has storage for', async () => {
    const { s, owner, press, settle, onFloor } = await town('aos');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const chest = onFloor(CHEST, 39, 39);
    // A stone-and-plaster house has 489 of storage: the chest is one, and 487 things in it leave room for one more.
    for (let i = 0; i < 487; i++)
      s.world.items.create(0x0f5e, { kind: 'container', parent: chest.serial, x: 1, y: 1 });
    s.say(owner, 'I wish to secure this');
    s.pick(owner, chest);
    await settle();
    press(owner, 1); // Owner Only
    const refused = (item: ItemRecord): boolean =>
      s.world.forbidden?.('put', owner, { item, into: chest }) !== undefined;
    const one = s.give(owner, 0x0f5e);
    const bag = s.give(owner, CHEST);
    s.world.items.create(0x0f5e, { kind: 'container', parent: bag.serial, x: 1, y: 1 });
    assert.equal(refused(bag), true, 'a bag and what is in it are two');
    assert.equal(s.clilocs(owner).at(-1), 1061839, 'would exceed the secure storage limit');
    assert.equal(refused(one), false, 'one more goes in');
    s.world.items.move(one, { kind: 'container', parent: chest.serial, x: 1, y: 1 });
    assert.equal(refused(s.give(owner, 0x0f5e)), true, 'and then no more');
    // Moved about inside it, a thing takes no more room.
    assert.equal(refused(one), false);
  });

  test('a public house counts whoever comes in, before Age of Shadows too, its owner aside', async () => {
    const { s, owner, kept, edit } = await town();
    const guest = s.person(2, 'Guest', 40, 43);
    edit({ public: true, keyValue: undefined });
    const enter = (who: Mobile): unknown =>
      s.world.forbidden?.('step', who, { map: 0, x: 40, y: 42 });
    s.world.relocate(owner, { x: 41, y: 44, z: 0 });
    assert.equal(enter(guest), undefined);
    assert.equal(enter(owner), undefined);
    assert.equal(kept().visits, 1);
  });

  test('new locks take the old key off a key ring and leave its other keys as they were', async () => {
    const { s, owner, kept, press, sign } = await town();
    const value = kept().keyValue!;
    const ring = s.scripts.being(owner).give('key ring', 1)!;
    ring.set('keys', [value, 77]);
    ring.set('houses', [1, 0]);
    ring.set('kinds', ['house key', 'key']);
    ring.set('descriptions', [null, 'a chest in the cellar']);
    s.world.relocate(owner, { x: 42, y: 44, z: 0 });
    s.scripts.use(owner, sign);
    press(owner, 16); // Change the house locks
    assert.ok(s.clilocs(owner).includes(501306), 'The locks on your front door have been changed');
    assert.notEqual(kept().keyValue, value);
    assert.deepEqual(
      [ring.data['keys'], ring.data['houses'], ring.data['kinds'], ring.data['descriptions']],
      [[77], [0], ['key'], ['a chest in the cellar']],
    );
  });
});
