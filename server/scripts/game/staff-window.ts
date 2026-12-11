import { system, type Being } from '@uojs/server/scripting';
import {
  button,
  column,
  dataTable,
  divider,
  entry,
  grid,
  item,
  live,
  lookImage,
  previews,
  row,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from './_ui/index.ts';
import {
  HIDE_EFFECTS,
  HIDE_EFFECT_KEY,
  LOGIN_HIDDEN_KEY,
  REVEAL_EFFECT_KEY,
  hideEffectOf,
  playEffect,
  revealEffectOf,
} from './_hide-effects.ts';
import { isSquelched } from './law/_squelch.ts';
import type { AddWindow } from './add-window.ts';

/**
 * The Staff window: [staff. The players in the game, by who they are or how
 * they stand (staff, near, in trouble, hidden, dead), one chosen with what
 * can be done to them (go to them, shadow them unseen, bring them, heal,
 * hide, freeze, squelch, bless, jail, kick, kill or resurrect them, open their
 * properties, send them a line), stepping from one to the next; the
 * everyday tools and the towns a button away; and each staff member's own
 * settings: the effects [hide and [unhide play, going and coming, and
 * whether they come into the game hidden.
 *
 * What is pressed is done as the staff member typing the command would do
 * it, by `runCommand`, so a rank's permissions, who outranks whom, the log
 * and the events are those of the commands themselves. A button a rank may
 * not use is not shown.
 */
const STAFF_WINDOW = windowKind(0x530d, import.meta.url, 'staff');

export type StaffTab = 'players' | 'tools' | 'visibility' | 'settings';
export type StaffFilter = 'all' | 'players' | 'staff' | 'near' | 'trouble' | 'hidden' | 'dead';

/** How near counts as near: as far as the client draws the world. */
export const NEAR = 18;

/** A player in the game as the window shows them. */
export interface StaffPlayer {
  serial: number;
  name: string;
  account?: string;
  staff: boolean;
  /** "Player", or staff and their rank. */
  rank: string;
  where: string;
  facet: string;
  region?: string;
  hits: string;
  /** Mana and stamina, in a few words. */
  vitals: string;
  /** Strength, dexterity and intelligence, in a few words. */
  stats: string;
  /** Murders and whether a criminal, in a few words; nothing for one with neither. */
  standing?: string;
  /** Short words for what is out of the way about them: hidden, frozen, dead... */
  marks: string[];
  hidden: boolean;
  frozen: boolean;
  squelched: boolean;
  blessed: boolean;
  dead: boolean;
  jailed: boolean;
  /** On the same map, within sight of the one looking. */
  near: boolean;
  /** Staff of a lower rank than the one looking: theirs to let see them hidden, or not. */
  lower: boolean;
  /** On the one looking's list: they may see them while hidden. */
  seesMe: boolean;
  /** Whether the one looking outranks them: what may be done to them. */
  mine: boolean;
  self: boolean;
}

/** What the one looking may do: by the commands' names, as their rank has them. */
export type Allowed = ReadonlySet<string>;

export interface StaffState {
  tab: StaffTab;
  filter: StaffFilter;
  page: number;
  search: string;
  chosen?: number;
  /** The line under a chosen player, to send them; the words for a broadcast or [go. */
  message: string;
  words: string;
  said?: { words: string; good: boolean };
}

export type StaffPress =
  | { tab: StaffTab }
  | { filter: StaffFilter }
  | { page: number }
  | { find: true }
  | { clear: true }
  | { choose: number }
  | { step: -1 | 1 }
  | { act: string }
  | { tool: string }
  | { town: number }
  | { effect: string; reveal: boolean }
  | { tryEffect: string }
  | { letSee: number }
  | { unsee: number }
  | { refresh: true };

const PER_PAGE = 10;

const FILTERS: readonly (readonly [
  key: StaffFilter,
  title: string,
  test: (one: StaffPlayer) => boolean,
])[] = [
  ['all', 'Everyone', () => true],
  ['players', 'Players', (one) => !one.staff],
  ['staff', 'Staff', (one) => one.staff],
  ['near', 'Near me', (one) => one.near && !one.self],
  ['trouble', 'In trouble', (one) => one.frozen || one.squelched || one.jailed],
  ['hidden', 'Hidden', (one) => one.hidden],
  ['dead', 'Dead', (one) => one.dead],
];

/** What can be done to a chosen player: the button's words, and what the rank must have. */
interface Action {
  key: string;
  label: string;
  /** The commands' names the rank must have, every one. */
  needs: readonly string[];
  /** Shown only while true of them. */
  when?: (one: StaffPlayer) => boolean;
  /** Why not now, if it may not be pressed now. */
  not?: (one: StaffPlayer) => string | undefined;
}

const notSelf = (one: StaffPlayer): string | undefined => (one.self ? 'Not yourself.' : undefined);

export const ACTIONS: readonly (readonly Action[])[] = [
  [
    { key: 'goto', label: 'Go to', needs: ['go'], not: notSelf },
    { key: 'shadow', label: 'Shadow', needs: ['go', 'self', 'hide'], not: notSelf },
    { key: 'bring', label: 'Bring here', needs: ['move'], not: notSelf },
    { key: 'props', label: 'Properties', needs: ['props'] },
    { key: 'worn', label: 'Worn', needs: ['props'] },
    {
      key: 'letsee',
      label: 'Let see me',
      needs: [],
      when: (one) => one.lower && !one.seesMe,
    },
    { key: 'unsee', label: 'Stop seeing me', needs: [], when: (one) => one.lower && one.seesMe },
  ],
  [
    {
      key: 'heal',
      label: 'Heal',
      needs: ['res'],
      not: (one) => (one.dead ? 'They are dead.' : undefined),
    },
    {
      key: 'res',
      label: 'Resurrect',
      needs: ['res', 'serial'],
      not: (one) => (one.dead ? undefined : 'They are alive.'),
    },
    { key: 'hide', label: 'Hide', needs: ['hide', 'serial'], when: (one) => !one.hidden },
    { key: 'unhide', label: 'Reveal', needs: ['unhide', 'serial'], when: (one) => one.hidden },
    { key: 'bless', label: 'Bless', needs: ['set', 'serial'], when: (one) => !one.blessed },
    { key: 'unbless', label: 'Unbless', needs: ['set', 'serial'], when: (one) => one.blessed },
  ],
  [
    {
      key: 'freeze',
      label: 'Freeze',
      needs: ['freeze', 'serial'],
      when: (one) => !one.frozen,
      not: notSelf,
    },
    {
      key: 'unfreeze',
      label: 'Unfreeze',
      needs: ['unfreeze', 'serial'],
      when: (one) => one.frozen,
    },
    {
      key: 'squelch',
      label: 'Squelch',
      needs: ['squelch', 'serial'],
      when: (one) => !one.squelched,
      not: notSelf,
    },
    {
      key: 'unsquelch',
      label: 'Unsquelch',
      needs: ['unsquelch', 'serial'],
      when: (one) => one.squelched,
    },
    {
      key: 'jail',
      label: 'Jail',
      needs: ['jail'],
      when: (one) => !one.jailed,
      not: (one) => (one.self || one.staff ? 'Not staff.' : undefined),
    },
    { key: 'release', label: 'Release', needs: ['jail'], when: (one) => one.jailed },
    { key: 'kick', label: 'Kick', needs: ['kick', 'serial'], not: notSelf },
    {
      key: 'kill',
      label: 'Kill',
      needs: ['kill', 'serial'],
      not: (one) => (one.dead ? 'They are dead.' : one.blessed ? 'They are blessed.' : undefined),
    },
  ],
];

/** The everyday tools: a button, what it does, and the command it runs. */
interface Tool {
  key: string;
  label: string;
  about: string;
  needs: string;
  /** What is typed, if not the name alone. */
  runs?: string;
  /** Takes the words typed above the tools. */
  words?: boolean;
}

const TOOLS: readonly (readonly [heading: string, tools: readonly Tool[]])[] = [
  [
    'Windows',
    [
      { key: 'add', label: 'Add', about: 'Browse items and creatures to add', needs: 'add' },
      { key: 'spawners', label: 'Spawners', about: 'The spawners near you', needs: 'spawners' },
      { key: 'pages', label: 'Help pages', about: 'Pages waiting for staff', needs: 'pages' },
      { key: 'who', label: 'Who', about: 'Everyone in the game, with where', needs: 'who' },
      {
        key: 'myprops',
        label: 'My properties',
        about: 'Your own, in [props',
        needs: 'props',
        runs: 'props self',
      },
    ],
  ],
  [
    'The world',
    [
      { key: 'where', label: 'Where am I', about: 'Your spot and region', needs: 'where' },
      { key: 'stats', label: 'Shard stats', about: 'Players, creatures, items', needs: 'stats' },
      {
        key: 'jailed',
        label: 'Jailed',
        about: 'Who is in jail, and since when',
        needs: 'jail',
        runs: 'jail list',
      },
      { key: 'save', label: 'Save now', about: 'Saves the world', needs: 'save' },
    ],
  ],
  [
    'With the words above',
    [
      { key: 'go', label: 'Go', about: 'To a town, a spot or a player', needs: 'go', words: true },
      { key: 'bc', label: 'Broadcast', about: 'To everyone in the game', needs: 'bc', words: true },
      { key: 'sm', label: 'Staff message', about: 'To staff alone', needs: 'sm', words: true },
    ],
  ],
];

const toolNamed = (key: string): Tool | undefined =>
  TOOLS.flatMap(([, tools]) => tools).find((one) => one.key === key);

/** The command a tool runs, with the words typed. */
function toolCommand(key: string, words: string): string | undefined {
  const tool = toolNamed(key);
  if (!tool) return undefined;
  const runs = tool.runs ?? tool.needs;
  return tool.words ? `${runs} ${words}` : runs;
}

/** A town staff can go to, as the window lists it. */
export interface StaffTown {
  name: string;
  facet: string;
}

/** What is shown. */
export interface StaffView {
  players: readonly StaffPlayer[];
  allowed: Allowed;
  towns: readonly StaffTown[];
  effect: string;
  reveal: string;
  /** Whether they chose a reveal effect of its own, rather than the hide one again. */
  revealOwn: boolean;
  me: { blessed: boolean; hidden: boolean; loginHidden: boolean };
  /** Those of a lower rank who may see them hidden, and those in the game who could be let. */
  seenBy: readonly StaffSeer[];
  mayAdd: readonly StaffSeer[];
}

/** A staff member on, or for, someone's list of who may see them hidden. */
export interface StaffSeer {
  serial: number;
  name: string;
  /** "Staff, rank 1", or nothing when not in the game, where their rank is not known. */
  rank?: string;
  online: boolean;
}

const filterOf = (key: StaffFilter) => FILTERS.find(([one]) => one === key) ?? FILTERS[0]!;

/** Those the filter and the search leave, in the order shown. */
export const foundOf = (view: StaffView, state: StaffState): StaffPlayer[] => {
  const wanted = state.search.trim().toLowerCase();
  const [, , test] = filterOf(state.filter);
  return view.players.filter(
    (one) =>
      test(one) &&
      (!wanted ||
        one.name.toLowerCase().includes(wanted) ||
        (one.account?.toLowerCase().includes(wanted) ?? false)),
  );
};

export function staffSheet(view: StaffView, state: StaffState): Laid<StaffPress> {
  const tabButton = (tab: StaffTab, label: string): Node<StaffPress> =>
    state.tab === tab
      ? row<StaffPress>(
          { gap: 5, align: 'center', name: 'tab' },
          lookImage('lit'),
          text(label, { tone: 'lit' }),
        )
      : button<StaffPress>({ tab }, { look: 'pick', label, name: 'tab' });
  const players = view.players.filter((one) => !one.staff).length;
  const staff = view.players.length - players;
  const header = row<StaffPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'header' },
    item(0x1f03, { box: [40, 36] }),
    column<StaffPress>(
      { gap: 'xs', grow: 1 },
      text('Staff', { size: 'big', tone: 'title' }),
      text(`${players} ${players === 1 ? 'player' : 'players'} and ${staff} staff in the game`, {
        tone: 'label',
      }),
    ),
    tabButton('players', 'Players'),
    tabButton('tools', 'Tools'),
    tabButton('visibility', 'Visibility'),
    tabButton('settings', 'Settings'),
  );
  const said = state.said;
  const footer = row<StaffPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'footer' },
    text(
      said?.words ?? 'Each button does what its command does, and is logged as typed ones are.',
      {
        tone: said ? (said.good ? 'good' : 'bad') : 'label',
        crop: true,
        width: 'grow',
      },
    ),
    button<StaffPress>({ refresh: true }, { look: 'pick', label: 'Refresh' }),
  );
  const body =
    state.tab === 'players'
      ? playersTab(view, state)
      : state.tab === 'tools'
        ? toolsTab(view, state)
        : state.tab === 'visibility'
          ? visibilityTab(view)
          : settingsTab(view);
  return window<StaffPress>(
    {
      title: 'Staff',
      width: 940,
      height: 620,
      kind: STAFF_WINDOW,
      gap: 'm',
      name: 'staff',
      header: [header],
      footer,
    },
    body,
  );
}

