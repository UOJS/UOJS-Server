import { shownHueOf, type ItemRecord } from '../../world/item.ts';
import type { Mobile } from '../../world/mobile.ts';
import { PacketWriter, ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';

/** 0x1B: first packet of entering the world; places the player. */
export function loginConfirm(m: Mobile, map: { width: number; height: number }): Buffer {
  const w = new PacketWriter(0x1b, 37);
  w.u32(m.serial)
    .u32(0)
    .u16(m.body)
    .u16(m.x)
    .u16(m.y)
    .i16(m.z)
    .u8(m.direction & 7)
    .u8(0)
    .i32(-1);
  w.u16(0).u16(0).u16(map.width).u16(map.height);
  return w.finish();
}

/** 0xBF sub 0x08: which map the player is on. */
export function mapChange(mapId: number): Buffer {
  return new PacketWriter(0xbf).u16(0x08).u8(mapId).finish();
}

/**
 * 0xBF sub 0x18: how many blocks of each map the patch files replace, statics
 * then land, for Felucca, Trammel, Ilshenar and Malas (ServUO's MapPatches).
 * The client lays that many of its own patch blocks over its maps; all
 * zeroes, as with client data that has no patch files, leaves them as they are.
 * Tokuno came after the patch files, and ServUO's packet stays at four maps.
 */
export function mapPatches(
  maps: readonly ({ land: number; statics: number } | undefined)[],
): Buffer {
  const w = new PacketWriter(0xbf).u16(0x18).u32(4);
  for (let id = 0; id < 4; id++) w.u32(maps[id]?.statics ?? 0).u32(maps[id]?.land ?? 0);
  return w.finish();
}

/** 0xBC */
export function seasonChange(season: number, playSound: boolean): Buffer {
  return new PacketWriter(0xbc, 3)
    .u8(season)
    .u8(playSound ? 1 : 0)
    .finish();
}

/** 0x20: the player's own body, position and facing. */
export function mobileUpdate(m: Mobile): Buffer {
  const w = new PacketWriter(0x20, 19);
  w.u32(m.serial).u16(m.body).u8(0).u16(m.hue).u8(m.packetFlags);
  w.u16(m.x)
    .u16(m.y)
    .u16(0)
    .u8(m.direction & 7)
    .i8(m.z);
  return w.finish();
}

/**
 * 0x65: the weather where a player is: rain (0), a storm (1), snow (2), a
 * storm brewing (3), or none (0xFE, 0xFF); how thick it falls, up to 70; and
 * how warm it is.
 */
export function weather(type: number, density: number, temperature: number): Buffer {
  return new PacketWriter(0x65, 4)
    .u8(type)
    .u8(density)
    .u8(temperature & 0xff)
    .finish();
}

/** 0x4F */
export function globalLight(level: number): Buffer {
  return new PacketWriter(0x4f, 2).u8(level).finish();
}

/** 0x4E */
/**
 * 0xBA: the arrow at the edge of a player's screen that points somewhere (a
 * tracker's quarry), or takes it away. From High Seas on the client wants
 * the serial of what it points at too.
 */
export function questArrow(
  active: boolean,
  x: number,
  y: number,
  serial: number,
  version: ClientVersion | undefined,
): Buffer {
  const hs = supports(version, ProtocolChange.highSeas);
  const w = new PacketWriter(0xba, hs ? 10 : 6);
  w.u8(active ? 1 : 0)
    .u16(active ? x : 0xffff)
    .u16(active ? y : 0xffff);
  if (hs) w.u32(serial);
  return w.finish();
}

export function personalLight(m: Mobile, level: number): Buffer {
  return new PacketWriter(0x4e, 6).u32(m.serial).u8(level).finish();
}

/**
 * 0x78: a mobile and what it is wearing. Clients before 7.0.33.1 only get a hue
 * for items that have one, flagged in the top bit of the graphic.
 */
export function mobileIncoming(
  m: Mobile,
  worn: readonly ItemRecord[],
  version: ClientVersion | undefined,
  notoriety: number,
): Buffer {
  const alwaysHue = supports(version, ProtocolChange.newMobileIncoming);
  const w = new PacketWriter(0x78);
  w.u32(m.serial)
    .u16(m.body)
    .u16(m.x)
    .u16(m.y)
    .i8(m.z)
    .u8(m.direction & 7);
  w.u16(m.hue).u8(m.packetFlags).u8(notoriety);
  for (const item of worn) {
    if (item.place.kind !== 'equipped') continue;
    const hue = shownHueOf(item);
    const hued = alwaysHue || hue !== 0;
    w.u32(item.serial)
      .u16(alwaysHue || !hued ? item.itemId : item.itemId | 0x8000)
      .u8(item.place.layer);
    if (hued) w.u16(hue);
  }
  w.u32(0); // end of item list
  return w.finish();
}

export interface StatusFigures {
  gold: number;
  /** The armour figure: a rating before Age of Shadows, physical resistance from it on. */
  armour: number;
  /** Weight carried and the most that can be, in stones. */
  weight: number;
  maxWeight: number;
  /** Fire, cold, poison and energy resistance, from Age of Shadows on; nothing before. */
  resists?: readonly [fire: number, cold: number, poison: number, energy: number];
  /** The least and most their blows do, as the era's rules reckon it. */
  damage?: readonly [min: number, max: number];
  /** Their luck, from Age of Shadows on: what they wear adds to it. */
  luck?: number;
  /** Their tithing points, from Age of Shadows on: what Chivalry spends. */
  tithing?: number;
  /** The control slots their pets and summoned creatures take up, and the most they have: none of five where nothing says. */
  followers?: number;
  followersMax?: number;
  /** The longer status window's figures (layout 6), as the era's rules reckon them; nothing where they have none. */
  extended?: StatusExtras;
}

/** What the longer status window of a 7.0.30 client shows past the tithing points, each held at its cap as it counts. */
export interface StatusExtras {
  /** The most each resistance may come to: physical, fire, cold, poison, energy. */
  resistCaps: readonly [number, number, number, number, number];
  defendChance: number;
  defendCap: number;
  hitChance: number;
  swingSpeed: number;
  damageIncrease: number;
  lowerReagentCost: number;
  spellDamage: number;
  castRecovery: number;
  castSpeed: number;
  lowerManaCost: number;
}

/** The most a player's three stats may come to together: 225, or more by the Harrower's scrolls. */
export function statCapOf(m: Mobile): number {
  const cap = m.record.props?.['statCap'];
  return typeof cap === 'number' ? cap : 225;
}

/** How a player's three stats are locked, by stat (0 strength, 1 dexterity, 2 intelligence): 0 to rise, 1 to fall, 2 held. */
export function statLocksOf(m: Mobile): readonly [number, number, number] {
  const locks = m.record.props?.['statLocks'];
  return Array.isArray(locks) && locks.length === 3
    ? [Number(locks[0]) || 0, Number(locks[1]) || 0, Number(locks[2]) || 0]
    : [0, 0, 0];
}

/** Locks one of a player's stats (0 strength, 1 dexterity, 2 intelligence), and keeps it with them. The caller saves them. */
export function setStatLock(m: Mobile, stat: number, lock: number): void {
  const locks = [...statLocksOf(m)];
  locks[stat] = lock;
  m.record.props = { ...m.record.props, statLocks: locks };
}

/** 0xBF 0x19, type 2: the locks on a player's stats, which their status window shows. */
export function statLocks(m: Mobile): Buffer {
  const [str, dex, int] = statLocksOf(m);
  return new PacketWriter(0xbf)
    .u16(0x19)
    .u8(2)
    .u32(m.serial)
    .u8(0)
    .u8(((str & 3) << 4) | ((dex & 3) << 2) | (int & 3))
    .finish();
}

/** The client's number for a race on the status bar: one more than the race's own (human 0, elf 1, gargoyle 2). */
const STATUS_RACE: Readonly<Record<Mobile['race'], number>> = { human: 1, elf: 2, gargoyle: 3 };

/**
 * 0x11: a player's own status bar. Layout 5, Mondain's Legacy's, carries the
 * weight limit and the player's race: it is sent in that era and after (its
 * clients read it, and an elf must be shown as one), and to any client from
 * 6.0.1.7 whatever the era. Older clients before it get layout 4 and work
 * the limit out from strength themselves. Before Age of Shadows they get
 * layout 3, which stops after the follower count: there are no resistances,
 * luck, damage range or tithing points in that era to show. Layout 6 adds the
 * fifteen figures of the longer status window (StatusExtras): it is sent from
 * Mondain's Legacy on to a client from 7.0.30, which shows them, nothing where
 * they would otherwise read as nought.
 */
export function mobileStatus(
  m: Mobile,
  figures: StatusFigures,
  version: ClientVersion | undefined,
  mlOrLater = false,
  aosOrLater = true,
): Buffer {
  const withLimit = mlOrLater || supports(version, ProtocolChange.dropGridIndex);
  const short = !withLimit && !aosOrLater;
  const extras =
    mlOrLater && supports(version, ProtocolChange.extendedStatus) ? figures.extended : undefined;
  const w = new PacketWriter(0x11);
  w.u32(m.serial).ascii(m.name, 30);
  w.u16(m.hits).u16(m.hitsMax);
  w.u8(0); // name cannot be changed
  w.u8(extras ? 6 : withLimit ? 5 : short ? 3 : 4); // layout
  w.u8(m.female ? 1 : 0);
  w.u16(m.str).u16(m.dex).u16(m.int);
  w.u16(m.stam).u16(m.stamMax);
  w.u16(m.mana).u16(m.manaMax);
  w.u32(figures.gold);
  w.u16(figures.armour);
  w.u16(Math.min(0xffff, figures.weight));
  if (withLimit) w.u16(figures.maxWeight).u8(STATUS_RACE[m.race] ?? 1); // and race
  w.u16(statCapOf(m))
    .u8(Math.max(0, Math.min(0xff, figures.followers ?? 0)))
    .u8(Math.max(0, Math.min(0xff, figures.followersMax ?? 5))); // stat cap, followers, follower cap
  if (short) return w.finish();
  for (const resist of figures.resists ?? [0, 0, 0, 0]) w.u16(resist & 0xffff); // fire, cold, poison, energy resistance (negative is sent as the client reads a short)
  w.u16((figures.luck ?? 0) & 0xffff); // luck (negative is sent as the client reads a short)
  w.u16(figures.damage?.[0] ?? 1).u16(figures.damage?.[1] ?? 4); // damage range
  w.u32(figures.tithing ?? 0); // tithing points
  if (extras) {
    for (const figure of [
      ...extras.resistCaps,
      extras.defendChance,
      extras.defendCap,
      extras.hitChance,
      extras.swingSpeed,
      extras.damageIncrease,
      extras.lowerReagentCost,
      extras.spellDamage,
      extras.castRecovery,
      extras.castSpeed,
      extras.lowerManaCost,
    ])
      w.u16(Math.trunc(figure) & 0xffff); // negative is sent as the client reads a short
  }
  return w.finish();
}

/**
 * 0x11 in its short form: another mobile's name and health, with health scaled so real numbers are
 * not given away. `renamable` lets the viewer type a new name on its health bar (a pet's master).
 */
export function mobileHealth(m: Mobile, renamable = false): Buffer {
  const w = new PacketWriter(0x11);
  w.u32(m.serial).ascii(m.name, 30);
  w.u16(Math.ceil((m.hits / Math.max(1, m.hitsMax)) * 25))
    .u16(25)
    .u8(renamable ? 1 : 0)
    .u8(0);
  return w.finish();
}

/** 0x72 */
export function warMode(enabled: boolean): Buffer {
  return new PacketWriter(0x72, 5)
    .u8(enabled ? 1 : 0)
    .u8(0)
    .u8(0x32)
    .u8(0)
    .finish();
}

/** 0x55: the client leaves the loading screen when it gets this. */
export function loginComplete(): Buffer {
  return new PacketWriter(0x55, 1).finish();
}

/** 0x5B */
export function currentTime(now: Date): Buffer {
  return new PacketWriter(0x5b, 4)
    .u8(now.getHours())
    .u8(now.getMinutes())
    .u8(now.getSeconds())
    .finish();
}

/** 0x1C: system message in the journal and lower-left of the screen. */
export function systemMessage(text: string, hue = 0x3b2): Buffer {
  const w = new PacketWriter(0x1c);
  w.u32(0xffffffff).u16(0xffff).u8(0).u16(hue).u16(3).ascii('System', 30).asciiNull(text);
  return w.finish();
}

/** 0x77: a mobile moved, turned or changed appearance. `notoriety` is how it looks to whoever this is sent to. */
export function mobileMoving(m: Mobile, notoriety: number): Buffer {
  const w = new PacketWriter(0x77, 17);
  w.u32(m.serial).u16(m.body).u16(m.x).u16(m.y).i8(m.z).u8(m.direction);
  w.u16(m.hue).u8(m.packetFlags).u8(notoriety);
  return w.finish();
}

/** 0x1D: an object left the client's view. */
export function removeObject(serial: number): Buffer {
  return new PacketWriter(0x1d, 5).u32(serial).finish();
}

/** 0x21: refuses a movement request and puts the client back where the server has it. */
export function moveReject(sequence: number, m: Mobile): Buffer {
  return new PacketWriter(0x21, 8)
    .u8(sequence)
    .u16(m.x)
    .u16(m.y)
    .u8(m.direction & 7)
    .i8(m.z)
    .finish();
}

/** 0x22: accepts a movement request. */
export function moveAck(sequence: number, notoriety: number): Buffer {
  // The last byte is the player's own notoriety: every step keeps the client's idea of itself current.
  return new PacketWriter(0x22, 3).u8(sequence).u8(notoriety).finish();
}

/** 0x73 */
export function pingAck(sequence: number): Buffer {
  return new PacketWriter(0x73, 2).u8(sequence).finish();
}

/** 0xD1 */
export function logoutAck(): Buffer {
  return new PacketWriter(0xd1, 2).u8(1).finish();
}

/** 0xC8 */
export function updateRange(range: number): Buffer {
  return new PacketWriter(0xc8, 2).u8(range).finish();
}
