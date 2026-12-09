import { system, type Being, type Creature, type Engine, type Thing } from '@uojs/server/scripting';
import type { Pets } from './creatures/pets.ts';
import { figureOf } from './_figures.ts';
import {
  button,
  column,
  dataTable,
  divider,
  entry,
  grid,
  item,
  itemBox,
  live,
  lookImage,
  previews,
  row,
  swatch,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from './_ui/index.ts';

/**
 * The Add window: [add said alone. Staff browse everything the shard can
 * make, items and creatures, by group or by a search, see one large with what
 * it is, and add it to the world: into their pack, at their feet, or wherever
 * they click (again and again, with Keep placing), so many at once, an item
 * in a colour of their choosing, a creature tamed to them. What each has
 * favoured and added lately is kept with their character.
 *
 * Items are the kinds the scripts describe (the shard's own), and every
 * graphic the client's data names, in groups by what they are: weapons,
 * armour, what is worn, containers, piles. Creatures are every kind there
 * is, in groups by how they behave; a creature from a later expansion than
 * the world's is shown, and said not to be made here.
 *
 * `[add <name|graphic> [amount]` still makes one at once; a name it does not
 * know opens this window searched for it.
 */

const ADD_WINDOW = windowKind(0x530c, import.meta.url, 'add');

/** What the window is open on. */
export type AddTab = 'items' | 'creatures';
/** Where what is added goes: into the pack (items), at one's feet, or where one clicks. */
export type AddWhere = 'pack' | 'feet' | 'click';

/** One thing that may be added, as the window shows it. */
export interface AddEntry {
  /** `k:<kind>` a scripted kind, `g:<graphic>` a plain item, `c:<kind>` a creature. */
  id: string;
  name: string;
  /** Its picture: the item's graphic, or a creature's figurine. */
  graphic: number;
  hue: number;
  /** What it is, in a few words: "weapon", "a kind of the shard's", "hostile". */
  what: string;
  /** What [add or a spawn is told: a kind's name, or a graphic. */
  makes: string | number;
  stackable: boolean;
  /** The groups it is in, beside All. */
  groups: readonly string[];
  /** What tells it from others of the same name, under its name: its graphic, or its kind. */
  tag: string;
  /** More to say of it in the window's side: hit points, the layer it is worn on. */
  lines: readonly string[];
  /** Why it cannot be made in this world, if it cannot: a creature of a later expansion. */
  barred?: string;
}

/** A group down the rail: its key, its title, and how many it has. */
export interface AddGroup {
  key: string;
  title: string;
  count: number;
}

export interface AddView {
  /** The groups of the tab open, with Favourites and Recent first and All last. */
  groups: readonly AddGroup[];
  /** What the group or search shows, in order. */
  found: readonly AddEntry[];
  /** The one chosen, where it is still there. */
  chosen?: AddEntry;
  favourite: boolean;
  /** How many items and creatures there are in all. */
  items: number;
  creatures: number;
}

export interface AddState {
  tab: AddTab;
  group: string;
  search: string;
  page: number;
  /** The id of the one chosen. */
  chosen?: string;
  /** How many items, or creatures, each add makes. */
  amount: number;
  /** The colour an item is made in: 0 for its own. */
  hue: number;
  where: AddWhere;
  /** Where one clicks: the cursor comes back after each, until it is cancelled. */
  repeat: boolean;
  /** A creature is made the pet of whoever adds it. */
  tame: boolean;
  look: 'pictures' | 'list';
  /** What the last add came to, and whether it went well. */
  said?: { words: string; good: boolean };
}

export type AddPress =
  | { tab: AddTab }
  | { group: string }
  | { page: number }
  | { choose: string }
  | { find: true }
  | { clear: true }
  | { look: 'pictures' | 'list' }
  | { where: AddWhere }
  | { repeat: true }
  | { tame: true }
  | { hue: true }
  | { ownHue: true }
  | { favourite: true }
  | { step: number }
  | { add: true };

/** Most of an amount: a pile's most, and of things that do not pile, a number that cannot flood the world. */
export const MOST_PILE = 60000;
export const MOST_COPIES = 100;
export const MOST_CREATURES = 50;
/** How many are kept in Recent. */
export const RECENT = 24;

/** Pictures: four rows of five. */
const PICTURES = 20;
/** The room a list's rows have, and the height of a row of items. */
const LIST_ROOM = 360;
const LIST_ROW = 36;

/**
 * How tall a list's rows are, and how many to a page: an item's picture fits
 * a row of 36; a creature's figurine stands taller (a lich, a banker), so
 * creatures' rows are as tall as the tallest figurine, fewer to a page, and
 * none reaches into the row above.
 */
export function listRows(tab: AddTab, found: readonly AddEntry[]): { height: number; per: number } {
  const height =
    tab === 'creatures'
      ? Math.max(
          LIST_ROW,
          itemBox(
            found.map((one) => one.graphic),
            { least: 34, most: 64 },
          )[1] + 2,
        )
      : LIST_ROW;
  return { height, per: Math.max(1, Math.floor(LIST_ROOM / height)) };
}

/** How many to a page, as they are shown. */
const perPage = (look: AddState['look'], tab: AddTab, found: readonly AddEntry[]): number =>
  look === 'pictures' ? PICTURES : listRows(tab, found).per;
const COLUMNS = 5;

const ITEM_GROUPS: readonly (readonly [key: string, title: string])[] = [
  ['kinds', "Shard's own"],
  ['weapons', 'Weapons'],
  ['armour', 'Armour'],
  ['worn', 'Clothing'],
  ['containers', 'Containers'],
  ['piles', 'Resources'],
  ['named', 'By name'],
];
const CREATURE_GROUPS: readonly (readonly [key: string, title: string])[] = [
  ['hostile', 'Hostile'],
  ['tamable', 'Tamable'],
  ['mounts', 'Mounts'],
  ['townsfolk', 'Townsfolk'],
  ['peaceful', 'Peaceful'],
  ['scripted', 'Scripted'],
];

/** A graphic as the client's are numbered: `0x0F52`. */
export const graphicName = (graphic: number): string =>
  `0x${graphic.toString(16).toUpperCase().padStart(4, '0')}`;

const NAMED_LAYERS: Readonly<Record<number, string>> = {
  1: 'held in one hand',
  2: 'held in two hands',
  3: 'worn on the feet',
  4: 'worn on the legs',
  5: 'worn on the body',
  6: 'worn on the head',
  7: 'worn on the hands',
  8: 'worn on a finger',
  10: 'worn at the neck',
  12: 'worn on the waist',
  13: 'worn on the torso',
  14: 'worn on a wrist',
  17: 'worn on the torso',
  18: 'worn in an ear',
  19: 'worn on the arms',
  20: 'worn over the back',
  21: 'a backpack',
  22: 'worn over the body',
  23: 'worn over the legs',
  24: 'worn over the legs',
};

/** Everything the shard can make, worked out once for each reading of the scripts. */
export interface AddCatalogue {
  items: AddEntry[];
  creatures: AddEntry[];
}

/** The catalogue as the engine has it now. */
export function catalogue(engine: Engine): AddCatalogue {
  const items: AddEntry[] = [];
  const kinds = engine.itemKinds();
  // The shard's own kinds of item first, each by its name.
  for (const kind of kinds.filter((one) => !one.plain)) {
    const info = engine.graphicInfo(kind.graphic);
    items.push({
      id: `k:${kind.key}`,
      name: kind.name,
      graphic: kind.graphic,
      hue: kind.hue ?? 0,
      what: "a kind of the shard's",
      makes: kind.key,
      stackable: info.stackable,
      groups: ['kinds', ...groupsOf(info)],
      tag: kind.key !== kind.name.toLowerCase() ? kind.key : graphicName(kind.graphic),
      lines: [`[add ${kind.key}`, ...linesOf(kind.graphic, info)],
    });
  }
  // Then every graphic the client's data names, and those the server knows by a name of its own.
  const known = new Map<number, string>();
  for (const plain of kinds.filter((one) => one.plain))
    if (!known.has(plain.graphic)) known.set(plain.graphic, plain.key);
  for (const [name, graphic] of Object.entries(engine.shortItemNames()))
    if (!known.has(graphic)) known.set(graphic, name);
  const count = Math.max(engine.graphicCount(), ...[...known.keys()].map((g) => g + 1));
  for (let graphic = 1; graphic < count && graphic <= 0xffff; graphic++) {
    const info = engine.graphicInfo(graphic);
    const own = known.get(graphic);
    const name = info.name.trim() || own;
    if (!name) continue;
    items.push({
      id: `g:${graphic}`,
      name,
      graphic,
      hue: 0,
      what: whatOf(info),
      makes: graphic,
      stackable: info.stackable,
      groups: [...groupsOf(info), ...(own !== undefined ? ['named'] : [])],
      tag: graphicName(graphic),
      lines: [`[add ${own ?? graphicName(graphic)}`, ...linesOf(graphic, info)],
    });
  }

  const creatures: AddEntry[] = [];
  for (const key of engine.creatureKinds()) {
    const c = engine.creatureInfo(key);
    if (!c) continue;
    const townsfolk = c.vendor || c.healer || c.banker || c.invulnerable;
    const tamable = c.taming !== undefined;
    const groups = [
      c.hostile && 'hostile',
      tamable && 'tamable',
      c.ridable && 'mounts',
      townsfolk && 'townsfolk',
      !c.hostile && !tamable && !townsfolk && 'peaceful',
      c.scripted && 'scripted',
    ].filter((one): one is string => typeof one === 'string');
    const [least, most] = c.hits;
    const barred = c.since && !engine.era.atLeast(c.since) ? c.since : undefined;
    creatures.push({
      id: `c:${key}`,
      name: c.name,
      graphic: figureOf(c.body),
      hue: c.hue,
      what: c.invulnerable
        ? 'cannot be hurt'
        : c.vendor
          ? 'sells'
          : c.healer
            ? 'heals'
            : c.banker
              ? 'a banker'
              : c.hostile
                ? 'hostile'
                : tamable
                  ? 'tamable'
                  : 'peaceful',
      makes: key,
      stackable: false,
      groups,
      tag: key,
      lines: [
        `[spawn ${key}`,
        `${least === most ? least : `${least}–${most}`} hit points`,
        `body ${c.body}${c.hue ? ` · hue ${graphicName(c.hue)}` : ''}`,
        ...(tamable ? [`tamed at ${Math.max(0, c.taming ?? 0).toFixed(1)} Animal Taming`] : []),
        ...(c.ridable ? ['may be ridden'] : []),
        ...(c.since ? [`from ${c.since.toUpperCase()}`] : []),
      ],
      ...(barred ? { barred: `Not made in this era: it came with ${barred.toUpperCase()}.` } : {}),
    });
  }
  creatures.sort(byName);
  return { items, creatures };
}

/** A name without the word before it ("a horse" is under H), to sort by. */
const bare = (name: string): string => name.replace(/^(a|an|the)\s+/i, '');

/** By name as it is sorted, then by what tells those of one name apart. */
const byName = (a: AddEntry, b: AddEntry): number =>
  bare(a.name).localeCompare(bare(b.name)) || a.tag.localeCompare(b.tag) || a.graphic - b.graphic;

type Info = ReturnType<Engine['graphicInfo']>;

function groupsOf(info: Info): string[] {
  return [
    info.weapon && 'weapons',
    info.armour && 'armour',
    info.layer > 0 && !info.weapon && !info.armour && 'worn',
    info.container && 'containers',
    info.stackable && 'piles',
  ].filter((one): one is string => typeof one === 'string');
}

function whatOf(info: Info): string {
  if (info.weapon) return 'weapon';
  if (info.armour) return 'armour';
  if (info.container) return 'container';
  if (info.layer > 0) return 'worn';
  if (info.stackable) return 'piles up';
  return 'item';
}

function linesOf(graphic: number, info: Info): string[] {
  return [
    `graphic ${graphicName(graphic)}`,
    ...(info.layer > 0 ? [NAMED_LAYERS[info.layer] ?? `worn on layer ${info.layer}`] : []),
    ...(info.stackable ? ['piles up: one item with an amount'] : []),
    ...(info.container ? ['holds things'] : []),
  ];
}

/** How well an entry answers a search: lower is better, and nothing for no match. */
function rankOf(one: AddEntry, wanted: string, graphic: number | undefined): number | undefined {
  if (graphic !== undefined && one.graphic === graphic) return 0;
  const name = one.name.toLowerCase();
  const key = typeof one.makes === 'string' ? one.makes : '';
  if (name === wanted || key === wanted) return 0;
  if (name.startsWith(wanted) || key.startsWith(wanted)) return 1;
  const at = name.indexOf(wanted);
  if (at > 0) return name[at - 1] === ' ' ? 2 : 3;
  return key.includes(wanted) ? 3 : undefined;
}

/** What a group, or a search over the whole tab, shows. */
export function entriesOf(
  all: readonly AddEntry[],
  state: Pick<AddState, 'group' | 'search'>,
  favourites: readonly string[],
  recent: readonly string[],
): AddEntry[] {
  const wanted = state.search.trim().toLowerCase();
  if (wanted) {
    const graphic = /^(0x[0-9a-f]+|\d+)$/.test(wanted) ? Number(wanted) : undefined;
    return all
      .map((one) => ({ one, rank: rankOf(one, wanted, graphic) }))
      .filter((found): found is { one: AddEntry; rank: number } => found.rank !== undefined)
      .sort((a, b) => a.rank - b.rank || a.one.name.length - b.one.name.length)
      .map((found) => found.one);
  }
  const byId = (ids: readonly string[]): AddEntry[] => {
    const index = new Map(all.map((one) => [one.id, one]));
    return ids.map((id) => index.get(id)).filter((one): one is AddEntry => one !== undefined);
  };
  if (state.group === 'favourites') return byId(favourites);
  if (state.group === 'recent') return byId(recent);
  if (state.group === 'all') return [...all];
  const shown = all.filter((one) => one.groups.includes(state.group));
  // A group of plain items reads best by name; the shard's own kinds are in their order already.
  return state.group === 'kinds' ? shown : shown.sort(byName);
}

/** The window's view of a catalogue for a state, with what one has favoured and added lately. */
export function viewOf(
  cat: AddCatalogue,
  state: AddState,
  favourites: readonly string[],
  recent: readonly string[],
): AddView {
  const all = state.tab === 'items' ? cat.items : cat.creatures;
  const ofTab = (ids: readonly string[]): string[] =>
    ids.filter((id) => (state.tab === 'creatures') === id.startsWith('c:'));
  const favs = ofTab(favourites);
  const lately = ofTab(recent);
  const groups: AddGroup[] = [
    { key: 'favourites', title: 'Favourites', count: favs.length },
    { key: 'recent', title: 'Recent', count: lately.length },
    ...(state.tab === 'items' ? ITEM_GROUPS : CREATURE_GROUPS).map(([key, title]) => ({
      key,
      title,
      count: all.filter((one) => one.groups.includes(key)).length,
    })),
    {
      key: 'all',
      title: state.tab === 'items' ? 'Every item' : 'Every creature',
      count: all.length,
    },
  ];
  const found = entriesOf(all, state, favs, lately);
  const chosen =
    state.chosen === undefined ? undefined : all.find((one) => one.id === state.chosen);
  return {
    groups,
    found,
    ...(chosen ? { chosen } : {}),
    favourite: chosen !== undefined && favourites.includes(chosen.id),
    items: cat.items.length,
    creatures: cat.creatures.length,
  };
}

// ---- the window ---------------------------------------------------------------------------------

/** The Add window for a view and a state. */
export function addSheet(view: AddView, state: AddState): Laid<AddPress> {
  const items = state.tab === 'items';
  const searching = state.search.trim() !== '';
  const rows = listRows(state.tab, view.found);
  const per = state.look === 'pictures' ? PICTURES : rows.per;
  const pages = Math.max(1, Math.ceil(view.found.length / per));
  const page = Math.min(Math.max(0, state.page), pages - 1);
  const shown = view.found.slice(page * per, page * per + per);
  const chosen = view.chosen;

  // Across the top: what it is and how much there is; the two tabs and the two ways of showing.
  const tabButton = (tab: AddTab, label: string): Node<AddPress> =>
    state.tab === tab
      ? row<AddPress>(
          { gap: 5, align: 'center', name: 'tab' },
          lookImage('lit'),
          text(label, { tone: 'lit' }),
        )
      : button<AddPress>({ tab }, { look: 'pick', label, name: 'tab' });
  const lookButton = (look: AddState['look'], label: string): Node<AddPress> =>
    button<AddPress>(
      { look },
      {
        look: state.look === look ? 'lit' : 'pick',
        label,
        labelTone: state.look === look ? 'lit' : 'label',
        name: 'look',
      },
    );
  const header = row<AddPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'header' },
    item(items ? 0x0e75 : 0x20d9, { box: [40, 36] }),
    column<AddPress>(
      { gap: 'xs', grow: 1 },
      text('Add to the world', { size: 'big', tone: 'title' }),
      text(`${view.items.toLocaleString('en')} items · ${view.creatures} creatures`, {
        tone: 'label',
      }),
    ),
    tabButton('items', 'Items'),
    tabButton('creatures', 'Creatures'),
  );
  const tools = row<AddPress>(
    { gap: 'm', align: 'center', width: 'grow', name: 'search' },
    text('Search', { tone: 'label' }),
    entry('search', { value: state.search, limit: 40 }),
    button<AddPress>({ find: true }, { look: 'okay', label: 'Find' }),
    searching && button<AddPress>({ clear: true }, { look: 'cancel', label: 'Clear' }),
    divider({ down: true, height: 20 }),
    lookButton('pictures', 'Pictures'),
    lookButton('list', 'List'),
  );

  // Down the left: each group, with how many it has; the one open lit.
  const groupButton = (group: AddGroup): Node<AddPress> => {
    const open = !searching && state.group === group.key;
    const label = `${group.title}  ${group.count.toLocaleString('en')}`;
    return open
      ? row<AddPress>(
          { gap: 5, align: 'center', name: 'group' },
          lookImage('lit'),
          text(label, { tone: 'lit', crop: true, width: 'grow' }),
        )
      : button<AddPress>({ group: group.key }, { look: 'pick', label, name: 'group' });
  };
  const [mine, groups, all] = [
    view.groups.slice(0, 2),
    view.groups.slice(2, -1),
    view.groups.slice(-1),
  ];
  const rail = column<AddPress>(
    { gap: 's', width: 150, name: 'groups' },
    mine.map(groupButton),
    divider(),
    groups.map(groupButton),
    divider(),
    all.map(groupButton),
  );

  // In the well: what the group or search shows, as pictures or as a list, over pages.
  const isChosen = (one: AddEntry): boolean => chosen?.id === one.id;
  const tile = (one: AddEntry): Node<AddPress> =>
    column<AddPress>(
      {
        gap: 'xs',
        align: 'center',
        pad: 's',
        width: 'grow',
        name: 'tile',
        ...(isChosen(one) ? { surface: 'selected' as const } : {}),
      },
      item(one.graphic, { hue: one.hue, box: [84, 48] }),
      button<AddPress>(
        { choose: one.id },
        {
          look: isChosen(one) ? 'lit' : 'small',
          label: text(one.name, {
            size: 'small',
            tone: one.barred ? 'muted' : 'body',
            crop: true,
            width: 'grow',
          }),
          gap: 'xs',
          width: 'grow',
        },
      ),
      // What tells it from others of the same name: many graphics share one, and many kinds of creature.
      text(one.tag, { size: 'small', tone: 'label', crop: true, width: 'grow' }),
    );
  const empty = text(
    searching
      ? `Nothing ${items ? 'here' : 'living'} matches "${state.search.trim()}".`
      : state.group === 'favourites'
        ? 'Nothing favoured yet: choose one, then Favourite.'
        : state.group === 'recent'
          ? 'Nothing added yet.'
          : 'Nothing in this group.',
    { tone: 'label' },
  );
  const pictures =
    shown.length === 0
      ? column<AddPress>({ grow: 1, align: 'center', justify: 'center' }, empty)
      : grid<AddPress>(
          {
            columns: Array.from({ length: COLUMNS }, () => ({ share: 1 })),
            gaps: ['s', 's'],
            width: 'grow',
            name: 'pictures',
          },
          shown.map(tile),
        );
  const table = dataTable<AddEntry, AddPress>({
    columns: [
      { width: 52 },
      { title: 'Name' },
      { title: items ? 'Graphic' : 'Kind', width: 96 },
      { title: 'What', width: 72 },
      { width: 'fit' },
    ],
    rows: shown,
    perPage: per,
    rowHeight: rows.height,
    stripes: true,
    selected: isChosen,
    cells: (one) => [
      item(one.graphic, { hue: one.hue, box: [48, rows.height - 2] }),
      text(one.name, { tone: one.barred ? 'muted' : 'body', crop: true, width: 'grow' }),
      text(one.tag, { tone: 'label', crop: true, width: 'grow' }),
      text(one.what, { tone: 'label', crop: true, width: 'grow' }),
      button<AddPress>(
        { choose: one.id },
        {
          look: isChosen(one) ? 'lit' : 'small',
          label: isChosen(one) ? 'Chosen' : 'Choose',
          labelTone: isChosen(one) ? 'body' : 'label',
        },
      ),
    ],
    empty,
  });
  const pager = row<AddPress>(
    { gap: 'm', align: 'center', justify: 'center', width: 'grow', name: 'pager' },
    page > 0 ? button<AddPress>({ page: page - 1 }, { look: 'back' }) : undefined,
    text(`Page ${page + 1} of ${pages}`, { tone: 'label' }),
    page < pages - 1 ? button<AddPress>({ page: page + 1 }, { look: 'next' }) : undefined,
  );
  const browse = column<AddPress>(
    { gap: 'm', grow: 1, name: 'browse' },
    state.look === 'pictures' ? pictures : table,
    column<AddPress>({ grow: 1 }),
    pager,
  );

  // Beside it: the one chosen, large, with what it is and how it is added.
  const detail = column<AddPress>(
    { gap: 'm', width: 256, name: 'chosen', surface: 'inset', pad: 'm' },
    chosen ? chosenSide(chosen, view.favourite, state) : nothingChosen(items),
  );

  const said = state.said;
  const footer = row<AddPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'footer' },
    text(
      said?.words ??
        (items
          ? '[add <name or graphic> [amount] makes one at once.'
          : '[spawn <kind> [count] spawns at once.'),
      { tone: said ? (said.good ? 'good' : 'bad') : 'label', crop: true, width: 'grow' },
    ),
    text(
      `${searching ? `${view.found.length.toLocaleString('en')} found` : `${view.found.length.toLocaleString('en')} shown`}`,
      { tone: 'label' },
    ),
  );

  return window<AddPress>(
    {
      title: 'Add',
      width: 960,
      height: 640,
      kind: ADD_WINDOW,
      gap: 'm',
      name: 'add',
      // In layers: what it is and the search on the band, the groups on the rail, what they hold in the well.
      header: [header, tools],
      rail,
      footer,
    },
    row<AddPress>({ gap: 'm', grow: 1, align: 'stretch', width: 'grow' }, browse, detail),
  );
}

