import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createLogger, type Logger } from '../src/log.ts';
import {
  DiskWatch,
  SaveTrouble,
  dataParts,
  isDiskFull,
  type DiskReading,
  type SaveFailing,
} from '../src/storage/disk-space.ts';
import {
  BackupCopies,
  backupCopyDirProblem,
  backupCopyId,
  shardFolderName,
  type CopyOutcome,
} from '../src/storage/backup-copies.ts';
import { defaultConfig, validateConfig } from '../src/config.ts';
import { ConfigStore, HOST_SETTINGS, SettingsError } from '../src/admin/settings.ts';
import { UoServer } from '../src/server.ts';

const folders: string[] = [];
const folder = async (name: string): Promise<string> => {
  const made = await mkdtemp(join(tmpdir(), `uojs-${name}-`));
  folders.push(made);
  return made;
};
after(async () => {
  for (const one of folders) await rm(one, { recursive: true, force: true });
});

/** A logger that keeps what it is told, by level. */
function keptLog(): Logger & { said: { level: string; message: string }[] } {
  const said: { level: string; message: string }[] = [];
  const quiet = createLogger('silent');
  const keep =
    (level: string) =>
    (message: string): void =>
      void said.push({ level, message });
  return {
    ...quiet,
    debug: keep('debug'),
    info: keep('info'),
    warn: keep('warn'),
    error: keep('error'),
    said,
  };
}

const MB = 1024 * 1024;

