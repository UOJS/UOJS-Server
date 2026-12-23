import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { addressList } from './admin/client-address.ts';
import { join, resolve } from 'node:path';
import { AccountStore, type ModerationEntry } from './accounts/account-store.ts';
import { Moderation } from './accounts/moderation.ts';
import { systemMessage } from './network/outgoing/world.ts';
import { AccountSecurity, plainAddress, worldFirewall } from './accounts/security.ts';
import { AccountClashError, LoginServiceClient } from './accounts/login-service-client.ts';
import { buildApi } from './admin/admin-api.ts';
import { DailyRestart, RestartCountdown } from './admin/restarts.ts';
import { PanelRequests } from './admin/panel-requests.ts';
import { settleOnboarding } from './admin/onboarding.ts';
import { StaffChannel } from './admin/staff-channel.ts';
import { ScriptSystem, scriptsPath } from './scripting/runtime.ts';
import { SitePackages, packageSite } from './scripting/site-packages.ts';
import { AdminServer, PanelMemory } from './admin/admin-server.ts';
import { AuditLog, Metrics } from './admin/history.ts';
import { ApiAccess } from './api/access.ts';
import { ApiServer } from './api/api-server.ts';
import { WebhookSender } from './api/webhooks.ts';
import type { UpdateChecker } from './updates.ts';
import type { ReachChecker } from './reach.ts';
import { SelfUpdate } from './self-update.ts';
import { ROOT } from './version.ts';
import { ConfigStore } from './admin/settings.ts';
import { clientDataDir, validateConfig, type Config } from './config.ts';
import { StaffRoles, worldRoles } from './accounts/staff-roles.ts';
import { existsSync, readFileSync } from 'node:fs';
import { writeSettingsFile } from './settings-file.ts';
import { createLogger } from './log.ts';
import { Connection, type ServerContext } from './network/connection.ts';
import { buildHandlers } from './network/handlers/index.ts';
import { importJsonSave } from './storage/json-import.ts';
import { CHECKPOINT_EVERY_MS, SCHEMA_VERSION, SqliteStore } from './storage/sqlite-store.ts';
import { COPIES_WAITING_FILE, backupsDir, listBackups, restoreIfAsked } from './storage/backups.ts';
import { BackupCopies, backupCopyId } from './storage/backup-copies.ts';
import { DiskWatch, SaveTrouble, isDiskFull } from './storage/disk-space.ts';
import { BATCH_MS, Journal } from './storage/journal.ts';
import { reportStorageError, scheduleMaintenance } from './storage/maintenance.ts';
import { EraChangeError, eraChangeProblem, eraOf, type EraKey } from './world/eras.ts';
import { loadClientData } from './world/map-loader.ts';
import { loadMetrics, useClientMetrics } from './world/client-metrics.ts';
import { havenProblem } from './world/haven.ts';
import { maginciaProblem } from './world/magincia.ts';
import { realClock } from '@uojs/protocol';
import { loadEngine } from './engines.ts';
import { loadContent } from './world/content.ts';
import { GameLoop, namedLoop } from './world/game-loop.ts';
import { CpuRecorder } from './cpu-profile.ts';
import { PROFILER_STORE, Profiler, describeSlow, profilerSettings } from './profiler.ts';
import { leaveWorld, lingerers } from './world/departure.ts';
import { isDoor } from './world/doors.ts';
import { HouseSystem } from './world/houses.ts';
import { teleport } from './network/handlers/movement.ts';
import { trackGroundTime } from './world/decay.ts';
import { SkillUseSystem } from './world/skill-use.ts';
import { rankChanged } from './world/hiding.ts';
import { holdInBothHands } from './world/inventory.ts';
import type { Mobile } from './world/mobile.ts';
import { World } from './world/world.ts';
import { lockWorld } from './storage/world-lock.ts';

/** Takes the staff roles out of a config file, once they are kept with the world. */
function forgetStaffInFile(path: string): void {
  if (!existsSync(path)) return;
  const saved = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  if (!('staffAccounts' in saved)) return;
  delete saved['staffAccounts'];
  writeSettingsFile(path, saved);
}

/** The colour a restart's warnings are told in: red, to be seen among the rest. */
const COUNTDOWN_HUE = 0x22;

/** Says something to every player in the game, as a restart's countdown warns them. */
function tellPlayers(ctx: Pick<ServerContext, 'sessions'>, text: string): void {
  for (const conn of ctx.sessions.values())
    if (conn.mobile) conn.send(systemMessage(text, COUNTDOWN_HUE));
}

/** Where the world keeps which login service the shard last joined. */
const LOGIN_SERVICE_STORE = '~login-service';

/** A flush slower than this is worth knowing about: it is a pause every player feels. */
const SLOW_FLUSH_MS = 50;
/** How long the last save before stopping waits to try again where it failed. */
const LAST_SAVE_RETRY_MS = 60_000;
/** How often a character in the world is written for its time played alone. */
const PLAYED_WRITE_MS = 60_000;
/** How long a player banned while in the game has to read why, before they are put out of it; and the colour it is told in. */
const BANNED_TOLD_MS = 5_000;
const BANNED_HUE = 0x22;

export interface ServerOptions {
  /** The file settings changed in the admin panel are saved to. Without one they last until the server stops. */
  configPath?: string;
  /** Lets the admin panel stop the server. Whoever starts the server decides what stopping means. */
  onShutdown?: () => void;
  /** Lets the admin panel restart the server, as after a setting that is read when it starts. */
  onRestart?: () => void;
  /**
   * Its last save before stopping failed, and is tried again in `retryMs`: told each time, so a
   * login service stopping it waits rather than ends it (main.ts tells it over the channel).
   */
  onLastSaveFailed?: (reason: string, retryMs: number) => void;
  /** Run by a login service (login/shard-manager.ts), which starts it again from its own panel. */
  runByService?: boolean;
  /** Looks for newer versions of UOJS. Without one, none are looked for. */
  updates?: UpdateChecker;
  /** Asks uojs.dev whether players can reach the shard's port. Made for the server where none is given. */
  reach?: ReachChecker;
  /** Updates UOJS from the panel, kept across a restart in the process (main.ts). Made for the server where none is given. */
  selfUpdate?: SelfUpdate;
  /**
   * Saves and stops the server, and ends the process to be started again on the files as an update
   * left them. Without it, an update from the panel is left for a start by hand.
   */
  onExitForUpdate?: () => void;
}

