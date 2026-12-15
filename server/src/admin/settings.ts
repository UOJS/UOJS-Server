import { existsSync, readFileSync } from 'node:fs';
import { writeSettingsFile } from '../settings-file.ts';
import { loginServiceProblem, parseEraDataDirs, validateConfig, type Config } from '../config.ts';
import { dailyTimeProblem } from './restarts.ts';

/**
 * The server's settings as the admin panel edits them.
 *
 * Every setting is described once here: what it is called, what values it
 * takes, and whether a change takes effect straight away or only after a
 * restart (ports, folders and the tick length are read once at start-up).
 * The panel builds its form from this list and the server checks every change
 * against it, so the two cannot drift apart.
 *
 * Changes are written to the config file, which only ever holds what differs
 * from the defaults. A setting that needs a restart is saved but the running
 * server keeps its old value, and the panel says so.
 *
 * A shard of a login service a host runs for a customer (`hosted` in its
 * config) has some of them decided by its host: where it listens, the address
 * players are sent to, its login service, and its folders. Those are neither
 * offered nor taken, by the panel, the API or the staff tool alike. A shard
 * its owner's login service runs (`reachFromService`) has where it listens and
 * the address players are sent to from the service's "who logs in", likewise.
 */

export interface SettingSpec {
  key: keyof Config;
  label: string;
  help: string;
  section: 'General' | 'Network' | 'Security' | 'Saving' | 'Game data';
  type: 'text' | 'number' | 'boolean' | 'choice';
  applies: 'now' | 'restart';
  /** Changing it asks for the admin's password again: it affects who can reach or control the server. */
  sensitive?: boolean;
  /**
   * Changing it is as good as an action: it needs whatever that action needs, its power and
   * all, besides the right to change settings.
   */
  asAction?: string;
  /** Only the top of the shard (its Owner, a login service's admin, a key) may change it. */
  ownerOnly?: boolean;
  /** An empty value is allowed and means "none" (null). */
  optional?: boolean;
  choices?: readonly string[];
  min?: number;
  max?: number;
  /** How long a text may be, where the usual 260 characters are too few. */
  maxLength?: number;
  /** For a text with a form of its own: throws, saying what is wrong with it. */
  check?: (text: string) => void;
  /** A secret: never shown, only replaced. Left empty, it stays as it is. */
  secret?: boolean;
  /** On a shard with a login service, the service's setting of the same name is the one that counts. */
  loginService?: boolean;
  /**
   * Whether an export of the shard's settings carries it, to set up another shard like this one
   * (settings-transfer.ts): `true`, or why not. `machine`: it belongs to this machine (where it
   * listens, its addresses, its folders, its login service). `shard`: it is this shard's own, such as
   * its name. `secret`: a password or key, never written to a file. Every setting says, so a new one
   * cannot be carried, or left behind, without someone deciding.
   */
  copied: true | 'machine' | 'shard' | 'secret';
}

/** Why a setting is not in an export, as the import's preview says it. */
export const NOT_COPIED: Readonly<Record<Exclude<SettingSpec['copied'], true>, string>> = {
  machine:
    'it belongs to one machine (where it listens, its addresses and folders, its login service)',
  shard: "it is one shard's own",
  secret: 'it is a secret, which is never written to a file',
};

