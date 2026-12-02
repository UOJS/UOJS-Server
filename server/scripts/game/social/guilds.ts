import { system, type Being, type Thing } from '@uojs/server/scripting';
import {
  ask as askDialog,
  askSheet,
  blank,
  button,
  column,
  confirmDialog,
  list,
  live,
  menu,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  type Laid,
  type Node,
} from '../_ui/index.ts';

/**
 * Guilds before Samurai Empire: pre-AOS and Age of Shadows. From Samurai
 * Empire on, the new guild system is guilds-se.ts, which takes these guilds
 * over.
 *
 * A guild deed (from a provisioner) is used in a house its user owns, by one
 * in no guild: it asks the guild's name, and a guildstone stands at their
 * feet, one to a house. The founder leads, titled Guildmaster.
 *
 * The stone, used from within two steps, opens the guild's menu to its
 * members: whom each is loyal to, whether their abbreviation is shown, the
 * roster, recruiting (any member may: the leader's recruits are accepted at
 * once, others' wait as candidates), the candidates, the charter and
 * website, resigning, the wars, and for the guildmaster their own menu:
 * the guild's name and abbreviation (each unique), its type (Standard,
 * Order or Chaos, changed at most once a week), charter and website,
 * dismissing members, accepting or refusing candidates, titles, moving the
 * stone, and war: declaring it on a guild found by name, accepting or
 * rejecting another's declaration, rescinding one's own, and making peace.
 * One accepted uses the stone to join. The guild ends with its last member,
 * or with its stone.
 *
 * Each member declares fealty to one of the guild; whoever has most is
 * guildmaster, counted once a day and whenever the guildmaster leaves.
 *
 * Guildmates (and allies) are green to each other, and guilds at war orange,
 * as are Order and Chaos guilds to each other: harming them is no crime,
 * even under Trammel's rules, where those at war may not be helped by
 * outsiders. A member's abbreviation and title are shown over their name
 * ("[Guildmaster, ABC]"), where they choose to show it, and always in an
 * Order or Chaos guild.
 *
 * Guilds are kept in the system's store; each member's guild, title,
 * fealty and choice to show their abbreviation with the member. Offered as
 * "guilds".
 */

type GuildType = 'standard' | 'order' | 'chaos';

interface Guild {
  name: string;
  abbreviation: string;
  charter: string;
  website: string;
  type: GuildType;
  /** When its type last changed, in milliseconds since 1970; none if never. */
  typeChanged?: number;
  leader: number;
  members: number[];
  candidates: number[];
  accepted: number[];
  allies: string[];
  enemies: string[];
  /** Guilds we have declared war on, and those that have declared it on us. */
  declarations: string[];
  invitations: string[];
  stone: number;
  lastFealty: number;
}

export interface Guilds {
  /** The guild someone is in: its id and name. */
  guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
  /** How two stand by their guilds: one guild or allied, at war, or neither. */
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  /** Whether someone's guild is at war with anyone, or is of Order or Chaos. */
  warring(who: Being): boolean;
  /** A guild's leader, members, type, and whether it is at war or has declared it. */
  details(
    id: string,
  ):
    | { leader: number; members: number[]; type: 'standard' | 'order' | 'chaos'; atWar: boolean }
    | undefined;
  /** Takes someone out of a guild, telling them so by a cliloc (by default, that they were dismissed). */
  dismiss(serial: number, id: string, cliloc?: number): void;
}

const NAME_MOST = 40,
  ABBREVIATION_MOST = 3,
  CHARTER_MOST = 50,
  TITLE_MOST = 20;
const WEEK = 7 * 24 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;
const RANGE = 2;
const TYPE_NAMES: Readonly<Record<GuildType, string>> = {
  standard: 'Standard',
  order: 'Order',
  chaos: 'Chaos',
};

// ---- the stone's windows ------------------------------------------------------------------------

/** The guildstone's windows: one open at a time, each in the place of the one before. */
const GUILD_WINDOW = windowKind(0x6f86, import.meta.url, 'the guildstone');

/** A line of a guildstone's menu: a choice to press, or words where there is none to be had. */
type Line<V> = { value: V; label: string } | { note: string };

/** A menu's lines down a column: each choice a button with its words, each note muted where its button would be. */
function lines<V>(of: readonly Line<V>[]): Node<V> {
  return column<V>(
    { gap: 's', name: 'menu' },
    of.map((one) =>
      'note' in one
        ? row({ gap: 5, align: 'center' }, blank('pick'), text(one.note, { tone: 'muted' }))
        : button(one.value, {
            label: text(one.label, { tone: 'label', wrap: true, width: 'grow' }),
            width: 'grow',
          }),
    ),
  );
}

/** What a member sees of their guild at its stone. */
export interface GuildstoneView {
  name: string;
  /** The guildmaster's name, while they are a member. */
  guildmaster?: string;
  /** Whom they are loyal to: a member's name, or nothing for themselves. */
  loyalTo?: string;
  showsAbbreviation: boolean;
  hasCandidates: boolean;
  /** Whether they may use the guildmaster's functions. */
  master: boolean;
}
export type GuildstonePress =
  | 'fealty'
  | 'display'
  | 'roster'
  | 'recruit'
  | 'candidates'
  | 'charter'
  | 'resign'
  | 'wars'
  | 'master'
  | 'exit';

/** The guildstone's menu, to its members. */
export function guildstoneMenu(view: GuildstoneView): Laid<GuildstonePress> {
  return window<GuildstonePress>(
    { title: view.name, width: 440, kind: GUILD_WINDOW, gap: 'm' },
    view.guildmaster !== undefined && text(`Guildmaster: ${view.guildmaster}`, { tone: 'muted' }),
    lines<GuildstonePress>([
      { value: 'fealty', label: `Loyal to: ${view.loyalTo ?? 'yourself'}` },
      {
        value: 'display',
        label: `Display guild abbreviation: ${view.showsAbbreviation ? 'on' : 'off'}`,
      },
      { value: 'roster', label: 'View the current roster.' },
      { value: 'recruit', label: 'Recruit someone into the guild.' },
      view.hasCandidates
        ? {
            value: 'candidates',
            label: 'View list of candidates who have been sponsored to the guild.',
          }
        : { note: 'There are currently no candidates for membership.' },
      { value: 'charter', label: "View the guild's charter." },
      { value: 'resign', label: 'Resign from the guild.' },
      { value: 'wars', label: 'View list of guilds you are at war with.' },
      view.master
        ? { value: 'master', label: 'Access guildmaster functions.' }
        : { note: 'Reserved for guildmaster' },
    ]),
    row({ justify: 'end', width: 'grow' }, button('exit', { look: 'cancel', label: 'Exit' })),
  );
}

