import type { Creature, ResistKind } from '@uojs/server/scripting';

/**
 * The crimson and platinum drakes of Publish 97 (27 April 2017): "Platinum
 * and Crimson Drakes ... their colors match the damage type they deal". Each
 * is made of one element at random: physical, in its kind's own colours and
 * body, or fire, cold, poison or energy, in that element's hue and the other
 * body. Its element is kept with it (`element` in its data, and a pet's with
 * its training: game/creatures/pet-training.ts) and given again as it is made again.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export const ELEMENTS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];
const HUES: Readonly<Record<ResistKind, number>> = {
  physical: 0,
  fire: 33929,
  cold: 34134,
  poison: 34136,
  energy: 34141,
};
/** The two bodies of each kind: the physical one's, and the others'. */
const BODIES: Readonly<Record<string, readonly [number, number]>> = {
  crimsondrake: [0x58b, 0x58c],
  platinumdrake: [0x589, 0x58a],
};

/** Makes a drake of an element (or its own, kept, or one at random): its body, hue and harm. */
export function makeElement(self: Creature, element?: ResistKind): void {
  const kept = self.data['element'];
  const which =
    element ??
    (typeof kept === 'string' && (ELEMENTS as readonly string[]).includes(kept)
      ? (kept as ResistKind)
      : ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)]!);
  self.data['element'] = which;
  const bodies = BODIES[self.kind.toLowerCase().replace(/[^a-z]/g, '')];
  if (bodies) self.setBody(which === 'physical' ? bodies[0] : bodies[1]);
  self.setHue(HUES[which]);
  self.setDamageTypes({ [which]: 100 });
}
