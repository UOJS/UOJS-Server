import type { PacketReader } from '@uojs/protocol';
import type { Mobile } from '../../world/mobile.ts';
import { SKILL_COUNT, SkillLock } from '../../world/skills.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import { attackTarget } from '../outgoing/combat.ts';

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/**
 * 0x05: attack a mobile, or a thing that may be struck (a damageable item, as a
 * beacon or a barrel is: the scripts say which and what a blow does). The
 * reply (0xAA) names who the player is now fighting, or nobody.
 */
function attackRequest(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const serial = reader.u32();
  const target = conn.ctx.world.mobiles.get(serial);
  const item = target ? undefined : conn.ctx.world.items.get(serial);
  if (item) {
    if (!conn.ctx.combat.attackThing(mobile, item)) conn.send(attackTarget(0));
    return;
  }
  if (!conn.ctx.combat.attack(mobile, target)) conn.send(attackTarget(0));
}

/** 0x3A from the client: set whether a skill may rise, should fall, or is locked. */
function skillLockChange(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const id = reader.u16();
  const lock = reader.u8();
  if (id >= SKILL_COUNT || lock > SkillLock.locked) return;
  mobile.skillLocks[id] = lock;
  conn.ctx.world.changes.character(mobile.serial);
}

export const combatHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x05, { states: ['ingame'], handle: attackRequest }],
  [0x3a, { states: ['ingame'], handle: skillLockChange }],
];
