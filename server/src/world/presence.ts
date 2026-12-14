import { houseRevision } from '../network/outgoing/house-design.ts';
import { bondedStatus, healthBarPoison, multiItem } from '../network/outgoing/items.ts';
import { showGroundItem } from './show-item.ts';
import { canSee } from './hiding.ts';
import { revisionPackets } from './tooltips.ts';
import { SharedPackets } from '../network/shared-packets.ts';
import { ProtocolChange, supports } from '@uojs/protocol';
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

/** Sends a player's client packets that others are sent alike. */
function share(to: Mobile, packets: SharedPackets, soon = false): void {
  const client = to.client;
  if (!client) return;
  if (client.share) client.share(packets, soon);
  else for (const packet of packets.packets) client.send(packet);
}

/** How many watchers make a crowd: told of a step, they are told with whatever else moves in the next moment (`PacketSink.share`). */
const CROWD = 20;

/** Tells those of them who can see a mobile that it has moved, turned or looks otherwise. */
export function tellMoved(world: World, mobile: Mobile, viewers: readonly Mobile[]): void {
  if (viewers.length === 0) return;
  // Whoever is still to be shown it after an arrival knows nothing of it yet: in a moment they are shown it as it then stands.
  const waiting = showings.get(world)?.waiting.get(mobile);
  if (waiting) viewers = viewers.filter((viewer) => !waiting.has(viewer));
  const seen = world.law.seenAs(mobile);
  const crowd = viewers.length > CROWD;
  // One packet for each colour its name is seen in.
  const packets = new Map<number, SharedPackets>();
  for (const viewer of viewers) {
    if (!viewer.client || !canSee(viewer, mobile, world)) continue;
    const notoriety = seen(viewer);
    let packet = packets.get(notoriety);
    if (!packet)
      packets.set(notoriety, (packet = new SharedPackets(out.mobileMoving(mobile, notoriety))));
    share(viewer, packet, crowd && viewer !== mobile);
  }
}

/** Sends `to` the full description of `about`, including what it is wearing. */
export function showMobile(world: World, to: Mobile, about: Mobile): void {
  showMobileTo(world, about, [to]);
}

/** Sends each of them the full description of `about`, worked out once for them all. */
export function showMobileTo(world: World, about: Mobile, viewers: readonly Mobile[]): void {
  // The hidden, and the ghosts the living do not see, are not told about to those who cannot see them.
  const to = viewers.filter((viewer) => viewer.client && canSee(viewer, about, world));
  if (to.length === 0) return;
  // Those still to be shown it after an arrival: not once they have been shown it here.
  const waiting = showings.get(world)?.waiting.get(about);
  // What they wear, and what they ride: the client draws a rider by the mount's item (and knows by it one who steers a ship).
  const worn = world.items
    .childrenOf(about.serial)
    .filter(
      (item) =>
        item.place.kind === 'equipped' &&
        (item.place.layer <= Layer.lastWorn || item.place.layer === Layer.mount),
    );
  // From Age of Shadows on, the revision of its tooltip and of each thing it wears.
  const rest = revisionPackets(world, [about.serial, ...worn.map((item) => item.serial)]);
  // A green health bar is not part of how a mobile is described, so it is said separately.
  if (about.poison) rest.push(healthBarPoison(about.serial, about.poison.level + 1));
  // A creature that is dead and still here (a bonded pet's ghost) is drawn so.
  if (about.npc && about.dead) rest.push(bondedStatus(about.serial, true));
  const seen = world.law.seenAs(about);
  // One description for each colour its name is seen in, and for older and newer clients.
  const shown = new Map<number, SharedPackets>();
  for (const viewer of to) {
    const version = viewer.client?.version;
    const notoriety = seen(viewer);
    const key = notoriety * 2 + (supports(version, ProtocolChange.newMobileIncoming) ? 1 : 0);
    let packets = shown.get(key);
    if (!packets)
      shown.set(
        key,
        (packets = new SharedPackets(out.mobileIncoming(about, worn, version, notoriety), ...rest)),
      );
    share(viewer, packets);
    waiting?.delete(viewer);
  }
}

/**
 * How many times one mobile may be shown to another in one turn of the server's work before the
 * rest wait for the next ones, and how long, in milliseconds, a turn may then spend on those. One
 * arrival is far below it, in a crowd too. Hundreds arriving together (a gate for an event) are
 * each shown to all the others, and it was seconds before the server did anything else.
 */
const SHOWN_AT_ONCE = 600;
const SHOWING_MS = 8;

interface Showing {
  /** How many have been shown in this turn. */
  shown: number;
  /** Who is still to be shown, and to whom. */
  waiting: Map<Mobile, Set<Mobile>>;
  running: boolean;
}
const showings = new WeakMap<World, Showing>();

/** Shows a mobile that has arrived to each of them, or to some now and the others in the next turns if too much has been shown in this one. */
function showArrival(world: World, about: Mobile, viewers: readonly Mobile[]): void {
  let showing = showings.get(world);
  if (!showing) showings.set(world, (showing = { shown: 0, waiting: new Map(), running: false }));
  const now = viewers.slice(0, Math.max(0, SHOWN_AT_ONCE - showing.shown));
  showing.shown += now.length;
  if (now.length > 0) showMobileTo(world, about, now);
  if (now.length < viewers.length) {
    let waiting = showing.waiting.get(about);
    if (!waiting) showing.waiting.set(about, (waiting = new Set()));
    for (const viewer of viewers.slice(now.length)) waiting.add(viewer);
  }
  if (!showing.running) {
    showing.running = true;
    setImmediate(showWaiting, world, showing);
  }
}

