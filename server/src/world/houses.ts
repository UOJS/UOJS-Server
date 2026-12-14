import { sound } from '../network/outgoing/effects.ts';
import { houseRevision, type DesignPiece } from '../network/outgoing/house-design.ts';
import { ProtocolChange, supports } from '@uojs/protocol';
import { boatMoving, multiItem, type Aboard } from '../network/outgoing/items.ts';
import { removeObject } from '../network/outgoing/world.ts';
import { DOOR_SWING, HOUSE_RANGE, doorOf } from './doors.ts';
import type { GameLoop } from './game-loop.ts';
import { canSee } from './hiding.ts';
import { announceItem, audience, removeItem } from './inventory.ts';
import type { ItemRecord } from './item.ts';
import type { Mobile } from './mobile.ts';
import type { MultiDefinition } from './multis.ts';
import { carried, nearMobile } from './presence.ts';
import { showGroundItem } from './show-item.ts';
import type { StaticTile } from './tile-matrix.ts';
import { type World } from './world.ts';

/**
 * Houses and doors, as things in the world.
 *
 * This is where a house stands and what it is made of. Where one may be
 * built, who may pull one down, and who may open its door are scripts
 * (server/scripts/game/housing/houses.ts, game/items/door.ts).
 *
 * A house is a multi placed in the world with an owner. Its walls and floors
 * are not items: they come from the multi definition and are fed into the
 * same collision checks as the map's own statics, so a house is walked
 * around, into and up exactly like a building that was always there. Its
 * doors and sign are ordinary saved items, created from the positions the
 * client's multi data marks for them.
 *
 * Doors work anywhere, not only in houses. A door's graphic says which way
 * it swings and whether it is open, so no extra state is stored.
 *
 * A house built to its owner's design (from Age of Shadows on) is a
 * foundation multi whose pieces are not the client data's but its design's:
 * the houses script hands the design over (`setDesign`) when the server
 * starts and whenever one is committed, and from then on it is what is walked
 * on and what clients are told to ask for (its revision).
 */

/** A house's own design: its revision and every piece of it, from its centre. */
export interface HouseDesign {
  revision: number;
  pieces: readonly DesignPiece[];
}

export interface HouseRecord {
  serial: number;
  multiId: number;
  /** Serial of the owning character. */
  owner: number;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  /** Serials of the door and sign items that belong to the house. */
  fittings: number[];
}

const SECTOR_SHIFT = 4;

/** What a design is for collision: its pieces as a multi of their own, its bounds the foundation's (or its pieces' where they reach further). */
function definitionOf(
  multiId: number,
  pieces: readonly DesignPiece[],
): MultiDefinition | undefined {
  if (pieces.length === 0) return undefined;
  const at = new Map<string, StaticTile[]>();
  const structure = pieces.map((piece) => ({
    itemId: piece.id,
    x: piece.x,
    y: piece.y,
    z: piece.z,
  }));
  for (const part of structure) {
    const key = `${part.x},${part.y}`;
    let tiles = at.get(key);
    if (!tiles) at.set(key, (tiles = []));
    tiles.push({ id: part.itemId, z: part.z });
  }
  const xs = structure.map((part) => part.x);
  const ys = structure.map((part) => part.y);
  return {
    id: multiId,
    structure,
    fittings: [],
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
    at,
  };
}

/** The tiles each kind of building covers, from its centre: worked out once. */
const footprints = new WeakMap<MultiDefinition, readonly (readonly [number, number])[]>();

function footprintOf(def: MultiDefinition): readonly (readonly [number, number])[] {
  let tiles = footprints.get(def);
  if (!tiles) {
    // One for each tile of the footprint, not for each piece.
    tiles = [...def.at.keys()].map((key) => {
      const [dx = 0, dy = 0] = key.split(',').map(Number);
      return [dx, dy] as const;
    });
    footprints.set(def, tiles);
  }
  return tiles;
}

export class HouseSystem {
  /** Houses by the map sectors their footprint touches. */
  private readonly bySector = new Map<number, Set<HouseRecord>>();
  /** The house each door or sign belongs to, by item serial. */
  private readonly owners = new Map<number, HouseRecord>();
  /** The designs of houses built to one, by house serial, with what they make for collision. */
  private readonly designs = new Map<
    number,
    { design: HouseDesign; def: MultiDefinition | undefined }
  >();

