import type { Creature } from '@uojs/server/scripting';

/**
 * The skelementals of the Treasures of Khaldun (Endless Journey, Publish
 * 101), knights and mages, each of one element: "Type 1 deals 100% energy
 * damage and is weak to poison. Type 2 deals 100% poison damage and is weak
 * to energy" of the knights; fire weak to cold and cold weak to fire of the
 * mages (the event's page). Each resists every element wholly but its
 * weakness, of which it has but five, and is coloured by its element. Its
 * element is kept with it (`element` in its data) and given again as it is
 * put back after a restart (what it resists the less is not saved with it),
 * or as it thinks if it has not been (`element given`).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export type Element = 'fire' | 'cold' | 'poison' | 'energy';
const HUES: Readonly<Record<Element, number>> = {
  fire: 2634,
  cold: 2581,
  poison: 2688,
  energy: 2717,
};
const WEAKNESS: Readonly<Record<Element, Element>> = {
  fire: 'cold',
  cold: 'fire',
  poison: 'energy',
  energy: 'poison',
};
/** Makes a skelemental of its element (its own, kept, or one of the two at random): its colour, its harm and its weakness. */
export function makeElement(self: Creature, choices: readonly [Element, Element]): void {
  const kept = self.data['element'];
  const which: Element =
    typeof kept === 'string' && (choices as readonly string[]).includes(kept)
      ? (kept as Element)
      : choices[Math.floor(Math.random() * 2)]!;
  self.data['element'] = which;
  self.setHue(HUES[which]);
  self.setDamageTypes({ [which]: 100 });
  // Its kind resists every element wholly: its weakness it has but five of.
  self.setResistMod('weakness', { [WEAKNESS[which]]: -95 });
  self.data['element given'] = true;
}

/** Made of its element as it thinks, where it has not been. */
export function keepElement(self: Creature, choices: readonly [Element, Element]): void {
  if (self.data['element given'] !== true) makeElement(self, choices);
}
