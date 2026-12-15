import { CATALOG } from '../api/catalog.ts';
import { clientDataDir } from '../config.ts';
import { ArtRequests } from './art-requests.ts';
import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';
import { withoutSecrets, type AuditLog } from './history.ts';
import { MAP_CHUNK } from './map-image.ts';
import type { PictureAsk } from './pictures.ts';
import { pictureOf } from './pictures-thread.ts';
import { MAY_ALL, permissionsFor, refusal, type May } from './access.ts';
import { AREAS, scopeAllows, type Area } from '../api/access.ts';
import { accessOf } from './levels-api.ts';
import { pickInGame } from './staff-channel.ts';
import { prefsOf, runStaffCommand, savePrefs } from './staff-buttons.ts';

/**
 * Where a request to a shard's panel or API is run, whoever passes it on:
 * the shard's own panel and API, or the login service's, which speak for
 * every shard. It decides what the one asking may do here, asks for a
 * password again where that is wanted, runs the shard's function, and
 * records what was done. The HTTP sides (sessions, keys, limits) are theirs.
 */

const STAFF_LEVEL = 1;
/** Wrong passwords an account may give when asked to confirm, within the time below, before its sessions are ended and it must wait. */
const WRONG_CONFIRMATIONS = 5;
const CONFIRMATION_WINDOW_MS = 10 * 60_000;

/** The fields of a request that name someone or something in the world by serial. */
const NAMED_BY_SERIAL: readonly string[] = [
  'serial',
  'serials',
  'character',
  'owner',
  'container',
  'item',
  'mobile',
  'creature',
  'pet',
  'member',
  'citizen',
  'governor',
  'vendor',
  'target',
  'to',
];

/**
 * Whose a serial is, as far as rank goes: a character is its own; a pet or a summoned creature
 * is its master's; a thing worn, carried or banked is whoever's has it; a house is its owner's.
 */
function characterBehind(
  world: ServerContext['world'],
  serial: number,
  depth = 0,
): number | undefined {
  if (depth > 4) return undefined;
  if (world.characters.has(serial)) return serial;
  const master = world.mobiles.get(serial)?.npc?.master;
  if (master !== undefined) return characterBehind(world, master, depth + 1);
  const house = world.houses.get(serial);
  if (house) return characterBehind(world, house.owner, depth + 1);
  const item = world.items.get(serial);
  const root = item ? world.items.rootOf(item) : undefined;
  return root?.kind === 'mobile' ? characterBehind(world, root.serial, depth + 1) : undefined;
}

/**
 * Staff do not act on those above them, as with the game's own staff commands: the name of a
 * character of higher rank than `level` that a request names, by itself or by what is its own
 * (a pet, a thing it carries, its house), if it names one. An account named by its name (its
 * password, its ban, its level) is held to more: one as high as `level` is not someone else's to
 * change either, only those above it may. `actor` is who asks: their own account is theirs.
 */
export function outrankedBy(
  ctx: ServerContext,
  level: number,
  body: Body,
  actor?: string,
): string | undefined {
  const { world } = ctx;
  const named = body['account'];
  if (
    typeof named === 'string' &&
    named.trim() !== '' &&
    named.trim().toLowerCase() !== actor?.toLowerCase() &&
    ctx.roles.levelOf(named.trim()) >= level
  )
    return named.trim();
  for (const key of NAMED_BY_SERIAL) {
    const value = body[key];
    for (const serial of Array.isArray(value) ? value : [value]) {
      if (typeof serial !== 'number') continue;
      const character = characterBehind(world, serial);
      if (character === undefined) continue;
      for (const account of ctx.accounts.all())
        if (account.characters.includes(character)) {
          if (ctx.roles.levelOf(account.username) > level)
            return world.characters.get(character)?.name ?? 'someone';
          break;
        }
    }
  }
  return undefined;
}

