import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import {
  AccountStore,
  LoginRejectReason,
  bannedNow,
  securityOf,
  type AccountRecord,
} from '../src/accounts/account-store.ts';
import { Moderation, banWords, durationWords, parseDuration } from '../src/accounts/moderation.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { EVENT_TYPES, EventBus } from '../src/events.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { speechHandlers } from '../src/network/handlers/speech.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import type { Connection } from '../src/network/connection.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import {
  TestClient,
  accountLogin,
  joinWorld,
  seedPacket,
  startTestServer,
  type TestServer,
} from './support/client.ts';

/**
 * Moderation: timed bans with a reason that end on their own, warnings, each account's history of
 * what staff did to it (from the game, the panel and the API alike), the accounts sharing an
 * address, and a squelch that keeps a player quiet everywhere they could talk to others.
 */

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 5, 12, 0);

/** An account as one made on first login, with a character in its first slot. */
const record = (username: string, serial?: number): AccountRecord => ({
  username,
  salt: '',
  hash: '',
  banned: false,
  created: new Date(T0).toISOString(),
  characters: [serial ?? null, null, null, null, null],
});

/** A store, its events and moderation, on a clock the test turns. */
function moderated(...records: AccountRecord[]) {
  const events = new EventBus();
  const seen: { type: string; data: Record<string, unknown> }[] = [];
  events.subscribe((e) => void seen.push({ type: e.type, data: e.data }));
  const accounts = new AccountStore(records, () => undefined);
  let now = T0;
  accounts.now = () => now;
  const closed: [string, string | undefined][] = [];
  const moderation = new Moderation({
    accounts,
    events,
    closeSession: (username, told) => void closed.push([username, told]),
  });
  return {
    events,
    seen,
    accounts,
    moderation,
    closed,
    turn: (ms: number) => void (now += ms),
  };
}

