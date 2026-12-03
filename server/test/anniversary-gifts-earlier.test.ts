import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import {
  ANNIVERSARY_FURNITURE,
  CRYSTAL_FURNITURE,
  SHADOW_FURNITURE,
  chimeOf,
} from '../scripts/game/features/anniversary-gifts/_data.ts';
import type { AnniversaryGifts } from '../scripts/game/features/anniversary-gifts/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The anniversary gifts before Time of Legends, each in its era by its
 * publish: the 9th (Mondain's Legacy), the 12th (Stygian Abyss) and the 13th
 * to 17th (High Seas); what each gives, and the things they are.
 */

const DAY = 86_400_000;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /anniversar|seasonal|addons|dyes|cleanup/i.test(String(one.where)),
    ),
    [],
  );
  const being = (m: Mobile): Being => s.scripts.being(m);
  const gifts = (): AnniversaryGifts =>
    s.world.services.get('anniversary-gifts') as unknown as AnniversaryGifts & {
      useTicket(t: Thing, by: Being): void;
      furnitureBox(t: Thing, by: Being): Thing | undefined;
    };
  const enter = (m: Mobile): void =>
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const inPack = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  const byCliloc = (m: Mobile, cliloc: number): Thing | undefined =>
    pack(m).find((one) => one.data['cliloc'] === cliloc);
  const person = (serial: number, daysOld = 400): Mobile => {
    const m = s.person(serial, `P${serial}`, 30, 30);
    m.record.createdAt = Date.now() - daysOld * DAY;
    return m;
  };
  const on = (key: string): void =>
    void s.scripts.setSetting('system:anniversary-gifts', key, 'on');
  return { s, being, gifts, enter, pack, inPack, byCliloc, person, on };
}

