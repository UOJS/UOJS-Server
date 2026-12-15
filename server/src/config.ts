import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LogLevel } from './log.ts';
import { dailyTimeProblem } from './admin/restarts.ts';
import { backupCopyDirProblem } from './storage/backup-copies.ts';
import { suggestedContentDir } from './world/content.ts';
import { ERAS, atLeast, isEraKey, type EraKey } from './world/eras.ts';
import {
  DEFAULT_MAPS,
  DEFAULT_START_CITIES,
  type MapDefinition,
  type StartCity,
} from './world/definitions.ts';

export interface Config {
  /** Interface to listen on. Keep 127.0.0.1 until the server is ready to be exposed. */
  host: string;
  /** Login and game traffic share this port, as in RunUO/ServUO. 0 picks a free port. */
  port: number;
  /** IPv4 address clients are told to connect to for the game server. */
  publicAddress: string;
  serverName: string;
  /** Create an account the first time an unknown username logs in. Turn off before going public. */
  autoCreateAccounts: boolean;
  dataDir: string;
  /** How often changes are written to the world database, in milliseconds. */
  saveIntervalMs: number;
  /** How often a backup copy of the world database is made, in minutes. 0 turns backups off. */
  backupIntervalMinutes: number;
  /** How many backup copies to keep. */
  backupsToKeep: number;
  /**
   * A second folder each backup is copied to, ideally on another drive or a synced folder, in a
   * folder named for the shard; the same number are kept there (storage/backup-copies.ts). Empty
   * or null for none. Not inside the data folder.
   */
  backupCopyDir: string | null;
  /**
   * Warns when the drive the data folder is on has fewer megabytes free than this, or less than
   * three times the newest backup (storage/disk-space.ts). 0 turns the warning off.
   */
  diskSpaceWarnMb: number;
  /**
   * How many hours of changes the journal keeps, so the world can be started from any minute in that
   * time and staff can look back at what a character had. 0 turns the journal off.
   */
  journalHours: number;
  /** Folder of the UO client files (tiledata.mul, map and statics files). Null runs without terrain. */
  uoDataDir: string | null;
  /**
   * Folders of UO client files for particular eras, as `era=folder` joined by
   * semicolons ("aos=D:\\UO\\AOS; ml=D:\\UO\\ML"), by the eras' keys. The world
   * is read from the folder of its era, or of the latest era before it that
   * has one, and from `uoDataDir` where none has. Null for `uoDataDir` alone.
   */
  eraDataDirs: string | null;
  /**
   * Folder holding the game's data: creatures, crafts, the world's places, spawns and decoration. The weapons' and armour's numbers are their item scripts' (scripts/game/items/catalogue).
   * If omitted from the standalone config, use bundled content where available. Null uses only the small built-in set.
   */
  contentDir: string | null;
  /** A folder of scripts for creatures and items (see scripts/README.md), or null for the server's own only. */
  scriptsDir: string | null;
  /**
   * Where the game's own systems are: its spells, skills, shops, townsfolk and
   * staff commands, each a script. They come with the server and are read
   * before the shard's own scripts, which may replace any of them by name.
   */
  gameScriptsDir: string | null;
  maps: readonly MapDefinition[];
  startCities: readonly StartCity[];
  /**
   * Port for the web admin panel, or null to leave it off. Staff sign in to it
   * with their game accounts; a shard with no admin offers to make the first.
   */
  adminPort: number | null;
  /** Interface the admin panel listens on. Keep 127.0.0.1 unless it sits behind something that adds TLS. */
  adminHost: string;
  /** Require an HTTPS browser origin and Secure session cookies behind a TLS proxy. */
  adminSecureCookies: boolean;
  /**
   * The proxy in front of the panel and the API, where there is one: addresses, blocks or patterns
   * separated by commas. A request through it is taken to come from the address it adds to
   * X-Forwarded-For, for the limits on sign-ins and wrong keys, an account's own restrictions and
   * the record of who did what. Empty, every request is the connection's own.
   */
  webProxy: string | null;
  /**
   * Port for the API that outside applications use, or null to leave it off.
   * Requests are authorised by API keys made in the admin panel.
   */
  apiPort: number | null;
  /** Interface the API listens on. It speaks plain HTTP, so put it behind something that adds TLS before exposing it. */
  apiHost: string;
  /** Length of one game tick in milliseconds. */
  tickMs: number;
  /**
   * Staff roles as config files once gave them, by account name: "gm" or
   * "admin". Read only the first time a world starts, when they are moved
   * into it and out of the config file: staff roles are kept with the world
   * and given on the panel's Accounts page (accounts/staff-roles.ts).
   */
  staffAccounts: Readonly<Record<string, 'gm' | 'admin'>>;
  logLevel: LogLevel;
  /** New accounts one address may make, as ServUO's Accounts.AccountsPerIp; 0 for no limit. This machine's own address is under none. */
  accountsPerAddress: number;
  /** Connections one address may have open at once, as ServUO's IPLimiter.MaxAddresses; 0 for no limit. */
  connectionsPerAddress: number;
  /** Each failed login from an address makes the next one from there wait, longer the more there are (ServUO's AccountAttackLimiter). */
  throttleFailedLogins: boolean;
  /** Addresses, blocks or patterns under no limit on accounts or connections, separated by commas: a proxy many players share. */
  addressLimitExempt: string | null;
  /**
   * Turns away clients without the official client's encryption (ClassicUO, a
   * patched client). Clients with it and without are both let in otherwise.
   */
  requireClientEncryption: boolean;
  /**
   * The login service this shard shares its accounts and firewall with, as
   * its address for the shards ("http://127.0.0.1:2600"), or null for a shard
   * that keeps its own. See https://uojs.dev/docs/running/login-service.
   */
  loginService: string | null;
  /** Looks on GitHub for newer versions of UOJS, when an admin opens the panel. A shard on a login service leaves it to the service. */
  lookForUpdates: boolean;
  /**
   * Lets the shard's Owner update UOJS from the panel (Update now), where it was cloned with Git
   * and runs on its own. A shard on a login service is updated from the service's page.
   */
  allowPanelUpdate: boolean;
  /** The login service's secret, which it lets shards in by. */
  loginServiceSecret: string | null;
  /**
   * Restart the shard every day at this time of day, "HH:MM" by the server
   * machine's own clock, with a countdown that warns the players in the game
   * (admin/restarts.ts). Empty or null for none.
   */
  dailyRestart: string | null;
  /** How long the daily restart's countdown is, in minutes: players are warned from then. */
  dailyRestartWarnMinutes: number;
  /** Leave the daily restart for the next day when players are in the game as its countdown is due. */
  dailyRestartSkipWithPlayers: boolean;
  /**
   * The shard is one of a login service a host runs for a customer (see "A
   * hosted login service" in https://uojs.dev/docs/running/login-service). Where it listens, the
   * address players are sent to, its login service and its folders are then
   * the host's to say: its panel's setup does not ask who can connect, and its
   * settings neither offer nor take them (admin/settings.ts). The login service
   * writes it as it makes the shard, and puts it back each time it starts it.
   */
  hosted: boolean;
  /**
   * The shard is run by its owner's login service, which says where players
   * reach it: where it listens (`host`) and the address they are sent to
   * (`publicAddress`) follow the service's own "who logs in". Its panel's setup
   * does not ask who can connect, and its settings neither offer nor take those
   * two. The service writes it as it makes the shard, and puts the two back
   * each time it starts it (login/shard-manager.ts).
   */
  reachFromService: boolean;
}

