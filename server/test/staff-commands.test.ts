import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { startTestServer, type TestServer } from './support/client.ts';

async function setUp() {
  const s = scene();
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
  return { s, gm, pat, run };
}

describe("ServUO's staff commands", () => {
  test('[where says the spot and regions; [go takes you to a player by name; [tele to where you click', async () => {
    const { s, gm, pat, run } = await setUp();
    assert.match(run(gm, '[where')[0] ?? '', /You are at 30 30 0/);
    s.world.relocate(pat, { x: 60, y: 61, z: 0 });
    run(gm, '[go pat');
    assert.deepEqual([gm.x, gm.y], [60, 61]);
    run(gm, '[tele', { x: 40, y: 41 });
    assert.deepEqual([gm.x, gm.y], [40, 41]);
  });

  test('[go takes a map: by its name at the end, in one word or two, to a spot or a town', async () => {
    const s = scene([
      { ...TEST_MAPS[0]!, name: 'Felucca' },
      { ...TEST_MAPS[0]!, id: 1, name: 'Trammel' },
      { ...TEST_MAPS[0]!, id: 5, name: 'Ter Mur' },
    ]);
    await s.scripts.load(null);
    const gm = s.person(1, 'GM', 30, 30);
    gm.accessLevel = 1;
    s.scripts.command(gm, '[go 40 41 trammel');
    assert.deepEqual([gm.map, gm.x, gm.y], [1, 40, 41]);
    s.scripts.command(gm, '[go 50 51 0 Ter Mur');
    assert.deepEqual([gm.map, gm.x, gm.y], [5, 50, 51]);
    // No map named: this one.
    s.scripts.command(gm, '[go 60 61');
    assert.deepEqual([gm.map, gm.x, gm.y], [5, 60, 61]);
    s.scripts.command(gm, '[go 20 21 felucca');
    assert.deepEqual([gm.map, gm.x, gm.y], [0, 20, 21]);
  });

  test('[who lists the players in the game', async () => {
    const { gm, run } = await setUp();
    run(gm, '[who');
    assert.ok([...gm.gumps.values()].length > 0, 'a window of players');
  });

  test('[kill and [res on one clicked; with a range, all around as before', async () => {
    const { s, gm, pat, run } = await setUp();
    assert.deepEqual(run(gm, '[kill', pat), ['They have been killed.']);
    assert.equal(pat.dead, true);
    assert.deepEqual(run(gm, '[kill', pat), ['They are already dead.']);
    assert.deepEqual(run(gm, '[res', pat), ['They have been resurrected.']);
    assert.equal(pat.dead, false);
    s.scripts.command(pat, '[kill');
    assert.equal(pat.targetRequest, undefined, 'not a command for a player');
  });

  test('[hide and [unhide, [freeze and [unfreeze', async () => {
    const { gm, pat, run, s } = await setUp();
    run(gm, '[hide', pat);
    assert.equal(pat.hidden, true);
    run(gm, '[unhide', pat);
    assert.equal(pat.hidden, false);
    run(gm, '[freeze', pat);
    assert.equal(pat.frozen, true);
    assert.equal(pat.paralyzed, true, 'held as by a spell: no step and no casting');
    // No cure frees them.
    s.scripts.being(pat).setParalyzed(false);
    assert.equal(pat.paralyzed, true);
    assert.ok(s.events.some((e) => e.type === 'staff.frozen'));
    run(gm, '[unfreeze', pat);
    assert.equal(pat.paralyzed, false);
  });

  test("[squelch stops a player's words, and is saved; staff cannot act on their equals", async () => {
    const { gm, pat, run, s } = await setUp();
    run(gm, '[squelch', pat);
    assert.equal(s.world.characters.get(2)?.props?.['squelched'], true);
    assert.equal(
      s.world.forbidden?.('speak', pat, 'hello'),
      'You can not say anything, you have been muted.',
    );
    run(gm, '[unsquelch', pat);
    assert.equal(s.world.forbidden?.('speak', pat, 'hello'), undefined);
    const other = s.person(3, 'Other GM', 31, 31);
    other.accessLevel = 1;
    assert.deepEqual(run(gm, '[freeze', other), [
      'You do not have the required access level to do this.',
    ]);
    assert.equal(other.frozen, false);
  });

  test('[get and [set a short list of properties, checked as they are set', async () => {
    const { gm, pat, run, s } = await setUp();
    assert.deepEqual(run(gm, '[get str', pat), ['str = 60']);
    assert.deepEqual(run(gm, '[set str 80', pat), ['Property has been set.']);
    assert.equal(pat.str, 80);
    assert.deepEqual(run(gm, '[set fame 40000', pat), [
      'That must be a whole number from 0 to 32000.',
    ]);
    run(gm, '[set name Patricia', pat);
    assert.equal(s.world.characters.get(2)?.name, 'Patricia');
    assert.match(run(gm, '[get wings', pat)[0] ?? '', /no property "wings"/);
    const gold = s.give(pat, 0x0eed, 10);
    run(gm, '[set amount 25', gold);
    assert.equal(gold.amount, 25);
    run(gm, '[set hue 0x21', gold);
    assert.equal(gold.hue, 0x21);
  });

  test('[dupe copies into your pack; [delete removes things and creatures, never players; [move and [wipe', async () => {
    const { gm, pat, run, s } = await setUp();
    const dagger = s.give(pat, 0x0f52);
    run(gm, '[dupe 2', dagger);
    const pack = s.world.items.equippedOn(gm.serial, 21)!;
    assert.equal(
      s.world.items.childrenOf(pack.serial).filter((i) => i.itemId === 0x0f52).length,
      2,
    );
    assert.deepEqual(run(gm, '[delete', pat), ['You can not delete players.']);
    run(gm, '[delete', dagger);
    assert.equal(s.world.items.get(dagger.serial), undefined);
    const rock = s.world.items.create(0x1363, { kind: 'world', map: 0, x: 35, y: 35, z: 0 });
    run(gm, '[move', rock, { x: 36, y: 37 });
    assert.deepEqual(
      [rock.place.kind === 'world' && rock.place.x, rock.place.kind === 'world' && rock.place.y],
      [36, 37],
    );
    const cow = s.npcs.spawn('cow', { map: 0, x: 37, y: 36, z: 0 }, 0)!;
    assert.match(
      run(gm, '[wipe', { x: 34, y: 34 }, { x: 38, y: 38 }).at(-1) ?? '',
      /Wiped 1 items and 1 creatures/,
    );
    assert.equal(s.world.mobiles.has(cow.serial), false);
    assert.equal(s.world.mobiles.has(pat.serial), true);
  });

  test('[get knows only its own properties; what one of a higher rank carries is not to be read, set or deleted', async () => {
    const { gm, pat, run, s } = await setUp();
    assert.match(run(gm, '[get constructor', pat)[0] ?? '', /no property "constructor"/);
    assert.match(run(gm, '[get __proto__', pat)[0] ?? '', /no property "__proto__"/);
    const admin = s.person(3, 'Admin', 31, 31);
    admin.accessLevel = 2;
    const refused = ['You do not have the required access level to do this.'];
    assert.deepEqual(run(gm, '[get account', admin), refused);
    const ring = s.give(admin, 0x108a);
    assert.deepEqual(run(gm, '[get hue', ring), refused);
    assert.deepEqual(run(gm, '[set hue 0x21', ring), refused);
    assert.equal(ring.hue, 0);
    assert.deepEqual(run(gm, '[delete', ring), refused);
    assert.ok(s.world.items.get(ring.serial), 'still there');
    // An administrator may.
    assert.deepEqual(run(admin, '[delete', s.give(gm, 0x108a)), ['Deleted.']);
  });

  test('[who and [go do not find one hidden who outranks the asker', async () => {
    const { gm, run, s } = await setUp();
    const admin = s.person(3, 'Admin', 50, 52);
    admin.accessLevel = 2;
    /** The words of the last window the GM was sent: its lines, as the plain packet has them. */
    const words = (): string =>
      (s.packets(gm, 0xb0).at(-1) ?? Buffer.alloc(0)).toString('latin1').replaceAll('\0', '');
    run(gm, '[who');
    assert.match(words(), /Admin/);
    s.scripts.being(admin).hide();
    run(gm, '[who');
    assert.doesNotMatch(words(), /Admin/);
    run(gm, '[go admin');
    assert.notDeepEqual([gm.x, gm.y], [50, 52]);
    // One of their own rank is found, hidden or not.
    gm.accessLevel = 2;
    run(gm, '[go admin');
    assert.deepEqual([gm.x, gm.y], [50, 52]);
  });

  test("[skill sets one's own skill and [setskill another's, each held to the most they may have", async () => {
    const { gm, pat, run, s } = await setUp();
    assert.deepEqual(run(gm, '[skill magery 80'), ['Skill 25 set to 80.']);
    assert.equal(s.scripts.being(gm).baseSkill('Magery'), 80);
    assert.deepEqual(run(gm, '[setskill magery 90', pat), ['Skill 25 set to 90.']);
    assert.equal(s.scripts.being(pat).baseSkill('Magery'), 90);
    // More than they may have: what it came to is said.
    assert.match(
      run(gm, '[setskill magery 120', pat)[0] ?? '',
      /^Skill 25 set to 100, the most they may have of it\.$/,
    );
    assert.match(run(gm, '[setskill magery 300')[0] ?? '', /^Usage: \[setskill/);
    const other = s.person(3, 'Other GM', 31, 31);
    other.accessLevel = 1;
    assert.deepEqual(run(gm, '[setskill magery 50', other), [
      'You do not have the required access level to do this.',
    ]);
  });

  // [props is its own system's now, tested in props.test.ts.

  test('[self, [multi, [area and [everyone do to many what a command does to one clicked', async () => {
    const { gm, pat, run, s } = await setUp();
    // To oneself, with no click.
    assert.deepEqual(run(gm, '[self set str 90'), ['Property has been set.']);
    assert.equal(gm.str, 90);
    assert.equal(gm.targetRequest, undefined, 'no cursor was handed out');
    // To each clicked in turn, until Escape.
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    const bull = s.npcs.spawn('cow', { map: 0, x: 34, y: 30, z: 0 }, 0)!;
    run(gm, '[multi kill', cow);
    assert.equal(s.world.mobiles.has(cow.serial) && !cow.dead, false);
    assert.ok(gm.targetRequest, 'asked again');
    s.pick(gm, bull);
    assert.equal(s.world.mobiles.has(bull.serial) && !bull.dead, false);
    assert.ok(gm.targetRequest, 'and again');
    (gm.targetRequest as { onCancel?: () => void } | undefined)?.onCancel?.();
    // To everyone between two corners but oneself, told once.
    const kim = s.person(4, 'Kim', 33, 31);
    assert.deepEqual(run(gm, '[area freeze', { x: 29, y: 29 }, { x: 35, y: 35 }).sort(), [
      'Kim is frozen.',
      'Pat is frozen.',
    ]);
    assert.deepEqual([pat.frozen, kim.frozen, gm.frozen], [true, true, false]);
    // One of their own rank is refused, and the rest done.
    const other = s.person(3, 'Other GM', 31, 31);
    other.accessLevel = 1;
    assert.deepEqual(run(gm, '[area unfreeze', { x: 29, y: 29 }, { x: 35, y: 35 }).sort(), [
      'Kim may move again.',
      'Pat may move again.',
      'You do not have the required access level to do this.',
    ]);
    // To every player in the game but oneself.
    assert.deepEqual(run(gm, '[everyone tell Hello all.').sort(), [
      'Told Kim.',
      'Told Pat.',
      'You do not have the required access level to do this.',
    ]);
    assert.ok(s.told(kim).includes('Hello all.') && !s.told(gm).includes('Hello all.'));
    // Only a command that is done to one clicked.
    assert.match(run(gm, '[everyone shutdown')[0] ?? '', /^Usage: \[everyone <command>, one of: /);
    assert.match(run(gm, '[self ban')[0] ?? '', /^Usage: \[self <command>/);
    // A range after [kill is not for these: only those in the area.
    const far = s.npcs.spawn('cow', { map: 0, x: 32, y: 32, z: 0 }, 0)!;
    const near = s.npcs.spawn('cow', { map: 0, x: 50, y: 50, z: 0 }, 0)!;
    run(gm, '[area kill 30', { x: 49, y: 49 }, { x: 51, y: 51 });
    assert.equal(s.world.mobiles.has(near.serial) && !near.dead, false);
    assert.equal(s.world.mobiles.has(far.serial) && !far.dead, true);
  });

  test('[bc broadcasts, [sm reaches staff alone, [tell one player', async () => {
    const { gm, pat, run, s } = await setUp();
    run(gm, '[bc The server restarts soon.');
    assert.ok(
      s.told(pat).includes('Staff message from GM:') &&
        s.told(pat).includes('The server restarts soon.'),
    );
    run(gm, '[sm Anyone free?');
    assert.ok(s.told(gm).includes('[GM] Anyone free?'));
    assert.ok(!s.told(pat).includes('[GM] Anyone free?'));
    run(gm, '[tell Please stop.', pat);
    assert.ok(s.told(pat).includes('Please stop.'));
  });
});

describe('the staff commands that reach accounts and the server', () => {
  let ts: TestServer;
  before(async () => {
    ts = await startTestServer();
  });
  after(() => ts.stop());

  test('[ban bans the account of the one clicked; the panel freezes, squelches and kills', async () => {
    const { ctx } = ts.server;
    await ctx.accounts.authenticate('victim', 'secret', true);
    assert.equal(await ctx.scripts.engine.banAccount('victim', true), true);
    assert.equal(ctx.accounts.get('victim')?.banned, true);
    assert.equal(await ctx.scripts.engine.banAccount('nobody', true), false);
    await ctx.scripts.engine.banAccount('victim', false);
    assert.equal(ctx.accounts.get('victim')?.banned, false);
    assert.equal(await ctx.scripts.engine.firewall('10.1.2.3', 'boss'), undefined);
    assert.equal(ctx.security.blockedBy('10.1.2.3')?.by, 'boss');
    const api = buildApi({
      ctx,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const record = {
      serial: 77,
      name: 'Offline',
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 30,
      y: 30,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    };
    ctx.world.addCharacter(record);
    await api.actions['/api/characters/squelch']!.run({ serial: 77 }, 'boss');
    assert.equal(ctx.world.characters.get(77)?.props?.['squelched'], true);
    await assert.rejects(
      Promise.resolve().then(() =>
        api.actions['/api/characters/freeze']!.run({ serial: 77 }, 'boss'),
      ),
      /not in the game/,
    );
  });
});
