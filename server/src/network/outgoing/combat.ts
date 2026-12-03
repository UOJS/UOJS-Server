import { PacketWriter } from '@uojs/protocol';
import type { Mobile } from '../../world/mobile.ts';
import { SKILL_COUNT, modifiedSkillTenths, skillCapOf } from '../../world/skills.ts';

/** Packet layouts here were checked against how ClassicUO reads them (PacketHandlers.cs). */

/** 0xA1: hit points. Other players get them scaled to 25, so real numbers are not given away. */
export function hitsUpdate(m: Mobile, exact: boolean): Buffer {
  const w = new PacketWriter(0xa1, 9).u32(m.serial);
  if (exact) return w.u16(m.hitsMax).u16(m.hits).finish();
  return w
    .u16(25)
    .u16(Math.ceil((m.hits / Math.max(1, m.hitsMax)) * 25))
    .finish();
}

/** 0xA2: mana, sent only to the mobile's own player. */
export function manaUpdate(m: Mobile): Buffer {
  return new PacketWriter(0xa2, 9).u32(m.serial).u16(m.manaMax).u16(m.mana).finish();
}

/** 0xA3: stamina, sent only to the mobile's own player. */
export function stamUpdate(m: Mobile): Buffer {
  return new PacketWriter(0xa3, 9).u32(m.serial).u16(m.stamMax).u16(m.stam).finish();
}

/** 0xAA: who the player is now fighting; 0 means nobody. */
export function attackTarget(serial: number): Buffer {
  return new PacketWriter(0xaa, 5).u32(serial).finish();
}

/** 0x2F: the attacker swung at the defender; the attacker's client turns to face them. */
export function swing(attacker: number, defender: number): Buffer {
  return new PacketWriter(0x2f, 10).u8(0).u32(attacker).u32(defender).finish();
}

/** 0x6E: play an animation on a mobile, once, forwards. */
export function animation(serial: number, action: number, frames = 5): Buffer {
  return new PacketWriter(0x6e, 14)
    .u32(serial)
    .u16(action)
    .u16(frames)
    .u16(1)
    .u8(0)
    .u8(0)
    .u8(0)
    .finish();
}

/** The kinds of movement Stygian Abyss's clients play by name (0xE2), in their numbers. */
export const ANIMATION_TYPES = {
  attack: 0,
  parry: 1,
  block: 2,
  die: 3,
  impact: 4,
  fidget: 5,
  eat: 6,
  emote: 7,
  alert: 8,
  'take off': 9,
  land: 10,
  spell: 11,
  'start combat': 12,
  'end combat': 13,
  pillage: 14,
  spawn: 15,
} as const;

/** 0xE2: a movement by its kind, for the client to play as the body it draws has it (7.0.0.0 and later). */
export function newAnimation(serial: number, type: number, action = 0, delay = 0): Buffer {
  return new PacketWriter(0xe2, 10).u32(serial).u16(type).u16(action).u8(delay).finish();
}

/** The gargoyles' bodies, alive and dead: their movements are numbered as their own frames are. */
export const GARGOYLE_BODIES: ReadonlySet<number> = new Set([666, 667, 694, 695]);

/**
 * The old numbers of a person's movements (0x6E) as a gargoyle's body has
 * them: its frames are laid out apart from a human's, so a one-handed swing
 * (9 to 11), a two-handed one (12 to 14) and a shot (18, 19) each go to
 * the gargoyle's own, in the air to its flying ones (71, 72, 75, 77, 78);
 * and every movement of a gargoyle's runs ten frames. What has no frame of
 * its own is played as it is.
 */
export function gargoyleAction(action: number, flying: boolean): number {
  if (flying) {
    if (action >= 200 && action <= 270) return 75;
    if ([9, 10, 11, 18, 19, 31].includes(action)) return 71;
    if (action >= 12 && action <= 14) return 72;
    if (action === 20) return 77;
    if (action === 34) return 78;
    return action;
  }
  if (action >= 260 && action <= 270) return 16;
  if (action >= 200 && action < 260) return 17;
  if (action === 9 || action === 11) return 13;
  if (action === 10) return 14;
  if (action >= 12 && action <= 14) return 12;
  if (action === 18 || action === 19) return 9;
  return action;
}

/** 0x0B: a damage number floating over a mobile. */
export function damageDealt(serial: number, amount: number): Buffer {
  return new PacketWriter(0x0b, 7).u32(serial).u16(Math.min(0xffff, amount)).finish();
}

/** 0xAF: a mobile falls dead and becomes the given corpse. */
export function deathAnimation(victim: number, corpse: number): Buffer {
  return new PacketWriter(0xaf, 13).u32(victim).u32(corpse).u32(0).finish();
}

/** 0x2C: tells a player they have died. */
export function deathStatus(): Buffer {
  return new PacketWriter(0x2c, 2).u8(0).finish();
}

/** A skill as the client's window has it: its value with what modifies it for now, then its base. */
function writeSkill(w: PacketWriter, m: Mobile, id: number, wireId: number): void {
  w.u16(wireId)
    .u16(modifiedSkillTenths(m, id))
    .u16(m.skills[id] ?? 0)
    .u8(m.skillLocks[id] ?? 0)
    .u16(skillCapOf(m, id));
}

/** 0x3A type 2: every skill with its cap. Skill numbers are sent one higher, and 0 ends the list. */
export function skillList(m: Mobile): Buffer {
  const w = new PacketWriter(0x3a).u8(0x02);
  for (let id = 0; id < SKILL_COUNT; id++) writeSkill(w, m, id, id + 1);
  return w.u16(0).finish();
}

/** 0x3A type 0xDF: one skill changed. */
export function skillUpdate(m: Mobile, id: number): Buffer {
  const w = new PacketWriter(0x3a).u8(0xdf);
  writeSkill(w, m, id, id);
  return w.finish();
}
