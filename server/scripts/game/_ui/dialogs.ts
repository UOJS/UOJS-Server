import { client, type Being, type EraInfo, type EraKey } from '@uojs/server/scripting';
import type { ConfirmOptions, NumberOptions, Step } from './components.ts';
import {
  MOST_WINDOW,
  button,
  column,
  entry,
  image,
  item,
  list,
  grid,
  row,
  spacer,
  swatch,
  text,
  window,
  type Laid,
  type Node,
  type Words,
} from './layout.ts';
import { live, type LiveWindow } from './live.ts';
import type { LookName, Named, ThemeRef } from './theme.ts';
import { tabs } from './widgets.ts';

/**
 * Windows that ask one thing and wait, each in a theme (the shard's if none
 * is said) and each sized to what it says: a notice, an error, a question
 * to type the answer to, a confirmation, a number, a hue, a skill, one of a
 * list. Each has its sheet (`noticeSheet`, ...), which a preview or a window
 * of one's own may draw, and a way to show it and wait (`notice`, ...) or be
 * called back (`noticeThen`, ...).
 */

/** The client's OKAY and CANCEL, as the game's windows say them. */
const OKAY: Words = { cliloc: 1011036 };
const CANCEL: Words = { cliloc: 1011012 };
/** How wide a button's words of the client's are, beside its picture however wide that is: they cannot be measured (OKAY, CANCEL and the like fit on a line). */
export const LABEL_WIDTH = 80;

/** Where and what every dialog is. */
export interface DialogOptions {
  title?: Words;
  theme?: ThemeRef;
  /** How wide: 300 if not said (its height is what is in it). */
  width?: number;
  kind?: number;
  at?: readonly [x: number, y: number];
  /** Taken away after so many seconds if not answered first, as if they had closed it. */
  closeAfter?: number;
}

const shell = (o: DialogOptions) => ({
  ...(o.theme !== undefined ? { theme: o.theme } : {}),
  ...(o.title !== undefined ? { title: o.title } : {}),
  ...(o.kind !== undefined ? { kind: o.kind } : {}),
  ...(o.at !== undefined ? { at: o.at } : {}),
  ...(o.closeAfter !== undefined ? { closeAfter: o.closeAfter } : {}),
  width: o.width ?? 300,
  gap: 'm' as const,
});

/** Words to read: the script's wrapped to the window, or the client's so many lines tall. */
const said = (words: Words, options: { tone?: string; lines?: number } = {}): Node<never> =>
  typeof words === 'string'
    ? text(words, { wrap: true, ...(options.tone !== undefined ? { tone: options.tone } : {}) })
    : text(words, {
        lines: options.lines ?? 3,
        ...(options.tone !== undefined ? { tone: options.tone } : {}),
      });

/**
 * A button in a look with its words beside it, as the dialogs draw theirs:
 * the script's words measured, the client's (which cannot be measured) given
 * `width` (`LABEL_WIDTH`, 80, if not said, room for OKAY, CANCEL and the like).
 */
export const labelledButton = <T>(
  value: T,
  look: Named<LookName>,
  label: Words,
  width: number = LABEL_WIDTH,
): Node<T> =>
  button(value, {
    look,
    label: typeof label === 'string' ? label : text(label, { tone: 'label', width }),
  });
const labelled = labelledButton;

// ---- a notice, an error -----------------------------------------------------------------------

export interface NoticeOptions extends DialogOptions {
  text: Words;
  /** For the client's words: how many lines tall (18 each); 3 if not said. */
  lines?: number;
  /** The button's words: the client's OKAY if not said. */
  okay?: Words;
}

/** Words to read and an OKAY. */
export function noticeSheet(options: NoticeOptions): Laid<'okay'> {
  return window<'okay'>(
    { ...shell(options), name: 'notice' },
    said(options.text, { ...(options.lines !== undefined ? { lines: options.lines } : {}) }),
    row({ justify: 'end', width: 'grow' }, labelled('okay', 'okay', options.okay ?? OKAY)),
  );
}

