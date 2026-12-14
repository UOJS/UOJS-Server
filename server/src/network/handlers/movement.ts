import { RUNNING, type Mobile, type MoveRequest } from '../../world/mobile.ts';
import {
  announceArrival,
  announceDeparture,
  announceUpdate,
  moveMobile,
  showMobile,
} from '../../world/presence.ts';
import { realClock, type Clock } from '@uojs/protocol';
import { MAX_UNCONFIRMED_STEPS, StepPacer } from '../../world/step-pacer.ts';
import type { World } from '../../world/world.ts';
import { Layer } from '../../world/item.ts';
import { reveal } from '../../world/hiding.ts';
import { checkLight } from '../../world/light.ts';
import { checkSeason } from '../../world/season.ts';
import { clilocMessage, tellRefusal } from '../outgoing/items.ts';
import { stamUpdate } from '../outgoing/combat.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import * as out from '../outgoing/world.ts';
import type { PacketReader } from '@uojs/protocol';

const WALK_DELAY_MS = 400;
const RUN_DELAY_MS = 200;
/** On a mount, twice as quick. */
const WALK_MOUNTED_MS = 200;
const RUN_MOUNTED_MS = 100;

/**
 * Whether someone may step where others stand, as ServUO has it (CheckShove):
 * the dead, and staff who are hidden, are no obstacle, nor is anyone to a
 * ghost, on a map with Trammel's rules, a necromancer in
 * Wraith Form, or one a script lets be walked through (from Mondain's Legacy
 * on, a faction shopkeeper). Otherwise staff pass anyone, and a player at full stamina
 * pushes past for ten of it, coming out of hiding; one short of full cannot.
 * True if the step may be taken.
 */
function pushPast(world: World, mobile: Mobile, to: { x: number; y: number; z: number }): boolean {
  if (mobile.dead || world.map(mobile.map).trammelRules) return true;
  const wraith = (who: Mobile): boolean =>
    (
      world.services.get('necromancy') as { formOf?(who: unknown): string | undefined } | undefined
    )?.formOf?.(world.handleOf?.(who)) === 'wraith form';
  const walkedThrough = (who: Mobile): boolean =>
    (
      world.services.get('factions') as { mayWalkThrough?(who: unknown): boolean } | undefined
    )?.mayWalkThrough?.(world.handleOf?.(who)) === true;
  const inTheWay = world
    .mobilesInRange(mobile.map, to.x, to.y, 0)
    .filter(
      (other) =>
        other !== mobile &&
        other.x === to.x &&
        other.y === to.y &&
        other.z + 15 > to.z &&
        to.z + 15 > other.z,
    )
    .filter(
      (other) =>
        !other.dead &&
        !(other.hidden && other.accessLevel > 0) &&
        !wraith(other) &&
        !walkedThrough(other),
    );
  const first = inTheWay[0];
  if (!first || wraith(mobile)) return true;
  if (mobile.accessLevel > 0) {
    mobile.client?.send(clilocMessage(first.hidden ? 1019041 : 1019040));
    return true;
  }
  if (mobile.stam < mobile.stamMax) return false;
  mobile.stam = Math.max(0, mobile.stam - 10);
  mobile.client?.send(stamUpdate(mobile));
  reveal(world, mobile);
  mobile.client?.send(clilocMessage(first.hidden ? 1019043 : 1019042));
  return true;
}

/**
 * How long a step takes someone: on foot or riding, walking or running. Where
 * their client has been told to let them move as fast as a rider (0xBF 0x26,
 * modes 1 and 3: an animal form's speed) they are paced as one; where it has
 * been told to keep them to a walk (2 and 3), a run is paced as a walk.
 */
export function stepMs(world: World, mobile: Mobile, run: boolean): number {
  // A gargoyle in the air moves as fast as a rider, and its client lets it.
  const mounted =
    mobile.flying ||
    mobile.speedMode === 1 ||
    mobile.speedMode === 3 ||
    world.items.equippedOn(mobile.serial, Layer.mount) !== undefined;
  const running = run && mobile.speedMode !== 2 && mobile.speedMode !== 3;
  return mounted
    ? running
      ? RUN_MOUNTED_MS
      : WALK_MOUNTED_MS
    : running
      ? RUN_DELAY_MS
      : WALK_DELAY_MS;
}

/**
 * Sends the player their authoritative position. The client clears its queued
 * steps and restarts its movement sequence at 0 whenever it gets this, so the
 * server must do the same.
 */
export function resyncPlayer(world: World, mobile: Mobile): void {
  mobile.pacer?.clear();
  mobile.moveSequence = 0;
  mobile.staleSteps = 0;
  mobile.client?.send(out.mobileUpdate(mobile));
  showMobile(world, mobile, mobile);
}

