import { system, type Being, type Thing } from '@uojs/server/scripting';
import {
  addEntry,
  describe,
  GROUPS,
  removeEntry,
  setProp,
  type GroupKey,
  type PropLine,
  type PropsView,
} from './_props-view.ts';
import {
  askThen,
  button,
  confirmThen,
  column,
  dataTable,
  divider,
  entry,
  item,
  live,
  lookImage,
  noticeThen,
  pickFromThen,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from './_ui/index.ts';

/**
 * [props: everything a player, a creature or an item is, in a window of its
 * own, for staff. Its properties are read from what the scripts can read of
 * it (_props-view.ts), so a property a handle gains is shown with no change
 * here; each is in a group down the left (or all of them), with a box to
 * search them all. What may be set has its Set; who or what a property is
 * (a pet's master, an item's container, a creature's spawner) has its Open,
 * which shows that one's properties in turn, Back going the other way. A
 * value changed since the window was last drawn is in gold, and Watch draws
 * it again every two seconds. Go there takes staff to it; Bring here brings
 * it to them.
 *
 * The same properties are the "props" service's, for the panel's Properties
 * and the API (`describe(serial)`, `set(serial, name, value)`).
 */

/** The properties of someone or something: a window of its own. */
const PROPS_WINDOW = windowKind(0x530a, import.meta.url, 'props');

/** How often Watch draws it again, in seconds. */
const WATCH_SECONDS = 2;
/** How many objects Back remembers. */
const KEEP_BACK = 20;
/** A value longer than this is cut short in its row, with Read to see it whole. */
const LONG = 48;

/** What the window shows: whose properties, the group, the search, the page, and what Back goes back to. */
export interface PropsState {
  serial: number;
  group: GroupKey | 'all';
  search: string;
  page: number;
  back: number[];
  watch: boolean;
  /** Each value as last drawn, to light what has changed since. */
  last?: Readonly<Record<string, string>>;
  /** Whose `last` it is. */
  lastOf?: number;
  /** A list or record a script keeps, opened to be set entry by entry: its name ("data.book.pages"). */
  inside?: string;
}

export type PropsPress =
  | { group: GroupKey | 'all' }
  | { page: number }
  | { search: true }
  | { clear: true }
  | { set: string }
  | { open: string }
  | { read: string }
  | { back: true }
  | { refresh: true }
  | { watch: true }
  | { pick: true }
  | { go: true }
  | { bring: true }
  | { inside: string }
  | { up: true }
  | { add: true }
  | { remove: string };

/** The lines a group shows: its own, or every group's for "all" and a search. */
export function linesOf(
  view: PropsView,
  state: Pick<PropsState, 'group' | 'search' | 'inside'>,
): PropLine[] {
  const search = state.search.trim().toLowerCase();
  const all = view.groups.flatMap((group) => group.lines);
  // A list or record opened shows its entries, and the search is over them.
  const shown =
    state.inside && view.inside
      ? view.inside.lines
      : state.group === 'all' || search
        ? all
        : (view.groups.find((group) => group.key === state.group)?.lines ?? []);
  if (!search) return shown;
  return shown.filter(
    (one) =>
      one.label.toLowerCase().includes(search) ||
      one.name.toLowerCase().includes(search) ||
      one.value.toLowerCase().includes(search),
  );
}

/** The window of one's properties, as a state shows it. */
export function propsSheet(
  view: PropsView,
  state: PropsState,
  changed: ReadonlySet<string> = new Set(),
): Laid<PropsPress> {
  const lines = linesOf(view, state);
  const searching = state.search.trim() !== '';
  const inside = state.inside ? view.inside : undefined;
  const total = inside
    ? inside.lines.length
    : view.groups.reduce((n, group) => n + group.lines.length, 0);

  // Down the left: each group, with how many it has; the one open lit.
  const groupButton = (key: GroupKey | 'all', title: string, count: number): Node<PropsPress> => {
    const open = !searching && !inside && state.group === key;
    const label = `${title}  ${count}`;
    return open
      ? row<PropsPress>(
          { gap: 5, align: 'center', name: 'group' },
          lookImage('lit'),
          text(label, { tone: 'lit' }),
        )
      : button<PropsPress>({ group: key }, { look: 'pick', label, name: 'group' });
  };
  const sidebar = column<PropsPress>(
    { gap: 's', width: 124, name: 'groups' },
    ...view.groups.map((group) =>
      groupButton(group.key as GroupKey, group.title, group.lines.length),
    ),
    divider(),
    groupButton('all', 'All', total),
  );

  // Across the top: what it looks like, its name and what it is; then what may be done.
  const picture =
    view.is === 'thing' && view.graphic > 0
      ? item(view.graphic, { hue: view.hue, box: [44, 44] })
      : undefined;
  const tool = (press: PropsPress, label: string, look = 'pick'): Node<PropsPress> =>
    button<PropsPress>(press, { look, label, name: 'tool' });
  const header = row<PropsPress>(
    { gap: 'm', align: 'center', width: 'grow', name: 'header' },
    picture,
    column<PropsPress>(
      { gap: 'xs', grow: 1 },
      text(view.name, { size: 'big', tone: 'title', crop: true, width: 'grow' }),
      text(view.summary, { tone: 'label', crop: true, width: 'grow' }),
    ),
  );
  const tools = row<PropsPress>(
    { gap: 'l', align: 'center', width: 'grow', name: 'tools' },
    state.back.length > 0 && tool({ back: true }, 'Back', 'back'),
    tool({ refresh: true }, 'Refresh'),
    tool({ watch: true }, state.watch ? 'Watching' : 'Watch', state.watch ? 'lit' : 'pick'),
    tool({ pick: true }, 'Pick another'),
    view.is !== 'thing' || view.summary.includes(' · ')
      ? tool({ go: true }, 'Go there')
      : undefined,
    tool({ bring: true }, 'Bring here'),
  );

  // The search, over every group.
  const search = row<PropsPress>(
    { gap: 'm', align: 'center', width: 'grow', name: 'search' },
    text('Search', { tone: 'label' }),
    entry('search', { value: state.search, limit: 40 }),
    button<PropsPress>({ search: true }, { look: 'okay', label: 'Find' }),
    searching && button<PropsPress>({ clear: true }, { look: 'cancel', label: 'Clear' }),
  );

  // Where a list or record a script keeps is opened: the way back up, where it is, and a way to add to it.
  const opened =
    inside &&
    row<PropsPress>(
      { gap: 'l', align: 'center', width: 'grow', name: 'inside' },
      button<PropsPress>({ up: true }, { look: 'back', label: 'Up' }),
      text(`In ${inside.title}`, { tone: 'heading', crop: true, width: 'grow' }),
      button<PropsPress>(
        { add: true },
        { label: inside.kind === 'list' ? 'Add to the end' : 'Add an entry' },
      ),
    );

  const actions = (one: PropLine): Node<PropsPress> =>
    row<PropsPress>(
      { gap: 'm', align: 'center' },
      // A list or record is opened to be set entry by entry; set whole, it is JSON.
      one.opens !== undefined &&
        button<PropsPress>({ inside: one.name }, { look: 'small', label: 'Edit' }),
      one.set !== undefined &&
        button<PropsPress>({ set: one.name }, { look: 'small', label: 'Set' }),
      one.removable && button<PropsPress>({ remove: one.name }, { look: 'small', label: 'Remove' }),
      one.links && one.links.length > 0
        ? button<PropsPress>(
            { open: one.name },
            { look: 'small', label: one.links.length > 1 ? `Open (${one.links.length})` : 'Open' },
          )
        : undefined,
      one.value.length > LONG &&
        button<PropsPress>({ read: one.name }, { look: 'small', label: 'Read' }),
    );
  // Few tones, so that it reads calmly: names in the label tone, values in the body's, and gold for what has just changed.
  const valueTone = (one: PropLine): string => (changed.has(one.name) ? 'gold' : 'body');
  const table = dataTable<PropLine, PropsPress>({
    columns: [{ title: 'Property', width: 170 }, { title: 'Value' }, { width: 'fit' }],
    rows: lines,
    page: state.page,
    stripes: true,
    rowHeight: 22,
    pager: { turn: (page) => ({ page }) },
    cells: (one) => [
      text(one.label, {
        tone: 'label',
        crop: true,
        width: 'grow',
      }),
      text(one.value === '' ? '—' : one.value, { tone: valueTone(one), crop: true, width: 'grow' }),
      actions(one),
    ],
    empty: text(
      searching
        ? `Nothing here matches "${state.search.trim()}".`
        : inside
          ? 'It is empty: Add puts something in it.'
          : 'Nothing to show in this group.',
      { tone: 'label' },
    ),
  });

  const foot = text(
    `${searching ? `${lines.length} of ${total} match` : `${lines.length} of ${total}`} · gold has changed since the last look · Set changes it`,
    { tone: 'label', crop: true, width: 'grow' },
  );

  return window<PropsPress>(
    {
      title: `Properties of ${view.is === 'player' ? 'a player' : view.is === 'creature' ? 'a creature' : 'a thing'}`,
      width: 720,
      height: 560,
      kind: PROPS_WINDOW,
      gap: 'm',
      name: 'props',
      // In layers: who it is and what may be done on the band, the groups on the rail, the table in the well.
      header: [header, tools],
      rail: sidebar,
      footer: foot,
    },
    opened,
    search,
    table,
  );
}

export interface Props {
  /** Everything one is, by serial: nothing for a serial nobody and nothing has. With `inside`, a list or record a script keeps opened ("data.book.pages"). */
  describe(serial: number, inside?: string): PropsView | undefined;
  /** Sets one property, by the name it is described under: why not, or nothing when it was set. */
  set(serial: number, name: string, value: string): string | undefined;
  /** Adds an entry to a list a script keeps (at its end), or to a record by `key`: why not, or nothing when it was added. */
  add(serial: number, name: string, value: string, key?: string): string | undefined;
  /** Takes an entry out of a list or record a script keeps: why not, or nothing when it was. */
  remove(serial: number, name: string): string | undefined;
  /** Shows one's properties to staff in the [props window, as [props <serial> does, at a group if given ("worn"): told why not, where they may not see them. */
  open(by: Being, serial: number, group?: GroupKey): void;
}

export default system(
  'props',
  ({ engine, shard, provide, command }) => {
    /** Someone or something by serial, still in the world. */
    const find = (serial: number): Being | Thing | undefined => {
      const who = shard.being(serial);
      if (who && !who.gone) return who;
      const thing = shard.thing(serial);
      return thing?.exists ? thing : undefined;
    };
    const describeOne = (serial: number, inside?: string): PropsView | undefined => {
      const one = find(serial);
      return one ? describe(engine, one, inside) : undefined;
    };
    const GONE = 'Nobody and nothing has that serial now.';

    provide('props', {
      describe: describeOne,
      set: (serial: number, name: string, value: string) => {
        const one = find(serial);
        return one ? setProp(one, name, value) : GONE;
      },
      add: (serial: number, name: string, value: string, key?: string) => {
        const one = find(serial);
        return one ? addEntry(one, name, value, key) : GONE;
      },
      remove: (serial: number, name: string) => {
        const one = find(serial);
        return one ? removeEntry(one, name) : GONE;
      },
      open: (by: Being, serial: number, group?: GroupKey) => show(by, serial, group),
    } satisfies Props);

    /** Whether one may be shown to staff, or changed by them: not one of their rank or higher, nor what such a one carries. */
    const outranks = (by: Being, who: Being): boolean => who.is(by) || by.staffRank > who.staffRank;
    const mayHandle = (by: Being, one: Being | Thing): boolean => {
      if ('isPlayer' in one) return outranks(by, one as Being);
      const holder = (one as Thing).holder;
      return !holder || outranks(by, holder);
    };
    const NO_ACCESS = 'You do not have the required access level to do this.';

    /** Where one is in the world: its own spot, or the spot of what holds or contains it. */
    const whereIs = (
      one: Being | Thing,
    ): { map: number; x: number; y: number; z: number } | undefined => {
      if ('isPlayer' in one) {
        const who = one as Being;
        return { map: who.map, x: who.x, y: who.y, z: who.z };
      }
      const thing = one as Thing;
      const holder = thing.holder;
      if (holder) return { map: holder.map, x: holder.x, y: holder.y, z: holder.z };
      const spot = thing.spot;
      if (spot && thing.map !== undefined)
        return { map: thing.map, x: spot.x, y: spot.y, z: spot.z ?? 0 };
      return undefined;
    };

    /** The state that shows another's properties, with the one shown now to go Back to: nothing (and why told) where they may not see it. */
    function opened(by: Being, state: PropsState, serial: number): PropsState | undefined {
      const one = find(serial);
      if (!one) return void by.tell('Nobody and nothing has that serial now.');
      if (!mayHandle(by, one)) return void by.tell(NO_ACCESS);
      const back = [state.serial, ...state.back].slice(0, KEEP_BACK);
      return { ...state, serial, group: 'overview', page: 0, search: '', back, inside: undefined };
    }

    /** Shows one's properties to staff, in a window of its own. */
    function show(by: Being, serial: number, group: GroupKey = 'overview'): void {
      const one = find(serial);
      if (!one) return by.tell('Nobody and nothing has that serial now.');
      if (!mayHandle(by, one)) return by.tell(NO_ACCESS);
      let watching = 0;
      /** Closed by them, as distinct from stepping aside for a question of its own. */
      let closedByThem = false;
      live<PropsState, PropsPress>(by, {
        state: { serial, group, page: 0, search: '', back: [], watch: false },
        draw: (state) => {
          const now = find(state.serial);
          if (!now || !mayHandle(by, now)) {
            by.tell(now ? NO_ACCESS : 'That is no longer in the world.');
            return undefined;
          }
          const view = describe(engine, now, state.inside);
          // What was opened may be gone, or no longer a list or record: back to its group.
          if (state.inside && !view.inside) (state as { inside?: string }).inside = undefined;
          const values: Record<string, string> = {};
          for (const one of [
            ...view.groups.flatMap((group) => group.lines),
            ...(view.inside?.lines ?? []),
          ])
            values[one.name] = one.value;
          const changed = new Set<string>();
          if (state.last && state.lastOf === state.serial)
            for (const [name, value] of Object.entries(values))
              if (state.last[name] !== undefined && state.last[name] !== value) changed.add(name);
          // What it is now is what the next drawing is compared with.
          (state as { last?: Record<string, string> }).last = values;
          (state as { lastOf?: number }).lastOf = state.serial;
          // A group it has none of (a thing has no skills) is not the one shown.
          const group =
            state.group === 'all' || view.groups.some((one) => one.key === state.group)
              ? state.group
              : 'overview';
          return propsSheet(view, { ...state, group }, changed);
        },
        closed: () => {
          closedByThem = true;
        },
        answer: (answer, state, window) => {
          const pressed = answer.pressed;
          const lineOf = (name: string): PropLine | undefined => {
            const view = describeOne(state.serial, state.inside);
            return [
              ...(view?.groups.flatMap((group) => group.lines) ?? []),
              ...(view?.inside?.lines ?? []),
            ].find((one) => one.name === name);
          };
          /** Asked again as it is changed: they may have been demoted, or it handed to another, meanwhile. */
          const stillTheirs = (): Being | Thing | undefined => {
            const now = find(state.serial);
            if (!now || !by.isStaff || !mayHandle(by, now)) return void by.tell(NO_ACCESS);
            return now;
          };
          if ('group' in pressed)
            return { ...state, group: pressed.group, page: 0, search: '', inside: undefined };
          // A list or record a script keeps, opened; and up out of it, a level at a time.
          if ('inside' in pressed) return { ...state, inside: pressed.inside, page: 0, search: '' };
          if ('up' in pressed) {
            const parts = (state.inside ?? '').split('.');
            return parts.length > 2
              ? { ...state, inside: parts.slice(0, -1).join('.'), page: 0, search: '' }
              : { ...state, inside: undefined, group: 'data', page: 0, search: '' };
          }
          if ('add' in pressed) {
            const into = state.inside;
            const kind = into ? describeOne(state.serial, into)?.inside?.kind : undefined;
            if (!into || !kind) return state;
            const asValue = (key?: string): void =>
              void askThen(
                by,
                {
                  title: key ? `Add ${key}` : 'Add to the end',
                  text: 'Type the value: words, a number, yes or no, or JSON for a list or record.',
                  value: '',
                  width: 340,
                },
                (typed) => {
                  const now = typed !== undefined ? stillTheirs() : undefined;
                  if (now) by.tell(addEntry(now, into, typed!, key) ?? 'It has been added.');
                  window.show();
                },
              );
            if (kind === 'list') asValue();
            else
              askThen(
                by,
                { title: 'Add an entry', text: 'Type its name.', value: '', width: 300 },
                (key) => (key?.trim() ? asValue(key.trim()) : window.show()),
              );
            return undefined;
          }
          if ('remove' in pressed) {
            const one = lineOf(pressed.remove);
            if (!one?.removable) return state;
            confirmThen(
              by,
              { text: `Take ${one.label} (${one.value || 'nothing'}) out?`, title: 'Remove' },
              (yes) => {
                const now = yes ? stillTheirs() : undefined;
                if (now) by.tell(removeEntry(now, one.name) ?? `${one.label} has been taken out.`);
                window.show();
              },
            );
            return undefined;
          }
          if ('page' in pressed) return { ...state, page: pressed.page };
          if ('search' in pressed) {
            const search = answer.typed('search').trim();
            return { ...state, search, page: 0, ...(search ? { group: 'all' as const } : {}) };
          }
          if ('clear' in pressed) return { ...state, search: '', page: 0 };
          if ('refresh' in pressed) return state;
          if ('back' in pressed) {
            const [previous, ...rest] = state.back;
            return previous === undefined
              ? state
              : {
                  ...state,
                  serial: previous,
                  back: rest,
                  page: 0,
                  search: '',
                  group: 'overview',
                  inside: undefined,
                };
          }
          if ('watch' in pressed) {
            const watch = !state.watch;
            if (watch) {
              const mine = ++watching;
              const tick = (): void =>
                void engine.later(WATCH_SECONDS, () => {
                  if (mine !== watching || closedByThem || !window.state.watch) return;
                  if (window.open) window.show();
                  tick();
                });
              tick();
            }
            return { ...state, watch };
          }
          if ('pick' in pressed) {
            by.pickThen((picked) => {
              const next = picked?.being ?? picked?.thing;
              window.show((next && opened(by, window.state, next.serial)) || window.state);
            }, 'Whose properties do you wish to see?');
            return undefined;
          }
          if ('go' in pressed || 'bring' in pressed) {
            const one = find(state.serial);
            if (!one) return state;
            if ('go' in pressed) {
              const there = whereIs(one);
              if (!there) by.tell('That is not anywhere in the world to go to.');
              else if (!engine.teleport(by, there)) by.tell('That is off the map.');
              return state;
            }
            const here = { map: by.map, x: by.x, y: by.y, z: by.z };
            if ('isPlayer' in one) {
              if ((one as Being).is(by)) by.tell('You are already here.');
              else if (!engine.teleport(one as Being, here))
                by.tell('They cannot be brought here.');
            } else if (!(one as Thing).place(here)) by.tell('That cannot be brought here.');
            return state;
          }
          if ('read' in pressed) {
            const one = lineOf(pressed.read);
            if (one)
              noticeThen(by, { title: one.label, text: one.value || '—', width: 460 }, () =>
                window.show(),
              );
            return one ? undefined : state;
          }
          if ('open' in pressed) {
            const links = lineOf(pressed.open)?.links ?? [];
            if (links.length === 1) return opened(by, state, links[0]!.serial) ?? state;
            if (links.length === 0) return state;
            pickFromThen(
              by,
              {
                title: 'Open which?',
                items: links,
                label: (link) => `${link.name} (0x${link.serial.toString(16)})`,
              },
              (link) =>
                window.show((link && opened(by, window.state, link.serial)) || window.state),
            );
            return undefined;
          }
          if ('set' in pressed) {
            const one = lineOf(pressed.set);
            if (!one?.set) return state;
            askThen(
              by,
              {
                title: `Set ${one.label}`,
                text: `Type ${one.set}. It is ${one.value || 'nothing'} now.`,
                value: one.typed ?? one.value.split(' ')[0] ?? '',
                width: 340,
              },
              (typed) => {
                if (typed !== undefined) {
                  const now = stillTheirs();
                  if (now) by.tell(setProp(now, one.name, typed) ?? `${one.label} has been set.`);
                }
                window.show();
              },
            );
            return undefined;
          }
          return state;
        },
      });
    }

    command('props', {
      access: 'gm',
      usage: 'props [serial | self] [group]',
      help: 'shows everything someone or something is, in a window: click them, or give a serial; each property in its group, to search, set, and open what it leads to. a group named opens at it: [props worn',
      run(by, args) {
        const words = args.map((one) => one.trim().toLowerCase()).filter(Boolean);
        // A group's name, last, opens the window at it: "[props worn", "[props self worn".
        const asGroup = (said: string | undefined): GroupKey | undefined =>
          GROUPS.find(
            ([key, title]) => said === key.toLowerCase() || said === title.toLowerCase(),
          )?.[0];
        const group = asGroup(words.at(-1));
        if (group) words.pop();
        const said = words[0] ?? '';
        const usage =
          'Usage: [props, [props self, or [props <serial>, with a group to open at: [props self worn';
        if (words.length > 1) return by.tell(usage);
        if (said === 'self' || said === 'me') return show(by, by.serial, group);
        if (said) {
          const serial = /^0x[0-9a-f]+$/i.test(said) || /^\d+$/.test(said) ? Number(said) : NaN;
          if (!Number.isFinite(serial)) return by.tell(usage);
          return show(by, serial, group);
        }
        by.pickThen((picked) => {
          const one = picked?.being ?? picked?.thing;
          if (!one) return by.tell('Click someone or something.');
          show(by, one.serial, group);
        }, 'Whose properties do you wish to see?');
      },
    });
  },
  'Staff: [props, everything someone or something is in a window to search, set and follow, and the panel\'s and the API\'s properties ("props" service).',
);

// ---- previews --------------------------------------------------------------------------------

const line = (
  name: string,
  label: string,
  value: string,
  more: Partial<PropLine> = {},
): PropLine => ({
  name,
  label,
  value,
  type: 'text',
  ...more,
});

/** A player as [props shows one, for the previews. */
export function samplePlayer(): PropsView {
  const name = sample.name(0);
  return {
    serial: 0x1a2b,
    is: 'player',
    name,
    summary: 'player of account1 · 0x1a2b · Felucca 1496, 1628',
    graphic: 0x190,
    hue: 0x83ea,
    groups: [
      {
        key: 'overview',
        title: 'Overview',
        lines: [
          line('name', 'Name', name, { set: 'a name' }),
          line('serial', 'Serial', '0x1a2b', { type: 'number' }),
          line('account', 'Account', 'account1'),
          line('body', 'Body', '400', { type: 'number', set: 'a number, as 400' }),
          line('hue', 'Hue', '33770', { type: 'number', set: 'a number, as 1153' }),
          line('race', 'Race', 'human'),
          line('female', 'Female', 'no', { type: 'yes-no' }),
          line('connected', 'Connected', 'yes', { type: 'yes-no' }),
          line('playedMs', 'Played', '3 d 4 h', { type: 'number' }),
          line('title', 'Title', '', { type: 'none' }),
        ],
      },
      {
        key: 'vitals',
        title: 'Stats',
        lines: [
          line('hits', 'Hit points', '87 / 100', {
            type: 'number',
            set: 'a number from 0 to 65000',
          }),
          line('str', 'Strength', '100', { type: 'number', set: 'a number from 1 to 65000' }),
          line('dex', 'Dexterity', '85 (80 learnt)', {
            type: 'number',
            set: 'a number from 1 to 65000',
          }),
          line('int', 'Intelligence', '40', { type: 'number', set: 'a number from 1 to 65000' }),
        ],
      },
      {
        key: 'combat',
        title: 'Combat',
        lines: [
          line('warMode', 'War mode', 'yes', { type: 'yes-no' }),
          line('weapon', 'Weapon', 'a katana (0x40001a2c)', {
            type: 'link',
            links: [{ serial: 0x40001a2c, name: 'a katana' }],
          }),
          line('resists.fire', 'Fire resistance', '45', { type: 'number' }),
        ],
      },
      {
        key: 'skills',
        title: 'Skills',
        lines: [
          line('skill.Swordsmanship', 'Swordsmanship', '100.0 of 120.0', {
            type: 'number',
            set: 'points, as 85.5',
          }),
        ],
      },
      {
        key: 'worn',
        title: 'Worn',
        lines: (
          [
            ['rightHand', 'Right hand', 'a katana', 0x40001a2c],
            ['leftHand', 'Left hand', 'a heater shield', 0x40001a2e],
            ['head', 'Head', 'a plate helm', 0x40001a30],
            ['neck', 'Neck', 'a plate gorget', 0x40001a31],
            ['chest', 'Chest', 'a plate chest', 0x40001a32],
            ['robe', 'Robe', 'a robe of the Avatar', 0x40001a33],
            ['arms', 'Arms', 'plate arms', 0x40001a34],
            ['gloves', 'Gloves', 'plate gloves', 0x40001a35],
            ['ring', 'Ring', 'a gold ring', 0x40001a36],
            ['legs', 'Legs', 'plate legs', 0x40001a37],
            ['shoes', 'Shoes', 'thigh boots', 0x40001a38],
            ['hair', 'Hair', 'long hair', 0x40001a39],
            ['beard', 'Beard', 'a goatee', 0x40001a3a],
            ['backpack', 'Backpack', 'a backpack', 0x40001a2d],
            ['mount', 'Mount', 'a horse', 0x40001a3b],
          ] as const
        ).map(([key, label, name, serial]) =>
          line(`worn.${key}`, label, `${name} (0x${serial.toString(16)})`, {
            type: 'link',
            links: [{ serial, name }],
          }),
        ),
      },
      {
        key: 'relations',
        title: 'Relations',
        lines: [
          line('pack', 'Pack', 'a backpack (0x40001a2d)', {
            type: 'link',
            links: [{ serial: 0x40001a2d, name: 'a backpack' }],
          }),
          line('inHands', 'In hands', 'a katana (0x40001a2c), a shield (0x40001a2e)', {
            type: 'link',
            links: [
              { serial: 0x40001a2c, name: 'a katana' },
              { serial: 0x40001a2e, name: 'a shield' },
            ],
          }),
        ],
      },
      {
        key: 'data',
        title: 'Data',
        lines: [
          line(
            'data.questLog',
            'questLog',
            'current: the tailor’s errand, steps: 3 of 5, started: 2026-11-30, reward: a cloak, notes: the long description of what the quest asks of them, which runs on',
            { type: 'object' },
          ),
        ],
      },
    ],
  };
}

/** A thing as [props shows one, for the previews. */
export function sampleThing(): PropsView {
  return {
    serial: 0x40001a2c,
    is: 'thing',
    name: 'a katana',
    summary: 'katana · 0x40001a2c · held by Iolo',
    graphic: 0x13ff,
    hue: 0,
    groups: [
      {
        key: 'overview',
        title: 'Overview',
        lines: [
          line('name', 'Name', 'a katana', { set: 'a name' }),
          line('graphic', 'Graphic', '5119', { type: 'number', set: 'a number, as 3922' }),
          line('hue', 'Hue', '0x0', { type: 'number', set: 'a number, as 0x21' }),
          line('amount', 'Amount', '1', { type: 'number', set: 'a number from 1 to 60000' }),
          line('weight', 'Weight', '6', { type: 'number' }),
        ],
      },
      {
        key: 'place',
        title: 'Place',
        lines: [
          line('holder', 'Holder', 'Iolo (0x1a2b)', {
            type: 'link',
            links: [{ serial: 0x1a2b, name: 'Iolo' }],
          }),
          line('wornOn', 'Worn on layer', '1', { type: 'number' }),
          line('movable', 'Movable', 'yes', { type: 'yes-no', set: 'yes or no' }),
        ],
      },
      {
        key: 'item',
        title: 'Item',
        lines: [
          line('arms.damage', 'Damage', '10 - 14', { type: 'text' }),
          line('arms.speed', 'Speed', '46', { type: 'number' }),
        ],
      },
    ],
  };
}

const state = (more: Partial<PropsState> = {}): PropsState => ({
  serial: 0x1a2b,
  group: 'overview',
  search: '',
  page: 0,
  back: [],
  watch: false,
  ...more,
});

previews(
  'props',
  {
    'a player': () => propsSheet(samplePlayer(), state(), new Set(['hits'])),
    'a player, searched, watching, after Open': () =>
      propsSheet(samplePlayer(), state({ search: 'a', group: 'all', watch: true, back: [0x99] })),
    'a player, what they wear': () => propsSheet(samplePlayer(), state({ group: 'worn' })),
    'a thing': () => propsSheet(sampleThing(), state({ serial: 0x40001a2c, group: 'place' })),
    "a book's pages, opened": () =>
      propsSheet(
        {
          ...sampleThing(),
          name: 'a tale of Britain',
          summary: 'book · 0x40001a2d · held by Iolo',
          graphic: 0x0ff2,
          inside: {
            name: 'data.book.pages',
            title: 'book › pages',
            kind: 'list',
            lines: ['Once, in the days', 'Lord British', 'The end'].map((first, i) => ({
              name: `data.book.pages.${i}`,
              label: String(i + 1),
              value: `${first}, and more`,
              type: 'list' as const,
              set: 'a list in JSON, as [1, 2]',
              typed: JSON.stringify([`${first}, and more`]),
              opens: 'list' as const,
              removable: true,
            })),
          },
        },
        state({ serial: 0x40001a2d, inside: 'data.book.pages' }),
      ),
  },
  {
    description:
      '[props: everything someone or something is, by group, to search, set and open in turn, for staff.',
    file: import.meta.url,
  },
);