function nothingChosen(items: boolean): Node<AddPress> {
  return column<AddPress>(
    { gap: 'm', grow: 1, align: 'center', justify: 'center' },
    item(items ? 0x0e75 : 0x2106, { box: [200, 120] }),
    text(items ? 'Choose an item' : 'Choose a creature', { tone: 'heading' }),
    text(
      items
        ? 'Its picture, what it is, and how many to add, in what colour and where, are shown here.'
        : 'Its figurine, what it is, and how many to spawn and where are shown here.',
      { tone: 'label', wrap: true, width: 'grow' },
    ),
  );
}

function chosenSide(one: AddEntry, favourite: boolean, state: AddState): Node<AddPress> {
  const items = state.tab === 'items';
  const hue = items && state.hue > 0 ? state.hue : one.hue;
  const most = items ? (one.stackable ? MOST_PILE : MOST_COPIES) : MOST_CREATURES;
  const whereButton = (where: AddWhere, label: string): Node<AddPress> =>
    button<AddPress>(
      { where },
      {
        look: state.where === where ? 'lit' : 'pick',
        label,
        labelTone: state.where === where ? 'lit' : 'label',
        name: 'where',
      },
    );
  const stepButton = (step: number, look: 'down' | 'up'): Node<AddPress> =>
    button<AddPress>({ step }, { look, name: 'step' });
  return column<AddPress>(
    { gap: 's', grow: 1, width: 'grow' },
    column<AddPress>(
      { align: 'center', width: 'grow', surface: 'well', pad: 's' },
      item(one.graphic, { hue, box: [200, 110] }),
    ),
    text(one.name, { size: 'big', tone: 'title', crop: true, width: 'grow' }),
    row<AddPress>(
      { gap: 'm', align: 'center', width: 'grow' },
      text(one.what, { tone: one.barred ? 'warn' : 'label', crop: true, width: 'grow' }),
      button<AddPress>(
        { favourite: true },
        {
          look: favourite ? 'lit' : 'pick',
          label: favourite ? 'Favoured' : 'Favourite',
          labelTone: favourite ? 'gold' : 'label',
        },
      ),
    ),
    one.lines.map((line) =>
      text(line, { size: 'small', tone: 'label', crop: true, width: 'grow' }),
    ),
    divider(),
    one.barred
      ? text(one.barred, { tone: 'warn', wrap: true, width: 'grow' })
      : [
          row<AddPress>(
            { gap: 's', align: 'center', width: 'grow', name: 'amount' },
            text(items ? 'Amount' : 'Count', { tone: 'label', width: 52 }),
            stepButton(-1, 'down'),
            entry('amount', { value: String(state.amount), limit: 5, width: 56 }),
            stepButton(1, 'up'),
            text(`of ${most.toLocaleString('en')}`, { size: 'small', tone: 'label' }),
          ),
          items &&
            row<AddPress>(
              { gap: 's', align: 'center', width: 'grow', name: 'hue' },
              text('Colour', { tone: 'label', width: 52 }),
              swatch(hue, { box: [32, 24] }),
              button<AddPress>({ hue: true }, { look: 'pick', label: 'Choose' }),
              state.hue > 0 && button<AddPress>({ ownHue: true }, { look: 'cancel', label: 'Own' }),
            ),
          !items &&
            button<AddPress>(
              { tame: true },
              {
                look: state.tame ? 'lit' : 'pick',
                label: 'Tamed to me',
                labelTone: state.tame ? 'lit' : 'label',
              },
            ),
          column<AddPress>(
            { gap: 's', name: 'where' },
            items && whereButton('pack', 'Into my pack'),
            whereButton('feet', items ? 'At my feet' : 'Beside me'),
            whereButton('click', 'Where I click'),
          ),
          state.where === 'click' &&
            button<AddPress>(
              { repeat: true },
              {
                look: state.repeat ? 'lit' : 'pick',
                label: 'Keep placing until I cancel',
                labelTone: state.repeat ? 'lit' : 'label',
              },
            ),
          column<AddPress>({ grow: 1 }),
          row<AddPress>(
            { justify: 'end', width: 'grow' },
            button<AddPress>(
              { add: true },
              { look: 'okay', label: items ? 'Add' : 'Spawn', labelTone: 'heading' },
            ),
          ),
        ],
  );
}