/**
 * What staff may change of what every shard shares, where a shard shares its
 * accounts through a login service: on such a shard only the service's own
 * admins may. A shard's own admin still gives roles on it, and forgives
 * failed logins, at its port and the service's.
 */
export const SHARED_ACTIONS: ReadonlySet<string> = new Set([
  '/api/accounts/create',
  '/api/accounts/password',
  '/api/accounts/ban',
  '/api/accounts/comment',
  '/api/accounts/tag',
  '/api/accounts/restrict',
  '/api/accounts/delete',
  '/api/firewall/add',
  '/api/firewall/remove',
]);

/** An import of another shard's settings, as the record of what was done keeps it: not the whole file. */
/** A key passed on by a login service too old to pass on its scopes as well. */
const unscopedKey = (request: Pick<PanelRequest, 'key'>): boolean =>
  request.key !== undefined && request.key.scopes === undefined;

const UPDATE_LOGIN_SERVICE =
  "This reaches past its own area, and the login service did not pass on the key's scopes to check that against. Update the login service first.";

function importRecord(body: Body): Body {
  const file = body['file'];
  const of = (key: string): unknown =>
    file && typeof file === 'object' && !Array.isArray(file) ? (file as Body)[key] : undefined;
  return {
    dryRun: body['dryRun'] === true,
    ...(typeof of('shard') === 'string' ? { from: of('shard') } : {}),
    ...(typeof of('made') === 'string' ? { made: of('made') } : {}),
  };
}

export interface PanelRequest {
  /** An account signed in to a panel, or an API key as "key:<name>". */
  actor: string;
  /**
   * For an API key, whether it has the protected scope, and its scopes. Whoever passes it on checks
   * the scope of the area asked for; the scopes here decide what an action reaches past it (another
   * action it is as good as, a part of a settings file).
   */
  key?: { protected: boolean; scopes?: string[] };
  /** A panel signed in at the login service, by one of its admins: an admin on every shard. */
  serviceAdmin?: boolean;
  /** Asked by the host that runs the service, on its own key: set only by the login service itself. */
  byHost?: boolean;
  sensitiveAccount?: boolean;
  address: string;
  /** The panel session asking, where one is: an action that ends an account's sessions may spare it. */
  session?: string;
  /** The session's admin gave their password lately (admin-server.ts): an action that asks for it again does not. */
  confirmed?: boolean;
  method: string;
  /** The panel's name for it, "/api/...". */
  path: string;
  query: URLSearchParams;
  body?: Body;
}

export type PanelAnswer =
  | { status: number; json: unknown }
  | { status: number; binary: Buffer; headers: Record<string, string> };

export class PanelRequests {
  private readonly ctx: ServerContext;
  private readonly reads: Record<string, Read>;
  private readonly actions: Record<string, Action>;
  private readonly audit: AuditLog;
  /** Each map's overview picture, drawn once: the land does not change while the server runs. */
  private readonly mapImages = new Map<number, Promise<Buffer>>();
  /** Squares of the detailed map already drawn, the most recently asked for last. */
  private readonly mapChunks = new Map<string, Promise<Buffer>>();
  /** The client's art, as the panel draws windows with it. */
  private readonly art: ArtRequests;
  /** Wrong passwords given when asked to confirm, by account. */
  private readonly wrongConfirmations = new Map<string, { count: number; resetAt: number }>();
  /** Ends an account's panel sessions, where this side keeps them. */
  private readonly endSessionsOf: (account: string) => void;

  constructor(
    ctx: ServerContext,
    api: { reads: Record<string, Read>; actions: Record<string, Action> },
    audit: AuditLog,
    endSessionsOf: (account: string) => void = () => undefined,
  ) {
    this.ctx = ctx;
    ({ reads: this.reads, actions: this.actions } = api);
    this.audit = audit;
    this.endSessionsOf = endSessionsOf;
    this.art = new ArtRequests(() => clientDataDir(ctx.config, ctx.world.era).dir);
  }

