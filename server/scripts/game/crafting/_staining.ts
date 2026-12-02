/**
 * Stygian Abyss's staining, as data: the colours a plant pigment and a
 * natural dye come in, which of them mix and what mixing two gives. Shared by
 * the staining system (staining.ts) and its things (crafting/staining-items.ts). Not a
 * script itself: files that begin with an underscore are not read as scripts.
 *
 * A pigment is of its plant's colour (every colour a plant comes in, by the
 * same name: "bright red", "rare pink"), or of one only mixing makes: dark
 * (with black), ice (with white), off white, metal and ice black. Only the
 * plain colour, the three primaries, the three they make, black and white mix
 * at all; the rest are saturated.
 *
 * What two pigments make is the game's own chart (uo.com's staining page):
 * the first pigment, the one used, down the side, the one it is used on along
 * the top. Two primaries make the colour between; plain makes a colour
 * bright, black dark and white ice; a primary with a colour of two keeps the
 * one used, and so does a colour of two with a primary. The chart has green
 * with yellow give yellow, though green with red or blue gives green; it is
 * kept as it is written. Two of one colour are never mixed.
 */

/** One colour a pigment or a dye comes in: its words, and the colour it shows. */
export interface Pigment {
  words: string;
  hue: number;
  bright: boolean;
}

const pigment = (words: string, hue: number, bright = false): Pigment => ({ words, hue, bright });

/** Every colour, by name: a plant's colours by their own names. */
export const PIGMENTS: Readonly<Record<string, Pigment>> = {
  plain: pigment('plain', 2101),
  red: pigment('red', 1652),
  blue: pigment('blue', 2122),
  yellow: pigment('yellow', 2125),
  'bright red': pigment('red', 1646, true),
  'bright blue': pigment('blue', 1310, true),
  'bright yellow': pigment('yellow', 253, true),
  'dark red': pigment('dark red', 1141),
  'dark blue': pigment('dark blue', 1317),
  'dark yellow': pigment('dark yellow', 2217),
  'ice red': pigment('ice red', 335),
  'ice blue': pigment('ice blue', 1154),
  'ice yellow': pigment('ice yellow', 56),
  purple: pigment('purple', 15),
  green: pigment('green', 2128),
  orange: pigment('orange', 1128),
  'bright purple': pigment('purple', 316, true),
  'bright green': pigment('green', 671, true),
  'bright orange': pigment('orange', 1501, true),
  'dark purple': pigment('dark purple', 1254),
  'dark green': pigment('dark green', 1425),
  'dark orange': pigment('dark orange', 1509),
  'ice purple': pigment('ice purple', 511),
  'ice green': pigment('ice green', 261),
  'ice orange': pigment('ice orange', 346),
  black: pigment('black', 1175),
  white: pigment('white', 1150),
  'ice black': pigment('ice black', 2422),
  'off white': pigment('off white', 746),
  metal: pigment('metal', 1105),
  pink: pigment('rare pink', 341),
  magenta: pigment('rare magenta', 1163),
  aqua: pigment('rare aqua', 391),
  'fire red': pigment('rare fire red', 1358),
};

/** A colour by name, plain for any it does not know. */
export const pigmentOf = (name: unknown): Pigment => PIGMENTS[String(name)] ?? PIGMENTS['plain']!;
/** The name of a known colour, or plain. */
export const pigmentName = (name: unknown): string =>
  typeof name === 'string' && PIGMENTS[name] ? name : 'plain';

/** What a pigment or a dye is called: "bright red natural dye", "dark green plant pigment". */
export const pigmentWords = (name: unknown, thing: string): string => {
  const one = pigmentOf(name);
  return `${one.bright ? 'bright ' : ''}${one.words} ${thing}`;
};

/** The colours that mix. */
const MIXABLE = ['plain', 'red', 'blue', 'yellow', 'orange', 'purple', 'green', 'black', 'white'];
export const mixable = (name: unknown): boolean => MIXABLE.includes(String(name));
/** Black and white are unstable: only a grandmaster alchemist or cook mixes them. */
export const unstable = (name: unknown): boolean => name === 'black' || name === 'white';

/** The chart: the pigment used, then the one it is used on, and what they make. */
const CHART: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  red: {
    blue: 'purple',
    yellow: 'orange',
    orange: 'red',
    purple: 'red',
    green: 'red',
    black: 'dark red',
    white: 'ice red',
    plain: 'bright red',
  },
  blue: {
    red: 'purple',
    yellow: 'green',
    orange: 'blue',
    purple: 'blue',
    green: 'blue',
    black: 'dark blue',
    white: 'ice blue',
    plain: 'bright blue',
  },
  yellow: {
    red: 'orange',
    blue: 'green',
    orange: 'yellow',
    purple: 'yellow',
    green: 'yellow',
    black: 'dark yellow',
    white: 'ice yellow',
    plain: 'bright yellow',
  },
  orange: {
    red: 'orange',
    blue: 'orange',
    yellow: 'orange',
    purple: 'red',
    green: 'yellow',
    black: 'dark orange',
    white: 'ice orange',
    plain: 'bright orange',
  },
  purple: {
    red: 'purple',
    blue: 'purple',
    yellow: 'purple',
    orange: 'red',
    green: 'blue',
    black: 'dark purple',
    white: 'ice purple',
    plain: 'bright purple',
  },
  green: {
    red: 'green',
    blue: 'green',
    yellow: 'yellow',
    orange: 'yellow',
    purple: 'blue',
    black: 'dark green',
    white: 'ice green',
    plain: 'bright green',
  },
  black: {
    red: 'dark red',
    blue: 'dark blue',
    yellow: 'dark yellow',
    orange: 'dark orange',
    purple: 'dark purple',
    green: 'dark green',
    white: 'ice black',
    plain: 'metal',
  },
  white: {
    red: 'ice red',
    blue: 'ice blue',
    yellow: 'ice yellow',
    orange: 'ice orange',
    purple: 'ice purple',
    green: 'ice green',
    black: 'ice black',
    plain: 'off white',
  },
  plain: {
    red: 'bright red',
    blue: 'bright blue',
    yellow: 'bright yellow',
    orange: 'bright orange',
    purple: 'bright purple',
    green: 'bright green',
    black: 'metal',
    white: 'off white',
  },
};

/** What the pigment used makes of the one it is used on; nothing where they do not mix. */
export const mix = (used: string, on: string): string | undefined => CHART[used]?.[on];
