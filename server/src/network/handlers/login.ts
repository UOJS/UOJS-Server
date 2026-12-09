import { randomBytes } from 'node:crypto';
import {
  AccountStore,
  LoginRejectReason,
  bannedNow,
  characterSlots,
  type AccountRecord,
  type AuthResult,
} from '../../accounts/account-store.ts';
import { plainAddress } from '../../accounts/security.ts';
import { ProtocolChange, formatVersion, supports, type ClientVersion } from '@uojs/protocol';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import {
  characterList,
  connectToGameServer,
  loginRejected,
  serverList,
  supportedFeatures,
} from '../outgoing/login.ts';
import type { PacketReader } from '@uojs/protocol';
import { eraOf } from '../../world/eras.ts';
import { startCitiesNow } from '../../world/definitions.ts';

const AUTH_KEY_LIFETIME_MS = 30_000;

/** The login connections that have been given their key to a shard: a client asks for one, and goes to the shard with it. */
const keyed = new WeakSet<Connection>();

/**
 * An account name as a login packet carries it, with nothing in it that is not a letter to print:
 * a name is written in the log and told in events before it is known to be anyone's.
 */
function loginName(reader: PacketReader): string {
  return reader.ascii(30).replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
}

/**
 * What a refused login is told as: the account, address and reason, and for a banned account until
 * when (null for good) and why. The client's refusal itself carries only the reason, a number: it
 * has no room for words, so a timed ban's end is told to outside listeners (the event), and to the
 * player as they are banned.
 */
function refusal(conn: Connection, username: string, reason: number): Record<string, unknown> {
  const told: Record<string, unknown> = {
    account: username,
    address: plainAddress(conn.remoteAddress),
    reason,
  };
  if (reason !== LoginRejectReason.blocked) return told;
  const ban = conn.ctx.accounts.get(username)?.ban;
  return { ...told, until: ban?.until ?? null, ...(ban?.reason ? { banReason: ban.reason } : {}) };
}

function reject(conn: Connection, reason: number): void {
  conn.send(loginRejected(reason));
  conn.closeAfterSend();
}

function issueAuthKey(conn: Connection): number {
  const pending = conn.ctx.pendingLogins;
  const now = Date.now();
  for (const [key, login] of pending) if (login.expires < now) pending.delete(key);

  for (;;) {
    const key = randomBytes(4).readUInt32BE(0);
    // The client sends the key back as a bare seed, so it must not look like packet 0xEF.
    if (key === 0 || key >>> 24 === 0xef || pending.has(key)) continue;
    return key;
  }
}

/** What the character list (0xA9) and the features (0xB9) say of an account with a sixth slot, and with a seventh. */
const LIST_SIXTH_SLOT = 0x40;
const LIST_SEVENTH_SLOT = 0x1000;
const FEATURE_SIXTH_SLOT = 0x20;
const FEATURE_SEVENTH_SLOT = 0x1000;

/** The era's features as a client of this account is told them (0xB9): with its sixth or seventh character slot, where the era gives one. */
export function featuresFor(conn: Connection): number {
  const era = eraOf(conn.ctx.world.era);
  const slots = characterSlots(era.key);
  return era.features | (slots > 6 ? FEATURE_SEVENTH_SLOT : slots === 6 ? FEATURE_SIXTH_SLOT : 0);
}

/**
 * The name of the character in each of an account's slots: as many slots as
 * the world's era gives. An account the shard's scripts allow fewer
 * characters (Endless Journey's free accounts, `world.accountLimits`) is
 * shown that many slots, or as many as its characters already take up, so
 * the client offers no more.
 */
export function characterNames(conn: Connection, account: AccountRecord): (string | null)[] {
  const names = account.characters.map((serial) =>
    serial === null ? null : (conn.ctx.world.characters.get(serial)?.name ?? null),
  );
  // An account made with fewer slots than the era gives is shown the era's: the slots themselves are opened when one is filled.
  while (names.length < characterSlots(conn.ctx.world.era)) names.push(null);
  const most = conn.ctx.world.accountLimits?.characters?.(account.username);
  if (most === undefined) return names;
  let used = names.length;
  while (used > 0 && names[used - 1] === null) used--;
  return names.slice(0, Math.max(most, used));
}

/**
 * ServUO's AccountAttackLimiter: a login from an address that has lately got
 * passwords wrong, or tried many logins, waits its turn before it is looked
 * at. False if the connection closed meanwhile.
 */
