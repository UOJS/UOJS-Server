import type { ServerContext } from '../network/connection.ts';
import { announceItem, removeItem } from '../world/inventory.ts';
import type { ItemRecord } from '../world/item.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';

/**
 * Designs: a piece of the world captured once and stamped down again
 * elsewhere, as a decorator builds a house front, a camp or a shrine and
 * then sets it down in other places.
 *
 * A design is a named list of pieces, each where it lies from the design's
 * origin (`dx`, `dy`, `dz`), with its graphic, hue, name and whether it is
 * scenery. It is captured from a rectangle of the world: the things staff
 * laid there (on the ground, not in anything, not of a house or ship, not a
 * scripted thing that is more than its graphic), and if asked the map's own
 * statics, which become scenery when stamped. Stamping lays every piece or
 * none, and is recorded, so that any stamp of the last hundred can be taken
 * back, not only the last.
 *
 * Kept with the world (its script data, `~designs`), changed only through
 * `keep` below. Offered to the panel and the API (`buildDesignsApi`), and to
 * the game's scripts as the `designs` service, which the staff's [capture,
 * [stamp, [designs and [unstamp use.
 */

/** Where designs and stamps are kept, with what the scripts keep. */
const STORE = '~designs';
const STAMPS = 'stamps';
/** The most pieces a design may have, and so the most one stamp lays. */
export const MOST_PIECES = 2000;
/** The widest and longest a capture may reach, in tiles. */
export const MOST_SIDE = 128;
/** Stamps remembered, the newest last: each can be taken back while it is remembered. */
const STAMPS_KEPT = 100;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} '_-]{0,39}$/u;

export interface DesignPiece {
  dx: number;
  dy: number;
  dz: number;
  itemId: number;
  hue: number;
  name?: string;
  fixed: boolean;
}

export interface Design {
  name: string;
  pieces: DesignPiece[];
  by: string;
  at: string;
}

export interface Stamp {
  id: number;
  design: string;
  map: number;
  x: number;
  y: number;
  z: number;
  by: string;
  at: string;
  serials: number[];
}

interface Stamps {
  next: number;
  list: Stamp[];
}

/** What a capture is asked to take. */
export interface CaptureAsk {
  map: number;
  x: number;
  y: number;
  x2: number;
  y2: number;
  /** The heights to take, both inclusive; all if not said. */
  low?: number;
  high?: number;
  /** Things lying there (staff's); on unless said. */
  items?: boolean;
  /** The map's own statics; off unless said. */
  statics?: boolean;
  /** The origin, from which each piece's place is measured: the first corner, at the lowest piece's height, if not said. */
  origin?: { x: number; y: number; z?: number };
}

export interface Captured {
  pieces: DesignPiece[];
  /** Serials of the things taken, for "remove the originals". */
  serials: number[];
  items: number;
  statics: number;
  /** What lay there and was left out, by why. */
  skipped: { scripted: number; houses: number; outside: number };
  width: number;
  height: number;
  origin: { x: number; y: number; z: number };
}

/** A design's size: how many pieces, and the tiles it covers across (`width`) and down (`height`). */
export function footprint(pieces: readonly DesignPiece[]): {
  pieces: number;
  width: number;
  height: number;
  depth: number;
} {
  if (pieces.length === 0) return { pieces: 0, width: 0, height: 0, depth: 0 };
  const xs = pieces.map((p) => p.dx);
  const ys = pieces.map((p) => p.dy);
  const zs = pieces.map((p) => p.dz);
  return {
    pieces: pieces.length,
    width: Math.max(...xs) - Math.min(...xs) + 1,
    height: Math.max(...ys) - Math.min(...ys) + 1,
    depth: Math.max(...zs) - Math.min(...zs),
  };
}

/** Whose a stamp is, for "the last of yours": an account, whether asked from the panel or the game. */
const whose = (by: string): string => by.replace(/^game:/, '').toLowerCase();