function playersTab(view: StaffView, state: StaffState): Node<StaffPress> {
  const all = foundOf(view, state);
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const page = Math.min(Math.max(0, state.page), pages - 1);
  const shown = all.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const chosen = view.players.find((one) => one.serial === state.chosen);
  const searching = state.search.trim() !== '';

  // Down the left: who to list, each with how many there are; the one open lit.
  const filterButton = ([key, title, test]: (typeof FILTERS)[number]): Node<StaffPress> => {
    const label = `${title}  ${view.players.filter(test).length}`;
    return state.filter === key
      ? row<StaffPress>(
          { gap: 5, align: 'center', name: 'filter' },
          lookImage('lit'),
          text(label, { tone: 'lit', crop: true, width: 'grow' }),
        )
      : button<StaffPress>({ filter: key }, { look: 'pick', label, name: 'filter' });
  };
  const rail = column<StaffPress>(
    { gap: 's', width: 128, name: 'filters' },
    FILTERS.slice(0, 3).map(filterButton),
    divider(),
    FILTERS.slice(3).map(filterButton),
  );

  const search = row<StaffPress>(
    { gap: 'm', align: 'center', width: 'grow', name: 'search' },
    text('Search', { tone: 'label' }),
    entry('search', { value: state.search, limit: 30 }),
    button<StaffPress>({ find: true }, { look: 'okay', label: 'Find' }),
    searching && button<StaffPress>({ clear: true }, { look: 'cancel', label: 'Clear' }),
  );
  const table = dataTable<StaffPlayer, StaffPress>({
    columns: [
      // In shares, not fixed widths: a theme with a wide frame (the quest window's) narrows each,
      // rather than leaving the names no room.
      // As 111, 80, 80 and 70 in the standard theme.
      { title: 'Name', width: { share: 11 } },
      { title: 'Account', width: { share: 8 } },
      { title: 'Where', width: { share: 8 } },
      { title: 'Now', width: { share: 7 } },
      { width: 'fit' },
    ],
    rows: shown,
    perPage: PER_PAGE,
    stripes: true,
    selected: (one) => one.serial === state.chosen,
    cells: (one) => [
      text(one.name, { tone: 'body', crop: true, width: 'grow' }),
      text(one.account ?? '', { tone: 'label', crop: true, width: 'grow' }),
      text(one.region ?? one.facet, { tone: 'label', crop: true, width: 'grow' }),
      text(one.marks.join(', '), { size: 'small', tone: 'label', crop: true, width: 'grow' }),
      button<StaffPress>(
        { choose: one.serial },
        {
          look: one.serial === state.chosen ? 'lit' : 'small',
          label: one.serial === state.chosen ? 'Chosen' : 'Choose',
          labelTone: one.serial === state.chosen ? 'body' : 'label',
        },
      ),
    ],
    empty: text(
      searching
        ? `Nobody here matches "${state.search.trim()}".`
        : state.filter === 'all'
          ? 'Nobody is in the game.'
          : 'Nobody in the game is here now.',
      { tone: 'label' },
    ),
  });
  const pager = row<StaffPress>(
    { gap: 'm', align: 'center', justify: 'center', width: 'grow', name: 'pager' },
    page > 0 ? button<StaffPress>({ page: page - 1 }, { look: 'back' }) : undefined,
    text(`Page ${page + 1} of ${pages}`, { tone: 'label' }),
    page < pages - 1 ? button<StaffPress>({ page: page + 1 }, { look: 'next' }) : undefined,
  );
  const list = column<StaffPress>(
    { gap: 'm', grow: 1, name: 'players' },
    search,
    table,
    column<StaffPress>({ grow: 1 }),
    pager,
  );
  const at = chosen ? all.findIndex((one) => one.serial === chosen.serial) : -1;
  const side = column<StaffPress>(
    { gap: 's', width: 290, name: 'chosen', surface: 'inset', pad: 'm' },
    chosen ? chosenSide(chosen, view.allowed, state, { at, of: all.length }) : nobodyChosen(),
  );
  return row<StaffPress>({ gap: 'm', grow: 1, align: 'stretch', width: 'grow' }, rail, list, side);
}

