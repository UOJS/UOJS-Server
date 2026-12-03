import type { Mobile } from '../../world/mobile.ts';
import { announceUpdate, viewRangeChanged } from '../../world/presence.ts';
import { canSee, showChange } from '../../world/hiding.ts';
import { who } from '../../events.ts';
import { MAX_UPDATE_RANGE, UPDATE_RANGE } from '../../world/world.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import { skillList } from '../outgoing/combat.ts';
import * as out from '../outgoing/world.ts';
import type { PacketReader } from '@uojs/protocol';
import { sendStatus } from '../../world/status.ts';
import { atLeast } from '../../world/eras.ts';
import type { TimerHandle } from '../../world/game-loop.ts';
import { acted, readyToAct } from '../../world/action-delay.ts';
import { clilocMessage } from '../outgoing/items.ts';

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/** 0x73 */
function ping(conn: Connection, reader: PacketReader): void {
  conn.send(out.pingAck(reader.u8()));
}

/** 0x34: status (type 4) or skills (type 5) of a mobile. Skills do not exist yet. */
function mobileQuery(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  reader.skip(4);
  const type = reader.u8();
  const serial = reader.u32();
  if (type === 5) return conn.send(skillList(mobile));
  if (type !== 4) return;
  if (serial === mobile.serial) return sendStatus(conn.ctx.world, mobile);
  const other = conn.ctx.world.mobiles.get(serial);
  // Only of someone they can see: a health bar asked for by number would give a hider away.
  if (
    other &&
    conn.ctx.world.inViewOf(mobile, other.map, other.x, other.y) &&
    canSee(mobile, other, conn.ctx.world)
  ) {
    conn.send(out.mobileHealth(other, canRename(conn, mobile, other)));
  }
}

/**
 * Whether someone may give a mobile a new name from its health bar: staff one of lower standing,
 * a creature's master their own, but not from jail, and anyone a creature's kind lets (the scripts'
 * `mayRename`: a perched parrot, by a co-owner of its house).
 */
function canRename(conn: Connection, by: Mobile, other: Mobile): boolean {
  const scripts = conn.ctx.scripts as
    { mayRename?(by: Mobile, other: Mobile): boolean } | undefined;
  if (scripts?.mayRename) return scripts.mayRename(by, other);
  if (other === by) return false;
  if (by.accessLevel > 0 && by.accessLevel > other.accessLevel) return true;
  if (!other.npc || other.npc.master !== by.serial) return false;
  const regions = (conn.ctx.world.handleOf?.(by) as { regions?: readonly string[] } | undefined)
    ?.regions;
  return !(regions ?? []).some((region) => region.toLowerCase().includes('jail'));
}

/**
 * As ServUO's Mobile.DelayChangeWarmode has it: four changes of war mode
 * within so long are let through, and a fifth waits, the last asked for
 * then being the one made. Within half a second, waiting two, before
 * Samurai Empire; within a second, waiting four, from it on.
 */
const warModeTiming = (se: boolean): { catchMs: number; delayMs: number } =>
  se ? { catchMs: 1000, delayMs: 4000 } : { catchMs: 500, delayMs: 2000 };
const WAR_MODE_CATCH_COUNT = 4;
const warModeSpam = new WeakMap<
  Mobile,
  { changes: number; nextAt: number; held?: { on: boolean; timer: TimerHandle } }
>();

/** 0x72. It waits on the action clock (action-delay.ts), which from Stygian Abyss on a change of war mode also sets. */
function setWarMode(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const on = reader.u8() !== 0;
  if (!readyToAct(mobile, conn.ctx.loop.now(), (cliloc) => conn.send(clilocMessage(cliloc))))
    return;
  const { catchMs, delayMs } = warModeTiming(atLeast(conn.ctx.world.era, 'se'));
  const now = conn.ctx.loop.now();
  const spam = warModeSpam.get(mobile) ?? { changes: 0, nextAt: 0 };
  warModeSpam.set(mobile, spam);
  if (spam.held) {
    spam.held.on = on;
    return;
  }
  if (mobile.warMode === on) return;
  if (now > spam.nextAt || spam.changes === 0) {
    spam.changes = 1;
    spam.nextAt = now + catchMs;
  } else if (spam.changes === WAR_MODE_CATCH_COUNT) {
    const held = {
      on,
      timer: conn.ctx.loop.after(delayMs, () => {
        spam.held = undefined;
        spam.changes = 0;
        if (conn.mobile === mobile) changeWarMode(conn, mobile, held.on);
      }),
    };
    spam.held = held;
    return;
  } else spam.changes++;
  changeWarMode(conn, mobile, on);
}

function changeWarMode(conn: Connection, mobile: Mobile, on: boolean): void {
  // Putting weapons away ends a fight. A ghost may take up war mode too, which shows it to the living (game/combat/ghosts.ts); it still cannot fight.
  const was = mobile.warMode;
  mobile.warMode = on;
  if (!mobile.warMode) conn.ctx.combat.stop(mobile);
  conn.send(out.warMode(mobile.warMode));
  if (mobile.dead && was !== mobile.warMode) showChange(conn.ctx.world, mobile);
  else announceUpdate(conn.ctx.world, mobile);
  if (was !== mobile.warMode && atLeast(conn.ctx.world.era, 'sa'))
    acted(mobile, conn.ctx.loop.now());
  if (was !== mobile.warMode)
    conn.ctx.world.events.emit('player.warmode', { ...who(mobile), on: mobile.warMode });
}

/**
 * 0xC8: the view range the client asks for, by the size of its game window.
 * It is held to 18 at least and 24 at most (ServUO's bounds, and Publish
 * 96's "a minimum 18 tiles and a maximum of 24 tiles"), and to what the era
 * allows: 18 before Time of Legends. The range granted is echoed back, and
 * what comes into or goes out of sight with it is shown or taken away.
 */
function setUpdateRange(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const { world } = conn.ctx;
  const before = world.viewRangeOf(mobile);
  mobile.viewRange = Math.max(UPDATE_RANGE, Math.min(MAX_UPDATE_RANGE, reader.u8()));
  const now = world.viewRangeOf(mobile);
  conn.send(out.updateRange(now));
  if (now !== before) viewRangeChanged(world, mobile, before);
}

/** 0xD1 */
function logoutRequest(conn: Connection): void {
  conn.send(out.logoutAck());
}

/** 0x01 */
function disconnect(conn: Connection): void {
  conn.close();
}

export const gameHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x34, { states: ['ingame'], handle: mobileQuery }],
  [0x72, { states: ['ingame'], handle: setWarMode }],
  [0x73, { states: ['login', 'charselect', 'ingame'], handle: ping }],
  [0xc8, { states: ['ingame'], handle: setUpdateRange }],
  [0xd1, { states: ['charselect', 'ingame'], handle: logoutRequest }],
  [0x01, { states: ['login', 'charselect', 'ingame'], handle: disconnect }],
];
