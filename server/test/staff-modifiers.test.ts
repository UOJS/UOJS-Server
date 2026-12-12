import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { system } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { passes, splitCondition } from '../scripts/game/_conditions.ts';
import { scene } from './support/scene.ts';

async function setUp(more?: Parameters<ReturnType<typeof scene>['scripts']['builtin']>[0]) {
  const s = scene();
  if (more) s.scripts.builtin(more);
  await s.scripts.load(null);
  const gm = s.person(1, 'GM', 30, 30);
  gm.accessLevel = 1;
  const pat = s.person(2, 'Pat', 32, 30);
  /** Types a command, then answers each cursor it hands out in turn: what they are told after the last click (after the command, if there is none). */
  const run = (
    who: Mobile,
    text: string,
    ...picks: (Mobile | { x: number; y: number } | Parameters<typeof s.pick>[1])[]
  ): string[] => {
    const before = s.told(who).length;
    assert.equal(s.scripts.command(who, text), true, `${text} is not a command`);
    let from = before;
    for (const pick of picks) {
      from = s.told(who).length;
      s.pick(who, pick);
    }
    return s.told(who).slice(from);
  };
  const ground = (graphic: number, x: number, y: number, hue = 0) => {
    const made = s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
    if (hue) made.hue = hue;
    return made;
  };
  const alive = (one: Mobile): boolean => s.world.mobiles.has(one.serial) && !one.dead;
  return { s, gm, pat, run, ground, alive };
}

describe('conditions after a command done to many', () => {
  const thing = (props: Record<string, string | number | boolean>) => ({
    sorts: ['item' as const],
    read: (key: string) => props[key],
  });

  test('where, the sort, tests joined by and and or, and a limit', () => {
    const split = splitCondition(
      ['where', 'item', 'hue', '==', '0x21', 'or', 'amount', '>', '5', 'limit', '3'],
      false,
    );
    assert.deepEqual(split.rest, []);
    assert.equal(split.condition?.sort, 'item');
    assert.equal(split.condition?.limit, 3);
    const condition = split.condition!;
    assert.equal(passes(condition, thing({ hue: 33, amount: 1 })), true, '0x21 is 33');
    assert.equal(passes(condition, thing({ hue: 0, amount: 6 })), true);
    assert.equal(passes(condition, thing({ hue: 0, amount: 5 })), false);
    assert.equal(passes(condition, { sorts: ['mobile', 'player'], read: () => 33 }), false);
  });

  test('words without regard to case, in quotes when several, and not', () => {
    const { condition } = splitCondition(
      ['where', 'name', 'is', '"Lord', 'British"', 'and', 'not', 'title', 'contains', 'king'],
      false,
    );
    assert.equal(passes(condition!, thing({ name: 'lord british', title: 'the Wise' })), true);
    assert.equal(passes(condition!, thing({ name: 'Lord British', title: 'the King' })), false);
    assert.equal(passes(condition!, thing({ title: 'the Wise' })), false, 'no name: fails');
  });

  test('a condition mistyped is refused, never a command done to all; words that are no condition are a command’s own', () => {
    assert.match(
      splitCondition(['where', 'hue', '=>', '5'], false).problem ?? '',
      /not a condition/,
    );
    assert.match(splitCondition(['limit', 'none'], false).problem ?? '', /limit/);
    assert.deepEqual(splitCondition(['meet', 'where', 'the', 'bank', 'is'], true), {
      rest: ['meet', 'where', 'the', 'bank', 'is'],
    });
    assert.deepEqual(splitCondition(['the', 'speed', 'limit', '5'], true).rest, [
      'the',
      'speed',
      'limit',
      '5',
    ]);
    const told = splitCondition(['hello', 'where', 'name', 'starts', 'p'], true);
    assert.deepEqual(told.rest, ['hello']);
    assert.equal(told.condition?.tests[0]?.[0]?.op, 'starts');
  });
});

