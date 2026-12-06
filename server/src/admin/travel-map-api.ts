import type { ServerContext } from '../network/connection.ts';
import { HttpError, type Action, type Read, type StaffPrincipal } from './admin-api.ts';

/**
 * What the live map shows of one patch of the world, for staff to see what
 * is there, go to it, and open it in Properties: the creatures in view with
 * their serials (`/api/world/area`, with where your own character stands and
 * every player on the map), and the items lying there (`/api/world/items`).
 *
 * The whole-map read (`/api/world`) keeps its bare positions, a pair of
 * numbers a creature, for the map seen from afar; these answer only for the
 * patch looked at, so they stay small however full the world is.
 */

/** The widest patch the creatures are told of, in tiles a side. */
export const AREA_MOST_TILES = 1024;
/** The most creatures told of in one patch. */
export const AREA_MOST_CREATURES = 2000;
/** The widest patch the items are told of, in tiles a side. */
export const ITEMS_MOST_TILES = 256;
/** The most items told of in one patch. */
export const ITEMS_MOST = 2000;

export function buildTravelMapApi(deps: { ctx: ServerContext }): {
  reads: Record<string, Read>;
  actions: Record<string, Action>;
} {
  const { ctx } = deps;
  const { world } = ctx;

  /** The map asked for: one the world has open; Felucca (0) if not said. */
  const mapAsked = (value: string | null): number => {
    if (value === null || value === '') return 0;
    const id = Number(value);
    if (!Number.isInteger(id) || !world.maps.has(id) || !world.mapOpen(id))
      throw new HttpError(400, `The world has no map ${value} open.`);
    return id;
  };

  /** The patch asked for (`x0`, `y0`, `x1`, `y1`), kept on the map; nothing when none is said and none is needed. */
  const areaAsked = (
    query: URLSearchParams,
    mapId: number,
    most: number,
    needed: boolean,
  ): [number, number, number, number] | null => {
    const keys = ['x0', 'y0', 'x1', 'y1'] as const;
    if (!needed && keys.every((key) => (query.get(key) ?? '') === '')) return null;
    const map = world.map(mapId);
    const [x0, y0, x1, y1] = keys.map((key) => {
      const value = Number(query.get(key));
      if (query.get(key) === null || query.get(key) === '' || !Number.isInteger(value))
        throw new HttpError(400, `Say the patch as x0, y0, x1 and y1: "${key}" is missing.`);
      return value;
    }) as [number, number, number, number];
    if (x1 < x0 || y1 < y0)
      throw new HttpError(
        400,
        'The patch must run from its top left (x0, y0) to its bottom right (x1, y1).',
      );
    if (x1 - x0 + 1 > most || y1 - y0 + 1 > most)
      throw new HttpError(400, `The patch is ${most} tiles a side at most.`);
    return [
      Math.max(0, x0),
      Math.max(0, y0),
      Math.min(map.width - 1, x1),
      Math.min(map.height - 1, y1),
    ];
  };

  /** Your own character in the game, from the panel (not a key): where it stands. */
  const yours = (staff: StaffPrincipal | undefined) => {
    const account = staff?.account?.toLowerCase();
    if (!account) return null;
    for (const conn of ctx.sessions.values()) {
      const m = conn.mobile;
      if (m && conn.account?.username.toLowerCase() === account)
        return { serial: m.serial, name: m.name, map: m.map, x: m.x, y: m.y, z: m.z };
    }
    return null;
  };

  /** What lies within a patch: the middle of it and the reach from there that covers it all. */
  const around = ([x0, y0, x1, y1]: [number, number, number, number]) => {
    const x = Math.floor((x0 + x1) / 2);
    const y = Math.floor((y0 + y1) / 2);
    return { x, y, range: Math.max(x1 - x, y1 - y, x - x0, y - y0) };
  };
  const inside = (
    [x0, y0, x1, y1]: [number, number, number, number],
    x: number,
    y: number,
  ): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;

  const nameOf = (itemId: number): string =>
    (world.tileData?.itemName(itemId) ?? '').replaceAll('_', ' ').trim().toLowerCase();

  const reads: Record<string, Read> = {
    '/api/world/area': (_admin, query, staff) => {
      const mapId = mapAsked(query.get('map'));
      const area = areaAsked(query, mapId, AREA_MOST_TILES, false);
      // Every player on the map: they are few, and the map shows them from afar too.
      const players = [...ctx.sessions.values()].flatMap((conn) => {
        const m = conn.mobile;
        if (!m || m.map !== mapId) return [];
        return [
          {
            serial: m.serial,
            name: m.name,
            account: conn.account?.username ?? '',
            map: m.map,
            x: m.x,
            y: m.y,
            z: m.z,
            dead: m.dead,
            staff: m.accessLevel > 0,
          },
        ];
      });
      const creatures: {
        serial: number;
        name: string;
        kind: string;
        x: number;
        y: number;
        z: number;
        tame?: true;
      }[] = [];
      let total = 0;
      if (area) {
        const { x, y, range } = around(area);
        for (const m of world.mobilesInRange(mapId, x, y, range)) {
          if (!m.npc || !inside(area, m.x, m.y)) continue;
          total++;
          if (creatures.length >= AREA_MOST_CREATURES) continue;
          creatures.push({
            serial: m.serial,
            name: m.name,
            kind: m.npc.kind,
            x: m.x,
            y: m.y,
            z: m.z,
            ...(m.npc.master !== undefined ? { tame: true as const } : {}),
          });
        }
      }
      return { map: mapId, area, you: yours(staff), players, total, creatures };
    },

    '/api/world/items': (_admin, query) => {
      const mapId = mapAsked(query.get('map'));
      const area = areaAsked(query, mapId, ITEMS_MOST_TILES, true)!;
      const { x, y, range } = around(area);
      const found = world.items.inRange(mapId, x, y, range).filter((item) => {
        const place = item.place;
        return place.kind === 'world' && inside(area, place.x, place.y);
      });
      // What may be picked up first, then the scenery: where there are more than are told, the loose things are told.
      found.sort(
        (a, b) => Number(a.fixed === true) - Number(b.fixed === true) || a.serial - b.serial,
      );
      // A house's doors and sign, by serial: the house each is of, named.
      const fittings = new Map<number, string>();
      for (const house of world.houses.values())
        // A house's doors stand at most a large keep's half-width from its middle.
        if (
          house.map === mapId &&
          Math.abs(house.x - x) <= range + 32 &&
          Math.abs(house.y - y) <= range + 32
        )
          for (const serial of house.fittings) fittings.set(serial, house.name);
      return {
        map: mapId,
        area,
        total: found.length,
        items: found.slice(0, ITEMS_MOST).flatMap((item) => {
          const place = item.place;
          if (place.kind !== 'world') return [];
          return [
            {
              serial: item.serial,
              itemId: item.itemId,
              name: item.data?.name || nameOf(item.itemId) || `item 0x${item.itemId.toString(16)}`,
              hue: item.hue,
              amount: item.amount,
              x: place.x,
              y: place.y,
              z: place.z,
              fixed: item.fixed === true,
              container: world.traits(item.itemId).container,
              ...(fittings.has(item.serial) ? { house: fittings.get(item.serial) } : {}),
            },
          ];
        }),
      };
    },
  };

  return { reads, actions: {} };
}
