import { art } from '@uojs/server/scripting';
import { Sheet, classicConfirm, previews, sample, windowKind } from '../_ui/index.ts';

/**
 * The game's crafting window, as the client draws it: one window of 530 by
 * 497 with CATEGORIES down its left, SELECTIONS (a group's things, the last
 * ten made, or the materials to choose among) on its right, NOTICES under
 * them, and the trade's buttons along its foot; and the window of one thing
 * by itself (ITEM, MATERIALS, OTHER), with BACK, MAKE MAX, MAKE NUMBER and
 * MAKE NOW. Both are drawn from plain views.
 *
 * Their buttons keep the game's own numbers, which players' macros press:
 * a button's number is one more than its sort plus seven times its place
 * (`buttonId`): the sort a group (0), a thing made (1) or shown (2), one of
 * the last ten made (3) or shown (4), a material chosen (5), or one of the
 * trade's own buttons (6, by its place: the material to choose 0, SMELT ITEM
 * 1, MAKE LAST 2, LAST TEN 3, DO NOT COLOR 4, REPAIR ITEM 5, the maker's
 * mark 6, the second material 7, ENHANCE ITEM 8, ALTER ITEM 9, the quest
 * items 10, CANCEL MAKE 11). EXIT is 0, which closes the window. On the
 * window of one thing BACK is 0 (closing it goes back too), MAKE NOW 1, MAKE
 * NUMBER 2 and MAKE MAX 3.
 */

/** One kind for the trade's windows: the window of one thing takes the place of the trade's, and back. */
export const TRADE_WINDOW = windowKind(0x7dc0, import.meta.url, "a trade's menu");

/** The game's number for a button of the crafting window: of a sort, at a place. */
export const buttonId = (sort: number, index: number): number => 1 + sort + index * 7;

/** The client's words' colour on these windows, and the colour of its plain labels. */
const LABEL_COLOR = 0x7fff;
const LABEL_HUE = 0x480;
/** The grey of MAKE NOW for a thing not learnt, and the red of what says so. */
const GREY_COLOR = 0x3def;
const RED_COLOR = 0x6400;

/** From Stygian Abyss, the things being made one after another: so many tried of so many. */
export interface Making {
  done: number;
  total: number;
}

/** A material to work in, as the window shows it: the client's words for it ("IRON (~1_AMT~)"), and how much of it is carried. */
export interface MaterialLine {
  cliloc: number;
  count: number;
}

/** A name on the window: the client's words for it, by number, or words of the game's where the client has none. */
export type CraftWords = number | string;

/** What the right of the window shows: a group's things, the last ten made, the materials of one of the trade's sorts, or nothing. */
export type Selections =
  | { kind: 'group'; items: readonly CraftWords[] }
  | { kind: 'last ten'; items: readonly CraftWords[] }
  | {
      kind: 'materials';
      /** The first of the trade's sorts (0) or the second (1). */
      slot: 0 | 1;
      choices: readonly MaterialLine[];
      /** DO NOT COLOR, where it is offered (from Age of Shadows): whether it is on. */
      doNotColor?: boolean;
    }
  | undefined;

/** What the crafting window shows. */
export interface CraftView {
  /** The trade's title: the client's words, or its name. */
  title: number | string;
  /** Its groups: the client's words, or the game's own where the client has none. */
  groups: readonly CraftWords[];
  selections: Selections;
  /** The materials worked in now, one for each sort the trade works (at most two). */
  materials: readonly MaterialLine[];
  /** Whether what is made keeps its own colour (DO NOT COLOR on), shown by a star before the material. */
  doNotColor: boolean;
  repair: boolean;
  smelt: boolean;
  /** The maker's mark, where the trade lets it be chosen: MARK ITEM (0), DO NOT MARK (1) or PROMPT FOR MARK (2). */
  mark?: 0 | 1 | 2;
  enhance: boolean;
  alter: boolean;
  /** Whether what is made is made as quest items, where that is offered. */
  questItems?: boolean;
  /** From Stygian Abyss, CANCEL MAKE and how far a making has gone. */
  making?: Making;
  /** What the window says under NOTICES: the client's words, or words of the game's. */
  notice?: number | string;
}

