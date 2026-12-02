import type { Being } from '@uojs/server/scripting';

/**
 * What a paladin's spells ask of the chivalry system
 * (game/magic/chivalry.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Chivalry {
  cleanse(caster: Being, target: Being): void;
  closeWounds(caster: Being, target: Being): string | undefined;
  consecrate(caster: Being): string | undefined;
  dispelEvil(caster: Being, around: readonly Being[]): void;
  divineFury(caster: Being): void;
  enemyOfOne(caster: Being): void;
  endEnemyOfOne(caster: Being): boolean;
  holyLight(caster: Being, around: readonly Being[]): void;
  nobleSacrifice(caster: Being): void;
  removeCurse(caster: Being, target: Being): void;
}

export const chivalry = (caster: Being): Chivalry | undefined =>
  caster.engine.service<Chivalry>('chivalry');
