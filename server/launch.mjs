// Starts UOJS the easy way, on Windows, macOS and Linux: what "Start UOJS.cmd", "Start UOJS.command"
// and start-uojs.sh in the UOJS folder run, or `node server/launch.mjs` in a terminal.
//
// 1. Checks this Node is new enough and can run TypeScript, and says where to get one if not.
// 2. Installs what UOJS needs (`npm ci`) the first time, and again after an update changed it.
// 3. The first time, writes server/login.config.json with the admin panel on port 2594.
// 4. Starts the login service, which runs the shards, and opens the admin panel in the browser.
// 5. Starts it again when it ends after an update from the admin panel, installing first if due.
//
// Ctrl+C stops it as `npm run login` does: every shard saves first. Anything else on the command
// line goes to the login service (--config, --restore), less this file's own --no-browser and
// --no-install. Plain JavaScript, so an old Node can still read it far enough to say it is old.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SERVER, '..');
const PANEL_PORT = 2594;
/** The exit code the login service ends with to be started again, after an update from the panel. */
const UPDATED = 75;

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

/** The least Node UOJS runs on, from package.json's engines (">=22.22.1"). */
function nodeNeeded() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const found = /(\d+)\.(\d+)\.(\d+)/.exec(pkg.engines?.node ?? '');
  return found ? found.slice(1).map(Number) : null;
}

function checkNode() {
  const needed = nodeNeeded();
  if (!needed) return;
  const have = process.versions.node.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (have[i] > needed[i]) return;
    if (have[i] < needed[i]) {
      fail(
        `UOJS needs Node.js ${needed.join('.')} or later, and this is ${process.versions.node}.\n` +
          'Install the current LTS from https://nodejs.org, then start UOJS again.',
      );
    }
  }
}

/**
 * UOJS is TypeScript that Node runs as it is. Official Node builds can; some Linux distribution
 * packages are built without it, and NODE_OPTIONS can turn it off.
 */
function checkTypeScript() {
  // Asked of a fresh Node with the login service's environment, not of this one: flags given to
  // this file's own Node do not reach the service.
  // Its answer is the exit code, so a preload in NODE_OPTIONS that prints or lingers cannot muddle it.
  const probe = spawnSync(
    process.execPath,
    ['-e', 'process.exit(process.features.typescript ? 0 : 3)'],
    { stdio: 'ignore', timeout: 10_000, killSignal: 'SIGKILL' },
  );
  if (probe.status !== 3) return; // Anything else: the login service says what is wrong.
  const switchedOff = /--no-experimental-strip-types/.test(process.env.NODE_OPTIONS ?? '');
  fail(
    switchedOff
      ? 'NODE_OPTIONS has --no-experimental-strip-types, which stops Node from running UOJS.\n' +
          'Take it out of NODE_OPTIONS, then start UOJS again.'
      : `This Node.js (${process.versions.node}, at ${process.execPath}) cannot run TypeScript, which UOJS is written in.\n` +
          'Some Linux distributions build their own Node package without it. Install Node.js from\n' +
          'https://nodejs.org (or NodeSource or nvm) instead, then start UOJS again.',
  );
}

