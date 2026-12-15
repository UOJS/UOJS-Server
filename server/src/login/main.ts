import { resolve } from 'node:path';
import { loadLoginConfig } from './config.ts';
import { LoginService } from './login-service.ts';
import { ShardManager } from './shard-manager.ts';
import { Forwarder } from './forwarding.ts';
import { loadHosted } from './hosted.ts';
import { createLogger } from '../log.ts';
import { PanelMemory } from '../admin/admin-server.ts';
import { UpdateChecker } from '../updates.ts';
import { SelfUpdate } from '../self-update.ts';
import { ROOT } from '../version.ts';
import { RESTART_EXIT_CODE } from '../admin/restarts.ts';

/** Starts the login service, from `login.config.json` or the file given by `--config`. */
const at = process.argv.indexOf('--config');
const file = at >= 0 ? (process.argv[at + 1] ?? 'login.config.json') : 'login.config.json';
/** A host's file of what it allows the service, given with `--hosted` where one runs it for a customer. */
const hostedAt = process.argv.indexOf('--hosted');
const hostedFile = hostedAt >= 0 ? process.argv[hostedAt + 1] : undefined;
if (hostedAt >= 0 && !hostedFile) {
  console.error('--hosted needs the file of what the host allows.');
  process.exit(1);
}
/**
 * A backup of the accounts to start from, with `--restore <file>`: one in the data folder's
 * backups (login-db.ts LoginDatabase.restore). Done at the first start only, not at a restart.
 */
const restoreAt = process.argv.indexOf('--restore');
let restoreFrom = restoreAt >= 0 ? process.argv[restoreAt + 1] : undefined;
if (restoreAt >= 0 && !restoreFrom) {
  console.error(
    '--restore needs the backup to start from, such as accounts-2026-12-04T10-00-00-000Z-....db.',
  );
  process.exit(1);
}

let stopping = false;
/** Kept across a restart of the service: what it read of the newest versions still holds. */
const updates = new UpdateChecker();
const shutdown = (): void => {
  if (stopping) return;
  stopping = true;
  service.log.info('shutting down');
  // The shards it runs are asked to save and stop first.
  (shards?.stopAll() ?? Promise.resolve())
    .then(() => forwarder?.closeAll())
    .then(() => service.stop())
    .then(
      () => process.exit(0),
      (err: unknown) => {
        service.log.error(`shutdown failed: ${String(err)}`);
        process.exit(1);
      },
    );
};

/**
 * Restarts the service in this process, as its panel asks after a setting
 * that is read when it starts: it is stopped, the config file read again, and
 * it starts anew. The shards connect again by themselves, and staff stay
 * signed in to its panel.
 */
const restart = (): void => {
  if (stopping) return;
  stopping = true;
  service.log.info('restarting');
  service
    .stop()
    .then(start)
    .then(
      (started) => {
        service = started;
        stopping = false;
        service.log.info('restarted');
      },
      (err: unknown) => {
        console.error(`restart failed: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
      },
    );
};

/** Started by the launcher, which starts the service again when it ends for an update. */
const LAUNCHED = process.env['UOJS_LAUNCHER'] === '1';

/**
 * After an update from the panel: every shard is saved and stopped, then the service, and the
 * process ends with the code the launcher (server/launch.mjs) starts it again for, as a new
 * process on the new files. Started some other way, it stops, to be started again by whoever runs it.
 */
const exitForUpdate = (): void => {
  if (stopping) return;
  stopping = true;
  service.log.info(
    LAUNCHED
      ? 'stopping to run the updated UOJS: the launcher starts it again'
      : 'stopping to run the updated UOJS: start it again (Start UOJS, or npm run login) to run it',
  );
  (shards?.stopAll() ?? Promise.resolve())
    .then(() => forwarder?.closeAll())
    .then(() => service.stop())
    .then(
      () => process.exit(RESTART_EXIT_CODE),
      (err: unknown) => {
        service.log.error(`stopping for the update failed: ${String(err)}`);
        process.exit(1);
      },
    );
};

/** Updates UOJS from the panel: kept across a restart of the service, as an update may be under way. */
let selfUpdate: SelfUpdate | undefined;

async function start(): Promise<LoginService> {
  const { config, madeSecret } = loadLoginConfig(file);
  selfUpdate ??= new SelfUpdate({ root: ROOT, dataDir: resolve(config.dataDir) });
  // Read again at each restart: that is how a host changes what it allows without putting players out.
  const hosted = hostedFile ? loadHosted(hostedFile) : null;
  // The shards it runs are kept across a restart of the service: they run on meanwhile.
  shards ??= new ShardManager(config.shardsDir, createLogger(config.logLevel), hosted);
  shards.setHosted(hosted);
  // Where its own shards are reached follows its "who logs in": those running elsewhere now are restarted below.
  const moved = shards.setReach({ host: config.host, publicAddress: config.publicAddress });
  // So are the game logins it passes to their shards: the players on them play on.
  forwarder ??= new Forwarder(createLogger(config.logLevel));
  // Kept on disk too, so a restart of the whole process does not sign staff out either.
  panelMemory ??= new PanelMemory(resolve(config.dataDir, 'panel-sessions.json'));
  const made = new LoginService(config, {
    configPath: resolve(file),
    onRestart: restart,
    shards,
    forwarder,
    // Staff stay signed in to the panel across the restart.
    panelMemory,
    hosted,
    updates,
    selfUpdate,
    exitForUpdate,
    comesBack: LAUNCHED,
    ...(restoreFrom ? { restore: restoreFrom } : {}),
  });
  restoreFrom = undefined;
  if (madeSecret)
    made.log.info(
      `no secret was set, so one was made and written to ${resolve(file)}: give it to each shard as its loginServiceSecret`,
    );
  await made.listen();
  for (const folder of moved)
    // Each saves its world, stops, and starts again on the new address.
    shards.restart(folder).then(
      (shard) => made.log.info(`${shard.name} restarted, to be reached where the service says`),
      (error: unknown) =>
        made.log.warn(
          `${folder} was not restarted on the new address: ${error instanceof Error ? error.message : String(error)}`,
        ),
    );
  return made;
}

let shards: ShardManager | undefined;
let forwarder: Forwarder | undefined;
let panelMemory: PanelMemory | undefined;
let service: LoginService;
try {
  service = await start();
} catch (error) {
  // Refused (another service has the folder, a backup that is not there): said plainly, not as a crash.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