export class UoServer {
  private readonly server: Server;
  private readonly connections = new Set<Connection>();
  /** Every socket still open, those of connections that were ended and are still sending what was left included. */
  private readonly sockets = new Set<Socket>();
  private timers: (() => void)[] = [];
  /** The web admin panel, when one is configured. */
  admin: AdminServer | undefined;
  /** The API for outside applications, when one is configured. */
  api: ApiServer | undefined;
  /** API keys and webhooks. */
  readonly access: ApiAccess;
  readonly webhooks: WebhookSender;
  /** Update now: how the last went, and the run under way. */
  private readonly selfUpdate: SelfUpdate;
  private readonly audit: AuditLog;
  private readonly metrics: Metrics;
  /** What the panel and the API can show and do. */
  readonly actions: ReturnType<typeof buildApi>;
  readonly packages: SitePackages;
  /** Where every panel and API request is run, whoever passes it on: this shard's panel and API, or the login service's. */
  readonly requests: PanelRequests;

  /** The settings as the admin panel edits them. */
  readonly settings: ConfigStore;
  /** A restart or shutdown counting down, with players warned as it comes. */
  readonly countdown: RestartCountdown;
  readonly daily: DailyRestart;
  /** The room left on the drive the world is on. */
  readonly disk: DiskWatch;
  /** Saves that fail, said in words. */
  readonly saveTrouble: SaveTrouble;
  /** Each backup's copy in a second folder. */
  readonly backupCopies: BackupCopies;

  readonly ctx: ServerContext;
  readonly store: SqliteStore;
  private readonly options: ServerOptions;
  /** Gives back the world's folder, which this server took as it started (storage/world-lock.ts). */
  private unlockWorld: () => void = () => undefined;

  private constructor(ctx: ServerContext, store: SqliteStore, options: ServerOptions) {
    this.ctx = ctx;
    this.store = store;
    this.options = options;
    this.server = createServer((socket) => this.accept(socket));
    this.settings = new ConfigStore(ctx.config, options.configPath, (key) =>
      this.settingChanged(key),
    );
    const { config, world, log } = ctx;
    this.audit = new AuditLog(join(config.dataDir, 'logs', 'admin-activity.log'), log, (entry) =>
      world.events.emit('admin.action', { ...entry }),
    );
    this.metrics = new Metrics(ctx);
    // The room left on the world's drive, warned of before it runs out.
    this.disk = new DiskWatch({
      dir: config.dataDir,
      limitMb: () => config.diskSpaceWarnMb,
      newestBackupBytes: () => listBackups(config.dataDir)[0]?.bytes ?? null,
      // A hosted shard's drive is its host's: where it is, is not said.
      low: (state) =>
        world.events.emit('server.disk-low', {
          freeMb: state.freeMb,
          totalMb: state.totalMb,
          limitMb: state.limitMb,
          why: state.why,
          backupMb: state.backupMb,
          ...(config.hosted ? {} : { path: state.path }),
        }),
      log,
    });
    this.saveTrouble = new SaveTrouble(log, (data) =>
      world.events.emit('server.save-failed', data),
    );
    // Each backup copied to a second folder, where one is set.
    const copyId = backupCopyId(config.dataDir);
    this.backupCopies = new BackupCopies({
      dir: () => config.backupCopyDir,
      name: () => config.serverName,
      id: () => copyId,
      keep: () => config.backupsToKeep,
      log,
      // A hosted shard's folders are its host's: only which backup is said.
      failed: (outcome) =>
        world.events.emit('server.backup-copy-failed', {
          file: outcome.file,
          ...(config.hosted ? {} : { folder: outcome.to ?? null, problem: outcome.problem ?? '' }),
        }),
      // Copies that failed or were cut short by a stop, tried again from here.
      pendingFile: join(config.dataDir, COPIES_WAITING_FILE),
      backupsDir: backupsDir(config.dataDir),
    });
    store.afterBackup = (file) => {
      void this.backupCopies.copy(file);
      // A backup takes room: the drive is read again.
      void this.disk.check(true);
    };
    // Kept by the backups folder till its copy is made.
    store.holds = (file) => this.backupCopies.holds(file);
    // The world as it was before a restore, kept before there was anyone to copy it: copied now.
    // Copies still waiting from before the server last stopped are tried again with it.
    if (ctx.restoredFrom?.kept)
      void this.backupCopies.copy(join(backupsDir(config.dataDir), ctx.restoredFrom.kept));
    else if (this.backupCopies.waiting().length > 0) void this.backupCopies.resume();
    // Slow work is said in the log and announced, for the panel, the API and webhooks.
    if (ctx.profiler)
      ctx.profiler.onSlow = (entry) => {
        log.warn(describeSlow(entry));
        world.events.emit(entry.kind === 'stall' ? 'server.stall' : `server.slow-${entry.kind}`, {
          ...entry,
        });
      };
    // A restart or shutdown with warning, and the daily restart, which counts down the same way.
    this.countdown = new RestartCountdown({
      restart: options.onRestart,
      shutdown: options.onShutdown,
      tell: (text) => tellPlayers(ctx, text),
      emit: (type, data) => world.events.emit(type, data),
      log,
      // Never down with a world that cannot be saved: saved first, and put off while that fails.
      saveFirst: () =>
        ctx.save().then(
          () => {
            this.saveTrouble.saved();
            return null;
          },
          (error: unknown) => {
            this.saveTrouble.failed(error);
            return this.saveTrouble.failing?.message ?? String(error);
          },
        ),
      saveFailing: () => this.saveTrouble.failing?.message ?? null,
    });
    this.daily = new DailyRestart({
      countdown: this.countdown,
      settings: () => config,
      players: () => [...ctx.sessions.values()].filter((conn) => conn.mobile).length,
      log,
    });
    this.access = new ApiAccess(join(config.dataDir, 'api.json'));
    // On a shard a host runs for a customer the machine is the host's: nothing is sent to it or its network.
    this.webhooks = new WebhookSender(this.access, world.events, log, () => !config.hosted);
    this.packages = new SitePackages({
      dataDir: config.dataDir,
      scriptsDir: () => scriptsPath(config.scriptsDir),
      era: () => world.era,
      site: packageSite(),
      hosted: config.hosted,
      reload: () => ctx.scripts.load(scriptsPath(config.scriptsDir)),
      emit: (type, data) => world.events.emit(type, data),
      warn: (message) => log.warn(message),
    });
    this.selfUpdate =
      options.selfUpdate ?? new SelfUpdate({ root: ROOT, dataDir: resolve(config.dataDir) });
    this.actions = buildApi({
      ctx,
      store,
      settings: this.settings,
      metrics: this.metrics,
      audit: this.audit,
      access: this.access,
      webhooks: this.webhooks,
      // Script packages from uojs.dev's Resources.
      packages: this.packages,
      startedAt: Date.now(),
      endSessionsOf: (account, except) => this.admin?.endSessionsOf(account, except),
      shutdown: options.onShutdown,
      restart: options.onRestart,
      runByService: options.runByService === true,
      updates: options.updates,
      reach: options.reach,
      selfUpdate: this.selfUpdate,
      exitForUpdate: options.onExitForUpdate,
      countdown: this.countdown,
      daily: this.daily,
      storage: { disk: this.disk, saveTrouble: this.saveTrouble, copies: this.backupCopies },
    });
    this.requests = new PanelRequests(ctx, this.actions, this.audit, (account) =>
      this.admin?.endSessionsOf(account),
    );
    ctx.panel = this.requests;
    ctx.staff = new StaffChannel(ctx, this.actions, this.audit);
    world.departNow = (mobile) => leaveWorld(ctx, mobile, mobile.lingering?.account ?? '');
    ctx.accounts.announce = (type, account) =>
      world.events.emit(type, { account: account.username });
    // An account deleted on the login service from another shard: its panel sessions and staff role here go too.
    ctx.accountGone = (username) => {
      this.admin?.endSessionsOf(username);
      if (ctx.roles.levelOf(username) > 0) ctx.roles.set(username, '');
    };
    log.onProblem((entry) => world.events.emit('log', { ...entry }));
  }