/** A turn's share of those still to be shown: as each stands now, to whoever is still there to see it. */
function showWaiting(world: World, showing: Showing): void {
  showing.shown = 0;
  const until = performance.now() + SHOWING_MS;
  for (const [about, viewers] of showing.waiting) {
    showing.waiting.delete(about);
    if (world.mobiles.get(about.serial) !== about) continue;
    try {
      showMobileTo(
        world,
        about,
        [...viewers].filter(
          (viewer) =>
            world.mobiles.get(viewer.serial) === viewer &&
            world.inViewOf(viewer, about.map, about.x, about.y),
        ),
      );
    } catch (error) {
      // One that cannot be described is not to keep the others from being shown.
      world.trouble?.(`showing ${about.name}`, error);
    }
    if (performance.now() >= until) break;
  }
  showing.running = showing.waiting.size > 0;
  if (showing.running) setImmediate(showWaiting, world, showing);
}

/** Sends a player the ground items in range, skipping those already in range of `from`. */
function showItems(
  world: World,
  mobile: Mobile,
  from?: { x: number; y: number; range?: number },
): void {
  if (!mobile.client) return;
  const range = world.viewRangeOf(mobile);
  const items = from
    ? world.items.comeInto(mobile.map, mobile, range, from, from.range)
    : world.items.inRange(mobile.map, mobile.x, mobile.y, range);
  for (const item of items) showGroundItem(world, mobile, item);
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
  // The nearest first, as the furthest may have to wait.
  const far = (other: Mobile): number =>
    Math.max(Math.abs(other.x - mobile.x), Math.abs(other.y - mobile.y));
  const nearest = (a: Mobile, b: Mobile): number => far(a) - far(b);
  if (mobile.client)
    for (const other of inSightOf(world, mobile).sort(nearest)) showArrival(world, other, [mobile]);
  showArrival(world, mobile, othersNear(world, mobile).sort(nearest));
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
  const removed = new SharedPackets(out.removeObject(mobile.serial));
  for (const other of othersNear(world, mobile)) share(other, removed);
}

/** Tells nearby clients about a change that does not move the mobile (turning, war mode). */
export function announceUpdate(world: World, mobile: Mobile): void {
  tellMoved(world, mobile, othersNear(world, mobile));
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
  const left = new Set(before);
  const still: Mobile[] = [];
  const met: Mobile[] = [];
  for (const other of othersNear(world, mobile)) {
    if (!left.delete(other)) met.push(other);
    else if (!told.has(other)) still.push(other);
  }
  meet(world, mobile, from, { still, met, left });
  showItems(world, mobile, from);
}

/**
 * After a mobile has gone from `from` to where it is: its watchers who saw it
 * and still do are told it moved, new ones (`met`) are shown it, and those who
 * no longer see it (`left`) lose it; and the mobile is shown those who came
 * into its own sight, and loses those who went out of it.
 */
function meet(
  world: World,
  mobile: Mobile,
  from: { x: number; y: number },
  {
    still,
    met,
    left,
  }: { still: readonly Mobile[]; met: readonly Mobile[]; left: Iterable<Mobile> },
): void {
  tellMoved(world, mobile, still);
  if (met.length > 0) showMobileTo(world, mobile, met);
  const lost = [...left];
  if (lost.length > 0) {
    const removed = new SharedPackets(out.removeObject(mobile.serial));
    for (const other of lost) share(other, removed);
  }
  if (!mobile.client) return;
  const range = world.viewRangeOf(mobile);
  for (const other of world.mobilesComeInto(mobile.map, mobile, from, range))
    if (other !== mobile) showMobile(world, mobile, other);
  for (const other of world.mobilesComeInto(mobile.map, from, mobile, range))
    if (other !== mobile) mobile.client.send(out.removeObject(other.serial));
}

/** Those near a mobile, but for itself: whom a move is told to. */
export const nearMobile = (world: World, mobile: Mobile): Mobile[] => othersNear(world, mobile);

/** Moves a mobile and updates everyone who can see it before or after the move. */
export function moveMobile(world: World, mobile: Mobile, to: Point3, direction: number): void {
  const from = { x: mobile.x, y: mobile.y };
  const { map } = mobile;
  world.relocate(mobile, to, true);
  mobile.direction = direction;

  // Whoever saw it before and no longer does loses it; whoever went out of its sight is lost to it.
  if (mobile.map === map) {
    meet(world, mobile, from, world.watchersOfMove(map, from, mobile, mobile));
    showItems(world, mobile, from);
  } else {
    // A script that was told of the step has sent it to another map: nothing there was in sight before.
    const removed = new SharedPackets(out.removeObject(mobile.serial));
    for (const other of world.watchersOf(map, from.x, from.y))
      if (other !== mobile) share(other, removed);
    announceArrival(world, mobile);
  }
  world.arrived?.(mobile);
}
