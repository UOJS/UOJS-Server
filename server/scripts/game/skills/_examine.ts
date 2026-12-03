import type { Being } from '@uojs/server/scripting';
import { between, clamp } from './_dice.ts';

/**
 * Looking someone over, for Anatomy (the body) and Evaluating Intelligence
 * (the mind).
 *
 * What is learned is said in the client's own words, which are numbered by
 * how strong and how nimble (or how clever) the subject seems: a guess, the
 * wilder the less skilled the one guessing. The numbers below are the
 * client's numbers for those lines.
 */
const RANGE = 8;

export function examine(by: Being, what: 'body' | 'mind'): number {
  const body = what === 'body';
  by.tellCliloc(body ? 500321 : 500906);
  by.pickThen(
    (picked) => {
      if (!picked) return;
      const target = picked.being;
      // "Only living things have anatomies!", and the like.
      if (!target) return by.tellCliloc(body ? 500323 : 500908, by);
      if (target.is(by)) return by.tellCliloc(body ? 500324 : 500910, by);
      if (target.map !== by.map || by.distanceTo(target) > RANGE)
        return by.tell('That is too far away.');
      if (!by.canSee(target)) return by.tell('Target can not be seen.');
      if (target.invulnerable) return by.tellCliloc(body ? 500326 : 500909, target);

      const skill = body ? 'Anatomy' : 'Evaluating Intelligence';
      const points = by.skill(skill);
      const off = body
        ? Math.max(0, 25 - Math.floor(points / 4))
        : Math.max(0, 20 - Math.floor(points / 5));
      const guess = (value: number): number =>
        clamp(Math.floor((value + between(-off, off)) / 10), 0, 10);
      const percent = (now: number, most: number): number =>
        Math.floor((now * 100) / Math.max(most, 1));
      if (body) {
        if (!by.checkSkill(skill, points / 100, target)) return by.tellCliloc(1042666, target);
        by.tellCliloc(1038045 + guess(target.str) * 11 + guess(target.dex), target);
        // The skilled can also tell how tired someone is.
        if (points >= 65)
          by.tellCliloc(1038303 + guess(percent(target.stam, target.stamMax)), target);
        return;
      }
      // He, she or it: people by their sex, everything else as a thing.
      const kind = target.body >= 400 && target.body <= 403 ? (target.female ? 11 : 0) : 22;
      if (!by.checkSkill(skill, points / 120, target))
        return by.tellCliloc(1038166 + kind / 11, target);
      by.tellCliloc(1038169 + guess(target.int) + kind, target);
      if (points >= 76)
        by.tellCliloc(1038202 + guess(percent(target.mana, target.manaMax)), target);
    },
    undefined,
    { ground: false },
  );
  return 1;
}
