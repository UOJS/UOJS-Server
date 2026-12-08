import type { Being, Engine } from '@uojs/server/scripting';
import {
  confetti,
  flamePillar,
  lightning,
  look,
  pattern,
  pillar,
  play,
  point,
  ring,
  sequence,
  teleportFlash,
  together,
  type Fx,
} from './_fx/index.ts';

/**
 * What staff see and hear when [hide or [unhide is used: each staff member's
 * own choice, kept with their character, played where the one hidden or
 * revealed stands.
 */
export interface HideEffect {
  key: string;
  title: string;
  /** What it looks like, in a few words, for the window that chooses it. */
  about: string;
  /** The effect going out of sight, and coming back; nothing for none. */
  fx(hiding: boolean): Fx | undefined;
}

/** A column of smoke with a flash at its foot, as the client's own teleport and reveal sound. */
const smoke = (hiding: boolean): Fx =>
  together(
    pattern(pillar(30, { climb: 10 }), look(0x3728, { duration: 12 }), {
      every: 0.03,
      sound: hiding ? 0x1fe : 0x1fd,
    }),
    pattern(ring(1), look(0x376a, { blend: 'lighten more', duration: 12 })),
  );

export const HIDE_EFFECTS: readonly HideEffect[] = [
  {
    key: 'smoke',
    title: 'Smoke',
    about: 'A column of smoke, with the teleport and reveal sounds.',
    fx: smoke,
  },
  {
    key: 'flash',
    title: 'Flash',
    about: 'A taller pillar of smoke with a ring of light.',
    fx: () => teleportFlash(),
  },
  {
    key: 'flames',
    title: 'Flames',
    about: 'A pillar of fire that bursts at the top.',
    fx: () => flamePillar({ range: 2 }),
  },
  {
    key: 'lightning',
    title: 'Lightning',
    about: 'A bolt from the sky, with thunder.',
    fx: () => sequence(lightning({ sound: 0x29 }), pattern(point, look(0x3728, { duration: 10 }))),
  },
  {
    key: 'sparkles',
    title: 'Sparkles',
    about: 'A shower of bright sparkles.',
    fx: () => confetti({ range: 1 }),
  },
  {
    key: 'none',
    title: 'Nothing',
    about: 'Gone, or back, without a sight or a sound.',
    fx: () => undefined,
  },
];

/** Where each staff member's choices are kept: for hiding, for revealing, and whether they log in hidden. */
export const HIDE_EFFECT_KEY = 'staff.hideEffect';
export const REVEAL_EFFECT_KEY = 'staff.revealEffect';
export const LOGIN_HIDDEN_KEY = 'staff.loginHidden';

const named = (key: unknown): HideEffect | undefined => HIDE_EFFECTS.find((one) => one.key === key);

/** The effect a staff member has chosen for hiding: smoke if they have chosen none, or one no longer offered. */
export const hideEffectOf = (by: { saved: Readonly<Record<string, unknown>> }): HideEffect =>
  named(by.saved[HIDE_EFFECT_KEY]) ?? HIDE_EFFECTS[0]!;

/** The effect a staff member has chosen for revealing: the one for hiding if they have chosen none of its own. */
export const revealEffectOf = (by: { saved: Readonly<Record<string, unknown>> }): HideEffect =>
  named(by.saved[REVEAL_EFFECT_KEY]) ?? hideEffectOf(by);

/** Plays the effect `by` has chosen where `who` stands, going out of sight or coming back. */
export function playHideEffect(engine: Engine, by: Being, who: Being, hiding: boolean): void {
  playEffect(engine, hiding ? hideEffectOf(by) : revealEffectOf(by), who, hiding);
}

/** Plays one of the effects where someone stands: to try one before choosing it. */
export function playEffect(engine: Engine, effect: HideEffect, who: Being, hiding: boolean): void {
  const fx = effect.fx(hiding);
  if (!fx) return;
  play(
    engine,
    fx,
    { map: who.map, x: who.x, y: who.y, z: who.z },
    { label: hiding ? 'staff hide' : 'staff unhide' },
  );
}