describe('the earlier anniversary gifts', () => {
  test('each is a seasonal event of its own era and season, from its publish', async () => {
    const tol = await world('tol');
    const listed = (tol.s.world.services.get('seasonal-events') as unknown as SeasonalEvents)
      .list()
      .filter((one) => one.key.startsWith('anniversary-gifts:'));
    assert.deepEqual(
      listed
        .filter((one) => Number(one.key.split(':')[1]) < 18)
        .map((one) => [one.key, one.since, one.publish, one.mode, one.season]),
      [
        ['anniversary-gifts:9', 'ml', 'Publish 43', 'off', { from: [11, 9], days: 30 }],
        ['anniversary-gifts:10', 'ml', 'Publish 47', 'off', { from: [9, 24], days: 31 }],
        ['anniversary-gifts:12', 'sa', 'Publish 61', 'off', { from: [10, 9], days: 31 }],
        ['anniversary-gifts:13', 'hs', 'Publish 68.3', 'off', { from: [11, 4], days: 30 }],
        ['anniversary-gifts:14', 'hs', 'Publish 72', 'off', { from: [9, 21], days: 41 }],
        ['anniversary-gifts:15', 'hs', 'Publish 78', 'off', { from: [9, 1], days: 30 }],
        ['anniversary-gifts:16', 'hs', 'Publish 83', 'off', { from: [9, 15], days: 30 }],
        ['anniversary-gifts:17', 'hs', 'Publish 86', 'off', { from: [9, 1], days: 45 }],
      ],
    );
    // Before its era, a gift turned on is not given.
    const ml = await world('ml');
    ml.on('twelfth');
    ml.on('ninth');
    const p = ml.person(1);
    withLuck(0, () => ml.enter(p));
    assert.equal(
      ml.inPack(p, 'twelfth anniversary gift ticket'),
      undefined,
      'no 12th before Stygian Abyss',
    );
    assert.ok(ml.byCliloc(p, 1076788), "the 9th's box in Mondain's Legacy");
    assert.equal((await world('aos')).s.world.services.get('anniversary-gifts'), undefined);
  });

  test("the 9th: a gift box of one crystal or shadow furniture deed, once, to a character thirty days old; the deed's pieces keep their own colour", async () => {
    const w = await world('ml');
    w.on('ninth');
    const young = w.person(1, 10);
    w.enter(young);
    assert.equal(w.byCliloc(young, 1076788), undefined, 'not at ten days');
    const p = w.person(2);
    withLuck(0, () => w.enter(p));
    const box = w.byCliloc(p, 1076788)!;
    assert.ok(
      w.s.clilocs(p).includes(1076789),
      'Happy 9th Anniversary! A gift box has been created in your backpack.',
    );
    const inside = box.contents();
    assert.equal(inside.length, 1);
    assert.equal(inside[0]!.kind, ANNIVERSARY_FURNITURE[0]![0]);
    assert.equal(inside[0]!.hue, 1173, 'a crystal deed is of the crystal colour');
    assert.equal(inside[0]!.data['blessed'], true);
    w.enter(p);
    assert.equal(w.pack(p).filter((one) => one.data['cliloc'] === 1076788).length, 1, 'once');
    // Every piece of furniture is an add-on of Mondain's Legacy, its deed coloured and not its pieces.
    for (const [deed, cliloc, hue] of ANNIVERSARY_FURNITURE) {
      const type = ADDONS.find((one) => one.deed === deed)!;
      assert.deepEqual(
        [type.cliloc, type.deedHue, type.hue, type.since],
        [cliloc, hue, undefined, 'ml'],
      );
    }
    assert.equal(CRYSTAL_FURNITURE.length + SHADOW_FURNITURE.length, 18);
  });

  test('the crystal and shadow tokens give a box of all their furniture; the 20th token offers them', async () => {
    const w = await world('tol');
    const p = w.person(1);
    const token = w.being(p).give('shadow token', 1)!;
    assert.equal(token.data['cliloc'], 1076594);
    const box = (w.gifts() as unknown as { furnitureBox(t: Thing, b: Being): Thing }).furnitureBox(
      token,
      w.being(p),
    );
    assert.equal(box.data['cliloc'], 1076713);
    assert.deepEqual(
      box
        .contents()
        .map((one) => one.kind)
        .sort(),
      SHADOW_FURNITURE.map(([deed]) => deed).sort(),
    );
    assert.equal(token.exists, false);
    const twentieth = w.being(p).give('twentieth anniversary gift token', 1)!;
    const made = w.gifts().redeem(twentieth, w.being(p), 'crystal token');
    assert.equal(made?.kind, 'crystal token');
  });

  test('the 12th: a ticket, chosen into its bag with the cake; the mailbox is of Stygian Abyss', async () => {
    const w = await world('sa');
    w.on('twelfth');
    const p = w.person(1);
    w.enter(p);
    assert.ok(
      w.s.clilocs(p).includes(1113932),
      'An anniversary gift ticket has been placed in your backpack.',
    );
    const ticket = w.inPack(p, 'twelfth anniversary gift ticket')!;
    assert.equal(ticket.data['cliloc'], 1113931);
    const made = w.gifts().redeem(ticket, w.being(p), 'mailbox');
    assert.equal(made?.kind, 'mailbox');
    const bag = w.byCliloc(p, 1113929)!;
    assert.deepEqual(
      bag
        .contents()
        .map((one) => one.kind)
        .sort(),
      ['mailbox', 'twelfth anniversary cake'],
    );
    assert.equal(ticket.exists, false);
    // The cake is eaten.
    const cake = bag.contents().find((one) => one.kind === 'twelfth anniversary cake')!;
    w.s.scripts.use(p, w.s.world.items.get(cake.serial)!);
    assert.equal(cake.exists, false);
  });

  test("the 13th's ticket: a clock, a planter or the others, in its green bag with the fruit basket; the 14th's the same choices", async () => {
    const w = await world('hs');
    w.on('thirteenth');
    w.on('fourteenth');
    const p = w.person(1);
    w.enter(p);
    const ticket = w.inPack(p, 'thirteenth anniversary gift ticket')!;
    const fourteenth = w.inPack(p, 'fourteenth anniversary gift ticket')!;
    assert.ok(ticket && fourteenth);
    w.gifts().useToken(ticket, w.being(p));
    const layout = w.s.packets(p, 0xb0).at(-1)!.toString('latin1');
    for (const cliloc of [1149900, 1149901, 1149902, 1149903, 1149904, 1149905, 1149908, 1149909])
      assert.ok(layout.includes(String(cliloc)), `offers ${cliloc}`);
    assert.equal(
      w.gifts().redeem(ticket, w.being(p), 'large grandfather clock')?.kind,
      'large grandfather clock',
    );
    const bag = w.byCliloc(p, 1149867)!;
    assert.equal(bag.hue, 0x3f);
    assert.ok(bag.contents().some((one) => one.kind === 'thirteenth anniversary fruit basket'));
    assert.equal(
      w.gifts().redeem(fourteenth, w.being(p), 'grecian planter')?.data['cliloc'],
      1149906,
    );
    assert.ok(w.byCliloc(p, 1151618), 'the 14th anniversary gift bag');
  });

  test('a grandfather clock tells the time, and chimes on the hour the louder at midnight, six, noon and eighteen', async () => {
    assert.deepEqual([0, 6, 12, 18, 3, 21].map(chimeOf), [1634, 1634, 1634, 1634, 1635, 1635]);
    const w = await world('hs');
    const p = w.person(1);
    const clock = w.being(p).give('small grandfather clock', 1)!;
    w.s.scripts.use(p, w.s.world.items.get(clock.serial)!);
    assert.ok(w.s.clilocs(p).includes(1042958), '~1_TIME~ to be exact');
  });

  test('the 15th: the harpsichord and its roll, three muffins that go boom, and a cake of ten slices decorated by its owner', async () => {
    const w = await world('hs');
    w.on('fifteenth');
    const p = w.person(1);
    withLuck(0, () => w.enter(p));
    const bag = w.byCliloc(p, 1153146)!;
    assert.ok(w.s.clilocs(p).includes(1153147));
    const kinds = bag.contents().map((one) => one.kind);
    assert.equal(kinds.filter((one) => one === 'anniversary muffin').length, 3);
    for (const kind of ['harpsichord deed', 'harpsichord roll', 'fifteenth anniversary cake'])
      assert.ok(kinds.includes(kind), kind);
    const cake = bag.contents().find((one) => one.kind === 'fifteenth anniversary cake')!;
    assert.deepEqual(cake.data['nameLine'], { cliloc: 1153150, args: 'P1' });
    for (let i = 0; i < 10; i++) w.s.scripts.use(p, w.s.world.items.get(cake.serial)!);
    assert.equal(cake.exists, false, 'gone with its last slice');
    assert.equal(
      w.pack(p).filter((one) => one.kind === 'fifteenth anniversary cake slice').length,
      10,
    );
    const muffin = bag.contents().find((one) => one.kind === 'anniversary muffin')!;
    w.s.scripts.use(p, w.s.world.items.get(muffin.serial)!);
    assert.equal(muffin.exists, false, 'boom');
  });

  test('the 16th: the serving tray and the plant deed, which makes the plant chosen', async () => {
    const w = await world('hs');
    w.on('sixteenth');
    const p = w.person(1);
    w.enter(p);
    const bag = w.byCliloc(p, 1154356)!;
    const tray = bag.contents().find((one) => one.kind === 'sixteenth anniversary serving tray')!;
    assert.equal(tray.data['cliloc'], 1154422);
    const deed = bag.contents().find((one) => one.kind === 'sixteenth anniversary plant deed')!;
    deed.putIn(w.being(p).pack!);
    w.s.scripts.use(p, w.s.world.items.get(deed.serial)!);
    const [serial, open] = [...p.gumps.entries()].at(-1)!;
    w.s.answer(p, serial, open.typeId, 4); // the third choice: the japanese maple, south
    await new Promise((resolve) => setImmediate(resolve));
    const maple = w.inPack(p, 'japanese maple');
    assert.ok(maple, 'the Japanese maple');
    assert.equal(deed.exists, false);
  });

  test('the 17th: the marble bar, its sink filled from a pitcher, the bar sign lit, and the engraved broadsword', async () => {
    const w = await world('hs');
    w.on('seventeenth');
    const p = w.person(1);
    w.enter(p);
    const bag = w.byCliloc(p, 1155416)!;
    const kinds = bag
      .contents()
      .map((one) => one.kind ?? `0x${one.graphic.toString(16)}`)
      .sort();
    // The broadsword (0xF5E) is of the blade kind, as every sword is, so that it carves.
    assert.deepEqual(kinds, [
      'bar sign',
      'blade',
      'marble bar countertop',
      'marble bar countertop',
      'marble bar countertop cabinet',
      'marble bar sink',
    ]);
    const sword = bag.contents().find((one) => one.graphic === 0xf5e)!;
    assert.deepEqual(sword.data['nameLine'], { cliloc: 1155422, args: 'the staff\tP1' });
    const sign = bag.contents().find((one) => one.kind === 'bar sign')!;
    sign.putIn(w.being(p).pack!);
    w.s.scripts.use(p, w.s.world.items.get(sign.serial)!);
    assert.equal(sign.graphic, 0x9a0d, 'lit');
    w.s.scripts.use(p, w.s.world.items.get(sign.serial)!);
    assert.equal(sign.graphic, 0x9a0c, 'out');
    const sink = bag.contents().find((one) => one.kind === 'marble bar sink')!;
    sink.putIn(w.being(p).pack!);
    const pitcher = w.being(p).give('pitcher of water', 1) ?? w.being(p).give('pitcher', 1);
    assert.ok(pitcher, 'a pitcher');
    const bev = w.s.world.services.get('beverages') as unknown as {
      fill(t: Thing, d: string, q: number): void;
    };
    bev.fill(pitcher, 'water', 5);
    w.s.scripts.use(p, w.s.world.items.get(pitcher.serial)!);
    w.s.pick(p, w.s.world.items.get(sink.serial)!);
    assert.equal(sink.graphic, 0x9a15, 'the sink is filled');
    w.s.scripts.use(p, w.s.world.items.get(sink.serial)!);
    assert.equal(sink.graphic, 0x99cb, 'and let out');
  });
});
