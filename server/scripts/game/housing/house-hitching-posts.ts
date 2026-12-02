import { item, system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Houses } from './houses.ts';
import { POST_CHARGES, POST_USES } from './_hitching-posts.ts';
import { accessWindow, previews, windowKind, type Choice } from '../_ui/index.ts';

/**
 * A house's hitching post, from Mondain's Legacy: the hitching post
 * (replica) a tinker makes (_hitching-posts.ts' recipe), and the hitching
 * rope that supplies it.
 *
 * - Locked down in a house, it keeps a stable as an animal trainer does
 *   (game/creatures/stables.ts): "stable", and "claim" (every pet) or "claim" with more
 *   (the list), said within twelve tiles, or Stable and Claim All from its
 *   menu, by whoever may come in and whose level of the house its access
 *   level lets in (co-owners at first; Set Access Level, by its owner).
 * - Each stabling and each claiming takes a stall's worth of rope; it holds
 *   fifteen (uses remaining, 1060584). Out of rope it says so (1071151), and
 *   once it may be resupplied no more, that it is damaged (1071157).
 * - A hitching rope, used from the pack or two tiles off, is aimed at a post
 *   (1071159): one that is nearly new is left (1038293); otherwise it is
 *   whole again (1071158), and its "Rechargeable Number" (1071215) goes down:
 *   twice, and then it is damaged. Endless Journey's Pet Castle
 *   (game/features/store-items/index.ts) takes rope too, to thirty stalls, without end.
 *
 * Mended from the reference: a post resupplied with nothing left to
 * resupply ran below none; here it is refused.
 *
 * Offered as "house-hitching-posts".
 */

export interface HouseHitchingPosts {
  useRope(rope: Thing, by: Being): void;
  tooltip(post: Thing): readonly TooltipLine[];
  /** Asked by the Pet Castle (game/features/store-items/index.ts) as rope is aimed at a piece of it: true if it was one. */
  supply?: (target: Thing, rope: Thing, by: Being) => boolean;
}

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
type Stables = {
  stableAt(who: Being, keeper: Thing, onStabled?: () => void): void;
  claimAt(who: Being, keeper: Thing, name?: string, onClaimed?: (count: number) => void): void;
  claimListAt(who: Being, keeper: Thing, onClaimed?: (count: number) => void): void;
};
const HEARS = 12;
const STABLE = 3006126;
const CLAIM_ALL = 3006127;
const ACCESS_WINDOW = 0x7e90;
windowKind(ACCESS_WINDOW, import.meta.url, "a hitching post's Set Access");

/** The levels a post may be set to, in the client's words: Guild Members always. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];

/** A post's Set Access: the levels alone, untitled, the one in force in gold. */
const accessSheet = (now: Level) =>
  accessWindow<Level>({ look: 'plain', kind: ACCESS_WINDOW, choices: LEVELS, now });

previews(
  'hitching post set access',
  {
    'co-owners, at first': () => accessSheet('co-owner'),
    anyone: () => accessSheet('anyone'),
  },
  {
    description: "A house's hitching post, its access level set by the house's owner.",
    file: import.meta.url,
  },
);

