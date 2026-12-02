import { houseRevision } from '../network/outgoing/house-design.ts';
import { bondedStatus, healthBarPoison, multiItem } from '../network/outgoing/items.ts';
import { showGroundItem } from './show-item.ts';
import { canSee } from './hiding.ts';
import { sendRevisions } from './tooltips.ts';
import { HOUSE_RANGE } from './doors.ts';
import * as out from '../network/outgoing/world.ts';
import { Layer } from './item.ts';
import type { Mobile } from './mobile.ts';
import type { Point3 } from './movement.ts';
import { type World } from './world.ts';

/**
 * Keeps clients informed about what is around them: the mobiles and ground
 * items that come into, move within and leave each player's range.
 */

/**
 * Each client is shown what is within its own view range (18 tiles, or up
 * to 24 from Time of Legends where it asks: World.viewRangeOf), so sight
 * need not go both ways: those who see a mobile are its watchers, and those
 * it sees are in its sight. Its watchers are the players being played: only
 * a client is told anything, so the creatures that stand about are not asked for.
 */
function othersNear(world: World, mobile: Mobile): Mobile[] {
  return world.watchersOf(mobile.map, mobile.x, mobile.y).filter((other) => other !== mobile);
}

/** The others within a mobile's own sight. */
function inSightOf(world: World, mobile: Mobile): Mobile[] {
  return world
    .mobilesInRange(mobile.map, mobile.x, mobile.y, world.viewRangeOf(mobile))
    .filter((other) => other !== mobile);
}

/** Sends `to` the full description of `about`, including what it is wearing. */
export function showMobile(world: World, to: Mobile, about: Mobile): void {
  // The hidden, and the ghosts the living do not see, are not told about to those who cannot see them.
  if (!canSee(to, about, world)) return;
  // What they wear, and what they ride: the client draws a rider by the mount's item (and knows by it one who steers a ship).
  const worn = world.items
    .childrenOf(about.serial)
    .filter(
      (item) =>
        item.place.kind === 'equipped' &&
        (item.place.layer <= Layer.lastWorn || item.place.layer === Layer.mount),
    );
  to.client?.send(
    out.mobileIncoming(about, worn, to.client.version, world.law.notoriety(to, about)),
  );
  // From Age of Shadows on, the revision of its tooltip and of each thing it wears.
  sendRevisions(world, to, [about.serial, ...worn.map((item) => item.serial)]);
  // A green health bar is not part of how a mobile is described, so it is said separately.
  if (about.poison) to.client?.send(healthBarPoison(about.serial, about.poison.level + 1));
  // A creature that is dead and still here (a bonded pet's ghost) is drawn so.
  if (about.npc && about.dead) to.client?.send(bondedStatus(about.serial, true));
}

/** Sends a player the ground items in range, skipping those already in range of `from`. */
function showItems(
  world: World,
  mobile: Mobile,
  from?: { x: number; y: number; range?: number },
): void {
  if (!mobile.client) return;
  const range = world.viewRangeOf(mobile);
  const fromRange = from?.range ?? range;
  for (const item of world.items.inRange(mobile.map, mobile.x, mobile.y, range)) {
    const place = item.place;
    if (place.kind !== 'world') continue;
    const alreadySeen =
      from && Math.abs(place.x - from.x) <= fromRange && Math.abs(place.y - from.y) <= fromRange;
    if (!alreadySeen) showGroundItem(world, mobile, item);
  }
  // Houses are shown from further off. Checking every house on every step would be wasteful,
  // so they are only looked at on arrival and each time the mobile crosses into a new 8-tile square.
  if (
    from &&
    from.range === undefined &&
    from.x >> 3 === mobile.x >> 3 &&
    from.y >> 3 === mobile.y >> 3
  )
    return;
  for (const house of world.houses.values()) {
    const near = (x: number, y: number): boolean =>
      Math.abs(house.x - x) <= HOUSE_RANGE && Math.abs(house.y - y) <= HOUSE_RANGE;
    if (house.map === mobile.map && near(mobile.x, mobile.y) && !(from && near(from.x, from.y))) {
      mobile.client.send(multiItem(house, mobile.client.version, world.houseHue?.(house.serial)));
      // A house built to its own design: its revision, for the client to ask for the design.
      const revision = world.houseRevision?.(house.serial);
      if (revision !== undefined) mobile.client.send(houseRevision(house.serial, revision));
    }
  }
}

/** A mobile that is already in the world appears to those nearby, and they and the items around appear to it. */
export function announceArrival(world: World, mobile: Mobile): void {
  for (const other of othersNear(world, mobile)) showMobile(world, other, mobile);
  for (const other of inSightOf(world, mobile)) showMobile(world, mobile, other);
  showItems(world, mobile);
}