/**
 * Something gone wrong: a heading in the theme's `bad` tone (its title, if
 * said), the words, and an OKAY. The heading is a line of the client's words,
 * which it draws with a black border, so the tone reads on any frame; the
 * words are in the body's tone, as markup in a colour reads on few frames.
 */
export function errorSheet(options: NoticeOptions): Laid<'okay'> {
  const { title, ...rest } = options;
  return window<'okay'>(
    { ...shell(rest), name: 'error' },
    title !== undefined && text(title, { tone: 'bad', name: 'heading' }),
    said(options.text, options.lines !== undefined ? { lines: options.lines } : {}),
    row({ justify: 'end', width: 'grow' }, labelled('okay', 'okay', options.okay ?? OKAY)),
  );
}

const shown = <T>(
  sheet: Laid<T>,
  who: Being,
  then: (pressed: T | undefined) => void,
): (() => void) => sheet.showThen(who, (answer) => then(answer?.pressed));

/** Tells them something, and waits until they have read it (or closed it). */
export function notice(who: Being, options: NoticeOptions): Promise<void> {
  return new Promise((resolve) => void noticeThen(who, options, () => resolve()));
}
export function noticeThen(who: Being, options: NoticeOptions, then: () => void): () => void {
  return shown(noticeSheet(options), who, () => then());
}

/** Tells them something went wrong, and waits until they have read it. */
export function error(who: Being, options: NoticeOptions): Promise<void> {
  return new Promise((resolve) => void errorThen(who, options, () => resolve()));
}
export function errorThen(who: Being, options: NoticeOptions, then: () => void): () => void {
  return shown(errorSheet(options), who, () => then());
}

// ---- a question to type the answer to ---------------------------------------------------------

export interface AskOptions extends DialogOptions {
  /** What is asked. */
  text?: Words;
  lines?: number;
  /** What is in the box to begin with. */
  value?: string;
  /** The most letters they may type. */
  limit?: number;
}

/** What is asked, a box to type in (`'answer'`), OKAY and CANCEL: its buttons stand for true and false. */
export function askSheet(options: AskOptions): Laid<boolean> {
  return window<boolean>(
    { ...shell(options), name: 'ask' },
    options.text !== undefined &&
      said(options.text, { ...(options.lines !== undefined ? { lines: options.lines } : {}) }),
    entry('answer', {
      ...(options.value !== undefined ? { value: options.value } : {}),
      ...(options.limit !== undefined ? { limit: options.limit } : {}),
    }),
    row(
      { justify: 'between', width: 'grow' },
      labelled(true, 'okay', OKAY),
      labelled(false, 'cancel', CANCEL),
    ),
  );
}

/** Asks them to type something, and waits: what they typed with OKAY, or nothing if they cancelled or closed it. */
export function ask(who: Being, options: AskOptions): Promise<string | undefined> {
  return new Promise((resolve) => void askThen(who, options, resolve));
}
export function askThen(
  who: Being,
  options: AskOptions,
  then: (typed: string | undefined) => void,
): () => void {
  return askSheet(options).showThen(who, (answer) =>
    then(answer?.pressed === true ? answer.typed('answer') : undefined),
  );
}

// ---- a confirmation, a number, in a theme -----------------------------------------------------

/**
 * A confirmation in a theme (`confirmSheet` with a `theme`; the shard's if
 * none is said): the picture of what it is about beside the words, OKAY and
 * CANCEL below (or its `yes` and `no`), side by side or, with `stack`, one
 * above the other, sized to the words, 320 wide unless `width` says. Its
 * buttons stand for true and false.
 */
export function confirmDialog(options: ConfirmOptions): Laid<boolean> {
  const about = options.item;
  return window<boolean>(
    {
      ...shell({ ...options, width: options.width ?? 320 }),
      name: 'confirm',
    },
    row(
      { gap: 'l', align: 'start', width: 'grow', name: 'question' },
      about &&
        item(about.graphic, {
          box: [56, 56],
          ...(about.hue !== undefined ? { hue: about.hue } : {}),
        }),
      column({ grow: 1 }, said(options.text)),
    ),
    options.stack
      ? column(
          { gap: 's', name: 'answers' },
          labelled(true, 'okay', options.yes ?? OKAY),
          labelled(false, 'cancel', options.no ?? CANCEL),
        )
      : row(
          { justify: 'between', width: 'grow' },
          labelled(true, 'okay', options.yes ?? OKAY),
          labelled(false, 'cancel', options.no ?? CANCEL),
        ),
  );
}

