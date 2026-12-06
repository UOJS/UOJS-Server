import type { ServerContext } from '../network/connection.ts';
import type { Creature, Spot } from '../scripting/api.ts';
import type { Mobile } from '../world/mobile.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The panel's and the API's way to three systems other systems build on:
 * instances (a private copy of a place for each party), encounters (a boss's
 * fight in phases) and definitions (things made on the panel as JSON). Each
 * is a script system (scripts/game/instances, encounters, definitions),
 * reached through the service it offers; the server never imports scripts.
 */

interface InstanceRoom {
  map: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
interface InstanceKind {
  name: string;
  title?: string;
  most?: number;
  lasts?: number;
  away?: number | null;
  file?: string;
}
interface Instance {
  id: number;
  kind: string;
  title: string;
  room: InstanceRoom;
  roomNumber: number;
  began: number;
  members: readonly number[];
  everyone: readonly number[];
  open: boolean;
  timeLeft(): number | null;
  end(why?: string): void;
}
interface Instances {
  kinds(): InstanceKind[];
  all(): Instance[];
  get(id: number): Instance | undefined;
  leave(who: number, why?: string): boolean;
  free(kind: string): number;
}
interface Encounters {
  list(): unknown[];
  fights(): unknown[];
  fight(serial: number): unknown;
  attach(creature: Creature, name: string): string | undefined;
  detach(serial: number): boolean;
  reset(serial: number): boolean;
  toPhase(serial: number, phase?: string): string | undefined;
  use(serial: number, ability: string): string | undefined;
}
interface Draft {
  kind: string;
  name: string;
  description: string;
  group: string;
  numbers: Record<string, { label: string; least: number; most: number; default: number }>;
  definition: unknown;
}
interface Definitions {
  kinds(): {
    kind: string;
    title: string;
    description: string;
    examples?: Record<string, unknown>;
    guide?: string;
  }[];
  list(kind?: string): (Draft & { by: string; at: string })[];
  check(draft: Draft): string | undefined;
  summary(draft: Draft): string[];
  save(
    draft: Draft,
    by: string,
    options?: { renamedFrom?: string },
  ): { saved: string; new: boolean } | { error: string };
  remove(kind: string, name: string, by: string): string | { error: string };
}

export function buildSupportApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const service = <T>(name: string, what: string): T => {
    const found = ctx.world.services.get(name) as T | undefined;
    if (!found) throw new HttpError(409, `The ${what} system is switched off.`);
    return found;
  };
  const instances = () => service<Instances>('instances', 'instances');
  const encounters = () => service<Encounters>('encounters', 'encounters');
  const definitions = () => service<Definitions>('definitions', 'definitions');
  const words = (value: unknown, what: string): string => {
    if (typeof value !== 'string' || value.trim() === '')
      throw new HttpError(400, `Say which ${what}.`);
    return value.trim();
  };
  const serialOf = (value: unknown, what = 'serial'): number => {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Say which, by its ${what}.`);
    return n;
  };
  const creatureOf = (value: unknown): Creature => {
    const mobile = ctx.world.mobiles.get(serialOf(value));
    if (!mobile) throw new HttpError(404, 'There is nobody with that serial in the world.');
    if (!mobile.npc) throw new HttpError(409, 'That is a player, not a creature.');
    return ctx.scripts.being(mobile);
  };
  const said = (problem: string | undefined, status = 409): void => {
    if (problem)
      throw new HttpError(
        problem.startsWith('There is no') || problem.includes(' has no ') ? 404 : status,
        problem,
      );
  };
  const json = (value: string | null, what: string): unknown => {
    if (value === null || value === '') return undefined;
    try {
      return JSON.parse(value);
    } catch {
      throw new HttpError(400, `The ${what} is not JSON.`);
    }
  };
  /** The character of an account in the world now, if one is. */
  const inGame = (account: string): Mobile | undefined => {
    const name = account.toLowerCase();
    return [...ctx.sessions.values()].find(
      (conn) => conn.mobile && conn.account?.username.toLowerCase() === name,
    )?.mobile;
  };
  const draftOf = (body: Body): Draft => ({
    kind: words(body['kind'], 'kind'),
    name: typeof body['name'] === 'string' ? body['name'] : '',
    description: typeof body['description'] === 'string' ? body['description'] : '',
    group: typeof body['group'] === 'string' ? body['group'] : '',
    numbers:
      typeof body['numbers'] === 'object' && body['numbers'] !== null
        ? (body['numbers'] as Draft['numbers'])
        : {},
    definition: body['definition'],
  });

  const reads: Record<string, Read> = {
    '/api/instances': () => {
      const found = ctx.world.services.get('instances') as Instances | undefined;
      if (!found) return { available: false, kinds: [], open: [] };
      const now = ctx.scripts.engine.now();
      return {
        available: true,
        kinds: found.kinds().map((kind) => ({
          name: kind.name,
          title: kind.title ?? kind.name,
          free: found.free(kind.name),
          most: kind.most ?? 8,
          lasts: kind.lasts ?? null,
          away: kind.away === undefined ? 300 : kind.away,
          file: kind.file ?? null,
        })),
        open: found.all().map((one) => ({
          id: one.id,
          kind: one.kind,
          title: one.title,
          room: one.roomNumber,
          ...one.room,
          seconds: Math.round(now - one.began),
          timeLeft: one.timeLeft() === null ? null : Math.round(one.timeLeft()!),
          members: one.members.map((serial) => {
            const mobile = ctx.world.mobiles.get(serial);
            return {
              serial,
              name:
                mobile?.name ??
                ctx.world.characters.get(serial)?.name ??
                `0x${serial.toString(16)}`,
              away: !mobile,
            };
          }),
          everyone: one.everyone.length,
        })),
      };
    },
    '/api/encounters': () => {
      const found = ctx.world.services.get('encounters') as Encounters | undefined;
      if (!found) return { available: false, encounters: [], fights: [] };
      return { available: true, encounters: found.list(), fights: found.fights() };
    },
    '/api/definitions': () => {
      const found = ctx.world.services.get('definitions') as Definitions | undefined;
      if (!found) return { available: false, kinds: [], saved: [] };
      return {
        available: true,
        kinds: found.kinds().map((kind) => ({
          kind: kind.kind,
          title: kind.title,
          description: kind.description,
          examples: kind.examples ?? {},
          guide: kind.guide ?? null,
        })),
        saved: found.list(),
      };
    },
    '/api/definitions/check': (_admin, query) => {
      const draft: Draft = {
        kind: words(query.get('kind'), 'kind'),
        name: query.get('name') ?? '',
        description: '',
        group: '',
        numbers: (json(query.get('numbers'), 'numbers') as Draft['numbers'] | undefined) ?? {},
        definition: json(query.get('definition'), 'definition'),
      };
      const problem = definitions().check(draft);
      return {
        ok: problem === undefined,
        problem: problem ?? null,
        summary: problem ? [] : definitions().summary(draft),
      };
    },
  };

  const actions: Record<string, Action> = {
    '/api/instances/end': {
      run: (body, admin) => {
        const one = instances().get(serialOf(body['id'], 'id'));
        if (!one) throw new HttpError(404, 'There is no such instance open.');
        one.end('staff');
        return `${one.title} ${one.id} is ended, and everyone in it sent back (${admin}).`;
      },
    },
    '/api/instances/leave': {
      run: (body) => {
        const serial = serialOf(body['serial']);
        if (!instances().leave(serial, 'staff'))
          throw new HttpError(404, 'They are in no instance.');
        return 'They are put out, and sent back where they went in.';
      },
    },
    '/api/encounters/attach': {
      run: (body) => {
        const creature = creatureOf(body['serial']);
        const name = words(body['encounter'], 'encounter');
        said(encounters().attach(creature, name));
        return `${creature.name} is given ${name}.`;
      },
    },
    '/api/encounters/detach': {
      run: (body) => {
        if (!encounters().detach(serialOf(body['serial'])))
          throw new HttpError(404, 'That creature has no encounter.');
        return 'Its encounter is taken away.';
      },
    },
    '/api/encounters/reset': {
      run: (body) => {
        if (!encounters().reset(serialOf(body['serial'])))
          throw new HttpError(404, 'That creature has no encounter.');
        return 'It is put back whole, its fight over.';
      },
    },
    '/api/encounters/phase': {
      run: (body) => {
        const phase =
          typeof body['phase'] === 'string' && body['phase'] !== '' ? body['phase'] : undefined;
        said(encounters().toPhase(serialOf(body['serial']), phase));
        return phase ? `Moved to ${phase}.` : 'Moved to its next phase.';
      },
    },
    '/api/encounters/use': {
      run: (body) => {
        const ability = words(body['ability'], 'ability');
        said(encounters().use(serialOf(body['serial']), ability));
        return `It uses ${ability}.`;
      },
    },
    '/api/encounters/spawn': {
      run: (body, admin) => {
        const kind = words(body['kind'], 'creature');
        const name = words(body['encounter'], 'encounter');
        // Where: a spot, or where your character stands.
        let at: Required<Spot>;
        if (typeof body['at'] === 'object' && body['at'] !== null) {
          const spot = body['at'] as Record<string, unknown>;
          const [x, y] = [Number(spot['x']), Number(spot['y'])];
          if (!Number.isInteger(x) || !Number.isInteger(y))
            throw new HttpError(400, 'The spot is to have x and y.');
          const map = spot['map'] === undefined ? 0 : Number(spot['map']);
          at = {
            map,
            x,
            y,
            z: spot['z'] === undefined ? ctx.world.surfaceZ(map, x, y, 0) : Number(spot['z']),
          };
        } else {
          const me = inGame(admin);
          if (!me)
            throw new HttpError(
              409,
              'Say where (`at`), or log a character of this account in to the game: it comes beside them.',
            );
          at = { map: me.map, x: me.x + 1, y: me.y, z: me.z };
        }
        if (!ctx.world.content.creatures[kind.toLowerCase().replaceAll(' ', '')])
          throw new HttpError(404, `There is no creature called ${kind}.`);
        const mobile = ctx.npcs.spawn(kind.toLowerCase().replaceAll(' ', ''), at, 0);
        if (!mobile) throw new HttpError(409, 'It could not be made there.');
        const creature = ctx.scripts.being(mobile) as Creature;
        const problem = encounters().attach(creature, name);
        if (problem) {
          creature.remove();
          said(problem);
        }
        return {
          message: `${creature.name} stands at ${at.x}, ${at.y}, given ${name}.`,
          data: { serial: mobile.serial },
        };
      },
    },
    // What is made on the panel changes the game for everyone: an admin's, as switching a script is. A game master looks.
    '/api/definitions/save': {
      adminOnly: true,
      run: (body, admin) => {
        const renamedFrom =
          typeof body['renamedFrom'] === 'string' ? body['renamedFrom'] : undefined;
        const done = definitions().save(draftOf(body), admin, renamedFrom ? { renamedFrom } : {});
        if ('error' in done) throw new HttpError(422, done.error);
        return {
          message: `${done.new ? 'Made' : 'Saved'} ${done.saved}.`,
          data: { name: done.saved, new: done.new },
        };
      },
    },
    '/api/definitions/delete': {
      adminOnly: true,
      run: (body, admin) => {
        const done = definitions().remove(
          words(body['kind'], 'kind'),
          words(body['name'], 'name'),
          admin,
        );
        if (typeof done !== 'string') throw new HttpError(404, done.error);
        return done;
      },
    },
  };
  return { reads, actions };
}
