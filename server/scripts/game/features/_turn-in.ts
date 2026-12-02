import type { Being, Thing } from '@uojs/server/scripting';
import {
  button,
  confirmSheet,
  confirmThen,
  dataTable,
  item,
  itemBox,
  list,
  live,
  pickFromSheet,
  pickFromThen,
  previews,
  sample,
  text,
  window,
  type ConfirmOptions,
  type Laid,
  type PickFromOptions,
  type Words,
} from '../_ui/index.ts';

/**
 * The windows of a trader who takes things for points and gives rewards for
 * them, shared by the event traders: the Sorcerer's Dungeon's Researcher,
 * Carey of the Treasures of Doom, the Treasures of Khaldun's Researcher, Hal
 * of Kotl City, the Agents of the Crown of Blackthorn's dungeon and Rising
 * Tide's Black Market Merchant.
 *
 * - **The turn-in**: what they carry that may be handed in, each with its
 *   picture (its tooltip as the pointer rests on it), its name and a button,
 *   over pages. One handed in, it is shown again with what is left.
 * - **The rewards**: the points they have, and each reward with its picture,
 *   its name, what it costs and a button, over pages.
 * - **The claim**: a reward chosen is asked about before it is paid for.
 * - **A ring's skill**: the skills a ring may give a bonus to, and the
 *   question whether they are sure (Doom's and Kotl City's rings).
 *
 * Each trader's own checks (who may hand in, how near, what is said) stay in
 * its own script: these draw the windows from plain views and answer with
 * what was pressed. Nothing is kept here of anyone: a window's state lives
 * with the window, and goes when it is answered or its player leaves.
 */

/** A thing that may be handed in, as plain values: its serial (for its tooltip and the answer), picture and name. */
export interface HandIn {
  serial: number;
  graphic: number;
  hue: number;
  name: string;
}

/** A thing as the turn-in shows it. */
export const handIn = (thing: Thing, name: string = thing.name): HandIn => ({
  serial: thing.serial,
  graphic: thing.graphic,
  hue: thing.hue,
  name,
});

/** Everything the turn-in shows. */
export interface TurnInView {
  title: Words;
  /** What is asked, above the list. */
  intro?: Words;
  /** The words on each thing's button: "Turn in", "Sell". */
  verb: string;
  things: readonly HandIn[];
}

/** What the turn-in's buttons stand for: a thing handed in, by its serial, or a page. */
export type TurnInPress = { hand: number } | { page: number };

/** The turn-in, at a page: the things that may be handed in, over pages. */
export function turnInSheet(view: TurnInView, page = 0, kind?: number): Laid<TurnInPress> {
  const box = itemBox(view.things.map((one) => one.graphic));
  return window<TurnInPress>(
    {
      title: view.title,
      width: 380,
      height: 440,
      gap: 'm',
      name: 'turn in',
      ...(kind !== undefined ? { kind } : {}),
    },
    view.intro !== undefined &&
      text(view.intro, typeof view.intro === 'string' ? { wrap: true } : { lines: 2 }),
    list<HandIn, TurnInPress>({
      items: view.things,
      page,
      height: 'grow',
      rowHeight: box[1],
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (one) => [
        item(one.graphic, { box, hue: one.hue, properties: one.serial }),
        text(one.name, { crop: true, width: 'grow' }),
        button<TurnInPress>({ hand: one.serial }, { label: view.verb }),
      ],
      empty: text('Nothing to hand in.', { tone: 'muted' }),
    }),
  );
}

export interface TurnInOptions {
  kind: number;
  title: Words;
  intro?: Words;
  verb: string;
  /** What may be handed in now: nothing, or none, when they may not hand in (the window is not shown). */
  things: () => readonly Thing[] | undefined;
  /** A thing's name on the list: its own if not said. */
  name?: (thing: Thing) => string;
  /** One pressed, as it was shown: true to show the window again with what is left. */
  hand: (thing: Thing) => boolean;
  /** They closed it. */
  closed?: () => void;
}

/** Shows the turn-in, and again with what is left after each one handed in. */
export function showTurnIn(by: Being, options: TurnInOptions): void {
  /** The things as they were last shown: a press is of one of these. */
  let shown: readonly Thing[] = [];
  live<number, TurnInPress>(by, {
    state: 0,
    draw: (page) => {
      const things = options.things();
      if (!things || things.length === 0) return undefined;
      shown = things;
      return turnInSheet(
        {
          title: options.title,
          ...(options.intro !== undefined ? { intro: options.intro } : {}),
          verb: options.verb,
          things: things.map((one) => handIn(one, options.name?.(one))),
        },
        page,
        options.kind,
      );
    },
    answer: ({ pressed }, page) => {
      if ('page' in pressed) return pressed.page;
      const thing = shown.find((one) => one.serial === pressed.hand);
      if (!thing) return void options.closed?.();
      // What was shown may since have left their pack or been changed so that it no longer counts:
      // only what may still be handed in is taken, and the window is shown again with what may.
      const still = options.things();
      if (!still || still.length === 0) return undefined;
      if (!still.some((one) => one.serial === thing.serial)) return page;
      return options.hand(thing) ? page : undefined;
    },
    closed: () => options.closed?.(),
  });
}