export const defaultConfig: Config = {
  host: '127.0.0.1',
  port: 2593,
  publicAddress: '127.0.0.1',
  serverName: 'UOJS',
  autoCreateAccounts: true,
  dataDir: 'data',
  saveIntervalMs: 1000,
  backupIntervalMinutes: 60,
  backupsToKeep: 5,
  backupCopyDir: '',
  diskSpaceWarnMb: 2048,
  journalHours: 24,
  uoDataDir: null,
  eraDataDirs: null,
  contentDir: null,
  scriptsDir: null,
  gameScriptsDir: 'scripts/game',
  maps: DEFAULT_MAPS,
  startCities: DEFAULT_START_CITIES,
  adminPort: null,
  adminHost: '127.0.0.1',
  webProxy: '',
  adminSecureCookies: false,
  apiPort: null,
  apiHost: '127.0.0.1',
  tickMs: 50,
  staffAccounts: {},
  logLevel: 'info',
  accountsPerAddress: 1,
  connectionsPerAddress: 10,
  throttleFailedLogins: true,
  addressLimitExempt: '',
  requireClientEncryption: false,
  lookForUpdates: true,
  allowPanelUpdate: true,
  loginService: null,
  loginServiceSecret: null,
  dailyRestart: '',
  dailyRestartWarnMinutes: 5,
  dailyRestartSkipWithPlayers: false,
  hosted: false,
  reachFromService: false,
};

/**
 * The client data folders said for particular eras (`eraDataDirs`), by era.
 * Throws, saying what is wrong, for text that is not `era=folder` pairs.
 */
export function parseEraDataDirs(text: string | null): Map<EraKey, string> {
  const dirs = new Map<EraKey, string>();
  for (const part of (text ?? '').split(';')) {
    if (part.trim() === '') continue;
    const at = part.indexOf('=');
    const [era, dir] =
      at < 0
        ? [part.trim(), '']
        : [part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim()];
    if (!isEraKey(era))
      throw new Error(
        `"${era}" is not an era: the eras are ${ERAS.map((one) => one.key).join(', ')}`,
      );
    if (dir === '') throw new Error(`no folder is given for ${era}: write it as ${era}=folder`);
    if (dirs.has(era)) throw new Error(`${era} is given a folder twice`);
    dirs.set(era, dir);
  }
  return dirs;
}

/**
 * The folder of client files a world of an era is read from: the one said
 * for its era, or for the latest era before it that has one (an era's data
 * serves the eras after it until another is said), and `uoDataDir` where
 * none is. `era` is the era the folder was said for, where it was.
 */
