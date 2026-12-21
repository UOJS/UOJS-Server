import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

const BOTTLE_OF_ALE = 0x099f,
  BOTTLE_OF_LIQUOR = 0x099b,
  PITCHER_OF_WINE = 0x1f9b,
  EMPTY_PITCHER = 0x0ff6,
  WATER_PITCHER = 0x1f9d,
  GOBLET = 0x099a,
  TROUGH = 0x0b41,
  BOTTLE = 0x0f0e,
  KEG = 'potion keg';

async function tavern() {
  const s = scene();
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const data = (item: ItemRecord): Readonly<Record<string, unknown>> => s.scripts.thing(item).data;
  const saved = (mobile: Mobile): Readonly<Record<string, unknown>> =>
    s.scripts.being(mobile).saved;
  /** Uses a vessel and answers its cursor. */
  const use = (
    mobile: Mobile,
    item: ItemRecord,
    at: Mobile | ItemRecord | { x: number; y: number },
  ): void => {
    s.scripts.use(mobile, item);
    s.pick(mobile, at);
  };
  const inPack = (mobile: Mobile, graphic: number): ItemRecord[] =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(mobile.serial, 21)!.serial)
      .filter((item) => item.itemId === graphic);
  return { s, data, saved, use, inPack };
}

describe('drink', () => {
  test('a bottle of ale is drunk a mouthful at a time, quenching thirst and making one drunk, and thrown away when empty', async () => {
    const { s, data, saved, use } = await tavern();
    const m = s.person(1, 'Toper', 30, 30);
    const ale = s.give(m, BOTTLE_OF_ALE);
    s.scripts.use(m, ale);
    assert.equal(s.clilocs(m).at(-1), 1010086, 'What do you want to use this on?');
    s.pick(m, m);
    assert.deepEqual(
      [data(ale)['content'], data(ale)['quantity'], s.world.items.get(ale.serial)?.data?.name],
      ['ale', 4, 'a bottle of ale'],
    );
    assert.deepEqual([saved(m)['bac'], saved(m)['thirst']], [1, 1]);
    for (let i = 0; i < 4; i++) use(m, ale, m);
    assert.equal(s.world.items.get(ale.serial), undefined, 'a bottle drunk dry is gone');
    assert.equal(saved(m)['bac'], 5);
    // Liquor is four times as strong, and a drunk is held to sixty.
    const liquor = s.give(m, BOTTLE_OF_LIQUOR);
    use(m, liquor, m);
    assert.equal(saved(m)['bac'], 9);
    s.scripts.being(m).save('bac', 59);
    use(m, liquor, m);
    assert.equal(saved(m)['bac'], 60);
  });

  test('a pitcher pours into an empty goblet; not into a full one, nor onto anything else', async () => {
    const { s, data, use } = await tavern();
    const m = s.person(1, 'Host', 30, 30);
    const wine = s.give(m, PITCHER_OF_WINE);
    const goblet = s.give(m, GOBLET);
    use(m, wine, goblet);
    assert.deepEqual(
      [data(goblet)['content'], data(goblet)['quantity'], data(wine)['quantity']],
      ['wine', 1, 4],
    );
    assert.equal(s.world.items.get(goblet.serial)?.data?.name, 'a goblet of wine');
    use(m, wine, goblet);
    assert.equal(s.clilocs(m).at(-1), 500848, "Couldn't pour it there.  It was already full.");
    use(m, wine, s.give(m, BOTTLE));
    assert.equal(s.clilocs(m).at(-1), 500846, "Can't pour it there.");
    // Drunk from, the goblet is empty and can be filled again from the pitcher.
    use(m, goblet, m);
    assert.deepEqual(
      [data(goblet)['quantity'], s.world.items.get(goblet.serial)?.itemId],
      [0, GOBLET],
    );
    s.scripts.use(m, goblet);
    assert.equal(s.clilocs(m).at(-1), 500837, 'Fill from what?');
    s.pick(m, wine);
    assert.deepEqual([data(goblet)['content'], data(wine)['quantity']], ['wine', 3]);
  });

  test('an empty pitcher is filled at a trough, which never runs dry, from within two paces; and makes dough as any pitcher of water does', async () => {
    const { s, data, use } = await tavern();
    const m = s.person(1, 'Farmhand', 30, 30);
    const pitcher = s.give(m, EMPTY_PITCHER);
    const far = s.world.items.create(TROUGH, { kind: 'world', map: 0, x: 36, y: 30, z: 0 });
    use(m, pitcher, far);
    assert.equal(s.clilocs(m).at(-1), 1019045, "I can't reach that.");
    const trough = s.world.items.create(TROUGH, { kind: 'world', map: 0, x: 32, y: 30, z: 0 });
    use(m, pitcher, trough);
    assert.equal(s.clilocs(m).at(-1), 1010089, 'You fill the container with water.');
    assert.deepEqual(
      [
        s.world.items.get(pitcher.serial)?.itemId,
        data(pitcher)['content'],
        data(pitcher)['quantity'],
      ],
      [WATER_PITCHER, 'water', 5],
    );
    // Poured out on oneself, it is drunk; water makes nobody drunk. Empty, it is an empty pitcher again.
    for (let i = 0; i < 5; i++) use(m, pitcher, m);
    assert.deepEqual(
      [s.world.items.get(pitcher.serial)?.itemId, s.scripts.being(m).saved['bac']],
      [EMPTY_PITCHER, undefined],
    );
  });

  test('the drunk lose stamina and mana, hiccup and heave, and sober up a point at a time', async () => {
    const { s, saved, use } = await tavern();
    const m = s.person(1, 'Sot', 30, 30);
    const watcher = s.person(2, 'Barmaid', 31, 30);
    use(m, s.give(m, BOTTLE_OF_LIQUOR), m);
    assert.equal(saved(m)['bac'], 4);
    const stam = m.stam;
    withLuck(0, () => s.clock.advance(5000));
    assert.equal(saved(m)['bac'], 3);
    assert.equal(m.stam, stam - 1);
    assert.ok(s.clilocs(watcher).includes(500849), 'those near see *hic*');
    withLuck(0, () => s.clock.advance(15000));
    assert.equal(saved(m)['bac'], 0);
    assert.equal(s.clilocs(m).at(-1), 500850, 'You feel sober.');
  });

  test('a poisoned drink poisons whoever drinks it, and the poison goes with it when poured', async () => {
    const { s, use } = await tavern();
    const m = s.person(1, 'Victim', 30, 30);
    const wine = s.give(m, PITCHER_OF_WINE);
    s.scripts.thing(wine).set('poison', 1);
    const goblet = s.give(m, GOBLET);
    use(m, wine, goblet);
    assert.equal(s.scripts.thing(goblet).data['poison'], 1);
    use(m, goblet, m);
    assert.equal(s.scripts.being(m).poisoned, true);
  });
});