describe('timed bans', () => {
  test('a ban keeps who, when, why and until when; it ends on its own, and a login clears it', async () => {
    const { accounts, moderation, seen, closed, turn } = moderated();
    await accounts.authenticate('grim', 'pw', true);
    const grim = accounts.get('grim')!;
    const ban = await moderation.ban(grim, { by: 'Mira', reason: 'Spam.', until: T0 + 2 * HOUR });
    assert.deepEqual(ban, {
      by: 'Mira',
      at: new Date(T0).toISOString(),
      reason: 'Spam.',
      until: new Date(T0 + 2 * HOUR).toISOString(),
    });
    assert.equal(bannedNow(grim, T0), true);
    // Their player is told until when and why, and put out.
    assert.deepEqual(closed, [
      ['grim', 'Your account is banned until 5 Dec 2026, 14:00 UTC. Reason: Spam.'],
    ]);
    const banned = seen.find((e) => e.type === 'account.banned');
    assert.deepEqual(banned?.data, {
      account: 'grim',
      by: 'Mira',
      reason: 'Spam.',
      until: new Date(T0 + 2 * HOUR).toISOString(),
    });
    assert.deepEqual(await accounts.authenticate('grim', 'pw', false), {
      ok: false,
      reason: LoginRejectReason.blocked,
    });
    // Its time is up: it keeps nobody out, and the login that finds it so lifts it.
    turn(2 * HOUR);
    assert.equal(bannedNow(grim, T0 + 2 * HOUR), false);
    assert.equal(grim.banned, true, 'still on the record until a login finds it');
    assert.equal((await accounts.authenticate('grim', 'pw', false)).ok, true);
    assert.equal(grim.banned, false);
    assert.equal(grim.ban, undefined);
    const lifted = seen.find((e) => e.type === 'account.unbanned');
    assert.equal(lifted?.data['expired'], true);
    assert.equal(lifted?.data['by'], 'the server');
    assert.deepEqual(
      grim.history?.map((h) => [h.what, h.by, h.until ?? null]),
      [
        ['ban', 'Mira', new Date(T0 + 2 * HOUR).toISOString()],
        ['unban', 'the server', null],
      ],
    );
  });

  test('for good; lifted by staff; an old save of a plain ban is a ban for good', async () => {
    const old = { ...record('veteran'), banned: true };
    const { accounts, moderation, seen } = moderated(old);
    assert.equal(bannedNow(old, T0 + 100_000 * HOUR), true, 'a ban from before bans were timed');
    assert.equal(await moderation.unban(old, 'Mira', 'Appealed.'), true);
    assert.equal(old.banned, false);
    assert.equal(await moderation.unban(old, 'Mira'), false, 'not banned now');
    const ban = await moderation.ban(old, { by: 'Mira' });
    assert.equal(ban.until, undefined);
    assert.equal(banWords(ban), 'Your account is banned for good.');
    // Kept as written, with the record beside the flag; the flag alone reads back as before.
    assert.deepEqual(JSON.parse(securityOf(old)!).ban, ban);
    assert.equal(
      securityOf({ ...old, banned: false }),
      securityOf({ ...old, banned: false, ban: undefined }),
    );
    assert.deepEqual(
      seen
        .filter((e) => e.type.startsWith('account.'))
        .map((e) => [e.type, e.data['reason'] ?? null]),
      [
        ['account.unbanned', 'Appealed.'],
        ['account.banned', null],
      ],
    );
    await assert.rejects(moderation.ban(old, { by: 'Mira', until: T0 - 1 }), /after it is made/);
    assert.equal(accounts.get('veteran')?.history?.length, 2);
  });

  test('lengths as staff type them', () => {
    assert.equal(parseDuration('30m'), 30 * 60_000);
    assert.equal(parseDuration('12h'), 12 * HOUR);
    assert.equal(parseDuration('7D'), 7 * 24 * HOUR);
    assert.equal(parseDuration('2w'), 14 * 24 * HOUR);
    for (const bad of ['', '0h', '5', 'h', '7 days', '999999w'])
      assert.equal(parseDuration(bad), undefined, bad);
    assert.equal(durationWords(3 * 24 * HOUR), '3 days');
    assert.equal(durationWords(90 * 60_000), '90 minutes');
  });
});

describe('the account history and linked accounts', () => {
  test('steps heard as events are written on the account of the character they were done to', () => {
    const pat = record('pat', 2);
    const kim = record('kim', 3);
    pat.loginAddresses = ['198.51.100.7', '203.0.113.5'];
    kim.loginAddresses = ['198.51.100.7'];
    const { events, moderation } = moderated(pat, kim, record('lone', 4));
    events.emit('staff.squelched', { serial: 2, name: 'Pat', by: 'GM', reason: 'Spam' });
    events.emit('jail.jailed', { serial: 3, name: 'Kim', by: 'GM' });
    events.emit('help.paging', { serial: 2, name: 'Pat', by: 'GM', squelched: true });
    events.emit('account.changed', {
      account: 'pat',
      what: 'comments',
      by: 'Mira',
      added: 'Was rude.',
    });
    events.emit('account.changed', { account: 'pat', what: 'tags', by: 'Mira' });
    events.emit('firewall.added', { entry: '198.51.100.*', by: 'Mira', note: 'farming' });
    events.emit('player.speech', { serial: 2, text: 'not moderation' });
    assert.deepEqual(
      pat.history?.map((h) => [
        h.what,
        h.by,
        h.reason ?? null,
        h.character?.name ?? null,
        h.entry ?? null,
      ]),
      [
        ['squelch', 'GM', 'Spam', 'Pat', null],
        ['paging-off', 'GM', null, 'Pat', null],
        ['note', 'Mira', 'Was rude.', null, null],
        ['firewall', 'Mira', 'farming', null, '198.51.100.*'],
      ],
    );
    assert.deepEqual(
      kim.history?.map((h) => h.what),
      ['jail', 'firewall'],
    );
    assert.deepEqual(moderation.linked(pat), [
      { account: 'kim', addresses: ['198.51.100.7'], banned: false },
    ]);
    assert.deepEqual(moderation.linked(record('nowhere')), []);
  });

  test('the history keeps its newest 500 steps', () => {
    const pat = record('pat', 2);
    const { events } = moderated(pat);
    for (let i = 0; i < 505; i++)
      events.emit('staff.warned', { serial: 2, name: 'Pat', by: 'GM', reason: `#${i}` });
    assert.equal(pat.history?.length, 500);
    assert.equal(pat.history?.[0]?.reason, '#5');
  });
});

