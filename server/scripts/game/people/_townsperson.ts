import type { Creature, CreatureScript, EraKey } from '@uojs/server/scripting';
import { ELF_HAIR_HUES, ELF_SKIN, elfHair } from './_giver.ts';
import { LAYER, MEN, WOMEN, growHair, hue, isWoman, oneOf, wear, type Wear } from './_people.ts';

/**
 * Townsfolk who serve players: they stand about, cannot be hurt, and never
 * fight. Each is called by a given name and a title ("Edith the mage"), a
 * man's name for a man and a woman's for a woman.
 *
 * One comes into the world looking as the game's townsfolk do: a skin of the
 * skin colours, hair of a style for its sex and of a hair colour, a beard of
 * the same colour on a man, and the common clothes, each of a colour drawn
 * from the blues, greens, reds, yellows and neutrals: a fancy shirt, a
 * doublet or a shirt; long or short pants on a man, and on a woman short
 * pants (one time in six), a kilt (two) or a skirt (three); and shoes, plain
 * one time in ten and otherwise of a neutral colour. Over these goes what its
 * trade wears, said by the kind as its `outfit`: what is on its feet, and
 * its apron, robe, hat or tool.
 *
 * A kind that says what it `wears` is dressed in that and nothing else; if
 * it says no skin colour, has no hair among what it wears and does nothing
 * of its own as it comes into the world, it is given a skin and hair as the
 * others are. An elf is given an elf's skin and hair.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the townsfolk beside it are made with this.
 */
export const GIVEN_NAMES = [
  'Alys',
  'Benet',
  'Cerys',
  'Dunstan',
  'Elowen',
  'Faramond',
  'Gwen',
  'Hale',
  'Isolde',
  'Jory',
  'Kenna',
  'Lowen',
] as const;

/** A creature's name holds thirty letters once it is renamed. */
const NAME_HOLDS = 30;
/** Short names, for a title so long that no other fits before it. */
const SHORT_MEN = ['Guy', 'Odo', 'Wat'] as const;
const SHORT_WOMEN = ['Ada', 'Eda', 'Ivy'] as const;

/** What is worn on the feet. */
export type Feet = 'shoes' | 'boots' | 'sandals' | 'thighBoots';

/** What one of a trade wears beyond the common clothes. */
export interface Outfit {
  /**
   * What is on its feet: one kind, one of several at random, one for a man
   * and another for a woman, or nothing ('bare'). Shoes, if not said.
   */
  feet?: Feet | readonly Feet[] | { man: Feet; woman: Feet } | 'bare';
  /** Its footwear is never coloured. */
  plainFeet?: boolean;
  /** The colour of its hair and beard, in place of a hair colour. */
  hairColour?: () => number;
  /** None of the common clothes: only what `then` puts on. */
  only?: boolean;
  /** What its trade puts on, after the common clothes: a thing worn takes the place of what was on its layer. */
  then?: (self: Creature) => void;
}

const HUMAN = new Set([400, 401]);
const ELF = new Set([605, 606]);

/** Gives one of the townsfolk a skin and hair: a human's or an elf's, by its body. A man's beard goes with his hair. */
export function looks(self: Creature, options: { skin?: boolean; hairColour?: number } = {}): void {
  if (ELF.has(self.body)) {
    if (options.skin !== false) self.setHue(oneOf(ELF_SKIN) | 0x8000);
    self.dress(elfHair(isWoman(self)), LAYER.hair, {
      hue: options.hairColour ?? oneOf(ELF_HAIR_HUES),
    });
  } else if (HUMAN.has(self.body)) {
    if (options.skin !== false) self.setHue(hue.skin());
    growHair(self, { beard: true, ...(options.hairColour ? { colour: options.hairColour } : {}) });
  }
}

/** The colour of a townsperson's footwear: plain one time in ten, otherwise a neutral. */
const feetColour = (): number => (Math.random() < 0.1 ? 0 : hue.neutral());