/** The number picker in a theme (`pickNumber` with a `theme`): the number, its least and most, the steps, a box to type it in if asked, and OKAY. */
export function numberDialog(
  options: NumberOptions & { theme: ThemeRef },
  value: number,
  { min, max }: { min: number; max: number },
): Laid<Step> {
  const steps: readonly [Step, string][] = [
    ['least', '<<'],
    ['less', '<'],
    ['more', '>'],
    ['most', '>>'],
  ];
  return window<Step>(
    { ...shell({ ...options, width: 260 }), name: 'number' },
    row(
      { gap: 'm', align: 'center' },
      text(`${value}`, { tone: 'gold', size: 'big', name: 'value' }),
      text(`(${min} - ${max})`, { tone: 'muted' }),
    ),
    row(
      { gap: 'm', name: 'steps' },
      steps.map(([step, words]) => button(step, { look: 'small', label: words, gap: 'xs' })),
    ),
    options.entry !== undefined && entry(options.entry, { value: String(value) }),
    row({ justify: 'end', width: 'grow' }, labelled('done' as Step, 'okay', OKAY)),
  );
}

// ---- one of a list ----------------------------------------------------------------------------

/** The most a list to pick from is tall unless its height is said: longer lists go over pages. */
export const PICK_MOST_HEIGHT = 400;

/** What a list to pick from stands for: one picked (by its place in the list), or a page to turn to. */
export type PickPress = { picked: number } | { page: number };

export interface PickFromOptions<I> extends DialogOptions {
  /** What is asked, above the list (the title is above it): on every page. */
  intro?: Words;
  /** For the client's words in `intro`: how many lines tall (18 each); 1 if not said. */
  introLines?: number;
  items: readonly I[];
  /** Its words. */
  label: (item: I, index: number) => Words;
  /** The picture of an item beside it. */
  picture?: (item: I, index: number) => { graphic: number; hue?: number } | undefined;
  /** The one in force, lit. */
  now?: I;
  /** How tall: as tall as its list, up to 400, if not said; as many to a page as fit. */
  height?: number;
  /** Shown when there is nothing to pick. */
  empty?: Words;
}

/** A list to pick one from, what is asked above it if said, over pages, as many as fit; a name too long for the window cut short. */
export function pickFromSheet<I>(options: PickFromOptions<I>, page: number): Laid<PickPress> {
  return window<PickPress>(
    {
      ...shell(options),
      // As tall as the list, or the most it may be, paged there.
      ...(options.height !== undefined
        ? { height: options.height }
        : { most: [MOST_WINDOW[0], PICK_MOST_HEIGHT] as const }),
      name: 'pick from',
    },
    options.intro !== undefined && said(options.intro, { lines: options.introLines ?? 1 }),
    list<I, PickPress>({
      items: options.items,
      page,
      height: 'grow',
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (one, i) => {
        const lit = options.now !== undefined && one === options.now;
        const picture = options.picture?.(one, i);
        const label = options.label(one, i);
        const tone = lit ? 'lit' : 'label';
        return [
          picture &&
            item(picture.graphic, {
              box: [44, 24],
              ...(picture.hue !== undefined ? { hue: picture.hue } : {}),
            }),
          // The script's words take the room left, cut short with "…" where they are longer.
          button<PickPress>(
            { picked: i },
            typeof label === 'string'
              ? {
                  look: lit ? 'lit' : 'pick',
                  label: text(label, { tone, crop: true, width: 'grow' }),
                  width: 'grow',
                }
              : { look: lit ? 'lit' : 'pick', labelTone: tone, label, width: 200 },
          ),
        ];
      },
      ...(options.empty !== undefined
        ? { empty: said(options.empty, { tone: 'muted', lines: 1 }) }
        : {}),
    }),
  );
}

