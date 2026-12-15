import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { ConfigStore, HOST_SETTINGS, SETTINGS } from '../src/admin/settings.ts';
import { FILE_KIND } from '../src/admin/settings-transfer.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { lapseConfirmation } from './support/panel-session.ts';

/**
 * A shard's settings exported to a file and imported onto another: what the
 * file carries and never carries, the preview, what is refused and why, and
 * the import applied by the Owner with their password.
 */

/** The settings an export carries: a new one is carried only once someone adds it here too. */
const CARRIED = [
  'autoCreateAccounts',
  'lookForUpdates',
  'dailyRestart',
  'dailyRestartWarnMinutes',
  'dailyRestartSkipWithPlayers',
  'logLevel',
  'accountsPerAddress',
  'connectionsPerAddress',
  'throttleFailedLogins',
  'requireClientEncryption',
  'addressLimitExempt',
  'saveIntervalMs',
  'backupIntervalMinutes',
  'backupsToKeep',
  'diskSpaceWarnMb',
  'journalHours',
  'tickMs',
];

/** The words of a key that say it is a machine's or a secret, which an export never carries. */
const MACHINE_WORDS = /host|port|address|dir|proxy|service|secret|password|key|token/i;
/** Settings with such words in their key that are none the less the players', decided so. */
const PLAYERS_NOT_MACHINE = ['accountsPerAddress', 'connectionsPerAddress', 'addressLimitExempt'];

describe('every setting decides whether an export carries it', () => {
  test('the carried settings are exactly those listed, and none is a folder, port, address or secret', () => {
    assert.deepEqual(
      SETTINGS.filter((spec) => spec.copied === true).map((spec) => spec.key),
      CARRIED,
    );
    for (const spec of SETTINGS) {
      if (spec.secret) assert.equal(spec.copied, 'secret', `${spec.key} is a secret`);
      if (MACHINE_WORDS.test(spec.key) && !PLAYERS_NOT_MACHINE.includes(spec.key))
        assert.notEqual(spec.copied, true, `${spec.key} is a machine's or a secret`);
    }
  });

  test("on a hosted shard an import never changes what its host decides, nor a machine's setting", () => {
    const store = new ConfigStore({ ...defaultConfig, hosted: true }, undefined);
    const plan = store.importPlan({
      lookForUpdates: false,
      diskSpaceWarnMb: 5,
      backupCopyDir: 'D:/copies',
      port: 2700,
      logLevel: 'warn',
    });
    assert.deepEqual(
      plan.changes.map((one) => one.key),
      ['logLevel'],
    );
    const refused = new Map(plan.refused.map((one) => [one.key, one.reason]));
    for (const key of ['lookForUpdates', 'diskSpaceWarnMb'])
      assert.match(refused.get(key) ?? '', /your host decides it/, key);
    for (const key of ['backupCopyDir', 'port']) {
      assert.ok(HOST_SETTINGS.has(key as never));
      assert.match(refused.get(key) ?? '', /never taken in: it belongs to one machine/, key);
    }
  });

  test('each value is checked on its own: a bad one is refused, the rest are taken', () => {
    const store = new ConfigStore({ ...defaultConfig }, undefined);
    const plan = store.importPlan({
      saveIntervalMs: 5,
      backupsToKeep: 'many',
      logLevel: 'loud',
      dailyRestart: '25:00',
      journalHours: 12,
      newerSetting: 1,
    });
    assert.deepEqual(
      plan.changes.map((one) => [one.key, one.from, one.to, one.applies]),
      [['journalHours', defaultConfig.journalHours, 12, 'restart']],
    );
    assert.deepEqual(plan.refused.map((one) => one.key).sort(), [
      'backupsToKeep',
      'dailyRestart',
      'logLevel',
      'newerSetting',
      'saveIntervalMs',
    ]);
    assert.match(
      plan.refused.find((one) => one.key === 'newerSetting')?.reason ?? '',
      /no setting of this UOJS: the file may be from a newer one/,
    );
  });
});

