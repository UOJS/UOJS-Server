import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { randomBytes } from 'node:crypto';
import type { LogLevel } from '../log.ts';
import { writeSettingsFile } from '../settings-file.ts';

/** The login service's settings, read from `login.config.json` (see https://uojs.dev/docs/running/login-service). */
export interface LoginConfig {
  /** Interface players' clients log in on. Keep 127.0.0.1 until the shards are ready to be exposed. */
  host: string;
  /** Port players' clients log in on: the one they already use, 2593 as a rule. 0 picks a free port. */
  port: number;
  /**
   * The address players are sent to for the shards this service makes and
   * runs: 127.0.0.1 for this computer, its address on the network, or the one
   * the internet sees. Those shards listen where the service does, and take
   * both when they start (login/shard-manager.ts).
   */
  publicAddress: string;
  /** Interface the shards reach the service on. It speaks plain HTTP: keep it on this machine or a private network. */
  serviceHost: string;
  /** Port the shards reach the service on. 0 picks a free port. */
  servicePort: number;
  /** What the shards must show to be let in. Left out, one is made and written to the config file. */
  secret: string;
  /** Where its accounts, backups and log are kept. */
  dataDir: string;
  /** Create an account the first time an unknown name logs in. Turn off before going public. */
  autoCreateAccounts: boolean;
  /** New accounts one address may make; 0 for no limit. This machine's own address is under none. */
  accountsPerAddress: number;
  /** Connections one address may have open to the service at once; 0 for no limit. */
  connectionsPerAddress: number;
  /** Each failed login from an address makes the next one from there wait, longer the more there are. */
  throttleFailedLogins: boolean;
  /** Addresses, blocks or patterns under no limit on accounts or connections, separated by commas. */
  addressLimitExempt: string;
  /** The proxy in front of the panel and the API: addresses, blocks or patterns, separated by commas (as a shard's). */
  webProxy: string;
  /** Turns away clients without the official client's encryption, at the login. */
  requireClientEncryption: boolean;
  /** How often a backup copy of the accounts is made, in minutes. 0 turns backups off. */
  backupIntervalMinutes: number;
  /** How many backup copies to keep. */
  backupsToKeep: number;
  /** Warns when the drive its data folder is on has fewer megabytes free than this, or less than three backups need. 0 for no warning. */
  diskSpaceWarnMb: number;
  /** Port of the admin panel that covers every shard, or null to leave it off. */
  panelPort: number | null;
  /** Interface the panel listens on. Keep 127.0.0.1 unless it sits behind something that adds TLS. */
  panelHost: string;
  /** Require an HTTPS browser origin and Secure session cookies behind a TLS proxy. */
  panelSecureCookies: boolean;
  /** Port of the API for outside applications that covers every shard, or null to leave it off. */
  apiPort: number | null;
  /** Interface the API listens on. */
  apiHost: string;
  /** Where the shards the service makes and runs are kept, a folder each, from the server folder. */
  shardsDir: string;
  /** Looks on GitHub for newer versions of UOJS, when an admin opens the panel. */
  lookForUpdates: boolean;
  /** Lets the service's admins update UOJS from its panel (Update now), where it was cloned with Git. */
  allowPanelUpdate: boolean;
  logLevel: LogLevel;
}

/**
 * The service's settings its admins may change on the panel: each is written
 * to the config file, and applies at once or (`restart`) when the service is
 * restarted. The rest (the shards' port, folders, the secret) are changed in
 * the file, and read when the service starts.
 */
