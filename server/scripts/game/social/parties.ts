import { system, type Being } from '@uojs/server/scripting';
import type { Factions } from '../features/factions/index.ts';
import { heldQuiet } from '../law/_squelch.ts';

/**
 * Parties, in every era.
 *
 * The client's party menu and its "/" chat speak packet 0xBF's party family.
 * A player asks someone to join (who must be another player, in no party):
 * the leader's party is made then if there is none, and the one asked has
 * thirty seconds to type /accept or /decline. Ten at most, counting those
 * asked. Only the leader adds; members leave, or the leader removes them;
 * the leader leaving, or the last but one, ends the party. Logging out
 * leaves it.
 *
 * Players of opposing factions are not in one party: neither asked
 * ("You cannot have players from opposing factions in the same party!"),
 * nor let in by an answer to an older invitation.
 *
 * Members see each other's health, mana and stamina on their bars: a new
 * member's are sent to the others as they join, a member's mana and
 * stamina to those near as they change (each a share of 25, as the client
 * shows another's bar), and asking for a member's status sends them all.
 *
 * Members talk to the party, or to one of them, wherever they are. A member may let the party loot their corpse
 * without it being a crime: before Mondain's Legacy each lets it from the
 * moment they join, until they say otherwise; from it on, only once they say so. The fame and karma of a creature a member kills
 * is shared among the party, a part each. A member who dies tells the party
 * who killed them.
 *
 * Who is in which party is not saved: parties end with the server, as
 * players' do when they log out. Offered as "parties".
 */

const CAPACITY = 10;
/** How far apart two may be for one to be told of the other's bar: the client's own view. */
const UPDATE_RANGE = 18;
/** What a bar is drawn out of for another: each of hits, mana and stamina as a share of 25. */
const SHARES = 25;
const DECLINE_SECONDS = 30;

interface Party {
  leader: number;
  members: number[];
  /** Asked, and not yet answered. */
  candidates: number[];
  /** Members who let the party loot their corpses. */
  canLoot: Set<number>;
}

export interface Parties {
  /** Everyone in someone's party who is in the game, themselves included; just them if they are in none. */
  membersOf(who: Being): Being[];
  /** Whether two are in one party: someone, and another by serial. */
  together(who: Being, other: number): boolean;
  /** Whether someone has let their party loot their corpse, and a looter is in it. */
  mayLoot(looter: Being, owner: number): boolean;
  /** Who leads someone's party, by serial; nothing if they are in none. */
  leaderOf?(who: Being): number | undefined;
}

/** 0xBF 6, one of the party family, as a packet. */
function partyPacket(sub: number, body: number[]): Uint8Array {
  const length = 6 + body.length;
  return Uint8Array.from([0xbf, length >> 8, length & 0xff, 0x00, 0x06, sub, ...body]);
}
const u32 = (n: number): number[] => [
  (n >>> 24) & 0xff,
  (n >>> 16) & 0xff,
  (n >>> 8) & 0xff,
  n & 0xff,
];
/** Big-endian two-byte text, ended by a zero. */
const unicode = (text: string): number[] =>
  [...text].flatMap((c) => [(c.charCodeAt(0) >> 8) & 0xff, c.charCodeAt(0) & 0xff]).concat([0, 0]);
const u16 = (n: number): number[] => [(n >> 8) & 0xff, n & 0xff];
/** A value and its most as another's bar takes them: the most as 25, the value its share. */
const share = (value: number, most: number): number[] =>
  most > 0
    ? [...u16(SHARES), ...u16(Math.trunc((value * SHARES) / most))]
    : [...u16(0), ...u16(value)];
/** 0x2D, someone's hits, mana and stamina, for another's bar. */
const attributesPacket = (who: Being): Uint8Array =>
  Uint8Array.from([
    0x2d,
    ...u32(who.serial),
    ...share(who.hits, who.hitsMax),
    ...share(who.mana, who.manaMax),
    ...share(who.stam, who.stamMax),
  ]);
/** 0xA2 (mana) or 0xA3 (stamina), one of them for another's bar. */
const onePacket = (id: 0xa2 | 0xa3, who: Being, value: number, most: number): Uint8Array =>
  Uint8Array.from([id, ...u32(who.serial), ...share(value, most)]);
const readUnicode = (bytes: Uint8Array, at: number): string => {
  let text = '';
  for (let i = at; i + 1 < bytes.length; i += 2) {
    const code = (bytes[i]! << 8) | bytes[i + 1]!;
    if (code === 0) break;
    text += String.fromCharCode(code);
  }
  return text.slice(0, 256);
};

