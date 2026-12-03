import {
  accessWindow,
  choices,
  confirmSheet,
  darkPanel,
  framed,
  numberSheet,
  stepper,
  table,
  tabbed,
  type Choice,
} from './components.ts';
import { circuitPad, drawCircuit, type CircuitWay } from './circuit.ts';
import {
  categoriesWindow,
  classicConfirm,
  classicOffer,
  facingSheet,
  itemLore,
  offerConfirm,
  optionMenu,
  pictureWindow,
  questionConfirm,
  quitConfirm,
  reader,
  rewardsList,
  selectList,
  selectionGrid,
  stoneConfirm,
  titledConfirm,
  valueConfirm,
  type GridEntry,
  type RewardEntry,
} from './classic.ts';
import {
  askSheet,
  errorSheet,
  facingDialog,
  hueSheet,
  noticeSheet,
  pickFromSheet,
  pictureSheet,
  skillSheet,
} from './dialogs.ts';
import {
  button,
  byHand,
  check,
  column,
  divider,
  entry,
  item,
  itemBox,
  layOut,
  list,
  option,
  panel,
  progress,
  row,
  text,
  textButton,
  window,
  type Laid,
} from './layout.ts';
import { previews, sample, type SampleGood } from './previews.ts';
import {
  conversationOffer,
  mlQuestConversation,
  mlQuestSheet,
  questConversation,
  questCount,
  questItemInfo,
  questLog,
  questLogUpdated,
  questOffer,
} from './quest-windows.ts';
import { Sheet } from './sheet.ts';
import { windowSlot, type SlotPress } from './slots.ts';
import { themes, type ThemeRef } from './theme.ts';
import {
  dataTable,
  menu,
  pictureButton,
  tableRows,
  tabs,
  tree,
  type TablePress,
  type TableView,
  type TreeNode,
} from './widgets.ts';

/**
 * The previews of the window components themselves (components.ts,
 * dialogs.ts, widgets.ts), and of the theme sample window: every part of a
 * window in one theme, a preview for each theme, for the panel's theme page.
 */

// ---- the theme sample window ------------------------------------------------------------------

type SamplePress = 'okay' | 'cancel' | { page: number } | { buy: number };

/**
 * Every part of a window in a theme, at once: the title, words in each tone,
 * each look of button, a tick box, round buttons, a box to type in, a bar of
 * progress, a line, a table with stripes and a row lit.
 */
export function themeSample(theme?: ThemeRef): Laid<SamplePress> {
  const goods = sample.goods(4);
  return window<SamplePress>(
    // As wide as its widest row, in whatever room its theme's frame leaves.
    { ...(theme !== undefined ? { theme } : {}), title: 'The theme', gap: 'm' },
    text('Words of the body: the road north is closed.', { wrap: true }),
    row(
      { gap: 'm', name: 'tones' },
      text('heading', { tone: 'heading' }),
      text('muted', { tone: 'muted' }),
      text('good', { tone: 'good' }),
      text('bad', { tone: 'bad' }),
      text('warn', { tone: 'warn' }),
      text('gold', { tone: 'gold' }),
      text('link', { tone: 'link' }),
    ),
    row(
      { gap: 'l', align: 'center', name: 'sizes' },
      text('big', { size: 'big' }),
      text('body'),
      text('small', { size: 'small' }),
    ),
    divider(),
    row(
      { gap: 'm', name: 'looks' },
      button<SamplePress>('okay', { look: 'okay' }),
      button<SamplePress>('cancel', { look: 'cancel' }),
      button<SamplePress>({ page: 0 }, { look: 'back' }),
      button<SamplePress>({ page: 1 }, { look: 'next' }),
      button<SamplePress>({ buy: 0 }, { look: 'lit' }),
      button<SamplePress>({ buy: 1 }, { look: 'small' }),
      button<SamplePress>({ buy: 2 }, { look: 'gem' }),
      button<SamplePress>({ buy: 3 }, { look: 'expand' }),
    ),
    row(
      { gap: 'l', align: 'center', name: 'switches' },
      check('sure', { on: true, label: 'Ticked' }),
      option('size', 'small', { label: 'Small' }),
      option('size', 'large', { on: true, label: 'Large' }),
      textButton<SamplePress>('okay', 'A link'),
    ),
    entry('name', { value: 'Typed words' }),
    progress(7, 10, { label: 'count' }),
    panel({ surface: 'inset', pad: { frame: 'xs' } }, text('On the inset.', { tone: 'body' })),
    dataTable<SampleGood, SamplePress>({
      columns: [
        { title: 'Good' },
        { title: 'Price', width: 'fit', align: 'end' },
        { width: 'fit' },
      ],
      rows: goods,
      stripes: true,
      selected: (_g, i) => i === 2,
      cells: (good, i) => [
        text(good.name),
        text(`${good.price} gold`, { tone: 'gold' }),
        button<SamplePress>({ buy: i }, { look: 'pick' }),
      ],
      perPage: 4,
    }),
    row(
      { justify: 'between', width: 'grow' },
      button<SamplePress>('okay', {
        look: 'okay',
        label: text({ cliloc: 1011036 }, { tone: 'label', width: 80 }),
      }),
      button<SamplePress>('cancel', {
        look: 'cancel',
        label: text({ cliloc: 1011012 }, { tone: 'label', width: 80 }),
      }),
    ),
  );
}

