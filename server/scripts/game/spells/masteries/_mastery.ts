import type { Being, SpellScript } from '@uojs/server/scripting';
import { masteries, masteryArts } from '../../skills/_masteries.ts';

/**
 * What a mastery's abilities share, as spells of the Book of Masteries: two
 * and a quarter seconds to cast, the mana each says, no reagents, and cast
 * again while going it halts what it began, for nothing. What each does is
 * the masteries system's (game/skills/masteries.ts) for a bard's, and the
 * mastery abilities' (game/skills/mastery-abilities.ts) for Time of
 * Legends'; a party's song is on the bard and those of their party about
 * them, a foe's on whom it is aimed at.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export function ability(
  book: number,
  words: string,
  mana: number,
  aimed: boolean,
): Omit<SpellScript, 'cast'> & Pick<SpellScript, 'cast'> {
  return {
    book,
    circle: 1,
    words,
    mana,
    castSeconds: 2.25,
    since: 'sa',
    target: aimed ? 'harmful' : 'self',
    ends: (caster: Being) => masteries(caster)?.halt(caster, book) === true,
    ...(aimed
      ? {
          canTarget: (caster, { being }) =>
            being ? masteries(caster)?.targetProblem(caster, book, being) : undefined,
        }
      : {}),
    cast: (caster, { being }) => masteries(caster)?.begin(caster, book, aimed ? being : undefined),
  };
}

/** How one of Time of Legends' abilities is cast. */
export interface TolAbility {
  /** Its words of power, where it has any. */
  words?: string;
  mana: number;
  /** Seconds to cast it: two and a quarter, if not said. */
  seconds?: number;
  /** What it is aimed at: nothing, a foe, someone to help, someone at all (a pet), or a spot. */
  target?: 'self' | 'harmful' | 'helpful' | 'being' | 'spot';
  /** True for one that may not be cast in a guarded town. */
  notInTown?: boolean;
  /** Mana for a caster where the publish changed it (Holy Fist's 50, Called Shot's 40). */
  manaFor?: (caster: Being) => number | undefined;
}

/** One of Time of Legends' abilities that is cast (game/skills/mastery-abilities.ts). */
export function tolAbility(
  book: number,
  how: TolAbility,
): Omit<SpellScript, 'cast'> & Pick<SpellScript, 'cast'> {
  const target = how.target ?? 'self';
  return {
    book,
    circle: 1,
    words: how.words ?? '',
    mana: how.mana,
    ...(how.manaFor ? { manaFor: how.manaFor } : {}),
    castSeconds: how.seconds ?? 2.25,
    since: 'tol',
    target,
    ...(how.notInTown ? { notInTown: true } : {}),
    ends: (caster: Being) => masteryArts(caster)?.halt(caster, book) === true,
    ...(target !== 'self'
      ? {
          canTarget: (caster, { being, spot }) =>
            masteryArts(caster)?.aimProblem(caster, book, {
              ...(being ? { being } : {}),
              ...(spot ? { spot } : {}),
            }),
        }
      : {}),
    cast: (caster, { being, spot }) =>
      masteryArts(caster)?.begin(caster, book, {
        ...(being ? { being } : {}),
        ...(spot ? { spot } : {}),
      }),
  };
}

/**
 * One of Time of Legends' moves (Pierce, Stagger, Onslaught, Fists of
 * Fury): chosen from the book it is readied for the next blow, as Bushido's
 * are, or let go if it was; nothing is cast.
 */
export function tolMove(book: number): Omit<SpellScript, 'cast'> & Pick<SpellScript, 'cast'> {
  return {
    book,
    circle: 1,
    words: '',
    mana: 0,
    since: 'tol',
    ends: (caster: Being) => {
      masteryArts(caster)?.ready(caster, book);
      return true;
    },
    cast: () => undefined,
  };
}

/** One of Time of Legends' passives: in the book, holding while its mastery is one's own, never cast. */
export function tolPassive(book: number): Omit<SpellScript, 'cast'> & Pick<SpellScript, 'cast'> {
  return {
    book,
    circle: 1,
    words: '',
    mana: 0,
    since: 'tol',
    ends: () => true,
    cast: () => undefined,
  };
}
