import { system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Maps, in every era.
 *
 * A map shows a stretch of a facet. Opened from within two paces, it is
 * drawn by the client with its pins; whoever holds it (or stands by it on
 * the ground) may unlock it for writing and add, move, insert and take away
 * up to fifty pins. A map made by a treasure hunt is protected: its pins are
 * its own.
 *
 * Cartography draws a map of where the cartographer stands: a local map a
 * little way about them, a city map further and finer, a sea chart wider
 * still, and a world map of all Britannia, each larger and finer with more
 * skill; off Britannia a sea chart or a world map is of the whole facet.
 * The mapmaker sells maps of the cities and the roads between them.
 *
 * What a map shows is kept with it (`bounds`, `width`, `height`, `facet`,
 * `pins`, `editable`, `protected`). Offered as "maps".
 */

/** What a map shows. */
export interface MapData {
  bounds: [x1: number, y1: number, x2: number, y2: number];
  width: number;
  height: number;
  facet: number;
  pins: { x: number; y: number }[];
}

export interface Maps {
  /** What a map shows, if it is a map that shows anything. */
  of(map: Thing): MapData | undefined;
  /** Has a map show a stretch of the world, from one corner to the other, at so many pixels across and down. */
  show(
    map: Thing,
    facet: number,
    bounds: readonly [number, number, number, number],
    width: number,
    height: number,
  ): void;
  /** Opens a map before someone, if they are near enough. */
  open(map: Thing, by: Being): void;
  /** Puts a pin on a map where a spot in the world is. */
  pinWorld(map: Thing, x: number, y: number): void;
  /** Draws a map that a cartographer has just made, of where they are. */
  drawn(map: Thing, by: Being): void;
}

const MAX_PINS = 50;
/** The widest and tallest the world is, which a map is kept within. */
const EDGE_X = 7163;
const EDGE_Y = 4095;
const FELUCCA = 0;
const TRAMMEL = 1;
/** The whole of each facet beyond Britannia, as a sea chart or world map shows it there. */
const WHOLE_FACET: Readonly<Record<number, readonly [number, number, number, number]>> = {
  2: [130, 136, 1927, 1468],
  3: [520, 0, 2580, 2050],
  4: [0, 0, 1448, 1430],
};
/** The Lost Lands, which a world map drawn there shows instead of Britannia. */
const isLostLands = (x: number, y: number): boolean =>
  x >= 5120 && y >= 2304 && x < 6144 && y < 4096;

export default system(
  'maps',
  ({ shard, provide, onPacket }) => {
    function of(map: Thing): MapData | undefined {
      const bounds = map.data['bounds'];
      if (!Array.isArray(bounds) || bounds.length !== 4) return undefined;
      const pins = Array.isArray(map.data['pins'])
        ? (map.data['pins'] as { x: number; y: number }[])
        : [];
      return {
        bounds: bounds as MapData['bounds'],
        width: Number(map.data['width'] ?? 200),
        height: Number(map.data['height'] ?? 200),
        facet: Number(map.data['facet'] ?? FELUCCA),
        pins,
      };
    }

    /** What a map shows: the corners kept within the world. */
    function show(
      map: Thing,
      facet: number,
      [x1, y1, x2, y2]: readonly [number, number, number, number],
      width: number,
      height: number,
    ): void {
      map.set('bounds', [
        Math.max(0, x1),
        Math.max(0, y1),
        Math.min(EDGE_X, x2),
        Math.min(EDGE_Y, y2),
      ]);
      map.set('width', width);
      map.set('height', height);
      map.set('facet', facet);
    }

    /** Where a map is: on the ground, or with whoever has it. */
    const whereIs = (map: Thing): { map: number; x: number; y: number } | undefined => {
      if (map.holder) return { map: map.holder.map, x: map.holder.x, y: map.holder.y };
      return map.spot && map.map !== undefined
        ? { map: map.map, x: map.spot.x, y: map.spot.y }
        : undefined;
    };

    /** Whether someone may write on a map: alive, beside it, it not protected and not in another's pack. */
    function mayWrite(map: Thing, by: Being): boolean {
      const at = whereIs(map);
      if (!at || by.dead || at.map !== by.map) return false;
      if (by.isStaff) return true;
      if (map.data['protected'] === true || !map.movable || by.distanceTo(at) > 2) return false;
      return !map.holder || map.holder.is(by);
    }

    function open(map: Thing, by: Being): void {
      const at = whereIs(map);
      if (!at || at.map !== by.map || by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
      const shown = of(map);
      if (!shown) return by.tellCliloc(500208); // It appears to be blank.
      by.showMap(map, { ...shown, editable: map.data['editable'] === true && mayWrite(map, by) });
    }

    /** A spot in the world, as a pixel on the map. */
    function pinWorld(map: Thing, x: number, y: number): void {
      const shown = of(map);
      if (!shown) return;
      const [x1, y1, x2, y2] = shown.bounds;
      const across = x2 - x1,
        down = y2 - y1;
      if (across <= 0 || down <= 0) return;
      // Both are scaled by the width, as they always have been.
      const pin = {
        x: Math.trunc(((x - x1) * shown.width) / across),
        y: Math.trunc(((y - y1) * shown.width) / down),
      };
      map.set('pins', [...shown.pins, pin]);
    }

    /** What each map Cartography makes shows, by the drawer's skill. */
    function drawn(map: Thing, by: Being): void {
      const skill = by.skill('Cartography');
      const britannia = by.map === FELUCCA || by.map === TRAMMEL;
      const about = (dist: number, size: number): void =>
        show(map, by.map, [by.x - dist, by.y - dist, by.x + dist, by.y + dist], size, size);
      const sized = (size: number): number => Math.min(400, Math.max(200, size));
      const whole = (): void =>
        show(map, by.map, WHOLE_FACET[by.map] ?? [0, 0, EDGE_X, EDGE_Y], 400, 400);
      switch (map.kind) {
        case 'local map':
          return about(64 + Math.trunc(skill * 2), 200);
        case 'city map':
          return about(
            Math.max(200, 64 + Math.trunc(skill * 4)),
            sized(32 + Math.trunc(skill * 2)),
          );
        case 'sea chart':
          return britannia
            ? about(Math.max(200, 64 + Math.trunc(skill * 10)), sized(24 + Math.trunc(skill * 3.3)))
            : whole();
        case 'world map': {
          if (!britannia) return whole();
          const size = sized(25 + Math.trunc(skill * 6.6));
          if (isLostLands(by.x, by.y))
            return show(map, by.map, [5120, 2304, 6144, 4096], size, size);
          const reach = Math.trunc(skill * 20);
          return show(
            map,
            by.map,
            [1344 - reach, 1600 - reach, 1472 + reach, 1728 + reach],
            size,
            size,
          );
        }
      }
    }

    // What a player does to an open map's pins: 0x56, with the map, what is done, which pin and where.
    onPacket(0x56, (player, packet) => {
      const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
      if (packet.length < 11) return true;
      const map = shard.thing(view.getUint32(1));
      const command = packet[5]!;
      const number = packet[6]!;
      const shown = map ? of(map) : undefined;
      if (!map || !shown) return true;
      const pinAt = (): { x: number; y: number } => ({
        x: Math.min(shown.width - 1, Math.max(0, view.getInt16(7))),
        y: Math.min(shown.height - 1, Math.max(0, view.getInt16(9))),
      });
      if (command === 6) {
        // Unlocking for writing, or locking again.
        if (mayWrite(map, player))
          map.set('editable', map.data['editable'] === true ? undefined : true);
        player.showMap(map, {
          ...shown,
          editable: map.data['editable'] === true && mayWrite(map, player),
        });
        return true;
      }
      if (map.data['editable'] !== true || !mayWrite(map, player)) return true;
      const pins = [...shown.pins];
      switch (command) {
        case 1: // add
          if (pins.length < MAX_PINS) pins.push(pinAt());
          break;
        case 2: // insert before a pin
          if (pins.length < MAX_PINS) {
            if (number >= pins.length) pins.push(pinAt());
            else pins.splice(number, 0, pinAt());
          }
          break;
        case 3: // move
          if (number < pins.length) pins[number] = pinAt();
          break;
        case 4: // take away: never the first, as the client counts from one
          if (number > 0 && number < pins.length) pins.splice(number, 1);
          break;
        case 5: // clear
          pins.length = 0;
          break;
        default:
          return true;
      }
      map.set('pins', pins);
      return true;
    });

    provide('maps', { of, show, open, pinWorld, drawn } satisfies Maps);
  },
  'Maps: opened, drawn by Cartography, and pinned.',
);