/** npm's own script beside this Node, run with it so no shell is needed; null to use npm on the PATH. */
function npmScript() {
  const bin = dirname(process.execPath);
  const candidates = [
    join(bin, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(bin, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  return candidates.find((path) => existsSync(path)) ?? null;
}

/**
 * Whether `npm ci` is due: nothing installed yet, or package-lock.json changed since it was
 * (npm writes node_modules/.package-lock.json at each install).
 */
function installDue() {
  const installed = join(ROOT, 'node_modules', '.package-lock.json');
  if (!existsSync(installed)) return true;
  return statSync(join(ROOT, 'package-lock.json')).mtimeMs > statSync(installed).mtimeMs;
}

function install() {
  console.log('Installing what UOJS needs (npm ci). The first time takes a minute or two...\n');
  const args = ['ci', '--no-audit', '--no-fund'];
  const npmCli = npmScript();
  const done = npmCli
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd: ROOT, stdio: 'inherit' })
    : spawnSync('npm', args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (done.status !== 0) {
    fail(
      'npm ci failed: the lines above say why. Check the internet connection, then start UOJS again.',
    );
  }
  console.log('');
}

/** The login service's settings file: --config's, relative to server/, or login.config.json. */
function configFile(args) {
  const at = args.indexOf('--config');
  return resolve(SERVER, at >= 0 && args[at + 1] ? args[at + 1] : 'login.config.json');
}

/** The first time, a settings file with the admin panel on. Null when the panel is left off. */
function panelAddress(file) {
  if (!existsSync(file)) {
    writeFileSync(file, JSON.stringify({ panelPort: PANEL_PORT }, null, 2) + '\n');
    console.log(`Made ${file} with the admin panel on port ${PANEL_PORT}.\n`);
  }
  let config;
  try {
    config = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null; // The login service says what is wrong with it.
  }
  if (typeof config.panelPort !== 'number') {
    console.log(`The admin panel is off: give it a port with "panelPort" in ${file}.\n`);
    return null;
  }
  const host = config.panelHost ?? '127.0.0.1';
  const local = ['0.0.0.0', '::', ''].includes(host) ? '127.0.0.1' : host;
  return `http://${local.includes(':') ? `[${local}]` : local}:${config.panelPort}`;
}

/**
 * The login service's ports something already answers on, most often UOJS started twice: said
 * plainly here, rather than as the service's "address already in use".
 */
async function portsTaken(file) {
  let config = {};
  try {
    config = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // Not made yet, or the login service says what is wrong with it.
  }
  const ports = [
    ['for players to log in', config.host, config.port ?? 2593],
    ['for shards to connect', config.serviceHost, config.servicePort ?? 2600],
    ['for the admin panel', config.panelHost, config.panelPort],
  ].filter(([, , port]) => typeof port === 'number');
  const taken = [];
  for (const [what, host, port] of ports) {
    const at = !host || ['0.0.0.0', '::'].includes(host) ? '127.0.0.1' : host;
    const answered = await new Promise((done) => {
      const socket = connect({ host: at, port, timeout: 1000 });
      socket.once('connect', () => (socket.destroy(), done(true)));
      socket.once('timeout', () => (socket.destroy(), done(false)));
      socket.once('error', () => done(false));
    });
    if (answered) taken.push(`${port} (${what})`);
  }
  return taken;
}

/** Opens the address in the browser, once the panel answers. Quietly does nothing where it cannot. */
async function openWhenUp(url, child) {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return;
  for (let tries = 0; tries < 120 && child.exitCode === null; tries++) {
    await new Promise((done) => setTimeout(done, 1000));
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
    } catch {
      continue;
    }
    const [command, args] =
      process.platform === 'win32'
        ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
        : process.platform === 'darwin'
          ? ['open', [url]]
          : ['xdg-open', [url]];
    try {
      const opener = spawn(command, args, { stdio: 'ignore', detached: true });
      opener.on('error', () => undefined);
      opener.unref();
    } catch {
      // No browser to open: the address is in the log.
    }
    return;
  }
}

/** The command line less --restore and its file ("--restore <file>" or "--restore=<file>"). */
function withoutRestore(args) {
  const kept = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--restore') i++;
    else if (!args[i].startsWith('--restore=')) kept.push(args[i]);
  }
  return kept;
}

async function main() {
  checkNode();
  checkTypeScript();
  const own = ['--no-browser', '--no-install'];
  const argv = process.argv.slice(2);
  const args = argv.filter((arg) => !own.includes(arg));
  if (!argv.includes('--no-install') && installDue()) install();
  const file = configFile(args);
  const panel = panelAddress(file);
  const taken = await portsTaken(file);
  if (taken.length > 0) {
    fail(
      `Something is already using ${taken.length > 1 ? 'ports' : 'port'} ${taken.slice(0, -1).join(', ')}${taken.length > 1 ? ' and ' : ''}${taken.at(-1)}.\n` +
        'UOJS is most likely running already, in another window: use that one' +
        (panel ? `, or its admin panel on ${panel}` : '') +
        '.\nIf it is another program, stop it or give UOJS other ports in ' +
        `${file}, then start UOJS again.`,
    );
  }

  // The login service, started again each time it ends for an update from the admin panel.
  let child;
  let again = false;
  const startService = () => {
    // Started again after an update, a restore asked for on the command line is not made twice.
    const given = again ? withoutRestore(args) : args;
    child = spawn(process.execPath, ['src/login/main.ts', ...given], {
      cwd: SERVER,
      stdio: 'inherit',
      // The service knows it is started again after an update, and says so on the panel.
      env: { ...process.env, UOJS_LAUNCHER: '1' },
    });
    child.on('error', (error) => fail(`The login service could not start: ${error.message}`));
    child.on('exit', (code, signal) => {
      // Updated from the admin panel: the packages the new version needs, if any, then the service
      // again on the new files. (UPDATED is RESTART_EXIT_CODE in server/src/admin/restarts.ts.)
      if (code === UPDATED) {
        console.log('\nUOJS was updated: starting it again...\n');
        if (!argv.includes('--no-install') && installDue()) install();
        again = true;
        startService();
        return;
      }
      process.exit(code ?? (signal ? 1 : 0));
    });
  };
  startService();

  // Ctrl+C reaches the login service from the terminal itself, and it saves every shard before it
  // stops: this file only waits for it. A stop signal sent to this file alone is passed on, except
  // on Windows, where passing one on would end the service without its save.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    try {
      process.on(signal, () => {
        if (process.platform !== 'win32' && child.exitCode === null) child.kill(signal);
      });
    } catch {
      // Not a signal on this system.
    }
  }

  if (panel) {
    console.log(`The admin panel will be on ${panel}`);
    if (!argv.includes('--no-browser')) void openWhenUp(panel, child);
  }
}

void main();