/** Puts the townsfolk's common clothes on someone, and on their feet what their trade wears. */
export function commonClothes(self: Creature, outfit: Outfit = {}): void {
  wear(self, oneOf(['fancyShirt', 'doublet', 'shirt'] as const), hue.nondyed());
  const feet = outfit.feet ?? 'shoes';
  if (feet !== 'bare') {
    const on: Feet =
      typeof feet === 'string'
        ? feet
        : 'man' in feet
          ? self.female
            ? feet.woman
            : feet.man
          : oneOf(feet);
    wear(self, on, outfit.plainFeet ? 0 : feetColour());
  }
  const legs: readonly Wear[] = self.female
    ? ['shortPants', 'kilt', 'kilt', 'skirt', 'skirt', 'skirt']
    : ['longPants', 'shortPants'];
  wear(self, oneOf(legs), hue.nondyed());
}

/** Gives the clothes on some layers each a bright colour, as the gypsies' are. */
export function brighten(self: Creature, layers: readonly number[]): void {
  for (const { thing, layer } of self.worn())
    if (layers.includes(layer)) thing.setHue(hue.bright());
}

/** Calls a townsperson by a name for its sex, where one fits before its title in the letters a name holds. */
export function nameBySex(self: Creature, title: string): void {
  const fits = (name: string): boolean => `${name} ${title}`.length <= NAME_HOLDS;
  const woman = isWoman(self);
  const usual = (woman ? WOMEN : MEN).filter(fits);
  const from = usual.length > 0 ? usual : (woman ? SHORT_WOMEN : SHORT_MEN).filter(fits);
  if (from.length > 0) self.rename(`${oneOf(from)} ${title}`);
}

export const townsperson = (
  title: string,
  robeHue: number,
  more: Partial<CreatureScript> & { outfit?: Outfit } = {},
): CreatureScript => {
  const { outfit, ...rest } = more;
  const theirs = rest.onSpawn;
  /** It says what it wears: that and nothing else. */
  const dressed = rest.wears !== undefined;
  const hasHair = (rest.wears ?? []).some(
    ([, layer]) => layer === LAYER.hair || layer === LAYER.facialHair,
  );
  return {
    name: title,
    bodies: [400, 401],
    hue: 0x83ea,
    hits: [100, 100],
    damage: [1, 1],
    swingSeconds: 2,
    stepSeconds: 0.8,
    wrestling: 100,
    aggroRange: 0,
    invulnerable: true,
    givenNames: GIVEN_NAMES,
    ...rest,
    onSpawn(self) {
      if (!dressed) {
        // One whose skin is said is a person of its own looks, and keeps its head as it is.
        if (rest.hue === undefined)
          looks(self, outfit?.hairColour ? { hairColour: outfit.hairColour() } : {});
        if (!outfit?.only) commonClothes(self, outfit);
        if (robeHue !== 0) wear(self, 'robe', robeHue);
        outfit?.then?.(self);
      } else if (!theirs && rest.hue === undefined && !hasHair) looks(self);
      if (rest.givenNames === undefined && (HUMAN.has(self.body) || ELF.has(self.body)))
        nameBySex(self, rest.name ?? title);
      theirs?.(self);
    },
  };
};

/** A line of a shop: what it is by name, what one costs, what the shopkeeper pays for one (if it buys them), and how many it stocks. */
export const ware = (
  item: string,
  price: number,
  buys?: number,
  stock?: number,
  since?: EraKey,
): {
  item: string;
  price: number;
  buys?: number;
  stock?: number;
  since?: EraKey;
  shows?: number;
} => ({
  item,
  price,
  ...(buys !== undefined ? { buys } : {}),
  ...(stock !== undefined ? { stock } : {}),
  ...(since !== undefined ? { since } : {}),
});

/**
 * A guildmaster of the townsfolk's guilds (people/npc-guilds.ts): "the mage
 * guildmaster", and a woman "the mage guildmistress", where that fits after
 * a name in the thirty letters a creature's name holds once it is renamed
 * ("the blacksmith guildmistress" does not, and she is a guildmaster).
 */
export const guildmaster = (
  trade: string,
  more: Partial<CreatureScript> & { outfit?: Outfit } = {},
): CreatureScript =>
  townsperson(`the ${trade} guildmaster`, 0, {
    ...more,
    onSpawn(self) {
      if (isWoman(self)) nameBySex(self, `the ${trade} guildmistress`);
      more.onSpawn?.(self);
    },
  });