/** A design's pieces as sent: checked, every one. Undefined and a reason when one will not do. */
function piecesOf(value: unknown): DesignPiece[] | string {
  if (!Array.isArray(value) || value.length === 0) return 'A design needs at least one piece.';
  if (value.length > MOST_PIECES) return `A design has at most ${MOST_PIECES} pieces.`;
  const pieces: DesignPiece[] = [];
  for (const [i, one] of value.entries()) {
    const p = one as Record<string, unknown>;
    const int = (key: string, least: number, most: number): number | undefined =>
      Number.isInteger(p[key]) && (p[key] as number) >= least && (p[key] as number) <= most
        ? (p[key] as number)
        : undefined;
    const dx = int('dx', -MOST_SIDE, MOST_SIDE);
    const dy = int('dy', -MOST_SIDE, MOST_SIDE);
    const dz = int('dz', -255, 255);
    const itemId = int('itemId', 1, 0xffff);
    const hue = p['hue'] === undefined ? 0 : int('hue', 0, 0xffff);
    if (
      p === null ||
      typeof p !== 'object' ||
      dx === undefined ||
      dy === undefined ||
      dz === undefined ||
      itemId === undefined ||
      hue === undefined
    )
      return `Piece ${i + 1} is to have whole numbers dx and dy (within ${MOST_SIDE}), dz (within 255), itemId (1 to 65535) and hue.`;
    const name = typeof p['name'] === 'string' && p['name'].trim() ? p['name'].trim() : undefined;
    pieces.push({ dx, dy, dz, itemId, hue, ...(name ? { name } : {}), fixed: p['fixed'] === true });
  }
  return pieces;
}

export class Designs {
  private readonly ctx: ServerContext;

  constructor(ctx: ServerContext) {
    this.ctx = ctx;
  }

  private get world() {
    return this.ctx.world;
  }

  // ---- what is kept, and the one way it changes ----

  private kept(): Map<string, unknown> {
    return this.world.scriptData.get(STORE) ?? new Map();
  }

  private keep(key: string, value: unknown): void {
    this.world.setScriptData(STORE, key, value);
  }

  list(): Design[] {
    const found: Design[] = [];
    for (const [key, value] of this.kept())
      if (key.startsWith('design:') && value && typeof value === 'object')
        found.push(value as Design);
    return found.sort((a, b) => a.name.localeCompare(b.name));
  }

  get(name: string): Design | undefined {
    const found = this.kept().get(`design:${name.trim().toLowerCase()}`);
    return found && typeof found === 'object' ? (found as Design) : undefined;
  }

  stamps(): Stamp[] {
    return this.stampsKept().list;
  }

  private stampsKept(): Stamps {
    const found = this.kept().get(STAMPS) as Stamps | undefined;
    return found && Array.isArray(found.list) ? found : { next: 1, list: [] };
  }

  /** Saves a design under its name, in place of any of that name. */
  save(name: string, pieces: DesignPiece[], by: string, renamedFrom?: string): Design {
    const trimmed = name.trim();
    if (!NAME.test(trimmed))
      throw new HttpError(
        400,
        'A design is named with 1 to 40 letters, numbers, spaces, hyphens or apostrophes, starting with a letter or number.',
      );
    const design: Design = { name: trimmed, pieces, by, at: new Date().toISOString() };
    this.keep(`design:${trimmed.toLowerCase()}`, design);
    if (renamedFrom !== undefined && renamedFrom.trim().toLowerCase() !== trimmed.toLowerCase())
      this.keep(`design:${renamedFrom.trim().toLowerCase()}`, undefined);
    this.world.events.emit('design.saved', {
      name: trimmed,
      pieces: pieces.length,
      by,
      ...(renamedFrom !== undefined && renamedFrom.trim().toLowerCase() !== trimmed.toLowerCase()
        ? { renamedFrom: renamedFrom.trim() }
        : {}),
    });
    return design;
  }

  remove(name: string, by: string): Design {
    const design = this.named(name);
    this.keep(`design:${design.name.toLowerCase()}`, undefined);
    this.world.events.emit('design.deleted', { name: design.name, by });
    return design;
  }

  named(name: string): Design {
    const design = this.get(name);
    if (!design) throw new HttpError(404, `There is no design called "${name.trim()}".`);
    return design;
  }