/** What the crafting window's buttons stand for. */
export type CraftPress =
  | { group: number }
  | { make: number }
  | { details: number }
  | { makeRecent: number }
  | { detailsRecent: number }
  | { material: number }
  | { choose: 0 | 1 }
  | 'exit'
  | 'smelt'
  | 'make last'
  | 'last ten'
  | 'do not color'
  | 'repair'
  | 'mark'
  | 'enhance'
  | 'alter'
  | 'quest item'
  | 'cancel make';

/** A list of so many things down SELECTIONS, ten to a page of the client's own, with its page turns. */
function selectionList(
  sheet: Sheet<CraftPress>,
  items: readonly CraftWords[],
  make: (i: number) => CraftPress,
  details: (i: number) => CraftPress,
  [makeSort, detailsSort]: readonly [number, number],
): void {
  for (let i = 0; i < items.length; i++) {
    const index = i % 10;
    if (index === 0) {
      if (i > 0)
        sheet
          .turn(370, 260, i / 10 + 1, [4005, 4007])
          .cliloc(405, 263, 100, 18, 1044045, LABEL_COLOR); // NEXT PAGE
      sheet.page(i / 10 + 1);
      if (i > 0)
        sheet.turn(220, 260, i / 10, [4014, 4015]).cliloc(255, 263, 100, 18, 1044044, LABEL_COLOR); // PREV PAGE
    }
    const y = 60 + index * 20;
    const name = items[i]!;
    sheet.button(220, y, make(i), [4005, 4007], { id: buttonId(makeSort, i) });
    // The client's words for it, a little lower as the client sets them; or the game's own.
    if (typeof name === 'number') sheet.cliloc(255, y + 3, 220, 18, name, LABEL_COLOR);
    else sheet.text(255, y, name, LABEL_HUE);
    sheet.button(480, y, details(i), [4011, 4012], { id: buttonId(detailsSort, i) });
  }
}

/**
 * The crafting window: as the game's, at 40 across and down, CATEGORIES with
 * LAST TEN first, SELECTIONS, NOTICES, and the trade's buttons each where
 * the game has it (only those the trade has).
 */
