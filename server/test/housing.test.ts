import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ServerServices } from '../src/scripting/runtime.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { DOOR_CLOSED, SIGN, buildMultiFiles } from './support/terrain.ts';

const GOLD = 0x0eed;

async function town(era?: 'aos') {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const fitting = (graphic: number) =>
    [...s.world.items.all()].find((item) => item.itemId === graphic && item.place.kind === 'world');
  return { s, press, settle, fitting };
}

/** Places a stone-and-plaster house from a deed: its centre at 40, 40. */
function place(s: ReturnType<typeof scene>, owner: Mobile): void {
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1);
  assert.ok(deed);
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
}

describe('housing', () => {
  test('a deed places a house where it is fit; one to an account; before Age of Shadows it comes with keys, and its door opens to them', async () => {
    const { s, fitting } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    const stranger = s.person(2, 'Stranger', 41, 43);
    place(s, owner);
    const house = [...s.world.houses.values()][0];
    assert.ok(house, 'the house stands');
    assert.deepEqual([house.x, house.y, house.owner], [40, 40, owner.serial]);
    const keys = [...s.world.items.all()].filter((item) => item.data?.kind === 'house key');
    assert.equal(keys.length, 2, 'a key in the pack and one in the bank');
    const door = fitting(DOOR_CLOSED);
    assert.ok(door);
    s.scripts.use(stranger, door);
    assert.equal(s.clilocs(stranger).at(-1), 502503, 'That is locked.');
    // Given a key, the stranger gets in.
    const key = keys.find((item) => {
      const root = s.world.items.rootOf(item);
      return (
        root?.kind === 'mobile' &&
        root.serial === owner.serial &&
        s.world.items.equippedOn(owner.serial, 21) !== undefined &&
        s.world.items.isWithin(item, s.world.items.equippedOn(owner.serial, 21)!)
      );
    })!;
    s.world.items.move(key, {
      kind: 'container',
      parent: s.world.items.equippedOn(stranger.serial, 21)!.serial,
      x: 1,
      y: 1,
    });
    s.scripts.use(stranger, door);
    assert.equal(
      s.clilocs(stranger).at(-1),
      501282,
      'You quickly unlock, open, and relock the door',
    );
    // A second house is not to be had.
    const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 60, y: 44 });
    assert.equal(
      s.clilocs(owner).at(-1),
      501271,
      'You already own a house, you may not place another!',
    );
    void SIGN;
  });

  test('a friend locks things down, which then stay put; the banned may not come in; pulled down, the deed comes back', async () => {
    const { s, press, settle } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    place(s, owner);
    const house = [...s.world.houses.values()][0]!;
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const vase = s.world.items.create(0x0b46, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, vase);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
    assert.equal(s.world.items.get(vase.serial)?.fixed, true);
    // The banned are kept out.
    const store = s.world.scriptData.get('houses');
    const key = `house:${house.serial}`;
    const banned = s.person(3, 'Banned', 40, 44);
    const kept = store?.get(key) as { bans: number[] };
    s.world.setScriptData('houses', key, { ...kept, bans: [banned.serial] });
    assert.notEqual(
      s.scripts.engine.forbidden('step', s.scripts.being(banned), { map: 0, x: 40, y: 42 }),
      undefined,
    );
    // The sign's menu pulls it down, for the deed into the bank.
    const sign = [...s.world.items.all()].find(
      (item) => item.itemId === SIGN && item.place.kind === 'world',
    )!;
    s.world.relocate(owner, { x: 42, y: 44, z: 0 });
    s.scripts.use(owner, sign);
    // The game's numbers: OPTIONS' Demolish the house and get a deed back is 15.
    press(owner, 15); // Demolish the house and get a deed back
    await settle();
    press(owner, 1); // Okay
    await settle();
    assert.equal(s.world.houses.size, 0, 'the house is gone');
    assert.equal(
      s.world.items.get(vase.serial)?.fixed ?? false,
      false,
      'what was locked down is loose',
    );
    const bank = s.world.items.equippedOn(owner.serial, 0x1d);
    assert.ok(
      bank &&
        s.world.items
          .childrenOf(bank.serial)
          .some((item) => item.data?.kind === 'stone-and-plaster house deed'),
      'the deed is in the bank',
    );
  });

  test('from Age of Shadows on: placed with the tool and paid for from the bank, with no keys; a private house is open only to its friends', async () => {
    const { s, settle, fitting } = await town('aos');
    const owner = s.person(1, 'Owner', 40, 46);
    const stranger = s.person(2, 'Stranger', 41, 43);
    const bank = s.scripts.engine.showBankBox(s.scripts.being(owner));
    bank.add(GOLD, 60000);
    const tool = s.scripts.being(owner).give('house placement tool', 1)!;
    s.scripts.use(owner, s.world.items.get(tool.serial)!);
    const [serial0, open0] = [...owner.gumps.entries()].at(-1)!;
    s.answer(owner, serial0, open0.typeId, 1); // Classic Houses
    const [serial, open] = [...owner.gumps.entries()].at(-1)!;
    s.answer(owner, serial, open.typeId, 1); // the first house: stone-and-plaster
    s.pick(owner, { x: 40, y: 44 });
    await settle();
    const [serial2, open2] = [...owner.gumps.entries()].at(-1)!;
    s.answer(owner, serial2, open2.typeId, 1); // Okay
    await settle();
    assert.equal(s.world.houses.size, 1);
    assert.equal(bank.gold, 60000 - 36750);
    assert.equal(
      [...s.world.items.all()].filter((item) => item.data?.kind === 'house key').length,
      0,
      'no keys',
    );
    const door = fitting(DOOR_CLOSED)!;
    s.scripts.use(stranger, door);
    assert.equal(s.clilocs(stranger).at(-1), 1061637, 'You are not allowed to access this.');

    // Another character on the owner's account is let in, the owner logged out or not.
    const accounts = new Map([
      [owner.serial, 'owners'],
      [3, 'owners'],
      [4, 'owners'],
    ]);
    s.scripts.attach({
      server: {
        cities: [],
        accountOf: (serial: number) => accounts.get(serial),
        accounts: (account: string) =>
          [...accounts].filter(([, one]) => one === account).map(([serial]) => serial),
      } as unknown as ServerServices,
    });
    s.world.remove(owner);
    const alt = s.person(3, 'Alt', 41, 43);
    s.scripts.use(alt, door);
    assert.ok(!s.clilocs(alt).includes(1061637), 'let in');
    assert.notEqual(s.world.items.get(door.serial)?.itemId, DOOR_CLOSED, 'the door opens');
    // Nor may the owner's other character be banished while it is logged out.
    const houses = s.world.services.get('houses') as unknown as {
      banish(house: number, serial: number): number | undefined;
    };
    const house = [...s.world.houses.values()][0]!;
    assert.equal(houses.banish(house.serial, 4), 1060750, 'a friend, co-owner or owner');
    assert.equal(houses.banish(house.serial, 2), undefined, 'the stranger may be');
  });
});