export type MasterPress =
  | 'name'
  | 'abbreviation'
  | 'type'
  | 'charter'
  | 'dismiss'
  | 'war'
  | 'candidates'
  | 'title'
  | 'grant'
  | 'move'
  | 'back';

/** The guildmaster's functions, the guild's type named. */
export function guildmasterMenu(type: GuildType): Laid<MasterPress> {
  return window<MasterPress>(
    { title: 'Guildmaster functions', width: 440, kind: GUILD_WINDOW, gap: 'm' },
    lines<MasterPress>([
      { value: 'name', label: 'Set the guild name.' },
      { value: 'abbreviation', label: "Set the guild's abbreviation." },
      { value: 'type', label: `Change the type of the guild. (Currently ${TYPE_NAMES[type]})` },
      { value: 'charter', label: "Set the guild's charter." },
      { value: 'dismiss', label: 'Dismiss a member.' },
      { value: 'war', label: 'Go to the WAR menu.' },
      { value: 'candidates', label: 'Administer the list of candidates.' },
      { value: 'title', label: "Set the guildmaster's title." },
      { value: 'grant', label: 'Grant a title to another member.' },
      { value: 'move', label: 'Move this guildstone.' },
    ]),
    row(
      { justify: 'end', width: 'grow' },
      button('back', { look: 'back', label: 'Return to the main menu.' }),
    ),
  );
}

/** How a guild stands at war: whether it is at war, has been invited to it, has declared it. */
export interface WarView {
  atWar: boolean;
  invited: boolean;
  declared: boolean;
}
export type WarPress = 'declare' | 'peace' | 'accept' | 'reject' | 'rescind' | 'back';

/** The WAR menu: declaring war on a guild found by name, and what may be done with the wars there are. */
export function warMenuWindow(view: WarView): Laid<WarPress> {
  return window<WarPress>(
    { title: 'WAR menu', width: 440, kind: GUILD_WINDOW, gap: 'm' },
    lines<WarPress>([
      { value: 'declare', label: 'Declare war through guild name search.' },
      view.atWar ? { value: 'peace', label: 'Declare peace.' } : { note: 'No current wars' },
      ...(view.invited
        ? ([
            { value: 'accept', label: 'Accept war invitations.' },
            { value: 'reject', label: 'Reject war invitations.' },
          ] as const)
        : [{ note: 'No current war declarations' }]),
      view.declared
        ? { value: 'rescind', label: 'Rescind your war declarations.' }
        : { note: 'No current invitations received for war.' },
    ]),
    row(
      { justify: 'end', width: 'grow' },
      button('back', { look: 'back', label: 'Return to the previous menu.' }),
    ),
  );
}

/** A line of a guild's list: words, or a heading over those that follow. */
export type ListLine = string | { heading: string };
export type ListPress = 'back' | { page: number };
const LINES_PER_PAGE = 12;

/** Words of the guild's, line by line over pages (the roster, the candidates, the charter, the wars), and the way back. */
export function guildLines(title: string, of: readonly ListLine[], page: number): Laid<ListPress> {
  return window<ListPress>(
    { title, width: 380, kind: GUILD_WINDOW, gap: 'm' },
    list<ListLine, ListPress>({
      items: of,
      page,
      perPage: LINES_PER_PAGE,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (line) =>
        typeof line === 'string'
          ? text(line, { crop: true, width: 'grow' })
          : text(line.heading, { tone: 'heading', crop: true, width: 'grow' }),
    }),
    row(
      { justify: 'end', width: 'grow' },
      button<ListPress>('back', { look: 'back', label: 'Return to the main menu.' }),
    ),
  );
}

/** One to choose of a list: a member, or a guild. */
export interface Pick<V> {
  value: V;
  label: string;
}
export type PickPress<V> = { pick: V } | { page: number } | 'cancel';
const PICKS_PER_PAGE = 10;