export function craftSheet(view: CraftView): Sheet<CraftPress> {
  const sheet = new Sheet<CraftPress>({
    width: 530,
    height: 497,
    kind: TRADE_WINDOW,
    at: [40, 40],
  });
  sheet
    .tiled(10, 10, 510, 22, 2624)
    .tiled(10, 292, 150, 45, 2624)
    .tiled(165, 292, 355, 45, 2624)
    .tiled(10, 342, 510, 145, 2624)
    .tiled(10, 37, 200, 250, 2624)
    .tiled(215, 37, 305, 250, 2624)
    .alpha(10, 10, 510, 477);
  if (typeof view.title === 'number') sheet.cliloc(10, 12, 510, 20, view.title, LABEL_COLOR);
  else sheet.html(10, 12, 510, 20, view.title);
  sheet
    .cliloc(10, 37, 200, 22, 1044010, LABEL_COLOR) // <CENTER>CATEGORIES</CENTER>
    .cliloc(215, 37, 305, 22, 1044011, LABEL_COLOR) // <CENTER>SELECTIONS</CENTER>
    .cliloc(10, 302, 150, 25, 1044012, LABEL_COLOR) // <CENTER>NOTICES</CENTER>
    .button(15, 442, 'exit', [4017, 4019], { id: 0 })
    .cliloc(50, 445, 150, 18, 1011441, LABEL_COLOR); // EXIT
  if (view.making)
    sheet
      .button(115, 442, 'cancel make', [4017, 4019], { id: buttonId(6, 11) })
      .cliloc(150, 445, 150, 18, 1112698, LABEL_COLOR); // CANCEL MAKE
  if (view.repair)
    sheet
      .button(270, 342, 'repair', [4005, 4007], { id: buttonId(6, 5) })
      .cliloc(305, 345, 150, 18, 1044260, LABEL_COLOR); // REPAIR ITEM
  if (view.mark !== undefined)
    sheet
      .button(270, 362, 'mark', [4005, 4007], { id: buttonId(6, 6) })
      .cliloc(305, 365, 150, 18, 1044017 + view.mark, LABEL_COLOR); // MARK ITEM, DO NOT MARK, PROMPT FOR MARK
  if (view.enhance)
    sheet
      .button(270, 382, 'enhance', [4005, 4007], { id: buttonId(6, 8) })
      .cliloc(305, 385, 150, 18, 1061001, LABEL_COLOR); // ENHANCE ITEM
  if (view.alter)
    sheet
      .button(270, 402, 'alter', [4005, 4007], { id: buttonId(6, 9) })
      .cliloc(304, 405, 250, 18, 1094726, LABEL_COLOR); // ALTER ITEM (GARGOYLE)
  if (view.questItems !== undefined)
    sheet
      .button(270, 422, 'quest item', [4005, 4007], { id: buttonId(6, 10) })
      .cliloc(305, 425, 150, 18, view.questItems ? 1112534 : 1112533, LABEL_COLOR); // QUEST ITEM / NON QUEST ITEM
  sheet
    .button(270, 442, 'make last', [4005, 4007], { id: buttonId(6, 2) })
    .cliloc(305, 445, 150, 18, 1044013, LABEL_COLOR); // MAKE LAST
  if (view.making)
    sheet.cliloc(270, 468, 150, 18, 1079443, {
      args: `${view.making.done}\t${view.making.total}`,
      color: LABEL_COLOR,
    }); // ~1_DONE~/~2_TOTAL~ COMPLETED
  if (view.smelt)
    sheet
      .button(15, 342, 'smelt', [4005, 4007], { id: buttonId(6, 1) })
      .cliloc(50, 345, 150, 18, 1044259, LABEL_COLOR); // SMELT ITEM
  if (typeof view.notice === 'number' && view.notice > 0)
    sheet.cliloc(170, 295, 350, 40, view.notice, LABEL_COLOR);
  else if (typeof view.notice === 'string')
    sheet.html(170, 295, 350, 40, `<BASEFONT COLOR=#FFFFFF>${view.notice}</BASEFONT>`);
  // The materials worked in now: the first sort's, then the second's, a star before one whose colour is not taken.
  view.materials.slice(0, 2).forEach((material, slot) => {
    const y = slot === 0 ? 362 : 382;
    sheet.button(15, y, { choose: slot as 0 | 1 }, [4005, 4007], {
      id: buttonId(6, slot === 0 ? 0 : 7),
    });
    const star = view.doNotColor && slot === 0;
    if (star) sheet.text(50, y + 3, '*', LABEL_HUE);
    sheet.cliloc(50 + (star ? 13 : 0), y + 3, 250, 18, material.cliloc, {
      args: String(material.count),
      color: LABEL_COLOR,
    });
  });
  // CATEGORIES: LAST TEN, then each group.
  sheet
    .button(15, 60, 'last ten', [4005, 4007], { id: buttonId(6, 3) })
    .cliloc(50, 63, 150, 18, 1044014, LABEL_COLOR); // LAST TEN
  view.groups.forEach((group, i) => {
    sheet.button(15, 80 + i * 20, { group: i }, [4005, 4007], { id: buttonId(0, i) });
    if (typeof group === 'number') sheet.cliloc(50, 83 + i * 20, 150, 18, group, LABEL_COLOR);
    else sheet.text(50, 80 + i * 20, group, LABEL_HUE);
  });
  // SELECTIONS.
  const shown = view.selections;
  if (shown?.kind === 'materials')
    for (let i = 0; i < shown.choices.length; i++) {
      const index = i % 10;
      if (index === 0) {
        if (i > 0) sheet.turn(485, 290, i / 10 + 1, [4005, 4007]);
        sheet.page(i / 10 + 1);
        if (i > 0) sheet.turn(455, 290, i / 10, [4014, 4015]);
        if (shown.doNotColor !== undefined)
          sheet
            .button(220, 260, 'do not color', [4005, 4007], { id: buttonId(6, 4) })
            .cliloc(255, 260, 200, 18, shown.doNotColor ? 1061590 : 1061591, LABEL_COLOR); // USE MATERIAL COLOR / DO NOT COLOR
      }
      const choice = shown.choices[i]!;
      sheet
        .button(220, 60 + index * 20, { material: i }, [4005, 4007], { id: buttonId(5, i) })
        .cliloc(255, 63 + index * 20, 250, 18, choice.cliloc, {
          args: String(choice.count),
          color: LABEL_COLOR,
        });
    }
  else if (shown?.kind === 'last ten') {
    if (shown.items.length === 0) sheet.cliloc(230, 62, 200, 22, 1044165, LABEL_COLOR); // You haven't made anything yet.
    selectionList(
      sheet,
      shown.items,
      (i) => ({ makeRecent: i }),
      (i) => ({ detailsRecent: i }),
      [3, 4],
    );
  } else if (shown?.kind === 'group')
    selectionList(
      sheet,
      shown.items,
      (i) => ({ make: i }),
      (i) => ({ details: i }),
      [1, 2],
    );
  return sheet;
}