describe('potion kegs', () => {
  test('potions are poured in, one kind only, each bottle given back; drawn out into empty bottles; it is named and weighed by what it holds', async () => {
    const { s, data, inPack } = await tavern();
    const m = s.person(1, 'Alchemist', 30, 30);
    const being = s.scripts.being(m);
    const keg = s.world.items.get(being.give(KEG)!.serial)!;
    const pour = (kind: string): ItemRecord => {
      const potion = s.world.items.get(being.give(kind)!.serial)!;
      lift(s.world, m, potion.serial, potion.amount);
      drop(s.world, m, potion.serial, 0, 0, 0, keg.serial);
      return potion;
    };
    const bottles = inPack(m, BOTTLE).reduce((sum, item) => sum + item.amount, 0);
    const first = pour('greater heal potion');
    assert.equal(s.world.items.get(first.serial), undefined, 'the potion is poured in');
    assert.equal(s.clilocs(m).at(-1), 502237, 'You place the empty bottle in your backpack.');
    pour('greater heal potion');
    assert.deepEqual(
      [
        data(keg)['potion'],
        data(keg)['held'],
        data(keg)['weight'],
        s.world.items.get(keg.serial)?.data?.name,
      ],
      ['greater heal potion', 2, 21, 'a keg of greater heal potions'],
    );
    assert.equal(
      inPack(m, BOTTLE).reduce((sum, item) => sum + item.amount, 0),
      bottles + 2,
    );
    const other = pour('cure potion');
    assert.equal(
      s.clilocs(m).at(-1),
      502236,
      'You decide that it would be a bad idea to mix different types of potions.',
    );
    assert.ok(s.world.items.get(other.serial), 'the cure potion is not poured');
    // Drawn out: one empty bottle for each.
    s.scripts.use(m, keg);
    assert.deepEqual(s.clilocs(m).slice(-2), [502242, 502243]);
    assert.equal(data(keg)['held'], 1);
    s.scripts.use(m, keg);
    assert.equal(s.clilocs(m).at(-1), 502245, 'The keg is now empty.');
    assert.deepEqual(
      [data(keg)['held'], s.world.items.get(keg.serial)?.data?.name],
      [undefined, 'a specially lined keg for potions'],
    );
    const heals = s.world.items
      .childrenOf(s.world.items.equippedOn(m.serial, 21)!.serial)
      .filter((item) => item.data?.kind === 'greater heal potion');
    assert.equal(
      heals.reduce((sum, item) => sum + item.amount, 0),
      2,
    );
    s.scripts.use(m, keg);
    assert.equal(s.clilocs(m).at(-1), 502246, 'The keg is empty.');
    // Nothing but a potion goes in, and a full keg takes no more.
    assert.equal(inPack(m, BOTTLE).length, 0, 'both bottles were filled');
    const bottle = s.give(m, BOTTLE);
    lift(s.world, m, bottle.serial, 1);
    drop(s.world, m, bottle.serial, 0, 0, 0, keg.serial);
    assert.equal(
      s.clilocs(m).at(-1),
      502232,
      'The keg is not designed to hold that type of object.',
    );
    s.scripts.thing(keg).set('potion', 'cure potion');
    s.scripts.thing(keg).set('held', 100);
    pour('cure potion');
    assert.equal(s.clilocs(m).at(-1), 502233, 'The keg will not hold any more!');
  });
});