function nobodyChosen(): Node<StaffPress> {
  return column<StaffPress>(
    { gap: 'm', grow: 1, align: 'center', justify: 'center' },
    item(0x2106, { box: [200, 110] }),
    text('Choose a player', { tone: 'heading' }),
    text('Where they are, how they are, and what can be done to them are shown here.', {
      tone: 'label',
      wrap: true,
      width: 'grow',
    }),
  );
}

/** The actions a rank has for one player, in their groups, each with why it cannot be pressed now if it cannot. */
export function actionsFor(
  one: StaffPlayer,
  allowed: Allowed,
): { action: Action; why?: string }[][] {
  return ACTIONS.map((group) =>
    group
      .filter(
        (action) => action.needs.every((need) => allowed.has(need)) && (action.when?.(one) ?? true),
      )
      .map((action) => {
        const why = one.mine || one.self ? action.not?.(one) : 'They outrank you.';
        return why ? { action, why } : { action };
      }),
  ).filter((group) => group.length > 0);
}

function chosenSide(
  one: StaffPlayer,
  allowed: Allowed,
  state: StaffState,
  place: { at: number; of: number },
): Node<StaffPress> {
  const line = (label: string, value: string): Node<StaffPress> =>
    row<StaffPress>(
      { gap: 's', width: 'grow' },
      text(label, { size: 'small', tone: 'label', width: 52 }),
      text(value, { size: 'small', tone: 'body', crop: true, width: 'grow' }),
    );
  const actionButton = ({ action, why }: { action: Action; why?: string }): Node<StaffPress> =>
    why
      ? row<StaffPress>(
          { gap: 5, align: 'center', name: 'action' },
          lookImage('small'),
          text(action.label, { size: 'small', tone: 'label' }),
        )
      : button<StaffPress>(
          { act: action.key },
          {
            look: 'small',
            label: text(action.label, { size: 'small', tone: 'body' }),
            name: 'action',
          },
        );
  const groups = actionsFor(one, allowed);
  // From one to the next of those listed, without going back to the list.
  const stepper = row<StaffPress>(
    { gap: 's', align: 'center', name: 'step' },
    place.at > 0 && button<StaffPress>({ step: -1 }, { look: 'back' }),
    place.at >= 0 && text(`${place.at + 1} of ${place.of}`, { size: 'small', tone: 'label' }),
    place.at >= 0 && place.at < place.of - 1 && button<StaffPress>({ step: 1 }, { look: 'next' }),
  );
  return column<StaffPress>(
    { gap: 'xs', grow: 1, width: 'grow' },
    row<StaffPress>(
      { gap: 's', align: 'center', width: 'grow' },
      text(one.name, { size: 'big', tone: 'title', crop: true, width: 'grow' }),
      stepper,
    ),
    text(`${one.rank}${one.account ? ` · ${one.account}` : ''}`, {
      size: 'small',
      tone: 'label',
      crop: true,
      width: 'grow',
    }),
    line('Where', `${one.where} · ${one.facet}`),
    one.region !== undefined && line('Region', one.region),
    line('Hits', `${one.hits} · ${one.vitals}`),
    line('Stats', one.stats),
    one.standing !== undefined && line('Murders', one.standing),
    one.marks.length > 0 && line('Now', one.marks.join(', ')),
    divider(),
    groups.length === 0
      ? text('Your rank has nothing to do to them.', { tone: 'label', wrap: true, width: 'grow' })
      : groups.map((group) =>
          grid<StaffPress>(
            { columns: [{ share: 1 }, { share: 1 }], gaps: ['s', 'xs'], width: 'grow' },
            group.map(actionButton),
          ),
        ),
    allowed.has('tell') &&
      (one.mine || one.self) && [
        divider(),
        text('Send them a line only they see', { size: 'small', tone: 'label' }),
        row<StaffPress>(
          { gap: 's', align: 'center', width: 'grow', name: 'message' },
          entry('message', { value: state.message, limit: 120, width: 'grow' }),
          button<StaffPress>({ act: 'tell' }, { look: 'okay', label: 'Send' }),
        ),
      ],
  );
}