  /** Makes a setting changed on the running server take effect. */
  private settingChanged(key: keyof Config): void {
    const { config, log } = this.ctx;
    this.ctx.world.events.emit('settings.changed', { setting: key });
    if (key === 'logLevel') log.setLevel(config.logLevel);
    if (key === 'scriptsDir' || key === 'gameScriptsDir')
      void this.ctx.scripts.load(scriptsPath(config.scriptsDir));
    if (key === 'contentDir') {
      // Read at once, as Reload content does, with the scripted creatures laid over it again.
      const { world } = this.ctx;
      world.content = loadContent(config.contentDir, log, world.haven, world.maginciaOnMap);
      this.ctx.scripts.apply();
    }
    if ((key === 'saveIntervalMs' || key === 'backupIntervalMinutes') && this.timers.length > 0)
      this.armTimers();
    // Warned against the new limit at once.
    if (key === 'diskSpaceWarnMb' && this.timers.length > 0) void this.disk.check(true);
    // Waited for from now as it is set, once the server is listening; a daily countdown under way
    // for the old time is called off.
    if ((key === 'dailyRestart' || key === 'dailyRestartWarnMinutes') && this.timers.length > 0)
      this.daily.changed();
  }

  static async create(config: Config, options: ServerOptions = {}): Promise<UoServer> {
    validateConfig(config);
    // The server changes its settings while it runs, so it works on its own copy.
    config = { ...config };
    const log = createLogger(config.logLevel, {
      dir: join(config.dataDir, 'logs'),
    });
    const world = new World(config.maps);
    world.trouble = (what, error) =>
      log.error(
        `${what}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );

    // One server to a world: a second one on it is refused here, before it changes anything.
    // A server that fails to start leaves the lock behind, and it is taken over as its process is gone.
    const unlockWorld = lockWorld(config.dataDir);
    // A restore asked for while the server last ran is done before the world is opened.
    const restoredFrom = await restoreIfAsked(config.dataDir, log, SCHEMA_VERSION);
    const store = SqliteStore.open(join(config.dataDir, 'world.db'));
    if (store.isNew) log.info(`new world database made at version ${SCHEMA_VERSION}`);
    if (store.upgrade) {
      const { from, to, steps, copy } = store.upgrade;
      log.info(
        `world database upgraded from version ${from} to ${to}${copy ? `; the world as it was is kept in ${copy}` : ''}`,
      );
      for (const step of steps) log.info(`  migration ${step}`);
    }
    let accountRecords = store.load(world);
    // A row damaged outside the server is left out, kept as it was, and listed for staff; the rest loads.
    for (const [what, { message }] of store.unsaved) log.error(`loading: ${what} ${message}`);
    if (store.swept.items + store.swept.corpses > 0)
      log.warn(
        `cleared from the world database: ${store.swept.items} ${store.swept.items === 1 ? 'thing' : 'things'} in containers that no longer exist or worn by characters who no longer exist, ${store.swept.corpses} ${store.swept.corpses === 1 ? "corpse's record" : "corpses' records"} with no corpse`,
      );
    try {
      accountRecords = importJsonSave(config.dataDir, world, store, log) ?? accountRecords;
    } catch (error) {
      store.close();
      throw error;
    }
    const rehanded = holdInBothHands(world);
    if (rehanded > 0)
      log.info(
        `${rehanded} ${rehanded === 1 ? 'weapon' : 'weapons'} for both hands, held in one, put in both; any shield held beside one is in its owner's pack`,
      );
    // The change journal: what changed, a minute at a time, so the world can be started from any minute it keeps.
    const journal = config.journalHours > 0 ? Journal.open(config.dataDir) : undefined;
    if (journal) store.startJournal(journal);
    // The world is written to disk on a thread of the store's own: the game only gathers what changed, and never waits for the disk.
    // Trouble found while starting is announced once the server has started, when webhooks and the login service listen.
    let started = false;
    const checkpointTrouble: string[] = [];
    const stopWatching = world.events.subscribe((event) => {
      if (event.type !== 'server.started' || started) return;
      started = true;
      stopWatching();
      // After the start is told: emitted from within its own telling, they would come before it.
      queueMicrotask(() => {
        for (const reason of checkpointTrouble.splice(0))
          world.events.emit('server.checkpoints', { reason });
      });
    });
    store.writeApart(CHECKPOINT_EVERY_MS, (why) => {
      log.warn(`${why}; it is saved on the game's own thread instead, until the shard restarts`);
      if (started) world.events.emit('server.checkpoints', { reason: why });
      else checkpointTrouble.push(why);
    });
    const accounts = new AccountStore(
      accountRecords,
      (account) => world.changes.account(account),
      (account) => world.changes.accountDeleted(account),
    );
    log.info(`the world is in ${eraOf(world.era).name}`);
    // The client's files are read once the world's era is known: an era may have a folder of its own.
    const clientData = clientDataDir(config, world.era);
    if (clientData.dir) {
      if (clientData.era)
        log.info(
          `client data read from ${clientData.dir}, the folder given for ${eraOf(clientData.era).name}`,
        );
      loadClientData(world, clientData.dir, log);
      // The widths of the client's fonts and the sizes of its art, that windows are laid out by: kept beside the shard's data, made again when the files change.
      useClientMetrics(
        loadMetrics(clientData.dir, join(config.dataDir, 'client-metrics.json'), log),
      );
    } else log.warn('uoDataDir is not set; movement will not be collision-checked');
    // Which Haven the map has decides what of ServUO's is placed on its island, so the content is read after the map.
    // So for Magincia, where the map tells (magincia.ts); the era decides the rest.
    world.content = loadContent(config.contentDir, log, world.haven, world.maginciaOnMap);
    const havenWarning = havenProblem(world.havenOnMap, world.era);
    if (havenWarning) log.warn(havenWarning);
    const maginciaWarning = maginciaProblem(world.maginciaOnMap, world.era);
    if (maginciaWarning) log.warn(maginciaWarning);
    log.info(
      `world loaded: ${accounts.size} accounts, ${world.characters.size} characters, ${world.items.size} items, ${world.savedCreatures?.length ?? 0} creatures, ${world.spawners.size} spawners, ${world.houses.size} houses and ships`,
    );

    // What is taking the server's time: measured from here on, by label (profiler.ts).
    const profiler = new Profiler();
    profiler.settings = profilerSettings(world.scriptData.get(PROFILER_STORE)?.get('settings'));
    world.events.measure = (label, run) => profiler.measure(label, run);
    // Time played is counted into each character in the world at every save, so a crash loses none of
    // it; a character is written for it at least once a minute (more often whenever anything else changes).
    const playedWritten = new Map<number, number>();
    const countPlayed = (now: number): void => {
      for (const mobile of world.players) {
        if (world.characters.get(mobile.serial) !== mobile.record) continue;
        if (now <= mobile.enteredAt) continue;
        mobile.record.playedMs = (mobile.record.playedMs ?? 0) + (now - mobile.enteredAt);
        mobile.enteredAt = now;
        if (now - (playedWritten.get(mobile.serial) ?? 0) < PLAYED_WRITE_MS) continue;
        playedWritten.set(mobile.serial, now);
        world.changes.character(mobile.serial);
      }
    };
    store.measure = (run) => profiler.measure('save', run);
    const save = async (): Promise<void> => {
      // The loop is made below; nothing saves before it is.
      profiler.measure('save: time played', () => countPlayed(loop.now()));
      const { heldMs, parts: spent, counts: wrote } = await store.saveApart(world);
      // What could not be written for what it is: everything else was, it is tried again at every
      // save, and each is said once.
      for (const { what, message } of store.newlyUnsaved.splice(0)) {
        log.error(
          `saving: ${what} could not be saved, and is tried again at every save: ${message}`,
        );
        world.events.emit('server.unsaved', { what, message });
      }
      if (heldMs > SLOW_FLUSH_MS) {
        // Where the time went, and how much was written: what a slow save is to be looked at by.
        const parts = Object.entries(spent)
          .filter(([, ms]) => ms >= 1)
          .map(([part, ms]) => `${part} ${ms.toFixed(0)}`)
          .join(', ');
        const counts = Object.entries(wrote)
          .filter(([, n]) => n > 0)
          .map(([what, n]) => `${n} ${what}`)
          .join(', ');
        log.warn(
          `saving held the game for ${heldMs.toFixed(0)} ms${parts ? ` (${parts} ms)` : ''}${counts ? `, writing ${counts}` : ''}`,
        );
      }
    };
    // The game's clock runs on from where it stood when the server last stopped.
    const loop = new GameLoop(
      realClock,
      config.tickMs,
      (error) =>
        log.error(
          `game loop: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
        ),
      world.savedClockMs,
    );
    loop.profile = profiler;
    loop.spreads = true;
    // The game's engines are scripts: each is read from the scripts folders as the server starts, the shard's own first.
    const engineFolders = [scriptsPath(config.scriptsDir), scriptsPath(config.gameScriptsDir)];
    const engine = <Module>(name: string): Promise<Module> =>
      loadEngine<Module>(name, engineFolders);
    const { NpcSystem } = await engine<typeof import('../scripts/game/engines/npcs.ts')>('npcs');
    const { CombatSystem } =
      await engine<typeof import('../scripts/game/engines/combat.ts')>('combat');
    const { AfflictionSystem } =
      await engine<typeof import('../scripts/game/engines/afflictions.ts')>('afflictions');
    const { MagicSystem } =
      await engine<typeof import('../scripts/game/engines/magic.ts')>('magic');
    const { CorpseSystem } =
      await engine<typeof import('../scripts/game/engines/corpses.ts')>('corpses');
    const { TradeSystem } =
      await engine<typeof import('../scripts/game/engines/trade.ts')>('trade');
    // Each engine's timers are called after it, for the profiler ("timer combat").
    const npcs = new NpcSystem(world, namedLoop(loop, 'creatures'));
    const combat = new CombatSystem(world, namedLoop(loop, 'combat'), npcs);
    npcs.combat = combat;
    const afflictions = new AfflictionSystem(world, namedLoop(loop, 'afflictions'), combat);
    const magic = new MagicSystem(world, namedLoop(loop, 'magic'), combat, afflictions);
    const scripts = new ScriptSystem({
      world,
      loop: namedLoop(loop, 'scripts'),
      npcs,
      combat,
      afflictions,
      log,
      teleport: (mobile, to) => teleport(world, mobile, to),
      gameDir: () => scriptsPath(config.gameScriptsDir),
    });
    scripts.measure = (label, run) => profiler.measure(label, run);
    scripts.work = {
      claim: (owner, match) => profiler.claim(owner, match),
      of: (owner) => profiler.workOf(owner),
    };
    world.moved = (mobile) => scripts.moved(mobile);
    npcs.scripts = scripts;
    world.arrived = (mobile) => scripts.stepped(mobile);
    const houses = new HouseSystem(world, namedLoop(loop, 'houses'));
    const corpses = new CorpseSystem(world, namedLoop(loop, 'corpses'));
    const trade = new TradeSystem(world, namedLoop(loop, 'trade'), npcs, log);
    trackGroundTime(world, namedLoop(loop, 'ground time'));
    // A secure trade ends when its traders part, die or leave.
    loop.onTick(() => world.trades.validate(), 'tick secure trades');
    // A door is part of the building, but for one made to be carried and set in a house (game/housing/crafted-doors.ts).
    world.isFixture = (item) =>
      (isDoor(item.itemId) && world.items.get(item.serial)?.data?.props?.['houseOnly'] !== true) ||
      houses.houseOfFitting(item.serial) !== undefined;
    const skills = new SkillUseSystem(world, namedLoop(loop, 'skills'));
    // The characters on each account, for the scripts: one house to an account, young players' time played.
    const accountOf = (serial: number): string | undefined =>
      accounts.ofCharacter(serial)?.username;
    const accountChars = (name: string): readonly number[] =>
      (accounts.get(name)?.characters ?? []).filter((serial): serial is number => serial !== null);
    // What the staff's commands may do to accounts and the server: ServUO's [ban, [firewall and [shutdown.
    // Timed bans and each account's history of moderation (accounts/moderation.ts).
    const moderation = new Moderation({
      accounts,
      events: world.events,
      // The client's refusal of a login has no room for words: a player in the game as they are banned is told until when and why, and put out a few seconds later.
      closeSession: (username, told) => {
        const conn = ctx.sessions.get(AccountStore.key(username));
        if (!conn) return;
        if (!told || !conn.mobile) return conn.close();
        conn.send(systemMessage(told, BANNED_HUE));
        conn.send(systemMessage('You will be disconnected in a few seconds.', BANNED_HUE));
        setTimeout(() => conn.close(), BANNED_TOLD_MS).unref();
      },
    });
    const banAccount = async (
      name: string,
      banned: boolean,
      how: { by?: string; reason?: string; until?: number } = {},
    ): Promise<boolean> => {
      const account = accounts.get(name);
      if (!account) return false;
      const by = how.by ?? 'a script';
      if (banned)
        await moderation.ban(account, {
          by,
          ...(how.reason !== undefined ? { reason: how.reason } : {}),
          ...(how.until !== undefined ? { until: how.until } : {}),
        });
      else await moderation.unban(account, by, how.reason);
      return true;
    };
    // An account's history, for the scripts' [history; a note written on it from the game ([note).
    const accountHistory = (name: string): readonly ModerationEntry[] | undefined => {
      const account = accounts.get(name);
      return account ? moderation.history(account) : undefined;
    };
    const noteAccount = async (name: string, by: string, text: string): Promise<boolean> => {
      const account = accounts.get(name);
      const words = text
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
        .slice(0, 1000)
        .trim();
      if (!account || !words) return false;
      const comments = [
        ...(account.comments ?? []),
        { by, text: words, time: new Date().toISOString() },
      ];
      await accounts.update(account, { comments });
      world.events.emit('account.changed', {
        account: account.username,
        what: 'comments',
        by,
        added: words,
      });
      return true;
    };
    const shutdown = (): boolean => {
      if (!options.onShutdown) return false;
      setTimeout(options.onShutdown, 300);
      return true;
    };
    scripts.attach({
      skills,
      houses,
      server: {
        save,
        saveStats: store.stats,
        cities: config.startCities,
        accounts: accountChars,
        accountOf,
        name: config.serverName,
        accountCreated: (name) => {
          const made = accounts.get(name)?.created;
          return made ? Date.parse(made) : undefined;
        },
        // Time of Legends' account gold: each shard's own, kept with its accounts, never sent to a login service.
        accountGold: (name) => {
          const account = accounts.get(name);
          return account ? (account.gold ?? 0) : undefined;
        },
        setAccountGold: (name, gold) => {
          const account = accounts.get(name);
          return account !== undefined && accounts.setGold(account, gold);
        },
        // A staff rank, for a character not in the game: the role kept with the world (0 for a player).
        staffRankOf: (name) => roles.levelOf(name),
        // The kind of an account (Endless Journey's free one) and when it was last in the game: each shard's own, as its gold is.
        accountKind: (name) => {
          const account = accounts.get(name);
          return account ? (account.kind ?? 'full') : undefined;
        },
        setAccountKind: (name, kind) => {
          const account = accounts.get(name);
          return account !== undefined && accounts.setKind(account, kind);
        },
        accountLastSeen: (name) => {
          const account = accounts.get(name);
          if (!account) return undefined;
          return account.lastSeen ?? Date.parse(account.created);
        },
        accountNames: () => [...accounts.all()].map((account) => account.username),
        banAccount,
        accountHistory,
        noteAccount,
        firewall: (entry, by, note) => security.block(entry, by, note),
        shutdown,
      },
    });
    // What the names in a shop mean, and how a thing of a scripted kind is made when it is bought.
    trade.names = {
      version: () => scripts.version,
      find: (name) => scripts.named(name),
      make: (kind, place, amount) => scripts.createItem(kind, place, amount),
    };
    // Before anything is spawned, so that every creature is of its scripted kind from the start.
    await scripts.load(scriptsPath(config.scriptsDir));
    const advanceEra = async (
      to: EraKey,
      by: string,
    ): Promise<{ from: EraKey; to: EraKey; backup: string }> => {
      const from = world.era;
      const problem = eraChangeProblem(from, to, world.characters.size > 0);
      if (problem !== undefined) throw new EraChangeError(problem);
      // The world as it was, kept where pruning never reaches: this is the way back.
      await save();
      const backup = await store.keep(backupsDir(config.dataDir), `before ${eraOf(to).name}`);
      // A character may have been created while the backup was running.
      const afterBackup = eraChangeProblem(world.era, to, world.characters.size > 0);
      if (afterBackup !== undefined) throw new EraChangeError(afterBackup);
      world.setEra(to, {
        by,
        backup: backup.slice(backupsDir(config.dataDir).length + 1),
      });
      await save();
      log.info(
        `${by} moved the world from ${eraOf(from).name} to ${eraOf(to).name}; the world as it was is kept as ${backup}`,
      );
      // What is written for one era and not another is read again for the new one.
      await scripts.load();
      // The client's files are read as the server starts: an era with a folder of its own wants a restart.
      const [was, now] = [clientDataDir(config, from).dir, clientDataDir(config, to).dir];
      if (was !== now)
        log.warn(
          `${eraOf(to).name} has client data of its own in ${now}: restart the server to read the maps from it`,
        );
      const havenWarning = was === now ? havenProblem(world.havenOnMap, to) : undefined;
      if (havenWarning) log.warn(havenWarning);
      const maginciaWarning = was === now ? maginciaProblem(world.maginciaOnMap, to) : undefined;
      if (maginciaWarning) log.warn(maginciaWarning);
      world.events.emit('era.changed', { from, to, by, backup });
      return { from, to, backup };
    };
    let eraQueue = Promise.resolve();
    const changeEra = (to: EraKey, by: string): ReturnType<typeof advanceEra> => {
      const result = eraQueue.then(() => advanceEra(to, by));
      eraQueue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    };
    // Who may reach the shard: the firewall, the limits to an address, and failed logins slowed down. Read from the config each time, as the panel may change it.
    const security = new AccountSecurity(worldFirewall(world), () => ({
      accountsPerAddress: config.accountsPerAddress,
      connectionsPerAddress: config.connectionsPerAddress,
      throttleFailedLogins: config.throttleFailedLogins,
      addressLimitExempt: (config.addressLimitExempt ?? '')
        .split(',')
        .map((one) => one.trim())
        .filter((one) => one !== ''),
    }));
    security.changed = (change) =>
      'added' in change
        ? world.events.emit('firewall.added', {
            entry: change.added.entry,
            by: change.added.by,
            ...(change.added.note ? { note: change.added.note } : {}),
          })
        : world.events.emit('firewall.removed', { entry: change.removed, by: change.by });
    // Who is staff is kept with the world. Roles a config file gave are moved into it, once.
    const roles = new StaffRoles(worldRoles(world));
    if (!roles.kept) {
      const moved = roles.takeFromConfig(config.staffAccounts);
      if (moved > 0)
        log.info(
          `${moved} staff ${moved === 1 ? 'role was' : 'roles were'} moved from the config file into the world: they are given on the panel's Accounts page from now on`,
        );
      if (options.configPath) forgetStaffInFile(options.configPath);
    } else if (Object.keys(config.staffAccounts).length > 0) {
      log.warn(
        "staffAccounts in the config file is not read: staff roles are kept with the world, and given on the panel's Accounts page",
      );
    }
    /** A rank given to someone in the game: hidden staff near them, and they if hidden, are seen as it now says. */
    const setRank = (mobile: Mobile, level: number): void => {
      if (mobile.accessLevel === level) return;
      mobile.accessLevel = level;
      rankChanged(world, mobile);
    };
    roles.changed = (account, role) => {
      // Whoever is in the game has their powers as the level says, at once.
      const conn = ctx.sessions.get(account.toLowerCase());
      if (conn?.mobile) setRank(conn.mobile, roles.levelOf(account));
      world.events.emit('account.changed', {
        account,
        what: 'role',
        role,
        level: roles.levelHeld(account).name,
      });
    };
    // A level moved, made or deleted moves the ranks of those above it: everyone in the game follows at once.
    roles.levelsChanged = () => {
      for (const conn of ctx.sessions.values())
        if (conn.mobile) setRank(conn.mobile, roles.levelOf(conn.account?.username ?? ''));
      world.events.emit('staff.levels', { levels: roles.levels().map((one) => one.name) });
    };
    // Commands and scripts' actions are permissions too: the scripts say which tier has each.
    roles.tierOf = (permission) => ctx.scripts.permissionTier(permission);
    // A "[" command is used as the level of whoever is playing the character says.
    world.staffMay = (mobile, permission) => {
      for (const conn of ctx.sessions.values())
        if (conn.mobile === mobile) return roles.may(conn.account?.username ?? '', permission);
      return false;
    };
    const ctx: ServerContext = {
      config,
      log,
      accounts,
      security,
      roles,
      world,
      loop,
      npcs,
      combat,
      magic,
      corpses,
      houses,
      trade,
      afflictions,
      skills,
      scripts,
      saveStats: store.stats,
      profiler,
      cpu: new CpuRecorder(join(config.dataDir, 'logs'), join(import.meta.dirname, '..')),
      handlers: buildHandlers(),
      pendingLogins: new Map(),
      sessions: new Map(),
      moderation,
      save,
      changeEra,
      restoredFrom,
      ...(journal
        ? {
            journal,
            closeBatch: async () => {
              await store.closeBatchApart();
            },
          }
        : {}),
      listenPort: config.port,
    };
    if (restoredFrom) world.events.emit('server.restored', { ...restoredFrom });
    // A world players have played in, from before the first setup was there, is set up already.
    settleOnboarding(ctx);
    if (config.loginService) {
      const client = UoServer.linkLoginService(
        ctx,
        config.loginService,
        config.loginServiceSecret ?? '',
      );
      try {
        await client.firstJoin();
      } catch (error) {
        if (error instanceof AccountClashError) {
          log.error(error.message);
          journal?.close();
          store.close();
        }
        throw error;
      }
    }
    await save();
    const made = new UoServer(ctx, store, options);
    made.unlockWorld = unlockWorld;
    return made;
  }

