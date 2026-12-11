import { system, type Being } from '@uojs/server/scripting';
import {
  button,
  entry,
  live,
  lookImage,
  previews,
  row,
  text,
  tree,
  window,
  windowKind,
  type Laid,
  type Node,
  type TreeNode,
} from './_ui/index.ts';
import { placeInWords, spotAtPlace } from './_places.ts';

/**
 * The Go window: [go said alone. Every named place the shard has in this
 * era, on one map at a time, as a tree of its groups (Dungeons, Despise,
 * then each level); a place chosen takes them there, as [go <place> does,
 * and the window stays open for the next. A search shows only the places
 * whose name and groups hold every word, their groups open.
 */
const GO_WINDOW = windowKind(0x530e, import.meta.url, 'go');

/**
 * A place as the window shows it. `id` says which it is by where it is and what it is called
 * (`placeId`), so a button still means the place it showed after the list has changed (a new
 * era's places come in, an old one's go).
 */
export interface GoPlace {
  id: string;
  name: string;
  path: readonly string[];
  map: number;
}

/** A map down the side, with how many places it has. */
export interface GoMap {
  id: number;
  name: string;
  count: number;
}

export interface GoView {
  maps: readonly GoMap[];
  /** Every place, on every map. */
  places: readonly GoPlace[];
}

export interface GoState {
  map: number;
  /** The groups open, by their keys (`g:/Dungeons/Despise`). */
  open: readonly string[];
  /** While searching, where every group found is open: those closed. */
  shut: readonly string[];
  page: number;
  search: string;
  /** The place last gone to, lit. */
  last?: string;
  said?: { words: string; good: boolean };
}

export type GoPress =
  | { map: number }
  | { toggle: string }
  | { go: string }
  | { page: number }
  | { find: true }
  | { clear: true };

/** Which place it is: its map, where it is (its height too, for a floor above another), its groups and its name. */
export const placeId = (place: {
  map: number;
  x: number;
  y: number;
  z?: number;
  path: readonly string[];
  name: string;
}): string =>
  `${place.map}:${place.x}:${place.y}:${place.z ?? ''}:${place.path.join('/')}:${place.name}`;

const byName = (a: string, b: string): number =>
  a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

/** The words looked for: little words ("shrine of valor") need not be in a name, as [go has it. */
export const searchWordsOf = (search: string): string[] =>
  search
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '' && !['of', 'the', 'a', 'an'].includes(word));

/** Whether a place's name and groups hold every word. */
const answers = (place: GoPlace, words: readonly string[]): boolean => {
  const said = `${place.name} ${place.path.join(' ')}`.toLowerCase();
  return words.every((word) => said.includes(word));
};

/**
 * The places as a tree: each group a branch (`g:` and its path), with how many places are in
 * it, its groups first and then its places, each by name (Level 2 before Level 10); each place
 * a leaf (`p:` and its id).
 */
export function placeTree(places: readonly GoPlace[]): TreeNode<string>[] {
  interface Branch {
    key: string;
    label: string;
    groups: Map<string, Branch>;
    leaves: GoPlace[];
    count: number;
  }
  const root: Branch = { key: '', label: '', groups: new Map(), leaves: [], count: 0 };
  for (const place of places) {
    let at = root;
    for (const group of place.path) {
      let next = at.groups.get(group);
      if (!next) {
        next = {
          key: `${at.key}/${group}`,
          label: group,
          groups: new Map(),
          leaves: [],
          count: 0,
        };
        at.groups.set(group, next);
      }
      next.count++;
      at = next;
    }
    at.leaves.push(place);
  }
  const nodes = (branch: Branch): TreeNode<string>[] => [
    ...[...branch.groups.values()]
      .sort((a, b) => byName(a.label, b.label))
      .map((group) => ({
        key: `g:${group.key}`,
        label: `${group.label} (${group.count})`,
        children: nodes(group),
      })),
    ...[...branch.leaves]
      .sort((a, b) => byName(a.name, b.name))
      .map((place) => ({ key: `p:${place.id}`, label: place.name })),
  ];
  return nodes(root);
}

