import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const GOLD = 0x0eed,
  CHECK = 0x14f0,
  INGOT = 0x1bf2,
  LOG = 0x1bdd,
  BOTTLE = 0x0f0e,
  CLOTH = 0x1766;

async function bank() {
  const s = scene();
  await s.scripts.load(null);
  // Gold and ingots pile up, as the client's own files have them (the test's have none of them).
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    [GOLD, INGOT, LOG, BOTTLE, CLOTH].includes(graphic)
      ? { layer: 0, container: false, stackable: true }
      : traits(graphic);
  const banker = s.npcs.spawn('banker', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
  const heard = (mobile: Mobile): string[] =>
    s.packets(mobile, 0xae).map((p) =>
      Buffer.from(p.subarray(48, p.length - 2))
        .swap16()
        .toString('utf16le'),
    );
  const boxOf = (mobile: Mobile): ItemRecord => {
    s.scripts.being(mobile).bankBox;
    return s.world.items.equippedOn(mobile.serial, 0x1d)!;
  };
  const inBox = (mobile: Mobile, graphic: number): ItemRecord[] =>
    s.world.items.childrenOf(boxOf(mobile).serial).filter((item) => item.itemId === graphic);
  const goldIn = (mobile: Mobile): number =>
    inBox(mobile, GOLD).reduce((sum, item) => sum + item.amount, 0);
  const deposit = (mobile: Mobile, graphic: number, amount: number): ItemRecord =>
    s.world.items.create(
      graphic,
      { kind: 'container', parent: boxOf(mobile).serial, x: 50, y: 50 },
      amount,
    );
  /** Opens the bank where they stand, so what is in it is within reach. */
  const open = (mobile: Mobile): void => s.say(mobile, 'bank');
  /** What scripts keep on a thing. */
  const data = (item: ItemRecord): Readonly<Record<string, unknown>> => s.scripts.thing(item).data;
  return { s, banker, heard, boxOf, inBox, goldIn, deposit, open, data };
}

describe('bank checks', () => {
  test('a banker writes a check from the gold in the bank, within his limits, and not for a criminal', async () => {
    const { s, heard, inBox, goldIn, deposit, data } = await bank();
    const pat = s.person(1, 'Pat', 30, 30);
    deposit(pat, GOLD, 30000);
    s.say(pat, 'check 100');
    assert.match(heard(pat).at(-1)!, /paltry amount/);
    s.say(pat, 'check 2000000');
    assert.match(heard(pat).at(-1)!, /policies prevent/);
    s.say(pat, 'check 40000');
    assert.match(heard(pat).at(-1)!, /not so much gold/);
    s.say(pat, 'check 25000');
    assert.match(heard(pat).at(-1)!, /placed a check in the amount of: 25000/);
    const [check] = inBox(pat, CHECK);
    assert.ok(check);
    assert.deepEqual(
      [check.hue, data(check)['worth'], data(check)['blessed'], goldIn(pat)],
      [0x34, 25000, true, 5000],
    );
    // The balance counts it.
    s.say(pat, 'balance');
    assert.match(heard(pat).at(-1)!, /balance is 30000 gold/);
    // Looked at, it says what it is worth.
    assert.equal(s.scripts.looks(check), 'A bank check: 25000');

    s.scripts.being(pat).setCriminal(true);
    s.say(pat, 'check 5000');
    assert.match(heard(pat).at(-1)!, /business with a criminal/);
    // Nor will he hand a criminal gold, say what they have, or open their box.
    s.say(pat, 'withdraw 100');
    assert.match(heard(pat).at(-1)!, /business with a criminal/);
    assert.equal(s.scripts.being(pat).gold, 0, 'nothing handed over');
    s.say(pat, 'balance');
    assert.match(heard(pat).at(-1)!, /business with a criminal/);
    s.say(pat, 'bank');
    assert.match(heard(pat).at(-1)!, /criminal and cannot access thy bank box/);
  });

  test('a check is cashed only in the bank box, into piles of gold; and the bank spends its checks after its gold', async () => {
    const { s, heard, boxOf, inBox, goldIn, deposit, open, data } = await bank();
    const pat = s.person(1, 'Pat', 30, 30);
    deposit(pat, GOLD, 70000);
    s.say(pat, 'check 70000');
    const check = inBox(pat, CHECK)[0]!;
    // In the pack it will not cash.
    const pack = s.world.items.equippedOn(pat.serial, 21)!;
    s.world.items.move(check, { kind: 'container', parent: pack.serial, x: 1, y: 1 });
    s.scripts.use(pat, check);
    assert.equal(s.clilocs(pat).at(-1), 1047026, 'That must be in your bank box to use it.');
    s.world.items.move(check, { kind: 'container', parent: boxOf(pat).serial, x: 1, y: 1 });
    open(pat);
    s.scripts.use(pat, check);
    assert.equal(s.world.items.get(check.serial), undefined, 'cashed');
    assert.deepEqual(
      inBox(pat, GOLD)
        .map((pile) => pile.amount)
        .sort((a, b) => b - a),
      [60000, 10000],
    );
    const said = s.packets(pat, 0xcc).at(-1)!;
    assert.equal(said.readUInt32BE(14), 1042672, 'Gold was deposited in your account:');
    assert.match(said.toString('latin1'), /70000/);

    // Withdrawing and buying spend the gold first, then the checks.
    for (const pile of inBox(pat, GOLD)) s.world.items.delete(pile);
    deposit(pat, GOLD, 300);
    const written = s.scripts.createItem('bank check', {
      kind: 'container',
      parent: boxOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.thing(written).set('worth', 6000);
    s.say(pat, 'balance');
    assert.match(heard(pat).at(-1)!, /balance is 6300 gold/);
    s.say(pat, 'withdraw 1000');
    assert.match(heard(pat).at(-1)!, /withdrawn gold/);
    assert.deepEqual([goldIn(pat), data(written)['worth']], [0, 5300]);
    const trade = s.world.services.get('trade') as unknown as {
      takeFromBank(who: unknown, amount: number): boolean;
      depositInBank(who: unknown, amount: number): number;
      balance(who: unknown): number;
    };
    const being = s.scripts.being(pat);
    assert.equal(trade.takeFromBank(being, 5300), true);
    assert.equal(s.world.items.get(written.serial), undefined, 'spent to the last');
    assert.equal(trade.takeFromBank(being, 1), false);
    // Paid in, gold goes in as a pile under 5,000 and as checks above.
    assert.equal(trade.depositInBank(being, 2_004_000), 2_004_000);
    assert.deepEqual(
      [...inBox(pat, CHECK).map((c) => data(c)['worth']), goldIn(pat)],
      [1_000_000, 1_000_000, 4000],
    );
    assert.equal(trade.balance(being), 2_004_000);
  });
});

describe('commodity deeds', () => {
  test('a banker sells one; in the bank it is filled with a pile, says what it holds, and is redeemed for it', async () => {
    const { s, banker, boxOf, inBox, deposit, open, data } = await bank();
    const pat = s.person(1, 'Pat', 30, 30);
    assert.ok(
      s.scripts
        .being(banker)
        .shop?.sells.some((ware) => ware.item === 'commodity deed' && ware.price === 5),
    );
    assert.ok(
      s.scripts
        .being(banker)
        .shop?.sells.some((ware) => ware.item === 'contract of employment' && ware.price === 1252),
    );
    const deed = s.scripts.createItem('commodity deed', {
      kind: 'container',
      parent: boxOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    assert.deepEqual([deed.hue, data(deed)['blessed']], [0x47, true]);
    const ingots = deposit(pat, INGOT, 500);
    s.world.items.setHue(ingots, 0x973);
    s.scripts.use(pat, deed);
    assert.equal(
      s.told(pat).at(-1),
      'That is too far away.',
      'not until the bank is open where they stand',
    );
    open(pat);
    s.scripts.use(pat, deed);
    assert.equal(s.clilocs(pat).at(-1), 1047029, 'Target the commodity to fill this deed with.');
    s.pick(pat, ingots);
    assert.equal(s.clilocs(pat).at(-1), 1047030, 'The commodity deed has been filled.');
    assert.equal(s.world.items.get(ingots.serial), undefined, 'the pile is held by the deed');
    assert.equal(deed.hue, 0x592);
    assert.deepEqual(s.scripts.looks(deed), { cliloc: 1115599, args: `500\t#${1020000 + INGOT}` });

    // A bottle is not a commodity of these eras; a pile outside the bank will not do.
    const deed2 = s.scripts.createItem('commodity deed', {
      kind: 'container',
      parent: boxOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.use(pat, deed2);
    s.pick(pat, deposit(pat, BOTTLE, 10));
    assert.equal(s.clilocs(pat).at(-1), 1047027);
    s.scripts.use(pat, deed2);
    s.pick(pat, s.give(pat, LOG, 10));
    assert.equal(s.clilocs(pat).at(-1), 1047026);

    s.scripts.use(pat, deed);
    assert.equal(s.clilocs(pat).at(-1), 1047031, 'The commodity has been redeemed.');
    assert.equal(s.world.items.get(deed.serial), undefined);
    const back = inBox(pat, INGOT);
    assert.deepEqual(
      back.map((pile) => [pile.amount, pile.hue]),
      [[500, 0x973]],
    );

    // Redeemed beside a pile of the same thing in another colour, it is a pile of its own: the other keeps its colour.
    const plain = deposit(pat, CLOTH, 10);
    const dyed = deposit(pat, CLOTH, 5);
    s.world.items.setHue(dyed, 0x21);
    const deed3 = s.scripts.createItem('commodity deed', {
      kind: 'container',
      parent: boxOf(pat).serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.use(pat, deed3);
    s.pick(pat, dyed);
    assert.equal(s.clilocs(pat).at(-1), 1047030);
    s.scripts.use(pat, deed3);
    assert.equal(s.clilocs(pat).at(-1), 1047031);
    assert.deepEqual(
      inBox(pat, CLOTH)
        .map((pile) => [pile.amount, pile.hue])
        .sort((a, b) => b[0]! - a[0]!),
      [
        [10, 0],
        [5, 0x21],
      ],
    );
    assert.equal(plain.hue, 0);
  });
});
