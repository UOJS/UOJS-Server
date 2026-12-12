import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { onInnerSide, shutRow } from '../scripts/game/housing/_doors.ts';
import { scene, sentPackets } from './support/scene.ts';
import { SIGN, buildMultiFiles } from './support/terrain.ts';

/**
 * Houses, further: what goes into a locked-down container, a strongbox and
 * its co-owner, coming into the game inside a house that no longer lets one
 * in, a house whose owner's account has gone unplayed, vendors and going
 * private, the sign to a stranger, the door and its key, Retrieve, and a
 * locked-down thing's access level.
 * A stone-and-plaster house centred at 40, 40 (inside are 39..41 by 39..41,
 * its door at 40, 42, its sign at 42, 43), owned by the first person.
 */

const CHEST = 0x0e42;
const DAY = 86_400_000;

/** The layout of every window sent, as the client reads it. */
const layouts: string[] = [];
sentPackets.add((packet) => {
  if (packet[0] === 0xb0 || packet[0] === 0xdd) layouts.push(readGump(packet).layout);
});

interface HouseData {
  coOwners: number[];
  friends: number[];
  bans: number[];
  access: number[];
  public: boolean;
  lockdowns: Record<string, number>;
  secures: Record<string, { by: number; level: string }>;
  strongboxes: Record<string, number>;
  lastRefreshed: number;
  lapsedAt?: number;
  keyValue?: number;
}

async function town(era?: EraKey, seen?: { at: number }) {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({
    houses: new HouseSystem(s.world, s.loop),
    ...(seen
      ? {
          server: {
            accounts: (account: string) => [Number(account.slice('account'.length))],
            accountOf: (serial: number) => `account${serial}`,
            accountLastSeen: () => seen.at,
          } as never,
        }
      : {}),
  });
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
  const menuOf = (who: Mobile, item: ItemRecord): { cliloc: number; run: () => void }[] =>
    (
      s.world.services.get('houses') as unknown as {
        thingMenu(viewer: unknown, thing: unknown): { cliloc: number; run: () => void }[];
      }
    ).thingMenu(s.scripts.being(who), s.scripts.thing(item));
  return { s, owner, house, kept, edit, press, settle, sign, onFloor, menuOf };
}

