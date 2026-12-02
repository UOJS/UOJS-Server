import type { Creature, CreatureScript, EraKey, Thing } from '@uojs/server/scripting';
import { BEARDS, HAIR, LAYER, between, clothesToCorpse, hue, isWoman, oneOf } from './_people.ts';
import { HORNS, HORN_HUES } from './gargish-vendors.ts';

/**
 * The givers of Mondain's Legacy's quests, as each is dressed: its name and
 * title ("Aniel the aborist"), a man or a woman (or either), a human or an
 * elf (or a creature's body: Maul the bear, Bravehorn the bull), its skin,
 * hair and beard (a gargoyle's horns), its strength, dexterity and
 * intelligence, what it wears,
 * each by its graphic, the layer it is worn on and its colour, and whether
 * it stands where it is. A colour given by name is drawn at random from that
 * run (`hue` of _people.ts); "skin" and "hair" are of the giver's race, an
 * elf's from the elves' own colours, a gargoyle's from the gargoyles' (Stygian
 * Abyss's givers: a man's body 666, a woman's 667, horns at random of the
 * race's for 'random').
 *
 * A giver cannot be hurt and never fights. An escort can be hurt, is of good
 * standing, fights only whoever attacks it, and is led as a quest's escorts are
 * (game/quests/escorts.ts), its clothes left on its body if it dies.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the quest file of a giver's place (game/quests/<place>.ts, or its feature's quests.ts) makes the
 * giver of its look.
 */

/** A colour: a number, or a run of them by name. */
export type Colour = number | keyof typeof hue;

export interface Look {
  name: string;
  title?: string;
  /** A woman, a man, or either at random. A man, if not said. */
  female?: boolean | 'either';
  race?: 'human' | 'elf' | 'gargoyle';
  /** A creature's body, in place of a person's. */
  body?: number;
  hue?: Colour;
  /** Its hair, by graphic (or 'random', of its race), and its colour. */
  hair?: readonly [number | 'random', Colour];
  beard?: readonly [number | 'random', Colour];
  stats?: readonly [str: number, dex: number, int: number];
  stands?: boolean;
  escort?: boolean;
  wears?: readonly (readonly [graphic: number, layer: number, colour: Colour])[];
  since?: EraKey;
}

/** The elves' colours of skin and hair, and their hair, by sex where it is one sex's. */
export const ELF_SKIN = [
  0x4de, 0x76c, 0x835, 0x430, 0x24d, 0x24e, 0x24f, 0x0bf, 0x4a7, 0x361, 0x375, 0x367, 0x3e8, 0x3de,
  0x353, 0x903, 0x76d, 0x384, 0x579, 0x3e9, 0x374, 0x389, 0x385, 0x376, 0x53f, 0x381, 0x382, 0x383,
  0x76b, 0x3e5, 0x51d, 0x3e6,
] as const;
export const ELF_HAIR_HUES = [
  0x034, 0x035, 0x036, 0x037, 0x038, 0x039, 0x058, 0x08e, 0x08f, 0x090, 0x091, 0x092, 0x101, 0x159,
  0x15a, 0x15b, 0x15c, 0x15d, 0x15e, 0x128, 0x12f, 0x1bd, 0x1e4, 0x1f3, 0x207, 0x211, 0x239, 0x251,
  0x26c, 0x2c3, 0x2c9, 0x31d, 0x31e, 0x31f, 0x320, 0x321, 0x322, 0x323, 0x324, 0x325, 0x326, 0x369,
  0x386, 0x387, 0x388, 0x389, 0x38a, 0x59d, 0x6b8, 0x725, 0x853,
] as const;
export const elfHair = (female: boolean): number =>
  oneOf([
    0x2fc0,
    0x2fc1,
    0x2fc2,
    0x2fce,
    0x2fcf,
    0x2fd1,
    female ? 0x2fcc : 0x2fbf,
    female ? 0x2fd0 : 0x2fcd,
  ]);
const humanHair = (female: boolean): number =>
  oneOf(Object.values(HAIR).filter((one) => (female ? one !== HAIR.receding : one !== HAIR.buns)));

function colourOf(colour: Colour, elf: boolean, gargoyle = false): number {
  if (typeof colour === 'number') return colour;
  if (gargoyle && colour === 'skin') return between(0x6db, 0x6f3) | 0x8000;
  if (gargoyle && colour === 'hair') return oneOf(HORN_HUES);
  if (elf && colour === 'skin') return oneOf(ELF_SKIN) | 0x8000;
  if (elf && colour === 'hair') return oneOf(ELF_HAIR_HUES);
  return hue[colour]();
}

/** A giver of its look. */
export function look(of: Look): CreatureScript {
  const elf = of.race === 'elf';
  const gargoyle = of.race === 'gargoyle';
  const [str, dex, int] = of.stats ?? [100, 100, 25];
  const bodies =
    of.body !== undefined
      ? [of.body]
      : of.female === 'either'
        ? elf
          ? [605, 606]
          : gargoyle
            ? [666, 667]
            : [400, 401]
        : of.female
          ? [elf ? 606 : gargoyle ? 667 : 401]
          : [elf ? 605 : gargoyle ? 666 : 400];
  const person = of.body === undefined;
  const dress = (self: Creature): void => {
    const horned = gargoyle || self.body === 666 || self.body === 667;
    if (of.hue !== undefined) self.setHue(colourOf(of.hue, elf, horned));
    else if (person) self.setHue(colourOf('skin', elf, horned));
    if (of.hair) {
      const [style, colour] = of.hair;
      self.dress(
        style === 'random'
          ? horned
            ? oneOf(isWoman(self) ? HORNS.women : HORNS.men)
            : elf
              ? elfHair(isWoman(self))
              : humanHair(isWoman(self))
          : style,
        LAYER.hair,
        { hue: colourOf(colour, elf, horned) },
      );
    }
    if (of.beard && !isWoman(self) && !elf && !horned) {
      const [style, colour] = of.beard;
      self.dress(style === 'random' ? oneOf(Object.values(BEARDS)) : style, LAYER.facialHair, {
        hue: colourOf(colour, elf),
      });
    }
    for (const [graphic, layer, colour] of of.wears ?? [])
      self.dress(graphic, layer, { hue: colourOf(colour, elf, horned) });
  };
  return {
    name: of.title ?? of.name,
    ...(of.title ? { givenNames: [of.name] } : {}),
    bodies,
    hits: [100, 100],
    damage: [1, 1],
    str,
    dex,
    int,
    swingSeconds: 2,
    stepSeconds: 0.8,
    wrestling: of.escort ? 50 : 100,
    aggroRange: 0,
    since: of.since ?? 'ml',
    ...(of.escort ? { notoriety: 'innocent' as const } : { invulnerable: true }),
    onSpawn(self) {
      dress(self);
      if (of.stands) self.setHome(undefined, 0);
    },
    ...(of.escort
      ? {
          onDeath(self: Creature, _killer: unknown, corpse: Thing | undefined) {
            clothesToCorpse(self, corpse);
          },
        }
      : {}),
  };
}