describe('the free space of the data folder’s drive', () => {
  /** A watch on a drive whose free space the test sets, with a clock it moves. */
  const watch = (options: { free: number; limit: number; backupMb?: number | null }) => {
    let free = options.free;
    let limit = options.limit;
    let now = Date.parse('2026-12-14T12:00:00Z');
    let reads = 0;
    const lows: unknown[] = [];
    const log = keptLog();
    const disk = new DiskWatch({
      dir: tmpdir(),
      limitMb: () => limit,
      newestBackupBytes: () =>
        options.backupMb === undefined || options.backupMb === null ? null : options.backupMb * MB,
      low: (state) => lows.push(state),
      log,
      read: async (): Promise<DiskReading> => {
        reads++;
        return { freeMb: free, totalMb: 100_000 };
      },
      now: () => now,
    });
    return {
      disk,
      lows,
      log,
      reads: () => reads,
      setFree: (mb: number) => (free = mb),
      setLimit: (mb: number) => (limit = mb),
      pass: (ms: number) => (now += ms),
    };
  };

  test('is warned of once as it falls below the limit, and said again once it is back above', async () => {
    const w = watch({ free: 5000, limit: 2048 });
    assert.equal((await w.disk.check())?.low, false);
    w.setFree(1000);
    const low = await w.disk.check(true);
    assert.deepEqual([low?.low, low?.why, low?.freeMb, low?.limitMb], [true, 'limit', 1000, 2048]);
    assert.equal(w.lows.length, 1);
    assert.match(w.log.said.find((one) => one.level === 'warn')?.message ?? '', /1000 MB free/);
    // Still low: not told again.
    w.setFree(900);
    await w.disk.check(true);
    assert.equal(w.lows.length, 1);
    w.setFree(3000);
    assert.equal((await w.disk.check(true))?.low, false);
    assert.ok(w.log.said.some((one) => one.level === 'info' && /has room again/.test(one.message)));
    // Low again: told again.
    w.setFree(100);
    await w.disk.check(true);
    assert.equal(w.lows.length, 2);
  });

  test('is warned of below three times the newest backup, too', async () => {
    const w = watch({ free: 5000, limit: 2048, backupMb: 2000 });
    const state = await w.disk.check();
    assert.deepEqual([state?.low, state?.why, state?.backupMb], [true, 'backups', 2000]);
    w.setFree(7000);
    assert.equal((await w.disk.check(true))?.low, false);
  });

  test('is never warned of with the limit at 0', async () => {
    const w = watch({ free: 1, limit: 0, backupMb: 500 });
    const state = await w.disk.check();
    assert.deepEqual([state?.low, state?.why], [false, null]);
    assert.equal(w.lows.length, 0);
  });

  test('takes a new limit at the next reading', async () => {
    const w = watch({ free: 3000, limit: 2048 });
    assert.equal((await w.disk.check())?.low, false);
    w.setLimit(4096);
    assert.equal((await w.disk.check(true))?.low, true);
  });

  test('is read at most once a minute when asked, and again after', async () => {
    const w = watch({ free: 3000, limit: 2048 });
    const last = () => w.disk.last;
    // Nothing read yet: none to give, and a reading begun behind it.
    assert.equal(last(), null);
    await w.disk.check();
    assert.equal(w.reads(), 1);
    await w.disk.check();
    assert.ok(last());
    assert.equal(w.reads(), 1);
    w.pass(61_000);
    // `last` gives what it has and reads again behind it.
    assert.equal(last()?.freeMb, 3000);
    await w.disk.check();
    assert.equal(w.reads(), 2);
  });

  test('a drive that cannot be read leaves nothing to warn of', async () => {
    const log = keptLog();
    const disk = new DiskWatch({
      dir: tmpdir(),
      limitMb: () => 2048,
      low: () => assert.fail('nothing is low'),
      log,
      read: () => Promise.reject(new Error('not on this system')),
    });
    assert.equal(await disk.check(), null);
  });

  test('is read for real from the drive the folder is on, a folder not made yet included', async () => {
    const dir = await folder('disk-real');
    const disk = new DiskWatch({
      dir: join(dir, 'not', 'made'),
      limitMb: () => 0,
      low: () => undefined,
      log: keptLog(),
    });
    const state = await disk.check();
    assert.ok(state && state.totalMb > 0 && state.freeMb >= 0 && state.freeMb <= state.totalMb);
  });

  test('says what in the data folder takes the room, the largest first', async () => {
    const dir = await folder('disk-parts');
    mkdirSync(join(dir, 'backups', 'deeper'), { recursive: true });
    writeFileSync(join(dir, 'backups', 'a.db'), Buffer.alloc(2 * MB));
    writeFileSync(join(dir, 'backups', 'deeper', 'b.db'), Buffer.alloc(MB));
    writeFileSync(join(dir, 'world.db'), Buffer.alloc(MB / 2));
    writeFileSync(join(dir, 'world.db-wal'), Buffer.alloc(MB / 10));
    writeFileSync(join(dir, 'empty.txt'), '');
    // A link back up to the folder, and one to the world, are neither followed nor counted.
    symlinkSync(dir, join(dir, 'backups', 'loop'), 'junction');
    const outside = await folder('disk-parts-outside');
    writeFileSync(join(outside, 'big.db'), Buffer.alloc(4 * MB));
    symlinkSync(outside, join(dir, 'elsewhere'), 'junction');
    assert.deepEqual(await dataParts(dir), [
      { name: 'backups', mb: 3 },
      { name: 'world.db', mb: 0.5 },
      { name: 'world.db-wal', mb: 0.1 },
    ]);
    assert.deepEqual(await dataParts(join(dir, 'missing')), []);
  });

  test('a full disk is told from other trouble', () => {
    assert.equal(isDiskFull(Object.assign(new Error('x'), { code: 'ENOSPC' })), true);
    assert.equal(isDiskFull(new Error('ENOSPC: no space left on device, write')), true);
    assert.equal(isDiskFull(new Error('database or disk is full')), true);
    assert.equal(isDiskFull(new Error('There is not enough space on the disk.')), true);
    assert.equal(isDiskFull(new Error('database is locked')), false);
  });
});