/** What the window of one thing shows. */
export interface CraftItemView {
  title: number | string;
  /** Its name: the client's words, or the game's own where the client has none. */
  label: CraftWords;
  graphic: number;
  hue?: number;
  /** Each skill it takes, by the client's words for it, and the least of it. */
  skills: readonly { cliloc: number; min: number }[];
  /** The chance of making it, from 0 to 1, and of its being exceptional where it may be. */
  success: number;
  exceptional?: number;
  /** What it takes, at most four: words, how many, and whether what is made takes its colour (a star). */
  materials: readonly { label: string; amount: number; colours?: boolean }[];
  /** Made as many as there is material for at once. */
  all: boolean;
  /** It may bear its maker's mark. */
  markable: boolean;
  /** A scroll: the blank scroll and the mana are said, not listed. */
  scroll: boolean;
  learnt: boolean;
  /** From Stygian Abyss, MAKE NUMBER and MAKE MAX. */
  batches: boolean;
}

/** What the window of one thing's buttons stand for; closing it is BACK. */
export type CraftItemPress = 'back' | 'now' | 'number' | 'max';

/** The window of one thing, as the game's: ITEM with its picture and chances, the skills, MATERIALS, OTHER, and the buttons along its foot. */
export function craftItemSheet(view: CraftItemView): Sheet<CraftItemPress> {
  const sheet = new Sheet<CraftItemPress>({
    width: 530,
    height: 417,
    kind: TRADE_WINDOW,
    at: [40, 40],
  });
  sheet
    .tiled(10, 10, 510, 22, 2624)
    .tiled(10, 37, 150, 148, 2624)
    .tiled(165, 37, 355, 90, 2624)
    .tiled(10, 190, 155, 22, 2624)
    .tiled(10, 240, 150, 57, 2624)
    .tiled(165, 132, 355, 80, 2624)
    .tiled(10, 325, 150, 57, 2624)
    .tiled(165, 217, 355, 80, 2624)
    .tiled(165, 302, 355, 80, 2624)
    .tiled(10, 387, 510, 22, 2624)
    .alpha(10, 10, 510, 399)
    .cliloc(170, 40, 150, 20, 1044053, LABEL_COLOR) // ITEM
    .cliloc(10, 217, 150, 22, 1044055, LABEL_COLOR) // <CENTER>MATERIALS</CENTER>
    .cliloc(10, 302, 150, 22, 1044056, LABEL_COLOR); // <CENTER>OTHER</CENTER>
  if (typeof view.title === 'number') sheet.cliloc(10, 12, 510, 20, view.title, LABEL_COLOR);
  else sheet.html(10, 12, 510, 20, view.title);
  // MAKE NOW: greyed, and answering nothing, for a thing not learnt.
  if (view.learnt)
    sheet
      .button(405, 387, 'now', [4005, 4007], { id: 1 })
      .cliloc(445, 390, 150, 18, 1044151, LABEL_COLOR); // MAKE NOW
  else sheet.turn(405, 387, 0, [4005, 4007]).cliloc(440, 390, 150, 18, 1044151, GREY_COLOR);
  if (view.batches)
    sheet
      .button(265, 387, 'number', [4005, 4007], { id: 2 })
      .cliloc(300, 390, 150, 18, 1112623, LABEL_COLOR) // MAKE NUMBER
      .button(135, 387, 'max', [4005, 4007], { id: 3 })
      .cliloc(170, 390, 150, 18, 1112624, LABEL_COLOR); // MAKE MAX
  sheet
    .button(15, 387, 'back', [4014, 4016], { id: 0 })
    .cliloc(50, 390, 150, 18, 1044150, LABEL_COLOR); // BACK
  if (typeof view.label === 'number') sheet.cliloc(330, 40, 180, 18, view.label, LABEL_COLOR);
  else sheet.text(330, 40, view.label, LABEL_HUE);
  let other = 0;
  const otherLine = (cliloc: number, color = LABEL_COLOR, width = 310): void =>
    void sheet.cliloc(170, 302 + other++ * 20, width, 18, cliloc, color);
  if (view.all) otherLine(1048176); // Makes as many as possible at once
  // The thing, its drawn pixels about the middle of the box beside ITEM.
  const drawn = art.itemBounds(view.graphic)?.drawn;
  sheet.item(
    90 - Math.floor((drawn?.width ?? 0) / 2) - (drawn?.x ?? 0),
    110 - Math.floor((drawn?.height ?? 0) / 2) - (drawn?.y ?? 0),
    view.graphic,
    view.hue ? { hue: view.hue } : {},
  );
  if (view.markable) otherLine(1044059); // This item may hold its maker's mark
  view.skills.forEach((skill, i) =>
    sheet
      .cliloc(170, 132 + i * 20, 200, 18, skill.cliloc, LABEL_COLOR)
      .text(430, 132 + i * 20, Math.max(0, skill.min).toFixed(1), LABEL_HUE),
  );
  const percent = (chance: number): string =>
    `${(Math.min(1, Math.max(0, chance)) * 100).toFixed(1)}%`;
  sheet
    .cliloc(170, 80, 250, 18, 1044057, LABEL_COLOR) // Success Chance:
    .text(430, 80, percent(view.success), LABEL_HUE);
  if (view.exceptional !== undefined)
    sheet
      .cliloc(170, 100, 250, 18, 1044058, 32767) // Exceptional Chance:
      .text(430, 100, percent(view.exceptional), LABEL_HUE);
  let starred = false;
  view.materials.slice(0, 4).forEach((material, i) => {
    if (!starred && material.colours) {
      starred = true;
      otherLine(1044152); // * The item retains the color of this material
      sheet.text(500, 219 + i * 20, '*', LABEL_HUE);
    }
    sheet
      .text(170, 219 + i * 20, material.label, LABEL_HUE)
      .text(430, 219 + i * 20, String(material.amount), LABEL_HUE);
  });
  if (view.scroll) otherLine(1044379, LABEL_COLOR, 360); // Inscribing scrolls also requires a blank scroll and mana.
  if (!view.learnt) otherLine(1073620, RED_COLOR); // You have not learned this recipe.
  return sheet;
}