  /** The colours of buildings that have one (painted ships), by serial. */
  private readonly hues = new Map<number, number>();

  private readonly world: World;
  private readonly loop: GameLoop;

  constructor(world: World, loop: GameLoop) {
    this.world = world;
    this.loop = loop;
    for (const house of world.houses.values()) this.index(house, true);
    world.houseStatics = (map, x, y) => this.staticsAt(map, x, y);
    world.houseRevision = (serial) => this.designs.get(serial)?.design.revision;
    world.houseHue = (serial) => this.hues.get(serial) ?? 0;
  }

  private definition(house: HouseRecord): MultiDefinition | undefined {
    const designed = this.designs.get(house.serial);
    return designed ? designed.def : this.world.multis?.get(house.multiId);
  }

  /** A house's own design, if it was built to one. */
  designOf(serial: number): HouseDesign | undefined {
    return this.designs.get(serial)?.design;
  }

  /**
   * Gives a house a design of its own (or, given none, takes it away, and it
   * is its multi again): it is walked on as it is now, and those who can see
   * it are told its revision, so that their clients ask for it.
   */
  setDesign(house: HouseRecord, design: HouseDesign | undefined): void {
    this.index(house, false);
    if (design)
      this.designs.set(house.serial, { design, def: definitionOf(house.multiId, design.pieces) });
    else this.designs.delete(house.serial);
    this.index(house, true);
    for (const viewer of this.viewers(house)) {
      if (design) viewer.client?.send(houseRevision(house.serial, design.revision));
      else viewer.client?.send(multiItem(house, viewer.client.version, this.hueOf(house.serial)));
    }
  }

  /** Makes something one of a house's fittings, which go with it when it moves or falls: a door built into its design, its sign. */
  addFitting(house: HouseRecord, item: ItemRecord): void {
    if (house.fittings.includes(item.serial)) return;
    house.fittings.push(item.serial);
    this.owners.set(item.serial, house);
    this.world.changes.house(house);
  }

  /** No longer one of a house's fittings (it is not removed). */
  dropFitting(house: HouseRecord, serial: number): void {
    const at = house.fittings.indexOf(serial);
    if (at < 0) return;
    house.fittings.splice(at, 1);
    this.owners.delete(serial);
    this.world.changes.house(house);
  }

  private index(house: HouseRecord, present: boolean): void {
    const def = this.definition(house);
    if (!def) return;
    for (
      let sx = (house.x + def.minX) >> SECTOR_SHIFT;
      sx <= (house.x + def.maxX) >> SECTOR_SHIFT;
      sx++
    ) {
      for (
        let sy = (house.y + def.minY) >> SECTOR_SHIFT;
        sy <= (house.y + def.maxY) >> SECTOR_SHIFT;
        sy++
      ) {
        const key = (house.map * 4096 + sx) * 4096 + sy;
        let set = this.bySector.get(key);
        if (present) {
          if (!set) this.bySector.set(key, (set = new Set()));
          set.add(house);
        } else {
          set?.delete(house);
        }
      }
    }
    for (const serial of house.fittings) {
      if (present) this.owners.set(serial, house);
      else this.owners.delete(serial);
    }
  }

  /** The house whose structure covers a tile, if any. */
  houseAt(map: number, x: number, y: number): HouseRecord | undefined {
    const near = this.bySector.get((map * 4096 + (x >> SECTOR_SHIFT)) * 4096 + (y >> SECTOR_SHIFT));
    if (!near) return undefined;
    for (const house of near) {
      const def = this.definition(house);
      if (
        def &&
        x >= house.x + def.minX &&
        x <= house.x + def.maxX &&
        y >= house.y + def.minY &&
        y <= house.y + def.maxY
      ) {
        return house;
      }
    }
    return undefined;
  }

  houseOfFitting(itemSerial: number): HouseRecord | undefined {
    return this.owners.get(itemSerial);
  }