describe("Mondain's Legacy's milk and water", () => {
  async function farm(era: 'se' | 'ml' | 'sa') {
    const s = scene();
    const cow = (await bestiary()).find((kind) => kind.key === 'cow')!;
    s.scripts.builtin(cow);
    s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const m = s.person(1, 'Dairy', 30, 30);
    const use = (item: ItemRecord, at: Mobile | ItemRecord): void => {
      s.scripts.use(m, item);
      s.pick(m, at);
    };
    const data = (item: ItemRecord): Readonly<Record<string, unknown>> =>
      s.scripts.thing(item).data;
    const being = s.scripts.engine.makeCreature('cow', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    return { s, m, use, data, being, cow: s.world.mobiles.get(being.serial)! };
  }

  test('a cow fills an empty pitcher four times, then not for a day; not before the expansion', async () => {
    const before = await farm('se');
    const dry = before.s.give(before.m, EMPTY_PITCHER);
    before.use(dry, before.cow);
    assert.equal(before.data(dry)['content'], undefined);

    const { s, m, use, data, cow } = await farm('ml');
    for (let i = 0; i < 4; i++) {
      const pitcher = s.give(m, EMPTY_PITCHER);
      use(pitcher, cow);
      assert.deepEqual([data(pitcher)['content'], data(pitcher)['quantity']], ['milk', 5]);
      assert.equal(s.clilocs(m).at(-1), 1080197);
    }
    const fifth = s.give(m, EMPTY_PITCHER);
    use(fifth, cow);
    assert.equal(s.clilocs(m).at(-1), 1080198);
    assert.equal(data(fifth)['content'], undefined);
    const realNow = Date.now;
    Date.now = () => realNow() + 86_400_001;
    try {
      use(fifth, cow);
    } finally {
      Date.now = realNow;
    }
    assert.equal(data(fifth)['content'], 'milk', 'a day later');
  });

  test("another's tame cow is not milked, nor one out of reach", async () => {
    const { s, m, use, data, being, cow } = await farm('ml');
    const other = s.person(2, 'Owner', 32, 30);
    being.setMaster(s.scripts.being(other));
    const pitcher = s.give(m, EMPTY_PITCHER);
    use(pitcher, cow);
    assert.equal(s.clilocs(m).at(-1), 1071182);
    being.setMaster(s.scripts.being(m));
    s.world.relocate(m, { x: 27, y: 30, z: 0 });
    use(pitcher, cow);
    assert.equal(s.clilocs(m).at(-1), 1080400);
    s.world.relocate(m, { x: 30, y: 30, z: 0 });
    use(pitcher, cow);
    assert.equal(data(pitcher)['content'], 'milk', 'by its owner');
  });

  test("a town's empty barrel takes water, gives it, and is the town's barrel again when dry", async () => {
    const { s, m, use, data } = await farm('ml');
    const barrel = s.scripts.thing(
      s.scripts.createItem(0x0e77, { kind: 'world', map: 0, x: 31, y: 31, z: 0 })!,
    );
    barrel.setFixed(true);
    barrel.set('fillable', { box: 'FillableBarrel', most: 4 });
    const record = s.world.items.get(barrel.serial)!;
    const wares = barrel.add(0x0f3f, 1)!;
    const full = s.give(m, WATER_PITCHER);
    use(full, record);
    assert.equal(s.clilocs(m).at(-1), 500841, 'something in it');
    wares.remove();
    const ale = s.give(m, 0x1f95);
    use(ale, record);
    assert.equal(s.clilocs(m).at(-1), 500842, 'only water');
    use(full, record);
    assert.deepEqual([barrel.graphic, data(record)['water']], [0x154d, 5]);
    assert.equal(data(full)['quantity'], 0);
    const mug = s.give(m, 0x1f81);
    use(mug, record);
    assert.deepEqual([data(mug)['content'], data(mug)['quantity']], ['water', 5]);
    assert.deepEqual([barrel.graphic, data(record)['water']], [0x0e77, undefined]);
    assert.ok(barrel.fixed);
  });

  test('a tub of water holds fifty and is fixed; from Stygian Abyss an axe destroys it', async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { s, m, use, data } = await farm(era);
      const tub = s.scripts.thing(
        s.scripts.createItem('water tub', { kind: 'world', map: 0, x: 31, y: 31, z: 0 })!,
      );
      const record = s.world.items.get(tub.serial)!;
      assert.deepEqual([tub.graphic, tub.fixed, data(record)['water']], [0x0e7b, true, 50]);
      const pitcher = s.give(m, EMPTY_PITCHER);
      use(pitcher, record);
      assert.equal(data(record)['water'], 45);
      const axe = s.give(m, 0x0f43);
      use(axe, record);
      assert.equal(tub.exists, era === 'ml', era);
    }
  });
});