export const SETTINGS: readonly SettingSpec[] = [
  {
    key: 'serverName',
    copied: 'shard',
    label: 'Shard name',
    help: 'Shown in the shard list and the welcome message.',
    section: 'General',
    type: 'text',
    applies: 'now',
  },
  {
    key: 'autoCreateAccounts',
    copied: true,
    loginService: true,
    label: 'Create accounts on first login',
    help: 'When on, logging in with an unknown name makes a new account. Turn off before opening the shard to strangers.',
    section: 'General',
    type: 'boolean',
    applies: 'now',
  },
  {
    key: 'lookForUpdates',
    copied: true,
    label: 'Look for updates',
    help: 'Says on the Overview when there is a newer UOJS. The list of versions is read from GitHub when an admin opens it, about every six hours. Nothing about this server is sent, and nothing is installed.',
    section: 'General',
    type: 'boolean',
    applies: 'now',
  },
  {
    key: 'allowPanelUpdate',
    // Whether this machine's UOJS folder may be updated from a panel is for its owner to decide.
    copied: 'machine',
    label: 'Allow updates from the panel',
    help: "Offers Update now on the Overview when there is a newer UOJS, for a copy got with Git: it backs up the world, updates the UOJS folder, installs what the new version needs and restarts after a countdown that warns the players. Only the shard's Owner may use it, or change this. Turn it off to update only by hand.",
    section: 'General',
    type: 'boolean',
    applies: 'now',
    sensitive: true,
    ownerOnly: true,
  },
  {
    key: 'dailyRestart',
    copied: true,
    label: 'Restart every day at',
    help: "A time of day as HH:MM, such as 05:00, by this machine's own clock: the shard saves and restarts then each day, after warning the players in the game. Leave empty for none.",
    section: 'General',
    type: 'text',
    optional: true,
    applies: 'now',
    sensitive: true,
    asAction: '/api/server/restart',
    check: (text) => {
      const problem = dailyTimeProblem(text);
      if (problem) throw new Error(problem);
    },
  },
  {
    key: 'dailyRestartWarnMinutes',
    copied: true,
    label: 'Warn of the daily restart (minutes)',
    help: 'How long before the daily restart players are first told of it. They are told again as it comes: at 2 and 1 minutes, then 30 and 10 seconds.',
    section: 'General',
    type: 'number',
    min: 1,
    max: 30,
    applies: 'now',
    sensitive: true,
    asAction: '/api/server/restart',
  },
  {
    key: 'dailyRestartSkipWithPlayers',
    copied: true,
    label: 'Skip the daily restart while players are on',
    help: 'When on, a day the countdown is due with players in the game has no restart: it waits for the next day.',
    section: 'General',
    type: 'boolean',
    applies: 'now',
    sensitive: true,
    asAction: '/api/server/restart',
  },
  {
    key: 'logLevel',
    copied: true,
    label: 'Log detail',
    help: 'Which messages are printed and written to the log files.',
    section: 'General',
    type: 'choice',
    choices: ['debug', 'info', 'warn', 'error', 'silent'],
    applies: 'now',
  },

  {
    key: 'host',
    copied: 'machine',
    label: 'Game address to listen on',
    help: '127.0.0.1 accepts players on this computer only; 0.0.0.0 accepts them from the network.',
    section: 'Network',
    type: 'text',
    applies: 'restart',
    sensitive: true,
  },
  {
    key: 'port',
    copied: 'machine',
    label: 'Game port',
    help: 'Login and game traffic share it. 2593 is the usual one.',
    section: 'Network',
    type: 'number',
    min: 1,
    max: 65535,
    applies: 'restart',
    sensitive: true,
  },
  {
    key: 'publicAddress',
    copied: 'machine',
    label: 'Address given to clients',
    help: 'The IPv4 address players are told to connect to after choosing the shard.',
    section: 'Network',
    type: 'text',
    applies: 'now',
    // Clients send the account's name and password to wherever this says: whoever sets it decides who is given them.
    sensitive: true,
  },
  {
    key: 'adminHost',
    copied: 'machine',
    label: 'Admin panel address to listen on',
    help: 'Keep 127.0.0.1 unless the panel sits behind something that adds encryption.',
    section: 'Network',
    type: 'text',
    applies: 'restart',
    sensitive: true,
  },
  {
    key: 'adminPort',
    copied: 'machine',
    label: 'Admin panel port',
    help: 'Leave empty to turn the panel off at the next restart.',
    section: 'Network',
    type: 'number',
    min: 1,
    max: 65535,
    optional: true,
    applies: 'restart',
    sensitive: true,
  },
  {
    key: 'webProxy',
    copied: 'machine',
    label: 'Trusted web proxy',
    help: 'The proxy in front of the admin panel and the API, such as one that adds encryption: its address (127.0.0.1 if it runs on this machine), or several separated by commas. Requests through it are taken to come from the address it names, so that limits and the record of who did what see each person. Leave empty without one: then nobody can claim another address.',
    section: 'Network',
    type: 'text',
    optional: true,
    applies: 'now',
    sensitive: true,
  },
  {
    key: 'apiHost',
    copied: 'machine',
    label: 'API address to listen on',
    help: 'For outside applications. Keep 127.0.0.1 unless the API sits behind something that adds encryption.',
    section: 'Network',
    type: 'text',
    applies: 'restart',
    sensitive: true,
  },
  {
    key: 'apiPort',
    copied: 'machine',
    label: 'API port',
    help: 'Leave empty to keep the API off. Keys for it are made in the API section.',
    section: 'Network',
    type: 'number',
    min: 1,
    max: 65535,
    optional: true,
    applies: 'restart',
    sensitive: true,
  },
  {
    key: 'loginService',
    copied: 'machine',
    label: 'Login service',
    help: 'The login service this shard shares its accounts and firewall with, as its address for shards (http://127.0.0.1:2600). Players log in to it and pick a shard. Leave empty for a shard that keeps its own accounts. See https://uojs.dev/docs/running/login-service.',
    section: 'Network',
    type: 'text',
    optional: true,
    applies: 'restart',
    sensitive: true,
    check: (text) => {
      const problem = loginServiceProblem(text);
      if (problem) throw new Error('give the address, such as http://127.0.0.1:2600');
    },
  },
  {
    key: 'loginServiceSecret',
    copied: 'secret',
    label: 'Login service secret',
    help: "The login service's secret (its login.config.json has it), which it lets shards in by.",
    section: 'Network',
    type: 'text',
    optional: true,
    applies: 'restart',
    sensitive: true,
    secret: true,
  },

  {
    key: 'accountsPerAddress',
    copied: true,
    loginService: true,
    label: 'New accounts per address',
    help: 'How many accounts may be made from one address, counting each account by the address it first logged in from. 0 for no limit. Logins from the computer the server runs on are under no limit.',
    section: 'Security',
    type: 'number',
    min: 0,
    max: 1000,
    applies: 'now',
  },
  {
    key: 'connectionsPerAddress',
    copied: true,
    label: 'Connections per address',
    help: 'How many connections one address may have open at once, and a third of how many it may open in ten seconds; more are turned away as they connect. 0 for no limit.',
    section: 'Security',
    type: 'number',
    min: 0,
    max: 1000,
    applies: 'now',
  },
  {
    key: 'throttleFailedLogins',
    copied: true,
    label: 'Slow down failed logins',
    help: 'After a wrong password from an address, its next login waits: 2 seconds, then 10 after three, 20 after five, a minute after ten, five minutes after fifteen. Forgotten after an hour without one.',
    section: 'Security',
    type: 'boolean',
    applies: 'now',
  },
  {
    key: 'requireClientEncryption',
    copied: true,
    label: 'Require client encryption',
    help: "Turns away clients without the official client's encryption: ClassicUO, and patched clients. When off, clients with it and without it both log in. Encryption keeps passwords from being read on the way; a client without it sends them as they are. On a shard that shares a login service, this is for the clients sent to it; the service says for itself at the login.",
    section: 'Security',
    type: 'boolean',
    applies: 'now',
  },
  {
    key: 'addressLimitExempt',
    copied: true,
    label: 'Addresses under no limit',
    help: 'Addresses, blocks (10.0.0.0/8) or patterns (192.168.*) that many players share, such as a proxy, separated by commas. They are under no limit on accounts or connections.',
    section: 'Security',
    type: 'text',
    optional: true,
    applies: 'now',
  },

  {
    key: 'saveIntervalMs',
    copied: true,
    label: 'Write changes every (ms)',
    help: 'How often changed records are written to the world database. A crash loses at most this much.',
    section: 'Saving',
    type: 'number',
    min: 100,
    max: 600_000,
    applies: 'now',
  },
  {
    key: 'backupIntervalMinutes',
    copied: true,
    label: 'Back up every (minutes)',
    help: '0 turns scheduled backups off.',
    section: 'Saving',
    type: 'number',
    min: 0,
    max: 10_080,
    applies: 'now',
  },
  {
    key: 'backupsToKeep',
    copied: true,
    label: 'Backups to keep',
    help: 'Older ones are deleted when a new one is made; within the time changes are kept for, one in each six hours is kept too.',
    section: 'Saving',
    type: 'number',
    min: 1,
    max: 1000,
    applies: 'now',
  },
  {
    key: 'backupCopyDir',
    copied: 'machine',
    label: 'Copy backups to',
    help: "A second folder each backup is copied to as it is made, best on another drive or a folder that is synced elsewhere (OneDrive, Dropbox): a dead disk then does not take the backups with the world. The copies go in a folder named for the shard and its id, and as many are kept there as here. A path that does not start at a drive or a slash is taken from the server's folder; it cannot be inside the data folder. Leave empty for none.",
    section: 'Saving',
    type: 'text',
    optional: true,
    applies: 'now',
    // It sends the whole world elsewhere: it needs the password, and the right to make backups.
    sensitive: true,
    asAction: '/api/backup',
  },
  {
    key: 'diskSpaceWarnMb',
    copied: true,
    label: 'Warn when free space is under (MB)',
    help: 'The panel warns, on every page, when the drive the world is on has less room than this, or less than three backups need. A full disk makes saves and backups fail. 0 turns the warning off.',
    section: 'Saving',
    type: 'number',
    min: 0,
    max: 10_000_000,
    applies: 'now',
  },
  {
    key: 'journalHours',
    copied: true,
    label: 'Keep changes for (hours)',
    help: 'How far back the world can be started from any minute, and staff can look back at what a character had. 0 turns this off.',
    section: 'Saving',
    type: 'number',
    min: 0,
    max: 720,
    applies: 'restart',
  },

  {
    key: 'uoDataDir',
    copied: 'machine',
    label: 'Client data folder',
    help: 'The folder holding tiledata.mul and the map files. Without it there is no collision and no map.',
    section: 'Game data',
    type: 'text',
    optional: true,
    applies: 'restart',
  },
  {
    key: 'eraDataDirs',
    copied: 'machine',
    label: 'Client data folders by era',
    help: 'For worlds that keep client data of more than one time: an era and its folder as era=folder, joined by semicolons, for example "aos=D:\\UO\\AOS; ml=D:\\UO\\ML". The eras are t2a, uor, td, lbr, aos, se, ml, sa, hs, tol and ej. The world is read from the folder of its era, or of the latest era before it that has one; where none has, from the client data folder above. Players need the same files.',
    section: 'Game data',
    type: 'text',
    optional: true,
    applies: 'restart',
    maxLength: 2000,
    check: (text) => void parseEraDataDirs(text),
  },
  {
    key: 'gameScriptsDir',
    copied: 'machine',
    label: "The game's scripts",
    help: 'Holds the game\'s own systems as scripts: spells, skills, shops, townsfolk, staff commands. A path that does not start at a drive or a slash is taken from the server\'s folder. Use "Reload scripts" to read it again.',
    section: 'Game data',
    type: 'text',
    optional: true,
    applies: 'now',
    // Scripts are code the server runs: where they are read from decides who controls it.
    sensitive: true,
  },
  {
    key: 'scriptsDir',
    copied: 'machine',
    label: 'Scripts folder',
    help: 'Holds the scripts for creatures and items. Use "Reload scripts" to read it again without a restart.',
    section: 'Game data',
    type: 'text',
    optional: true,
    applies: 'now',
    sensitive: true,
  },
  {
    key: 'contentDir',
    copied: 'machine',
    label: 'Content folder',
    help: 'Holds the game data: its creatures, crafts, towns, spawns and decoration. Read again as soon as it is changed; "Reload content" reads it again after its files change.',
    section: 'Game data',
    type: 'text',
    optional: true,
    applies: 'now',
  },
  {
    key: 'tickMs',
    copied: true,
    label: 'Game tick (ms)',
    help: 'Length of one tick of the game loop.',
    section: 'Game data',
    type: 'number',
    min: 10,
    max: 1000,
    applies: 'restart',
  },
];

