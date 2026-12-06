import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { STAFF_FRAGMENT, StaffAssembler, staffFrames } from '@uojs/protocol';
import { UoClient, type StaffAnswer } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

describe('staff messages as game packets', () => {
  /** What follows the subcommand in a packet, which is what an assembler is given. */
  const body = (frame: Buffer): Buffer => frame.subarray(5);

  test('a small message is one packet, and a large one is deflated and cut into several', () => {
    const [only, ...rest] = staffFrames(7, { op: 'hello' });
    assert.ok(only);
    assert.equal(rest.length, 0);
    assert.deepEqual(
      [
        only[0],
        only.readUInt16BE(1),
        only.readUInt16BE(3),
        only[5],
        only.readUInt32BE(6),
        only[10],
      ],
      [0xbf, only.length, 0x554a, 1, 7, 1],
    );
    assert.equal(only.subarray(11).toString('utf8'), '{"op":"hello"}');
    assert.deepEqual(new StaffAssembler().add(body(only)), { id: 7, message: { op: 'hello' } });

    // Random text does not shrink, so this one needs three packets even deflated.
    const big = { noise: randomBytes(140_000).toString('base64') };
    const frames = staffFrames(0xfffffffe, big);
    assert.equal(frames.length, 3);
    assert.ok(
      frames.every(
        (frame) => frame.length <= STAFF_FRAGMENT + 11 && frame.readUInt16BE(1) === frame.length,
      ),
    );
    assert.deepEqual(
      frames.map((frame) => frame[10]),
      [2, 2, 3],
    );
    const assembler = new StaffAssembler();
    assert.equal(assembler.add(body(frames[0] as Buffer)), undefined);
    assert.equal(assembler.add(body(frames[1] as Buffer)), undefined);
    assert.deepEqual(assembler.add(body(frames[2] as Buffer)), { id: 0xfffffffe, message: big });

    // Text that repeats shrinks to almost nothing.
    assert.equal(
      staffFrames(1, { rows: Array.from({ length: 5000 }, () => 'the same thing') }).length,
      1,
    );
  });

  test('messages in flight together are kept apart, and what is malformed or too big is refused', () => {
    const one = staffFrames(1, { noise: randomBytes(60_000).toString('base64') });
    const two = staffFrames(2, { op: 'you' });
    const assembler = new StaffAssembler();
    assert.equal(assembler.add(body(one[0] as Buffer)), undefined);
    assert.deepEqual(assembler.add(body(two[0] as Buffer)), { id: 2, message: { op: 'you' } });
    assert.equal(
      (assembler.add(body(one[1] as Buffer))?.message as { noise: string }).noise.length,
      80_000,
    );

    assert.throws(() => new StaffAssembler().add(Buffer.from([1, 0, 0])), /too short/);
    assert.throws(
      () => new StaffAssembler().add(Buffer.from([9, 0, 0, 0, 1, 1, 0x7b, 0x7d])),
      /version/,
    );
    assert.throws(
      () => new StaffAssembler().add(Buffer.from([1, 0, 0, 0, 1, 1, 0x7b])),
      SyntaxError,
    );
    const small = new StaffAssembler(1000, 2);
    assert.throws(
      () => small.add(Buffer.concat([Buffer.from([1, 0, 0, 0, 1, 0]), Buffer.alloc(2000)])),
      /too long/,
    );
    small.add(Buffer.from([1, 0, 0, 0, 2, 0, 0x7b]));
    small.add(Buffer.from([1, 0, 0, 0, 3, 0, 0x7b]));
    assert.throws(() => small.add(Buffer.from([1, 0, 0, 0, 4, 0, 0x7b])), /too many/);
  });
});

