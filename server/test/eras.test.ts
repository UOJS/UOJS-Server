import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { creature, system } from '../src/scripting/index.ts';
import { defaultConfig, loadConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { ERAS, eraChangeProblem, eraOf, hasContextMenus, inEra } from '../src/world/eras.ts';
import { scene } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { lapseConfirmation } from './support/panel-session.ts';

describe('the eras', () => {
  test('standalone config discovers bundled content and honors an explicit opt-out', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-content-config-'));
    try {
      const path = join(dir, 'config.json');
      const bundled = new URL('../content/creatures.json', import.meta.url);
      const legacy = new URL('../content/generated/creatures.json', import.meta.url);
      const expected = [bundled, legacy].find((file) => existsSync(file));
      const discovered = loadConfig(path).contentDir;
      assert.equal(discovered, expected ? dirname(fileURLToPath(expected)) : null);
      await writeFile(path, JSON.stringify({ contentDir: null }));
      assert.equal(loadConfig(path).contentDir, null);
      await writeFile(path, JSON.stringify({ contentDir: 'my-content' }));
      assert.equal(loadConfig(path).contentDir, 'my-content');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('each tells the client what to show, as ServUO has it; every era is built, none in development or planned', () => {
    assert.deepEqual(
      ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'ej'].map(
        (key) => eraOf(key as 'lbr').features,
      ),
      [0x01, 0x03, 0x07, 0x0f, 0x801f, 0x805f, 0x82df, 0xff82df],
    );
    // Context menus (0x08) came with Publish 14, in Third Dawn's years: The Second Age and Renaissance have none.
    assert.deepEqual(
      ['t2a', 'uor', 'td', 'lbr', 'aos', 'ml'].map((key) => eraOf(key as 'lbr').listFlags),
      [0, 0, 0x08, 0x08, 0x28, 0x1a8],
    );
    assert.deepEqual((['t2a', 'uor', 'td', 'ej'] as const).map(hasContextMenus), [
      false,
      false,
      true,
      true,
    ]);
    assert.deepEqual(
      [eraOf('lbr').state, eraOf('aos').state, eraOf('se').state, eraOf('ml').state],
      ['built', 'built', 'built', 'built'],
    );
    assert.deepEqual(
      [eraOf('sa').state, eraOf('hs').state, eraOf('tol').state, eraOf('ej').state],
      ['built', 'built', 'built', 'built'],
    );
    assert.ok(ERAS.every((era) => era.state === 'built'));
    // What is said of each is what it has, not what it is still to have.
    assert.ok(ERAS.every((era) => !/in development|still to come/i.test(era.about)));
    assert.deepEqual(
      [
        inEra({ until: 'aos' }, 'lbr'),
        inEra({ until: 'aos' }, 'aos'),
        inEra({ since: 'aos' }, 'se'),
        inEra({ since: 'se', until: 'ml' }, 'aos'),
        inEra({}, 'ej'),
      ],
      [true, false, true, false, true],
    );
  });

  test('a world moves forward only, unless nobody has played in it, but never to where it is', () => {
    assert.equal(eraChangeProblem('lbr', 'aos', true), undefined);
    assert.match(eraChangeProblem('lbr', 'td', true) ?? '', /forward only/);
    assert.equal(eraChangeProblem('lbr', 'td', false), undefined);
    assert.equal(eraChangeProblem('lbr', 'se', true), undefined);
    assert.equal(eraChangeProblem('lbr', 'ml', false), undefined);
    assert.equal(eraChangeProblem('lbr', 'sa', false), undefined);
    assert.equal(eraChangeProblem('lbr', 'hs', false), undefined);
    assert.equal(eraChangeProblem('lbr', 'tol', false), undefined);
    assert.equal(eraChangeProblem('lbr', 'ej', false), undefined);
    assert.equal(eraChangeProblem('tol', 'ej', true), undefined);
    assert.match(eraChangeProblem('ej', 'tol', true) ?? '', /forward only/);
    assert.match(eraChangeProblem('lbr', 'lbr', false) ?? '', /already/);
  });

  test('a script that says its eras wrongly is refused as it is written', () => {
    const body = { name: 'a thing', bodies: [51], hits: [5, 5] as const, damage: [1, 1] as const };
    assert.throws(
      () => creature('wrong one', { ...body, since: 'aos', until: 'aos' }),
      /same era, so it is for none/,
    );
    assert.throws(
      () => creature('wrong two', { ...body, since: 'ml', until: 'aos' }),
      /not after the one it is since/,
    );
    assert.throws(
      () => system('wrong-three', () => undefined, { since: 'nope' as 'aos' }),
      /"nope", which is not an era/,
    );
    assert.deepEqual(
      [
        system('fine', () => undefined, { about: 'Fine.', until: 'aos' }).until,
        system('also-fine', () => undefined, 'Just a line.').about,
      ],
      ['aos', 'Just a line.'],
    );
  });
});

describe('scripts written for eras', () => {
  let dir: string;
  before(async () => {
    dir = await mkdtemp(join(import.meta.dirname, 'eras-'));
    const fight = (since: string, said: string): string =>
      `import { system } from '@uojs/server/scripting';\nexport default system('test-fight', (tools) => { tools.provide('test-fight', { said: () => '${said}' }); }, { about: '${said}', ${since} });\n`;
    await writeFile(join(dir, 'old-fight.ts'), fight("until: 'aos'", 'the old fight'));
    await writeFile(join(dir, 'new-fight.ts'), fight("since: 'aos'", 'the new fight'));
    await writeFile(
      join(dir, 'kappa.ts'),
      `import { creature } from '@uojs/server/scripting';\nexport default creature('test kappa', { since: 'se', name: 'a kappa', bodies: [51], hits: [5, 5], damage: [1, 1] });\n`,
    );
    await writeFile(
      join(dir, 'regen.ts'),
      `import { system } from '@uojs/server/scripting';\nexport default system('test-regen', (tools) => { tools.settings({ seconds: { type: 'number', label: 'Seconds', default: 11, byEra: { aos: 6 }, min: 1, max: 60 } }); });\n`,
    );
  });
  after(() => rm(dir, { recursive: true, force: true }));

  type Listed = { key: string; file: string; mixed?: true; eras?: string; ref: string };
  type Summary = {
    systems: Listed[];
    creatures: Listed[];
    outOfEra: { key: string; file: string; ref: string; eras: string }[];
    era: { key: string };
  };

  test("only what is for the world's era is in use; the rest is listed, with its eras in words", async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test sprite', {
        since: 'aos',
        name: 'a sprite',
        bodies: [51],
        hits: [5, 5],
        damage: [1, 1],
      }),
    );
    await s.scripts.load(dir);
    const summary = s.scripts.summary() as unknown as Summary;
    const fight = summary.systems.find((sys) => sys.key === 'test-fight');
    assert.deepEqual(
      [
        summary.era.key,
        fight?.file,
        fight?.eras,
        fight?.mixed,
        s.world.services.get('test-fight') !== undefined,
      ],
      ['lbr', 'old-fight.ts', 'until Age of Shadows', undefined, true],
    );
    assert.deepEqual(summary.outOfEra.map((out) => [out.key, out.file, out.eras]).sort(), [
      ['test-fight', 'new-fight.ts', 'since Age of Shadows'],
      ['testkappa', 'kappa.ts', 'since Samurai Empire'],
    ]);
    // What is built in is for its eras as much as a file is.
    assert.deepEqual(
      [s.world.content.creatures['testsprite'], s.world.content.creatures['testkappa']],
      [undefined, undefined],
    );
    assert.deepEqual(
      [
        s.scripts.engine.era.key,
        s.scripts.engine.era.name,
        s.scripts.engine.era.atLeast('t2a'),
        s.scripts.engine.era.atLeast('aos'),
      ],
      ['lbr', "Lord Blackthorn's Revenge", true, false],
    );
    assert.deepEqual(s.scripts.errors, []);
  });

  test('one from another era is mixed in by switching it on: it takes the place of its namesake, and switching it off takes it out', async () => {
    const s = scene();
    await s.scripts.load(dir);
    const said = (): string => (s.world.services.get('test-fight') as { said(): string }).said();
    const newer =
      (s.scripts.summary() as unknown as Summary).outOfEra.find(
        (out) => out.file === 'new-fight.ts',
      )?.ref ?? '';
    await s.scripts.switchScript(newer, true);
    const fight = (s.scripts.summary() as unknown as Summary).systems.find(
      (sys) => sys.key === 'test-fight',
    );
    assert.deepEqual([fight?.file, fight?.mixed, said()], ['new-fight.ts', true, 'the new fight']);
    // Mixing in is no mistake, so nothing is said of the one it stands in for.
    assert.deepEqual(s.scripts.errors, []);
    // Which are mixed in is kept with the world.
    assert.deepEqual(s.world.scriptData.get('~scripts')?.get('mixed'), [newer]);
    await s.scripts.switchScript(newer, false);
    assert.deepEqual(
      [
        (s.scripts.summary() as unknown as Summary).systems.find((sys) => sys.key === 'test-fight')
          ?.file,
        said(),
      ],
      ['old-fight.ts', 'the old fight'],
    );
  });

  test("in a later era the later scripts are in use, and settings take that era's defaults; what staff set stays", async () => {
    const s = scene();
    await s.scripts.load(dir);
    type Setting = { key: string; value: unknown; default: unknown; changed: boolean };
    const seconds = (): Setting | undefined =>
      (s.scripts.settingsFor('system:test-regen')?.settings as Setting[] | undefined)?.find(
        (st) => st.key === 'seconds',
      );
    assert.deepEqual([seconds()?.value, seconds()?.default], [11, 11]);

    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load();
    const said = (): string => (s.world.services.get('test-fight') as { said(): string }).said();
    assert.deepEqual(
      [said(), seconds()?.value, seconds()?.default, s.scripts.engine.era.atLeast('aos')],
      ['the new fight', 6, 6, true],
    );
    s.scripts.setSetting('system:test-regen', 'seconds', 9);

    s.world.setEra('se', { by: 'a test', backup: null });
    await s.scripts.load();
    assert.deepEqual(
      [seconds()?.value, seconds()?.changed, s.world.content.creatures['testkappa']?.name],
      [9, true, 'a kappa'],
    );
    assert.deepEqual(
      s.world.eraHistory.map((move) => [move.from, move.to]),
      [
        ['lbr', 'aos'],
        ['aos', 'se'],
      ],
    );
  });
});

