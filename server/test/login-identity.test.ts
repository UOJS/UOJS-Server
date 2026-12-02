import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig } from '../src/login/config.ts';
import { LoginDirectory } from '../src/login/directory.ts';
import { LoginDatabase } from '../src/login/login-db.ts';

test('legacy accounts retain their credentials and verified grants survive a service restart', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'uojs-login-identity-'));
  const file = join(folder, 'accounts.db');
  let db = LoginDatabase.open(file);
  try {
    const legacy = {
      username: 'Owner',
      salt: 'salt',
      hash: 'hash',
      banned: false,
      created: '2024-01-01',
    };
    db.saveAccount(legacy);
    db.saveAdmins([{ account: 'Owner', role: 'admin' }]);
    const old = new DatabaseSync(file);
    try {
      old.prepare('DELETE FROM meta WHERE key = ?').run('kept:knownShards');
    } finally {
      old.close();
    }
    const directory = new LoginDirectory(db, defaultLoginConfig, createLogger('silent'));
    const migrated = directory.accounts.get('owner')!;
    assert.ok(migrated.accountId);
    assert.equal(migrated.hash, legacy.hash);
    assert.equal(directory.admins.hasAdmin(), false);
    assert.equal(directory.protectedAccount('owner'), true);
    directory.admins.set('owner', 'admin');
    db.close();
    db = LoginDatabase.open(file);
    const restarted = new LoginDirectory(db, defaultLoginConfig, createLogger('silent'));
    assert.equal(restarted.accounts.get('Owner')?.accountId, migrated.accountId);
    assert.equal(restarted.admins.roleOf('Owner'), 'admin');
    await restarted.remove('owner');
    assert.deepEqual(db.admins(), []);
    assert.ok(db.deleted().has('owner'));
  } finally {
    db.close();
    await rm(folder, { recursive: true, force: true });
  }
});