describe('a save that fails', () => {
  test('is said once in words, then at most once a minute, and once more when saving works again', () => {
    const log = keptLog();
    const told: Record<string, unknown>[] = [];
    let now = Date.parse('2026-12-14T12:00:00Z');
    const trouble = new SaveTrouble(
      log,
      (data) => told.push(data),
      () => now,
    );
    trouble.failed(new Error('database or disk is full'));
    assert.equal(trouble.failing?.diskFull, true);
    assert.match(trouble.failing?.message ?? '', /^The disk is full: the world was not saved/);
    assert.equal(told.length, 1);
    assert.equal(told[0]?.['diskFull'], true);
    const errors = () => log.said.filter((one) => one.level === 'error').length;
    assert.equal(errors(), 1);
    now += 1000;
    trouble.failed(new Error('database or disk is full'));
    assert.equal(errors(), 1);
    now += 60_000;
    trouble.failed(new Error('database or disk is full'));
    assert.equal(errors(), 2);
    assert.match(log.said.at(-1)?.message ?? '', /failed 3 times/);
    assert.equal(told.length, 1);
    trouble.saved();
    assert.equal(trouble.failing, null);
    assert.ok(log.said.some((one) => /saving works again/.test(one.message)));
    trouble.failed(new Error('database is locked'));
    assert.equal((trouble.failing as SaveFailing | null)?.diskFull, false);
    assert.equal(told.length, 2);
  });
});

