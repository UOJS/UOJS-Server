import type { Creature } from '@uojs/server/scripting';
import { BEARDS, HAIR, LAYER, MEN, WOMEN, between, hue, oneOf } from '../../../people/_people.ts';

/**
 * How Khal Ankur's cultists are dressed and armed (Endless Journey, Publish
 * 101; cultist-ambusher.ts, khal-ankur-warrior.ts): one of their outfits at
 * random, and half the time a weapon for the hand, else a bow or crossbow
 * shot from seven tiles. Each fights with its weapon's two moves, one or the
 * other (`weaponMoves`, game/creatures/_creature-moves.ts). What they are given is kept with
 * them (`dressed`), and an archer's reach given it as it thinks, if it has
 * not been (`reach`).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

type Piece = readonly [graphic: number, layer: number, hue: number];
/** The bows and crossbows they may shoot: a yumi, a crossbow, a repeating and a heavy crossbow. */
export const BOWS: readonly number[] = [0x27a5, 0x0f50, 0x26c3, 0x13fd];
const BOLTS = new Set([0x0f50, 0x26c3, 0x13fd]);
/** Dresses a cultist: an outfit, a weapon (a bow, maybe), and its moves; a person of a random name, where it is not named. */
export function dressCultist(
  self: Creature,
  options: {
    outfits: readonly (readonly Piece[])[];
    weapons: readonly number[];
    /** Whether it is a person of a name of its own, rather than of its kind's name. */
    person?: boolean;
  },
): void {
  if (self.data['dressed'] === true) return keepBow(self);
  self.data['dressed'] = true;
  if (options.person) {
    const female = Math.random() < 0.5;
    self.setBody(female ? 0x191 : 0x190);
    self.rename(oneOf(female ? WOMEN : MEN));
    self.setHue(hue.skin());
    const hair = hue.nondyed();
    self.dress(oneOf(Object.values(HAIR)), LAYER.hair, { hue: hair });
    if (!female && Math.random() < 6 / 7)
      self.dress(oneOf(Object.values(BEARDS)), LAYER.facialHair, { hue: hair });
  }
  for (const [graphic, layer, colour] of oneOf(options.outfits))
    self.dress(graphic, layer, { hue: colour });
  const bow = Math.random() < 0.5;
  const weapon = bow ? oneOf(BOWS) : oneOf(options.weapons);
  const held = self.dress(weapon, LAYER.twoHanded);
  const moves = held.arms?.weapon?.aos?.abilities;
  if (moves) self.data['weaponMoves'] = [...moves];
  if (bow) {
    self.data['archer'] = weapon;
    keepBow(self);
  }
}

/** A cultist with a bow shoots from seven tiles. */
export function keepBow(self: Creature): void {
  const bow = self.data['archer'];
  if (typeof bow !== 'number' || self.data['reach'] === true) return;
  self.setRanged({ range: 7, effect: BOLTS.has(bow) ? 0x1bfe : 0x0f42 });
  self.data['reach'] = true;
}

/** Whether it shoots: a cultist with a bow in hand. */
export const isArcher = (self: Creature): boolean => typeof self.data['archer'] === 'number';

/** A spot within so many tiles of it where it might stand, or nothing after twenty tries. */
export function spotNear(
  self: Creature,
  range: number,
): { map: number; x: number; y: number; z: number } | undefined {
  for (let tries = 0; tries < 20; tries++) {
    const x = self.x + between(-range, range),
      y = self.y + between(-range, range);
    if ((x - self.x) ** 2 + (y - self.y) ** 2 > range * range) continue;
    const z = self.engine.standableZ({ map: self.map, x, y });
    if (z !== undefined) return { map: self.map, x, y, z };
  }
  return undefined;
}
