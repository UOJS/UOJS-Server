import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { describe, test } from 'node:test';
import {
  AccountStore,
  PASSWORD_COST,
  weakerHash,
  type AccountRecord,
} from '../src/accounts/account-store.ts';

/** An account with a password hashed as the first ones were: scrypt's own defaults, the key alone. */
function firstAccount(username: string, password: string): AccountRecord {
  const salt = randomBytes(16);
  return {
    username,
    salt: salt.toString('hex'),
    hash: scryptSync(password, salt, 32).toString('hex'),
    banned: false,
    created: new Date().toISOString(),
    characters: [null, null, null, null, null],
  };
}

describe('password hashing', () => {
  test("a new password is hashed at today's cost, which is written with it", async () => {
    const saved: AccountRecord[] = [];
    const accounts = new AccountStore([], (account) => saved.push(account));
    assert.equal(await accounts.createAccount('fresh', 'a good password'), undefined);
    const { N, r, p } = PASSWORD_COST;
    assert.match(
      accounts.get('fresh')!.hash,
      new RegExp(`^scrypt\\$${N}\\$${r}\\$${p}\\$[0-9a-f]{64}$`),
    );
    assert.equal(weakerHash(accounts.get('fresh')!.hash), false);
    assert.equal((await accounts.authenticate('fresh', 'a good password', false)).ok, true);
    assert.equal((await accounts.authenticate('fresh', 'not it', false)).ok, false);
  });

  test('a password hashed as the first ones were still logs in, and is hashed again at the new cost', async () => {
    const saved: AccountRecord[] = [];
    const old = firstAccount('veteran', 'since the start');
    const accounts = new AccountStore([old], (account) => saved.push(account));
    assert.equal(weakerHash(old.hash), true);

    // A wrong password changes nothing.
    assert.equal((await accounts.authenticate('veteran', 'a guess', false)).ok, false);
    assert.equal(saved.length, 0);

    assert.equal((await accounts.authenticate('veteran', 'since the start', false)).ok, true);
    const now = accounts.get('veteran')!;
    assert.equal(weakerHash(now.hash), false, 'hashed again');
    assert.equal(now === old, true, 'the same record, changed');
    assert.equal(saved.length, 1, 'and saved');
    assert.equal((await accounts.authenticate('veteran', 'since the start', false)).ok, true);
  });

  test('a shard sharing its accounts leaves the hashing again to the login service', async () => {
    const old = firstAccount('shared', 'one password');
    const before = old.hash;
    const accounts = new AccountStore([old], () => undefined);
    accounts.upstream = {
      create: () => Promise.reject(new Error('not asked')),
      setPassword: () => Promise.reject(new Error('not asked')),
      update: () => Promise.reject(new Error('not asked')),
      remove: () => Promise.reject(new Error('not asked')),
    };
    assert.equal((await accounts.authenticate('shared', 'one password', false)).ok, true);
    assert.equal(accounts.get('shared')!.hash, before);
  });
});
