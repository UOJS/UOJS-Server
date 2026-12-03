import type { ServerContext } from '../network/connection.ts';
import type { EffectPlace } from '../scripting/api.ts';
import type { Mobile } from '../world/mobile.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * The effects named by the scripts (scripts/game/_fx/presets.ts), for the
 * panel's Effects page and the API: the catalogue of them, one planned (what
 * plays where and when, which the panel draws over a patch of ground), and
 * one played in the world: at your own character, at someone or something by
 * serial, or at a spot.
 *
 * The catalogue and plans come through the object `_fx` puts on
 * `globalThis` (`Symbol.for('uojs.effects')`); playing goes through the
 * `effects` system's service, which has the game's clock to send them by.
 */

interface Number_ {
  key: string;
  label: string;
  least: number;
  most: number;
  default: number;
}
interface Catalogue {
  version: number;
  effects: {
    name: string;
    description: string;
    group: string;
    aims: 'facing' | 'target' | null;
    numbers: Number_[];
    file: string | null;
    definition?: unknown;
  }[];
}
interface Planned {
  name: string;
  numbers: Record<string, number>;
  shots: unknown[];
  touches: unknown[];
  landings: unknown[];
  sounds: unknown[];
  lasts: number;
  trimmed: number;
}
interface Bridge {
  catalogue(): Catalogue;
  plan(
    name: string,
    options?: {
      numbers?: Record<string, number | undefined>;
      facing?: number;
      target?: { dx: number; dy: number; dz?: number };
      seed?: number;
    },
  ): Planned | undefined;
  planDefinition?(
    definition: unknown,
    options?: {
      numbers?: Record<string, number>;
      facing?: number;
      target?: { dx: number; dy: number; dz?: number };
      seed?: number;
    },
  ): Omit<Planned, 'name' | 'numbers'> | { error: string };
}
/**
 * Whether the effects library refused to plan an effect for what it is (`_fx`'s DefinitionError, a fault in it, or
 * EffectTooBigError, more work than it may be) rather than failing: told by its class's name, as the core does not
 * import the scripts.
 */
function refusedPlan(error: unknown): error is Error {
  return (
    error instanceof Error &&
    (error.constructor.name === 'DefinitionError' || error.constructor.name === 'EffectTooBigError')
  );
}

interface Service {
  play(
    name: string,
    at: EffectPlace,
    asked?: {
      numbers?: Record<string, number | undefined>;
      facing?: number;
      target?: EffectPlace;
    },
  ): { name: string; lasts: number; shots: number; trimmed: number } | { error: string };
  playing(): unknown[];
  stop(id: number | 'all', by: string): number;
  made(): unknown[];
  save(
    made: {
      name: string;
      description: string;
      group: string;
      numbers: Record<string, Number_>;
      definition: unknown;
    },
    by: string,
  ): { saved: string; new: boolean } | { error: string };
  remove(name: string, by: string): string | { error: string };
  placed(): { id: number }[];
  place(
    effect: string,
    at: { map: number; x: number; y: number; z: number },
    options: { numbers?: Record<string, number | undefined>; every?: number; facing?: number },
    by: string,
  ): { id: number; effect: string; every: number } | { error: string };
  unplace(id: number, by: string): string | { error: string };
  counts(): { sent: number; dropped: number; perSecond: number };
}

const BRIDGE = Symbol.for('uojs.effects');
export const effectsBridge = (): Bridge | undefined =>
  (globalThis as { [BRIDGE]?: Bridge })[BRIDGE];

