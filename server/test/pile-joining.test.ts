import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerRequest } from '../src/world/tooltips.ts';
import { scene } from './support/scene.ts';

const GOLD = 0x0eed,
  CHEST = 0x0e75,
  DAGGER = 0x0f52,
  BACKPACK_LAYER = 21;
/** What a client sends for a place when it has none: dropped on a closed container. */
const NOWHERE = 0xffff;

/** Someone with a pile in hand, and a chest on the ground beside them. */
async function table(era?: 'ml') {
  const s = scene();
  s.scripts.builtin(
    creature('test pack horse', {
      name: 'a pack horse',
      bodies: [291],
      hits: [70, 70],
      damage: [1, 2],
      wrestling: 30,
      taming: 11.1,
      packAnimal: true,
    }),
  );
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const ann = s.person(1, 'Ann', 30, 30);
  const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  const pile = (into: ItemRecord, amount: number, props?: Record<string, unknown>): ItemRecord => {
    const made = s.world.items.create(
      GOLD,
      { kind: 'container', parent: into.serial, x: 1, y: 1 },
      amount,
    );
    if (props) s.world.items.setData(made, { props });
    return made;
  };
  const put = (who: Mobile, item: ItemRecord, into: ItemRecord): void => {
    assert.equal(lift(s.world, who, item.serial, item.amount), undefined);
    drop(s.world, who, item.serial, NOWHERE, NOWHERE, 0, into.serial);
  };
  const amounts = (inside: ItemRecord): number[] =>
    s.world.items
      .childrenOf(inside.serial)
      .filter((item) => item.itemId === GOLD)
      .map((item) => item.amount)
      .sort((a, b) => a - b);
  const horseOf = (who: Mobile) => {
    const horse = s.npcs.spawn('testpackhorse', { map: 0, x: 30, y: 31, z: 0 }, 0);
    assert.ok(horse);
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(who));
    const pack = s.world.items.equippedOn(horse.serial, BACKPACK_LAYER);
    assert.ok(pack);
    return { horse, pack };
  };
  return { s, ann, chest, pile, put, amounts, horseOf };
}

