import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * The dockmaster's shipping crate: one in the warehouse goes after its thirty minutes, one put in the bank
 * box (the warehouse full) is kept with its goods until it is emptied. And the hold's loading message.
 */

async function market() {
  const s = scene();
  s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const captain = s.person(1, 'Captain', 4562, 2310);
  being(captain).bankBox.add(0x0eed, 10_000);
  const master = s.npcs.spawn('dockmaster', { map: 0, x: 4562, y: 2311, z: 0 }, 0)!;
  // A ship of the captain's, with a hold of goods; the boats themselves are another's business.
  const hold = being(captain).bankBox.add('shipping crate', 1)!; // any container, out of the way
  hold.place({ map: 0, x: 100, y: 100, z: 0 });
  hold.add(0x1bfb, 20); // bolts
  const ship = {
    serial: 0x7fff0001,
    owner: captain.serial,
    sort: 'galleon',
    map: 0,
    x: 4580,
    y: 2310,
  };
  s.world.services.set('boats', {
    status: () => ({ ships: [ship] }),
    holdOf: () => hold.serial,
    describe: () => ({ map: 0, x: ship.x, y: ship.y }),
  } as never);
  const market = s.world.services.get('sea-market') as unknown as {
    menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
    thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
  };
  const unload = () =>
    market
      .menu(being(captain), being(master))
      .find((one) => one.cliloc === 1116504)!
      .run();
  const crate = () =>
    [...s.world.items.all()].find(
      (item) => item.data?.kind === 'shipping crate' && item.serial !== hold.serial,
    );
  return { s, being, captain, hold, unload, crate, market };
}

test('a crate in the warehouse lasts thirty minutes', async () => {
  const m = await market();
  m.unload();
  assert.equal(m.s.clilocs(m.captain).at(-1), 1116542);
  const crate = m.crate()!;
  assert.ok(crate && crate.place.kind === 'world');
  m.s.clock.advance(31 * 60_000);
  // The sweep goes by the world's clock: move the crate's time back rather than wait for the wall.
  m.s.scripts.thing(crate).set('expires', Date.now() - 1);
  m.s.clock.advance(61_000);
  assert.equal(m.s.world.items.get(crate.serial), undefined, 'gone with its goods');
});

test('a crate put in the bank box, the warehouse full, is kept with its goods', async () => {
  const m = await market();
  // Every spot of the warehouse holds a fixed container.
  for (let x = 4561; x < 4569; x++)
    for (let y = 2298; y < 2303; y++) {
      const box = m.being(m.captain).bankBox.add('backpack', 1)!;
      box.place({ map: 0, x, y, z: 0 });
      box.setFixed(true);
    }
  m.unload();
  const crate = m.crate()!;
  assert.ok(crate, 'a crate is made');
  assert.equal(
    m
      .being(m.captain)
      .bankBox.contents()
      .some((one) => one.serial === crate.serial),
    true,
  );
  assert.equal(m.s.scripts.thing(crate).data['expires'], undefined, 'no time is set on it');
  m.s.clock.advance(31 * 60_000);
  assert.ok(m.s.world.items.get(crate.serial), 'still in the bank after thirty minutes');
  assert.ok(m.s.scripts.thing(crate).contents().length > 0, 'with its goods');
});

test('loading the hold back says "Your hold"', async () => {
  const m = await market();
  m.unload();
  const crate = m.crate()!;
  m.market
    .thingMenu(m.being(m.captain), m.s.scripts.thing(crate))
    .find((one) => one.cliloc === 1116521)!
    .run();
  assert.ok(m.s.told(m.captain).includes('Your hold has been loaded from the shipping crate.'));
});