export function buildEffectsApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const bridge = (): Bridge => {
    const found = effectsBridge();
    if (!found) throw new HttpError(404, 'No script has named any effects (none are read).');
    return found;
  };
  const words = (value: unknown, what: string): string => {
    if (typeof value !== 'string' || value.trim() === '')
      throw new HttpError(400, `Say which ${what}.`);
    return value.trim();
  };
  const numberOr = (value: unknown, what: string): number | undefined => {
    if (value === undefined || value === null || value === '') return undefined;
    const n = Number(value);
    if (!Number.isFinite(n)) throw new HttpError(400, `${what} is to be a number.`);
    return n;
  };
  const effectOf = (name: string): Catalogue['effects'][number] => {
    const found = bridge()
      .catalogue()
      .effects.find((one) => one.name.toLowerCase() === name.toLowerCase());
    if (!found) throw new HttpError(404, `There is no effect called "${name}".`);
    return found;
  };
  /** Its numbers as asked: each by its key, from the query or the body (or the body's `numbers`). */
  const numbersFrom = (
    effect: Catalogue['effects'][number],
    get: (key: string) => unknown,
  ): Record<string, number | undefined> =>
    Object.fromEntries(effect.numbers.map((n) => [n.key, numberOr(get(n.key), n.label)]));

  const service = (): Service => {
    const found = ctx.world.services.get('effects') as Service | undefined;
    if (!found) throw new HttpError(409, 'The effects system is switched off.');
    return found;
  };
  const said = <T>(answer: T | { error: string }, status = 400): T => {
    if (typeof answer === 'object' && answer !== null && 'error' in answer)
      throw new HttpError(status, (answer as { error: string }).error);
    return answer as T;
  };

  /** The character of an account in the world now, if one is. */
  const inGame = (account: string): Mobile | undefined => {
    const name = account.toLowerCase();
    return [...ctx.sessions.values()].find(
      (conn) => conn.mobile && conn.account?.username.toLowerCase() === name,
    )?.mobile;
  };
  /** A place from the body: a serial, a spot (`x`, `y`, `z`, `map`), or nothing. */
  const placeFrom = (value: unknown, what: string): EffectPlace | undefined => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) {
      const serial = Number(value);
      const mobile = ctx.world.mobiles.get(serial);
      if (mobile) return ctx.scripts.being(mobile);
      const item = ctx.world.items.get(serial);
      if (item) return ctx.scripts.thing(item);
      throw new HttpError(
        404,
        `There is nobody and nothing with the serial ${serial} for the ${what}.`,
      );
    }
    if (typeof value === 'object') {
      const spot = value as Record<string, unknown>;
      const [x, y] = [Number(spot['x']), Number(spot['y'])];
      if (!Number.isInteger(x) || !Number.isInteger(y))
        throw new HttpError(400, `The ${what} is a serial, or a spot with x and y.`);
      const map = spot['map'] === undefined ? 0 : Number(spot['map']);
      if (!ctx.world.maps.has(map)) throw new HttpError(400, `There is no map ${spot['map']}.`);
      const z = spot['z'] === undefined ? ctx.world.surfaceZ(map, x, y, 0) : Number(spot['z']);
      return { map, x, y, z };
    }
    throw new HttpError(400, `The ${what} is a serial, or a spot with x and y.`);
  };

  const reads: Record<string, Read> = {
    '/api/effects': () => {
      const found = effectsBridge();
      const catalogue = found?.catalogue();
      const effects = ctx.world.services.get('effects') as Service | undefined;
      return {
        available: found !== undefined,
        version: catalogue?.version ?? 0,
        effects: catalogue?.effects ?? [],
        made: effects?.made() ?? [],
        placed: effects?.placed() ?? [],
        counts: effects?.counts() ?? null,
      };
    },
    '/api/effects/playing': () => ({ playing: service().playing() }),
    '/api/effects/plan': (_admin, query) => {
      // An effect not yet saved, from its definition: for the panel's live preview.
      const written = query.get('definition');
      if (written !== null) {
        let definition: unknown;
        try {
          definition = JSON.parse(written);
        } catch {
          throw new HttpError(400, 'The definition is not JSON.');
        }
        let numbers: Record<string, number> = {};
        const givenNumbers = query.get('numbers');
        if (givenNumbers !== null) {
          try {
            numbers = JSON.parse(givenNumbers) as Record<string, number>;
          } catch {
            throw new HttpError(400, 'The numbers are not JSON.');
          }
        }
        const planner = bridge().planDefinition;
        if (!planner) throw new HttpError(404, 'This server cannot plan a definition.');
        const facing = numberOr(query.get('facing'), 'facing');
        const tx = numberOr(query.get('tx'), 'tx');
        const ty = numberOr(query.get('ty'), 'ty');
        const seed = numberOr(query.get('seed'), 'seed');
        const planned = planner(definition, {
          numbers,
          ...(facing !== undefined ? { facing: Math.round(facing) & 7 } : {}),
          ...(tx !== undefined || ty !== undefined ? { target: { dx: tx ?? 0, dy: ty ?? 0 } } : {}),
          ...(seed !== undefined ? { seed: Math.round(seed) } : {}),
        });
        if ('error' in planned) throw new HttpError(422, planned.error);
        return { ...planned, name: null, numbers, group: null, aims: null };
      }
      const effect = effectOf(words(query.get('effect'), 'effect'));
      const tx = numberOr(query.get('tx'), 'tx');
      const ty = numberOr(query.get('ty'), 'ty');
      const facing = numberOr(query.get('facing'), 'facing');
      const seed = numberOr(query.get('seed'), 'seed');
      let planned: Planned | undefined;
      try {
        planned = bridge().plan(effect.name, {
          numbers: numbersFrom(effect, (key) => query.get(key)),
          ...(facing !== undefined ? { facing: Math.round(facing) & 7 } : {}),
          ...(tx !== undefined || ty !== undefined ? { target: { dx: tx ?? 0, dy: ty ?? 0 } } : {}),
          ...(seed !== undefined ? { seed: Math.round(seed) } : {}),
        });
      } catch (error) {
        // A saved effect that is faulty, or too big at the numbers asked, is refused as a definition would be.
        if (refusedPlan(error)) throw new HttpError(422, error.message);
        throw error;
      }
      if (!planned) throw new HttpError(404, `There is no effect called "${effect.name}".`);
      return { ...planned, group: effect.group, aims: effect.aims };
    },
  };

  const actions: Record<string, Action> = {
    '/api/effects/play': {
      run: (body: Body, admin) => {
        const effect = effectOf(words(body['effect'], 'effect'));
        const effects = service();
        const given =
          typeof body['numbers'] === 'object' && body['numbers'] !== null
            ? (body['numbers'] as Record<string, unknown>)
            : body;
        const named = placeFrom(body['at'], 'place to play it');
        const me = named === undefined ? inGame(admin) : undefined;
        if (named === undefined && !me)
          throw new HttpError(
            409,
            'Say where to play it (`at`: a serial or a spot), or log a character of this account in to the game: it plays where they stand.',
          );
        const at = named ?? ctx.scripts.being(me!);
        const target = placeFrom(body['target'], 'target');
        const facing = numberOr(body['facing'], 'facing');
        const played = effects.play(effect.name, at, {
          numbers: numbersFrom(effect, (key) => given[key]),
          ...(facing !== undefined ? { facing: Math.round(facing) & 7 } : {}),
          ...(target !== undefined ? { target } : {}),
        });
        if ('error' in played) throw new HttpError(404, played.error);
        const where =
          'serial' in at && typeof at.serial === 'number'
            ? (ctx.world.mobiles.get(at.serial)?.name ?? `serial ${at.serial}`)
            : `${(at as { x: number }).x}, ${(at as { y: number }).y}`;
        return {
          message: `Played ${played.name} at ${where}: ${played.shots} effects over ${played.lasts.toFixed(1)}s${played.trimmed > 0 ? ` (${played.trimmed} left out)` : ''}.`,
          data: {
            effect: played.name,
            shots: played.shots,
            lasts: played.lasts,
            trimmed: played.trimmed,
          },
        };
      },
    },
  };

  actions['/api/effects/save'] = {
    run: (body: Body, admin) => {
      const numbers =
        typeof body['numbers'] === 'object' && body['numbers'] !== null
          ? (body['numbers'] as Record<string, Number_>)
          : {};
      const name = words(body['name'], 'name');
      // A rename says the name it had (`renamedFrom`), as /api/definitions/save takes it: refused onto a name another
      // effect has, so that none is overwritten; the old name goes once the new is saved.
      const from =
        body['renamedFrom'] === undefined ||
        body['renamedFrom'] === null ||
        body['renamedFrom'] === ''
          ? undefined
          : words(body['renamedFrom'], 'effect it was');
      const renaming = from !== undefined && from.toLowerCase() !== name.toLowerCase();
      if (renaming) {
        effectOf(from);
        const taken = bridge()
          .catalogue()
          .effects.find((one) => one.name.toLowerCase() === name.toLowerCase());
        if (taken)
          throw new HttpError(
            422,
            `There is already an effect called "${taken.name}": choose another name, or delete that one first.`,
          );
      }
      const done = said(
        service().save(
          {
            name,
            description: typeof body['description'] === 'string' ? body['description'] : '',
            group: typeof body['group'] === 'string' ? body['group'] : '',
            numbers,
            definition: body['definition'],
          },
          admin,
        ),
        422,
      );
      if (renaming && from.toLowerCase() !== done.saved.toLowerCase())
        said(service().remove(from, admin), 409);
      return {
        message: `${renaming ? `Renamed ${from} to` : done.new ? 'Made' : 'Saved'} ${done.saved}: play it with [fx ${done.saved}.`,
        data: { name: done.saved, new: done.new, ...(renaming ? { renamedFrom: from } : {}) },
      };
    },
  };
  actions['/api/effects/delete'] = {
    run: (body: Body, admin) => said(service().remove(words(body['name'], 'effect'), admin), 404),
  };
  actions['/api/effects/place'] = {
    run: (body: Body, admin) => {
      const effect = effectOf(words(body['effect'], 'effect'));
      const given =
        typeof body['numbers'] === 'object' && body['numbers'] !== null
          ? (body['numbers'] as Record<string, unknown>)
          : body;
      // Where: a spot, or where someone or something is now; your character's feet if not said.
      const named = placeFrom(body['at'], 'place to put it');
      const me = named === undefined ? inGame(admin) : undefined;
      if (named === undefined && !me)
        throw new HttpError(
          409,
          'Say where to put it (`at`: a serial or a spot), or log a character of this account in to the game: it is put where they stand.',
        );
      const at = named ?? ctx.scripts.being(me!);
      const serial = 'serial' in at && typeof at.serial === 'number' ? at.serial : undefined;
      const mobile = serial !== undefined ? ctx.world.mobiles.get(serial) : undefined;
      const item = serial !== undefined && !mobile ? ctx.world.items.get(serial) : undefined;
      const spot = mobile
        ? { map: mobile.map, x: mobile.x, y: mobile.y, z: mobile.z }
        : item && item.place.kind === 'world'
          ? { map: item.place.map, x: item.place.x, y: item.place.y, z: item.place.z }
          : serial === undefined
            ? (at as { map: number; x: number; y: number; z: number })
            : undefined;
      if (!spot) throw new HttpError(409, 'That is carried: put it on the ground, or give a spot.');
      const every = numberOr(body['every'], 'every');
      const facing = numberOr(body['facing'], 'facing');
      const placed = said(
        service().place(
          effect.name,
          spot,
          {
            numbers: numbersFrom(effect, (key) => given[key]),
            ...(every !== undefined ? { every } : {}),
            ...(facing !== undefined ? { facing: Math.round(facing) } : {}),
          },
          admin,
        ),
        409,
      );
      return {
        message: `Placed ${placed.effect} (${placed.id}) at ${spot.x}, ${spot.y}: it plays every ${placed.every}s while players are near.`,
        data: { id: placed.id },
      };
    },
  };
  actions['/api/effects/unplace'] = {
    run: (body: Body, admin) => {
      const id = numberOr(body['id'], 'id');
      if (id === undefined) throw new HttpError(400, 'Say which, by its `id`.');
      return said(service().unplace(Math.round(id), admin), 404);
    },
  };
  actions['/api/effects/stop'] = {
    run: (body: Body, admin) => {
      if (body['all'] === true) {
        const count = service().stop('all', admin);
        return { message: `${count} stopped.`, data: { count } };
      }
      const id = numberOr(body['id'], 'id');
      if (id === undefined) throw new HttpError(400, 'Say which, by its `id`, or `all`.');
      const count = service().stop(Math.round(id), admin);
      if (count === 0) throw new HttpError(404, `Nothing is playing as ${id}.`);
      return { message: 'Stopped.', data: { count } };
    },
  };

  return { reads, actions };
}
