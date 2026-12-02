import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../config.ts';
import { KEEP_SERVICE } from '../login/protocol.ts';
import { USERNAME_PATTERN } from './account-store.ts';

/**
 * Settles a shard's account names that clash with its login service's, while
 * the shard is stopped (docs/multiple-shards.md):
 *
 *   npm run accounts -w @uojs/server -- [--config file] rename <old> <new>
 *   npm run accounts -w @uojs/server -- [--config file] keep-service <name>
 *
 * `rename` gives the shard's account a new name, which its characters keep,
 * and so do its staff role and the game's records that name it (a young
 * player's, the veteran rewards chosen, faction votes). `keep-service` makes it
 * take the login service's password when the shard next joins: one person's
 * account, made on two shards.
 */

const args = process.argv.slice(2);
const at = args.indexOf('--config');
const configFile = at >= 0 ? (args.splice(at, 2)[1] ?? 'uojs.config.json') : 'uojs.config.json';
const [command, ...names] = args;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Whether something listens on the shard's port: a shard running, whose accounts are not to be changed under it. */
function portInUse(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(true));
    probe.listen(port, host, () => probe.close(() => resolve(false)));
  });
}

const config = loadConfig(configFile);
const file = join(config.dataDir, 'world.db');
if (!existsSync(file)) fail(`There is no world at ${file}.`);
if (command !== 'rename' && command !== 'keep-service')
  fail('Say what to do: "rename <old> <new>" or "keep-service <name>".');
if (config.port !== 0 && (await portInUse(config.host, config.port)))
  fail(`Something is listening on ${config.host}:${config.port}: stop the shard first.`);

const db = new DatabaseSync(file);
const row = (name: string) =>
  db.prepare('SELECT username FROM accounts WHERE key = ?').get(name.toLowerCase()) as
    { username: string } | undefined;

if (command === 'keep-service') {
  const [name] = names;
  if (!name) fail('Name the account.');
  const found = row(name);
  if (!found) fail(`This shard has no account named ${name}.`);
  db.prepare("UPDATE accounts SET salt = ?, hash = '' WHERE key = ?").run(
    KEEP_SERVICE,
    name.toLowerCase(),
  );
  console.log(
    `${found.username} will take the login service's password when the shard next joins it, and keep its characters here.`,
  );
} else {
  const [from, to] = names;
  if (!from || !to) fail('Name the account and its new name: rename <old> <new>.');
  if (!USERNAME_PATTERN.test(to))
    fail('An account name is 1 to 30 letters, digits, dots, dashes or underscores.');
  const found = row(from);
  if (!found) fail(`This shard has no account named ${from}.`);
  if (row(to) && to.toLowerCase() !== from.toLowerCase())
    fail(`This shard has an account named ${to} already.`);
  const old = found.username;
  db.exec('BEGIN');
  db.prepare('UPDATE accounts SET key = ?, username = ? WHERE key = ?').run(
    to.toLowerCase(),
    to,
    old.toLowerCase(),
  );
  if (to.toLowerCase() !== old.toLowerCase())
    db.prepare(
      "UPDATE accounts SET security = json_remove(security, '$.accountId', '$.accountRevision') WHERE key = ?",
    ).run(to.toLowerCase());
  // The game's records that name the account: by a key ending in its name, or with its name as a value.
  const rename = (value: unknown): unknown => {
    if (value === old) return to;
    if (Array.isArray(value)) return value.map(rename);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, rename(one)]));
    return value;
  };
  const records = db.prepare('SELECT system, key, value FROM script_data').all() as {
    system: string;
    key: string;
    value: string;
  }[];
  let changed = 0;
  for (const record of records) {
    const key = record.key.endsWith(`:${old}`)
      ? `${record.key.slice(0, -old.length)}${to}`
      : record.key;
    const value = JSON.stringify(rename(JSON.parse(record.value)));
    if (key === record.key && value === record.value) continue;
    db.prepare('DELETE FROM script_data WHERE system = ? AND key = ?').run(
      record.system,
      record.key,
    );
    db.prepare('INSERT INTO script_data (system, key, value) VALUES (?, ?, ?)').run(
      record.system,
      key,
      value,
    );
    console.log(`  ${record.system}: ${record.key}${key !== record.key ? ` is now ${key}` : ''}`);
    changed++;
  }
  // The staff role goes with the name, however its capitals were written when it was given.
  const kept = db
    .prepare("SELECT value FROM script_data WHERE system = '~staff' AND key = 'roles'")
    .get() as { value: string } | undefined;
  if (kept) {
    const roles = JSON.parse(kept.value) as { account: string; role: string }[];
    const theirs = roles.find((one) => one.account.toLowerCase() === old.toLowerCase());
    if (theirs) {
      theirs.account = to;
      db.prepare("UPDATE script_data SET value = ? WHERE system = '~staff' AND key = 'roles'").run(
        JSON.stringify(roles),
      );
      console.log(`  its staff role (${theirs.role}) is now ${to}'s`);
    }
  }
  db.exec('COMMIT');
  console.log(
    `${old} is now ${to}, with its characters${changed > 0 ? ` and ${changed} of the game's records that named it` : ''}. Tell the player.`,
  );
}
db.close();
