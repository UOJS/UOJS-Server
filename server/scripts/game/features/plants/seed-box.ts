import { item, system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { Houses } from '../../housing/houses.ts';
import { Sheet, accessWindow, previews, windowKind, type Choice } from '../../_ui/index.ts';
import { colourOf, seedName } from './_data.ts';

/**
 * The seed box, from High Seas: Publish 73 (17 November 2011) added it to
 * the veterans' rewards for the game's fourteenth year, "This box will
 * identify all seeds put into the box, it will hold and organize up to 500
 * seeds"; its update let seeds be dragged onto it. It is a fourth year's
 * reward (game/features/veteran-rewards/index.ts), blessed, a stone heavy.
 *
 * A seed dropped on it goes in (1151846), known for what it is from then on,
 * one of a kind and colour joining those already there; anything else will
 * not (1151838), nor more than five hundred seeds (1151839). Double-clicked
 * from the pack, or locked down within three paces by whoever its access
 * level lets in (its owner's at first; Set Access Level on its menu, for the
 * house's owner or whoever locked it down), it shows its seeds twenty to a
 * page (1151850, Page ~1~ of ~2~); a seed chosen offers to take one out or
 * all of them (1151840, 1151841), to put another seed in before or after it
 * (1151851, 1151852, then a seed picked: 1151849), or to shift it right or
 * left a place (1151842, 1151843). Taken out, seeds go to the pack (1151844
 * if there is no room, and they stay). It looks full while it holds any.
 * Later boxes hold five thousand, of three hundred kinds; this is the box
 * of Publish 73's words.
 *
 * Offered as "seed-box".
 */

const EMPTY = { east: 0x4b58, south: 0x4b5a } as const;
const FULL = { east: 0x4b59, south: 0x4b5b } as const;
const MOST = 500;
const PER_PAGE = 20;
const SEED = 0x0dcf;
const WINDOW = windowKind(0x5bb1, import.meta.url, 'the seed box');
const INFO = windowKind(0x5bb2, import.meta.url, "a seed box's seed");
const ACCESS = windowKind(0x5bb3, import.meta.url, "the seed box's Set Access Level");

/** One kind of seed the box holds, or a gap left by shifting. */
type Entry = { type: string; hue: string; amount: number; image: number } | null;
type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';

/** The access levels a box locked down may be set to. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];

/** What the box's window's buttons stand for: a page before or after, or a place in the box. */
type GridPress = 'back' | 'on' | { entry: number };
/** What a seed's window's buttons do. */
type EntryPress = 'one' | 'all' | 'before' | 'after' | 'right' | 'left';

/** What the box's window shows: what it holds, in its order (gaps as nothing), and the page asked for. */
export interface SeedGridView {
  entries: readonly Entry[];
  page: number;
}

/** The pages a box's seeds take, and the one shown (within them). */
function pageOf(view: SeedGridView): { at: number; pages: number } {
  const pages = Math.max(1, Math.ceil(view.entries.length / PER_PAGE));
  return { at: Math.min(Math.max(1, view.page), pages), pages };
}

/**
 * The box's window, as the game draws it: its picture, the page of twenty
 * (four across), each seed a button of its picture with the seed in its
 * colour and how many, the page's number and the arrows to the pages before
 * and after.
 */
function gridSheet(view: SeedGridView): Sheet<GridPress> {
  const { at, pages } = pageOf(view);
  const sheet = new Sheet<GridPress>({
    width: 300,
    height: 380,
    frame: 0,
    kind: WINDOW,
    at: [100, 100],
  })
    .picture(0, 0, 2172)
    .cliloc(100, 345, 300, 20, 1151850, { color: 0x7fff, args: `${at}\t${pages}` }); // Page ~1_CUR~ of ~2_MAX~
  if (at > 1) sheet.button(45, 345, 'back', [5603, 5603]);
  if (at < pages) sheet.button(235, 345, 'on', [5601, 5601]);
  view.entries.slice((at - 1) * PER_PAGE, at * PER_PAGE).forEach((entry, i) => {
    if (!entry) return;
    const x = 15 + (i % 4) * 70;
    const y = 15 + Math.floor(i / 4) * 67;
    sheet
      .button(x, y, { entry: (at - 1) * PER_PAGE + i }, [entry.image, entry.image])
      .add({ x, y: y + 30, item: SEED, hue: colourOf(entry.hue).hue })
      .text(x + 30, y + 40, String(entry.amount), 0x481);
  });
  return sheet;
}

/** What a seed's window shows: the seed, its place, and whether a gap is just before it. */
export interface SeedEntryView {
  entry: NonNullable<Entry>;
  index: number;
  gapBefore: boolean;
}

/** One seed's window: how many of what, take one or all out, put another before (not first) or after it, shift it right, or left into a gap. */
function entrySheet(view: SeedEntryView): Sheet<EntryPress> {
  const { entry, index } = view;
  const sheet = new Sheet<EntryPress>({
    width: 300,
    height: 280,
    frame: 0,
    kind: INFO,
    at: [420, 100],
  })
    .panel(0, 0, 300, 280, 5170)
    .text(
      30,
      25,
      `${entry.amount} ${seedName(entry.type, entry.hue, true)}${entry.amount === 1 ? '' : 's'}`,
      0x3e9,
    );
  const row = (y: number, value: EntryPress, cliloc: number, args?: string): void =>
    void sheet
      .button(30, y, value, [10740, 10740])
      .cliloc(50, y, 150, 20, cliloc, { color: 0x3def, ...(args ? { args } : {}) });
  row(60, 'one', 1151840); // Remove: 1
  row(90, 'all', 1151841, String(entry.amount)); // Remove: ~1_val~
  if (index > 0) row(120, 'before', 1151851); // Insert Seed Before
  row(150, 'after', 1151852); // Insert Seed After
  row(180, 'right', 1151842); // Shift Right
  if (index > 0 && view.gapBefore) row(210, 'left', 1151843); // Shift Left
  return sheet;
}

/** Seeds made up for the previews: so many of five kinds, here and there a gap where one was shifted. */
const sampleSeeds = (count: number): Entry[] =>
  Array.from({ length: count }, (_, i) =>
    i % 7 === 3
      ? null
      : {
          type: ['fern', 'lilies', 'poppies', 'snowdrops', 'campion flowers'][i % 5]!,
          hue: ['plain', 'red', 'blue', 'yellow', 'bright orange'][i % 5]!,
          amount: 1 + ((i * 7) % 40),
          image: 2183 + (i % 3),
        },
  );
const toEntry = (pressed: unknown) =>
  typeof pressed === 'object' && pressed !== null && 'entry' in pressed
    ? { window: 'seed box seed', preview: 'after a gap' }
    : undefined;

previews(
  'seed box',
  {
    'a few seeds': { draw: () => gridSheet({ entries: sampleSeeds(6), page: 1 }), leads: toEntry },
    'a full page, more after': {
      draw: () => gridSheet({ entries: sampleSeeds(45), page: 1 }),
      leads: (pressed) => (pressed === 'on' ? 'the last page' : toEntry(pressed)),
    },
    'the last page': {
      draw: () => gridSheet({ entries: sampleSeeds(45), page: 3 }),
      leads: (pressed) => (pressed === 'back' ? 'a full page, more after' : toEntry(pressed)),
    },
    empty: () => gridSheet({ entries: [], page: 1 }),
  },
  {
    description:
      'The seed box double-clicked: its seeds twenty to a page, each a button to its own window.',
    file: import.meta.url,
  },
);
previews(
  'seed box seed',
  {
    'the first seed': () =>
      entrySheet({
        entry: { type: 'fern', hue: 'red', amount: 1, image: 2183 },
        index: 0,
        gapBefore: false,
      }),
    'after a gap': () =>
      entrySheet({
        entry: { type: 'campion flowers', hue: 'bright orange', amount: 37, image: 2184 },
        index: 4,
        gapBefore: true,
      }),
  },
  {
    description:
      'A seed in the seed box chosen: take one or all out, put another in beside it, or shift it.',
    file: import.meta.url,
  },
);

/** The box's Set Access Level window, the level in force lit. */
const accessSheet = (now: Level) =>
  accessWindow({ look: 'simple', kind: ACCESS, choices: LEVELS, now });

previews(
  'seed box access',
  {
    'owner only': () => accessSheet('owner'),
    anyone: () => accessSheet('anyone'),
  },
  {
    description: "The seed box's Set Access Level, locked down in a house.",
    file: import.meta.url,
  },
);

export interface SeedBox {
  /** What a box holds, in its order (gaps as nothing). */
  entriesOf(box: Thing): Entry[];
  /** Puts a seed in, before a place if one is said: why not (a cliloc), or nothing. */
  add(box: Thing, seed: Thing, by: Being, at?: number): number | undefined;
  /** Takes so many of an entry out to the pack: why not, or nothing. */
  take(box: Thing, index: number, amount: number, by: Being): number | undefined;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
}

const seedBox = system(
  'seed-box',
  ({ engine, use, provide }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const entriesOf = (box: Thing): Entry[] => [
      ...((box.data['seeds'] as Entry[] | undefined) ?? []),
    ];
    const total = (box: Thing): number =>
      entriesOf(box).reduce((sum, one) => sum + (one?.amount ?? 0), 0);
    const levelOf = (box: Thing): Level => (box.data['level'] as Level | undefined) ?? 'owner';
    const lockedIn = (box: Thing): number | undefined =>
      typeof box.data['lockedDown'] === 'number' && box.spot && box.map !== undefined
        ? engine.houseAt({ map: box.map, ...box.spot })?.serial
        : undefined;
    const ownsLockdown = (by: Being, box: Thing, house: number): boolean =>
      houses()?.owns(by, house) === true || box.data['lockedDown'] === by.serial;

    /** Whether someone may open it: from their pack, or locked down where its level lets them, within three paces. */
    function mayOpen(box: Thing, by: Being): boolean {
      if (by.pack && box.isWithin(by.pack)) return true;
      if (!box.spot || box.map !== by.map || by.distanceTo({ map: by.map, ...box.spot }) > 3)
        return false;
      const house = lockedIn(box);
      if (house === undefined) return by.isStaff || !box.holder;
      return (
        by.isStaff ||
        ownsLockdown(by, box, house) ||
        houses()?.secureAccess(by, house, levelOf(box)) === true
      );
    }

    /** Saves what it holds, trimmed of gaps at its end, and shows it full or empty. */
    function save(box: Thing, entries: Entry[]): void {
      while (entries.length > 0 && entries.at(-1) === null) entries.pop();
      box.set('seeds', entries);
      const south = box.graphic === EMPTY.south || box.graphic === FULL.south;
      const filled = entries.some((one) => one !== null);
      engine.setGraphic(
        box,
        filled ? (south ? FULL.south : FULL.east) : south ? EMPTY.south : EMPTY.east,
      );
    }

    function add(box: Thing, seed: Thing, by: Being, at?: number): number | undefined {
      if (seed.kind !== 'seed') return 1151838; // This item cannot be stored in the seed box.
      if (total(box) + seed.amount > MOST) return 1151839; // There is not enough room in the box.
      const type = String(seed.data['plantType']);
      const hue = String(seed.data['plantHue'] ?? 'plain');
      const entries = entriesOf(box);
      const have = entries.findIndex((one) => one?.type === type && one.hue === hue);
      if (have >= 0)
        entries[have] = { ...entries[have]!, amount: entries[have]!.amount + seed.amount };
      else {
        const entry: Entry = {
          type,
          hue,
          amount: seed.amount,
          image: 2183 + Math.floor(Math.random() * 3),
        };
        if (at !== undefined && at >= 0 && at <= entries.length) entries.splice(at, 0, entry);
        else entries.push(entry);
      }
      seed.remove();
      save(box, entries);
      by.tellCliloc(1151846); // You put the seed in the seedbox.
      return undefined;
    }

    function take(box: Thing, index: number, amount: number, by: Being): number | undefined {
      const entries = entriesOf(box);
      const entry = entries[index];
      if (!entry) return undefined;
      const n = Math.min(amount, entry.amount);
      if (!by.pack?.fits(SEED, 1)) return 1151844; // There is not enough room in your backpack!
      const seed = by.give('seed');
      if (!seed) return 1151844;
      if (n > 1) seed.setAmount(n);
      // Known for what it is: the box has said.
      seed.set('plantType', entry.type);
      seed.set('plantHue', entry.hue);
      seed.set('showType', true);
      seed.setHue(colourOf(entry.hue).hue);
      seed.rename(seedName(entry.type, entry.hue, true));
      // All taken, it leaves no gap: only shifting leaves one.
      if (n >= entry.amount) entries.splice(index, 1);
      else entries[index] = { ...entry, amount: entry.amount - n };
      save(box, entries);
      return undefined;
    }

    /** The box's window: its seeds, twenty to a page. */
    function show(box: Thing, by: Being, page = 1): void {
      if (!mayOpen(box, by)) return by.tellCliloc(1061637, box); // You are not allowed to access this.
      const view: SeedGridView = { entries: entriesOf(box), page };
      const { at } = pageOf(view);
      gridSheet(view).showThen(by, (answer) => {
        if (!answer || !box.exists) return;
        const pressed = answer.pressed;
        if (pressed === 'back') return show(box, by, at - 1);
        if (pressed === 'on') return show(box, by, at + 1);
        info(box, by, pressed.entry, at);
      });
    }

    /** One seed's window: take one or all out, put another in before or after it, shift it. */
    function info(box: Thing, by: Being, index: number, page: number): void {
      const entries = entriesOf(box);
      const entry = entries[index];
      if (!entry) return show(box, by, page);
      const gapBefore = index > 0 && entries[index - 1] === null;
      entrySheet({ entry, index, gapBefore }).showThen(by, (answer) => {
        if (!answer || !box.exists || !mayOpen(box, by)) return;
        const said = (no: number | undefined): void => {
          if (no !== undefined) by.tellCliloc(no);
          show(box, by, page);
        };
        const now = entriesOf(box);
        // The box changed while this window was open (another's hand in it): its seeds as they now are.
        const there = now[index];
        if (!there || there.type !== entry.type || there.hue !== entry.hue)
          return show(box, by, page);
        switch (answer.pressed) {
          case 'one':
            return said(take(box, index, 1, by));
          case 'all':
            return said(take(box, index, there.amount, by));
          case 'before':
          case 'after': {
            const before = answer.pressed === 'before';
            by.tellCliloc(1151849); // Click this button and target a seed to add it here.
            return by.pickThen(
              (picked) => {
                const seed = picked?.thing;
                if (!seed || !box.exists) return;
                if (!by.pack || !seed.isWithin(by.pack)) return said(1151838);
                said(add(box, seed, by, before ? index : index + 1));
              },
              undefined,
              { ground: false },
            );
          }
          case 'right':
            now.splice(index, 0, null);
            save(box, now);
            return show(box, by, Math.ceil((index + 2) / PER_PAGE));
          case 'left':
            if (index > 0 && now[index - 1] === null) {
              now.splice(index - 1, 1);
              save(box, now);
            }
            return show(box, by, Math.ceil(index / PER_PAGE));
        }
      });
    }

    /** Set Access Level, for the house's owner or whoever locked it down. */
    function setLevel(box: Thing, by: Being): void {
      const house = lockedIn(box);
      if (house === undefined || !ownsLockdown(by, box, house)) return;
      accessSheet(levelOf(box)).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || !box.exists || level === levelOf(box)) return by.tellCliloc(1061281); // Access level unchanged.
        box.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    const thingMenu = (
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] => {
      if (thing.kind !== 'seed box') return [];
      const house = lockedIn(thing);
      return house !== undefined && ownsLockdown(viewer, thing, house)
        ? [{ cliloc: 3006203, range: 6, run: () => setLevel(thing, viewer) }] // Set Access Level
        : [];
    };

    function receive(box: Thing, given: Thing, by: Being): boolean {
      if (!mayOpen(box, by)) {
        by.tellCliloc(1061637, box);
        return false;
      }
      const no = add(box, given, by);
      if (no !== undefined) {
        by.tellCliloc(no);
        return false;
      }
      show(
        box,
        by,
        Math.ceil(
          (entriesOf(box).findIndex((one) => one?.type === given.data['plantType']) + 1) / PER_PAGE,
        ),
      );
      return true;
    }

    function tooltip(box: Thing): TooltipLine[] {
      return [
        ...(box.data['rewardYear'] !== undefined ? [{ cliloc: 1076220 }] : []), // 4th Year Veteran Reward
        { cliloc: 1151847, args: `${total(box)}\t${MOST}` }, // Seeds in Box: ~1_val~ / ~2_val~
      ];
    }

    provide('seed-box', {
      entriesOf,
      add,
      take,
      thingMenu,
      show,
      receive,
      tooltip,
    } satisfies SeedBox & Record<string, unknown>);
  },
  {
    about:
      "The seed box, from High Seas' Publish 73: a veteran's reward that keeps and sorts up to five hundred seeds.",
    since: 'hs',
  },
);

type Own = SeedBox & {
  show(box: Thing, by: Being, page?: number): void;
  receive(box: Thing, given: Thing, by: Being): boolean;
  tooltip(box: Thing): TooltipLine[];
};
const own = (thing: Thing): Own | undefined => thing.engine.service<Own>('seed-box');

export default [
  seedBox,
  item('seed box', {
    graphic: EMPTY.east,
    alsoGraphics: [FULL.east, EMPTY.south, FULL.south],
    since: 'hs',
    onCreate(box) {
      box.set('blessed', true);
      box.set('weight', 10);
      box.set('level', 'owner');
    },
    onUse: (box, by) => own(box)?.show(box, by),
    onReceive: (box, given, by) => own(box)?.receive(box, given, by) ?? false,
    tooltip: (box) => own(box)?.tooltip(box) ?? [],
  }),
];