  /** What there is: the reads, and the actions with whether each asks for a password (or depends on what is sent). */
  endpoints(): { reads: string[]; actions: Record<string, boolean | 'sometimes'> } {
    return {
      reads: Object.keys(this.reads),
      actions: Object.fromEntries(
        Object.entries(this.actions).map(([name, action]) => [
          name,
          action.sensitive === undefined || action.sensitive === false
            ? false
            : action.sensitive === true
              ? true
              : 'sometimes',
        ]),
      ),
    };
  }

  /** The rank of a panel's account here: 0 a player, higher for each access level up. */
  levelOf(request: Pick<PanelRequest, 'actor' | 'serviceAdmin' | 'key'>): number {
    if (request.key || request.serviceAdmin) return this.ctx.roles.topRank;
    return this.ctx.roles.levelOf(request.actor);
  }

  /** What a panel's account may do here: everything for a key or the login service's admins, else as their level says. */
  mayOf(request: Pick<PanelRequest, 'actor' | 'serviceAdmin' | 'key'>): May {
    // A key may what its scopes say of each area, and every power; one passed on without them, everything.
    const scopes = request.key?.scopes;
    if (scopes)
      return (permission) => {
        const [kind, area] = permission.split(':');
        if (
          (kind !== 'read' && kind !== 'change') ||
          !(AREAS as readonly string[]).includes(area ?? '')
        )
          return true;
        return scopeAllows(scopes, area as Area, kind === 'read' ? 'read' : 'write');
      };
    if (request.key || request.serviceAdmin) return MAY_ALL;
    const { roles } = this.ctx;
    return (permission) => roles.may(request.actor, permission);
  }

  /** The character of an account that is in the world now, if one is. */
  private inGame(account: string) {
    const name = account.toLowerCase();
    return [...this.ctx.sessions.values()].find(
      (conn) => conn.mobile && conn.account?.username.toLowerCase() === name,
    )?.mobile;
  }

