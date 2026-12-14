import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Layer } from '../src/world/item.ts';
import { sendStatus } from '../src/world/status.ts';
import { carriedWeight } from '../src/world/weight.ts';
import { scene } from './support/scene.ts';

/**
 * The weight and gold on a player's status bar follow what they carry, with
 * no script asking for it: once for all that is done in one go.
 */
const GOLD = 0x0eed,
  SWORD = 0x0f5e,
  BAG = 0x0e76;

function carrying() {
  const s = scene();
  const who = s.person(0x100, 'Ann', 100, 100);
  sendStatus(s.world, who);
  const pack = s.world.items.equippedOn(who.serial, Layer.backpack)!;
  const bars = (): number => s.packets(who, 0x11).length;
  /** How many status bars they are sent for what `work` does. */
  const during = async (work: () => void): Promise<number> => {
    await Promise.resolve();
    const before = bars();
    work();
    await Promise.resolve();
    return bars() - before;
  };
  return { s, who, pack, during, thing: s.scripts.thing(pack) };
}

test('things a script puts in a pack, tops up and takes out are on the status bar at once', async () => {
  const { s, who, thing, during } = carrying();
  const before = who.weight;
  assert.equal(await during(() => void thing.add(SWORD)), 1);
  assert.ok(who.weight > before);
  assert.equal(await during(() => void thing.add(GOLD, 1000)), 1);
  assert.equal(who.burdenShown?.gold, 1000);
  assert.equal(await during(() => void thing.add(GOLD, 500)), 1, 'a pile topped up');
  assert.equal(who.burdenShown?.gold, 1500);
  assert.equal(await during(() => void thing.takeGold(1500)), 1);
  assert.equal(who.burdenShown?.gold, 0);
  assert.equal(who.weight, carriedWeight(s.world, who));
});

test('many things at once make one status bar, and one a script asks for is not sent twice', async () => {
  const { s, who, thing, during } = carrying();
  assert.equal(
    await during(() => {
      for (let i = 0; i < 20; i++) thing.add(SWORD);
    }),
    1,
  );
  assert.equal(
    await during(() => {
      thing.add(SWORD);
      sendStatus(s.world, who);
    }),
    1,
  );
});

test('what is in a bag in the pack counts, and moving things about inside the pack sends nothing', async () => {
  const { s, who, pack, during } = carrying();
  const { items } = s.world;
  const inside = { kind: 'container', x: 50, y: 70 } as const;
  const bag = items.create(BAG, { ...inside, parent: pack.serial });
  const sword = items.create(SWORD, { ...inside, parent: pack.serial });
  assert.equal(await during(() => items.move(sword, { ...inside, parent: bag.serial })), 0);
  assert.equal(await during(() => items.delete(sword)), 1);
  assert.equal(await during(() => void items.create(SWORD, { ...inside, parent: bag.serial })), 1);
  assert.equal(await during(() => items.delete(bag)), 1, 'the bag and all in it');
  assert.equal(who.weight, carriedWeight(s.world, who));
});

test('what goes in the bank is not on them, and what is worn is', async () => {
  const { s, who, during } = carrying();
  const { items } = s.world;
  const box =
    items.equippedOn(who.serial, Layer.bank) ??
    items.create(0x0e7c, { kind: 'equipped', parent: who.serial, layer: Layer.bank });
  const banked = { kind: 'container', parent: box.serial, x: 50, y: 70 } as const;
  assert.equal(await during(() => void items.create(GOLD, banked, 5000)), 0);
  const before = who.weight;
  const worn = { kind: 'equipped', parent: who.serial, layer: Layer.oneHanded } as const;
  assert.equal(await during(() => void items.create(SWORD, worn)), 1);
  assert.ok(who.weight > before);
});

test('one who has left before the work is done is not sent one', async () => {
  const { s, who, thing, during } = carrying();
  assert.equal(
    await during(() => {
      thing.add(SWORD);
      s.world.remove(who);
    }),
    0,
  );
});

test('the pack itself counts, and so does a thing however deep in bags', async () => {
  const { s, who, pack, during } = carrying();
  const { items } = s.world;
  const heavier = (): void => items.setData(pack, { ...pack.data, props: { weight: 30 } });
  assert.equal(await during(heavier), 1);
  let inmost = pack;
  for (let i = 0; i < 70; i++)
    inmost = items.create(BAG, { kind: 'container', parent: inmost.serial, x: 50, y: 70 });
  const within = { kind: 'container', parent: inmost.serial, x: 50, y: 70 } as const;
  assert.equal(await during(() => void items.create(SWORD, within)), 1);
  assert.equal(who.weight, carriedWeight(s.world, who));
});

test('a status bar that could not be sent is still to be sent', async () => {
  const { s, who, thing, during } = carrying();
  const rules = s.world.services.get('combat-rules')!;
  const troubles: string[] = [];
  s.world.trouble = (what) => void troubles.push(what);
  const fails = {
    ...rules,
    status: () => {
      throw new Error('no');
    },
  };
  s.world.services.set('combat-rules', fails);
  assert.equal(await during(() => void thing.add(SWORD)), 0);
  assert.equal(troubles.length, 1);
  s.world.services.set('combat-rules', rules);
  // A bag within the pack shuffled about changes no total, but the last was never shown.
  const sword = s.world.items.childrenOf(thing.serial).find((one) => one.itemId === SWORD)!;
  assert.equal(await during(() => s.world.items.move(sword, { ...sword.place })), 1);
  assert.equal(who.burdenShown?.weight, who.weight);
});