/** The window for a view and a state. */
export function goSheet(view: GoView, state: GoState): Laid<GoPress> {
  const words = searchWordsOf(state.search);
  const searching = words.length > 0;
  const onMap = view.places.filter((place) => place.map === state.map);
  const shown = searching ? onMap.filter((place) => answers(place, words)) : onMap;
  const nodes = placeTree(shown);
  const mapName = view.maps.find((one) => one.id === state.map)?.name ?? 'this map';

  const mapButton = (one: GoMap): Node<GoPress> => {
    const label = `${one.name}  ${one.count.toLocaleString('en')}`;
    return one.id === state.map
      ? row<GoPress>(
          { gap: 5, align: 'center', name: 'map' },
          lookImage('lit'),
          text(label, { tone: 'lit', crop: true, width: 'grow' }),
        )
      : button<GoPress>({ map: one.id }, { look: 'pick', label, name: 'map' });
  };

  const header = row<GoPress>(
    { gap: 'm', align: 'center', width: 'grow', name: 'search' },
    text('Search', { tone: 'label' }),
    entry('search', { value: state.search, limit: 40 }),
    button<GoPress>({ find: true }, { look: 'okay', label: 'Find' }),
    searching && button<GoPress>({ clear: true }, { look: 'cancel', label: 'Clear' }),
  );

  const said = state.said;
  const count = searching
    ? `${shown.length.toLocaleString('en')} of ${onMap.length.toLocaleString('en')} found`
    : `${onMap.length.toLocaleString('en')} places`;
  const footer = row<GoPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'footer' },
    text(said?.words ?? 'Open a group and choose a place to go there.', {
      tone: said ? (said.good ? 'good' : 'bad') : 'label',
      crop: true,
      width: 'grow',
    }),
    text(count, { tone: 'label' }),
  );

  return window<GoPress>(
    {
      title: `Go: ${mapName}`,
      width: 660,
      height: 600,
      kind: GO_WINDOW,
      gap: 'm',
      header,
      rail: view.maps.map(mapButton),
      footer,
    },
    nodes.length > 0
      ? tree<string, GoPress>({
          nodes,
          // While searching, every group that holds a place found is open, unless closed.
          open: searching ? (key) => !state.shut.includes(key) : (key) => state.open.includes(key),
          toggle: (key) => ({ toggle: key }),
          // A place goes there; a group's words open or close it, as its button does.
          pick: (key) => (key.startsWith('p:') ? { go: key.slice(2) } : { toggle: key }),
          ...(state.last !== undefined ? { selected: `p:${state.last}` } : {}),
          page: state.page,
          rowHeight: 22,
          height: 'grow',
          pager: { turn: (page) => ({ page }) },
        })
      : text(
          searching
            ? `No place on ${mapName} answers to that.`
            : `${mapName} has no named places in this era.`,
          { tone: 'label', wrap: true, width: 'grow' },
        ),
  );
}

// ---- the system ---------------------------------------------------------------------------------

/** The Go window, for [go said alone: opened on the map named, else on the one they are on. */
export interface GoWindow {
  open(by: Being, map?: number): void;
}

