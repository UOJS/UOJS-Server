/**
 * The colours animals are born in, by the client's hue numbers: an animal's
 * (2301 to 2318: cats, dogs, rabbits), a snake's (2001 to 2018), a slime's
 * (2201 to 2224: the forest ostard's) and hair's (1102 to 1149: the frenzied
 * ostard's), and one of a kind's own few.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
const from = (first: number, count: number): number => first + Math.floor(Math.random() * count);

export const animalHue = (): number => from(2301, 18);
export const snakeHue = (): number => from(2001, 18);
export const slimeHue = (): number => from(2201, 24);
export const hairHue = (): number => from(1102, 48);
/** One of a few, alike. */
export const oneHue = (hues: readonly number[]): number =>
  hues[Math.floor(Math.random() * hues.length)] ?? 0;