previews(
  'theme sample',
  Object.fromEntries(
    themes().map((one) => [one.name, { draw: () => themeSample(), theme: one.name }]),
  ),
  { description: 'Every part of a window in each theme.', file: import.meta.url },
);

// ---- the classic looks ------------------------------------------------------------------------

const LEVELS: readonly Choice<string>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];

previews(
  'confirmation',
  {
    plain: () => confirmSheet({ text: sample.words(1) }),
    'plain, a title and an item': () =>
      confirmSheet({
        title: 'Dye the house?',
        text: sample.words(2),
        item: { graphic: 0x0fab, hue: 0x21 },
      }),
    accept: () => confirmSheet({ look: 'accept', text: sample.words(2) }),
    'reward, bordered': () =>
      confirmSheet({
        look: 'reward',
        text: sample.words(1),
        bordered: true,
        item: { graphic: 0x0f13 },
      }),
    'in a theme': () =>
      confirmSheet({ text: sample.words(2), item: { graphic: 0x0fab }, theme: 'parchment' }),
    'in a theme, its own words, lapsing': () =>
      confirmSheet({
        title: 'Leave the game?',
        text: sample.words(2),
        theme: 'parchment',
        yes: { cliloc: 1011011 }, // CONTINUE
        closeAfter: 10,
      }),
  },
  { description: 'confirm(): the classic looks, and in a theme.', file: import.meta.url },
);

previews(
  'set access',
  {
    house: () =>
      accessWindow({
        look: 'house',
        choices: [
          ['owner', 1061277, 70],
          ['co-owner', 1061278, 90],
          ['friend', 1061279, 110],
          ['anyone', 1061626, 130],
        ],
        now: 'friend',
        owner: sample.name(0),
      }),
    'house, with guild members': () =>
      accessWindow({
        look: 'house',
        choices: LEVELS,
        now: 'guild',
        owner: sample.name(1),
        extra: 20,
      }),
    simple: () => accessWindow({ look: 'simple', choices: LEVELS, now: 'owner' }),
    plain: () => accessWindow({ look: 'plain', choices: LEVELS, now: 'friend' }),
  },
  {
    description: 'accessWindow(): the Set Access window of what is secured in a house.',
    file: import.meta.url,
  },
);

previews(
  'number picker',
  {
    plain: () =>
      numberSheet({ value: 40, min: 0, max: 100, title: 'How many?' }, 40, { min: 0, max: 100 }),
    'plain, typed': () =>
      numberSheet({ value: 5, min: 1, max: 60, entry: 'amount', title: 'How many to buy?' }, 5, {
        min: 1,
        max: 60,
      }),
    'in a theme': () =>
      numberSheet(
        {
          value: 250,
          min: 0,
          max: 1000,
          entry: 'amount',
          title: 'Tithe how much?',
          theme: 'stone',
        },
        250,
        {
          min: 0,
          max: 1000,
        },
      ),
  },
  { description: 'pickNumber(): a number from the least to the most.', file: import.meta.url },
);

previews(
  'sheet components',
  {
    framed: () => framed({ width: 300, height: 200, title: 'Framed by hand' }),
    'a table, choices and a dark panel': () => {
      const sheet = framed<string | { buy: number }>({
        width: 360,
        height: 320,
        title: 'On a sheet',
      });
      darkPanel(sheet, 20, 40, 320, 24);
      sheet.text(30, 42, 'A dark panel', 0x481);
      table(sheet, {
        titleY: 74,
        y: 100,
        rowHeight: 24,
        columns: [
          { x: 20, width: 160, title: 'Good' },
          { x: 190, width: 80, title: 'Price' },
          { x: 290, width: 30 },
        ],
        rows: sample.goods(3),
        cells: (good, i) => [
          good.name,
          String(good.price),
          { button: { buy: i }, art: [4005, 4007] },
        ],
      });
      choices(sheet, { x: 20, y: 190, step: 25, choices: LEVELS.slice(0, 3), now: 'friend' });
      return sheet;
    },
    stepper: () => stepper(new Sheet({ width: 200, height: 80 }), 20, 30),
    'a line cut off at its box': () =>
      new Sheet<never>({ width: 200, height: 80 })
        .cropped(20, 20, 115, 17, 'The Lighthouse at the End of the World', 81)
        .cropped(20, 40, 115, 17, 'Home', 10),
    tabbed: () =>
      tabbed(new Sheet<never>({ width: 320, height: 200 }), {
        x: 20,
        y: 20,
        tabs: [
          { title: 'One', draw: (s) => void s.text(20, 60, 'The road north is closed.') },
          { title: 'Two', draw: (s) => void s.text(20, 60, 'The second page.') },
        ],
      }),
  },
  {
    description: "The sheet helpers: drawn by hand, with the layout's help.",
    file: import.meta.url,
  },
);

// ---- the dialogs ------------------------------------------------------------------------------

previews(
  'notice',
  {
    words: () => noticeSheet({ title: 'A notice', text: sample.words(2) }),
    "the client's words": () => noticeSheet({ text: { cliloc: 1041531 }, lines: 2 }), // You have changed the title of the rune book.
    'in stone': {
      draw: () => noticeSheet({ title: 'A notice', text: sample.words(3) }),
      theme: 'stone',
    },
  },
  { description: 'notice(): words to read and an OKAY.', file: import.meta.url },
);