/** Puts a player somewhere else at once, as a staff command does: on another map, if one is said. */
export function teleport(
  world: World,
  mobile: Mobile,
  to: { x: number; y: number; z: number; map?: number },
): void {
  if (mobile.entering) {
    // Still entering the world: enterWorld() sends the map, position, light and surroundings from here.
    world.relocate(mobile, to);
    world.moved?.(mobile);
    return;
  }
  announceDeparture(world, mobile);
  const across = to.map !== undefined && to.map !== mobile.map;
  world.relocate(mobile, to);
  // On another map, the client is told which before anything else: it forgets the old one.
  // The map and its patches, as ServUO sends both on stepping across.
  if (across) {
    mobile.client?.send(out.mapChange(mobile.map));
    mobile.client?.send(out.mapPatches(world.mapPatches));
  }
  resyncPlayer(world, mobile);
  announceArrival(world, mobile);
  world.moved?.(mobile);
  // Somewhere else, it may be lighter or darker: a dungeon's stairs lead into the dark.
  checkLight(world, mobile);
  // And another map may have another season, which its client is told with the map.
  checkSeason(world, mobile, across);
}

/** Refuses a request. The client snaps back and restarts its sequence at 0. */
function reject(mobile: Mobile, sequence: number): undefined {
  mobile.client?.send(out.moveReject(sequence, mobile));
  mobile.moveSequence = 0;
  mobile.staleSteps = 0;
  return undefined;
}

/**
 * Runs one movement request. Returns how long the move takes, 0 if nothing
 * moved, or undefined if it was refused.
 *
 * Sequence rules, from how the client behaves rather than from RunUO (which
 * only checks the restart): the client numbers requests 0, 1 ... 255, 1, 2 ...
 * and restarts at 0 after a refusal or a position update. So 0 is always a
 * restart, any other number must be the one expected, and after a refusal the
 * requests still in flight are stale and are dropped without a reply, because
 * the client has already discarded them and another refusal would snap it back
 * a second time.
 */
function executeMove(world: World, mobile: Mobile, request: MoveRequest): number | undefined {
  const { direction, sequence } = request;
  const facing = direction & 7;
  const running = direction & RUNNING;

  if (sequence !== 0) {
    if (mobile.moveSequence === 0) {
      // More stale requests than a client can have in flight means it never restarted; force it.
      if (++mobile.staleSteps > MAX_UNCONFIRMED_STEPS) resyncPlayer(world, mobile);
      return 0;
    }
    if (sequence !== mobile.moveSequence) return reject(mobile, sequence);
  }

  let cost = 0;
  if ((mobile.direction & 7) !== facing) {
    mobile.direction = facing | running;
    announceUpdate(world, mobile);
  } else {
    const target = world.tryStep(mobile, facing);
    if (!target) return reject(mobile, sequence);
    // A rule of the shard's own may bar the way. Staff walk where they will.
    const barred = mobile.accessLevel > 0 ? undefined : world.forbidden?.('step', mobile, target);
    // Others standing there are pushed past, if they can be; a player short of stamina is stopped without a word.
    if (barred === undefined && !pushPast(world, mobile, target)) return reject(mobile, sequence);
    // Barred in the client's own words ("#" and a number), or without a word ("#").
    if (barred?.startsWith('#')) {
      tellRefusal(mobile.client, barred);
      return reject(mobile, sequence);
    }
    const tired = barred ?? mobile.onStep?.(running !== 0);
    if (tired) {
      const now = Date.now();
      if (now - mobile.fatigueToldAt > 3000) {
        mobile.fatigueToldAt = now;
        // In plain words, or the client's own ("#" and a number), as the weight rules tell it.
        tellRefusal(mobile.client, tired);
      }
      return reject(mobile, sequence);
    }
    moveMobile(world, mobile, target, facing | running);
    cost = stepMs(world, mobile, running !== 0);
  }

  mobile.staleSteps = 0;
  mobile.moveSequence = sequence === 255 ? 1 : sequence + 1;
  mobile.client?.send(out.moveAck(sequence, world.law.notoriety(mobile, mobile)));
  return cost;
}

/** Gives a player mobile its movement pacing. Call when it enters the world. */
export function attachMovement(
  world: World,
  mobile: Mobile,
  clock: Clock = realClock,
  onStep?: (running: boolean) => string | undefined,
): void {
  mobile.onStep = onStep;
  mobile.pacer = new StepPacer<MoveRequest>(
    clock,
    (request) => executeMove(world, mobile, request),
    // More requests waiting than a client may have unconfirmed: not a well-behaved client.
    () => resyncPlayer(world, mobile),
  );
}

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/** 0x02: walk, run or turn. A request facing a new direction only turns. */
function movementRequest(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  mobile.pacer?.submit({ direction: reader.u8(), sequence: reader.u8() });
}

/** 0x22: the client lost track of its position and asks for it again. */
function resynchronize(conn: Connection): void {
  resyncPlayer(conn.ctx.world, player(conn));
}

export const movementHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x02, { states: ['ingame'], handle: movementRequest }],
  [0x22, { states: ['ingame'], handle: resynchronize }],
];