  /**
   * Makes the shard share its accounts and firewall with a login service: the
   * changes are made there, and the shard keeps a copy of what it has.
   */
  private static linkLoginService(
    ctx: ServerContext,
    url: string,
    secret: string,
  ): LoginServiceClient {
    const { accounts, security, world, config, log } = ctx;
    const client = new LoginServiceClient(url, secret, {
      log,
      accounts,
      security,
      address: () => ({
        name: config.serverName,
        address: config.publicAddress,
        port: ctx.listenPort,
        era: world.era,
        eraName: eraOf(world.era).name,
      }),
      players: () => ctx.sessions.size,
      serviceId: () => {
        const id = world.scriptData.get(LOGIN_SERVICE_STORE)?.get('id');
        return typeof id === 'string' ? id : null;
      },
      setServiceId: (id) => {
        if (world.scriptData.get(LOGIN_SERVICE_STORE)?.get('id') !== id)
          world.setScriptData(LOGIN_SERVICE_STORE, 'id', id);
      },
      banned: (username) => ctx.sessions.get(AccountStore.key(username))?.close(),
      deleted: (username) => {
        // firstJoin also runs during startup, before the server has attached accountGone.
        if (ctx.accountGone) ctx.accountGone(username);
        else if (ctx.roles.levelOf(username)) ctx.roles.set(username, '');
        const account = accounts.get(username);
        if (!account) return;
        // Deleted from another shard's panel: the player is put out of the game, and the characters deleted here too.
        ctx.sessions.get(AccountStore.key(account.username))?.close();
        const characters = account.characters.filter((serial): serial is number => serial !== null);
        for (const serial of characters) world.deleteCharacter(serial);
        accounts.forget(account.username);
        log.info(
          `account ${account.username} was deleted on the login service, with its ${characters.length} ${characters.length === 1 ? 'character' : 'characters'} here`,
        );
      },
      connection: (connected) =>
        world.events.emit(connected ? 'login-service.connected' : 'login-service.lost', {
          url: client.url,
        }),
      // Each with its level's name, which the service's panel shows beside the shard.
      roles: () =>
        ctx.roles
          .all()
          .map((one) => ({ ...one, levelName: ctx.roles.level(one.role)?.name ?? '' })),
      endpoints: () => ctx.panel?.endpoints() ?? { reads: [], actions: {} },
      // The service's panel and API, passed on: run as this shard's own panel would run them.
      call: (request) =>
        ctx.panel
          ? ctx.panel.run(request)
          : Promise.resolve({ status: 503, json: { error: 'The shard is still starting.' } }),
      events: world.events,
    });
    // A role given or taken here is one the service's panel goes by.
    const told = ctx.roles.changed;
    ctx.roles.changed = (account, role) => {
      told(account, role);
      client.rolesChanged();
    };
    // So is a level renamed, or one deleted.
    const toldLevels = ctx.roles.levelsChanged;
    ctx.roles.levelsChanged = () => {
      toldLevels();
      client.rolesChanged();
    };
    accounts.upstream = client;
    security.upstream = client;
    ctx.loginService = client;
    return client;
  }