previews(
  'error',
  {
    'with a title': () => errorSheet({ title: 'It will not open', text: sample.words(1) }),
    'words alone': () => errorSheet({ text: sample.words(1) }),
  },
  { description: 'error(): something gone wrong.', file: import.meta.url },
);

previews(
  'ask',
  {
    plain: () =>
      askSheet({
        title: 'Rename the book',
        text: 'What shall it be called?',
        value: 'Runebook',
        limit: 40,
      }),
    'in the scroll': {
      draw: () => askSheet({ text: sample.words(1), limit: 20 }),
      theme: 'scroll',
    },
  },
  { description: 'ask(): a question to type the answer to.', file: import.meta.url },
);

previews(
  'pick from',
  {
    'a few': () =>
      pickFromSheet(
        {
          title: 'Choose a good',
          items: sample.goods(4),
          label: (g) => g.name,
          picture: (g) => g,
          height: 260,
        },
        0,
      ),
    'many, page 2': () => {
      const goods = sample.goods(30);
      return pickFromSheet(
        { title: 'Choose a good', items: goods, label: (g) => g.name, now: goods[12] },
        1,
      );
    },
    'what is asked, above it': () =>
      pickFromSheet(
        {
          title: 'Tracking',
          intro: 'What do you wish to track?',
          items: ['Animals', 'Monsters', 'People'],
          label: (one) => one,
          width: 240,
          height: 200,
        },
        0,
      ),
    'two, as tall as the list': () =>
      pickFromSheet({ title: 'Which way?', items: ['North', 'South'], label: (one) => one }, 0),
    'nothing to pick': () =>
      pickFromSheet(
        {
          title: 'Choose a good',
          items: [],
          label: () => '',
          empty: 'There is nothing here.',
          height: 160,
        },
        0,
      ),
  },
  { description: 'pickFrom(): one of a list, over pages.', file: import.meta.url },
);

previews(
  'hue picker',
  {
    'first page': () => hueSheet({ title: 'Choose a hue', hues: sample.hues(40), now: 5 }, 0),
    'second page': () => hueSheet({ title: 'Choose a hue', hues: sample.hues(40) }, 1),
  },
  { description: 'pickHue(): hues on a swatch, over pages.', file: import.meta.url },
);

previews(
  'skill picker',
  {
    'every skill': () => skillSheet({ title: 'Choose a skill', now: 'Magery' }),
    'a few': () =>
      skillSheet({
        title: 'Choose a skill',
        skills: ['Alchemy', 'Magery', 'Tactics', 'Archery', 'Stealth'],
        columns: 1,
      }),
  },
  { description: 'pickSkill(): a skill, a tab for each group.', file: import.meta.url },
);

// ---- the widgets ------------------------------------------------------------------------------

const TREE: readonly TreeNode<string>[] = [
  {
    key: 'britain',
    label: 'Britain',
    children: [
      { key: 'bank', label: 'The bank' },
      { key: 'smith', label: 'The smithy', children: [{ key: 'forge', label: 'The forge' }] },
    ],
  },
  { key: 'minoc', label: 'Minoc', children: [{ key: 'mines', label: 'The mines' }] },
  { key: 'yew', label: 'Yew' },
];

type TreePress = { toggle: string } | { pick: string } | { page: number };

previews(
  'widgets',
  {
    menu: () =>
      window<string>(
        { title: 'Where to?', gap: 'm' },
        menu({
          items: [
            { value: 'britain', label: 'Britain' },
            { value: 'minoc', label: 'Minoc' },
            { value: 'anyone', label: { cliloc: 1061626 }, width: 120 }, // Anyone
          ],
          now: 'minoc',
        }),
      ),
    'menu, long choices wrapped': () =>
      window<string>(
        { title: 'Which way?', width: 260, gap: 'm' },
        menu({
          wrap: true,
          items: [
            { value: 'marsh', label: 'Through the marshes, past the old mill, to the coast' },
            { value: 'road', label: 'Along the road' },
          ],
          now: 'road',
        }),
      ),
    tree: () => {
      const open = new Set(['britain', 'smith']);
      return window<TreePress>(
        { title: 'Places', width: 300, height: 260 },
        tree<string, TreePress>({
          nodes: TREE,
          open: (key) => open.has(key),
          toggle: (key) => ({ toggle: key }),
          pick: (key) => ({ pick: key }),
          selected: 'forge',
          pager: { turn: (page) => ({ page }) },
          height: 'grow',
        }),
      );
    },
    tabs: () =>
      window<never>(
        { title: 'Tabs', width: 340, height: 200 },
        tabs({
          tabs: [
            { title: 'Story', body: text(sample.words(3), { wrap: true }) },
            { title: 'Rules', body: text(sample.words(1), { wrap: true }) },
            { title: 'Odds', body: progress(3, 8, { label: 'percent' }) },
          ],
        }),
      ),
    'a table over pages': () =>
      window<{ buy: number } | { page: number }>(
        { title: 'Wares', width: 380, height: 300 },
        dataTable<SampleGood, { buy: number } | { page: number }>({
          columns: [
            { width: 'fit' },
            { title: 'Good' },
            { title: 'Price', width: 'fit', align: 'end' },
            { width: 'fit' },
          ],
          rows: sample.goods(20),
          stripes: true,
          pager: { turn: (page) => ({ page }) },
          cells: (good, i) => [
            item(good.graphic, { hue: good.hue, box: [44, 24] }),
            text(good.name, { crop: true, width: 'grow' }),
            text(`${good.price}`, { tone: 'gold' }),
            button({ buy: i }),
          ],
          height: 'grow',
        }),
      ),
    'a list that fits': () =>
      window<{ page: number }>(
        { title: 'Names', width: 220, height: 240, gap: 's' },
        list({
          items: sample.names(30),
          row: (name, i) => [text(`${i + 1}.`, { tone: 'muted', width: 24 }), text(name)],
          pager: { turn: (page) => ({ page }) },
          height: 'grow',
        }),
        column({ gap: 'xs', width: 'grow' }, progress(30, 30, { label: 'count' })),
      ),
    'eight to a page, three in it': () =>
      window<{ page: number }>(
        { title: 'Names', width: 220, gap: 's' },
        list({
          items: sample.names(3),
          perPage: 8,
          row: (name, i) => [text(`${i + 1}.`, { tone: 'muted', width: 24 }), text(name)],
          pager: { turn: (page) => ({ page }) },
        }),
        text('As tall as its three rows: a page is kept for more than a page.', {
          tone: 'muted',
          wrap: true,
        }),
      ),
    'buttons labelled by pictures': () => {
      const goods = sample.goods(5);
      const box = itemBox(goods.map((good) => good.graphic));
      return window<{ good: number }>(
        { title: 'Which one?', gap: 'm' },
        row(
          { gap: 's' },
          goods.map((good, i) =>
            pictureButton({ good: i }, { item: good.graphic, hue: good.hue, box }),
          ),
        ),
      );
    },
  },
  {
    description: 'menu(), tree(), tabs(), dataTable(), list(), progress() and pictureButton().',
    file: import.meta.url,
  },
);

