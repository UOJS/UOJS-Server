import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../config.ts';
import { KEEP_SERVICE } from '../login/protocol.ts';
import { lockWorld } from '../storage/world-lock.ts';
import { USERNAME_PATTERN } from './account-store.ts';
import { renameAccountRecords } from './rename-account.ts';

/**
 * Settles a shard's account names that clash with its login service's, while
 * the shard is stopped (https://uojs.dev/docs/running/shards):
 *
 *   npm run accounts -w @uojs/server -- [--config file] rename <old> <new>
 *   npm run accounts -w @uojs/server -- [--config file] keep-service <name>
 *
 * `rename` gives the shard's account a new name, which its characters keep,
 * and so do its staff role, the game's records that name it (a young
 * player's, the veteran rewards chosen, faction votes and bans, cooldowns,
 * currencies) and the items bound to it (accounts/rename-account.ts). `keep-service` makes it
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

// A shard on another port, or one started meanwhile, has the world: it is not changed under it.
let unlockWorld: () => void;
try {
  unlockWorld = lockWorld(config.dataDir);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
process.on('exit', () => unlockWorld());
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
  // The game's records that name the account, where they keep an account's name, and the items bound to it.
  const renamed = renameAccountRecords(db, old, to);
  for (const record of renamed.records) console.log(`  ${record}`);
  const changed = renamed.records.length;
  if (renamed.items > 0)
    console.log(
      `  ${renamed.items} ${renamed.items === 1 ? 'item' : 'items'} bound to the account`,
    );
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
