// First: a shard's own scripts, kept anywhere, find the server's packages they import.
import './scripting/own-packages.ts';
import { resolve } from 'node:path';
import { AccountClashError } from './accounts/login-service-client.ts';
import { loadConfig } from './config.ts';
import { RESTART_EXIT_CODE } from './admin/restarts.ts';
import { UoServer } from './server.ts';
import { UpdateChecker } from './updates.ts';
import { SelfUpdate } from './self-update.ts';
import { ROOT } from './version.ts';

// A shard's config is uojs.config.json, or the file given by --config: a second shard run from this folder has its own.
const at = process.argv.indexOf('--config');
const CONFIG_FILE = at >= 0 ? (process.argv[at + 1] ?? 'uojs.config.json') : 'uojs.config.json';

let stopping = false;
/** Kept across a restart in this process: what it read of the newest versions still holds. */
const updates = new UpdateChecker();
const shutdown = (): void => {
  if (stopping) return;
  stopping = true;
  server.ctx.log.info('shutting down');
  server.stop().then(
    () => process.exit(0),
    (err: unknown) => {
      server.ctx.log.error(`shutdown failed: ${String(err)}`);
      process.exit(1);
    },
  );
};

/**
 * Restarts the server in this process, as the panel asks after a setting that
 * is read when the server starts: it is saved and stopped, the config file is
 * read again, and it starts anew.
 */
const restart = (): void => {
  if (stopping) return;
  stopping = true;
  server.ctx.log.info('restarting');
  server
    .stop()
    .then(start)
    .then(
      (started) => {
        server = started;
        stopping = false;
        server.ctx.log.info('restarted');
      },
      (err: unknown) => {
        console.error(`restart failed: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
      },
    );
};

/**
 * Restarts a shard the login service runs: it is saved and stopped, and the
 * process ends with the code the service starts it again for at once
 * (login/shard-manager.ts), on the files as they are now, as the service's own
 * Restart does.
 */
const restartAnew = (): void => {
  if (stopping) return;
  stopping = true;
  server.ctx.log.info('restarting: the login service starts the shard again');
  server.stop().then(
    () => process.exit(RESTART_EXIT_CODE),
    (err: unknown) => {
      server.ctx.log.error(`restart failed: ${String(err)}`);
      process.exit(1);
    },
  );
};

/**
 * After an update from the panel: saved and stopped, and the process ends with the code that has
 * it started again, as a new process on the new files, where something does (a login service for
 * its shards). A shard run by hand stops, and is started again by whoever runs it.
 */
const exitForUpdate = (): void => {
  if (stopping) return;
  stopping = true;
  server.ctx.log.info(
    process.send
      ? 'stopping to run the updated UOJS: the login service starts the shard again'
      : 'stopping to run the updated UOJS: start the shard again (npm start) to run it',
  );
  server.stop().then(
    () => process.exit(RESTART_EXIT_CODE),
    (err: unknown) => {
      server.ctx.log.error(`stopping for the update failed: ${String(err)}`);
      process.exit(1);
    },
  );
};

/** Updates UOJS from the panel: kept across a restart in this process, as an update may be under way. */
let selfUpdate: SelfUpdate | undefined;

/** Makes the server from the config file, and starts it listening. */
async function start(): Promise<UoServer> {
  const config = loadConfig(CONFIG_FILE);
  selfUpdate ??= new SelfUpdate({ root: ROOT, dataDir: resolve(config.dataDir) });
  // The admin panel saves settings to the same file they were read from, and may stop or restart the server.
  const made = await UoServer.create(config, {
    configPath: resolve(CONFIG_FILE),
    selfUpdate,
    onExitForUpdate: exitForUpdate,
    onShutdown: shutdown,
    // A shard the login service runs is started again by it, as a new process, where the service
    // says it does: an older one took the exit for a crash, so there it restarts in this process.
    onRestart: process.send && process.env['UOJS_RESTART_EXIT'] === '1' ? restartAnew : restart,
    // The login service stopping it waits while it says its last save is being tried again.
    onLastSaveFailed: (reason, retryMs) => {
      if (process.connected) process.send?.({ type: 'saving', reason, retryMs });
    },
    // A shard the login service runs has a channel to it, and is started again from its panel.
    runByService: process.send !== undefined,
    updates,
  }).catch((error: unknown) => {
    // Account names that clash with the login service's are in the log already, with what to do about them.
    if (error instanceof AccountClashError) process.exit(1);
    throw error;
  });
  await made.listen();
  return made;
}

let server = await start();
// The login service running it is told it is up, whatever the log level shows of it.
process.send?.({ type: 'ready' });

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// The last guard: a promise that fails with nothing to catch it (async work of a script that the
// runtime never saw) is logged, and the shard carries on, rather than every player being dropped.
process.on('unhandledRejection', (reason: unknown) => {
  server.ctx.log.error(
    `a promise failed with nothing to catch it: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
  );
});
// A shard the login service runs (login/shard-manager.ts) is asked to stop over the channel to it, so that it
// saves first on every system; and stops if the service is gone, to be started again by it when it is back.
if (process.send) {
  process.on('message', (message: { type?: string } | undefined) => {
    if (message?.type === 'stop') shutdown();
  });
  process.on('disconnect', shutdown);
}