export default system(
  'go-window',
  ({ engine, provide }) => {
    /** Every place of the era, and the maps with any; the map shown among them even with none. */
    const viewOf = (shown?: number): GoView => {
      const places = engine.places().map((place) => ({
        id: placeId(place),
        name: place.name,
        path: place.path,
        map: place.map,
      }));
      const counts = new Map<number, number>();
      for (const place of places) counts.set(place.map, (counts.get(place.map) ?? 0) + 1);
      if (shown !== undefined && !counts.has(shown)) counts.set(shown, 0);
      const maps = [...counts.keys()]
        .sort((a, b) => a - b)
        .map((id) => ({ id, name: engine.mapName(id), count: counts.get(id) ?? 0 }));
      return { maps, places };
    };

    const open = (by: Being, map?: number): void => {
      if (!by.may('command:go')) return;
      const view = viewOf();
      // The map asked for (even one with no places in this era, which says so), else the one
      // they stand on, else the first with places.
      const start =
        map ?? (view.maps.some((one) => one.id === by.map) ? by.map : (view.maps[0]?.id ?? by.map));
      live<GoState, GoPress>(by, {
        state: { map: start, open: [], shut: [], page: 0, search: '' },
        draw: (state) => {
          if (!by.may('command:go')) {
            by.tell('Your rank can no longer use [go.');
            return undefined;
          }
          return goSheet(viewOf(state.map), state);
        },
        answer: (answer, before) => {
          if (!by.may('command:go')) return undefined;
          const pressed = answer.pressed;
          // What was typed is kept whatever was pressed.
          // Groups closed in one search are not carried into another.
          const typed = answer.typed('search');
          // A search in other words (not in other letters or spaces) is another search.
          const another = searchWordsOf(typed).join(' ') !== searchWordsOf(before.search).join(' ');
          const state: GoState = {
            ...before,
            search: typed,
            ...(another ? { shut: [] } : {}),
          };
          delete state.said;
          if ('map' in pressed) return { ...state, map: pressed.map, open: [], shut: [], page: 0 };
          if ('page' in pressed) return { ...state, page: pressed.page };
          if ('find' in pressed) return { ...state, shut: [], page: 0 };
          if ('clear' in pressed) return { ...state, search: '', shut: [], page: 0 };
          if ('toggle' in pressed) {
            const key = pressed.toggle;
            // A search changed since: its results are shown all open, the press being for the last.
            if (another) return state;
            // In what was found (as the window showed it), every group is open unless closed.
            if (searchWordsOf(before.search).length > 0)
              return {
                ...state,
                shut: state.shut.includes(key)
                  ? state.shut.filter((one) => one !== key)
                  : [...state.shut, key],
              };
            // A group closed closes those inside it too, so opening it again shows it as it was first.
            const open = state.open.includes(key)
              ? state.open.filter((one) => one !== key && !one.startsWith(`${key}/`))
              : [...state.open, key];
            return { ...state, open };
          }
          // A place: gone to as [go <place> goes, the window kept open for the next.
          const place = engine.places().find((one) => placeId(one) === pressed.go);
          if (!place) return { ...state, said: { words: 'That place is gone.', good: false } };
          const words = placeInWords(engine, place);
          const to = spotAtPlace(engine, place);
          if (!to)
            return {
              ...state,
              said: { words: `There is nowhere to stand at ${words}.`, good: false },
            };
          if (!engine.teleport(by, to))
            return { ...state, said: { words: 'That is off the map.', good: false } };
          return {
            ...state,
            last: pressed.go,
            said: { words: `You go to ${place.name}.`, good: true },
          };
        },
      });
    };

    provide('go-window', { open } satisfies GoWindow);
  },
  'The Go window: [go said alone, every named place by map and group, a click from going there.',
);

// ---- previews -----------------------------------------------------------------------------------

const SAMPLE_MAPS: readonly GoMap[] = [
  { id: 0, name: 'Felucca', count: 14 },
  { id: 1, name: 'Trammel', count: 3 },
  { id: 2, name: 'Ilshenar', count: 2 },
  { id: 3, name: 'Malas', count: 1 },
  { id: 4, name: 'Tokuno', count: 1 },
  { id: 5, name: 'Ter Mur', count: 1 },
];

