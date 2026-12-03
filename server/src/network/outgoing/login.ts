import type { StartCity } from '../../world/definitions.ts';
import { ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';
import { PacketWriter } from '@uojs/protocol';

function ipv4Bytes(address: string): [number, number, number, number] {
  const parts = address.split('.').map(Number);
  const [a, b, c, d] = parts;
  if (
    parts.length !== 4 ||
    a === undefined ||
    b === undefined ||
    c === undefined ||
    d === undefined
  ) {
    throw new Error(`not an IPv4 address: ${address}`);
  }
  return [a, b, c, d];
}

/** What the client's popup (0x53) says, by its number. */
export const Popup = {
  charNoExist: 1,
  charExists: 2,
  /** "Another character from this account is currently online in this world. You must either log in as that character or wait for it to time out." */
  charInWorld: 5,
  loginSyncError: 6,
  idleWarning: 7,
} as const;

/** 0x53: one of the client's own popup messages. */
export function popupMessage(message: number): Buffer {
  return new PacketWriter(0x53, 2).u8(message).finish();
}

/** 0x82: login refused. */
export function loginRejected(reason: number): Buffer {
  return new PacketWriter(0x82, 2).u8(reason).finish();
}

/** 0xA8: shard list shown after account login. */
export function serverList(servers: readonly { name: string; address: string }[]): Buffer {
  const w = new PacketWriter(0xa8);
  w.u8(0x5d).u16(servers.length);
  servers.forEach((server, index) => {
    const [a, b, c, d] = ipv4Bytes(server.address);
    w.u16(index).ascii(server.name, 32);
    w.u8(0); // percent full
    w.i8(0); // time zone
    w.u8(d).u8(c).u8(b).u8(a); // the client expects this address byte-reversed
  });
  return w.finish();
}

/** 0x8C: tells the client to reconnect to the game server with this key. */
export function connectToGameServer(address: string, port: number, authKey: number): Buffer {
  const [a, b, c, d] = ipv4Bytes(address);
  return new PacketWriter(0x8c, 11).u8(a).u8(b).u8(c).u8(d).u16(port).u32(authKey).finish();
}

/** 0xB9: expansion features the client should enable. */
export function supportedFeatures(flags: number, version: ClientVersion | undefined): Buffer {
  if (supports(version, ProtocolChange.extendedFeatures)) {
    return new PacketWriter(0xb9, 5).u32(flags).finish();
  }
  return new PacketWriter(0xb9, 3).u16(flags).finish();
}

/** Character names by slot; null is an empty slot. */
export type CharacterSlots = readonly (string | null)[];

function writeCharacterSlots(w: PacketWriter, characters: CharacterSlots): void {
  w.u8(characters.length);
  for (const name of characters) {
    if (name !== null) w.ascii(name, 30).fill(30);
    else w.fill(60);
  }
}

/** 0xA9: character slots and starting cities. */
export function characterList(
  characters: CharacterSlots,
  cities: readonly StartCity[],
  flags: number,
  version: ClientVersion | undefined,
): Buffer {
  const newFormat = supports(version, ProtocolChange.newCharacterList);
  const w = new PacketWriter(0xa9);
  writeCharacterSlots(w, characters);
  w.u8(cities.length);
  cities.forEach((city, index) => {
    w.u8(index);
    if (newFormat) {
      w.ascii(city.city, 32).ascii(city.building, 32);
      w.i32(city.x).i32(city.y).i32(city.z).i32(city.map).i32(city.description).i32(0);
    } else {
      w.ascii(city.city, 31).ascii(city.building, 31);
    }
  });
  w.u32(flags);
  if (newFormat) w.i16(-1);
  return w.finish();
}

/** 0x86: character slots resent after a deletion. */
export function characterListUpdate(characters: CharacterSlots): Buffer {
  const w = new PacketWriter(0x86);
  writeCharacterSlots(w, characters);
  return w.finish();
}

/** Why a character was not deleted, as 0x85 says it: the client has words for each. */
export const DeleteRefusal = {
  /** "That character does not exist." */
  noSuchCharacter: 1,
  /** "That character is being played right now." */
  beingPlayed: 2,
  /** "That character is not old enough to delete. The character must be 7 days old before it can be deleted." */
  tooYoung: 3,
} as const;

/** 0x85: a character was not deleted, and why. */
export function deleteRefused(reason: number): Buffer {
  return new PacketWriter(0x85, 2).u8(reason).finish();
}