  private accept(socket: Socket): void {
    // ServUO's AccessRestrictions: the firewall, and too many connections from one address, are turned away as they connect.
    const address = socket.remoteAddress ?? 'unknown';
    const open = [...this.connections].filter(
      (one) => plainAddress(one.remoteAddress) === plainAddress(address),
    ).length;
    const refused = this.ctx.security.refuseConnection(address, open);
    if (refused) {
      this.ctx.log.info(
        `${address}: ${refused === 'firewall' ? 'firewall blocked connection attempt' : 'past the limit of connections from one address'}`,
      );
      this.ctx.world.events.emit('connection.refused', {
        address: plainAddress(address),
        why: refused,
        ...(refused === 'firewall' ? { entry: this.ctx.security.blockedBy(address)?.entry } : {}),
      });
      socket.destroy();
      return;
    }
    this.sockets.add(socket);
    socket.once('close', () => this.sockets.delete(socket));
    const conn = new Connection(socket, this.ctx, (closed) => {
      this.connections.delete(closed);
      this.ctx.log.debug(`${closed} disconnected`);
    });
    this.connections.add(conn);
    this.ctx.log.debug(`${conn} connected`);
  }

  /** Starts the timers for saving and backups, replacing any that are running. */
  private armTimers(): void {
    const { config, log } = this.ctx;
    for (const cancel of this.timers) cancel();
    this.timers = [];
    const every = (ms: number, task: () => unknown, what: string): void => {
      this.timers.push(scheduleMaintenance(ms, task, what, log));
    };
    // A save that fails is said in words (a full disk plainly), once and then at most once a minute;
    // what it did not write is kept for the next.
    every(
      config.saveIntervalMs,
      () =>
        this.ctx.save().then(
          () => this.saveTrouble.saved(),
          (error: unknown) => {
            this.saveTrouble.failed(error);
            if (isDiskFull(error)) void this.disk.check(true);
          },
        ),
      'saving',
    );
    every(60_000, () => this.access.flush(), 'saving api keys');
    const journal = this.ctx.journal;
    if (journal)
      every(
        BATCH_MS,
        () => this.store.closeBatchApart(Date.now() - config.journalHours * 3_600_000),
        'the change journal',
      );
    if (config.backupIntervalMinutes > 0) {
      const backups = backupsDir(config.dataDir);
      every(
        config.backupIntervalMinutes * 60_000,
        () =>
          this.store.backup(backups, config.backupsToKeep, config.journalHours * 3_600_000).then(
            (file) => this.ctx.world.events.emit('server.backup', { file }),
            (error: unknown) => {
              if (!isDiskFull(error)) throw error;
              reportStorageError(
                log,
                'The disk is full: no backup was made. The backups there are kept as they were: free some space on the drive (old backups and logs in the data folder).',
              );
              void this.disk.check(true);
            },
          ),
        'backup',
      );
    }
  }