describe('commands done to many', () => {
  test('[m is [multi; [tele by it, again after each click', async () => {
    const { gm, run, s } = await setUp();
    run(gm, '[m tele', { x: 40, y: 41 });
    assert.deepEqual([gm.x, gm.y], [40, 41]);
    assert.ok(gm.targetRequest, 'asked again');
    s.pick(gm, { x: 42, y: 43 });
    assert.deepEqual([gm.x, gm.y], [42, 43]);
    (gm.targetRequest as { onCancel?: () => void } | undefined)?.onCancel?.();
    // [tele is for clicks one at a time, not for many.
    assert.match(run(gm, '[area tele')[0] ?? '', /^Usage: \[area <command>, one of: /);
  });

  test('[area does to items as well as mobiles, where the command is for them', async () => {
    const { gm, pat, run, s, ground, alive } = await setUp();
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 31, z: 0 }, 0)!;
    const red = ground(0x1363, 34, 32, 0x21);
    const plain = ground(0x1363, 34, 33);
    const far = ground(0x1363, 60, 60, 0x21);
    // [delete is never for players: they are not even asked about.
    assert.deepEqual(
      run(gm, '[area delete where item hue == 0x21', { x: 29, y: 29 }, { x: 40, y: 40 }),
      ['Deleted.'],
    );
    assert.equal(s.world.items.get(red.serial), undefined);
    assert.ok(s.world.items.get(plain.serial) && s.world.items.get(far.serial));
    assert.ok(alive(cow) && alive(pat));
    assert.deepEqual(run(gm, '[area delete', { x: 29, y: 29 }, { x: 40, y: 40 }), [
      'Deleted. (2 times)',
    ]);
    assert.ok(!alive(cow) && alive(pat) && !s.world.items.get(plain.serial));
  });

  test('[area takes its corners, and [contained its container, typed in place of clicks', async () => {
    const { gm, pat, run, s, ground } = await setUp();
    ground(0x1363, 34, 32, 0x21);
    ground(0x1363, 50, 50, 0x21);
    assert.deepEqual(run(gm, '[area 40 35 29 29 count where item'), [
      'There is 1: 0 mobiles and 1 item.',
    ]);
    assert.equal(gm.targetRequest, undefined, 'no cursor was handed out');
    const pack = s.world.items.equippedOn(pat.serial, 21)!;
    const dagger = s.give(pat, 0x0f52);
    assert.deepEqual(
      run(gm, `[contained 0x${pack.serial.toString(16)} set hue 0x22 where itemid == 0xf52`),
      ['Property has been set.'],
    );
    assert.equal(dagger.hue, 0x22);
    assert.deepEqual(run(gm, `[contained 0x${dagger.serial.toString(16)} count`), [
      'That is not a container.',
    ]);
  });

  test('[range and [screen gather around you; [count and [list are for many alone', async () => {
    const { gm, run, s, ground } = await setUp();
    s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0);
    s.npcs.spawn('cow', { map: 0, x: 45, y: 30, z: 0 }, 0);
    ground(0x0eed, 31, 31);
    assert.deepEqual(run(gm, '[range 5 count'), ['There are 3: 2 mobiles and 1 item.']);
    assert.deepEqual(run(gm, '[screen count where creature kind is cow'), [
      'There are 2: 2 mobiles and 0 items.',
    ]);
    assert.deepEqual(run(gm, '[range 20 count where creature limit 1'), [
      'There is 1: 1 mobile and 0 items.',
    ]);
    assert.match(run(gm, '[count')[0] ?? '', /^Usage: \[area count/);
    assert.match(run(gm, '[self count')[0] ?? '', /^Usage: \[self <command>/);
    assert.match(run(gm, '[range 5 delete where hue =>')[0] ?? '', /not a condition/);
    run(gm, '[range 20 list');
    assert.ok([...gm.gumps.values()].length > 0, 'a window of what was found');
  });

  test('[region, [contained, [serial and [facet', async () => {
    const { gm, pat, run, s } = await setUp(
      system('test-region', ({ region }) => region('the glade', [[28, 28, 10, 10]])),
    );
    for (const one of [gm, pat]) {
      s.world.relocate(one, { x: one.x, y: one.y, z: 0 });
      s.scripts.stepped(one);
    }
    const out = s.person(4, 'Kim', 60, 60);
    assert.deepEqual(run(gm, '[region freeze').sort(), ['Pat is frozen.']);
    assert.deepEqual([pat.frozen, out.frozen], [true, false]);
    // Everything in a container, however deep.
    const pack = s.world.items.equippedOn(pat.serial, 21)!;
    const dagger = s.give(pat, 0x0f52);
    const gold = s.give(pat, 0x0eed, 10);
    const inside = s.world.items.childrenOf(pack.serial).length;
    assert.deepEqual(run(gm, '[contained set hue 0x21', pack), [
      `Property has been set. (${inside} times)`,
    ]);
    assert.deepEqual([dagger.hue, gold.hue], [0x21, 0x21]);
    // By serial, with no click.
    assert.deepEqual(run(gm, `[serial 0x${pat.serial.toString(16)} get name`), ['name = Pat']);
    assert.deepEqual(run(gm, '[serial 0x7fffff get name'), [
      'Nobody and nothing has that serial now.',
    ]);
    // The whole map; [world is an administrator's.
    assert.deepEqual(run(gm, '[facet count where player'), ['There are 2: 2 mobiles and 0 items.']);
    assert.match(run(gm, '[world count')[0] ?? '', /Unknown command/);
    const admin = s.person(5, 'Admin', 61, 61);
    admin.accessLevel = 2;
    const coins = s.give(pat, 0x0eed, 3);
    assert.match(
      run(admin, '[world count where item itemid == 0xeed')[0] ?? '',
      /^There are? \d+: 0 mobiles and [1-9]\d* items?\.$/,
    );
    assert.deepEqual(
      run(admin, `[global count where item serial == 0x${coins.serial.toString(16)}`),
      ['There is 1: 0 mobiles and 1 item.'],
    );
  });

  test('[region in a town no script made a region of: everyone in that town', async () => {
    const { gm, pat, run, s } = await setUp();
    // gm, pat and Kim stand at 30-ish; the town covers them but not Out at 90.
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Britain', kind: 'town', guarded: true, rects: [[20, 20, 40, 40]] }],
    };
    const out = s.person(6, 'Out', 90, 90);
    assert.deepEqual(run(gm, '[region freeze'), ['Pat is frozen.']);
    assert.deepEqual([pat.frozen, out.frozen], [true, false]);
    gm.x = 90;
    gm.y = 91;
    assert.match(run(gm, '[region count')[0] ?? '', /^You are not in a region/);
  });

  test('[inc, [kind, [addtopack and [bringtopack', async () => {
    const { gm, pat, run, s } = await setUp();
    const gold = s.give(pat, 0x0eed, 10);
    assert.deepEqual(run(gm, '[inc amount 5', gold), ['Properties have been raised.']);
    assert.equal(gold.amount, 15);
    assert.deepEqual(run(gm, '[inc amount -20', gold), [
      'That must be a whole number from 1 to 60000.',
    ]);
    assert.match(run(gm, '[inc name 1', pat)[0] ?? '', /not a number property/);
    assert.deepEqual(run(gm, '[kind', pat), ['Pat is a player.']);
    assert.match(run(gm, '[gettype', gold)[0] ?? '', /^That is a plain item 3821/);
    // Into a player's pack: every player in the game at once.
    const kim = s.person(4, 'Kim', 33, 31);
    assert.deepEqual(run(gm, '[everyone addtopack 0x0f52').sort(), [
      "Added item 3922 to Kim's pack.",
      "Added item 3922 to Pat's pack.",
    ]);
    const daggers = (who: Mobile) =>
      s.world.items
        .childrenOf(s.world.items.equippedOn(who.serial, 21)!.serial)
        .filter((one) => one.itemId === 0x0f52).length;
    assert.deepEqual([daggers(pat), daggers(kim)], [1, 1]);
    assert.match(run(gm, '[addtopack')[0] ?? '', /^Usage: \[addtopack/);
    assert.deepEqual(run(gm, '[addtopack 0x0f52', gold), ['That is not a container.']);
    // Into staff's own pack.
    assert.deepEqual(run(gm, '[bringtopack', gold), ['Brought to your pack.']);
    assert.equal(
      gold.place.kind === 'container' && gold.place.parent,
      s.world.items.equippedOn(gm.serial, 21)!.serial,
    );
  });

  test("a command done to many is asked of the staff member's access level as well as the word before it", async () => {
    const { gm, pat, run, s, alive } = await setUp();
    s.world.staffMay = (_who, permission) => permission !== 'command:kill';
    assert.deepEqual(run(gm, '[self kill'), [
      'You do not have the required access level to do this.',
    ]);
    assert.deepEqual(run(gm, '[area kill'), [
      'You do not have the required access level to do this.',
    ]);
    assert.equal(gm.targetRequest, undefined, 'no cursor was handed out');
    assert.ok(alive(pat));
    // What they may not use is not offered either.
    assert.doesNotMatch(run(gm, '[m nothing')[0] ?? '', /\bkill\b/);
  });
});