const BY_KEY = new Map(SETTINGS.map((spec) => [spec.key as string, spec]));

/**
 * The settings a host decides for a shard it runs for a customer. The game
 * port is among them: the shard does not know which ports its host lets
 * players reach, and one saved on a port that is not the host's would not be
 * started again, with its settings out of reach to put it right.
 */
export const HOST_SETTINGS: ReadonlySet<keyof Config> = new Set<keyof Config>([
  'host',
  'port',
  'publicAddress',
  'adminHost',
  'adminPort',
  'webProxy',
  'apiHost',
  'apiPort',
  'loginService',
  'loginServiceSecret',
  'uoDataDir',
  'eraDataDirs',
  'gameScriptsDir',
  'scriptsDir',
  'contentDir',
  'lookForUpdates',
  // The host updates the UOJS it runs.
  'allowPanelUpdate',
  // The host's machine: its folders and its disk are the host's to watch.
  'backupCopyDir',
  'diskSpaceWarnMb',
]);

/** What the login service that runs a shard says of it, where it is reached from the service's own choice (`reachFromService`). */
export const SERVICE_REACH_SETTINGS: ReadonlySet<keyof Config> = new Set<keyof Config>([
  'host',
  'publicAddress',
]);

/**
 * A shard's own panel and API, which a shard on a login service does not
 * open (server.ts): the service's panel and API cover every shard, and are
 * set on the service's page.
 */