describe('copies of the backups in a second folder', () => {
  const made = async () => {
    const data = await folder('copies-data');
    const second = await folder('copies-second');
    const backups = join(data, 'backups');
    mkdirSync(backups, { recursive: true });
    let n = 0;
    const backup = (prefix = 'world'): string => {
      n++;
      const name = `${prefix}-2026-12-14T12-00-${String(n).padStart(2, '0')}-000Z-${'a'.repeat(8)}.db`;
      writeFileSync(join(backups, name), `backup ${n}`);
      return join(backups, name);
    };
    return { data, second, backups, backup };
  };

  test('are made in a folder named for the shard, keeping as many as the backups folder', async () => {
    const { second, backup } = await made();
    const failed: CopyOutcome[] = [];
    let dir: string | null = second;
    const copies = new BackupCopies({
      dir: () => dir,
      name: () => 'My Shard!',
      id: () => '0a1b2c3d',
      keep: () => 2,
      log: keptLog(),
      failed: (outcome) => failed.push(outcome),
    });
    const shard = join(second, 'My-Shard-0a1b2c3d');
    assert.equal(copies.folder(), shard);
    // Something else in the folder, and a kept backup, are never taken away.
    mkdirSync(shard, { recursive: true });
    writeFileSync(join(shard, 'notes.txt'), 'mine');
    const kept = backup('kept-before-age-of-shadows');
    await copies.copy(kept);
    const files = [backup(), backup(), backup()];
    for (const file of files) void copies.copy(file);
    await copies.settled();
    const there = readdirSync(shard).sort();
    assert.deepEqual(there, [
      'kept-before-age-of-shadows-2026-12-14T12-00-01-000Z-aaaaaaaa.db',
      'notes.txt',
      'world-2026-12-14T12-00-03-000Z-aaaaaaaa.db',
      'world-2026-12-14T12-00-04-000Z-aaaaaaaa.db',
    ]);
    assert.deepEqual(
      [copies.last?.ok, copies.last?.file],
      [true, 'world-2026-12-14T12-00-04-000Z-aaaaaaaa.db'],
    );
    assert.equal((await copies.list()).length, 3);
    assert.equal(failed.length, 0);
    // None set: nothing is copied.
    dir = '';
    assert.equal(copies.folder(), null);
    await copies.copy(backup());
    assert.equal(readdirSync(shard).length, 4);
  });

  test('that fail leave the backup as it was, and are said and told', async () => {
    const { second, backup } = await made();
    // A file where the shard's folder would go: the folder cannot be made.
    writeFileSync(join(second, 'Taken-id'), 'a file');
    const failed: CopyOutcome[] = [];
    const log = keptLog();
    const copies = new BackupCopies({
      dir: () => second,
      name: () => 'Taken',
      id: () => 'id',
      keep: () => 5,
      log,
      failed: (outcome) => failed.push(outcome),
    });
    const file = backup();
    await copies.copy(file);
    assert.equal(existsSync(file), true);
    assert.equal(copies.last?.ok, false);
    assert.equal(failed.length, 1);
    assert.match(
      log.said.find((one) => one.level === 'error')?.message ?? '',
      /could not be copied/,
    );
  });

  test('that fail for a full disk say so, and leave no partial copy', async () => {
    const { second, backup } = await made();
    const copies = new BackupCopies({
      dir: () => second,
      name: () => 'Full',
      id: () => 'id',
      keep: () => 5,
      log: keptLog(),
      failed: () => undefined,
      copy: async (_from, to) => {
        writeFileSync(to, 'half');
        throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
      },
    });
    await copies.copy(backup());
    assert.match(copies.last?.problem ?? '', /is full/);
    assert.deepEqual(readdirSync(join(second, 'Full-id')), []);
  });

  test('hold their backups till copied, and a stop waits for them only a while', async () => {
    const { second, backup } = await made();
    let release = (): void => undefined;
    const copies = new BackupCopies({
      dir: () => second,
      name: () => 'Slow',
      id: () => 'id',
      keep: () => 1,
      log: keptLog(),
      failed: () => undefined,
      copy: (from, to) =>
        new Promise((done) => {
          release = () => {
            writeFileSync(to, readFileSync(from));
            done();
          };
        }),
    });
    const first = backup();
    const queued = backup();
    void copies.copy(first);
    void copies.copy(queued);
    assert.equal(copies.holds(first), true);
    assert.equal(copies.holds(queued), true);
    assert.equal(await copies.settled(30), false);
    release();
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(copies.holds(first), false);
    release();
    assert.equal(await copies.settled(1000), true);
    assert.equal(copies.holds(queued), false);
  });

  test('from before updates wait only the newest few too; other kept backups each wait', async () => {
    const { second, backup } = await made();
    const copies = new BackupCopies({
      dir: () => second,
      name: () => 'Down',
      id: () => 'id',
      keep: () => 10,
      log: keptLog(),
      failed: () => undefined,
      copy: async () => {
        throw new Error('the drive is gone');
      },
    });
    const updates = [1, 2, 3, 4, 5].map(() => backup('kept-before-update'));
    const eras = [1, 2, 3, 4].map(() => backup('kept-before-high-seas'));
    for (const file of [...updates, ...eras]) await copies.copy(file);
    assert.deepEqual(
      copies.waiting(),
      [...updates.slice(2), ...eras].map((file) => basename(file)),
    );
    assert.equal(copies.letGo, 2);
  });

  test('that fail wait, through a restart, are tried again, and only the newest few', async () => {
    const { data, second, backup } = await made();
    const pendingFile = join(data, 'waiting.json');
    let broken = true;
    const log = keptLog();
    const make = (): BackupCopies =>
      new BackupCopies({
        dir: () => second,
        name: () => 'Down',
        id: () => 'id',
        keep: () => 10,
        log,
        failed: () => undefined,
        pendingFile,
        copy: async (from, to) => {
          if (broken) throw new Error('the drive is gone');
          writeFileSync(to, readFileSync(from));
        },
      });
    const copies = make();
    const files = [backup(), backup(), backup(), backup(), backup()];
    for (const file of files) await copies.copy(file);
    // The oldest two are let go; the newest three wait, held, and written down.
    assert.deepEqual(
      copies.waiting(),
      files.slice(2).map((file) => basename(file)),
    );
    assert.equal(copies.letGo, 2);
    assert.equal(copies.holds(files[0]!), false);
    assert.equal(copies.holds(files[4]!), true);
    assert.match(log.said.find((one) => one.level === 'warn')?.message ?? '', /no longer held/);
    // A restart remembers them, and copies them once the folder works again.
    const again = make();
    assert.equal(again.holds(files[2]!), true);
    broken = false;
    await again.resume();
    assert.deepEqual(again.waiting(), []);
    assert.equal(again.holds(files[2]!), false);
    assert.equal(again.letGo, 0);
    assert.deepEqual(
      readdirSync(join(second, 'Down-id')).sort(),
      files.slice(2).map((file) => basename(file)),
    );
    assert.deepEqual(JSON.parse(readFileSync(pendingFile, 'utf8')), []);
    assert.equal(existsSync(`${pendingFile}.next`), false);
    // A list that cannot be read is not taken for none: every backup there is held, and said.
    writeFileSync(pendingFile, '["half wri');
    const unsure = keptLog();
    const safe = new BackupCopies({
      dir: () => second,
      name: () => 'Down',
      id: () => 'id',
      keep: () => 10,
      log: unsure,
      failed: () => undefined,
      pendingFile,
      backupsDir: join(data, 'backups'),
      copy: async () => {
        throw new Error('the drive is gone');
      },
    });
    assert.ok(files.every((file) => safe.holds(file)));
    assert.match(
      unsure.said.find((one) => one.level === 'warn')?.message ?? '',
      /could not be read/,
    );
  });

  test('one backup that cannot be copied holds up no other; a folder that takes nothing ends the try', async () => {
    const { second, backup } = await made();
    const tried: string[] = [];
    let folderGone = false;
    const copies = new BackupCopies({
      dir: () => (folderGone ? join(second, 'file-not-folder') : second),
      name: () => 'Stuck',
      id: () => 'id',
      keep: () => 10,
      log: keptLog(),
      failed: () => undefined,
      copy: async (from, to) => {
        tried.push(basename(from));
        if (from === files[0]) throw new Error('too big for the folder');
        writeFileSync(to, readFileSync(from));
      },
    });
    const files = [backup(), backup(), backup()];
    for (const file of files) await copies.copy(file);
    // The first fails each time, and waits; the newer ones are copied all the same.
    assert.deepEqual(copies.waiting(), [basename(files[0]!)]);
    assert.deepEqual(readdirSync(join(second, 'Stuck-id')).sort(), [
      basename(files[1]!),
      basename(files[2]!),
    ]);
    // A folder that cannot be made: tried once, and the rest left for the next try.
    writeFileSync(join(second, 'file-not-folder'), 'in the way');
    folderGone = true;
    tried.length = 0;
    await copies.copy(backup());
    await copies.copy(backup());
    assert.deepEqual(tried, []);
    assert.equal(copies.waiting().length, 3);
  });

  test('a stopping server ends the copy under way, leaving no partial file and the backup waiting', async () => {
    const { data, second, backup } = await made();
    const pendingFile = join(data, 'waiting.json');
    let started = (): void => undefined;
    const going = new Promise<void>((done) => (started = done));
    const copies = new BackupCopies({
      dir: () => second,
      name: () => 'Stop',
      id: () => 'id',
      keep: () => 10,
      log: keptLog(),
      failed: () => assert.fail('a stop is not a failure'),
      pendingFile,
      copy: (_from, to, signal) =>
        new Promise((_done, fail) => {
          writeFileSync(to, 'half');
          signal.addEventListener('abort', () => fail(new Error('aborted')));
          started();
        }),
    });
    const file = backup();
    void copies.copy(file);
    await going;
    await copies.stop();
    assert.deepEqual(readdirSync(join(second, 'Stop-id')), []);
    assert.deepEqual(JSON.parse(readFileSync(pendingFile, 'utf8')), [file]);
    // Stopped: nothing more is copied, nor written down.
    await copies.copy(backup());
    assert.deepEqual(JSON.parse(readFileSync(pendingFile, 'utf8')), [file]);
  });

  test('let go the oldest waiting, never the one being copied, and skip no other', async () => {
    const { second, backup } = await made();
    const gates: (() => void)[] = [];
    const copies = new BackupCopies({
      dir: () => second,
      name: () => 'Busy',
      id: () => 'id',
      keep: () => 10,
      log: keptLog(),
      failed: () => undefined,
      copy: (from, to) =>
        new Promise((done) => {
          gates.push(() => {
            writeFileSync(to, readFileSync(from));
            done();
          });
        }),
    });
    const files = [backup(), backup(), backup(), backup(), backup()];
    const all = [copies.copy(files[0]!)];
    await new Promise((done) => setTimeout(done, 20));
    // The first is being copied as four more arrive: the oldest waiting after it is let go.
    for (const file of files.slice(1)) all.push(copies.copy(file));
    assert.equal(copies.letGo, 1);
    assert.equal(copies.holds(files[0]!), true);
    assert.equal(copies.holds(files[1]!), false);
    while (copies.waiting().length > 0) {
      gates.shift()?.();
      await new Promise((done) => setTimeout(done, 10));
    }
    await Promise.all(all);
    assert.deepEqual(
      readdirSync(join(second, 'Busy-id')).sort(),
      [files[0]!, ...files.slice(2)].map((file) => basename(file)),
    );
  });

  test('go in a folder of letters, digits and hyphens, with the shard’s own id', async () => {
    assert.equal(shardFolderName('  Test Shard: 2 ', 'ab12cd34'), 'Test-Shard-2-ab12cd34');
    assert.equal(shardFolderName('???', 'ab12cd34'), 'shard-ab12cd34');
    const data = await folder('copy-id');
    const id = backupCopyId(data);
    assert.match(id, /^[a-f0-9]{8}$/);
    assert.equal(backupCopyId(data), id);
    assert.notEqual(backupCopyId(await folder('copy-id-other')), id);
  });

  test('are not let into the data folder', () => {
    const data = join(tmpdir(), 'shard-data');
    assert.equal(backupCopyDirProblem('', data), undefined);
    assert.equal(backupCopyDirProblem(null, data), undefined);
    assert.equal(backupCopyDirProblem(join(tmpdir(), 'elsewhere'), data), undefined);
    assert.match(backupCopyDirProblem(data, data) ?? '', /cannot be in the data folder/);
    assert.match(backupCopyDirProblem(join(data, 'copies'), data) ?? '', /cannot be in/);
    assert.equal(backupCopyDirProblem(`${data}-copies`, data), undefined);
    // A name that only starts with two dots is still inside.
    assert.match(backupCopyDirProblem(join(data, '..copies'), data) ?? '', /cannot be in/);
    assert.throws(
      () => validateConfig({ ...defaultConfig, dataDir: data, backupCopyDir: join(data, 'x') }),
      /cannot be in the data folder/,
    );
    assert.throws(
      () => validateConfig({ ...defaultConfig, diskSpaceWarnMb: -1 }),
      /diskSpaceWarnMb/,
    );
  });

  test('are not let into the data folder through a link', () => {
    const top = mkdtempSync(join(tmpdir(), 'uojs-copy-link-'));
    const data = join(top, 'data');
    mkdirSync(join(data, 'inner'), { recursive: true });
    const link = join(top, 'looks-outside');
    // A junction needs no rights on Windows; elsewhere it is an ordinary link.
    symlinkSync(join(data, 'inner'), link, 'junction');
    try {
      assert.match(backupCopyDirProblem(link, data) ?? '', /cannot be in the data folder/);
      // A folder not made yet under that link is judged by where it will be.
      assert.match(backupCopyDirProblem(join(link, 'copies'), data) ?? '', /cannot be in/);
      assert.equal(backupCopyDirProblem(join(top, 'copies'), data), undefined);
    } finally {
      rmSync(top, { recursive: true, force: true });
    }
  });

  test('are set on the panel, but by the host on a hosted shard', () => {
    const data = join(tmpdir(), 'shard-settings-data');
    const store = new ConfigStore({ ...defaultConfig, dataDir: data }, undefined);
    assert.throws(
      () => store.update({ backupCopyDir: join(data, 'inside') }),
      (error: unknown) => error instanceof SettingsError && /data folder/.test(error.message),
    );
    const done = store.update({ backupCopyDir: join(tmpdir(), 'copies'), diskSpaceWarnMb: 512 });
    assert.equal(done.now.length, 2);
    assert.equal(store.live.diskSpaceWarnMb, 512);
    assert.ok(HOST_SETTINGS.has('backupCopyDir') && HOST_SETTINGS.has('diskSpaceWarnMb'));
    // Sending every backup elsewhere asks for the password and the right to make backups.
    assert.deepEqual(store.actionsOf({ backupCopyDir: 'x' }), ['/api/backup']);
    assert.equal(store.touchesSensitive({ backupCopyDir: 'x' }), true);
    assert.deepEqual(store.actionsOf({ diskSpaceWarnMb: 1 }), []);
    const hosted = new ConfigStore({ ...defaultConfig, dataDir: data, hosted: true }, undefined);
    assert.throws(() => hosted.update({ backupCopyDir: join(tmpdir(), 'x') }), /host decides/);
  });
});