export function clientDataDir(
  config: Pick<Config, 'uoDataDir' | 'eraDataDirs'>,
  era: EraKey,
): { dir: string | null; era?: EraKey } {
  const dirs = parseEraDataDirs(config.eraDataDirs);
  for (let at = ERAS.length - 1; at >= 0; at--) {
    const key = (ERAS[at] as (typeof ERAS)[number]).key;
    const dir = dirs.get(key);
    if (dir !== undefined && atLeast(era, key)) return { dir, era: key };
  }
  return { dir: config.uoDataDir };
}

export function validateConfig(config: Config): Config {
  try {
    parseEraDataDirs(config.eraDataDirs);
  } catch (error) {
    throw new Error(`eraDataDirs: ${(error as Error).message}`);
  }
  if (!isIPv4(config.publicAddress)) {
    throw new Error(`publicAddress must be an IPv4 address, got "${config.publicAddress}"`);
  }
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) {
    throw new Error(`port must be 0-65535, got ${config.port}`);
  }
  if (config.serverName.length === 0 || config.serverName.length > 31) {
    throw new Error('serverName must be 1-31 characters');
  }
  // Written by hand as "false", it would otherwise count as on.
  if (typeof config.lookForUpdates !== 'boolean')
    throw new Error('lookForUpdates must be true or false');
  if (typeof config.allowPanelUpdate !== 'boolean')
    throw new Error('allowPanelUpdate must be true or false');
  if (config.dailyRestart !== null && typeof config.dailyRestart !== 'string')
    throw new Error('dailyRestart must be a time of day as "HH:MM", or empty for none');
  const daily = dailyTimeProblem(config.dailyRestart);
  if (daily) throw new Error(`dailyRestart: ${daily}`);
  if (
    !Number.isInteger(config.dailyRestartWarnMinutes) ||
    config.dailyRestartWarnMinutes < 1 ||
    config.dailyRestartWarnMinutes > 30
  )
    throw new Error('dailyRestartWarnMinutes must be a whole number from 1 to 30');
  if (typeof config.dailyRestartSkipWithPlayers !== 'boolean')
    throw new Error('dailyRestartSkipWithPlayers must be true or false');
  if (!(config.saveIntervalMs >= 100 && config.saveIntervalMs <= Number.MAX_SAFE_INTEGER))
    throw new Error('saveIntervalMs must be between 100 and Number.MAX_SAFE_INTEGER');
  if (
    !Number.isSafeInteger(config.backupIntervalMinutes * 60_000) ||
    config.backupIntervalMinutes < 0
  )
    throw new Error(
      'backupIntervalMinutes must be nonnegative and fit in a whole number of milliseconds',
    );
  if (
    !Number.isInteger(config.journalHours) ||
    config.journalHours < 0 ||
    config.journalHours > 720
  )
    throw new Error('journalHours must be a whole number from 0 to 720');
  if (
    !Number.isInteger(config.diskSpaceWarnMb) ||
    config.diskSpaceWarnMb < 0 ||
    config.diskSpaceWarnMb > 10_000_000
  )
    throw new Error('diskSpaceWarnMb must be a whole number of megabytes, 0 for no warning');
  const copyProblem = backupCopyDirProblem(config.backupCopyDir, config.dataDir);
  if (copyProblem) throw new Error(copyProblem);
  if (typeof config.adminSecureCookies !== 'boolean')
    throw new Error('adminSecureCookies must be true or false');
  if (!(config.tickMs >= 10 && config.tickMs <= 1000))
    throw new Error('tickMs must be between 10 and 1000');
  if (config.startCities.length === 0) throw new Error('at least one start city must be defined');
  if (!Number.isInteger(config.accountsPerAddress) || config.accountsPerAddress < 0)
    throw new Error('accountsPerAddress must be a whole number, 0 for no limit');
  if (!Number.isInteger(config.connectionsPerAddress) || config.connectionsPerAddress < 0)
    throw new Error('connectionsPerAddress must be a whole number, 0 for no limit');
  if (config.loginService !== null) {
    const problem = loginServiceProblem(config.loginService);
    if (problem) throw new Error(problem);
    if (!config.loginServiceSecret)
      throw new Error("loginServiceSecret must be set to the login service's secret");
  }
  return config;
}

/** What is wrong with the address given for a login service, if anything. */
export function loginServiceProblem(text: string): string | undefined {
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
    return undefined;
  } catch {
    return `loginService must be the service's address for shards, such as http://127.0.0.1:2600, got "${text}"`;
  }
}

/** Loads `uojs.config.json` from the working directory if it exists, over the defaults. */
export function loadConfig(path = 'uojs.config.json'): Config {
  let overrides: Partial<Config> = {};
  try {
    overrides = JSON.parse(readFileSync(path, 'utf8')) as Partial<Config>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  const config = { ...defaultConfig, ...overrides };
  if (overrides?.contentDir === undefined) {
    const serverDir = fileURLToPath(new URL('../', import.meta.url));
    const content = suggestedContentDir(serverDir);
    if (content !== null) config.contentDir = resolve(serverDir, content);
  }
  return validateConfig(config);
}