describe('housing, second pass', () => {
  test('what a friend puts into a locked-down container is locked down with it; nobody else puts anything in', async () => {
    const { s, owner, kept, onFloor } = await town();
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const chest = onFloor(CHEST, 39, 39);
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, chest);
    assert.ok(kept().lockdowns[String(chest.serial)] !== undefined, 'the chest is locked down');
    const stranger = s.person(2, 'Stranger', 41, 40);
    const theirs = s.give(stranger, 0x0f5e);
    assert.notEqual(
      s.world.forbidden?.('put', stranger, { item: theirs, into: chest }),
      undefined,
      'a stranger puts nothing in',
    );
    const sword = s.give(owner, 0x0f5e);
    assert.equal(s.world.forbidden?.('put', owner, { item: sword, into: chest }), undefined);
    s.world.items.move(sword, { kind: 'container', parent: chest.serial, x: 1, y: 1 });
    s.world.itemStored?.(owner, sword, chest);
    assert.equal(kept().lockdowns[String(sword.serial)], owner.serial, 'locked down by who put it');
    assert.equal(sword.fixed, true, 'and stays put');
    // Released with its container.
    s.say(owner, 'I wish to release this');
    s.pick(owner, chest);
    assert.deepEqual(Object.keys(kept().lockdowns), []);
    assert.ok(!sword.fixed);
  });

  test('a locked-down container takes no more than the house may lock down', async () => {
    const { s, owner, kept, edit, onFloor } = await town();
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const chest = onFloor(CHEST, 39, 39);
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, chest);
    // A stone-and-plaster house locks down 425 before Age of Shadows: the chest and 424 more.
    const full: Record<string, number> = { ...kept().lockdowns };
    for (let i = 0; i < 424; i++) full[String(onFloor(0x0f5e, 41, 41).serial)] = owner.serial;
    edit({ lockdowns: full });
    const sword = s.give(owner, 0x0f5e);
    assert.notEqual(s.world.forbidden?.('put', owner, { item: sword, into: chest }), undefined);
    assert.equal(s.clilocs(owner).at(-1), 1005379, 'would exceed the maximum lock down limit');
  });

  test("a strongbox is its co-owner's alone, is not released, and goes when they are a co-owner no longer", async () => {
    const { s, owner, kept, edit, press, sign } = await town();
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
    assert.equal(s.world.forbidden?.('use', partner, box), undefined, 'theirs to open');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    assert.notEqual(s.world.forbidden?.('use', owner, box), undefined, "not the house owner's");
    assert.equal(s.clilocs(owner).at(-1), 501647, 'That is secure.');
    s.say(owner, 'I wish to release this');
    s.pick(owner, box);
    assert.ok(kept().secures[String(box.serial)], 'it stays');
    assert.equal(box.fixed, true);
    // The owner takes them off the co-owners' list, from the sign.
    s.world.relocate(owner, { x: 42, y: 44, z: 0 });
    s.scripts.use(owner, sign);
    press(owner, 5); // Clear Co-Owner List
    assert.deepEqual(kept().coOwners, []);
    assert.equal(s.world.items.get(box.serial), undefined, 'the strongbox goes');
    assert.deepEqual(kept().strongboxes, {});
    assert.equal(kept().secures[String(box.serial)], undefined);
    const left = s.world.items.get(sword.serial);
    assert.ok(left, 'what it held is not lost');
    assert.deepEqual(left.place.kind === 'world' ? [left.place.x, left.place.y] : [], [39, 39]);
  });

  test('one who comes into the game inside a house that no longer lets them in is put outside', async () => {
    const { s, edit } = await town('aos');
    // Both left the game standing in the house; since then one has been taken off its access list.
    const guest = s.person(2, 'Guest', 40, 40);
    const friend = s.person(3, 'Friend', 41, 40);
    s.world.remove(guest);
    s.world.remove(friend);
    edit({ access: [friend.serial] });
    const out = s.enter(guest.serial);
    assert.deepEqual([out.x, out.y], [42, 44], 'below its sign, not where they left the game');
    const still = s.enter(friend.serial);
    assert.deepEqual([still.x, still.y], [41, 40], 'one it lets in stays where they were');
  });

  test("from Age of Shadows a house whose owner's account goes unplayed is condemned, and falls five days on unless they come back", async () => {
    const seen = { at: Date.now() };
    const { s, owner, kept, edit, house } = await town('aos', seen);
    // Off unless a shard sets it: the game's 180 days.
    s.scripts.setSetting('system:houses', 'inactiveDays', 180);
    s.clock.advance(61_000);
    assert.equal(kept().lapsedAt, undefined, 'played: it never decays');
    s.world.remove(owner);
    seen.at = Date.now() - 181 * DAY;
    s.clock.advance(61_000);
    assert.ok(kept().lapsedAt !== undefined, 'found unplayed');
    assert.equal(s.world.houses.size, 1, 'it stands yet');
    // Four days on it stands; the owner back in the game, it is whole again.
    edit({ lapsedAt: Date.now() - 4 * DAY, lastRefreshed: Date.now() - 300 * DAY });
    s.clock.advance(61_000);
    assert.equal(s.world.houses.size, 1);
    seen.at = Date.now();
    s.enter(owner.serial);
    s.clock.advance(61_000);
    assert.equal(kept().lapsedAt, undefined, 'no longer condemned');
    assert.ok(Date.now() - kept().lastRefreshed < DAY, 'and refreshed');
    // Away again, and five days gone by: it falls.
    s.world.remove(s.world.mobiles.get(owner.serial)!);
    seen.at = Date.now() - 200 * DAY;
    s.clock.advance(61_000);
    edit({ lapsedAt: Date.now() - 6 * DAY, lastRefreshed: Date.now() - 6 * DAY });
    s.clock.advance(61_000);
    assert.equal(s.world.houses.get(house.serial), undefined, 'fallen');
  });

  test('a house is not made private while vendors work in it, nor traded with its owner’s own vendors inside', async () => {
    const { s, owner, kept, edit, press, sign } = await town('aos');
    edit({ public: true });
    let personal = 1;
    const vendors = s.world.services.get('player-vendors') as unknown as {
      vendorsIn(house: number, which?: string): unknown[];
    };
    assert.equal(typeof vendors.vendorsIn, 'function', 'the vendors say who works in a house');
    vendors.vendorsIn = (_house, which) =>
      which === 'rented' ? [] : Array.from({ length: personal }, () => ({}));
    s.world.relocate(owner, { x: 42, y: 44, z: 0 });
    s.scripts.use(owner, sign);
    press(owner, 17); // SECURITY
    press(owner, 184); // Change to Private
    assert.ok(s.clilocs(owner).includes(501887), 'vendors working out of this building');
    assert.equal(kept().public, true);
    s.scripts.use(owner, sign);
    press(owner, 62); // OWNERSHIP
    press(owner, 22); // Trade House
    assert.equal(s.clilocs(owner).at(-1), 1062467, 'personal vendors inside');
    assert.equal(owner.targetRequest, undefined, 'no cursor to give it with');
    personal = 0;
    s.scripts.use(owner, sign);
    press(owner, 17);
    press(owner, 184);
    assert.equal(kept().public, false, 'with none, it goes private');
  });

  test('the sign to a stranger from Age of Shadows is its picture and name until Time of Legends, and nothing after', async () => {
    for (const [era, shown] of [
      ['aos', true],
      ['tol', false],
    ] as const) {
      const { s, sign } = await town(era);
      const stranger = s.person(2, 'Stranger', 42, 44);
      layouts.length = 0;
      s.scripts.use(stranger, sign);
      assert.equal(stranger.gumps.size, shown ? 1 : 0, era);
      if (shown) {
        assert.match(layouts.at(-1) ?? '', /gumppic 10 10 100/, 'the sign itself');
        assert.doesNotMatch(layouts.at(-1) ?? '', /button/, 'and no button');
      }
    }
  });

  test('before Age of Shadows the door asks its key of the owner too', async () => {
    const { s, owner, house } = await town();
    const door = [...s.world.items.all()].find(
      (item) => item.place.kind === 'world' && item.place.x === 40 && item.place.y === 42,
    )!;
    const houses = s.world.services.get('houses') as unknown as {
      doorProblem(door: unknown, by: unknown): string | number | undefined;
    };
    const tried = (): string | number | undefined =>
      houses.doorProblem(s.scripts.thing(door), s.scripts.being(owner));
    s.world.relocate(owner, { x: 40, y: 43, z: 0 });
    assert.equal(tried(), undefined, 'with the key in the pack');
    assert.equal(s.clilocs(owner).at(-1), 501282, 'You quickly unlock, open, and relock the door');
    for (const thing of s.scripts.being(owner).pack?.contents() ?? [])
      if (thing.kind === 'house key' && thing.data['house'] === house.serial) thing.remove();
    assert.equal(tried(), 502503, 'That is locked.');
    s.world.relocate(owner, { x: 40, y: 41, z: 0 });
    assert.equal(tried(), undefined, 'usable from the inside');
    assert.equal(s.clilocs(owner).at(-1), 501280);
    // Left open, anyone shuts it.
    s.world.relocate(owner, { x: 40, y: 43, z: 0 });
    s.scripts.engine.swingDoor(s.scripts.thing(door));
    assert.equal(tried(), undefined, 'an open door shuts');
  });

  test('which side of a door is its inner one, by its facing, and the row it stands in when shut', () => {
    const door = (facing: number, open = 0) => ({
      graphic: 0x6a5 + facing * 2 + open,
      x: 10,
      y: 10,
      z: 7,
    });
    const at = (dx: number, dy: number, z = 7) => ({ x: 10 + dx, y: 10 + dy, z });
    // A front door in a south wall: behind it, and on its own row, is inside; its step is not.
    for (const facing of [0, 1]) {
      assert.equal(onInnerSide(door(facing), at(0, -1)), true);
      assert.equal(onInnerSide(door(facing), at(1, 0)), true);
      assert.equal(onInnerSide(door(facing), at(0, 1)), false, 'the step');
      assert.equal(onInnerSide(door(facing), at(0, -3)), false, 'too far');
      assert.equal(onInnerSide(door(facing), at(0, -1, 27)), false, 'the floor above');
    }
    assert.equal(onInnerSide(door(2), at(0, 1)), true);
    assert.equal(onInnerSide(door(4), at(-1, 0)), true);
    assert.equal(onInnerSide(door(6), at(-1, 0)), false);
    assert.equal(onInnerSide({ ...door(0), graphic: 0x2a05 }, at(0, 0)), undefined, 'it slides');
    assert.equal(shutRow(door(0)), 10);
    assert.equal(shutRow({ ...door(0, 1), y: 11 }), 10);
    assert.equal(shutRow({ ...door(3, 1), y: 9 }), 10);
  });

  test('from High Seas the owner retrieves what is locked down, a thing in a locked-down container too, into their pack', async () => {
    const { s, owner, kept, onFloor, menuOf } = await town('hs');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const chest = onFloor(CHEST, 39, 39);
    const sword = s.world.items.create(0x0f5e, {
      kind: 'container',
      parent: chest.serial,
      x: 1,
      y: 1,
    });
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, chest);
    assert.equal(sword.fixed, true);
    const guest = s.person(2, 'Guest', 41, 46);
    assert.deepEqual(menuOf(guest, sword), [], 'not for another');
    const retrieve = menuOf(owner, sword).find((entry) => entry.cliloc === 1153880);
    assert.ok(retrieve, 'Retrieve');
    retrieve.run();
    const pack = s.world.items.equippedOn(owner.serial, 21)!;
    assert.deepEqual(
      sword.place.kind === 'container' ? sword.place.parent : undefined,
      pack.serial,
      'in their pack',
    );
    assert.ok(!sword.fixed);
    assert.equal(kept().lockdowns[String(sword.serial)], undefined);
    assert.ok(kept().lockdowns[String(chest.serial)] !== undefined, 'the chest stays locked down');
  });

  test('a locked-down thing with a Set Access of its own is used by its level: a moonstone crystal its owner alone at first', async () => {
    const { s, owner, edit, onFloor } = await town('tol');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const crystal = s.scripts.being(owner).give('moonstone crystal', 1);
    assert.ok(crystal, 'the crystal is a kind the game has');
    const item = s.world.items.get(crystal.serial)!;
    s.world.items.move(item, { kind: 'world', map: 0, x: 39, y: 39, z: 0 });
    void onFloor;
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, item);
    const friend = s.person(2, 'Friend', 41, 46);
    edit({ friends: [friend.serial] });
    const houses = s.world.services.get('houses') as unknown as {
      lockedAccess(by: unknown, thing: unknown): boolean;
      thingMenu(viewer: unknown, thing: unknown): { cliloc: number }[];
    };
    const may = (who: Mobile): boolean =>
      houses.lockedAccess(s.scripts.being(who), s.scripts.thing(item));
    assert.deepEqual([may(owner), may(friend)], [true, false]);
    assert.ok(
      houses
        .thingMenu(s.scripts.being(owner), s.scripts.thing(item))
        .some((entry) => entry.cliloc === 6203),
      'Set Access on its menu',
    );
    crystal.set('access', 'friend');
    assert.equal(may(friend), true, 'once its level lets them');
  });
});
