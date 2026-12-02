import type { Being, Spot } from '@uojs/server/scripting';

/**
 * What an arcanist's spells ask of the spellweaving system
 * (game/magic/spellweaving.ts), which keeps what they leave on people.
 * Each is handed the strength of the caster's arcane focus as the casting
 * began (the casting's `focus`).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Spellweaving {
  formProblem(caster: Being): string | undefined;
  circleProblem(caster: Being): string | undefined;
  arcaneCircle(caster: Being): void;
  renewalProblem(caster: Being, target: Being): string | undefined;
  giftOfRenewal(caster: Being, target: Being, focus: number): void;
  immolateProblem(caster: Being): string | undefined;
  immolatingWeapon(caster: Being, focus: number): void;
  attuneProblem(caster: Being): string | undefined;
  attuneWeapon(caster: Being, focus: number): void;
  thunderstorm(caster: Being, focus: number): void;
  freeHands(caster: Being): number;
  furyProblem(caster: Being, at: Spot): string | undefined;
  naturesFury(caster: Being, at: Spot, focus: number): void;
  summonArcane(caster: Being, kind: string, sound: number, focus: number): void;
  reaperForm(caster: Being, focus: number): void;
  voyageProblem(caster: Being): string | undefined;
  etherealVoyage(caster: Being, focus: number): void;
  wildfire(caster: Being, at: Spot): void;
  essenceOfWind(caster: Being, focus: number): void;
  allureProblem(caster: Being, target: Being): string | undefined;
  dryadAllure(caster: Being, target: Being): void;
  wordOfDeath(caster: Being, target: Being, focus: number): void;
  lifeProblem(caster: Being, target: Being): string | undefined;
  giftOfLife(caster: Being, target: Being, focus: number): void;
  empowerProblem(caster: Being): string | undefined;
  arcaneEmpowerment(caster: Being): void;
}

export const spellweaving = (caster: Being): Spellweaving | undefined =>
  caster.engine.service<Spellweaving>('spellweaving');

/** Why there is no room for one more follower, in the words a summoning says it with, if there is none. */
export const roomFor = (caster: Being, words: string): string | undefined =>
  (spellweaving(caster)?.freeHands(caster) ?? 0) < 1 ? words : undefined;