export const LOGIN_SETTINGS: readonly {
  key: keyof LoginConfig;
  label: string;
  help: string;
  /** What a hosted service's admins are told instead, where the help speaks of the config file. */
  hostedHelp?: string;
  type: 'boolean' | 'number' | 'text';
  /** A number's least (0 where not said): the panel checks it before sending, the service again. */
  min?: number;
  /** A number's most (1,000,000 where not said). */
  max?: number;
  /** May be left empty, for null: a port so left is off. */
  optional?: true;
  /** Read when the service starts: saved, and taken up when it is restarted. */
  restart?: true;
}[] = [
  {
    key: 'host',
    label: 'Where players log in',
    help: '127.0.0.1 for this computer only; 0.0.0.0 for every network it is on. Takes effect when the service is restarted.',
    type: 'text',
    restart: true,
  },
  {
    key: 'publicAddress',
    label: 'Address players are sent to',
    help: "Where the shards this service runs are reached: 127.0.0.1 for this computer, this machine's address on the network, or the address the internet sees it at. Takes effect when the service is restarted, which restarts those shards.",
    type: 'text',
    restart: true,
  },
  {
    key: 'port',
    label: 'Login port',
    help: "The port players' clients log in on: 2593 as a rule. Takes effect when the service is restarted.",
    type: 'number',
    min: 1,
    max: 65535,
    restart: true,
  },
  {
    key: 'panelHost',
    label: 'Admin panel address',
    help: 'Where this panel listens: 127.0.0.1 for this computer only; 0.0.0.0 for every network it is on, best behind something that adds encryption. Takes effect when the service is restarted.',
    type: 'text',
    restart: true,
  },
  {
    key: 'panelPort',
    label: 'Admin panel port',
    help: "This panel's port. Takes effect when the service is restarted: then open the panel at the new port.",
    type: 'number',
    min: 1,
    max: 65535,
    restart: true,
  },
  {
    key: 'apiHost',
    label: 'API address',
    help: 'Where the API for outside applications listens, for every shard: 127.0.0.1 for this computer only; 0.0.0.0 for every network it is on. Takes effect when the service is restarted.',
    type: 'text',
    restart: true,
  },
  {
    key: 'apiPort',
    label: 'API port',
    help: 'Leave empty to keep the API off. Takes effect when the service is restarted.',
    type: 'number',
    min: 1,
    max: 65535,
    optional: true,
    restart: true,
  },
  {
    key: 'autoCreateAccounts',
    label: 'Create accounts on first login',
    help: 'When on, logging in with an unknown name makes a new account, for every shard. Turn off before opening the shards to strangers.',
    type: 'boolean',
  },
  {
    key: 'accountsPerAddress',
    label: 'New accounts per address',
    help: 'How many accounts may be made from one address, counting each by the address it first logged in from. 0 for no limit.',
    type: 'number',
  },
  {
    key: 'connectionsPerAddress',
    label: 'Connections per address',
    help: 'How many connections one address may have open to the login service at once, and a third of how many it may open in ten seconds. 0 for no limit.',
    type: 'number',
  },
  {
    key: 'throttleFailedLogins',
    label: 'Slow down failed logins',
    help: 'After a wrong password from an address, its next login waits, longer the more there are.',
    type: 'boolean',
  },
  {
    key: 'addressLimitExempt',
    label: 'Addresses under no limit',
    help: 'Addresses, blocks (10.0.0.0/8) or patterns (192.168.*) under no limit on accounts or connections, separated by commas.',
    type: 'text',
  },
  {
    key: 'webProxy',
    label: 'Trusted web proxy',
    help: 'The proxy in front of the admin panel and the API, such as one that adds encryption: its address (127.0.0.1 if it runs on this machine), or several separated by commas. Requests through it are taken to come from the address it names, so that limits and the record of who did what see each person. Leave empty without one.',
    type: 'text',
  },
  {
    key: 'requireClientEncryption',
    label: 'Require client encryption',
    help: "Turns away clients without the official client's encryption (ClassicUO, patched clients) at the login. When off, both log in. Each shard says for itself whether it requires it of the clients sent to it.",
    type: 'boolean',
  },
  {
    key: 'backupsToKeep',
    label: 'Backups to keep',
    help: 'How many backup copies of the accounts to keep, 1 or more. backupIntervalMinutes in the config file says how often one is made; 0 there makes none.',
    hostedHelp:
      'How many backup copies of the accounts to keep, 1 or more. How often one is made is for your host to say.',
    type: 'number',
    min: 1,
  },
  {
    key: 'diskSpaceWarnMb',
    label: 'Warn when free space is under (MB)',
    help: 'This page warns when the drive the accounts are on has less room than this, or less than three backups need. Each shard warns of its own drive on its own pages. 0 turns the warning off.',
    type: 'number',
    max: 10_000_000,
  },
  {
    key: 'lookForUpdates',
    label: 'Look for updates',
    help: 'Says on the Login service page and each shard’s Overview when there is a newer UOJS. The list of versions is read from GitHub when an admin opens one of them, about every six hours. Nothing about this server is sent, and nothing is installed.',
    type: 'boolean',
  },
  {
    key: 'allowPanelUpdate',
    label: 'Allow updates from the panel',
    help: 'Offers Update now on this page when there is a newer UOJS, for a copy got with Git: it backs up every shard, updates the UOJS folder, installs what the new version needs and starts everything again after a countdown that warns the players. Turn it off to update only by hand.',
    type: 'boolean',
  },
];