// ---- the rewards ------------------------------------------------------------------------------

/** A reward as the list shows it: what it stands for, its picture, its name and what it costs. */
export interface RewardRow<K> {
  key: K;
  graphic: number;
  hue?: number;
  name: Words;
  cost: number;
}

/** Everything the rewards list shows. */
export interface RewardsView<K> {
  title: Words;
  /** The points they have. */
  points: number;
  /** How the points they have are said: "Your points: 12" if not. */
  balance?: string;
  /** The words on each reward's button: "Claim" if not said. */
  verb?: string;
  /** Where each reward's name (the client's words) says more of it: so many lines tall, with a scroll bar. Two lines, and none, if not said. */
  described?: number;
  rewards: readonly RewardRow<K>[];
}

/** What the rewards list's buttons stand for: a reward chosen, by its key, or a page. */
export type RewardsPress<K> = { claim: K } | { page: number };

/** The rewards list, at a page: the points they have, then each reward with its cost, over pages. */
export function rewardsSheet<K>(
  view: RewardsView<K>,
  page = 0,
  kind?: number,
): Laid<RewardsPress<K>> {
  const box = itemBox(view.rewards.map((one) => one.graphic));
  const lines = view.described ?? 2;
  return window<RewardsPress<K>>(
    {
      title: view.title,
      width: 520,
      height: 540,
      gap: 'm',
      name: 'rewards',
      ...(kind !== undefined ? { kind } : {}),
    },
    text(view.balance ?? `Your points: ${view.points.toLocaleString('en')}`, {
      tone: 'gold',
      name: 'points',
    }),
    dataTable<RewardRow<K>, RewardsPress<K>>({
      columns: [
        { width: box[0] + 4 },
        { title: 'Reward' },
        { title: 'Cost', width: 'fit', align: 'end' },
        { width: 'fit' },
      ],
      rows: view.rewards,
      page,
      height: 'grow',
      rowHeight: Math.max(box[1], lines * 18 + 4),
      pager: { turn: (to) => ({ page: to }) },
      cells: (reward) => [
        item(reward.graphic, {
          box,
          ...(reward.hue !== undefined ? { hue: reward.hue } : {}),
        }),
        typeof reward.name === 'string'
          ? text(reward.name, { crop: true, width: 'grow' })
          : text(reward.name, {
              width: 'grow',
              lines,
              ...(view.described !== undefined ? { scroll: true } : {}),
            }),
        text(reward.cost.toLocaleString('en'), {
          ...(view.points < reward.cost ? { tone: 'bad' } : {}),
        }),
        button<RewardsPress<K>>({ claim: reward.key }, { label: view.verb ?? 'Claim' }),
      ],
      empty: text('There are no rewards.', { tone: 'muted' }),
    }),
  );
}

/** Shows the rewards list, over pages, until one is chosen (told to `chosen`) or it is closed. */
export function showRewardsList<K>(
  by: Being,
  options: {
    kind: number;
    /** The list as it is now: nothing to show none. */
    view: () => RewardsView<K> | undefined;
    chosen: (key: K) => void;
  },
): void {
  live<number, RewardsPress<K>>(by, {
    state: 0,
    draw: (page) => {
      const view = options.view();
      return view && rewardsSheet(view, page, options.kind);
    },
    answer: ({ pressed }) => {
      if ('page' in pressed) return pressed.page;
      options.chosen(pressed.claim);
      return undefined;
    },
  });
}

/** The question before a reward is paid for: OKAY claims it. */
export const claimQuestion = (options: {
  kind: number;
  title?: Words;
  text: Words;
  reward: { graphic: number; hue?: number };
}): ConfirmOptions => ({
  title: options.title ?? 'Claim this reward?',
  text: options.text,
  kind: options.kind,
  item: {
    graphic: options.reward.graphic,
    ...(options.reward.hue !== undefined ? { hue: options.reward.hue } : {}),
  },
});

// ---- a ring's skill ---------------------------------------------------------------------------