// ---- the system ---------------------------------------------------------------------------------

/** The Add window, for [add and others: opened on items (or `tab`), searched for `search` where it is said. */
export interface AddWindow {
  open(by: Being, options?: { search?: string; tab?: AddTab }): void;
}

const FAVOURITES = 'addWindow.favourites';
const RECENT_KEY = 'addWindow.recent';

const idsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];

export default system(
  'add-window',
  ({ engine, shard, provide, use }) => {
    let cached: { version: number; graphics: number; era: string; cat: AddCatalogue } | undefined;
    /** The catalogue, worked out again only once the scripts or the client's data have changed. */
    const cat = (): AddCatalogue => {
      const now = {
        version: engine.namesVersion,
        graphics: engine.graphicCount(),
        era: engine.era.key,
      };
      if (
        !cached ||
        cached.version !== now.version ||
        cached.graphics !== now.graphics ||
        cached.era !== now.era
      )
        cached = { ...now, cat: catalogue(engine) };
      return cached.cat;
    };

    const open = (by: Being, options: { search?: string; tab?: AddTab } = {}): void => {
      if (!by.isStaff) return;
      const search = options.search?.trim() ?? '';
      const tab: AddTab =
        options.tab ??
        (search && entriesOf(cat().items, { group: 'all', search }, [], []).length === 0
          ? entriesOf(cat().creatures, { group: 'all', search }, [], []).length > 0
            ? 'creatures'
            : 'items'
          : 'items');
      const recentOf = (): string[] => idsOf(by.saved[RECENT_KEY]);
      const favouritesOf = (): string[] => idsOf(by.saved[FAVOURITES]);
      live<AddState, AddPress>(by, {
        state: {
          tab,
          group: recentOf().some((id) => (tab === 'creatures') === id.startsWith('c:'))
            ? 'recent'
            : tab === 'items'
              ? 'kinds'
              : 'hostile',
          search,
          page: 0,
          amount: 1,
          hue: 0,
          where: tab === 'items' ? 'pack' : 'feet',
          repeat: false,
          tame: false,
          look: 'pictures',
        },
        draw: (state) => {
          if (!by.isStaff) return undefined;
          return addSheet(viewOf(cat(), state, favouritesOf(), recentOf()), state);
        },
        answer: (answer, before, window) => {
          if (!by.isStaff) return undefined;
          const pressed = answer.pressed;
          // What was typed is kept whatever was pressed: the search and the amount.
          const typed = Number.parseInt(answer.typed('amount'), 10);
          const state: AddState = {
            ...before,
            search: answer.typed('search'),
            amount: Number.isInteger(typed) ? typed : before.amount,
          };
          delete state.said;
          const view = viewOf(cat(), state, favouritesOf(), recentOf());
          const chosen = view.chosen;
          const mostOf = (one: AddEntry | undefined): number =>
            state.tab === 'creatures' ? MOST_CREATURES : one?.stackable ? MOST_PILE : MOST_COPIES;
          const fit = (s: AddState): AddState => ({
            ...s,
            amount: Math.min(mostOf(chosen), Math.max(1, s.amount)),
          });

          if ('tab' in pressed) {
            if (pressed.tab === state.tab) return fit(state);
            const recent = recentOf().some(
              (id) => (pressed.tab === 'creatures') === id.startsWith('c:'),
            );
            const rest = { ...state };
            delete rest.chosen;
            return {
              ...rest,
              tab: pressed.tab,
              group: recent ? 'recent' : pressed.tab === 'items' ? 'kinds' : 'hostile',
              page: 0,
              amount: 1,
              where:
                pressed.tab === 'items' ? 'pack' : state.where === 'pack' ? 'feet' : state.where,
            };
          }
          if ('group' in pressed) return { ...state, group: pressed.group, search: '', page: 0 };
          if ('page' in pressed) return { ...state, page: pressed.page };
          if ('find' in pressed) return { ...state, page: 0 };
          if ('clear' in pressed) return { ...state, search: '', page: 0 };
          if ('look' in pressed) {
            // The one chosen stays on the page shown.
            const at = chosen
              ? view.found.indexOf(chosen)
              : state.page * perPage(state.look, state.tab, view.found);
            return {
              ...state,
              look: pressed.look,
              page: Math.floor(Math.max(0, at) / perPage(pressed.look, state.tab, view.found)),
            };
          }
          if ('choose' in pressed) {
            const one = view.found.find((e) => e.id === pressed.choose);
            return fit({
              ...state,
              chosen: pressed.choose,
              ...(one && !one.stackable && state.tab === 'items' ? { amount: 1 } : {}),
            });
          }
          if ('where' in pressed) return fit({ ...state, where: pressed.where });
          if ('repeat' in pressed) return fit({ ...state, repeat: !state.repeat });
          if ('tame' in pressed) return fit({ ...state, tame: !state.tame });
          if ('ownHue' in pressed) return fit({ ...state, hue: 0 });
          if ('step' in pressed) return fit({ ...state, amount: state.amount + pressed.step });
          if ('favourite' in pressed) {
            if (!chosen) return state;
            const now = favouritesOf();
            by.save(
              FAVOURITES,
              now.includes(chosen.id) ? now.filter((id) => id !== chosen.id) : [chosen.id, ...now],
            );
            return fit(state);
          }
          if ('hue' in pressed) {
            if (!chosen) return state;
            // The client's own colour picker, on the item chosen.
            by.pickHue(chosen.graphic, (hue) => {
              if (window.open) window.show({ ...window.state, hue: Math.max(0, hue) });
            });
            return fit(state);
          }
          if ('add' in pressed) {
            const ready = fit(state);
            if (!chosen)
              return { ...ready, said: { words: 'Choose something first.', good: false } };
            if (!mayMake(by, ready.tab)) return { ...ready, said: notYours(ready.tab) };
            if (chosen.barred) return { ...ready, said: { words: chosen.barred, good: false } };
            if (ready.where === 'click') {
              placeByClicks(by, chosen, ready, window);
              return ready;
            }
            const words = addOne(by, chosen, ready, undefined);
            return { ...ready, said: words };
          }
          return fit(state);
        },
      });
    };

    /** Items are made as [add makes them, creatures as [spawn spawns them: each only for staff whose rank has that command. */
    const mayMake = (by: Being, tab: AddTab): boolean =>
      by.may(tab === 'items' ? 'command:add' : 'command:spawn');
    const notYours = (tab: AddTab): { words: string; good: boolean } => ({
      words:
        tab === 'items'
          ? 'Your rank cannot add items ([add).'
          : 'Your rank cannot spawn creatures ([spawn).',
      good: false,
    });

    /** Asks where, adds it there, and asks again while Keep placing is on: the window says how each went. */
    const placeByClicks = (
      by: Being,
      chosen: AddEntry,
      state: AddState,
      window: { open: boolean; state: AddState; show(state?: AddState): void },
    ): void => {
      by.pickThen(
        (picked) => {
          if (!picked || !by.isStaff) return;
          // Asked again on each click: their rank may have changed while the cursor was up.
          const said = mayMake(by, state.tab)
            ? addOne(by, chosen, state, picked)
            : notYours(state.tab);
          if (window.open) window.show({ ...window.state, said });
          if (state.repeat && said.good) placeByClicks(by, chosen, state, window);
        },
        state.tab === 'items' ? `Where should the ${chosen.name} go?` : `Where should it spawn?`,
        { ground: true },
      );
    };

    /** Adds what is chosen once (so many of it), into the pack, at one's feet, or where was clicked: what came of it. */
    const addOne = (
      by: Being,
      chosen: AddEntry,
      state: AddState,
      picked:
        | {
            being?: Being;
            thing?: Thing;
            spot?: { x: number; y: number; z?: number; map?: number };
          }
        | undefined,
    ): { words: string; good: boolean } => {
      const amount = state.amount;
      // A click is on the map of whoever clicks: the cursor's answer does not say it.
      const clicked = picked
        ? (picked.spot ??
          (picked.being ? { x: picked.being.x, y: picked.being.y, z: picked.being.z } : undefined))
        : { x: by.x, y: by.y, z: by.z };
      const spot = clicked && { ...clicked, map: clicked.map ?? by.map };
      if (state.tab === 'creatures') {
        if (!spot) return { words: 'Nobody could stand there.', good: false };
        const made: Creature[] = [];
        for (let i = 0; i < amount; i++) {
          // Placed by hand, it has no home to keep to and wanders where it will.
          const one = shard.spawn(String(chosen.makes), spot, { roams: true });
          if (!one) break;
          made.push(one);
          if (state.tame) use<Pets>('pets')?.adopt(one, by);
        }
        if (made.length === 0)
          return { words: `${chosen.name} could not be spawned there.`, good: false };
        remember(by, chosen.id);
        return {
          words: `Spawned ${made.length > 1 ? `${made.length} × ` : ''}${chosen.name}${state.tame ? ', tamed to you' : ''}${made.length === 1 ? ` (serial ${graphicName(made[0]?.serial ?? 0)})` : ''}.`,
          good: true,
        };
      }
      // Into a container clicked, where one was; otherwise where was clicked, the pack, or one's feet.
      const into = picked?.thing && picked.thing.isContainer ? picked.thing : undefined;
      const makeOne = (count: number): Thing | undefined => {
        let made: Thing | undefined;
        if (into) {
          made = shard.create(chosen.makes, by, count);
          if (made && !made.putIn(into)) {
            made.remove();
            made = undefined;
          }
        } else if (state.where === 'pack' && !picked) {
          made = by.give(chosen.makes, count) ?? shard.create(chosen.makes, by, count);
        } else if (spot) {
          made = shard.create(chosen.makes, spot, count);
        }
        if (made && state.hue > 0) made.setHue(state.hue);
        return made;
      };
      const made: Thing[] = [];
      if (chosen.stackable) {
        const one = makeOne(amount);
        if (one) made.push(one);
      } else
        for (let i = 0; i < amount; i++) {
          const one = makeOne(1);
          if (!one) break;
          made.push(one);
        }
      if (made.length === 0)
        return { words: `${chosen.name} could not be made there.`, good: false };
      remember(by, chosen.id);
      const where = into
        ? ' in the container'
        : picked
          ? ''
          : state.where === 'pack'
            ? ' in your pack'
            : ' at your feet';
      const count = chosen.stackable ? amount : made.length;
      return {
        words: `Made ${count > 1 ? `${count.toLocaleString('en')} × ` : ''}${chosen.name}${where}${made.length === 1 ? ` (serial ${graphicName(made[0]?.serial ?? 0)})` : ''}.`,
        good: true,
      };
    };

    /** Puts one at the head of Recent. */
    const remember = (by: Being, id: string): void => {
      by.save(
        RECENT_KEY,
        [id, ...idsOf(by.saved[RECENT_KEY]).filter((one) => one !== id)].slice(0, RECENT),
      );
    };

    provide('add-window', { open } satisfies AddWindow);
  },
  'The Add window: [add said alone, to browse what the shard can make and add it to the world.',
);

