import { isSpellbook, system, type Being, type Thing } from '@uojs/server/scripting';
import { canStun, endStun, stun } from './_stun.ts';
import type { WrestlingMoves } from './_wrestling.ts';

/**
 * A wrestler's two moves before Age of Shadows: stun punch and disarm.
 *
 * They came with Publish 5 (27 April 2000, "the Renaissance Publish"), and
 * from Age of Shadows on a wrestler has the weapon moves of bare hands in
 * their place (weapon-abilities.ts). The client asks for them by its StunPunch
 * and Disarm macros. As that publish has it:
 *
 * - Stun punch asks 80 Wrestling and 80 Anatomy; disarm 80 Wrestling and 80
 *   Arms Lore. Both ask free hands. A spellbook is no hindrance: since
 *   Publish 13 one may be held while wrestling.
 * - Asking makes the wrestler ready; asking again, or taking up a weapon or a
 *   shield, ends it. They are ready for one of the two at a time.
 * - While ready, every swing costs fifteen stamina, hit or miss, and one that
 *   lands may bring the move off: the two skills together over four hundred,
 *   so two chances in five at 80 and one in two at 100.
 * - Once it comes off they are ready no longer, and for ten seconds no other
 *   can be tried.
 * - Stunned, the victim is held fast four seconds, whatever harm they take
 *   (_stun.ts). One stunned cannot be stunned again until it passes.
 * - Disarmed, the victim's weapon or spellbook goes to their pack. Only
 *   people can be disarmed, and nothing keeps them from taking it up again.
 *
 * A swing at someone the move cannot be done to costs nothing.
 */
const NEEDS = 80;
const STAMINA = 15;
const REST_SECONDS = 10;

type Move = 'stun' | 'disarm';

/** Each move's second skill, and the client's words for it. */
const MOVES = {
  stun: {
    skill: 'Anatomy',
    ready: 1019011, // You get yourself ready to stun your opponent.
    leftOff: 1019012, // You decide to not try to stun anyone.
    handsFull: 1004031, // You must have your hands free to attempt to stun your opponent.
    unlearnt: 1004032, // You aren't skilled enough to attempt to stun your opponent yet.
    unskilled: 1004008, // You are not skilled enough to stun your opponent.
    tired: 1004009, // You are too fatigued to attempt anything.
    failed: 1004010, // You failed in your attempt to stun.
    failedOn: 1004011, // Your opponent tried to stun you and failed.
    done: 1004013, // You successfully stun your opponent!
    doneTo: 1004014, // You have been stunned!
  },
  disarm: {
    skill: 'Arms Lore',
    ready: 1019013, // You get yourself ready to disarm your opponent.
    leftOff: 1019014, // You decide to not try to disarm anyone.
    handsFull: 1004029, // You must have your hands free to attempt to disarm your opponent.
    unlearnt: 1004030, // You aren't skilled enough to attempt to disarm your opponent yet.
    unskilled: 1004002, // You are not skilled enough to disarm your opponent.
    tired: 1004003, // You are too fatigued to attempt anything.
    failed: 1004004, // You failed in your attempt to disarm.
    failedOn: 1004005, // Your opponent tried to disarm you but failed.
    done: 1004006, // You successfully disarm your opponent!
    doneTo: 1004007, // You have been disarmed!
  },
} as const;
const CANNOT_DISARM = 1004001; // You cannot disarm your opponent.
const ALREADY_STUNNED = 1004012; // Your opponent is already stunned.

export default system(
  'wrestling-moves',
  ({ engine, provide, use, onDeath, onLogout }) => {
    /** Who is ready for which move, by serial. */
    const readied = new Map<number, Move>();
    /** Until when, by the game's clock, someone may try no other move after one that came off. */
    const resting = new Map<number, number>();

    const freeHands = (who: Being): boolean =>
      who.inHands.every((thing) => isSpellbook(thing.graphic));
    const skilled = (who: Being, move: Move): boolean =>
      who.skill('Wrestling') >= NEEDS && who.skill(MOVES[move].skill) >= NEEDS;

    function request(who: Being, move: Move): void {
      if (who.dead) return;
      const words = MOVES[move];
      const refused = !freeHands(who)
        ? words.handsFull
        : !skilled(who, move)
          ? words.unlearnt
          : undefined;
      if (refused !== undefined) {
        if (readied.get(who.serial) === move) readied.delete(who.serial);
        return who.tellCliloc(refused);
      }
      // Making ready, or leaving off, ends a trance.
      who.disrupt();
      if (readied.get(who.serial) === move) {
        readied.delete(who.serial);
        return who.tellCliloc(words.leftOff);
      }
      readied.set(who.serial, move);
      who.tellCliloc(words.ready);
    }

    /** What a disarm would take from someone: a weapon, or a spellbook. Never a shield. */
    function toDisarm(target: Being): Thing | undefined {
      if ((!target.isPlayer && target.bodyType !== 'human') || !target.pack) return undefined;
      const held =
        target.inHands.find((thing) => thing.arms?.weapon !== undefined) ??
        target.inHands.find((thing) => isSpellbook(thing.graphic));
      return held?.movable ? held : undefined;
    }

    function swung(attacker: Being, target: Being, hit: boolean): void {
      const move = readied.get(attacker.serial);
      if (!move || target.dead || attacker.dead) return;
      if ((resting.get(attacker.serial) ?? 0) > engine.now()) return;
      const words = MOVES[move];
      if (!skilled(attacker, move)) {
        readied.delete(attacker.serial);
        return attacker.tellCliloc(words.unskilled);
      }
      const held = move === 'disarm' ? toDisarm(target) : undefined;
      if (move === 'disarm' && !held) return attacker.tellCliloc(CANNOT_DISARM);
      // One held fast already gains nothing by it, nor does the wrestler lose by it.
      if (move === 'stun' && !canStun(target)) return attacker.tellCliloc(ALREADY_STUNNED);
      if (attacker.stam < STAMINA) return attacker.tellCliloc(words.tired);
      attacker.setStam(attacker.stam - STAMINA);
      use<{ recover(who: Being): void }>('combat')?.recover(attacker);

      const chance = (attacker.skill('Wrestling') + attacker.skill(words.skill)) / 400;
      if (!hit || Math.random() >= chance) {
        attacker.tellCliloc(words.failed);
        return target.tellCliloc(words.failedOn);
      }
      readied.delete(attacker.serial);
      resting.set(attacker.serial, engine.now() + REST_SECONDS);
      attacker.tellCliloc(words.done);
      target.tellCliloc(words.doneTo);
      if (held) target.stow(held);
      else stun(target);
    }

    onDeath((victim) => {
      readied.delete(victim.serial);
      endStun(victim);
    });
    // The wait after a move is kept, so that leaving and coming back does not shorten it.
    onLogout(({ serial }) => {
      readied.delete(serial);
      for (const [one, until] of resting) if (until <= engine.now()) resting.delete(one);
    });

    provide('wrestling-moves', {
      request,
      ready: (who) => readied.get(who.serial),
      swung,
      handsChanged(who) {
        const move = readied.get(who.serial);
        if (!move || freeHands(who)) return;
        readied.delete(who.serial);
        who.tellCliloc(MOVES[move].leftOff);
      },
    } satisfies WrestlingMoves);
  },
  {
    about:
      "A wrestler's stun punch and disarm, from Renaissance until Age of Shadows: made ready by the client's macros, tried with each blow of bare hands that lands, for fifteen stamina a swing.",
    since: 'uor',
    until: 'aos',
  },
);
