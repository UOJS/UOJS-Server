import type { Thing } from '@uojs/server/scripting';
import { propertiesOf } from '../items/_properties.ts';
import { oldDurabilityBonus } from '../items/_old-magic.ts';

/** What a weapon or a piece of armour starts with: so much out of as much. */
const NEW_CONDITION: readonly [min: number, max: number] = [31, 80];

/** The most a Durability Bonus makes it. */
const MOST_CONDITION = 255;

/** The state of a weapon or a piece of armour, where it has one yet: what is left of its condition, and the most it can have. */
export function conditionOf(thing: Thing): { hits: number; most: number } | undefined {
  const [hits, most] = [thing.data['hits'], thing.data['maxHits']];
  return typeof hits === 'number' && typeof most === 'number' ? { hits, most } : undefined;
}

/** The Durability Bonus a thing has, in hundredths. */
export const lastingOf = (thing: Thing): number =>
  Math.max(0, propertiesOf(thing)['durabilityBonus'] ?? 0);

/**
 * Magic given to a thing already made, or taken from it: where its condition is told already (its
 * tooltip tells it as soon as anyone sees it), it lasts as much longer, or less, as its Durability
 * Bonus has changed since `before`. An exceptional piece lasts a fifth longer besides. No bonus takes it past 255.
 */
export function relast(thing: Thing, before: number): void {
  const told = conditionOf(thing);
  const own = thing.data['quality'] === 'exceptional' ? 120 : 100;
  const now = lastingOf(thing);
  if (!told || now === before) return;
  // Rounded up as a bonus goes, so that a thing given one and then rid of it is as it was.
  const round = now < before ? Math.ceil : Math.trunc;
  const longer = (hits: number): number => round((hits * (own + now)) / (own + before));
  const most =
    now > before
      ? Math.max(told.most, Math.min(MOST_CONDITION, longer(told.most)))
      : longer(told.most);
  thing.set('hits', Math.min(most, longer(told.hits)));
  thing.set('maxHits', most);
}

/**
 * A weapon's or armour's condition, rolled and kept the first time it is asked for if it has none
 * yet: a new one is 31 to 80 out of as much, more for Durability Bonus (or a durable thing before
 * Age of Shadows). It is so from the moment it is made, and its tooltip says so before any fight.
 */
export function settledCondition(thing: Thing): { hits: number; most: number } {
  const known = conditionOf(thing);
  if (known) return known;
  const bonus = lastingOf(thing) + oldDurabilityBonus(thing);
  const [least, best] = NEW_CONDITION;
  const rolled = least + Math.floor(Math.random() * (best - least + 1));
  const most = Math.trunc((rolled * (100 + bonus)) / 100);
  thing.set('hits', most);
  thing.set('maxHits', most);
  return { hits: most, most };
}