// ---- the game's own windows, placed as it sends them (classic.ts) -----------------------------

const QUIT_CHAIN = [
  { name: 'chain', cliloc: 1075023, y: 145 }, // Yes, I want to quit this entire chain!
  { name: 'quest', cliloc: 1049005, y: 180, on: true }, // Yes, I really want to quit this quest!
  { name: 'none', cliloc: 1049006, y: 215 }, // No, I don't want to quit.
];

previews(
  'classic confirmations',
  {
    stone: () =>
      stoneConfirm({
        title: { cliloc: 1113390 }, // Puzzle Room Timer
        text: { cliloc: 1113391 }, // Click CANCEL to read the instruction book or OK to start the timer now.
      }),
    question: () =>
      questionConfirm({ text: 'Are you sure you want to use honor points on yourself?' }),
    offer: () => offerConfirm({ text: { cliloc: 1072525 }, ids: [1, 2] }), // Are you sure you want to teleport your party to an unknown area?
    titled: () =>
      titledConfirm({
        text: { cliloc: 1076597 }, // Clicking "OK" will create the items in your backpack if there is room. ...
      }),
    'placed by hand': () =>
      classicConfirm({
        width: 291,
        height: 93,
        frame: 0x13be,
        at: [100, 100],
        parts: [
          { x: 9, y: 9, cliloc: 1151728, width: 272, height: 60, color: 0x7fff }, // Are you sure you wish to cancel this trade order?
          { x: 160, y: 67, agree: true, art: [0xfb7, 0xfb8] },
          { x: 195, y: 69, cliloc: 1006044, width: 90, height: 20, color: 0x7fff }, // OK
          { x: 5, y: 67, agree: false, art: [0xfb1, 0xfb2] },
          { x: 40, y: 69, cliloc: 1060051, width: 100, height: 20, color: 0x7fff }, // CANCEL
        ],
      }),
    'an offer, one button': () =>
      classicOffer({
        width: 300,
        height: 170,
        at: [75, 75],
        parts: [
          { x: 0, y: 0, panel: [300, 170], art: 9500 },
          { x: 10, y: 10, cliloc: 1150484, width: 280, height: 20, color: 0x7fff }, // WRIT OF LEASE
          {
            x: 10,
            y: 40,
            words: sample.words(2),
            width: 280,
            height: 80,
            back: true,
            scroll: true,
          },
          { x: 10, y: 135, take: true, art: [4005, 4007] },
          { x: 45, y: 137, cliloc: 1150498, width: 150, height: 20, color: 0x7fff }, // CLAIM DEED
        ],
      }),
    'quitting a quest': () =>
      quitConfirm({
        body: [{ x: 25, y: 55, cliloc: 1060836, width: 300, height: 120, color: 0x7fff }], // This quest will give you valuable information, skills and equipment...
        choices: QUIT_CHAIN,
      }),
  },
  {
    description:
      "classicConfirm() and its looks, and classicOffer(): the game's confirmations and offers, placed as it sends them.",
    file: import.meta.url,
  },
);