/**
 * The game's question, once a grandmaster has made something exceptional
 * and asks to be asked: whether to put the maker's mark on it. CONTINUE
 * marks it; CANCEL, or closing it, does not. Placed as the game sends it.
 */
export const markQuery = (): Sheet<boolean> =>
  classicConfirm({
    kind: TRADE_WINDOW,
    width: 220,
    height: 170,
    at: [100, 200],
    parts: [
      { x: 10, y: 10, panel: [200, 150], art: 3000 },
      { x: 20, y: 20, cliloc: 1018317, width: 180, height: 80 }, // Do you wish to place your maker's mark on this item?
      { x: 55, y: 100, cliloc: 1011011, width: 140, height: 25 }, // CONTINUE
      { x: 20, y: 100, agree: true, art: [4005, 4007] },
      { x: 55, y: 125, cliloc: 1011012, width: 140, height: 25 }, // CANCEL
      { x: 20, y: 125, agree: false, art: [4005, 4007] },
    ],
  });

// ---- previews -------------------------------------------------------------------------

const METAL_LINES: readonly MaterialLine[] = Array.from({ length: 9 }, (_, i) => ({
  cliloc: 1044022 + i,
  count: [120, 0, 14, 0, 60, 3, 0, 0, 1][i] ?? 0,
}));

