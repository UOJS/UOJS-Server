import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginService } from '../src/login/login-service.ts';
import {
  SelfUpdate,
  UPDATE_REASON,
  updateRefusal,
  withoutCredentials,
  type CommandResult,
  type UpdateHost,
  type UpdateRun,
  type UpdateView,
} from '../src/self-update.ts';
import { UoServer } from '../src/server.ts';
import {
  UPDATE_KEPT_COUNT,
  UPDATE_KEPT_REASON,
  backupWorldFile,
  pruneKept,
} from '../src/storage/backups.ts';
import { DatabaseSync } from 'node:sqlite';
import { RUNNING } from '../src/version.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';
import { lapseConfirmation } from './support/panel-session.ts';

/**
 * Update now (self-update.ts), on a Git repository of its own in a temporary folder, with a bare
 * repository in another as its "origin": never git in the real UOJS folder, and never npm.
 */

const folders: string[] = [];
after(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

/** Git in a folder, as a test's own user, with nothing of the machine's hooks or signing. */
function git(cwd: string, ...args: string[]): string {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=UOJS test',
      '-c',
      'user.email=test@uojs.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.autocrlf=false',
      ...args,
    ],
    { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } },
  ).trim();
}

/** An "origin", the copy that publishes to it, and a clone of it that is the UOJS being updated. */
function repositories(): {
  origin: string;
  work: string;
  uojs: string;
  data: string;
  publish: (file: string, text: string) => string;
} {
  const base = mkdtempSync(join(tmpdir(), 'uojs-self-update-'));
  folders.push(base);
  const origin = join(base, 'origin.git');
  const work = join(base, 'work');
  const uojs = join(base, 'uojs');
  const data = join(base, 'data');
  git(base, 'init', '--quiet', '--bare', '--initial-branch=main', origin);
  git(base, 'init', '--quiet', '--initial-branch=main', work);
  writeFileSync(join(work, 'README.md'), 'UOJS\n');
  writeFileSync(join(work, 'package-lock.json'), '{ "lockfileVersion": 3 }\n');
  git(work, 'add', '.');
  git(work, 'commit', '--quiet', '-m', 'First');
  git(work, 'remote', 'add', 'origin', origin);
  git(work, 'push', '--quiet', '-u', 'origin', 'main');
  git(base, 'clone', '--quiet', origin, uojs);
  const publish = (file: string, text: string): string => {
    writeFileSync(join(work, file), text);
    git(work, 'add', '.');
    git(work, 'commit', '--quiet', '-m', `Change ${file}`);
    git(work, 'push', '--quiet', 'origin', 'main');
    return git(work, 'rev-parse', 'HEAD');
  };
  return { origin, work, uojs, data, publish };
}

/** A login service or shard as the update sees it: what it asked of each, kept. */
function host(options: { restart?: boolean; backupFails?: boolean; hold?: Promise<void> } = {}) {
  const told: { type: string; data: Record<string, unknown> }[] = [];
  const asked = {
    backups: 0,
    restarts: [] as { inSeconds: number; by: string }[],
    starts: [] as string[],
  };
  const made: UpdateHost = {
    holdStarts: () => asked.starts.push('hold'),
    releaseStarts: () => asked.starts.push('release'),
    backup: async () => {
      asked.backups++;
      await options.hold;
      if (options.backupFails) throw new Error('The disk is full.');
      return 'Backed up.';
    },
    restart: async ({ inSeconds, by }) => {
      asked.restarts.push({ inSeconds, by });
      if (options.restart === false) return null;
      return {
        at: new Date(Date.now() + inSeconds * 1000).toISOString(),
        detail: `Restarts in ${inSeconds} seconds.`,
        shards: ['felucca'],
      };
    },
    players: () => 3,
    emit: (type, data) => told.push({ type, data }),
  };
  return { host: made, told, asked };
}

/** Waits for the run to leave its steps: restarting, done, failed or cancelled. */
async function settled(update: SelfUpdate): Promise<UpdateRun> {
  for (let tries = 0; tries < 400; tries++) {
    const run = update.last;
    if (run && run.state !== 'running') return run;
    await new Promise((done) => setTimeout(done, 25));
  }
  throw new Error('the update did not settle');
}

const stateOf = (run: UpdateRun): Record<string, string> =>
  Object.fromEntries(run.steps.map((step) => [step.key, step.state]));

function updater(
  repos: ReturnType<typeof repositories>,
  options: {
    install?: (root: string) => Promise<CommandResult>;
    freeMb?: number;
    ours?: boolean;
    running?: () => string | null;
  } = {},
): { update: SelfUpdate; installs: string[] } {
  const installs: string[] = [];
  const update = new SelfUpdate({
    root: repos.uojs,
    dataDir: repos.data,
    install:
      options.install ??
      (async (root) => {
        installs.push(root);
        return { ok: true, code: 0, out: 'added 12 packages', err: '' };
      }),
    readDisk: async () => ({ freeMb: options.freeMb ?? 50_000, totalMb: 100_000 }),
    ...(options.ours === false ? {} : { ourRemote: () => true }),
    running: options.running ?? (() => git(repos.uojs, 'rev-parse', 'HEAD')),
  });
  return { update, installs };
}