  /** Starts listening and resolves with the bound port. */
  listen(): Promise<number> {
    const { config, log } = this.ctx;
    this.armTimers();
    this.daily.arm();
    this.disk.start();
    // What the scripts left for when all of them were loaded (an older world's spawners brought over, say): done before anyone can connect.
    this.ctx.loop.runWaiting();
    this.ctx.loop.start();
    this.ctx.profiler?.start();
    void this.ctx.cpu?.load().catch(() => undefined);
    this.metrics.start();
    this.webhooks.start();
    // The end of an update, found as this process started again, told now that webhooks hear it.
    this.selfUpdate.publish();

    // A shard on a login service has no panel or API of its own: the service's cover every shard.
    const onService = this.ctx.loginService !== undefined;
    if (onService && (config.adminPort !== null || config.apiPort !== null))
      log.info(
        "this shard's panel and API are the login service's: its own adminPort and apiPort are not used",
      );
    const startAdmin = async (): Promise<void> => {
      if (config.adminPort === null || onService) return;
      this.admin = new AdminServer(
        {
          log: this.ctx.log,
          accounts: this.ctx.accounts,
          roles: this.ctx.roles,
          sharesAccounts: false,
          kind: 'shard',
          mayUse: (account) => this.ctx.roles.levelOf(account) > 0,
          run: (request) => this.requests.run(request),
          webProxies: () => addressList(config.webProxy),
        },
        this.audit,
        config.adminSecureCookies,
        // Kept on disk, so a restart of the shard does not sign staff out.
        new PanelMemory(join(config.dataDir, 'panel-sessions.json')),
      );
      await this.admin.listen(config.adminHost, config.adminPort);
    };
    const startApi = async (): Promise<void> => {
      if (config.apiPort === null || onService) return;
      this.api = new ApiServer(
        {
          log: this.ctx.log,
          name: () => config.serverName,
          events: this.ctx.world.events,
          endpoints: () => this.requests.endpoints(),
          run: (request) => this.requests.run(request),
          eventTypes: () => this.ctx.scripts.apiEvents(),
          webProxies: () => addressList(config.webProxy),
        },
        this.access,
      );
      await this.api.listen(config.apiHost, config.apiPort);
    };

    // A shard with no admin says how to make the first: on the panel, with a code that only this log shows.
    const askForAdmin = (): void => {
      // On a login service, its admins are admins on every shard: there is nothing to make here.
      if (onService) return;
      const code = this.ctx.roles.newCode();
      if (!code) return;
      // A shard from before access levels has its admins, but no Owner: one of them claims it with the code.
      if (this.ctx.roles.hasAdmin()) {
        log.warn(
          `this shard has no Owner yet: an admin claims the Owner level on the panel's Access levels page with the code ${code}`,
        );
        return;
      }
      if (config.adminPort === null)
        log.warn(
          'this shard has no admin yet: set adminPort in the config file and restart, then create the first admin on the admin panel',
        );
      else
        log.warn(
          `this shard has no admin yet: open the admin panel on port ${this.admin?.port ?? config.adminPort} and create the first admin with the code ${code}`,
        );
    };
    return startAdmin()
      .then(startApi)
      .then(askForAdmin)
      .then(
        () =>
          new Promise((resolve, reject) => {
            this.server.once('error', reject);
            this.server.listen(config.port, config.host, () => {
              this.server.off('error', reject);
              // From now on an error (out of file handles, say, as a connection is taken) is said and lived with:
              // with nothing listening for it, it would end the whole process, and every player with it.
              this.server.on('error', (error) => log.warn(`game port: ${error.message}`));
              this.ctx.listenPort = (this.server.address() as AddressInfo).port;
              log.info(`${config.serverName} listening on ${config.host}:${this.ctx.listenPort}`);
              this.ctx.world.events.emit('server.started', {
                name: config.serverName,
              });
              // In the login service's list from now, where there is one: it knows the port now.
              this.ctx.loginService?.start();
              // packages its list names and that are not in place yet, fetched now
              void this.packages.start();
              resolve(this.ctx.listenPort);
            });
          }),
      );
  }