/** One of a list to choose (whom to be loyal to, to dismiss; a guild to challenge), over pages, and CANCEL. */
export function guildPick<V>(
  title: string,
  of: readonly Pick<V>[],
  page: number,
): Laid<PickPress<V>> {
  return window<PickPress<V>>(
    { title, width: 380, kind: GUILD_WINDOW, gap: 'm' },
    list<Pick<V>, PickPress<V>>({
      items: of,
      page,
      perPage: PICKS_PER_PAGE,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (one) => button<PickPress<V>>({ pick: one.value }, { label: one.label }),
      empty: text('There is no one to choose.', { tone: 'muted' }),
    }),
    row(
      { justify: 'end', width: 'grow' },
      button<PickPress<V>>('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );
}

/** The guild's type to choose, the one it is lit. */
export function guildTypeWindow(now: GuildType): Laid<GuildType | 'cancel'> {
  return window<GuildType | 'cancel'>(
    { title: 'Select guild type', width: 260, kind: GUILD_WINDOW, gap: 'm' },
    menu<GuildType | 'cancel'>({
      items: (Object.keys(TYPE_NAMES) as GuildType[]).map((type) => ({
        value: type,
        label: TYPE_NAMES[type],
      })),
      now,
    }),
    row({ justify: 'end', width: 'grow' }, button('cancel', { look: 'cancel', label: 'Cancel' })),
  );
}

/** A candidate sponsored to the guild, to accept or refuse. */
export const candidateWindow = (name: string) =>
  confirmDialog({
    title: name,
    text: `${name} has been sponsored to the guild.`,
    yes: 'Accept',
    no: 'Refuse',
    kind: GUILD_WINDOW,
  });

/** What the guildstone asks to be typed: its words, and the most letters taken. */
const QUESTIONS = {
  name: ['Guild name', 'Enter new guild name (40 characters max):', NAME_MOST],
  abbreviation: [
    'Guild abbreviation',
    'Enter new guild abbreviation (3 characters max):',
    ABBREVIATION_MOST,
  ],
  charter: ['Guild charter', 'Enter the new guild charter (50 characters max):', CHARTER_MOST],
  website: [
    'Guild website',
    'Enter the new website for the guild (50 characters max):',
    CHARTER_MOST,
  ],
  'master title': [
    "Guildmaster's title",
    'Enter new guildmaster title (20 characters max):',
    TITLE_MOST,
  ],
  title: ['Guild title', 'Enter new guild title (20 characters max):', TITLE_MOST],
  war: ['Declare war', 'Enter part or all of a guild name to search for:', NAME_MOST],
} as const satisfies Record<string, readonly [string, string, number]>;
type Question = keyof typeof QUESTIONS;
const questionOf = (question: Question) => {
  const [title, words, limit] = QUESTIONS[question];
  return { title, text: words, limit, kind: GUILD_WINDOW };
};

const SAMPLE_STONE: GuildstoneView = {
  name: 'Order of the Rose',
  guildmaster: sample.name(3),
  showsAbbreviation: true,
  hasCandidates: false,
  master: false,
};
const MEMBERS = sample.names(10);

previews(
  'guildstone',
  {
    'a member': {
      draw: () => guildstoneMenu({ ...SAMPLE_STONE, loyalTo: sample.name(3) }),
      leads: {
        fealty: { window: 'guildstone pick', preview: 'fealty' },
        roster: { window: 'guildstone list', preview: 'roster' },
        charter: { window: 'guildstone list', preview: 'charter' },
        wars: { window: 'guildstone list', preview: 'wars' },
      },
    },
    'the guildmaster, with candidates': {
      draw: () => guildstoneMenu({ ...SAMPLE_STONE, hasCandidates: true, master: true }),
      leads: {
        candidates: { window: 'guildstone list', preview: 'candidates' },
        master: { window: 'guildmaster functions', preview: 'a standard guild' },
      },
    },
    'a long name': () =>
      guildstoneMenu({
        ...SAMPLE_STONE,
        name: 'The Most Honourable Company of Britain',
        guildmaster: 'Abernathy Quillfeather',
        showsAbbreviation: false,
      }),
  },
  {
    description: "A guildstone used by one of its guild, before Samurai Empire: the guild's menu.",
    file: import.meta.url,
  },
);
previews(
  'guildmaster functions',
  {
    'a standard guild': {
      draw: () => guildmasterMenu('standard'),
      leads: {
        name: { window: 'guildstone question', preview: 'name' },
        abbreviation: { window: 'guildstone question', preview: 'abbreviation' },
        type: { window: 'guild type', preview: 'standard' },
        charter: { window: 'guildstone question', preview: 'charter' },
        dismiss: { window: 'guildstone pick', preview: 'dismiss' },
        war: { window: 'guild war menu', preview: 'at war' },
        candidates: { window: 'guildstone pick', preview: 'candidates' },
        title: { window: 'guildstone question', preview: 'title' },
        grant: { window: 'guildstone pick', preview: 'dub' },
        back: { window: 'guildstone', preview: 'the guildmaster, with candidates' },
      },
    },
    'a Chaos guild': () => guildmasterMenu('chaos'),
  },
  {
    description: "The guildmaster's own functions, from the guildstone's menu.",
    file: import.meta.url,
  },
);
previews(
  'guild war menu',
  {
    'at peace': {
      draw: () => warMenuWindow({ atWar: false, invited: false, declared: false }),
      leads: {
        declare: { window: 'guildstone question', preview: 'war' },
        back: { window: 'guildmaster functions', preview: 'a standard guild' },
      },
    },
    'at war': {
      draw: () => warMenuWindow({ atWar: true, invited: true, declared: true }),
      leads: {
        declare: { window: 'guildstone question', preview: 'war' },
        peace: { window: 'guildstone pick', preview: 'guilds' },
        accept: { window: 'guildstone pick', preview: 'guilds' },
        reject: { window: 'guildstone pick', preview: 'guilds' },
        rescind: { window: 'guildstone pick', preview: 'guilds' },
        back: { window: 'guildmaster functions', preview: 'a standard guild' },
      },
    },
  },
  { description: "The guildmaster's WAR menu.", file: import.meta.url },
);
const toTheMenu = { back: { window: 'guildstone', preview: 'a member' } };
const turning = (on: string) => (pressed: unknown) =>
  pressed === 'back'
    ? { window: 'guildstone', preview: 'a member' }
    : typeof pressed === 'object'
      ? on
      : undefined;
previews(
  'guildstone list',
  {
    roster: { draw: () => guildLines('Roster', MEMBERS.slice(0, 5), 0), leads: toTheMenu },
    'two pages of members': {
      draw: () =>
        guildLines(
          'Roster',
          Array.from({ length: 20 }, (_, i) => `${sample.name(i)} ${i + 1}`),
          0,
        ),
      leads: turning('the last page'),
    },
    'the last page': {
      draw: () =>
        guildLines(
          'Roster',
          Array.from({ length: 20 }, (_, i) => `${sample.name(i)} ${i + 1}`),
          1,
        ),
      leads: turning('two pages of members'),
    },
    candidates: { draw: () => guildLines('Candidates', MEMBERS.slice(6, 8), 0), leads: toTheMenu },
    charter: {
      draw: () => guildLines('Charter', ['To keep the roads safe.', 'Website: www.example.com'], 0),
      leads: toTheMenu,
    },
    wars: {
      draw: () =>
        guildLines(
          'Wars',
          [
            { heading: 'We are at war with:' },
            'Black Hand (BH)',
            { heading: 'Guilds that we have declared war on:' },
            'No current invitations received for war.',
            { heading: 'Guilds that have declared war on us:' },
            'The Grey Wolves (GW)',
          ],
          0,
        ),
      leads: toTheMenu,
    },
  },
  {
    description: "The guild's roster, candidates, charter and wars, from the guildstone's menu.",
    file: import.meta.url,
  },
);
const members = MEMBERS.map((name, i) => ({ value: i, label: name }));
previews(
  'guildstone pick',
  {
    fealty: () => guildPick('Declare your fealty', members.slice(0, 4), 0),
    dismiss: () => guildPick('Whom do you wish to dismiss?', members, 0),
    'two pages': () =>
      guildPick(
        'Whom do you wish to dismiss?',
        Array.from({ length: 14 }, (_, i) => ({ value: i, label: `${sample.name(i)} ${i + 1}` })),
        0,
      ),
    candidates: {
      draw: () => guildPick('Candidates', members.slice(6, 8), 0),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'pick' in pressed
          ? { window: 'guild candidate', preview: 'sponsored' }
          : undefined,
    },
    'no candidates': () => guildPick('Candidates', [], 0),
    dub: {
      draw: () => guildPick('I dub thee...', members.slice(0, 4), 0),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'pick' in pressed
          ? { window: 'guildstone question', preview: 'title' }
          : undefined,
    },
    guilds: () =>
      guildPick(
        'Send the challenge!',
        [
          { value: 'a', label: 'Black Hand (BH)' },
          { value: 'b', label: 'The Most Honourable Company of Britain (MHC)' },
        ],
        0,
      ),
  },
  {
    description: 'A member or a guild to choose, from the guildstone and its guildmaster.',
    file: import.meta.url,
  },
);
previews(
  'guild type',
  { standard: () => guildTypeWindow('standard'), order: () => guildTypeWindow('order') },
  {
    description: "The guild's type, Standard, Order or Chaos, chosen by its guildmaster.",
    file: import.meta.url,
  },
);
previews(
  'guild candidate',
  { sponsored: () => candidateWindow(sample.name(6)) },
  {
    description: 'A candidate sponsored to the guild, accepted or refused by its guildmaster.',
    file: import.meta.url,
  },
);
previews(
  'guildstone question',
  Object.fromEntries(
    (Object.keys(QUESTIONS) as Question[]).map((question) => [
      question,
      () => askSheet(questionOf(question)),
    ]),
  ),
  {
    description:
      'What the guild deed and the guildstone ask to be typed: a name, a title, a guild to find.',
    file: import.meta.url,
  },
);

export default system(
  'guilds',
  ({ engine, shard, store, provide, every, nameAs }) => {
    const guild = (id: string | undefined): Guild | undefined =>
      id ? store.get<Guild>(`guild:${id}`) : undefined;
    const save = (id: string, g: Guild): void => store.set(`guild:${id}`, g);
    const ids = (): string[] =>
      store
        .keys()
        .filter((key) => key.startsWith('guild:'))
        .map((key) => key.slice('guild:'.length));
    const idOf = (who: Being): string | undefined => {
      const id = who.saved['guild'];
      return typeof id === 'string' && guild(id)?.members.includes(who.serial) ? id : undefined;
    };
    const tellMembers = (g: Guild, cliloc: number, args?: string): void => {
      for (const serial of g.members)
        shard
          .being(serial)
          ?.tellCliloc(cliloc, undefined, args !== undefined ? { args } : undefined);
    };
    const nameOf = (serial: number): string => shard.nameOf(serial) ?? 'someone';

    // ---- founding ---------------------------------------------------------

    async function found(deed: Thing, by: Being): Promise<void> {
      const problem = (): number | undefined => {
        if (!deed.exists || !deed.holder?.is(by)) return 1042001; // That must be in your pack for you to use it.
        if (idOf(by)) return 501137; // You must resign from your current guild before founding another!
        const house = engine.houseAt(by);
        if (!house) return 501138; // You can only place a guildstone in a house.
        if (stoneIn(house.serial)) return 501142; // Only one guildstone may reside in a given house.
        if (house.owner !== by.serial) return 501141; // You can only place a guildstone in a house you own!
        return undefined;
      };
      const first = problem();
      if (first !== undefined) return by.tellCliloc(first);
      const name = await ask(by, 'name');
      if (!name) return by.tellCliloc(501145); // Placement of guildstone cancelled.
      const again = problem();
      if (again !== undefined) return by.tellCliloc(again);
      deed.consume(1);
      const stone = shard.create('guildstone', { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!stone) return;
      stone.setFixed(true);
      const id = String(Date.now().toString(36)) + Math.floor(Math.random() * 1e6).toString(36);
      const g: Guild = {
        name,
        abbreviation: 'none',
        charter: '',
        website: '',
        type: 'standard',
        leader: by.serial,
        members: [by.serial],
        candidates: [],
        accepted: [],
        allies: [],
        enemies: [],
        declarations: [],
        invitations: [],
        stone: stone.serial,
        lastFealty: Date.now(),
      };
      stone.set('guild', id);
      stone.rename(g.name);
      save(id, g);
      join(by, id, 'Guildmaster');
      engine.announce('guild.founded', { ...engine.describe(by), guild: g.name });
    }

    const stoneIn = (house: number): boolean =>
      ids().some((id) => {
        const stone = shard.thing(guild(id)?.stone ?? 0);
        return (
          stone?.spot !== undefined &&
          stone.map !== undefined &&
          engine.houseAt({ map: stone.map, ...stone.spot })?.serial === house
        );
      });

    function join(who: Being, id: string, title = ''): void {
      const g = guild(id);
      if (!g) return;
      if (!g.members.includes(who.serial)) g.members.push(who.serial);
      g.candidates = g.candidates.filter((one) => one !== who.serial);
      g.accepted = g.accepted.filter((one) => one !== who.serial);
      save(id, g);
      who.save('guild', id);
      who.save('guildTitle', title || undefined);
      who.save('guildFealty', g.leader);
      who.showAfresh();
    }

    function leave(serial: number, id: string, cliloc = 1018028): void {
      const g = guild(id);
      if (!g) return;
      g.members = g.members.filter((one) => one !== serial);
      save(id, g);
      const who = shard.being(serial);
      if (who) {
        who.save('guild', undefined);
        who.save('guildTitle', undefined);
        who.save('guildFealty', undefined);
        who.tellCliloc(cliloc); // You have been dismissed from your guild.
        who.showAfresh();
      }
      if (g.members.length === 0) return disband(id);
      if (g.leader === serial) elect(id);
    }

    function disband(id: string): void {
      const g = guild(id);
      if (!g) return;
      for (const serial of g.members) {
        const who = shard.being(serial);
        if (!who) continue;
        who.save('guild', undefined);
        who.save('guildTitle', undefined);
        who.save('guildFealty', undefined);
        who.tellCliloc(502131); // Your guild has disbanded.
        who.showAfresh();
      }
      for (const other of ids()) {
        const o = guild(other);
        if (!o || other === id) continue;
        const strip = (list: string[]): string[] => list.filter((one) => one !== id);
        save(other, {
          ...o,
          allies: strip(o.allies),
          enemies: strip(o.enemies),
          declarations: strip(o.declarations),
          invitations: strip(o.invitations),
        });
      }
      const stone = shard.thing(g.stone);
      if (stone?.exists) stone.remove();
      store.delete(`guild:${id}`);
    }

    /** Who leads the guild: each member's vote goes to whom they are loyal to, if still a member. */
    function elect(id: string): void {
      const g = guild(id);
      if (!g || g.members.length === 0) return;
      const votes = new Map<number, number>();
      for (const serial of g.members) {
        const who = shard.being(serial);
        let vote = Number(who?.saved['guildFealty'] ?? g.leader);
        if (!g.members.includes(vote)) vote = g.members.includes(g.leader) ? g.leader : serial;
        votes.set(vote, (votes.get(vote) ?? 0) + 1);
      }
      let winner = g.members[0]!;
      let most = 0;
      for (const [serial, count] of votes) if (count > most) [winner, most] = [serial, count];
      g.lastFealty = Date.now();
      if (winner !== g.leader) {
        g.leader = winner;
        save(id, g);
        tellMembers(g, 1018015, nameOf(winner)); // Guildmaster changed to:
      } else save(id, g);
    }

    every(3600, () => {
      for (const id of ids()) if (Date.now() - (guild(id)?.lastFealty ?? 0) > DAY) elect(id);
      // A guild whose stone is gone is gone.
      for (const id of ids()) if (!shard.thing(guild(id)?.stone ?? 0)?.exists) disband(id);
    });

    // ---- the stone's menus --------------------------------------------------

    const near = (stone: Thing, by: Being): boolean =>
      stone.exists &&
      stone.spot !== undefined &&
      stone.map === by.map &&
      by.distanceTo(stone.spot) <= RANGE;

    function useStone(stone: Thing, by: Being): void {
      const id = String(stone.data['guild'] ?? '');
      const g = guild(id);
      if (!g) return;
      if (!near(stone, by)) return by.tellCliloc(500446); // That is too far away.
      if (g.accepted.includes(by.serial) && !idOf(by)) join(by, id);
      if (!g.members.includes(by.serial) && !by.isStaff) return by.tellCliloc(501158); // You are not a member ...
      mainMenu(stone, by, id);
    }

    function mainMenu(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      const leader = g.leader === by.serial || by.isStaff;
      const loyal = Number(by.saved['guildFealty'] ?? g.leader);
      const shown = by.saved['displayGuildTitle'] !== false;
      const view: GuildstoneView = {
        name: g.name,
        ...(g.members.includes(g.leader) ? { guildmaster: nameOf(g.leader) } : {}),
        ...(loyal !== by.serial ? { loyalTo: nameOf(loyal) } : {}),
        showsAbbreviation: shown,
        hasCandidates: g.candidates.length > 0,
        master: leader,
      };
      guildstoneMenu(view).showThen(by, (answer) => {
        if (!answer || !near(stone, by) || !guild(id)) return;
        const now = guild(id)!;
        if (!now.members.includes(by.serial) && !by.isStaff) return;
        switch (answer.pressed) {
          case 'fealty':
            return pickMember(by, now, 'Declare your fealty', (serial) => {
              by.save('guildFealty', serial);
              mainMenu(stone, by, id);
            });
          case 'display':
            by.save('displayGuildTitle', shown ? false : undefined);
            by.showAfresh();
            return mainMenu(stone, by, id);
          case 'roster':
            return showLines(by, 'Roster', now.members.map(nameOf), () => mainMenu(stone, by, id));
          case 'recruit':
            return recruit(stone, by, id);
          case 'candidates':
            return showLines(by, 'Candidates', now.candidates.map(nameOf), () =>
              mainMenu(stone, by, id),
            );
          case 'charter':
            return showLines(
              by,
              'Charter',
              [
                now.charter || 'No charter has been defined.',
                ...(now.website ? [`Website: ${now.website}`] : []),
              ],
              () => mainMenu(stone, by, id),
            );
          case 'resign':
            return leave(by.serial, id);
          case 'wars':
            return warList(stone, by, id);
          case 'master':
            if (leader) masterMenu(stone, by, id);
        }
      });
    }

    /** Lines of the guild's over pages, and the way back. */
    function showLines(by: Being, title: string, of: readonly ListLine[], back: () => void): void {
      live<number, ListPress>(by, {
        state: 0,
        draw: (page) => guildLines(title, of, page),
        answer: ({ pressed }) => {
          if (pressed !== 'back') return pressed.page;
          back();
          return undefined;
        },
      });
    }

    /** One of a list chosen, over pages: nothing is done if they cancel or close it. */
    function pickOne<V>(
      by: Being,
      title: string,
      of: readonly Pick<V>[],
      then: (value: V) => void,
    ): void {
      live<number, PickPress<V>>(by, {
        state: 0,
        draw: (page) => guildPick(title, of, page),
        answer: ({ pressed }) => {
          if (pressed === 'cancel') return undefined;
          if ('page' in pressed) return pressed.page;
          then(pressed.pick);
          return undefined;
        },
      });
    }

    function pickMember(
      by: Being,
      g: Guild,
      title: string,
      then: (serial: number) => void,
      among: readonly number[] = g.members,
    ): void {
      pickOne(
        by,
        title,
        among.map((serial) => ({ value: serial, label: nameOf(serial) })),
        (serial) => among.includes(serial) && then(serial),
      );
    }

    /** Asks the guildmaster (or the deed's user) to type something: trimmed, and no more than its most. */
    const ask = (by: Being, question: Question): Promise<string | undefined> =>
      askDialog(by, questionOf(question)).then((typed) =>
        typed?.trim().slice(0, QUESTIONS[question][2]),
      );

    function recruit(stone: Thing, by: Being, id: string): void {
      by.pickThen(
        (picked) => {
          const g = guild(id);
          const target = picked?.being;
          if (!g || !near(stone, by)) return;
          if (!target || !target.isPlayer) return by.tellCliloc(501161); // You may only recruit players into the guild.
          if (target.dead) return by.tellCliloc(501162); // Only the living may be recruited.
          if (by.distanceTo(target) > 10) return by.tellCliloc(500446);
          if (g.members.includes(target.serial)) return by.tellCliloc(501163); // They are already a guildmember!
          if (g.candidates.includes(target.serial)) return by.tellCliloc(501164); // They are already a candidate.
          if (g.accepted.includes(target.serial)) return by.tellCliloc(501165); // They have already been accepted...
          if (idOf(target)) return by.tellCliloc(501166); // You can only recruit candidates who are not already in a guild.
          if (g.leader === by.serial || by.isStaff) g.accepted.push(target.serial);
          else g.candidates.push(target.serial);
          save(id, g);
          mainMenu(stone, by, id);
        },
        undefined,
        { ground: false },
      );
    }

    function warList(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      const named = (of: string[], none: string): string[] =>
        of.length > 0
          ? of.map((other) => {
              const o = guild(other);
              return o ? `${o.name} (${o.abbreviation})` : '?';
            })
          : [none];
      showLines(
        by,
        'Wars',
        [
          { heading: 'We are at war with:' },
          ...named(g.enemies, 'No current wars'),
          { heading: 'Guilds that we have declared war on:' },
          ...named(g.declarations, 'No current invitations received for war.'),
          { heading: 'Guilds that have declared war on us:' },
          ...named(g.invitations, 'No current war declarations'),
        ],
        () => mainMenu(stone, by, id),
      );
    }

    function masterMenu(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      guildmasterMenu(g.type).showThen(by, async (answer) => {
        const now = guild(id);
        if (!answer || !now || !near(stone, by) || (now.leader !== by.serial && !by.isStaff))
          return;
        switch (answer.pressed) {
          case 'name': {
            const name = await ask(by, 'name');
            if (!name) return;
            if (ids().some((other) => other !== id && guild(other)?.name === name))
              return by.tell(`${name} conflicts with the name of an existing guild.`);
            save(id, { ...guild(id)!, name });
            stone.rename(name);
            tellMembers(guild(id)!, 1018024, name); // The name of your guild has changed:
            return masterMenu(stone, by, id);
          }
          case 'abbreviation': {
            const abbreviation = await ask(by, 'abbreviation');
            if (!abbreviation) return;
            if (ids().some((other) => other !== id && guild(other)?.abbreviation === abbreviation))
              return by.tell(
                `${abbreviation} conflicts with the abbreviation of an existing guild.`,
              );
            save(id, { ...guild(id)!, abbreviation });
            tellMembers(guild(id)!, 1018025, abbreviation); // Your guild abbreviation has changed:
            for (const serial of guild(id)!.members) shard.being(serial)?.showAfresh();
            return masterMenu(stone, by, id);
          }
          case 'type':
            return void guildTypeWindow(now.type).showThen(by, (picked) => {
              const g2 = guild(id);
              const type = picked?.pressed;
              if (!g2 || !type || type === 'cancel' || type === g2.type) return;
              if (g2.typeChanged !== undefined && Date.now() - g2.typeChanged < WEEK)
                return by.tellCliloc(1005292); // Your guild type will be changed in one week.
              save(id, { ...g2, type, typeChanged: Date.now() });
              tellMembers(guild(id)!, 1018022, TYPE_NAMES[type]); // Guild Message: Your guild type has changed:
              for (const serial of g2.members) shard.being(serial)?.showAfresh();
            });
          case 'charter': {
            const charter = await ask(by, 'charter');
            if (charter !== undefined) save(id, { ...guild(id)!, charter });
            const website = await ask(by, 'website');
            if (website !== undefined) save(id, { ...guild(id)!, website });
            return masterMenu(stone, by, id);
          }
          case 'dismiss':
            return pickMember(by, now, 'Whom do you wish to dismiss?', (serial) =>
              leave(serial, id),
            );
          case 'war':
            return warMenu(stone, by, id);
          case 'candidates':
            return pickMember(
              by,
              now,
              'Candidates',
              (serial) => {
                candidateWindow(nameOf(serial)).showThen(by, (choice) => {
                  const g2 = guild(id);
                  if (!g2 || !choice) return;
                  g2.candidates = g2.candidates.filter((one) => one !== serial);
                  if (choice.pressed) g2.accepted.push(serial);
                  save(id, g2);
                });
              },
              now.candidates,
            );
          case 'title': {
            const title = await ask(by, 'master title');
            if (title !== undefined) by.save('guildTitle', title || undefined);
            by.showAfresh();
            return masterMenu(stone, by, id);
          }
          case 'grant':
            return pickMember(by, now, 'I dub thee...', async (serial) => {
              const title = await ask(by, 'title');
              const member = shard.being(serial);
              if (title === undefined || !member) return;
              member.save('guildTitle', title || undefined);
              member.tellCliloc(1018026, undefined, { args: title }); // Your guild title has changed :
              member.showAfresh();
            });
          case 'move': {
            for (const thing of by.pack?.contents() ?? [])
              if (thing.kind === 'guild teleporter') thing.remove();
            const teleporter = by.give('guild teleporter', 1);
            teleporter?.set('guild', id);
            by.tellCliloc(501133); // Use the teleporting object placed in your backpack to move this guildstone.
            return;
          }
          case 'back':
            return mainMenu(stone, by, id);
        }
      });
    }

    function warMenu(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      const choose = (title: string, of: string[], then: (other: string) => void): void =>
        pickOne(
          by,
          title,
          of.flatMap((other) => {
            const o = guild(other);
            return o ? [{ value: other, label: `${o.name} (${o.abbreviation})` }] : [];
          }),
          (other) => of.includes(other) && then(other),
        );
      const update = (one: string, change: (g: Guild) => Guild): void => {
        const found = guild(one);
        if (found) save(one, change(found));
      };
      const view: WarView = {
        atWar: g.enemies.length > 0,
        invited: g.invitations.length > 0,
        declared: g.declarations.length > 0,
      };
      warMenuWindow(view).showThen(by, async (answer) => {
        if (!answer || !near(stone, by)) return;
        switch (answer.pressed) {
          case 'declare': {
            const text = (await ask(by, 'war')) ?? '';
            if (text.length < 3)
              return by.tell('Search string must be at least three letters in length.');
            const words = text.toLowerCase().split(/\s+/);
            const found = ids().filter((other) =>
              words.every((word) => guild(other)?.name.toLowerCase().includes(word)),
            );
            if (found.length === 0) return by.tellCliloc(1018003); // No guilds found matching - try another name in the search
            return choose('Send the challenge!', found, (other) => {
              const ours = guild(id);
              if (!ours) return;
              if (other === id) return by.tellCliloc(501184); // You cannot declare war against yourself!
              if (ours.enemies.includes(other) || ours.declarations.includes(other))
                return by.tellCliloc(501183); // You are already at war with that guild.
              update(id, (o) => ({ ...o, declarations: [...o.declarations, other] }));
              update(other, (o) => ({ ...o, invitations: [...o.invitations, id] }));
              tellMembers(
                guild(id)!,
                1018019,
                `${guild(other)!.name} (${guild(other)!.abbreviation})`,
              ); // Guild Message: Your guild has sent an invitation for war:
              tellMembers(
                guild(other)!,
                1018021,
                `${guild(id)!.name} (${guild(id)!.abbreviation})`,
              ); // Guild Message: Your guild has received an invitation to war:
            });
          }
          case 'peace':
            return choose('Send the olive branch.', g.enemies, (other) => {
              update(id, (o) => ({ ...o, enemies: o.enemies.filter((one) => one !== other) }));
              update(other, (o) => ({ ...o, enemies: o.enemies.filter((one) => one !== id) }));
              tellMembers(guild(id)!, 1018018, guild(other)?.name ?? ''); // Guild Message: You are now at peace with this guild:
              refreshAll(id, other);
            });
          case 'accept':
            return choose('Accept war', g.invitations, (other) => {
              update(id, (o) => ({
                ...o,
                invitations: o.invitations.filter((one) => one !== other),
                enemies: [...new Set([...o.enemies, other])],
              }));
              update(other, (o) => ({
                ...o,
                declarations: o.declarations.filter((one) => one !== id),
                enemies: [...new Set([...o.enemies, id])],
              }));
              tellMembers(guild(id)!, 1018020, guild(other)?.name ?? ''); // Guild Message: Your guild is now at war:
              refreshAll(id, other);
            });
          case 'reject':
            return choose('Reject war', g.invitations, (other) => {
              update(id, (o) => ({
                ...o,
                invitations: o.invitations.filter((one) => one !== other),
              }));
              update(other, (o) => ({
                ...o,
                declarations: o.declarations.filter((one) => one !== id),
              }));
            });
          case 'rescind':
            return choose('Rescind war', g.declarations, (other) => {
              update(id, (o) => ({
                ...o,
                declarations: o.declarations.filter((one) => one !== other),
              }));
              update(other, (o) => ({
                ...o,
                invitations: o.invitations.filter((one) => one !== id),
              }));
            });
          case 'back':
            return masterMenu(stone, by, id);
        }
      });
    }

    /** Names change colour: each member of both is shown afresh. */
    function refreshAll(...which: string[]): void {
      for (const one of which)
        for (const serial of guild(one)?.members ?? []) shard.being(serial)?.showAfresh();
    }

    /** The teleporter the guildmaster carries: used in a house they own, the stone moves to their feet. */
    function moveStone(teleporter: Thing, by: Being): void {
      const id = String(teleporter.data['guild'] ?? '');
      const g = guild(id);
      const stone = shard.thing(g?.stone ?? 0);
      if (!g || !stone?.exists) {
        teleporter.remove();
        return by.tellCliloc(501197); // This teleporting object can not determine what guildstone to teleport
      }
      const house = engine.houseAt(by);
      if (!house) return by.tellCliloc(501138); // You can only place a guildstone in a house.
      if (house.owner !== by.serial) return by.tellCliloc(501141); // You can only place a guildstone in a house you own!
      if (stoneIn(house.serial)) return by.tellCliloc(501142); // Only one guildstone may reside in a given house.
      stone.place({ map: by.map, x: by.x, y: by.y, z: by.z });
      teleporter.remove();
    }

    // ---- how guild members stand to others ----------------------------------

    function relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined {
      const [ours, theirs] = [idOf(viewer), idOf(target)];
      if (!ours || !theirs) return undefined;
      if (ours === theirs) return 'ally';
      const [a, b] = [guild(ours)!, guild(theirs)!];
      if (a.allies.includes(theirs)) return 'ally';
      if (a.enemies.includes(theirs)) return 'enemy';
      if (a.type !== 'standard' && b.type !== 'standard' && a.type !== b.type) return 'enemy';
      return undefined;
    }

    const warring = (who: Being): boolean => {
      const g = guild(idOf(who));
      return g !== undefined && (g.enemies.length > 0 || g.type !== 'standard');
    };

    nameAs((who) => {
      const id = idOf(who);
      const g = guild(id);
      if (!g || (who.saved['displayGuildTitle'] === false && g.type === 'standard'))
        return undefined;
      const title = typeof who.saved['guildTitle'] === 'string' ? who.saved['guildTitle'] : '';
      return {
        above: `[${title ? `${title}, ` : ''}${g.abbreviation}]${g.type !== 'standard' ? ` (${TYPE_NAMES[g.type]})` : ''}`,
      };
    });

    provide('guilds', {
      guildOf: (who: Being) => {
        const id = idOf(who);
        const g = guild(id);
        return id && g ? { id, name: g.name, abbreviation: g.abbreviation } : undefined;
      },
      relation,
      warring,
      details: (id: string) => {
        const g = guild(id);
        return g
          ? {
              leader: g.leader,
              members: [...g.members],
              type: g.type,
              atWar: g.enemies.length > 0 || g.declarations.length > 0,
            }
          : undefined;
      },
      dismiss: (serial: number, id: string, cliloc?: number) => leave(serial, id, cliloc),
      found,
      useStone,
      moveStone,
      stoneIn,
      // For staff (the panel and the API): every guild, and what may be done to one.
      memberOf: (serial: number) => {
        const id = ids().find((one) => guild(one)?.members.includes(serial));
        const g = guild(id);
        const who = shard.being(serial);
        return id && g
          ? {
              id,
              name: g.name,
              rank: null,
              title: typeof who?.saved['guildTitle'] === 'string' ? who.saved['guildTitle'] : '',
            }
          : undefined;
      },
      list: () => ({
        system: 'old',
        guilds: ids().map((id) => {
          const g = guild(id)!;
          const stone = shard.thing(g.stone);
          return {
            id,
            system: 'old',
            name: g.name,
            abbreviation: g.abbreviation,
            type: g.type,
            charter: g.charter,
            website: g.website,
            leader: { serial: g.leader, name: nameOf(g.leader) },
            members: g.members.map((serial) => {
              const who = shard.being(serial);
              return {
                serial,
                name: nameOf(serial),
                rank: null,
                title: typeof who?.saved['guildTitle'] === 'string' ? who.saved['guildTitle'] : '',
                online: who?.connected === true,
                lastOn: null,
                votesFor:
                  typeof who?.saved['guildFealty'] === 'number' ? who.saved['guildFealty'] : null,
              };
            }),
            candidates: g.candidates.map((serial) => ({ serial, name: nameOf(serial) })),
            stone:
              stone?.spot && stone.map !== undefined
                ? { serial: stone.serial, map: stone.map, x: stone.spot.x, y: stone.spot.y }
                : null,
            alliance: null,
            wars: g.enemies.map((other) => ({
              opponent: other,
              name: guild(other)?.name ?? other,
            })),
            proposals: [
              ...g.declarations.map((other) => ({
                opponent: other,
                name: guild(other)?.name ?? other,
                proposedByUs: true,
              })),
              ...g.invitations.map((other) => ({
                opponent: other,
                name: guild(other)?.name ?? other,
                proposedByUs: false,
              })),
            ],
          };
        }),
        alliances: [],
      }),
      manage: (order: Record<string, unknown>): { done: string } | { problem: string } => {
        const id = String(order['guild'] ?? '');
        const g = guild(id);
        if (!g) return { problem: `There is no guild "${id}".` };
        if (order['disband'] === true) {
          disband(id);
          return { done: `${g.name} is disbanded, and its stone is gone.` };
        }
        const member = order['member'] === undefined ? undefined : Number(order['member']);
        if (member !== undefined && !g.members.includes(member))
          return { problem: `${nameOf(member)} is not a member of ${g.name}.` };
        if (member !== undefined && order['remove'] === true) {
          leave(member, id);
          return { done: `${nameOf(member)} is out of ${g.name}.` };
        }
        if (member !== undefined && order['rank'] !== undefined) {
          if (Number(order['rank']) !== 4)
            return {
              problem: 'Before Samurai Empire a guild has no ranks: only a guildmaster (4).',
            };
          save(id, { ...g, leader: member, lastFealty: Date.now() });
          tellMembers(guild(id)!, 1018015, nameOf(member)); // Guildmaster changed to:
          return { done: `${nameOf(member)} is guildmaster of ${g.name}.` };
        }
        if (order['endWar'] !== undefined) {
          const other = String(order['endWar']);
          const strip = (list: string[], one: string): string[] => list.filter((x) => x !== one);
          for (const [a, b] of [
            [id, other],
            [other, id],
          ] as const) {
            const found = guild(a);
            if (found)
              save(a, {
                ...found,
                enemies: strip(found.enemies, b),
                declarations: strip(found.declarations, b),
                invitations: strip(found.invitations, b),
              });
          }
          refreshAll(id, other);
          return { done: `${g.name} is at peace with ${guild(other)?.name ?? other}.` };
        }
        const changes: string[] = [];
        const most = {
          name: NAME_MOST,
          abbreviation: ABBREVIATION_MOST,
          charter: CHARTER_MOST,
          website: CHARTER_MOST,
        };
        for (const field of ['name', 'abbreviation', 'charter', 'website'] as const) {
          if (order[field] === undefined) continue;
          const value = String(order[field]).trim();
          if (value.length > most[field])
            return { problem: `The ${field} may be ${most[field]} characters at most.` };
          if ((field === 'name' || field === 'abbreviation') && !value)
            return { problem: `The ${field} cannot be blank.` };
          if (
            (field === 'name' || field === 'abbreviation') &&
            ids().some((other) => other !== id && guild(other)?.[field] === value)
          )
            return { problem: `Another guild has that ${field}.` };
          save(id, { ...guild(id)!, [field]: value });
          if (field === 'name') shard.thing(g.stone)?.rename(value);
          changes.push(field);
        }
        if (changes.length === 0) return { problem: 'Nothing to do: say what to change.' };
        refreshAll(id);
        return { done: `${guild(id)!.name}: ${changes.join(', ')} changed.` };
      },
    } satisfies Guilds & Record<string, unknown>);
  },
  {
    about:
      "Guilds before Samurai Empire: founded with a deed in one's house, run from the guildstone, with titles, fealty and wars, and green and orange names.",
    until: 'se',
  },
);