describe('updating UOJS from the panel', () => {
  test('a newer version is fetched, backed up for, fast-forwarded to and restarted on', async () => {
    const repos = repositories();
    const from = git(repos.uojs, 'rev-parse', 'HEAD');
    const to = repos.publish('README.md', 'UOJS, newer\n');
    const { update, installs } = updater(repos);
    const { host: made, told, asked } = host();
    update.attach(made);
    update.publish();

    const begun = update.start({ by: 'boss', inSeconds: 300 });
    assert.equal(begun.state, 'running');
    assert.equal(stateOf(begun)['check'], 'running');
    const run = await settled(update);
    assert.equal(run.state, 'restarting', run.problem ?? '');
    assert.deepEqual(stateOf(run), {
      check: 'done',
      backup: 'done',
      files: 'done',
      install: 'skipped',
      restart: 'running',
    });
    assert.equal(run.from, from);
    assert.equal(run.to, to);
    assert.equal(run.newer, 1);
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), to);
    assert.equal(
      readFileSync(join(repos.uojs, 'README.md'), 'utf8').replace(/\r/g, ''),
      'UOJS, newer\n',
    );
    assert.equal(asked.backups, 1);
    assert.deepEqual(asked.restarts, [{ inSeconds: 300, by: 'boss' }]);
    assert.deepEqual(installs, [], 'the same packages: nothing installed');
    assert.equal(told[0]?.type, 'server.update-started');

    // Kept on disk: a page opened again, or the process started again, finds where it got to.
    const kept = JSON.parse(readFileSync(join(repos.data, 'update.json'), 'utf8')) as UpdateRun;
    assert.equal(kept.state, 'restarting');
    assert.deepEqual(kept.shards, ['felucca']);
    const log = readFileSync(join(repos.data, 'logs', run.logFile), 'utf8');
    assert.match(log, /boss asked for an update/);
    assert.match(log, /git merge --ff-only --no-overwrite-ignore --quiet/);

    // The process started again on the new version: the update is over, and said so once told.
    const again = new SelfUpdate({
      root: repos.uojs,
      dataDir: repos.data,
      running: () => to,
    });
    assert.equal(again.last?.state, 'done');
    assert.equal(again.last?.steps.find((step) => step.key === 'restart')?.state, 'done');
    assert.deepEqual(again.shardsToStart(), ['felucca']);
    assert.deepEqual(again.shardsToStart(), [], 'given once');
    const after = host();
    again.attach(after.host);
    // Kept until the webhooks listen.
    assert.equal(after.told.length, 0);
    again.publish();
    assert.deepEqual(
      after.told.map((one) => [one.type, one.data['ok'], one.data['to'], one.data['restarted']]),
      [['server.update-finished', true, to, true]],
    );
  });

  test('a changed package-lock.json is installed for; a failed install says so and leaves the old version running', async () => {
    const repos = repositories();
    repos.publish('package-lock.json', '{ "lockfileVersion": 3, "packages": {} }\n');
    const { update, installs } = updater(repos);
    const { host: made, asked } = host();
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 0 });
    const run = await settled(update);
    assert.equal(run.state, 'restarting');
    assert.equal(stateOf(run)['install'], 'done');
    assert.deepEqual(installs, [repos.uojs]);
    assert.equal(asked.restarts[0]?.inSeconds, 0);

    const broken = repositories();
    const before = git(broken.uojs, 'rev-parse', 'HEAD');
    const to = broken.publish('package-lock.json', '{ "lockfileVersion": 3, "x": 1 }\n');
    const failing = updater(broken, {
      install: async () => ({
        ok: false,
        code: 1,
        out: '',
        err: 'npm error code ECONNRESET\nnpm error network aborted',
      }),
    });
    const second = host();
    failing.update.attach(second.host);
    failing.update.publish();
    failing.update.start({ by: 'boss', inSeconds: 60 });
    const failed = await settled(failing.update);
    assert.equal(failed.state, 'failed');
    assert.equal(stateOf(failed)['install'], 'failed');
    assert.match(failed.problem ?? '', /npm ci\) failed: npm error code ECONNRESET/);
    assert.match(failed.problem ?? '', /goes on running the old version/);
    assert.deepEqual(second.asked.restarts, [], 'no restart onto packages that are not there');
    // The files stay where they were moved to: nothing is reset.
    assert.equal(git(broken.uojs, 'rev-parse', 'HEAD'), to);
    const finished = second.told.find((one) => one.type === 'server.update-finished');
    assert.equal(finished?.data['ok'], false);
    assert.equal(finished?.data['changed'], true, 'the folder moved on, though the install failed');
    // Starts are held while the files changed, and stay held: the packages they need are not in.
    assert.deepEqual(second.asked.starts, ['hold']);
    assert.match(failed.problem ?? '', /the shards the login service runs wait to start/);

    // Tried again, with the old version still running: it installs and restarts, not "newest".
    const again = updater(broken, { running: () => before });
    const third = host();
    again.update.attach(third.host);
    again.update.publish();
    again.update.start({ by: 'boss', inSeconds: 60 });
    const retried = await settled(again.update);
    assert.equal(retried.state, 'restarting', retried.problem ?? '');
    assert.equal(retried.from, before);
    assert.equal(retried.to, to);
    assert.match(retried.steps[0]?.detail ?? '', /The folder is at .* already, but UOJS runs/);
    assert.match(retried.steps[2]?.detail ?? '', /already/);
    assert.deepEqual(again.installs, [broken.uojs]);
    assert.equal(third.asked.restarts.length, 1);
    // Installed now: the starts held are let go before the restart.
    assert.deepEqual(third.asked.starts, ['hold', 'release']);
  });

  test('files changed by hand are listed, kept, and nothing is updated', async () => {
    const repos = repositories();
    const from = git(repos.uojs, 'rev-parse', 'HEAD');
    repos.publish('README.md', 'UOJS, newer\n');
    writeFileSync(join(repos.uojs, 'README.md'), 'my own words\n');
    // A file git does not follow is no changed file.
    writeFileSync(join(repos.uojs, 'notes.txt'), 'mine\n');
    const { update } = updater(repos);
    const { host: made, asked } = host();
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 300 });
    const run = await settled(update);
    assert.equal(run.state, 'failed');
    assert.deepEqual(run.changedFiles, ['README.md']);
    assert.match(run.problem ?? '', /A file of UOJS was changed on this machine/);
    assert.equal(readFileSync(join(repos.uojs, 'README.md'), 'utf8'), 'my own words\n');
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), from);
    assert.equal(asked.backups, 0);
  });

  test('a copy with commits of its own is not fast-forwarded, and nothing changes', async () => {
    const repos = repositories();
    repos.publish('README.md', 'UOJS, newer\n');
    writeFileSync(join(repos.uojs, 'mine.txt'), 'mine\n');
    git(repos.uojs, 'add', 'mine.txt');
    git(repos.uojs, 'commit', '--quiet', '-m', 'Mine');
    const own = git(repos.uojs, 'rev-parse', 'HEAD');
    const { update } = updater(repos);
    const { host: made, asked } = host();
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 300 });
    const run = await settled(update);
    assert.equal(run.state, 'failed');
    assert.match(run.problem ?? '', /commits of its own .* cannot simply be moved on/);
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), own);
    assert.equal(asked.backups, 0);
  });

  test('the newest already: done at the check, with nothing backed up or restarted', async () => {
    const repos = repositories();
    const { update } = updater(repos);
    const { host: made, asked, told } = host();
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 300 });
    const run = await settled(update);
    assert.equal(run.state, 'done');
    assert.match(run.steps[0]?.detail ?? '', /newest UOJS already/);
    assert.deepEqual(stateOf(run), {
      check: 'done',
      backup: 'skipped',
      files: 'skipped',
      install: 'skipped',
      restart: 'skipped',
    });
    assert.equal(asked.backups, 0);
    assert.deepEqual(
      told.filter((one) => one.type === 'server.update-finished').map((one) => one.data['changed']),
      [false],
    );
  });

  test('it refuses what is not UOJS-Server, a full drive, and a failed backup', async () => {
    const repos = repositories();
    repos.publish('README.md', 'newer\n');
    const theirs = updater(repos, { ours: false });
    theirs.update.attach(host().host);
    theirs.update.publish();
    theirs.update.start({ by: 'boss', inSeconds: 0 });
    assert.match((await settled(theirs.update)).problem ?? '', /not UOJS-Server on GitHub/);

    const full = updater(repos, { freeMb: 120 });
    full.update.attach(host().host);
    full.update.publish();
    full.update.start({ by: 'boss', inSeconds: 0 });
    assert.match((await settled(full.update)).problem ?? '', /has 120 MB free/);

    const before = git(repos.uojs, 'rev-parse', 'HEAD');
    const unsaved = updater(repos);
    const failing = host({ backupFails: true });
    // Starts are held from before the backups, so no shard starts unbacked-up meanwhile.
    const backup = failing.host.backup;
    let heldDuringBackup = false;
    failing.host.backup = () => {
      heldDuringBackup = failing.asked.starts.join() === 'hold';
      return backup();
    };
    unsaved.update.attach(failing.host);
    unsaved.update.publish();
    unsaved.update.start({ by: 'boss', inSeconds: 0 });
    const run = await settled(unsaved.update);
    assert.equal(stateOf(run)['backup'], 'failed');
    assert.ok(heldDuringBackup, 'starts were held while backing up');
    assert.deepEqual(failing.asked.starts, ['hold', 'release'], 'let go once it stopped');
    assert.match(
      run.problem ?? '',
      /No backup could be made, so nothing was changed: The disk is full/,
    );
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), before);
  });

  test('one at a time, and cancelled only before the files change', async () => {
    const repos = repositories();
    const from = git(repos.uojs, 'rev-parse', 'HEAD');
    repos.publish('README.md', 'newer\n');
    let release: () => void = () => undefined;
    const hold = new Promise<void>((done) => (release = done));
    const { update } = updater(repos);
    const { host: made, told } = host({ hold });
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 300 });
    assert.throws(() => update.start({ by: 'other', inSeconds: 0 }), /being updated already/);
    // Held in its backup: still cancellable.
    for (let tries = 0; tries < 400 && update.last?.steps[1]?.state !== 'running'; tries++)
      await new Promise((done) => setTimeout(done, 25));
    const view = update.view({ why: null, mayStart: true, comesBack: true });
    assert.equal(view.cancellable, true);
    assert.equal(view.players, 3);
    update.cancel('boss');
    release();
    const run = await settled(update);
    assert.equal(run.state, 'cancelled');
    assert.equal(stateOf(run)['files'], 'skipped');
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), from);
    assert.equal(told.at(-1)?.data['cancelled'], true);
    assert.throws(() => update.cancel('boss'), /No update is under way/);
  });

  test('where the process cannot restart itself, the files are updated and left for a start by hand', async () => {
    const repos = repositories();
    const to = repos.publish('README.md', 'newer\n');
    const { update } = updater(repos);
    const { host: made, told } = host({ restart: false });
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 60 });
    const run = await settled(update);
    assert.equal(run.state, 'done');
    assert.equal(stateOf(run)['restart'], 'skipped');
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), to);
    const finished = told.find((one) => one.type === 'server.update-finished');
    assert.deepEqual([finished?.data['ok'], finished?.data['restarted']], [true, false]);
  });

  test('a restart called off while it is still being begun is settled once, after it has been', async () => {
    const repos = repositories();
    repos.publish('README.md', 'newer\n');
    const { update } = updater(repos);
    const { host: made, told } = host();
    let letGo: () => void = () => undefined;
    const slow = new Promise<void>((done) => (letGo = done));
    const restart = made.restart;
    made.restart = async (options) => {
      // Staff call it off on the first shard while the service still asks the others.
      update.calledOff();
      await slow;
      return restart(options);
    };
    update.attach(made);
    update.publish();
    update.start({ by: 'boss', inSeconds: 60 });
    for (let tries = 0; tries < 400 && update.last?.steps[4]?.state !== 'running'; tries++)
      await new Promise((done) => setTimeout(done, 25));
    assert.equal(update.last?.state, 'running');
    letGo();
    const run = await settled(update);
    assert.equal(run.state, 'done');
    assert.equal(stateOf(run)['restart'], 'skipped');
    assert.equal(told.filter((one) => one.type === 'server.update-finished').length, 1);
  });

  test('a process that stopped part-way says so as it starts again', () => {
    const data = mkdtempSync(join(tmpdir(), 'uojs-self-update-data-'));
    folders.push(data);
    writeFileSync(
      join(data, 'update.json'),
      JSON.stringify({
        state: 'running',
        by: 'boss',
        startedAt: new Date().toISOString(),
        finishedAt: null,
        from: 'a'.repeat(40),
        to: 'b'.repeat(40),
        newer: 1,
        steps: [
          { key: 'check', label: 'Check', state: 'done', detail: null },
          { key: 'backup', label: 'Back up', state: 'done', detail: null },
          { key: 'files', label: 'Update the files', state: 'done', detail: null },
          { key: 'install', label: 'Install packages', state: 'running', detail: null },
          { key: 'restart', label: 'Restart', state: 'waiting', detail: null },
        ],
        problem: null,
        changedFiles: [],
        inSeconds: 0,
        restartAt: null,
        logFile: 'update-x.log',
        shards: [],
      }),
    );
    const update = new SelfUpdate({ root: data, dataDir: data, running: () => 'a'.repeat(40) });
    assert.equal(update.last?.state, 'failed');
    assert.match(update.last?.problem ?? '', /stopped while it was updating, at Install packages/);
    assert.match(update.last?.problem ?? '', /The files were updated/);
    assert.ok(existsSync(join(data, 'logs')) && readdirSync(join(data, 'logs')).length === 1);
  });

  test('it is offered only for a Git copy of its own, where the setting allows it', () => {
    const ok = { hosted: false, onService: false, allowed: true, source: 'git' as const };
    assert.equal(updateRefusal(ok), null);
    assert.match(updateRefusal({ ...ok, hosted: true }) ?? '', /host updates UOJS/);
    assert.match(updateRefusal({ ...ok, onService: true }) ?? '', /Login service page/);
    assert.match(updateRefusal({ ...ok, source: 'image' }) ?? '', /Docker/);
    assert.match(updateRefusal({ ...ok, source: 'archive' }) ?? '', /zip, without Git/);
    assert.match(updateRefusal({ ...ok, source: null }) ?? '', /cannot be told/);
    assert.match(updateRefusal({ ...ok, allowed: false }) ?? '', /Allow updates from the panel/);
    assert.equal(UPDATE_REASON, 'Updating UOJS');
  });
});

