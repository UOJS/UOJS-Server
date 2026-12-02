import type { Creature, Thing } from '@uojs/server/scripting';
import { growHair, hue, LAYER } from '../../../people/_people.ts';

/**
 * The Black Order, Mondain's Legacy's sects of the Citadel on Malas: the
 * Tiger's Claw (thieves, and their master), the Serpent's Fang (assassins,
 * and their high executioner) and the Dragon's Flame (mages, and their
 * grand mage). Each is a man or a woman of human skin and hair, a man
 * perhaps bearded, always reckoned a murderer, dressed in their sect's
 * colours. Whoever kills one may find their sect's badge on the body (three
 * times in ten); a sect's leader also carries the key that is a third of the
 * Citadel's offering to the Travesty (always), and a badge of their own one
 * time in two (game/features/peerless/index.ts takes the keys).
 *
 * Not a script itself: the sects' files beside it dress their people with it.
 */

/** Graphics of what the sects wear and carry, and the layer each is on. */
const THIGH_BOOTS = 0x1711,
  FANCY_SHIRT = 0x1efd,
  STUDDED_MEMPO = 0x279d,
  JIN_BAORI = 0x27a1,
  STUDDED_GLOVES = 0x13d5,
  LEATHER_NINJA_PANTS = 0x2791,
  LIGHT_PLATE_JINGASA = 0x2781,
  WAKIZASHI = 0x27a4,
  SAI = 0x27af,
  NINJA_TABI = 0x2797,
  HAKAMA = 0x279a,
  KASA = 0x2798;
const SECT_BLACK = 0x51d;

/** A person of the sects: skin, hair, and for a man a beard half the time. */
function person(self: Creature): void {
  self.setHue(hue.skin());
  growHair(self, { beard: 0.5 });
}

/** The Tiger's Claw and the Serpent's Fang dress alike, each in its own colour of baori and gloves: thieves with a wakizashi, assassins with a sai. */
export function dressFighter(self: Creature, colour: number, weapon: 'wakizashi' | 'sai'): void {
  person(self);
  self.dress(THIGH_BOOTS, LAYER.shoes, { hue: SECT_BLACK });
  if (weapon === 'wakizashi') self.dress(WAKIZASHI, LAYER.oneHanded);
  self.dress(FANCY_SHIRT, LAYER.shirt, { hue: SECT_BLACK });
  self.dress(STUDDED_MEMPO, LAYER.neck);
  self.dress(JIN_BAORI, LAYER.middleTorso, { hue: colour });
  self.dress(STUDDED_GLOVES, LAYER.gloves, { hue: colour });
  self.dress(LEATHER_NINJA_PANTS, LAYER.pants, { hue: SECT_BLACK });
  // A jingasa on the head; the mempo is worn at the neck.
  self.dress(LIGHT_PLATE_JINGASA, LAYER.helm, { hue: SECT_BLACK });
  if (weapon === 'sai') self.dress(SAI, LAYER.twoHanded, { hue: SECT_BLACK });
}

/** The Dragon's Flame wear ninja tabi, a fancy shirt, a hakama and a kasa, all in black. */
export function dressMage(self: Creature): void {
  person(self);
  self.dress(NINJA_TABI, LAYER.shoes);
  self.dress(FANCY_SHIRT, LAYER.shirt, { hue: SECT_BLACK });
  self.dress(HAKAMA, LAYER.outerLegs, { hue: SECT_BLACK });
  self.dress(KASA, LAYER.helm, { hue: SECT_BLACK });
}

/** What a sect's follower may leave: its badge, three times in ten. */
export function followerDrops(corpse: Thing | undefined, badge: string): void {
  if (corpse && Math.random() < 0.3) corpse.add(badge);
}

/** What a sect's leader leaves: what its followers may, its sect's key, and a badge of its own one time in two. */
export function leaderDrops(corpse: Thing | undefined, badge: string, key: string): void {
  followerDrops(corpse, badge);
  if (!corpse) return;
  corpse.add(key);
  if (Math.random() < 0.5) corpse.add(badge);
}