function toolsTab(view: StaffView, state: StaffState): Node<StaffPress> {
  const toolButton = (tool: Tool): Node<StaffPress> =>
    column<StaffPress>(
      { gap: 'xs', width: 'grow', pad: 's', surface: 'inset', name: 'tool' },
      button<StaffPress>(
        { tool: tool.key },
        { look: 'pick', label: text(tool.label, { tone: 'body' }) },
      ),
      text(tool.about, { size: 'small', tone: 'label', crop: true, width: 'grow' }),
    );
  const sections = TOOLS.map(
    ([heading, tools]) => [heading, tools.filter((tool) => view.allowed.has(tool.needs))] as const,
  ).filter(([, tools]) => tools.length > 0);
  const columns = (count: number) => Array.from({ length: count }, () => ({ share: 1 }));
  return column<StaffPress>(
    { gap: 's', grow: 1, width: 'grow', name: 'tools' },
    row<StaffPress>(
      { gap: 'm', align: 'center', width: 'grow', name: 'words' },
      text('Words', { tone: 'label', width: 52 }),
      entry('words', { value: state.words, limit: 120, width: 'grow' }),
    ),
    sections.length === 0
      ? text('Your rank has none of these tools.', { tone: 'label' })
      : sections.map(([heading, tools]) => [
          text(heading, { tone: 'heading' }),
          grid<StaffPress>(
            { columns: columns(5), gaps: ['s', 's'], width: 'grow' },
            tools.map(toolButton),
          ),
        ]),
    view.allowed.has('go') &&
      view.towns.length > 0 && [
        text('Go to a town', { tone: 'heading' }),
        grid<StaffPress>(
          { columns: columns(5), gaps: ['s', 'xs'], width: 'grow', name: 'towns' },
          view.towns.map((town, i) =>
            button<StaffPress>(
              { town: i },
              {
                look: 'small',
                label: text(
                  view.towns.filter((one) => one.name === town.name).length > 1
                    ? `${town.name}, ${town.facet}`
                    : town.name,
                  { size: 'small', tone: 'body', crop: true, width: 'grow' },
                ),
                width: 'grow',
              },
            ),
          ),
        ),
      ],
  );
}

function visibilityTab(view: StaffView): Node<StaffPress> {
  const seer = (one: StaffSeer, press: StaffPress, label: string): Node<StaffPress> =>
    row<StaffPress>(
      { gap: 'm', align: 'center', width: 'grow', pad: 'xs', name: 'seer' },
      text(one.name, { tone: 'body', crop: true, width: 'grow' }),
      text(one.rank ?? 'Not in the game', { size: 'small', tone: 'label', width: 120 }),
      button<StaffPress>(press, {
        look: 'small',
        label: text(label, { size: 'small', tone: 'body' }),
        width: 110,
      }),
    );
  const half = (title: string, about: string, rows: Node<StaffPress>[], none: string) =>
    column<StaffPress>(
      { gap: 's', grow: 1, width: 'grow', surface: 'inset', pad: 'm', name: 'half' },
      text(title, { tone: 'heading' }),
      text(about, { size: 'small', tone: 'label', wrap: true, width: 'grow' }),
      divider(),
      rows.length > 0 ? rows : text(none, { tone: 'label', wrap: true, width: 'grow' }),
    );
  return column<StaffPress>(
    { gap: 'm', grow: 1, width: 'grow', name: 'visibility' },
    text(
      'While you are hidden, players never see you, and staff of your rank or higher always do. Staff of a lower rank see you only if they are on your list. Kept with your character.',
      { size: 'small', tone: 'label', wrap: true, width: 'grow' },
    ),
    row<StaffPress>(
      { gap: 'm', grow: 1, align: 'stretch', width: 'grow' },
      half(
        `Who may see you hidden  ${view.seenBy.length}`,
        'They see you as staff of your own rank do. Take one off and you are gone from their sight at once.',
        view.seenBy.slice(0, MOST_SEERS).map((one) => seer(one, { unsee: one.serial }, 'Take off')),
        'Nobody of a lower rank: only staff of your rank or higher see you hidden.',
      ),
      half(
        'Staff of a lower rank in the game',
        'Add one and they see you hidden from then on, wherever either of you goes.',
        view.mayAdd
          .slice(0, MOST_SEERS)
          .map((one) => seer(one, { letSee: one.serial }, 'Let see me')),
        'No staff of a lower rank are in the game who are not on your list.',
      ),
    ),
  );
}

/** How many to a list, as the window has room for. */
const MOST_SEERS = 10;

function settingsTab(view: StaffView): Node<StaffPress> {
  const effectRow = (one: (typeof HIDE_EFFECTS)[number]): Node<StaffPress> => {
    const hides = one.key === view.effect;
    const reveals = one.key === view.reveal;
    const choice = (reveal: boolean, on: boolean): Node<StaffPress> =>
      button<StaffPress>(
        { effect: one.key, reveal },
        {
          look: on ? 'lit' : 'pick',
          label: text(on ? 'Chosen' : 'Choose', { size: 'small', tone: on ? 'body' : 'label' }),
          width: 96,
        },
      );
    return row<StaffPress>(
      {
        gap: 'm',
        align: 'center',
        width: 'grow',
        pad: 'xs',
        name: 'effect',
        ...(hides || reveals ? { surface: 'selected' as const } : {}),
      },
      text(one.title, { tone: 'body', width: 84 }),
      text(one.about, { size: 'small', tone: 'label', crop: true, width: 'grow' }),
      choice(false, hides),
      choice(true, reveals),
      one.key === 'none'
        ? text('', { width: 64 })
        : button<StaffPress>(
            { tryEffect: one.key },
            { look: 'small', label: text('Try it', { size: 'small', tone: 'label' }), width: 64 },
          ),
    );
  };
  const toggle = (key: string, on: boolean, label: string, about: string): Node<StaffPress> =>
    row<StaffPress>(
      { gap: 'm', align: 'center', width: 'grow', name: 'toggle' },
      button<StaffPress>(
        { tool: key },
        {
          look: on ? 'lit' : 'pick',
          label: text(label, { tone: on ? 'body' : 'label' }),
          width: 170,
        },
      ),
      text(about, { tone: 'label', crop: true, width: 'grow' }),
    );
  return column<StaffPress>(
    { gap: 's', grow: 1, width: 'grow', name: 'settings' },
    text('When you hide or reveal someone', { tone: 'heading' }),
    text(
      'What [hide and [unhide show and sound where they stand, one for going out of sight and one for coming back. Kept with your character.',
      { size: 'small', tone: 'label', wrap: true, width: 'grow' },
    ),
    row<StaffPress>(
      { gap: 'm', align: 'center', width: 'grow', pad: 'xs', name: 'heads' },
      text('Effect', { size: 'small', tone: 'label', width: 84 }),
      text('', { width: 'grow' }),
      text('Hiding', { size: 'small', tone: 'label', width: 96 }),
      text(view.revealOwn ? 'Revealing' : 'Revealing (as hiding)', {
        size: 'small',
        tone: 'label',
        width: 96,
        crop: true,
      }),
      text('', { width: 64 }),
    ),
    column<StaffPress>({ gap: 'xs', width: 'grow' }, HIDE_EFFECTS.map(effectRow)),
    divider(),
    text('Yourself', { tone: 'heading' }),
    view.allowed.has('blessed') &&
      toggle(
        'blessed',
        view.me.blessed,
        view.me.blessed ? 'Blessed' : 'Not blessed',
        'Nothing can harm you, you harm nothing, and your name shows yellow.',
      ),
    view.allowed.has('self') &&
      view.allowed.has(view.me.hidden ? 'unhide' : 'hide') &&
      toggle(
        'hideme',
        view.me.hidden,
        view.me.hidden ? 'Hidden now' : 'In sight now',
        'Hide yourself, or come back into sight, with your effects.',
      ),
    view.allowed.has('hide') &&
      toggle(
        'loginhidden',
        view.me.loginHidden,
        view.me.loginHidden ? 'Log in hidden' : 'Log in seen',
        'Whether you come into the game hidden, quietly, with no effect.',
      ),
  );
}