/** The list of skills a ring may give a bonus to. */
export const ringSkillOptions = (
  skills: readonly string[],
  bonus: number,
  kind: number,
): PickFromOptions<string> => ({
  title: { cliloc: 1155610 }, // Please Choose A Skill
  intro: `The skill the ring will give a bonus of ${bonus} to.`,
  items: skills,
  label: (skill) => skill,
  height: Math.min(440, 130 + skills.length * 28),
  kind,
});

/** The question once a skill is chosen: OKAY puts the bonus on. */
export const ringSkillQuestion = (skill: string, kind: number): ConfirmOptions => ({
  title: skill,
  text: { cliloc: 1155611 }, // Are you sure you wish to apply the selected skill bonus to this item?
  kind,
});

/** Asks which skill a ring is to give a bonus to, and whether they are sure: told the skill once they are. */
export function chooseRingSkill(
  by: Being,
  options: {
    skills: readonly string[];
    bonus: number;
    kinds: readonly [pick: number, sure: number];
    then: (skill: string) => void;
  },
): void {
  pickFromThen(
    by,
    ringSkillOptions(options.skills, options.bonus, options.kinds[0]),
    (skill) =>
      skill !== undefined &&
      void confirmThen(by, ringSkillQuestion(skill, options.kinds[1]), (sure) => {
        if (sure) options.then(skill);
      }),
  );
}

// ---- previews ---------------------------------------------------------------------------------

/** A trader's things for its previews: so many to hand in, named in turn. */
export const sampleHandIns = (count: number, graphics: readonly number[]): HandIn[] =>
  sample.names(count).map((name, i) => ({
    serial: 0x40000100 + i,
    graphic: graphics[i % graphics.length]!,
    hue: 1171,
    name: i === 2 ? `${name}'s exceedingly well wrought blade of the ages` : `${name}'s ward`,
  }));

/**
 * The previews of a trader's turn-in, rewards and claim: two to hand in, a
 * long list's last page, the rewards with few points and with many, and the
 * claim asked of the first reward. Each step leads to the next.
 */
export function tradePreviews<K>(
  name: string,
  options: {
    turnIn?: Omit<TurnInView, 'things'> & { graphics: readonly number[]; kind: number };
    rewards: Omit<RewardsView<K>, 'points' | 'balance'> & {
      kind: number;
      balance?: (points: number) => string;
    };
    claim: (reward: RewardRow<K>) => ConfirmOptions;
    description: string;
    file: string;
  },
): void {
  const { turnIn, rewards } = options;
  const listed = (points: number): RewardsView<K> => {
    const { kind: _kind, balance, ...view } = rewards;
    return { ...view, points, ...(balance ? { balance: balance(points) } : {}) };
  };
  const first = rewards.rewards[0];
  const most = Math.max(0, ...rewards.rewards.map((one) => one.cost));
  previews(
    name,
    {
      ...(turnIn
        ? {
            'two to turn in': {
              draw: () =>
                turnInSheet(
                  { ...turnIn, things: sampleHandIns(2, turnIn.graphics) },
                  0,
                  turnIn.kind,
                ),
              leads: () => 'one left',
            },
            'one left': () =>
              turnInSheet({ ...turnIn, things: sampleHandIns(1, turnIn.graphics) }, 0, turnIn.kind),
            'many, the last page': () =>
              turnInSheet(
                { ...turnIn, things: sampleHandIns(17, turnIn.graphics) },
                9,
                turnIn.kind,
              ),
          }
        : {}),
      'the rewards, few points': {
        draw: () => rewardsSheet(listed(Math.trunc(most / 3)), 0, rewards.kind),
        leads: (pressed) =>
          typeof pressed === 'object' && pressed !== null && 'claim' in pressed
            ? 'the claim asked'
            : undefined,
      },
      'the rewards, points to spare, the last page': () =>
        rewardsSheet(listed(most * 40), 9, rewards.kind),
      ...(first ? { 'the claim asked': () => confirmSheet(options.claim(first)) } : {}),
    },
    { description: options.description, file: options.file },
  );
}

/** The previews of a ring's skill and its question. */
export function ringPreviews(
  name: string,
  options: {
    skills: readonly string[];
    bonus: number;
    kinds: readonly [pick: number, sure: number];
    description: string;
    file: string;
  },
): void {
  previews(
    name,
    {
      'the skills': {
        draw: () =>
          pickFromSheet(ringSkillOptions(options.skills, options.bonus, options.kinds[0]), 0),
        leads: () => 'are they sure',
      },
      'are they sure': () =>
        confirmSheet(ringSkillQuestion(options.skills[0] ?? 'Magery', options.kinds[1])),
    },
    { description: options.description, file: options.file },
  );
}