describe('piles that join of themselves', () => {
  test('a share of loot kept for some joins nothing that others may see, until its time is up', async () => {
    const { ann, s, chest, pile, put, amounts } = await table();
    const mine = { serials: [ann.serial], until: Date.now() + 60_000 };
    const pack = s.world.items.equippedOn(ann.serial, BACKPACK_LAYER)!;
    const share = pile(chest, 10, { seenBy: mine });
    put(ann, pile(pack, 5), chest);
    assert.deepEqual(amounts(chest), [5, 10], 'what anyone may see is not hidden in her share');
    // Another of her own share joins it; and once the time is up, so does any.
    put(ann, pile(pack, 2, { seenBy: mine }), chest);
    assert.equal(share.amount, 12);
    // But not one whose time is another's, which would change when others may have it.
    const later = pile(pack, 4, { seenBy: { ...mine, until: mine.until + 1000 } });
    put(ann, later, chest);
    assert.deepEqual(amounts(chest), [4, 5, 12]);
    s.world.items.delete(later);
    s.world.items.setData(share, { props: { seenBy: { ...mine, until: Date.now() - 1 } } });
    s.world.items.delete(s.world.items.childrenOf(chest.serial).find((i) => i.amount === 5)!);
    put(ann, pile(pack, 3), chest);
    assert.deepEqual(amounts(chest), [15]);
  });

  test('loot just taken joins the gold in a pack, though it was kept for its owner', async () => {
    const { ann, s, chest, pile, put, amounts } = await table();
    const pack = s.world.items.equippedOn(ann.serial, BACKPACK_LAYER)!;
    pile(pack, 100);
    const seenBy = { serials: [ann.serial], until: Date.now() + 60_000 };
    put(ann, pile(chest, 10, { seenBy }), pack);
    assert.deepEqual(amounts(pack), [110]);
    // And the other way about, the whole is then anyone's to see, as when it is given away.
    s.world.items.delete(s.world.items.childrenOf(pack.serial).find((i) => i.itemId === GOLD)!);
    const loot = pile(pack, 10, { seenBy });
    put(ann, pile(chest, 5), pack);
    assert.equal(loot.amount, 15);
    assert.equal(loot.data?.props?.['seenBy'], undefined);
    // In a trade, where another sees, what is kept for her and what is not stay apart.
    const ben = s.person(2, 'Ben', 31, 31);
    const kept = pile(pack, 7, { seenBy });
    assert.equal(lift(s.world, ann, kept.serial, 7), undefined);
    drop(s.world, ann, kept.serial, 0, 0, 0, ben.serial);
    const box = s.world.trades.boxAround(kept);
    assert.ok(box);
    put(ann, pile(chest, 3), box);
    assert.deepEqual(amounts(box), [3, 7]);
  });

  test('dropped on some other thing in a bag, it joins the same in that bag', async () => {
    const { ann, s, chest, pile, put, amounts } = await table();
    const dagger = s.world.items.create(DAGGER, {
      kind: 'container',
      parent: chest.serial,
      x: 1,
      y: 1,
    });
    pile(chest, 10);
    put(ann, pile(s.world.items.equippedOn(ann.serial, BACKPACK_LAYER)!, 5), dagger);
    assert.deepEqual(amounts(chest), [15]);
  });

  test("in a pet's pack, but not in what a creature of nobody's carries, as a vendor with its goods priced", async () => {
    const { ann, s, pile, put, amounts, horseOf } = await table();
    const own = s.world.items.equippedOn(ann.serial, BACKPACK_LAYER)!;
    const { horse, pack } = horseOf(ann);
    pile(pack, 10);
    put(ann, pile(own, 5), pack);
    assert.deepEqual(amounts(pack), [15]);
    // A vendor has an owner who may reach into its pack, and no master.
    delete horse.npc!.master;
    const pets = s.world.services.get('pets') as { isFriend?: unknown };
    s.world.services.set('pets', { ...pets, isFriend: () => true } as never);
    put(ann, pile(own, 5), pack);
    assert.deepEqual(amounts(pack), [5, 15]);
  });

  test('a pile that grows no heavier may join in a container that is full', async () => {
    const { ann, s, chest, pile, put, amounts } = await table();
    const own = s.world.items.equippedOn(ann.serial, BACKPACK_LAYER)!;
    // Fifty coins to the stone: 400 stones in all, the last of them of 49 coins.
    pile(chest, 19_999);
    put(ann, pile(own, 1), chest);
    assert.deepEqual(amounts(chest), [20_000]);
    put(ann, pile(own, 1), chest);
    assert.deepEqual(amounts(chest), [20_000], 'a stone more is refused');
  });

  test('onto a pile offered in a trade, though the other has room for no other thing', async () => {
    const { ann, s, pile } = await table();
    const ben = s.person(2, 'Ben', 31, 31);
    const [hers, his] = [ann, ben].map((who) =>
      s.world.items.equippedOn(who.serial, BACKPACK_LAYER)!,
    );
    const first = pile(hers!, 10);
    assert.equal(lift(s.world, ann, first.serial, 10), undefined);
    drop(s.world, ann, first.serial, 0, 0, 0, ben.serial);
    const box = s.world.trades.boxAround(first);
    assert.ok(box);
    // Ben has room for the one pile offered, and nothing more.
    for (let i = s.world.items.childrenOf(his!.serial).length; i < 124; i++)
      s.world.items.create(DAGGER, { kind: 'container', parent: his!.serial, x: 1, y: 1 });
    const more = pile(hers!, 5);
    assert.equal(lift(s.world, ann, more.serial, 5), undefined);
    drop(s.world, ann, more.serial, NOWHERE, NOWHERE, 0, box.serial);
    assert.equal(first.amount, 15);
  });

  test("a bag's new weight is told to whoever may have it open: by a pack animal, and across a trade", async () => {
    const { ann, s, horseOf } = await table('ml');
    const { items } = s.world;
    const told = (who: Mobile, bag: ItemRecord): number =>
      s.packets(who, 0xdc).filter((p) => p.readUInt32BE(1) === bag.serial).length;
    const settled = () => new Promise((resolve) => setImmediate(resolve));
    const within = (parent: ItemRecord, graphic: number) =>
      items.create(graphic, { kind: 'container', parent: parent.serial, x: 1, y: 1 });

    const { pack } = horseOf(ann);
    const carried = within(pack, CHEST);
    answerRequest(s.world, ann, [carried.serial]);
    const before = told(ann, carried);
    within(carried, DAGGER);
    await settled();
    assert.equal(told(ann, carried), before + 1, "the pack animal's master");

    const ben = s.person(2, 'Ben', 31, 31);
    const bag = within(items.equippedOn(ann.serial, BACKPACK_LAYER)!, CHEST);
    assert.equal(lift(s.world, ann, bag.serial, 1), undefined);
    drop(s.world, ann, bag.serial, 0, 0, 0, ben.serial);
    assert.ok(s.world.trades.boxAround(bag), 'the bag is in the trade');
    answerRequest(s.world, ann, [bag.serial]);
    const [hers, his] = [told(ann, bag), told(ben, bag)];
    within(bag, DAGGER);
    await settled();
    assert.equal(told(ann, bag), hers + 1);
    assert.equal(told(ben, bag), his + 1, 'the other trader');
  });
});