export const OWN_PANEL_SETTINGS: ReadonlySet<keyof Config> = new Set<keyof Config>([
  'adminHost',
  'adminPort',
  'webProxy',
  'apiHost',
  'apiPort',
  'lookForUpdates',
  // The login service updates the UOJS folder, and starts its shards again.
  'allowPanelUpdate',
]);

export class SettingsError extends Error {}

/** Words as a sentence: a capital first, a stop last. */
const sentence = (words: string): string =>
  `${words.charAt(0).toUpperCase()}${words.slice(1)}${/[.!?]$/.test(words) ? '' : '.'}`;

/** Checks one submitted value against its description and returns it in the form the config holds. */
function parse(spec: SettingSpec, value: unknown): unknown {
  const empty = value === null || value === undefined || value === '';
  if (empty) {
    if (spec.optional) return null;
    throw new SettingsError(`${spec.label} cannot be empty.`);
  }
  if (spec.type === 'boolean') {
    if (typeof value !== 'boolean') throw new SettingsError(`${spec.label} must be on or off.`);
    return value;
  }
  if (spec.type === 'number') {
    const number = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(number)) throw new SettingsError(`${spec.label} must be a whole number.`);
    if (
      (spec.min !== undefined && number < spec.min) ||
      (spec.max !== undefined && number > spec.max)
    ) {
      throw new SettingsError(`${spec.label} must be between ${spec.min} and ${spec.max}.`);
    }
    return number;
  }
  if (typeof value !== 'string') throw new SettingsError(`${spec.label} must be text.`);
  const text = value.trim();
  if (text.length > (spec.maxLength ?? 260) || /[\u0000-\u001f]/.test(text))
    throw new SettingsError(`${spec.label} is not valid.`);
  try {
    spec.check?.(text);
  } catch (error) {
    throw new SettingsError(`${spec.label}: ${(error as Error).message}.`);
  }
  if (spec.type === 'choice' && !spec.choices?.includes(text))
    throw new SettingsError(`${spec.label} must be one of: ${spec.choices?.join(', ')}.`);
  return text;
}

