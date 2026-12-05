import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { LOCK_FILE, WorldInUseError, lockWorld } from '../src/storage/world-lock.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/** One server to a world: a second one on the same world.db would save over the first's. */

const SERVER_DIR = fileURLToPath(new URL('../', import.meta.url));

/** Tries to take the world in `dir` from another process, as a second server would. */
const fromAnotherProcess = (dir: string): string => {
  const tried = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { lockWorld } from './src/storage/world-lock.ts';
       try { lockWorld(${JSON.stringify(dir)})(); console.log('took it'); }
       catch (error) { console.log(error.constructor.name + ': ' + error.message); }`,
    ],
    { cwd: SERVER_DIR, encoding: 'utf8' },
  );
  return `${tried.stdout}${tried.stderr}`.trim();
};

/** A process number that was used and is no longer running. */
const goneProcess = (): number => {
  const done = spawnSync(process.execPath, ['-e', '0']);
  assert.ok(done.pid);
  return done.pid;
};

describe('the world lock', () => {
  test('is taken and given back, and taken again by the same process', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-lock-'));
    try {
      const release = lockWorld(dir);
      const held = JSON.parse(readFileSync(join(dir, LOCK_FILE), 'utf8')) as { pid: number };
      assert.equal(held.pid, process.pid);
      // A restart in place takes it again.
      const again = lockWorld(dir);
      release();
      again();
      assert.equal(existsSync(join(dir, LOCK_FILE)), false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('refuses while another running server has it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-lock-'));
    try {
      // The process that started this one is running, and is not this one.
      const other = { pid: process.ppid, host: hostname(), since: '2026-12-04T20:00:00.000Z' };
      writeFileSync(join(dir, LOCK_FILE), JSON.stringify(other));
      assert.throws(() => lockWorld(dir), WorldInUseError);
      // It is left as it was: the other server still has it.
      assert.equal(JSON.parse(readFileSync(join(dir, LOCK_FILE), 'utf8')).pid, process.ppid);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('is taken over from a server that is gone, or a lock that cannot be read', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-lock-'));
    try {
      const gone = { pid: goneProcess(), host: hostname(), since: '2026-12-04T20:00:00.000Z' };
      writeFileSync(join(dir, LOCK_FILE), JSON.stringify(gone));
      lockWorld(dir)();
      writeFileSync(join(dir, LOCK_FILE), '{"pid":');
      lockWorld(dir)();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('giving it back leaves alone a lock that is no longer ours', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-lock-'));
    try {
      const release = lockWorld(dir);
      const other = { pid: process.ppid, host: hostname(), since: '2026-12-04T20:00:00.000Z' };
      writeFileSync(join(dir, LOCK_FILE), JSON.stringify(other));
      release();
      assert.equal(existsSync(join(dir, LOCK_FILE)), true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('a running server holds its world: a second process is refused until it stops', async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-lock-server-'));
    try {
      const server = await UoServer.create({
        ...defaultConfig,
        port: 0,
        dataDir,
        logLevel: 'silent',
        uoDataDir,
        maps: TEST_MAPS,
        startCities: TEST_CITIES,
      });
      try {
        assert.match(fromAnotherProcess(dataDir), /^WorldInUseError: The world in .* is in use/);
      } finally {
        await server.stop();
      }
      assert.equal(existsSync(join(dataDir, LOCK_FILE)), false);
      assert.equal(fromAnotherProcess(dataDir), 'took it');
    } finally {
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