  /** How long the last save before stopping waits to try again where it failed. */
  lastSaveRetryMs = LAST_SAVE_RETRY_MS;

  /**
   * The last save before the server goes down, which everything after it (a restart, the
   * process ending) rests on: where it fails, such as on a full disk, the server stays as it is,
   * closed to players but with its world in memory, and tries again until it works, rather than
   * end with what changed lost. Said in the log each time, and on the events the first.
   */
  private async lastSave(): Promise<void> {
    for (let tries = 1; ; tries++) {
      try {
        await this.ctx.save();
        if (tries > 1)
          this.ctx.log.info(`the last save before stopping worked at try ${tries}: stopping`);
        this.saveTrouble.saved();
        return;
      } catch (error) {
        this.saveTrouble.failed(error);
        reportStorageError(
          this.ctx.log,
          `the last save before stopping failed (try ${tries}): the server does not stop with what changed unsaved. It stays down to players and tries again in ${Math.round(this.lastSaveRetryMs / 1000)} seconds; free some space on the drive if it is full. ${error instanceof Error ? error.message : String(error)}`,
        );
        try {
          this.options.onLastSaveFailed?.(
            this.saveTrouble.failing?.message ??
              (error instanceof Error ? error.message : String(error)),
            this.lastSaveRetryMs,
          );
        } catch {
          // Telling it is not the save's trouble.
        }
        await new Promise((resolve) => setTimeout(resolve, this.lastSaveRetryMs));
      }
    }
  }

