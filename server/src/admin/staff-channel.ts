import { StaffAssembler, staffFrames } from '@uojs/protocol';
import { CATALOG } from '../api/catalog.ts';
import type { Area } from '../api/access.ts';
import type { Connection, ServerContext } from '../network/connection.ts';
import { systemMessage } from '../network/outgoing/world.ts';
import { askTarget } from '../world/interaction.ts';
import type { Mobile } from '../world/mobile.ts';
import type { World } from '../world/world.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';
import { withoutSecrets, type AuditLog } from './history.ts';
import { SHARED_ACTIONS, outrankedBy } from './panel-requests.ts';

/**
 * The server's end of the staff channel (see @uojs/protocol's
 * staff-channel.ts): the same reads and actions the web panel and the API
 * run, asked for over the game connection by a tool beside the client.
 *
 * Who is asking is whoever is logged in on that connection, and what they may
 * do follows their role, as the staff commands do:
 *
 *   - an admin may read and do everything the panel can, except what the
 *     panel asks a password for; that is only ever given to the panel; and
 *     except, on a shard that shares its accounts through a login service,
 *     what every shard shares (accounts and the firewall), which is the
 *     service's admins' to change on its panel;
 *   - a game master may see and act on players, characters, the world, items
 *     and the content lists, and nothing to do with accounts, settings, keys,
 *     logs or the server itself; nor on an admin's character, or what is an
 *     admin's (a pet, a thing carried, a house);
 *   - anyone else gets no answer at all, as from a server that has never
 *     heard of this.
 *
 * Besides those it offers what only someone in the game can use: a targeting
 * cursor, so a thing can be picked by clicking on it.
 */

/** What a game master may read and do, by area. An admin may use everything. */
export const GM_AREAS: readonly Area[] = ['players', 'characters', 'world', 'items', 'content'];
const ROLES = ['', 'gm', 'admin'] as const;
/** Requests a connection may make in one second. */
const PER_SECOND = 40;
/** A request is small: a path and a handful of fields. */
const MAX_REQUEST = 64 * 1024;

type Role = 'gm' | 'admin';
interface Request {
  op?: unknown;
  path?: unknown;
  query?: unknown;
  body?: unknown;
}

export class StaffChannel {
  private readonly state = new WeakMap<
    Connection,
    { assembler: StaffAssembler; second: number; count: number }
  >();

  private readonly ctx: ServerContext;
  private readonly api: { reads: Record<string, Read>; actions: Record<string, Action> };
  private readonly audit: AuditLog;

  constructor(
    ctx: ServerContext,
    api: { reads: Record<string, Read>; actions: Record<string, Action> },
    audit: AuditLog,
  ) {
    this.ctx = ctx;
    this.api = api;
    this.audit = audit;
  }

  private roleOf(conn: Connection): Role | undefined {
    const role = ROLES[this.ctx.roles.levelOf(conn.account?.username ?? '')];
    return role === 'gm' || role === 'admin' ? role : undefined;
  }

  private allows(role: Role, path: string): boolean {
    const entry = CATALOG[path];
    return (
      entry !== undefined && !entry.panelOnly && (role === 'admin' || GM_AREAS.includes(entry.area))
    );
  }

  private send(conn: Connection, id: number, message: unknown): void {
    for (const frame of staffFrames(id, message)) conn.send(frame);
  }

