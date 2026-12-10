// Container entrypoint for UOJS.
//
// Runs directly under Node (no shell needed in the hardened runtime image):
// 1. Ensures /data, /data/login-data and /data/shards exist and are writable.
// 2. On first boot, creates login.config.json with container-safe bindings (0.0.0.0 inside the
//    container so Docker port publishing works; restrict host exposure via compose.yaml).
// 3. Hands off in-process to server/src/login/main.ts so SIGTERM/SIGINT reach the login service
//    directly (saving every shard before shutdown) without wasting RAM on a wrapper Node process.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LogLevel } from '../log.ts';

const DEFAULT_CONFIG = '/data/login.config.json';
const LOG_LEVELS = new Set<LogLevel>(['debug', 'info', 'warn', 'error']);

export interface InitialContainerLoginConfig {
  host: string;
  port: number;
  publicAddress: string;
  serviceHost: string;
  servicePort: number;
  dataDir: string;
  shardsDir: string;
  panelHost: string;
  panelPort: number | null;
  panelSecureCookies: boolean;
  apiHost: string;
  apiPort: number | null;
  webProxy: string;
  logLevel: LogLevel;
}

export function resolveConfigPath(
  argv: readonly string[] = process.argv.slice(2),
  cwd = process.cwd(),
): string {
  const at = argv.indexOf('--config');
  if (at >= 0) {
    const value = argv[at + 1];
    if (!value) throw new Error('--config requires a file path.');
    return resolve(cwd, value);
  }
  return resolve(cwd, process.env['UOJS_CONFIG'] || DEFAULT_CONFIG);
}

function parsePort(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const port = Number(raw.trim());
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a port between 1 and 65535, got "${raw}".`);
  }
  return port;
}

function parseOptionalPort(
  raw: string | undefined,
  fallback: number | null,
  name: string,
): number | null {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '') return fallback;
  if (trimmed === 'off' || trimmed === 'none' || trimmed === 'null' || trimmed === '0') {
    return null;
  }
  return parsePort(raw, fallback ?? 1, name);
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'true' || trimmed === '1' || trimmed === 'yes') return true;
  if (trimmed === 'false' || trimmed === '0' || trimmed === 'no') return false;
  throw new Error(`Expected true or false, got "${raw}".`);
}

export function buildInitialLoginConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
  dataRoot = '/data',
): InitialContainerLoginConfig {
  const publicAddress = (env['UOJS_PUBLIC_ADDRESS'] || '127.0.0.1').trim();
  if (!isIPv4(publicAddress)) {
    throw new Error(`UOJS_PUBLIC_ADDRESS must be an IPv4 address, got "${publicAddress}".`);
  }
  const logLevelRaw = (env['UOJS_LOG_LEVEL'] || 'info').trim().toLowerCase();
  if (!LOG_LEVELS.has(logLevelRaw as LogLevel)) {
    throw new Error(
      `UOJS_LOG_LEVEL must be one of ${[...LOG_LEVELS].join(', ')}, got "${logLevelRaw}".`,
    );
  }

  return {
    host: '0.0.0.0',
    port: parsePort(env['UOJS_LOGIN_PORT'], 2593, 'UOJS_LOGIN_PORT'),
    publicAddress,
    serviceHost: '127.0.0.1',
    servicePort: 2600,
    dataDir: join(dataRoot, 'login-data'),
    shardsDir: join(dataRoot, 'shards'),
    panelHost: '0.0.0.0',
    panelPort: parseOptionalPort(env['UOJS_PANEL_PORT'], 2594, 'UOJS_PANEL_PORT'),
    panelSecureCookies: parseBool(env['UOJS_PANEL_SECURE_COOKIES'], false),
    apiHost: '0.0.0.0',
    apiPort: parseOptionalPort(env['UOJS_API_PORT'], null, 'UOJS_API_PORT'),
    webProxy: (env['UOJS_WEB_PROXY'] || '').trim(),
    logLevel: logLevelRaw as LogLevel,
  };
}

export function prepareLoginConfig(
  configPath: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
  warn: (message: string) => void = (message) => console.warn(`WARN  ${message}`),
): { created: boolean; config: Record<string, unknown> | InitialContainerLoginConfig | null } {
  const dataRoot = dirname(configPath);
  const dirs = [dataRoot, join(dataRoot, 'login-data'), join(dataRoot, 'shards')];
  for (const dir of dirs) {
    try {
      mkdirSync(dir, { recursive: true, mode: 0o750 });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'EACCES' || code === 'EROFS') {
        throw new Error(
          `Cannot write to ${dir} (${code}). Ensure the /data volume is writable by UID 1000:1000 (on Linux bind mounts: chown -R 1000:1000 <host-data-dir>).`,
        );
      }
      throw error;
    }
  }

  if (!existsSync(configPath)) {
    const initial = buildInitialLoginConfig(env, dataRoot);
    writeFileSync(configPath, `${JSON.stringify(initial, null, 2)}\n`, { mode: 0o600 });
    return { created: true, config: initial };
  }

  let existing: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(configPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      existing = parsed as Record<string, unknown>;
    }
  } catch {
    // Let the login service report any syntax error in its own log format.
    return { created: false, config: null };
  }

  if (existing) {
    if (existing['host'] === '127.0.0.1') {
      warn(
        `${configPath} sets host="127.0.0.1". Inside Docker, host must be "0.0.0.0" so port forwarding reaches the container; restrict exposure with UOJS_BIND_ADDRESS on the host instead.`,
      );
    }
    if (existing['panelPort'] !== null && existing['panelHost'] === '127.0.0.1') {
      warn(
        `${configPath} sets panelHost="127.0.0.1". Inside Docker, panelHost must be "0.0.0.0" so the host loopback port mapping (127.0.0.1:2594) can reach the admin panel.`,
      );
    }
  }
  return { created: false, config: existing };
}

async function main(): Promise<void> {
  const configPath = resolveConfigPath();
  const { created } = prepareLoginConfig(configPath);
  if (created) {
    console.log(`INFO  initialized ${configPath} for container startup`);
  }
  if (!process.argv.includes('--config')) {
    process.argv.push('--config', configPath);
  }
  await import('../login/main.ts');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => {
    console.error(`ERROR ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