// ---- previews -----------------------------------------------------------------------------------

const SAMPLE_ITEMS: readonly [name: string, graphic: number, what: string, groups: string[]][] = [
  ['wand of frost', 0x0df2, "a kind of the shard's", ['kinds']],
  ['dagger', 0x0f52, 'weapon', ['weapons']],
  ['katana', 0x13ff, 'weapon', ['weapons']],
  ['viking sword', 0x13b9, 'weapon', ['weapons']],
  ['war axe', 0x13b0, 'weapon', ['weapons']],
  ['bow', 0x13b2, 'weapon', ['weapons']],
  ['plate chest', 0x1415, 'armour', ['armour']],
  ['plate helm', 0x1412, 'armour', ['armour']],
  ['heater shield', 0x1b76, 'armour', ['armour']],
  ['fancy shirt', 0x1efd, 'worn', ['worn']],
  ['robe', 0x1f03, 'worn', ['worn']],
  ['wooden chest', 0x0e42, 'container', ['containers']],
  ['wooden chest', 0x0e43, 'container', ['containers']],
  ['backpack', 0x0e75, 'container', ['containers']],
  ['gold coin', 0x0eed, 'piles up', ['piles']],
  ['black pearl', 0x0f7a, 'piles up', ['piles']],
  ['iron ingot', 0x1bf2, 'piles up', ['piles']],
  ['lantern', 0x0a25, 'item', []],
  ['crystal ball', 0x0e2e, 'item', []],
  ['spellbook', 0x0efa, 'item', []],
  ['potion of healing', 0x0f0c, 'item', []],
  ['anvil', 0x0faf, 'item', []],
  ['forge', 0x0fb1, 'item', []],
];
const SAMPLE_CREATURES: readonly [
  key: string,
  name: string,
  body: number,
  what: string,
  groups: string[],
][] = [
  ['dragon', 'a dragon', 59, 'hostile', ['hostile', 'tamable']],
  ['lich', 'a lich', 24, 'hostile', ['hostile']],
  ['ettin', 'an ettin', 18, 'hostile', ['hostile']],
  ['horse', 'a horse', 0xcc, 'tamable', ['tamable', 'mounts']],
  ['darkhorse', 'a horse', 0xe4, 'tamable', ['tamable', 'mounts']],
  ['cat', 'a cat', 0xc9, 'tamable', ['tamable']],
  ['dog', 'a dog', 0xd9, 'tamable', ['tamable']],
  ['healer', 'the healer', 400, 'heals', ['townsfolk']],
  ['banker', 'the banker', 401, 'a banker', ['townsfolk']],
];