  /** Runs a request, answering as the HTTP side should: an error is an answer too. */
  async run(request: PanelRequest): Promise<PanelAnswer> {
    try {
      return await this.answer(request);
    } catch (error) {
      if (error instanceof HttpError)
        return { status: error.status, json: { error: error.message } };
      this.ctx.log.error(
        `panel: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
      return { status: 500, json: { error: 'Something went wrong on the server.' } };
    }
  }

  private async answer(request: PanelRequest): Promise<PanelAnswer> {
    const { actor, path, query } = request;
    const level = this.levelOf(request);
    if (level < STAFF_LEVEL) throw new HttpError(401, 'Sign in first.');
    const may = this.mayOf(request);
    // The top of the shard (its Owners, the login service's admins, a key) outranks everyone, themselves too.
    const top = level >= this.ctx.roles.topRank;
    const staff = { level, account: request.key ? undefined : actor, may };
    const entry = CATALOG[path];
    // A key reaches only what the catalogue offers keys; its scopes were checked on the way in.
    if (request.key && (!entry || entry.panelOnly))
      throw new HttpError(404, 'There is nothing at that address. GET /v1 lists what there is.');
    // What only someone with a character in the game can use: where they stand, and a click there.
    const me = path.startsWith('/api/staff/') && !request.key ? this.inGame(actor) : undefined;

    if (request.method === 'GET') {
      if (!request.key) {
        // The client's art for the panel's windows: for whoever may read what the folder has.
        if (ArtRequests.handles(path)) {
          const notYours = refusal(may, '/api/art', 'read');
          if (notYours?.hidden) throw new HttpError(404, 'There is nothing here.');
          if (notYours) throw new HttpError(403, notYours.message);
          return await this.art.answer(path, query);
        }
        if (path === '/api/map') return await this.sendMap(query);
        if (path === '/api/map/detail') return await this.sendMapChunk(query);
        if (path === '/api/staff/you')
          return {
            status: 200,
            json: me
              ? {
                  online: true,
                  serial: me.serial,
                  name: me.name,
                  map: me.map,
                  x: me.x,
                  y: me.y,
                  z: me.z,
                }
              : { online: false },
          };
        // Your own buttons and places, kept by account (staff-buttons.ts).
        if (path === '/api/staff/prefs') return { status: 200, json: prefsOf(this.ctx, actor) };
      }
      const read = this.reads[path];
      if (!read) throw new HttpError(404, 'There is nothing here.');
      const notYours = refusal(may, path, 'read');
      if (notYours)
        throw new HttpError(
          notYours.hidden ? 404 : 403,
          notYours.hidden ? 'There is nothing here.' : notYours.message,
        );
      // An export holds parts of other areas, each for a key whose scopes reach it.
      if (path === '/api/settings/export' && unscopedKey(request))
        throw new HttpError(403, UPDATE_LOGIN_SERVICE);
      if (path === '/api/session') {
        // Who is signed in, their level, and what it may do, so the pages show only what will answer.
        return {
          status: 200,
          json: { ...((await read(actor, query)) as object), ...accessOf(this.ctx, actor, top) },
        };
      }
      return {
        status: 200,
        json: await read(
          actor,
          query,
          staff,
          request.key ? { keyScopes: request.key.scopes ?? [] } : undefined,
        ),
      };
    }
    if (request.method !== 'POST') throw new HttpError(405, 'That method is not supported.');
    const body = request.body ?? {};

    if (path === '/api/staff/target' && !request.key) {
      if (!me)
        throw new HttpError(
          409,
          'Log a character of this account in to the game first: the click happens there.',
        );
      // Held open until they click or press Escape in the game; the tool gives up after five minutes.
      // `prompt` says in the game what the click is for ("Click the person to jail.").
      return {
        status: 200,
        json: { ok: true, picked: await pickInGame(this.ctx.world, me, body['prompt']) },
      };
    }
    if (path === '/api/staff/prefs' && !request.key)
      return { status: 200, json: { ok: true, ...savePrefs(this.ctx, actor, body) } };
    // A "[" command, run as your character in the game: who may use which is the game's to say, by their rank.
    if (path === '/api/staff/command' && !request.key) {
      if (!me)
        throw new HttpError(
          409,
          'Log a character of this account in to the game first: the command is run as them.',
        );
      const text = typeof body['text'] === 'string' ? body['text'] : '';
      const done = await runStaffCommand(this.ctx, me, text);
      this.audit.record({
        admin: actor,
        address: request.address,
        action: 'staff/command',
        detail: { text: done.command, character: me.serial },
        outcome: done.replies.length > 0 ? done.replies.slice(0, 3).join(' | ') : 'ran',
        ok: done.ran,
      });
      this.ctx.log.info(`admin panel: ${actor} ran ${done.command} as ${me.name}`);
      return { status: 200, json: { ok: true, ...done } };
    }

    const action = this.actions[path];
    if (!action) throw new HttpError(404, 'There is nothing here.');
    // Not reached at all: as if it were not there. Reached, but a power short: said so.
    const notYours = refusal(may, path, 'action');
    if (notYours?.hidden) throw new HttpError(404, 'There is nothing here.');
    const name = path.slice('/api/'.length);
    // the key a host hands over is never recorded, whatever was sent as it
    const recorded = withoutSecrets(
      path === '/api/scripts/packages/adopt' && 'key' in body
        ? { ...body, key: '(hidden)' }
        : // A settings file is long: which shard's it is, and when it was made, say which it was.
          path === '/api/settings/import'
          ? importRecord(body)
          : body,
    );
    const record = (outcome: string, ok: boolean): void => {
      this.audit.record({
        admin: actor,
        address: request.address,
        action: name,
        detail: recorded,
        outcome,
        ok,
      });
      this.ctx.log[ok ? 'info' : 'warn'](
        `${request.key ? 'api' : 'admin panel'}: ${actor} ${name} ${JSON.stringify(recorded)} -> ${outcome}`,
      );
    };

    try {
      if (notYours) throw new HttpError(403, notYours.message);
      // What reaches past its own area is checked against the key's scopes, which an older login
      // service does not pass on: without them, refused rather than let through. An import, preview
      // and all, reads and changes parts of other areas whatever it brings.
      const alsoNeeded = action.alsoNeeds?.(body) ?? [];
      if (unscopedKey(request) && (alsoNeeded.length > 0 || path === '/api/settings/import'))
        throw new HttpError(403, UPDATE_LOGIN_SERVICE);
      for (const other of alsoNeeded) {
        const short = refusal(may, other, 'action');
        if (short)
          throw new HttpError(
            403,
            short.hidden
              ? request.key
                ? `This key lacks the scope "${permissionsFor(other, 'action')[0]?.replace(/^change:(.*)$/, '$1:write')}" that this needs too.`
                : 'Your access level may not do that.'
              : short.message,
          );
      }
      const sensitive =
        request.sensitiveAccount ||
        (typeof action.sensitive === 'function'
          ? action.sensitive(body)
          : action.sensitive === true);
      // What every shard shares is for the login service's admins, where there is a login service.
      if (
        this.ctx.loginService &&
        SHARED_ACTIONS.has(path) &&
        !request.serviceAdmin &&
        !request.key
      )
        throw new HttpError(
          403,
          "Accounts and the firewall are shared by every shard: that needs one of the login service's admins.",
        );
      if (sensitive && request.key) {
        if (!request.key.protected)
          throw new HttpError(403, 'This needs a key with the "protected" scope.');
      } else if (sensitive) {
        const password = typeof body['confirmPassword'] === 'string' ? body['confirmPassword'] : '';
        // A session is not a way to try passwords without end: after a handful of wrong ones it waits,
        // and so does a password given lately, which may have been one of the tries.
        const who = actor.toLowerCase();
        const wrong = this.wrongConfirmations.get(who);
        if (wrong && wrong.resetAt < Date.now()) this.wrongConfirmations.delete(who);
        else if ((password || request.confirmed) && wrong && wrong.count >= WRONG_CONFIRMATIONS)
          throw new HttpError(
            429,
            'Too many wrong passwords. Wait ten minutes, sign in again and try once more.',
          );
      }
      if (sensitive && !request.key && !request.confirmed) {
        const password = typeof body['confirmPassword'] === 'string' ? body['confirmPassword'] : '';
        const who = actor.toLowerCase();
        const check = password
          ? await this.ctx.accounts.authenticate(actor, password, false)
          : undefined;
        if (check?.ok) this.wrongConfirmations.delete(who);
        if (!check?.ok) {
          // Not recorded as a failure when no password was sent: that is just the panel finding out it has to ask.
          if (password) {
            record('wrong password when asked to confirm', false);
            const counted = this.wrongConfirmations.get(who) ?? {
              count: 0,
              resetAt: Date.now() + CONFIRMATION_WINDOW_MS,
            };
            this.wrongConfirmations.set(who, counted);
            // The last of them ends the account's sessions: whoever holds one must sign in again, which is limited too.
            if (++counted.count >= WRONG_CONFIRMATIONS) {
              record('too many wrong passwords when asked to confirm: signed out', false);
              this.endSessionsOf(actor);
            }
          }
          return {
            status: 403,
            json: {
              error: password ? 'That is not your password.' : 'Enter your password to confirm.',
              needsPassword: true,
            },
          };
        }
      }
      // Nobody acts on those above them: a game master not on an admin's character, nor on what is theirs.
      const above = top
        ? undefined
        : outrankedBy(
            this.ctx,
            level,
            action.accountIsRecipient ? { ...body, account: undefined } : body,
            request.key ? undefined : actor,
          );
      if (above !== undefined)
        throw new HttpError(403, `${above} is not below you: that needs a higher level.`);
      const result = await action.run(body, actor, {
        session: request.session,
        staff,
        ...(request.byHost ? { byHost: true } : {}),
        ...(request.key ? { keyScopes: request.key.scopes ?? [] } : {}),
      });
      const message = typeof result === 'string' ? result : result.message;
      record(message, true);
      return {
        status: 200,
        json: { ...(typeof result === 'string' ? {} : result.data), ok: true, message },
      };
    } catch (error) {
      if (error instanceof HttpError) record(error.message, false);
      throw error;
    }
  }

  /** The map asked for by `map` (Felucca, 0, if not said), of those the world has open. */
  private mapAsked(query: URLSearchParams): number {
    const asked = query.get('map');
    if (asked === null || asked === '') return 0;
    const id = Number(asked);
    const { world } = this.ctx;
    if (!Number.isInteger(id) || !world.maps.has(id) || !world.mapOpen(id))
      throw new HttpError(400, `The world has no map ${asked} open.`);
    return id;
  }

  /** A picture of a map, drawn on the pictures' own thread and kept in `kept`; one that could not be drawn is not. */
  private drawn<K>(kept: Map<K, Promise<Buffer>>, key: K, ask: PictureAsk): Promise<Buffer> {
    const picture = pictureOf(ask).then((made) => {
      if (!('data' in made)) throw new HttpError(404, 'There is nothing here.');
      return Buffer.from(made.data.buffer, made.data.byteOffset, made.data.byteLength);
    });
    picture.catch(() => {
      if (kept.get(key) === picture) kept.delete(key);
    });
    kept.set(key, picture);
    return picture;
  }

  private async sendMap(query: URLSearchParams): Promise<PanelAnswer> {
    const { world } = this.ctx;
    const id = this.mapAsked(query);
    const map = world.map(id);
    if (!map.tiles || !world.radarColors)
      throw new HttpError(404, 'The client data files are not loaded, so there is no map to draw.');
    const image =
      this.mapImages.get(id) ??
      this.drawn(this.mapImages, id, {
        kind: 'map',
        tiles: map.tiles.sources(),
        radarColors: world.radarColors,
        width: map.width,
        height: map.height,
      });
    return {
      status: 200,
      binary: await image,
      headers: {
        'Cache-Control': 'private, max-age=3600',
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'gzip',
      },
    };
  }

  /** One square of the map at a pixel a tile, for the panel's map when it is zoomed in. */
  private async sendMapChunk(query: URLSearchParams): Promise<PanelAnswer> {
    const { world } = this.ctx;
    const id = this.mapAsked(query);
    const map = world.map(id);
    if (!map.tiles || !world.radarColors)
      throw new HttpError(404, 'The client data files are not loaded, so there is no map to draw.');
    const cx = Number(query.get('cx'));
    const cy = Number(query.get('cy'));
    const inside =
      Number.isInteger(cx) &&
      Number.isInteger(cy) &&
      cx >= 0 &&
      cy >= 0 &&
      cx * MAP_CHUNK < map.width &&
      cy * MAP_CHUNK < map.height;
    if (!inside) throw new HttpError(400, 'There is no such square of the map.');
    const key = `${id}:${cx},${cy}`;
    let chunk = this.mapChunks.get(key);
    // Kept while it is being looked at; the squares nobody has asked for longest make room.
    if (chunk) {
      this.mapChunks.delete(key);
      this.mapChunks.set(key, chunk);
    } else
      chunk = this.drawn(this.mapChunks, key, {
        kind: 'square',
        tiles: map.tiles.sources(),
        radarColors: world.radarColors,
        cx,
        cy,
      });
    if (this.mapChunks.size > 128) this.mapChunks.delete(this.mapChunks.keys().next().value ?? key);
    return {
      status: 200,
      binary: await chunk,
      headers: {
        'Cache-Control': 'private, max-age=3600',
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'gzip',
      },
    };
  }
}