  // ---- capturing ----

  /** What lies in a rectangle, as a design's pieces: nothing is saved or changed. */
  capture(ask: CaptureAsk): Captured {
    const world = this.world;
    if (!world.maps.has(ask.map) || !world.mapOpen(ask.map))
      throw new HttpError(400, `The world has no map ${ask.map} open.`);
    const map = world.map(ask.map);
    const [left, right] = [Math.min(ask.x, ask.x2), Math.max(ask.x, ask.x2)];
    const [top, bottom] = [Math.min(ask.y, ask.y2), Math.max(ask.y, ask.y2)];
    if (left < 0 || top < 0 || right >= map.width || bottom >= map.height)
      throw new HttpError(
        400,
        `Both corners are to be on the map (0 to ${map.width - 1}, 0 to ${map.height - 1}).`,
      );
    if (right - left + 1 > MOST_SIDE || bottom - top + 1 > MOST_SIDE)
      throw new HttpError(
        400,
        `A capture is at most ${MOST_SIDE} by ${MOST_SIDE} tiles; that is ${right - left + 1} by ${bottom - top + 1}.`,
      );
    const low = ask.low ?? -128;
    const high = ask.high ?? 127;
    if (low > high) throw new HttpError(400, 'The lowest height is above the highest.');
    const items = ask.items !== false;
    const statics = ask.statics === true;
    if (!items && !statics)
      throw new HttpError(400, 'Take things lying there, the map’s statics, or both.');
    if (statics && !map.tiles)
      throw new HttpError(409, 'The map files are not loaded, so there are no statics to take.');

    const scripted = new Set(
      this.ctx.scripts
        .itemKinds()
        .filter((kind) => !kind.plain)
        .map((kind) => kind.key),
    );
    const found: (Omit<DesignPiece, 'dx' | 'dy' | 'dz'> & { x: number; y: number; z: number })[] =
      [];
    const serials: number[] = [];
    const skipped = { scripted: 0, houses: 0, outside: 0 };
    let itemCount = 0;
    let staticCount = 0;
    for (let x = left; x <= right; x++)
      for (let y = top; y <= bottom; y++) {
        if (statics)
          for (const tile of map.tiles?.staticsAt(x, y) ?? []) {
            if (tile.z < low || tile.z > high) continue;
            found.push({ x, y, z: tile.z, itemId: tile.id, hue: 0, fixed: true });
            staticCount++;
          }
        if (!items) continue;
        const house = this.ctx.houses.houseAt(ask.map, x, y);
        for (const item of world.items.at(ask.map, x, y)) {
          const place = item.place;
          if (place.kind !== 'world' || item.transient) continue;
          if (place.z < low || place.z > high) {
            skipped.outside++;
            continue;
          }
          // What is a house's or a ship's (its parts, or what lies in it) is its owner's; corpses are someone's too.
          if (
            house ||
            world.houses.has(item.serial) ||
            world.isFixture?.(item) ||
            item.data?.decaysAt !== undefined
          ) {
            skipped.houses++;
            continue;
          }
          // A scripted thing is more than its graphic: a copy would be only the look of it.
          if (item.data?.kind !== undefined && scripted.has(item.data.kind)) {
            skipped.scripted++;
            continue;
          }
          found.push({
            x,
            y,
            z: place.z,
            itemId: item.itemId,
            hue: item.hue,
            ...(item.data?.name ? { name: item.data.name } : {}),
            fixed: item.fixed === true,
          });
          serials.push(item.serial);
          itemCount++;
        }
      }
    const ox = ask.origin?.x ?? ask.x;
    const oy = ask.origin?.y ?? ask.y;
    const oz =
      ask.origin?.z ?? (found.length === 0 ? 0 : Math.min(...found.map((piece) => piece.z)));
    // Drawn back to front, as the client draws them, so a list of pieces is a picture read in order.
    const pieces = found
      .map(({ x, y, z, ...rest }) => ({ dx: x - ox, dy: y - oy, dz: z - oz, ...rest }))
      .sort((a, b) => a.dx + a.dy - (b.dx + b.dy) || a.dz - b.dz);
    return {
      pieces,
      serials,
      items: itemCount,
      statics: staticCount,
      skipped,
      width: right - left + 1,
      height: bottom - top + 1,
      origin: { x: ox, y: oy, z: oz },
    };
  }