// The shard's own panel: Update now is its Owner's, with their password, on a shard of its own.
// The version card offers it only to a copy got with Git, as this one is when tests run from a clone.
describe('Update now on a shard of its own', { skip: RUNNING.source !== 'git' }, () => {
  let server: UoServer;
  let uoDataDir: string;
  let repos: ReturnType<typeof repositories>;
  let to: string;
  const exits: string[] = [];
  const cookies = new Map<string, string>();

  const base = (): string => `http://127.0.0.1:${server.admin?.port ?? 0}`;
  const call = async (
    path: string,
    body?: unknown,
    account = 'boss',
  ): Promise<{ status: number; data: Record<string, unknown> }> => {
    const response = await fetch(base() + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Cookie: cookies.get(account) ?? '',
        ...(body === undefined ? {} : { Origin: base(), 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: (await response.json()) as Record<string, unknown> };
  };

  test('set up', async () => {
    repos = repositories();
    to = repos.publish('README.md', 'newer\n');
    uoDataDir = await writeClientData();
    folders.push(uoDataDir);
    const dataDir = mkdtempSync(join(tmpdir(), 'uojs-self-update-shard-'));
    folders.push(dataDir);
    server = await UoServer.create(
      {
        ...defaultConfig,
        serverName: 'Updated',
        port: 0,
        dataDir,
        logLevel: 'silent',
        uoDataDir,
        maps: TEST_MAPS,
        startCities: TEST_CITIES,
        adminPort: 0,
        apiPort: 0,
        staffAccounts: { boss: 'admin', helper: 'admin' },
      },
      {
        configPath: join(dataDir, 'uojs.config.json'),
        selfUpdate: new SelfUpdate({
          root: repos.uojs,
          dataDir,
          ourRemote: () => true,
          readDisk: async () => ({ freeMb: 50_000, totalMb: 100_000 }),
          install: async () => ({ ok: true, code: 0, out: '', err: '' }),
          running: () => git(repos.uojs, 'rev-parse', 'HEAD'),
        }),
        onExitForUpdate: () => exits.push('exit'),
      },
    );
    await server.listen();
    for (const account of ['boss', 'helper']) {
      const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      await client.login(account, 'secret');
      client.disconnect();
      const made = await fetch(`${base()}/api/login`, {
        method: 'POST',
        headers: { Origin: base(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ account, password: 'secret' }),
      });
      const cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
      lapseConfirmation(server.admin, cookie);
      cookies.set(account, cookie);
    }
    // Boss is the shard's Owner; Helper an Admin below.
    server.ctx.roles.set('boss', 'owner');
  });

  after(async () => {
    await server?.stop();
  });

  test("it is offered on the version card, to the Owner alone, with the owner's password", async () => {
    const version = await call('/api/version');
    const offer = version.data['update'] as UpdateView;
    assert.equal(offer.offered, true, offer.why ?? '');
    assert.equal(offer.mayStart, true);
    assert.equal(offer.comesBack, false);
    assert.equal(
      ((await call('/api/update', undefined, 'helper')).data as unknown as UpdateView).mayStart,
      false,
    );

    const unconfirmed = await call('/api/update/start', { inSeconds: 120 });
    assert.deepEqual([unconfirmed.status, unconfirmed.data['needsPassword']], [403, true]);
    const helper = await call(
      '/api/update/start',
      { inSeconds: 120, confirmPassword: 'secret' },
      'helper',
    );
    assert.equal(helper.status, 403);
    assert.match(String(helper.data['error']), /Only the shard's Owner/);
    const tooLong = await call('/api/update/start', { inSeconds: 7200, confirmPassword: 'secret' });
    assert.equal(tooLong.status, 400);

    const begun = await call('/api/update/start', { inSeconds: 120, confirmPassword: 'secret' });
    assert.equal(begun.status, 200, JSON.stringify(begun.data));
    let run: UpdateRun | null = null;
    for (let tries = 0; tries < 400; tries++) {
      run = ((await call('/api/update')).data as unknown as UpdateView).run;
      if (run && run.state !== 'running') break;
      await new Promise((done) => setTimeout(done, 25));
    }
    assert.equal(run?.state, 'restarting', run?.problem ?? '');
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), to);
    // Kept apart from the rotating backups, so that Backups to keep never takes it.
    assert.match(run?.steps[1]?.detail ?? '', /Backup written to .*kept-before-update-.*\.db/);
    // The countdown warns the players, with why.
    assert.equal(server.countdown.view?.reason, UPDATE_REASON);
    assert.deepEqual(exits, []);

    // Called off by staff: the update is over, and the old version runs on until started again.
    server.countdown.cancel('boss');
    const over = ((await call('/api/update')).data as unknown as UpdateView).run;
    assert.equal(over?.state, 'done');
    assert.equal(over?.steps.find((step) => step.key === 'restart')?.state, 'skipped');
    const events = (await call('/api/events/recent')).data['events'] as { type: string }[];
    assert.ok(events.some((one) => one.type === 'server.update-started'));
    assert.ok(events.some((one) => one.type === 'server.update-finished'));
  });

  test('a key updates UOJS only with the "update" scope, which only the Owner gives', async () => {
    const all = ['*', 'protected'];
    const byHelper = await call(
      '/api/keys/create',
      { name: 'Helper bot', scopes: [...all, 'update'], confirmPassword: 'secret' },
      'helper',
    );
    assert.equal(byHelper.status, 403);
    assert.match(
      String(byHelper.data['error']),
      /Only the shard's Owner may give a key the "update" scope/,
    );
    const made = async (scopes: string[]): Promise<string> => {
      const answer = await call('/api/keys/create', {
        name: scopes.join(' '),
        scopes,
        confirmPassword: 'secret',
      });
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      return String(answer.data['key']);
    };
    const v1 = async (key: string) => {
      const response = await fetch(`http://127.0.0.1:${server.api?.port ?? 0}/v1/update/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ inSeconds: 0 }),
      });
      return { status: response.status, data: (await response.json()) as Record<string, unknown> };
    };
    const [old, given] = [await made(all), await made([...all, 'update'])];
    const read = async (key: string, path: string) =>
      (await (
        await fetch(`http://127.0.0.1:${server.api?.port ?? 0}${path}`, {
          headers: { Authorization: `Bearer ${key}` },
        })
      ).json()) as Record<string, unknown>;
    // What a key may do is said as the action decides it, and GET /v1 lists the scope it needs.
    assert.equal((await read(old, '/v1/update'))['mayStart'], false);
    assert.equal((await read(given, '/v1/update'))['mayStart'], true);
    type Listed = { path: string; needs: string[]; allowed: boolean };
    const listed = async (key: string) =>
      ((await read(key, '/v1'))['endpoints'] as Listed[]).find(
        (one) => one.path === '/v1/update/start',
      );
    assert.deepEqual((await listed(old))?.needs, ['update']);
    assert.equal((await listed(old))?.allowed, false);
    assert.equal((await listed(given))?.allowed, true);
    // A key with everything, made before the scope was there, cannot.
    const everything = await v1(old);
    assert.equal(everything.status, 403);
    assert.match(String(everything.data['error']), /a key with the "update" scope/);
    const updating = await v1(given);
    assert.equal(updating.status, 200, JSON.stringify(updating.data));
    // The folder is at the newest already: done at its check, by the key.
    let run = (await call('/api/update')).data['run'] as UpdateRun | null;
    for (let tries = 0; tries < 400 && run?.state === 'running'; tries++) {
      await new Promise((done) => setTimeout(done, 25));
      run = (await call('/api/update')).data['run'] as UpdateRun | null;
    }
    assert.equal(run?.state, 'done', run?.problem ?? '');
    assert.match(run?.by ?? '', /^key:/);
  });

  test('only the Owner may turn it off or on', async () => {
    const helper = await call(
      '/api/settings/update',
      { changes: { allowPanelUpdate: false }, confirmPassword: 'secret' },
      'helper',
    );
    assert.equal(helper.status, 403);
    assert.match(String(helper.data['error']), /Only the shard's Owner may change Allow updates/);
    const boss = await call('/api/settings/update', {
      changes: { allowPanelUpdate: false },
      confirmPassword: 'secret',
    });
    assert.equal(boss.status, 200, JSON.stringify(boss.data));
    const offer = (await call('/api/update')).data as unknown as UpdateView;
    assert.equal(offer.offered, false);
    assert.match(offer.why ?? '', /turned off here/);
    const refused = await call('/api/update/start', { inSeconds: 0, confirmPassword: 'secret' });
    assert.equal(refused.status, 409);
  });
});
// The login service's page: Update now covers the whole folder, every shard backed up first.
describe('Update now on the login service', { skip: RUNNING.source !== 'git' }, () => {
  let service: LoginService;
  let alpha: UoServer;
  let repos: ReturnType<typeof repositories>;
  let to: string;
  let panel: string;
  let cookie = '';
  const exits: string[] = [];

  const call = async (
    path: string,
    options: { body?: unknown; shard?: string } = {},
  ): Promise<{ status: number; data: Record<string, unknown> }> => {
    const response = await fetch(panel + path, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers: {
        Cookie: cookie,
        ...(options.shard ? { 'X-Shard': options.shard } : {}),
        ...(options.body === undefined
          ? {}
          : { Origin: panel, 'Content-Type': 'application/json' }),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
    return { status: response.status, data: (await response.json()) as Record<string, unknown> };
  };

  test('set up', async () => {
    repos = repositories();
    to = repos.publish('README.md', 'newer\n');
    const dataDir = mkdtempSync(join(tmpdir(), 'uojs-self-update-service-'));
    folders.push(dataDir);
    service = new LoginService(
      {
        ...defaultLoginConfig,
        port: 0,
        servicePort: 0,
        panelPort: 0,
        secret: 'the-shards-secret-phrase',
        dataDir,
        logLevel: 'silent',
        backupIntervalMinutes: 0,
      },
      {
        selfUpdate: new SelfUpdate({
          root: repos.uojs,
          dataDir,
          ourRemote: () => true,
          readDisk: async () => ({ freeMb: 50_000, totalMb: 100_000 }),
          install: async () => ({ ok: true, code: 0, out: '', err: '' }),
          running: () => git(repos.uojs, 'rev-parse', 'HEAD'),
        }),
        exitForUpdate: () => exits.push('exit'),
        comesBack: true,
      },
    );
    await service.listen();
    panel = `http://127.0.0.1:${service.ports.panel}`;
    const shardData = mkdtempSync(join(tmpdir(), 'uojs-self-update-alpha-'));
    folders.push(shardData);
    alpha = await UoServer.create({
      ...defaultConfig,
      serverName: 'Alpha',
      port: 0,
      dataDir: shardData,
      logLevel: 'silent',
      loginService: `http://127.0.0.1:${service.ports.service}`,
      loginServiceSecret: 'the-shards-secret-phrase',
    });
    await alpha.listen();
    for (let tries = 0; tries < 400 && service.directory.shardList().length === 0; tries++)
      await new Promise((done) => setTimeout(done, 25));
    const code = service.directory.admins.newCode()!;
    const made = await fetch(`${panel}/api/setup`, {
      method: 'POST',
      headers: { Origin: panel, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, account: 'owner', password: 'a good password' }),
    });
    assert.equal(made.status, 200, await made.clone().text());
    cookie = (made.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    lapseConfirmation(service.admin, cookie);
  });

  after(async () => {
    await alpha?.stop();
    await service?.stop();
  });

  test('a shard on the service sends its owner to the Login service page', async () => {
    const offer = (await call('/api/update', { shard: 'Alpha' })).data as unknown as UpdateView;
    assert.equal(offer.offered, false);
    assert.match(offer.why ?? '', /update UOJS from the Login service page/);
    const refused = await call('/api/update/start', {
      shard: 'Alpha',
      body: { inSeconds: 0, confirmPassword: 'a good password' },
    });
    assert.equal(refused.status, 409, JSON.stringify(refused.data));
  });

  test('the service backs up every shard, updates the folder, and starts again as a new process', async () => {
    const version = await call('/api/service/version');
    const offer = version.data['update'] as UpdateView;
    assert.equal(offer.offered, true, offer.why ?? '');
    assert.equal(offer.comesBack, true);
    lapseConfirmation(service.admin, cookie);
    const unconfirmed = await call('/api/service/update/start', { body: { inSeconds: 0 } });
    assert.deepEqual([unconfirmed.status, unconfirmed.data['needsPassword']], [403, true]);
    const begun = await call('/api/service/update/start', {
      body: { inSeconds: 0, confirmPassword: 'a good password' },
    });
    assert.equal(begun.status, 200, JSON.stringify(begun.data));
    let run: UpdateRun | null = null;
    for (let tries = 0; tries < 400 && exits.length === 0; tries++) {
      await new Promise((done) => setTimeout(done, 25));
      run = ((await call('/api/service/update')).data as unknown as UpdateView).run;
    }
    // Read once more: the last read may have come just before the exit.
    run = ((await call('/api/service/update')).data as unknown as UpdateView).run;
    assert.deepEqual(exits, ['exit'], run?.problem ?? '');
    assert.equal(run?.state, 'restarting');
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), to);
    assert.match(
      run?.steps[1]?.detail ?? '',
      /Backed up the accounts \(kept-before-update-[^)]+\.db\) and Alpha, kept from before the update/,
    );
    assert.match(run?.steps[4]?.detail ?? '', /Alpha was started by hand, and is not restarted/);
    const events = service.directory.events.since(0).map((one) => [one.type, one.data['service']]);
    assert.ok(events.some(([type, own]) => type === 'server.update-started' && own === true));
  });
});