/** A window of pages, answered with one of a list: called back with it, or with nothing if they close it. */
function pickLive<I, P>(
  who: Being,
  draw: (page: number) => Laid<P>,
  read: (pressed: P) => { page: number } | { picked: I },
  then: (picked: I | undefined) => void,
): LiveWindow<number> {
  return live<number, P>(who, {
    state: 0,
    draw,
    answer: ({ pressed }) => {
      const got = read(pressed);
      if ('page' in got) return got.page;
      then(got.picked);
      return undefined;
    },
    closed: () => then(undefined),
  });
}

/** Asks them to pick one of a list, and waits: the one picked, or nothing if they close it. */
export function pickFrom<I>(who: Being, options: PickFromOptions<I>): Promise<I | undefined> {
  return new Promise((resolve) => void pickFromThen(who, options, resolve));
}
export function pickFromThen<I>(
  who: Being,
  options: PickFromOptions<I>,
  then: (picked: I | undefined) => void,
): LiveWindow<number> {
  return pickLive<I, PickPress>(
    who,
    (page) => pickFromSheet(options, page),
    (pressed) => ('page' in pressed ? pressed : { picked: options.items[pressed.picked] as I }),
    then,
  );
}

// ---- a hue ------------------------------------------------------------------------------------

/** What a hue picker stands for: a hue picked, or a page to turn to. */
export type HuePress = { hue: number } | { page: number };

export interface HueOptions extends DialogOptions {
  /** The hues to choose from. */
  hues: readonly number[];
  /** The one in force, lit. */
  now?: number;
  /** How many across: 5 if not said. */
  columns?: number;
  /** How tall: 380 if not said; as many rows to a page as fit. */
  height?: number;
  /** The item each is shown on: the theme's `swatch` if not said. */
  swatch?: number;
}

/** A hue as the client's hues are numbered: `0x0481`. */
export const hueName = (hue: number): string =>
  `0x${hue.toString(16).toUpperCase().padStart(4, '0')}`;

/** Hues to choose from, each on an item in its hue with its number below, over pages. */
export function hueSheet(options: HueOptions, page: number): Laid<HuePress> {
  const across = Math.max(1, options.columns ?? 5);
  const rows: number[][] = [];
  for (let i = 0; i < options.hues.length; i += across)
    rows.push(options.hues.slice(i, i + across));
  return window<HuePress>(
    {
      ...shell({ ...options, width: options.width ?? 360 }),
      height: options.height ?? 380,
      name: 'hues',
    },
    list<number[], HuePress>({
      items: rows,
      page,
      height: 'grow',
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (hues) =>
        row<HuePress>(
          { gap: 'm' },
          hues.map((hue) => {
            const lit = hue === options.now;
            return column<HuePress>(
              { align: 'center', gap: 'xs', width: 56, name: 'swatch' },
              swatchItem(options.swatch, hue),
              button<HuePress>(
                { hue },
                {
                  look: lit ? 'lit' : 'small',
                  label: text(hueName(hue), { size: 'small', tone: lit ? 'lit' : 'label' }),
                  gap: 'xs',
                },
              ),
            );
          }),
        ),
    }),
  );
}

/** An item in a hue: the one said, or the theme's swatch. */
const swatchItem = (graphic: number | undefined, hue: number): Node<never> =>
  graphic !== undefined ? item(graphic, { hue, box: [44, 32] }) : swatch(hue, { box: [44, 32] });

/** Asks them to pick a hue, and waits: the hue, or nothing if they close it. */
export function pickHue(who: Being, options: HueOptions): Promise<number | undefined> {
  return new Promise((resolve) => void pickHueThen(who, options, resolve));
}
export function pickHueThen(
  who: Being,
  options: HueOptions,
  then: (hue: number | undefined) => void,
): LiveWindow<number> {
  return pickLive<number, HuePress>(
    who,
    (page) => hueSheet(options, page),
    (pressed) => ('page' in pressed ? pressed : { picked: pressed.hue }),
    then,
  );
}

// ---- a skill ----------------------------------------------------------------------------------