  /** Takes away the things a capture took, as when a design is moved rather than copied. */
  removeCaptured(serials: readonly number[]): number {
    let gone = 0;
    for (const serial of serials) {
      const item = this.world.items.get(serial);
      if (!item || item.place.kind !== 'world') continue;
      removeItem(this.world, item);
      gone++;
    }
    return gone;
  }

  // ---- stamping ----

  /** Where a stamp's origin is, its height worked out where it is not said: where one could stand, or the ground. */
  spotFor(at: { map: number; x: number; y: number; z?: number }): {
    map: number;
    x: number;
    y: number;
    z: number;
  } {
    const world = this.world;
    if (!world.maps.has(at.map) || !world.mapOpen(at.map))
      throw new HttpError(400, `The world has no map ${at.map} open.`);
    const map = world.map(at.map);
    if (at.x < 0 || at.y < 0 || at.x >= map.width || at.y >= map.height)
      throw new HttpError(400, `${at.x}, ${at.y} is not on the map.`);
    const z = at.z ?? world.standableZ(at.map, at.x, at.y) ?? map.tiles?.landZ(at.x, at.y) ?? 0;
    return { map: at.map, x: at.x, y: at.y, z };
  }

  /** Lays every piece of a design from a spot, or none: what would fall off the map or out of the heights is said first. */
  stamp(name: string, at: { map: number; x: number; y: number; z?: number }, by: string): Stamp {
    const design = this.named(name);
    const spot = this.spotFor(at);
    const map = this.world.map(spot.map);
    const places = design.pieces.map((piece) => ({
      piece,
      x: spot.x + piece.dx,
      y: spot.y + piece.dy,
      z: spot.z + piece.dz,
    }));
    const off = places.filter((p) => p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height);
    if (off.length > 0)
      throw new HttpError(
        409,
        `${off.length} of the ${places.length} pieces of "${design.name}" would be off the map there (it is ${map.width} by ${map.height}). Nothing was laid.`,
      );
    const tooHigh = places.filter((p) => p.z < -128 || p.z > 127);
    if (tooHigh.length > 0)
      throw new HttpError(
        409,
        `${tooHigh.length} of the pieces of "${design.name}" would be ${tooHigh[0]!.z > 127 ? 'above the highest height (127)' : 'below the lowest height (-128)'} there. Stamp it lower or higher. Nothing was laid.`,
      );
    const made: ItemRecord[] = [];
    for (const { piece, x, y, z } of places) {
      const item = this.world.items.create(
        piece.itemId,
        { kind: 'world', map: spot.map, x, y, z },
        1,
        piece.hue,
      );
      if (piece.name) this.world.items.setData(item, { ...item.data, name: piece.name });
      if (piece.fixed) this.world.items.setFixed(item, true);
      made.push(item);
    }
    for (const item of made) announceItem(this.world, item);
    const kept = this.stampsKept();
    const stamp: Stamp = {
      id: kept.next,
      design: design.name,
      ...spot,
      by,
      at: new Date().toISOString(),
      serials: made.map((item) => item.serial),
    };
    this.keep(STAMPS, { next: kept.next + 1, list: [...kept.list, stamp].slice(-STAMPS_KEPT) });
    this.world.events.emit('design.stamped', {
      id: stamp.id,
      design: design.name,
      map: spot.map,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      pieces: made.length,
      by,
    });
    return stamp;
  }

  /** The newest stamp of someone's that is still remembered. */
  lastOf(by: string): Stamp | undefined {
    const who = whose(by);
    return this.stamps()
      .filter((stamp) => whose(stamp.by) === who)
      .at(-1);
  }