  /** What follows the subcommand in one packet from a client. */
  receive(conn: Connection, payload: Buffer): void {
    const mobile = conn.mobile;
    const role = this.roleOf(conn);
    // To a player this does not exist.
    if (!mobile || !role) return;

    let state = this.state.get(conn);
    if (!state)
      this.state.set(
        conn,
        (state = { assembler: new StaffAssembler(MAX_REQUEST, 4), second: 0, count: 0 }),
      );
    let whole: { id: number; message: unknown } | undefined;
    try {
      whole = state.assembler.add(payload);
    } catch (error) {
      this.ctx.log.warn(
        `${conn} sent a staff message that could not be read: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    if (!whole) return;
    const { id, message } = whole;

    const second = Math.floor(Date.now() / 1000);
    if (state.second !== second) Object.assign(state, { second, count: 0 });
    if (++state.count > PER_SECOND)
      return this.send(conn, id, {
        ok: false,
        status: 429,
        message: 'Too many requests at once. Slow down.',
      });

    void this.answer(conn, mobile, role, (message ?? {}) as Request).then(
      (data) => this.send(conn, id, { ok: true, data }),
      (error: unknown) => {
        if (error instanceof HttpError)
          return this.send(conn, id, { ok: false, status: error.status, message: error.message });
        this.ctx.log.error(
          `staff channel: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
        );
        this.send(conn, id, {
          ok: false,
          status: 500,
          message: 'The server could not do that. The reason is in its log.',
        });
      },
    );
  }

  private you(mobile: Mobile): Record<string, unknown> {
    return {
      serial: mobile.serial,
      name: mobile.name,
      map: mobile.map,
      x: mobile.x,
      y: mobile.y,
      z: mobile.z,
    };
  }

  private async answer(
    conn: Connection,
    mobile: Mobile,
    role: Role,
    request: Request,
  ): Promise<unknown> {
    const account = conn.account?.username;
    const actor = `game:${account ?? ''}`;
    const staff = { level: ROLES.indexOf(role), account };
    const path = typeof request.path === 'string' ? request.path : '';
    const fields = (value: unknown): Body =>
      value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Body) : {};

    switch (request.op) {
      case 'hello':
        return {
          serverName: this.ctx.config.serverName,
          account: conn.account?.username ?? '',
          role,
          you: this.you(mobile),
          // Everything there is, so the tool can offer it all without being told about each thing in advance.
          endpoints: Object.entries(CATALOG)
            // A game master is not offered what is an admin's alone.
            .filter(
              ([name]) =>
                this.allows(role, name) &&
                (role === 'admin' || this.api.actions[name]?.adminOnly !== true),
            )
            .map(([name, entry]) => {
              const action = this.api.actions[name];
              return {
                path: name,
                kind: action ? 'act' : 'read',
                area: entry.area,
                summary: entry.summary,
                params: entry.params ?? {},
                // What the panel asks a password for is not done from here.
                panelOnly:
                  action?.sensitive === true
                    ? true
                    : action?.sensitive !== undefined
                      ? 'sometimes'
                      : false,
              };
            }),
        };

      case 'you':
        return this.you(mobile);

      case 'read': {
        const read = this.api.reads[path];
        if (!read || !this.allows(role, path))
          throw new HttpError(404, 'There is nothing by that name, or it is not for your role.');
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(fields(request.query)))
          query.set(key, String(value));
        return read(actor, query, staff);
      }

      case 'act': {
        const action = this.api.actions[path];
        if (!action || !this.allows(role, path))
          throw new HttpError(404, 'There is nothing by that name, or it is not for your role.');
        const body = fields(request.body);
        const short = path.slice('/api/'.length);
        const record = (outcome: string, ok: boolean): void => {
          this.audit.record({
            admin: actor,
            address: conn.remoteAddress,
            action: short,
            detail: withoutSecrets(body),
            outcome,
            ok,
          });
          this.ctx.log[ok ? 'info' : 'warn'](
            `staff channel: ${actor} ${short} ${JSON.stringify(withoutSecrets(body))} -> ${outcome}`,
          );
        };
        try {
          const sensitive =
            typeof action.sensitive === 'function'
              ? action.sensitive(body)
              : action.sensitive === true;
          if (sensitive)
            throw new HttpError(
              403,
              'That asks for your password, which is only ever given to the web panel. Do it there.',
            );
          // What changes the rules of the game for everyone is an admin's, whatever area it is filed under.
          if (action.adminOnly && role !== 'admin')
            throw new HttpError(403, 'That needs an admin.');
          // What every shard shares is for the login service's admins, on its panel, where there is a login service.
          if (this.ctx.loginService && SHARED_ACTIONS.has(path))
            throw new HttpError(
              403,
              "Accounts and the firewall are shared by every shard: that is done on the login service's panel, by one of its admins.",
            );
          // Nobody acts on those above them: a game master not on an admin's character, nor on what is theirs.
          const above = role === 'admin' ? undefined : outrankedBy(this.ctx, staff.level, body);
          if (above !== undefined)
            throw new HttpError(403, `${above} is of higher rank than you: that needs an admin.`);
          const result = await action.run(body, actor, { staff });
          const text = typeof result === 'string' ? result : result.message;
          record(text, true);
          return { ...(typeof result === 'string' ? {} : result.data), message: text };
        } catch (error) {
          if (error instanceof HttpError) record(error.message, false);
          throw error;
        }
      }

      case 'target':
        return this.pick(mobile);

      default:
        throw new HttpError(400, 'That is not something the staff channel does.');
    }
  }

  /** Hands the player a targeting cursor and answers with what they click on: someone, something, or a spot. */
  private pick(mobile: Mobile): Promise<unknown> {
    return pickInGame(this.ctx.world, mobile);
  }
}

/**
 * Hands a character's player a targeting cursor in the game and resolves with
 * what they click on: someone, something, or a spot. Whoever asked (the tool
 * inside the client, or one beside it signed in to the panel) gets the same answer.
 */
export function pickInGame(world: World, mobile: Mobile): Promise<unknown> {
  {
    return new Promise((resolve, reject) => {
      mobile.client?.send(
        systemMessage('Pick something for the staff tool. Press Escape to cancel.'),
      );
      askTarget(
        mobile,
        { location: true },
        (answer) => {
          const picked = world.mobiles.get(answer.serial);
          if (picked) {
            return resolve({
              kind: 'mobile',
              serial: picked.serial,
              name: picked.name,
              map: picked.map,
              x: picked.x,
              y: picked.y,
              z: picked.z,
              // A character can be looked up and acted on by its serial; a creature cannot.
              character: !picked.npc && world.characters.has(picked.serial),
              creature: picked.npc ? picked.npc.kind : null,
              hits: picked.hits,
              hitsMax: picked.hitsMax,
              dead: picked.dead,
            });
          }
          const item = answer.serial ? world.items.get(answer.serial) : undefined;
          if (item) {
            const root = world.items.rootOf(item);
            return resolve({
              kind: 'item',
              serial: item.serial,
              itemId: item.itemId,
              name: world.tileData?.itemName(item.itemId) ?? '',
              amount: item.amount,
              // Enough for a decorator to carry on from what was clicked: its colour, whether it is scenery, and just where it lies.
              hue: item.hue,
              fixed: item.fixed === true,
              ...(item.place.kind === 'world'
                ? { map: item.place.map, x: item.place.x, y: item.place.y, z: item.place.z }
                : root?.kind === 'world'
                  ? { map: root.map, x: root.x, y: root.y }
                  : {}),
              owner:
                root?.kind === 'mobile'
                  ? (world.mobiles.get(root.serial)?.name ??
                    world.characters.get(root.serial)?.name ??
                    null)
                  : null,
            });
          }
          if (answer.serial) return reject(new HttpError(404, 'Whatever that was, it is gone.'));
          // The ground is of the map the one picking stands on.
          resolve({ kind: 'ground', map: mobile.map, x: answer.x, y: answer.y, z: answer.z });
        },
        () => reject(new HttpError(499, 'Nothing was picked.')),
      );
    });
  }
}