export class ConfigStore {
  /** Values saved for the next restart, by key. */
  private readonly waiting = new Map<string, unknown>();

  /** The configuration the running server is using. Settings that apply now are changed on it in place. */
  readonly live: Config;
  /** The config file, or undefined when the server was started without one (changes then last until restart). */
  readonly path: string | undefined;
  /** Called for each setting that was changed on the running server. */
  private readonly applied: (key: keyof Config) => void;

  constructor(
    live: Config,
    path: string | undefined,
    applied: (key: keyof Config) => void = () => undefined,
  ) {
    this.live = live;
    this.path = path;
    this.applied = applied;
  }

  /** Whether a host runs the shard for a customer, and so decides some of its settings. */
  get hosted(): boolean {
    return this.live.hosted === true;
  }

  /** Whether its login service says where players reach it. */
  get reachFromService(): boolean {
    return this.live.reachFromService === true && !this.hosted;
  }

  /** Whether it runs on a login service, whose panel and API it uses instead of its own. */
  get onService(): boolean {
    return !!this.live.loginService;
  }

  /**
   * The settings offered: all of them, but for those a hosted shard's host, or
   * the service that runs it, decides, and its own panel's and API's on a
   * login service.
   */
  offered(): readonly SettingSpec[] {
    if (this.hosted) return SETTINGS.filter((spec) => !HOST_SETTINGS.has(spec.key));
    if (!this.reachFromService && !this.onService) return SETTINGS;
    return SETTINGS.filter(
      (spec) =>
        !(this.reachFromService && SERVICE_REACH_SETTINGS.has(spec.key)) &&
        !(this.onService && OWN_PANEL_SETTINGS.has(spec.key)),
    );
  }