  /** The pieces of any house standing on a tile, as the collision code wants them. */
  private staticsAt(map: number, x: number, y: number): readonly StaticTile[] | undefined {
    const house = this.houseAt(map, x, y);
    const parts = house && this.definition(house)?.at.get(`${x - house.x},${y - house.y}`);
    if (!house || !parts) return undefined;
    return parts.map((part) => ({ id: part.id, z: part.z + house.z }));
  }

  housesInRange(map: number, x: number, y: number, range: number): HouseRecord[] {
    return [...this.world.houses.values()].filter(
      (h) => h.map === map && Math.abs(h.x - x) <= range && Math.abs(h.y - y) <= range,
    );
  }

  private viewers(house: HouseRecord): Mobile[] {
    return this.world
      .mobilesInRange(house.map, house.x, house.y, HOUSE_RANGE)
      .filter((m) => m.client);
  }

  /** The tiles a building of a kind would cover if centred on a spot, and how far its pieces reach; undefined if there is no such building. */
  footprint(
    multiId: number,
    centre: { x: number; y: number },
  ):
    | { tiles: { x: number; y: number }[]; reach: { x: number; y: number }[]; maxY: number }
    | undefined {
    const def = this.world.multis?.get(multiId);
    if (!def) return undefined;
    // Where it is now: who asks may pass someone who walks on.
    const { x, y } = centre;
    let reach: { x: number; y: number }[] | undefined;
    return {
      tiles: footprintOf(def).map(([dx, dy]) => ({ x: x + dx, y: y + dy })),
      // Made only for who asks: a ship at sea looks at its tiles alone, at every step.
      get reach() {
        return (reach ??= def.structure.map((part) => ({ x: x + part.x, y: y + part.y })));
      },
      maxY: def.maxY,
    };
  }

  /**
   * Raises a house centred on a tile, with its doors and sign, and shows it.
   * Whether one may stand there is asked before this, by the houses script.
   * Undefined if there is no such building. `bare` raises the structure
   * alone, for a script that makes its fittings itself (a ship's tillerman,
   * hold and planks).
   */
  raise(
    owner: Pick<Mobile, 'serial'>,
    multiId: number,
    centre: { map: number; x: number; y: number; z: number },
    name: string,
    options: { bare?: boolean } = {},
  ): HouseRecord | undefined {
    const { world } = this;
    const def = world.multis?.get(multiId);
    if (!def) return undefined;
    const house: HouseRecord = {
      serial: world.items.allocateSerial(),
      multiId,
      owner: owner.serial,
      name: name.slice(0, 60),
      ...centre,
      fittings: [],
    };
    for (const fitting of options.bare ? [] : def.fittings) {
      const item = world.items.create(fitting.itemId, {
        kind: 'world',
        map: house.map,
        x: house.x + fitting.x,
        y: house.y + fitting.y,
        z: house.z + fitting.z,
      });
      house.fittings.push(item.serial);
      announceItem(world, item);
    }
    world.addHouse(house);
    this.index(house, true);
    for (const viewer of this.viewers(house))
      viewer.client?.send(multiItem(house, viewer.client.version));
    return house;
  }

  /** Tells those who see a house of its design's revision, after the house itself: their clients ask for the design if they have another. */
  private showDesign(house: HouseRecord, viewer: Mobile): void {
    const design = this.designs.get(house.serial)?.design;
    if (design) viewer.client?.send(houseRevision(house.serial, design.revision));
  }

