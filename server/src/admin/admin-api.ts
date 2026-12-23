import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import {
  UPDATE_KEPT_COUNT,
  UPDATE_KEPT_REASON,
  askRestore,
  backupsDir,
  listBackups,
  pendingRestore,
  pruneKept,
} from '../storage/backups.ts';
import { MOST_WAITING, type BackupCopies } from '../storage/backup-copies.ts';
import { diskView, isDiskFull, type DiskWatch, type SaveTrouble } from '../storage/disk-space.ts';
import {
  ERAS,
  EraChangeError,
  atLeast,
  eraChangeProblem,
  eraOf,
  inEra,
  isEraKey,
  spanInWords,
  type EraKey,
} from '../world/eras.ts';
import { DEFAULT_MAPS, startCitiesNow } from '../world/definitions.ts';
import {
  SPAWNER_LIMITS,
  checkSpawnerSpec,
  effectiveEntries,
  type SpawnEntry,
  type SpawnerSpec,
} from '../world/spawner-spec.ts';
import { spawnersNear } from '../world/spawner-near.ts';
import { groupsForFile, planGroups, type FileGroup } from './spawner-files.ts';
import type { ApiAccess } from '../api/access.ts';
import type { Being } from '../scripting/api.ts';
import { buildAccessApi } from '../api/access-api.ts';
import { buildOnboardingApi } from './onboarding.ts';
import { buildWindowChecksApi } from './window-checks.ts';
import { buildEffectsApi } from './effects-api.ts';
import { buildDesignsApi } from './designs.ts';
import { commandsRead } from './staff-buttons.ts';
import { buildSupportApi } from './support-api.ts';
import { buildPagesApi } from './pages-api.ts';
import { buildLevelsApi } from './levels-api.ts';
import { buildSettingsTransferApi } from './settings-transfer.ts';
import { banView, buildModerationApi, CHARACTER_HISTORY, historyView } from './moderation-api.ts';
import { cleanReason } from '../accounts/moderation.ts';
import { buildCurrenciesApi } from './currencies-api.ts';
import { buildScheduleApi } from './schedule-api.ts';
import { buildWindowsApi } from './windows-api.ts';
import { buildTravelMapApi } from './travel-map-api.ts';
import type { WebhookSender } from '../api/webhooks.ts';
import { clientDataDir } from '../config.ts';
import { artSummary } from '../world/client-art.ts';
import { withClientWords, type ClientWords } from './client-words.ts';
import { pictureOf } from './pictures-thread.ts';
import { translate, type GumpAssets } from '@uojs/protocol/gump-render';
import { windowProblemNow } from '../world/client-folder.ts';
import { clientMetrics } from '../world/client-metrics.ts';
import { havenProblem } from '../world/haven.ts';
import { maginciaOf, maginciaProblem } from '../world/magincia.ts';
import {
  ACCOUNT_KINDS,
  bannedNow,
  type AccountKind,
  type AccountRecord,
} from '../accounts/account-store.ts';
import { addressMatches, validPattern } from '../accounts/security.ts';
import { LoginServiceError } from '../login/protocol.ts';
import {
  noUpdates,
  updateWords,
  updatesFor,
  versionView,
  type UpdateChecker,
  type Updates,
} from '../updates.ts';
import { ReachChecker, reachCheck, reachWords } from '../reach.ts';
import { ROOT, RUNNING } from '../version.ts';
import { SelfUpdate } from '../self-update.ts';
import { buildUpdateApi } from './update-api.ts';
import {
  CountdownError,
  RestartCountdown,
  countdownReason,
  secondsAsked,
  timeInWords,
  type CountdownKind,
  type DailyRestart,
} from './restarts.ts';
import { EVENT_TYPES, matchesType } from '../events.ts';
import type { ServerContext } from '../network/connection.ts';
import { teleport } from '../network/handlers/movement.ts';
import { manaUpdate, skillUpdate, stamUpdate } from '../network/outgoing/combat.ts';
import { armourRating } from '../world/armour.ts';
import { lingerers } from '../world/departure.ts';
import { hide, unhide } from '../world/hiding.ts';
import { systemMessage } from '../network/outgoing/world.ts';
import {
  SCHEMA_VERSION,
  type CheckpointStats,
  type WritingStats,
  type SqliteStore,
} from '../storage/sqlite-store.ts';
import { baseFor, reach } from '../storage/journal.ts';
import { lookBack, type LookedItem } from '../storage/look-back.ts';
import { loadContent, type WeaponDefinition } from '../world/content.ts';
import { wornItem } from '../network/outgoing/items.ts';
import { announceItem, moveGroundItem, removeItem } from '../world/inventory.ts';
import { Layer, type ItemData, type ItemRecord } from '../world/item.ts';
import { isSpellbook, spellList } from '../world/spellbook.ts';
import { sendStatus } from '../world/status.ts';
import { carriedWeight, carryLimit } from '../world/weight.ts';
import { pileOf } from '../world/item-traits.ts';
import { regionOpen } from '../world/law.ts';
import { Mobile, raceOfBody, type CharacterRecord } from '../world/mobile.ts';
import { SKILL_COUNT, SKILL_NAMES } from '../world/skills.ts';
import type { AuditLog, Metrics } from './history.ts';
import { PROFILE_SECONDS } from '../cpu-profile.ts';
import { PROFILER_LIMITS, PROFILER_STORE } from '../profiler.ts';
import { SettingsError, type ConfigStore } from './settings.ts';
import { PackagesError, type SitePackages, type SyncResult } from '../scripting/site-packages.ts';

/**
 * What the admin panel can see and do, as plain functions keyed by path.
 * The HTTP side (sign-in, sessions, origin checks, the audit record) wraps
 * every one of these the same way, in admin-server.ts.
 */

/** Assets with nothing in them: for words alone. */
const NO_PICTURES: GumpAssets = {
  gump: () => undefined,
  item: () => undefined,
  hues: () => undefined,
  font: () => undefined,
};

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Body = Record<string, unknown>;
export type Read = (
  admin: string,
  query: URLSearchParams,
  staff?: StaffPrincipal,
  /** Asked with an API key: its scopes, for a read that answers by them (what the key may do). */
  asked?: Pick<Asked, 'keyScopes'>,
) => unknown;

/** Authorization supplied by the authenticated request, independently of its audit label. */
export interface StaffPrincipal {
  /** Their rank: 0 a player, higher for each access level up. */
  level: number;
  account?: string;
  /** Whether their access level has a permission (accounts/access-levels.ts); every one when not said. */
  may?: (permission: string) => boolean;
}

/** What an action says happened, and anything it hands back besides. Only the message is ever logged. */
export type ActionResult = string | { message: string; data: Record<string, unknown> };

export interface Action {
  /** Asks for the admin's password again. A function decides from what was asked. */
  sensitive?: boolean | ((body: Body) => boolean);
  /** Other actions this one is as good as, from what was asked: their permissions are needed too. */
  alsoNeeds?: (body: Body) => string[];
  /**
   * What changes the rules of the game for everyone, though it asks for no password: it needs a
   * power of its own besides its area (POWER_OF_PATH in accounts/access-levels.ts; a test checks
   * every such action has one).
   */
  adminOnly?: boolean;
  /**
   * The body's `account` names who is given something (a page to answer), not whose account is
   * changed: staff may name one above them there.
   */
  accountIsRecipient?: boolean;
  run(body: Body, admin: string, asked?: Asked): ActionResult | Promise<ActionResult>;
}

/** What an action is told of how it was asked for, beyond who asked. */
export interface Asked {
  /** Asked by the host that runs the shard for a customer, through its login service: never a panel or a key. */
  byHost?: boolean;
  /** The panel session it was asked from, where it was: what ends an account's sessions may spare this one. */
  session?: string;
  staff?: StaffPrincipal;
  /** Asked with an API key: its scopes (api/access.ts). */
  keyScopes?: string[];
}

/** The world database's checkpoints as the Performance page and the API show them; null for a store that keeps none. */
const checkpointsNow = (stats: CheckpointStats | undefined) =>
  stats
    ? {
        apart: stats.running,
        everyMs: stats.running ? stats.everyMs : null,
        runs: stats.runs,
        lastMs: stats.lastMs,
        worstMs: stats.maxMs,
        walPages: stats.walPages,
        copiedPages: stats.copiedPages,
        stopped: stats.stopped ?? null,
      }
    : null;

/** How saves are written to disk, as the Performance page and the API show it; null for a store that does not say. */
const writingNow = (stats: WritingStats | undefined) =>
  stats
    ? {
        apart: stats.running,
        runs: stats.runs,
        lastMs: stats.lastMs,
        worstMs: stats.maxMs,
        stopped: stats.stopped ?? null,
      }
    : null;

/** A moment as a message says it: to the minute, in UTC, since the reader's time zone is not known here. */
const saidMoment = (iso: string): string => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

/**
 * What raising something in the world answers: what was done, and how many
 * things were made by it (`made`), or that it stood already (`already`).
 * The first setup goes by it: a piece that placed nothing is not raised.
 */
function raised(message: string, made: number, already = false): ActionResult {
  return { message, data: { made, ...(already ? { already: true } : {}) } };
}

export interface AdminDeps {
  ctx: ServerContext;
  store: SqliteStore;
  settings: ConfigStore;
  metrics: Metrics;
  audit: AuditLog;
  access: ApiAccess;
  webhooks: WebhookSender;
  /** Script packages from the site, for a shard its owner runs; absent in tests that do not need them. */
  packages?: SitePackages;
  startedAt: number;
  /** Ends every panel session of an account, as after its password or role changes; but for one (`except`), where the one asking keeps theirs. */
  endSessionsOf(account: string, except?: string): void;
  /** Stops the server process, when the server was started in a way that allows it. */
  shutdown: (() => void) | undefined;
  /** Restarts the server: in its process, or as a new one where a login service runs it (main.ts). */
  restart?: (() => void) | undefined;
  /** Run by a login service, which starts it again from its own panel's Login service page. */
  runByService?: boolean;
  /** Looks for newer versions of UOJS, for a shard with no login service to do it. */
  updates?: UpdateChecker | undefined;
  /** Asks uojs.dev whether players can reach this shard's port, when an admin asks. Made here where none is given. */
  reach?: ReachChecker | undefined;
  /** The server's countdown to a restart or shutdown: made here from `restart` and `shutdown` where none is given. */
  countdown?: RestartCountdown;
  /** The server's daily restart, where it has one to show. */
  daily?: DailyRestart;
  /** Updates UOJS from the panel (Update now): kept by the process across restarts within it. Made here where none is given. */
  selfUpdate?: SelfUpdate;
  /** Saves and stops the server, and ends its process to be started again on the new files after an update. */
  exitForUpdate?: (() => void) | undefined;
  /** The room on the world's drive, saves that fail, and backups' copies in a second folder; absent in tests that do not need them. */
  storage?: {
    disk: DiskWatch;
    saveTrouble: SaveTrouble;
    copies: BackupCopies;
  };
}

const MAX_CREATURES_ON_MAP = 3000;
/** What GET /api/accounts' `filter` keeps to, as the Accounts page's chips do. */
const ACCOUNT_FILTERS = ['all', 'online', 'staff', 'banned'] as const;
const POISON_NAMES = ['lesser', 'regular', 'greater', 'deadly', 'lethal'] as const;
/** A buff or debuff icon shown to a player, as their handle tells it (`Being.buffs`). */
type BuffView = Being['buffs'][number];

export function buildApi(deps: AdminDeps): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx, store, settings } = deps;

  // ---- script packages from the site ----------------------------------------
  const sitePackages = (): SitePackages => {
    if (!deps.packages)
      throw new HttpError(404, 'This server does not install packages from the site.');
    return deps.packages;
  };
  /** What the site or the list refuses, said as it said it. */
  const fromSite = async <T>(work: () => T | Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof PackagesError) throw new HttpError(error.status, error.message);
      throw error;
    }
  };
  const synced = (result: SyncResult, none: string): ActionResult => {
    const said: string[] = [];
    if (result.installed.length) said.push(`installed ${result.installed.join(', ')}`);
    if (result.updated.length) said.push(`updated ${result.updated.join(', ')}`);
    if (result.removed.length) said.push(`removed ${result.removed.join(', ')}`);
    if (result.moved.length)
      said.push(`moved ${result.moved.join(', ')} from where the host installed them`);
    const problems = result.problems.map((one) => ` ${one.folder}: ${one.message}`).join('');
    const message = said.length
      ? `Packages ${said.join('; ')}. Scripts read again.${problems}`
      : `${none}${problems}`;
    return { message, data: { ...result } };
  };
  const { world, accounts, npcs, combat, houses, config } = ctx;

  // ---- reading what was sent --------------------------------------------
  const text = (body: Body, key: string): string =>
    typeof body[key] === 'string' ? (body[key] as string).trim() : '';
  const whole = (body: Body, key: string, min: number, max: number, what: string): number => {
    const value = body[key];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      throw new HttpError(400, `${what} must be a whole number from ${min} to ${max}.`);
    }
    return value;
  };
  /** The map asked for (`map`, a number in a body or the query): one the world has open; Felucca (0) if not said. */
  const mapAsked = (value: unknown): number => {
    if (value === undefined || value === null || value === '') return 0;
    const id = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(id) || !world.maps.has(id) || !world.mapOpen(id))
      throw new HttpError(400, `The world has no map ${String(value)} open.`);
    return id;
  };
  const spot = (
    body: Body,
    heightGiven = false,
  ): { map: number; x: number; y: number; z: number } => {
    const id = mapAsked(body['map']);
    const map = world.map(id);
    const x = whole(body, 'x', 0, map.width - 1, 'X');
    const y = whole(body, 'y', 0, map.height - 1, 'Y');
    const ground = world.standableZ(id, x, y);
    if (ground === undefined)
      throw new HttpError(
        400,
        `Nothing can stand at ${x}, ${y}: it is water, a wall or solid rock.`,
      );
    // For a move, a height given (a dungeon level's, from /api/places) picks the floor where a
    // tile has more than one. One where nobody has room to stand (mid-air, inside rock) is not
    // used: the ground there is.
    const asked = body['z'];
    if (!heightGiven || asked === undefined || asked === null) return { map: id, x, y, z: ground };
    if (typeof asked !== 'number' || !Number.isInteger(asked) || asked < -128 || asked > 127)
      throw new HttpError(400, 'Z must be a whole number from -128 to 127.');
    const z = world.canFit(id, x, y, asked) ? asked : ground;
    return { map: id, x, y, z };
  };

  /** A page of the help queue, by its number; and what the help script said of doing something with it. */
  const pageId = (body: Body): number => whole(body, 'id', 1, Number.MAX_SAFE_INTEGER, 'The page');
  const pageDone = (problem: string | undefined, done: string): string => {
    if (problem)
      throw new HttpError(problem === 'That page has been removed.' ? 404 : 400, problem);
    return done;
  };

  // What the login service refuses, or cannot be asked, is said as it said it: a shard sharing its accounts changes them there.
  const reached = async <T>(asked: Promise<T>): Promise<T> => {
    try {
      return await asked;
    } catch (error) {
      if (error instanceof LoginServiceError) throw new HttpError(error.status, error.message);
      throw error;
    }
  };

  // The login service this shard shares its accounts with, if it has one: whether it is connected, and the shards on it.
  const loginService = () => {
    const client = ctx.loginService;
    if (!client) return null;
    return {
      url: client.url,
      connected: client.connected,
      problem: client.connected ? null : (client.problem ?? null),
      shards: client.shards.map((shard) => ({
        ...shard,
        here: shard.name.toLowerCase() === config.serverName.toLowerCase(),
      })),
    };
  };

  // How the version this shard runs stands among the newest: its login service looks, for every shard on it.
  const updates = async (check: boolean): Promise<Updates> => {
    const client = ctx.loginService;
    if (!client)
      return updatesFor(deps.updates, RUNNING.commit, { on: config.lookForUpdates, check });
    try {
      return await client.updates(RUNNING.commit, check);
    } catch (error) {
      if (!(error instanceof LoginServiceError)) throw error;
      return noUpdates(
        'failed',
        error.status === 404
          ? 'the login service runs an older UOJS that does not look for them: stop UOJS and start it again'
          : 'the login service could not be asked',
      );
    }
  };

  // Whether players can reach this shard's port from outside: uojs.dev is asked only when an admin asks.
  const reachChecker = deps.reach ?? new ReachChecker();
  const reachSetup = () => ({
    // A shard the login service runs listens and sends players where the service's settings say.
    of: deps.runByService ? ('service-shard' as const) : ('shard' as const),
    port: ctx.listenPort,
    listensOn: config.host,
    sentTo: config.publicAddress,
  });

  /** Whether whoever asks is at the top of the shard: its Owner, a login service's admin, a key. */
  const atTop = (admin: string, staff?: StaffPrincipal): boolean =>
    (staff?.level ?? ctx.roles.levelOf(admin)) >= ctx.roles.topRank;

  // A restart or shutdown with warning to the players: the server's own, or one made here for a panel without a server.
  const countdown =
    deps.countdown ??
    new RestartCountdown({
      restart: deps.restart,
      shutdown: deps.shutdown,
      tell: (words) => {
        for (const conn of ctx.sessions.values())
          if (conn.mobile) conn.send(systemMessage(words, 0x22));
      },
      emit: (type, data) => world.events.emit(type, data),
      log: ctx.log,
    });
  /** Restarts or shuts the server down, now or after a countdown, as an action asks. */
  const countDown = (kind: CountdownKind, body: Body, actor: string): ActionResult => {
    try {
      const inSeconds = secondsAsked(body['inSeconds']);
      const reason = countdownReason(body['reason']);
      const begun = countdown.start(kind, { inSeconds, reason, by: actor });
      if (!begun)
        return kind === 'restart'
          ? deps.runByService
            ? 'The shard is saving and restarting: its login service starts it again on the files as they are now. The panel comes back in a moment.'
            : 'The server is saving and restarting. The panel will ask you to sign in again in a moment.'
          : 'The server is saving and shutting down. Something outside it has to start it again.';
      return {
        message: `The server ${kind === 'restart' ? 'restarts' : 'shuts down'} in ${timeInWords(inSeconds)}. Players in the game are warned as it comes; it can be cancelled until then.`,
        data: { countdown: begun },
      };
    } catch (error) {
      if (error instanceof CountdownError) throw new HttpError(error.status, error.message);
      throw error;
    }
  };

  /**
   * Each backup's copy in a second folder (Copy backups to): whether one is set, where, how the last
   * copy went, and the copies there. A hosted shard's folder is its host's, on the host's machine:
   * only whether copies are made, and how the last went, are said.
   */
  const copiesView = async () => {
    const copies = deps.storage?.copies;
    const folder = copies?.folder() ?? null;
    const last = copies?.last ?? null;
    const hosted = config.hosted;
    return {
      on: folder !== null,
      folder: hosted ? null : folder,
      settable: !hosted,
      // Why one failed names the host's folders: the host has it in the shard's log.
      last: last && (hosted ? { file: last.file, at: last.at, ok: last.ok } : last),
      files: folder && copies && !hosted ? await copies.list() : [],
      // Backups whose copy failed, held in the backups folder and tried again at the next backup.
      waiting: folder && copies ? copies.waiting() : [],
      // Of those, the older ones let go uncopied while the folder kept failing.
      letGo: folder && copies ? copies.letGo : 0,
      mostWaiting: MOST_WAITING,
    };
  };

  // ---- finding things ---------------------------------------------------
  const accountNamed = (name: string) => {
    const account = accounts.get(name);
    if (!account) throw new HttpError(404, 'There is no such account.');
    return account;
  };
  const ownerOf = (serial: number) =>
    [...accounts.all()].find((account) => account.characters.includes(serial));
  const character = (body: Body): { record: CharacterRecord; mobile: Mobile | undefined } => {
    const serial = typeof body['serial'] === 'number' ? body['serial'] : -1;
    const record = world.characters.get(serial);
    if (!record) throw new HttpError(404, 'There is no such character.');
    const mobile = world.mobiles.get(serial);
    return { record, mobile: mobile && !mobile.npc ? mobile : undefined };
  };
  /** Mondain's Legacy's quest engine (the ml-quests script), for staff's changes to a character's quests. */
  type MlSaved = Readonly<Record<string, unknown>>;
  type MlSave = (props: Record<string, unknown>) => void;
  const mlQuests = () => {
    const ml = world.services.get('ml-quests') as
      | {
          staffQuest(
            serial: number,
            name: string,
            saved: MlSaved,
            save: MlSave,
            change: object,
          ): string | { error: string };
          staffWait(
            serial: number,
            name: string,
            saved: MlSaved,
            save: MlSave,
            quest?: string,
          ): string;
          staffTier(
            serial: number,
            name: string,
            saved: MlSaved,
            save: MlSave,
            change: { quest: string; done: number },
          ): string | { error: string };
          staffChain(
            serial: number,
            name: string,
            saved: MlSaved,
            save: MlSave,
            change: object,
          ): string | { error: string };
        }
      | undefined;
    if (!ml)
      throw new HttpError(
        409,
        "Mondain's Legacy's quests are not offered: the ml-quests script is switched off, or the world is before Mondain's Legacy.",
      );
    return ml;
  };
  /** How what is saved of a character not in the game is written back. */
  const mlSave =
    (record: CharacterRecord): MlSave =>
    (props) => {
      record.props = props;
      world.changes.character(record.serial);
    };
  const connectionOf = (serial: number) =>
    [...ctx.sessions.values()].find((conn) => conn.mobile?.serial === serial);
  const role = (username: string): string => ctx.roles.roleOf(username);
  /** An account as GET /api/accounts lists it. */
  const accountView = (account: AccountRecord) => ({
    username: account.username,
    created: account.created,
    // Banned now: a timed ban whose time has run out is shown lifted. `ban` is who, when, why and until when.
    banned: bannedNow(account, accounts.now()),
    ban: banView(account, accounts.now()),
    warnings: (account.history ?? []).filter((entry) => entry.what === 'warn').length,
    // The key of its access level here, '' for a player; `level` its name and `rank` its place in the order.
    staff: role(account.username),
    level: ctx.roles.levelHeld(account.username).name,
    rank: ctx.roles.levelOf(account.username),
    online: ctx.sessions.has(account.username.toLowerCase()),
    characters: account.characters.flatMap((serial) => {
      const record = serial === null ? undefined : world.characters.get(serial);
      return record ? [{ serial: record.serial, name: record.name }] : [];
    }),
    // What staff keep on it, and where it has logged in from, as ServUO's AccountComment, AccountTag, LoginIPs and IPRestrictions.
    comments: account.comments ?? [],
    tags: account.tags ?? [],
    addresses: account.loginAddresses ?? [],
    restrictions: account.addressRestrictions ?? [],
    address: ctx.sessions.get(account.username.toLowerCase())?.remoteAddress ?? null,
    // Time of Legends' account gold on this shard, in whole gold (a platinum is a billion); null where account gold is not in use.
    gold:
      (world.services.get('account-gold') as { on?(): boolean } | undefined)?.on?.() === true
        ? (account.gold ?? 0)
        : null,
    // Its kind on this shard: full, or endless for Endless Journey's free account, whose limits only a world of Endless Journey or later heeds (the endless-accounts script).
    kind: account.kind ?? 'full',
    // When a character of it was last in the game here (in it, or leaving it), as an ISO time; null if never since this was kept.
    lastSeen: account.lastSeen === undefined ? null : new Date(account.lastSeen).toISOString(),
  });
  /** What whoever asks may do, as their access level says: the request's own, or their account's. */
  const mayOf = (username: string, staff?: StaffPrincipal): ((permission: string) => boolean) =>
    staff?.may ?? ((permission) => ctx.roles.may(username, permission));

  const strings = (body: Body, key: string): string[] => {
    const value = body[key];
    if (!Array.isArray(value) || value.some((v) => typeof v !== 'string') || value.length > 50)
      throw new HttpError(400, `"${key}" must be a list of text.`);
    return value as string[];
  };
  // ---- items -------------------------------------------------------------
  const MAX_STACK = 60_000;
  const MAX_SEPARATE = 20;
  /** The most tiles one fill may cover, and the most items one delete may name. */
  const MAX_FILL = 400;
  /** What the client calls a graphic, where it has a name for it. */
  // The client's file writes some names with underscores for spaces, and in capitals; here they are plain words.
  const nameOf = (itemId: number): string =>
    (world.tileData?.itemName(itemId) ?? '').replaceAll('_', ' ').trim().toLowerCase();
  const weaponView = (itemId: number, w: WeaponDefinition) => ({
    itemId,
    name: nameOf(itemId),
    skill: SKILL_NAMES[w.skill] ?? '',
    damage: w.damage,
    speed: w.speed,
    strength: w.strength ?? 0,
    // Seconds between blows for someone with 100 stamina.
    swingSeconds: Math.round((15000 / (200 * w.speed)) * 100) / 100,
    // A thrown weapon (Stygian Abyss's) uses nothing up: no ammunition, and `range` is its best reach, three past its least.
    ranged: w.ranged
      ? {
          range: w.ranged.range,
          ammo: w.ranged.ammo,
          ammoName: w.ranged.ammo ? nameOf(w.ranged.ammo) : null,
          thrown: w.ranged.ammo === 0,
        }
      : null,
    // The era it is a weapon from, where that is later than the first (the smith's hammer's, Age of Shadows); before it, a thing of the graphic is not one.
    since: w.since ?? null,
    // Its primary and secondary special moves in the world's era, as the weapon-abilities script has them (from Age of Shadows on; null before).
    moves: (() => {
      const specials = world.services.get('weapon-abilities') as
        | {
            weaponMoves?(graphic: number, listed: readonly string[] | undefined): readonly string[];
          }
        | undefined;
      const moves = specials?.weaponMoves?.(itemId, w.aos?.abilities);
      return moves && moves.length > 0 ? [...moves] : null;
    })(),
  });
  /** A service one of the game's scripts offers, as far as the panel asks it. */
  /** The loyalty cities, by the keys the city-loyalty script knows them by. */
  const LOYALTY_CITIES = [
    'moonglow',
    'britain',
    'jhelom',
    'yew',
    'minoc',
    'trinsic',
    'skara brae',
    'new magincia',
    'vesper',
  ];
  const service = <Api>(name: string): Api => {
    const offered = world.services.get(name) as unknown as Api | undefined;
    if (!offered)
      throw new HttpError(
        409,
        `No script on this server offers "${name}", so there is nothing to do that with.`,
      );
    return offered;
  };
  /** The "props" service: everything someone or something is, and setting one property (scripts/game/props.ts). */
  interface PropsService {
    describe(
      serial: number,
      inside?: string,
    ): ({ serial: number } & Record<string, unknown>) | undefined;
    set(serial: number, name: string, value: string): string | undefined;
    add(serial: number, name: string, value: string, key?: string): string | undefined;
    remove(serial: number, name: string): string | undefined;
  }
  /**
   * Whether staff may change someone or something: not one of their own rank
   * or higher (but themselves), nor what such a one carries, as in the game.
   */
  const mayChange = (admin: string, serial: number, staff?: StaffPrincipal): boolean => {
    const item = world.items.get(serial);
    if (item) {
      const root = world.items.rootOf(item);
      if (root?.kind !== 'mobile') return true;
      serial = root.serial;
    }
    const account = staff ? staff.account : admin;
    const level = staff?.level ?? ctx.roles.levelOf(admin);
    if (account && accounts.get(account)?.characters.includes(serial)) return true;
    const holder = world.mobiles.get(serial);
    if (holder) return level > holder.accessLevel;
    if (world.characters.has(serial)) {
      for (const owner of accounts.all())
        if (owner.characters.includes(serial)) return level > ctx.roles.levelOf(owner.username);
    }
    return true;
  };
  interface PetsService {
    adopt(pet: unknown, master: number): void;
    release(pet: unknown, why: 'released' | 'wild'): void;
    dismiss(summoned: unknown): void;
  }
  /** The help menu's page queue (game/social/help.ts), as far as the panel asks it. Who does something from the panel is named by their account. */
  interface HelpService {
    pages(): {
      id: number;
      sender: number;
      senderName: string;
      account: string | undefined;
      type: string;
      message: string;
      sent: number;
      at: { map: number; x: number; y: number; z: number };
      handler?: { serial?: number; name: string };
      speechLog?: { from: number; name: string; text: string; at: number }[];
      responses: { by: string; text: string; at: number }[];
    }[];
    predefined(): { title: string; message: string }[];
    setPredefined(list: { title: string; message: string }[]): void;
    handle(id: number, by: string): string | undefined;
    abandon(id: number, by: string): string | undefined;
    handled(id: number, by: string): string | undefined;
    remove(id: number, by: string): string | undefined;
    answer(id: number, by: string, text: string, close?: boolean): string | undefined;
    setPagingSquelched(who: unknown, on: boolean): void;
  }
  /** The Heroes and the Evil (game/features/ethics/index.ts). */
  interface EthicsService {
    enabled(): boolean;
    of(
      who: unknown,
    ): { ethic: 'hero' | 'evil'; power: number; history: number; shielded: boolean } | undefined;
    set(
      who: unknown,
      ethic: 'hero' | 'evil' | null,
      numbers?: { power?: number; history?: number },
    ): string | undefined;
  }
  /** The guilds (game/social/guilds.ts before Samurai Empire, game/social/guilds-se.ts from it). */
  interface GuildsService {
    list?(): unknown;
    memberOf?(serial: number): unknown;
    manage?(order: Record<string, unknown>): { done: string } | { problem: string };
    showTo?(staff: unknown, guild: string): boolean;
  }
  /** The chat window's channels (game/social/chat.ts). */
  interface ChatService {
    channels(): { name: string; always: boolean; users: { serial: number; name: string }[] }[];
    idle(): { serial: number; name: string }[];
    create(name: string, always: boolean): string | undefined;
    remove(name: string): string | undefined;
    kick(serial: number): boolean;
  }
  interface PropertiesService {
    list(): unknown;
    change(
      thing: unknown,
      properties?: Record<string, number>,
      skills?: Record<string, number>,
      resists?: Record<string, number>,
      weapon?: { slayer?: string; damage?: Record<string, number> },
    ): string | undefined;
    describe(thing: unknown): string;
  }
  /** Imbuing, from Stygian Abyss on (game/crafting/imbuing.ts). */
  interface ImbuingService {
    table(): unknown;
    stateOf(thing: unknown): { sort: string | null; timesImbued: number } & Record<string, unknown>;
    setTimesImbued(thing: unknown, times: number): void;
  }
  /** What a thing is to Imbuing, where it is anything to it: for the panel and the API. */
  const imbuingOf = (item: ItemRecord): Record<string, unknown> => {
    const imbuing = world.services.get('imbuing') as unknown as ImbuingService | undefined;
    if (!imbuing) return {};
    const state = imbuing.stateOf(ctx.scripts.thing(item));
    return state.sort !== null || state.timesImbued > 0 ? { imbuing: state } : {};
  };
  /** High Seas' loot: the random item generator, Runic Reforging and Armor Refinement (their scripts). */
  interface LootService {
    generate(
      thing: unknown,
      options: {
        budget: number;
        prefix?: number;
        suffix?: number;
        noDrawback?: boolean;
        exact?: boolean;
      },
    ): void;
    sortOf(thing: unknown): string | undefined;
    state(thing: unknown): Record<string, unknown> | undefined;
    clear(thing: unknown): void;
    setDrawback(thing: unknown, drawback: string | undefined): void;
    table(): Record<string, unknown>;
  }
  interface RefinementService {
    set(armour: unknown, refined: Record<string, number>): string | undefined;
    refinedOf(armour: unknown): Record<string, number>;
  }
  /** What High Seas' loot made of a thing, and an armour's refinement: for the panel and the API. */
  const lootStateOf = (item: ItemRecord): Record<string, unknown> => {
    const loot = world.services.get('loot-revamp') as unknown as LootService | undefined;
    const refinement = world.services.get('armour-refinement') as unknown as
      RefinementService | undefined;
    if (!loot && !refinement) return {};
    const thing = ctx.scripts.thing(item);
    const state = loot?.state(thing);
    const refined = refinement?.refinedOf(thing) ?? {};
    return {
      ...(state ? { loot: state } : {}),
      ...(Object.keys(refined).length > 0 ? { refined } : {}),
    };
  };
  interface LocksService {
    isChest(thing: unknown): boolean;
    lock(chest: unknown, strength?: number): void;
    unlock(chest: unknown): void;
    trap(chest: unknown, harm: number): void;
    disarm(chest: unknown): void;
  }
  const magicOf = (item: ItemRecord): string => {
    const properties = world.services.get('item-properties') as unknown as
      PropertiesService | undefined;
    return properties ? properties.describe(ctx.scripts.thing(item)) : '';
  };
  const notesOn = (item: ItemRecord): string[] => {
    const props = item.data?.props ?? {};
    const [hits, most, uses, strength] = [
      props['hits'],
      props['maxHits'],
      props['uses'],
      props['lockStrength'],
    ];
    return [
      props['locked'] === true &&
        (typeof strength === 'number' ? `locked (strength ${strength})` : 'locked by magic'),
      typeof props['trap'] === 'number' && `trapped (${props['trap']} harm)`,
      props['quality'] === 'exceptional' &&
        `exceptional${typeof props['maker'] === 'string' ? `, made by ${props['maker']}` : ''}`,
      typeof hits === 'number' && typeof most === 'number' && `condition ${hits} of ${most}`,
      typeof uses === 'number' && `${uses} ${uses === 1 ? 'use' : 'uses'} left`,
      // From Stygian Abyss on: a skeleton key's bonus, a scroll of alacrity's skill, and the treasure chests' charged artifacts (their scripts).
      typeof props['pickBonus'] === 'number' && `+${props['pickBonus']} Lockpicking a try`,
      item.data?.kind === 'scroll of alacrity' &&
        typeof props['skill'] === 'string' &&
        `alacrity in ${props['skill']}, 15 minutes`,
      typeof props['charges'] === 'number' &&
        (typeof props['surge'] === 'string' || typeof props['ward'] === 'string') &&
        `${props['charges']} charges of ${typeof props['surge'] === 'string' ? `a surge of ${props['surge'] === 'hits' ? 'hit point' : props['surge'] === 'stam' ? 'stamina' : 'mana'} regeneration` : `a ward against ${props['ward'] === 'spell' ? 'spells' : 'weapons'}`}`,
      // From Age of Shadows on, its magic, in words, where the game's properties script is there to say it.
      (props['properties'] !== undefined || props['skillBonuses'] !== undefined) &&
        magicOf(item) !== '' &&
        `magic: ${magicOf(item)}`,
      // An artifact, and which of Mondain's Legacy's minor ones; for elves only where it is.
      props['artifact'] === true &&
        `artifact${typeof props['mlArtifact'] === 'string' ? `: ${props['mlArtifact']}` : ''}`,
      props['elfOnly'] === true && 'elves only',
      typeof props['talismanSlayer'] === 'string' && `${props['talismanSlayer']} slayer`,
      // From Mondain's Legacy on, a talisman's charges, recharging and powers, and what a quiver holds (their scripts).
      ...mlNotes(item),
      // A piece of an item set, and whether its set is whole on its wearer (the item-sets script).
      setNote(item),
      // From Stygian Abyss on, a mystic's healing stone's life force and the spell a spell stone holds (the mysticism script).
      typeof props['lifeForce'] === 'number' &&
        `life force ${props['lifeForce']} of ${String(props['lifeForceMax'] ?? props['lifeForce'])}`,
      typeof props['spellName'] === 'string' && `spell stone of ${props['spellName']}`,
      // From Stygian Abyss on, how many times it has been imbued (the imbuing script).
      typeof props['timesImbued'] === 'number' &&
        props['timesImbued'] > 0 &&
        `imbued ${props['timesImbued']} ${props['timesImbued'] === 1 ? 'time' : 'times'}`,
    ].filter((note): note is string => typeof note === 'string');
  };
  const mlNotes = (item: ItemRecord): string[] => {
    const props = item.data?.props ?? {};
    if (props['talisman'] === undefined && props['quiver'] === undefined) return [];
    const thing = ctx.scripts.thing(item);
    return ['talismans', 'quivers'].flatMap(
      (name) =>
        (world.services.get(name) as { notes?(thing: unknown): string[] } | undefined)?.notes?.(
          thing,
        ) ?? [],
    );
  };
  const setNote = (item: ItemRecord): string | undefined => {
    const sets = world.services.get('item-sets') as
      | { setOf?(thing: unknown): { set: { name: string; pieces: unknown[] } } | undefined }
      | undefined;
    const of = sets?.setOf?.(ctx.scripts.thing(item));
    if (!of) return undefined;
    return `a piece of the ${of.set.name} set (${of.set.pieces.length} pieces)${item.data?.props?.['setWhole'] === true ? ', whole' : ''}`;
  };
  /** A talisman's or a quiver's state, for the panel and the API (their scripts); nothing for anything else. */
  const mlStateOf = (item: ItemRecord): Record<string, unknown> => {
    const props = item.data?.props ?? {};
    const thing = ctx.scripts.thing(item);
    const ask = (name: string): unknown =>
      (world.services.get(name) as { describe?(thing: unknown): unknown } | undefined)?.describe?.(
        thing,
      ) ?? undefined;
    const talisman = props['talisman'] !== undefined ? ask('talismans') : undefined;
    const quiver = props['quiver'] !== undefined ? ask('quivers') : undefined;
    return {
      ...(talisman ? { talisman } : {}),
      ...(quiver ? { quiver } : {}),
      ...(typeof props['mlArtifact'] === 'string' ? { mlArtifact: props['mlArtifact'] } : {}),
    };
  };
  const creatureNamed = (serial: unknown): Mobile => {
    const creature = typeof serial === 'number' ? world.mobiles.get(serial) : undefined;
    if (!creature?.npc) throw new HttpError(404, 'There is no such creature in the game.');
    return creature;
  };
  const describe = (item: ItemRecord) => ({
    serial: item.serial,
    itemId: item.itemId,
    name: nameOf(item.itemId),
    hue: item.hue,
    amount: item.amount,
    container: world.traits(item.itemId).container,
    stackable: world.traits(item.itemId).stackable,
    fixed: item.fixed === true,
    // What this particular item knows: a spellbook's spells by number, a rune's mark.
    ...(isSpellbook(item.itemId) && world.looksOnly?.(item) !== true
      ? { spells: spellList(item) }
      : {}),
    ...(item.data?.mark ? { mark: item.data.mark, markName: item.data.name ?? '' } : {}),
    // What the game's scripts keep on this one thing: a lock, a trap, the state of arms, who made it, how much use a tool has left, its magic.
    notes: notesOn(item),
    // From Mondain's Legacy on: a talisman's state (charges, recharging, its powers), a quiver's, and which minor artifact it is.
    ...mlStateOf(item),
    // Its magic as numbers, by key, for those who would change it: see GET /v1/item-properties.
    ...(item.data?.props?.['properties'] || item.data?.props?.['skillBonuses']
      ? { magic: magicOf(item) }
      : {}),
    ...(item.data?.props?.['properties'] ? { properties: item.data.props['properties'] } : {}),
    ...(item.data?.props?.['skillBonuses']
      ? { skillBonuses: item.data.props['skillBonuses'] }
      : {}),
    // From Stygian Abyss on: its weight and properties to Imbuing, the times it has been imbued, what it unravels into.
    ...imbuingOf(item),
    // From High Seas: how strong loot made it, its names and drawbacks, and an armour's refinement.
    ...lootStateOf(item),
  });
  /** A container's contents with containers opened out, each entry saying how deep it is and what it is in. */
  const opened = (container: ItemRecord | undefined, where: string) => {
    const found: (ReturnType<typeof describe> & {
      where: string;
      parent: number;
      depth: number;
    })[] = [];
    const look = (inside: ItemRecord, depth: number): void => {
      for (const item of world.items.childrenOf(inside.serial)) {
        if (found.length >= 2000) return;
        found.push({ ...describe(item), where, parent: inside.serial, depth });
        if (depth < 16) look(item, depth + 1);
      }
    };
    if (container) look(container, 0);
    return found;
  };
  /** A tile on the map, with nothing said about whether anyone could stand there. */
  const flatSpot = (body: Body): { map: number; x: number; y: number } => {
    const id = mapAsked(body['map']);
    const map = world.map(id);
    return {
      map: id,
      x: whole(body, 'x', 0, map.width - 1, 'X'),
      y: whole(body, 'y', 0, map.height - 1, 'Y'),
    };
  };
  /** An item lying on the ground that staff may move and change: not part of a house, and not in anyone's hands. */
  const decoration = (serial: unknown): ItemRecord => {
    const item = itemNamed(serial);
    if (item.place.kind !== 'world')
      throw new HttpError(
        400,
        'Only something lying on the ground can be moved or changed this way.',
      );
    if (world.isFixture?.(item))
      throw new HttpError(400, 'That is part of a building. Demolish the house to remove it.');
    return item;
  };
  const itemNamed = (serial: unknown): ItemRecord => {
    const item = typeof serial === 'number' ? world.items.get(serial) : undefined;
    if (!item) throw new HttpError(404, 'There is no such item.');
    return item;
  };
  /** Tells the owner's client, if they are online, that what they carry has changed. */
  /** The journal's moment at or before a time asked for (an ISO time, or milliseconds), its batch closed then. */
  const momentAsked = async (value: unknown): Promise<{ seq: number; at: number }> => {
    const journal = ctx.journal;
    if (!journal)
      throw new HttpError(
        409,
        'The change journal is off: set Keep changes for (hours) on the Settings page.',
      );
    const at =
      typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN;
    if (!Number.isFinite(at))
      throw new HttpError(400, 'Say when: "at", as a time such as 2026-12-04T15:42:00Z.');
    // This minute's changes too, so the newest moment is now.
    await ctx.closeBatch?.();
    const moment = journal.momentAt(at);
    if (!moment) throw new HttpError(404, 'The journal has nothing from that far back.');
    return { seq: moment.seq, at: moment.at };
  };
  /** Where a thing is now, in words; null if it is no longer in the world. */
  const nowOf = (serial: number): string | null => {
    const item = world.items.get(serial);
    if (!item) return null;
    const root = world.items.rootOf(item);
    if (root?.kind === 'mobile')
      return `with ${world.characters.get(root.serial)?.name ?? world.mobiles.get(root.serial)?.name ?? `0x${root.serial.toString(16)}`}`;
    if (root?.kind === 'world') return `on the ground at ${root.x}, ${root.y}`;
    return 'in the world';
  };
  /** A character as at a moment, read off the game's thread; with each thing's name and where it is now. */
  const lookedBack = async (serial: number, seq: number) => {
    const looked = await lookBack(
      config.dataDir,
      backupsDir(config.dataDir),
      serial,
      seq,
      SCHEMA_VERSION,
    );
    if (typeof looked === 'string') throw new HttpError(409, looked);
    const view = (item: LookedItem): LookedItem & { name: string; now: string | null } => {
      let named: string | undefined;
      try {
        named = item.data
          ? ((JSON.parse(item.data) as { name?: unknown }).name as string | undefined)
          : undefined;
      } catch {
        named = undefined;
      }
      return {
        ...item,
        // The client's names carry their plural ("clean bandage%s%"): as many as there are.
        name:
          typeof named === 'string' && named
            ? named
            : nameOf(item.itemId).replace(
                /%([^%/]*)(?:\/([^%]*))?%/g,
                (_all, many: string, one?: string) => (item.amount > 1 ? many : (one ?? '')),
              ),
        now: nowOf(item.serial),
        contents: item.contents.map(view),
      };
    };
    return {
      ...looked,
      items: looked.items.map(view),
      bank: looked.bank ? view(looked.bank) : null,
      houses: looked.houses.map((house) => ({ ...house, items: house.items.map(view) })),
    };
  };

  const refreshOwner = (item: ItemRecord): void => {
    const root = world.items.rootOf(item);
    const owner = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
    if (owner?.client) sendStatus(world, owner);
  };

  /** Entries whose name, or whose graphic number in hex or decimal, contains what was typed; in graphic order. */
  const matching = <T extends { itemId: number; name: string }>(
    entries: T[],
    typed: string,
  ): T[] => {
    const wanted = typed.trim().toLowerCase();
    return entries
      .filter(
        (e) =>
          wanted === '' ||
          e.name.toLowerCase().includes(wanted) ||
          `0x${e.itemId.toString(16)}`.includes(wanted) ||
          String(e.itemId) === wanted,
      )
      .sort((a, b) => a.itemId - b.itemId);
  };

  /**
   * The answer to /api/world for each map, kept for five seconds for a caller that says an answer
   * that old will do (`kept=1`): it gathers every spawner, house and corpse and what some seventy
   * scripts report, and every open World page and live map asks for it every two seconds, which on
   * a full world is more than a shard can answer afresh. Anything done through the panel, the API or
   * the staff tool forgets it, so what was just changed there is seen at once.
   */
  const WORLD_READ_KEPT_MS = 5000;
  /** The systems whose spawns are things rather than creatures, each seen as spawners (`spawners()`) and taken away by id (`removeSpawn(id)`). */
  const itemSpawnerServices = ['treasure-chests', 'crops'] as const;
  /** Each map's answer, with the systems' reports or without (`<map>:all`, `<map>:map`). */
  const worldRead = new Map<string, { at: number; answer: unknown }>();

  /**
   * How much of the world's decoration stands: counted by looking at every piece of it, over half
   * of what the map part of the answer takes, though it hardly ever changes and is the same for
   * every map. So it is kept for a minute for a caller that says a kept answer will do, until
   * anything is done through the panel, the API or the staff tool.
   */
  type Decoration = {
    status?(): { pieces: number; open: number; standing: number; placed: number };
  };
  /** With the five seconds an answer it is in may be kept, a minute. */
  const DECORATION_KEPT_MS = 60_000 - WORLD_READ_KEPT_MS;
  let decorationCounted: { at: number; by: Decoration; count: unknown } | undefined;
  const decorationCount = (keptWillDo: boolean): unknown => {
    const by = world.services.get('decoration') as Decoration | undefined;
    if (!by) return null;
    if (
      !keptWillDo ||
      decorationCounted?.by !== by ||
      performance.now() - decorationCounted.at >= DECORATION_KEPT_MS
    )
      decorationCounted = { at: performance.now(), by, count: by.status?.() ?? null };
    return decorationCounted.count;
  };

  /**
   * What /api/world answers for a map without the systems' reports: what the live map and its lists
   * show, gathered afresh (but the decoration's count, where `keptWillDo`). The reports
   * (`systemReports`) are the costly part, asked for apart.
   */
  const worldNow = (
    mapId: number,
    keptWillDo: boolean,
    withBoats = false,
  ): Record<string, unknown> => {
    // The live map's positions are of one map: Felucca's, unless another is asked for.
    const creatures: number[] = [];
    for (const npc of npcs.npcs) {
      if (creatures.length >= MAX_CREATURES_ON_MAP * 2) break;
      if (npc.map === mapId) creatures.push(npc.x, npc.y);
    }
    // Ships are multis as houses are, but are listed as ships (the boats script).
    const boats = world.services.get('boats') as
      { status?(): { ships: { serial: number }[] } } | undefined;
    const shipList = boats?.status?.() as
      ({ ships: { serial: number }[] } & Record<string, unknown>) | undefined;
    const shipSerials = new Set((shipList?.ships ?? []).map((ship) => ship.serial));
    const onTheMap = {
      // Every spawner in the world, with its spec: much the largest part of the answer, left out for a caller that does not show them (`spawners=0`).
      spawners: [...world.spawners.values()],
      // Which spawners these are: a caller sends it back as spawnersSince, to be sent them only once changed.
      spawnersVersion: spawnersVersion(),
      // What the world's spawns keep that is not a creature, seen as spawners are: the dungeons' treasure chests and the fields' crops, each a point's kind with its own id.
      itemSpawners: itemSpawnerServices.flatMap(
        (name) =>
          (
            world.services.get(name) as { spawners?(): { map: number }[] } | undefined
          )?.spawners?.() ?? [],
      ),
      // Every ship on the water: its kind, owner, where it is and faces, its hit points and damage (from High Seas), who pilots it and who is aboard, its hold, paint and security.
      ships: shipList?.ships ?? [],
      houses: [...world.houses.values()]
        .filter((h) => !shipSerials.has(h.serial))
        .map((h) => ({
          serial: h.serial,
          name: h.name,
          map: h.map,
          x: h.x,
          y: h.y,
          multiId: h.multiId,
          owner: world.characters.get(h.owner)?.name ?? 'nobody',
        })),
      corpses: [...world.corpses.values()].flatMap((corpse) => {
        const item = world.items.get(corpse.serial);
        if (!item || item.place.kind !== 'world') return [];
        return [
          {
            serial: corpse.serial,
            name: corpse.name,
            map: item.place.map,
            x: item.place.x,
            y: item.place.y,
            died: new Date(corpse.died).toISOString(),
            bones: corpse.bones,
            items: world.items.childrenOf(corpse.serial).length,
          },
        ];
      }),
      towns: world.content.regions
        .filter(
          (region) =>
            (region.map ?? 0) === mapId &&
            (region.kind ?? 'town') === 'town' &&
            regionOpen(world, region),
        )
        .map((region) => ({ name: region.name, guarded: region.guarded, rects: region.rects })),
      creatures,
    };
    // What the map part's tools say beside them: cheap, so asked for with the map too.
    const forTheTools = {
      // The world's spawns: how many points the content has, how many the world's maps and era open, how many are raised.
      worldSpawns:
        (
          world.services.get('world-spawns') as
            { status?(): { points: number; open: number; raised: number } } | undefined
        )?.status?.() ?? null,
      // The champion spawns: each raised one, its champion, and how far along it is.
      champions:
        (
          world.services.get('champion-spawns') as
            | {
                status?(): {
                  id: string;
                  type: string;
                  active: boolean;
                  level: number;
                  kills: number;
                }[];
              }
            | undefined
        )?.status?.() ?? null,
      // The kinds of champion spawn the era has (each one's champion, the era it came with, its creatures, skull and artifacts), and the skills their scrolls of power are of.
      championTypes:
        (world.services.get('champion-spawns') as { types?(): unknown[] } | undefined)?.types?.() ??
        null,
      championScrollSkills:
        (
          world.services.get('champion-spawns') as { scrollSkills?(): string[] } | undefined
        )?.scrollSkills?.() ?? null,
      // The world's decoration (ServUO's), in places: how many the content has, how many this world places, and at how many it stands; and how many things stand from it.
      decoration: decorationCount(keptWillDo),
      // From High Seas on: the pirates' and merchants' ships at sea (each with its captain, crew, bounty and what it is doing), the stretches of sea they sail, the bounties on the board and the bounty hunters' quests (the npc-ships script).
      npcShips:
        (world.services.get('npc-ships') as { status?(): unknown } | undefined)?.status?.() ?? null,
      // The town criers' news: every crier's, and each town's.
      news: (() => {
        const criers = world.services.get('town-criers') as
          | {
              news?(
                town?: string,
              ): { id: number; lines: string[]; expires: number; town?: string }[];
            }
          | undefined;
        if (!criers?.news) return null;
        const towns = world.content.regions
          .filter((region) => (region.kind ?? 'town') === 'town' && regionOpen(world, region))
          .map((region) => region.name);
        return [
          ...criers.news(),
          ...[...new Set(towns)].flatMap((town) => criers.news?.(town) ?? []),
        ].map((one) => ({
          id: one.id,
          lines: one.lines,
          expires: new Date(one.expires).toISOString(),
          town: one.town ?? null,
        }));
      })(),
      // The camps standing, with whether their prisoners are still in chains.
      camps:
        (world.services.get('camps') as { status?(): unknown } | undefined)?.status?.() ?? null,
      // The dungeons' treasure chests: how many points keep them, how many stand, and how many are open and going.
      treasureChests:
        (world.services.get('treasure-chests') as { status?(): unknown } | undefined)?.status?.() ??
        null,
      // The player vendors and barkeepers: each by its number, its owner, house and where it stands, and a vendor's gold and goods.
      playerVendors:
        (world.services.get('player-vendors') as { list?(): unknown[] } | undefined)?.list?.() ??
        null,
      // From Stygian Abyss on: whether the Primeval Lich's lever puzzle stands (while its spawn runs), and who solved it this run.
      lichPuzzle:
        (
          world.services.get('primeval-lich-puzzle') as
            { status?(): { standing: boolean; solvedBy: string | null } } | undefined
        )?.status?.() ?? null,
    };
    if (!withBoats) return { ...onTheMap, ...forTheTools };
    // The boats' report beside the ships, read at once with them: a ship dry docked between the two would be in neither, or both.
    const { ships: _ships, ...boatsReport } = shipList ?? {};
    return { ...onTheMap, ...forTheTools, boats: shipList ? boatsReport : null };
  };

  /** How long the systems' reports are asked for at a go before the shard is let get on (about a tick's worth of a tick). */
  const REPORTS_SLICE_MS = 8;
  /**
   * Each report in turn, the shard let get on whenever they have taken a slice's time: the slower
   * reports still cost what they cost, but no more than a few milliseconds of it holds the world.
   */
  const gatherReports = async (
    reports: Record<string, () => unknown>,
  ): Promise<Record<string, unknown>> => {
    const answer: Record<string, unknown> = {};
    let since = performance.now();
    for (const [key, report] of Object.entries(reports)) {
      if (performance.now() - since >= REPORTS_SLICE_MS) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        since = performance.now();
      }
      answer[key] = report();
    }
    return answer;
  };
  /** The systems' reports being gathered, and when that began: callers asking meanwhile share the one gathering. */
  let reportsGathering:
    { generation: number; began: number; reports: Promise<Record<string, unknown>> } | undefined;
  /** Each answer with the systems' reports being put together, by its key: callers asking for the same at once share it. */
  const worldAnswering = new Map<string, { generation: number; answer: Promise<unknown> }>();
  /** Counted up as the kept answers are forgotten: a gathering begun before is not kept after. */
  let worldReadGeneration = 0;
  /**
   * Which spawners the world has: the spawner edits counted, after a tag of this start, so a
   * version a panel kept from before a restart is never taken for one now.
   */
  const startTag = Date.now().toString(36);
  const spawnersVersion = (): string => `${startTag}.${world.changes.spawnerEdits}`;
  const forgetWorldRead = (): void => {
    worldRead.clear();
    decorationCounted = undefined;
    worldReadGeneration++;
  };

  /**
   * What some seventy scripts report of how they stand, for /api/world, each asked only when its
   * turn comes (`gatherReports`): asked all at once, the slower of them walk the world, and the lot
   * held the shard for a second at a time.
   */
  const systemReports = (): Record<string, () => unknown> => ({
    // Treasure hunting: whether it is Publish 67's (from Stygian Abyss), the facets maps are for, and how many dug-up chests stand.
    treasureMaps: () =>
      (world.services.get('treasure-maps') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // The factions: whether they are raised, each faction's standing, and who holds each town.
    factions: () =>
      (world.services.get('factions') as { status?(): unknown } | undefined)?.status?.() ??
      // From High Seas on there are none: Publish 86 ended them.
      (atLeast(world.era, 'hs') ? { ended: true } : null),
    // Dungeon Doom: whether it is raised, which of the Gauntlet's rooms is being fought, and how many of its bosses stand.
    doom: () =>
      (world.services.get('doom') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Time of Legends, Doom's rework (Publish 96): the Gauntlet's fifteen rewards and how many of each were given, the blood of the Dark Father given, and Vrulkax.
    doomRework: () =>
      (world.services.get('doom-rework') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Age of Shadows, the dungeons' stealable artifacts of the era, by dungeon: whether placed (Doom's with Doom), how many stand, and each one's kind, era, map, place, whether it stands and the hours before one stolen is back.
    stealableArtifacts: () =>
      (
        world.services.get('stealable-artifacts') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    // From Mondain's Legacy on, the peerless altars: each one's facet, whether it is raised, how its encounter stands (idle, offering, awake, slain), its owner, its master's health, its fighters, the minutes left and the master keys out.
    peerless: () =>
      (world.services.get('peerless') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Stygian Abyss on, its instanced lairs (Medusa's and the Stygian Dragon's): whether raised, the summoner and keys laid on the braziers, the parties queued, and each of the three copies' state (available, reserved, fighting, looting), its party and fighters, its master's health and the minutes left; and its bosses' artifacts (each boss's own and shared lists, and how many of each have been given since the server started).
    saPeerless: () =>
      (world.services.get('sa-peerless') as { status?(): unknown } | undefined)?.status?.() ?? null,
    saBosses: () =>
      (world.services.get('sa-bosses') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // The Treasures of Tokuno: whether Tokuno's creatures give them, whether Ihara Soko stands and his blockers are placed, and who has points or treasures handed in.
    tokunoTreasures: () =>
      (
        world.services.get('treasures-of-tokuno') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    // Khaldun's moving parts in Felucca: whether Felucca is open, how many of them stand, and whether the stone over the lever and the great door are up.
    khaldun: () =>
      (world.services.get('khaldun') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Mondain's Legacy on: each of its dungeons open or shut, with its ways in placed and the world's teleporters that are its way in, and the Citadel's secret walls and switches.
    mlDungeons: () =>
      (world.services.get('ml-dungeons') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Stygian Abyss on, Ter Mur's places: the Shrine of Singularity and who has done the Sacred Quest, the Tomb of Kings, and the Abyss's mini-champions with each one's wave (the sacred-quest, tomb-of-kings and mini-champs scripts); null before.
    terMur: () =>
      world.services.get('sacred-quest')
        ? {
            shrine:
              (world.services.get('sacred-quest') as { status?(): unknown }).status?.() ?? null,
            tombOfKings:
              (
                world.services.get('tomb-of-kings') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
            miniChamps:
              (
                world.services.get('mini-champs') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
            // The Underworld's secrets and puzzles, Navrey's lair and the experimental gems at work (the underworld script).
            underworld:
              (
                world.services.get('underworld') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
            // Sutek's workshop and who is working his recipe (the mad-scientist script), and Niporailem the Thief in the Tomb of Kings (the niporailem script).
            sutek:
              (
                world.services.get('mad-scientist') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
            niporailem:
              (
                world.services.get('niporailem') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
            // Farmer Nash's weeds and Laifem's customers (quests/sa-by-hand.ts), and the pets fed the quests' treats (sa-quests).
            quests: {
              givers:
                (
                  world.services.get('sa-givers') as { status?(): unknown } | undefined
                )?.status?.() ?? null,
              fed:
                (
                  world.services.get('sa-quests') as { status?(): unknown } | undefined
                )?.status?.() ?? null,
            },
            // Battle chicken breeding: every chicken coop placed and the chickens it keeps, and how many eggs are growing in incubators (the battle-chickens script).
            battleChickens:
              (
                world.services.get('battle-chickens') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
          }
        : null,
    // Who is on which quest, and whether Haven's, Dark Tides', Haochi's and Emino's people and fittings are raised (the quests' scripts).
    quests: () =>
      (world.services.get('quests') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Mondain's Legacy on: how many quests, chains, givers and starting items are described, how many givers stand in the world, and who holds which.
    mlQuests: () =>
      (world.services.get('ml-quests') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From High Seas on: Vice vs Virtue (the vvv script): members, participants, the Silver Traders placed, the cities and which are set aside, the battle being fought (its city, times, sides with their scores and silver, the lit altar, the sigil, traps, turrets and last news) or the rest before the next, and the ten best members; null before.
    vvv: () =>
      (world.services.get('vvv') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // New Haven (the new-haven script): whether the era has it and which Haven the map has, its trainers standing, the apprentices' areas, and who is an apprentice now, in their area or not.
    newHaven: () =>
      (world.services.get('new-haven') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From High Seas on: the loyalty cities (the city-loyalty script): whether their stones and people stand, the election months, and each city's governor, governor-elect, term, treasury, trade deal, trade orders delivered, citizens, announcement and election with its candidates; and the trade orders being carried and Slim the Fence (city-trades).
    cityLoyalty: () =>
      (() => {
        const cities = (
          world.services.get('city-loyalty') as { status?(): Record<string, unknown> } | undefined
        )?.status?.();
        const trades = (
          world.services.get('city-trades') as { status?(): unknown } | undefined
        )?.status?.();
        return cities ? { ...cities, trades: trades ?? null } : null;
      })(),
    // From High Seas on: New Magincia (the new-magincia and magincia-bazaar scripts): its housing lottery's plots on each facet and how each stands, its gardeners and messages waiting; the bazaar's stalls, renters, brokers and bids, the next-available bids and what the warehouse keeps.
    // From High Seas on: Clean Up Britannia (the cleanup-britannia script): its officers and the towns they stand in, the barrels with things waiting to be counted, its stewards, and the players in the game with points.
    cleanup: () =>
      (world.services.get('cleanup-britannia') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    newMagincia: () =>
      (() => {
        const lottery = (
          world.services.get('new-magincia') as { status?(): unknown } | undefined
        )?.status?.();
        const bazaar = (
          world.services.get('magincia-bazaar') as { status?(): unknown } | undefined
        )?.status?.();
        return lottery || bazaar ? { lottery: lottery ?? null, bazaar: bazaar ?? null } : null;
      })(),
    // From Mondain's Legacy on: the heritage givers standing, whose race window is open, and the lessons each asks (the heritage script).
    heritage: () =>
      (world.services.get('heritage') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Mondain's Legacy on: each Community Collection on each facet, with its points, tier and what it wants for the next, and whether its box or representative stands (the collections script).
    collections: () =>
      (world.services.get('collections') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From High Seas on: the Sea Market's people placed, whether its docking time limit is on, the dockmaster's shipping crates and the ships moored there now (the sea-market script).
    seaMarket: () =>
      (world.services.get('sea-market') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From High Seas on: the sea's fishing and its bosses: lobster traps in the water, who is under a fish pie (the sea-fishing script); the Charybdis search, Corgul's altars and island, Osiredon (the sea-bosses script); the fishmongers placed and the orders out (the professional-fishing script).
    seaFishing: () =>
      world.services.get('sea-fishing')
        ? {
            ...((
              world.services.get('sea-fishing') as { status?(): Record<string, unknown> }
            )?.status?.() ?? {}),
            bosses:
              (
                world.services.get('sea-bosses') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
            fishmongers:
              (
                world.services.get('professional-fishing') as { status?(): unknown } | undefined
              )?.status?.() ?? null,
          }
        : null,
    // From High Seas on: the ship cannons' kinds and ammunition, and how many stand on galleons (the cannons script; each ship lists its own under ships).
    cannons: () =>
      (world.services.get('cannons') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From High Seas on, the account and town systems of its years (part 9b), each null where its script is not running: the arenas (Publish 73: each arena raised, its duel, those waiting and its rankings), Fortune's Fire Casino (Publish 78: placed, its people, who holds chips, the ledger), the Huntmaster's Challenge (Publish 88: this month's leaders by species, unclaimed points), the Treasures of Doom (Publish 87: running, the camp, the vases, players' points), vendor search (Publish 85.4: the vendor maps out), Honesty's lost items and boxes (Publish 72), the Ritual's puzzle and givers, and the bulk order vendors' greed and scrutiny (Publish 74).
    ...Object.fromEntries(
      (
        [
          ['arenas', 'arenas'],
          ['fireCasino', 'fire-casino'],
          ['huntmaster', 'huntmaster'],
          ['treasuresOfDoom', 'treasures-of-doom'],
          ['vendorSearch', 'vendor-search'],
          ['honesty', 'honesty'],
          ['theRitual', 'the-ritual'],
        ] as const
      ).map(([key, name]) => [
        key,
        () => (world.services.get(name) as { status?(): unknown } | undefined)?.status?.() ?? null,
      ]),
    ),
    bulkOrders: () =>
      atLeast(world.era, 'hs')
        ? ((world.services.get('bulk-orders') as { status?(): unknown } | undefined)?.status?.() ??
          null)
        : null,
    // From High Seas on: the revamped dungeons. Shame's Guardian's Altars (each one's state, summoner and minutes left) and cave troll walls (the shame script); Wrong's prison, treasure room, bedrolls and stealables (the wrong script); the Void Pool's battles on each facet (wave, stage, army, walls, scores, records), the third level's areas, Cora and Vela's rewards (the void-pool script).
    shame: () =>
      (world.services.get('shame') as { status?(): unknown } | undefined)?.status?.() ?? null,
    wrong: () =>
      (world.services.get('wrong') as { status?(): unknown } | undefined)?.status?.() ?? null,
    voidPool: () =>
      (world.services.get('void-pool') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From High Seas on, the later revamps: Despise's armies, orbs, Call to Arms and battle and the wisp's shop (the despise script); Clockwork Exodus, the join gate, the summoning tome out, the caches and the Nexus (the exodus-encounter script); Exploring the Deep's fixtures, lockers, plates, winch, creatures and players by step (the exploring-the-deep script); Castle Blackthorn's dungeon's invasions on each facet, the agents and players' points (the blackthorn-dungeon script).
    despise: () =>
      (world.services.get('despise') as { status?(): unknown } | undefined)?.status?.() ?? null,
    exodusEncounter: () =>
      (world.services.get('exodus-encounter') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    exploringTheDeep: () =>
      (
        world.services.get('exploring-the-deep') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    blackthornDungeon: () =>
      (
        world.services.get('blackthorn-dungeon') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    // From Mondain's Legacy on: whether Gareth and the humble citizens of the Cloak of Humility are placed, how many stand, and who is on its last step (the humility script).
    humility: () =>
      (world.services.get('humility') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Mondain's Legacy on: its minor artifacts (each with how many have been given since the server started), the named creatures and peerless bosses that give them, and the settings (the ml-artifacts script).
    mlArtifacts: () =>
      (world.services.get('ml-artifacts') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Mondain's Legacy on: the virtue artifacts, whether the seven dungeons give them, and how many of each have been given since the server started (the virtue-artifacts script).
    virtueArtifacts: () =>
      (world.services.get('virtue-artifacts') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends on, the Valley of Eodon: its bounds, its macaw nests (placed, and bare of their foil sheet for now), its drops so far and what they may be (the eodon script); null before.
    eodon: () =>
      (world.services.get('eodon') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Time of Legends on, Shadowguard: whether it is raised, the queue, each of its seventeen instances with its room and its encounter, and how many were bested, failed and gave artifacts (the shadowguard script); null before.
    shadowguard: () =>
      (world.services.get('shadowguard') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Time of Legends on (Publish 92), the tribes of Eodon (how many of each tribe's warriors, shamans and chieftains are in the world, how often kin have joined a fight) and the Valley of One (its nests placed of those the spawns keep, fought over and resting; its enclosures; the tiger cubs penned and on their way home; the volcano's lava; the hatchlings, cubs and lava rocks rescued), and Hawkwind's foe of the day (the eodon-tribes, valley-of-one and quest-time-for-legends scripts); each null before.
    eodonTribes: () =>
      (world.services.get('eodon-tribes') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    valleyOfOne: () =>
      (world.services.get('valley-of-one') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends (Publish 93), the Myrmidex Threat: whether laid, the players pledged to each side, the battle in the pits (its waves, the credit of those in it, its victories), the Kotl antechamber's chambers and Zipactriotl, the Queen and the villages' myrmidex hills; and the Eodonian potions' plants and drinkers (the myrmidex-threat and eodonian-potions scripts); each null before.
    myrmidexThreat: () =>
      (world.services.get('myrmidex-threat') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    eodonianPotions: () =>
      (world.services.get('eodonian-potions') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends (Publish 97), the pets in animal training (the pet-training script); null before.
    petTraining: () =>
      (
        world.services.get('pet-training') as { status?(): { era: boolean } } | undefined
      )?.status?.() ?? null,
    timeForLegends: () =>
      (
        world.services.get('quest-time-for-legends') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    // From Time of Legends on (Publish 91): every auction safe, where it stands, who may bid, and its auction (the item, its starting bid, Buy Now price, length, seller, the winning bid's bidder and most, the current bid, the bids made, and once ended the winner, price and change and until when it may be claimed); null before (the auction-safe script).
    // From Mondain's Legacy on: the veterans' house add-ons placed (stumps, carts, sheep and rugs with their stores, cannons and stations with their charges, lockers with their maps, lighthouses with their accounts, gadgetry tables) and the braziers burning (the reward-addons script); null before.
    rewardAddons: () =>
      (world.services.get('reward-addons') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    auctionSafes: () =>
      (world.services.get('auction-safe') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey: the contest castles and keeps (Publishes 101 to 107: each design's multi, name, kind, cost, publish, whether the client files have it and how many stand; the contest-houses script) and the fallen houses' fenced sites and barrels (Publish 108: each site's house, owner, place, when it fell and its fence comes down, the barrels standing and what was packed and deleted; the house-collapse script); each null before.
    contestHouses: () =>
      (world.services.get('contest-houses') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    houseCollapse: () =>
      (world.services.get('house-collapse') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends on (Publish 94), the Treasures of Kotl City: the setting and its season, whether it runs, the city placed, Hal, the circuit, the Wheels of Time, the energy tiles' safe tiles, the docking stations powered, the battle simulation, the regal chests, the automaton statues and the players with points (the kotl-city script); and the Kotl and blackrock automatons as pets and broken (the kotl-automatons script); each null before.
    kotlCity: () =>
      (world.services.get('kotl-city') as { status?(): unknown } | undefined)?.status?.() ?? null,
    kotlAutomatons: () =>
      (world.services.get('kotl-automatons') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends on (Publish 98), the Treasures of the Sorcerer's Dungeon: the setting and its season, whether it runs, whether placed, the Researcher, the room awake (its leader, kills, troops, the leader come, when the next wakes), the nine rooms, the jack o' lanterns lying and the players with points (the sorcerers-dungeon script); null before.
    sorcerersDungeon: () =>
      (world.services.get('sorcerers-dungeon') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends on (Publish 95, with Endless Journey's additions), the Artisan Festival: the setting and its season, whether it runs, the city it begins in and the gold taken from each city's treasury; its round (the city it is in, its tree's stage, the points given and those the next stage needs, the cities still to come, who gave and how much, the winners and whether each has claimed, the elf and Santa's Gift Bag), the cities it has been to and each city's treasury (the artisan-festival script); null before.
    artisanFestival: () =>
      (world.services.get('artisan-festival') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey on (Publish 101), the Treasures of Khaldun: the setting and its season, whether it runs, the camp's facet and whether it is laid, whether placed, the Researcher, Lead Investigator, Krett the Tinker and the guards standing, Khal Ankur's two spawns (whether raised, Khal Ankur's hits, whether shielded and his Generals), the hidden chests, the pets fed a Caddellite treat and the players with points (the treasures-of-khaldun script); and Going Gumshoe (its facet, whether placed, its people standing, the trap doors found and the players on it, by step, clues, headstones read and whether they found the cipher text; the going-gumshoe script); null before.
    treasuresOfKhaldun: () =>
      (
        world.services.get('treasures-of-khaldun') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    goingGumshoe: () =>
      (world.services.get('going-gumshoe') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey on (Publish 104), Rising Tide: its setting, whether it runs and is placed, the Black Market Merchants standing, the doubloon cap, the beacon zones and each plunderbeacon (its place, hit points, gunners, whether it may be harmed, its creatures, whether sinking), the rewards and the players with doubloons (the rising-tide script); null before.
    risingTide: () =>
      (world.services.get('rising-tide') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Endless Journey on (Publish 101), astronomy: the constellations and how many are discovered, each period's, whether Willebrord's tent is placed (its facet) and he stands, and the ledger's discoveries (the astronomy script); null before.
    astronomy: () =>
      (world.services.get('astronomy') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Endless Journey on (Publish 103), the Krampus encounter: its setting and season, whether it runs, the trade orders to each wave, the orders counted and the wave, each trader's orders, where Krampus is coming and when, and Krampus standing (his hits, guardians and the minions he called; the krampus-encounter script); null before.
    krampusEncounter: () =>
      (world.services.get('krampus-encounter') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey on (Publish 106), Forsaken Foes: its setting and season, whether it runs, where the Fellowship stands (its Adept and soulcleanser on each facet), the Mining Cooperative's merchants, the ethereal sand bought by each account since Corgul last fell, and the Fellowship Shop's rewards and prices (the forsaken-foes script); null before.
    forsakenFoes: () =>
      (world.services.get('forsaken-foes') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Mondain's Legacy on, the aquariums: each tank (its deed, where it stands, its food and water, live and dead creatures, what it holds, vacation days, events waiting, a reward and its next reckoning) and from Endless Journey the elegant aquariums' recipes and prices (the aquariums script); null before.
    aquariums: () =>
      (world.services.get('aquariums') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Endless Journey on (Publish 107), Jolly Roger: its setting, whether it runs and is placed, the fragments laid at each shrine and its battle (each master's army, specialty, blessing, henchmen and hits), the ghosts walking, how the castle hall is dressed, and the players in the game with a part in it (the jolly-roger script); null before.
    jollyRoger: () =>
      (world.services.get('jolly-roger') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Endless Journey on (Publish 99), the Town Cryer: its News articles with their quests, the greetings, the EM, city and guild posts, the guilds barred from posting, its limits and the criers' spots (the town-cryer script); null before.
    townCryer: () =>
      (world.services.get('town-cryer') as { status?(): unknown } | undefined)?.status?.() ?? null,
    // From Endless Journey on (Publish 99), Britain Commons on Trammel: its region, people and the decoration of before gone (the britain-commons script); null before.
    britainCommons: () =>
      (world.services.get('britain-commons') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey on (Publish 99), the Town Cryer's quests: their givers, the paladin's remains and Bennet Yardley's corpse placed, and who is under the mysterious potion (the town-cryer-quests script); null before.
    townCryerQuests: () =>
      (world.services.get('town-cryer-quests') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey on: the account vaults (its settings, each location with its managers and free vaults, every vault with its renter, rent and contents, the auction gazebo's auction vaults, prizes put by for their winners and the accounts' vault tokens; the account-vaults script); null before.
    accountVaults: () =>
      (world.services.get('account-vaults') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // Endless Journey's free accounts (the endless-accounts script, in every era): whether the world heeds their limits (`heeded`, from Endless Journey on), what new accounts are, the days before a lapse, the limits' numbers and the Endless Journey accounts by name; null where its script is not running.
    endlessAccounts: () =>
      (world.services.get('endless-accounts') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Endless Journey on: the books of lore, its stories with how many pages each, and how many pages and books staff have given (the books-of-lore script); null before.
    booksOfLore: () =>
      (world.services.get('books-of-lore') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Mondain's Legacy on: the heritage items, the collection's choices, the Heritage Tokens redeemed, the decorations placed that do something and the Roses of Trinsic growing (the heritage-items script); null before.
    heritageItems: () =>
      (world.services.get('heritage-items') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // The holiday gifts, each year's: its setting, season, whether given now, how many have been given and how many tokens redeemed, and its choices (the holiday-gifts script); null where it is not running.
    holidayGifts: () =>
      (world.services.get('holiday-gifts') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Time of Legends on, the 18th, 19th and 20th anniversary gifts: each one's setting, season, whether given now and how many have been given (the anniversary-gifts script); null before.
    anniversaryGifts: () =>
      (world.services.get('anniversary-gifts') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // From Mondain's Legacy on: the veterans' character statues standing, each with its id, name, stone, house, place, pose and who sculpted it when (the veteran-reward-items script); null where it is not running.
    veteranRewardItems: () =>
      (
        world.services.get('veteran-reward-items') as { status?(): unknown } | undefined
      )?.status?.() ?? null,
    // From High Seas on: the mannequins standing in houses, each with its serial, owner, house, body, description and what it wears (the mannequins script); null before.
    mannequins: () =>
      (
        world.services.get('mannequins') as { status?(): { mannequins?: unknown } } | undefined
      )?.status?.().mannequins ?? null,
    // From High Seas on: whether Salis the Ophidian Cook's spawners stand in the Lost Lands' temple (the dish-best-served-cold script); null before.
    dishBestServedCold: () =>
      (() => {
        const salis = world.services.get('dish-best-served-cold') as
          { placed?(): boolean } | undefined;
        return salis?.placed ? { placed: salis.placed() } : null;
      })(),
    // The veterans' rewards program: its settings and every reward of every era with its year, kind, publish and whether this era has it (the veteran-rewards script).
    veteranRewards: () =>
      (world.services.get('veteran-rewards') as { status?(): unknown } | undefined)?.status?.() ??
      null,
    // The seasonal events listed together, each as it is set and whether it runs (the seasonal-events script).
    seasonalEvents: () =>
      (world.services.get('seasonal-events') as { list?(): unknown } | undefined)?.list?.() ?? null,
    // From Mondain's Legacy on: the item sets, each with its pieces, its colour while whole and what the whole set gives (the item-sets script).
    itemSets: () =>
      (world.services.get('item-sets') as { status?(): unknown } | undefined)?.status?.() ?? null,
    haven: () =>
      (world.services.get('haven') as { status?(): unknown } | undefined)?.status?.() ?? null,
    darkTides: () =>
      (world.services.get('dark-tides') as { status?(): unknown } | undefined)?.status?.() ?? null,
    haochi: () =>
      (world.services.get('haochi') as { status?(): unknown } | undefined)?.status?.() ?? null,
    emino: () =>
      (world.services.get('emino') as { status?(): unknown } | undefined)?.status?.() ?? null,
  });

  // ---- spawners as staff tend them: their specs, spawn groups, and files of them ----------
  type SpawnerRecord = NonNullable<ReturnType<typeof world.spawners.get>>;
  /** The "spawn-groups" service: named, weighted lists any spawner may make from (scripts/game/creatures/spawn-groups.ts). */
  interface SpawnGroupsService {
    entriesOf(name: string): readonly SpawnEntry[] | undefined;
    list(): { name: string; notes?: string; entries: SpawnEntry[]; usedBy: number }[];
    save(
      name: string,
      notes: string | undefined,
      entries: unknown,
      known?: (kind: string, item: boolean) => boolean,
    ): string | undefined;
    remove(name: string): string | undefined;
    usedBy(name: string): number;
  }
  const spawnGroups = (): SpawnGroupsService | undefined =>
    world.services.get('spawn-groups') as unknown as SpawnGroupsService | undefined;
  /** The creatures system's part in spawners: what one is doing now, and making it afresh. */
  const spawnerKeeper = () =>
    world.services.get('creatures') as unknown as
      | {
          spawnerStatus?(id: number): ({ state: string } & Record<string, unknown>) | undefined;
          respawn?(id: number): boolean;
        }
      | undefined;
  /** Whether a spawner may make a kind: a creature the content has, or an item by a scripted kind, a plain item's name or a graphic. */
  const kindKnown = (kind: string, item: boolean): boolean => {
    if (!item) return Object.hasOwn(world.content.creatures, kind);
    if (/^0x[0-9a-f]{1,4}$/i.test(kind)) return Number(kind) > 0;
    return ctx.scripts.named(kind) !== undefined;
  };
  const groupKnown = (name: string): boolean => spawnGroups()?.entriesOf(name) !== undefined;
  /** A spawner's spec as it comes in, checked and as it is to be kept; 400 with what is wrong. Groups a file is to make count as known. */
  const specOf = (given: unknown, coming?: ReadonlyMap<string, unknown>): SpawnerSpec => {
    const checked = checkSpawnerSpec(
      given,
      kindKnown,
      (name) => groupKnown(name) || (coming?.has(name) ?? false),
    );
    if ('problem' in checked) throw new HttpError(400, checked.problem);
    return checked.spec;
  };
  /** Values as words to compare, the keys of records in order, so that the same thing always reads the same. */
  const stable = (value: unknown): string =>
    JSON.stringify(value ?? null, (_key, one: unknown) =>
      one && typeof one === 'object' && !Array.isArray(one)
        ? Object.fromEntries(
            Object.entries(one as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)),
          )
        : one,
    );
  /** A new file name for a spawner, by which importing it again finds it. */
  const newSpawnerUid = (): string => `sp-${randomBytes(6).toString('hex')}`;
  /** The spawner (other than one) that has a file name, if any does. */
  const spawnerByUid = (uid: string, except?: number): SpawnerRecord | undefined => {
    for (const one of world.spawners.values())
      if (one.spec?.uid === uid && one.id !== except) return one;
    return undefined;
  };
  /** The kind a spawner of entries or a group is summed up by: its first creature's, or failing one its first thing's. */
  const summaryKind = (
    spec: SpawnerSpec,
    coming?: ReadonlyMap<string, readonly SpawnEntry[]>,
  ): string | undefined => {
    const entries = spec.group
      ? (coming?.get(spec.group) ?? spawnGroups()?.entriesOf(spec.group) ?? [])
      : (spec.entries ?? []);
    return (entries.find((entry) => !entry.item) ?? entries[0])?.kind;
  };
  /** What a spawner makes: its kind, and every entry's (its group's, where it has one). */
  const kindsOf = (s: SpawnerRecord): string[] => [
    s.kind,
    ...effectiveEntries(s, (name) => spawnGroups()?.entriesOf(name)).map((entry) => entry.kind),
  ];
  /** The respawn time of a spawner placed without one: the most its spec waits, or five minutes. */
  const respawnFor = (spec: SpawnerSpec): number =>
    Math.min(86_400, Math.max(1, Math.round(spec.maxDelay ?? spec.minDelay ?? 300)));
  /** What of a spec changes what a spawner makes, as words to compare: all but what names it. */
  const makingOf = (spec: SpawnerSpec | undefined): string => {
    const { uid, name, notes, tags, source, ...rest } = spec ?? {};
    void [uid, name, notes, tags, source];
    return stable(rest);
  };
  /** Where a spawner goes: a spot something can stand on, or (said by `z`, or a spawner on water) any. */
  const spawnerSpot = (
    body: Body,
    spec: SpawnerSpec,
  ): { map: number; x: number; y: number; z: number } => {
    const zSaid = body['z'] !== undefined && body['z'] !== null;
    if (!zSaid && spec.surface !== 'water' && spec.surface !== 'both') return spot(body);
    const map = mapAsked(body['map']);
    const { width, height } = world.map(map);
    const x = whole(body, 'x', 0, width - 1, 'X');
    const y = whole(body, 'y', 0, height - 1, 'Y');
    // Where nothing stands, the sea's height.
    const z = zSaid ? whole(body, 'z', -128, 127, 'Z') : (world.standableZ(map, x, y) ?? -5);
    return { map, x, y, z };
  };
  /** A spawner as the reads give it: the record, its spec (an empty record for one of one kind), and what it is doing now. */
  const spawnerRow = (s: SpawnerRecord) => ({
    id: s.id,
    kind: s.kind,
    count: s.count,
    map: s.map,
    x: s.x,
    y: s.y,
    z: s.z,
    range: s.range,
    respawnSeconds: s.respawnSeconds,
    spec: s.spec ?? {},
    status: spawnerKeeper()?.spawnerStatus?.(s.id) ?? null,
  });
  /** A spawner as a file keeps it: no shard's id, its file name first. */
  const spawnerInFile = (s: SpawnerRecord) => ({
    uid: s.spec?.uid ?? '',
    map: s.map,
    x: s.x,
    y: s.y,
    z: s.z,
    kind: s.kind,
    count: s.count,
    range: s.range,
    respawnSeconds: s.respawnSeconds,
    spec: s.spec ?? {},
  });
  /** A spawner's record and spec as one flat record, to say what a change changes. */
  const flatSpawner = (s: Omit<SpawnerRecord, 'id'>): Record<string, unknown> => ({
    kind: s.kind,
    count: s.count,
    map: s.map,
    x: s.x,
    y: s.y,
    z: s.z,
    range: s.range,
    respawnSeconds: s.respawnSeconds,
    ...(s.spec ?? {}),
  });
  /** The fields that differ between two flat records, each side's. */
  const differences = (
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ): { before: Record<string, unknown>; after: Record<string, unknown> } => {
    const was: Record<string, unknown> = {};
    const now: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
      if (stable(before[key]) !== stable(after[key])) {
        was[key] = before[key] ?? null;
        now[key] = after[key] ?? null;
      }
    return { before: was, after: now };
  };

  /** Which spawners a read, a bulk action or an export is of. */
  interface SpawnerFilter {
    map?: number;
    x?: number;
    y?: number;
    range?: number;
    source?: string;
    tag?: string;
    state?: string;
    kind?: string;
    text?: string;
    ids?: Set<number>;
  }
  /** A filter from a query or a body's `filter`: every field optional, words matched without regard to case. */
  const spawnerFilter = (get: (key: string) => unknown): SpawnerFilter => {
    const said = (key: string): unknown => {
      const value = get(key);
      return value === undefined || value === null || value === '' ? undefined : value;
    };
    const number = (key: string, most: number, what: string): number | undefined => {
      const value = said(key);
      if (value === undefined) return undefined;
      const n = typeof value === 'number' ? value : Number(value);
      if (!Number.isInteger(n) || n < 0 || n > most)
        throw new HttpError(400, `${what} must be a whole number from 0 to ${most}.`);
      return n;
    };
    const word = (key: string): string | undefined => {
      const value = said(key);
      if (value === undefined) return undefined;
      if (typeof value !== 'string') throw new HttpError(400, `"${key}" must be words.`);
      return value.trim().toLowerCase() || undefined;
    };
    const filter: SpawnerFilter = {};
    const map = number('map', 255, 'The map');
    const x = number('x', 10_000, 'X');
    const y = number('y', 10_000, 'Y');
    const range = number('range', 10_000, 'The range');
    if ((x === undefined) !== (y === undefined))
      throw new HttpError(400, 'Say both x and y, or neither.');
    if (map !== undefined) filter.map = map;
    if (x !== undefined && y !== undefined) Object.assign(filter, { x, y, range: range ?? 50 });
    for (const key of ['source', 'tag', 'state', 'kind', 'text'] as const) {
      const value = word(key);
      if (value !== undefined) filter[key] = value;
    }
    const ids = said('ids');
    if (ids !== undefined) {
      const list: unknown = typeof ids === 'string' ? ids.split(',').map(Number) : ids;
      if (!Array.isArray(list) || !list.every((id) => Number.isInteger(id)))
        throw new HttpError(400, '"ids" must be a list of spawner ids.');
      filter.ids = new Set(list as number[]);
    }
    return filter;
  };
  /** A body's `filter`: a record of the read's fields, or none (every spawner). */
  const bodyFilter = (body: Body): SpawnerFilter => {
    const given = body['filter'];
    if (given === undefined || given === null) return {};
    if (typeof given !== 'object' || Array.isArray(given))
      throw new HttpError(400, '"filter" must be a record of the fields GET /api/spawners takes.');
    return spawnerFilter((key) => (given as Body)[key]);
  };
  /** The spawners a filter takes, by id; what they are doing asked last, as it is the dearest to know. */
  const spawnersMatching = (filter: SpawnerFilter): SpawnerRecord[] => {
    const found: SpawnerRecord[] = [];
    for (const s of world.spawners.values()) {
      if (filter.ids && !filter.ids.has(s.id)) continue;
      if (filter.map !== undefined && s.map !== filter.map) continue;
      if (filter.x !== undefined && filter.y !== undefined) {
        const range = filter.range ?? 50;
        if (Math.abs(s.x - filter.x) > range || Math.abs(s.y - filter.y) > range) continue;
      }
      const spec = s.spec ?? {};
      if (filter.source !== undefined && (spec.source ?? '').toLowerCase() !== filter.source)
        continue;
      if (
        filter.tag !== undefined &&
        !(spec.tags ?? []).some((tag) => tag.toLowerCase() === filter.tag)
      )
        continue;
      if (filter.kind !== undefined && !kindsOf(s).includes(filter.kind)) continue;
      if (filter.text !== undefined) {
        const words = [
          spec.name,
          spec.notes,
          spec.uid,
          spec.group,
          ...(spec.tags ?? []),
          ...kindsOf(s),
        ]
          .filter(Boolean)
          .join('\n')
          .toLowerCase();
        if (!words.includes(filter.text)) continue;
      }
      if (
        filter.state !== undefined &&
        spawnerKeeper()?.spawnerStatus?.(s.id)?.state.toLowerCase() !== filter.state
      )
        continue;
      found.push(s);
    }
    return found.sort((a, b) => a.id - b.id);
  };
  /** Gives a spawner a file name where it has none, quietly: it changes nothing it does. */
  const giveUid = (s: SpawnerRecord): void => {
    if (s.spec?.uid) return;
    s.spec = { uid: newSpawnerUid(), ...(s.spec ?? {}) };
    world.changes.spawner(s);
  };
  /** A spawner by the id in a body: 404 if there is none. */
  const spawnerAsked = (body: Body): SpawnerRecord => {
    const id = typeof body['id'] === 'number' ? body['id'] : -1;
    const found = world.spawners.get(id);
    if (!found) throw new HttpError(404, 'There is no such spawner.');
    return found;
  };

  const reads: Record<string, Read> = {
    '/api/session': (admin) => ({ account: admin, serverName: config.serverName }),

    '/api/login-service': () => loginService(),

    // With how updating from the panel stands, for the card to show each step as it goes.
    '/api/version': async (admin, _query, staff, asked) => ({
      ...versionView(await updates(false)),
      update: updateApi.view(admin, staff, asked),
    }),

    // Where players reach the shard, and the last check of it from outside; a hosted shard's network is its host's.
    '/api/server/reach': () => ({
      port: ctx.listenPort,
      listensOn: config.host,
      sentTo: config.publicAddress,
      offered: !config.hosted,
      last: config.hosted ? null : reachChecker.last(ctx.listenPort),
    }),

    // The world's drive, and what in the data folder takes the most of it: read when asked, kept a minute.
    '/api/storage': async () => {
      const storage = deps.storage;
      const disk = storage
        ? diskView(await storage.disk.check(), await storage.disk.parts(), {
            path: !config.hosted,
          })
        : null;
      return {
        disk,
        saving: storage?.saveTrouble.failing ?? null,
        backups: {
          count: listBackups(config.dataDir).length,
          keep: config.backupsToKeep,
          copies: await copiesView(),
        },
        // A hosted shard's disk is its host's: the warning's limit is theirs to set.
        hosted: config.hosted,
      };
    },

    '/api/status': () => {
      const map = world.map(0);
      // Ships are multis as houses are, kept with them, but are counted as ships, as `/api/world` lists them.
      const boats = world.services.get('boats') as
        { find?(serial: number): number | undefined } | undefined;
      let ships = 0;
      for (const serial of world.houses.keys()) if (boats?.find?.(serial) === serial) ships++;
      return {
        serverName: config.serverName,
        loginService: loginService(),
        era: { key: world.era, name: eraOf(world.era).name },
        restoreAtStart: pendingRestore(config.dataDir)?.backup ?? null,
        restoreMomentAt: pendingRestore(config.dataDir)?.moment?.at ?? null,
        uptimeSeconds: Math.round((Date.now() - deps.startedAt) / 1000),
        players: ctx.sessions.size,
        creatures: npcs.npcs.size,
        items: world.items.size,
        spawners: world.spawners.size,
        houses: world.houses.size - ships,
        ships,
        accounts: accounts.size,
        characters: world.characters.size,
        tick: {
          lastMs: ctx.loop.stats.lastMs,
          worstMs: ctx.loop.stats.maxMs,
          missed: ctx.loop.stats.overruns,
        },
        save: {
          lastMs: ctx.saveStats.lastMs,
          worstMs: ctx.saveStats.maxMs,
          rows: ctx.saveStats.rows,
          // What could not be saved, tried again at every save: the panel warns of it on every page.
          unsaved: [...(ctx.saveStats.unsaved ?? [])].map(([what, { message, since }]) => ({
            what,
            message,
            since,
          })),
          // Saves failing (a full disk among the reasons): the panel warns of it on every page.
          failing: deps.storage?.saveTrouble.failing ?? null,
        },
        // The room on the world's drive, as last read (a minute at most): where it is, and what takes it, are /api/storage's.
        disk: diskView(deps.storage?.disk.last ?? null, null, { path: false }),
        memoryMb: Math.round(process.memoryUsage().rss / 2 ** 20),
        map: {
          name: map.name,
          width: map.width,
          height: map.height,
          drawable: Boolean(map.tiles && world.radarColors),
        },
        // Every map the world has open, for the live map's picker: Felucca's is `map`.
        maps: [...world.maps.values()]
          .filter((one) => world.mapOpen(one.id))
          .map((one) => ({
            id: one.id,
            name: one.name,
            width: one.width,
            height: one.height,
            drawable: Boolean(one.tiles && world.radarColors),
          })),
        content: {
          creatures: Object.keys(world.content.creatures).length,
          weapons: world.content.weapons.size,
          armor: world.content.armor.size,
          recipes: Object.values(world.content.crafts).reduce(
            (sum, trade) => sum + trade.recipes.length,
            0,
          ),
        },
        pendingRestart: settings.pendingRestart.length,
        // The help pages waiting, for the panel's menu (null where no script offers the help menu),
        // and the newest page's number, so the panel can say when one comes in.
        ...(() => {
          const queue = (world.services.get('help') as unknown as HelpService | undefined)?.pages();
          return {
            pagesWaiting: queue?.length ?? null,
            pagesNewest: queue ? queue.reduce((most, page) => Math.max(most, page.id), 0) : null,
          };
        })(),
        canShutDown: deps.shutdown !== undefined,
        canRestart: deps.restart !== undefined,
        runByService: deps.runByService === true,
        // A restart or shutdown counting down, and the daily restart: the panel shows them on every page.
        countdown: countdown.view,
        dailyRestart: deps.daily?.view ?? null,
      };
    },

    '/api/metrics': () => ({
      intervalSeconds: deps.metrics.intervalSeconds,
      samples: deps.metrics.samples,
    }),

    '/api/performance': () => {
      const profiler = ctx.profiler;
      if (!profiler) throw new HttpError(404, 'This server measures nothing.');
      return {
        settings: profiler.settings,
        limits: PROFILER_LIMITS,
        tick: {
          ms: ctx.loop.tickMs,
          lastMs: ctx.loop.stats.lastMs,
          worstMs: ctx.loop.stats.maxMs,
          missed: ctx.loop.stats.overruns,
        },
        save: {
          lastMs: ctx.saveStats.lastMs,
          worstMs: ctx.saveStats.maxMs,
          // Where the last save that wrote anything spent its time, and how many changes it had.
          lastParts: ctx.saveStats.lastParts ?? {},
          lastCounts: ctx.saveStats.lastCounts ?? {},
          checkpoints: checkpointsNow(ctx.saveStats.checkpoints),
          writing: writingNow(ctx.saveStats.writing),
        },
        eventLoop: profiler.loopDelay(),
        top: {
          minute: profiler.top('minute'),
          tenMinutes: profiler.top('tenMinutes'),
          sinceStart: profiler.top('start'),
        },
        owners: profiler.byOwner(),
        slow: [...profiler.slow].reverse(),
        recording: ctx.cpu?.active ?? null,
        recordings: ctx.cpu?.recordings ?? [],
        startedAt: new Date(profiler.startedAt).toISOString(),
      };
    },

    '/api/performance/recording': (_admin, query) => {
      const name = query.get('name') ?? '';
      const file = ctx.cpu?.file(name);
      if (file === undefined) throw new HttpError(404, 'There is no recording by that name.');
      return file;
    },

    '/api/players': () => [
      ...[...ctx.sessions.values()].flatMap((conn) => {
        const m = conn.mobile;
        if (!m) return [];
        return [
          {
            serial: m.serial,
            name: m.name,
            account: conn.account?.username ?? '',
            address: conn.remoteAddress,
            // The client's encryption: none (ClassicUO, a patched client), or which the official client's.
            encryption: conn.encryption ?? 'none',
            map: m.map,
            x: m.x,
            y: m.y,
            z: m.z,
            hits: m.hits,
            hitsMax: m.hitsMax,
            dead: m.dead,
            staff: m.accessLevel > 0,
            lingering: false,
          },
        ];
      }),
      // Those whose connection has closed but who are still in the world for a while (world/departure.ts).
      ...lingerers(world).map((m) => ({
        serial: m.serial,
        name: m.name,
        account: m.lingering?.account ?? '',
        address: '',
        map: m.map,
        x: m.x,
        y: m.y,
        z: m.z,
        hits: m.hits,
        hitsMax: m.hitsMax,
        dead: m.dead,
        staff: m.accessLevel > 0,
        lingering: true,
      })),
    ],

    '/api/accounts': (_admin, query) => {
      const views = (list: Iterable<AccountRecord>) => [...list].map(accountView);
      const all = [...accounts.all()];
      const exact = query.get('account')?.trim().toLowerCase();
      const words = query.get('q')?.trim().toLowerCase() ?? '';
      const filter = query.get('filter')?.trim() || 'all';
      if (!ACCOUNT_FILTERS.includes(filter as never))
        throw new HttpError(400, `"filter" is one of ${ACCOUNT_FILTERS.join(', ')}.`);
      // The login service's admins are staff on every shard, though a shard keeps no role for them.
      const alsoStaff = new Set(
        (query.get('alsoStaff') ?? '')
          .split(',')
          .map((one) => one.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 100),
      );
      const now = accounts.now();
      const tests: Record<(typeof ACCOUNT_FILTERS)[number], (a: AccountRecord) => boolean> = {
        all: () => true,
        online: (a) => ctx.sessions.has(a.username.toLowerCase()),
        staff: (a) => role(a.username) !== '' || alsoStaff.has(a.username.toLowerCase()),
        banned: (a) => bannedNow(a, now),
      };
      // By its name, its characters' names, or an address it has logged in from or is in the game from.
      const found = all.filter(
        (a) =>
          (!exact || a.username.toLowerCase() === exact) &&
          (!words ||
            [
              a.username,
              ...a.characters.map((serial) =>
                serial === null ? '' : (world.characters.get(serial)?.name ?? ''),
              ),
              ...(a.loginAddresses ?? []),
              ctx.sessions.get(a.username.toLowerCase())?.remoteAddress ?? '',
            ].some((text) => text.toLowerCase().includes(words))),
      );
      const shown = found.filter(tests[filter as (typeof ACCOUNT_FILTERS)[number]]);
      // Without `limit`, every account matched, as the list always was.
      if (!query.has('limit')) return views(shown);
      const number = (key: string, least: number, most: number, or: number): number => {
        const raw = query.get(key);
        if (raw === null || raw === '') return or;
        const n = Number(raw);
        if (!Number.isInteger(n) || n < least || n > most)
          throw new HttpError(400, `"${key}" is a whole number from ${least} to ${most}.`);
        return n;
      };
      const limit = number('limit', 1, 200, 50);
      const offset = number('offset', 0, Number.MAX_SAFE_INTEGER, 0);
      return {
        total: shown.length,
        offset,
        limit,
        // How many of those the search finds are in each filter, and how many there are in all.
        counts: Object.fromEntries(
          ACCOUNT_FILTERS.map((key) => [key, found.filter(tests[key]).length]),
        ),
        accountsInAll: all.length,
        charactersInAll: all.reduce(
          (sum, a) =>
            sum +
            a.characters.filter((serial) => serial !== null && world.characters.has(serial)).length,
          0,
        ),
        accounts: views(shown.slice(offset, offset + limit)),
      };
    },

    '/api/security': async () => {
      // Each address accounts have logged in from, with the accounts, as ServUO's IPTable counts the first.
      const byAddress = new Map<string, { made: string[]; used: string[] }>();
      for (const account of accounts.all()) {
        (account.loginAddresses ?? []).forEach((address, i) => {
          const entry = byAddress.get(address) ?? { made: [], used: [] };
          (i === 0 ? entry.made : entry.used).push(account.username);
          byAddress.set(address, entry);
        });
      }
      // On a login service most logins are checked there: its slowed addresses are asked for too.
      const slowed = await ctx.security.throttledEverywhere();
      return {
        firewall: ctx.security.firewall,
        throttled: slowed.throttled,
        // Why the login service's slowed addresses are not in the list, or null when they are (or there is none).
        throttledMissing: slowed.missing,
        addresses: [...byAddress.entries()]
          .map(([address, { made, used }]) => ({
            address,
            made,
            used,
            blocked: ctx.security.blockedBy(address)?.entry ?? null,
          }))
          .sort((a, b) => b.made.length + b.used.length - (a.made.length + a.used.length)),
        limits: {
          accountsPerAddress: config.accountsPerAddress,
          connectionsPerAddress: config.connectionsPerAddress,
          throttleFailedLogins: config.throttleFailedLogins,
          exempt: config.addressLimitExempt ?? '',
        },
      };
    },

    '/api/character': (_admin, query) => {
      const { record, mobile } = character({ serial: Number(query.get('serial')) });
      if (mobile) mobile.writeBack();
      const worn = world.items.childrenOf(record.serial);
      const pack = worn.find((item) => item.place.kind === 'equipped' && item.place.layer === 21);
      // Whose character it is, looked up once: it is asked for more than once below.
      const owner = ownerOf(record.serial);
      const view = {
        serial: record.serial,
        name: record.name,
        account: owner?.username ?? '',
        // What staff have done to their account (warnings, jailings, bans...), newest first: the last CHARACTER_HISTORY, and how many warnings in all.
        moderation: owner
          ? {
              warnings: (owner.history ?? []).filter((entry) => entry.what === 'warn').length,
              banned: bannedNow(owner, accounts.now()),
              ban: banView(owner, accounts.now()),
              history: historyView(owner).slice(0, CHARACTER_HISTORY),
              steps: owner.history?.length ?? 0,
            }
          : null,
        online: mobile !== undefined,
        dead: record.dead === true,
        female: record.female,
        // Human, elf or gargoyle: what they were made as, or for an older character what their body is.
        race: record.race ?? raceOfBody(record.body),
        body: record.body,
        map: record.map,
        x: record.x,
        y: record.y,
        z: record.z,
        // Whether staff have them in jail (game/law/jail.ts): by whom, and since when.
        jailed: (() => {
          const jail = world.services.get('jail') as
            { jailed?(): Record<string, { by: string; at: number }> } | undefined;
          const found = jail?.jailed?.()[record.serial];
          return found ? { by: found.by, since: new Date(found.at).toISOString() } : null;
        })(),
        // A thief's victims, who may attack them freely until they die (game/law/crime.ts, kept with the thief as
        // `permaFlags`): by the law's own reading where they are in the game, else as kept with them.
        permaFlaggedBy: (() => {
          const law = world.services.get('law') as
            { permaFlagged?(thief: unknown): number[] } | undefined;
          const handle = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          const kept =
            handle && law?.permaFlagged ? law.permaFlagged(handle) : record.props?.['permaFlags'];
          return (Array.isArray(kept) ? kept : [])
            .filter((serial): serial is number => typeof serial === 'number')
            .map((serial) => ({ serial, name: world.characters.get(serial)?.name ?? null }));
        })(),
        // Released while logged out, and let out of the jail as they next log in: by whom, and when it was said.
        releaseOwed: (() => {
          const jail = world.services.get('jail') as
            { owed?(): Record<string, { by: string; at: number }> } | undefined;
          const found = jail?.owed?.()[record.serial];
          return found ? { by: found.by, since: new Date(found.at).toISOString() } : null;
        })(),
        str: record.str,
        dex: record.dex,
        int: record.int,
        hits: mobile?.hits ?? record.hits ?? null,
        hitsMax: mobile?.hitsMax ?? 50 + Math.floor(record.str / 2),
        stam: mobile?.stam ?? record.stam ?? record.dex,
        mana: mobile?.mana ?? record.mana ?? record.int,
        weight: carriedWeight(world, mobile ?? record),
        maxWeight: carryLimit(world, mobile ?? new Mobile(record)),
        armour: armourRating(world, mobile ?? new Mobile(record)),
        // From Age of Shadows on, what they resist of each kind of harm, as their status bar shows it: only while they are in the game.
        resists: (() => {
          const rules = world.services.get('combat-rules') as
            { status?(who: unknown): { resists?: readonly number[]; armour: number } } | undefined;
          if (!mobile || !world.handleOf || !atLeast(world.era, 'aos') || !rules?.status)
            return null;
          const shown = rules.status(world.handleOf(mobile));
          const [fire, cold, poison, energy] = shown.resists ?? [0, 0, 0, 0];
          return { physical: shown.armour, fire, cold, poison, energy };
        })(),
        // Fame and karma, kept with the character in every era; tithing points and a necromancer's form from Age of Shadows on.
        standing: (() => {
          const kept = record.props ?? {};
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          const fame = world.services.get('fame') as { title?(who: unknown): string } | undefined;
          const necromancy = world.services.get('necromancy') as
            { formOf?(who: unknown): string | undefined } | undefined;
          const aos = atLeast(world.era, 'aos');
          return {
            fame: Number(kept['fame'] ?? 0),
            karma: Number(kept['karma'] ?? 0),
            karmaLocked: kept['karmaLocked'] === true,
            title: being !== undefined ? (fame?.title?.(being) ?? null) : null,
            tithing: aos ? Number(kept['tithing'] ?? 0) : null,
            form: aos && being !== undefined ? (necromancy?.formOf?.(being) ?? null) : null,
          };
        })(),
        weapon: (() => {
          const held = [1, 2]
            .map((layer) =>
              worn.find((item) => item.place.kind === 'equipped' && item.place.layer === layer),
            )
            .find((item) => item && world.weaponOf(item));
          const definition = held && world.weaponOf(held);
          if (!held || !definition) return null;
          // How far they reach with it now: a thrown weapon by their strength (game/combat/throwing.ts), anything else its own.
          const combat = world.services.get('combat') as
            { reachOf?(who: unknown, weapon: unknown): number } | undefined;
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          const reach =
            being && combat?.reachOf
              ? combat.reachOf(being, (being as { weapon: unknown }).weapon)
              : (definition.ranged?.range ?? 1);
          return { ...weaponView(held.itemId, definition), reach };
        })(),
        // What is on them for now. All of it ends when they leave the game, so someone offline has none.
        state: {
          hidden: mobile?.hidden === true,
          warMode: mobile?.warMode === true,
          meditating: mobile?.meditating === true,
          paralyzed: mobile?.paralyzed === true,
          // Held by staff ([freeze), or while waiting to be taken out of where they are stuck: not saved.
          frozen: mobile?.frozen === true,
          // A gargoyle in the air, from Stygian Abyss on (game/people/flying.ts): not saved.
          flying: mobile?.flying === true,
          // Battle Lust's points, from Stygian Abyss on (game/items/sa-properties.ts; null before): not saved.
          battleLust: (() => {
            const sa = world.services.get('sa-properties') as
              { lustOf?(who: unknown): number } | undefined;
            if (!sa?.lustOf || !atLeast(world.era, 'sa')) return null;
            return mobile && world.handleOf ? sa.lustOf(world.handleOf(mobile)) : 0;
          })(),
          // From Stygian Abyss on (null before): a scroll of alacrity's skill and its end (game/skills/; saved, and running on while away), and
          // what the treasure chests' charged artifacts have on them (game/features/treasure-maps/: free uses of mana left, a surge's kind, a ward's kind; not saved).
          alacrity: (() => {
            const alacrity = world.services.get('alacrity') as
              { active?(who: unknown): { skill: string; until: number } | undefined } | undefined;
            if (!alacrity?.active || !atLeast(world.era, 'sa') || !mobile || !world.handleOf)
              return null;
            const on = alacrity.active(world.handleOf(mobile));
            return on ? { skill: on.skill, until: new Date(on.until).toISOString() } : null;
          })(),
          charged: (() => {
            const charged = world.services.get('treasure-artifacts') as
              { on?(who: unknown): { phase?: number; surge?: string; ward?: string } } | undefined;
            if (!charged?.on || !atLeast(world.era, 'sa')) return null;
            return mobile && world.handleOf ? charged.on(world.handleOf(mobile)) : {};
          })(),
          // Their words go nowhere ([squelch): saved with them.
          squelched: record.props?.['squelched'] === true,
          // Nothing can harm them and they harm nothing ([blessed): saved with them.
          blessed: record.blessed === true,
          casting: mobile !== undefined && (mobile.castTimer !== undefined || mobile.spellTarget),
          poison: mobile?.poison
            ? { level: mobile.poison.level, name: POISON_NAMES[mobile.poison.level] ?? '' }
            : null,
          fighting: mobile?.combatant
            ? {
                serial: mobile.combatant.serial,
                name: mobile.combatant.name,
                player: !mobile.combatant.npc,
              }
            : null,
          // Kept by the bandaging script, on what scripts know of them for as long as they are in the game.
          bandaging:
            (mobile &&
              (ctx.scripts.being(mobile).data['bandaging'] as
                { serial: number; name: string; slips: number } | undefined)) ??
            null,
          statChanges: mobile
            ? {
                str: mobile.str - record.str,
                dex: mobile.dex - record.dex,
                int: mobile.int - record.int,
              }
            : { str: 0, dex: 0, int: 0 },
          reactiveArmour: mobile?.reactiveArmour ?? 0,
          magicReflection: (mobile?.magicReflect ?? 0) > 0,
          protection: (mobile?.protection ?? 0) > 0,
          armourBonus: mobile?.armourBonus ?? 0,
          // Kept by the disguises script: going about under another name (Incognito), in another body (Polymorph), or in a disguise kit's disguise.
          disguise:
            (mobile &&
              (ctx.scripts.being(mobile).data['disguise'] as { kind: string } | undefined)?.kind) ??
            null,
          // A disguise kit's: the seconds of play it has left.
          disguiseSeconds:
            (mobile &&
              (
                world.services.get('disguises') as
                  { kitLeft?(who: unknown): number | undefined } | undefined
              )?.kitLeft?.(ctx.scripts.being(mobile))) ??
            null,
        },
        // From Mondain's Legacy on, the buff and debuff icons by their status bar (the buff-icons script): each by the client's number and
        // the script's name for it, the client's words for its title and description, what fills its blanks, and the seconds it has left.
        buffs: (() => {
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          const shown =
            (being as { buffs?: readonly BuffView[] } | undefined)?.buffs ?? ([] as BuffView[]);
          const icons = world.services.get('buff-icons') as
            { nameOf?(icon: number): string | undefined } | undefined;
          return shown.map((buff) => ({
            icon: buff.icon,
            name: icons?.nameOf?.(buff.icon) ?? null,
            title: buff.title,
            secondary: buff.secondary,
            args: buff.args?.split('\t') ?? [],
            seconds: buff.seconds ?? null,
          }));
        })(),
        // What serves them, wherever it is: pets they have tamed, and what they have summoned. How a pet feels is the pets script's to say.
        pets: [...npcs.npcs]
          .filter((npc) => npc.npc?.master === record.serial)
          .map((npc) => ({
            serial: npc.serial,
            name: npc.name,
            kind: npc.npc?.kind ?? '',
            summoned: npc.npc?.summoned === true,
            map: npc.map,
            x: npc.x,
            y: npc.y,
            hits: npc.hits,
            hitsMax: npc.hitsMax,
            mood:
              (
                world.services.get('pets') as unknown as
                  { mood?(creature: unknown): string | undefined } | undefined
              )?.mood?.(ctx.scripts.being(npc)) ?? null,
            // From Time of Legends, its animal training (the pet-training script): its slots, the taming it takes, its progress and points, and what it has been trained in.
            training: (() => {
              const p = (
                world.services.get('pet-training') as
                  { profileOf?(pet: unknown): Record<string, unknown> | undefined } | undefined
              )?.profileOf?.(ctx.scripts.being(npc));
              return p
                ? {
                    slots: p['slots'],
                    maxSlots: p['max'],
                    tame: p['tame'],
                    begun: p['begun'],
                    progress: p['progress'],
                    points: p['points'],
                    powerHour: p['power'],
                    magical: p['magical'] ?? null,
                    advancements: p['advancements'],
                  }
                : null;
            })(),
          })),
        kills: mobile?.kills ?? record.kills ?? 0,
        shortMurders: mobile?.shortMurders ?? record.shortMurders ?? 0,
        criminal: mobile?.criminal ?? record.criminal === true,
        murderer: world.law.isMurderer({ kills: mobile?.kills ?? record.kills ?? 0 }),
        skills: SKILL_NAMES.map((name, id) => ({
          id,
          name,
          points: (record.skills?.[id] ?? 0) / 10,
        })),
        wearing: worn.flatMap((item) =>
          item.place.kind === 'equipped' && item.place.layer <= 24
            ? [{ itemId: item.itemId, layer: item.place.layer }]
            : [],
        ),
        packItems: pack
          ? world.items
              .childrenOf(pack.serial)
              .map((item) => ({ itemId: item.itemId, amount: item.amount }))
          : [],
        // What they have written on their paperdoll's scroll, and whether staff have locked it (the profiles script).
        profile: {
          text: typeof record.props?.['profile'] === 'string' ? record.props['profile'] : '',
          locked: record.props?.['profileLocked'] === true,
        },
        // The quest they are on, and its newest objective (the quests script), and the quests they wait to take again.
        quest: (() => {
          const quest = record.props?.['quest'] as
            | {
                key?: unknown;
                objectives?: { key?: unknown; progress?: unknown; done?: unknown }[];
              }
            | undefined;
          const last = quest?.objectives?.at(-1);
          const waiting = Object.keys(
            (record.props?.['questsDone'] as Record<string, number> | undefined) ?? {},
          );
          return quest && typeof quest.key === 'string'
            ? {
                key: quest.key,
                objective: typeof last?.key === 'string' ? last.key : null,
                progress: Number(last?.progress ?? 0),
                done: last?.done === true,
                waiting,
              }
            : waiting.length > 0
              ? { key: null, objective: null, progress: 0, done: false, waiting }
              : null;
        })(),
        // From Mondain's Legacy on: the quests they hold, the chains they have begun and the quests remembered as done (the ml-quests script).
        mlQuests:
          (
            world.services.get('ml-quests') as
              { describe?(saved: Readonly<Record<string, unknown>>): unknown } | undefined
          )?.describe?.(record.props ?? {}) ?? null,
        // From Mondain's Legacy on: their own points for each Community Collection, the reward titles they have been given and the one they show (the collections script); null before.
        collections:
          (
            world.services.get('collections') as
              { describe?(saved: Readonly<Record<string, unknown>>): unknown } | undefined
          )?.describe?.(record.props ?? {}) ?? null,
        // The help menu: whether they may page staff, and their page in the queue, if they have one (the help script).
        help: {
          pagingSquelched: record.props?.['pagingSquelched'] === true,
          page:
            (world.services.get('help') as unknown as HelpService | undefined)
              ?.pages()
              .find((page) => page.sender === record.serial)?.id ?? null,
        },
        // Their ethic, Hero or Evil, with its life force and history, if they follow one (the ethics script, shut unless staff open it).
        ethic: (() => {
          const ethics = world.services.get('ethics') as unknown as EthicsService | undefined;
          const kept = ethics?.of(record.serial);
          return kept
            ? {
                ethic: kept.ethic,
                power: kept.power,
                history: kept.history,
                shielded: kept.shielded,
                open: ethics?.enabled() === true,
              }
            : null;
        })(),
        // From Mondain's Legacy on: whether they have learnt Spellweaving, their arcane focus, and what the art has on them now (the spellweaving script); null before.
        spellweaving: (() => {
          const art = world.services.get('spellweaving') as
            | {
                woven(who: unknown): { name: string; seconds?: number; amount?: number }[];
                focusOf(who: unknown): number;
                focusSeconds(who: unknown): number;
              }
            | undefined;
          if (!art) return null;
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          return {
            learned: record.props?.['spellweaving'] === true,
            focus: being
              ? { strength: art.focusOf(being), seconds: art.focusSeconds(being) }
              : null,
            effects: being ? art.woven(being) : [],
          };
        })(),
        // Their champion titles (points by spawn, the Harrower's, shown or not) and, from Stygian Abyss, what they have chosen in the titles menu (the titles script).
        titles: (() => {
          const titles = world.services.get('titles') as
            | { describe(who: unknown, saved: Readonly<Record<string, unknown>>): unknown }
            | undefined;
          if (!titles) return null;
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          return titles.describe(being, record.props ?? {});
        })(),
        // From Stygian Abyss on: the mastery they are on with its title, how far each is learnt, the songs they have going and those on them, and the Virtuoso's bonus (the masteries script); null before.
        masteries: (() => {
          const art = world.services.get('masteries') as
            | { describe(who: unknown, saved: Readonly<Record<string, unknown>>): unknown }
            | undefined;
          if (!art) return null;
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          return art.describe(being, record.props ?? {});
        })(),
        // From Stygian Abyss on: their power in Mysticism and what the art has on them now (the mysticism script); null before.
        mysticism: (() => {
          const art = world.services.get('mysticism') as
            | {
                power(who: unknown): number;
                effects(who: unknown): { name: string; seconds?: number; amount?: number }[];
              }
            | undefined;
          if (!art) return null;
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          return {
            power: being ? art.power(being) : null,
            effects: being ? art.effects(being) : [],
          };
        })(),
        // From High Seas on, the revamped dungeons' standing kept on them: Despise's Dungeon Crystal Points (the despise script); their step of Exploring the Deep and its title (the exploring-the-deep script); their Blackthorn points and Minax count and chance (the blackthorn-dungeon script); whether they have read the Scroll of Valiant Commendation (the exodus-encounter script); each null before.
        ...Object.fromEntries(
          (
            [
              ['despise', 'despise'],
              ['exploringTheDeep', 'exploring-the-deep'],
              ['blackthorn', 'blackthorn-dungeon'],
              ['exodus', 'exodus-encounter'],
            ] as const
          ).map(([key, name]) => [
            key,
            (
              world.services.get(name) as
                { describe?(saved: Readonly<Record<string, unknown>>): unknown } | undefined
            )?.describe?.(record.props ?? {}) ?? null,
          ]),
        ),
        // Their virtues (the virtues script): each one's points, path and most; from Time of Legends the Humility Hunt they are on, the Spirituality shield on them and the pets they embraced with Humility.
        virtues:
          (
            world.services.get('virtues') as
              { of(serial: number, saved: Readonly<Record<string, unknown>>): unknown } | undefined
          )?.of(record.serial, record.props ?? {}) ?? null,
        // From High Seas on: their Clean Up Britannia points (the cleanup-britannia script); null before.
        cleanupPoints:
          (
            world.services.get('cleanup-britannia') as
              { of(saved: Readonly<Record<string, unknown>>): number } | undefined
          )?.of(record.props ?? {}) ?? null,
        // From High Seas on: their New Magincia messages (the new-magincia script), soonest to expire first: each one's
        // `id` (to delete it by), its `title` and `body` (the client's words by number, or words), the `args` that fill
        // the body's blanks, the `text` as the client shows it where the server has the client's words, and when it came
        // (`at`) and goes (`expires`); null where the script is not running.
        maginciaMessages: (() => {
          const lottery = world.services.get('new-magincia') as
            | {
                messages?(serial: number): {
                  id?: number;
                  title?: number | string;
                  body: number | string;
                  args?: string;
                  at: number;
                  expires?: number;
                }[];
              }
            | undefined;
          if (!lottery?.messages) return null;
          // The client's words, read only where a message is in them.
          const inWords = (cliloc: ClientWords, said: number | string, args?: string) =>
            typeof said === 'string'
              ? said
              : cliloc(said) === undefined
                ? null
                : translate({ ...NO_PICTURES, cliloc }, said, args ?? '').replace(/<[^>]*>/g, '');
          const messages = lottery.messages(record.serial);
          if (messages.length === 0) return [];
          return withClientWords(clientDataDir(config, world.era).dir, (cliloc) =>
            messages.map((one) => ({
              id: one.id ?? null,
              title: one.title ?? null,
              body: one.body,
              args: one.args?.split('	') ?? [],
              text: {
                title: one.title === undefined ? null : inWords(cliloc, one.title),
                body: inWords(cliloc, one.body, one.args),
              },
              at: new Date(one.at).toISOString(),
              expires: one.expires === undefined ? null : new Date(one.expires).toISOString(),
            })),
          );
        })(),
        // From High Seas on: their Vice vs Virtue standing (the vvv script): whether a member, their silver, the end of their quitting, whether a participant, and their score, kills, deaths, assists, sigils stolen and returned and traps disarmed; null if never in it, or before.
        vvv:
          (world.services.get('vvv') as { of(serial: number): unknown } | undefined)?.of(
            record.serial,
          ) ?? null,
        // From Stygian Abyss on: their loyalty to the Gargoyle Queen, in points with its rank (the queens-loyalty script); null before.
        queensLoyalty: (() => {
          const loyalty = world.services.get('queens-loyalty') as
            | {
                of(
                  saved: Readonly<Record<string, unknown>>,
                  race?: string,
                ): { points: number; rank: string };
              }
            | undefined;
          return loyalty
            ? loyalty.of(record.props ?? {}, record.race ?? raceOfBody(record.body))
            : null;
        })(),
        // From High Seas on: what each loyalty city thinks of them (love, hate, neutrality and the rating), their citizenship and its titles, a governor's title and the trade deal they use (the city-loyalty script), and their trade orders (city-trades); null before.
        cityLoyalty: (() => {
          const loyalty = world.services.get('city-loyalty') as
            { of(saved: Readonly<Record<string, unknown>>): Record<string, unknown> } | undefined;
          const trades = world.services.get('city-trades') as
            { of(saved: Readonly<Record<string, unknown>>): Record<string, unknown> } | undefined;
          return loyalty
            ? { ...loyalty.of(record.props ?? {}), trades: trades?.of(record.props ?? {}) ?? null }
            : null;
        })(),
        // From High Seas on: their standing with the fishmongers' guild and their orders (the professional-fishing script), and the fish pies they are under (the sea-fishing script); null before.
        fishing: world.services.get('professional-fishing')
          ? {
              reputation:
                (record.props?.['fishmongers'] as { reputation?: number } | undefined)
                  ?.reputation ?? 0,
              orders: ((record.props?.['fishOrders'] as unknown[] | undefined) ?? []).map(
                (order) => {
                  const one = order as {
                    id: number;
                    from: string;
                    to: string;
                    map: number;
                    lines: { fish: string; need: number; have: number }[];
                  };
                  return { id: one.id, from: one.from, to: one.to, map: one.map, lines: one.lines };
                },
              ),
              pies: Object.entries(
                (record.props?.['fishPies'] as Record<string, { until: number; pie: string }>) ??
                  {},
              )
                .filter(([, one]) => one.until > Date.now())
                .map(([, one]) => ({ pie: one.pie, until: new Date(one.until).toISOString() })),
            }
          : null,
        // From High Seas on: their points of the revamped dungeons, Shame's (crystals spent, for its altars) and the Void Pool's (for Vela's rewards); null before.
        dungeonPoints:
          world.services.get('shame') || world.services.get('void-pool')
            ? {
                shame: Number(record.props?.['shamePoints'] ?? 0) || 0,
                voidPool: Number(record.props?.['voidPoolPoints'] ?? 0) || 0,
              }
            : null,
        // From High Seas on, part 9b's standing kept on them, each null where its script is not running: their arena stats (the arenas script), their Fire Casino chips (fire-casino), their Treasures of Doom points and count (treasures-of-doom), and their bulk orders kept by each trade's vendors (bulk-orders, Publish 74).
        arenas: world.services.get('arenas')
          ? (() => {
              const stats = record.props?.['arenaStats'] as
                | {
                    survival?: number[];
                    team?: number[];
                    kills?: number;
                    deaths?: number;
                    openStats?: boolean;
                  }
                | undefined;
              const mode = (of: number[] | undefined) => ({
                wins: of?.[0] ?? 0,
                losses: of?.[1] ?? 0,
                draws: of?.[2] ?? 0,
              });
              return {
                survival: mode(stats?.survival),
                team: mode(stats?.team),
                kills: stats?.kills ?? 0,
                deaths: stats?.deaths ?? 0,
                openStats: stats?.openStats ?? true,
              };
            })()
          : null,
        casinoChips: world.services.get('fire-casino')
          ? Number(record.props?.['casinoChips'] ?? 0)
          : null,
        // Their account in the veterans' rewards program: its level, how many chosen of how many, the stat reward, the titles reached, the rewards it may choose now (veteran-rewards); null offline or where its script is not running.
        veteranRewards: (() => {
          const vets = world.services.get('veteran-rewards') as
            { describe?(who: unknown): unknown } | undefined;
          const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
          return being && vets?.describe ? vets.describe(being) : null;
        })(),
        // From Time of Legends on: their Treasures of Kotl City points and count toward an artifact (kotl-city); null where its script is not running.
        kotlCity: world.services.get('kotl-city')
          ? (() => {
              const kept = record.props?.['kotlCity'] as
                { points?: number; count?: number } | undefined;
              return { points: kept?.points ?? 0, count: kept?.count ?? 0 };
            })()
          : null,
        // From Time of Legends on: their Treasures of the Sorcerer's Dungeon points and count toward an artifact (sorcerers-dungeon); null where its script is not running.
        sorcerersDungeon: world.services.get('sorcerers-dungeon')
          ? (() => {
              const kept = record.props?.['sorcerersDungeon'] as
                { points?: number; count?: number } | undefined;
              return { points: kept?.points ?? 0, count: kept?.count ?? 0 };
            })()
          : null,
        // From Endless Journey on: their Treasures of Khaldun points and count toward an Artifact of the Cult (treasures-of-khaldun), and how far they are along Going Gumshoe (going-gumshoe); null where its script is not running.
        treasuresOfKhaldun: world.services.get('treasures-of-khaldun')
          ? (() => {
              const kept = record.props?.['treasuresOfKhaldun'] as
                { points?: number; count?: number } | undefined;
              return { points: kept?.points ?? 0, count: kept?.count ?? 0 };
            })()
          : null,
        goingGumshoe: world.services.get('going-gumshoe')
          ? (() => {
              const kept = record.props?.['goingGumshoe'] as
                { clues?: unknown[]; headstones?: unknown[]; found?: boolean } | undefined;
              return {
                clues: kept?.clues?.length ?? 0,
                headstones: kept?.headstones?.length ?? 0,
                cipherFound: kept?.found === true,
              };
            })()
          : null,
        // From Endless Journey on: their Rising Tide doubloons (rising-tide); null where its script is not running.
        risingTide: world.services.get('rising-tide')
          ? {
              doubloons:
                (record.props?.['risingTide'] as { doubloons?: number } | undefined)?.doubloons ??
                0,
            }
          : null,
        // From Endless Journey on: the account vaults their account rents on this shard, each with its place, rent and what it holds, and the account's vault tokens (account-vaults); null where its script is not running.
        accountVaults: (() => {
          const vaults = world.services.get('account-vaults') as
            | {
                vaultsOf(account: string): unknown[];
                describeVault(vault: unknown): unknown;
                status(): { tokens: { account: string; tokens: number }[] };
              }
            | undefined;
          const account = owner?.username;
          if (!vaults) return null;
          return {
            vaults: account ? vaults.vaultsOf(account).map((one) => vaults.describeVault(one)) : [],
            tokens: account
              ? (vaults.status().tokens.find((one) => one.account === account)?.tokens ?? 0)
              : 0,
          };
        })(),
        // The anniversary gifts they have had, by year, from Mondain's Legacy's 9th on (anniversary-gifts); null where its script is not running.
        anniversaryGifts: world.services.get('anniversary-gifts')
          ? [9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].filter(
              (year) => record.props?.[`anniversaryGift${year}`] === true,
            )
          : null,
        // The holiday gifts they have had, by year: High Seas' of 2014, Time of Legends' of 2015 to 2017, Endless Journey's of 2018 and 2019 (holiday-gifts); null where its script is not running.
        holidayGifts: world.services.get('holiday-gifts')
          ? [2014, 2015, 2016, 2017, 2018, 2019].filter(
              (year) => record.props?.[`holidayGift${year}`] === true,
            )
          : null,
        treasuresOfDoom: world.services.get('treasures-of-doom')
          ? (() => {
              const kept = record.props?.['treasuresOfDoom'] as
                { points?: number; count?: number } | undefined;
              return { points: kept?.points ?? 0, count: kept?.count ?? 0 };
            })()
          : null,
        bulkOrderCache: atLeast(world.era, 'hs')
          ? (() => {
              const orders = world.services.get('bulk-orders') as
                | {
                    cacheOf?(who: unknown, trade: string): { count: number; nextAt: number | null };
                  }
                | undefined;
              const being = mobile && world.handleOf ? world.handleOf(mobile) : undefined;
              // From Time of Legends the six trades more (Publish 95).
              const trades = atLeast(world.era, 'tol')
                ? [
                    'Blacksmith',
                    'Tailoring',
                    'Alchemy',
                    'Carpentry',
                    'Cooking',
                    'Fletching',
                    'Inscription',
                    'Tinkering',
                  ]
                : ['Blacksmith', 'Tailoring'];
              return Object.fromEntries(
                trades.map((trade) => {
                  if (being && orders?.cacheOf) {
                    const cache = orders.cacheOf(being, trade);
                    return [
                      trade,
                      {
                        count: cache.count,
                        nextAt: cache.nextAt === null ? null : new Date(cache.nextAt).toISOString(),
                      },
                    ];
                  }
                  // Away from the game: as the vendors would reckon it, one more every six hours up to three.
                  const kept = record.props?.[`bodCache${trade}`] as
                    { count?: number; since?: number } | undefined;
                  if (kept?.count === undefined || kept.since === undefined)
                    return [trade, { count: 3, nextAt: null }];
                  const sixHours = 6 * 3600_000;
                  const grown = Math.max(0, Math.floor((Date.now() - kept.since) / sixHours));
                  const count = Math.min(3, kept.count + grown);
                  return [
                    trade,
                    {
                      count,
                      nextAt:
                        count >= 3
                          ? null
                          : new Date(kept.since + (grown + 1) * sixHours).toISOString(),
                    },
                  ];
                }),
              );
            })()
          : null,
        // From Time of Legends on (Publish 90): their account's gold on this shard, which all its characters share, as platinum and gold, and their own secure account (the account-gold script); null before.
        accountGold:
          world.services.get('account-gold') &&
          (world.services.get('account-gold') as { on?(): boolean }).on?.() === true
            ? (() => {
                const gold = owner?.gold ?? 0;
                return {
                  gold,
                  platinum: Math.floor(gold / 1_000_000_000),
                  remainder: gold % 1_000_000_000,
                  secure: Number(record.props?.['secureGold'] ?? 0),
                };
              })()
            : null,
        // From Time of Legends on (Publish 95): how they bank a bulk order's points (`mode`: enabled, disabled or automatic), and each trade's points `banked` and the reward `owed` of an order not yet claimed (the bulk-orders script); null before.
        bulkOrderPoints: atLeast(world.era, 'tol')
          ? ((
              world.services.get('bulk-orders') as
                { standing?(saved: Readonly<Record<string, unknown>>): unknown } | undefined
            )?.standing?.(record.props ?? {}) ?? null)
          : null,
        // From Stygian Abyss on: whether they have done the Sacred Quest, and may pass the guardians into the Abyss (the sacred-quest script); null before.
        sacredQuest: world.services.get('sacred-quest')
          ? record.props?.['abyssEntry'] === true
          : null,
        // From Mondain's Legacy on: every recipe scroll, and whether they have learnt it (the recipes script); null before.
        recipes: (() => {
          const recipes = world.services.get('recipes') as
            | {
                known(saved: Readonly<Record<string, unknown>>): readonly string[];
                scrolls(): readonly { id: number; trade: string; label: string }[];
              }
            | undefined;
          if (!recipes) return null;
          const known = new Set(recipes.known(record.props ?? {}));
          return recipes.scrolls().map((one) => ({
            recipe: one.id,
            trade: one.trade,
            item: one.label,
            learned: known.has(one.label),
          }));
        })(),
        // From Lord Blackthorn's Revenge's last days (Publish 16) on: the specialization books they have read, and whether their mining tools dig stone too (the specializations script); null before.
        specializations: (() => {
          const books = world.services.get('specializations') as
            | { known(saved: Readonly<Record<string, unknown>>): Record<string, boolean> }
            | undefined;
          if (!books) return null;
          return {
            ...books.known(record.props ?? {}),
            mineStone: record.props?.['mineStone'] === true,
            // From Stygian Abyss on, whether their mining tools dig gems too.
            ...(atLeast(world.era, 'sa') ? { mineGems: record.props?.['mineGems'] === true } : {}),
          };
        })(),
        // From Mondain's Legacy on: the talisman they wear, with its charges, recharging and powers (the talismans script), or null for none; the whole null before.
        mlArtifacts: (() => {
          if (!world.services.get('ml-artifacts') && !world.services.get('talismans')) return null;
          const worn = world.items.equippedOn(record.serial, 9);
          const talisman =
            worn &&
            (
              world.services.get('talismans') as { describe?(thing: unknown): unknown } | undefined
            )?.describe?.(ctx.scripts.thing(worn));
          return {
            talisman: worn && talisman ? { serial: worn.serial, ...talisman } : null,
          };
        })(),
        // From Mondain's Legacy on: the item sets they wear pieces of, each with the pieces worn and whether it is whole (the item-sets script); null before.
        itemSets: (() => {
          const sets = world.services.get('item-sets') as
            { worn?(things: readonly unknown[]): unknown } | undefined;
          if (!sets?.worn) return null;
          const wearing = worn.filter(
            (item) =>
              item.place.kind === 'equipped' &&
              item.place.layer >= 1 &&
              item.place.layer <= 0x18 &&
              item.place.layer !== Layer.backpack,
          );
          return sets.worn(wearing.map((item) => ctx.scripts.thing(item)));
        })(),
        // From Mondain's Legacy on: their points towards a virtue artifact, an Ankh Pendant's hour at a shrine and a sculpture's luck, with the waits after (the virtue-artifacts script); null before.
        virtueArtifacts:
          (
            world.services.get('virtue-artifacts') as
              { describe?(saved: Readonly<Record<string, unknown>>): unknown } | undefined
          )?.describe?.(record.props ?? {}) ?? null,
        // Their guild, with their rank in it from Samurai Empire on (0 Ronin to 4 Guild Leader; null before) and their title (the guilds script).
        guild:
          (world.services.get('guilds') as GuildsService | undefined)?.memberOf?.(record.serial) ??
          null,
        // The channel of the chat window they are in, if any; null if they are not in the chat (the chat script).
        chat: (() => {
          const chat = world.services.get('chat') as unknown as ChatService | undefined;
          if (!chat) return null;
          const channel = chat
            .channels()
            .find((c) => c.users.some((u) => u.serial === record.serial));
          return channel
            ? { channel: channel.name }
            : chat.idle().some((u) => u.serial === record.serial)
              ? { channel: null }
              : null;
        })(),
      };
      // Only the client's words are waited for, and only where a message is in them.
      const { maginciaMessages } = view;
      return maginciaMessages instanceof Promise
        ? maginciaMessages.then((messages) => ({ ...view, maginciaMessages: messages }))
        : view;
    },

    // The spawners by a filter, a page at a time, each with what it is doing now.
    '/api/spawners': (_admin, query) => {
      const filter = spawnerFilter((key) => query.get(key) ?? undefined);
      const page = (key: string, fallback: number, most: number): number => {
        const said = query.get(key);
        if (said === null || said === '') return fallback;
        const n = Number(said);
        if (!Number.isInteger(n) || n < 0 || n > most)
          throw new HttpError(400, `"${key}" must be a whole number from 0 to ${most}.`);
        return n;
      };
      const offset = page('offset', 0, Number.MAX_SAFE_INTEGER);
      const limit = page('limit', 100, 500);
      const found = spawnersMatching(filter);
      return {
        total: found.length,
        spawners: found.slice(offset, offset + limit).map(spawnerRow),
      };
    },

    '/api/spawner': (_admin, query) => {
      const id = Number(query.get('id'));
      if (!Number.isInteger(id)) throw new HttpError(400, "Say the spawner's id.");
      const found = world.spawners.get(id);
      if (!found) throw new HttpError(404, 'There is no such spawner.');
      return spawnerRow(found);
    },

    // The spawners at a spot: those whose area covers it, or whose area or own spot is within so many tiles, those covering it first.
    '/api/spawners/near': (_admin, query) => {
      const said = (key: string, least: number, most: number, fallback?: number): number => {
        const given = query.get(key);
        if ((given === null || given === '') && fallback !== undefined) return fallback;
        const n = Number(given);
        if (given === null || given === '' || !Number.isInteger(n) || n < least || n > most)
          throw new HttpError(400, `"${key}" must be a whole number from ${least} to ${most}.`);
        return n;
      };
      const map = mapAsked(query.get('map') ?? undefined);
      const { width, height } = world.map(map);
      const at = { map, x: said('x', 0, width - 1), y: said('y', 0, height - 1) };
      const within = said('within', 0, 64, 8);
      const found = spawnersNear(world.spawners.values(), at, within).slice(0, 100);
      return {
        spawners: found.map(({ spawner, area, distance, covers }) => ({
          ...spawnerRow(spawner),
          area,
          distance,
          covers,
        })),
      };
    },

    // The tags spawners have, each with how many have it: the named sets staff select and change together.
    '/api/spawners/tags': () => {
      const counted = new Map<string, { tag: string; count: number }>();
      for (const s of world.spawners.values())
        for (const tag of new Set((s.spec?.tags ?? []).map((one) => one.trim()))) {
          const key = tag.toLowerCase();
          const one = counted.get(key) ?? { tag, count: 0 };
          one.count++;
          counted.set(key, one);
        }
      return {
        tags: [...counted.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
      };
    },

    '/api/spawn-groups': () => ({
      groups: service<SpawnGroupsService>('spawn-groups').list(),
    }),

    '/api/props': (admin, query, staff) => {
      const serial = Number(query.get('serial'));
      if (!Number.isInteger(serial) || serial <= 0) throw new HttpError(400, 'Say the serial.');
      const inside = query.get('inside') ?? undefined;
      const view = service<PropsService>('props').describe(serial, inside);
      if (!view) throw new HttpError(404, 'Nobody and nothing has that serial now.');
      if (inside && !view['inside'])
        throw new HttpError(404, `"${inside}" is no list or record a script keeps.`);
      return { ...view, mayChange: mayChange(admin, serial, staff) };
    },

    '/api/item': (_admin, query) => {
      const item = itemNamed(Number(query.get('serial')));
      const place = item.place;
      const root = world.items.rootOf(item);
      return {
        ...describe(item),
        place: place.kind === 'held' ? { kind: 'held', by: place.by } : place,
        // Whose it is, when it is on or in a character.
        owner: root?.kind === 'mobile' ? (world.characters.get(root.serial)?.name ?? null) : null,
        contents: world.items.childrenOf(item.serial).map(describe),
      };
    },

    '/api/items/near': (_admin, query) => {
      const id = mapAsked(query.get('map'));
      const map = world.map(id);
      const number = (key: string, max: number): number => {
        const value = Number(query.get(key));
        if (!Number.isInteger(value) || value < 0 || value > max)
          throw new HttpError(400, `"${key}" must be a whole number from 0 to ${max}.`);
        return value;
      };
      const x = number('x', map.width - 1);
      const y = number('y', map.height - 1);
      const found = world.items.inRange(id, x, y, number('range', 30));
      return {
        total: found.length,
        items: found.slice(0, 500).map((item) => ({
          ...describe(item),
          ...(item.place.kind === 'world'
            ? { x: item.place.x, y: item.place.y, z: item.place.z }
            : {}),
          transient: item.transient === true,
        })),
      };
    },

    '/api/items/search': (_admin, query) => {
      const wanted = (query.get('q') ?? '').trim().toLowerCase();
      const names = world.tileData?.itemNames ?? [];
      // Too little to go on would match half of everything there is.
      if (wanted.length < 2) return { total: 0, items: [] };
      const { weapons, armor } = world.content;
      const found: { itemId: number; name: string; rank: number }[] = [];
      for (let itemId = 1; itemId < names.length && itemId <= 0xffff; itemId++) {
        if (!names[itemId]) continue;
        const name = nameOf(itemId);
        const lower = name;
        const at = lower.indexOf(wanted);
        if (at < 0) continue;
        // The name itself first, then names that begin with it, then whole words inside a name, then the rest.
        const rank = lower === wanted ? 0 : at === 0 ? 1 : lower[at - 1] === ' ' ? 2 : 3;
        found.push({ itemId, name, rank });
      }
      const all = ctx.scripts.itemKinds();
      // The names of the plain items (the catalogue) are among the graphics they name, where the client's data has not named them already.
      for (const plain of all.filter((k) => k.plain)) {
        const at = plain.key.indexOf(wanted);
        if (at < 0 || found.some((one) => one.itemId === plain.graphic)) continue;
        const rank = plain.key === wanted ? 0 : at === 0 ? 1 : plain.key[at - 1] === ' ' ? 2 : 3;
        found.push({ itemId: plain.graphic, name: plain.key, rank });
      }
      found.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.itemId - b.itemId);
      // A shard's own kinds of item come before the bare graphics: they are what was most likely meant.
      const kinds = all.filter(
        (k) => !k.plain && (k.name.toLowerCase().includes(wanted) || k.key.includes(wanted)),
      );
      return {
        total: found.length + kinds.length,
        kinds: kinds.map((k) => ({
          kind: k.key,
          itemId: k.graphic,
          name: k.name,
          stackable: world.traits(k.graphic).stackable,
        })),
        items: found.slice(0, 200).map(({ itemId, name }) => {
          const traits = world.traits(itemId);
          const kind = weapons.has(itemId)
            ? 'weapon'
            : armor.has(itemId)
              ? 'armour'
              : traits.container
                ? 'container'
                : traits.layer > 0
                  ? 'worn'
                  : traits.stackable
                    ? 'stacks'
                    : '';
          return { itemId, name, kind, stackable: traits.stackable };
        }),
      };
    },

    '/api/item-properties': () => service<PropertiesService>('item-properties').list(),
    // From Stygian Abyss on: Imbuing's table (the imbuing script).
    // The seasonal events, each with how it is set, whether it runs, its season and the setting that turns it (the seasonal-events script).
    '/api/seasonal-events': () => {
      const events = world.services.get('seasonal-events') as { list?(): unknown } | undefined;
      if (!events?.list) throw new HttpError(409, 'The seasonal-events script is switched off.');
      return events.list();
    },

    '/api/imbuing': () => {
      if (!atLeast(world.era, 'sa')) throw new HttpError(409, 'Imbuing is from Stygian Abyss on.');
      return service<ImbuingService>('imbuing').table();
    },

    // From High Seas: the random item generator's tables (the loot-revamp script).
    '/api/loot': () => {
      if (!atLeast(world.era, 'hs'))
        throw new HttpError(409, 'The random item generator is from High Seas on.');
      return service<LootService>('loot-revamp').table();
    },

    // From High Seas (Publish 85.4): the player vendors' goods searched as a player's Search Vendors window does (the vendor-search script).
    '/api/vendor-search': (_admin, query) => {
      if (!atLeast(world.era, 'hs'))
        throw new HttpError(409, 'Vendor search is from High Seas on (Publish 85.4).');
      const search = service<{
        search(criteria: {
          name?: string;
          minPrice?: number;
          maxPrice?: number;
          sort?: 'low' | 'high';
          details?: { key: string; value?: number }[];
          auction?: boolean;
        }): unknown[];
        criteria(): { key: string; takesValue: boolean }[];
      }>('vendor-search');
      // From Endless Journey (Publish 107): the auction safes' auctions in place of the vendors' goods.
      const auction = query.get('auction') === 'true';
      if (auction && !atLeast(world.era, 'ej'))
        throw new HttpError(409, 'Auctions are searched from Endless Journey on (Publish 107).');
      const price = (key: string): number | undefined => {
        const value = query.get(key);
        if (value === null || value === '') return undefined;
        const n = Number(value);
        if (!Number.isInteger(n) || n < 0)
          throw new HttpError(400, `"${key}" must be a whole number of gold.`);
        return n;
      };
      const sort = query.get('sort');
      if (sort !== null && sort !== '' && sort !== 'low' && sort !== 'high')
        throw new HttpError(400, '"sort" is low or high.');
      const known = search.criteria();
      const details = (query.get('criteria') ?? '')
        .split(',')
        .map((one) => one.trim())
        .filter((one) => one !== '')
        .map((one) => {
          const [key = '', value] = one.split(':');
          const criterion = known.find((c) => c.key === key);
          if (!criterion)
            throw new HttpError(
              400,
              `There is no criterion "${key}": they are listed under criteria in the answer.`,
            );
          if (value === undefined || !criterion.takesValue) return { key };
          const n = Number(value);
          if (!Number.isFinite(n)) throw new HttpError(400, `"${key}" takes a number.`);
          return { key, value: n };
        });
      if (details.length > 20) throw new HttpError(400, 'Twenty criteria at most.');
      const name = query.get('name')?.trim();
      const minPrice = price('min');
      const maxPrice = price('max');
      return {
        results: search.search({
          ...(name ? { name } : {}),
          ...(minPrice !== undefined ? { minPrice } : {}),
          ...(maxPrice !== undefined ? { maxPrice } : {}),
          ...(sort === 'low' || sort === 'high' ? { sort } : {}),
          ...(details.length > 0 ? { details } : {}),
          ...(auction ? { auction } : {}),
        }),
        criteria: known,
      };
    },

    '/api/places': (_admin, query) => {
      const id = mapAsked(query.get('map'));
      const map = world.map(id);
      /** The nearest tile to a spot where someone can stand, looking outwards in rings. */
      const standable = (x: number, y: number): { x: number; y: number } | undefined => {
        for (let ring = 0; ring <= 16; ring++) {
          for (let dx = -ring; dx <= ring; dx++) {
            for (let dy = -ring; dy <= ring; dy++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
              const at = { x: x + dx, y: y + dy };
              if (
                at.x >= 0 &&
                at.y >= 0 &&
                at.x < map.width &&
                at.y < map.height &&
                world.standableZ(id, at.x, at.y) !== undefined
              )
                return at;
            }
          }
        }
        return undefined;
      };
      const places: {
        name: string;
        kind: 'start' | 'town' | 'place';
        x: number;
        y: number;
        z?: number;
        guarded?: boolean;
        path?: readonly string[];
      }[] = [];
      // The start cities of the world's era, each on the map it is offered on now.
      for (const city of startCitiesNow(config.startCities, world)) {
        if (city.map === id)
          places.push({
            name: `${city.city}, ${city.building}`,
            kind: 'start',
            x: city.x,
            y: city.y,
          });
      }
      for (const region of world.content.regions) {
        // The map's towns, of the world's era.
        if ((region.map ?? 0) !== id || (region.kind ?? 'town') !== 'town') continue;
        if (!regionOpen(world, region)) continue;
        // The middle of the largest part of the town, or as near to it as there is ground.
        const [rx, ry, rw, rh] =
          [...region.rects].sort((a, b) => b[2] * b[3] - a[2] * a[3])[0] ?? [];
        if (rx === undefined || ry === undefined || rw === undefined || rh === undefined) continue;
        const at = standable(Math.floor(rx + rw / 2), Math.floor(ry + rh / 2));
        if (at) places.push({ name: region.name, kind: 'town', ...at, guarded: region.guarded });
      }
      // The named places [go knows (content/places.json), of the world's era, each with its groups.
      for (const place of world.content.places ?? []) {
        if (place.map !== id || !inEra(place, world.era)) continue;
        // One with no height of its own (a lake, a mountain) at the nearest ground about it.
        const at = place.z === undefined ? standable(place.x, place.y) : place;
        if (!at) continue;
        places.push({
          name: place.name,
          kind: 'place',
          x: at.x,
          y: at.y,
          ...(place.z === undefined ? {} : { z: place.z }),
          path: place.path,
        });
      }
      return { places: places.sort((a, b) => a.name.localeCompare(b.name)) };
    },

    '/api/character/items': (_admin, query) => {
      const { record } = character({ serial: Number(query.get('serial')) });
      const worn = world.items
        .childrenOf(record.serial)
        .filter((item) => item.place.kind === 'equipped');
      const on = (layer: number) =>
        worn.find((item) => item.place.kind === 'equipped' && item.place.layer === layer);
      return {
        worn: worn.flatMap((item) =>
          item.place.kind === 'equipped' && item.place.layer <= Layer.lastWorn
            ? [{ ...describe(item), layer: item.place.layer }]
            : [],
        ),
        pack: opened(on(Layer.backpack), 'pack'),
        bank: opened(on(Layer.bank), 'bank'),
      };
    },

    '/api/characters': (_admin, query) => {
      const wanted = (query.get('q') ?? '').toLowerCase();
      const owners = new Map<number, string>();
      for (const account of accounts.all())
        for (const serial of account.characters)
          if (serial !== null) owners.set(serial, account.username);
      return [...world.characters.values()]
        .filter((c) => c.name.toLowerCase().includes(wanted))
        .slice(0, 500)
        .map((c) => {
          const live = world.mobiles.get(c.serial);
          return {
            serial: c.serial,
            name: c.name,
            account: owners.get(c.serial) ?? '',
            online: live !== undefined,
            dead: live ? live.dead : c.dead === true,
            map: live?.map ?? c.map,
            x: live?.x ?? c.x,
            y: live?.y ?? c.y,
          };
        });
    },

    '/api/events/recent': (_admin, query) => {
      const types = (query.get('types') ?? '*')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const after = Number(query.get('after') ?? 0) || 0;
      return {
        lastId: world.events.lastId,
        types: { ...EVENT_TYPES, ...ctx.scripts.apiEvents() },
        events: world.events.since(after).filter((e) => matchesType(e.type, types)),
      };
    },

    '/api/world': async (_admin, query) => {
      const asked = mapAsked(query.get('map'));
      // Without the systems' reports (`systems=0`), for the live map and its lists.
      const systems = query.get('systems') !== '0';
      // Without the spawners (`spawners=0`), for a caller that does not show them: they are most of what is sent.
      // Nor when the caller has them as the answer has them (`spawnersSince`, the spawnersVersion it was sent).
      const leftOut = query.get('spawners') === '0';
      const since = query.get('spawnersSince');
      /** The answer as this caller is sent it: decided against the spawners it carries, read with the rest. */
      const sent = (whole: Record<string, unknown>): Record<string, unknown> => {
        if (!leftOut && (since === null || since !== whole['spawnersVersion'])) return whole;
        const { spawners: _spawners, ...rest } = whole;
        return rest;
      };
      // Each answer is kept whole, its spawners with it; should they have changed since, the kept
      // answer is served with them as they are now, and kept so, the rest as old as it was.
      const key = `${asked}:${systems ? 'all' : 'map'}`;
      const keptWillDo = query.get('kept') === '1';
      const kept = keptWillDo ? worldRead.get(key) : undefined;
      if (kept && performance.now() - kept.at < WORLD_READ_KEPT_MS) {
        const version = spawnersVersion();
        if ((kept.answer as Record<string, unknown>)['spawnersVersion'] !== version)
          kept.answer = {
            ...(kept.answer as Record<string, unknown>),
            spawners: [...world.spawners.values()],
            spawnersVersion: version,
          };
        return sent(kept.answer as Record<string, unknown>);
      }
      if (!systems) {
        const answer = worldNow(asked, keptWillDo);
        worldRead.set(key, { at: performance.now(), answer });
        return sent(answer);
      }
      const generation = worldReadGeneration;
      // Shared with those asking alike: one that would have it as it is now is not given a kept count.
      const sharing = `${key}:${keptWillDo ? 'kept' : 'now'}`;
      const answering = worldAnswering.get(sharing);
      if (answering?.generation === generation)
        return sent((await answering.answer) as Record<string, unknown>);
      const answer = (async () => {
        // The reports are the same whichever map is asked for: one gathering serves every caller.
        let gathering = reportsGathering;
        if (gathering?.generation !== generation) {
          const begun = {
            generation,
            began: performance.now(),
            reports: gatherReports(systemReports()).finally(() => {
              if (reportsGathering === begun) reportsGathering = undefined;
            }),
          };
          reportsGathering = gathering = begun;
        }
        const reports = await gathering.reports;
        const whole = { ...reports, ...worldNow(asked, keptWillDo, true) };
        // Kept from when its reports began to be gathered, so none is served older than said.
        if (generation === worldReadGeneration)
          worldRead.set(key, { at: gathering.began, answer: whole });
        return whole;
      })().finally(() => {
        if (worldAnswering.get(sharing)?.answer === answer) worldAnswering.delete(sharing);
      });
      worldAnswering.set(sharing, { generation, answer });
      return sent(await answer);
    },

    // Every guild, by the guilds script of the world's era: before Samurai Empire with its guildstone, type and wars; from it, with ranks, alliances and wars with their kills and time.
    '/api/guilds': () => {
      const guilds = world.services.get('guilds') as GuildsService | undefined;
      return guilds?.list?.() ?? { system: null, guilds: [], alliances: [] };
    },

    '/api/creatures': (_admin, query) => {
      const wanted = (query.get('q') ?? '').toLowerCase();
      // What is called exactly that comes first, then names that begin with it, then the rest; each in name order.
      const bare = (name: string): string => name.toLowerCase().replace(/^(an?|the) /, '');
      const rank = (key: string, name: string): number =>
        key === wanted || bare(name) === wanted
          ? 0
          : key.startsWith(wanted) || bare(name).startsWith(wanted)
            ? 1
            : 2;
      const all = Object.entries(world.content.creatures)
        .filter(([key, c]) => key.includes(wanted) || c.name.toLowerCase().includes(wanted))
        .sort(
          (a, b) =>
            (wanted === '' ? 0 : rank(a[0], a[1].name) - rank(b[0], b[1].name)) ||
            bare(a[1].name).localeCompare(bare(b[1].name)),
        );
      return {
        total: all.length,
        creatures: all.slice(0, 100).map(([key, c]) => ({
          key,
          name: c.name,
          hits: c.hits,
          damage: c.damage,
          wrestling: c.wrestling,
          armor: c.armor ?? 0,
          tactics: c.tactics ?? 50,
          anatomy: c.anatomy ?? 0,
          str: c.str ?? null,
          swingSeconds: c.swingMs / 1000,
          attacksOnSight: c.aggroRange > 0,
          gold: c.gold ?? null,
          taming: c.taming ?? null,
          invulnerable: c.invulnerable === true,
          sells: c.vendor ? c.vendor.sells.length : 0,
          healer: c.healer === true,
          banker: c.banker === true,
          ...ctx.scripts.describeCreature(key),
        })),
      };
    },

    '/api/scripts': () => ctx.scripts.summary(),

    // What the systems offer the panel and the API of their own (a system's `api`): each read and action with its parameters, and its events.
    '/api/scripts/apis': () => ({ systems: ctx.scripts.apis() }),

    // Where a character stands with each system whose `api` says how it stands on their page: one line each.
    '/api/scripts/standing': (_admin, query) => {
      const serial = Number(query.get('serial'));
      if (!Number.isInteger(serial) || serial <= 0)
        throw new HttpError(400, 'Say whose standing, by their serial (`serial`).');
      return { systems: ctx.scripts.characterStanding(serial) };
    },

    // A system's page of a character, laid out as its `api` says: figures, then sections.
    '/api/scripts/view': (_admin, query) => {
      const serial = Number(query.get('serial'));
      if (!Number.isInteger(serial) || serial <= 0)
        throw new HttpError(400, 'Say whose page, by their serial (`serial`).');
      const answer = ctx.scripts.characterView(query.get('system') ?? '', serial);
      if ('error' in answer) throw new HttpError(answer.status, answer.error);
      return { view: answer.value };
    },

    // One of a system's own reads, its parameters in the query.
    '/api/scripts/read': (admin, query, staff) => {
      const sent = Object.fromEntries(query.entries());
      const answer = ctx.scripts.callApi(
        'read',
        sent['system'] ?? '',
        sent['read'] ?? '',
        sent,
        mayOf(admin, staff),
      );
      if ('error' in answer) throw new HttpError(answer.status, answer.error);
      return answer.value;
    },

    // One script's settings, each with what it is now. Creatures are listed without theirs, there being hundreds: this is where they are had.
    '/api/scripts/packages': () => sitePackages().status(),

    '/api/scripts/packages/resource': (_admin, query) =>
      fromSite(() => sitePackages().resource(query.get('id') ?? '')),

    '/api/scripts/packages/browse': (_admin, query) => fromSite(() => sitePackages().browse(query)),

    '/api/scripts/packages/updates': () => fromSite(() => sitePackages().updates()),

    '/api/scripts/settings': (_admin, query) => {
      const found = ctx.scripts.settingsFor(query.get('script') ?? '');
      if (!found) throw new HttpError(404, 'No script by that name offers any settings.');
      return found;
    },

    '/api/creatures/names': () => ({ names: Object.keys(world.content.creatures).sort() }),

    // What the client folder has of the art the panel draws windows with; the art itself is the panel's own (art-requests.ts).
    // Read on the pictures' own thread, which has the folder open: the game does not wait for it.
    '/api/art': async () => {
      const { dir } = clientDataDir(config, world.era);
      if (!dir) return artSummary(null);
      const answer = await pictureOf({ kind: 'summary', folder: dir });
      return 'summary' in answer ? answer.summary : artSummary(null);
    },

    '/api/weapons': (_admin, query) => {
      const all = matching(
        [...world.content.weapons].map(([itemId, w]) => weaponView(itemId, w)),
        query.get('q') ?? '',
      );
      return { total: all.length, weapons: all.slice(0, 200) };
    },

    // What the trades make, as the data has it: scrolls, which are worked out from the spells, are the crafting script's and not listed here.
    '/api/crafts': (_admin, query) => {
      const all = matching(
        Object.entries(world.content.crafts).flatMap(([trade, craft]) =>
          craft.recipes.map((recipe) => ({
            // The client writes a name with its plural in it ("fish steak%s%", "loa%ves/f% of bread"): one of a thing is what is made.
            itemId: recipe.graphic,
            name:
              nameOf(recipe.graphic).replace(
                /%([^%/]*)(?:\/([^%]*))?%/g,
                (_all, _many: string, one?: string) => one ?? '',
              ) || recipe.label,
            trade,
            skill: SKILL_NAMES[craft.skill] ?? '',
            group: recipe.group,
            least: recipe.skill[0],
            most: recipe.skill[1],
            needs: recipe.needs.map((need) => ({ name: need.label, amount: need.amount })),
            alsoSkills: (recipe.alsoSkills ?? []).map((also) => ({
              skill: SKILL_NAMES[also.skill] ?? '',
              least: also.min,
            })),
            // From Mondain's Legacy on: the recipe scroll it must be learnt from first, by number; null for none.
            recipe: recipe.recipe ?? null,
            // Its own chance of success at the least skill, where it is not its trade's (a hollow prism's half); null for the trade's.
            chanceAtMin: recipe.chanceAtMin ?? null,
            // The expansion it is made from, null for every era; from Stygian Abyss, whether it needs the book of basket weaving.
            since: recipe.since ?? null,
            basketWeaving: recipe.basketWeaving === true,
            // Whether it is made only beside a fire, or (from Endless Journey) beside water.
            needsHeat: recipe.needsHeat === true,
            needsWater: recipe.needsWater === true,
            // A tinker's container trap, laid on a chest in place of a thing made: dart, poison or explosion; null for a thing.
            trap: recipe.trap ?? null,
          })),
        ),
        query.get('q') ?? '',
      );
      return {
        total: all.length,
        recipes: all.slice(0, 200),
        trades: Object.entries(world.content.crafts).map(([name, craft]) => ({
          name,
          skill: SKILL_NAMES[craft.skill] ?? '',
          chanceAtMin: craft.chanceAtMin,
          recipes: craft.recipes.length,
          // From Stygian Abyss on: what it alters into a gargoyle's at a soul forge, by graphics.
          alters: (craft.alters ?? []).map((one) => ({
            from: one.from,
            fromItemIds: one.fromGraphics,
            to: one.to,
            itemId: one.graphic,
            since: one.since ?? 'sa',
          })),
        })),
        // Where ore and wood are to be had: how many kinds of ground, and how many of the map's fixtures.
        harvest: Object.fromEntries(
          Object.entries(world.content.harvest).map(([what, tiles]) => [
            what,
            { land: tiles.land.length, fixtures: tiles.fixtures.length },
          ]),
        ),
      };
    },

    '/api/armour': (_admin, query) => {
      const { armor, meditation, weapons } = world.content;
      const layerOf = (itemId: number): number => world.traits(itemId).layer;
      const all = matching(
        [...armor].map(([itemId, rating]) => ({
          itemId,
          name: nameOf(itemId),
          rating,
          layer: layerOf(itemId),
          shield: layerOf(itemId) === 2 && !weapons.has(itemId),
          // How much of its rating gets in the way of meditation: all of it unless said otherwise.
          hindersMeditation: meditation.get(itemId) ?? 1,
        })),
        query.get('q') ?? '',
      );
      return { total: all.length, armour: all.slice(0, 200) };
    },

    '/api/settings': () => ({
      settings: settings.offered(),
      ...settings.shown(),
      // A shard a host runs for a customer: what its host decides is not among them.
      hosted: settings.hosted,
      sharesAccounts: ctx.loginService !== undefined,
      pendingRestart: settings.pendingRestart,
      configFile: settings.path ?? null,
      // Shown but not edited here: they are lists with their own structure.
      // As the world has them: a map whose files were patched from the client folder's patch files says so.
      maps: [...world.maps.values()].map((m) => {
        const patched = m.tiles && (m.tiles.patches.land || m.tiles.patches.statics);
        // Trammel says which Haven its files have, where they tell.
        const haven =
          m.id === 1 && world.havenOnMap
            ? world.havenOnMap === 'old haven'
              ? ', with Haven as it was before New Haven'
              : ', with New Haven'
            : '';
        // Felucca and Trammel say which Magincia, where their files tell.
        const magincia =
          m.id <= 1 && maginciaOf(m.tiles)
            ? maginciaOf(m.tiles) === 'old magincia'
              ? ', with Magincia as it was before it fell'
              : ', with New Magincia'
            : '';
        return `${m.name} (${m.width} x ${m.height}${patched ? `, ${m.tiles?.patches.land} land and ${m.tiles?.patches.statics} static blocks patched` : ''}${haven}${magincia})`;
      }),
      // Each with the eras it is offered in, where not every one.
      startCities: config.startCities.map((c) =>
        c.since || c.until ? `${c.city} (${spanInWords(c)})` : c.city,
      ),
    }),

    '/api/backups': async () => ({
      folder: backupsDir(config.dataDir),
      everyMinutes: config.backupIntervalMinutes,
      keep: config.backupsToKeep,
      // Scheduled ones and those kept for a reason (before a move to another era, before a restore), newest first.
      backups: listBackups(config.dataDir),
      restoreAtStart: pendingRestore(config.dataDir) ?? null,
      restoredFrom: ctx.restoredFrom ?? null,
      // Each backup's copy in a second folder (Copy backups to, in Settings): where, and how the last went.
      copies: await copiesView(),
      // Where the restart that a restore waits for is done: from this panel, the login service's page, or outside.
      restartFrom: deps.restart ? 'panel' : deps.runByService ? 'service' : 'outside',
      // The change journal: how far back the world can be started from any minute.
      journal: ctx.journal
        ? (() => {
            const reaches = reach(ctx.journal, backupsDir(config.dataDir), SCHEMA_VERSION);
            return {
              hours: config.journalHours,
              bytes: ctx.journal.bytes(),
              reach: reaches
                ? {
                    from: new Date(reaches.from).toISOString(),
                    to: new Date(reaches.to).toISOString(),
                    moments: reaches.moments,
                  }
                : null,
            };
          })()
        : null,
    }),

    // What a character wore and carried at a moment the journal has, and where each thing is now.
    '/api/characters/look-back': async (_admin, query) => {
      const { record } = character({ serial: Number(query.get('serial')) });
      const moment = await momentAsked(query.get('at') ?? '');
      const looked = await lookedBack(record.serial, moment.seq);
      return { ...looked, moment: { at: new Date(moment.at).toISOString() } };
    },

    // The world's era, every era there is with whether the world may move to it, and the moves it has made.
    '/api/era': () => {
      const played = world.characters.size > 0;
      return {
        era: { ...eraOf(world.era), features: undefined, listFlags: undefined },
        played,
        // Where the maps are read from for this era, which Haven they have (where they tell), and what to say if it is not the era's.
        clientData: {
          folder: clientDataDir(config, world.era).dir,
          givenFor: clientDataDir(config, world.era).era ?? null,
          haven: world.havenOnMap ?? null,
          warning: havenProblem(world.havenOnMap, world.era, config.hosted) ?? null,
          magincia: world.maginciaOnMap ?? null,
          maginciaWarning: maginciaProblem(world.maginciaOnMap, world.era, config.hosted) ?? null,
          // The pictures and fonts windows are laid out by that the files read lack.
          windowWarning:
            world.tileData === undefined
              ? null
              : (windowProblemNow(clientMetrics(), clientDataDir(config, world.era).dir) ?? null),
        },
        eras: ERAS.map((era) => {
          const why = eraChangeProblem(world.era, era.key, played);
          // An era whose client data is in another folder than this one's is read from it only after a restart.
          const folder = clientDataDir(config, era.key).dir;
          return {
            key: era.key,
            name: era.name,
            year: era.year,
            state: era.state,
            about: era.about,
            // What a world loses as it comes to the era (High Seas: the factions end).
            ...(era.ends ? { ends: era.ends } : {}),
            // The client its content needs (Time of Legends: 7.0.45.65).
            ...(era.client ? { client: era.client } : {}),
            current: era.key === world.era,
            canMove: why === undefined,
            ...(why && era.key !== world.era ? { why } : {}),
            ...(folder !== clientDataDir(config, world.era).dir ? { clientData: folder } : {}),
          };
        }),
        history: world.eraHistory,
        // The maps the server knows: the era each comes with, whether the client folder lacked its files (so it was left out) and whether the world has it open now.
        maps: config.maps.map((map) => ({
          id: map.id,
          name: map.name,
          since: map.since ?? null,
          missing: !world.maps.has(map.id),
          open: world.mapOpen(map.id),
        })),
        // Where a new character may start now (a gargoyle in the Royal City, where it is offered).
        startCities: startCitiesNow(config.startCities, world).map((city) => ({
          city: city.city,
          building: city.building,
          map: city.map,
        })),
      };
    },

    '/api/log': () => {
      const entries = ctx.log.recent();
      return {
        folder: join(config.dataDir, 'logs'),
        entries,
        lines: entries.map((e) => `${e.time} ${e.level.toUpperCase().padEnd(5)} ${e.message}`),
      };
    },

    '/api/audit': () => ({ entries: [...deps.audit.entries].reverse() }),

    // ---- the chat window (the help menu's page queue is pages-api.ts's) ----
    '/api/chat': () => {
      const chat = service<ChatService>('chat');
      return { channels: chat.channels(), idle: chat.idle() };
    },
  };

  const actions: Record<string, Action> = {
    // ---- the server ----
    '/api/performance/settings': {
      adminOnly: true,
      run: (body) => {
        const profiler = ctx.profiler;
        if (!profiler) throw new HttpError(404, 'This server measures nothing.');
        const next = { ...profiler.settings };
        if (body['enabled'] !== undefined) {
          if (typeof body['enabled'] !== 'boolean')
            throw new HttpError(400, 'Say whether to measure with true or false.');
          next.enabled = body['enabled'];
        }
        const names = {
          slowCallMs: 'A slow call',
          slowTickMs: 'A slow tick',
          stallMs: 'A stall',
        } as const;
        for (const key of Object.keys(names) as (keyof typeof names)[])
          if (body[key] !== undefined)
            next[key] = whole(
              body,
              key,
              PROFILER_LIMITS[key][0],
              PROFILER_LIMITS[key][1],
              `${names[key]}, in milliseconds,`,
            );
        profiler.settings = next;
        world.setScriptData(PROFILER_STORE, 'settings', next);
        return next.enabled
          ? `Measuring: slow calls from ${next.slowCallMs} ms, slow ticks from ${next.slowTickMs} ms, stalls from ${next.stallMs} ms.`
          : 'Measuring is off.';
      },
    },

    '/api/performance/reset': {
      run: () => {
        if (!ctx.profiler) throw new HttpError(404, 'This server measures nothing.');
        ctx.profiler.reset();
        return 'The totals and the slow work seen are forgotten.';
      },
    },

    '/api/performance/record': {
      adminOnly: true,
      run: (body) => {
        const cpu = ctx.cpu;
        if (!cpu) throw new HttpError(404, 'This server cannot record its profile.');
        if (cpu.active) throw new HttpError(409, 'A recording is already under way.');
        const seconds = whole(
          body,
          'seconds',
          PROFILE_SECONDS.least,
          PROFILE_SECONDS.most,
          'The seconds to record',
        );
        // Not waited for: the recording is announced when it is done.
        void cpu.record(seconds).then(
          (summary) => {
            ctx.log.info(
              `profile recorded: ${summary.name}, ${seconds} s, busy ${summary.busyPercent}%`,
            );
            world.events.emit('server.profile', {
              name: summary.name,
              seconds,
              busyPercent: summary.busyPercent,
              top: summary.top.slice(0, 5),
            });
          },
          (error: unknown) =>
            ctx.log.error(
              `profile recording failed: ${error instanceof Error ? error.message : String(error)}`,
            ),
        );
        return `Recording the server's profile for ${seconds} seconds.`;
      },
    },

    '/api/props/set': {
      run: (body, admin, asked) => {
        const serial = body['serial'];
        const name = text(body, 'name');
        const value =
          typeof body['value'] === 'string' ? body['value'] : String(body['value'] ?? '');
        if (typeof serial !== 'number' || !Number.isInteger(serial) || serial <= 0)
          throw new HttpError(400, 'Say the serial.');
        if (!name) throw new HttpError(400, 'Say which property.');
        if (!mayChange(admin, serial, asked?.staff))
          throw new HttpError(403, 'That is one of your own rank or higher, or theirs to carry.');
        const problem = service<PropsService>('props').set(serial, name, value);
        if (problem) throw new HttpError(400, problem);
        return `${name} has been set.`;
      },
    },

    '/api/props/add': {
      run: (body, admin, asked) => {
        const serial = body['serial'];
        const name = text(body, 'name');
        const value =
          typeof body['value'] === 'string' ? body['value'] : String(body['value'] ?? '');
        const key = typeof body['key'] === 'string' ? body['key'] : undefined;
        if (typeof serial !== 'number' || !Number.isInteger(serial) || serial <= 0)
          throw new HttpError(400, 'Say the serial.');
        if (!name) throw new HttpError(400, 'Say which list or record.');
        if (!mayChange(admin, serial, asked?.staff))
          throw new HttpError(403, 'That is one of your own rank or higher, or theirs to carry.');
        const problem = service<PropsService>('props').add(serial, name, value, key);
        if (problem) throw new HttpError(400, problem);
        return 'It has been added.';
      },
    },

    '/api/props/remove': {
      run: (body, admin, asked) => {
        const serial = body['serial'];
        const name = text(body, 'name');
        if (typeof serial !== 'number' || !Number.isInteger(serial) || serial <= 0)
          throw new HttpError(400, 'Say the serial.');
        if (!name) throw new HttpError(400, 'Say which entry.');
        if (!mayChange(admin, serial, asked?.staff))
          throw new HttpError(403, 'That is one of your own rank or higher, or theirs to carry.');
        const problem = service<PropsService>('props').remove(serial, name);
        if (problem) throw new HttpError(400, problem);
        return `${name} has been taken out.`;
      },
    },

    '/api/save': {
      run: async () => {
        world.creatureKeeper?.settle();
        try {
          await ctx.save();
        } catch (error) {
          deps.storage?.saveTrouble.failed(error);
          if (isDiskFull(error))
            throw new HttpError(
              507,
              'The disk is full: the world was not saved. What changed is kept and saved as soon as there is room: free some space on the drive (old backups and logs in the data folder).',
            );
          throw error;
        }
        deps.storage?.saveTrouble.saved();
        return `Saved. The game was held for ${ctx.saveStats.lastMs.toFixed(1)} ms.`;
      },
    },

    '/api/version/check': {
      run: async () => {
        const found = await updates(true);
        return { message: updateWords(found), data: { updates: found } };
      },
    },

    '/api/server/reach-check': {
      run: async () => {
        if (config.hosted)
          throw new HttpError(
            400,
            'Your host runs the network for this shard: players reach it at the address and port your host gives.',
          );
        const check = await reachCheck(reachChecker, reachSetup());
        return { message: reachWords(check), data: { ...check } };
      },
    },

    '/api/backup': {
      // With `forUpdate`, one kept from before an update of UOJS: ordinary pruning never takes it,
      // whatever Backups to keep says, and the newest few of them are kept.
      run: async (body) => {
        world.creatureKeeper?.settle();
        let file: string;
        try {
          await ctx.save();
          const folder = join(config.dataDir, 'backups');
          if (body['forUpdate'] === true) {
            file = await store.keep(folder, UPDATE_KEPT_REASON);
            pruneKept(folder, UPDATE_KEPT_REASON, UPDATE_KEPT_COUNT, store.holds);
          } else
            file = await store.backup(
              folder,
              config.backupsToKeep,
              config.journalHours * 3_600_000,
            );
        } catch (error) {
          if (isDiskFull(error))
            throw new HttpError(
              507,
              'The disk is full: no backup was made. Free some space on the drive (old backups and logs in the data folder), then try again.',
            );
          throw error;
        }
        world.events.emit('server.backup', { file });
        return `Backup written to ${file}.${deps.storage?.copies.folder() ? ' A copy of it is being made in the second folder.' : ''}`;
      },
    },

    // A restore is done as the server next starts; with no backup named, the asking is taken back.
    // With `at`, the world is started from that minute: the backup made before it, carried forward by the journal.
    '/api/backups/restore': {
      adminOnly: true,
      sensitive: true,
      run: async (body, admin) => {
        if (body['at'] !== undefined) {
          const moment = await momentAsked(body['at']);
          const base = baseFor(
            ctx.journal!,
            backupsDir(config.dataDir),
            moment.seq,
            SCHEMA_VERSION,
          );
          if (typeof base === 'string')
            throw new HttpError(409, `The world cannot be started from that minute: ${base}.`);
          const when = new Date(moment.at).toISOString();
          askRestore(config.dataDir, base.name, admin, { seq: moment.seq, at: when });
          world.events.emit('server.restore', { backup: base.name, moment: when, by: admin });
          return `The world will be started as it was at ${saidMoment(when)} the next time the server starts: ${base.name}, carried forward by the journal. The world as it is then is kept as a backup first.`;
        }
        const name = body['backup'];
        if (name !== null && typeof name !== 'string')
          throw new HttpError(400, 'Say which backup, or null to take the asking back.');
        try {
          const asked = askRestore(config.dataDir, name, admin);
          world.events.emit('server.restore', { backup: asked?.backup ?? null, by: admin });
          return asked
            ? `The world will be started from ${asked.backup} the next time the server starts. The world as it is then is kept as a backup first.`
            : 'No backup will be restored at the next start.';
        } catch (error) {
          throw new HttpError(
            404,
            error instanceof Error
              ? `${error.message[0]?.toUpperCase() ?? ''}${error.message.slice(1)}.`
              : 'There is no such backup.',
          );
        }
      },
    },

    // Forward only, with a backup kept first; going back is restoring that backup.
    '/api/era/change': {
      adminOnly: true,
      sensitive: true,
      run: async (body, admin) => {
        const to = body['era'];
        if (!isEraKey(to))
          throw new HttpError(
            400,
            `Say which era: one of ${ERAS.map((era) => era.key).join(', ')}.`,
          );
        try {
          const moved = await ctx.changeEra(to, admin);
          return {
            message: `The world is now in ${eraOf(moved.to).name}. The world as it was is kept as ${moved.backup}: restoring it is the way back.`,
            data: moved,
          };
        } catch (error) {
          if (error instanceof EraChangeError)
            throw new HttpError(
              400,
              `${error.message[0]?.toUpperCase() ?? ''}${error.message.slice(1)}.`,
            );
          throw error;
        }
      },
    },

    '/api/broadcast': {
      run: (body) => {
        const message = text(body, 'text')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .slice(0, 200);
        if (!message) throw new HttpError(400, 'Type a message to send.');
        let heard = 0;
        for (const conn of ctx.sessions.values()) {
          if (!conn.mobile) continue;
          conn.send(systemMessage(message, 0x35));
          heard++;
        }
        return `Sent to ${heard} ${heard === 1 ? 'player' : 'players'}.`;
      },
    },

    '/api/settings/update': {
      sensitive: (body) => settings.touchesSensitive((body['changes'] ?? {}) as Body),
      // The daily restart is a restart set ahead: it needs the power to restart.
      alsoNeeds: (body) => {
        const changes = body['changes'];
        return typeof changes === 'object' && changes !== null && !Array.isArray(changes)
          ? settings.actionsOf(changes as Body)
          : [];
      },
      run: (body, admin, asked) => {
        const changes = body['changes'];
        if (typeof changes !== 'object' || changes === null || Array.isArray(changes))
          throw new HttpError(400, 'Nothing to change.');
        // Some are for the top of the shard alone: who may update UOJS from the panel.
        const ownersOnly = settings.ownerOnlyIn(changes as Body);
        if (ownersOnly.length > 0 && !atTop(admin, asked?.staff))
          throw new HttpError(403, `Only the shard's Owner may change ${ownersOnly.join(', ')}.`);
        try {
          const result = settings.update(changes as Body);
          if (result.now.length + result.afterRestart.length === 0)
            return 'Nothing was different, so nothing was changed.';
          const parts = [];
          if (result.now.length > 0) parts.push(`Changed now: ${result.now.join(', ')}.`);
          if (result.afterRestart.length > 0)
            parts.push(`Saved for the next restart: ${result.afterRestart.join(', ')}.`);
          if (!settings.path)
            parts.push(
              'The server was started without a config file, so this will not survive a restart.',
            );
          return parts.join(' ');
        } catch (error) {
          if (error instanceof SettingsError) throw new HttpError(400, error.message);
          throw error;
        }
      },
    },

    // Reading the content or the scripts again makes whatever is on disk the game's rules, for everyone: an admin's, as switching a script is.
    '/api/content/reload': {
      adminOnly: true,
      run: () => {
        world.content = loadContent(config.contentDir, ctx.log, world.haven, world.maginciaOnMap);
        // The scripted creatures are laid over the fresh data again.
        ctx.scripts.apply();
        return `Content reloaded: ${Object.keys(world.content.creatures).length} creatures, ${world.content.weapons.size} weapon graphics, ${world.content.armor.size} armour graphics.`;
      },
    },

    // A setting one of the scripts offers: changed at once and for good, or put back as the script has it by sending no value.
    // One of a system's own actions, its parameters in the body beside `system` and `action`.
    '/api/scripts/act': {
      run: (body, admin, asked) => {
        const answer = ctx.scripts.callApi(
          'action',
          text(body, 'system'),
          text(body, 'action'),
          body,
          mayOf(admin, asked?.staff),
        );
        if ('error' in answer) throw new HttpError(answer.status, answer.error);
        return answer.value as string;
      },
    },
    '/api/scripts/setting': {
      adminOnly: true,
      run: (body) => {
        const [script, key] = [text(body, 'script'), text(body, 'key')];
        try {
          const { label, value } = ctx.scripts.setSetting(script, key, body['value']);
          return body['value'] === undefined || body['value'] === null
            ? `${label} is back as the script has it: ${String(value)}.`
            : `${label} is now ${typeof value === 'boolean' ? (value ? 'on' : 'off') : String(value)}.`;
        } catch (error) {
          throw new HttpError(
            400,
            error instanceof Error
              ? `${error.message[0]?.toUpperCase() ?? ''}${error.message.slice(1)}.`
              : 'That would not do.',
          );
        }
      },
    },

    // A script switched off is passed over when the scripts are read; they are read again here, so it takes at once.
    '/api/scripts/switch': {
      adminOnly: true,
      run: async (body) => {
        const ref = text(body, 'ref');
        if (typeof body['on'] !== 'boolean')
          throw new HttpError(400, 'Say whether it is to be on.');
        try {
          const counts = await ctx.scripts.switchScript(ref, body['on']);
          const name = ref.slice(ref.indexOf('#') + 1).replace(':', ' ');
          return {
            message: `The ${name} is switched ${body['on'] ? 'on' : 'off'}, and the scripts have been read again.`,
            data: { counts },
          };
        } catch (error) {
          throw new HttpError(
            404,
            error instanceof Error
              ? `${error.message[0]?.toUpperCase() ?? ''}${error.message.slice(1)}.`
              : 'There is no such script.',
          );
        }
      },
    },

    '/api/scripts/packages/connect': {
      adminOnly: true,
      run: async (body) => {
        const name = text(body, 'name') || config.serverName;
        const status = await fromSite(() => sitePackages().connect(name));
        const pending = status['pending'] as { code: string; url: string } | null;
        return {
          message: pending
            ? `Type ${pending.code} at ${pending.url} while signed in, to connect the shard.`
            : 'Waiting for the site.',
          data: status,
        };
      },
    },

    '/api/scripts/packages/cancel': {
      adminOnly: true,
      run: () => {
        sitePackages().cancel();
        return 'No longer waiting for the code.';
      },
    },

    '/api/scripts/packages/disconnect': {
      adminOnly: true,
      run: async () => {
        await fromSite(() => sitePackages().disconnect());
        return 'The shard is no longer connected to the site. Its packages stay installed.';
      },
    },

    '/api/scripts/packages/add': {
      adminOnly: true,
      run: async (body) =>
        synced(
          await fromSite(() =>
            sitePackages().add({
              resource: body['resource'],
              version: body['version'],
              acceptFlags: body['acceptFlags'],
              digest: body['digest'],
            }),
          ),
          'The package was installed already.',
        ),
    },

    '/api/scripts/packages/remove': {
      adminOnly: true,
      run: async (body) =>
        synced(
          await fromSite(() => sitePackages().remove({ resource: body['resource'] })),
          'The package was taken off the list.',
        ),
    },

    '/api/scripts/packages/sync': {
      adminOnly: true,
      run: async () =>
        synced(
          await fromSite(() => sitePackages().sync()),
          'Every package listed is installed already.',
        ),
    },

    '/api/scripts/packages/update': {
      adminOnly: true,
      run: async (body) =>
        synced(
          await fromSite(() => sitePackages().update({ resource: body['resource'] })),
          'Every package listed is at its newest version that may be installed.',
        ),
    },

    // Only the host that runs the shard for a customer, through its login service, hands a key over.
    '/api/scripts/packages/adopt': {
      adminOnly: true,
      run: async (body, _admin, asked) => {
        if (!asked?.byHost)
          throw new HttpError(403, 'Only the host that runs this shard hands it a key.');
        const status = await fromSite(() => sitePackages().adopt(body['key']));
        return { message: 'Connected to the site.', data: status };
      },
    },

    '/api/scripts/reload': {
      adminOnly: true,
      run: async () => {
        const counts = await ctx.scripts.load();
        const failed =
          counts.failed > 0
            ? ` ${counts.failed} ${counts.failed === 1 ? 'file' : 'files'} would not load; the reasons are listed with the scripts.`
            : '';
        return {
          message: `Scripts read again: ${counts.creatures} creature kinds, ${counts.items} item kinds, ${counts.systems} ${counts.systems === 1 ? 'system' : 'systems'}, ${counts.spells} ${counts.spells === 1 ? 'spell' : 'spells'} and ${counts.skills} ${counts.skills === 1 ? 'skill' : 'skills'}.${failed}`,
          data: { ...counts },
        };
      },
    },

    // Now, or after a countdown (`inSeconds`) that warns the players in the game, with an optional `reason`.
    '/api/server/shutdown': {
      sensitive: true,
      run: (body, actor) => countDown('shutdown', body, actor),
    },

    '/api/server/restart': {
      sensitive: true,
      run: (body, actor) => countDown('restart', body, actor),
    },

    '/api/server/restart/cancel': {
      run: (_body, actor) => {
        const cancelled = countdown.cancel(actor);
        if (!cancelled) throw new HttpError(409, 'No restart or shutdown is counting down.');
        return {
          message: `The ${cancelled.kind === 'restart' ? 'restart' : 'shutdown'} is cancelled. Players in the game were told.`,
          data: { cancelled },
        };
      },
    },

    // ---- accounts ----
    '/api/accounts/create': {
      run: async (body) => {
        const problem = await accounts.createAccount(
          text(body, 'account'),
          typeof body['password'] === 'string' ? body['password'] : '',
        );
        if (problem) throw new HttpError(400, problem);
        return `Account ${text(body, 'account')} was created.`;
      },
    },

    '/api/accounts/password': {
      run: async (body, admin, asked) => {
        const account = accountNamed(text(body, 'account'));
        // Changing another admin's password is taking over their access, so it asks for yours; that is checked below.
        const problem = await accounts.setPassword(
          account,
          typeof body['password'] === 'string' ? body['password'] : '',
        );
        if (problem) throw new HttpError(400, problem);
        // Every session of the account ends with its old password: one who changes their own keeps only the session they changed it from.
        const own = account.username.toLowerCase() === admin.toLowerCase();
        deps.endSessionsOf(account.username, own ? asked?.session : undefined);
        return `The password for ${account.username} was changed.`;
      },
      sensitive: (body) => role(text(body, 'account')) !== '',
    },

    // A ban, timed or for good, with its reason: moderation-api.ts.

    '/api/accounts/comment': {
      run: async (body, admin) => {
        const account = accountNamed(text(body, 'account'));
        const words = text(body, 'text')
          .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
          .slice(0, 1000);
        const comments = [...(account.comments ?? [])];
        // `at`, the comment's own time, names it whatever has been taken out before it meanwhile.
        const at = body['at'];
        if (at !== undefined && typeof at !== 'string')
          throw new HttpError(400, '"at" is the comment\'s time, as the account lists it.');
        const index =
          at === undefined ? body['index'] : comments.findIndex((comment) => comment.time === at);
        if (at !== undefined && index === -1)
          throw new HttpError(404, 'That comment is no longer there: someone has removed it.');
        if (index !== undefined) {
          if (typeof index !== 'number' || !Number.isInteger(index) || !comments[index])
            throw new HttpError(404, 'There is no such comment.');
          if (words)
            comments[index] = { ...comments[index]!, text: words, time: new Date().toISOString() };
          else comments.splice(index, 1);
        } else {
          if (!words) throw new HttpError(400, 'Write the comment.');
          comments.push({ by: admin, text: words, time: new Date().toISOString() });
        }
        await reached(accounts.update(account, { comments }));
        world.events.emit('account.changed', {
          account: account.username,
          what: 'comments',
          by: admin,
          // A new note's words, which the account's history keeps.
          ...(index === undefined ? { added: words } : {}),
        });
        return index === undefined
          ? `A comment is on ${account.username}.`
          : words
            ? 'The comment is changed.'
            : 'The comment is removed.';
      },
    },

    '/api/accounts/tag': {
      run: async (body, admin) => {
        const account = accountNamed(text(body, 'account'));
        const name = text(body, 'name').slice(0, 40);
        const value = text(body, 'value').slice(0, 200);
        if (!name) throw new HttpError(400, 'Name the tag.');
        const tags = (account.tags ?? []).filter(
          (tag) => tag.name.toLowerCase() !== name.toLowerCase(),
        );
        if (value) tags.push({ name, value });
        await reached(accounts.update(account, { tags }));
        world.events.emit('account.changed', {
          account: account.username,
          what: 'tags',
          by: admin,
        });
        return value
          ? `${account.username}: ${name} is ${value}.`
          : `The tag ${name} is gone from ${account.username}.`;
      },
    },

    '/api/accounts/restrict': {
      run: async (body, admin) => {
        const account = accountNamed(text(body, 'account'));
        const list = strings(body, 'addresses')
          .map((one) => one.trim())
          .filter((one) => one !== '');
        const bad = list.find((one) => !validPattern(one));
        if (bad)
          throw new HttpError(
            400,
            `"${bad}" is not an address, a block such as 10.0.0.0/8, or a pattern such as 192.168.*.`,
          );
        await reached(accounts.update(account, { addressRestrictions: list }));
        world.events.emit('account.changed', {
          account: account.username,
          what: 'restrictions',
          by: admin,
        });
        return list.length > 0
          ? `${account.username} may log in only from ${list.join(', ')}.`
          : `${account.username} may log in from anywhere.`;
      },
      // Staff held to an address they are never at are locked out too.
      sensitive: (body) => role(text(body, 'account')) !== '',
    },

    '/api/firewall/add': {
      run: async (body, admin) => {
        const entry = text(body, 'entry');
        const problem = await reached(
          ctx.security.block(entry, admin, text(body, 'note') || undefined),
        );
        if (problem) throw new HttpError(400, problem);
        // Whoever is in the game from there now is put out of it.
        let out = 0;
        for (const conn of [...ctx.sessions.values()]) {
          if (addressMatches(entry, conn.remoteAddress)) {
            conn.close();
            out++;
          }
        }
        return `${entry} is in the firewall${out > 0 ? `; ${out} ${out === 1 ? 'player was' : 'players were'} disconnected` : ''}.`;
      },
    },

    '/api/firewall/remove': {
      run: async (body, admin) => {
        if (!(await reached(ctx.security.unblock(text(body, 'entry'), admin))))
          throw new HttpError(404, 'That is not in the firewall.');
        return `${text(body, 'entry')} is out of the firewall.`;
      },
    },

    '/api/security/forgive': {
      run: async (body) => {
        if (!(await reached(ctx.security.forgiveEverywhere(text(body, 'address')))))
          throw new HttpError(404, 'That address has no failed logins remembered.');
        return `The failed logins from ${text(body, 'address')} are forgotten.`;
      },
    },

    '/api/accounts/role': {
      sensitive: true,
      run: (body, admin, asked) => {
        const account = accountNamed(text(body, 'account'));
        // The level to give, by its key: none (or "player") takes staff away.
        const asked_ = text(body, 'role').trim();
        const wanted = asked_ === 'none' || asked_ === 'player' ? '' : asked_;
        const level = wanted ? ctx.roles.level(wanted) : ctx.roles.levels()[0];
        if (!level) throw new HttpError(400, `There is no access level "${asked_}".`);
        const myRank = asked?.staff?.level ?? ctx.roles.levelOf(admin);
        const top = myRank >= ctx.roles.topRank;
        const theirs = ctx.roles.levelHeld(account.username);
        const self = account.username.toLowerCase() === admin.toLowerCase();
        // Nobody lowers their own level, so as not to lock themselves out; raising it (an admin of the login
        // service taking a level on a shard of theirs, where they have none) locks nobody out.
        if (self && level.rank <= theirs.rank)
          throw new HttpError(
            400,
            'You cannot lower your own level. Ask someone above you, so nobody locks themselves out.',
          );
        // Only below oneself: a level higher than one's own, or one's own, is for those above it to give,
        // to oneself as much as to anyone (a login service's admin arrives as the top, and takes any).
        if (!top && level.rank >= myRank)
          throw new HttpError(403, `Only those above ${level.name} may give it.`);
        if (!top && !self && theirs.rank >= myRank)
          throw new HttpError(
            403,
            `${account.username} is ${theirs.name}, as high as you or higher: only someone above them may change their level.`,
          );
        ctx.roles.set(account.username, level.key === 'player' ? '' : level.key);
        if (level.rank < theirs.rank) deps.endSessionsOf(account.username);
        return level.key === 'player'
          ? `${account.username} is no longer staff.`
          : `${account.username} is now ${level.name}.`;
      },
    },

    // An account's kind on this shard (`kind`): full, or endless for Endless Journey's free account (Publish 99), heeded from Endless Journey on.
    '/api/accounts/kind': {
      run: (body, admin) => {
        const account = accountNamed(text(body, 'account'));
        const kind = text(body, 'kind');
        if (!ACCOUNT_KINDS.includes(kind as AccountKind))
          throw new HttpError(400, 'The kind is full or endless.');
        const was = account.kind ?? 'full';
        accounts.setKind(account, kind as AccountKind);
        if (was !== kind)
          world.events.emit('account.changed', {
            account: account.username,
            what: 'kind',
            kind,
            by: admin,
          });
        const heeded = atLeast(world.era, 'ej')
          ? ''
          : ' Its limits are heeded only from Endless Journey on.';
        return kind === 'endless'
          ? `${account.username} is an Endless Journey account.${heeded}`
          : `${account.username} is a full account.`;
      },
    },

    // From Time of Legends (Publish 90): an account's gold on this shard set (`gold`) or changed (`add`, less with a negative), in whole gold.
    '/api/accounts/gold': {
      run: (body, admin) => {
        const currency = world.services.get('account-gold') as { on?(): boolean } | undefined;
        if (currency?.on?.() !== true)
          throw new HttpError(409, 'Account gold is from Time of Legends on.');
        const account = accountNamed(text(body, 'account'));
        const was = account.gold ?? 0;
        const now =
          typeof body['gold'] === 'number'
            ? body['gold']
            : typeof body['add'] === 'number'
              ? was + body['add']
              : undefined;
        if (now === undefined) throw new HttpError(400, 'Say the gold to set, or to add.');
        if (!accounts.setGold(account, now))
          throw new HttpError(400, 'Account gold is a whole number of gold from none up.');
        world.events.emit('account.gold', {
          account: account.username,
          change: now - was,
          gold: now,
          why: 'staff',
          by: admin,
        });
        // A character of it in the game sees it at once.
        for (const serial of account.characters) {
          const mobile = serial === null ? undefined : world.mobiles.get(serial);
          if (mobile) sendStatus(world, mobile);
        }
        return `${account.username} has ${now.toLocaleString('en-US')} gold in its account.`;
      },
    },

    '/api/accounts/delete': {
      sensitive: true,
      run: async (body, admin) => {
        const account = accountNamed(text(body, 'account'));
        if (account.username.toLowerCase() === admin.toLowerCase())
          throw new HttpError(400, 'You cannot delete the account you are signed in with.');
        // On the login service first, where there is one: if it cannot be reached, nothing is deleted.
        await reached(accounts.remove(account));
        ctx.sessions.get(account.username.toLowerCase())?.close();
        deps.endSessionsOf(account.username);
        const characters = account.characters.filter((serial): serial is number => serial !== null);
        for (const serial of characters) world.deleteCharacter(serial);
        if (role(account.username)) ctx.roles.set(account.username, '');
        const elsewhere = accounts.upstream ? ', and it is deleted from every shard' : '';
        return `Account ${account.username} and its ${characters.length} ${characters.length === 1 ? 'character' : 'characters'} were deleted${elsewhere}.`;
      },
    },

    // ---- players and characters ----
    '/api/players/kick': {
      run: (body, admin) => {
        const serial = typeof body['serial'] === 'number' ? body['serial'] : -1;
        // One lingering in the world after their connection closed is taken out of it at once.
        const lingering = world.mobiles.get(serial);
        if (lingering?.lingering) {
          world.departNow?.(lingering);
          return `${lingering.name} has left the world.`;
        }
        const conn = connectionOf(serial);
        if (!conn?.mobile) throw new HttpError(404, 'That player is not online.');
        const name = conn.mobile.name;
        conn.close();
        const reason = cleanReason(body['reason']);
        world.events.emit('staff.kicked', {
          serial,
          name,
          by: admin.replace(/^game:/, ''),
          ...(reason ? { reason } : {}),
        });
        return `${name} was disconnected.`;
      },
    },

    // ---- the help menu's page queue: worked from the panel, the panel's account named as who did it ----
    '/api/pages/handle': {
      run: (body, admin) =>
        pageDone(
          service<HelpService>('help').handle(pageId(body), admin),
          'You are now handling the page.',
        ),
    },
    '/api/pages/abandon': {
      run: (body, admin) =>
        pageDone(
          service<HelpService>('help').abandon(pageId(body), admin),
          'You abandon the page.',
        ),
    },
    '/api/pages/handled': {
      run: (body, admin) =>
        pageDone(
          service<HelpService>('help').handled(pageId(body), admin),
          'The page is handled, and gone from the queue.',
        ),
    },
    '/api/pages/delete': {
      run: (body, admin) =>
        pageDone(service<HelpService>('help').remove(pageId(body), admin), 'The page is deleted.'),
    },
    '/api/pages/answer': {
      run: (body, admin) => {
        const id = pageId(body);
        const help = service<HelpService>('help');
        const page = help.pages().find((p) => p.id === id);
        const chosen =
          typeof body['predefined'] === 'number'
            ? help.predefined()[body['predefined']]
            : undefined;
        if (body['predefined'] !== undefined && !chosen)
          throw new HttpError(404, 'There is no such predefined response.');
        // With "close", the page then leaves the queue as answered.
        const close = body['close'] === true;
        pageDone(help.answer(id, admin, chosen ? chosen.message : text(body, 'text'), close), '');
        const there = page && world.mobiles.get(page.sender)?.client !== undefined;
        const closed = close ? ' The page is closed.' : '';
        return there
          ? `${page.senderName} has your answer.${closed}`
          : `Your answer waits for ${page?.senderName ?? 'them'} to come back, seven days at most.${closed}`;
      },
    },
    '/api/pages/goto': {
      run: (body) => {
        const page = service<HelpService>('help')
          .pages()
          .find((p) => p.id === pageId(body));
        if (!page) throw new HttpError(404, 'That page has been removed.');
        const { record, mobile } = character(body);
        if (!mobile) throw new HttpError(400, `${record.name} is not in the game.`);
        const sender = world.mobiles.get(page.sender);
        const to =
          body['to'] === 'sender'
            ? sender
              ? { map: sender.map, x: sender.x, y: sender.y, z: sender.z }
              : undefined
            : page.at;
        if (!to) throw new HttpError(400, `${page.senderName} is not in the world.`);
        teleport(world, mobile, to);
        return body['to'] === 'sender'
          ? `${record.name} is with ${page.senderName}.`
          : `${record.name} is where the page was sent from.`;
      },
    },
    '/api/pages/predefined': {
      run: (body) => {
        const list = body['responses'];
        if (
          !Array.isArray(list) ||
          list.length > 50 ||
          list.some(
            (r) =>
              typeof r !== 'object' ||
              r === null ||
              typeof (r as Body)['title'] !== 'string' ||
              typeof (r as Body)['message'] !== 'string' ||
              !(r as Body)['title'],
          )
        ) {
          throw new HttpError(
            400,
            '"responses" must be a list of up to 50, each with a title and a message.',
          );
        }
        service<HelpService>('help').setPredefined(
          (list as Body[]).map((r) => ({
            title: String(r['title']).trim(),
            message: String(r['message']).trim(),
          })),
        );
        return `There ${list.length === 1 ? 'is one predefined response' : `are ${list.length} predefined responses`}.`;
      },
    },
    '/api/characters/paging': {
      run: (body, admin) => {
        const { record } = character(body);
        const on = body['squelched'] === true;
        const was = record.props?.['pagingSquelched'] === true;
        record.props = { ...record.props };
        if (on) record.props['pagingSquelched'] = true;
        else delete record.props['pagingSquelched'];
        world.changes.character(record.serial);
        const reason = cleanReason(body['reason']);
        if (was !== on)
          world.events.emit('help.paging', {
            serial: record.serial,
            name: record.name,
            squelched: on,
            by: admin.replace(/^game:/, ''),
            ...(reason ? { reason } : {}),
          });
        return on
          ? `${record.name} can no longer page staff.`
          : `${record.name} may page staff again.`;
      },
    },
    // One of a character's New Magincia messages deleted, as they can delete it themselves in the game.
    '/api/characters/magincia-message': {
      run: (body) => {
        const { record } = character(body);
        const id = whole(body, 'id', 0, Number.MAX_SAFE_INTEGER, 'The message number');
        const lottery = service<{ deleteMessage(serial: number, id: number): boolean }>(
          'new-magincia',
        );
        if (!lottery.deleteMessage(record.serial, id))
          throw new HttpError(404, `${record.name} has no New Magincia message ${id}.`);
        return `Deleted ${record.name}'s New Magincia message ${id}.`;
      },
    },

    '/api/characters/ethic': {
      run: (body) => {
        const { record, mobile } = character(body);
        const ethics = service<EthicsService>('ethics');
        const wanted = body['ethic'];
        if (wanted !== null && wanted !== 'hero' && wanted !== 'evil' && wanted !== undefined)
          throw new HttpError(400, 'The ethic must be "hero", "evil", or null to take it away.');
        const numbers = {
          ...(body['power'] !== undefined
            ? { power: whole(body, 'power', 0, 100, 'Life force') }
            : {}),
          ...(body['history'] !== undefined
            ? { history: whole(body, 'history', 0, 1_000_000, 'History') }
            : {}),
        };
        const ethic = wanted === undefined ? (ethics.of(record.serial)?.ethic ?? null) : wanted;
        if (ethic === null && wanted === undefined)
          throw new HttpError(400, `${record.name} follows no ethic.`);
        const problem = ethics.set(
          mobile ? ctx.scripts.being(mobile) : record.serial,
          ethic as 'hero' | 'evil' | null,
          numbers,
        );
        if (problem) throw new HttpError(400, problem);
        const now = ethics.of(record.serial);
        return now
          ? `${record.name} is ${now.ethic === 'hero' ? 'a Hero' : 'Evil'}, with ${now.power} life force and ${now.history} history.`
          : `${record.name} follows no ethic.`;
      },
    },

    // ---- Spellweaving, from Mondain's Legacy on ----
    '/api/characters/spellweaving': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (typeof body['learned'] !== 'boolean')
          throw new HttpError(400, 'Say whether they have learnt it: "learned", true or false.');
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "Spellweaving is from Mondain's Legacy on.");
        const art = service<{
          grant(who: unknown, by?: string): boolean;
          revoke(who: unknown, by?: string): boolean;
        }>('spellweaving');
        const who = mobile && world.handleOf ? world.handleOf(mobile) : record.serial;
        const changed = body['learned'] ? art.grant(who, admin) : art.revoke(who, admin);
        if (!changed)
          return body['learned']
            ? `${record.name} knows Spellweaving already.`
            : `${record.name} has not learnt Spellweaving.`;
        return body['learned']
          ? `${record.name} has learnt Spellweaving.`
          : `${record.name} has forgotten Spellweaving.`;
      },
    },
    // ---- titles: a champion's, and from Stygian Abyss the titles menu's ----
    '/api/characters/title': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const place = body['place'];
        const PLACES = ['prefix', 'suffix', 'champion', 'overhead', 'subtitle'];
        if (typeof place !== 'string' || !PLACES.includes(place))
          throw new HttpError(400, `Say the place: ${PLACES.join(', ')}.`);
        const value = body['title'];
        if (value !== null && typeof value !== 'string')
          throw new HttpError(
            400,
            'Say the title, as GET /api/character lists them, or null to clear it.',
          );
        if (!atLeast(world.era, 'sa'))
          throw new HttpError(409, 'The titles menu is from Stygian Abyss on.');
        const titles = service<{
          choose(
            who: unknown,
            place: string,
            value: string | null,
            by?: string,
          ): string | undefined;
        }>('titles');
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game to have a title chosen.`);
        const problem = titles.choose(world.handleOf(mobile), place, value, admin);
        if (problem) throw new HttpError(400, problem);
        return value === null
          ? `${record.name}'s ${place} title is cleared.`
          : `${record.name}'s ${place} title is set.`;
      },
    },
    '/api/characters/veteran-reward': {
      run: (body) => {
        const { record, mobile } = character(body);
        const action = body['action'];
        const ACTIONS = ['chosen', 'give', 'offer', 'stat', 'titles'];
        if (typeof action !== 'string' || !ACTIONS.includes(action))
          throw new HttpError(400, `Say the action: ${ACTIONS.join(', ')}.`);
        const vets = service<{
          staff(
            action: string,
            who: unknown,
            body?: Record<string, unknown>,
          ): string | { error: string };
        }>('veteran-rewards');
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game for that.`);
        const said = vets.staff(action, world.handleOf(mobile), body);
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    '/api/characters/champion-title': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const type = body['type'];
        const points = Number(body['points']);
        if (typeof type !== 'string')
          throw new HttpError(400, 'Say the champion spawn, or "harrower".');
        const titles = service<{
          setChampion(who: unknown, type: string, points: number, by?: string): string | undefined;
        }>('titles');
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game to have their points set.`);
        const problem = titles.setChampion(world.handleOf(mobile), type, points, admin);
        if (problem) throw new HttpError(400, problem);
        return type === 'harrower'
          ? `${record.name}'s Harrower title is set to ${Math.floor(points)}.`
          : `${record.name} has ${Math.floor(points)} points toward the champion title of ${type}.`;
      },
    },

    // ---- a bard's mastery, from Stygian Abyss on ----
    '/api/characters/mastery': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const said = body['mastery'];
        if (said !== null && typeof said !== 'string')
          throw new HttpError(
            400,
            'Say the mastery, by its skill ("Provocation"), or null to take it away.',
          );
        if (!atLeast(world.era, 'sa'))
          throw new HttpError(409, 'The masteries are from Stygian Abyss on.');
        const art = service<{
          learn(who: unknown, skill: string, level?: number, by?: string, keep?: boolean): boolean;
          forget(who: unknown, by?: string): boolean;
          current(who: unknown): string | undefined;
          givePrimer(to: unknown, skill?: string, volume?: number): unknown;
          describe(who: unknown, saved: Readonly<Record<string, unknown>>): { available: string[] };
        }>('masteries');
        // From Time of Legends: a level to learn it to (1 to 3), whether to keep the mastery they are on, or a primer given in its place.
        const level = body['level'] === undefined ? 3 : Number(body['level']);
        if (!Number.isInteger(level) || level < 1 || level > 3)
          throw new HttpError(400, 'Say the level as 1, 2 or 3.');
        const tol = atLeast(world.era, 'tol');
        if (
          (body['level'] !== undefined ||
            body['keep'] !== undefined ||
            body['primer'] !== undefined) &&
          !tol
        )
          throw new HttpError(409, 'Masteries are learnt by level from Time of Legends on.');
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game to be given a mastery.`);
        const who = world.handleOf(mobile);
        if (said === null)
          return art.forget(who, admin)
            ? `${record.name} is on no mastery now.`
            : `${record.name} was on no mastery.`;
        const available = art.describe(who, record.props ?? {}).available;
        const skill = available.find((one) => one.toLowerCase() === said.trim().toLowerCase());
        if (!skill)
          throw new HttpError(
            400,
            `There is no mastery of "${said}" in this era: ${available.join(', ')}.`,
          );
        if (body['primer'] === true) {
          if (['Provocation', 'Peacemaking', 'Discordance'].includes(skill))
            throw new HttpError(
              400,
              "There are no primers of a bard's mastery: its quest teaches it.",
            );
          if (!art.givePrimer(who, skill, level))
            throw new HttpError(409, `${record.name} has no room for a primer.`);
          return `${record.name} was given a primer of ${skill}, volume ${level}.`;
        }
        const keep = body['keep'] === true;
        return art.learn(who, skill, level, admin, keep)
          ? keep
            ? `${record.name} has learnt the ${skill} mastery to level ${level}.`
            : `${record.name} is on the ${skill} mastery now, at level ${level}.`
          : `${record.name} is on the ${skill} mastery already.`;
      },
    },
    '/api/characters/specialization': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const which = body['specialization'];
        const BOOKS: Record<string, string> = {
          glassblowing: 'Glassblowing',
          masonry: 'Masonry',
          sandMining: 'sand mining',
          stoneMining: 'stone mining',
          basketWeaving: 'basket weaving',
          mechanicalLife: 'mechanical life',
          gemMining: 'gem mining',
        };
        if (typeof which !== 'string' || !Object.hasOwn(BOOKS, which))
          throw new HttpError(
            400,
            'Say which: "specialization", one of glassblowing, masonry, sandMining, stoneMining, basketWeaving, mechanicalLife or gemMining.',
          );
        if (typeof body['learned'] !== 'boolean')
          throw new HttpError(400, 'Say whether they are to know it: "learned", true or false.');
        if (!atLeast(world.era, 'lbr'))
          throw new HttpError(
            409,
            "The specialization books are from Lord Blackthorn's Revenge's last days (Publish 16) on.",
          );
        if (which === 'basketWeaving' && !atLeast(world.era, 'sa'))
          throw new HttpError(409, 'The book of basket weaving is from Stygian Abyss on.');
        if (which === 'mechanicalLife' && !atLeast(world.era, 'sa'))
          throw new HttpError(409, "Sutek's Mechanical Life Manual is from Stygian Abyss on.");
        if (which === 'gemMining' && !atLeast(world.era, 'sa'))
          throw new HttpError(409, 'The book of gem mining is from Stygian Abyss on.');
        const books = service<{
          set(who: unknown, flag: string, learned: boolean, by?: string): boolean;
        }>('specializations');
        const who = mobile && world.handleOf ? world.handleOf(mobile) : record.serial;
        const learned = body['learned'] === true;
        const what = BOOKS[which];
        if (!books.set(who, which, learned, admin))
          return learned
            ? `${record.name} knows ${what} already.`
            : `${record.name} has not learnt ${what}.`;
        return learned
          ? `${record.name} has learnt ${what}.`
          : `${record.name} has forgotten ${what}.`;
      },
    },
    '/api/characters/recipe': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (typeof body['learned'] !== 'boolean')
          throw new HttpError(400, 'Say whether they are to know it: "learned", true or false.');
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "Recipe scrolls are from Mondain's Legacy on.");
        const recipes = service<{
          set(
            who: unknown,
            recipe: number | 'all',
            learned: boolean,
            how?: { by?: string },
          ): number;
          scrolls(): readonly { id: number; label: string }[];
        }>('recipes');
        const asked = body['recipe'];
        const one =
          typeof asked === 'number' ? recipes.scrolls().find((s) => s.id === asked) : undefined;
        if (asked !== 'all' && !one)
          throw new HttpError(
            400,
            'Say which recipe: "recipe", the number of its scroll (GET /api/character lists them), or "all".',
          );
        const who = mobile && world.handleOf ? world.handleOf(mobile) : record.serial;
        const learned = body['learned'] === true;
        const changed = recipes.set(who, one ? one.id : 'all', learned, { by: admin });
        const what = one ? `the recipe of the ${one.label}` : 'every recipe';
        if (changed === 0)
          return learned
            ? `${record.name} knows ${what} already.`
            : `${record.name} has not learnt ${what}.`;
        return learned
          ? `${record.name} has learnt ${one ? what : `${changed} recipes`}.`
          : `${record.name} has forgotten ${one ? what : `${changed} recipes`}.`;
      },
    },

    // ---- Mondain's Legacy's minor artifacts and talismans ----
    '/api/characters/ml-artifact': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The minor artifacts are from Mondain's Legacy on.");
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game to be given one.`);
        const artifacts = service<{
          give(to: unknown, key?: string): { name: string } | undefined;
          status(): { artifacts: { key: string }[] };
        }>('ml-artifacts');
        const key = body['artifact'] === undefined ? undefined : text(body, 'artifact');
        if (key !== undefined && !artifacts.status().artifacts.some((one) => one.key === key))
          throw new HttpError(
            400,
            `There is no minor artifact "${key}". They are: ${artifacts
              .status()
              .artifacts.map((one) => one.key)
              .join(', ')}.`,
          );
        const made = artifacts.give(world.handleOf(mobile), key);
        if (!made) throw new HttpError(409, 'The artifact could not be made.');
        return `${record.name} has been given ${key ?? 'a minor artifact'}.`;
      },
    },
    '/api/characters/item-set': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The item sets are from Mondain's Legacy on.");
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game to be given one.`);
        const sets = service<{
          give(to: unknown, set: string, piece?: string): { serial: number }[];
          status(): { sets: { key: string; pieces: { kind: string }[] }[] };
        }>('item-sets');
        const key = text(body, 'set');
        const set = sets.status().sets.find((one) => one.key === key);
        if (!set)
          throw new HttpError(
            400,
            `There is no item set "${key}". They are: ${sets
              .status()
              .sets.map((one) => one.key)
              .join(', ')}.`,
          );
        const piece = body['piece'] === undefined ? undefined : text(body, 'piece');
        if (piece !== undefined && !set.pieces.some((one) => one.kind === piece))
          throw new HttpError(
            400,
            `The ${key} set has no piece "${piece}". Its pieces are: ${set.pieces
              .map((one) => one.kind)
              .join(', ')}.`,
          );
        const made = sets.give(world.handleOf(mobile), key, piece);
        if (made.length === 0) throw new HttpError(409, 'Nothing could be made.');
        return `${record.name} has been given ${piece ?? `the whole ${key} set (${made.length} pieces)`}.`;
      },
    },
    '/api/characters/virtue-artifact': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The virtue artifacts are from Mondain's Legacy on.");
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game for this.`);
        const virtue = service<{
          give(to: unknown, key?: string): { name: string } | undefined;
          setPoints(who: unknown, points: number): void;
          status(): { artifacts: { key: string }[] };
        }>('virtue-artifacts');
        const who = world.handleOf(mobile);
        if (body['points'] !== undefined) {
          const points = Number(body['points']);
          if (!Number.isFinite(points) || points < 0)
            throw new HttpError(400, 'Say the points as a number from 0.');
          virtue.setPoints(who, points);
          return `${record.name} has ${Math.trunc(points)} points towards a virtue artifact.`;
        }
        const key = body['artifact'] === undefined ? undefined : text(body, 'artifact');
        const keys = virtue.status().artifacts.map((one) => one.key);
        if (key !== undefined && !keys.includes(key))
          throw new HttpError(
            400,
            `There is no virtue artifact "${key}". They are: ${keys.join(', ')}.`,
          );
        if (!virtue.give(who, key)) throw new HttpError(409, 'The artifact could not be made.');
        return `${record.name} has been given ${key ?? 'a virtue artifact'}.`;
      },
    },
    // ---- Mondain's Legacy's Community Collections (the collections script) ----
    // ---- ships (the boats script) and High Seas' Sea Market (the sea-market script) ----
    '/api/world/ships': {
      run: (body) => {
        const boats = service<{
          staff(
            serial: number,
            action: {
              hits?: number;
              repair?: boolean;
              sink?: boolean;
              dock?: boolean;
              stop?: boolean;
            },
          ): string | { error: string };
        }>('boats');
        const serial = typeof body['serial'] === 'number' ? body['serial'] : -1;
        const action = text(body, 'action');
        if (!['hits', 'repair', 'sink', 'dock', 'stop'].includes(action))
          throw new HttpError(400, 'Say the action: hits, repair, stop, dock or sink.');
        if (action === 'hits' && typeof body['hits'] !== 'number')
          throw new HttpError(400, 'Say the hit points, as a number.');
        const said = boats.staff(serial, {
          ...(action === 'hits' ? { hits: body['hits'] as number } : {}),
          ...(action === 'repair' ? { repair: true } : {}),
          ...(action === 'sink' ? { sink: true } : {}),
          ...(action === 'dock' ? { dock: true } : {}),
          ...(action === 'stop' ? { stop: true } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/cannons': {
      run: (body) => {
        if (!atLeast(world.era, 'hs')) throw new HttpError(409, 'Cannons are from High Seas on.');
        const cannons = service<{
          staff(
            serial: number,
            action: { act: string; size?: 'light' | 'heavy' | 'massive'; ammo?: string },
          ): string | { error: string };
        }>('cannons');
        const serial = typeof body['serial'] === 'number' ? body['serial'] : -1;
        const action = text(body, 'action');
        // From Endless Journey also `stock` (a magazine filled) and the blundercannon's `massive` size (the cannons script says what its era allows).
        if (!['arm', 'ready', 'unload', 'stock', 'fire', 'repair', 'remove'].includes(action))
          throw new HttpError(
            400,
            'Say the action: arm, ready, unload, stock, fire, repair or remove.',
          );
        const size = body['size'] === undefined ? undefined : text(body, 'size');
        if (size !== undefined && size !== 'light' && size !== 'heavy' && size !== 'massive')
          throw new HttpError(400, 'The size is light, heavy or massive (the blundercannon).');
        const ammo = body['ammo'] === undefined ? undefined : text(body, 'ammo');
        if (ammo !== undefined && !['cannonball', 'grapeshot', 'flame', 'frost'].includes(ammo))
          throw new HttpError(400, 'The ammunition is cannonball, grapeshot, flame or frost.');
        const said = cannons.staff(serial, {
          act: action,
          ...(size ? { size } : {}),
          ...(ammo ? { ammo } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/npc-ships': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'Pirates and merchants sail from High Seas on.');
        const ships = service<{
          staff(action: {
            act: string;
            sort?: 'pirate' | 'merchant';
            zone?: string;
            map?: number;
            x?: number;
            y?: number;
            serial?: number;
          }): string | { error: string };
        }>('npc-ships');
        const action = text(body, 'action');
        if (!['spawn', 'sink', 'clear', 'round', 'boards', 'unboards'].includes(action))
          throw new HttpError(
            400,
            'Say the action: spawn, sink, clear, round, boards or unboards.',
          );
        const sort = body['sort'] === undefined ? undefined : text(body, 'sort');
        if (sort !== undefined && sort !== 'pirate' && sort !== 'merchant')
          throw new HttpError(400, 'The sort is pirate or merchant.');
        const number = (key: string): number | undefined =>
          typeof body[key] === 'number' ? (body[key] as number) : undefined;
        const zone = body['zone'] === undefined ? undefined : text(body, 'zone');
        const said = ships.staff({
          act: action,
          ...(sort ? { sort } : {}),
          ...(zone ? { zone } : {}),
          ...(number('map') !== undefined ? { map: number('map')! } : {}),
          ...(number('x') !== undefined ? { x: number('x')! } : {}),
          ...(number('y') !== undefined ? { y: number('y')! } : {}),
          ...(number('serial') !== undefined ? { serial: number('serial')! } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('That is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/sea-market': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'The Sea Market is from High Seas on.');
        const market = service<{ place(): number; unplace(): number }>('sea-market');
        if (body['remove'] === true)
          return `Took away ${market.unplace()} of the Sea Market's people.`;
        const made = market.place();
        return made > 0
          ? raised(`Placed ${made} of the Sea Market's people.`, made)
          : raised(
              "The Sea Market's people stand already, or Felucca and Trammel are not open.",
              0,
              true,
            );
      },
    },
    '/api/world/sea-bosses': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "High Seas' sea bosses are from High Seas on.");
        const bosses = service<{
          staff(action: string): string | { error: string };
          placeAltars(): number;
        }>('sea-bosses');
        if (body['action'] === 'place-altars') {
          const made = bosses.placeAltars();
          return made > 0
            ? raised(`Placed ${made} of Corgul's altars.`, made)
            : raised(
                "Corgul's altars stand already, or Felucca and Trammel are not open.",
                0,
                true,
              );
        }
        const said = bosses.staff(text(body, 'action'));
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    '/api/world/shame': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "Shame's revamp is from High Seas on.");
        const shame = service<{
          staff(
            action: string,
            options?: { level?: number; map?: number },
          ): string | { error: string };
        }>('shame');
        const action = text(body, 'action');
        const said = shame.staff(action, {
          ...(typeof body['level'] === 'number' ? { level: body['level'] } : {}),
          ...(typeof body['map'] === 'number' ? { map: body['map'] } : {}),
        });
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return action === 'place'
          ? raised(said, said.startsWith('Placed') ? 1 : 0, !said.startsWith('Placed'))
          : said;
      },
    },
    '/api/world/wrong': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "Wrong's revamp is from High Seas on.");
        const wrong = service<{ staff(action: string): string | { error: string } }>('wrong');
        const action = text(body, 'action');
        const said = wrong.staff(action);
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return action === 'place'
          ? raised(said, said.startsWith('Placed') ? 1 : 0, !said.startsWith('Placed'))
          : said;
      },
    },
    '/api/world/void-pool': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'The Void Pool is from High Seas on.');
        const pool = service<{
          staff(action: string, options?: { map?: number }): string | { error: string };
        }>('void-pool');
        const action = text(body, 'action');
        const said = pool.staff(
          action,
          typeof body['map'] === 'number' ? { map: body['map'] } : {},
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return action === 'place'
          ? raised(said, said.startsWith('Placed') ? 1 : 0, !said.startsWith('Placed'))
          : said;
      },
    },
    // From High Seas on, the later revamps' staff actions, each its script's `staff`: Despise (Publish 78), the Exodus Encounter (79), Exploring the Deep (83), Castle Blackthorn's dungeon (85).
    ...Object.fromEntries(
      (
        [
          ['/api/world/despise', 'despise', "Despise's revamp"],
          ['/api/world/exodus-encounter', 'exodus-encounter', 'The Exodus Encounter'],
          ['/api/world/exploring-the-deep', 'exploring-the-deep', 'Exploring the Deep'],
          ['/api/world/blackthorn-dungeon', 'blackthorn-dungeon', "Castle Blackthorn's dungeon"],
        ] as const
      ).map(([path, name, what]) => [
        path,
        {
          run: (body: Record<string, unknown>) => {
            if (!atLeast(world.era, 'hs'))
              throw new HttpError(409, `${what} is from High Seas on.`);
            const dungeon = service<{
              staff(action: string, body?: Record<string, unknown>): string | { error: string };
            }>(name);
            const action = text(body, 'action');
            const said = dungeon.staff(action, body);
            if (typeof said !== 'string') throw new HttpError(400, said.error);
            return action === 'place' || action === 'place-fixtures'
              ? raised(said, said.startsWith('Placed') ? 1 : 0, !said.startsWith('Placed'))
              : said;
          },
        },
      ]),
    ),
    '/api/world/fishmongers': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'The fishmongers are from High Seas on.');
        const fishing = service<{ place(): number; unplace(): number }>('professional-fishing');
        if (body['remove'] === true) return `Took away ${fishing.unplace()} of the fishmongers.`;
        const made = fishing.place();
        return made > 0
          ? raised(`Placed ${made} of the fishmongers.`, made)
          : raised('The fishmongers stand already, or Felucca and Trammel are not open.', 0, true);
      },
    },
    // From Endless Journey on: a page of lore (or a story's every page, or a Book of Lore) given to a player.
    '/api/world/books-of-lore': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'The books of lore are from Endless Journey on.');
        const { mobile } = character(body);
        if (!mobile) throw new HttpError(404, 'There is no player of that serial in the game.');
        const said = service<{
          give(
            who: unknown,
            what: { story: string; page?: number; all?: boolean; book?: boolean },
          ): string | { error: string };
        }>('books-of-lore').give(ctx.scripts.being(mobile), {
          story: String(body['story'] ?? 'sherry the mouse'),
          ...(body['page'] !== undefined ? { page: Number(body['page']) } : {}),
          ...(body['all'] === true ? { all: true } : {}),
          ...(body['book'] === true ? { book: true } : {}),
        });
        if (typeof said !== 'string') throw new HttpError(409, said.error);
        return said;
      },
    },
    // From Mondain's Legacy on: a Heritage Token given to a player, to choose one of the heritage items.
    '/api/world/heritage-items': {
      run: (body) => {
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The heritage items are from Mondain's Legacy on.");
        const { mobile } = character(body);
        if (!mobile) throw new HttpError(404, 'There is no player of that serial in the game.');
        if (!ctx.scripts.being(mobile).give('heritage token', 1))
          throw new HttpError(409, 'It could not be given: their pack is full.');
        return 'Gave a Heritage Token.';
      },
    },
    // From High Seas on (Publish 69): Salis the Ophidian Cook's spawners in the Lost Lands' temple, placed or taken away.
    '/api/world/dish-best-served-cold': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'Salis the Ophidian Cook is from High Seas on.');
        const salis = service<{ place(): number; remove(): number; placed(): boolean }>(
          'dish-best-served-cold',
        );
        switch (text(body, 'action')) {
          case 'place': {
            const made = salis.place();
            return made > 0
              ? raised(`Placed ${made} spawners of Salis.`, made)
              : raised(
                  "Salis's spawners stand already, or Felucca and Trammel are not open.",
                  0,
                  salis.placed(),
                );
          }
          case 'remove': {
            const taken = salis.remove();
            return taken > 0
              ? `Took away ${taken} spawners of Salis, and her with them.`
              : 'Salis had no spawners to take away.';
          }
          default:
            throw new HttpError(400, 'Say what to do: "action", place or remove.');
        }
      },
    },
    // From Time of Legends (Publish 91): an auction safe's auction ended now, as its time running out would.
    // From Mondain's Legacy on: a veteran's house add-on filled: its store to its most, a station's or cannon's charges, a gadgetry table ready to build.
    '/api/world/reward-addons': {
      run: (body) => {
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The veterans' house add-ons are from Mondain's Legacy on.");
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('reward-addons').staff(String(body['action'] ?? 'fill'), body);
        if (typeof said !== 'string') throw new HttpError(404, said.error);
        return said;
      },
    },
    '/api/world/auction-safes': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'Auction safes are from Time of Legends on.');
        const safes = service<{ endNow(safe: unknown): boolean }>('auction-safe');
        const serial = Number(body['end']);
        const item = Number.isInteger(serial) ? world.items.get(serial) : undefined;
        if (!item || item.data?.kind !== 'auction safe')
          throw new HttpError(404, 'There is no auction safe of that serial.');
        if (!safes.endNow(ctx.scripts.thing(item)))
          throw new HttpError(409, 'That safe has no auction running.');
        return 'The auction has ended.';
      },
    },
    // From Endless Journey (Publish 108): a fallen house's fence taken down now, its barrels open to be broken.
    '/api/world/house-collapse': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, "Fallen houses' barrels are from Endless Journey on.");
        const collapse = service<{ openSite(id: number): boolean }>('house-collapse');
        const id = Number(body['open']);
        if (!Number.isInteger(id) || !collapse.openSite(id))
          throw new HttpError(404, 'There is no fenced site of that number.');
        return 'The fence is down: its barrels may be broken.';
      },
    },
    // From Time of Legends: the Valley of Eodon's macaw nests laid where none lies (or with remove, taken away).
    '/api/world/eodon': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'The Valley of Eodon is from Time of Legends on.');
        const eodon = service<{ placeNests(): number; removeNests(): number }>('eodon');
        if (body['remove'] === true) return `Took away ${eodon.removeNests()} macaw nests.`;
        const made = eodon.placeNests();
        return made > 0
          ? raised(`Laid ${made} macaw nests.`, made)
          : raised('The macaw nests lie already, or Ter Mur is not open.', 0, true);
      },
    },
    // From Time of Legends (Publish 92): the Valley of One's nests and enclosures laid (or taken away), its lava let flow; and Hawkwind's foe of the day drawn anew.
    '/api/world/valley-of-one': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'The Valley of One is from Time of Legends on.');
        const valley = service<{
          place(): number;
          remove(): number;
          flowLava(): boolean;
          status(): { nests: { placed: number }; enclosures: { placed: number } };
        }>('valley-of-one');
        const action = text(body, 'action');
        if (action === 'remove') return `Took away ${valley.remove()} nests and enclosures.`;
        if (action === 'lava')
          return valley.flowLava() ? 'The lava flows.' : 'The lava is flowing already.';
        if (action !== 'place') throw new HttpError(400, 'Say the action: place, remove or lava.');
        const made = valley.place();
        return made > 0
          ? raised(`Laid ${made} nests and enclosures.`, made)
          : raised(
              'The nests and enclosures lie already, the spawns keep none, or Ter Mur is not open.',
              0,
              true,
            );
      },
    },
    // From Time of Legends (Publish 93): the Myrmidex Threat laid or taken away, the pits' battle turned on or off or a wave sent, Zipactriotl woken or the chambers put out.
    '/api/world/myrmidex-threat': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'The Myrmidex Threat is from Time of Legends on.');
        const threat = service<{
          place(): number;
          remove(): number;
          setBattle(on: boolean): boolean;
          sendWave(side: 'myrmidex' | 'eodonians'): number;
          wake(): boolean;
          darken(): void;
        }>('myrmidex-threat');
        const action = text(body, 'action');
        if (action === 'remove')
          return `Took away ${threat.remove()} of the Myrmidex Threat's things.`;
        if (action === 'battle-on' || action === 'battle-off')
          return `The battle in the pits is ${threat.setBattle(action === 'battle-on') ? 'on' : 'off'}.`;
        if (action === 'wave-myrmidex' || action === 'wave-eodonians') {
          const side = action === 'wave-myrmidex' ? 'myrmidex' : 'eodonians';
          const sent = threat.sendWave(side);
          return sent > 0
            ? `Sent a wave of ${sent} of the ${side}.`
            : `The ${side} have two waves on the field already.`;
        }
        if (action === 'wake')
          return threat.wake()
            ? 'Zipactriotl wakes in the Kotl antechamber.'
            : 'Zipactriotl is awake already, or the threat is not laid.';
        if (action === 'dark') {
          threat.darken();
          return "The Kotl antechamber's chambers go dark.";
        }
        if (action !== 'place')
          throw new HttpError(
            400,
            'Say the action: place, remove, battle-on, battle-off, wave-myrmidex, wave-eodonians, wake or dark.',
          );
        const made = threat.place();
        return made > 0
          ? raised(`Laid ${made} of the Myrmidex Threat's things.`, made)
          : raised('The Myrmidex Threat is laid already, or Ter Mur is not open.', 0, true);
      },
    },
    '/api/world/time-for-legends': {
      run: () => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, "Hawkwind's quest is from Time of Legends on.");
        const foe = service<{ newFoe(): string }>('quest-time-for-legends').newFoe();
        return `Hawkwind's foe of the day is now ${foe}.`;
      },
    },
    // From Time of Legends: Shadowguard raised on Ter Mur (or with remove, taken away); an instance's encounter ended; a character's towers given or taken.
    '/api/world/shadowguard': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'Shadowguard is from Time of Legends on.');
        const sg = service<{ generate(): number; remove(): number; status(): { raised: boolean } }>(
          'shadowguard',
        );
        if (body['remove'] === true) return `Took away ${sg.remove()} of Shadowguard's things.`;
        const made = sg.generate();
        if (made > 0) return raised(`Raised ${made} of Shadowguard's things.`, made);
        if (sg.status().raised) return raised('Shadowguard is raised already.', 0, true);
        throw new HttpError(409, 'Shadowguard is on Ter Mur, which this world does not have open.');
      },
    },
    '/api/world/shadowguard/reset': {
      run: (body) => {
        const sg = service<{ reset(instance: number): boolean }>('shadowguard');
        const instance = body['instance'];
        if (typeof instance !== 'number' || !Number.isInteger(instance))
          throw new HttpError(400, 'Say which instance, 1 to 17.');
        if (!sg.reset(instance)) throw new HttpError(404, `There is no instance ${instance}.`);
        return `Ended instance ${instance}: what it called up is gone, and everyone in it is put out by the lobby's ankh.`;
      },
    },
    '/api/world/shadowguard/progress': {
      run: (body) => {
        const sg = service<{ setProgress(who: unknown, towers: readonly string[]): void }>(
          'shadowguard',
        );
        const { record, mobile } = character(body);
        if (!mobile) throw new HttpError(409, `${record.name} is not in the game.`);
        const towers = ['bar', 'orchard', 'armory', 'fountain', 'belfry'];
        const asked = body['towers'];
        const given =
          asked === 'all' || asked === undefined
            ? towers
            : asked === 'none'
              ? []
              : Array.isArray(asked)
                ? asked.filter(
                    (one): one is string => typeof one === 'string' && towers.includes(one),
                  )
                : undefined;
        if (!given)
          throw new HttpError(
            400,
            'Say the towers: all, none, or a list of bar, orchard, armory, fountain and belfry.',
          );
        sg.setProgress(ctx.scripts.being(mobile), given);
        return given.length === 0
          ? `${record.name} has bested none of Shadowguard's towers.`
          : `${record.name} has bested ${given.join(', ')}.`;
      },
    },
    // High Seas' account and town systems (part 9b): each script's staff hand answers in words, or { error } (409 unless it says what was not found).
    '/api/world/arenas': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'The arenas are from High Seas on.');
        const action = text(body, 'action');
        if (!['raise', 'lower', 'cancel', 'reset'].includes(action))
          throw new HttpError(400, 'Say the action: raise, lower, cancel or reset.');
        const arena = body['arena'] === undefined ? undefined : text(body, 'arena');
        const said = service<{
          staff(action: { act: string; arena?: string }): string | { error: string };
        }>('arenas').staff({ act: action, ...(arena ? { arena } : {}) });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no arena') ? 404 : 400, said.error);
        return action === 'raise' && said.startsWith('The arenas stand already')
          ? raised(said, 0, true)
          : said;
      },
    },
    '/api/world/fire-casino': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "Fortune's Fire Casino is from High Seas on.");
        const action = text(body, 'action');
        if (!['place', 'remove', 'chips'].includes(action))
          throw new HttpError(400, 'Say the action: place, remove or chips.');
        const said = service<{
          staff(
            action:
              | { act: 'place' }
              | { act: 'remove' }
              | { act: 'chips'; serial: number; chips: number },
          ): string | { error: string };
        }>('fire-casino').staff(
          action === 'chips'
            ? {
                act: 'chips',
                serial: typeof body['serial'] === 'number' ? body['serial'] : -1,
                chips: whole(body, 'chips', 0, 1_000_000_000, 'Chips'),
              }
            : { act: action as 'place' | 'remove' },
        );
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/artisan-festival': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'The Artisan Festival is from Time of Legends on.');
        const action = text(body, 'action');
        if (!['start', 'claim', 'next', 'grow', 'stop'].includes(action))
          throw new HttpError(400, 'Say the action: start, claim, next, grow or stop.');
        const said = service<{ staff(action: string): string | { error: string } }>(
          'artisan-festival',
        ).staff(action);
        if (typeof said !== 'string') throw new HttpError(409, said.error);
        return said;
      },
    },
    '/api/world/huntmaster': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "The Huntmaster's Challenge is from High Seas on.");
        const action = text(body, 'action');
        if (!['place', 'remove', 'end-month', 'reset'].includes(action))
          throw new HttpError(400, 'Say the action: place, remove, end-month or reset.');
        const said = service<{ staff(action: string): string | { error: string } }>(
          'huntmaster',
        ).staff(action);
        if (typeof said !== 'string') throw new HttpError(409, said.error);
        return said;
      },
    },
    '/api/world/treasures-of-doom': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'The Treasures of Doom are from High Seas on.');
        const action = text(body, 'action');
        if (!['place', 'remove', 'vases', 'points', 'artifact', 'reward'].includes(action))
          throw new HttpError(
            400,
            'Say the action: place, remove, vases, points, artifact or reward.',
          );
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('treasures-of-doom').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'points'
            ? { points: whole(body, 'points', 0, 1_000_000_000, 'Points') }
            : {}),
          ...(action === 'artifact' && body['budget'] !== undefined
            ? { budget: whole(body, 'budget', 1, 1450, 'Budget') }
            : {}),
          ...(action === 'reward' ? { key: text(body, 'key') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/treasures-of-khaldun': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'The Treasures of Khaldun are from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['place', 'remove', 'camp', 'chests', 'points', 'artifact', 'reward'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('treasures-of-khaldun').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'points'
            ? { points: whole(body, 'points', 0, 1_000_000_000, 'Points') }
            : {}),
          ...(action === 'artifact' && body['budget'] !== undefined
            ? { budget: whole(body, 'budget', 1, 1450, 'Budget') }
            : {}),
          ...(action === 'reward' ? { key: text(body, 'key') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/astronomy': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'Astronomy is from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['place', 'remove', 'reset', 'forget', 'chart'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('astronomy').staff(action, {
          ...(action === 'forget' || action === 'chart'
            ? { id: whole(body, 'id', 0, 100_000, 'Constellation') }
            : {}),
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/krampus-encounter': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'The Krampus encounter is from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['summon', 'remove', 'orders', 'reward'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('krampus-encounter').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'summon' && body['x'] !== undefined
            ? {
                map: whole(body, 'map', 0, 5, 'Map'),
                x: whole(body, 'x', 0, 7168, 'X'),
                y: whole(body, 'y', 0, 4096, 'Y'),
              }
            : {}),
          ...(action === 'orders' ? { orders: whole(body, 'orders', 0, 10_000, 'Orders') } : {}),
          ...(action === 'reward' && typeof body['key'] === 'string' && body['key'] !== ''
            ? { key: text(body, 'key') }
            : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/forsaken-foes': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'Forsaken Foes is from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['place', 'remove', 'restock', 'silver', 'soul', 'reward'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('forsaken-foes').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'silver'
            ? { amount: whole(body, 'amount', -1_000_000_000, 1_000_000_000, 'Amount') }
            : {}),
          ...(action === 'soul' && body['points'] !== undefined
            ? { points: whole(body, 'points', 0, 100, 'Points') }
            : {}),
          ...(action === 'reward' ? { key: text(body, 'key') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/aquarium': {
      run: (body) => {
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "Aquariums are from Mondain's Legacy on.");
        const action = text(body, 'action');
        const actions = ['evaluate', 'feed', 'water', 'fill', 'vacation', 'empty'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('aquariums').staff(action, {
          serial: whole(body, 'serial', 1, 0x7fffffff, 'Serial'),
          ...(action === 'vacation' && body['days'] !== undefined
            ? { days: whole(body, 'days', 0, 7, 'Days') }
            : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/jolly-roger': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'Jolly Roger is from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['place', 'remove', 'battle', 'end', 'fragment', 'record'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('jolly-roger').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(body['map'] !== undefined ? { map: whole(body, 'map', 0, 1, 'Map') } : {}),
          ...(typeof body['shrine'] === 'string' && body['shrine'] !== ''
            ? { shrine: text(body, 'shrine') }
            : {}),
          ...(action === 'record' && body['fragments'] !== undefined
            ? { fragments: whole(body, 'fragments', 0, 10_000, 'Fragments') }
            : {}),
          ...(action === 'record' && body['armies'] !== undefined
            ? { armies: whole(body, 'armies', 0, 10_000, 'Armies') }
            : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/rising-tide': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'Rising Tide is from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['place', 'remove', 'beacon', 'sink', 'doubloons', 'cargo', 'reward'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('rising-tide').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'beacon' && body['zone'] !== undefined
            ? { zone: text(body, 'zone') }
            : {}),
          ...(action === 'beacon' && body['map'] !== undefined
            ? {
                map: whole(body, 'map', 0, 5, 'Map'),
                x: whole(body, 'x', 0, 7168, 'X'),
                y: whole(body, 'y', 0, 4096, 'Y'),
              }
            : {}),
          ...(action === 'sink' ? { id: text(body, 'id') } : {}),
          ...(action === 'doubloons'
            ? { doubloons: whole(body, 'doubloons', 0, 300_000, 'Doubloons') }
            : {}),
          ...(action === 'cargo' && body['quality'] !== undefined
            ? { quality: text(body, 'quality') }
            : {}),
          ...(action === 'reward' ? { key: text(body, 'key') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    // From Endless Journey on (Publish 99): the Town Cryer's EM articles and greetings posted or changed, anything posted taken away, a guild barred from posting or let post again.
    '/api/world/town-cryer': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'The Town Cryer is from Endless Journey on.');
        const action = text(body, 'action');
        const actions = ['em', 'greeting', 'remove', 'bar', 'unbar'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const optional = (key: string): Record<string, string> =>
          typeof body[key] === 'string' ? { [key]: body[key] as string } : {};
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('town-cryer').staff(action, {
          by: 'the panel',
          ...(action === 'em' || action === 'greeting'
            ? {
                title: text(body, 'title'),
                ...optional('body1'),
                ...optional('body2'),
                ...optional('body3'),
                ...(body['days'] !== undefined
                  ? { days: whole(body, 'days', 0, 365, 'Days') }
                  : {}),
                ...(action === 'greeting' ? { ...optional('link'), ...optional('linkText') } : {}),
              }
            : {}),
          ...(body['id'] !== undefined ? { id: whole(body, 'id', 1, 2 ** 31, 'The id') } : {}),
          ...(action === 'remove' ? { section: text(body, 'section') } : {}),
          ...(action === 'bar' || action === 'unbar' ? { guild: text(body, 'guild') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    // From Endless Journey on (Publish 99): Britain Commons' people placed or taken away, and the Town Cryer quests' givers and things.
    '/api/world/britain-commons': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'Britain Commons is from Endless Journey on.');
        const action = text(body, 'action');
        if (action !== 'place' && action !== 'remove')
          throw new HttpError(400, 'Say the action: place or remove.');
        const said = service<{ staff(action: string): string | { error: string } }>(
          'britain-commons',
        ).staff(action);
        if (typeof said !== 'string') throw new HttpError(409, said.error);
        return said;
      },
    },
    '/api/world/town-cryer-quests': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, "The Town Cryer's quests are from Endless Journey on.");
        const action = text(body, 'action');
        if (action !== 'place' && action !== 'remove')
          throw new HttpError(400, 'Say the action: place or remove.');
        const quests = service<{ place(): number; remove(): number }>('town-cryer-quests');
        return action === 'place'
          ? `Placed ${quests.place()} of the Town Cryer quests' people and things.`
          : `Took away ${quests.remove()} of the Town Cryer quests' people and things.`;
      },
    },
    // From Endless Journey on: the account vaults laid out or taken away, a vault given to an account, its rent account or due date set, put past due, auctioned or freed, or an account's vault tokens set.
    '/api/world/account-vaults': {
      run: (body) => {
        if (!atLeast(world.era, 'ej'))
          throw new HttpError(409, 'Account vaults are from Endless Journey on.');
        const action = text(body, 'action');
        const actions = [
          'place',
          'remove',
          'assign',
          'balance',
          'due',
          'past-due',
          'auction',
          'release',
          'tokens',
        ];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(
            action: string,
            body: Record<string, unknown>,
          ): string | { error: string; code?: number };
        }>('account-vaults').staff(action, body);
        if (typeof said !== 'string')
          throw new HttpError(
            said.code ?? (said.error.startsWith('There is no') ? 404 : 409),
            said.error,
          );
        return said;
      },
    },
    '/api/world/sorcerers-dungeon': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(
            409,
            "The Treasures of the Sorcerer's Dungeon are from Time of Legends on.",
          );
        const action = text(body, 'action');
        const actions = ['place', 'remove', 'room', 'leader', 'points', 'artifact', 'reward'];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('sorcerers-dungeon').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'room' ? { index: whole(body, 'index', 0, 8, 'Room') } : {}),
          ...(action === 'points'
            ? { points: whole(body, 'points', 0, 1_000_000_000, 'Points') }
            : {}),
          ...(action === 'artifact' && body['budget'] !== undefined
            ? { budget: whole(body, 'budget', 1, 1450, 'Budget') }
            : {}),
          ...(action === 'reward' ? { key: text(body, 'key') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/holiday-gifts': {
      run: (body) => {
        const year = whole(body, 'year', 2014, 2019, 'Year');
        // Each year of its own era: 2014 High Seas', 2015 to 2017 Time of Legends', 2018 and 2019 Endless Journey's.
        const since = (
          { 2014: 'hs', 2015: 'tol', 2016: 'tol', 2017: 'tol', 2018: 'ej', 2019: 'ej' } as Record<
            number,
            EraKey
          >
        )[year];
        if (!since) throw new HttpError(400, 'The year is one of 2014 to 2019.');
        if (!atLeast(world.era, since))
          throw new HttpError(409, `The ${year} holiday gift is from ${eraOf(since).name} on.`);
        const { mobile } = character(body);
        if (!mobile) throw new HttpError(404, 'There is no player of that serial in the game.');
        const gifts = service<{ give(who: unknown, year: number): boolean }>('holiday-gifts');
        if (!gifts.give(ctx.scripts.being(mobile), year))
          throw new HttpError(409, 'It could not be given: their pack and bank are full.');
        return `Gave the ${year} holiday gift.`;
      },
    },
    '/api/world/anniversary-gifts': {
      run: (body) => {
        const year = whole(body, 'year', 9, 24, 'Year');
        // Each gift of its own era: the 9th and 10th Mondain's Legacy's, the 12th Stygian Abyss's, the 13th to 17th High Seas', the 18th to 20th Time of Legends', the 21st to 24th Endless Journey's.
        const since = (
          {
            9: 'ml',
            10: 'ml',
            12: 'sa',
            13: 'hs',
            14: 'hs',
            15: 'hs',
            16: 'hs',
            17: 'hs',
            18: 'tol',
            19: 'tol',
            20: 'tol',
            21: 'ej',
            22: 'ej',
            23: 'ej',
            24: 'ej',
          } as Record<number, EraKey>
        )[year];
        if (!since) throw new HttpError(400, 'The year is one of 9, 10, 12 to 24.');
        if (!atLeast(world.era, since))
          throw new HttpError(
            409,
            `The ${year}${year === 21 ? 'st' : year === 22 ? 'nd' : year === 23 ? 'rd' : 'th'} anniversary gift is from ${eraOf(since).name} on.`,
          );
        const { mobile } = character(body);
        if (!mobile) throw new HttpError(404, 'There is no player of that serial in the game.');
        const gifts = service<{ give(who: unknown, year: number): boolean }>('anniversary-gifts');
        if (!gifts.give(ctx.scripts.being(mobile), year))
          throw new HttpError(409, 'It could not be given: their pack and bank are full.');
        return `Gave the ${year}${year === 21 ? 'st' : year === 22 ? 'nd' : year === 23 ? 'rd' : 'th'} anniversary gift.`;
      },
    },
    '/api/world/kotl-city': {
      run: (body) => {
        if (!atLeast(world.era, 'tol'))
          throw new HttpError(409, 'Kotl City is from Time of Legends on.');
        const action = text(body, 'action');
        const actions = [
          'place',
          'remove',
          'reset',
          'simulate',
          'end',
          'points',
          'artifact',
          'reward',
        ];
        if (!actions.includes(action))
          throw new HttpError(400, `Say the action: ${actions.join(', ')}.`);
        const said = service<{
          staff(action: string, body: Record<string, unknown>): string | { error: string };
        }>('kotl-city').staff(action, {
          ...(typeof body['serial'] === 'number' ? { serial: body['serial'] } : {}),
          ...(action === 'points'
            ? { points: whole(body, 'points', 0, 1_000_000_000, 'Points') }
            : {}),
          ...(action === 'artifact' && body['budget'] !== undefined
            ? { budget: whole(body, 'budget', 1, 1450, 'Budget') }
            : {}),
          ...(action === 'reward' ? { key: text(body, 'key') } : {}),
        });
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/character-statues': {
      run: (body) => {
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "Veterans' character statues are from Mondain's Legacy on.");
        const said = service<{ takeDownStatue(id: number): string | { error: string } }>(
          'veteran-reward-items',
        ).takeDownStatue(whole(body, 'id', 1, 1_000_000_000, 'Statue'));
        if (typeof said !== 'string')
          throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
        return said;
      },
    },
    '/api/world/honesty': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "Honesty's lost items are from High Seas on.");
        const honesty = service<{
          placeBoxes(): number;
          removeBoxes(): number;
          generate(): number;
          clear(): number;
        }>('honesty');
        switch (text(body, 'action')) {
          case 'place-boxes': {
            const made = honesty.placeBoxes();
            return made > 0
              ? raised(`Placed ${made} lost and found boxes.`, made)
              : raised(
                  'The lost and found boxes stand already, or Felucca and Trammel are not open.',
                  0,
                  true,
                );
          }
          case 'remove-boxes':
            return `Took away ${honesty.removeBoxes()} lost and found boxes.`;
          case 'generate':
            return `Laid ${honesty.generate()} lost items about the land.`;
          case 'clear':
            return `Took away ${honesty.clear()} lost items.`;
          default:
            throw new HttpError(
              400,
              'Say the action: place-boxes, remove-boxes, generate or clear.',
            );
        }
      },
    },
    '/api/world/the-ritual': {
      run: (body) => {
        if (!atLeast(world.era, 'hs')) throw new HttpError(409, 'The Ritual is from High Seas on.');
        const ritual = service<{
          place(): number;
          remove(): number;
          placeOakwhisper(at: { map: number; x: number; y: number; z: number }): boolean;
        }>('the-ritual');
        switch (text(body, 'action')) {
          case 'place': {
            const made = ritual.place();
            return made > 0
              ? raised(`Placed ${made} of the Ritual's things.`, made)
              : raised("The Ritual's things stand already, or Ter Mur is not open.", 0, true);
          }
          case 'remove':
            return `Took away ${ritual.remove()} of the Ritual's things.`;
          case 'oakwhisper': {
            const at = {
              map: mapAsked(body['map'] ?? 5),
              x: whole(body, 'x', 0, 7167, 'X'),
              y: whole(body, 'y', 0, 4095, 'Y'),
              z: body['z'] === undefined ? 0 : whole(body, 'z', -128, 127, 'Z'),
            };
            if (!ritual.placeOakwhisper(at))
              throw new HttpError(409, 'Queen Oakwhisper could not be placed there.');
            return `Queen Oakwhisper stands at ${at.x}, ${at.y}.`;
          }
          default:
            throw new HttpError(400, 'Say the action: place, remove or oakwhisper.');
        }
      },
    },
    '/api/world/bulk-orders': {
      run: (body) => {
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(
            409,
            'Bulk orders kept by the vendors and bribery are from High Seas on (Publish 74).',
          );
        const orders = service<{
          setCache(who: unknown, trade: string, count: number): void;
          clearScrutiny(vendor: number): boolean;
          trades?(): readonly string[];
          setStanding?(
            who: unknown,
            change: { trade?: string; banked?: number; owed?: number; mode?: string },
          ): string | undefined;
        }>('bulk-orders');
        const action = text(body, 'action');
        // From Time of Legends the six trades more (Publish 95).
        const trades = orders.trades?.() ?? ['Blacksmith', 'Tailoring'];
        if (action === 'cache') {
          const { record, mobile } = character(body);
          if (!mobile || !world.handleOf)
            throw new HttpError(409, `${record.name} is not in the game.`);
          const trade = text(body, 'trade');
          if (!trades.includes(trade))
            throw new HttpError(400, `The trade is one of ${trades.join(', ')}.`);
          const count = whole(body, 'count', 0, 3, 'Orders kept');
          orders.setCache(world.handleOf(mobile), trade, count);
          return `${record.name} has ${count} ${trade === 'Blacksmith' ? 'smithing' : trade === 'Tailoring' ? 'tailoring' : trade.toLowerCase()} order${count === 1 ? '' : 's'} kept.`;
        }
        // From Time of Legends: a player's banked points of a trade, the reward owed them, or how they bank.
        if (action === 'points') {
          if (!atLeast(world.era, 'tol'))
            throw new HttpError(
              409,
              'Banked bulk order points are from Time of Legends on (Publish 95).',
            );
          const { record, mobile } = character(body);
          if (!mobile || !world.handleOf)
            throw new HttpError(409, `${record.name} is not in the game.`);
          const trade = typeof body['trade'] === 'string' ? body['trade'] : undefined;
          const mode = typeof body['mode'] === 'string' ? body['mode'] : undefined;
          const banked = typeof body['banked'] === 'number' ? body['banked'] : undefined;
          const owed = typeof body['owed'] === 'number' ? body['owed'] : undefined;
          if (trade !== undefined && !trades.includes(trade))
            throw new HttpError(400, `The trade is one of ${trades.join(', ')}.`);
          if (mode === undefined && banked === undefined && owed === undefined)
            throw new HttpError(
              400,
              'Say the mode, or the banked points or reward owed of a trade.',
            );
          const problem = orders.setStanding?.(world.handleOf(mobile), {
            ...(trade ? { trade } : {}),
            ...(mode ? { mode } : {}),
            ...(banked !== undefined ? { banked } : {}),
            ...(owed !== undefined ? { owed } : {}),
          });
          if (problem) throw new HttpError(400, problem);
          return `${record.name}'s bulk order points are set.`;
        }
        if (action === 'clear-scrutiny') {
          const vendor = typeof body['vendor'] === 'number' ? body['vendor'] : -1;
          if (!orders.clearScrutiny(vendor))
            throw new HttpError(404, 'That vendor has taken no bribes.');
          return "The vendor is no longer under the Guild's scrutiny.";
        }
        throw new HttpError(400, 'Say the action: cache, clear-scrutiny or points.');
      },
    },
    '/api/world/collections': {
      run: (body) => {
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The Community Collections are from Mondain's Legacy on.");
        const collections = service<{
          setPoints(key: string, map: number, points: number): string | { error: string };
        }>('collections');
        const said = collections.setPoints(
          text(body, 'collection'),
          typeof body['map'] === 'number' ? body['map'] : -1,
          typeof body['points'] === 'number' ? body['points'] : Number.NaN,
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    '/api/world/collections/place': {
      run: (body) => {
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The Community Collections are from Mondain's Legacy on.");
        const collections = service<{ place(): number; unplace(): number }>('collections');
        if (body['remove'] === true) return `Took away ${collections.unplace()} of Sam's spawners.`;
        const made = collections.place();
        return made > 0
          ? raised(`Placed ${made} spawners for Sam, of the library's Britannia's Waters.`, made)
          : raised('Sam stands already, or the library is on no map the world has open.', 0, true);
      },
    },
    '/api/characters/collection-points': {
      run: (body) => {
        const { record } = character(body);
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "The Community Collections are from Mondain's Legacy on.");
        const said = service<{
          staffPoints(
            serial: number,
            name: string,
            saved: MlSaved,
            save: MlSave,
            change: object,
          ): string | { error: string };
        }>('collections').staffPoints(
          record.serial,
          record.name,
          record.props ?? {},
          mlSave(record),
          {
            collection: text(body, 'collection'),
            points: typeof body['points'] === 'number' ? body['points'] : Number.NaN,
          },
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    '/api/characters/collection-title': {
      run: (body) => {
        const { record } = character(body);
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(
            409,
            "The Community Collections' titles are from Mondain's Legacy on.",
          );
        const said = service<{
          staffTitle(
            serial: number,
            name: string,
            saved: MlSaved,
            save: MlSave,
            change: object,
          ): string | { error: string };
        }>('collections').staffTitle(
          record.serial,
          record.name,
          record.props ?? {},
          mlSave(record),
          {
            title:
              typeof body['title'] === 'number'
                ? body['title']
                : body['title'] === null
                  ? null
                  : undefined,
            remove: body['remove'] === true,
            show: body['show'] === true,
          },
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    '/api/characters/talisman': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'ml'))
          throw new HttpError(409, "Talismans are from Mondain's Legacy on.");
        if (!mobile || !world.handleOf)
          throw new HttpError(409, `${record.name} must be in the game to be given one.`);
        const made = service<{ random(into: unknown): unknown }>('talismans').random(
          world.handleOf(mobile),
        );
        if (!made) throw new HttpError(409, 'The talisman could not be made.');
        return `${record.name} has been given a random talisman.`;
      },
    },
    '/api/items/talisman': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        if (body['recharge'] !== true)
          throw new HttpError(400, 'Say what to do: "recharge": true.');
        const recharged = service<{ recharge(thing: unknown): boolean }>('talismans').recharge(
          ctx.scripts.thing(item),
        );
        if (!recharged) throw new HttpError(400, 'That is not a talisman.');
        return 'The talisman is fully charged, with all its charges.';
      },
    },

    // ---- the chat window ----
    '/api/chat/create': {
      run: (body) => {
        const problem = service<ChatService>('chat').create(
          text(body, 'name'),
          body['always'] !== false,
        );
        if (problem) throw new HttpError(400, problem);
        return `The channel ${text(body, 'name')} is open.`;
      },
    },
    '/api/chat/remove': {
      run: (body) => {
        const problem = service<ChatService>('chat').remove(text(body, 'name'));
        if (problem) throw new HttpError(400, problem);
        return `The channel ${text(body, 'name')} is gone.`;
      },
    },
    '/api/chat/kick': {
      run: (body) => {
        const { record } = character(body);
        if (!service<ChatService>('chat').kick(record.serial))
          throw new HttpError(400, `${record.name} is not in the chat.`);
        return `${record.name} is out of the chat.`;
      },
    },

    // ---- a paperdoll's profile, and naming creatures ----
    '/api/characters/profile': {
      run: (body) => {
        const { record } = character(body);
        const props = { ...record.props };
        if (body['text'] !== undefined) {
          if (typeof body['text'] !== 'string') throw new HttpError(400, '"text" must be words.');
          const words = body['text']
            .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
            .slice(0, 511);
          if (words) props['profile'] = words;
          else delete props['profile'];
        }
        if (body['locked'] !== undefined) {
          if (body['locked'] === true) props['profileLocked'] = true;
          else delete props['profileLocked'];
        }
        record.props = props;
        world.changes.character(record.serial);
        return `${record.name}'s profile ${props['profileLocked'] ? 'is locked' : 'may be written by its owner'}${props['profile'] ? '' : ', and is empty'}.`;
      },
    },
    '/api/creatures/rename': {
      run: (body) => {
        const creature = creatureNamed(body['creature']);
        const name = text(body, 'name')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .slice(0, 30);
        if (!name) throw new HttpError(400, 'Type a name.');
        const was = creature.name;
        ctx.scripts.being(creature).setName(name);
        // A pet keeps its new name across a restart: the pets script saves its pets with their names.
        world.events.emit('pet.renamed', {
          pet: { serial: creature.serial, name },
          from: was,
          by: null,
          staff: true,
        });
        return `${was} is now called ${name}.`;
      },
    },

    '/api/players/message': {
      run: (body) => {
        const conn = connectionOf(typeof body['serial'] === 'number' ? body['serial'] : -1);
        const message = text(body, 'text')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .slice(0, 200);
        if (!conn?.mobile) throw new HttpError(404, 'That player is not online.');
        if (!message) throw new HttpError(400, 'Type a message to send.');
        conn.send(systemMessage(message, 0x35));
        return `Sent to ${conn.mobile.name}.`;
      },
    },

    '/api/characters/move': {
      run: (body) => {
        const { record, mobile } = character(body);
        const to = spot(body, true);
        if (mobile) teleport(world, mobile, to);
        else {
          Object.assign(record, { map: to.map, x: to.x, y: to.y, z: to.z });
          world.changes.character(record.serial);
        }
        return `${record.name} was moved to ${to.x}, ${to.y}.`;
      },
    },

    '/api/characters/pardon': {
      run: (body) => {
        const { record } = character(body);
        ctx.world.law.pardon(record.serial);
        return `${record.name} is pardoned: no murder counts, and not a criminal.`;
      },
    },

    '/api/characters/resurrect': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (mobile ? !combat.resurrect(mobile) : record.dead !== true)
          throw new HttpError(400, `${record.name} is not dead.`);
        if (!mobile) {
          record.dead = false;
          delete record.hits;
          world.changes.character(record.serial);
        }
        return `${record.name} was resurrected.`;
      },
    },

    '/api/characters/heal': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (mobile?.dead ?? record.dead === true)
          throw new HttpError(400, `${record.name} is dead; resurrect them first.`);
        if (mobile) {
          combat.setHits(mobile, mobile.hitsMax);
          mobile.stam = mobile.stamMax;
          mobile.mana = mobile.manaMax;
          mobile.client?.send(stamUpdate(mobile));
          mobile.client?.send(manaUpdate(mobile));
          world.changes.character(record.serial);
        } else {
          delete record.hits;
          delete record.stam;
          delete record.mana;
          world.changes.character(record.serial);
        }
        return `${record.name} is at full health, stamina and mana.`;
      },
    },

    '/api/characters/cure': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!mobile)
          throw new HttpError(
            400,
            `${record.name} is not in the game, and nothing ails those who are not.`,
          );
        const poisoned = ctx.afflictions.cure(mobile, 'staff');
        const held = mobile.paralyzed;
        if (held) ctx.afflictions.free(mobile);
        const cursed = ctx.afflictions.liftCurses(mobile);
        const lifted = [poisoned && 'poison', held && 'paralysis', cursed && 'curses'].filter(
          Boolean,
        );
        if (lifted.length === 0)
          throw new HttpError(400, `${record.name} is not poisoned, held or cursed.`);
        return `${record.name} is free of ${lifted.join(', ')}.`;
      },
    },

    '/api/characters/freeze': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (!mobile)
          throw new HttpError(
            400,
            `${record.name} is not in the game, and being frozen is not kept for those who are not.`,
          );
        const on = body['frozen'] !== false;
        ctx.scripts.being(mobile).setFrozen(on, 'staff');
        const reason = cleanReason(body['reason']);
        world.events.emit(on ? 'staff.frozen' : 'staff.unfrozen', {
          serial: record.serial,
          name: record.name,
          by: admin,
          ...(reason ? { reason } : {}),
        });
        return on ? `${record.name} is frozen where they stand.` : `${record.name} may move again.`;
      },
    },

    '/api/characters/land': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!mobile) throw new HttpError(400, `${record.name} is not in the game.`);
        if (!mobile.flying) throw new HttpError(400, `${record.name} is not flying.`);
        const flying = world.services.get('flying') as
          { land?(who: unknown, why?: string): boolean } | undefined;
        if (!flying?.land?.(ctx.scripts.being(mobile), 'staff'))
          throw new HttpError(
            400,
            `${record.name} is over somewhere nobody could stand, and cannot come down there.`,
          );
        return `${record.name} has come down.`;
      },
    },

    '/api/characters/virtues': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const VIRTUES = [
          'humility',
          'sacrifice',
          'compassion',
          'spirituality',
          'valor',
          'honor',
          'justice',
          'honesty',
        ];
        const virtue = body['virtue'];
        if (typeof virtue !== 'string' || !VIRTUES.includes(virtue))
          throw new HttpError(400, `"virtue" must be one of ${VIRTUES.join(', ')}.`);
        const points = body['points'];
        if (typeof points !== 'number' || !Number.isInteger(points) || points < 0 || points > 22000)
          throw new HttpError(400, '"points" must be a whole number from 0 to 22000.');
        const virtues = service<{
          setPoints(who: unknown, virtue: string, points: number): void;
          points(who: unknown, virtue: string): number;
        }>('virtues');
        if (mobile) virtues.setPoints(ctx.scripts.being(mobile), virtue, points);
        else {
          const kept = (record.props?.['virtues'] as Record<string, number> | undefined) ?? {};
          const was = kept[virtue] ?? 0;
          const most = virtue === 'honor' ? 20000 : virtue === 'sacrifice' ? 22000 : 21000;
          mlSave(record)({
            ...record.props,
            virtues: { ...kept, [virtue]: Math.min(most, points) },
          });
          world.events.emit('virtues.changed', {
            serial: record.serial,
            name: record.name,
            virtue,
            points: Math.min(most, points),
            was,
            why: 'staff',
            by: admin,
          });
        }
        const now = mobile
          ? virtues.points(ctx.scripts.being(mobile), virtue)
          : ((record.props?.['virtues'] as Record<string, number> | undefined)?.[virtue] ?? 0);
        return `${record.name} has ${now} points of ${virtue[0]!.toUpperCase()}${virtue.slice(1)}.`;
      },
    },

    '/api/characters/loyalty': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'sa'))
          throw new HttpError(409, "The Gargoyle Queen's loyalty is from Stygian Abyss on.");
        const points = body['points'];
        if (
          typeof points !== 'number' ||
          !Number.isFinite(points) ||
          points < -15000 ||
          points > 15000
        )
          throw new HttpError(400, '"points" must be a number from -15000 to 15000.');
        const loyalty = service<{
          setPoints(who: unknown, points: number, why?: string): number;
          of(
            saved: Readonly<Record<string, unknown>>,
            race?: string,
          ): { points: number; rank: string };
        }>('queens-loyalty');
        if (mobile) loyalty.setPoints(ctx.scripts.being(mobile), points, 'staff');
        else {
          const was = loyalty.of(record.props ?? {}, record.race ?? raceOfBody(record.body)).points;
          mlSave(record)({ ...record.props, queensLoyalty: Math.round(points * 10) / 10 });
          const now = loyalty.of(record.props ?? {}, record.race ?? raceOfBody(record.body));
          world.events.emit('queens-loyalty.changed', {
            serial: record.serial,
            name: record.name,
            points: now.points,
            was,
            rank: now.rank,
            why: 'staff',
            by: admin,
          });
        }
        const now = loyalty.of(record.props ?? {}, record.race ?? raceOfBody(record.body));
        return `${record.name} has ${now.points} points of loyalty to the Gargoyle Queen: ${now.rank}.`;
      },
    },

    '/api/characters/dungeon-points': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, "The revamped dungeons' points are from High Seas on.");
        const dungeon = text(body, 'dungeon');
        const key =
          dungeon === 'shame'
            ? 'shamePoints'
            : dungeon === 'void-pool'
              ? 'voidPoolPoints'
              : undefined;
        if (!key) throw new HttpError(400, '"dungeon" must be shame or void-pool.');
        const points = body['points'];
        if (
          typeof points !== 'number' ||
          !Number.isInteger(points) ||
          points < 0 ||
          points > 1_000_000
        )
          throw new HttpError(400, '"points" must be a whole number from 0 to 1000000.');
        const was = Number(record.props?.[key] ?? 0) || 0;
        if (mobile) {
          const keeper = service<{ addPoints(who: unknown, amount: number): number }>(dungeon);
          keeper.addPoints(ctx.scripts.being(mobile), points - was);
        } else mlSave(record)({ ...record.props, [key]: points });
        world.events.emit(`${dungeon}.points`, {
          serial: record.serial,
          name: record.name,
          points,
          was,
          why: 'staff',
          by: admin,
        });
        return `${record.name} has ${points} ${dungeon === 'shame' ? 'Shame' : 'Void Pool'} points.`;
      },
    },

    '/api/characters/city-loyalty': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'City Loyalty is from High Seas on.');
        const cities = service<{
          setStanding(who: unknown, city: string, to: Record<string, number>): void;
          withStanding(
            saved: Readonly<Record<string, unknown>>,
            city: string,
            to: Record<string, number>,
          ): unknown;
          declare(who: unknown, city: string, staff?: boolean): void;
          renounce(who: unknown, staff?: boolean): void;
          of(saved: Readonly<Record<string, unknown>>): {
            citizen: string | null;
            cities: { city: string; name: string; rating: string }[];
          };
        }>('city-loyalty');
        if (body['cancelOrder'] === true) {
          if (!mobile) throw new HttpError(409, `${record.name} is not in the game.`);
          const trades = service<{ cancelOrder(who: unknown): boolean }>('city-trades');
          if (!trades.cancelOrder(ctx.scripts.being(mobile)))
            throw new HttpError(409, `${record.name} carries no trade order.`);
          return `${record.name}'s trade order is given up, its goods back in their pack.`;
        }
        if (body['citizen'] !== undefined) {
          const to = body['citizen'];
          if (to !== null && (typeof to !== 'string' || !LOYALTY_CITIES.includes(to.toLowerCase())))
            throw new HttpError(
              400,
              `"citizen" must be one of ${LOYALTY_CITIES.join(', ')}, or null.`,
            );
          if (!mobile)
            throw new HttpError(
              409,
              `${record.name} is not in the game: their citizenship is changed in it.`,
            );
          const being = ctx.scripts.being(mobile);
          cities.renounce(being, true);
          if (to !== null) cities.declare(being, to.toLowerCase(), true);
          return `${record.name} is ${to ? `a citizen of ${to}` : 'no citizen'}.`;
        }
        const city = typeof body['city'] === 'string' ? body['city'].toLowerCase() : undefined;
        if (!city || !LOYALTY_CITIES.includes(city))
          throw new HttpError(400, `"city" must be one of ${LOYALTY_CITIES.join(', ')}.`);
        const to: Record<string, number> = {};
        for (const key of ['love', 'hate', 'neutrality'] as const) {
          const value = body[key];
          if (value === undefined) continue;
          if (
            typeof value !== 'number' ||
            !Number.isFinite(value) ||
            value < 0 ||
            value > 10_000_000
          )
            throw new HttpError(400, `"${key}" must be a number from 0 to 10,000,000.`);
          to[key] = value;
        }
        if (Object.keys(to).length === 0)
          throw new HttpError(
            400,
            'Give "love", "hate" or "neutrality" (or "citizen", or "cancelOrder").',
          );
        if (mobile) cities.setStanding(ctx.scripts.being(mobile), city, to);
        else {
          mlSave(record)({
            ...record.props,
            cityLoyalty: cities.withStanding(record.props ?? {}, city, to),
          });
          world.events.emit('city-loyalty.rating', {
            serial: record.serial,
            name: record.name,
            city,
            rating: cities.of(record.props ?? {}).cities.find((one) => one.city === city)?.rating,
            why: 'staff',
            by: admin,
          });
        }
        const now = cities.of(record.props ?? {}).cities.find((one) => one.city === city)!;
        return `${record.name} is ${now.rating} in ${now.name}.`;
      },
    },

    // From High Seas: someone's Vice vs Virtue silver, or their place in it.
    '/api/characters/vvv': {
      run: (body) => {
        const { record, mobile } = character(body);
        const vvv = world.services.get('vvv') as
          | {
              setSilver(serial: number, silver: number): number | undefined;
              join(who: unknown): string | undefined;
              resign(serial: number): boolean;
              remove(serial: number, why: 'staff'): boolean;
            }
          | undefined;
        if (!vvv) throw new HttpError(409, 'Vice vs Virtue comes with High Seas.');
        const action = body['action'];
        if (action === 'join') {
          if (!mobile) throw new HttpError(409, `${record.name} must be in the game to join.`);
          const problem = vvv.join(ctx.scripts.being(mobile));
          if (problem) throw new HttpError(409, problem);
          return `${record.name} has joined Vice vs Virtue.`;
        }
        if (action === 'resign') {
          if (!vvv.resign(record.serial))
            throw new HttpError(409, `${record.name} is not a member, or is quitting already.`);
          return `${record.name} has begun the three days of quitting Vice vs Virtue.`;
        }
        if (action === 'kick') {
          if (!vvv.remove(record.serial, 'staff'))
            throw new HttpError(409, `${record.name} is not an active member.`);
          return `${record.name} has been removed from Vice vs Virtue.`;
        }
        const silver = body['silver'];
        if (typeof silver !== 'number' || !Number.isFinite(silver) || silver < 0)
          throw new HttpError(
            400,
            '"silver" must be a number, 0 or more; or "action" must be "join", "resign" or "kick".',
          );
        const now = vvv.setSilver(record.serial, silver);
        if (now === undefined)
          throw new HttpError(409, `${record.name} has never been in Vice vs Virtue.`);
        return `${record.name} now has ${now} silver.`;
      },
    },

    '/api/characters/cleanup': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const cleanup = world.services.get('cleanup-britannia') as
          | {
              setPoints(who: unknown, points: number, why?: string): number;
              of(saved: Readonly<Record<string, unknown>>): number;
            }
          | undefined;
        if (!cleanup) throw new HttpError(409, 'Clean Up Britannia comes with High Seas.');
        const points = body['points'];
        if (typeof points !== 'number' || !Number.isFinite(points) || points < 0)
          throw new HttpError(400, '"points" must be a number, 0 or more.');
        if (mobile) cleanup.setPoints(ctx.scripts.being(mobile), points, 'staff');
        else {
          const was = cleanup.of(record.props ?? {});
          const now = Math.round(points * 100) / 100;
          mlSave(record)({ ...record.props, cleanupPoints: now });
          world.events.emit('cleanup.points', {
            serial: record.serial,
            name: record.name,
            points: now,
            was,
            why: 'staff',
            by: admin,
          });
        }
        return `${record.name} has ${cleanup.of(record.props ?? {})} Clean Up Britannia points.`;
      },
    },

    '/api/characters/sacred-quest': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        if (!atLeast(world.era, 'sa'))
          throw new HttpError(409, 'The Sacred Quest is from Stygian Abyss on.');
        if (typeof body['done'] !== 'boolean')
          throw new HttpError(400, 'Say whether they have done it: "done", true or false.');
        const done = body['done'];
        const sacred = service<{ setEntry(who: unknown, done: boolean, why?: string): void }>(
          'sacred-quest',
        );
        if (mobile) sacred.setEntry(ctx.scripts.being(mobile), done, 'staff');
        else {
          const props: Record<string, unknown> = { ...record.props };
          if (done) props['abyssEntry'] = true;
          else delete props['abyssEntry'];
          mlSave(record)(props);
          if (done)
            world.events.emit('sacred-quest.completed', {
              serial: record.serial,
              name: record.name,
              why: 'staff',
              by: admin,
            });
        }
        return done
          ? `${record.name} has done the Sacred Quest, and may pass the guardians into the Abyss.`
          : `${record.name} has not done the Sacred Quest.`;
      },
    },

    '/api/characters/squelch': {
      run: (body, admin) => {
        const { record } = character(body);
        const on = body['squelched'] !== false;
        record.props = { ...record.props };
        if (on) record.props['squelched'] = true;
        else delete record.props['squelched'];
        world.changes.character(record.serial);
        const reason = cleanReason(body['reason']);
        world.events.emit(on ? 'staff.squelched' : 'staff.unsquelched', {
          serial: record.serial,
          name: record.name,
          by: admin,
          ...(reason ? { reason } : {}),
        });
        return on
          ? `${record.name} is squelched: nobody hears them.`
          : `${record.name} may speak again.`;
      },
    },

    '/api/characters/blessed': {
      run: (body, admin) => {
        const { record, mobile } = character(body);
        const on = body['blessed'] !== false;
        // In the game, through the one setter, which shows their yellow name at once; out of it, on their record.
        // The setter tells listeners of it; out of the game it is told here, and only a change is told.
        if (mobile) ctx.scripts.being(mobile).setBlessed(on, admin);
        else if ((record.blessed === true) !== on) {
          if (on) record.blessed = true;
          else delete record.blessed;
          world.changes.character(record.serial);
          world.events.emit(on ? 'staff.blessed' : 'staff.unblessed', {
            serial: record.serial,
            name: record.name,
            by: admin,
          });
        }
        return on
          ? `${record.name} is blessed: nothing can harm them, and they can harm nothing.`
          : `${record.name} is no longer blessed.`;
      },
    },

    '/api/characters/kill': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!mobile) throw new HttpError(400, `${record.name} is not in the game.`);
        if (mobile.dead) throw new HttpError(400, `${record.name} is already dead.`);
        ctx.scripts.being(mobile).slay();
        return `${record.name} has been killed.`;
      },
    },

    '/api/characters/hide': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!mobile) throw new HttpError(400, `${record.name} is not in the game.`);
        if (mobile.dead)
          throw new HttpError(400, `${record.name} is dead, and the dead do not hide.`);
        if (mobile.hidden) throw new HttpError(400, `${record.name} is already hidden.`);
        hide(world, mobile);
        return `${record.name} is hidden.`;
      },
    },

    '/api/characters/undisguise': {
      run: (body) => {
        const { record, mobile } = character(body);
        const disguises = service<{
          kind(who: unknown): string | undefined;
          end(who: unknown): void;
        }>('disguises');
        const who = mobile && ctx.scripts.being(mobile);
        if (!who || !disguises.kind(who))
          throw new HttpError(400, `${record.name} is not disguised.`);
        disguises.end(who);
        return `${record.name} is seen as they are.`;
      },
    },

    '/api/pets/give': {
      run: (body) => {
        const { record } = character(body);
        const creature = creatureNamed(body['creature']);
        if (creature.npc?.definition.invulnerable)
          throw new HttpError(400, `${creature.name} is nobody's to own.`);
        if (creature.npc?.summoned)
          throw new HttpError(400, `${creature.name} was summoned, and serves only its summoner.`);
        if (creature.npc?.master === record.serial)
          throw new HttpError(400, `${creature.name} is ${record.name}'s already.`);
        service<PetsService>('pets').adopt(ctx.scripts.being(creature), record.serial);
        return `${creature.name} is now ${record.name}'s.`;
      },
    },

    '/api/pets/release': {
      run: (body) => {
        const creature = creatureNamed(body['creature']);
        if (creature.npc?.master === undefined && !creature.npc?.summoned)
          throw new HttpError(400, `${creature.name} has no master.`);
        const [name, summoned] = [creature.name, creature.npc?.summoned === true];
        const pets = service<PetsService>('pets');
        if (summoned) pets.dismiss(ctx.scripts.being(creature));
        else pets.release(ctx.scripts.being(creature), 'released');
        // One that has a master the pets script knows nothing of is freed all the same.
        if (!summoned && creature.npc?.master !== undefined)
          ctx.scripts.being(creature).setMaster(undefined);
        return summoned ? `${name} is sent back where it came from.` : `${name} is its own again.`;
      },
    },

    // From Time of Legends: a pet's animal training made ready to train, given points, ended, or its Power Hour begun (the pet-training script).
    '/api/pets/training': {
      run: (body) => {
        const creature = creatureNamed(body['creature']);
        const training = world.services.get('pet-training') as
          | {
              on: boolean;
              setProgress(pet: unknown, progress: number): boolean;
              setPoints(pet: unknown, points: number): boolean;
              end(pet: unknown): boolean;
              powerHour(pet: unknown): boolean;
            }
          | undefined;
        if (!training?.on) throw new HttpError(409, 'Animal training is from Time of Legends on.');
        if (creature.npc?.master === undefined || creature.npc.summoned)
          throw new HttpError(400, `${creature.name} is no pet.`);
        const pet = ctx.scripts.being(creature);
        const action = String(body['action'] ?? '');
        const done =
          action === 'ready'
            ? training.setProgress(pet, 100)
            : action === 'points'
              ? training.setPoints(pet, Number(body['points']))
              : action === 'end'
                ? training.end(pet)
                : action === 'power-hour'
                  ? training.powerHour(pet)
                  : undefined;
        if (done === undefined)
          throw new HttpError(400, 'The action is ready, points, end or power-hour.');
        if (!done)
          throw new HttpError(
            409,
            `${creature.name}'s training cannot be ${action === 'points' ? 'given points' : action === 'end' ? 'ended' : 'readied'} now.`,
          );
        return action === 'ready'
          ? `${creature.name} is ready to train.`
          : action === 'points'
            ? `${creature.name} has ${Math.max(0, Math.trunc(Number(body['points'])))} training points.`
            : action === 'end'
              ? `${creature.name}'s training is ended.`
              : `${creature.name}'s Power Hour has begun.`;
      },
    },

    '/api/items/lock': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        const [locks, thing] = [service<LocksService>('locks'), ctx.scripts.thing(item)];
        if (!locks.isChest(thing))
          throw new HttpError(
            400,
            'Only a chest takes a lock: a box, a crate, a chest of wood or metal.',
          );
        if (body['locked'] === false) {
          locks.unlock(thing);
          return 'The chest is unlocked.';
        }
        // With a strength, a lock for keys and picks; without, one laid by magic, which any Unlock opens.
        const strength =
          body['strength'] === undefined
            ? undefined
            : whole(body, 'strength', 0, 100, 'The strength of the lock');
        locks.lock(thing, strength);
        return strength === undefined
          ? 'The chest is locked, as if by magic.'
          : `The chest is locked, at strength ${strength}.`;
      },
    },

    // A thing on the ground turned to its next way, or raised or lowered a step, as a house's interior decorator does (the interior-decorator script).
    '/api/items/decorate': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        const how = String(body['action'] ?? 'turn');
        if (how !== 'turn' && how !== 'up' && how !== 'down')
          throw new HttpError(400, 'The action is turn, up or down.');
        if (!atLeast(world.era, 'td'))
          throw new HttpError(409, 'The interior decorator is from Third Dawn on.');
        const done = service<{
          decorate(thing: unknown, how: string): { ok: boolean; text: string };
        }>('interior-decorator').decorate(ctx.scripts.thing(item), how);
        if (!done.ok) throw new HttpError(409, done.text);
        return done.text;
      },
    },

    '/api/items/trap': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        const [locks, thing] = [service<LocksService>('locks'), ctx.scripts.thing(item)];
        if (!locks.isChest(thing))
          throw new HttpError(
            400,
            'Only a chest takes a trap: a box, a crate, a chest of wood or metal.',
          );
        const harm = whole(body, 'harm', 0, 200, 'The harm it does');
        if (harm === 0) locks.disarm(thing);
        else locks.trap(thing, harm);
        return harm === 0
          ? 'The chest is safe to open.'
          : `The chest is trapped: ${harm} harm to whoever opens it.`;
      },
    },

    '/api/items/properties': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        const asked = (key: string): Record<string, number> => {
          const value = body[key];
          if (value === undefined) return {};
          if (!value || typeof value !== 'object' || Array.isArray(value))
            throw new HttpError(400, `"${key}" must be an object of names and amounts.`);
          return value as Record<string, number>;
        };
        const [properties, skills, resists] = [
          asked('properties'),
          asked('skills'),
          asked('resists'),
        ];
        const slayer = body['slayer'];
        if (slayer !== undefined && typeof slayer !== 'string')
          throw new HttpError(400, '"slayer" must be the name of a slayer, or "none".');
        const damage = body['damage'] === undefined ? undefined : asked('damage');
        if (
          Object.keys(properties).length +
            Object.keys(skills).length +
            Object.keys(resists).length ===
            0 &&
          slayer === undefined &&
          damage === undefined
        ) {
          throw new HttpError(
            400,
            'Say what to change: "properties", "skills", "resists", "slayer" or "damage".',
          );
        }
        const magic = service<PropertiesService>('item-properties');
        const thing = ctx.scripts.thing(item);
        const problem = magic.change(thing, properties, skills, resists, {
          ...(slayer !== undefined ? { slayer } : {}),
          ...(damage !== undefined ? { damage } : {}),
        });
        if (problem) throw new HttpError(400, problem);
        refreshOwner(item);
        const now = magic.describe(thing);
        return now ? `It has ${now}.` : 'It has no properties now.';
      },
    },

    '/api/items/imbued': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        if (!atLeast(world.era, 'sa'))
          throw new HttpError(409, 'Imbuing is from Stygian Abyss on.');
        const times = whole(body, 'times', 0, 1000, 'Times imbued');
        const imbuing = service<ImbuingService>('imbuing');
        const thing = ctx.scripts.thing(item);
        imbuing.setTimesImbued(thing, times);
        refreshOwner(item);
        world.events.emit('imbuing.reset', { serial: item.serial, itemId: item.itemId, times });
        return times > 0
          ? `It has been imbued ${times} ${times === 1 ? 'time' : 'times'} now.`
          : 'It is no longer marked as imbued: it may be unravelled, and teaches Imbuing again.';
      },
    },

    '/api/items/loot': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        if (!atLeast(world.era, 'hs'))
          throw new HttpError(409, 'The random item generator is from High Seas on.');
        const loot = service<LootService>('loot-revamp');
        const thing = ctx.scripts.thing(item);
        const action = body['action'];
        if (action === 'refine') {
          const refined = body['refined'];
          if (!refined || typeof refined !== 'object' || Array.isArray(refined))
            throw new HttpError(400, '"refined" must be an object of resistances and points.');
          const problem = service<RefinementService>('armour-refinement').set(
            thing,
            refined as Record<string, number>,
          );
          if (problem) throw new HttpError(400, problem);
          refreshOwner(item);
          world.events.emit('armour-refinement.set', {
            serial: item.serial,
            itemId: item.itemId,
            refined,
          });
          return Object.keys(refined).length > 0
            ? 'Its refinement is set.'
            : 'It is no longer refined.';
        }
        if (!loot.sortOf(thing))
          throw new HttpError(400, 'That is no weapon, armour, shield, hat or jewel.');
        if (action === 'clear') {
          loot.clear(thing);
          refreshOwner(item);
          return 'It has no magic now.';
        }
        if (action === 'drawback') {
          const drawback = body['drawback'];
          const known = ['brittle', 'prized', 'antique', 'massive', 'unwieldy', 'cursed', 'none'];
          if (typeof drawback !== 'string' || !known.includes(drawback))
            throw new HttpError(400, `"drawback" must be one of ${known.join(', ')}.`);
          loot.setDrawback(thing, drawback === 'none' ? undefined : drawback);
          refreshOwner(item);
          return drawback === 'none' ? 'It has no drawback now.' : `It is ${drawback} now.`;
        }
        if (action !== 'generate')
          throw new HttpError(400, 'Say "action": generate, clear, drawback or refine.');
        const budget = whole(body, 'budget', 1, 1450, 'Budget');
        const name = (key: string): number | undefined => {
          const value = body[key];
          if (value === undefined) return undefined;
          if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 12)
            throw new HttpError(
              400,
              `"${key}" must be a name's number, 1 to 12 (GET /v1/loot), or 0 for none.`,
            );
          return value;
        };
        loot.clear(thing);
        loot.generate(thing, {
          budget,
          exact: true,
          ...(name('prefix') !== undefined ? { prefix: name('prefix')! } : {}),
          ...(name('suffix') !== undefined ? { suffix: name('suffix')! } : {}),
          ...(body['drawback'] === false ? { noDrawback: true } : {}),
        });
        refreshOwner(item);
        const state = loot.state(thing);
        world.events.emit('loot-revamp.generated', {
          serial: item.serial,
          itemId: item.itemId,
          budget,
          ...(state ?? {}),
        });
        return `It is a ${String(state?.['powerName'] ?? 'thing')} now, of weight ${String(state?.['weight'] ?? 0)}.`;
      },
    },

    '/api/items/mend': {
      run: (body) => {
        const item = itemNamed(body['serial']);
        if (!world.weaponOf(item) && world.armourOf(item) === undefined)
          throw new HttpError(400, 'That is neither a weapon nor armour.');
        const most = item.data?.props?.['maxHits'];
        if (typeof most !== 'number' || item.data?.props?.['hits'] === most)
          throw new HttpError(400, 'It is in as good a state as it can be.');
        world.items.setData(item, { ...item.data, props: { ...item.data?.props, hits: most } });
        refreshOwner(item);
        return `Mended: its condition is ${most} of ${most}.`;
      },
    },

    '/api/characters/reveal': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!mobile?.hidden) throw new HttpError(400, `${record.name} is not hidden.`);
        unhide(world, mobile);
        return `${record.name} is in plain sight.`;
      },
    },

    '/api/characters/stats': {
      run: (body) => {
        const { record, mobile } = character(body);
        // Only what is named changes, so a form sends just what was typed in it, never a stale figure.
        const named = (key: 'str' | 'dex' | 'int', what: string): number =>
          body[key] === undefined ? record[key] : whole(body, key, 10, 125, what);
        if (body['str'] === undefined && body['dex'] === undefined && body['int'] === undefined)
          throw new HttpError(400, 'Say what to set: "str", "dex" or "int".');
        const str = named('str', 'Strength');
        const dex = named('dex', 'Dexterity');
        const int = named('int', 'Intelligence');
        Object.assign(record, { str, dex, int });
        world.changes.character(record.serial);
        // Online, what magic has added or taken stays on top of the new figures.
        if (mobile) ctx.afflictions.recompute(mobile);
        return `${record.name} now has strength ${str}, dexterity ${dex} and intelligence ${int}.`;
      },
    },

    '/api/characters/standing': {
      run: (body) => {
        const { record, mobile } = character(body);
        const named = (
          key: string,
          least: number,
          most: number,
          what: string,
        ): number | undefined =>
          body[key] === undefined ? undefined : whole(body, key, least, most, what);
        const fame = named('fame', 0, 32000, 'Fame');
        const karma = named('karma', -32000, 32000, 'Karma');
        const tithing = named('tithing', 0, 1_000_000, 'Tithing points');
        if (fame === undefined && karma === undefined && tithing === undefined)
          throw new HttpError(400, 'Say what to set: "fame", "karma" or "tithing".');
        if (tithing !== undefined && !atLeast(world.era, 'aos'))
          throw new HttpError(409, 'Tithing points are from Age of Shadows on.');
        const props = { ...(record.props ?? {}) };
        if (fame !== undefined) props['fame'] = fame;
        if (karma !== undefined) props['karma'] = karma;
        if (tithing !== undefined) props['tithing'] = tithing;
        record.props = props;
        if (mobile && mobile.record !== record) mobile.record.props = props;
        world.changes.character(record.serial);
        // The status bar shows tithing points, and the paperdoll the title.
        if (mobile?.client) sendStatus(world, mobile);
        const said = [
          fame !== undefined && `fame ${fame}`,
          karma !== undefined && `karma ${karma}`,
          tithing !== undefined && `${tithing} tithing points`,
        ].filter(Boolean);
        return `${record.name} now has ${said.join(', ')}.`;
      },
    },

    '/api/characters/skill': {
      run: (body) => {
        const { record, mobile } = character(body);
        const id = whole(body, 'skill', 0, SKILL_COUNT - 1, 'The skill');
        const points = body['points'];
        if (typeof points !== 'number' || !(points >= 0 && points <= 100))
          throw new HttpError(400, 'Skill points run from 0 to 100.');
        const tenths = Math.round(points * 10);
        // A character who is online holds its skills on the mobile; one who is not, on the saved record.
        if (mobile) {
          mobile.skills[id] = tenths;
          mobile.client?.send(skillUpdate(mobile, id));
        }
        record.skills = { ...record.skills, [id]: tenths };
        world.changes.character(record.serial);
        return `${record.name}'s ${SKILL_NAMES[id]} is now ${points}.`;
      },
    },

    '/api/characters/delete': {
      sensitive: true,
      run: (body) => {
        const { record } = character(body);
        connectionOf(record.serial)?.close();
        const owner = ownerOf(record.serial);
        // Deleted while still on its account, as the game's character list deletes one: its houses pass to another
        // character of the account (the housing script asks which).
        world.deleteCharacter(record.serial);
        if (owner) {
          owner.characters[owner.characters.indexOf(record.serial)] = null;
          accounts.forgetCharacter(record.serial);
          accounts.touch(owner);
        }
        return `${record.name} was deleted with everything they carried and wore. Their houses pass to another character of their account, or else are condemned where they have co-owners, or else pulled down; their ships are abandoned and sink in five minutes; their pets are let go, and those in the stables are gone.`;
      },
    },

    // ---- the world ----
    '/api/spawners/create': {
      run: (body) => {
        const given = specOf(body['spec']);
        // Every spawner placed has a file name and says where it came from, so that a file of it can be read back.
        const spec: SpawnerSpec = {
          ...given,
          uid: given.uid ?? newSpawnerUid(),
          source: given.source ?? 'staff',
        };
        const taken = spawnerByUid(spec.uid!);
        if (taken)
          throw new HttpError(409, `Spawner ${taken.id} already has the file name "${spec.uid}".`);
        let kind = text(body, 'kind').toLowerCase();
        if (kind) {
          if (!Object.hasOwn(world.content.creatures, kind))
            throw new HttpError(400, `There is no creature called "${kind}".`);
        } else {
          kind = summaryKind(spec) ?? '';
          if (!kind)
            throw new HttpError(
              400,
              'Say what it makes: a creature "kind", or a spec with entries or a group.',
            );
        }
        const spawner = world.addSpawner({
          kind,
          ...spawnerSpot(body, spec),
          count: whole(body, 'count', 1, SPAWNER_LIMITS.count, 'The number to keep alive'),
          range: whole(body, 'range', 0, SPAWNER_LIMITS.range, 'The range'),
          respawnSeconds:
            body['respawnSeconds'] === undefined
              ? respawnFor(spec)
              : whole(body, 'respawnSeconds', 1, 86_400, 'The respawn time'),
          spec,
        });
        const what = spec.group
          ? `of the spawn group "${spec.group}"`
          : spec.entries
            ? `from ${spec.entries.length} entries`
            : kind;
        // The id comes back with it, so whoever placed it by mistake can take that very one away again.
        return {
          message: `Spawner ${spawner.id} placed: ${spawner.count} ${what} at ${spawner.x}, ${spawner.y}.`,
          data: { id: spawner.id },
        };
      },
    },

    '/api/spawners/update': {
      run: (body) => {
        if (typeof body['id'] === 'string')
          throw new HttpError(
            400,
            'A treasure chest or crop point is kept by its own system: it can be removed, not changed.',
          );
        const id = typeof body['id'] === 'number' ? body['id'] : -1;
        const was = world.spawners.get(id);
        if (!was) throw new HttpError(404, 'There is no such spawner.');
        const given = (key: string): boolean => body[key] !== undefined && body[key] !== null;
        const change: Partial<typeof was> = {};
        if (given('kind')) {
          const kind = text(body, 'kind').toLowerCase();
          if (!Object.hasOwn(world.content.creatures, kind))
            throw new HttpError(400, `There is no creature called "${kind}".`);
          change.kind = kind;
        }
        if (given('count'))
          change.count = whole(body, 'count', 1, SPAWNER_LIMITS.count, 'The number to keep alive');
        if (given('range'))
          change.range = whole(body, 'range', 0, SPAWNER_LIMITS.range, 'The range');
        if (given('respawnSeconds'))
          change.respawnSeconds = whole(body, 'respawnSeconds', 1, 86_400, 'The respawn time');
        // A spec replaces the whole of its spec (null clears it); its file name and where it came from stay, unless others are said.
        if (Object.hasOwn(body, 'spec')) {
          if (body['spec'] === null) change.spec = undefined;
          else {
            const spec = specOf(body['spec']);
            const uid = spec.uid ?? was.spec?.uid;
            const source = spec.source ?? was.spec?.source;
            change.spec = {
              ...spec,
              ...(uid ? { uid } : {}),
              ...(source ? { source } : {}),
            };
            const taken = uid ? spawnerByUid(uid, id) : undefined;
            if (taken)
              throw new HttpError(409, `Spawner ${taken.id} already has the file name "${uid}".`);
            // Its kind sums up what its entries or group make, unless one is said.
            if (!given('kind')) change.kind = summaryKind(change.spec) ?? was.kind;
          }
        }
        // Moved only when a place is given; the map stays its own unless another is said.
        if (given('x') || given('y'))
          Object.assign(
            change,
            spawnerSpot(
              { map: was.map, x: was.x, y: was.y, ...body },
              (Object.hasOwn(change, 'spec') ? change.spec : was.spec) ?? {},
            ),
          );
        else if (given('z')) change.z = whole(body, 'z', -128, 127, 'Z');
        const now = world.changeSpawner(id, change)!;
        const moved = now.map !== was.map || now.x !== was.x || now.y !== was.y || now.z !== was.z;
        const remade =
          moved ||
          now.kind !== was.kind ||
          now.range !== was.range ||
          makingOf(now.spec) !== makingOf(was.spec);
        return {
          message: `Spawner ${id}: ${now.count} ${now.kind} at ${now.x}, ${now.y}, within ${now.range} tiles, respawning after ${now.respawnSeconds} s.${remade ? ' Its creatures are made again.' : ''}`,
          data: { ...now },
        };
      },
    },

    '/api/spawners/delete': {
      run: (body) => {
        // A treasure chest's or a crop's, which the world's spawns keep by their own systems, by its id.
        if (typeof body['id'] === 'string') {
          const id = body['id'];
          const taken = itemSpawnerServices.some(
            (name) =>
              (
                world.services.get(name) as { removeSpawn?(id: string): boolean } | undefined
              )?.removeSpawn?.(id) === true,
          );
          if (!taken) throw new HttpError(404, 'There is no such spawner.');
          return `Spawner ${id} and what it keeps were removed.`;
        }
        const id = typeof body['id'] === 'number' ? body['id'] : -1;
        if (!world.deleteSpawner(id)) throw new HttpError(404, 'There is no such spawner.');
        npcs.clearSpawner(id);
        return `Spawner ${id} and its creatures were removed.`;
      },
    },

    '/api/spawners/respawn': {
      run: (body, admin) => {
        const spawner = spawnerAsked(body);
        const keeper = spawnerKeeper();
        if (!keeper?.respawn)
          throw new HttpError(
            409,
            'No script on this server keeps spawners, so none can be made again.',
          );
        keeper.respawn(spawner.id);
        world.events.emit('spawner.respawned', { id: spawner.id, by: admin });
        return `Spawner ${spawner.id} was emptied, and fills again now.`;
      },
    },

    '/api/spawners/bulk': {
      run: (body, admin) => {
        const filter = bodyFilter(body);
        const action = text(body, 'action');
        const preview = body['preview'] === true;
        const value = body['value'];
        const factor = (): number => {
          if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 100)
            throw new HttpError(400, 'The factor ("value") must be a number above 0, at most 100.');
          return value;
        };
        const tagWord = (): string => {
          const word = typeof value === 'string' ? value.trim() : '';
          if (!word || word.length > 40)
            throw new HttpError(400, 'The tag ("value") must be a word of at most 40 letters.');
          return word;
        };
        const swap = (): { from: string; to: string } => {
          const v = (value ?? {}) as Body;
          const from = typeof v['from'] === 'string' ? v['from'].trim().toLowerCase() : '';
          const to = typeof v['to'] === 'string' ? v['to'].trim().toLowerCase() : '';
          if (!from || !to)
            throw new HttpError(400, 'Say what to swap: "value" as { "from": kind, "to": kind }.');
          if (!kindKnown(to, false))
            throw new HttpError(400, `There is no creature called "${to}".`);
          return { from, to };
        };
        /** A whole number "value" from least to most. */
        const wholeValue = (what: string, least: number, most: number): number => {
          if (
            typeof value !== 'number' ||
            !Number.isInteger(value) ||
            value < least ||
            value > most
          )
            throw new HttpError(
              400,
              `${what} ("value") must be a whole number from ${least} to ${most}.`,
            );
          return value;
        };
        if (action === 'delete' && Object.keys(filter).length === 0)
          throw new HttpError(400, 'Say which spawners to delete: a bulk delete needs a filter.');
        // What the action makes of one spawner: its record as it would be, or null to take it away; the same where it changes nothing.
        let change: (s: SpawnerRecord) => Omit<SpawnerRecord, 'id'> | null;
        const withSpec = (s: SpawnerRecord, spec: SpawnerSpec): Omit<SpawnerRecord, 'id'> => {
          const { id, ...rest } = s;
          void id;
          return { ...rest, spec };
        };
        switch (action) {
          case 'on':
            change = (s) => {
              if (!s.spec?.off) return s;
              const { off, ...spec } = s.spec;
              void off;
              return withSpec(s, spec);
            };
            break;
          case 'off':
            change = (s) => (s.spec?.off ? s : withSpec(s, { ...(s.spec ?? {}), off: true }));
            break;
          case 'respawn':
            change = (s) => s;
            break;
          case 'delete':
            change = () => null;
            break;
          case 'count': {
            const by = factor();
            const scaled = (n: number): number =>
              Math.min(SPAWNER_LIMITS.count, Math.max(1, Math.round(n * by)));
            change = (s) => {
              const { id, ...rest } = s;
              void id;
              // Each entry's most is scaled with it.
              const spec = s.spec?.entries
                ? {
                    ...s.spec,
                    entries: s.spec.entries.map((entry) =>
                      entry.max ? { ...entry, max: scaled(entry.max) } : entry,
                    ),
                  }
                : s.spec;
              return { ...rest, count: scaled(s.count), spec };
            };
            break;
          }
          case 'delay': {
            const by = factor();
            const scaled = (n: number, least: number, most: number): number =>
              Math.min(most, Math.max(least, Math.round(n * by)));
            change = (s) => {
              const spec: SpawnerSpec | undefined = s.spec ? { ...s.spec } : undefined;
              if (spec?.minDelay !== undefined)
                spec.minDelay = scaled(spec.minDelay, 0, SPAWNER_LIMITS.delaySeconds);
              if (spec?.maxDelay !== undefined)
                spec.maxDelay = scaled(spec.maxDelay, 0, SPAWNER_LIMITS.delaySeconds);
              const { id, ...rest } = s;
              void id;
              return { ...rest, spec, respawnSeconds: scaled(s.respawnSeconds, 1, 86_400) };
            };
            break;
          }
          case 'swap': {
            const { from, to } = swap();
            change = (s) => {
              const entries = s.spec?.entries?.map((entry) =>
                !entry.item && entry.kind === from ? { ...entry, kind: to } : entry,
              );
              const { id, ...rest } = s;
              void id;
              return {
                ...rest,
                kind: s.kind === from ? to : s.kind,
                spec: entries ? { ...s.spec, entries } : s.spec,
              };
            };
            break;
          }
          case 'tag':
          case 'untag': {
            const word = tagWord();
            const lower = word.toLowerCase();
            change = (s) => {
              const tags = s.spec?.tags ?? [];
              const has = tags.some((tag) => tag.toLowerCase() === lower);
              if (action === 'tag') {
                if (has || tags.length >= SPAWNER_LIMITS.tags) return s;
                return withSpec(s, { ...(s.spec ?? {}), tags: [...tags, word] });
              }
              if (!has) return s;
              const { tags: _old, ...spec } = s.spec!;
              void _old;
              const left = tags.filter((tag) => tag.toLowerCase() !== lower);
              return withSpec(s, left.length > 0 ? { ...spec, tags: left } : spec);
            };
            break;
          }
          case 'group': {
            // A group's name, or nothing for their own entries again.
            const name = typeof value === 'string' ? value.trim() : value == null ? '' : null;
            if (name === null)
              throw new HttpError(400, 'Say the spawn group ("value") by name, or "" for none.');
            if (name && !groupKnown(name))
              throw new HttpError(400, `There is no spawn group "${name}".`);
            change = (s) => {
              if ((s.spec?.group ?? '') === name) return s;
              const { group: _old, ...rest } = s.spec ?? {};
              void _old;
              const spec: SpawnerSpec = name ? { ...rest, group: name } : rest;
              return { ...withSpec(s, spec), kind: summaryKind(spec) ?? s.kind };
            };
            break;
          }
          case 'set-count': {
            const count = wholeValue('How many to keep alive', 1, SPAWNER_LIMITS.count);
            change = (s) =>
              s.count === count ? s : { ...withSpec(s, s.spec ?? {}), count, spec: s.spec };
            break;
          }
          case 'set-range': {
            const range = wholeValue('The range', 0, SPAWNER_LIMITS.range);
            change = (s) =>
              s.range === range ? s : { ...withSpec(s, s.spec ?? {}), range, spec: s.spec };
            break;
          }
          case 'move': {
            const v = (value ?? {}) as Body;
            if (typeof value !== 'object' || value === null || Array.isArray(value))
              throw new HttpError(400, 'Say how to move them: "value" as { "dx", "dy", "map" }.');
            const by = (key: 'dx' | 'dy'): number => {
              const n = v[key] ?? 0;
              if (typeof n !== 'number' || !Number.isInteger(n) || Math.abs(n) > 10_000)
                throw new HttpError(400, `"${key}" must be a whole number from -10000 to 10000.`);
              return n;
            };
            const dx = by('dx');
            const dy = by('dy');
            const toMap =
              v['map'] === undefined || v['map'] === null ? undefined : mapAsked(v['map']);
            if (dx === 0 && dy === 0 && toMap === undefined)
              throw new HttpError(400, 'Say how far to move them ("dx", "dy"), or to which map.');
            change = (s) => {
              const map = toMap ?? s.map;
              if (dx === 0 && dy === 0 && map === s.map) return s;
              const { width, height } = world.map(map);
              const x = s.x + dx;
              const y = s.y + dy;
              const rects = s.spec?.rects?.map((r) => ({
                x1: r.x1 + dx,
                y1: r.y1 + dy,
                x2: r.x2 + dx,
                y2: r.y2 + dy,
              }));
              const off = (px: number, py: number): boolean =>
                px < 0 || py < 0 || px >= width || py >= height;
              if (off(x, y) || rects?.some((r) => off(r.x1, r.y1) || off(r.x2, r.y2)))
                throw new HttpError(
                  400,
                  `Spawner ${s.id}${s.spec?.name ? ` (${s.spec.name})` : ''} would be off the map at ${x}, ${y}: nothing was moved.`,
                );
              const spec = rects ? { ...s.spec, rects } : s.spec;
              // Its height is kept: a floor of a dungeon stays that floor.
              return { ...withSpec(s, spec ?? {}), spec, map, x, y };
            };
            break;
          }
          default:
            throw new HttpError(
              400,
              'The action must be on, off, respawn, delete, count, delay, swap, tag, untag, group, set-count, set-range or move.',
            );
        }
        const matched = spawnersMatching(filter);
        const changes: { id: number; name?: string; before: unknown; after: unknown }[] = [];
        let changed = 0;
        // Each worked out before any is done: one that will not do (moved off the map) leaves them all as they were.
        const planned = matched.map((s) => [s, change(s)] as const);
        for (const [s, next] of planned) {
          const name = s.spec?.name;
          let entry: { before: unknown; after: unknown } | undefined;
          if (action === 'respawn') {
            const alive = spawnerKeeper()?.spawnerStatus?.(s.id)?.['alive'] ?? 0;
            entry = { before: { alive }, after: { alive: 0 } };
            if (!preview) spawnerKeeper()?.respawn?.(s.id);
          } else if (next === null) {
            entry = { before: flatSpawner(s), after: null };
            if (!preview) {
              world.deleteSpawner(s.id);
              npcs.clearSpawner(s.id);
            }
          } else if (next !== s) {
            const diff = differences(flatSpawner(s), flatSpawner(next));
            if (Object.keys(diff.before).length > 0) {
              entry = diff;
              if (!preview) world.changeSpawner(s.id, next);
            }
          }
          if (!entry) continue;
          changed++;
          if (changes.length < 200) changes.push({ id: s.id, ...(name ? { name } : {}), ...entry });
        }
        if (!preview)
          world.events.emit('spawners.bulk', {
            action,
            ...(value !== undefined ? { value } : {}),
            matched: matched.length,
            changed,
            by: admin,
          });
        return {
          message: `${action}: ${matched.length} spawners matched, ${changed} ${preview ? 'would change' : 'changed'}.`,
          data: {
            matched: matched.length,
            changed,
            changes,
            ...(preview ? { preview: true } : {}),
          },
        };
      },
    },

    '/api/spawners/export': {
      run: (body) => {
        const found = spawnersMatching(bodyFilter(body));
        for (const s of found) giveUid(s);
        // The spawn groups they use go with them, so that another shard makes what it needs.
        const known = new Map((spawnGroups()?.list() ?? []).map((group) => [group.name, group]));
        const groups = groupsForFile(
          found.map((s) => s.spec?.group),
          (name) => known.get(name),
        );
        return {
          message: `Exported ${found.length} spawners${groups.length ? `, and the ${groups.length} spawn group${groups.length === 1 ? '' : 's'} they use` : ''}.`,
          data: {
            file: {
              format: 'uojs-spawners',
              version: 1,
              spawners: found.map(spawnerInFile),
              ...(groups.length > 0 ? { groups } : {}),
            },
          },
        };
      },
    },

    '/api/spawners/import': {
      run: (body, admin) => {
        let file = body['file'];
        if (typeof file === 'string') {
          try {
            file = JSON.parse(file) as unknown;
          } catch {
            throw new HttpError(400, 'The file is not JSON.');
          }
        }
        const f = (file ?? {}) as Body;
        if (f['format'] !== 'uojs-spawners' || f['version'] !== 1 || !Array.isArray(f['spawners']))
          throw new HttpError(
            400,
            'The file must be a spawner file: { "format": "uojs-spawners", "version": 1, "spawners": [...] }.',
          );
        const listed = f['spawners'] as unknown[];
        if (listed.length > 100_000)
          throw new HttpError(400, 'A file may hold at most 100000 spawners.');
        const dryRun = body['dryRun'] === true;
        let removeMissing: { source?: string; tag?: string } | undefined;
        if (body['removeMissing'] !== undefined && body['removeMissing'] !== null) {
          const r = body['removeMissing'] as Body;
          const source = typeof r['source'] === 'string' ? r['source'].trim() : '';
          const tag = typeof r['tag'] === 'string' ? r['tag'].trim().toLowerCase() : '';
          if (!source && !tag)
            throw new HttpError(
              400,
              'Say which spawners go when missing from the file: "removeMissing" as { "source", "tag" } (either or both).',
            );
          removeMissing = { ...(source ? { source } : {}), ...(tag ? { tag } : {}) };
        }
        const groupClash = body['groupClash'];
        if (
          groupClash !== undefined &&
          groupClash !== null &&
          groupClash !== 'keep' &&
          groupClash !== 'replace'
        )
          throw new HttpError(400, '"groupClash" must be "keep" or "replace".');

        // The file's spawn groups first: those the shard has not are made, those that differ kept or replaced as told.
        const groupService = spawnGroups();
        const hereGroups = new Map<string, FileGroup>(
          (groupService?.list() ?? []).map((group) => [group.name, group]),
        );
        const plan = planGroups(f['groups'], (name) => hereGroups.get(name), kindKnown);
        const clashNames = plan.clashes.map((one) => one.name);
        if (clashNames.length > 0 && !groupClash && !dryRun)
          throw new HttpError(
            409,
            `The file's spawn group${clashNames.length === 1 ? '' : 's'} ${clashNames.map((name) => `"${name}"`).join(', ')} ${clashNames.length === 1 ? 'differs' : 'differ'} from this shard's: say whether to keep this shard's or replace ${clashNames.length === 1 ? 'it' : 'them'} with the file's ("groupClash": "keep" or "replace").`,
          );
        if (!groupService && (plan.made.length > 0 || plan.clashes.length > 0))
          throw new HttpError(
            409,
            "No script on this server keeps spawn groups, so the file's cannot be made.",
          );
        // What the groups will be once read, for checking the spawners that use them.
        const coming = new Map<string, readonly SpawnEntry[]>(
          plan.made.map((group) => [group.name, group.entries]),
        );
        if (groupClash === 'replace')
          for (const clash of plan.clashes) coming.set(clash.name, clash.file.entries);
        const groupProblems: { at: string; problem: string }[] = [...plan.problems];
        const groupsMade: string[] = [];
        const groupsReplaced: string[] = [];
        const toSave = [
          ...plan.made.map((group) => ({ group, into: groupsMade })),
          ...(groupClash === 'replace'
            ? plan.clashes.map((clash) => ({ group: clash.file, into: groupsReplaced }))
            : []),
        ];
        for (const { group, into } of toSave) {
          const problem = dryRun
            ? undefined
            : groupService!.save(group.name, group.notes, group.entries, kindKnown);
          if (problem) {
            groupProblems.push({ at: `Spawn group "${group.name}"`, problem });
            coming.delete(group.name);
          } else into.push(group.name);
        }

        // The shard's spawners by file name, as they stood before.
        const byUid = new Map<string, SpawnerRecord>();
        for (const s of world.spawners.values()) if (s.spec?.uid) byUid.set(s.spec.uid, s);
        const inFile = new Set<string>();
        const problems: { at: number | string; problem: string }[] = [...groupProblems];
        const changes: Record<string, unknown>[] = [];
        const note = (one: Record<string, unknown>): void => {
          if (changes.length < 500) changes.push(one);
        };
        let added = 0;
        let changedCount = 0;
        let unchanged = 0;
        let removed = 0;

        // One spawner of the file as it is to be kept here: its spec checked, its place on a map this shard has open.
        const read = (one: unknown): Omit<SpawnerRecord, 'id'> => {
          if (!one || typeof one !== 'object' || Array.isArray(one))
            throw new HttpError(400, 'It must be a record.');
          const o = one as Body;
          const givenSpec = (o['spec'] ?? {}) as unknown;
          if (typeof givenSpec !== 'object' || Array.isArray(givenSpec))
            throw new HttpError(400, 'Its spec must be a record.');
          const uid = (givenSpec as Body)['uid'] ?? (o['uid'] === '' ? undefined : o['uid']);
          const checked = specOf({ ...(givenSpec as Body), uid }, coming);
          const spec: SpawnerSpec = checked;
          let kind = text(o, 'kind').toLowerCase();
          if (!Object.hasOwn(world.content.creatures, kind)) {
            const summed = summaryKind(spec, coming);
            if (!summed) throw new HttpError(400, `There is no creature called "${kind}".`);
            kind = summed;
          }
          const map = mapAsked(o['map']);
          const { width, height } = world.map(map);
          return {
            kind,
            map,
            x: whole(o, 'x', 0, width - 1, 'X'),
            y: whole(o, 'y', 0, height - 1, 'Y'),
            z: whole(o, 'z', -128, 127, 'Z'),
            count: whole(o, 'count', 1, SPAWNER_LIMITS.count, 'The number to keep alive'),
            range: whole(o, 'range', 0, SPAWNER_LIMITS.range, 'The range'),
            respawnSeconds:
              o['respawnSeconds'] === undefined
                ? respawnFor(spec)
                : whole(o, 'respawnSeconds', 1, 86_400, 'The respawn time'),
            spec,
          };
        };

        for (const [at, one] of listed.entries()) {
          let wanted: Omit<SpawnerRecord, 'id'>;
          try {
            wanted = read(one);
          } catch (error) {
            if (error instanceof HttpError) {
              problems.push({ at, problem: error.message });
              // One that could not be read is not taken away as missing.
              const raw = (one ?? {}) as Body;
              const uid = ((raw['spec'] ?? {}) as Body)['uid'] ?? raw['uid'];
              if (typeof uid === 'string' && uid) inFile.add(uid.trim());
              continue;
            }
            throw error;
          }
          const uid = wanted.spec?.uid;
          if (uid) {
            if (inFile.has(uid)) {
              problems.push({ at, problem: `The file name "${uid}" is in the file twice.` });
              continue;
            }
            inFile.add(uid);
          }
          const name = wanted.spec?.name;
          const there = uid ? byUid.get(uid) : undefined;
          if (!there) {
            // A spawner new to this shard, or one with no file name: added, given one.
            const spec = { ...wanted.spec, uid: uid ?? newSpawnerUid() };
            const made = dryRun ? undefined : world.addSpawner({ ...wanted, spec });
            added++;
            note({
              what: 'added',
              uid: spec.uid,
              ...(made ? { id: made.id } : {}),
              ...(name ? { name } : {}),
            });
            continue;
          }
          const diff = differences(flatSpawner(there), flatSpawner(wanted));
          const fields = Object.keys(diff.before);
          if (fields.length === 0) {
            unchanged++;
            continue;
          }
          if (!dryRun) world.changeSpawner(there.id, wanted);
          changedCount++;
          note({ what: 'changed', uid, id: there.id, ...(name ? { name } : {}), fields });
        }

        if (removeMissing)
          for (const s of [...world.spawners.values()]) {
            const spec = s.spec ?? {};
            if (spec.uid && inFile.has(spec.uid)) continue;
            if (removeMissing.source !== undefined && spec.source !== removeMissing.source)
              continue;
            if (
              removeMissing.tag !== undefined &&
              !(spec.tags ?? []).some((tag) => tag.toLowerCase() === removeMissing.tag)
            )
              continue;
            if (!dryRun) {
              world.deleteSpawner(s.id);
              npcs.clearSpawner(s.id);
            }
            removed++;
            note({
              what: 'removed',
              ...(spec.uid ? { uid: spec.uid } : {}),
              id: s.id,
              ...(spec.name ? { name: spec.name } : {}),
            });
          }

        const would = dryRun ? 'Would add' : 'Added';
        const groupsKept = groupClash === 'keep' ? clashNames : [];
        const groupWords = [
          groupsMade.length > 0 &&
            `${dryRun ? 'would make' : 'made'} the spawn group${groupsMade.length === 1 ? '' : 's'} ${groupsMade.map((name) => `"${name}"`).join(', ')}`,
          groupsReplaced.length > 0 &&
            `${dryRun ? 'would replace' : 'replaced'} ${groupsReplaced.map((name) => `"${name}"`).join(', ')}`,
          groupsKept.length > 0 &&
            `kept this shard's ${groupsKept.map((name) => `"${name}"`).join(', ')}`,
          !groupClash &&
            clashNames.length > 0 &&
            `${clashNames.map((name) => `"${name}"`).join(', ')} ${clashNames.length === 1 ? 'differs' : 'differ'} from this shard's: choose to keep or replace`,
        ].filter(Boolean);
        if (!dryRun)
          world.events.emit('spawners.imported', {
            added,
            changed: changedCount,
            unchanged,
            removed,
            problems: problems.length,
            groupsMade,
            groupsReplaced,
            groupsKept,
            by: admin,
          });
        return {
          message: `${would} ${added}, ${dryRun ? 'change' : 'changed'} ${changedCount}, ${dryRun ? 'remove' : 'removed'} ${removed}; ${unchanged} unchanged${groupWords.length ? `; ${groupWords.join('; ')}` : ''}${problems.length ? `; ${problems.length} could not be read` : ''}.`,
          data: {
            added,
            changed: changedCount,
            unchanged,
            removed,
            problems,
            changes,
            groups: {
              made: groupsMade,
              replaced: groupsReplaced,
              kept: groupsKept,
              same: plan.same,
              clashes: plan.clashes,
            },
            ...(dryRun ? { dryRun: true } : {}),
          },
        };
      },
    },

    '/api/spawn-groups/save': {
      run: (body) => {
        const groups = service<SpawnGroupsService>('spawn-groups');
        const name = text(body, 'name');
        if (!name) throw new HttpError(400, 'A spawn group needs a name.');
        const notes = typeof body['notes'] === 'string' ? body['notes'] : undefined;
        const existed = groups.entriesOf(name) !== undefined;
        const problem = groups.save(name, notes, body['entries'], kindKnown);
        if (problem) throw new HttpError(400, problem);
        const using = groups.usedBy(name);
        return {
          message: `Spawn group "${name}" ${existed ? 'changed' : 'made'}: ${groups.entriesOf(name)?.length ?? 0} entries.${existed && using > 0 ? ` The ${using} spawner${using === 1 ? '' : 's'} using it make${using === 1 ? 's' : ''} its creatures again.` : ''}`,
          data: { name, usedBy: using },
        };
      },
    },

    '/api/spawn-groups/delete': {
      run: (body) => {
        const groups = service<SpawnGroupsService>('spawn-groups');
        const name = text(body, 'name');
        if (groups.entriesOf(name) === undefined)
          throw new HttpError(404, `There is no spawn group "${name}".`);
        const using = groups.usedBy(name);
        if (using > 0)
          throw new HttpError(
            409,
            `${using} spawner${using === 1 ? ' uses' : 's use'} the spawn group "${name}": change ${using === 1 ? 'it' : 'them'} first.`,
          );
        const problem = groups.remove(name);
        if (problem) throw new HttpError(409, problem);
        return `Spawn group "${name}" was taken away.`;
      },
    },

    '/api/creatures/spawn': {
      run: (body) => {
        const kind = text(body, 'kind').toLowerCase();
        if (!Object.hasOwn(world.content.creatures, kind))
          throw new HttpError(400, `There is no creature called "${kind}".`);
        const at = spot(body);
        const count = whole(body, 'count', 1, 50, 'The number to spawn');
        // Placed by hand, they have no home to keep to and wander where they will, as those added in the game do.
        const serials: number[] = [];
        for (let i = 0; i < count; i++) {
          const made = npcs.spawn(kind, at, undefined, undefined, { roams: true });
          if (made) serials.push(made.serial);
        }
        return {
          message: `Spawned ${serials.length} ${kind} at ${at.x}, ${at.y}. They are saved with the world, as any creature is, and wander where they will.`,
          data: { serials },
        };
      },
    },

    '/api/world/spawns': {
      run: (body) => {
        const spawns = world.services.get('world-spawns') as
          | {
              generate(): { points: number; spawners: number; skipped: number; unknown?: string[] };
              remove(): number;
            }
          | undefined;
        if (!spawns)
          throw new HttpError(
            409,
            "The world's spawns are not offered: the world-spawns script is switched off.",
          );
        if (body['remove'] === true)
          return `Took away ${spawns.remove()} spawners raised from the world's spawns.`;
        const made = spawns.generate();
        const unknown = made.unknown?.length
          ? ` Left out, for want of a script in this era: ${made.unknown.slice(0, 20).join(', ')}${made.unknown.length > 20 ? `, and ${made.unknown.length - 20} more` : ''}.`
          : '';
        return raised(
          `Raised ${made.spawners} spawners at ${made.points} spawn points${made.skipped ? `; ${made.skipped} points had no creature this server knows` : ''}.${unknown}`,
          made.spawners,
        );
      },
    },

    '/api/world/news': {
      run: (body) => {
        const criers = world.services.get('town-criers') as
          | {
              add(lines: readonly string[], seconds: number, town?: string): { id: number };
              remove(id: number): boolean;
            }
          | undefined;
        if (!criers)
          throw new HttpError(
            409,
            'Town criers are not offered: the town-criers script is switched off.',
          );
        if (body['remove'] !== undefined) {
          const id = whole(body, 'remove', 1, 1e9, 'The news to take away');
          if (!criers.remove(id)) throw new HttpError(404, `There is no news numbered ${id}.`);
          return `Took away news #${id}.`;
        }
        const lines = (
          Array.isArray(body['lines']) ? body['lines'] : text(body, 'lines').split(/\r?\n/)
        )
          .map((line) => String(line).trim())
          .filter(Boolean)
          .slice(0, 20);
        if (lines.length === 0) throw new HttpError(400, 'The news needs at least one line.');
        const minutes = whole(body, 'minutes', 1, 365 * 24 * 60, 'How long it lasts');
        const town = text(body, 'town') || undefined;
        if (
          town &&
          !world.content.regions.some(
            (region) =>
              region.name === town &&
              (region.kind ?? 'town') === 'town' &&
              regionOpen(world, region),
          )
        )
          throw new HttpError(400, `There is no town called "${town}".`);
        const made = criers.add(lines, minutes * 60, town);
        return `Set news #${made.id} for ${town ? `the criers of ${town}` : 'every town crier'}, for ${minutes} minutes.`;
      },
    },

    '/api/world/player-vendors': {
      run: (body) => {
        const vendors = world.services.get('player-vendors') as
          { remove(id: number): boolean } | undefined;
        if (!vendors)
          throw new HttpError(
            409,
            'Player vendors are not offered: the player-vendors script is switched off.',
          );
        const id = whole(body, 'remove', 1, 1e9, 'The player vendor to take away');
        if (!vendors.remove(id))
          throw new HttpError(404, `There is no player vendor numbered ${id}.`);
        return `Took away player vendor #${id}; what it held is left where it stood.`;
      },
    },

    '/api/world/champions': {
      run: (body) => {
        const champions = world.services.get('champion-spawns') as
          { generate(): number; remove(): number } | undefined;
        if (!champions)
          throw new HttpError(
            409,
            'Champion spawns are not offered: the champion-spawns script is switched off.',
          );
        if (body['remove'] === true) return `Took away ${champions.remove()} champion spawns.`;
        const made = champions.generate();
        return raised(`Raised ${made} champion spawns.`, made);
      },
    },

    // From High Seas: Vice vs Virtue's battles and Silver Traders, for staff.
    '/api/world/vvv': {
      run: (body) => {
        const vvv = world.services.get('vvv') as
          | {
              begin(city?: string): { city: string } | undefined;
              end(): boolean;
              place(): number;
              unplace(): number;
              setExempt(city: string, on: boolean): boolean;
            }
          | undefined;
        if (!vvv)
          throw new HttpError(
            409,
            atLeast(world.era, 'hs')
              ? 'Vice vs Virtue is not offered: the vvv script is switched off.'
              : 'Vice vs Virtue comes with High Seas (Publish 86); before it there are the factions.',
          );
        const action = body['remove'] === true ? 'remove' : (body['action'] ?? 'place');
        const city = typeof body['city'] === 'string' ? body['city'].toLowerCase() : undefined;
        if (action === 'place') {
          const made = vvv.place();
          return raised(`Placed ${made} Silver Traders.`, made);
        }
        if (action === 'remove') return `Took away ${vvv.unplace()} Silver Traders.`;
        if (action === 'start') {
          const made = vvv.begin(city);
          if (!made)
            throw new HttpError(
              409,
              'No battle was begun: one is being fought, or every city is set aside.',
            );
          return `A battle has begun in ${made.city}.`;
        }
        if (action === 'end') {
          if (!vvv.end()) throw new HttpError(409, 'No battle is being fought.');
          return 'The battle has ended, and its silver is given out.';
        }
        if (action === 'exempt' || action === 'include') {
          if (!city || !vvv.setExempt(city, action === 'exempt'))
            throw new HttpError(400, '"city" must be one of the eight battle cities.');
          return action === 'exempt'
            ? `${city} is set aside from battles.`
            : `${city} may be fought for again.`;
        }
        throw new HttpError(
          400,
          '"action" must be "place", "remove", "start", "end", "exempt" or "include".',
        );
      },
    },

    '/api/world/factions': {
      run: (body) => {
        const factions = world.services.get('factions') as
          { generate(): number; remove(): number } | undefined;
        if (!factions)
          throw new HttpError(
            409,
            atLeast(world.era, 'hs')
              ? 'There are no factions from High Seas on: Publish 86 ended them.'
              : 'Factions are not offered: the factions script is switched off.',
          );
        if (body['remove'] === true)
          return `Took away ${factions.remove()} faction stones and monoliths, with the sigils, guards and shopkeepers.`;
        const made = factions.generate();
        return raised(`Raised ${made} faction stones, monoliths and sigils.`, made);
      },
    },

    '/api/world/decoration': {
      run: (body) => {
        const decoration = world.services.get('decoration') as
          | {
              generate(): {
                placed: number;
                doors?: number;
                leftOut: { type: string; count: number }[];
              };
              remove(): number;
            }
          | undefined;
        if (!decoration)
          throw new HttpError(
            409,
            "The world's decoration is not offered: the decoration script is switched off.",
          );
        if (body['remove'] === true)
          return `Took away ${decoration.remove()} pieces of the world's decoration.`;
        const made = decoration.generate();
        const left = made.leftOut
          .slice(0, 10)
          .map((one) => `${one.type} (${one.count})`)
          .join(', ');
        return raised(
          `Placed ${made.placed} pieces of the world's decoration${made.doors ? `, ${made.doors} of them the towns' doors` : ''}.${left ? ` Left out, as this server has nothing of theirs or another system places them: ${left}${made.leftOut.length > 10 ? ', and more' : ''}.` : ''}`,
          made.placed,
        );
      },
    },

    '/api/guilds/manage': {
      run: (body) => {
        const guilds = service<GuildsService>('guilds');
        if (!guilds.manage)
          throw new HttpError(409, 'The guilds script offers staff nothing to do.');
        const order: Record<string, unknown> = { guild: body['guild'] };
        for (const key of ['disband', 'remove', 'leaveAlliance'] as const)
          if (body[key] !== undefined) order[key] = body[key] === true;
        if (body['member'] !== undefined)
          order['member'] = whole(body, 'member', 1, 0x7fffffff, 'The member');
        if (body['rank'] !== undefined) order['rank'] = whole(body, 'rank', 0, 4, 'The rank');
        for (const key of [
          'title',
          'endWar',
          'name',
          'abbreviation',
          'charter',
          'website',
        ] as const)
          if (body[key] !== undefined) order[key] = String(body[key]);
        const outcome = guilds.manage(order);
        if ('problem' in outcome) throw new HttpError(400, outcome.problem);
        return outcome.done;
      },
    },

    '/api/guilds/show': {
      run: (body, admin) => {
        const guilds = service<GuildsService>('guilds');
        const me = ctx.sessions.get(admin.toLowerCase())?.mobile;
        if (!me) throw new HttpError(409, 'Log a character of this account in to the game first.');
        if (!guilds.showTo)
          throw new HttpError(
            409,
            'Before Samurai Empire a guild is run from its guildstone, not a window.',
          );
        if (!guilds.showTo(ctx.scripts.being(me), String(body['guild'] ?? '')))
          throw new HttpError(404, `There is no guild "${String(body['guild'] ?? '')}".`);
        return "The guild's window is open in the game.";
      },
    },

    '/api/characters/jail': {
      run: (body, admin) => {
        const jail = world.services.get('jail') as
          | {
              jail(who: unknown, by: string, reason?: string): string | undefined;
              release(serial: number, by: string, reason?: string): string | undefined;
            }
          | undefined;
        if (!jail)
          throw new HttpError(409, 'The jail is not offered: the jail script is switched off.');
        const { record, mobile } = character(body);
        const reason = cleanReason(body['reason']);
        if (body['release'] === true) {
          const problem = jail.release(record.serial, admin, reason);
          if (problem) throw new HttpError(400, `${record.name}: ${problem}`);
          return mobile
            ? `${record.name} is released from jail.`
            : `${record.name} is released, and will be let out of the jail at their next login.`;
        }
        if (!mobile || !world.handleOf)
          throw new HttpError(400, `${record.name} is not in the game.`);
        const problem = jail.jail(world.handleOf(mobile), admin, reason);
        if (problem) throw new HttpError(400, problem);
        return `${record.name} is jailed.`;
      },
    },

    '/api/world/quests': {
      run: (body) => {
        const which = body['quest'];
        const names: Readonly<Record<string, string>> = {
          haven: "Uzeraan's Turmoil",
          'dark-tides': 'Dark Tides',
          haochi: "Haochi's Trials",
          emino: "Emino's Undertaking",
          humility: 'the Cloak of Humility',
        };
        if (typeof which !== 'string' || !Object.hasOwn(names, which))
          throw new HttpError(
            400,
            '"quest" must be "haven", "dark-tides", "haochi", "emino" or "humility".',
          );
        const name = names[which]!;
        const quest = world.services.get(which) as
          { generate(): number; remove(): number } | undefined;
        if (!quest)
          throw new HttpError(
            409,
            `${name} is not offered: its script is switched off, or the world is before ${which === 'humility' ? "Mondain's Legacy" : which === 'haochi' || which === 'emino' ? 'Samurai Empire' : 'Age of Shadows'}.`,
          );
        if (body['remove'] === true)
          return `Took away ${quest.remove()} of ${name}'s people and things.`;
        const made = quest.generate();
        if (made === 0 && which === 'haven' && atLeast(world.era, 'ml'))
          return "Uzeraan's Turmoil is in the Haven of before New Haven, which Mondain's Legacy's era does not have: New Haven's skill trainers and their apprentice quests are in its place.";
        if (made === 0 && which === 'haven' && world.haven !== 'old haven')
          return "Uzeraan's Turmoil is in Uzeraan's mansion, and this world's map has New Haven where it stood: it wants client data from before client 6.0.0.0.";
        return made > 0
          ? raised(`Placed ${made} of ${name}'s people and things.`, made)
          : raised(`${name}'s people and things already stand, or their map is not open.`, 0);
      },
    },

    '/api/characters/quest': {
      run: (body) => {
        const { record, mobile } = character(body);
        const forget = body['forget'] === true;
        const quests = world.services.get('quests') as
          { staffEnd?(serial: number, forget: boolean): string } | undefined;
        // In the game, the engine ends it as cancelling does; out of it, what is kept of it is forgotten.
        if (mobile && quests?.staffEnd) return quests.staffEnd(record.serial, forget);
        const props = { ...record.props };
        const had = typeof (props['quest'] as { key?: unknown } | undefined)?.key === 'string';
        delete props['quest'];
        if (forget) delete props['questsDone'];
        record.props = props;
        world.changes.character(record.serial);
        return `${record.name}: ${had ? 'their quest is ended' : 'on no quest'}${forget ? '; every quest may be taken again' : ''}.`;
      },
    },

    // Mondain's Legacy's quests (the ml-quests script): in the game through the engine, out of it by what is saved of the character.
    '/api/characters/ml-quest': {
      run: (body) => {
        const { record } = character(body);
        const quest = body['quest'];
        const action = body['action'];
        if (typeof quest !== 'string' || quest.trim() === '')
          throw new HttpError(400, 'Say which quest, by its key.');
        if (typeof action !== 'string')
          throw new HttpError(400, '"action" must be start, complete, resign or set.');
        const said = mlQuests().staffQuest(
          record.serial,
          record.name,
          record.props ?? {},
          mlSave(record),
          {
            quest: quest.trim(),
            action,
            ...(typeof body['objective'] === 'number' ? { objective: body['objective'] } : {}),
            ...(typeof body['progress'] === 'number' ? { progress: body['progress'] } : {}),
          },
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    // Stygian Abyss's tiered quests: how many times a character has done one, which opens its giver's later tiers.
    '/api/characters/ml-quest-tier': {
      run: (body) => {
        const { record } = character(body);
        const quest = body['quest'];
        const done = body['done'];
        if (typeof quest !== 'string' || quest.trim() === '')
          throw new HttpError(400, 'Say which tiered quest, by its key.');
        if (typeof done !== 'number') throw new HttpError(400, 'Say how many times ("done").');
        const said = mlQuests().staffTier(
          record.serial,
          record.name,
          record.props ?? {},
          mlSave(record),
          {
            quest: quest.trim(),
            done,
          },
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },
    '/api/characters/ml-quest-wait': {
      run: (body) => {
        const { record } = character(body);
        const quest =
          typeof body['quest'] === 'string' && body['quest'] !== '' ? body['quest'] : undefined;
        return mlQuests().staffWait(
          record.serial,
          record.name,
          record.props ?? {},
          mlSave(record),
          quest,
        );
      },
    },
    '/api/characters/ml-chain': {
      run: (body) => {
        const { record } = character(body);
        const chain = body['chain'];
        if (typeof chain !== 'string' || chain === '') throw new HttpError(400, 'Say which chain.');
        const said = mlQuests().staffChain(
          record.serial,
          record.name,
          record.props ?? {},
          mlSave(record),
          {
            chain,
            remove: body['remove'] === true,
            ...(typeof body['quest'] === 'string' ? { quest: body['quest'] } : {}),
            ...(typeof body['giver'] === 'string' ? { giver: body['giver'] } : {}),
          },
        );
        if (typeof said !== 'string') throw new HttpError(400, said.error);
        return said;
      },
    },

    '/api/world/doom': {
      run: (body) => {
        const doom = world.services.get('doom') as
          { generate(): number; remove(): number; status(): { raised: boolean } } | undefined;
        if (!doom)
          throw new HttpError(409, 'Doom is not offered: the doom script is switched off.');
        const action = typeof body['action'] === 'string' ? body['action'] : undefined;
        // Its stealable artifacts laid now (with Doom raised), or taken away.
        if (action === 'stealables' || action === 'remove stealables') {
          const steal = world.services.get('stealable-artifacts') as
            | { lay(now?: boolean, region?: string): number; remove(region?: string): number }
            | undefined;
          if (!steal) throw new HttpError(409, "Doom's stealables are from Age of Shadows on.");
          if (action === 'remove stealables')
            return `Took away ${steal.remove('doom')} of Doom's stealables.`;
          if (!doom.status().raised) throw new HttpError(409, 'Raise Doom first.');
          return `Laid ${steal.lay(true, 'doom')} of Doom's stealables.`;
        }
        // From Time of Legends, a Gauntlet reward given a player, or Vrulkax placed.
        if (action === 'reward' || action === 'vrulkax') {
          const rework = world.services.get('doom-rework') as
            | { staff(action: string, body: Record<string, unknown>): string | { error: string } }
            | undefined;
          if (!rework) throw new HttpError(409, "Doom's rework is Time of Legends' (Publish 96).");
          const said = rework.staff(action, body);
          if (typeof said !== 'string')
            throw new HttpError(said.error.startsWith('There is no') ? 404 : 409, said.error);
          return said;
        }
        if (action !== undefined)
          throw new HttpError(
            400,
            'Say the action: stealables, remove stealables, reward or vrulkax.',
          );
        if (body['remove'] === true) return `Took away ${doom.remove()} of Doom's fixtures.`;
        if (doom.status().raised) return raised('Doom is already raised.', 0, true);
        const made = doom.generate();
        if (made === 0)
          throw new HttpError(
            409,
            'Doom is on Malas, which this world does not have open: it comes with Age of Shadows.',
          );
        return raised(`Raised ${made} of Doom's fixtures.`, made);
      },
    },

    '/api/world/stealables': {
      run: (body) => {
        const steal = world.services.get('stealable-artifacts') as
          | {
              lay(now?: boolean, region?: string): number;
              place(region?: string): number;
              remove(region?: string): number;
              status(): { key: string }[];
            }
          | undefined;
        if (!steal)
          throw new HttpError(409, "The dungeons' stealables are from Age of Shadows on.");
        const action = text(body, 'action');
        if (!['place', 'remove', 'lay'].includes(action))
          throw new HttpError(400, 'Say the action: place, remove or lay.');
        const region =
          typeof body['region'] === 'string' && body['region'] ? body['region'] : undefined;
        if (region !== undefined && !steal.status().some((one) => one.key === region))
          throw new HttpError(404, `There is no region "${region}" in this era.`);
        if (region === 'doom' && action === 'place')
          throw new HttpError(409, "Doom's stealables come with Doom: raise Doom.");
        if (action === 'remove') return `Took away ${steal.remove(region)} stealables.`;
        if (action === 'lay') return `Laid ${steal.lay(true, region)} stealables.`;
        return `Placed ${steal.place(region)} stealables.`;
      },
    },

    '/api/world/peerless': {
      run: (body) => {
        const peerless = world.services.get('peerless') as
          { generate(): number; remove(): number; status(): { raised: boolean }[] } | undefined;
        if (!peerless)
          throw new HttpError(
            409,
            "The peerless are not offered: they come with Mondain's Legacy, or the peerless script is switched off.",
          );
        if (body['remove'] === true)
          return `Took away ${peerless.remove()} of the peerless altars' things.`;
        const made = peerless.generate();
        if (made === 0) {
          if (peerless.status().some((one) => one.raised))
            return raised('The peerless altars are already raised.', 0, true);
          throw new HttpError(
            409,
            "The peerless altars stand on Trammel, Felucca, Ilshenar and Malas in a world of Mondain's Legacy, and this world has none of them open.",
          );
        }
        return raised(`Raised ${made} of the peerless altars' things.`, made);
      },
    },

    '/api/world/peerless/reset': {
      run: (body) => {
        const peerless = world.services.get('peerless') as
          | { reset(id: string): boolean; altarOfThing(serial: number): string | undefined }
          | undefined;
        if (!peerless)
          throw new HttpError(
            409,
            'The peerless are not offered: the peerless script is switched off.',
          );
        // An altar by its key, or by one of its things (its altar, a pillar, its gate, its pad), clicked in the game.
        const altar =
          typeof body['serial'] === 'number'
            ? peerless.altarOfThing(body['serial'])
            : body['altar'];
        if (typeof body['serial'] === 'number' && altar === undefined)
          throw new HttpError(404, 'That is none of the peerless altars, pillars, gates or pads.');
        if (typeof altar !== 'string' || altar === '')
          throw new HttpError(400, 'Say which altar, as its key and facet: bedlam:3.');
        if (!peerless.reset(altar)) throw new HttpError(404, `There is no altar ${altar}.`);
        return `Reset ${altar}: its master and helpers are gone, and everyone in its room is put out.`;
      },
    },

    '/api/world/sa-peerless': {
      run: (body) => {
        const lairs = world.services.get('sa-peerless') as
          { generate(): number; remove(): number; status(): { raised: boolean }[] } | undefined;
        if (!lairs)
          throw new HttpError(
            409,
            'The instanced lairs are not offered: they come with Stygian Abyss, or the sa-peerless script is switched off.',
          );
        if (body['remove'] === true) return `Took away ${lairs.remove()} of the lairs' things.`;
        const made = lairs.generate();
        if (made === 0) {
          if (lairs.status().some((one) => one.raised))
            return raised('The lairs are already raised.', 0, true);
          throw new HttpError(
            409,
            'The lairs are on Ter Mur, in a world of Stygian Abyss, and this world does not have Ter Mur open.',
          );
        }
        return raised(`Raised ${made} of the lairs' things.`, made);
      },
    },

    '/api/world/sa-peerless/reset': {
      run: (body) => {
        const lairs = world.services.get('sa-peerless') as
          { reset(lair: string, index: number): boolean } | undefined;
        if (!lairs)
          throw new HttpError(
            409,
            'The instanced lairs are not offered: the sa-peerless script is switched off.',
          );
        const lair = body['lair'];
        const copy = body['copy'];
        if (typeof lair !== 'string' || typeof copy !== 'number')
          throw new HttpError(
            400,
            'Say which lair (medusa or stygian dragon) and which copy (1 to 3).',
          );
        if (!lairs.reset(lair, copy - 1))
          throw new HttpError(404, `There is no copy ${copy} of ${lair}.`);
        return `Freed copy ${copy} of ${lair}: its master and helpers are gone, and everyone in it is put out.`;
      },
    },

    '/api/world/treasure-map': {
      run: (body) => {
        const { record, mobile } = character(body);
        if (!mobile) throw new HttpError(409, `${record.name} is not in the game.`);
        const hunts = world.services.get('treasure-maps') as
          | {
              make(
                into: unknown,
                level: number,
                facet: number,
                options?: { ej?: boolean; eodon?: boolean; package?: string },
              ): { name: string } | undefined;
              status(): {
                revamped: boolean;
                forgotten?: boolean;
                deepest?: number;
                facets: { map: number; open: boolean }[];
              };
            }
          | undefined;
        // From Endless Journey a level is one of Publish 105's five (1 Stash to 5 Trove); before it of six, seven from High Seas.
        const deepest = hunts?.status().deepest ?? 6;
        const forgotten = hunts?.status().forgotten === true;
        const level = body['level'];
        if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > deepest)
          throw new HttpError(
            400,
            forgotten
              ? `Say which "level", 0 (youthful) or 1 (Stash) to ${deepest} (Trove).`
              : `Say which "level", 0 (youthful) to ${deepest}.`,
          );
        const packages = ['artisan', 'assassin', 'mage', 'ranger', 'warrior'];
        const pack105 = body['package'];
        if (pack105 !== undefined && (typeof pack105 !== 'string' || !packages.includes(pack105)))
          throw new HttpError(400, `A "package" is one of ${packages.join(', ')}.`);
        if (!forgotten && (pack105 !== undefined || body['eodon'] !== undefined))
          throw new HttpError(
            409,
            "A map leads to a profession's treasure, and to Eodon, only from Endless Journey.",
          );
        const facet = typeof body['map'] === 'number' ? body['map'] : mobile.map;
        if (!hunts) throw new HttpError(409, 'The treasure-maps script is switched off.');
        const pack = (world.handleOf?.(mobile) as { pack?: unknown } | undefined)?.pack;
        if (!pack) throw new HttpError(409, `${record.name} has no backpack.`);
        const made = forgotten
          ? hunts.make(pack, level, facet, {
              ej: true,
              eodon: body['eodon'] === true,
              ...(typeof pack105 === 'string' ? { package: pack105 } : {}),
            })
          : hunts.make(pack, level, facet);
        if (!made)
          throw new HttpError(
            409,
            hunts.status().revamped
              ? 'No spot of open country was found on that facet for its treasure.'
              : 'There is nowhere for its treasure to lie: the content has no treasure spots.',
          );
        // A map's name no longer says its facet, so the reply does: by the game's name for it, as a map's words have it.
        const facetName =
          DEFAULT_MAPS.find((map) => map.id === facet)?.name ??
          (world.maps.has(facet) ? world.map(facet).name : `facet ${facet}`);
        return `Put ${made.name} for ${facetName} in ${record.name}'s pack.`;
      },
    },

    '/api/world/tokuno-treasures': {
      run: (body) => {
        const tot = world.services.get('treasures-of-tokuno') as
          { generate(): number; remove(): number; status(): { placed: boolean } } | undefined;
        if (!tot)
          throw new HttpError(
            409,
            'The Treasures of Tokuno are not offered: they come with Samurai Empire, or the script is switched off.',
          );
        if (body['remove'] === true)
          return `Took away ${tot.remove()} of the Treasures of Tokuno's blockers.`;
        if (tot.status().placed)
          return raised("Ihara Soko's blockers are already placed.", 0, true);
        const made = tot.generate();
        if (made === 0)
          throw new HttpError(
            409,
            'Ihara Soko is in Zento, on Tokuno, which this world does not have open: it comes with Samurai Empire.',
          );
        return raised(`Placed ${made} blockers about Ihara Soko.`, made);
      },
    },

    '/api/world/khaldun': {
      run: (body) => {
        const khaldun = world.services.get('khaldun') as
          | { generate(): number; remove(): number; status(): { open: boolean; placed: number } }
          | undefined;
        if (!khaldun)
          throw new HttpError(
            409,
            "Khaldun's moving parts are not offered: the khaldun script is switched off.",
          );
        if (body['remove'] === true)
          return `Took away ${khaldun.remove()} of Khaldun's moving parts.`;
        if (!khaldun.status().open)
          throw new HttpError(
            409,
            'Nothing was placed: Khaldun is in Felucca, which this world does not have open.',
          );
        const made = khaldun.generate();
        if (made > 0) return raised(`Placed ${made} of Khaldun's moving parts.`, made);
        return raised("Khaldun's moving parts are already placed.", 0, true);
      },
    },

    '/api/world/ml-dungeons': {
      run: (body) => {
        const ml = world.services.get('ml-dungeons') as
          { generate(): number; remove(): number; status(): { placed: number } } | undefined;
        if (!ml)
          throw new HttpError(
            409,
            "Mondain's Legacy's dungeons are not offered: they come with Mondain's Legacy, or the script is switched off.",
          );
        if (body['remove'] === true)
          return `Took away ${ml.remove()} of Mondain's Legacy's dungeons' fittings.`;
        const made = ml.generate();
        if (made > 0)
          return raised(`Placed ${made} of Mondain's Legacy's dungeons' fittings.`, made);
        if (ml.status().placed > 0)
          return raised("Mondain's Legacy's dungeons' fittings are already placed.", 0, true);
        throw new HttpError(
          409,
          "Nothing was placed: the content folder's decoration has none of the dungeons' ways in for the maps this world has.",
        );
      },
    },

    '/api/world/ter-mur': {
      run: (body) => {
        const part = body['part'];
        const names = {
          shrine: ['sacred-quest', 'the Shrine of Singularity'],
          tomb: ['tomb-of-kings', 'the Tomb of Kings'],
          'mini-champs': ['mini-champs', "the Abyss's mini-champions"],
          underworld: ['underworld', "the Underworld's secrets"],
          workshop: ['mad-scientist', "Sutek's workshop"],
        } as const;
        if (
          part !== 'shrine' &&
          part !== 'tomb' &&
          part !== 'mini-champs' &&
          part !== 'underworld' &&
          part !== 'workshop'
        )
          throw new HttpError(
            400,
            '"part" must be "shrine", "tomb", "mini-champs", "underworld" or "workshop".',
          );
        const [script, name] = names[part];
        const placer = world.services.get(script) as
          { generate(): number; remove(): number; status(): unknown } | undefined;
        if (!placer)
          throw new HttpError(
            409,
            `${name[0]!.toUpperCase()}${name.slice(1)} is not offered: it comes with Stygian Abyss, or its script is switched off.`,
          );
        if (body['remove'] === true) return `Took away ${placer.remove()} of ${name}'s things.`;
        const made = placer.generate();
        if (made > 0) return raised(`Placed ${made} of ${name}'s things.`, made);
        const status = placer.status() as { placed?: boolean } | undefined;
        if (status?.placed)
          return raised(`${name[0]!.toUpperCase()}${name.slice(1)} stands already.`, 0, true);
        throw new HttpError(409, `Nothing was placed: Ter Mur is not open in this world.`);
      },
    },

    // From High Seas: the loyalty cities' governments, for staff.
    '/api/world/city-loyalty': {
      run: (body) => {
        const cities = world.services.get('city-loyalty') as
          | {
              place(): number;
              unplace(): number;
              runElection(city: string, stage: string): string;
              setGovernor(city: string, serial: number | null): string;
              setTreasury(city: string, gold: number): void;
              openDeal(city: string, deal: string | undefined): string | undefined;
              announce(city: string, text: string | undefined): void;
              setNews(city: string, part: 'headline' | 'body', text: string): void;
            }
          | undefined;
        if (!cities)
          throw new HttpError(409, 'The loyalty cities are not offered: they come with High Seas.');
        const action = body['action'];
        if (action === 'place')
          return `Placed ${cities.place()} of the loyalty cities' stones and people.`;
        if (action === 'remove')
          return `Took away ${cities.unplace()} of the loyalty cities' stones and people.`;
        // Or by a city's stone, clicked in the game.
        const clicked =
          typeof body['serial'] === 'number' ? world.items.get(body['serial']) : undefined;
        if (body['serial'] !== undefined && !clicked) throw new HttpError(404, 'No such thing.');
        const fromStone = clicked?.data?.props?.['city'];
        const city =
          typeof fromStone === 'string'
            ? fromStone
            : typeof body['city'] === 'string'
              ? body['city'].toLowerCase()
              : undefined;
        if (!city || !LOYALTY_CITIES.includes(city))
          throw new HttpError(
            400,
            `"city" must be one of ${LOYALTY_CITIES.join(', ')} (or "serial" a city stone).`,
          );
        if (action === 'election') {
          const stage = body['stage'];
          if (stage !== 'start' && stage !== 'voting' && stage !== 'end' && stage !== 'cancel')
            throw new HttpError(400, '"stage" must be "start", "voting", "end" or "cancel".');
          return cities.runElection(city, stage);
        }
        if (action === 'governor') {
          const who = body['governor'];
          if (who !== null && typeof who !== 'number')
            throw new HttpError(400, '"governor" must be a character serial, or null for none.');
          if (typeof who === 'number' && !world.characters.has(who))
            throw new HttpError(404, 'There is no such character.');
          return cities.setGovernor(city, who);
        }
        if (action === 'treasury') {
          const gold = body['gold'];
          if (
            typeof gold !== 'number' ||
            !Number.isFinite(gold) ||
            gold < 0 ||
            gold > 2_000_000_000
          )
            throw new HttpError(400, '"gold" must be a number from 0 to 2,000,000,000.');
          cities.setTreasury(city, gold);
          return `The treasury holds ${Math.floor(gold).toLocaleString('en-US')} gold.`;
        }
        if (action === 'trade-deal') {
          const deal = body['deal'];
          if (deal !== null && typeof deal !== 'string')
            throw new HttpError(400, '"deal" must be a trade deal by its guild, or null for none.');
          const problem = cities.openDeal(city, deal ?? undefined);
          if (problem) throw new HttpError(409, problem);
          return deal
            ? `The city's trade deal is with the ${deal}.`
            : 'The city has no trade deal.';
        }
        if (action === 'announce') {
          const text = body['text'];
          if (text !== null && typeof text !== 'string')
            throw new HttpError(400, '"text" must be the announcement, or null for none.');
          cities.announce(city, text ?? undefined);
          return text ? 'The herald will cry it for 48 hours.' : 'The herald has no announcement.';
        }
        if (action === 'news') {
          const part = body['part'];
          const text = body['text'];
          if ((part !== 'headline' && part !== 'body') || typeof text !== 'string')
            throw new HttpError(400, '"part" must be "headline" or "body", and "text" its words.');
          cities.setNews(city, part, text);
          return `The city's ${part} is ${text.trim() ? 'set' : 'taken away'}.`;
        }
        throw new HttpError(
          400,
          '"action" must be "place", "remove", "election", "governor", "treasury", "trade-deal", "announce" or "news".',
        );
      },
    },

    // From High Seas: New Magincia's housing lottery and bazaar, for staff.
    // From High Seas: Clean Up Britannia's officers, and emptying a trash barrel now.
    '/api/world/cleanup': {
      run: (body) => {
        const cleanup = world.services.get('cleanup-britannia') as
          | {
              placeOfficers(): number;
              removeOfficers(): number;
              isBarrel(thing: unknown): boolean;
              empty(barrel: unknown): void;
              setExchange(account: string, points: number): number;
            }
          | undefined;
        if (!cleanup) throw new HttpError(409, 'Clean Up Britannia comes with High Seas.');
        const action = body['action'];
        // From Endless Journey (Publish 100): what an account holds in the Britain Commons' points exchange.
        if (action === 'exchange') {
          if (!atLeast(world.era, 'ej'))
            throw new HttpError(409, "The points exchange is Endless Journey's.");
          const account = body['account'];
          const points = body['points'];
          if (typeof account !== 'string' || account === '')
            throw new HttpError(400, '"account" must name the account.');
          if (typeof points !== 'number' || !Number.isFinite(points) || points < 0)
            throw new HttpError(400, '"points" must be a number from 0 up.');
          const now = cleanup.setExchange(account, points);
          world.events.emit('cleanup.exchanged', { account, set: now, by: 'staff' });
          return `The account ${account} holds ${now} Clean Up Britannia points in the exchange.`;
        }
        if (action === 'place-officers')
          return `Placed ${cleanup.placeOfficers()} Cleanup Officers.`;
        if (action === 'remove-officers')
          return `Took away ${cleanup.removeOfficers()} Cleanup Officers.`;
        if (action === 'empty') {
          const item =
            typeof body['serial'] === 'number' ? world.items.get(body['serial']) : undefined;
          if (!item) throw new HttpError(404, 'No such thing.');
          const barrel = ctx.scripts.thing(item);
          if (!cleanup.isBarrel(barrel)) throw new HttpError(400, 'That is no trash barrel.');
          cleanup.empty(barrel);
          return 'The barrel is emptied, and what was in it counted.';
        }
        throw new HttpError(
          400,
          '"action" must be "place-officers", "remove-officers", "empty" (with a barrel\'s "serial") or "exchange" (with an "account" and its "points").',
        );
      },
    },

    '/api/world/new-magincia': {
      run: (body) => {
        const action = body['action'];
        // Or by a plot's stone or a stall's sign, clicked in the game: its plot or stall, and its map.
        const clicked =
          typeof body['serial'] === 'number' ? world.items.get(body['serial']) : undefined;
        if (body['serial'] !== undefined && !clicked) throw new HttpError(404, 'No such thing.');
        const props = clicked?.data?.props ?? {};
        const map =
          clicked?.place.kind === 'world'
            ? clicked.place.map
            : body['map'] === undefined
              ? undefined
              : Number(body['map']);
        if (map !== undefined && map !== 0 && map !== 1)
          throw new HttpError(400, '"map" must be 0 (Felucca) or 1 (Trammel).');
        const plot =
          typeof props['plot'] === 'string'
            ? props['plot']
            : typeof body['plot'] === 'string'
              ? body['plot']
              : undefined;
        const stall =
          typeof props['stall'] === 'string'
            ? props['stall']
            : typeof body['stall'] === 'string'
              ? body['stall']
              : undefined;
        if (clicked && plot === undefined && stall === undefined)
          throw new HttpError(
            400,
            "That is neither a New Magincia plot's stone nor a stall's sign.",
          );
        const lottery = world.services.get('new-magincia') as
          | {
              draw(map?: number, plot?: string): number;
              restart(map?: number, plot?: string): number;
              free(map: number, plot: string): boolean;
            }
          | undefined;
        const bazaar = world.services.get('magincia-bazaar') as
          { endAuction(map?: number, stall?: string): number } | undefined;
        if (action === 'draw' || action === 'restart' || action === 'free') {
          if (!lottery)
            throw new HttpError(
              409,
              "New Magincia's lottery is not offered: it comes with High Seas.",
            );
          if (action === 'draw') return `Drew ${lottery.draw(map, plot)} plot lotteries.`;
          if (action === 'restart')
            return `Began ${lottery.restart(map, plot)} plot lotteries again.`;
          if (map === undefined || !plot)
            throw new HttpError(400, 'Letting a plot go needs its "map" and "plot".');
          if (!lottery.free(map, plot)) throw new HttpError(409, `Plot ${plot} is let go already.`);
          return `Plot ${plot} is let go to the usual rules of building.`;
        }
        if (action === 'end-auction') {
          if (!bazaar)
            throw new HttpError(
              409,
              'The New Magincia Bazaar is not offered: it comes with High Seas.',
            );
          return `Ended ${bazaar.endAuction(map, stall)} stall auctions.`;
        }
        throw new HttpError(400, '"action" must be "draw", "restart", "free" or "end-auction".');
      },
    },

    '/api/world/clear': {
      run: (body) => {
        const id = mapAsked(body['map']);
        const map = world.map(id);
        const x = whole(body, 'x', 0, map.width - 1, 'X');
        const y = whole(body, 'y', 0, map.height - 1, 'Y');
        const range = whole(body, 'range', 0, 30, 'The range');
        // Only these, of what is there: what a test or a tool made, taken away without touching anything else.
        const asked = body['serials'];
        if (
          asked !== undefined &&
          (!Array.isArray(asked) ||
            asked.length > 200 ||
            !asked.every((one) => Number.isSafeInteger(one) && one > 0))
        )
          throw new HttpError(400, 'serials is a list of up to 200 serials.');
        const only = asked === undefined ? undefined : new Set(asked as number[]);
        const listed = (serial: number): boolean => only === undefined || only.has(serial);
        // What is a player's stays: a creature serving a player (a pet, a hireling), one standing in a house or on a
        // ship (a player vendor with its stock, a barkeeper, a mannequin), and whatever is of a house or ship: its
        // doors and sign, what lies in it locked down, secure or loose, its add-ons, strongboxes and trash barrel,
        // and its moving crate kept out of sight below its sign (the housing script knows these).
        const housing = world.services.get('houses') as
          { ofHouse?(thing: unknown): number | undefined } | undefined;
        const players = (mobile: Mobile): boolean =>
          (mobile.npc?.master !== undefined && world.characters.has(mobile.npc.master)) ||
          houses.houseAt(mobile.map, mobile.x, mobile.y) !== undefined;
        const near = world.mobilesInRange(id, x, y, range).filter((m) => m.npc && listed(m.serial));
        const creatures = near.filter((m) => !players(m));
        for (const creature of creatures) npcs.remove(creature);
        const ofHouse = (item: ItemRecord): boolean =>
          world.isFixture?.(item) === true ||
          (housing?.ofHouse
            ? housing.ofHouse(ctx.scripts.thing(item)) !== undefined
            : item.place.kind === 'world' &&
              houses.houseAt(item.place.map, item.place.x, item.place.y) !== undefined);
        const lying = world.items.inRange(id, x, y, range).filter((item) => listed(item.serial));
        const items = lying.filter((item) => !ofHouse(item));
        for (const item of items) removeItem(world, item);
        const keptCreatures = near.length - creatures.length;
        const keptItems = lying.length - items.length;
        const left =
          keptCreatures + keptItems === 0
            ? ''
            : ` Left ${[
                keptCreatures > 0 &&
                  `${keptCreatures} ${keptCreatures === 1 ? 'creature' : 'creatures'} of players (pets, hirelings, and vendors and others in houses)`,
                keptItems > 0 &&
                  `${keptItems} ${keptItems === 1 ? 'thing' : 'things'} of houses and ships (doors, signs, what lies in them, add-ons, moving crates)`,
              ]
                .filter(Boolean)
                .join(' and ')} as they were.`;
        return `Removed ${creatures.length} creatures and ${items.length} items within ${range} tiles of ${x}, ${y}.${left}`;
      },
    },

    '/api/items/create': {
      run: (body) => {
        const kindName =
          typeof body['kind'] === 'string' ? body['kind'].trim().toLowerCase() : undefined;
        const kind =
          kindName === undefined
            ? undefined
            : ctx.scripts.itemKinds().find((k) => k.key === kindName);
        if (kindName !== undefined && !kind)
          throw new HttpError(400, `There is no kind of item called "${kindName}".`);
        const itemId = kind ? kind.graphic : whole(body, 'itemId', 1, 0xffff, 'The item graphic');
        // A kind's own colour, unless another is asked for.
        const hue =
          body['hue'] === undefined ? (kind?.hue ?? 0) : whole(body, 'hue', 0, 0xffff, 'The hue');
        const stackable = world.traits(itemId).stackable;
        const amount =
          body['amount'] === undefined
            ? 1
            : whole(
                body,
                'amount',
                1,
                stackable ? MAX_STACK : MAX_SEPARATE,
                stackable ? 'The amount' : 'The number of items that do not stack',
              );

        // Where it goes: exactly one of a character, a container, or a spot on the ground.
        const ways = ['character', 'container', 'x'].filter((key) => body[key] !== undefined);
        if (ways.length !== 1)
          throw new HttpError(
            400,
            'Say where the item goes: "character", "container", or "x" and "y".',
          );
        let into: ItemRecord | undefined;
        let ground: { map: number; x: number; y: number; z: number } | undefined;
        let whereText: string;
        if (body['character'] !== undefined) {
          const { record, mobile } = character({ serial: body['character'] });
          if (body['bank'] === true) {
            into = ctx.trade.bankBox(record);
            // A client must know the box exists before it is told of anything in it.
            mobile?.client?.send(wornItem(into));
            whereText = `${record.name}'s bank`;
          } else {
            into = world.items.equippedOn(record.serial, Layer.backpack);
            if (!into) throw new HttpError(400, `${record.name} has no pack to put it in.`);
            whereText = `${record.name}'s pack`;
          }
        } else if (body['container'] !== undefined) {
          into = itemNamed(body['container']);
          if (!world.traits(into.itemId).container)
            throw new HttpError(400, 'That item is not a container.');
          whereText = `container 0x${into.serial.toString(16)}`;
        } else {
          // With a height given the item goes exactly there, for decorating: on a wall, over water. Without, it rests where someone could stand.
          ground =
            body['z'] === undefined
              ? spot(body)
              : { ...flatSpot(body), z: whole(body, 'z', -128, 127, 'The height') };
          whereText = `${ground.x}, ${ground.y}`;
        }
        if (body['fixed'] === true && !ground)
          throw new HttpError(400, 'Only an item on the ground can be scenery.');

        const made: ItemRecord[] = [];
        // The kind it is known by afterwards: none for a plain item, or one that is every item of its graphic.
        const madeAs = kindName === undefined ? undefined : ctx.scripts.named(kindName)?.kind;
        // Stackable things join a stack already in the container if one has room, as they would if dropped on it.
        const stack =
          stackable && into
            ? world.items.childrenOf(into.serial).find(
                (other) =>
                  other.itemId === itemId &&
                  other.hue === hue &&
                  // A pile of quest items, or of infused or exceptional things, takes nothing plain into it, as in the game;
                  // nor does one of another kind that looks the same.
                  other.data?.kind === madeAs &&
                  !other.data?.questItem &&
                  other.data?.props?.['quality'] === undefined &&
                  other.data?.infused === undefined &&
                  other.amount + amount <= MAX_STACK,
              )
            : undefined;
        if (stack) {
          world.items.setAmount(stack, stack.amount + amount);
          announceItem(world, stack);
          made.push(stack);
        }
        for (let i = 0; !stack && i < (stackable ? 1 : amount); i++) {
          const place = into
            ? {
                kind: 'container' as const,
                parent: into.serial,
                x: 44 + Math.floor(Math.random() * 100),
                y: 65 + Math.floor(Math.random() * 60),
              }
            : { kind: 'world' as const, ...(ground ?? spot(body)) };
          // A kind is made as the scripts make it (its name, its own set-up: charges, uses), then given the hue asked for.
          const item = kind
            ? ctx.scripts.createItem(kind.key, place, stackable ? amount : 1)
            : world.items.create(itemId, place, stackable ? amount : 1, hue);
          if (!item) throw new HttpError(500, `The scripts could not make a ${kind?.name}.`);
          if (body['hue'] !== undefined && item.hue !== hue) world.items.setHue(item, hue);
          if (body['fixed'] === true) {
            item.fixed = true;
            world.changes.item(item);
          }
          announceItem(world, item);
          made.push(item);
        }
        if (made[0]) refreshOwner(made[0]);
        const what = `${stackable && amount > 1 ? `${amount} of ` : made.length > 1 ? `${made.length} of ` : ''}item 0x${itemId.toString(16)}`;
        return {
          message: `Made ${what} at ${whereText}${body['fixed'] === true ? ', as scenery' : ''}.`,
          data: { serials: made.map((item) => item.serial) },
        };
      },
    },

    // Things a character had at a moment the journal has, made anew (new serials) in their pack or bank.
    // What is still in the world is refused: moving it back is the way, or there would be two.
    '/api/characters/recreate': {
      sensitive: true,
      run: async (body, admin) => {
        const { record, mobile } = character({ serial: body['serial'] });
        const moment = await momentAsked(body['at']);
        const wanted = body['items'];
        if (
          !Array.isArray(wanted) ||
          wanted.length === 0 ||
          wanted.length > 100 ||
          !wanted.every((one) => Number.isInteger(one))
        )
          throw new HttpError(
            400,
            'Say which things: "items", 1 to 100 serials as the look back shows them.',
          );
        const looked = await lookedBack(record.serial, moment.seq);
        const found = new Map<number, { item: LookedItem; within: number | undefined }>();
        const walk = (items: readonly LookedItem[], within: number | undefined): void => {
          for (const item of items) {
            found.set(item.serial, { item, within });
            walk(item.contents, item.serial);
          }
        };
        walk(looked.items, undefined);
        if (looked.bank) walk([looked.bank], undefined);
        for (const house of looked.houses) walk(house.items, undefined);
        const chosen = new Set(wanted as number[]);
        const problems: string[] = [];
        for (const serial of chosen) {
          const hit = found.get(serial);
          if (!hit)
            problems.push(
              `0x${serial.toString(16)} was not with ${record.name}, in their bank or in their houses then`,
            );
          else if (world.items.get(serial))
            problems.push(
              `0x${serial.toString(16)} (${nameOf(hit.item.itemId)}) is still in the world, ${nowOf(serial) ?? ''}: move it back instead`,
            );
        }
        if (problems.length) throw new HttpError(409, `${problems.join('; ')}.`);
        // One chosen inside another chosen comes with it.
        const insideChosen = (serial: number): boolean => {
          for (let up = found.get(serial)?.within; up !== undefined; up = found.get(up)?.within)
            if (chosen.has(up)) return true;
          return false;
        };
        const into =
          body['bank'] === true
            ? ctx.trade.bankBox(record)
            : world.items.equippedOn(record.serial, Layer.backpack);
        if (!into) throw new HttpError(400, `${record.name} has no pack to put them in.`);
        if (body['bank'] === true) mobile?.client?.send(wornItem(into));
        const made: { from: number; serial: number; itemId: number; amount: number }[] = [];
        const skipped: number[] = [];
        const make = (item: LookedItem, parent: number, x: number, y: number): ItemRecord => {
          const copy = world.items.create(
            item.itemId,
            { kind: 'container', parent, x, y },
            item.amount,
            item.hue,
          );
          if (item.data) {
            // Made anew in a pack, not where it was: no longer locked down or secure in a house.
            const {
              lockedDown: _locked,
              secure: _secure,
              ...data
            } = JSON.parse(item.data) as ItemData & { lockedDown?: unknown; secure?: unknown };
            if (Object.keys(data).length) world.items.setData(copy, data);
          }
          made.push({
            from: item.serial,
            serial: copy.serial,
            itemId: copy.itemId,
            amount: copy.amount,
          });
          for (const inner of item.contents) {
            // What is still in the world stays where it is.
            if (world.items.get(inner.serial)) skipped.push(inner.serial);
            else make(inner, copy.serial, inner.x, inner.y);
          }
          announceItem(world, copy);
          return copy;
        };
        for (const serial of chosen) {
          if (insideChosen(serial)) continue;
          const { item } = found.get(serial)!;
          make(
            item,
            into.serial,
            44 + Math.floor(Math.random() * 100),
            65 + Math.floor(Math.random() * 60),
          );
        }
        refreshOwner(into);
        const when = new Date(moment.at).toISOString();
        world.events.emit('items.recreated', {
          character: record.serial,
          name: record.name,
          moment: when,
          bank: body['bank'] === true,
          items: made,
          by: admin,
        });
        return {
          message: `Made ${made.length} ${made.length === 1 ? 'thing' : 'things'} anew in ${record.name}'s ${body['bank'] === true ? 'bank' : 'pack'}, as they were at ${saidMoment(when)}${skipped.length ? `; ${skipped.length} inside them still in the world were left where they are` : ''}.`,
          data: { items: made },
        };
      },
    },

    '/api/items/delete': {
      run: (body) => {
        /** Refuses what may not be deleted: a pack or bank box, part of a building, a thing in someone's hand. */
        const check = (item: ItemRecord): void => {
          const place = item.place;
          if (
            place.kind === 'equipped' &&
            (place.layer === Layer.backpack || place.layer === Layer.bank) &&
            world.characters.has(place.parent)
          ) {
            throw new HttpError(
              400,
              "A character's pack and bank box cannot be deleted; delete what is in them.",
            );
          }
          if (world.isFixture?.(item))
            throw new HttpError(
              400,
              'That is part of a building. Demolish the house, or remove a door with [clear in the game.',
            );
          if (place.kind === 'held')
            throw new HttpError(409, 'A player is holding that item right now.');
        };
        const remove = (item: ItemRecord): string => {
          check(item);
          const inside = world.items.childrenOf(item.serial).length;
          const root = world.items.rootOf(item);
          const owner = root?.kind === 'mobile' ? world.mobiles.get(root.serial) : undefined;
          removeItem(world, item);
          if (owner?.client) sendStatus(world, owner);
          return `Deleted item 0x${item.itemId.toString(16)}${pileOf(item) > 1 ? ` (${pileOf(item)})` : ''}${inside > 0 ? ` and the ${inside} ${inside === 1 ? 'thing' : 'things'} in it` : ''}.`;
        };
        // Several at once, to take back what was just laid: ones already gone are passed over.
        const several = body['serials'];
        if (several !== undefined) {
          if (
            !Array.isArray(several) ||
            several.length === 0 ||
            several.length > MAX_FILL ||
            !several.every((serial) => typeof serial === 'number')
          ) {
            throw new HttpError(400, `"serials" must be a list of 1 to ${MAX_FILL} item serials.`);
          }
          const found = several
            .map((serial) => world.items.get(serial as number))
            .filter((item): item is ItemRecord => item !== undefined);
          // All of them or none: one that may not be deleted is said before anything is gone.
          for (const item of found) check(item);
          let gone = 0;
          for (const item of found) {
            // One inside another on the list went with it.
            if (world.items.get(item.serial) !== item) continue;
            remove(item);
            gone++;
          }
          return `Deleted ${gone} ${gone === 1 ? 'item' : 'items'}.`;
        }
        return remove(itemNamed(body['serial']));
      },
    },

    // ---- decorating: what lies on the ground, moved and changed where it lies ----

    '/api/items/move': {
      run: (body) => {
        const item = decoration(body['serial']);
        const from = item.place as { kind: 'world'; map: number; x: number; y: number; z: number };
        const map = world.map(from.map);
        const step = (key: string): number =>
          body[key] === undefined ? 0 : whole(body, key, -32, 32, `"${key}"`);
        // Either to a spot, or by so many tiles from where it is.
        const to =
          body['x'] !== undefined
            ? {
                x: flatSpot(body).x,
                y: flatSpot(body).y,
                z: body['z'] === undefined ? from.z : whole(body, 'z', -128, 127, 'The height'),
              }
            : { x: from.x + step('dx'), y: from.y + step('dy'), z: from.z + step('dz') };
        if (to.x < 0 || to.y < 0 || to.x >= map.width || to.y >= map.height)
          throw new HttpError(400, 'That would put it off the edge of the map.');
        if (to.z < -128 || to.z > 127) throw new HttpError(400, 'Heights run from -128 to 127.');
        if (to.x === from.x && to.y === from.y && to.z === from.z)
          throw new HttpError(
            400,
            'Say where to: "x" and "y", or how far with "dx", "dy" and "dz".',
          );
        moveGroundItem(world, item, { map: from.map, ...to });
        return {
          message: `Moved item 0x${item.itemId.toString(16)} to ${to.x}, ${to.y} at height ${to.z}.`,
          data: to,
        };
      },
    },

    '/api/items/change': {
      run: (body) => {
        const item = decoration(body['serial']);
        const said: string[] = [];
        if (body['itemId'] !== undefined) {
          const itemId = whole(body, 'itemId', 1, 0xffff, 'The item graphic');
          if (world.items.childrenOf(item.serial).length > 0)
            throw new HttpError(400, 'That holds things. Empty it before changing what it is.');
          world.items.setItemId(item, itemId);
          said.push(`graphic 0x${itemId.toString(16)}`);
        }
        if (body['hue'] !== undefined) {
          item.hue = whole(body, 'hue', 0, 0xffff, 'The hue');
          said.push(item.hue === 0 ? 'its own colours' : `hue ${item.hue}`);
        }
        if (body['fixed'] !== undefined) {
          if (typeof body['fixed'] !== 'boolean')
            throw new HttpError(400, '"fixed" must be true or false.');
          if (body['fixed']) item.fixed = true;
          else delete item.fixed;
          said.push(body['fixed'] ? 'fixed in place as scenery' : 'loose again');
        }
        if (said.length === 0)
          throw new HttpError(400, 'Say what to change: "itemId", "hue" or "fixed".');
        if (!item.transient) world.changes.item(item);
        announceItem(world, item);
        return {
          message: `Item 0x${item.serial.toString(16)} is now ${said.join(', ')}.`,
          data: { ...describe(item) },
        };
      },
    },

    '/api/items/copy': {
      run: (body) => {
        const item = decoration(body['serial']);
        const from = item.place as { kind: 'world'; map: number; x: number; y: number; z: number };
        if (world.items.childrenOf(item.serial).length > 0)
          throw new HttpError(
            400,
            'That holds things, and what is inside would not be copied. Copy something empty.',
          );
        const map = world.map(from.map);
        const step = (key: string): number =>
          body[key] === undefined ? 0 : whole(body, key, -32, 32, `"${key}"`);
        const to = { x: from.x + step('dx'), y: from.y + step('dy'), z: from.z + step('dz') };
        if (
          to.x < 0 ||
          to.y < 0 ||
          to.x >= map.width ||
          to.y >= map.height ||
          to.z < -128 ||
          to.z > 127
        )
          throw new HttpError(400, 'That would put the copy off the edge of the map.');
        const copy = world.items.create(
          item.itemId,
          { kind: 'world', map: from.map, ...to },
          item.amount,
          item.hue,
        );
        if (item.data) world.items.setData(copy, structuredClone(item.data));
        if (item.fixed) {
          copy.fixed = true;
          world.changes.item(copy);
        }
        announceItem(world, copy);
        return {
          message: `Copied item 0x${item.itemId.toString(16)} to ${to.x}, ${to.y} at height ${to.z}.`,
          data: { serial: copy.serial, ...to },
        };
      },
    },

    '/api/items/fill': {
      run: (body) => {
        const itemId = whole(body, 'itemId', 1, 0xffff, 'The item graphic');
        const hue = body['hue'] === undefined ? 0 : whole(body, 'hue', 0, 0xffff, 'The hue');
        const mapId = mapAsked(body['map']);
        const map = world.map(mapId);
        const corner = (xKey: string, yKey: string) => ({
          x: whole(body, xKey, 0, map.width - 1, `"${xKey}"`),
          y: whole(body, yKey, 0, map.height - 1, `"${yKey}"`),
        });
        const a = corner('x', 'y');
        const b = corner('x2', 'y2');
        const [left, right, top, bottom] = [
          Math.min(a.x, b.x),
          Math.max(a.x, b.x),
          Math.min(a.y, b.y),
          Math.max(a.y, b.y),
        ];
        const tiles = (right - left + 1) * (bottom - top + 1);
        if (tiles > MAX_FILL)
          throw new HttpError(
            400,
            `That is ${tiles} tiles. At most ${MAX_FILL} can be laid at once.`,
          );
        // With a height they all lie level at it; without, each rests where someone could stand, and tiles where nobody could are left bare.
        const level =
          body['z'] === undefined ? undefined : whole(body, 'z', -128, 127, 'The height');
        const made: ItemRecord[] = [];
        for (let y = top; y <= bottom; y++) {
          for (let x = left; x <= right; x++) {
            const z = level ?? world.standableZ(mapId, x, y);
            if (z === undefined) continue;
            const item = world.items.create(itemId, { kind: 'world', map: mapId, x, y, z }, 1, hue);
            if (body['fixed'] === true) {
              item.fixed = true;
              world.changes.item(item);
            }
            announceItem(world, item);
            made.push(item);
          }
        }
        if (made.length === 0)
          throw new HttpError(
            400,
            'Nothing could rest anywhere in that area. Give a height with "z" to lay them level.',
          );
        return {
          message: `Laid ${made.length} of item 0x${itemId.toString(16)} from ${left}, ${top} to ${right}, ${bottom}${body['fixed'] === true ? ', as scenery' : ''}.`,
          data: { serials: made.map((item) => item.serial) },
        };
      },
    },

    '/api/houses/demolish': {
      run: (body) => {
        const house = world.houses.get(typeof body['serial'] === 'number' ? body['serial'] : -1);
        if (!house) throw new HttpError(404, 'There is no such house.');
        // A ship goes down as its own script sinks one, with its tillerman, hold and cannons.
        const boats = world.services.get('boats') as
          | {
              status?(): { ships: { serial: number }[] };
              staff?(serial: number, action: { sink: true }): string | { error: string };
            }
          | undefined;
        if (boats?.staff && boats.status?.().ships.some((ship) => ship.serial === house.serial)) {
          const sunk = boats.staff(house.serial, { sink: true });
          if (typeof sunk !== 'string') throw new HttpError(409, sunk.error);
          return sunk;
        }
        // A house comes down as its owner's demolish brings it down, checks and clean-up alike (the housing script).
        const housing = world.services.get('houses') as
          { demolishForStaff?(house: number): { ok: boolean; text: string } } | undefined;
        if (housing?.demolishForStaff) {
          const done = housing.demolishForStaff(house.serial);
          if (!done.ok) throw new HttpError(409, done.text);
          return done.text;
        }
        houses.demolish(house);
        return `"${house.name}" was demolished.`;
      },
    },

    '/api/houses/owner': {
      run: (body) => {
        const house = world.houses.get(typeof body['serial'] === 'number' ? body['serial'] : -1);
        if (!house) throw new HttpError(404, 'There is no such house.');
        // By serial (`owner`), which is one character's alone; or by name, where only one character has it.
        let owner: CharacterRecord | undefined;
        if (typeof body['owner'] === 'number') {
          owner = world.characters.get(body['owner']);
          if (!owner) throw new HttpError(404, 'There is no such character.');
        } else {
          const wanted = text(body, 'character').toLowerCase();
          const named = wanted
            ? [...world.characters.values()].filter((c) => c.name.toLowerCase() === wanted)
            : [];
          if (named.length === 0)
            throw new HttpError(404, `There is no character called "${text(body, 'character')}".`);
          if (named.length > 1)
            throw new HttpError(
              409,
              `${named.length} characters are called "${named[0]!.name}" (serials ${named.map((c) => c.serial).join(', ')}): say which by its serial, as \`owner\`.`,
            );
          owner = named[0]!;
        }
        world.changeHouse(house.serial, { owner: owner.serial });
        return `"${house.name}" now belongs to ${owner.name}.`;
      },
    },
  };

  // The API's keys and webhooks, which the login service offers too for the API that covers every shard.
  const keys = buildAccessApi({
    access: deps.access,
    webhooks: deps.webhooks,
    privateAddresses: () => !config.hosted,
    api: () => ({ enabled: config.apiPort !== null, host: config.apiHost, port: config.apiPort }),
    eventTypes: () => ctx.scripts.apiEvents(),
    mayGiveUpdate: (admin, asked) => atTop(admin, asked?.staff),
  });
  // The first setup, which the panel walks a new shard's admin through.
  const onboarding = buildOnboardingApi({ ctx, settings, restart: deps.restart });
  // The windows scripts declare previews of, for the panel's Windows page.
  const windows = buildWindowsApi({ ctx });
  // The effects scripts name, for the panel's Effects page and the API.
  const effects = buildEffectsApi({ ctx });
  // Designs captured from the world and stamped down again, and the commands staff may use.
  const designs = buildDesignsApi({ ctx });
  const staffCommands = { '/api/commands': commandsRead(ctx) };
  // Instances, encounters and definitions made on the panel: what other systems build on.
  const support = buildSupportApi({ ctx });
  // Currencies, unlocks and shops: what game modes pay in, hold back and sell.
  const currencies = buildCurrenciesApi({ ctx });
  // The scheduler and calendar: jobs by the clock, seasons, staff's announcements.
  const schedule = buildScheduleApi({ ctx });
  // Timed bans, warnings, each account's history of moderation and the accounts it shares an address with.
  const moderation = buildModerationApi({ ctx, endSessionsOf: deps.endSessionsOf });
  // The help page queue as the Help pages page reads it: assigning, notes, urgent, its history and figures.
  const helpPages = buildPagesApi({ ctx });
  // The layout checker's findings for them.
  const windowChecks = buildWindowChecksApi({ ctx });
  // The live map's patch looked at: the creatures there with their serials, your own character, the items lying there.
  const travelMap = buildTravelMapApi({ ctx });
  // Access levels: made, changed, ordered and deleted on the panel, with what each may do.
  const levels = buildLevelsApi({ ctx });
  // A shard's setup in a file, and another's taken in: settings, access levels, scripts' setup, webhooks.
  const transfer = buildSettingsTransferApi({ ctx, settings, access: deps.access });
  // Update now: on a shard of its own, its Owner's.
  const updateApi = buildUpdateApi({
    ctx,
    // Made here only where the server did not give one: tests' shards, and an api built without a world's settings.
    selfUpdate:
      deps.selfUpdate ??
      new SelfUpdate({ root: ROOT, dataDir: config?.dataDir ?? join(ROOT, 'server', 'data') }),
    countdown,
    backup: async () => {
      const done = await actions['/api/backup']!.run({ forUpdate: true }, 'the update');
      return typeof done === 'string' ? done : done.message;
    },
    exitForUpdate: deps.exitForUpdate,
  });
  return {
    reads: {
      ...reads,
      ...keys.reads,
      ...onboarding.reads,
      ...windows.reads,
      ...windowChecks.reads,
      ...effects.reads,
      ...designs.reads,
      ...staffCommands,
      ...support.reads,
      ...currencies.reads,
      ...schedule.reads,
      ...travelMap.reads,
      ...moderation.reads,
      ...helpPages.reads,
      ...levels.reads,
      ...transfer.reads,
      ...updateApi.reads,
    },
    // Whatever is done may change what /api/world shows: its kept answers are forgotten first.
    actions: Object.fromEntries(
      Object.entries({
        ...actions,
        ...keys.actions,
        ...onboarding.actions,
        ...windows.actions,
        ...effects.actions,
        ...designs.actions,
        ...support.actions,
        ...currencies.actions,
        ...schedule.actions,
        ...moderation.actions,
        ...helpPages.actions,
        ...levels.actions,
        ...transfer.actions,
        ...updateApi.actions,
      }).map(([path, action]) => [
        path,
        {
          ...action,
          run: (body: Body, admin: string, asked?: Asked) => {
            forgetWorldRead();
            const done = action.run(body, admin, asked);
            // What was read while it was being done is forgotten too: the decoration's count is kept for long.
            return done instanceof Promise ? done.finally(forgetWorldRead) : done;
          },
        },
      ]),
    ),
  };
}