export default system(
  'parties',
  ({ engine, shard, provide, use, every, onPacket, onLogout, onDeath, after }) => {
    /** Whether a member lets the party loot their corpse from the moment they join: before Mondain's Legacy. */
    const lootsAtFirst = (): boolean => !engine.era.atLeast('ml');
    /** Each party, by each member's and candidate's serial. */
    const byMember = new Map<number, Party>();
    /** Who asked whom: the one asked, and the leader. */
    const invitedBy = new Map<number, number>();
    const declines = new Map<number, () => void>();

    const partyOf = (who: Being | number): Party | undefined => {
      const serial = typeof who === 'number' ? who : who.serial;
      const party = byMember.get(serial);
      return party?.members.includes(serial) ? party : undefined;
    };
    const online = (party: Party): Being[] =>
      party.members.flatMap((serial) => shard.being(serial) ?? []);
    const sendAll = (party: Party, packet: Uint8Array): void =>
      online(party).forEach((member) => member.send(packet));
    const tellAll = (party: Party, cliloc: number, args?: string): void =>
      online(party).forEach((member) =>
        member.tellCliloc(cliloc, undefined, args ? { args } : undefined),
      );
    const memberList = (party: Party): Uint8Array =>
      partyPacket(0x01, [party.members.length, ...party.members.flatMap(u32)]);
    const emptyList = (who: number): Uint8Array => partyPacket(0x02, [0, ...u32(who)]);
    /** Whether two players are of opposing factions. */
    const opposed = (a: Being, b: Being): boolean => {
      const factions = use<Factions>('factions');
      const [mine, theirs] = [factions?.factionOf(a), factions?.factionOf(b)];
      return mine !== undefined && theirs !== undefined && mine !== theirs;
    };
    /** Whether one member is near enough another to be told of their bar. */
    const near = (a: Being, b: Being): boolean =>
      a.map === b.map && a.distanceTo(b) <= UPDATE_RANGE && a.canSee(b);

    function invite(leader: Being, target: Being): void {
      let party = partyOf(leader);
      if (target.is(leader)) return leader.tellCliloc(1005439); // You cannot add yourself to a party.
      if (party && party.leader !== leader.serial) return leader.tellCliloc(1005453); // You may only add members to the party if you are the leader.
      if (invitedBy.has(target.serial)) return;
      if (party && party.members.length + party.candidates.length >= CAPACITY)
        return leader.tellCliloc(1008095); // You may only have 10 in your party (this includes candidates).
      if (!target.isPlayer)
        return leader.tellCliloc(target.body >= 400 && target.body <= 401 ? 1005443 : 1005444); // Nobody / The creature ignores your offer.
      if (opposed(leader, target)) {
        leader.tellCliloc(1008088); // You cannot have players from opposing factions in the same party!
        target.tellCliloc(1008093); // The party cannot have members from opposing factions.
        return;
      }
      // From High Seas' Publish 74, a duellist in an arena is not to be asked in by anyone outside the duel (game/features/arenas/index.ts).
      if (
        engine
          .service<{ barsInvite(leader: Being, target: Being): boolean }>('arenas')
          ?.barsInvite(leader, target)
      )
        return leader.tellCliloc(1152064); // You cannot invite other players in an arena to your party!
      const theirs = partyOf(target);
      if (theirs && theirs === party) return leader.tellCliloc(1005440); // This person is already in your party!
      if (theirs) return leader.tellCliloc(1005441); // This person is already in a party!
      if (!party) {
        // One asked into another's party who starts their own has declined the other.
        if (invitedBy.has(leader.serial)) decline(leader);
        party = {
          leader: leader.serial,
          members: [leader.serial],
          candidates: [],
          canLoot: new Set(lootsAtFirst() ? [leader.serial] : []),
        };
        byMember.set(leader.serial, party);
      }
      party.candidates.push(target.serial);
      byMember.set(target.serial, party);
      invitedBy.set(target.serial, leader.serial);
      target.tell(
        `${leader.name}: You are invited to join the party. Type /accept to join or /decline to decline the offer.`,
      );
      leader.tellCliloc(1008090); // You have invited them to join the party.
      target.send(partyPacket(0x07, u32(leader.serial)));
      const asked = target.serial;
      declines.set(
        asked,
        after(DECLINE_SECONDS, () => {
          const still = shard.being(asked);
          if (invitedBy.has(asked) && still) decline(still);
          else forget(asked);
        }),
      );
    }

    function forget(candidate: number): void {
      invitedBy.delete(candidate);
      declines.get(candidate)?.();
      declines.delete(candidate);
      const party = byMember.get(candidate);
      if (party && !party.members.includes(candidate)) {
        party.candidates = party.candidates.filter((serial) => serial !== candidate);
        byMember.delete(candidate);
      }
    }

    function accept(who: Being): void {
      const leader = invitedBy.get(who.serial);
      const party = byMember.get(who.serial);
      if (leader === undefined || !party || !party.candidates.includes(who.serial))
        return who.tellCliloc(3000222); // No one has invited you to be in a party.
      // One who has joined an opposing faction since they were asked is not let in.
      const asker = shard.being(party.leader);
      if (asker && opposed(asker, who)) return;
      forget(who.serial);
      for (const member of online(party)) member.tell(`${who.name}: joins the party.`);
      who.tellCliloc(1005445); // You have been added to the party.
      party.members.push(who.serial);
      if (lootsAtFirst()) party.canLoot.add(who.serial);
      byMember.set(who.serial, party);
      sendAll(party, memberList(party));
      // The others see the newcomer's bar whole.
      const bar = attributesPacket(who);
      for (const member of online(party)) if (!member.is(who)) member.send(bar);
      for (const member of online(party))
        if (!seen.has(member.serial))
          seen.set(member.serial, { mana: member.mana, stam: member.stam });
    }

    /** Each member's mana and stamina as last told to the others, to tell them again as they change. */
    const seen = new Map<number, { mana: number; stam: number }>();
    every(1, () => {
      for (const [serial, was] of seen) {
        const who = shard.being(serial);
        const party = who ? partyOf(who) : undefined;
        if (!who || !party) {
          seen.delete(serial);
          continue;
        }
        if (who.mana === was.mana && who.stam === was.stam) continue;
        const others = online(party).filter((one) => !one.is(who) && near(one, who));
        if (who.mana !== was.mana) {
          const packet = onePacket(0xa2, who, who.mana, who.manaMax);
          for (const one of others) one.send(packet);
        }
        if (who.stam !== was.stam) {
          const packet = onePacket(0xa3, who, who.stam, who.stamMax);
          for (const one of others) one.send(packet);
        }
        seen.set(serial, { mana: who.mana, stam: who.stam });
      }
    });

    // A member asking for another's status (0x34, type 4) is sent their bar whole; the server answers the rest.
    onPacket(0x34, (player, packet) => {
      if (packet.length < 10 || packet[5] !== 4) return false;
      const serial =
        ((packet[6]! << 24) | (packet[7]! << 16) | (packet[8]! << 8) | packet[9]!) >>> 0;
      const party = partyOf(player);
      const beheld = party?.members.includes(serial) ? shard.being(serial) : undefined;
      if (
        beheld &&
        !beheld.is(player) &&
        beheld.map === player.map &&
        player.distanceTo(beheld) <= UPDATE_RANGE
      )
        after(0, () => player.send(attributesPacket(beheld)));
      return false;
    });

    function decline(who: Being): void {
      const leaderSerial = invitedBy.get(who.serial);
      const party = byMember.get(who.serial);
      if (leaderSerial === undefined || !party) return who.tellCliloc(3000222); // No one has invited you to be in a party.
      forget(who.serial);
      shard.being(leaderSerial)?.tellCliloc(1008091, undefined, { args: who.name }); // ~1_val~ has declined your invitation to join the party.
      who.tellCliloc(1008092); // You notify them that you do not wish to join the party.
      who.send(emptyList(who.serial));
      // A party that never had more than its leader is no party.
      if (party.candidates.length === 0 && party.members.length <= 1) disband(party, false);
    }

    function remove(party: Party, serial: number): void {
      if (serial === party.leader) return disband(party, true);
      if (!party.members.includes(serial)) return;
      party.members = party.members.filter((one) => one !== serial);
      party.canLoot.delete(serial);
      byMember.delete(serial);
      const gone = shard.being(serial);
      gone?.send(emptyList(serial));
      gone?.tellCliloc(1005451); // You have been removed from the party.
      sendAll(
        party,
        partyPacket(0x02, [party.members.length, ...u32(serial), ...party.members.flatMap(u32)]),
      );
      tellAll(party, 1005452); // A player has been removed from your party.
      if (party.members.length === 1) {
        tellAll(party, 1005450); // The last person has left the party...
        disband(party, true);
      }
    }

    function disband(party: Party, told: boolean): void {
      if (told) tellAll(party, 1005449); // Your party has disbanded.
      for (const member of online(party)) member.send(emptyList(member.serial));
      for (const serial of [...party.members, ...party.candidates]) {
        if (byMember.get(serial) === party) byMember.delete(serial);
        if (party.candidates.includes(serial)) forget(serial);
      }
      party.members = [];
    }

    function publicMessage(from: Being, text: string): void {
      const party = partyOf(from);
      if (!party) return from.tellCliloc(3000211); // You are not in a party.
      // A squelched player's words reach nobody, their party neither (law/_squelch.ts).
      if (heldQuiet(from)) return;
      sendAll(party, partyPacket(0x04, [...u32(from.serial), ...unicode(text)]));
    }

    function privateMessage(from: Being, to: number, text: string): void {
      const party = partyOf(from);
      if (!party) return from.tellCliloc(3000211); // You are not in a party.
      if (heldQuiet(from)) return;
      const target = party.members.includes(to) ? shard.being(to) : undefined;
      target?.send(partyPacket(0x03, [...u32(from.serial), ...unicode(text)]));
    }

    onPacket(0xbf, (player, packet) => {
      if (packet.length < 6 || ((packet[3]! << 8) | packet[4]!) !== 0x06) return false;
      const at = (i: number): number =>
        ((packet[i]! << 24) | (packet[i + 1]! << 16) | (packet[i + 2]! << 8) | packet[i + 3]!) >>>
        0;
      const party = partyOf(player);
      switch (packet[5]) {
        case 0x01: // add
          if (party && party.leader !== player.serial) player.tellCliloc(1005453);
          else if (party && party.members.length + party.candidates.length >= CAPACITY)
            player.tellCliloc(1008095);
          else {
            player.tellCliloc(1005454); // Who would you like to add to your party?
            player.pickThen(
              (picked) =>
                picked?.being ? invite(player, picked.being) : player.tellCliloc(1005442),
              undefined,
              { ground: false },
            ); // You may only add living things to your party!
          }
          break;
        case 0x02: {
          // remove: a member (the leader may remove anyone, a member only themselves), or ask whom
          if (!party) {
            player.tellCliloc(3000211);
            break;
          }
          const whom = packet.length >= 10 ? at(6) : 0;
          const removeIt = (serial: number): void => {
            if (serial === player.serial || party.leader === player.serial) remove(party, serial);
          };
          if (whom !== 0) removeIt(whom);
          else if (party.leader === player.serial) {
            player.tellCliloc(1005455); // Who would you like to remove from your party?
            player.pickThen((picked) => picked?.being && removeIt(picked.being.serial), undefined, {
              ground: false,
            });
          } else removeIt(player.serial);
          break;
        }
        case 0x03: // private message
          if (packet.length >= 10) privateMessage(player, at(6), readUnicode(packet, 10));
          break;
        case 0x04: // public message
          publicMessage(player, readUnicode(packet, 6));
          break;
        case 0x06: // may the party loot my corpse
          if (!party) player.tellCliloc(3000211);
          else if (packet[6] !== 0) {
            party.canLoot.add(player.serial);
            player.tellCliloc(1005447); // You have chosen to allow your party to loot your corpse.
          } else {
            party.canLoot.delete(player.serial);
            player.tellCliloc(1005448); // You have chosen to prevent your party from looting your corpse.
          }
          break;
        case 0x08:
          accept(player);
          break;
        case 0x09:
          decline(player);
          break;
      }
      return true;
    });

    onLogout((who) => {
      if (invitedBy.has(who.serial)) forget(who.serial);
      const party = partyOf(who.serial);
      if (party) remove(party, who.serial);
    });

    onDeath((victim, killer) => {
      const party = victim.isPlayer ? partyOf(victim) : undefined;
      if (!party) return;
      const said = !killer
        ? 'I was killed !!'
        : killer.is(victim)
          ? 'I killed myself !!'
          : `I was killed by ${killer.name} !!`;
      sendAll(party, partyPacket(0x04, [...u32(victim.serial), ...unicode(said)]));
    });

    provide('parties', {
      membersOf: (who: Being) => {
        const party = partyOf(who);
        return party ? online(party) : [who];
      },
      together: (who: Being, other: number) => {
        const party = partyOf(who);
        return party !== undefined && party.members.includes(other);
      },
      leaderOf: (who: Being) => partyOf(who)?.leader,
      mayLoot: (looter: Being, owner: number) => {
        const party = partyOf(owner);
        return (
          party !== undefined && party.members.includes(looter.serial) && party.canLoot.has(owner)
        );
      },
    } satisfies Parties);
  },
  'Parties: invited, joined and left from the client, with party chat, shared health bars, loot and fame.',
);