const hitchingPosts = system(
  'house-hitching-posts',
  ({ engine, use, provide, onSpeech }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const stables = (): Stables | undefined => use<Stables>('stables');
    const isPost = (thing: Thing): boolean => thing.kind === 'hitching post';
    const houseOf = (post: Thing): number | undefined =>
      post.data['lockedDown'] !== undefined && post.spot && post.map !== undefined
        ? engine.houseAt({ map: post.map, ...post.spot })?.serial
        : undefined;
    const levelOf = (post: Thing): Level => (post.data['level'] as Level | undefined) ?? 'co-owner';
    const usesOf = (post: Thing): number => Number(post.data['uses'] ?? POST_USES);
    const chargesOf = (post: Thing): number => Number(post.data['charges'] ?? POST_CHARGES);

    /** Whether someone may use a post: it is locked down in a house that lets them in, at its level. */
    function mayUse(post: Thing, by: Being): boolean {
      if (by.isStaff) return houseOf(post) !== undefined;
      const house = houseOf(post);
      if (house === undefined) return false;
      const rules = houses();
      const entry = rules?.isPublic(house) ? !rules.bans(by, house) : rules?.hasAccess(by, house);
      return entry === true && rules?.secureAccess(by, house, levelOf(post)) === true;
    }
    /** Out of rope: why not, said; true when it may be used. */
    function roped(post: Thing, by: Being): boolean {
      if (usesOf(post) > 0) return true;
      if (chargesOf(post) > 0)
        by.tellCliloc(1071151); // There is insufficient hitching rope. You must resupply it.
      else by.tellCliloc(1071157, undefined, { args: 'hitching post' }); // This ~1_POST~ is damaged and can no longer be used.
      return false;
    }
    const spend = (post: Thing, count = 1): void =>
      post.set('uses', Math.max(0, usesOf(post) - count));

    function stable(post: Thing, by: Being): void {
      if (!roped(post, by)) return;
      stables()?.stableAt(by, post, () => spend(post));
    }
    function claim(post: Thing, by: Being, list: boolean): void {
      if (!roped(post, by)) return;
      // A claiming takes a stall's worth of rope, however many come.
      const done = (): void => spend(post);
      if (list) stables()?.claimListAt(by, post, done);
      else stables()?.claimAt(by, post, undefined, done);
    }

    onSpeech((speaker, text) => {
      if (!speaker.isPlayer || speaker.dead) return;
      const said = text.trim().toLowerCase();
      if (!/\b(stable|claim)\b/.test(said) || /\bstablecount\b/.test(said)) return;
      // An animal trainer near answers for itself (game/creatures/stables.ts).
      const near = engine.beingsNear(speaker, HEARS);
      if (near.some((one) => !one.isPlayer && /animaltrainer|arenamanager/.test(one.kind ?? '')))
        return;
      const post = engine
        .thingsNear(speaker, HEARS)
        .find((thing) => isPost(thing) && mayUse(thing, speaker));
      if (!post) return;
      if (/\bstable\b/.test(said)) return stable(post, speaker);
      claim(post, speaker, said !== 'claim');
    });

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!isPost(thing) || viewer.dead) return [];
      const entries: { cliloc: number; range: number; run: () => void }[] = [];
      if (mayUse(thing, viewer)) {
        entries.push({ cliloc: STABLE, range: HEARS, run: () => stable(thing, viewer) });
        entries.push({ cliloc: CLAIM_ALL, range: HEARS, run: () => claim(thing, viewer, false) });
      }
      const house = houseOf(thing);
      if (house !== undefined && (viewer.isStaff || houses()?.owns(viewer, house)))
        entries.push({ cliloc: 3006203, range: 6, run: () => setLevel(viewer, thing) }); // Set Access Level
      return entries;
    }
    function setLevel(by: Being, post: Thing): void {
      accessSheet(levelOf(post)).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || level === levelOf(post)) return by.tellCliloc(1061281); // Access level unchanged.
        post.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    function useRope(rope: Thing, by: Being): void {
      const near =
        rope.spot && rope.map === by.map && by.distanceTo({ map: rope.map, ...rope.spot }) <= 2;
      if (!(by.pack !== undefined && rope.isWithin(by.pack)) && !(near && rope.movable))
        return by.tellCliloc(1019045, by); // I can't reach that.
      by.tellCliloc(1071159, by); // Target the object that you wish to supply with the hitching rope.
      by.pickThen(
        (picked) => {
          const target = picked?.thing;
          if (!target || !rope.exists) return;
          // A Pet Castle's piece (game/features/store-items/index.ts).
          if (
            use<{ supply(target: Thing, rope: Thing, by: Being): boolean }>('store-items')?.supply(
              target,
              rope,
              by,
            )
          )
            return;
          if (!isPost(target)) return;
          if (usesOf(target) >= POST_USES) return by.tellCliloc(1038293); // It looks almost new.
          if (chargesOf(target) <= 0)
            return by.tellCliloc(1071157, undefined, { args: 'hitching post' }); // This ~1_POST~ is damaged and can no longer be used.
          target.set('charges', chargesOf(target) - 1);
          target.set('uses', POST_USES);
          rope.consume(1);
          by.tellCliloc(1071158, undefined, { args: 'hitching post' }); // You have successfully resupplied the ~1_POST~ with the hitching rope.
        },
        undefined,
        { ground: false },
      );
    }

    const tooltip = (post: Thing): readonly TooltipLine[] => [
      { cliloc: 1060584, args: String(usesOf(post)) }, // uses remaining: ~1_val~
      { cliloc: 1071215, args: String(chargesOf(post)) }, // Rechargeable Number: ~1_val~
    ];

    provide('house-hitching-posts', {
      useRope,
      tooltip,
      thingMenu,
    } satisfies HouseHitchingPosts & Record<string, unknown>);
  },
  {
    about:
      "A house's hitching post (Mondain's Legacy): a tinker's replica, locked down, stables a house's pets as an animal trainer does, fifteen stalls of hitching rope at a time, resupplied twice.",
    since: 'ml',
  },
);

const posts = (thing: Thing): HouseHitchingPosts | undefined =>
  thing.engine.service<HouseHitchingPosts>('house-hitching-posts');

export default [
  hitchingPosts,
  item('hitching post', {
    graphic: 0x14e7,
    alsoGraphics: [0x14e8],
    since: 'ml',
    onCreate(post) {
      post.set('cliloc', 1071127); // hitching post (replica)
      post.set('weight', 10);
      post.set('uses', POST_USES);
      post.set('charges', POST_CHARGES);
    },
    tooltip: (post) => posts(post)?.tooltip(post) ?? [],
  }),
  item('hitching rope', {
    graphic: 0x14f8,
    hue: 2418,
    since: 'ml',
    onCreate(rope) {
      rope.set('cliloc', 1071124); // hitching rope
      rope.set('weight', 10);
    },
    onUse: (rope, by) => posts(rope)?.useRope(rope, by),
  }),
];