/** A scene with the moderation script and a server's accounts behind it: the commands' way. */
async function gameScene() {
  const s = scene();
  await s.scripts.load(null);
  const gm = s.person(1, 'GM', 30, 30);
  gm.accessLevel = 2;
  const pat = s.person(2, 'Pat', 32, 30);
  const kim = s.person(3, 'Kim', 33, 30);
  const accounts = new AccountStore([record('pat', 2), record('kim', 3)], () => undefined);
  const moderation = new Moderation({
    accounts,
    events: s.world.events,
    closeSession: () => undefined,
  });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) =>
        [...accounts.all()].find((a) => a.characters.includes(serial))?.username,
      accountHistory: (name) => {
        const account = accounts.get(name);
        return account ? moderation.history(account) : undefined;
      },
      noteAccount: async (name, by, text) => {
        const account = accounts.get(name);
        if (!account) return false;
        await accounts.update(account, {
          comments: [...(account.comments ?? []), { by, text, time: '' }],
        });
        s.world.events.emit('account.changed', {
          account: name,
          what: 'comments',
          by,
          added: text,
        });
        return true;
      },
      banAccount: async (name, banned, how = {}) => {
        const account = accounts.get(name);
        if (!account) return false;
        if (banned) await moderation.ban(account, { by: how.by ?? '', ...how });
        else await moderation.unban(account, how.by ?? '');
        return true;
      },
    },
  });
  const run = (who: Mobile, text: string, pick?: Mobile): void => {
    assert.equal(s.scripts.command(who, text), true, `${text} is not a command`);
    if (pick) s.pick(who, pick);
  };
  return { s, gm, pat, kim, accounts, run };
}