async function waitTurn(conn: Connection, username: string): Promise<boolean> {
  const wait = conn.ctx.security.loginWaitMs(conn.remoteAddress);
  if (wait <= 0) return true;
  conn.ctx.world.events.emit('account.login.throttled', {
    account: username,
    address: plainAddress(conn.remoteAddress),
    waitMs: wait,
  });
  await new Promise((resolve) => setTimeout(resolve, wait).unref());
  return !conn.isClosed;
}

/**
 * Checks a login as ServUO's AccountHandler does: the password, the account's
 * own restrictions on where it may log in from (refused as a wrong
 * password), and for a new account the limit of accounts to an address.
 * Whatever fails counts against the address; whatever passes is noted as an
 * address the account has logged in from.
 */
async function checkLogin(
  conn: Connection,
  username: string,
  password: string,
  autoCreate: boolean,
): Promise<AuthResult> {
  const { ctx } = conn;
  const address = conn.remoteAddress;
  let result = await ctx.accounts.authenticate(username, password, autoCreate, () =>
    ctx.security.mayCreateAccount(address, ctx.accounts.all()),
  );
  if (result.ok && !ctx.security.allowedFrom(result.account, address))
    result = { ok: false, reason: LoginRejectReason.badPassword };
  if (!result.ok) {
    ctx.security.failed(address);
    return result;
  }
  if (ctx.security.logAccess(result.account, address)) ctx.accounts.touch(result.account);
  return result;
}

/** 0x80: account name and password, sent to the login server. */
async function accountLogin(conn: Connection, reader: PacketReader): Promise<void> {
  const username = loginName(reader);
  const password = reader.ascii(30);
  const { ctx } = conn;
  if (!(await waitTurn(conn, username))) return;

  // Where there is a login service, the login is the service's, and the shards to pick from are those it lists.
  const service = ctx.loginService;
  let shards = [{ name: ctx.config.serverName, address: ctx.config.publicAddress }];
  let result: AuthResult;
  if (service) {
    const answer = await service
      .login(username, password, conn.remoteAddress)
      .catch((): undefined => undefined);
    if (!answer) {
      ctx.log.warn(`${conn} login for "${username}" refused: the login service cannot be reached`);
      reject(conn, LoginRejectReason.badComm);
      return;
    }
    if (answer.ok) {
      // This connection only chooses a shard. The event stream owns the shard's durable copy.
      result = { ok: true, account: { ...answer.account, characters: [] } };
      conn.shardChoices = answer.shards;
      shards = answer.shards;
    } else {
      ctx.security.failed(conn.remoteAddress);
      result = answer;
    }
    if (answer.ok && answer.shards.length === 0)
      result = { ok: false, reason: LoginRejectReason.badComm };
  } else result = await checkLogin(conn, username, password, ctx.config.autoCreateAccounts);
  // Gone while its name and password were being checked: there is nobody to answer.
  if (conn.isClosed) return;
  if (!result.ok) {
    ctx.log.info(`${conn} login refused for "${username}" (reason ${result.reason})`);
    ctx.world.events.emit('account.login.refused', refusal(conn, username, result.reason));
    reject(conn, result.reason);
    return;
  }

  conn.account = result.account;
  conn.state = 'login';
  ctx.log.info(`${conn} logged in, client ${formatVersion(conn.version)}`);
  ctx.world.events.emit('account.login', {
    account: result.account.username,
    address: plainAddress(conn.remoteAddress),
    client: formatVersion(conn.version),
  });
  conn.send(serverList(shards));
}

/** 0xA0: the shard picked from the list. */
async function selectServer(conn: Connection, reader: PacketReader): Promise<void> {
  const index = reader.u16();
  const { ctx, account } = conn;
  // A client picks once, and leaves for the shard with its key: one that asks again is no client.
  if (keyed.has(conn)) throw new ProtocolError('a second shard picked on one login connection');
  keyed.add(conn);
  if (account && ctx.loginService && conn.shardChoices) {
    // Any of the login service's shards, this one among them: the service gives the key for it.
    const chosen = conn.shardChoices[index];
    const key =
      chosen &&
      (await ctx.loginService
        .key(account.username, chosen.name, conn.version)
        .catch((): undefined => undefined));
    if (conn.isClosed) return;
    if (!key) {
      reject(conn, chosen ? LoginRejectReason.badComm : LoginRejectReason.invalid);
      return;
    }
    conn.send(connectToGameServer(key.address, key.port, key.key));
    return;
  }
  if (index !== 0 || !account) {
    reject(conn, LoginRejectReason.invalid);
    return;
  }
  const authKey = issueAuthKey(conn);
  ctx.pendingLogins.set(authKey, {
    username: account.username,
    version: conn.version,
    expires: Date.now() + AUTH_KEY_LIFETIME_MS,
  });
  conn.send(connectToGameServer(ctx.config.publicAddress, ctx.listenPort, authKey));
}