previews(
  'readers',
  {
    'a scroll': () =>
      reader({
        width: 400,
        height: 340,
        frame: 0,
        panel: { art: 9380, x: 6, y: 11, width: 390, height: 324 },
        title: { x: 164, y: 61, cliloc: 1154330, width: 230, height: 24 }, // A Lesson Plan
        body: { x: 42, y: 121, cliloc: 1154329, width: 323, height: 174, scroll: true },
      }),
    'pages of a conversation': () =>
      reader({
        width: 454,
        height: 400,
        frame: 0,
        panel: { art: 9380 },
        title: { x: 140, y: 45, cliloc: 1154327, width: 250, height: 24 }, // Exploring the Deep
        pages: [
          {
            body: { x: 107, y: 140, cliloc: 1154329, width: 300, height: 150, scroll: true },
            turns: [
              {
                page: 2,
                x: 110,
                y: 300,
                art: [0x4b9, 0x4ba],
                label: { x: 145, y: 300, cliloc: 1154330, width: 250, height: 24 }, // A Lesson Plan
              },
            ],
          },
          { body: { x: 107, y: 140, cliloc: 1154329, width: 300, height: 150, scroll: true } },
        ],
      }),
    'a portrait and words': () =>
      reader({
        width: 570,
        height: 295,
        frame: 0x2454,
        picture: { picture: 0x9d3d, x: 0, y: 0 },
        body: {
          x: 335,
          y: 24,
          cliloc: 1159379,
          width: 223,
          height: 261,
          color: 0xc63,
          scroll: true,
        },
      }),
    'pages on the dark backing, OKAY on each': () =>
      reader<'ok'>({
        width: 470,
        height: 450,
        frame: 0,
        backing: { x: 54, y: 33, width: 369, height: 400 },
        // Exodus Arch Zealot
        title: { x: 140, y: 60, cliloc: 1153670, width: 250, height: 24, color: 0x7fff },
        pages: [1153671, 1153673].map((words, i) => ({
          body: {
            x: 107,
            y: 110,
            cliloc: words,
            width: 300,
            height: 140,
            color: 0x7fff,
            scroll: true,
          },
          turns:
            i === 0
              ? [
                  {
                    page: 2,
                    x: 125,
                    y: 360,
                    art: [0x26b0, 0x26b1] as const,
                    label: {
                      x: 155,
                      y: 360,
                      cliloc: 1153672,
                      width: 250,
                      height: 24,
                      color: 0x7fff,
                    },
                  },
                ]
              : [],
          button: { value: 'ok' as const, x: 325, y: 390, art: [0xf7, 0xf8] as const },
        })),
      }),
    'a picture alone': () => pictureWindow({ picture: 0x761c, width: 500, height: 660 }),
    "an item's lore": () =>
      itemLore({
        item: { graphic: 0xa429, properties: 0x40000001 },
        title: { cliloc: 1159248 }, // Fellowship Medallion
        subtitle: { cliloc: 1159033 },
        body: { cliloc: 1159247, color: 0xc63, back: true, scroll: true },
      }),
    'evidence, on a panel': () =>
      itemLore({
        look: 'panel',
        item: { graphic: 0x1f13 },
        title: { text: 'a bloodied note', hue: 0x26 },
        subtitle: { text: 'found in the cellar', hue: 0x26 },
        body: { cliloc: 1159027, scroll: true },
      }),
  },
  {
    description:
      'reader(), pictureWindow() and itemLore(): things to read, as the game places them.',
    file: import.meta.url,
  },
);

previews(
  'menu of options',
  {
    "a reward's choices": () =>
      optionMenu({
        title: 1080392, // Select your choice from the menu below.
        cancel: { value: 'cancel' },
        options: [
          { value: 0, label: { cliloc: 1080393 } },
          { value: 1, label: sample.name(3) },
        ],
      }),
    'tracks, ten to a page': () =>
      optionMenu<number | 'stop', 'cancel'>({
        title: 1075130, // Choose a track to play
        cancel: { value: 'cancel' },
        perPage: 10,
        options: [
          ...Array.from({ length: 12 }, (_, i) => ({ value: i, label: { cliloc: 1075152 + i } })),
          { value: 'stop', label: { cliloc: 1075207 } }, // Stop Song
        ],
      }),
  },
  {
    description:
      "optionMenu(): the game's menu of options, a small button beside each, on one page or over pages.",
    file: import.meta.url,
  },
);

/** The ninja's first forms, as the selection grid shows them. */
const FORMS: readonly GridEntry<number>[] = Array.from({ length: 12 }, (_, i) => ({
  value: i,
  item: { graphic: 0x2d80 + i, at: [20, 10] as const },
  label: sample.name(i),
  tooltip: 1070811 + i,
}));

previews(
  'selection grid',
  {
    'ten to a page, and more': () =>
      selectionGrid({
        title: 1063394, // <center>Animal Form Selection Menu</center>
        entries: FORMS,
        cancel: { value: 'cancel', cliloc: 1011012 },
      }),
    "the client's words, on the patch alone": () =>
      selectionGrid({
        look: 'plain',
        title: 1080151, // Spell Trigger Selection Menu
        entries: FORMS.slice(0, 4).map((one, i) => ({
          ...one,
          label: { cliloc: 1031678 + i },
          labelWidth: 170,
          id: 100 + i,
        })),
        cancel: { value: 'cancel', cliloc: 1060051, id: 1 },
        at: [60, 36],
      }),
    "Ihara Soko's, CANCEL first, Back to the page before": () =>
      selectionGrid({
        look: 'tokuno',
        title: 1071012, // Click a minor artifact to give it to Ihara Soko.
        entries: FORMS.map((one) => ({ ...one, item: { ...one.item, at: [15, 10] as const } })),
        cancel: { value: 'cancel', cliloc: 1060051 },
        at: [10, 10],
      }),
  },
  {
    description: 'selectionGrid(): two columns of pictured buttons, ten to a page.',
    file: import.meta.url,
  },
);