const SAMPLE_PLACES: readonly GoPlace[] = [
  ...[1, 2, 3, 4, 5].map((level, i) => ({
    id: String(i),
    name: `Despise Level ${level}`,
    path: ['Dungeons', 'Despise'],
    map: 0,
  })),
  { id: '5', name: 'Despise Entrance', path: ['Dungeons', 'Despise'], map: 0 },
  { id: '6', name: 'Shame Level 1', path: ['Dungeons', 'Shame'], map: 0 },
  { id: '7', name: 'Britain Bank', path: ['Towns', 'Britain', 'Banks'], map: 0 },
  {
    id: '8',
    name: "Britain's Premier Provisioners and Fish Shoppe",
    path: ['Towns', 'Britain', 'Shops'],
    map: 0,
  },
  { id: '9', name: 'Castle British', path: ['Towns', 'Britain'], map: 0 },
  { id: '10', name: 'Minoc Bank', path: ['Towns', 'Minoc', 'Banks'], map: 0 },
  { id: '11', name: 'Shrine of Valor', path: ['Shrines'], map: 0 },
  { id: '12', name: 'Shrine of Honesty', path: ['Shrines'], map: 0 },
  { id: '13', name: 'Mountains, forests and plains', path: ['Landmarks'], map: 0 },
  { id: '14', name: 'Britain Bank', path: ['Towns', 'Britain', 'Banks'], map: 1 },
  { id: '15', name: 'New Haven Bank', path: ['Towns', 'New Haven'], map: 1 },
  { id: '16', name: 'Moongate', path: ['Moongates'], map: 1 },
  { id: '17', name: 'Spirituality', path: ['Shrines'], map: 2 },
  { id: '18', name: 'Twisted Weald', path: ['Dungeons'], map: 2 },
  { id: '19', name: 'Luna', path: ['Towns'], map: 3 },
  { id: '20', name: 'Zento', path: ['Towns'], map: 4 },
  { id: '21', name: 'Royal City', path: ['Towns'], map: 5 },
];

const SAMPLE_VIEW: GoView = { maps: SAMPLE_MAPS, places: SAMPLE_PLACES };

const sampleState = (more: Partial<GoState> = {}): GoState => ({
  map: 0,
  open: [],
  shut: [],
  page: 0,
  search: '',
  ...more,
});

previews(
  'go',
  {
    'Felucca, every group closed': {
      draw: () => goSheet(SAMPLE_VIEW, sampleState()),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'toggle' in pressed
          ? 'a dungeon open, a level gone to'
          : undefined,
    },
    'a dungeon open, a level gone to': () =>
      goSheet(
        SAMPLE_VIEW,
        sampleState({
          open: ['g:/Dungeons', 'g:/Dungeons/Despise'],
          last: '1',
          said: { words: 'You go to Despise Level 2.', good: true },
        }),
      ),
    'a town open three deep, a long name': () =>
      goSheet(
        SAMPLE_VIEW,
        sampleState({ open: ['g:/Towns', 'g:/Towns/Britain', 'g:/Towns/Britain/Shops'] }),
      ),
    'searched for bank': () => goSheet(SAMPLE_VIEW, sampleState({ search: 'bank' })),
    'searched, nothing found': () => goSheet(SAMPLE_VIEW, sampleState({ search: 'zebulon' })),
    'nowhere to stand': () =>
      goSheet(
        SAMPLE_VIEW,
        sampleState({
          open: ['g:/Shrines'],
          said: {
            words: 'There is nowhere to stand at Shrine of Valor (Shrines, Felucca).',
            good: false,
          },
        }),
      ),
    'a map with no places': () =>
      goSheet({ maps: SAMPLE_MAPS.slice(0, 1), places: [] }, sampleState()),
    'every group open, over pages': () =>
      goSheet(
        {
          maps: SAMPLE_MAPS,
          places: Array.from({ length: 60 }, (_, i) => ({
            id: String(i),
            name: `Despise Level ${i + 1}`,
            path: ['Dungeons', 'Despise'],
            map: 0,
          })),
        },
        sampleState({ open: ['g:/Dungeons', 'g:/Dungeons/Despise'], page: 1 }),
      ),
  },
  {
    description: '[go said alone: every named place by map and group; one chosen goes there.',
    file: import.meta.url,
  },
);