  /** Takes a stamp back: what it laid that still lies on the ground goes. How many went, and how many had been moved off. */
  unstamp(id: number, by: string): { stamp: Stamp; removed: number; gone: number } {
    const kept = this.stampsKept();
    const stamp = kept.list.find((one) => one.id === id);
    if (!stamp)
      throw new HttpError(
        404,
        `There is no stamp ${id} remembered: only the last ${STAMPS_KEPT} are.`,
      );
    let removed = 0;
    for (const serial of stamp.serials) {
      const item = this.world.items.get(serial);
      // Something a player has picked up since, or put in a bag, is theirs now; only what still lies there goes.
      if (!item || item.place.kind !== 'world') continue;
      removeItem(this.world, item);
      removed++;
    }
    this.keep(STAMPS, { next: kept.next, list: kept.list.filter((one) => one.id !== id) });
    this.world.events.emit('design.unstamped', {
      id: stamp.id,
      design: stamp.design,
      map: stamp.map,
      x: stamp.x,
      y: stamp.y,
      removed,
      by,
    });
    return { stamp, removed, gone: stamp.serials.length - removed };
  }
}

const DESIGNS = new WeakMap<object, Designs>();
/** The one engine a world has. */
export function designsOf(ctx: ServerContext): Designs {
  let found = DESIGNS.get(ctx.world);
  if (!found) DESIGNS.set(ctx.world, (found = new Designs(ctx)));
  return found;
}

/** What a design is, said in a list: its name, size and who made it, without its pieces. */
export const designSummary = (design: Design) => ({
  name: design.name,
  ...footprint(design.pieces),
  statics: design.pieces.filter((p) => p.fixed).length,
  by: design.by,
  at: design.at,
});

/**
 * What the staff's commands in the game ask of designs (scripts/game/staff-designs.ts): each answers
 * with what it did, or `{ error }` with what is wrong, so the script tells the player.
 */
export interface DesignsService {
  list(): ReturnType<typeof designSummary>[];
  capture(
    ask: CaptureAsk & { name: string; remove?: boolean },
    by: string,
  ): { name: string; pieces: number; statics: number; removed: number } | { error: string };
  stamp(
    name: string,
    at: { map: number; x: number; y: number; z?: number },
    by: string,
  ): { id: number; design: string; pieces: number } | { error: string };
  unstampLast(
    by: string,
  ): { id: number; design: string; removed: number; gone: number } | { error: string };
}

function said<T>(run: () => T): T | { error: string } {
  try {
    return run();
  } catch (error) {
    if (error instanceof HttpError) return { error: error.message };
    throw error;
  }
}