  /** Every setting offered, with its value as it may be shown: a secret only as whether it is set. */
  shown(): { values: Record<string, unknown>; secretsSet: string[] } {
    const all = this.values();
    const values: Record<string, unknown> = {};
    const secretsSet: string[] = [];
    for (const spec of this.offered()) {
      if (spec.secret) {
        if (all[spec.key]) secretsSet.push(spec.key);
        values[spec.key] = null;
      } else values[spec.key] = all[spec.key];
    }
    return { values, secretsSet };
  }

  /** Every setting's value: what the server is running with, or what is saved for the next restart. */
  values(): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    for (const spec of SETTINGS)
      values[spec.key] = this.waiting.has(spec.key)
        ? this.waiting.get(spec.key)
        : this.live[spec.key];
    return values;
  }

  get pendingRestart(): string[] {
    return [...this.waiting.keys()];
  }

  /** Whether any of these settings needs the admin's password again. */
  touchesSensitive(changes: Record<string, unknown>): boolean {
    return Object.keys(changes).some((key) => BY_KEY.get(key)?.sensitive === true);
  }

  /** The labels of those of these settings only the top of the shard may change. */
  ownerOnlyIn(changes: Record<string, unknown>): string[] {
    return Object.keys(changes)
      .map((key) => BY_KEY.get(key))
      .filter((spec) => spec?.ownerOnly === true)
      .map((spec) => spec!.label);
  }

  /** The actions that these changes are as good as, whose permissions they need too. */
  actionsOf(changes: Record<string, unknown>): string[] {
    // Only a real change: one sent as it already is (blank for none, say) needs nothing more, and
    // is taken out of the changes here, so that it is never written later, when it might not be
    // as it is now (after the password is asked for), without what it needs.
    const values = this.values();
    const blank = (value: unknown): boolean => value === '' || value == null;
    for (const [key, value] of Object.entries(changes))
      if (
        BY_KEY.get(key)?.asAction !== undefined &&
        (value === values[key] || (blank(value) && blank(values[key])))
      )
        delete changes[key];
    const paths = Object.keys(changes).map((key) => BY_KEY.get(key)?.asAction);
    return [...new Set(paths.filter((path) => path !== undefined))];
  }

  /** Why a setting is not changed here, whatever to: one its host, or its login service, decides. */
  private notHere(spec: SettingSpec): string | undefined {
    if (this.hosted && HOST_SETTINGS.has(spec.key))
      return `${spec.label} is not changed here: your host decides it.`;
    if (this.reachFromService && SERVICE_REACH_SETTINGS.has(spec.key))
      return `${spec.label} is not changed here: it follows "Who logs in" on the login service's page.`;
    if (this.onService && OWN_PANEL_SETTINGS.has(spec.key))
      return `${spec.label} is not used on a shard of a login service: the service's panel and API cover every shard, and are set on its page.`;
    return undefined;
  }

  /**
   * What taking in the settings of another shard's export would change here, each checked on its
   * own (settings-transfer.ts): those that would change, with their value now and to come; those
   * the same already; and those not taken, with why. Nothing is changed.
   */
  importPlan(values: Record<string, unknown>): {
    changes: {
      key: string;
      label: string;
      from: unknown;
      to: unknown;
      applies: 'now' | 'restart';
    }[];
    same: string[];
    refused: { key: string; label: string; reason: string }[];
  } {
    const now = this.values();
    const parsed = new Map<SettingSpec, unknown>();
    const same: string[] = [];
    const refused: { key: string; label: string; reason: string }[] = [];
    for (const [key, value] of Object.entries(values)) {
      const spec = BY_KEY.get(key);
      if (!spec) {
        refused.push({
          key,
          label: key,
          reason: `"${key}" is no setting of this UOJS: the file may be from a newer one.`,
        });
        continue;
      }
      if (spec.copied !== true) {
        refused.push({
          key,
          label: spec.label,
          reason: `${spec.label} is never taken in: ${NOT_COPIED[spec.copied]}.`,
        });
        continue;
      }
      const here = this.notHere(spec);
      if (here) {
        refused.push({ key, label: spec.label, reason: here });
        continue;
      }
      try {
        const next = parse(spec, value);
        // A setting never set, or empty, is none (null) as much as one set to none.
        const was = now[key] === undefined || now[key] === '' ? null : now[key];
        if (next === was) same.push(spec.label);
        else parsed.set(spec, next);
      } catch (error) {
        refused.push({ key, label: spec.label, reason: (error as Error).message });
      }
    }

    // What the server checks of its settings together (validateConfig): each change that fails by
    // itself is left out, then what is left is checked as one.
    const fails = (changed: Iterable<[SettingSpec, unknown]>): string | undefined => {
      const next = { ...this.live, ...now } as Record<string, unknown>;
      for (const [spec, value] of changed) next[spec.key] = value;
      try {
        validateConfig(next as unknown as Config);
        return undefined;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    };
    if (fails(parsed)) {
      for (const [spec, value] of [...parsed]) {
        const problem = fails([[spec, value]]);
        if (!problem) continue;
        parsed.delete(spec);
        refused.push({
          key: spec.key,
          label: spec.label,
          reason: `${spec.label}: ${sentence(problem)}`,
        });
      }
      const together = fails(parsed);
      if (together) {
        for (const spec of parsed.keys())
          refused.push({
            key: spec.key,
            label: spec.label,
            reason: `${spec.label}: ${sentence(together)}`,
          });
        parsed.clear();
      }
    }
    return {
      changes: [...parsed].map(([spec, to]) => ({
        key: spec.key,
        label: spec.label,
        from: now[spec.key],
        to,
        applies: spec.applies,
      })),
      same,
      refused,
    };
  }

  /** Checks and saves a set of changes. Nothing is changed unless all of them are valid. */
  update(changes: Record<string, unknown>): { now: string[]; afterRestart: string[] } {
    const parsed = new Map<SettingSpec, unknown>();
    for (const [key, value] of Object.entries(changes)) {
      const spec = BY_KEY.get(key);
      if (!spec) throw new SettingsError(`"${key}" is not a setting.`);
      const here = this.notHere(spec);
      if (here) throw new SettingsError(here);
      // A secret is never shown, so one left empty is one left as it is.
      if (spec.secret && (value === null || value === undefined || value === '')) continue;
      const next = parse(spec, value);
      if (next !== this.values()[key]) parsed.set(spec, next);
    }

    const next = { ...this.live, ...this.values() } as Record<string, unknown>;
    for (const [spec, value] of parsed) next[spec.key] = value;
    try {
      validateConfig(next as unknown as Config);
    } catch (error) {
      throw new SettingsError(error instanceof Error ? error.message : String(error));
    }

    this.writeFile(Object.fromEntries([...parsed].map(([spec, value]) => [spec.key, value])));
    const result = { now: [] as string[], afterRestart: [] as string[] };
    for (const [spec, value] of parsed) {
      if (spec.applies === 'now') {
        (this.live as unknown as Record<string, unknown>)[spec.key] = value;
        this.applied(spec.key);
        result.now.push(spec.label);
      } else {
        // Saved, but if it has been set back to what is running there is nothing left to wait for.
        if (value === this.live[spec.key]) this.waiting.delete(spec.key);
        else this.waiting.set(spec.key, value);
        result.afterRestart.push(spec.label);
      }
    }
    return result;
  }

  /** Merges changes into the config file, leaving everything else in it as it was. */
  private writeFile(changes: Record<string, unknown>): void {
    if (!this.path || Object.keys(changes).length === 0) return;
    const current = existsSync(this.path)
      ? (JSON.parse(readFileSync(this.path, 'utf8')) as Record<string, unknown>)
      : {};
    writeSettingsFile(this.path, { ...current, ...changes });
  }
}