function sampleCatalogue(): AddCatalogue {
  return {
    items: SAMPLE_ITEMS.map(([name, graphic, what, groups]) => ({
      id: groups.includes('kinds') ? `k:${name}` : `g:${graphic}`,
      name,
      graphic,
      hue: name === 'wand of frost' ? 0x0480 : 0,
      what,
      makes: groups.includes('kinds') ? name : graphic,
      stackable: groups.includes('piles'),
      groups,
      tag: graphicName(graphic),
      lines: [
        `[add ${groups.includes('kinds') ? name : graphicName(graphic)}`,
        `graphic ${graphicName(graphic)}`,
        ...(groups.includes('piles') ? ['piles up: one item with an amount'] : []),
      ],
    })),
    creatures: SAMPLE_CREATURES.map(([key, name, body, what, groups]) => ({
      id: `c:${key}`,
      name,
      graphic: figureOf(body),
      hue: 0,
      what,
      makes: key,
      stackable: false,
      groups,
      tag: key,
      lines: [`[spawn ${key}`, '400–450 hit points', `body ${body}`],
    })),
  };
}

const sampleState = (more: Partial<AddState> = {}): AddState => ({
  tab: 'items',
  group: 'all',
  search: '',
  page: 0,
  amount: 1,
  hue: 0,
  where: 'pack',
  repeat: false,
  tame: false,
  look: 'pictures',
  ...more,
});