describe('moving a world to another era, and going back', () => {
  let uoDataDir: string;
  let dataDir: string;
  let config: Config;
  let server: UoServer;
  let base = '';
  let cookie = '';
  const clients: UoClient[] = [];

  const start = async (): Promise<void> => {
    server = await UoServer.create(config);
    await server.listen();
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
  };
  /** Into the panel, as the admin: whose account is made by logging in to the game once. */
  const signIn = async (): Promise<void> => {
    const signedIn = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'boss', password: 'secret' }),
    });
    cookie = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    // Signing in counts as the password for a while: these tests want it asked.
    lapseConfirmation(server.admin, cookie);
  };
  const call = async (
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: Record<string, unknown> }> => {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Cookie: cookie,
        ...(body === undefined ? {} : { Origin: base, 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: (await response.json()) as Record<string, unknown> };
  };
  const play = async (): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login('boss', 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else await client.createCharacter({ name: 'Boss', cityIndex: 1 });
    return client;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-eras-'));
    config = {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      adminPort: 0,
      staffAccounts: { boss: 'admin' },
      backupsToKeep: 1,
      // Without the change journal, which keeps a backup in each six hours besides: pruning to the newest is what is looked at.
      journalHours: 0,
    };
    await start();
    (await play()).disconnect();
    await signIn();
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('forward, with a backup kept first; the client is told the new era; going back is starting from that backup', async () => {
    const before = await play();
    assert.equal(before.featureFlags, 0x0f);
    before.disconnect();

    type EraRow = { key: string; canMove: boolean; why?: string };
    const era = async (): Promise<{
      era: { key: string };
      eras: EraRow[];
      history: { from: string; to: string; by: string; backup: string }[];
    }> => (await call('/api/era')).data as never;
    const row = async (key: string): Promise<EraRow | undefined> =>
      (await era()).eras.find((it) => it.key === key);
    assert.deepEqual(
      [
        (await era()).era.key,
        (await row('aos'))?.canMove,
        (await row('se'))?.canMove,
        (await row('ml'))?.canMove,
        (await row('sa'))?.canMove,
        (await row('hs'))?.canMove,
        (await row('tol'))?.canMove,
        (await row('ej'))?.canMove,
      ],
      ['lbr', true, true, true, true, true, true, true],
    );
    // What a world loses on the way: High Seas ends the factions.
    assert.match(((await row('hs')) as { ends?: string } | undefined)?.ends ?? '', /factions end/);
    assert.equal(((await row('sa')) as { ends?: string } | undefined)?.ends, undefined);
    assert.match((await row('td'))?.why ?? '', /forward only/);
    // Where its maps are read from: the one folder, the test's map telling nothing of Haven or Magincia; no era has another.
    const { windowWarning, ...clientData } = (
      (await era()) as unknown as { clientData: Record<string, unknown> }
    ).clientData;
    assert.match(String(windowWarning), /lacks pictures or fonts.*unifont2\.mul/);
    assert.deepEqual(clientData, {
      folder: uoDataDir,
      givenFor: null,
      haven: null,
      warning: null,
      magincia: null,
      maginciaWarning: null,
    });
    assert.ok((await era()).eras.every((it) => !('clientData' in it)));

    // It asks for the password again, as what cannot be undone but by a backup should.
    assert.equal((await call('/api/era/change', { era: 'aos' })).status, 403);
    const moved = await call('/api/era/change', { era: 'aos', confirmPassword: 'secret' });
    assert.equal(moved.status, 200);
    assert.match(
      String(moved.data['message']),
      /^The world is now in Age of Shadows\. The world as it was is kept as .*kept-before-age-of-shadows-.*\.db: restoring it is the way back\.$/,
    );
    const kept = (await era()).history[0]?.backup ?? '';
    assert.deepEqual(
      [(await era()).era.key, (await era()).history.map((move) => [move.from, move.to, move.by])],
      ['aos', [['lbr', 'aos', 'boss']]],
    );
    assert.ok(server.ctx.world.events.since(0).some((event) => event.type === 'era.changed'));
    // Age of Shadows' features, and the sixth character slot an account has from it.
    assert.equal((await play()).featureFlags, 0x803f);
    assert.match(
      String(
        (await call('/api/era/change', { era: 'lbr', confirmPassword: 'secret' })).data['error'],
      ),
      /forward only/,
    );

    // Scheduled backups are pruned to the newest; the one kept for the move is not.
    for (let i = 0; i < 3; i++) assert.equal((await call('/api/backup', {})).status, 200);
    type Backup = { name: string; kept?: string };
    const backups = async (): Promise<{
      backups: Backup[];
      restoreAtStart: { backup: string } | null;
    }> => (await call('/api/backups')).data as never;
    assert.deepEqual(
      (await backups()).backups.map((b) => b.kept ?? 'schedule'),
      ['schedule', 'before age of shadows'],
    );

    // Going back: asked for now, done as the server next starts.
    assert.equal(
      (
        await call('/api/backups/restore', {
          backup: 'world-not-there.db',
          confirmPassword: 'secret',
        })
      ).status,
      404,
    );
    assert.equal(
      (await call('/api/backups/restore', { backup: kept, confirmPassword: 'secret' })).status,
      200,
    );
    assert.equal((await backups()).restoreAtStart?.backup, kept);
    assert.equal((await call('/api/status')).data['restoreAtStart'] as string | null, kept);
    assert.equal(server.ctx.world.era, 'aos', 'nothing changes while the server runs');
    for (const client of clients) client.disconnect();
    await server.stop();
    await start();
    await signIn();
    assert.deepEqual(
      [server.ctx.world.era, server.ctx.restoredFrom?.restored, (await backups()).restoreAtStart],
      ['lbr', kept, null],
    );
    // The world as it was before going back is kept too, so that can be undone the same way.
    assert.ok((await backups()).backups.some((b) => b.kept === 'before restore'));
    assert.ok(
      server.ctx.restoredFrom?.kept &&
        existsSync(join(dataDir, 'backups', server.ctx.restoredFrom.kept)),
    );
    assert.equal((await play()).featureFlags, 0x0f);
  });

  test('concurrent era requests are validated in order against the era left by the prior request', async () => {
    const [advance, earlier] = await Promise.allSettled([
      server.ctx.changeEra('se', 'boss'),
      server.ctx.changeEra('aos', 'boss'),
    ]);
    assert.equal(advance.status, 'fulfilled');
    assert.equal(earlier.status, 'rejected');
    assert.match(String(earlier.reason), /forward only/);
    assert.equal(server.ctx.world.era, 'se');
    assert.deepEqual(
      server.ctx.world.eraHistory.map(({ from, to }) => [from, to]),
      [['lbr', 'se']],
    );
    const next = await server.ctx.changeEra('ml', 'boss');
    assert.deepEqual([next.from, next.to], ['se', 'ml']);
  });
});

describe("every era's scripts", () => {
  // Every era's scripts read in turn on one shard: over three minutes while the whole suite runs beside it.
  test('load without a fault, as a shard of each era has them', { timeout: 600_000 }, async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-eras-load-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
    });
    try {
      // A world nobody has played in moves to any era; each has its scripts read for it.
      for (const era of [
        't2a',
        'uor',
        'td',
        'lbr',
        'aos',
        'se',
        'ml',
        'sa',
        'hs',
        'tol',
        'ej',
      ] as const) {
        if (server.ctx.world.era !== era) await server.ctx.changeEra(era, 'a test');
        assert.deepEqual(
          server.ctx.scripts.errors.map((e) => `${e.where}: ${e.message}`),
          [],
          `${eraOf(era).name}`,
        );
      }
    } finally {
      await server.stop();
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