describe('one update of a folder at a time, and no password told', () => {
  test('a second process updating the same folder is refused; a lock left by one gone is taken over', async () => {
    const repos = repositories();
    const from = git(repos.uojs, 'rev-parse', 'HEAD');
    repos.publish('README.md', 'newer\n');
    const lock = join(repos.uojs, '.git', 'uojs-update.lock');
    // Another process, still running (this one stands in for it), holds the folder.
    writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
    const held = updater(repos);
    held.update.attach(host().host);
    held.update.publish();
    held.update.start({ by: 'boss', inSeconds: 0 });
    const refused = await settled(held.update);
    assert.equal(refused.state, 'failed');
    assert.match(
      refused.problem ?? '',
      /Another UOJS process \(process \d+\) is updating this UOJS folder/,
    );
    assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), from);
    assert.ok(existsSync(lock), "another's lock is left alone");

    // Left by a process that died: taken over, and let go once the files and packages are done.
    writeFileSync(lock, JSON.stringify({ pid: 2 ** 22 + 12345, at: new Date().toISOString() }));
    const { update } = updater(repos);
    update.attach(host().host);
    update.publish();
    update.start({ by: 'boss', inSeconds: 0 });
    const run = await settled(update);
    assert.equal(run.state, 'restarting', run.problem ?? '');
    assert.equal(existsSync(lock), false);

    // Another process taking the same stale lock away just now: this one leaves it to that one.
    const claim = `${lock}.claim`;
    writeFileSync(lock, JSON.stringify({ pid: 2 ** 22 + 12345, at: new Date().toISOString() }));
    writeFileSync(claim, '1');
    repos.publish('README.md', 'newer still\n');
    const racing = updater(repos);
    racing.update.attach(host().host);
    racing.update.publish();
    racing.update.start({ by: 'boss', inSeconds: 0 });
    const raced = await settled(racing.update);
    assert.equal(raced.state, 'failed');
    assert.match(raced.problem ?? '', /could not be locked for the update/);
    assert.ok(existsSync(lock), 'the lock is left to the process taking it away');

    // A claim left by a process that stopped part-way is cleared, and the lock taken over.
    const old = new Date(Date.now() - 5 * 60_000);
    utimesSync(claim, old, old);
    const after = updater(repos);
    after.update.attach(host().host);
    after.update.publish();
    after.update.start({ by: 'boss', inSeconds: 0 });
    const took = await settled(after.update);
    assert.equal(took.state, 'restarting', took.problem ?? '');
    assert.equal(existsSync(claim), false);
    assert.equal(existsSync(lock), false);
  });

  test('backups from before updates are kept apart from the rotation: the newest three', () => {
    const folder = mkdtempSync(join(tmpdir(), 'uojs-self-update-kept-'));
    folders.push(folder);
    const names = [1, 2, 3, 4, 5].map(
      (day) => `kept-before-update-2026-12-0${day}T10-00-00-000Z.db`,
    );
    for (const name of [
      ...names,
      'kept-before-high-seas-2026-12-01T10-00-00-000Z.db',
      'world-x.db',
    ])
      writeFileSync(join(folder, name), '');
    pruneKept(folder, UPDATE_KEPT_REASON, UPDATE_KEPT_COUNT);
    assert.deepEqual(readdirSync(folder).sort(), [
      'kept-before-high-seas-2026-12-01T10-00-00-000Z.db',
      ...names.slice(2),
      'world-x.db',
    ]);
  });

  test('the backup chosen to restore from is never pruned, and a stopped world is backed up from its file', async () => {
    const data = mkdtempSync(join(tmpdir(), 'uojs-self-update-pinned-'));
    folders.push(data);
    const folder = join(data, 'backups');
    mkdirSync(folder);
    const names = [1, 2, 3, 4].map((day) => `kept-before-update-2026-12-0${day}T10-00-00-000Z.db`);
    for (const name of names) writeFileSync(join(folder, name), '');
    writeFileSync(join(data, 'restore.json'), JSON.stringify({ backup: names[0], by: 'boss' }));
    pruneKept(folder, UPDATE_KEPT_REASON, UPDATE_KEPT_COUNT);
    assert.deepEqual(readdirSync(folder).sort(), names, 'the oldest is kept for the restore');

    const world = join(data, 'world.db');
    const db = new DatabaseSync(world);
    db.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('kept')");
    db.close();
    // One still to be copied to a second folder is held too, and the new one is listed for it.
    const waitingFile = join(data, 'backup-copies-waiting.json');
    writeFileSync(waitingFile, JSON.stringify([join(folder, names[1]!)]));
    const made = await backupWorldFile(data, { copies: true });
    assert.deepEqual(JSON.parse(readFileSync(waitingFile, 'utf8')), [
      join(folder, names[1]!),
      made,
    ]);
    const copy = new DatabaseSync(made, { readOnly: true });
    assert.deepEqual({ ...copy.prepare('SELECT v FROM t').get() }, { v: 'kept' });
    copy.close();
    // Four and the new one: the oldest stays for the restore, the next for its copy.
    assert.equal(existsSync(join(folder, names[0]!)), true);
    assert.equal(existsSync(join(folder, names[1]!)), true);
  });

  test('a password in a remote address is never told', () => {
    assert.equal(
      withoutCredentials('fatal: unable to access https://name:token@github.com/UOJS/UOJS-Server/'),
      'fatal: unable to access https://github.com/UOJS/UOJS-Server/',
    );
    assert.equal(
      withoutCredentials('git@github.com:UOJS/UOJS-Server.git'),
      'git@github.com:UOJS/UOJS-Server.git',
    );
  });
});