previews(
  'select list',
  {
    enchant: () =>
      selectList({
        title: 1080133, // Select Enchant
        entries: [1079705, 1079703, 1079704, 1079706, 1079707].map((cliloc, i) => ({
          value: i,
          cliloc,
          id: i + 1,
        })),
      }),
    training: () =>
      selectList({
        look: 'training',
        title: 1156113, // Select Training
        entries: [1156109, 1153271, 1156108].map((cliloc, i) => ({ value: i, cliloc })),
      }),
  },
  { description: 'selectList(): the small list to select one from.', file: import.meta.url },
);

/** The two-column window's sample: what each category and selection stands for. */
type ColumnPress = { category: number } | { selection: number } | 'cancel' | 'plan' | 'info';
const SAMPLE_CATEGORIES = [3010049, 1114254, 1157481].map((cliloc, i) => ({
  value: { category: i },
  cliloc,
  id: 100 + i,
}));
const SAMPLE_SELECTIONS = [1061158, 1061159, 1061160, 1061161, 1061162].map((cliloc, i) => ({
  value: { selection: i },
  cliloc,
  id: 200 + i,
}));
const columnLeads = (pressed: unknown) =>
  typeof pressed === 'object' && pressed !== null && 'selection' in pressed
    ? { window: 'value confirmation', preview: 'imbuing, its value to set' }
    : undefined;

previews(
  'categories window',
  {
    imbuing: {
      draw: () =>
        categoriesWindow<ColumnPress>({
          look: 'imbuing',
          title: 1079588, // IMBUING MENU
          categories: SAMPLE_CATEGORIES,
          selections: SAMPLE_SELECTIONS,
          foot: [{ value: 'cancel', label: { cliloc: 1011012 }, id: 1 }], // CANCEL
        }),
      leads: columnLeads,
    },
    training: () =>
      categoriesWindow<ColumnPress>({
        look: 'training',
        title: 1157485, // ANIMAL TRAINING MENU
        categories: SAMPLE_CATEGORIES,
        selections: SAMPLE_SELECTIONS,
        foot: [
          { value: 'cancel', label: 'CANCEL' },
          { value: 'plan', label: 'PLAN' },
          { value: 'info', label: 'INFO' },
        ],
      }),
    'nothing to select yet': () =>
      categoriesWindow<ColumnPress>({
        look: 'imbuing',
        title: 1079588, // IMBUING MENU
        categories: SAMPLE_CATEGORIES,
        selections: [],
        foot: [{ value: 'cancel', label: { cliloc: 1011012 } }], // CANCEL
      }),
  },
  {
    description:
      "categoriesWindow(): the game's two-column window of categories and their selections, as imbuing and animal training have it.",
    file: import.meta.url,
  },
);

/** The value confirmation's sample: an arrow, or the buttons at its foot. */
type ValuePress = { move: number } | 'back' | 'go';
const SAMPLE_STEPS = [-Infinity, -10, -1, 1, 10, Infinity].map((move, i) => ({
  value: { move },
  id: 300 + i,
}));
const sampleValue = (look: 'imbuing' | 'training', stepped: boolean) =>
  valueConfirm<ValuePress>({
    look,
    property: 1061159, // Fire Resist
    weight: look === 'imbuing' ? '1.0x' : '1.0',
    ...(look === 'imbuing' ? { intensity: '20%' } : {}),
    description: 1112009, // Increases the wearer's Fire Resistance.
    needs: [
      { cliloc: 1031697, value: '1', hue: 0x481 },
      { cliloc: 1023859, value: '1', hue: 0x481 },
    ],
    results: [
      { cliloc: 1113645, value: '1/5', hue: 0x41 }, // Properties:
      { cliloc: 1113646, value: '20/450', hue: 0x41 }, // Total Property Weight:
      { cliloc: 1113647, value: '0/20', hue: 0x41 }, // Times Imbued:
    ],
    ...(look === 'imbuing' ? { chance: { value: '100.0%', hue: 0x481 } } : {}),
    value: look === 'imbuing' ? '3%' : '300',
    ...(stepped ? { steps: SAMPLE_STEPS } : {}),
    back: { value: 'back', label: look === 'imbuing' ? { cliloc: 1114268 } : 'Back' },
    go: { value: 'go', label: look === 'imbuing' ? { cliloc: 1114267 } : 'Train Pet' },
  });

previews(
  'value confirmation',
  {
    'imbuing, its value to set': {
      draw: () => sampleValue('imbuing', true),
      leads: { back: { window: 'categories window', preview: 'imbuing' } },
    },
    'imbuing, of one value': () => sampleValue('imbuing', false),
    'training, its value to set': () => sampleValue('training', true),
    'training, of one value': () => sampleValue('training', false),
  },
  {
    description:
      "valueConfirm(): the game's confirmation of a property, its value set with < and >, as imbuing and animal training have it.",
    file: import.meta.url,
  },
);

const REWARDS: readonly RewardEntry<number>[] = sample.goods(9).map((good, i) => ({
  value: i,
  graphic: good.graphic,
  hue: good.hue,
  points: 5000 * (i + 1),
  tooltip: 1073136 + i,
  id: 200 + i,
}));