/** The skills in the groups the client's skill window has them in. */
export const SKILL_GROUPS: readonly { title: string; skills: readonly string[] }[] = [
  {
    title: 'Miscellaneous',
    skills: [
      'Arms Lore',
      'Begging',
      'Camping',
      'Cartography',
      'Forensic Evaluation',
      'Item Identification',
      'Taste Identification',
    ],
  },
  {
    title: 'Combat',
    skills: [
      'Anatomy',
      'Archery',
      'Fencing',
      'Focus',
      'Healing',
      'Mace Fighting',
      'Parrying',
      'Swordsmanship',
      'Tactics',
      'Throwing',
      'Wrestling',
    ],
  },
  {
    title: 'Trade Skills',
    skills: [
      'Alchemy',
      'Blacksmithy',
      'Bowcraft and Fletching',
      'Carpentry',
      'Cooking',
      'Fishing',
      'Imbuing',
      'Inscription',
      'Lumberjacking',
      'Mining',
      'Tailoring',
      'Tinkering',
    ],
  },
  {
    title: 'Magical',
    skills: [
      'Bushido',
      'Chivalry',
      'Evaluating Intelligence',
      'Magery',
      'Meditation',
      'Mysticism',
      'Necromancy',
      'Ninjitsu',
      'Resisting Spells',
      'Spellweaving',
      'Spirit Speak',
    ],
  },
  {
    title: 'Wilderness',
    skills: ['Animal Lore', 'Animal Taming', 'Herding', 'Tracking', 'Veterinary'],
  },
  {
    title: 'Thieving',
    skills: [
      'Detecting Hidden',
      'Hiding',
      'Lockpicking',
      'Poisoning',
      'Remove Trap',
      'Snooping',
      'Stealing',
      'Stealth',
    ],
  },
  {
    title: 'Bardic',
    skills: ['Discordance', 'Musicianship', 'Peacemaking', 'Provocation'],
  },
];

/**
 * The skills each expansion from Age of Shadows on brought, by the era that
 * brought it: those before it (Alchemy to Remove Trap, the client's first 49)
 * are every era's.
 */
export const SKILLS_SINCE: Readonly<Record<string, EraKey>> = {
  Necromancy: 'aos',
  Focus: 'aos',
  Chivalry: 'aos',
  Bushido: 'se',
  Ninjitsu: 'se',
  Spellweaving: 'ml',
  Mysticism: 'sa',
  Imbuing: 'sa',
  Throwing: 'sa',
};

/** The client's skills a world of an era has, in the client's order. */
export function skillsOfEra(era: Pick<EraInfo, 'atLeast'>): string[] {
  return client.skills.filter((skill) => {
    const since = SKILLS_SINCE[skill];
    return since === undefined || era.atLeast(since);
  });
}

/** How the world's era is found, for a skill picker drawn with no one to show it to (a preview): the `windows` system's. */
let worldEra: (() => Pick<EraInfo, 'atLeast'> | undefined) | undefined;

/** Says how the world's era is found; nothing to offer every skill of the client's where none is said. */
export function useWorldEra(find: (() => Pick<EraInfo, 'atLeast'> | undefined) | undefined): void {
  worldEra = find;
}

export interface SkillOptions extends DialogOptions {
  /** The skills offered: those of the world's era if not said (every one of the client's where the era is not known). */
  skills?: readonly string[];
  /** How they are grouped, a tab each: the client's skill window's groups if not said; any not in a group are under Other. */
  groups?: readonly { title: string; skills: readonly string[] }[];
  /** The one in force, lit. */
  now?: string;
  /** How many columns of skills: 2 if not said. */
  columns?: number;
}

/** The groups of a skill picker: those with any of the skills offered, each with only those, and Other for the rest. */
export function skillGroups(options: SkillOptions): { title: string; skills: string[] }[] {
  const era = options.skills === undefined ? worldEra?.() : undefined;
  const offered = options.skills ?? (era ? skillsOfEra(era) : client.skills);
  const offeredSet = new Set(offered);
  const grouped = (options.groups ?? SKILL_GROUPS).map((group) => ({
    title: group.title,
    skills: group.skills.filter((skill) => offeredSet.has(skill)),
  }));
  const placed = new Set(grouped.flatMap((group) => group.skills));
  const other = offered.filter((skill) => !placed.has(skill));
  return [...grouped, ...(other.length > 0 ? [{ title: 'Other', skills: [...other] }] : [])].filter(
    (group) => group.skills.length > 0,
  );
}