  /** Disconnects everyone, stops listening, writes what is left and closes the database. */
  async stop(): Promise<void> {
    for (const cancel of this.timers) cancel();
    this.timers = [];
    this.daily.stop();
    this.countdown.stop();
    this.disk.stop();
    this.ctx.world.events.emit('server.stopping');
    await this.ctx.loginService?.stop();
    this.ctx.loop.stop();
    this.ctx.profiler?.stop();
    this.metrics.stop();
    this.webhooks.stop();
    await this.admin?.stop();
    await this.api?.stop();
    try {
      this.access.flush();
    } catch (error) {
      reportStorageError(this.ctx.log, `saving api keys failed: ${String(error)}`);
    }
    for (const conn of [...this.connections]) conn.close();
    // A connection ended a moment ago (a kick, a bedroll) may still be sending: it does not hold the server up.
    for (const socket of [...this.sockets]) socket.destroy();
    // Nobody lingers past the server's going down: they leave the world now, saved where they stand.
    for (const mobile of lingerers(this.ctx.world))
      leaveWorld(this.ctx, mobile, mobile.lingering?.account ?? '');
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
    // Every creature as it stands now, not only those looked over lately.
    this.ctx.world.creatureKeeper?.check(true);
    // The store's thread ends what it is doing and lets go of the database; the last of it is written here, before the world is unlocked for another server.
    await this.store.stopWriting();
    await this.lastSave();
    try {
      this.store.closeBatch();
    } catch (error) {
      // What it would have kept is still noted in the world, and goes in its first batch next time.
      reportStorageError(this.ctx.log, `closing the journal's batch failed: ${String(error)}`);
    }
    this.ctx.journal?.close();
    this.store.close();
    // The world is saved first; a backup's copy under way then has a little while to finish, well
    // within the time a login service gives a shard to stop. One not done by then is ended, its
    // partial file taken away, before the world is let go: a server started again in this process
    // carries on with it, and is never copying beside this one.
    const finished = await this.backupCopies.settled(COPY_STOP_WAIT_MS);
    await Promise.race([
      this.backupCopies.stop(),
      new Promise((done) => setTimeout(done, COPY_STOP_WAIT_MS / 5).unref()),
    ]);
    if (!finished)
      this.ctx.log.warn(
        `a backup's copy to ${this.backupCopies.folder() ?? 'the second folder'} was not done as the server stopped; the backup itself is kept, and its copy is made when the server starts again`,
      );
    this.unlockWorld();
    this.ctx.world.closeMaps();
  }
}

/** How long a stopping server waits for a backup's copy under way, after the world is saved. */
const COPY_STOP_WAIT_MS = 10_000;