previews(
  'rewards list',
  {
    'collection, two pages': {
      draw: () =>
        rewardsList({
          title: 1072835, // Community Collection
          points: 22500,
          rewards: REWARDS,
          status: { value: 'status', id: 2 },
        }),
      leads: (pressed) =>
        typeof pressed === 'number'
          ? { window: 'confirmation', preview: 'reward, bordered' }
          : undefined,
    },
    'Clean Up Britannia, ten to a page': () =>
      rewardsList({
        look: 'cleanup',
        title: 1151316, // Clean Up Britannia Rewards
        points: 27500,
        costText: (n) => n.toLocaleString('en-US'),
        rewards: [...REWARDS, ...REWARDS].map((one, i) => ({ ...one, value: i, id: 200 + i })),
      }),
    huntmaster: () =>
      rewardsList({
        look: 'huntmaster',
        title: 1155726, // Huntmaster's Challenge
        points: 1,
        rewards: REWARDS.slice(0, 7).map((one) => ({ ...one, graphic: 0x0f13, points: 1 })),
      }),
  },
  {
    description: 'rewardsList(): rewards for points, then the reward confirmation.',
    file: import.meta.url,
  },
);

const CLASSIC_FACINGS = [
  { value: 'south', cliloc: 1075386 }, // South
  { value: 'east', cliloc: 1075387 }, // East
] as const;

previews(
  'facing',
  {
    'south or east': () => facingDialog({}),
    'with pictures': () =>
      facingDialog({
        title: 'Which way should it face?',
        facings: [
          { value: 'south', label: { cliloc: 1075386 }, item: { graphic: 0x4 } }, // South
          { value: 'east', label: { cliloc: 1075387 }, item: { graphic: 0x2 } }, // East
        ],
      }),
    'classic, in words': () =>
      facingSheet({ look: 'direction', title: 1154194, facings: CLASSIC_FACINGS }), // Choose a Facing:
    'classic, in pictures': () =>
      facingSheet({
        look: 'pictures',
        inTurn: true,
        facings: [
          {
            value: 'south',
            button: [50, 35],
            art: [0x867, 0x869],
            items: [
              { graphic: 0x4, x: 90, y: 30 },
              { graphic: 0x5, x: 112, y: 30 },
            ],
          },
          {
            value: 'east',
            button: [145, 35],
            art: [0x867, 0x869],
            items: [
              { graphic: 0x2, x: 170, y: 30 },
              { graphic: 0x3, x: 192, y: 30 },
            ],
          },
        ],
      }),
  },
  {
    description: 'pickFacing() and facingSheet(): which way something is to face.',
    file: import.meta.url,
  },
);

/** A sample of the client's pictures to pick from: house signs. */
const SIGNS = Array.from({ length: 30 }, (_, i) => ({
  graphic: 0xb95 + 2 * i,
  name: `Sign ${i + 1}`,
}));

previews(
  'picture grid',
  {
    'first page': () =>
      pictureSheet(
        {
          title: 'Choose a sign',
          items: SIGNS,
          picture: (s) => ({ item: s.graphic }),
          now: SIGNS[2],
        },
        0,
      ),
    'the last page, named': () =>
      pictureSheet(
        {
          title: 'Choose a sign',
          items: SIGNS,
          picture: (s) => ({ item: s.graphic }),
          label: (s) => s.name,
          columns: 3,
        },
        9,
      ),
    "the client's pictures": () =>
      pictureSheet(
        {
          title: 'Choose a banner',
          items: [0x15a8, 0x15a9, 0x15aa, 0x15ab, 0x15ac, 0x15ad],
          picture: (gump) => ({ gump }),
          columns: 3,
          box: [80, 80],
        },
        0,
      ),
    'nothing to pick': () =>
      pictureSheet(
        {
          title: 'Choose a sign',
          items: [],
          picture: () => ({ item: 0 }),
          empty: 'There is nothing here.',
          height: 160,
        },
        0,
      ),
  },
  { description: 'pickPicture(): one of many pictures, over pages.', file: import.meta.url },
);

previews(
  'circuit',
  {
    'the trap, half stepped': () => {
      const sheet = new Sheet<CircuitWay>({ width: 580, height: 410, frame: 0, at: [5, 30] });
      sheet.panel(50, 0, 530, 410, 0xa28).panel(90, 115, 190, 190, 0xa28);
      drawCircuit(sheet, { look: 'trap', side: 4, x: 110, y: 135, stepped: [0, 1, 5] });
      return circuitPad(sheet, { look: 'trap', x: 408, y: 185, stands: (way) => way });
    },
    'the lock, the next shown': () => {
      const sheet = new Sheet<CircuitWay>({ width: 650, height: 500, frame: 0, at: [25, 25] });
      sheet.panel(50, 50, 550, 440, 2600).panel(90, 175, 270, 270, 2600);
      drawCircuit(sheet, { look: 'lock', side: 4, x: 110, y: 195, stepped: [0, 4], hint: 8 });
      return circuitPad(sheet, {
        look: 'lock',
        x: 413,
        y: 245,
        stands: (way) => way,
        ids: { up: 1, right: 2, down: 3, left: 4 },
      });
    },
  },
  { description: 'drawCircuit() and circuitPad(): the circuit puzzle.', file: import.meta.url },
);

// ---- a table to sort and filter, a slot, a thing's tooltip by serial -------------------------

type LedgerPress = TablePress | { take: number };

