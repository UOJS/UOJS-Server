import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AccountStore } from '../src/accounts/account-store.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { StarterPack } from '../scripts/game/features/store-items/starter-pack.ts';
import type { ItemSets } from '../scripts/game/items/item-sets.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { scene } from './support/scene.ts';

/**
 * Endless Journey's Deluxe Starter Pack (Publish 99): its atlases, full
 * spellbooks, Journeyman's Armor token, collection and dungeon point tokens
 * and gold, all bound to the account and shard.
 */

async function world(era: EraKey = 'ej') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  const store = new AccountStore([], () => undefined);
  const accountOf = new Map<number, string>();
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accounts: (name: string) =>
        store
          .get(name)
          ?.characters.filter((one): one is number => typeof one === 'number' && one > 0) ?? [],
      accountOf: (serial: number) => accountOf.get(serial),
      accountCreated: (name: string) => (store.get(name) ? 1 : undefined),
      accountGold: (name: string) => {
        const account = store.get(name);
        return account ? (account.gold ?? 0) : undefined;
      },
      setAccountGold: (name: string, gold: number) => {
        const account = store.get(name);
        return account !== undefined && store.setGold(account, gold);
      },
      accountKind: (name: string) => (store.get(name) ? 'full' : undefined),
      setAccountKind: () => false,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /starter|collections|blackthorn|despise|void|item-sets|atlas/i.test(String(one.where)),
    ),
    [],
  );
  const person = async (serial: number, account: string): Promise<Mobile> => {
    const m = s.person(serial, `P${serial}`, 30, 30);
    if (!store.get(account)) await store.createAccount(account, 'secret');
    const record = store.get(account)!;
    const slot = record.characters.findIndex((one) => !one);
    record.characters[slot] = serial;
    accountOf.set(serial, account);
    return m;
  };
  const being = (m: Mobile): Being => s.scripts.being(m);
  const starter = () => s.world.services.get('starter-pack') as unknown as StarterPack;
  const inPack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const gold = (account: string): number => store.get(account)?.gold ?? 0;
  return { s, person, being, starter, inPack, gold };
}