export const defaultLoginConfig: LoginConfig = {
  host: '127.0.0.1',
  port: 2593,
  publicAddress: '127.0.0.1',
  serviceHost: '127.0.0.1',
  servicePort: 2600,
  secret: '',
  dataDir: 'login-data',
  autoCreateAccounts: true,
  accountsPerAddress: 1,
  connectionsPerAddress: 10,
  throttleFailedLogins: true,
  addressLimitExempt: '',
  webProxy: '',
  requireClientEncryption: false,
  backupIntervalMinutes: 60,
  backupsToKeep: 5,
  diskSpaceWarnMb: 2048,
  panelPort: null,
  panelHost: '127.0.0.1',
  panelSecureCookies: false,
  apiPort: null,
  apiHost: '127.0.0.1',
  shardsDir: 'shards',
  lookForUpdates: true,
  allowPanelUpdate: true,
  logLevel: 'info',
};

/** The ports the panel and the API are given as a rule, kept free for them while they are off. */
export const USUAL_PANEL_PORT = 2594;
export const USUAL_API_PORT = 2595;

/** The shortest secret taken: one a shard could not be made to guess. */
const SHORTEST_SECRET = 16;

export function validateLoginConfig(config: LoginConfig): LoginConfig {
  for (const key of ['port', 'servicePort', 'panelPort', 'apiPort'] as const) {
    const port = config[key];
    if (port === null && (key === 'panelPort' || key === 'apiPort')) continue;
    if (!Number.isInteger(port) || port === null || port < 0 || port > 65535)
      throw new Error(`${key} must be 0-65535, got ${port}`);
  }
  for (const key of ['host', 'publicAddress', 'serviceHost', 'panelHost', 'apiHost'] as const) {
    if (!isIPv4(config[key]))
      throw new Error(`${key} must be an IPv4 address, got "${config[key]}"`);
  }
  if (typeof config.webProxy !== 'string') throw new Error('webProxy must be text');
  if (typeof config.panelSecureCookies !== 'boolean')
    throw new Error('panelSecureCookies must be true or false');
  // Written by hand as "false", it would otherwise count as on.
  if (typeof config.lookForUpdates !== 'boolean')
    throw new Error('lookForUpdates must be true or false');
  if (typeof config.allowPanelUpdate !== 'boolean')
    throw new Error('allowPanelUpdate must be true or false');
  if (config.secret.length < SHORTEST_SECRET)
    throw new Error(`secret must be at least ${SHORTEST_SECRET} characters`);
  for (const key of [
    'accountsPerAddress',
    'connectionsPerAddress',
    'backupIntervalMinutes',
    'backupsToKeep',
    'diskSpaceWarnMb',
  ] as const) {
    if (!Number.isInteger(config[key]) || config[key] < 0)
      throw new Error(`${key} must be a whole number, 0 or more`);
  }
  if (!Number.isSafeInteger(config.backupIntervalMinutes * 60_000))
    throw new Error('backupIntervalMinutes is too large');
  return config;
}

/**
 * Loads `login.config.json` over the defaults. Without a secret, one is made
 * and written to the file, and `madeSecret` says so: the shards need it too.
 */
export function loadLoginConfig(path = 'login.config.json'): {
  config: LoginConfig;
  madeSecret: boolean;
} {
  let overrides: Partial<LoginConfig> = {};
  try {
    overrides = JSON.parse(readFileSync(path, 'utf8')) as Partial<LoginConfig>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  let madeSecret = false;
  if (!overrides.secret) {
    overrides = { ...overrides, secret: randomBytes(24).toString('base64url') };
    writeSettingsFile(path, overrides);
    madeSecret = true;
  }
  return { config: validateLoginConfig({ ...defaultLoginConfig, ...overrides }), madeSecret };
}