  /**
   * Moves a building (a boat) by so many tiles, turned by so many quarters
   * clockwise and given another multi for it, with all on its deck: its
   * fittings, and whoever and whatever stands within it at its height or
   * above. False, and nothing moved, if there is no such building. Whether it
   * may go there is the boats script's to have asked.
   *
   * Those who see it are told as their clients can be. A step of one tile,
   * neither turned nor changed, said to be `smooth` (High Seas' sailing),
   * is told to a client from 7.0.9.0 that saw the ship and still does as one
   * packet (0xF6) carrying the ship and all aboard, which it glides there
   * together. Any other client, and any other move, is told it as before:
   * the ship afresh, each thing aboard where it now lies, and each one aboard
   * where they now stand (their own client as after a teleport).
   */
  move(
    house: HouseRecord,
    by: { dx: number; dy: number; turns?: number; multiId?: number },
    smooth?: { moving: number; facing: number; speed: number },
  ): boolean {
    const { world } = this;
    const def = this.definition(house);
    if (!def) return false;
    const turns = (((by.turns ?? 0) % 4) + 4) % 4;
    const turn = (x: number, y: number): [number, number] => {
      let [a, b] = [x, y];
      for (let i = 0; i < turns; i++) [a, b] = [-b, a];
      return [a, b];
    };
    const aboard = (x: number, y: number, z: number): boolean =>
      x >= house.x + def.minX &&
      x <= house.x + def.maxX &&
      y >= house.y + def.minY &&
      y <= house.y + def.maxY &&
      z >= house.z - 2;
    const reach = Math.max(-def.minX, def.maxX, -def.minY, def.maxY);
    const mobiles = world
      .mobilesInRange(house.map, house.x, house.y, reach + 1)
      .filter((m) => aboard(m.x, m.y, m.z));
    const items = world.items
      .inRange(house.map, house.x, house.y, reach)
      .filter(
        (item) => item.place.kind === 'world' && aboard(item.place.x, item.place.y, item.place.z),
      );
    const found = new Set(items);
    for (const serial of house.fittings) {
      const item = world.items.get(serial);
      if (item?.place.kind === 'world' && !found.has(item)) items.push(item);
    }
    const from = { x: house.x, y: house.y };
    // With no player near enough to see any of it, where it was or where it goes, there is nobody to tell:
    // most ships sail so, most of the time.
    let far = reach;
    for (const { place } of items)
      if (place.kind === 'world')
        far = Math.max(far, Math.abs(place.x - house.x), Math.abs(place.y - house.y));
    const sight = Math.max(HOUSE_RANGE, far + world.maxViewRange()) + 8;
    // A fitting left far from it is not looked about for: anyone at all may see that.
    const watched =
      far > reach + HOUSE_RANGE
        ? world.players.size > 0
        : world.playerNear(house.map, house.x, house.y, sight) ||
          world.playerNear(house.map, house.x + by.dx, house.y + by.dy, sight);
    const sawIt = new Set(watched ? this.viewers(house) : []);
    // Who saw each thing and each one aboard where they were.
    const itemsSeenBy = watched ? items.map((item) => new Set(audience(world, item.place))) : [];
    const mobilesSeenBy = watched
      ? mobiles.map((mobile) => new Set(nearMobile(world, mobile)))
      : [];
    const mobilesFrom = mobiles.map((mobile) => ({ x: mobile.x, y: mobile.y }));

    this.index(house, false);
    house.x += by.dx;
    house.y += by.dy;
    const changed = by.multiId !== undefined && by.multiId !== house.multiId;
    if (by.multiId !== undefined) house.multiId = by.multiId;
    world.changes.house(house);
    this.index(house, true);
    const placeOf = (x: number, y: number): { x: number; y: number } => {
      const [ox, oy] = turn(x - from.x, y - from.y);
      return { x: house.x + ox, y: house.y + oy };
    };
    for (const item of items) {
      if (item.place.kind !== 'world') continue;
      world.items.move(item, {
        kind: 'world',
        map: house.map,
        ...placeOf(item.place.x, item.place.y),
        z: item.place.z,
      });
    }
    for (const mobile of mobiles)
      world.relocate(mobile, { ...placeOf(mobile.x, mobile.y), z: mobile.z });
    if (!watched) return true;

    const seeIt = this.viewers(house);
    // Whoever saw it where it was, and is too far from where it has gone (a ship a serpent pillar carries off), is told it is gone.
    const seeing = new Set(seeIt);
    for (const viewer of sawIt)
      if (!seeing.has(viewer)) viewer.client?.send(removeObject(house.serial));
    const glides =
      smooth !== undefined &&
      turns === 0 &&
      !changed &&
      Math.abs(by.dx) <= 1 &&
      Math.abs(by.dy) <= 1 &&
      (by.dx !== 0 || by.dy !== 0);
    const told = new Set(
      glides
        ? seeIt.filter(
            (viewer) =>
              sawIt.has(viewer) && supports(viewer.client?.version, ProtocolChange.highSeas),
          )
        : [],
    );
    for (const viewer of seeIt) {
      if (told.has(viewer) && smooth) {
        const onBoard: Aboard[] = [
          ...items.flatMap((item) =>
            item.place.kind === 'world'
              ? [{ serial: item.serial, x: item.place.x, y: item.place.y, z: item.place.z }]
              : [],
          ),
          ...mobiles
            .filter((mobile) => mobile === viewer || canSee(viewer, mobile, world))
            .map((mobile) => ({ serial: mobile.serial, x: mobile.x, y: mobile.y, z: mobile.z })),
        ];
        viewer.client?.send(boatMoving(house, smooth.moving, smooth.facing, smooth.speed, onBoard));
        continue;
      }
      viewer.client?.send(multiItem(house, viewer.client.version, this.hues.get(house.serial)));
      this.showDesign(house, viewer);
    }
    items.forEach((item, i) => {
      const before = itemsSeenBy[i]!;
      const after = new Set(audience(world, item.place));
      for (const viewer of before)
        if (!after.has(viewer)) viewer.client?.send(removeObject(item.serial));
      for (const viewer of after)
        if (!(told.has(viewer) && before.has(viewer))) showGroundItem(world, viewer, item);
    });
    mobiles.forEach((mobile, i) =>
      carried(world, mobile, mobilesFrom[i]!, mobilesSeenBy[i]!, told),
    );
    return true;
  }