previews(
  'table to sort and filter',
  {
    'by price, filtered': () => {
      const view: TableView = { sort: 1, ascending: false, filter: 'a', page: 0 };
      const goods = tableRows(sample.goods(16), view, {
        compare: [(a, b) => a.name.localeCompare(b.name), (a, b) => a.price - b.price],
        matches: (good, filter) => good.name.includes(filter),
      });
      return window<LedgerPress>(
        { title: 'Wares', width: 380, height: 320 },
        dataTable<SampleGood, LedgerPress>({
          columns: [
            { title: 'Good' },
            { title: 'Price', width: 'fit', align: 'end' },
            { width: 'fit', sortable: false },
          ],
          rows: goods,
          page: view.page,
          stripes: true,
          sort: { by: view.sort, ascending: view.ascending, press: (column) => ({ sort: column }) },
          filter: { name: 'filter', value: view.filter, press: { filter: true } },
          pager: { turn: (page) => ({ page }) },
          cells: (good, i) => [
            text(good.name, { crop: true, width: 'grow' }),
            text(`${good.price}`, { tone: 'gold' }),
            button<LedgerPress>({ take: i }, { look: 'small', label: 'Take' }),
          ],
        }),
      );
    },
  },
  {
    description: 'dataTable() with titles to sort by and a box to filter, over tableRows().',
    file: import.meta.url,
  },
);

/** The slot of the previews' sample window, and what one script fills it with. */
const SAMPLE_SLOT = windowSlot<{ name: string }>('ui sample slot');
SAMPLE_SLOT.fill('component previews', {
  draw: (view, press) =>
    row(
      { gap: 'm', align: 'center' },
      text(`${view.name} has joined the militia.`, { tone: 'muted' }),
      button(press('leave'), { look: 'small', label: 'Leave' }),
    ),
});

previews(
  'window slot',
  {
    'filled by another script': () =>
      window<'done' | SlotPress>(
        { title: 'Your guild', width: 320, gap: 'm' },
        text(sample.words(1), { wrap: true }),
        SAMPLE_SLOT.draw({ name: sample.name(2) }),
        row({ justify: 'end', width: 'grow' }, button('done', { look: 'okay', label: 'Done' })),
      ),
  },
  { description: "windowSlot(): another script's boxes in a window.", file: import.meta.url },
);

/** The slot of the previews' Sheet placed by hand, and the boxes one script places on it by hand. */
const SAMPLE_SHEET_SLOT = windowSlot<{ member: boolean }>('ui sample sheet slot');
SAMPLE_SHEET_SLOT.fill('component previews', {
  draw: (view, press) =>
    byHand<SlotPress>((s) =>
      s
        .panel(20, 120, 170, 26, 0x2486)
        .button(22, 125, press(view.member ? 'leave' : 'join'), [0x4b9, 0x4ba])
        .text(47, 125, view.member ? 'Leave the militia' : 'Join the militia'),
    ),
});

previews(
  'window slot on a sheet',
  {
    'placed by hand': () => {
      const sheet = new Sheet<'done' | SlotPress>({ width: 260, height: 200 })
        .text(20, 20, 'The guild of the north')
        .html(20, 45, 220, 60, sample.words(1))
        .button(180, 165, 'done', [0xf7, 0xf8]);
      const boxes = SAMPLE_SHEET_SLOT.draw({ member: false });
      if (boxes) layOut(sheet, { x: 0, y: 0, width: 260, height: 200 }, boxes);
      return sheet;
    },
  },
  {
    description:
      "byHand(): another script's boxes in a slot of a Sheet placed part for part, where the game puts them.",
    file: import.meta.url,
  },
);

/** A quest line's progress in the quest log, as the previews' slot draws it. */
const SAMPLE_QUEST_PROGRESS = windowSlot<{ bones: number }>('ui sample quest progress');
SAMPLE_QUEST_PROGRESS.fill('the summoning', {
  draw: (view) => questCount({ heading: 1050019, count: view.bones, of: 1000 }), // Number of bones collected:
});

previews(
  'quest windows',
  {
    'the offer of a quest': () =>
      questOffer({
        name: 1050025, // The Summoning
        offer: 1050020, // Victoria turns to you and smiles...
        picture: 0x15b5,
      }),
    'conversations, a page each': () =>
      questConversation({ pages: [1050027, sample.words(4), 1050021] }),
    "an NPC's offer": () => conversationOffer({ text: 1055107 }), // sheet music for ten gold
    'the quest log': () =>
      questLog<SlotPress>({
        pages: [
          {
            message: 1050026, // Find 1000 Daemon bones...
            progress: SAMPLE_QUEST_PROGRESS.drawBy('the summoning', { bones: 300 }) ?? 1049078,
          },
          { message: sample.words(2), progress: 1049077 }, // completed
        ],
      }),
    'log updated': () => questLogUpdated(),
    'what is wanted': () =>
      questItemInfo({
        items: [
          { name: 'Daemon bone', item: 0xf80 },
          { name: 'Zoogi fungus', item: 0x26b7 },
        ],
      }),
    "Mondain's Legacy's conversation": () =>
      mlQuestConversation(mlQuestSheet<'close'>({ height: 500, emblem: 0x1580 }), {
        title: 1074953, // Already Dead
        text: 1074965,
      }).button(313, 455, 'close', [0x2ee6, 0x2ee8]),
  },
  {
    description:
      'The quest windows (quest-windows.ts): the offer, the conversations, the log with a quest line’s own progress, and Mondain’s Legacy’s frame.',
    file: import.meta.url,
  },
);