export function buildDesignsApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const designs = designsOf(ctx);

  const words = (value: unknown, what: string): string => {
    if (typeof value !== 'string' || value.trim() === '')
      throw new HttpError(400, `Say which ${what}.`);
    return value.trim();
  };
  const whole = (body: Body, key: string, least: number, most: number, what: string): number => {
    const value = body[key];
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (!Number.isInteger(n) || (n as number) < least || (n as number) > most)
      throw new HttpError(400, `${what} is to be a whole number from ${least} to ${most}.`);
    return n as number;
  };
  const maybe = (
    body: Body,
    key: string,
    least: number,
    most: number,
    what: string,
  ): number | undefined =>
    body[key] === undefined || body[key] === null || body[key] === ''
      ? undefined
      : whole(body, key, least, most, what);
  const mapOf = (body: Body): number => maybe(body, 'map', 0, 255, 'The map') ?? 0;

  const captureAsk = (body: Body): CaptureAsk => {
    const map = mapOf(body);
    // The origin: a spot of its own, or the first corner; at a height said, or the lowest piece's.
    const originZ = maybe(body, 'originZ', -128, 127, 'The origin height');
    const origin =
      body['originX'] !== undefined && body['originX'] !== null && body['originX'] !== ''
        ? {
            x: whole(body, 'originX', 0, 0xffff, 'The origin X'),
            y: whole(body, 'originY', 0, 0xffff, 'The origin Y'),
            z: originZ,
          }
        : originZ !== undefined
          ? {
              x: whole(body, 'x', 0, 0xffff, 'X'),
              y: whole(body, 'y', 0, 0xffff, 'Y'),
              z: originZ,
            }
          : undefined;
    return {
      map,
      x: whole(body, 'x', 0, 0xffff, 'X'),
      y: whole(body, 'y', 0, 0xffff, 'Y'),
      x2: whole(body, 'x2', 0, 0xffff, 'X of the second corner'),
      y2: whole(body, 'y2', 0, 0xffff, 'Y of the second corner'),
      low: maybe(body, 'low', -128, 127, 'The lowest height'),
      high: maybe(body, 'high', -128, 127, 'The highest height'),
      items: body['items'] !== false,
      statics: body['statics'] === true,
      ...(origin ? { origin } : {}),
    };
  };

  const capture = (ask: CaptureAsk & { name: string; remove?: boolean }, by: string) => {
    const taken = designs.capture(ask);
    if (taken.pieces.length === 0)
      throw new HttpError(400, 'Nothing there was taken: there is nothing to make a design of.');
    if (taken.pieces.length > MOST_PIECES)
      throw new HttpError(
        400,
        `That is ${taken.pieces.length} pieces; a design has at most ${MOST_PIECES}. Take a smaller area, or fewer heights.`,
      );
    if (designs.get(ask.name) && (ask as { replace?: boolean }).replace !== true)
      throw new HttpError(
        409,
        `There is already a design called "${designs.get(ask.name)!.name}". Choose another name, or replace it.`,
      );
    const design = designs.save(ask.name, taken.pieces, by);
    const removed = ask.remove ? designs.removeCaptured(taken.serials) : 0;
    return { design, taken, removed };
  };

  // The engine to the game's scripts, for the staff's commands.
  const service: DesignsService = {
    list: () => designs.list().map(designSummary),
    capture: (ask, by) =>
      said(() => {
        const done = capture({ ...ask, replace: true } as CaptureAsk & { name: string }, by);
        return {
          name: done.design.name,
          pieces: done.design.pieces.length,
          statics: done.taken.statics,
          removed: done.removed,
        };
      }),
    stamp: (name, at, by) =>
      said(() => {
        const stamp = designs.stamp(name, at, by);
        return { id: stamp.id, design: stamp.design, pieces: stamp.serials.length };
      }),
    unstampLast: (by) =>
      said(() => {
        const last = designs.lastOf(by);
        if (!last) throw new HttpError(404, 'You have stamped nothing that is still remembered.');
        const done = designs.unstamp(last.id, by);
        return { id: last.id, design: last.design, removed: done.removed, gone: done.gone };
      }),
  };
  ctx.world.services.set('designs', service as unknown as Readonly<Record<string, unknown>>);

  const reads: Record<string, Read> = {
    '/api/designs': () => ({
      most: MOST_PIECES,
      mostSide: MOST_SIDE,
      designs: designs.list().map(designSummary),
    }),
    '/api/design': (_admin, query) => {
      const design = designs.named(query.get('name') ?? '');
      return { ...designSummary(design), pieces: design.pieces };
    },
    '/api/stamps': () => ({
      stamps: designs
        .stamps()
        .slice()
        .reverse()
        .map(({ serials, ...stamp }) => ({
          ...stamp,
          pieces: serials.length,
          // How many of what it laid still lie in the world.
          standing: serials.filter((serial) => ctx.world.items.get(serial)?.place.kind === 'world')
            .length,
        })),
    }),
  };

  const actions: Record<string, Action> = {
    '/api/designs/capture': {
      run: (body, admin) => {
        const ask = captureAsk(body);
        if (body['preview'] === true) {
          const taken = designs.capture(ask);
          const { pieces, serials: _serials, ...counts } = taken;
          const fits = pieces.length > 0 && pieces.length <= MOST_PIECES;
          return {
            message:
              pieces.length === 0
                ? 'Nothing there would be taken.'
                : `${pieces.length} pieces would be taken (${taken.items} things lying there, ${taken.statics} of the map's statics), ${taken.width} by ${taken.height} tiles.${fits ? '' : ` That is more than the ${MOST_PIECES} a design may have.`}`,
            data: { ...counts, pieces: pieces.length, fits, most: MOST_PIECES },
          };
        }
        const name = words(body['name'], 'name to save it under');
        const done = capture(
          {
            ...ask,
            name,
            remove: body['remove'] === true,
            replace: body['replace'] === true,
          } as CaptureAsk & {
            name: string;
            remove: boolean;
          },
          admin,
        );
        const size = footprint(done.design.pieces);
        return {
          message: `Saved "${done.design.name}": ${size.pieces} pieces, ${size.width} by ${size.height} tiles${done.taken.statics > 0 ? `, ${done.taken.statics} of them the map's statics` : ''}.${done.removed > 0 ? ` The ${done.removed} things it was taken from were removed.` : ''}`,
          data: {
            name: done.design.name,
            pieces: size.pieces,
            items: done.taken.items,
            statics: done.taken.statics,
            skipped: done.taken.skipped,
            removed: done.removed,
            origin: done.taken.origin,
          },
        };
      },
    },

    '/api/designs/save': {
      run: (body, admin) => {
        const name = words(body['name'], 'name');
        const from =
          body['renamedFrom'] === undefined ||
          body['renamedFrom'] === null ||
          body['renamedFrom'] === ''
            ? undefined
            : words(body['renamedFrom'], 'design it was');
        const renaming = from !== undefined && from.toLowerCase() !== name.toLowerCase();
        const was = from !== undefined ? designs.named(from) : designs.get(name);
        if (renaming && designs.get(name))
          throw new HttpError(
            422,
            `There is already a design called "${designs.get(name)!.name}": choose another name, or delete that one first.`,
          );
        let pieces: DesignPiece[];
        if (body['pieces'] !== undefined) {
          const checked = piecesOf(body['pieces']);
          if (typeof checked === 'string') throw new HttpError(422, checked);
          pieces = checked;
        } else if (was) pieces = was.pieces;
        else
          throw new HttpError(
            400,
            'Send its `pieces`, or the name of a design to rename (`renamedFrom`).',
          );
        const saved = designs.save(name, pieces, admin, renaming ? from : undefined);
        return {
          message: renaming
            ? `Renamed "${was!.name}" to "${saved.name}".`
            : `${was ? 'Saved' : 'Made'} "${saved.name}": ${pieces.length} pieces.`,
          data: {
            name: saved.name,
            pieces: pieces.length,
            ...(renaming ? { renamedFrom: was!.name } : {}),
          },
        };
      },
    },

    '/api/designs/delete': {
      run: (body, admin) => {
        const gone = designs.remove(words(body['name'], 'design'), admin);
        return `Deleted the design "${gone.name}". What was stamped from it stays where it is.`;
      },
    },

    '/api/designs/stamp': {
      run: (body, admin) => {
        const name = words(body['name'], 'design');
        const at = {
          map: mapOf(body),
          x: whole(body, 'x', 0, 0xffff, 'X'),
          y: whole(body, 'y', 0, 0xffff, 'Y'),
          z: maybe(body, 'z', -128, 127, 'The height'),
        };
        const stamp = designs.stamp(name, at, admin);
        return {
          message: `Stamped "${stamp.design}" at ${stamp.x}, ${stamp.y}, height ${stamp.z}: ${stamp.serials.length} pieces. It is stamp ${stamp.id}, which can be taken back.`,
          data: { id: stamp.id, design: stamp.design, z: stamp.z, serials: stamp.serials },
        };
      },
    },

    '/api/designs/unstamp': {
      run: (body, admin) => {
        const id =
          body['id'] === undefined
            ? designs.lastOf(admin)?.id
            : whole(body, 'id', 1, Number.MAX_SAFE_INTEGER, 'The stamp');
        if (id === undefined)
          throw new HttpError(404, 'You have stamped nothing that is still remembered.');
        const done = designs.unstamp(id, admin);
        return {
          message: `Took back stamp ${id} of "${done.stamp.design}": ${done.removed} pieces removed${done.gone > 0 ? `; ${done.gone} had been taken or were gone already` : ''}.`,
          data: { id, removed: done.removed, gone: done.gone },
        };
      },
    },
  };

  return { reads, actions };
}