const sampleSheet = (
  state: AddState,
  favourites: readonly string[] = ['g:3922'],
  recent: readonly string[] = ['g:3922', 'k:wand of frost', 'c:dragon'],
): Laid<AddPress> => addSheet(viewOf(sampleCatalogue(), state, favourites, recent), state);

previews(
  'add',
  {
    'items, nothing chosen': () => sampleSheet(sampleState()),
    'a weapon chosen, coloured': () =>
      sampleSheet(sampleState({ group: 'weapons', chosen: 'g:5119', hue: 0x0489, amount: 3 })),
    'a pile chosen, where I click, keep placing': () =>
      sampleSheet(
        sampleState({
          group: 'piles',
          chosen: 'g:3821',
          amount: 5000,
          where: 'click',
          repeat: true,
          said: { words: 'Made 5,000 × gold coin (serial 0x40001A2C).', good: true },
        }),
      ),
    'as a list': () => sampleSheet(sampleState({ look: 'list', chosen: 'g:3922' })),
    'searched for a word': () => sampleSheet(sampleState({ search: 'sword', chosen: 'g:5049' })),
    'creatures, a dragon chosen, tamed': () =>
      sampleSheet(
        sampleState({
          tab: 'creatures',
          group: 'all',
          chosen: 'c:dragon',
          where: 'feet',
          tame: true,
          amount: 2,
        }),
      ),
    'creatures as a list: two kinds of one name, told apart': () =>
      sampleSheet(
        sampleState({ tab: 'creatures', look: 'list', where: 'feet', chosen: 'c:darkhorse' }),
      ),
    'creatures, nothing matches': () =>
      sampleSheet(sampleState({ tab: 'creatures', search: 'balron', where: 'feet' })),
    'favourites, none yet': () => sampleSheet(sampleState({ group: 'favourites' }), []),
  },
  {
    description:
      '[add said alone: everything the shard can make, items and creatures, to browse, search and add to the world.',
    file: import.meta.url,
  },
);