describe('a shard exported and imported onto a fresh one', () => {
  let uoDataDir: string;
  const dirs: string[] = [];
  const servers: UoServer[] = [];
  const clients: UoClient[] = [];
  let source: UoServer;
  let target: UoServer;
  let targetConfig: string;
  const cookies = new Map<UoServer, string>();

  const start = async (name: string): Promise<{ server: UoServer; configPath: string }> => {
    const dataDir = await mkdtemp(join(tmpdir(), `uojs-transfer-${name}-`));
    dirs.push(dataDir);
    const configPath = join(dataDir, 'uojs.config.json');
    const server = await UoServer.create(
      {
        ...defaultConfig,
        serverName: name,
        port: 0,
        dataDir,
        logLevel: 'silent',
        uoDataDir,
        maps: TEST_MAPS,
        startCities: TEST_CITIES,
        adminPort: 0,
        staffAccounts: { boss: 'admin', helper: 'admin' },
      },
      { configPath },
    );
    servers.push(server);
    await server.listen();
    for (const account of ['boss', 'helper']) {
      const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      clients.push(client);
      await client.login(account, 'secret');
      client.disconnect();
    }
    // Boss is the shard's Owner; Helper an Admin below.
    server.ctx.roles.set('boss', 'owner');
    return { server, configPath };
  };

  const base = (server: UoServer) => `http://127.0.0.1:${server.admin?.port ?? 0}`;
  const signIn = async (server: UoServer, account = 'boss'): Promise<string> => {
    const made = await fetch(`${base(server)}/api/login`, {
      method: 'POST',
      headers: { Origin: base(server), 'Content-Type': 'application/json' },
      body: JSON.stringify({ account, password: 'secret' }),
    });
    const cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    lapseConfirmation(server.admin, cookie);
    return cookie;
  };
  const call = async (
    server: UoServer,
    path: string,
    body?: unknown,
    cookie = cookies.get(server) ?? '',
  ): Promise<{ status: number; data: Record<string, unknown> }> => {
    const response = await fetch(base(server) + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Cookie: cookie,
        ...(body === undefined ? {} : { Origin: base(server), 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return {
      status: response.status,
      data: (await response.json()) as Record<string, unknown>,
    };
  };

  /** Where a script is in the list of scripts, by how it names it ("system:chat"). */
  const refOf = (scripts: unknown, script: string): string => {
    let found: string | undefined;
    const walk = (value: unknown): void => {
      if (found || !value || typeof value !== 'object') return;
      if (Array.isArray(value)) return value.forEach(walk);
      const one = value as Record<string, unknown>;
      if (one['script'] === script && typeof one['ref'] === 'string') found = one['ref'];
      else Object.values(one).forEach(walk);
    };
    walk(scripts);
    assert.ok(found, `no script ${script}`);
    return found;
  };

  let file: Record<string, unknown>;

  before(async () => {
    uoDataDir = await writeClientData();
    ({ server: source } = await start('Source'));
    ({ server: target, configPath: targetConfig } = await start('Target'));
    cookies.set(source, await signIn(source));
    cookies.set(target, await signIn(target));

    // The source shard's setup.
    const copies = await mkdtemp(join(tmpdir(), 'uojs-transfer-copies-'));
    dirs.push(copies);
    source.settings.update({
      logLevel: 'warn',
      saveIntervalMs: 3000,
      backupsToKeep: 7,
      tickMs: 100,
      dailyRestart: '05:00',
      publicAddress: '10.1.2.3',
      backupCopyDir: copies,
    });
    const levels = source.ctx.roles
      .definitions()
      .map((one) =>
        one.key === 'counselor' ? { ...one, set: { ...one.set, 'command:go': false } } : one,
      );
    source.ctx.roles.saveLevels([
      ...levels.slice(0, 2),
      { key: 'builder', name: 'Builder', follows: 'gm', set: { 'command:house': true } },
      ...levels.slice(2),
    ]);
    source.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 9);
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    for (const server of servers) await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  });

  test('the export carries the setup and never a folder, port, address, name or secret', async () => {
    const hook = await call(source, '/api/webhooks/create', {
      url: 'https://example.com/hook',
      types: ['player.*'],
      confirmPassword: 'secret',
    });
    assert.equal(hook.status, 200, JSON.stringify(hook.data));
    const answer = await call(source, '/api/settings/export');
    assert.equal(answer.status, 200);
    file = answer.data;
    assert.equal(file['kind'], FILE_KIND);
    assert.equal(file['format'], 1);
    assert.equal(file['shard'], 'Source');
    assert.equal(file['era'], source.ctx.world.era);
    const settings = file['settings'] as Record<string, unknown>;
    assert.deepEqual(Object.keys(settings), CARRIED);
    assert.equal(settings['logLevel'], 'warn');
    assert.equal(settings['tickMs'], 100, 'what waits for a restart is carried as it is saved');
    const text = JSON.stringify(file);
    assert.doesNotMatch(text, /10\.1\.2\.3|copies|uojs-transfer/, 'no address or folder');
    assert.doesNotMatch(text, new RegExp(String(hook.data['secret'])), "no webhook's secret");
    assert.deepEqual(file['webhooks'], [{ url: 'https://example.com/hook', types: ['player.*'] }]);
    const levels = file['levels'] as { key: string; set: Record<string, boolean> }[];
    assert.ok(levels.some((one) => one.key === 'builder'));
    assert.ok(!text.includes('"boss"'), 'not who holds which level');
    const scripts = file['scripts'] as { settings: Record<string, Record<string, unknown>> };
    assert.equal(scripts.settings['system:logout']?.['lingerMinutes'], 9);
  });

  test('the preview lists what would change, what is the same, and what is not taken and why', async () => {
    // A setting this shard has changed and the source has not is put back as the script has it.
    target.ctx.scripts.setSetting('system:chat', 'allowCreate', false);
    const chat = refOf((await call(target, '/api/scripts')).data, 'system:chat');
    const sent = {
      ...file,
      era: 'ej',
      settings: { ...(file['settings'] as object), saveIntervalMs: 5, futureThing: true, port: 1 },
      scripts: {
        ...(file['scripts'] as object),
        off: [chat, 'game/nowhere.ts#system:nothing'],
      },
      // The same webhook twice in one file is made once, with the events of both.
      webhooks: [
        ...(file['webhooks'] as object[]),
        { url: 'https://example.com/hook', types: ['world.*'] },
      ],
    };
    const answer = await call(target, '/api/settings/import', { file: sent, dryRun: true });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    const plan = answer.data['plan'] as Record<string, unknown>;
    const settings = plan['settings'] as { key: string; from: unknown; to: unknown }[];
    assert.deepEqual(settings.map((one) => one.key).sort(), [
      'backupsToKeep',
      'dailyRestart',
      'logLevel',
      'tickMs',
    ]);
    assert.deepEqual(plan['restartFor'], ['Game tick (ms)']);
    const refused = plan['refused'] as { part: string; what: string; reason: string }[];
    const reasons = refused.map((one) => one.reason).join('\n');
    assert.match(reasons, /Write changes every \(ms\) must be between/);
    assert.match(reasons, /"futureThing" is no setting of this UOJS/);
    assert.match(reasons, /Game port is never taken in/);
    assert.match(
      reasons,
      /Nothing \(system\) is switched off there, and is no script of this shard/,
    );
    assert.match(String((plan['era'] as { note: string }).note), /never moves the world/);
    assert.deepEqual(
      (plan['levels'] as { key: string; change: string }[]).map((one) => [one.key, one.change]),
      [
        ['counselor', 'changed'],
        ['builder', 'added'],
      ],
    );
    assert.deepEqual(plan['switches'], [{ ref: chat, on: false, mixed: false }]);
    const scriptSettings = plan['scriptSettings'] as {
      script: string;
      setting: string;
      to: unknown;
      reset?: true;
    }[];
    assert.deepEqual(
      scriptSettings.map((one) => [one.script, one.setting, one.to, one.reset ?? false]),
      [
        ['system:logout', 'lingerMinutes', 9, false],
        ['system:chat', 'allowCreate', true, true],
      ],
    );
    assert.deepEqual(
      (plan['webhooks'] as { host: string; types: string[] }[]).map((one) => [
        one.host,
        [...one.types].sort(),
      ]),
      [['example.com', ['player.*', 'world.*']]],
    );
    // Nothing changed.
    assert.equal(target.ctx.config.logLevel, 'silent');
    assert.ok(!target.ctx.roles.level('builder'));
  });

  test("a shard on a login service leaves out of its export what the service's page decides", async () => {
    const live = target.settings.live as unknown as Record<string, unknown>;
    const before = live['loginService'];
    live['loginService'] = { url: 'http://127.0.0.1:1', secret: 'not used here' };
    try {
      const exported = await call(target, '/api/settings/export');
      assert.equal(exported.status, 200);
      const carried = Object.keys(exported.data['settings'] as object);
      assert.ok(!carried.includes('lookForUpdates'), 'the service looks for updates');
      assert.deepEqual(
        carried,
        target.settings
          .offered()
          .filter((spec) => spec.copied === true)
          .map((spec) => spec.key),
      );
    } finally {
      if (before === undefined) delete live['loginService'];
      else live['loginService'] = before;
    }
  });

  test('only the Owner imports, and only with their password', async () => {
    const helper = await signIn(target, 'helper');
    const refused = await call(target, '/api/settings/import', { file, dryRun: true }, helper);
    assert.equal(refused.status, 403);
    assert.match(String(refused.data['error']), /Only the shard's Owner/);
    const asked = await call(target, '/api/settings/import', { file });
    assert.deepEqual([asked.status, asked.data['needsPassword']], [403, true]);
    const notAFile = await call(target, '/api/settings/import', {
      file: { settings: {} },
      dryRun: true,
    });
    assert.equal(notAFile.status, 400);
  });

  test('a key reaches only the parts its scopes do, reading and changing', async () => {
    const asKey = async (scopes: string[], method: string, path: string, body?: unknown) => {
      const answer = await target.requests.run({
        actor: 'key:test',
        key: { protected: scopes.includes('protected'), scopes },
        address: '127.0.0.1',
        method,
        path,
        query: new URLSearchParams(),
        ...(body ? { body: body as Record<string, unknown> } : {}),
      });
      assert.ok('json' in answer);
      return { status: answer.status, data: answer.json as Record<string, unknown> };
    };
    const read = await asKey(['settings:read'], 'GET', '/api/settings/export');
    assert.equal(read.status, 200);
    assert.equal(read.data['levels'], undefined);
    assert.equal(read.data['scripts'], undefined);
    assert.equal(read.data['webhooks'], undefined, 'a key is never given webhooks');
    assert.equal((read.data['leftOut'] as string[]).length, 3);

    const preview = await asKey(['settings:*'], 'POST', '/api/settings/import', {
      file,
      dryRun: true,
    });
    const plan = preview.data['plan'] as { levels: unknown[]; refused: { part: string }[] };
    assert.deepEqual(plan.levels, [], 'levels it may not read are not shown');
    assert.ok(plan.refused.some((one) => one.part === 'levels'));

    // Applying: the daily restart is as good as a restart, the levels need accounts.
    const short = await asKey(['settings:*', 'protected'], 'POST', '/api/settings/import', {
      file,
    });
    assert.equal(short.status, 403);
    assert.match(String(short.data['error']), /This key lacks the scope "server:write"/);
    const levels = await asKey(
      ['settings:*', 'server:write', 'protected'],
      'POST',
      '/api/settings/import',
      { file },
    );
    assert.match(String(levels.data['error']), /"accounts:write"/);
    assert.equal(target.ctx.config.logLevel, 'silent', 'nothing was changed');

    // Passed on by a login service too old to pass on the scopes: what reaches past its own area
    // is refused, not let through.
    const unscoped = async (method: string, path: string, body?: Record<string, unknown>) => {
      const answer = await target.requests.run({
        actor: 'key:test',
        key: { protected: true },
        address: '127.0.0.1',
        method,
        path,
        query: new URLSearchParams(),
        ...(body ? { body } : {}),
      });
      assert.ok('json' in answer);
      return { status: answer.status, error: String((answer.json as { error?: string }).error) };
    };
    for (const [method, path, body] of [
      ['GET', '/api/settings/export', undefined],
      ['POST', '/api/settings/import', { file, dryRun: true }],
      ['POST', '/api/settings/import', { file }],
      ['POST', '/api/settings/update', { changes: { dailyRestart: '04:00' } }],
      ['POST', '/api/settings/update', { changes: { backupCopyDir: tmpdir() } }],
    ] as const) {
      const refused = await unscoped(method, path, body);
      assert.equal(refused.status, 403, `${method} ${path}`);
      assert.match(refused.error, /Update the login service first/);
    }
    assert.equal(target.ctx.config.logLevel, 'silent', 'nothing was changed');
    // A plain setting reaches nothing past its own area: changed as before.
    const plain = await unscoped('POST', '/api/settings/update', {
      changes: { logLevel: 'warn' },
      confirmPassword: 'secret',
    });
    assert.equal(plain.status, 200, plain.error);
    assert.equal(target.ctx.config.logLevel, 'warn');
    await unscoped('POST', '/api/settings/update', { changes: { logLevel: 'silent' } });
    assert.equal(target.ctx.config.logLevel, 'silent');
  });

  test('applied, the fresh shard is set up like the other: settings, levels, scripts, webhooks', async () => {
    const answer = await call(target, '/api/settings/import', { file, confirmPassword: 'secret' });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.match(String(answer.data['message']), /Settings imported from Source/);
    const secrets = answer.data['webhookSecrets'] as { host: string; secret: string }[];
    assert.deepEqual(
      secrets.map((one) => one.host),
      ['example.com'],
    );
    assert.match(secrets[0]!.secret, /^[0-9a-f]{48}$/);
    assert.ok(!String(answer.data['message']).includes(secrets[0]!.secret));
    assert.equal(target.ctx.config.logLevel, 'warn');
    assert.equal(target.ctx.config.saveIntervalMs, 3000);
    assert.equal(target.ctx.config.dailyRestart, '05:00');
    assert.equal(target.ctx.config.tickMs, 50, 'the tick waits for a restart');
    const saved = JSON.parse(await readFile(targetConfig, 'utf8')) as Record<string, unknown>;
    assert.equal(saved['tickMs'], 100);
    assert.equal(saved['publicAddress'], undefined);
    assert.equal(target.ctx.config.serverName, 'Target', "the shard's name is its own");
    assert.equal(target.ctx.roles.level('builder')?.name, 'Builder');
    assert.equal(target.ctx.roles.levelMay('counselor', 'command:go'), false);
    assert.equal(target.ctx.roles.roleOf('boss'), 'owner', 'who holds which level is untouched');
    assert.deepEqual(target.ctx.scripts.settingCheck('system:logout', 'lingerMinutes', 9), {
      label: 'How long a character stays in the world after its player leaves',
      now: 9,
      default: 5,
    });
    const listed = await call(target, '/api/webhooks');
    assert.deepEqual(
      (listed.data['webhooks'] as { url: string }[]).map((one) => one.url),
      ['https://example.com/hook'],
    );

    // Taken in again, nothing is different.
    const again = await call(target, '/api/settings/import', { file, dryRun: true });
    assert.equal((again.data['plan'] as { changes: number }).changes, 0);
  });

  test('scripts are switched as the file has them, and a script switched on takes its settings once it is read', async () => {
    const chat = refOf((await call(target, '/api/scripts')).data, 'system:chat');
    const scripts = file['scripts'] as { settings: Record<string, Record<string, unknown>> };
    // Switched off by the same import that changes its setting: the setting is kept for when it is on.
    const off = await call(target, '/api/settings/import', {
      file: {
        ...file,
        scripts: {
          settings: { ...scripts.settings, 'system:chat': { allowCreate: false } },
          off: [chat],
          mixed: [],
        },
      },
      confirmPassword: 'secret',
    });
    assert.equal(off.status, 200, JSON.stringify(off.data));
    assert.equal(target.ctx.scripts.scriptState(chat), 'off');
    assert.equal(target.ctx.scripts.setup().settings['system:chat']?.['allowCreate'], false);

    // Still off here and there: its settings are kept for when it is switched on, not refused.
    assert.equal(target.ctx.scripts.keptAside('system:chat'), true);
    const stillOff = (chatSettings: Record<string, unknown>) => ({
      ...file,
      scripts: {
        settings: { ...scripts.settings, 'system:chat': chatSettings },
        off: [chat],
        mixed: [],
      },
    });
    const kept = await call(target, '/api/settings/import', {
      file: stillOff({ allowCreate: true }),
      dryRun: true,
    });
    const keptPlan = kept.data['plan'] as {
      scriptSettings: { script: string; to: unknown; keptAside?: true }[];
      refused: { what: string }[];
    };
    assert.deepEqual(
      keptPlan.scriptSettings.map((one) => [one.script, one.to, one.keptAside ?? false]),
      [['system:chat', true, true]],
    );
    assert.ok(!keptPlan.refused.some((one) => /chat/i.test(one.what)));
    const keptApplied = await call(target, '/api/settings/import', {
      file: stillOff({ allowCreate: true }),
      confirmPassword: 'secret',
    });
    assert.equal(keptApplied.status, 200, JSON.stringify(keptApplied.data));
    assert.equal(target.ctx.scripts.setup().settings['system:chat']?.['allowCreate'], true);
    // Not given there: forgotten here, as it would be for a script in use.
    const forgot = await call(target, '/api/settings/import', {
      file: stillOff({}),
      dryRun: true,
    });
    assert.deepEqual(
      (
        forgot.data['plan'] as { scriptSettings: { reset?: true; keptAside?: true }[] }
      ).scriptSettings.map((one) => [one.reset ?? false, one.keptAside ?? false]),
      [[true, true]],
    );

    // A list of switches that is not one leaves those here as they are.
    const broken = await call(target, '/api/settings/import', {
      file: { ...file, scripts: { settings: scripts.settings, off: 'all', mixed: [] } },
      dryRun: true,
    });
    const brokenPlan = broken.data['plan'] as {
      switches: unknown[];
      refused: { reason: string }[];
    };
    assert.deepEqual(brokenPlan.switches, []);
    assert.ok(brokenPlan.refused.some((one) => /left as they are/.test(one.reason)));

    const back = {
      ...file,
      scripts: {
        settings: { ...scripts.settings, 'system:chat': { allowCreate: true } },
        off: [],
        mixed: [],
      },
    };
    const preview = await call(target, '/api/settings/import', { file: back, dryRun: true });
    const plan = preview.data['plan'] as {
      switches: unknown[];
      scriptSettings: { script: string; afterReading?: true }[];
    };
    assert.deepEqual(plan.switches, [{ ref: chat, on: true, mixed: false }]);
    assert.deepEqual(
      plan.scriptSettings.map((one) => [one.script, one.afterReading ?? false]),
      [['system:chat', true]],
    );
    const on = await call(target, '/api/settings/import', {
      file: back,
      confirmPassword: 'secret',
    });
    assert.equal(on.status, 200, JSON.stringify(on.data));
    assert.equal(target.ctx.scripts.scriptState(chat), 'on');
    const allow = target.ctx.scripts.settingCheck('system:chat', 'allowCreate', true);
    assert.ok(!('unknown' in allow) && allow.now === true);

    // A file with switches and no scripts' settings says nothing of them: none is put back.
    const noSettings = await call(target, '/api/settings/import', {
      file: { ...file, scripts: { off: [], mixed: [] } },
      dryRun: true,
    });
    assert.equal(target.ctx.scripts.setup().settings['system:logout']?.['lingerMinutes'], 9);
    assert.deepEqual((noSettings.data['plan'] as { scriptSettings: unknown[] }).scriptSettings, []);

    // Switched on by an import whose file has the script as it comes: what is kept here is put back
    // once the script is read again.
    const offAgain = await call(target, '/api/settings/import', {
      file: {
        ...file,
        scripts: {
          settings: { ...scripts.settings, 'system:chat': { allowCreate: false } },
          off: [chat],
          mixed: [],
        },
      },
      confirmPassword: 'secret',
    });
    assert.equal(offAgain.status, 200, JSON.stringify(offAgain.data));
    const plain = {
      ...file,
      scripts: { settings: scripts.settings, off: [], mixed: [] },
    };
    const plainPreview = await call(target, '/api/settings/import', { file: plain, dryRun: true });
    assert.deepEqual(
      (
        plainPreview.data['plan'] as {
          scriptSettings: { script: string; reset?: true; afterReading?: true }[];
        }
      ).scriptSettings.map((one) => [one.script, one.reset ?? false, one.afterReading ?? false]),
      [['system:chat', true, true]],
    );
    const plainApplied = await call(target, '/api/settings/import', {
      file: plain,
      confirmPassword: 'secret',
    });
    assert.equal(plainApplied.status, 200, JSON.stringify(plainApplied.data));
    assert.equal(target.ctx.scripts.scriptState(chat), 'on');
    assert.equal(target.ctx.scripts.setup().settings['system:chat'], undefined);
  });
});