/** A sample smith's window. */
const sampleCraft = (more: Partial<CraftView> = {}): CraftView => ({
  title: 1044002,
  groups: ['Ringmail', 'Chainmail', 'Platemail', 'Helmets', 'Shields', 'Bladed', 'Axes'],
  selections: {
    kind: 'group',
    items: sample.names(14).map((name) => `${name}'s blade`.toLowerCase()),
  },
  materials: [METAL_LINES[0]!],
  doNotColor: false,
  repair: true,
  smelt: true,
  mark: 0,
  enhance: true,
  alter: false,
  ...more,
});

/** A sample thing by itself. */
const sampleItem = (more: Partial<CraftItemView> = {}): CraftItemView => ({
  title: 1044002,
  label: 'katana',
  graphic: 0x13ff,
  skills: [{ cliloc: 1044067, min: 44 }],
  success: 0.874,
  exceptional: 0.424,
  materials: [{ label: 'iron ingots', amount: 8, colours: true }],
  all: false,
  markable: true,
  scroll: false,
  learnt: true,
  batches: true,
  ...more,
});

previews(
  'trade menu',
  {
    "a smith's, a group of fourteen": {
      draw: () => craftSheet(sampleCraft()),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'details' in pressed
          ? 'one thing, from Stygian Abyss'
          : typeof pressed === 'object' && pressed !== null && 'choose' in pressed
            ? 'the metal to work'
            : undefined,
    },
    "a smith's, first opened": () => craftSheet(sampleCraft({ selections: undefined })),
    'the last ten, three made': () =>
      craftSheet(
        sampleCraft({
          selections: { kind: 'last ten', items: ['katana', 'platemail tunic', 'dagger'] },
          notice: 1044154,
        }),
      ),
    'the last ten, nothing made': () =>
      craftSheet(sampleCraft({ selections: { kind: 'last ten', items: [] } })),
    'the metal to work': () =>
      craftSheet(
        sampleCraft({
          selections: { kind: 'materials', slot: 0, choices: METAL_LINES, doNotColor: true },
          doNotColor: true,
        }),
      ),
    "a tailor's, quest items on, asked to mark, three of five made": () =>
      craftSheet(
        sampleCraft({
          title: 1044005,
          groups: ['Materials', 'Hats', 'Shirts/Pants', 'Misc', 'Footwear', 'Leather Armor'],
          materials: [{ cliloc: 1049152, count: 42 }],
          smelt: false,
          mark: 2,
          alter: true,
          questItems: true,
          making: { done: 3, total: 5 },
          notice: 'You do not have enough horned leather to make that.',
        }),
      ),
    "a carpenter's, two sorts": () =>
      craftSheet(
        sampleCraft({
          title: 1044004,
          groups: ['Other', 'Furniture', 'Containers', 'Weapons', 'Armor', 'Instruments'],
          materials: [
            { cliloc: 1072645, count: 33 },
            { cliloc: 1044022, count: 12 },
          ],
          smelt: false,
          mark: 1,
          enhance: false,
        }),
      ),
    'one thing, from Stygian Abyss': {
      draw: () => craftItemSheet(sampleItem()),
      leads: { back: "a smith's, a group of fourteen" },
    },
    'one thing, before it, not learnt': () =>
      craftItemSheet(sampleItem({ batches: false, learnt: false, exceptional: undefined })),
    'a scroll': () =>
      craftItemSheet(
        sampleItem({
          title: 1044009,
          label: 'Recall scroll',
          graphic: 0x1f4c,
          skills: [{ cliloc: 1044083, min: 3.5 }],
          success: 1,
          exceptional: undefined,
          materials: [
            { label: 'reagents', amount: 1 },
            { label: 'reagents', amount: 1 },
            { label: 'reagents', amount: 1 },
          ],
          markable: false,
          scroll: true,
        }),
      ),
    "the maker's mark asked": () => markQuery(),
  },
  {
    description:
      "A trade's menu, opened with its tool, as the game draws it: its groups, a group's things, the last ten made, the material to work, and one thing by itself.",
    file: import.meta.url,
  },
);