/** 0x91: first packet on the game server connection. Everything sent after it is compressed. */
async function gameLogin(conn: Connection, reader: PacketReader): Promise<void> {
  const authKey = reader.u32();
  const username = loginName(reader);
  const password = reader.ascii(30);
  const { ctx } = conn;
  conn.compression = true;
  if (!(await waitTurn(conn, username))) return;

  let result: AuthResult;
  let version: ClientVersion | undefined;
  if (ctx.loginService) {
    // The key is the login service's: it checks it, and the password, and says which client gave them.
    const answer =
      conn.seed === authKey
        ? await ctx.loginService
            .redeem(authKey, username, password, conn.remoteAddress)
            .catch((): undefined => undefined)
        : { ok: false as const, reason: LoginRejectReason.invalid };
    if (!answer) {
      ctx.log.warn(
        `${conn} game login for "${username}" refused: the login service cannot be reached`,
      );
      reject(conn, LoginRejectReason.badComm);
      return;
    }
    if (answer.ok) {
      const local = ctx.accounts.get(username);
      // A delayed redemption must not overwrite a newer ban, deletion or password.
      result =
        local &&
        !bannedNow(local, ctx.accounts.now()) &&
        local.accountId === answer.account.accountId &&
        local.hash === answer.account.hash &&
        local.salt === answer.account.salt
          ? { ok: true, account: local }
          : { ok: false, reason: LoginRejectReason.invalid };
      version = answer.version ?? undefined;
    } else {
      ctx.security.failed(conn.remoteAddress);
      if (answer.reason === LoginRejectReason.invalid)
        ctx.log.warn(`${conn} game login for "${username}" with an invalid or expired key`);
      result = answer;
    }
  } else {
    const pending = ctx.pendingLogins.get(authKey);
    ctx.pendingLogins.delete(authKey);
    const keyValid =
      pending !== undefined &&
      pending.expires >= Date.now() &&
      conn.seed === authKey &&
      AccountStore.key(pending.username) === AccountStore.key(username);
    if (!keyValid) {
      ctx.log.warn(`${conn} game login for "${username}" with an invalid or expired key`);
      reject(conn, LoginRejectReason.invalid);
      return;
    }
    version = pending.version;
    result = await checkLogin(conn, username, password, false);
  }
  // Gone while its key and password were being checked: it takes no session, and puts nobody out of theirs.
  if (conn.isClosed) return;
  if (!result.ok) {
    ctx.world.events.emit('account.login.refused', refusal(conn, username, result.reason));
    reject(conn, result.reason);
    return;
  }

  // One connection per account: a new login replaces the old one.
  const key = AccountStore.key(result.account.username);
  ctx.sessions.get(key)?.close();
  ctx.sessions.set(key, conn);

  conn.account = result.account;
  conn.version ??= version;
  conn.state = 'charselect';
  // What the client is told to show, and what it is told the server can do, is the world's era's.
  const era = eraOf(ctx.world.era);
  conn.send(supportedFeatures(featuresFor(conn), conn.version));
  const names = characterNames(conn, result.account);
  conn.send(
    characterList(
      names,
      (conn.startCities = startCitiesNow(
        ctx.config.startCities,
        ctx.world,
        supports(conn.version, ProtocolChange.newCharacterList),
      )),
      // A list of six or seven slots is said to be one, or the client offers five.
      era.listFlags |
        (names.length > 6
          ? LIST_SEVENTH_SLOT | LIST_SIXTH_SLOT
          : names.length === 6
            ? LIST_SIXTH_SLOT
            : 0),
      conn.version,
    ),
  );
}

export const loginHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x80, { states: ['preauth'], handle: accountLogin }],
  [0xa0, { states: ['login'], handle: selectServer }],
  [0x91, { states: ['preauth'], handle: gameLogin }],
];