describe(
  'the login service: every shard backed up, and the restart called off on any',
  { skip: RUNNING.source !== 'git' },
  () => {
    let service: LoginService;
    let alpha: UoServer;
    let repos: ReturnType<typeof repositories>;
    let from: string;
    let to: string;
    const exits: string[] = [];
    const managed = {
      held: false,
      released: 0,
      started: [] as string[],
      starts: [] as string[],
      ghost: false,
    };

    test('set up', async () => {
      repos = repositories();
      from = git(repos.uojs, 'rev-parse', 'HEAD');
      to = repos.publish('README.md', 'newer\n');
      const dataDir = mkdtempSync(join(tmpdir(), 'uojs-self-update-held-'));
      folders.push(dataDir);
      service = new LoginService(
        {
          ...defaultLoginConfig,
          port: 0,
          servicePort: 0,
          panelPort: 0,
          secret: 'the-shards-secret-phrase',
          dataDir,
          logLevel: 'silent',
          backupIntervalMinutes: 0,
        },
        {
          selfUpdate: new SelfUpdate({
            root: repos.uojs,
            dataDir,
            ourRemote: () => true,
            readDisk: async () => ({ freeMb: 50_000, totalMb: 100_000 }),
            install: async () => ({ ok: true, code: 0, out: '', err: '' }),
            running: () => from,
          }),
          exitForUpdate: () => exits.push('exit'),
          comesBack: true,
        },
      );
      await service.listen();
      const shardData = mkdtempSync(join(tmpdir(), 'uojs-self-update-held-alpha-'));
      folders.push(shardData);
      alpha = await UoServer.create(
        {
          ...defaultConfig,
          serverName: 'Alpha',
          port: 0,
          dataDir: shardData,
          logLevel: 'silent',
          loginService: `http://127.0.0.1:${service.ports.service}`,
          loginServiceSecret: 'the-shards-secret-phrase',
        },
        { onRestart: () => exits.push('alpha restarted') },
      );
      await alpha.listen();
      for (let tries = 0; tries < 400 && service.directory.shardList().length === 0; tries++)
        await new Promise((done) => setTimeout(done, 25));
      // Alpha stands for a shard the service runs; Ghost for one it runs that has not joined it.
      const shard = (name: string) => ({ name, folder: name.toLowerCase(), state: 'running' });
      Reflect.set(service, 'shards', {
        list: () => [shard('Alpha'), ...(managed.ghost ? [shard('Ghost')] : [])],
        get: (folder: string) => (folder === 'alpha' ? shard('Alpha') : undefined),
        holdRestarts: () => (managed.held = true),
        releaseRestarts: () => {
          managed.held = false;
          managed.released++;
        },
        start: (folder: string) => managed.started.push(folder),
        holdStarts: () => managed.starts.push('hold'),
        releaseStarts: () => managed.starts.push('release'),
      });
      Reflect.set(service, 'updateJoinWaitMs', 300);
    });

    after(async () => {
      await alpha?.stop();
      await service?.stop();
    });

    const settledHere = async (): Promise<UpdateRun> => {
      for (let tries = 0; tries < 400; tries++) {
        const run = service.updateView().run;
        if (run && run.state !== 'running') return run;
        await new Promise((done) => setTimeout(done, 25));
      }
      throw new Error('the update did not settle');
    };

    test('a shard it runs that has not joined it cannot be backed up, so nothing changes', async () => {
      managed.ghost = true;
      // Now, so that no countdown is asked of it: the backup is what finds it away.
      service.startUpdate('owner', 0);
      const run = await settledHere();
      managed.ghost = false;
      assert.equal(run.state, 'failed');
      assert.match(
        run.problem ?? '',
        /Ghost is stopping, or running but not joined to the login service/,
      );
      assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), from);
    });

    test("calling the update's countdown off on a shard calls the update's restart off, and the service runs on", async () => {
      service.startUpdate('owner', 60);
      const run = await settledHere();
      assert.equal(run.state, 'restarting', run.problem ?? '');
      assert.equal(git(repos.uojs, 'rev-parse', 'HEAD'), to);
      assert.equal(managed.held, true);
      assert.equal(alpha.countdown.view?.reason, UPDATE_REASON);
      alpha.countdown.cancel('boss');
      let over = service.updateView().run;
      for (let tries = 0; tries < 400 && over?.state === 'restarting'; tries++) {
        await new Promise((done) => setTimeout(done, 25));
        over = service.updateView().run;
      }
      assert.equal(over?.state, 'done');
      assert.match(over?.steps.at(-1)?.detail ?? '', /The restart was cancelled/);
      assert.equal(managed.held, false);
      assert.equal(managed.released, 1);
      // Nothing went down: not the service, not the shard.
      await new Promise((done) => setTimeout(done, 1500));
      assert.deepEqual(exits, []);
      const finished = service.directory.events
        .since(0)
        .filter((one) => one.type === 'server.update-finished')
        .at(-1);
      assert.deepEqual(
        [finished?.data['ok'], finished?.data['restarted'], finished?.data['changed']],
        [true, false, true],
      );
    });
  },
);
