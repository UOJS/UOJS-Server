/**
 * Words every game says the same way: counts with their nouns, a capital first letter, and
 * minutes and seconds.
 * (Places in words, "first", "second", are the seasons' `ordinal`; tiles apart are `_area.ts`'s.)
 */

/**
 * "1 wave", "3 waves", "2 lives": the plural an "s" on the one if not said. With `grouped`, the
 * thousands set apart: "1,200 sieges".
 */
export const plural = (
  n: number,
  one: string,
  many = `${one}s`,
  options: { grouped?: boolean } = {},
): string => `${options.grouped ? n.toLocaleString('en-US') : n} ${n === 1 ? one : many}`;

/** A place in figures: "1st", "2nd", "3rd", "11th", "22nd" (the seasons' `ordinal` says "first"). */
export const placeNumber = (n: number): string => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
};

/** One key of `[key, weight]` pairs, by chance as heavy as its weight: the last if rounding leaves none. */
export const weighted = <K>(list: readonly (readonly [K, number])[]): K => {
  const all = list.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.random() * all;
  for (const [key, weight] of list) {
    roll -= weight;
    if (roll < 0) return key;
  }
  return list[list.length - 1]![0];
};

/** The words with a capital first letter: "the Siege Gate" to "The Siege Gate". */
export const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** Minutes and seconds, "4:05": whole seconds, none below nothing. */
export const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};