/** Skills to choose from, a tab for each group down the left, each skill a button that picks it. */
export function skillSheet(options: SkillOptions): Laid<string> {
  const columns = Math.max(1, options.columns ?? 2);
  return window<string>(
    { ...shell({ ...options, width: options.width ?? 520 }), name: 'skills' },
    tabs<string>({
      side: 'left',
      tabs: skillGroups(options).map((group) => ({
        title: group.title,
        body: grid<string>(
          {
            columns: Array.from({ length: columns }, () => ({ share: 1 })),
            gaps: ['l', 's'],
            width: 'grow',
            name: 'skills',
          },
          group.skills.map((skill) => {
            const lit = skill === options.now;
            return button(skill, {
              look: lit ? 'lit' : 'pick',
              labelTone: lit ? 'lit' : 'label',
              label: skill,
            });
          }),
        ),
      })),
    }),
  );
}

/** Asks them to pick a skill, and waits: its name, or nothing if they close it. The skills of their world's era unless `skills` says. */
export function pickSkill(who: Being, options: SkillOptions = {}): Promise<string | undefined> {
  return new Promise((resolve) => void pickSkillThen(who, options, resolve));
}
export function pickSkillThen(
  who: Being,
  options: SkillOptions,
  then: (skill: string | undefined) => void,
): () => void {
  const skills = options.skills ?? skillsOfEra(who.engine.era);
  return skillSheet({ ...options, skills }).showThen(who, (answer) => then(answer?.pressed));
}

// ---- which way it faces -----------------------------------------------------------------------

/** A way something may face: what it stands for, its words, and the item it would be that way. */
export interface Facing<V> {
  value: V;
  label: Words;
  item?: { graphic: number; hue?: number };
}

/** South and East, in the client's words: the ways offered if none are said. */
export const SOUTH_EAST: readonly Facing<'south' | 'east'>[] = [
  { value: 'south', label: { cliloc: 1075386 } }, // South
  { value: 'east', label: { cliloc: 1075387 } }, // East
];

export interface FacingOptions<V> extends DialogOptions {
  /** The ways it may face: South and East (`SOUTH_EAST`) if not said. */
  facings?: readonly Facing<V>[];
  /** What is asked, below the title. */
  text?: Words;
}

/**
 * Which way something is to face, in a theme: each way a button with its
 * words, below the item it would be where any has one, side by side. The
 * title is the client's "Choose a Facing:" unless said.
 */
export function facingDialog<V = 'south' | 'east'>(options: FacingOptions<V>): Laid<V> {
  const facings = options.facings ?? (SOUTH_EAST as unknown as readonly Facing<V>[]);
  const pictured = facings.some((one) => one.item !== undefined);
  const choice = (one: Facing<V>): Node<V> => labelled(one.value, 'pick', one.label);
  return window<V>(
    {
      ...shell({
        ...options,
        title: options.title ?? { cliloc: 1154194 }, // Choose a Facing:
        width: options.width ?? (pictured ? Math.max(240, 120 * facings.length + 40) : 240),
      }),
      name: 'facing',
    },
    options.text !== undefined && said(options.text, { lines: 2 }),
    pictured
      ? row<V>(
          { gap: 'l', justify: 'center', width: 'grow', name: 'facings' },
          facings.map((one) =>
            column<V>(
              { align: 'center', gap: 's', width: 120 },
              one.item
                ? item(one.item.graphic, {
                    box: [80, 80],
                    ...(one.item.hue !== undefined ? { hue: one.item.hue } : {}),
                  })
                : spacer({ height: 80 }),
              choice(one),
            ),
          ),
        )
      : column<V>({ gap: 's', name: 'facings' }, facings.map(choice)),
  );
}

