import type { Being } from '@uojs/server/scripting';
import type { Form } from '../../magic/necromancy.ts';
import { transformationProblem } from '../../magic/_guises.ts';

/**
 * What a necromancer's spells ask of the necromancy system
 * (game/magic/necromancy.ts), which keeps what they leave on people.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Necromancy {
  bloodOath(caster: Being, target: Being): string | undefined;
  corpseSkin(caster: Being, target: Being): void;
  curseWeapon(caster: Being): string | undefined;
  evilOmen(caster: Being, target: Being): boolean;
  omened(target: Being): boolean;
  /** What an Evil Omen takes off someone's Resisting Spells against any spell, while it lasts. */
  resistMalus(target: Being): number;
  mindRot(caster: Being, target: Being): string | undefined;
  painSpike(caster: Being, target: Being): void;
  poisonStrike(caster: Being, at: Being): void;
  strangle(caster: Being, target: Being): void;
  wither(caster: Being): void;
  exorcism(caster: Being): void;
  exorcismProblem(caster: Being): string | undefined;
  transform(caster: Being, form: Form): void;
  animate(caster: Being, corpse: import('@uojs/server/scripting').Thing): string | undefined;
  summonFamiliar(caster: Being, kind: string): string | undefined;
  hasFamiliar(caster: Being): boolean;
  vengefulSpirit(caster: Being, target: Being): string | undefined;
}

export const necromancy = (caster: Being): Necromancy | undefined =>
  caster.engine.service<Necromancy>('necromancy');

/** Why a necromancer's form may not be taken now: a sigil, Polymorph, a disguise kit, Animal Form, flight, or (fizzling) Incognito. */
export const formProblem = (caster: Being): string | undefined => transformationProblem(caster);
/** Why Vampiric Embrace may not be taken now: as any form, but it may be taken while flying. */
export const embraceProblem = (caster: Being): string | undefined =>
  transformationProblem(caster, true);