describe('a shard’s disk and backup copies, as the panel sees them', () => {
  test('a backup made is copied, and the drive and the data folder are read', async () => {
    const dataDir = await folder('disk-shard');
    const second = await folder('disk-shard-copies');
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      serverName: 'Copy Test',
      backupCopyDir: second,
      backupIntervalMinutes: 0,
    });
    try {
      const { reads, actions } = server.actions;
      const made = await actions['/api/backup']!.run({}, 'admin');
      assert.match(typeof made === 'string' ? made : made.message, /A copy of it is being made/);
      await server.backupCopies.settled();
      const shardFolder = join(second, `Copy-Test-${backupCopyId(dataDir)}`);
      const copied = readdirSync(shardFolder);
      assert.equal(copied.length, 1);
      assert.match(copied[0] ?? '', /^world-.*\.db$/);
      const backups = (await reads['/api/backups']!('admin', new URLSearchParams())) as {
        copies: { on: boolean; folder: string; last: CopyOutcome; files: string[] };
      };
      assert.deepEqual(
        [backups.copies.on, backups.copies.folder, backups.copies.last.ok, backups.copies.files],
        [true, shardFolder, true, copied],
      );
      const storage = (await reads['/api/storage']!('admin', new URLSearchParams())) as {
        disk: { freeMb: number; path: string; parts: { name: string }[] };
        backups: { count: number };
      };
      assert.ok(storage.disk.freeMb >= 0);
      assert.equal(storage.disk.path, dataDir);
      assert.ok(storage.disk.parts.some((part) => part.name === 'backups'));
      assert.ok(storage.disk.parts.some((part) => part.name === 'world.db'));
      assert.equal(storage.backups.count, 1);
      const status = (await reads['/api/status']!('admin', new URLSearchParams())) as {
        disk: { path: unknown; parts: unknown } | null;
        save: { failing: unknown };
      };
      // The status says no more than how the drive stands: anyone signed in reads it.
      assert.deepEqual(
        [status.disk?.path, status.disk?.parts, status.save.failing],
        [null, null, null],
      );
      // A backup waiting for its copy is not pruned from the backups folder, however few are kept.
      const original = server.store.holds;
      server.store.holds = () => true;
      try {
        await server.store.backup(join(dataDir, 'backups'), 1);
        await server.store.backup(join(dataDir, 'backups'), 1);
      } finally {
        server.store.holds = original;
      }
      await server.backupCopies.settled();
      assert.equal(
        readdirSync(join(dataDir, 'backups')).filter((n) => /^world-/.test(n)).length,
        3,
      );
    } finally {
      await server.stop();
    }
  });
});