/**
 * A client's view range has changed (0xC8), from `before`: the mobiles and
 * ground items that come into its sight are shown to it, and those that go
 * out of it are taken away.
 */
export function viewRangeChanged(world: World, mobile: Mobile, before: number): void {
  if (!mobile.client) return;
  const range = world.viewRangeOf(mobile);
  const within = (x: number, y: number, r: number): boolean =>
    Math.abs(x - mobile.x) <= r && Math.abs(y - mobile.y) <= r;
  for (const other of world.mobilesInRange(
    mobile.map,
    mobile.x,
    mobile.y,
    Math.max(range, before),
  )) {
    if (other === mobile) continue;
    const was = within(other.x, other.y, before);
    const is = within(other.x, other.y, range);
    if (is && !was) showMobile(world, mobile, other);
    else if (was && !is) mobile.client.send(out.removeObject(other.serial));
  }
  if (range > before) showItems(world, mobile, { x: mobile.x, y: mobile.y, range: before });
  else
    for (const item of world.items.inRange(mobile.map, mobile.x, mobile.y, before)) {
      const place = item.place;
      if (place.kind === 'world' && !within(place.x, place.y, range))
        mobile.client.send(out.removeObject(item.serial));
    }
}

/** Call before removing the mobile from the world. */
export function announceDeparture(world: World, mobile: Mobile): void {
  for (const other of othersNear(world, mobile))
    other.client?.send(out.removeObject(mobile.serial));
}

/** Tells nearby clients about a change that does not move the mobile (turning, war mode). */
export function announceUpdate(world: World, mobile: Mobile): void {
  for (const other of othersNear(world, mobile)) {
    if (canSee(other, mobile, world))
      other.client?.send(out.mobileMoving(mobile, world.law.notoriety(other, mobile)));
  }
}

/**
 * A mobile carried by something that moved under it (a ship), already where
 * it has been carried to: those who could see it and still can are told it
 * moved (`told`, whose clients moved it along with the ship by themselves,
 * are not), its own client is told where it is now (a teleport's update)
 * unless it was told so too, and it and those who come into or go out of its
 * sight meet or part as on any step.
 */
export function carried(
  world: World,
  mobile: Mobile,
  from: { x: number; y: number },
  before: ReadonlySet<Mobile>,
  told: ReadonlySet<Mobile>,
): void {
  if (!told.has(mobile)) mobile.client?.send(out.mobileUpdate(mobile));
  meet(world, mobile, from, before, told);
  showItems(world, mobile, from);
}

/**
 * After a mobile has gone from `from` to where it is: its watchers before
 * (`before`) who still see it are told it moved (but `told`), new ones are
 * shown it, and those who no longer see it lose it; and the mobile is shown
 * those who came into its own sight, and loses those who went out of it.
 */
function meet(
  world: World,
  mobile: Mobile,
  from: { x: number; y: number },
  before: ReadonlySet<Mobile>,
  told: ReadonlySet<Mobile> = new Set(),
): void {
  const left = new Set(before);
  for (const other of othersNear(world, mobile)) {
    if (left.delete(other)) {
      if (!told.has(other) && canSee(other, mobile, world))
        other.client?.send(out.mobileMoving(mobile, world.law.notoriety(other, mobile)));
    } else showMobile(world, other, mobile);
  }
  for (const other of left) other.client?.send(out.removeObject(mobile.serial));
  if (!mobile.client) return;
  const range = world.viewRangeOf(mobile);
  const sawBefore = (other: Mobile): boolean =>
    Math.abs(other.x - from.x) <= range && Math.abs(other.y - from.y) <= range;
  const now = new Set(inSightOf(world, mobile));
  for (const other of now) if (!sawBefore(other)) showMobile(world, mobile, other);
  for (const other of world.mobilesInRange(mobile.map, from.x, from.y, range))
    if (other !== mobile && !now.has(other)) mobile.client.send(out.removeObject(other.serial));
}

/** Those near a mobile, but for itself: whom a move is told to. */
export const nearMobile = (world: World, mobile: Mobile): Mobile[] => othersNear(world, mobile);

/** Moves a mobile and updates everyone who can see it before or after the move. */
export function moveMobile(world: World, mobile: Mobile, to: Point3, direction: number): void {
  const from = { x: mobile.x, y: mobile.y };
  const before = new Set(othersNear(world, mobile));
  world.relocate(mobile, to);
  mobile.direction = direction;

  // Whoever saw it before and no longer does loses it; whoever went out of its sight is lost to it.
  meet(world, mobile, from, before);
  showItems(world, mobile, from);
  world.arrived?.(mobile);
}