  /** A building's colour (a painted ship's), for those who see it; 0 for its own. Not saved: its script says it again when the server starts. */
  setHue(house: HouseRecord, hue: number): void {
    if (hue === 0) this.hues.delete(house.serial);
    else this.hues.set(house.serial, hue & 0xffff);
    for (const viewer of this.viewers(house))
      viewer.client?.send(multiItem(house, viewer.client.version, hue));
  }

  hueOf(serial: number): number {
    return this.hues.get(serial) ?? 0;
  }

  demolish(house: HouseRecord): void {
    for (const viewer of this.viewers(house)) viewer.client?.send(removeObject(house.serial));
    this.index(house, false);
    this.designs.delete(house.serial);
    this.hues.delete(house.serial);
    for (const serial of house.fittings) {
      const item = this.world.items.get(serial);
      if (item) removeItem(this.world, item);
    }
    this.world.deleteHouse(house.serial);
  }

  /** The house a door or a sign belongs to, if it is a house's. */
  houseOfDoor(item: ItemRecord): HouseRecord | undefined {
    return this.owners.get(item.serial);
  }

  /**
   * Swings a door open or shut: it changes to the graphic for the other
   * state, moves to where a door in that state stands, and is heard. Whether
   * it is now open, or undefined if the item is not a door. Who may work a
   * door, and for how long it stays open, is the door's script.
   */
  swing(item: ItemRecord): boolean | undefined {
    if (!doorOf(item.itemId) || item.place.kind !== 'world') return undefined;
    this.turn(item);
    return doorOf(item.itemId)?.open === true;
  }

  /** Whether a door stands open; undefined if the item is not a door. */
  isOpen(item: ItemRecord): boolean | undefined {
    return doorOf(item.itemId)?.open;
  }

  private turn(item: ItemRecord): void {
    const { world } = this;
    const door = doorOf(item.itemId);
    const place = item.place;
    if (!door || place.kind !== 'world') return;
    const [dx = 0, dy = 0] = DOOR_SWING[door.facing] ?? [0, 0];
    const sign = door.open ? -1 : 1;
    world.items.setItemId(item, item.itemId + (door.open ? -1 : 1));
    world.items.move(item, { ...place, x: place.x + dx * sign, y: place.y + dy * sign });
    announceItem(world, item);
    const at = { x: place.x, y: place.y, z: place.z };
    const heard = door.open ? door.family.close : door.family.open;
    if (heard >= 0)
      for (const listener of world.watchersOf(place.map, place.x, place.y)) {
        listener.client?.send(sound(heard, at));
      }
  }
}