/** The admin functions asked for over the game connection, as the ClassicUO plugin asks for them. */
describe('the staff channel', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];
  let boss: UoClient;
  let helper: UoClient;
  let pat: UoClient;

  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    await client.createCharacter({
      name: account[0]?.toUpperCase() + account.slice(1),
      cityIndex: 1,
    });
    return client;
  };
  const data = (answer: StaffAnswer): Record<string, unknown> => {
    assert.ok(answer.ok, answer.ok ? '' : `refused: ${answer.status} ${answer.message}`);
    return answer.data;
  };
  const refusal = (answer: StaffAnswer): number => (answer.ok ? 200 : answer.status);

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-staff-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      staffAccounts: { boss: 'admin', helper: 'gm' },
    });
    await server.listen();
    boss = await join_('boss');
    helper = await join_('helper');
    pat = await join_('pat');
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a player who is not staff gets no answer at all', async () => {
    await assert.rejects(pat.staff({ op: 'hello' }, 400), /staff channel/);
    await assert.rejects(pat.staff({ op: 'read', path: '/api/players' }, 400), /staff channel/);
    await pat.ping();
  });

  test('it says who is asking, where they stand, and everything their role may use', async () => {
    type Endpoint = {
      path: string;
      kind: string;
      area: string;
      summary: string;
      params: Record<string, string>;
      panelOnly: boolean | string;
    };
    const hello = data(await boss.staff({ op: 'hello' }));
    assert.deepEqual(
      [hello['account'], hello['role'], hello['serverName']],
      ['boss', 'admin', defaultConfig.serverName],
    );
    assert.deepEqual(hello['you'], {
      serial: boss.player?.serial,
      name: 'Boss',
      map: 0,
      x: 50,
      y: 50,
      z: 0,
    });
    const all = hello['endpoints'] as Endpoint[];
    const named = (list: Endpoint[], path: string): Endpoint | undefined =>
      list.find((e) => e.path === path);
    assert.deepEqual(
      [named(all, '/api/accounts')?.kind, named(all, '/api/accounts/ban')?.kind],
      ['read', 'act'],
    );
    assert.deepEqual(named(all, '/api/characters/stats')?.params, {
      serial: 'the character serial',
      str: 'optional, 10 to 125',
      dex: 'optional, 10 to 125',
      int: 'optional, 10 to 125',
    });
    assert.deepEqual(
      [
        named(all, '/api/accounts/delete')?.panelOnly,
        named(all, '/api/settings/update')?.panelOnly,
        named(all, '/api/accounts/ban')?.panelOnly,
      ],
      // A ban asks for the password when the account banned is staff.
      [true, 'sometimes', 'sometimes'],
    );
    assert.equal(named(all, '/api/session'), undefined, 'what belongs to the panel alone');

    // A game master is offered the game, not the accounts or the server: of the server, only its status.
    const lesser = data(await helper.staff({ op: 'hello' }));
    assert.equal(lesser['role'], 'gm');
    assert.equal(lesser['level'], 'Game master');
    const some = lesser['endpoints'] as Endpoint[];
    assert.deepEqual([...new Set(some.map((e) => e.area))].sort(), [
      'characters',
      'content',
      'items',
      'players',
      'server',
      'world',
    ]);
    assert.deepEqual(
      some.filter((e) => e.area === 'server').map((e) => e.path),
      ['/api/status'],
    );
    assert.ok(
      named(some, '/api/characters/heal') &&
        named(some, '/api/creatures/spawn') &&
        !named(some, '/api/accounts') &&
        !named(some, '/api/server/shutdown'),
    );

    assert.deepEqual(data(await helper.staff({ op: 'you' })), {
      serial: helper.player?.serial,
      name: 'Helper',
      map: 0,
      x: 50,
      y: 50,
      z: 0,
    });
  });

  test('reads and actions are the panel’s own, held to the role, and recorded under the account', async () => {
    const players = (await helper.staff({ op: 'read', path: '/api/players' })) as {
      ok: true;
      data: unknown;
    };
    assert.deepEqual((players.data as { name: string }[]).map((p) => p.name).sort(), [
      'Boss',
      'Helper',
      'Pat',
    ]);
    const found = data(
      await helper.staff({ op: 'read', path: '/api/creatures', query: { q: 'rabbit' } }),
    );
    assert.deepEqual(
      (found['creatures'] as { key: string }[]).map((c) => c.key),
      ['rabbit', 'enragedrabbit', 'firerabbit', 'jackrabbit'],
    );
    // The whole list is far more than one small packet's worth, and arrives whole.
    assert.ok(
      (data(await boss.staff({ op: 'read', path: '/api/creatures' }))['creatures'] as unknown[])
        .length >= 15,
    );

    assert.equal(refusal(await helper.staff({ op: 'read', path: '/api/accounts' })), 404);
    assert.equal(
      refusal(
        await helper.staff({
          op: 'act',
          path: '/api/accounts/ban',
          body: { account: 'pat', banned: true },
        }),
      ),
      404,
    );
    assert.equal(
      (data(await boss.staff({ op: 'read', path: '/api/accounts' })) as unknown as unknown[])
        .length,
      3,
    );
    assert.equal(refusal(await boss.staff({ op: 'read', path: '/api/session' })), 404);
    assert.equal(refusal(await boss.staff({ op: 'read', path: '/api/nothing' })), 404);
    assert.equal(refusal(await boss.staff({ op: 'dance' } as never)), 400);

    const serial = pat.player?.serial ?? 0;
    const mobile = server.ctx.world.mobiles.get(serial);
    assert.ok(mobile);
    server.ctx.combat.setHits(mobile, 5);
    const healed = data(
      await helper.staff({ op: 'act', path: '/api/characters/heal', body: { serial } }),
    );
    assert.equal(healed['message'], 'Pat is at full health, stamina and mana.');
    assert.equal(mobile.hits, mobile.hitsMax);
    const wrong = await helper.staff({
      op: 'act',
      path: '/api/characters/stats',
      body: { serial, str: 500, dex: 10, int: 10 },
    });
    assert.deepEqual(wrong, {
      ok: false,
      status: 400,
      message: 'Strength must be a whole number from 10 to 125.',
    });

    // What the panel asks a password for is not done from the game, whoever asks.
    const refused = await boss.staff({
      op: 'act',
      path: '/api/characters/delete',
      body: { serial },
    });
    assert.equal(refusal(refused), 403);
    assert.match(refused.ok ? '' : refused.message, /web panel/);
    assert.ok(server.ctx.world.characters.has(serial));

    const log = (
      data(await boss.staff({ op: 'read', path: '/api/audit' }))['entries'] as {
        admin: string;
        action: string;
        ok: boolean;
      }[]
    ).map((e) => [e.admin, e.action, e.ok]);
    // Newest first.
    assert.deepEqual(log.slice(0, 3), [
      ['game:boss', 'characters/delete', false],
      ['game:helper', 'characters/stats', false],
      ['game:helper', 'characters/heal', true],
    ]);
  });

  test('a cursor in the game picks someone, something or a spot for the tool', async () => {
    const pick = async (answer: () => void): Promise<StaffAnswer> => {
      const asked = helper.staff({ op: 'target' });
      await helper.waitForTarget();
      answer();
      return asked;
    };
    const person = data(await pick(() => helper.targetObject(pat.player?.serial ?? 0)));
    assert.deepEqual(
      [person['kind'], person['name'], person['character'], person['creature']],
      ['mobile', 'Pat', true, null],
    );
    assert.ok(helper.systemMessages.some((line) => /Pick something for the staff tool/.test(line)));

    const pack = helper.backpack;
    assert.ok(pack);
    const thing = data(await pick(() => helper.targetObject(pack.serial)));
    assert.deepEqual([thing['kind'], thing['itemId'], thing['owner']], ['item', 0x0e75, 'Helper']);

    assert.deepEqual(data(await pick(() => helper.targetLocation(52, 53, 0))), {
      kind: 'ground',
      map: 0,
      x: 52,
      y: 53,
      z: 0,
    });
    assert.equal(refusal(await pick(() => helper.cancelTarget())), 499);
  });

  test('asking too fast is refused for a moment, and nonsense is ignored without harm', async () => {
    const asked = Array.from({ length: 60 }, () => boss.staff({ op: 'you' }));
    const answers = await Promise.all(asked);
    assert.ok(
      answers.filter((a) => a.ok).length >= 30 && answers.some((a) => !a.ok && a.status === 429),
    );
    await new Promise((resolve) => setTimeout(resolve, 1100));
    // A packet of the right kind with rubbish in it: logged, not answered, and the connection lives.
    boss.send(Buffer.from([0xbf, 0x00, 0x08, 0x55, 0x4a, 0x09, 0x00, 0x00]));
    assert.ok((await boss.staff({ op: 'you' })).ok);
  });
});