export interface StaffWindow {
  open(by: Being): void;
}

export default system(
  'staff-window',
  ({ engine, shard, command, use, api, onLogin }) => {
    /** The commands this window presses, for whether one's rank has each. */
    const NEEDED = [
      ...new Set([
        ...ACTIONS.flat().flatMap((one) => one.needs),
        ...TOOLS.flatMap(([, tools]) => tools.map((one) => one.needs)),
        'tell',
        'blessed',
        'self',
        'serial',
      ]),
    ];
    const allowedFor = (by: Being): Set<string> =>
      new Set(NEEDED.filter((name) => by.may(`command:${name}`)));
    const outranks = (by: Being, who: Being): boolean => who.is(by) || by.staffRank > who.staffRank;
    /** Whether staff may know someone is in the game: as they would see them, hidden or not. */
    const mayFind = (by: Being, who: Being): boolean => by.seesHidden(who);
    const jailedNow = (): Record<string, unknown> =>
      use<{ jailed(): Record<string, unknown> }>('jail')?.jailed() ?? {};
    /** The towns, each name once a map, Britain and the rest as the shard has them. */
    const towns = (): { name: string; map: number; x: number; y: number; z: number }[] => {
      const seen = new Set<string>();
      return engine
        .cities()
        .filter((one) => {
          const key = `${one.name}@${one.map}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, 20);
    };

    const playerOf = (by: Being, one: Being, jailed: Record<string, unknown>): StaffPlayer => {
      const inJail = Object.hasOwn(jailed, String(one.serial));
      const books = engine.character(one.serial);
      const kills = books?.kills ?? 0;
      const criminal = books?.criminal ?? false;
      const marks = [
        one.isStaff && 'staff',
        one.dead && 'dead',
        one.hidden && 'hidden',
        one.frozen && 'frozen',
        isSquelched(one) && 'squelched',
        one.blessed && 'blessed',
        inJail && 'jailed',
        criminal && 'criminal',
      ].filter((mark): mark is string => typeof mark === 'string');
      const standing =
        kills > 0
          ? `${kills} ${kills === 1 ? 'murder' : 'murders'}${kills >= 5 ? ', a murderer' : ''}`
          : undefined;
      return {
        serial: one.serial,
        name: one.name,
        ...(one.account ? { account: one.account } : {}),
        staff: one.isStaff,
        rank: one.isStaff ? `Staff, rank ${one.staffRank}` : 'Player',
        where: `${one.x}, ${one.y}, ${one.z}`,
        facet: engine.mapName(one.map),
        ...(one.regions.length > 0 ? { region: one.regions[0] } : {}),
        hits: `${one.hits}/${one.hitsMax}`,
        vitals: `mana ${one.mana}/${one.manaMax} · stamina ${one.stam}/${one.stamMax}`,
        stats: `Str ${one.str} · Dex ${one.dex} · Int ${one.int}`,
        ...(standing ? { standing } : {}),
        marks,
        hidden: one.hidden,
        frozen: one.frozen,
        squelched: isSquelched(one),
        blessed: one.blessed,
        dead: one.dead,
        jailed: inJail,
        near:
          one.map === by.map && Math.max(Math.abs(one.x - by.x), Math.abs(one.y - by.y)) <= NEAR,
        mine: !one.is(by) && outranks(by, one),
        lower: one.isStaff && !one.is(by) && one.staffRank < by.staffRank,
        seesMe: by.seenBy.includes(one.serial),
        self: one.is(by),
      };
    };

    const viewFor = (by: Being): StaffView => {
      const jailed = jailedNow();
      const online = shard
        .players()
        .filter((one) => one.connected && mayFind(by, one))
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        players: online.map((one) => playerOf(by, one, jailed)),
        allowed: allowedFor(by),
        towns: towns().map((one) => ({ name: one.name, facet: engine.mapName(one.map) })),
        effect: hideEffectOf(by).key,
        reveal: revealEffectOf(by).key,
        revealOwn: by.saved[REVEAL_EFFECT_KEY] !== undefined,
        me: {
          blessed: by.blessed,
          hidden: by.hidden,
          loginHidden: by.saved[LOGIN_HIDDEN_KEY] === true,
        },
        seenBy: by.seenBy.map((serial) => seerOf(serial)),
        mayAdd: online
          .filter(
            (one) => one.isStaff && one.staffRank < by.staffRank && !by.seenBy.includes(one.serial),
          )
          .map((one) => seerOf(one.serial)),
      };
    };

    const NO = { words: 'Your rank cannot do that.', good: false };

    /** One on, or for, a list of who may see someone hidden: by name, and their rank if they are in the game. */
    const seerOf = (serial: number): StaffSeer => {
      const being = shard.being(serial);
      const online = being !== undefined && !being.gone && being.connected;
      return {
        serial,
        name: (online ? being.name : engine.character(serial)?.name) ?? `0x${serial.toString(16)}`,
        ...(online ? { rank: being.isStaff ? `Staff, rank ${being.staffRank}` : 'Player' } : {}),
        online,
      };
    };

    /** Adds one to, or takes one off, who may see `by` hidden: what to say of it. */
    const letSee = (by: Being, serial: number, on: boolean): StaffState['said'] => {
      const name = seerOf(serial).name;
      if (on) {
        const them = shard.being(serial);
        if (!them || !them.isStaff) return { words: 'Only staff can be let see you.', good: false };
        if (them.staffRank >= by.staffRank)
          return { words: `${them.name} sees you hidden already, by their rank.`, good: false };
        by.setSeenBy([...by.seenBy, serial]);
      } else by.setSeenBy(by.seenBy.filter((one) => one !== serial));
      shard.emit(on ? 'seen' : 'unseen', {
        serial: by.serial,
        name: by.name,
        by: serial,
        byName: name,
      });
      return {
        words: on
          ? `${name} may see you while you are hidden.`
          : `${name} no longer sees you hidden.`,
        good: true,
      };
    };

    /** Does what a button on a chosen player says, as its command: what to say of it. */
    const act = (by: Being, key: string, who: Being, state: StaffState): StaffState['said'] => {
      if (!who.connected) return { words: `${who.name} is no longer in the game.`, good: false };
      if (!outranks(by, who)) return { words: 'They outrank you.', good: false };
      const action = ACTIONS.flat().find((one) => one.key === key);
      if (action && !action.needs.every((need) => by.may(`command:${need}`))) return NO;
      const serial = `0x${who.serial.toString(16)}`;
      const run = (text: string, done: string): StaffState['said'] =>
        by.runCommand(text) ? { words: done, good: true } : NO;
      const spot = { map: who.map, x: who.x, y: who.y, z: who.z };
      switch (key) {
        case 'goto':
          engine.teleport(by, spot);
          return { words: `You went to ${who.name}.`, good: true };
        case 'shadow':
          // Out of sight first, so they never see you come.
          if (!by.hidden) by.runCommand('self hide');
          engine.teleport(by, spot);
          return { words: `You are beside ${who.name}, hidden.`, good: true };
        case 'bring':
          engine.teleport(who, { map: by.map, x: by.x, y: by.y, z: by.z });
          return { words: `${who.name} was brought to you.`, good: true };
        case 'heal':
          if (who.dead) return { words: `${who.name} is dead: resurrect them.`, good: false };
          who.cure();
          who.heal(who.hitsMax - who.hits);
          who.refresh(who.stamMax - who.stam);
          return { words: `${who.name} is healed, rested and cured.`, good: true };
        case 'props':
          return run(`props ${serial}`, `Opened ${who.name}'s properties.`);
        case 'worn':
          return run(`props ${serial} worn`, `Opened what ${who.name} wears.`);
        case 'letsee':
          return letSee(by, who.serial, true);
        case 'unsee':
          return letSee(by, who.serial, false);
        case 'bless':
          return run(`serial ${serial} set blessed true`, `${who.name} is blessed.`);
        case 'unbless':
          return run(`serial ${serial} set blessed false`, `${who.name} is no longer blessed.`);
        case 'jail':
          return run(`jail ${who.name}`, `Asked to jail ${who.name}.`);
        case 'release':
          return run(`jail release ${who.name}`, `Asked to release ${who.name}.`);
        case 'tell': {
          if (!by.may('command:tell') || !by.may('command:serial')) return NO;
          const words = state.message.trim();
          if (!words) return { words: 'Type a line to send them first.', good: false };
          return run(`serial ${serial} tell ${words}`, `Sent ${who.name}: ${words}`);
        }
        default:
          return action
            ? run(`serial ${serial} ${action.needs[0]}`, `${action.label}: ${who.name}.`)
            : undefined;
      }
    };

    /** Does what a tool or a setting says. */
    const tool = (by: Being, key: string, state: StaffState): StaffState['said'] => {
      if (key === 'blessed')
        return by.runCommand(`blessed ${by.blessed ? 'off' : 'on'}`)
          ? { words: by.blessed ? 'You are blessed.' : 'You are no longer blessed.', good: true }
          : NO;
      if (key === 'hideme') {
        const hiding = !by.hidden;
        return by.runCommand(`self ${hiding ? 'hide' : 'unhide'}`)
          ? { words: hiding ? 'You are hidden.' : 'You are in sight.', good: true }
          : NO;
      }
      if (key === 'loginhidden') {
        if (!by.may('command:hide')) return NO;
        const on = by.saved[LOGIN_HIDDEN_KEY] !== true;
        by.save(LOGIN_HIDDEN_KEY, on ? true : undefined);
        return {
          words: on ? 'You will come into the game hidden.' : 'You will come into the game seen.',
          good: true,
        };
      }
      if (key === 'add') {
        if (!by.may('command:add')) return NO;
        use<AddWindow>('add-window')?.open(by);
        return { words: 'Opened the Add window.', good: true };
      }
      const words = state.words.trim();
      if (toolNamed(key)?.words && !words)
        return { words: 'Type the words above first.', good: false };
      const typed = toolCommand(key, words);
      if (!typed) return undefined;
      return by.runCommand(typed) ? { words: `Done: [${typed}`, good: true } : NO;
    };

    const open = (by: Being): void => {
      if (!by.isStaff) return;
      live<StaffState, StaffPress>(by, {
        state: { tab: 'players', filter: 'all', page: 0, search: '', message: '', words: '' },
        draw: (state) => (by.isStaff ? staffSheet(viewFor(by), state) : undefined),
        answer: (answer, before) => {
          if (!by.isStaff) return undefined;
          const pressed = answer.pressed;
          // What was typed is kept whatever was pressed: each box is there on its own tab alone.
          const onPlayers = before.tab === 'players';
          const state: StaffState = {
            ...before,
            search: onPlayers ? answer.typed('search') : before.search,
            message: onPlayers ? answer.typed('message') : before.message,
            words: before.tab === 'tools' ? answer.typed('words') : before.words,
          };
          delete state.said;
          if ('tab' in pressed) return { ...state, tab: pressed.tab };
          if ('filter' in pressed) return { ...state, filter: pressed.filter, page: 0 };
          if ('page' in pressed) return { ...state, page: pressed.page };
          if ('find' in pressed) return { ...state, page: 0 };
          if ('clear' in pressed) return { ...state, search: '', page: 0 };
          if ('refresh' in pressed) return state;
          if ('choose' in pressed) return { ...state, chosen: pressed.choose, message: '' };
          if ('step' in pressed) {
            const list = foundOf(viewFor(by), state);
            const at = list.findIndex((one) => one.serial === state.chosen);
            const next = list[Math.min(list.length - 1, Math.max(0, at + pressed.step))];
            if (!next) return state;
            const index = list.indexOf(next);
            return {
              ...state,
              chosen: next.serial,
              message: '',
              page: Math.floor(index / PER_PAGE),
            };
          }
          if ('act' in pressed) {
            const who = state.chosen !== undefined ? shard.being(state.chosen) : undefined;
            if (!who || who.gone || !who.isPlayer)
              return { ...state, said: { words: 'They are no longer in the game.', good: false } };
            const said = act(by, pressed.act, who, state);
            return {
              ...state,
              ...(pressed.act === 'tell' && said?.good ? { message: '' } : {}),
              ...(said ? { said } : {}),
            };
          }
          if ('tool' in pressed) {
            const said = tool(by, pressed.tool, state);
            return { ...state, ...(said ? { said } : {}) };
          }
          if ('letSee' in pressed) return { ...state, said: letSee(by, pressed.letSee, true) };
          if ('unsee' in pressed) return { ...state, said: letSee(by, pressed.unsee, false) };
          if ('town' in pressed) {
            if (!by.may('command:go')) return { ...state, said: NO };
            const town = towns()[pressed.town];
            if (!town) return state;
            engine.teleport(by, town);
            return {
              ...state,
              said: { words: `You went to ${town.name}, ${engine.mapName(town.map)}.`, good: true },
            };
          }
          if ('effect' in pressed) {
            const effect = HIDE_EFFECTS.find((one) => one.key === pressed.effect);
            if (!effect) return state;
            by.save(pressed.reveal ? REVEAL_EFFECT_KEY : HIDE_EFFECT_KEY, effect.key);
            return {
              ...state,
              said: {
                words: `${pressed.reveal ? '[unhide' : '[hide'} now shows ${effect.title.toLowerCase()}.`,
                good: true,
              },
            };
          }
          if ('tryEffect' in pressed) {
            const effect = HIDE_EFFECTS.find((one) => one.key === pressed.tryEffect);
            // Played on themselves, as it would be on someone hidden, without hiding them.
            if (effect) playEffect(engine, effect, by, true);
            return state;
          }
          return state;
        },
      });
    };

    // Staff who chose to come into the game hidden are, quietly, before anyone sees them.
    onLogin((who) => {
      if (who.isStaff && who.saved[LOGIN_HIDDEN_KEY] === true && who.may('command:hide'))
        who.hide();
    });

    // The panel and the API: the effects there are, a character's choices, and setting them for them.
    const effectNamed = (key: unknown) => HIDE_EFFECTS.find((one) => one.key === key);
    api({
      reads: {
        'seen-by': {
          summary:
            "Who may see a character while they are hidden, beyond staff of their own rank or higher: each one's `serial` and `name`.",
          params: { serial: { label: 'Character serial', type: 'serial' } },
          character: true,
          read: ({ serial }) => {
            const books = typeof serial === 'number' ? engine.character(serial) : undefined;
            if (!books) return null;
            return books.seenBy.map((one) => ({
              serial: one,
              name: engine.character(one)?.name ?? null,
            }));
          },
        },
        'hide-effects': {
          summary:
            "The effects staff may choose for [hide and [unhide (`effects`: each one's `key`, `title` and `about`), and with `serial` that character's choices: `chosen` for hiding (smoke if they have made none), `reveal` for revealing (the one for hiding if they have made none of its own), and `loginHidden`, whether they come into the game hidden.",
          params: { serial: { label: 'Character serial', type: 'serial', optional: true } },
          character: true,
          read: ({ serial }) => {
            const effects = HIDE_EFFECTS.map(({ key, title, about }) => ({ key, title, about }));
            if (typeof serial !== 'number') return { effects };
            const books = engine.character(serial);
            if (!books) return null;
            return {
              chosen: hideEffectOf(books).key,
              reveal: revealEffectOf(books).key,
              loginHidden: books.saved[LOGIN_HIDDEN_KEY] === true,
              effects,
            };
          },
        },
      },
      actions: {
        'seen-by': {
          summary:
            "Adds a staff member of a lower rank to those who may see a character while they are hidden (`add`), or takes one off (`remove`), by their characters' serials, as the Visibility tab of the Staff window does. Those of the same rank or higher always see them. Kept with the character, and told at once to those near.",
          label: 'Who may see them hidden',
          params: {
            serial: { label: 'Character serial', type: 'serial' },
            add: { label: 'Let see them (serial)', type: 'serial', optional: true },
            remove: { label: 'Take off (serial)', type: 'serial', optional: true },
          },
          character: true,
          run: ({ serial, add, remove }) => {
            const books = typeof serial === 'number' ? engine.character(serial) : undefined;
            if (!books) return { error: 'There is no such character.', status: 404 };
            if (add === undefined && remove === undefined)
              return { error: 'Say whom to add or take off.', status: 400 };
            if (typeof add === 'number') {
              if (add === serial) return { error: 'They always see themselves.', status: 400 };
              const them = engine.character(add);
              if (!them)
                return { error: 'There is no character to add with that serial.', status: 404 };
              // As in the game: only staff of a lower rank, for those of their rank or higher see them already.
              if (them.staffRank === 0)
                return {
                  error: `${them.name} is not staff: only staff can be let see them.`,
                  status: 400,
                };
              if (them.staffRank >= books.staffRank)
                return {
                  error: `${them.name} sees ${books.name} hidden already, by their rank.`,
                  status: 400,
                };
              books.setSeenBy([...books.seenBy, add]);
              shard.emit('seen', { serial, name: books.name, by: add, byName: them.name });
            }
            if (typeof remove === 'number' && books.seenBy.includes(remove)) {
              books.setSeenBy(books.seenBy.filter((one) => one !== remove));
              shard.emit('unseen', {
                serial,
                name: books.name,
                by: remove,
                byName: engine.character(remove)?.name ?? '',
              });
            }
            const names = books.seenBy.map(
              (one) => engine.character(one)?.name ?? `0x${one.toString(16)}`,
            );
            return names.length > 0
              ? `${books.name} may be seen hidden by ${names.join(', ')}, and staff of their rank or higher.`
              : `${books.name} is seen hidden only by staff of their rank or higher.`;
          },
        },
        'hide-effect': {
          summary:
            "Sets a staff member's own settings, as they would in the Staff window ([staff): the effect [hide plays (`effect`), the one [unhide plays (`reveal`), and whether they come into the game hidden (`loginHidden`). What is left out is left as it is. Kept with their character.",
          label: 'Set staff settings',
          params: {
            serial: { label: 'Character serial', type: 'serial' },
            effect: {
              label: 'Hiding',
              type: 'choice',
              options: HIDE_EFFECTS.map((one) => one.key),
              optional: true,
            },
            reveal: {
              label: 'Revealing',
              type: 'choice',
              options: HIDE_EFFECTS.map((one) => one.key),
              optional: true,
            },
            loginHidden: { label: 'Log in hidden', type: 'boolean', optional: true },
          },
          character: true,
          run: ({ serial, effect, reveal, loginHidden }) => {
            const books = typeof serial === 'number' ? engine.character(serial) : undefined;
            if (!books) return { error: 'There is no such character.', status: 404 };
            if (effect === undefined && reveal === undefined && loginHidden === undefined)
              return { error: 'Say what to set.', status: 400 };
            const hiding = effect === undefined ? undefined : effectNamed(effect);
            const revealing = reveal === undefined ? undefined : effectNamed(reveal);
            if ((effect !== undefined && !hiding) || (reveal !== undefined && !revealing))
              return { error: 'There is no such effect.', status: 400 };
            if (hiding) books.save(HIDE_EFFECT_KEY, hiding.key);
            if (revealing) books.save(REVEAL_EFFECT_KEY, revealing.key);
            if (loginHidden !== undefined)
              books.save(LOGIN_HIDDEN_KEY, loginHidden ? true : undefined);
            return `${books.name}: [hide shows ${hideEffectOf(books).title.toLowerCase()}, [unhide ${revealEffectOf(books).title.toLowerCase()}; ${books.saved[LOGIN_HIDDEN_KEY] === true ? 'logs in hidden' : 'logs in seen'}.`;
          },
        },
      },
      events: {
        seen: 'A staff member let one of a lower rank see them while they are hidden: who (`serial`, `name`) and whom (`by`, `byName`).',
        unseen:
          'A staff member took one of a lower rank off those who may see them hidden: who (`serial`, `name`) and whom (`by`, `byName`).',
      },
      character: {
        title: 'Staff settings',
        group: 'Character',
        summary: (serial) => {
          const books = engine.character(serial);
          if (!books) return undefined;
          const parts = [
            (books.saved[HIDE_EFFECT_KEY] !== undefined ||
              books.saved[REVEAL_EFFECT_KEY] !== undefined) &&
              `hides with ${hideEffectOf(books).title.toLowerCase()}, reveals with ${revealEffectOf(books).title.toLowerCase()}`,
            books.saved[LOGIN_HIDDEN_KEY] === true && 'logs in hidden',
            books.seenBy.length > 0 && `seen hidden by ${books.seenBy.length} of a lower rank`,
          ].filter((one): one is string => typeof one === 'string');
          if (parts.length === 0) return undefined;
          const line = parts.join(', ');
          return line.charAt(0).toUpperCase() + line.slice(1);
        },
      },
    });

    command('staff', {
      access: 'gm',
      help: 'opens the Staff window: the players in the game and what can be done to them, the everyday tools and the towns, and your own settings',
      run(by) {
        open(by);
      },
    });
  },
  'The Staff window: [staff, the players in the game, the everyday tools and staff settings.',
);

// ---- previews -----------------------------------------------------------------------------------

const ALL: Allowed = new Set([
  'go',
  'move',
  'props',
  'hide',
  'unhide',
  'freeze',
  'unfreeze',
  'squelch',
  'unsquelch',
  'res',
  'set',
  'jail',
  'kick',
  'kill',
  'tell',
  'add',
  'spawners',
  'pages',
  'who',
  'where',
  'stats',
  'save',
  'bc',
  'sm',
  'blessed',
  'self',
  'serial',
]);

const SAMPLE_TOWNS: readonly StaffTown[] = [
  'Britain',
  'Bucs Den',
  'Cove',
  'Jhelom',
  'Magincia',
  'Minoc',
  'Moonglow',
  'Nujel’m',
  'Ocllo',
  'Serpents Hold',
  'Skara Brae',
  'Trinsic',
  'Vesper',
  'Yew',
].flatMap((name, i) => [
  { name, facet: 'Felucca' },
  ...(i < 1 ? [{ name, facet: 'Trammel' }] : []),
]);

const samplePlayer = (i: number, more: Partial<StaffPlayer> = {}): StaffPlayer => ({
  serial: 0x100 + i,
  name:
    ['Aldric', 'Bryn', 'Corwin', 'Dagny', 'Elowen', 'Fenwick', 'Gwyn', 'Hollis'][i % 8]! +
    (i >= 8 ? ` ${Math.floor(i / 8) + 1}` : ''),
  account: `account${i}`,
  staff: false,
  rank: 'Player',
  where: `${1400 + i * 7}, ${1600 + i * 3}, 0`,
  facet: i % 3 === 0 ? 'Felucca' : 'Trammel',
  region: i % 2 === 0 ? 'Britain' : 'Minoc',
  hits: '90/100',
  vitals: 'mana 40/40 · stamina 85/90',
  stats: 'Str 100 · Dex 50 · Int 40',
  marks: [],
  hidden: false,
  frozen: false,
  squelched: false,
  blessed: false,
  dead: false,
  jailed: false,
  near: i % 2 === 0,
  lower: false,
  seesMe: false,
  mine: true,
  self: false,
  ...more,
});

const sampleView = (count: number, more: Partial<StaffView> = {}): StaffView => {
  const players = Array.from({ length: count }, (_, i) =>
    i === 1
      ? samplePlayer(i, {
          frozen: true,
          squelched: true,
          marks: ['frozen', 'squelched', 'criminal'],
          standing: '6 murders, a murderer',
        })
      : i === 2
        ? samplePlayer(i, { dead: true, marks: ['dead'], hits: '0/100' })
        : i === 3
          ? samplePlayer(i, {
              staff: true,
              rank: 'Staff, rank 2',
              mine: false,
              hidden: true,
              marks: ['staff', 'hidden'],
            })
          : i === 5
            ? samplePlayer(i, { jailed: true, marks: ['jailed'] })
            : samplePlayer(i),
  );
  return {
    players,
    allowed: ALL,
    towns: SAMPLE_TOWNS,
    effect: 'smoke',
    reveal: 'smoke',
    revealOwn: false,
    me: { blessed: false, hidden: false, loginHidden: false },
    seenBy: [],
    mayAdd: [],
    ...more,
  };
};

const sampleState = (more: Partial<StaffState> = {}): StaffState => ({
  tab: 'players',
  filter: 'all',
  page: 0,
  search: '',
  message: '',
  words: '',
  ...more,
});

previews(
  'staff',
  {
    'players, nobody chosen': () => staffSheet(sampleView(6), sampleState()),
    'a murderer chosen, frozen and squelched': () =>
      staffSheet(sampleView(6), sampleState({ chosen: 0x101, message: 'Please stop spamming.' })),
    'a dead player chosen': () => staffSheet(sampleView(6), sampleState({ chosen: 0x102 })),
    'one who outranks you chosen': () => staffSheet(sampleView(6), sampleState({ chosen: 0x103 })),
    'in trouble': () =>
      staffSheet(sampleView(8), sampleState({ filter: 'trouble', chosen: 0x105 })),
    'a full shard, the second page': () =>
      staffSheet(sampleView(24), sampleState({ page: 1, chosen: 0x10c })),
    'near me, searched, nobody found': () =>
      staffSheet(sampleView(6), sampleState({ filter: 'near', search: 'zebulon' })),
    tools: () =>
      staffSheet(
        sampleView(6),
        sampleState({
          tab: 'tools',
          words: 'britain',
          said: { words: 'Done: [go britain', good: true },
        }),
      ),
    'tools for a rank with few': () =>
      staffSheet(
        sampleView(6, { allowed: new Set(['who', 'where', 'pages']) }),
        sampleState({ tab: 'tools' }),
      ),
    'settings, flames to hide, sparkles to reveal, blessed, logging in hidden': () =>
      staffSheet(
        sampleView(6, {
          effect: 'flames',
          reveal: 'sparkles',
          revealOwn: true,
          me: { blessed: true, hidden: false, loginHidden: true },
        }),
        sampleState({ tab: 'settings' }),
      ),
    'visibility, two who may see you, two to add': () =>
      staffSheet(
        sampleView(6, {
          seenBy: [
            { serial: 0x110, name: 'Seer Mirabel', rank: 'Staff, rank 1', online: true },
            { serial: 0x111, name: 'Counselor Oswin', online: false },
          ],
          mayAdd: [
            { serial: 0x112, name: 'GM Tamsin', rank: 'Staff, rank 1', online: true },
            { serial: 0x113, name: 'Counselor Wren', rank: 'Staff, rank 1', online: true },
          ],
        }),
        sampleState({
          tab: 'visibility',
          said: { words: 'Seer Mirabel may see you while you are hidden.', good: true },
        }),
      ),
    'visibility, nobody yet': () => staffSheet(sampleView(6), sampleState({ tab: 'visibility' })),
    'a lower-ranked staff member chosen, who may see you': () =>
      staffSheet(
        sampleView(6, {
          players: [
            samplePlayer(0),
            samplePlayer(1, {
              staff: true,
              lower: true,
              seesMe: true,
              rank: 'Staff, rank 1',
              marks: ['staff'],
            }),
          ],
        }),
        sampleState({ chosen: 0x101 }),
      ),
    'settings, as a shard starts': () =>
      staffSheet(sampleView(6), sampleState({ tab: 'settings' })),
  },
  {
    description:
      '[staff: the players in the game and what can be done to them, tools and towns, and staff settings.',
    file: import.meta.url,
  },
);