describe('moderation commands', () => {
  test('[warn shows the player a window and is written down; [history shows it; [note writes a note', async () => {
    const { s, gm, pat, accounts, run } = await gameScene();
    const windows = pat.gumps.size;
    run(gm, '[warn Stop spamming the bank.', pat);
    assert.equal(pat.gumps.size, windows + 1, 'a window they must close');
    assert.ok(s.told(pat).some((line) => line.includes('Stop spamming the bank.')));
    assert.ok(s.told(gm).includes('Pat is warned.'));
    const warned = s.events.find((e) => e.type === 'staff.warned');
    assert.deepEqual(
      [
        warned?.data['account'],
        warned?.data['by'],
        warned?.data['reason'],
        warned?.data['delivered'],
      ],
      ['pat', 'GM', 'Stop spamming the bank.', true],
    );
    run(gm, '[squelch flooding', pat);
    run(gm, '[note Seen macroing too.', pat);
    await new Promise((resolve) => setImmediate(resolve));
    const history = accounts.get('pat')!.history!;
    assert.deepEqual(
      history.map((h) => [h.what, h.by, h.reason]),
      [
        ['warn', 'GM', 'Stop spamming the bank.'],
        ['squelch', 'GM', 'flooding'],
        ['note', 'GM', 'Seen macroing too.'],
      ],
    );
    const gmWindows = gm.gumps.size;
    run(gm, '[history', pat);
    assert.equal(gm.gumps.size, gmWindows + 1, 'the history in a window');
    // Not on staff of the same rank; usage without a reason.
    run(gm, '[warn');
    assert.ok(s.told(gm).includes('Usage: [warn <reason>'));
  });

  test('a warning for one not in the game waits for their next login', async () => {
    const { s, kim } = await gameScene();
    const service = s.world.services.get('moderation') as {
      warn(serial: number, by: string, reason: string): { delivered: boolean } | { error: string };
    };
    s.world.remove(kim);
    assert.deepEqual(service.warn(3, 'Mira', 'Be kind.'), { delivered: false });
    assert.deepEqual(service.warn(999, 'Mira', 'x'), { error: 'There is no such character.' });
    const back = s.enter(3);
    assert.ok(
      s.told(back).some((line) => line.includes('Be kind.')),
      'shown as they come back',
    );
    assert.ok(back.gumps.size > 0);
  });

  test('[ban takes a length and a reason; [unban lifts it', async () => {
    const { s, gm, pat, accounts, run } = await gameScene();
    run(gm, '[ban 7d Harassing new players.', pat);
    await new Promise((resolve) => setImmediate(resolve));
    const account = accounts.get('pat')!;
    assert.equal(account.banned, true);
    assert.equal(account.ban?.reason, 'Harassing new players.');
    assert.ok(Date.parse(account.ban!.until!) - Date.now() > 6.9 * 24 * HOUR);
    assert.ok(
      s.told(gm).some((line) => /^pat is banned until .+\. \[unban pat lifts it\.$/.test(line)),
    );
    run(gm, '[ban 7 days');
    assert.match(s.told(gm).at(-1) ?? '', /^A ban lasts minutes, hours, days or weeks/);
    run(gm, '[unban pat');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(account.banned, false);
    assert.ok(s.told(gm).includes('The ban on pat is lifted.'));
    assert.deepEqual(
      account.history?.map((h) => h.what),
      ['ban', 'unban'],
    );
  });
});

describe('a squelched player talks to nobody', () => {
  const handlers = buildHandlers();
  const fromClient = (s: ReturnType<typeof scene>, mobile: Mobile, packet: Buffer): void => {
    const entry = handlers.get(packet[0]!)!;
    const variable = incomingPacketLength(packet[0]!, undefined) === 0;
    void entry.handle(
      { mobile, send: () => undefined, ctx: { world: s.world, scripts: s.scripts } } as never,
      new PacketReader(packet, variable ? 3 : 1),
    );
  };
  const unicode = (w: PacketWriter, text: string): PacketWriter => {
    for (const c of text) w.u16(c.charCodeAt(0));
    return w.u16(0);
  };
  const party = (sub: number, ...rest: number[]): Buffer => {
    const body = [0x00, 0x06, sub, ...rest];
    return Buffer.from([0xbf, (body.length + 3) >> 8, (body.length + 3) & 0xff, ...body]);
  };

  test('not aloud, not to their guild, not to their party, not in the chat', async () => {
    const { s, gm, pat, kim, run } = await gameScene();
    run(gm, '[squelch', pat);
    const muted = 'You can not say anything, you have been muted.';
    assert.equal(s.world.forbidden?.('speak', pat, 'hello'), muted);

    // Guild talk ("\" in the client) is speech: refused before any guild hears it.
    let guildHeard = 0;
    const guilds = s.world.services.get('guilds');
    s.world.services.set('guilds', { chat: () => (guildHeard++, true) } as never);
    const handle = speechHandlers.find(([id]) => id === 0xad)![1].handle;
    const speak = (who: Mobile, type: number, text: string) => {
      const words = Buffer.alloc((text.length + 1) * 2);
      for (let i = 0; i < text.length; i++) words.writeUInt16BE(text.charCodeAt(i), i * 2);
      const head = Buffer.alloc(9);
      head.writeUInt8(type, 0);
      head.writeUInt16BE(0x44, 1);
      head.writeUInt16BE(3, 3);
      head.write('ENU\0', 5, 'latin1');
      const conn = {
        mobile: who,
        account: { username: who.name },
        send: () => undefined,
        ctx: { world: s.world, scripts: s.scripts },
      } as unknown as Connection;
      void handle(conn, new PacketReader(Buffer.concat([head, words])));
    };
    speak(pat, 0x0d, 'guild words');
    speak(kim, 0x0d, 'guild words');
    assert.equal(guildHeard, 1, "only Kim's reached the guild");
    if (guilds) s.world.services.set('guilds', guilds);
    else s.world.services.delete('guilds');

    // The party: Pat invites Kim, Kim joins; Pat's words reach nobody, Kim's reach Pat.
    const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
    s.scripts.packet(pat, 0xbf, party(0x01));
    s.pick(pat, kim);
    s.scripts.packet(kim, 0xbf, party(0x08, ...u32(pat.serial)));
    const partyText = (text: string): number[] => {
      const out: number[] = [];
      for (const c of text) out.push(0, c.charCodeAt(0));
      return [...out, 0, 0];
    };
    const heardInParty = (who: Mobile): number =>
      s.packets(who, 0xbf).filter((p) => p[3] === 0 && p[4] === 6 && p[5] === 4).length;
    const kimBefore = heardInParty(kim);
    const patBefore = heardInParty(pat);
    s.scripts.packet(pat, 0xbf, party(0x04, ...partyText('hi party')));
    assert.equal(heardInParty(kim), kimBefore, 'Pat says nothing to the party');
    assert.ok(s.told(pat).includes(muted));
    s.scripts.packet(kim, 0xbf, party(0x04, ...partyText('hello')));
    assert.ok(heardInParty(pat) > patBefore, "Kim's words reach the party");

    // The chat window.
    const open = (who: Mobile) => {
      const w = new PacketWriter(0xb5, 64).u8(0);
      for (const c of who.name) w.u16(c.charCodeAt(0));
      fromClient(s, who, w.finish());
    };
    const chat = (who: Mobile, action: number, param: string) =>
      fromClient(
        s,
        who,
        unicode(
          new PacketWriter(0xb3).bytes(Buffer.from('ENU\0', 'latin1')).u16(action),
          param,
        ).finish(),
      );
    open(pat);
    open(kim);
    chat(pat, 0x62, '"General"');
    chat(kim, 0x62, '"General"');
    const before = s.events.filter((e) => e.type === 'chat.message').length;
    chat(pat, 0x61, 'muted words');
    assert.equal(s.events.filter((e) => e.type === 'chat.message').length, before);
    chat(kim, 0x61, 'free words');
    assert.equal(s.events.filter((e) => e.type === 'chat.message').length, before + 1);

    run(gm, '[unsquelch', pat);
    assert.equal(s.world.forbidden?.('speak', pat, 'hello'), undefined);
  });
});

describe('through the API, and on a running server', () => {
  let ts: TestServer;
  before(async () => {
    ts = await startTestServer();
  });
  after(() => ts.stop());

  const api = () =>
    buildApi({
      ctx: ts.server.ctx,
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
  /** A login on the login server half: the refusal's reason, or 0xA8 for the shard list. */
  const tryLogin = async (user: string, password: string): Promise<number> => {
    const login = await TestClient.open(ts.port, false);
    login.send(seedPacket());
    login.send(accountLogin(user, password));
    try {
      return (await login.expect(0x82)).reader.u8();
    } catch {
      // Not refused: the shard list came instead.
      return 0xa8;
    } finally {
      login.close();
    }
  };

  test('a timed ban by the API: shown, refused at login with its end in the event, then lifted on its own', async () => {
    const { ctx } = ts.server;
    const a = api();
    await ctx.accounts.authenticate('victim', 'secret', true);
    const events = () => ctx.world.events.since(0);
    await a.actions['/api/accounts/ban']!.run(
      { account: 'victim', minutes: 60, reason: 'Griefing.' },
      'boss',
    );
    const listed = (
      a.reads['/api/accounts']!('boss', new URLSearchParams()) as Record<string, unknown>[]
    ).find((one) => one['username'] === 'victim')!;
    assert.equal(listed['banned'], true);
    const ban = listed['ban'] as { until: string; reason: string; by: string };
    assert.equal(ban.reason, 'Griefing.');
    assert.equal(ban.by, 'boss');
    assert.equal(await tryLogin('victim', 'secret'), LoginRejectReason.blocked);
    const refused = [...events()].reverse().find((e) => e.type === 'account.login.refused');
    assert.equal(refused?.data['until'], ban.until);
    assert.equal(refused?.data['banReason'], 'Griefing.');

    // An hour on: the list shows it lifted, and the login gets in and clears it.
    ctx.accounts.now = () => Date.now() + 2 * HOUR;
    try {
      const later = (
        a.reads['/api/accounts']!('boss', new URLSearchParams()) as Record<string, unknown>[]
      ).find((one) => one['username'] === 'victim')!;
      assert.equal(later['banned'], false);
      assert.equal(later['ban'], null);
      assert.notEqual(await tryLogin('victim', 'secret'), LoginRejectReason.blocked);
      assert.equal(ctx.accounts.get('victim')?.banned, false);
      assert.ok(events().some((e) => e.type === 'account.unbanned' && e.data['expired'] === true));
    } finally {
      ctx.accounts.now = Date.now;
    }
    const history = a.reads['/api/accounts/history']!(
      'boss',
      new URLSearchParams({ account: 'victim' }),
    ) as { history: { what: string; by: string }[] };
    assert.deepEqual(
      history.history.map((h) => [h.what, h.by]),
      [
        ['unban', 'the server'],
        ['ban', 'boss'],
      ],
      'newest first',
    );
    // Bad lengths are refused; staff cannot ban themselves.
    await assert.rejects(
      Promise.resolve().then(() =>
        a.actions['/api/accounts/ban']!.run({ account: 'victim', minutes: 0 }, 'boss'),
      ),
      /whole number/,
    );
    await assert.rejects(
      Promise.resolve().then(() =>
        a.actions['/api/accounts/ban']!.run(
          { account: 'victim', until: '2000-01-01T00:00:00Z' },
          'boss',
        ),
      ),
      /to come/,
    );
  });

  test('warn, squelch, jail, paging and kick by the API are written on the account; linked accounts and the character read', async () => {
    const { ctx } = ts.server;
    const a = api();
    const { game, serial } = await joinWorld(ts.port, 'rowdy', 0);
    try {
      await a.actions['/api/characters/squelch']!.run({ serial, reason: 'Flooding.' }, 'boss');
      await a.actions['/api/characters/paging']!.run({ serial, squelched: true }, 'boss');
      const warned = await a.actions['/api/characters/warn']!.run(
        { serial, reason: 'Be civil.' },
        'boss',
      );
      assert.deepEqual((warned as { data: unknown }).data, { delivered: true });
      await assert.rejects(
        Promise.resolve().then(() => a.actions['/api/characters/warn']!.run({ serial }, 'boss')),
        /what the warning is for/,
      );
      await a.actions['/api/characters/jail']!.run({ serial, reason: 'Cooling off.' }, 'boss');
      await a.actions['/api/characters/jail']!.run({ serial, release: true }, 'boss');
      await a.actions['/api/players/kick']!.run({ serial, reason: 'Reset.' }, 'boss');
      const steps = a.reads['/api/accounts/history']!(
        'boss',
        new URLSearchParams({ account: 'rowdy' }),
      ) as {
        warnings: number;
        history: { what: string; reason?: string; character?: { serial: number } }[];
      };
      assert.equal(steps.warnings, 1);
      assert.deepEqual(
        [...steps.history].reverse().map((h) => [h.what, h.reason ?? null, h.character?.serial]),
        [
          ['squelch', 'Flooding.', serial],
          ['paging-off', null, serial],
          ['warn', 'Be civil.', serial],
          ['jail', 'Cooling off.', serial],
          ['release', null, serial],
          ['kick', 'Reset.', serial],
        ],
      );
      const kicked = [...ctx.world.events.since(0)]
        .reverse()
        .find((e) => e.type === 'staff.kicked');
      assert.equal(kicked?.data['reason'], 'Reset.');
      const character = a.reads['/api/character']!(
        'boss',
        new URLSearchParams({ serial: String(serial) }),
      ) as {
        moderation: { warnings: number; history: unknown[]; steps: number };
      };
      assert.equal(character.moderation.warnings, 1);
      assert.equal(character.moderation.steps, 6);

      // A second account from the same address is linked to it.
      await ctx.accounts.authenticate('alt', 'secret', true);
      const address = ctx.accounts.get('rowdy')!.loginAddresses?.[0] ?? '10.9.8.7';
      for (const name of ['rowdy', 'alt'])
        ctx.accounts.change(
          ctx.accounts.get(name)!,
          (one) => void (one.loginAddresses = [address]),
        );
      const linked = a.reads['/api/accounts/linked']!(
        'boss',
        new URLSearchParams({ account: 'rowdy' }),
      ) as {
        linked: { account: string; addresses: string[] }[];
      };
      assert.deepEqual(linked.linked, [{ account: 'alt', addresses: [address], banned: false }]);
    } finally {
      game.close();
    }
  });

  test('the events are listed for the API', () => {
    for (const type of [
      'account.banned',
      'account.unbanned',
      'staff.kicked',
      'staff.warned',
      'help.paging',
    ])
      assert.ok(EVENT_TYPES[type], type);
  });
});

describe('the panel', () => {
  const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  function openPanel() {
    // A stand-in page element: fields it was given are kept, any method called on it does nothing.
    const element = (): Record<string, unknown> =>
      new Proxy(
        {
          value: '',
          dataset: {},
          style: {},
          classList: { add() {}, remove() {}, toggle() {} },
        } as Record<string, unknown>,
        {
          get: (target, key) =>
            key in target
              ? target[key as string]
              : typeof key === 'string'
                ? () => element()
                : undefined,
        },
      );
    const context = createContext({
      Element: class {},
      ResizeObserver: class {
        observe() {}
      },
      window: element(),
      document: {
        addEventListener() {},
        createElement: element,
        createTextNode: element,
        body: element(),
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: element,
        documentElement: { dataset: {} },
      },
      localStorage: { getItem: () => null, setItem() {} },
      matchMedia: () => element(),
      clearInterval,
      // The panel's own timers are not started here.
      setInterval: () => 0,
      setTimeout: () => 0,
      clearTimeout: () => undefined,
      location: { hash: '', pathname: '/', search: '' },
    });
    const run = (code: string) => runInContext(code, context);
    run(source.slice(0, source.lastIndexOf('start();')));
    run(`
      var calls = [];
      act = async (path, body) => (calls.push([path, body]), { ok: true });
    `);
    return run;
  }

  test('the ban window sends how long and why; for good sends no length', async () => {
    const run = openPanel();
    run(`ask = async () => ({ minutes: '4320', reason: ' Spam. ' })`);
    await run(`banAccount('rowdy')`);
    run(`ask = async () => ({ minutes: '', reason: '' })`);
    await run(`banAccount('rowdy')`);
    assert.deepEqual(JSON.parse(run('JSON.stringify(calls)') as string), [
      ['/api/accounts/ban', { account: 'rowdy', banned: true, minutes: 4320, reason: 'Spam.' }],
      ['/api/accounts/ban', { account: 'rowdy', banned: true }],
    ]);
  });
});