describe('the Deluxe Starter Pack', () => {
  test('a store item of Endless Journey, not before', async () => {
    const tol = await world('tol');
    const p = await tol.person(1, 'one');
    assert.equal(tol.being(p).give('deluxe starter pack', 1), undefined);
  });

  test('used, it gives its list, bound to the account and shard, and 100,000 gold to the account', async () => {
    const w = await world();
    const p = await w.person(1, 'one');
    const token = w.being(p).give('deluxe starter pack', 1)!;
    assert.equal(token.data['cliloc'], 1158368);
    const before = w.gold('one');
    w.s.scripts.use(p, w.s.world.items.get(token.serial)!);
    assert.equal(token.exists, false, 'spent');
    assert.equal(w.gold('one') - before, 100_000);
    const things = w.inPack(p);
    const atlases = things.filter((one) => one.kind === 'runic atlas');
    assert.equal(atlases.length, 2);
    const hunters = atlases.find((one) => one.data['cliloc'] === 1158355)!;
    assert.ok(hunters, "the Runic Hunter's Atlas");
    const made = things.filter((one) => one.data['accountBound'] === true);
    const engine = w.s.scripts.engine;
    /** The spells written in the pack's book of a look (the character's own first spellbook is not bound). */
    const spells = (graphic: number): number =>
      engine.spellsIn(made.find((one) => one.graphic === graphic)!).length;
    assert.equal(spells(0x0efa), 64, 'Magery');
    assert.equal(spells(0x2253), 17, 'Necromancy');
    assert.equal(spells(0x2252), 10, 'Chivalry');
    assert.equal(spells(0x2d9d), 16, 'Mysticism');
    for (const graphic of [0x238c, 0x23a0])
      assert.ok(
        made.some((one) => one.graphic === graphic),
        'Bushido and Ninjitsu',
      );
    assert.equal(made.length, 2 + 6 + 3, 'every thing of it bound');
    for (const one of made) {
      assert.equal(one.data['account'], 'one');
      assert.equal(one.data['shardBound'], true);
    }
    const tooltips = w.s.world.services.get('tooltips') as unknown as {
      item(thing: Thing): { cliloc: number }[];
    };
    const lines = tooltips.item(hunters).map((one) => one.cliloc);
    assert.ok(lines.includes(1155526) && lines.includes(1155536), 'Account Bound, Shard Bound');
    // The Hunter's Atlas takes no runes.
    const rune = w.s.give(p, 0x1f14);
    w.s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'a field' });
    lift(w.s.world, p, rune.serial, 1);
    drop(w.s.world, p, rune.serial, 0, 0, 0, hunters.serial);
    assert.equal(hunters.contents().length, 0);
    assert.ok(w.s.clilocs(p).includes(1158336), 'You may not add runes to this item.');
  });

  test("the armour token gives the Journeyman's Armor of its user's race; whole, the note's numbers", async () => {
    const w = await world();
    const p = await w.person(1, 'one');
    w.being(p).give('deluxe journeymans armor token', 1)!.set('account', 'one');
    const token = w.inPack(p).find((one) => one.kind === 'deluxe journeymans armor token')!;
    w.s.scripts.use(p, w.s.world.items.get(token.serial)!);
    const bag = w.inPack(p).find((one) => one.data['cliloc'] === 1158370)!;
    assert.ok(bag, "A Bag of Journeyman's Armor");
    assert.deepEqual(
      bag
        .contents()
        .map((one) => one.kind)
        .sort(),
      [
        'journeymans leather cap',
        'journeymans leather gloves',
        'journeymans leather gorget',
        'journeymans leather leggings',
        'journeymans leather sleeves',
        'journeymans leather tunic',
      ],
    );
    assert.ok(bag.contents().every((one) => one.data['account'] === 'one'));
    const sets = w.s.world.services.get('item-sets') as unknown as ItemSets;
    const worn = sets.worn(bag.contents());
    assert.equal(worn[0]?.whole, true, 'the six make it whole');
    const { set } = sets.setOf(bag.contents()[0]!)!;
    assert.deepEqual(set.properties, {
      hitsBonus: 15,
      manaBonus: 17,
      stamBonus: 17,
      lowerManaCost: 30,
      regenHits: 6,
      regenMana: 6,
      regenStam: 10,
      strBonus: 5,
      dexBonus: 5,
      intBonus: 5,
      lowerReagentCost: 100,
    });
    // Each resistance of the whole set: the pieces' own and the bonus, 70.
    for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const) {
      const own = bag
        .contents()
        .reduce((sum, one) => sum + (w.s.scripts.engine.resistsOf(one.graphic)?.[kind] ?? 0), 0);
      assert.equal(own + set.resists![kind], 70, kind);
    }
    // A gargoyle has the gargish four.
    const g = await w.person(2, 'two');
    w.being(g).setRace('gargoyle');
    const theirs = w.being(g).give('deluxe journeymans armor token', 1)!;
    w.s.scripts.use(g, w.s.world.items.get(theirs.serial)!);
    const gargish = w.inPack(g).find((one) => one.data['cliloc'] === 1158370)!;
    assert.equal(gargish.contents().length, 4);
    assert.ok(gargish.contents().every((one) => one.kind!.startsWith('journeymans gargish')));
  });

  test('the dungeon point token: 100 Blackthorn, 1,000 Despise and 1,000 Covetous points', async () => {
    const w = await world();
    const p = await w.person(1, 'one');
    const token = w.being(p).give('dungeon point award token', 1)!;
    w.s.scripts.use(p, w.s.world.items.get(token.serial)!);
    assert.equal(token.exists, false);
    type Points = { addPoints(who: Being, amount: number): number };
    const points = (service: string): number =>
      (w.s.world.services.get(service) as unknown as Points).addPoints(w.being(p), 0);
    assert.equal(points('blackthorn-dungeon'), 100);
    assert.equal(w.being(p).saved['despiseCrystals'], 1000);
    assert.equal(points('void-pool'), 1000);
    const told = w.s.clilocs(p);
    for (const cliloc of [1158359, 1153423, 1158361])
      assert.ok(told.includes(cliloc), String(cliloc));
  });

  test('the collection token: 500,000 points at the collection aimed at', async () => {
    const w = await world();
    const p = await w.person(1, 'one');
    const token = w.being(p).give('community collection point award token', 1)!;
    const box = w.being(p).give('vesper donation box', 1)!;
    box.place({ map: 0, x: 31, y: 30, z: 0 });
    assert.equal(w.starter().awardCollection(token, w.being(p), box), true);
    assert.equal(token.exists, false);
    const collections = w.s.world.services.get('collections') as unknown as {
      playerPoints(who: Being, key: string): number;
    };
    assert.equal(collections.playerPoints(w.being(p), 'vesper museum'), 500_000);
    assert.ok(w.s.clilocs(p).includes(1158364));
  });

  test("another account's character cannot use what is bound; it holds over a restart", async () => {
    const w = await world();
    const p = await w.person(1, 'one');
    const q = await w.person(2, 'two');
    const token = w.being(q).give('dungeon point award token', 1)!;
    token.set('account', 'one');
    token.set('accountBound', true);
    w.s.scripts.use(q, w.s.world.items.get(token.serial)!);
    assert.equal(token.exists, true, 'not spent');
    assert.ok(w.s.clilocs(q).includes(1151920) || w.s.clilocs(q).includes(1158367));
    // Not traded to another account.
    const mine = w.being(p).give('dungeon point award token', 1)!;
    mine.set('account', 'one');
    mine.set('accountBound', true);
    assert.notEqual(
      w.s.scripts.engine.forbidden('trade', w.being(p), { to: w.being(q), thing: mine }),
      undefined,
    );
    const again = w.s.restart();
    const kept = again.scripts.thing(again.world.items.get(mine.serial)!);
    assert.deepEqual([kept.data['account'], kept.data['accountBound']], ['one', true]);
    again.loop.stop();
  });
});
