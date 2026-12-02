import type { Being, ResistKind, Spot, Thing } from '@uojs/server/scripting';

/**
 * What a mystic's spells ask of the mysticism system
 * (game/magic/mysticism.ts), which keeps what they leave on people and
 * things.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Mysticism {
  power(who: Being): number;
  healingStone(caster: Being): void;
  purgeProblem(caster: Being, target: Being): string | undefined;
  purgeMagic(caster: Being, target: Being, resisted: boolean): void;
  enchantProblem(caster: Being): string | undefined;
  chooseEnchantment(caster: Being, then: (choice: string | undefined) => void): void;
  enchant(caster: Being, choice: string | undefined): void;
  sleepProblem(caster: Being, target: Being): string | undefined;
  sleep(caster: Being, target: Being): void;
  massSleep(caster: Being, around: readonly Being[]): void;
  stoneProblem(caster: Being): string | undefined;
  stoneForm(caster: Being): void;
  spellPlague(caster: Being, target: Being, resisted: boolean): void;
  chooseTrigger(caster: Being, then: (choice: string | undefined) => void): void;
  spellTrigger(caster: Being, choice: string | undefined): void;
  cleansingWinds(caster: Being, target: Being): void;
  summonProblem(caster: Being, at: Spot, places: number): string | undefined;
  animatedWeapon(caster: Being, at: Spot): void;
  risingColossus(caster: Being, at: Spot): void;
  chaos(): Partial<Record<ResistKind, number>>;
  useHealingStone(by: Being, stone: Thing): void;
  useSpellStone(by: Being, stone: Thing): void;
}

export const mysticism = (caster: Being): Mysticism | undefined =>
  caster.engine.service<Mysticism>('mysticism');

/** The better of a mystic's Imbuing and Focus, in points: what some of their spells go by besides Mysticism. */
export const boostOf = (who: Being): number => Math.max(who.skill('Imbuing'), who.skill('Focus'));

/** A whole number starting at `from`, one of `count` in a row: [11, 4] is 11 to 14. */
export const dice = (from: number, count: number): number =>
  from + Math.floor(Math.random() * count);

/** One kind of harm at random, as chaos is. */
export const chaos = (caster: Being): Partial<Record<ResistKind, number>> =>
  mysticism(caster)?.chaos() ?? { physical: 100 };

/** The tiles a storm is seen on about a spot: seven across, less its corners. */
export function stormTiles(at: Spot): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];
  for (let dx = -3; dx <= 3; dx++)
    for (let dy = -3; dy <= 3; dy++)
      if (!(Math.abs(dx) === 3 && Math.abs(dy) === 3)) tiles.push({ x: at.x + dx, y: at.y + dy });
  return tiles;
}