/** Asks which way something is to face, and waits: the way chosen, or nothing if they close it. */
export function pickFacing<V = 'south' | 'east'>(
  who: Being,
  options: FacingOptions<V> = {},
): Promise<V | undefined> {
  return new Promise((resolve) => void pickFacingThen(who, options, resolve));
}
export function pickFacingThen<V = 'south' | 'east'>(
  who: Being,
  options: FacingOptions<V>,
  then: (way: V | undefined) => void,
): () => void {
  return facingDialog<V>(options).showThen(who, (answer) => then(answer?.pressed));
}

// ---- one of many pictures ---------------------------------------------------------------------

/** A picture to pick: an item's, or one of the client's pictures for windows. */
export type PictureOf = { item: number; hue?: number } | { gump: number; hue?: number };

export interface PictureOptions<I> extends DialogOptions {
  items: readonly I[];
  /** Its picture. */
  picture: (item: I, index: number) => PictureOf;
  /** Its words, beside its button below it: none if not said (the button is then a small one). */
  label?: (item: I, index: number) => Words;
  /** The one in force, lit. */
  now?: I;
  /** How many across: 4 if not said. */
  columns?: number;
  /** How big each picture's box is: 64 by 64 if not said. */
  box?: readonly [width: number, height: number];
  /** How tall: 420 if not said; as many rows to a page as fit. */
  height?: number;
  /** Shown when there is nothing to pick. */
  empty?: Words;
}

/** A picture in a box of a size: an item's drawn pixels in the box's centre, or a picture centred in it. */
function pictureIn(of: PictureOf, box: readonly [number, number]): Node<never> {
  if ('item' in of) return item(of.item, { box, ...(of.hue !== undefined ? { hue: of.hue } : {}) });
  return row(
    { width: box[0], height: box[1], align: 'center', justify: 'center' },
    image(of.gump, of.hue !== undefined ? { hue: of.hue } : {}),
  );
}

/** Pictures to pick one from, in rows over pages the server turns, each with its button (and words) below it. */
export function pictureSheet<I>(options: PictureOptions<I>, page: number): Laid<PickPress> {
  const across = Math.max(1, options.columns ?? 4);
  const box = options.box ?? [64, 64];
  const cell = Math.max(box[0], 88);
  const rows: { one: I; index: number }[][] = [];
  options.items.forEach((one, index) => {
    if (index % across === 0) rows.push([]);
    rows[rows.length - 1]?.push({ one, index });
  });
  return window<PickPress>(
    {
      // As wide as its rows in the theme's frame, unless said.
      ...shell(options),
      width: options.width ?? 'fit',
      height: options.height ?? 420,
      name: 'pictures',
    },
    list<{ one: I; index: number }[], PickPress>({
      items: rows,
      page,
      height: 'grow',
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (cells) =>
        row<PickPress>(
          { gap: 'm' },
          cells.map(({ one, index }) => {
            const lit = options.now !== undefined && one === options.now;
            const label = options.label?.(one, index);
            const tone = lit ? 'lit' : 'label';
            return column<PickPress>(
              { align: 'center', gap: 'xs', width: cell, name: 'picture' },
              pictureIn(options.picture(one, index), box),
              button<PickPress>(
                { picked: index },
                label === undefined
                  ? { look: lit ? 'lit' : 'small' }
                  : {
                      look: lit ? 'lit' : 'pick',
                      label:
                        typeof label === 'string'
                          ? text(label, { crop: true, width: cell - 33, tone })
                          : text(label, { width: cell - 33, tone }),
                    },
              ),
            );
          }),
        ),
      ...(options.empty !== undefined
        ? { empty: said(options.empty, { tone: 'muted', lines: 1 }) }
        : {}),
    }),
  );
}

/** Asks them to pick one of many pictures, over pages, and waits: the one picked, or nothing if they close it. */
export function pickPicture<I>(who: Being, options: PictureOptions<I>): Promise<I | undefined> {
  return new Promise((resolve) => void pickPictureThen(who, options, resolve));
}
export function pickPictureThen<I>(
  who: Being,
  options: PictureOptions<I>,
  then: (picked: I | undefined) => void,
): LiveWindow<number> {
  return pickLive<I, PickPress>(
    who,
    (page) => pictureSheet(options, page),
    (pressed) => ('page' in pressed ? pressed : { picked: options.items[pressed.picked] as I }),
    then,
  );
}
