import { system, type Being, type CanvasPart, type Thing } from '@uojs/server/scripting';
import {
  escapeMarkup,
  Sheet,
  layOut,
  previews,
  sample,
  tableRows,
  tableTurn,
  windowKind,
  windowSlot,
  type Art,
  type SlotPress,
  type TableView,
} from '../_ui/index.ts';
import type { Addons } from '../housing/addons.ts';
import type { EndlessAccounts } from './endless-accounts.ts';

/**
 * Guilds from Samurai Empire on: the new guild system, which came with that
 * expansion. Before it, game/social/guilds.ts.
 *
 * There is no guildstone and no guild deed. The guild button on the paperdoll
 * (the client's 0xD7 command 0x28) opens the guild's window to a member, and
 * to anyone else a window to found one: a name (forty characters at most) and
 * an abbreviation (four), each unused by any other guild and made only of
 * letters, numbers and a few signs, with none of the words never allowed, for
 * a fee of 25,000 gold from the bank. The founder leads. The same window
 * lets one ignore guild invitations, as a new character does until they
 * choose otherwise. From Endless Journey an Endless Journey account founds
 * none, but joins as any player does (Publish 99; 1158189).
 *
 * The window has three pages. My Guild: the name, the alliance (with its
 * roster), the faction of the leader, the charter and website (the leader's
 * to set, by typing a line), whether one's guild title is shown, and
 * resigning (asked twice). The Roster: every member with their rank, when
 * they were last on (or that they are on now) and their title, filtered by
 * name and sorted by any column, eight to a page; and inviting someone in.
 * Diplomacy: every guild with its abbreviation and how it stands to one's own
 * (peace, ally, alliance leader, war), filtered and sorted the same way, or
 * only those with a relation, or those awaiting an answer.
 *
 * Ranks, each with what it may do:
 *
 * - Ronin, as everyone joins: nothing.
 * - Member: vote for the leader, and remove a ronin.
 * - Emissary: that, and invite, remove, promote and demote those below
 *   them, and set their titles.
 * - Warlord: a member who may make war and peace.
 * - Guild Leader: all of it, and alliances.
 *
 * Each member's page (from the roster) promotes (to a rank below one's own,
 * or by the leader to any, making another the leader after asking again),
 * demotes, sets a title (twenty letters at most, "none" for none), kicks out
 * (asked twice) and votes. The leader is whoever two thirds of the voters
 * vote for, counted once a day and whenever the leader leaves; an active
 * member's vote that names nobody, or someone not on for thirty days, goes
 * to the leader. A leader leaving with nobody left who may vote ends the
 * guild.
 *
 * An invitation is a window to the one invited, who must be a player taking
 * invitations, in no guild and with no guild window open, of the same
 * faction as the guild's leader (and not young, for a guild of a faction).
 *
 * Alliances: a guild's leader proposes one to another guild by its name, and
 * when that guild accepts both are its members, the first leading it. Its
 * leader may ask others in, remove them, or hand the lead to another; any may
 * leave. One of two members, or none, is no alliance. Neither may be at war,
 * nor of different factions, when it is proposed. Members of one alliance are
 * allies: green to each other, as guildmates are.
 *
 * Wars: a guild's warlord or leader (for an alliance, its leader's) declares
 * war on another guild (for an alliance, on its leader), with how many hours
 * it lasts and how many kills win it, none for no limit; the other accepts,
 * changes the terms back, or dismisses it. At war, the two (with their
 * alliances) are orange to each other, may fight anywhere, and each kill of
 * one by the other counts. A war ends when one side has its kills, when its
 * time is up (more kills wins, or it is a draw), when one surrenders, or
 * when one guild is no more; both are told who won.
 *
 * Members talk to their guild ("\" in the client) and their alliance ("|")
 * wherever they are; staff of a higher rank near the speaker hear it too.
 *
 * In a house, its owner, if ranked above ronin, may secure a container to the
 * members of their guild (game/housing/houses.ts).
 *
 * Over a player's name: their guild's abbreviation, and, as they choose, their
 * title and the guild's name ("Captain, The Order of the Silver Serpent"). A
 * click on them shows "[Captain, OSS]" over them, as before.
 *
 * A world moving to Samurai Empire keeps its guilds: the guildmaster leads,
 * everyone else is a Member (as a character from before ranks is), titles stay and votes start afresh. The
 * guildstone stays where it stands as a decoration of the house (0xED6),
 * which the house's owner may chop with an axe for a deed to a guildstone
 * and place again in a house of theirs. Order and Chaos types are kept but
 * make no enemies. Wars, declarations, candidates and the accepted of the
 * guildstone's menus come to an end, because the new system has none of
 * them.
 *
 * Chosen on purpose:
 *
 * - The "Show Guild Title" box on My Guild is there, as in the expansion's
 *   own window, and the title stays as it is set.
 * - Clearing one's vote clears it; and whether one may vote is by one's own
 *   rank, not the one voted for.
 * - When a war ends, the other side is told it won if this side lost, and a
 *   guild's alliance is named if it is a member.
 * - Times are shown in hours in all, not hours of the day.
 * - Guilds at war count as warring for Trammel's rule that outsiders may not
 *   help them, as the older system's wars do.
 * - Vice vs Virtue and the later titles menu are later expansions' and are
 *   left out.
 *
 * Offered as "guilds", as the older system is.
 */

type GuildType = 'standard' | 'order' | 'chaos';

interface War {
  opponent: string;
  /** Kept for when the opponent is gone. */
  opponentName: string;
  kills: number;
  maxKills: number;
  /** How long it lasts once accepted, in hours; 0 for no limit. */
  hours: number;
  /** When it was accepted, in milliseconds since 1970; 0 while it is a proposal. */
  began: number;
  /** Whether this guild proposed it (or last changed its terms). */
  requester: boolean;
}

/** A guild as both systems keep it: the older system's fields, and from Samurai Empire on the new system's. */
interface Guild {
  name: string;
  abbreviation: string;
  charter: string;
  website: string;
  type: GuildType;
  typeChanged?: number;
  leader: number;
  members: number[];
  candidates: number[];
  accepted: number[];
  allies: string[];
  enemies: string[];
  declarations: string[];
  invitations: string[];
  stone: number;
  lastFealty: number;
  /** Each member's rank, 0 (Ronin) to 4 (Guild Leader), by serial. Present once the guild is of the new system. */
  ranks?: Record<string, number>;
  titles?: Record<string, string>;
  /** Whom each member votes for as leader. */
  votes?: Record<string, number>;
  /** When each member was last in the game, in milliseconds since 1970. */
  seen?: Record<string, number>;
  /** The alliance it belongs to, or is asked into. */
  alliance?: string;
  pendingWars?: War[];
  wars?: War[];
}

interface Alliance {
  name: string;
  leader: string | undefined;
  members: string[];
  pending: string[];
}

type Status = 'in progress' | 'win' | 'lose' | 'draw' | 'pending';
/** How a war ended, as the clilocs count from "You have won the war against": win, lose, draw. */
const STATUS_CLILOC: Readonly<Record<'win' | 'lose' | 'draw', number>> = {
  win: 1070739, // You have won the war against ~1_val~!
  lose: 1070740, // You have lost the war with ~1_val~.
  draw: 1070741, // Your war with ~1_val~ has been declared a draw!
};

const REGISTRATION_FEE = 25000;
const NAME_MOST = 40;
const ABBREVIATION_MOST = 4;
const CHARTER_MOST = 50;
const TITLE_MOST = 20;
const MAJORITY = 66;
const DAY = 24 * 3600 * 1000;
const INACTIVE = 30 * DAY;
const PER_PAGE = 8;
/** The kind of window every guild window is, so a new one takes the place of the last. */
const KIND = windowKind(0x6701, import.meta.url, 'the guild windows');
const OLD_STONE = 0x0ed4;
const NEW_STONE = 0x0ed6;

const RONIN = 0;
const MEMBER = 1;
const LEADER = 4;
const RANK_NAMES = [1062963, 1062962, 1062961, 1062960, 1062959]; // Ronin, Member, Emissary, Warlord, Guild Leader
const Can = {
  invite: 0x1,
  items: 0x2,
  removeLowest: 0x4,
  remove: 0x8,
  promote: 0x10,
  war: 0x20,
  alliance: 0x40,
  title: 0x80,
  vote: 0x100,
} as const;
const MEMBER_FLAGS = Can.removeLowest | Can.items | Can.vote;
const RANK_FLAGS = [
  0,
  MEMBER_FLAGS,
  MEMBER_FLAGS | Can.remove | Can.invite | Can.title | Can.promote,
  MEMBER_FLAGS | Can.war,
  MEMBER_FLAGS | Can.invite | Can.remove | Can.promote | Can.war | Can.alliance | Can.title,
];
const TYPE_NAMES: Readonly<Record<GuildType, string>> = {
  standard: 'Standard',
  order: 'Order',
  chaos: 'Chaos',
};

/** What a guild's name may hold: the signs allowed besides letters and numbers, and the words never. */
const SIGNS = ' -.\'",_+=~`!^*\\/;:<>[]{}?|()%$&#@';
const DISALLOWED = [
  'jigaboo',
  'chigaboo',
  'wop',
  'kyke',
  'kike',
  'tit',
  'spic',
  'prick',
  'piss',
  'lezbo',
  'lesbo',
  'felatio',
  'dyke',
  'dildo',
  'chinc',
  'chink',
  'cunnilingus',
  'cum',
  'cocksucker',
  'cock',
  'clitoris',
  'clit',
  'ass',
  'hitler',
  'penis',
  'nigga',
  'nigger',
  'klit',
  'kunt',
  'jiz',
  'jism',
  'jerkoff',
  'jackoff',
  'goddamn',
  'fag',
  'blowjob',
  'bitch',
  'asshole',
  'dick',
  'pussy',
  'snatch',
  'cunt',
  'twat',
  'shit',
  'fuck',
];

/** BaseGuildGump.CheckProfanity: from one to `most` letters, numbers and allowed signs, and no disallowed word. */
export function acceptable(text: string, most = 50): boolean {
  if (text.length < 1 || text.length > most) return false;
  const lower = text.toLowerCase();
  for (const c of lower)
    if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || SIGNS.includes(c))) return false;
  return !DISALLOWED.some((word) => lower.includes(word));
}

/** What would be read as a tag or a colour is made harmless. */
const fixHtml = (text: string): string =>
  text.replaceAll('<', '(').replaceAll('>', ')').replaceAll('#', '-');
/** Words in a colour, as markup: the words themselves made safe for it (what is typed here is made harmless as it is typed, but a guild from before Samurai Empire keeps the name, abbreviation and titles it had). */
const colour = (text: string, rgb: number): string =>
  `<BASEFONT COLOR=#${rgb.toString(16).padStart(6, '0').toUpperCase()}>${escapeMarkup(text)}</BASEFONT>`;
/** Words a player chose (a guild's name, its charter, a title), made safe for a box of markup, for the same reason. */
const plain = escapeMarkup;
const pad = (n: number): string => String(n).padStart(2, '0');

// ---- the parts the windows are made of ---------------------------------------
const cl = (
  x: number,
  y: number,
  width: number,
  height: number,
  cliloc: number,
  color = 0,
  more: { back?: boolean; args?: string } = {},
): CanvasPart => ({ x, y, width, height, cliloc, color, ...more });
const ht = (
  x: number,
  y: number,
  width: number,
  height: number,
  words: string,
  back = false,
  scroll = false,
): CanvasPart => ({
  x,
  y,
  width,
  height,
  words,
  ...(back ? { back } : {}),
  ...(scroll ? { scroll } : {}),
});
/** A button of the guild windows, placed, standing for a value. */
interface Press<T> {
  x: number;
  y: number;
  press: T;
  art: Art;
}
/** What a guild window is drawn of, in order: the canvas's parts, and its buttons. */
type Part<T> = CanvasPart | Press<T>;
const bt = <T>(x: number, y: number, press: T, up = 0x845, down = 0x846): Press<T> => ({
  x,
  y,
  press,
  art: [up, down],
});
const isPress = <T>(part: Part<T>): part is Press<T> => 'press' in part;
const bg = (x: number, y: number, width: number, height: number, art: number): CanvasPart => ({
  x,
  y,
  panel: [width, height],
  art,
});
const tl = (x: number, y: number, width: number, height: number, tiled: number): CanvasPart => ({
  x,
  y,
  width,
  height,
  tiled,
});
/** Words of the client's own (a cliloc), or of the game's (a string). */
type Words = { cliloc: number } | { text: string };
const words = (x: number, y: number, width: number, height: number, w: Words): CanvasPart =>
  'cliloc' in w ? cl(x, y, width, height, w.cliloc) : ht(x, y, width, height, w.text);

/** A guild window, of its size and frame, drawn of its parts in order. */
function guildSheet<T>(
  options: { width: number; height: number; frame: number; at: readonly [number, number] },
  parts: readonly Part<T>[],
): Sheet<T> {
  const sheet = new Sheet<T>({ ...options, kind: KIND });
  for (const part of parts)
    if (isPress(part)) sheet.button(part.x, part.y, part.press, part.art);
    else sheet.add(part);
  return sheet;
}

// ---- the windows, each drawn from plain data (BaseGuildGump and the rest) ---------

type Page = 'my' | 'roster' | 'diplomacy';
/** BaseGuildGump: the three tabs, the open one lit. */
const tabs = (open: Page | undefined): Part<Page>[] => [
  bg(66, 40, 150, 26, 0x2486),
  bt(71, 45, 'my'),
  cl(96, 43, 110, 26, 1063014, open === 'my' ? 0xf : 0), // My Guild
  bg(236, 40, 150, 26, 0x2486),
  bt(241, 45, 'roster'),
  cl(266, 43, 110, 26, 1062974, open === 'roster' ? 0xf : 0), // Guild Roster
  bg(401, 40, 150, 26, 0x2486),
  bt(406, 45, 'diplomacy'),
  cl(431, 43, 110, 26, 1062978, open === 'diplomacy' ? 0xf : 0), // Diplomacy
  { page: 1 },
];
/** A page of the guild window (600 by 440, with its tabs). */
const PAGE = { width: 600, height: 440, frame: 0x24ae, at: [10, 10] } as const;

/**
 * The place on the My Guild page where other systems put boxes of their own,
 * laid over the page (Vice vs Virtue's join, resign and leaderboards): each
 * filler draws from whose page it is, and whether they are being asked to
 * be sure of resigning; `again` shows the page again, asking.
 */
export interface GuildPageView {
  /** Whose page it is. */
  serial: number;
  resigning: boolean;
  again?(resigning: boolean): void;
}
export const GUILD_PAGE = windowSlot<GuildPageView>('guild page');

/** What the My Guild page shows. */
interface MyGuildView {
  name: string;
  /** The alliance it is a member of. */
  alliance?: string;
  /** Its leader's faction's name. */
  faction?: string;
  charter: string;
  website: string;
  /** The leader's: buttons to set the charter and website. */
  leader: boolean;
  showTitle: boolean;
  /** Asked once whether they would resign. */
  resigning: boolean;
  /** The slot's view, for what other systems draw on the page. */
  page: GuildPageView;
}
type MyGuildPress = Page | 'alliance roster' | 'charter' | 'website' | 'resign';
/** The guild window's My Guild page. */
function myGuildWindow(view: MyGuildView): Sheet<MyGuildPress | SlotPress> {
  const sheet = guildSheet<MyGuildPress>(PAGE, [
    ...tabs('my'),
    tl(65, 80, 160, 26, 0xa40),
    tl(67, 82, 156, 22, 0xbbc),
    cl(70, 83, 150, 20, 1062954), // <i>Guild Name</i>
    ht(233, 84, 320, 26, plain(view.name)),
    tl(65, 114, 160, 26, 0xa40),
    tl(67, 116, 156, 22, 0xbbc),
    cl(70, 117, 150, 20, 1063025), // <i>Alliance</i>
    ...(view.alliance !== undefined
      ? [
          ht(233, 118, 320, 26, plain(view.alliance)),
          bt(40, 120, 'alliance roster' as const, 0x4b9, 0x4ba),
        ]
      : []),
    tl(65, 148, 160, 26, 0xa40),
    tl(67, 150, 156, 22, 0xbbc),
    cl(70, 151, 150, 20, 1063084), // <i>Guild Faction</i>
    ...(view.faction ? [ht(233, 152, 320, 26, view.faction)] : []),
    tl(65, 196, 480, 4, 0x238d),
    ht(
      65,
      216,
      480,
      80,
      plain(view.charter) || 'The guild leader has not yet set the guild charter.',
      true,
      true,
    ),
    ...(view.leader ? [bt(40, 251, 'charter' as const, 0x4b9, 0x4ba)] : []),
    ht(65, 306, 480, 30, plain(view.website) || 'Guild website not yet set.', true),
    ...(view.leader ? [bt(40, 313, 'website' as const, 0x4b9, 0x4ba)] : []),
    { x: 65, y: 370, check: 'show title', on: view.showTitle },
    cl(95, 370, 150, 26, 1063085), // Show Guild Title
    bg(445, 370, 100, 26, 0x2486),
    bt(447, 375, 'resign'),
    cl(472, 373, 60, 26, 3006115, view.resigning ? 0x5000 : 0), // Resign
  ]) as Sheet<MyGuildPress | SlotPress>;
  // From High Seas, Vice vs Virtue's buttons: join, or resign and its leaderboards (game/features/vice-vs-virtue/index.ts).
  const others = GUILD_PAGE.draw(view.page);
  if (others) layOut(sheet, { x: 0, y: 0, width: PAGE.width, height: PAGE.height }, others);
  return sheet;
}

/** A column of a guild list: its title (the client's words) and width. */
interface ListColumn {
  name: number;
  width: number;
}
/** What a guild list shows: a filter, titles to sort by, a page of rows each with its button, and what ends it. */
interface ListView<R, E> {
  open: Page;
  filter: string;
  columns: readonly ListColumn[];
  sort: number;
  ascending: boolean;
  /** The rows of the page: each one's cells, whether it stands in a relation (its button lit), and what it is. */
  rows: readonly { cells: readonly Words[]; related: boolean; row: R }[];
  back: boolean;
  forward: boolean;
  /** What comes after the rows, placed from the row below the last. */
  ending: (row: number) => Part<E>[];
}
type ListPress<R> = Page | 'filter' | 'back' | 'forward' | { sort: number } | { row: R };
/** A list of the guild window: a filter, headings to sort by, eight rows to a page, and a button on each row. */
function listWindow<R, E>(view: ListView<R, E>): Sheet<ListPress<R> | E> {
  const parts: Part<ListPress<R> | E>[] = [
    ...tabs(view.open),
    bg(130, 75, 385, 30, 0xbb8),
    { x: 135, y: 80, entry: 'filter', width: 375, value: view.filter },
    bt(520, 75, 'filter' as const, 0x867, 0x868),
  ];
  let width = 0;
  view.columns.forEach((f, i) => {
    parts.push(
      tl(65 + width, 110, f.width + 10, 26, 0xa40),
      tl(67 + width, 112, f.width + 6, 22, 0xbbc),
      cl(70 + width, 113, f.width, 20, f.name),
    );
    const sorted = i === view.sort;
    const art = sorted ? (view.ascending ? 0x983 : 0x985) : 0x2716;
    parts.push(bt(59 + width + f.width, 117, { sort: i }, art, art + (sorted ? 1 : 0)));
    width += f.width + 12;
  });
  parts.push(
    view.back
      ? bt(65, 80, 'back' as const, 0x15e3, 0x15e7)
      : { x: 65, y: 80, turn: 0, art: [0x15e3, 0x15e7] },
    view.forward
      ? bt(95, 80, 'forward' as const, 0x15e1, 0x15e5)
      : { x: 95, y: 80, turn: 0, art: [0x15e1, 0x15e5] },
  );
  view.rows.forEach((one, row) => {
    let w = 0;
    view.columns.forEach((f, j) => {
      parts.push(
        tl(65 + w, 138 + row * 28, f.width + 10, 26, 0xa40),
        tl(67 + w, 140 + row * 28, f.width + 6, 22, 0xbbc),
        words(70 + w, 141 + row * 28, f.width, 20, one.cells[j] ?? { text: '' }),
      );
      w += f.width + 12;
    });
    const art = one.related ? 0x8af : 0x4b9;
    parts.push(bt(40, 143 + row * 28, { row: one.row }, art, one.related ? 0x8af : 0x4ba));
  });
  parts.push(...view.ending(view.rows.length));
  return guildSheet(PAGE, parts);
}

/** The roster's foot: Invite Player. */
const inviteButton = (row: number): Part<'invite'>[] => [
  bg(225, 148 + row * 28, 150, 26, 0x2486),
  bt(230, 153 + row * 28, 'invite'),
  cl(255, 151 + row * 28, 110, 26, 1062992), // Invite Player
];
/** The diplomacy list's foot: what it shows, and Advanced Search (not on an alliance's roster). */
const diplomacyFoot =
  (shows: Words, advanced: boolean) =>
  (row: number): Part<'advanced'>[] => [
    'cliloc' in shows
      ? cl(66, 153 + row * 28, 280, 26, shows.cliloc, 0xf)
      : ht(66, 153 + row * 28, 280, 26, colour(shows.text, 0x99)),
    ...(advanced
      ? [
          bg(350, 148 + row * 28, 200, 26, 0x2486),
          bt(355, 153 + row * 28, 'advanced' as const),
          cl(380, 151 + row * 28, 160, 26, 1063083), // Advanced Search
        ]
      : []),
  ];

/** The roster's columns. */
const ROSTER_COLUMNS: readonly ListColumn[] = [
  { name: 1062955, width: 130 }, // <i>Name</i>
  { name: 1062956, width: 80 }, // <i>Rank</i>
  { name: 1062952, width: 80 }, // <i>Last On</i>
  { name: 1062953, width: 150 }, // <i>Guild Title</i>
];
/** The diplomacy list's columns. */
const DIPLOMACY_COLUMNS: readonly ListColumn[] = [
  { name: 1062954, width: 280 }, // <i>Guild Name</i>
  { name: 1062957, width: 50 }, // <i>Abbr</i>
  { name: 1062958, width: 120 }, // <i>Status</i>
];

/** An invitation to a guild, as the one invited sees it. */
const invitationWindow = (guildName: string) =>
  guildSheet<'accept' | 'decline' | 'ignore'>(
    { width: 350, height: 170, frame: 0x2422, at: [10, 10] },
    [
      cl(25, 20, 300, 45, 1062946, 0, { back: true }), // You have been invited to join a guild!
      ht(25, 75, 300, 25, `<center>${plain(guildName)}</center>`, true),
      bt(265, 130, 'accept', 0xf7, 0xf8),
      bt(195, 130, 'decline', 0xf2, 0xf1),
      bt(20, 130, 'ignore', 0xd2, 0xd3),
      cl(45, 130, 150, 30, 1062943), // <i>Ignore Guild Invites</i>
    ],
  );

/** What a member's page shows. */
interface MemberView {
  name: string;
  rank: number;
  title: string;
  /** Whether the viewer's vote is for them. */
  votedFor: boolean;
  /** Asked once whether to kick them, or to make them the leader. */
  toKick: boolean;
  toLeader: boolean;
}
type MemberPress = 'vote' | 'promote' | 'title' | 'demote' | 'kick';
/** A member's page: their rank, title and the vote, with what one may do about them. */
const memberWindow = (view: MemberView) =>
  guildSheet<MemberPress>({ width: 350, height: 255, frame: 0x242c, at: [10, 40] }, [
    cl(20, 15, 310, 26, 1063018), // Guild Member Information
    tl(20, 40, 310, 2, 0x2711),
    cl(20, 50, 150, 26, 1062955, 0, { back: true }), // <i>Name</i>
    ht(180, 53, 150, 26, plain(view.name)),
    cl(20, 80, 150, 26, 1062956, 0, { back: true }), // <i>Rank</i>
    cl(180, 83, 150, 26, RANK_NAMES[view.rank] ?? RANK_NAMES[0]!),
    cl(20, 110, 150, 26, 1062953, 0, { back: true }), // <i>Guild Title</i>
    ht(180, 113, 150, 26, plain(view.title)),
    tl(20, 142, 310, 2, 0x2711),
    bg(20, 150, 310, 26, 0x2486),
    bt(25, 155, 'vote'),
    cl(50, 153, 270, 26, view.votedFor ? 1063082 : 1062996), // Clear / Cast Vote For This Member
    bg(20, 180, 150, 26, 0x2486),
    bt(25, 185, 'promote'),
    cl(50, 183, 110, 26, 1062993, view.toLeader ? 0x990000 : 0), // Promote
    bg(180, 180, 150, 26, 0x2486),
    bt(185, 185, 'title'),
    cl(210, 183, 110, 26, 1062995), // Set Guild Title
    bg(20, 210, 150, 26, 0x2486),
    bt(25, 215, 'demote'),
    cl(50, 213, 110, 26, 1062994), // Demote
    bg(180, 210, 150, 26, 0x2486),
    bt(185, 215, 'kick'),
    cl(210, 213, 110, 26, 1062997, view.toKick ? 0x5000 : 0), // Kick
  ]);

/** What the diplomacy list shows: all guilds (0), those awaiting action (1), those with a relation (2). */
type Display = 0 | 1 | 2;
/** The Diplomacy page's advanced search. */
const advancedSearchWindow = (display: Display) =>
  guildSheet<Page | 'ok' | 'cancel'>(PAGE, [
    ...tabs('diplomacy'),
    cl(65, 80, 480, 26, 1063124, 0xf, { back: true }), // <i>Advanced Search Options</i>
    cl(65, 110, 480, 26, 1063136 + display, 0xf),
    { x: 75, y: 140, radio: '2', group: 1, art: [0xd2, 0xd3] },
    cl(105, 140, 200, 26, 1063006), // Show Guilds with Relationship
    { x: 75, y: 170, radio: '1', group: 1, art: [0xd2, 0xd3] },
    cl(105, 170, 200, 26, 1063005), // Show Guilds Awaiting Action
    { x: 75, y: 200, radio: '0', group: 1, art: [0xd2, 0xd3] },
    cl(105, 200, 200, 26, 1063007), // Show All Guilds
    bg(450, 370, 100, 26, 0x2486),
    bt(455, 375, 'ok'),
    cl(480, 373, 60, 26, 1006044), // OK
    bg(340, 370, 100, 26, 0x2486),
    bt(345, 375, 'cancel'),
    cl(370, 373, 60, 26, 1006045), // Cancel
  ]);

type OtherPress =
  | 'accept war'
  | 'modify'
  | 'dismiss war'
  | 'surrender'
  | 'remove'
  | 'promote'
  | 'alliance roster'
  | 'leave'
  | 'withdraw'
  | 'deny'
  | 'accept alliance'
  | 'request alliance'
  | 'declare'
  | 'cancel';
/** What another guild's page shows, and how it stands to this one. */
interface OtherGuildView {
  name: string;
  alliance?: string;
  abbreviation: string;
  /** Markup: the kills, the time left and their kills ("3/10", "04:30"). */
  kills: string;
  time: string;
  otherKills: string;
  /** How they stand (the client's words), the choices of it, and the alliance asked of where one is asked. */
  status: number;
  choices: readonly { x: number; y: number; press: OtherPress; cliloc: number }[];
  asked?: string;
}
/** Another guild's page, and how it stands to this one. */
function otherGuildWindow(view: OtherGuildView): Sheet<OtherPress> {
  const parts: Part<OtherPress>[] = [
    cl(20, 15, 480, 26, 1062975), // Guild Relationship
    tl(20, 40, 480, 2, 0x2711),
    cl(20, 50, 120, 26, 1062954, 0, { back: true }), // <i>Guild Name</i>
    ht(150, 53, 360, 26, plain(view.name)),
    cl(20, 80, 120, 26, 1063025, 0, { back: true }), // <i>Alliance</i>
    ...(view.alliance !== undefined ? [ht(150, 83, 360, 26, plain(view.alliance))] : []),
    cl(20, 110, 120, 26, 1063139, 0, { back: true }), // <i>Abbreviation</i>
    ht(150, 113, 120, 26, plain(view.abbreviation)),
    cl(280, 110, 120, 26, 1062966, 0, { back: true }), // <i>Your Kills</i>
    ht(410, 113, 120, 26, view.kills),
    cl(20, 140, 120, 26, 1062968, 0, { back: true }), // <i>Time Remaining</i>
    ht(150, 143, 120, 26, view.time),
    cl(280, 140, 120, 26, 1062967, 0, { back: true }), // <i>Their Kills</i>
    ht(410, 143, 120, 26, view.otherKills),
    tl(20, 172, 480, 2, 0x2711),
  ];
  const choice = (one: OtherGuildView['choices'][number]): Part<OtherPress>[] => [
    bg(one.x, one.y, 225, 26, 0x2486),
    bt(one.x + 5, one.y + 5, one.press),
    cl(one.x + 30, one.y + 3, 185, 26, one.cliloc),
  ];
  for (const one of view.choices) parts.push(...choice(one));
  if (view.asked !== undefined) parts.push(ht(150, 83, 360, 26, colour(view.asked, 0x99)));
  parts.push(
    ...choice({ x: 275, y: 290, press: 'cancel', cliloc: 3000091 }), // Cancel
    cl(20, 180, 480, 30, view.status, 0, { back: true }),
    tl(20, 245, 480, 2, 0x2711),
  );
  return guildSheet({ width: 520, height: 335, frame: 0x242c, at: [10, 40] }, parts);
}

/** The window to declare war: the hours and the kills, as they stand. */
const warWindow = (view: { hours: number; kills: number }) =>
  guildSheet<'cancel' | 'declare'>({ width: 500, height: 340, frame: 0x24ae, at: [10, 10] }, [
    bg(65, 50, 370, 30, 0x2486),
    cl(75, 55, 370, 26, 1062979, 0x3c00), // Declaration of War
    { x: 410, y: 45, picture: 0x232c },
    cl(65, 95, 200, 20, 1063009, 0x14af), // <i>Duration of War</i>
    cl(65, 120, 400, 20, 1063010), // Enter the number of hours the war will last.
    bg(65, 150, 40, 30, 0x2486),
    { x: 70, y: 154, entry: 'hours', width: 50, value: String(view.hours) },
    cl(65, 195, 200, 20, 1063011, 0x14af), // <i>Victory Condition</i>
    cl(65, 220, 400, 20, 1063012), // Enter the winning number of kills.
    bg(65, 250, 40, 30, 0x2486),
    { x: 70, y: 254, entry: 'kills', width: 50, value: String(view.kills) },
    bg(190, 270, 130, 26, 0x2486),
    bt(195, 275, 'cancel'),
    cl(220, 273, 90, 26, 1006045), // Cancel
    bg(330, 270, 130, 26, 0x2486),
    bt(335, 275, 'declare'),
    cl(360, 273, 90, 26, 1062989, 0x5000), // Declare War!
  ]);

/** The window to found a guild: what was typed, and whether they take invitations. */
const createWindow = (view: { name: string; abbreviation: string; accepting: boolean }) =>
  guildSheet<'ok' | 'cancel' | 'invites'>(
    { width: 500, height: 300, frame: 0x2422, at: [10, 10] },
    [
      cl(25, 20, 450, 25, 1062939, 0, { back: true }), // GUILD MENU
      cl(25, 60, 450, 60, 1062940), // As you are not a member of any guild, you can create your own ...
      cl(25, 135, 120, 25, 1062941), // Registration Fee:
      { x: 155, y: 135, text: String(REGISTRATION_FEE), hue: 0x481 },
      cl(25, 165, 120, 25, 1011140), // Enter Guild Name:
      bg(155, 160, 320, 26, 0xbb8),
      { x: 160, y: 163, entry: 'name', width: 315, value: view.name },
      cl(25, 191, 120, 26, 1063035), // Abbreviation:
      bg(155, 186, 320, 26, 0xbb8),
      { x: 160, y: 189, entry: 'abbreviation', width: 315, value: view.abbreviation },
      bt(415, 217, 'ok', 0xf7, 0xf8),
      bt(345, 217, 'cancel', 0xf2, 0xf1),
      view.accepting ? bt(20, 260, 'invites', 0xd2, 0xd3) : bt(20, 260, 'invites', 0xd3, 0xd2),
      cl(45, 260, 200, 30, 1062943), // <i>Ignore Guild Invites</i>
    ],
  );

// ---- previews ----------------------------------------------------------------------------------

const GUILD_NAME = 'The Order of the Silver Serpent';
const TABS = {
  my: 'my guild',
  roster: 'roster',
  diplomacy: 'diplomacy',
} as const satisfies Record<Page, string>;
/** Where a press of the guild window leads among its previews: the tabs, and a row's own page. */
const tabLeads =
  (row?: string, more: Readonly<Record<string, string>> = {}) =>
  (pressed: unknown): string | undefined =>
    typeof pressed === 'string'
      ? ((TABS as Record<string, string>)[pressed] ?? more[pressed])
      : typeof pressed === 'object' && pressed !== null && 'row' in pressed
        ? row
        : undefined;
const sampleMyGuild = (changes: Partial<MyGuildView> = {}): MyGuildView => ({
  name: GUILD_NAME,
  charter: 'We ride at dawn. Bring your own horse.',
  website: 'www.silver-serpent.example',
  leader: false,
  showTitle: true,
  resigning: false,
  page: { serial: 0, resigning: false },
  ...changes,
});
const rosterRows = (count: number) =>
  sample.names(count).map((name, i) => ({
    cells: [
      { text: i === 0 ? colour(name, 0x006600) : name },
      { cliloc: RANK_NAMES[4 - (i % 5)]! },
      i % 3 === 0 ? { cliloc: 1063015 } : { text: '2026-11-0' + String((i % 9) + 1) }, // Online
      { text: i % 2 === 0 ? 'Captain' : '' },
    ],
    related: false,
    row: i,
  }));
const sampleRoster = (count: number, start = 0) =>
  listWindow<number, 'invite'>({
    open: 'roster',
    filter: '',
    columns: ROSTER_COLUMNS,
    sort: 2,
    ascending: true,
    rows: rosterRows(count).slice(start, start + PER_PAGE),
    back: start > 0,
    forward: start + PER_PAGE <= count,
    ending: inviteButton,
  });
const STATUSES = [3000085, 1062964, 1063237, 3000086]; // Peace, Ally, Alliance Leader, War
const sampleDiplomacy = (shows: Words, advanced: boolean, count: number) =>
  listWindow<number, 'advanced'>({
    open: 'diplomacy',
    filter: '',
    columns: DIPLOMACY_COLUMNS,
    sort: 0,
    ascending: true,
    rows: sample.names(count).map((name, i) => ({
      cells: [
        { text: i === 0 ? colour(GUILD_NAME, 0x006600) : `The Guild of ${name}` },
        { text: name.slice(0, 4).toUpperCase() },
        { cliloc: STATUSES[i % STATUSES.length]! },
      ],
      related: i % 4 === 3,
      row: i,
    })),
    back: false,
    forward: count > PER_PAGE,
    ending: diplomacyFoot(shows, advanced),
  });
const sampleOther = (changes: Partial<OtherGuildView>): OtherGuildView => ({
  name: 'The Guild of the Lost Lantern',
  abbreviation: 'LOST',
  kills: '0/0',
  time: '00:00',
  otherKills: '0/0',
  status: 1062973, // You are at peace with this guild.
  choices: [
    { x: 20, y: 260, press: 'request alliance', cliloc: 1062990 }, // Request Alliance
    { x: 20, y: 290, press: 'declare', cliloc: 1062989 }, // Declare War!
  ],
  ...changes,
});
const ABOUT = 'The guilds from Samurai Empire on';
previews(
  'se guild',
  {
    [TABS.my]: { draw: () => myGuildWindow(sampleMyGuild()), leads: tabLeads() },
    'my guild, its leader': {
      draw: () =>
        myGuildWindow(
          sampleMyGuild({
            leader: true,
            alliance: 'The Grand Alliance of the Western Shore',
            faction: 'True Britannians',
          }),
        ),
      leads: tabLeads(undefined, { 'alliance roster': 'alliance roster' }),
    },
    'my guild, nothing set': () =>
      myGuildWindow(sampleMyGuild({ charter: '', website: '', showTitle: false })),
    'my guild, resigning': () => myGuildWindow(sampleMyGuild({ resigning: true })),
    [TABS.roster]: {
      draw: () => sampleRoster(8),
      leads: tabLeads('member', { invite: 'roster' }),
    },
    'roster, a second page': { draw: () => sampleRoster(11, 8), leads: tabLeads('member') },
    'roster, one': { draw: () => sampleRoster(1), leads: tabLeads('member') },
    [TABS.diplomacy]: {
      draw: () => sampleDiplomacy({ cliloc: 1063136 }, true, 8), // Showing All Guilds
      leads: tabLeads('another guild', { advanced: 'advanced search' }),
    },
    'alliance roster': {
      draw: () => sampleDiplomacy({ text: 'The Grand Alliance of the Western Shore' }, false, 3),
      leads: tabLeads('another guild'),
    },
    'advanced search': {
      draw: () => advancedSearchWindow(1),
      leads: tabLeads(undefined, { ok: 'diplomacy', cancel: 'diplomacy' }),
    },
    member: {
      draw: () =>
        memberWindow({
          name: sample.name(6),
          rank: 2,
          title: 'Captain',
          votedFor: false,
          toKick: false,
          toLeader: false,
        }),
      leads: { kick: 'member, to kick', promote: 'member, to lead' },
    },
    'member, to kick': () =>
      memberWindow({
        name: sample.name(6),
        rank: 0,
        title: '',
        votedFor: true,
        toKick: true,
        toLeader: false,
      }),
    'member, to lead': () =>
      memberWindow({
        name: sample.name(6),
        rank: 3,
        title: 'Warlord of the West',
        votedFor: false,
        toKick: false,
        toLeader: true,
      }),
    'another guild': {
      draw: () => otherGuildWindow(sampleOther({})),
      leads: { declare: 'war' },
    },
    'another guild, challenging': () =>
      otherGuildWindow(
        sampleOther({
          kills: colour('0/25', 0x990000),
          time: colour('12:00', 0x990000),
          otherKills: colour('0/25', 0x990000),
          status: 1062969, // This guild has challenged you to war!
          choices: [
            { x: 20, y: 260, press: 'accept war', cliloc: 1062981 }, // Accept Challenge
            { x: 275, y: 260, press: 'modify', cliloc: 1062983 }, // Modify Terms
            { x: 20, y: 290, press: 'dismiss war', cliloc: 1062982 }, // Dismiss Challenge
          ],
        }),
      ),
    'another guild, at war': () =>
      otherGuildWindow(
        sampleOther({
          kills: '7/25',
          time: '05:42',
          otherKills: '3/25',
          status: 1062965, // You are at war with this guild!
          choices: [{ x: 20, y: 290, press: 'surrender', cliloc: 1062980 }], // Surrender
        }),
      ),
    'another guild, allied': () =>
      otherGuildWindow(
        sampleOther({
          alliance: 'The Grand Alliance of the Western Shore',
          status: 1062970, // You are allied with this guild.
          choices: [
            { x: 20, y: 260, press: 'remove', cliloc: 1062984 }, // Remove Guild from Alliance
            { x: 275, y: 260, press: 'promote', cliloc: 1063433 }, // Promote to Alliance Leader
            { x: 148, y: 215, press: 'alliance roster', cliloc: 1063164 }, // Show Alliance Roster
            { x: 20, y: 290, press: 'leave', cliloc: 1062985 }, // Leave Alliance
          ],
        }),
      ),
    'another guild, asked into an alliance': () =>
      otherGuildWindow(
        sampleOther({
          status: 1062972, // This guild has requested an alliance.
          choices: [
            { x: 148, y: 215, press: 'alliance roster', cliloc: 1063164 }, // Show Alliance Roster
            { x: 20, y: 260, press: 'deny', cliloc: 1062988 }, // Deny Request
            { x: 20, y: 290, press: 'accept alliance', cliloc: 1062987 }, // Accept Request
          ],
          asked: 'The Grand Alliance of the Western Shore',
        }),
      ),
    war: () => warWindow({ hours: 12, kills: 25 }),
    invitation: () => invitationWindow(GUILD_NAME),
    'founding one': () => createWindow({ name: 'Guild Name', abbreviation: '', accepting: true }),
    'founding one, ignoring invitations': () =>
      createWindow({ name: GUILD_NAME, abbreviation: 'OSS', accepting: false }),
  },
  {
    description: `${ABOUT}: the guild window (My Guild, the Roster, Diplomacy), a member's page, another guild's, declaring war, an invitation, founding a guild.`,
    file: import.meta.url,
  },
);

/** What the guilds offer under "guilds" from Samurai Empire on, besides what the older system offers. */
export interface NewGuilds {
  guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  /** The same, to be asked of many who see someone at once: undefined if they are of no guild. */
  relationTo(target: Being): ((viewer: Being) => 'ally' | 'enemy' | undefined) | undefined;
  warring(who: Being): boolean;
  /** The paperdoll's guild button. */
  guildButton(who: Being): void;
  /** Guild (13) or alliance (14) speech: true if it was taken. */
  chat(who: Being, type: number, text: string, hue: number): boolean;
  /** The guild a character is in, by serial, and their rank in it, whether or not they are in the game. */
  memberOf(serial: number): { id: string; name: string; rank: number; title: string } | undefined;
}

export default system(
  'guilds',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    on,
    nameAs,
    onDeath,
    onLogin,
    onLogout,
  }) => {
    // ---- what is kept ---------------------------------------------------------

    const guild = (id: string | undefined): Guild | undefined =>
      id ? store.get<Guild>(`guild:${id}`) : undefined;
    const save = (id: string, g: Guild): void => store.set(`guild:${id}`, g);
    const ids = (): string[] =>
      store
        .keys()
        .filter((key) => key.startsWith('guild:'))
        .map((key) => key.slice('guild:'.length));
    const update = (id: string, change: (g: Guild) => void): Guild | undefined => {
      const g = guild(id);
      if (!g) return undefined;
      change(g);
      save(id, g);
      return g;
    };
    const idOf = (who: Being): string | undefined => {
      const id = who.saved['guild'];
      return typeof id === 'string' && guild(id)?.members.includes(who.serial) ? id : undefined;
    };
    const guildIdOf = (serial: number): string | undefined =>
      ids().find((id) => guild(id)?.members.includes(serial));
    const nameOf = (serial: number): string => shard.nameOf(serial) ?? 'someone';

    const allianceKey = (name: string): string => `alliance:${name.toLowerCase()}`;
    const alliance = (key: string | undefined): Alliance | undefined =>
      key ? store.get<Alliance>(key) : undefined;
    const saveAlliance = (key: string, a: Alliance): void => store.set(key, a);
    /** The alliance a guild belongs to or is asked into. */
    const allianceOf = (id: string): { key: string; a: Alliance } | undefined => {
      const key = guild(id)?.alliance;
      const a = alliance(key);
      return key && a && (a.members.includes(id) || a.pending.includes(id))
        ? { key, a }
        : undefined;
    };

    /** A guild's rank for someone: staff are leaders of every guild. */
    function rankOf(g: Guild, who: Being | number): number {
      const being = typeof who === 'number' ? shard.being(who) : who;
      if (being?.isStaff) return LEADER;
      const serial = typeof who === 'number' ? who : who.serial;
      return g.ranks?.[serial] ?? (serial === g.leader ? LEADER : MEMBER);
    }
    const may = (g: Guild, who: Being | number, what: number): boolean =>
      ((RANK_FLAGS[rankOf(g, who)] ?? 0) & what) !== 0;
    const titleOf = (g: Guild, serial: number): string => g.titles?.[serial] ?? '';
    /** BaseGuildGump.IsMember and IsLeader: staff count as both, for every guild. */
    const isMember = (by: Being, g: Guild | undefined): boolean =>
      g !== undefined && by.isPlayer && (by.isStaff || g.members.includes(by.serial));
    const isLeader = (by: Being, id: string): boolean =>
      guild(id) !== undefined && by.isPlayer && (by.isStaff || leaderOf(id) === by.serial);
    const online = (g: Guild): Being[] =>
      g.members.flatMap((serial) => {
        const who = shard.being(serial);
        return who?.connected ? [who] : [];
      });
    const seenOf = (g: Guild, serial: number): number | undefined =>
      shard.being(serial)?.connected ? Date.now() : g.seen?.[serial];

    // ---- telling ----------------------------------------------------------------

    const guildMessage = (id: string, cliloc: number, args?: string): void => {
      const g = guild(id);
      if (!g) return;
      for (const who of online(g))
        who.tellCliloc(cliloc, undefined, args !== undefined ? { args } : undefined);
    };
    const allianceMessage = (key: string, cliloc: number, args?: string): void => {
      for (const id of alliance(key)?.members ?? []) guildMessage(id, cliloc, args);
    };
    /** Its alliance, if it is a member of one, or else the guild itself. */
    const tellSide = (id: string, cliloc: number, args?: string): void => {
      const found = allianceOf(id);
      if (found && found.a.members.includes(id)) allianceMessage(found.key, cliloc, args);
      else guildMessage(id, cliloc, args);
    };
    /** How a guild is named to another: by its alliance (any it is in or asked into) where it has one. */
    const sideName = (id: string, memberOnly = false): string => {
      const found = allianceOf(id);
      if (found && (!memberOnly || found.a.members.includes(id))) return found.a.name;
      return guild(id)?.name ?? '';
    };
    /** Names change colour: each member of these guilds is shown afresh. */
    const refresh = (...which: string[]): void => {
      for (const id of new Set(which))
        for (const serial of guild(id)?.members ?? []) shard.being(serial)?.showAfresh();
    };
    /** Whose names change colour with a war: a guild's side, and every side it is at war with. */
    function refreshRelations(id: string): void {
      const lead = leaderFor(id);
      const sides = [lead, ...(guild(lead)?.wars ?? []).map((w) => w.opponent)];
      const all: string[] = [];
      for (const side of sides) {
        const found = allianceOf(side);
        if (found?.a.members.includes(side)) all.push(...found.a.members);
        else all.push(side);
      }
      refresh(id, ...all);
    }

    // ---- alliances --------------------------------------------------------------

    /** An alliance's leader: one that is gone is replaced, by chance, from its members; with none, it ends. */
    function allianceLeader(key: string): string | undefined {
      const a = alliance(key);
      if (!a) return undefined;
      if (a.leader && guild(a.leader)) return a.leader;
      const leader =
        a.members.length >= 2 ? a.members[Math.floor(Math.random() * a.members.length)] : undefined;
      if (!leader) {
        dissolve(key);
        return undefined;
      }
      saveAlliance(key, { ...a, leader });
      return leader;
    }
    /** For a member of an alliance, its leader; for anyone else, itself. */
    function leaderFor(id: string): string {
      const found = allianceOf(id);
      if (found && found.a.members.includes(id)) return allianceLeader(found.key) ?? id;
      return id;
    }
    const isAlly = (a: string, b: string): boolean => {
      const allied = allianceOf(a);
      return allied !== undefined && allied.a.members.includes(a) && allied.a.members.includes(b);
    };
    const findWar = (id: string, other: string, pending = false): War | undefined =>
      (pending ? guild(id)?.pendingWars : guild(id)?.wars)?.find((w) => w.opponent === other);
    const isWar = (a: string, b: string): boolean =>
      findWar(leaderFor(a), leaderFor(b)) !== undefined;

    /** A guild's alliance changed: out of the one it is in, and asked into another. */
    function setAlliance(id: string, key: string | undefined): void {
      const current = allianceOf(id);
      if (current?.key === key) return;
      if (current) removeFromAlliance(current.key, id);
      update(id, (g) => {
        g.alliance = key;
      });
      const a = alliance(key);
      if (key && a && !a.pending.includes(id) && !a.members.includes(id))
        saveAlliance(key, { ...a, pending: [...a.pending, id] });
    }

    function removeFromAlliance(key: string, id: string): void {
      const a = alliance(key);
      if (!a) return;
      const wasMember = a.members.includes(id);
      const now: Alliance = {
        ...a,
        pending: a.pending.filter((one) => one !== id),
        members: a.members.filter((one) => one !== id),
      };
      saveAlliance(key, now);
      update(id, (g) => {
        g.alliance = undefined;
      });
      if (wasMember) {
        refresh(id);
        guildMessage(id, 1070763, a.name); // Your Guild has been removed from the ~1_ALLIANCENAME~ Alliance.
        allianceMessage(key, 1070764, guild(id)?.name ?? ''); // A Guild has left your Alliance: ~1_GUILDNAME~
      }
      if (now.leader === id)
        saveAlliance(key, {
          ...now,
          leader:
            now.members.length >= 2
              ? now.members[Math.floor(Math.random() * now.members.length)]
              : undefined,
        });
      if (now.members.length < 2) dissolve(key);
      else refresh(...now.members);
      engine.announce('guild.alliance', { alliance: a.name, left: guild(id)?.name ?? id });
    }

    function dissolve(key: string): void {
      const a = alliance(key);
      if (!a) return;
      allianceMessage(key, 1070762); // Your Alliance has dissolved.
      store.delete(key);
      for (const id of [...a.members, ...a.pending])
        update(id, (g) => {
          if (g.alliance === key) g.alliance = undefined;
        });
      refresh(...a.members);
      engine.announce('guild.alliance', { alliance: a.name, dissolved: true });
    }

    function turnToMember(key: string, id: string): void {
      const a = alliance(key);
      if (!a || !a.pending.includes(id) || a.members.includes(id)) return;
      guildMessage(id, 1070760, a.name); // Your Guild has joined the ~1_ALLIANCENAME~ Alliance.
      allianceMessage(key, 1070761, guild(id)?.name ?? ''); // A new Guild has joined your Alliance: ~1_GUILDNAME~
      const now = {
        ...a,
        pending: a.pending.filter((one) => one !== id),
        members: [...a.members, id],
      };
      saveAlliance(key, now);
      refresh(...now.members);
      engine.announce('guild.alliance', { alliance: a.name, joined: guild(id)?.name ?? id });
    }

    // ---- wars -------------------------------------------------------------------

    /** How a guild's war with another stands. */
    function statusOf(id: string, w: War): Status {
      const opponent = guild(w.opponent);
      if (!opponent) return 'win';
      if (!guild(id)) return 'lose';
      if (findWar(w.opponent, id, true) && findWar(id, w.opponent, true)) return 'pending';
      const theirs = findWar(w.opponent, id);
      if (!theirs) return 'win';
      if (w.hours > 0 && w.began + w.hours * 3600_000 < Date.now()) {
        if (w.kills > theirs.kills) return 'win';
        if (w.kills < theirs.kills) return 'lose';
        return 'draw';
      } else if (w.maxKills > 0) {
        if (w.kills >= w.maxKills) return 'win';
        if (theirs.kills >= theirs.maxKills) return 'lose';
      }
      return 'in progress';
    }

    /** Each war over is told to both sides and ended; each proposal no longer answered is dropped. */
    function checkWars(id: string): void {
      const g = guild(id);
      if (!g) return;
      for (const w of [...(g.wars ?? [])]) {
        const status = statusOf(id, w);
        if (status === 'in progress' || status === 'pending') continue;
        const other = guild(w.opponent);
        tellSide(id, STATUS_CLILOC[status], other ? sideName(w.opponent, true) : w.opponentName);
        update(id, (one) => {
          one.wars = (one.wars ?? []).filter((war) => war.opponent !== w.opponent);
        });
        if (other) {
          const theirs = status === 'win' ? 'lose' : status === 'lose' ? 'win' : 'draw';
          tellSide(w.opponent, STATUS_CLILOC[theirs], sideName(id, true));
          update(w.opponent, (one) => {
            one.wars = (one.wars ?? []).filter((war) => war.opponent !== id);
          });
        }
        engine.announce('guild.war', {
          guild: g.name,
          opponent: other?.name ?? w.opponentName,
          ended: status,
        });
        refreshRelations(id);
        if (other) refreshRelations(w.opponent);
      }
      for (const w of [...(guild(id)?.pendingWars ?? [])]) {
        if (statusOf(id, w) === 'pending') continue;
        update(id, (one) => {
          one.pendingWars = (one.pendingWars ?? []).filter((war) => war.opponent !== w.opponent);
        });
        update(w.opponent, (one) => {
          one.pendingWars = (one.pendingWars ?? []).filter((war) => war.opponent !== id);
        });
      }
    }

    /** A member killed by a member of a guild at war with theirs counts to the killers. */
    onDeath((victim, killer) => {
      if (!victim.isPlayer || !killer) return;
      const by = killer.master ?? killer;
      if (!by.isPlayer) return;
      const [ours, theirs] = [idOf(victim), idOf(by)];
      if (!ours || !theirs) return;
      const [victims, killers] = [leaderFor(ours), leaderFor(theirs)];
      const war = findWar(killers, victims);
      if (!war) return;
      update(killers, (g) => {
        const w = g.wars?.find((one) => one.opponent === victims);
        if (w) w.kills++;
      });
      checkWars(killers);
    });

    // ---- members ----------------------------------------------------------------

    /** A new member: out of any other guild, in as a ronin, with no vote cast. */
    function addMember(who: Being, id: string): void {
      const was = idOf(who);
      if (was && was !== id) removeMember(who.serial, was, 0);
      update(id, (g) => {
        if (!g.members.includes(who.serial)) g.members.push(who.serial);
        g.ranks = { ...g.ranks, [who.serial]: RONIN };
        g.seen = { ...g.seen, [who.serial]: Date.now() };
        if (g.votes) delete g.votes[who.serial];
      });
      who.save('guild', id);
      who.save('guildTitle', undefined);
      who.save('guildFealty', undefined);
      refreshRelations(id);
      engine.announce('guild.joined', { ...engine.describe(who), guild: guild(id)?.name ?? '' });
    }

    /** A member out: with a word to them (none for 0); the leader leaving calls a vote; the last ends the guild. */
    function removeMember(serial: number, id: string, cliloc = 1018028): void {
      const g = guild(id);
      if (!g || !g.members.includes(serial)) return;
      update(id, (one) => {
        one.members = one.members.filter((member) => member !== serial);
        for (const kept of [one.ranks, one.titles, one.votes, one.seen])
          if (kept) delete kept[serial];
      });
      const who = shard.being(serial);
      if (who) {
        if (who.saved['guild'] === id) who.save('guild', undefined);
        who.save('guildTitle', undefined);
        who.save('guildFealty', undefined);
        if (cliloc > 0) who.tellCliloc(cliloc); // You have been dismissed from your guild.
        who.showAfresh();
      }
      engine.announce('guild.left', { serial, name: nameOf(serial), guild: g.name });
      if (serial === g.leader) {
        elect(id);
        if (!validLeader(id)) return disband(id);
      }
      if ((guild(id)?.members.length ?? 0) === 0) return disband(id);
      refreshRelations(id);
    }

    // A character deleted leaves its guild: a leader deleted calls a vote, as a leader leaving does.
    on('character.deleted', (data) => {
      const serial = Number(data['serial']);
      for (const id of ids()) if (guild(id)?.members.includes(serial)) removeMember(serial, id, 0);
    });

    function disband(id: string): void {
      const g = guild(id);
      if (!g) return;
      const label = sideName(id, true);
      const members = [...g.members];
      // Its members go first, so what follows is told to nobody of it.
      update(id, (one) => {
        one.members = [];
      });
      for (const serial of members) {
        const who = shard.being(serial);
        if (!who) continue;
        who.tellCliloc(502131); // Guild message: Your guild has been disbanded!
        if (who.saved['guild'] === id) who.save('guild', undefined);
        who.save('guildTitle', undefined);
        who.save('guildFealty', undefined);
        who.showAfresh();
      }
      // Its wars end as wars with a guild that is gone do: the other side has won.
      for (const w of g.wars ?? []) {
        if (!guild(w.opponent)) continue;
        tellSide(w.opponent, STATUS_CLILOC.win, label);
        update(w.opponent, (one) => {
          one.wars = (one.wars ?? []).filter((war) => war.opponent !== id);
        });
        refreshRelations(w.opponent);
      }
      for (const w of g.pendingWars ?? [])
        update(w.opponent, (one) => {
          one.pendingWars = (one.pendingWars ?? []).filter((war) => war.opponent !== id);
        });
      const found = allianceOf(id);
      if (found) removeFromAlliance(found.key, id);
      store.delete(`guild:${id}`);
      engine.announce('guild.disbanded', { guild: g.name });
    }

    const validLeader = (id: string): boolean => {
      const g = guild(id);
      return g !== undefined && g.members.includes(g.leader);
    };
    /** A guild's leader: one who has left is replaced by a vote first. */
    function leaderOf(id: string): number {
      if (!validLeader(id)) elect(id);
      return guild(id)?.leader ?? 0;
    }
    /** A new leader: the old leader, if still a member, is a member again; the new one leads. */
    function setLeader(id: string, serial: number): void {
      update(id, (g) => {
        if (g.members.includes(g.leader) && g.leader !== serial)
          g.ranks = { ...g.ranks, [g.leader]: MEMBER };
        if (!g.members.includes(serial)) g.members.push(serial);
        g.leader = serial;
        g.ranks = { ...g.ranks, [serial]: LEADER };
      });
      const who = shard.being(serial);
      if (who && who.saved['guild'] !== id) who.save('guild', id);
      refresh(id);
    }

    const canBeVotedFor = (g: Guild, serial: number): boolean =>
      g.members.includes(serial) && (seenOf(g, serial) ?? 0) + INACTIVE >= Date.now();

    /** Who leads, under the new system: two thirds of the votes, or the leader stays. */
    function elect(id: string): void {
      const g = guild(id);
      if (!g) return;
      const leaderIn = g.members.includes(g.leader);
      const votes = new Map<number, number>();
      let voting = 0;
      for (const serial of g.members) {
        if (!may(g, serial, Can.vote)) continue;
        let vote = g.votes?.[serial];
        if (vote === undefined || !canBeVotedFor(g, vote)) vote = leaderIn ? g.leader : serial;
        votes.set(vote, (votes.get(vote) ?? 0) + 1);
        voting++;
      }
      let winner: number | undefined;
      let high = 0;
      for (const [serial, count] of votes)
        if (winner === undefined || count > high) [winner, high] = [serial, count];
      if (
        leaderIn &&
        winner !== g.leader &&
        Math.floor((high * 100) / Math.max(voting, 1)) < MAJORITY
      )
        winner = g.leader;
      if (winner === undefined) {
        // Nobody who may vote: the guild has no leader then, and is ended by whoever asked (removeMember).
        update(id, (one) => {
          one.lastFealty = Date.now();
        });
        return;
      }
      if (winner !== g.leader)
        for (const who of online(g))
          who.tellCliloc(1018015, undefined, { affix: { text: nameOf(winner) } }); // Guild Message: Guildmaster changed to:
      setLeader(id, winner);
      update(id, (one) => {
        one.lastFealty = Date.now();
      });
    }

    // ---- founding ---------------------------------------------------------------

    const bank = () => use<{ takeFromBank(owner: Being, amount: number): boolean }>('trade');

    function foundGuild(by: Being, name: string, abbreviation: string): string | undefined {
      const id = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      save(id, {
        name,
        abbreviation,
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
        stone: 0,
        lastFealty: Date.now(),
        ranks: { [by.serial]: LEADER },
        titles: {},
        votes: {},
        seen: { [by.serial]: Date.now() },
        pendingWars: [],
        wars: [],
      });
      by.save('guild', id);
      by.save('guildTitle', undefined);
      by.save('guildFealty', undefined);
      by.showAfresh();
      engine.announce('guild.founded', { ...engine.describe(by), guild: name });
      return id;
    }

    // ---- the windows --------------------------------------------------------------

    /** Who has a guild window open, so an invitation is not shown over one. */
    const showing = new Map<number, number>();
    let shown = 0;
    function present<T>(
      by: Being,
      sheet: Sheet<T>,
      then: (
        pressed: T | undefined,
        text: Readonly<Record<string, string>>,
        checked: readonly string[],
      ) => void,
    ): void {
      const mark = ++shown;
      showing.set(by.serial, mark);
      sheet.showThen(by, (answer) => {
        if (showing.get(by.serial) === mark) showing.delete(by.serial);
        then(answer?.pressed, answer?.text ?? {}, answer?.checked ?? []);
      });
    }

    /** The tabs' buttons, for every window that has them. True if one was pressed. */
    function tabPressed(by: Being, id: string, pressed: unknown): boolean {
      if (!isMember(by, guild(id)))
        return pressed === 'my' || pressed === 'roster' || pressed === 'diplomacy';
      if (pressed === 'my') infoGump(by, id);
      else if (pressed === 'roster') rosterGump(by, id);
      else if (pressed === 'diplomacy') diplomacyGump(by, id);
      else return false;
      return true;
    }

    /** The guild window's My Guild page. */
    function infoGump(by: Being, id: string, resigning = false, vvvResigning = false): void {
      const g = guild(id);
      if (!g) return;
      const allied = allianceOf(id);
      const factions = use<{
        factionOf(who: number): string | undefined;
        status?(): { factions: { key: string; name: string }[] };
      }>('factions');
      const faction = factions?.factionOf(leaderOf(id));
      const factionName = faction
        ? factions?.status?.().factions.find((one) => one.key === faction)?.name
        : undefined;
      const page: GuildPageView = {
        serial: by.serial,
        resigning: vvvResigning,
        again: (sure) => infoGump(by, id, false, sure),
      };
      const view: MyGuildView = {
        name: g.name,
        ...(allied && allied.a.members.includes(id) ? { alliance: allied.a.name } : {}),
        ...(factionName ? { faction: factionName } : {}),
        charter: g.charter,
        website: g.website,
        leader: isLeader(by, id),
        showTitle: by.saved['displayGuildTitle'] !== false,
        resigning,
        page,
      };
      present(by, myGuildWindow(view), (pressed, _text, checked) => {
        if (pressed === undefined) return;
        const tabbed = tabPressed(by, id, pressed);
        const now = guild(id);
        if (!isMember(by, now)) return;
        const show = checked.includes('show title');
        if (show !== (by.saved['displayGuildTitle'] !== false)) {
          by.save('displayGuildTitle', show ? undefined : false);
          by.showAfresh();
        }
        if (tabbed) return;
        if (GUILD_PAGE.answer(pressed, page)) return;
        switch (pressed) {
          case 'charter':
          case 'website': {
            if (!isLeader(by, id)) return;
            const charter = pressed === 'charter';
            by.tellCliloc(charter ? 1013071 : 1013072); // Enter the new guild charter / website (50 characters max):
            // Escape clears it, as nothing is handed back.
            return by.promptThen((typed) => {
              if (!isLeader(by, id)) return;
              const text = fixHtml((typed ?? '').trim());
              if (text.length > CHARTER_MOST)
                return by.tellCliloc(charter ? 1070774 : 1070777, undefined, { args: '50' });
              update(id, (one) => {
                if (charter) one.charter = text;
                else one.website = text;
              });
              by.tellCliloc(charter ? 1070775 : 1070778); // You submit a new guild charter / website.
            });
          }
          case 'alliance roster': {
            const a = allianceOf(id);
            if (a && a.a.members.includes(id)) allianceRoster(by, id, a.key);
            return;
          }
          case 'resign':
            if (!resigning) {
              by.tellCliloc(1063332); // Are you sure you wish to resign from your guild?
              return infoGump(by, id, true);
            }
            return removeMember(by.serial, id, 1063411); // You resign from your guild.
        }
      });
    }

    // ---- the lists: the roster, diplomacy, an alliance's roster ------------------

    /** How a list is shown: the column sorted by and which way, what it is filtered by, and its page. */
    type View = TableView;
    interface Field<T> {
      compare(a: T, b: T): number;
    }
    const byText = (a: string, b: string): number =>
      a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0;

    /** A list of the guild window: its rows filtered, sorted and paged, shown and answered. */
    function listGump<T, E>(
      by: Being,
      id: string,
      options: {
        open: Page;
        all: readonly T[];
        columns: readonly ListColumn[];
        fields: readonly Field<T>[];
        view: View;
        values(o: T): Words[];
        hidden(o: T, filter: string): boolean;
        related?(o: T): boolean;
        ending(row: number): Part<E>[];
        again(view: View): void;
        info(o: T): void;
        other(pressed: E, view: View): void;
      },
    ): void {
      const { fields, view } = options;
      // Sorted, then reversed where descending, and shown eight at a time from the first row asked for.
      const list = tableRows(
        options.all.filter((o) => !options.hidden(o, view.filter)),
        { sort: view.sort, ascending: view.ascending, filter: '' },
        { compare: fields.map((f) => f.compare) },
      );
      const start = Math.max(Math.min(view.page * PER_PAGE, list.length - 1), 0);
      const sheet = listWindow<T, E>({
        open: options.open,
        filter: view.filter,
        columns: options.columns,
        sort: view.sort,
        ascending: view.ascending,
        rows: list.slice(start, start + PER_PAGE).map((row) => ({
          cells: options.values(row),
          related: options.related?.(row) === true,
          row,
        })),
        back: start > 0,
        forward: start + PER_PAGE <= list.length,
        ending: options.ending,
      });
      present(by, sheet, (pressed, text) => {
        if (pressed === undefined || tabPressed(by, id, pressed)) return;
        if (!isMember(by, guild(id))) return;
        // The filter is taken trimmed, and another column sorted the way the list was, as the game's.
        if (pressed === 'filter')
          return options.again(tableTurn(view, { filter: true }, text['filter'] ?? ''));
        if (pressed === 'back')
          return options.again(tableTurn(view, { page: Math.floor(start / PER_PAGE) - 1 }));
        if (pressed === 'forward')
          return options.again(tableTurn(view, { page: Math.floor(start / PER_PAGE) + 1 }));
        if (typeof pressed === 'object' && pressed !== null && 'sort' in pressed) {
          if (!(pressed.sort in fields)) return;
          return options.again(tableTurn(view, pressed, view.filter, { keepDirection: true }));
        }
        if (typeof pressed === 'object' && pressed !== null && 'row' in pressed)
          return options.info(pressed.row);
        options.other(pressed as E, view);
      });
    }

    /** The Roster page. */
    function rosterGump(
      by: Being,
      id: string,
      view: View = { sort: 2, ascending: true, filter: '', page: 0 },
    ): void {
      const g = guild(id);
      if (!g) return;
      const lead = leaderOf(id);
      const vote = g.votes?.[by.serial];
      const on = (serial: number): boolean => shard.being(serial)?.connected === true;
      const fields: Field<number>[] = [
        { compare: (a, b) => byText(nameOf(a), nameOf(b)) }, // <i>Name</i>
        { compare: (a, b) => rankOf(g, a) - rankOf(g, b) }, // <i>Rank</i>
        {
          // <i>Last On</i>
          compare: (a, b) =>
            !on(a) && !on(b)
              ? (g.seen?.[a] ?? 0) - (g.seen?.[b] ?? 0)
              : !on(a)
                ? 1
                : !on(b)
                  ? -1
                  : 0,
        },
        { compare: (a, b) => byText(titleOf(g, a), titleOf(g, b)) }, // <i>Guild Title</i>
      ];
      listGump(by, id, {
        open: 'roster',
        all: g.members,
        columns: ROSTER_COLUMNS,
        fields,
        view,
        values: (serial) => {
          let name = `${nameOf(serial)} ${vote === serial && serial !== lead ? ' *' : ''}`;
          if (serial === by.serial) name = colour(name, 0x006600);
          else if (on(serial)) name = colour(name, 0x000066);
          const seen = g.seen?.[serial];
          return [
            { text: name },
            { cliloc: RANK_NAMES[rankOf(g, serial)] ?? RANK_NAMES[0]! },
            on(serial)
              ? { cliloc: 1063015 } // Online
              : { text: seen ? new Date(seen).toISOString().slice(0, 10) : '' },
            { text: plain(titleOf(g, serial)) },
          ];
        },
        hidden: (serial, filter) => !nameOf(serial).toLowerCase().includes(filter.toLowerCase()),
        ending: inviteButton,
        again: (next) => rosterGump(by, id, next),
        info: (serial) => memberGump(by, id, serial),
        other: (pressed) => {
          if (pressed !== 'invite') return;
          const now = guild(id);
          if (!now || !may(now, by, Can.invite)) return by.tellCliloc(503301); // You don't have permission to do that.
          by.tellCliloc(1063048); // Whom do you wish to invite into your guild?
          by.pickThen((picked) => invite(by, id, picked?.being), undefined, { ground: false });
        },
      });
    }

    function invite(by: Being, id: string, target: Being | undefined): void {
      const g = guild(id);
      const factions = use<{
        factionOf(who: Being | number): string | undefined;
        leaving?(serial: number): boolean;
      }>('factions');
      if (!g || !isMember(by, g) || !may(g, by, Can.invite)) return by.tellCliloc(503301);
      if (!target || !target.isPlayer) return by.tellCliloc(1063334); // That isn't a valid player.
      const args = { args: target.name };
      const guildFaction = factions?.factionOf(leaderOf(id));
      const targetFaction = factions?.factionOf(target);
      if (target.saved['acceptGuildInvites'] !== true)
        return by.tellCliloc(1063049, undefined, args); // ~1_val~ is not accepting guild invitations.
      if (g.members.includes(target.serial)) return by.tellCliloc(1063050, undefined, args); // ~1_val~ is already a member of your guild!
      if (idOf(target)) return by.tellCliloc(1063051, undefined, args); // ~1_val~ is already a member of a guild.
      if (showing.has(target.serial)) return by.tellCliloc(1063052, undefined, args); // ~1_val~ is currently considering another guild invitation.
      if (
        guildFaction !== undefined &&
        use<{ isYoung(who: Being): boolean }>('young')?.isYoung(target) === true
      )
        return by.tellCliloc(1070766); // You cannot invite a young player to your faction-aligned guild.
      if (guildFaction !== targetFaction)
        return by.tellCliloc(
          guildFaction === undefined ? 1013027 : targetFaction === undefined ? 1013026 : 1013028,
        ); // That player cannot join a non-faction guild. / must be in a faction / has a different faction affiliation.
      if (targetFaction !== undefined && factions?.leaving?.(target.serial) === true)
        return by.tell('That person is quitting their faction and so you may not recruit them.');
      by.tellCliloc(1063053, undefined, args); // You invite ~1_val~ to join your guild.
      invitation(target, id, by);
    }

    /** An invitation, as the one invited sees it. */
    function invitation(target: Being, id: string, inviter: Being): void {
      const g = guild(id);
      if (!g) return;
      present(target, invitationWindow(g.name), (pressed) => {
        const now = guild(id);
        if (!now || idOf(target)) return;
        const both = { args: `${target.name}\t${now.name}` };
        if (pressed === 'accept') {
          addMember(target, id);
          target.tellCliloc(1063056, undefined, { args: now.name }); // You have joined ~1_val~.
          inviter.tellCliloc(1063249, undefined, both); // ~1_val~ has accepted your invitation to join ~2_val~.
        } else if (pressed === 'ignore') {
          target.save('acceptGuildInvites', undefined);
          target.tellCliloc(1070698); // You are now ignoring guild invitations.
        } else inviter.tellCliloc(1063250, undefined, both); // ~1_val~ has declined your invitation to join ~2_val~.
      });
    }

    /** A member's page: their rank, title and the vote, with what one may do about them. */
    function memberGump(
      by: Being,
      id: string,
      member: number,
      toKick = false,
      toLeader = false,
    ): void {
      const g = guild(id);
      if (!g) return;
      const votedFor = g.votes?.[by.serial] === member && leaderOf(id) !== member;
      present(
        by,
        memberWindow({
          name: nameOf(member),
          rank: rankOf(g, member),
          title: titleOf(g, member),
          votedFor,
          toKick,
          toLeader,
        }),
        (pressed) => {
          const now = guild(id);
          if (pressed === undefined || !now || !isMember(by, now)) return;
          const them = shard.being(member);
          if (!now.members.includes(member) && !them?.isStaff) return;
          const mine = rankOf(now, by);
          const theirs = rankOf(now, member);
          const told = { args: nameOf(member) };
          switch (pressed) {
            case 'promote': {
              if (!(
                may(now, by, Can.promote) &&
                (mine - 1 > theirs || (mine === LEADER && mine > theirs))
              ))
                return by.tellCliloc(1063143); // You don't have permission to promote this member.
              const next = theirs + 1;
              if (next === LEADER) {
                if (!toLeader) {
                  by.tellCliloc(1063144); // Are you sure you wish to make this member the new guild leader?
                  return memberGump(by, id, member, false, true);
                }
                by.tellCliloc(1063156, undefined, told); // The guild information for ~1_val~ has been updated.
                by.tellCliloc(1063156, undefined, { args: by.name });
                setLeader(id, member);
                return;
              }
              update(id, (one) => {
                one.ranks = { ...one.ranks, [member]: next };
              });
              return by.tellCliloc(1063156, undefined, told);
            }
            case 'demote':
              if (!(may(now, by, Can.promote) && mine > theirs)) return by.tellCliloc(1063146); // You don't have permission to demote this member.
              if (theirs === RONIN) return by.tellCliloc(1063333); // You can't demote a ronin.
              update(id, (one) => {
                one.ranks = { ...one.ranks, [member]: theirs - 1 };
              });
              return by.tellCliloc(1063156, undefined, told);
            case 'title': {
              if (!(may(now, by, Can.title) && (mine > theirs || member === by.serial)))
                return by.tellCliloc(titleOf(now, member) ? 1063148 : 1070746); // You don't have (the) permission to set/change that member's guild title.
              by.tellCliloc(1011128); // Enter the new title for this guild member or 'none' to remove a title:
              return by.promptThen((typed) => {
                if (typed === undefined) return;
                setTitle(by, id, member, typed);
              });
            }
            case 'vote': {
              if (now.votes?.[by.serial] === member && leaderOf(id) !== member) {
                update(id, (one) => {
                  if (one.votes) delete one.votes[by.serial];
                });
                return by.tellCliloc(1063158); // You have cleared your vote for guild leader.
              }
              if (!may(now, by, Can.vote)) return by.tellCliloc(1063149); // You don't have permission to vote.
              if (member === leaderOf(id)) return by.tellCliloc(1063424); // You can't vote for the current guild leader.
              if (!canBeVotedFor(now, member)) return by.tellCliloc(1063425); // You can't vote for an inactive guild member.
              update(id, (one) => {
                one.votes = { ...one.votes, [by.serial]: member };
              });
              return by.tellCliloc(1063159, undefined, told); // You cast your vote for ~1_val~ for guild leader.
            }
            case 'kick': {
              if (!(
                (may(now, by, Can.remove) && mine > theirs) ||
                (may(now, by, Can.removeLowest) && theirs === RONIN)
              ))
                return by.tellCliloc(1063151); // You don't have permission to remove this member.
              if (!toKick) {
                by.tellCliloc(1063152); // Are you sure you wish to kick this member from the guild?
                return memberGump(by, id, member, true, false);
              }
              removeMember(member, id);
              return by.tellCliloc(1063157); // The member has been removed from your guild.
            }
          }
        },
      );
    }

    function setTitle(by: Being, id: string, member: number, typed: string): void {
      const g = guild(id);
      if (
        !g ||
        !isMember(by, g) ||
        !g.members.includes(member) ||
        !(may(g, by, Can.title) && (rankOf(g, by) > rankOf(g, member) || member === by.serial))
      )
        return by.tellCliloc(g && titleOf(g, member) ? 1063148 : 1070746);
      const title = fixHtml(typed.trim());
      if (title.length > TITLE_MOST) return by.tellCliloc(501178); // That title is too long.
      if (!acceptable(title)) return by.tellCliloc(501179); // That title is disallowed.
      const none = title.toLowerCase() === 'none';
      update(id, (one) => {
        one.titles = { ...one.titles };
        if (none) delete one.titles[member];
        else one.titles[member] = title;
      });
      by.tellCliloc(1063156, undefined, { args: nameOf(member) }); // The guild information for ~1_val~ has been updated.
      const them = shard.being(member);
      if (them) {
        if (!none) them.tellCliloc(1018026, undefined, { affix: { text: title } }); // Your guild title has changed :
        them.showAfresh();
      }
    }

    /** The Diplomacy page: every guild (or an alliance's), and how each stands to this one. */
    function diplomacyGump(
      by: Being,
      id: string,
      view: View = { sort: 0, ascending: true, filter: '', page: 0 },
      display: Display = 0,
      roster?: string,
    ): void {
      const g = guild(id);
      if (!g) return;
      const own = allianceOf(id);
      const rosterOf = roster ? alliance(roster) : undefined;
      if (roster && !rosterOf) return;
      const related = (other: string): boolean => {
        if (other === id) return false;
        if (findWar(id, other, true)) return true;
        if (!own) return false;
        const lead = allianceLeader(own.key);
        if (lead !== undefined)
          return (
            (id === lead && own.a.pending.includes(other)) ||
            (other === lead && own.a.pending.includes(id))
          );
        return own.a.pending.includes(other);
      };
      const state = (other: string): number => (isAlly(id, other) ? 1 : isWar(id, other) ? 2 : 0);
      const fields: Field<string>[] = [
        { compare: (a, b) => byText(guild(a)?.name ?? '', guild(b)?.name ?? '') }, // <i>Guild Name</i>
        { compare: (a, b) => byText(guild(a)?.abbreviation ?? '', guild(b)?.abbreviation ?? '') }, // <i>Abbr</i>
        { compare: (a, b) => state(a) - state(b) }, // <i>Status</i>
      ];
      const lower: Words = rosterOf ? { text: rosterOf.name } : { cliloc: 1063136 + display }; // Showing All Guilds / Awaiting Action / With Relationship
      listGump(by, id, {
        open: 'diplomacy',
        all: rosterOf ? rosterOf.members : ids(),
        columns: DIPLOMACY_COLUMNS,
        fields,
        view,
        values: (other) => {
          const o = guild(other)!;
          const status = isAlly(id, other)
            ? own && allianceLeader(own.key) === other
              ? 1063237 // Alliance Leader
              : 1062964 // Ally
            : isWar(id, other)
              ? 3000086 // War
              : 3000085; // Peace
          return [
            { text: other === id ? colour(o.name, 0x006600) : plain(o.name) },
            { text: plain(o.abbreviation) },
            { cliloc: status },
          ];
        },
        hidden: (other, filter) => {
          const o = guild(other);
          if (!o) return true;
          if (!rosterOf && display === 2) return !(findWar(id, other) || isAlly(id, other));
          if (!rosterOf && display === 1) return !related(other);
          const f = filter.toLowerCase();
          return !(o.name.toLowerCase().includes(f) || o.abbreviation.toLowerCase().includes(f));
        },
        related,
        ending: diplomacyFoot(lower, !rosterOf),
        again: (next) => diplomacyGump(by, id, next, display, roster),
        info: (other) => (other === id ? infoGump(by, id) : otherGuildGump(by, id, other)),
        other: (pressed, now) => {
          if (pressed === 'advanced' && !rosterOf)
            advancedSearch(by, id, display, (chosen) => diplomacyGump(by, id, now, chosen));
        },
      });
    }
    const allianceRoster = (by: Being, id: string, key: string): void =>
      diplomacyGump(by, id, { sort: 0, ascending: true, filter: '', page: 0 }, 0, key);

    /** The Diplomacy page's advanced search. */
    function advancedSearch(
      by: Being,
      id: string,
      display: Display,
      then: (d: Display) => void,
    ): void {
      present(by, advancedSearchWindow(display), (pressed, _text, checked) => {
        if (pressed === undefined || tabPressed(by, id, pressed)) return;
        if (!isMember(by, guild(id)) || pressed !== 'ok') return;
        const chosen = (['0', '1', '2'] as const).find((one) => checked.includes(one));
        if (chosen !== undefined) then(Number(chosen) as Display);
      });
    }

    // ---- another guild: war and alliance --------------------------------------------

    /** "HH:mm", in hours in all. */
    const clock = (ms: number): string => {
      const minutes = Math.max(0, Math.floor(ms / 60_000));
      return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
    };

    /** Another guild's page, and how it stands to this one. */
    function otherGuildGump(by: Being, id: string, other: string): void {
      checkWars(id);
      const g = guild(id);
      const o = guild(other);
      if (!g || !o) return;
      const lead = leaderFor(id);
      const otherLead = leaderFor(other);
      const war = findWar(lead, otherLead, true);
      const active = findWar(lead, otherLead);
      const own = allianceOf(id);
      const theirs = allianceOf(other);
      let kills = '0/0';
      let time = '00:00';
      let otherKills = '0/0';
      if (active) {
        kills = `${active.kills}/${active.maxKills}`;
        const ends = active.began + active.hours * 3600_000;
        time = clock(active.hours > 0 && ends > Date.now() ? ends - Date.now() : 0);
        const back = findWar(otherLead, lead);
        if (back) otherKills = `${back.kills}/${back.maxKills}`;
      } else if (war) {
        kills = colour(`${war.kills}/${war.maxKills}`, 0x990000);
        time = colour(clock(war.hours * 3600_000), 0x990000);
        const back = findWar(otherLead, lead, true);
        if (back) otherKills = colour(`${back.kills}/${back.maxKills}`, 0x990000);
      }
      const choices: { x: number; y: number; press: OtherPress; cliloc: number }[] = [];
      let asked: string | undefined;
      const choice = (x: number, y: number, press: OtherPress, cliloc: number): void =>
        void choices.push({ x, y, press, cliloc });
      let number = 1062973; // You are at peace with this guild.
      if (war) {
        if (war.requester)
          number = 1063027; // You have challenged this guild to war!
        else {
          number = 1062969; // This guild has challenged you to war!
          choice(20, 260, 'accept war', 1062981); // Accept Challenge
          choice(275, 260, 'modify', 1062983); // Modify Terms
        }
        choice(20, 290, 'dismiss war', 1062982); // Dismiss Challenge
      } else if (active) {
        number = 1062965; // You are at war with this guild!
        choice(20, 290, 'surrender', 1062980); // Surrender
      } else if (own && own.key === theirs?.key) {
        const lead2 = allianceLeader(own.key);
        if (own.a.members.includes(id) && own.a.members.includes(other)) {
          number = 1062970; // You are allied with this guild.
          if (lead2 === id) {
            choice(20, 260, 'remove', 1062984); // Remove Guild from Alliance
            choice(275, 260, 'promote', 1063433); // Promote to Alliance Leader
          }
          choice(148, 215, 'alliance roster', 1063164); // Show Alliance Roster
          choice(20, 290, 'leave', 1062985); // Leave Alliance
        } else if (lead2 === id && own.a.pending.includes(other)) {
          number = 1062971; // You have requested an alliance with this guild.
          choice(148, 245, 'alliance roster', 1063164);
          choice(20, 290, 'withdraw', 1062986); // Withdraw Request
          asked = own.a.name;
        } else if (lead2 === other && own.a.pending.includes(id)) {
          number = 1062972; // This guild has requested an alliance.
          choice(148, 215, 'alliance roster', 1063164);
          choice(20, 260, 'deny', 1062988); // Deny Request
          choice(20, 290, 'accept alliance', 1062987); // Accept Request
          asked = own.a.name;
        }
      } else {
        choice(20, 260, 'request alliance', 1062990); // Request Alliance
        choice(20, 290, 'declare', 1062989); // Declare War!
      }
      const view: OtherGuildView = {
        name: o.name,
        ...(theirs && theirs.a.members.includes(other) ? { alliance: theirs.a.name } : {}),
        abbreviation: o.abbreviation,
        kills,
        time,
        otherKills,
        status: number,
        choices,
        ...(asked !== undefined ? { asked } : {}),
      };
      present(by, otherGuildWindow(view), (pressed) => {
        if (pressed === undefined) return;
        otherGuildAnswer(by, id, other, pressed);
      });
    }

    /** The alliance's leader must do it: "~1_val~ is not the leader of the ~2_val~ alliance. You need to negotiate via ~1_val~ instead." */
    function notLeader(by: Being, id: string, alsoVia = true): boolean {
      const found = allianceOf(id);
      if (!found) return false;
      const lead = allianceLeader(found.key);
      if (lead === id) return false;
      by.tellCliloc(1063239, undefined, { args: `${guild(id)?.name ?? ''}\t${found.a.name}` });
      if (alsoVia && lead) by.tellCliloc(1070707, undefined, { args: guild(lead)?.name ?? '' });
      return true;
    }

    function otherGuildAnswer(by: Being, id: string, other: string, pressed: OtherPress): void {
      const g = guild(id);
      const o = guild(other);
      if (!g || !o || !isMember(by, g)) return;
      const lead = leaderFor(id);
      const otherLead = leaderFor(other);
      const war = findWar(lead, otherLead, true);
      const active = findWar(lead, otherLead);
      const back = findWar(otherLead, lead, true);
      const own = allianceOf(id);
      const theirs = allianceOf(otherLead);
      const wars = may(g, by, Can.war);
      const allies = may(g, by, Can.alliance);
      switch (pressed) {
        case 'accept war': {
          if (!war || war.requester || active) return;
          if (!wars) return by.tellCliloc(1063440); // You don't have permission to negotiate wars.
          if (notLeader(by, id)) return;
          const now = Date.now();
          update(id, (one) => {
            one.pendingWars = (one.pendingWars ?? []).filter((w) => w.opponent !== otherLead);
            one.wars = [...(one.wars ?? []), { ...war, began: now }];
          });
          tellSide(id, 1070769, theirs?.a.name ?? guild(otherLead)?.name ?? ''); // Guild Message: Your guild is now at war with ~1_GUILDNAME~
          if (back)
            update(otherLead, (one) => {
              one.pendingWars = (one.pendingWars ?? []).filter((w) => w.opponent !== id);
              one.wars = [...(one.wars ?? []), { ...back, began: now }];
            });
          tellSide(otherLead, 1070769, own?.a.name ?? g.name);
          engine.announce('guild.war', {
            guild: g.name,
            opponent: guild(otherLead)?.name ?? '',
            began: true,
            hours: war.hours,
            kills: war.maxKills,
          });
          refreshRelations(id);
          refreshRelations(otherLead);
          return;
        }
        case 'modify':
          if (!war || war.requester || active) return;
          if (!wars) return by.tellCliloc(1063440);
          if (notLeader(by, id)) return;
          return warDeclaration(by, id, otherLead);
        case 'dismiss war':
          if (!war) return;
          if (!wars) return by.tellCliloc(1063440);
          if (notLeader(by, id)) return;
          update(id, (one) => {
            one.pendingWars = (one.pendingWars ?? []).filter((w) => w.opponent !== otherLead);
          });
          update(otherLead, (one) => {
            one.pendingWars = (one.pendingWars ?? []).filter((w) => w.opponent !== id);
          });
          return by.tellCliloc(1070752); // The proposal has been updated.
        case 'surrender':
          if (!wars) return by.tellCliloc(1063440);
          if (notLeader(by, id)) return;
          if (!active) return;
          tellSide(id, STATUS_CLILOC.lose, theirs?.a.name ?? guild(otherLead)?.name ?? '');
          update(id, (one) => {
            one.wars = (one.wars ?? []).filter((w) => w.opponent !== otherLead);
          });
          tellSide(otherLead, STATUS_CLILOC.win, own?.a.name ?? g.name);
          update(otherLead, (one) => {
            one.wars = (one.wars ?? []).filter((w) => w.opponent !== id);
          });
          engine.announce('guild.war', {
            guild: g.name,
            opponent: guild(otherLead)?.name ?? '',
            ended: 'surrender',
          });
          refreshRelations(id);
          refreshRelations(otherLead);
          return;
        case 'declare': {
          if (war || active) return;
          if (!wars) return by.tellCliloc(1063440);
          if (notLeader(by, id)) return;
          const found = allianceOf(other);
          if (found && allianceLeader(found.key) !== other) {
            by.tellCliloc(1063239, undefined, { args: `${o.name}\t${found.a.name}` });
            const theirLead = allianceLeader(found.key);
            if (theirLead)
              by.tellCliloc(1070707, undefined, { args: guild(theirLead)?.name ?? '' });
            return;
          }
          return warDeclaration(by, id, other);
        }
        case 'request alliance':
          return requestAlliance(by, id, other);
        case 'alliance roster':
          if (own && own.key === allianceOf(other)?.key) allianceRoster(by, id, own.key);
          return;
        case 'leave':
          if (!allies) return by.tellCliloc(1063436); // You don't have permission to negotiate an alliance.
          if (own && own.a.members.includes(id)) {
            setAlliance(id, undefined);
            refreshRelations(other);
            refresh(id);
          }
          return;
        case 'remove':
          if (!allies) return by.tellCliloc(1063436);
          if (own && allianceLeader(own.key) !== id) {
            by.tellCliloc(1063239, undefined, { args: `${g.name}\t${own.a.name}` });
            return;
          }
          if (own && own.a.members.includes(id) && own.a.members.includes(other)) {
            setAlliance(other, undefined);
            refresh(other);
            refreshRelations(id);
          }
          return;
        case 'promote':
          if (!allies) return by.tellCliloc(1063436);
          if (own && allianceLeader(own.key) !== id) {
            by.tellCliloc(1063239, undefined, { args: `${g.name}\t${own.a.name}` });
            return;
          }
          if (own && own.a.members.includes(id) && own.a.members.includes(other)) {
            by.tellCliloc(1063434, undefined, { args: `${o.name}\t${own.a.name}` }); // ~1_val~ is now the leader of ~2_val~.
            saveAlliance(own.key, { ...alliance(own.key)!, leader: other });
            allianceMessage(own.key, 1070765, o.name); // Your Alliance is now led by ~1_GUILDNAME~
          }
          return;
        case 'withdraw':
          if (!allies) return by.tellCliloc(1063436);
          if (own && allianceLeader(own.key) === id && own.a.pending.includes(other)) {
            setAlliance(other, undefined);
            by.tellCliloc(1070752);
          }
          return;
        case 'deny': {
          if (!allies) return by.tellCliloc(1063436);
          const asked = allianceOf(other);
          if (own && asked && allianceLeader(own.key) === other && asked.a.pending.includes(id)) {
            by.tellCliloc(1070752);
            setAlliance(id, undefined);
          }
          return;
        }
        case 'accept alliance': {
          if (!allies) return by.tellCliloc(1063436);
          const asked = allianceOf(other);
          if (asked && allianceLeader(asked.key) === other && asked.a.pending.includes(id)) {
            by.tellCliloc(1070752);
            turnToMember(asked.key, other);
            turnToMember(asked.key, id);
          }
          return;
        }
      }
    }

    /** Why two guilds may not be allied now, if they may not: a word to whoever asked. */
    function allianceProblem(by: Being, id: string, other: string, factionFirst = true): boolean {
      const g = guild(id)!;
      const o = guild(other)!;
      const theirs = allianceOf(other);
      const factions = use<{ factionOf(who: number): string | undefined }>('factions');
      const sameFaction =
        factions?.factionOf(leaderOf(id)) === factions?.factionOf(leaderOf(other));
      const atWar = (one: Guild): boolean =>
        (one.wars ?? []).length + (one.pendingWars ?? []).length > 0;
      const otherFaction = (): boolean => {
        if (sameFaction) return false;
        by.tellCliloc(1070758); // You cannot propose an alliance to a guild with a different faction allegiance.
        return true;
      };
      if (factionFirst && otherFaction()) return true;
      if (theirs) {
        by.tellCliloc(theirs.a.pending.includes(other) ? 1063416 : 1063426, undefined, {
          args: o.name,
        }); // considering another proposal / already belongs to an alliance.
        return true;
      }
      for (const [one, name] of [
        [o, o.name],
        [g, g.name],
      ] as const)
        if (atWar(one)) {
          by.tellCliloc(1063427, undefined, { args: name }); // ~1_val~ is currently involved in a guild war.
          return true;
        }
      // Asking into an alliance that stands, the factions are looked at last.
      return !factionFirst && otherFaction();
    }

    function requestAlliance(by: Being, id: string, other: string): void {
      const g = guild(id)!;
      const own = allianceOf(id);
      const ranked = may(g, by, Can.alliance);
      if (!own) {
        if (!ranked) return by.tellCliloc(1070747); // You don't have permission to create an alliance.
        if (allianceProblem(by, id, other)) return;
        by.tellCliloc(1063439); // Enter a name for the new alliance:
        return by.promptThen((typed) => {
          if (typed === undefined) return;
          createAlliance(by, id, other, typed);
        });
      }
      if (!ranked) return by.tellCliloc(1063436);
      if (allianceLeader(own.key) !== id)
        return by.tellCliloc(1063239, undefined, { args: `${g.name}\t${own.a.name}` });
      const theirs = allianceOf(other);
      if (theirs) {
        const o = guild(other)!;
        return by.tellCliloc(theirs.a.pending.includes(other) ? 1063416 : 1063426, undefined, {
          args: o.name,
        });
      }
      if (own.a.pending.includes(id)) return by.tellCliloc(1063416, undefined, { args: g.name });
      if (allianceProblem(by, id, other, false)) return;
      by.tellCliloc(1070750, undefined, { args: guild(other)!.name }); // An invitation to join your alliance has been sent to ~1_val~.
      guildMessage(other, 1070780, g.name); // ~1_val~ has proposed an alliance.
      setAlliance(other, own.key);
    }

    function createAlliance(by: Being, id: string, other: string, typed: string): void {
      const g = guild(id);
      const o = guild(other);
      if (!g || !o || !isMember(by, g) || allianceOf(id)) return;
      if (!may(g, by, Can.alliance)) return by.tellCliloc(1070747);
      if (allianceProblem(by, id, other)) return;
      const name = fixHtml(typed.trim());
      if (!acceptable(name)) return by.tellCliloc(1070886); // That alliance name is not allowed.
      if (name.length > NAME_MOST)
        return by.tellCliloc(1070887, undefined, { args: String(NAME_MOST) }); // An alliance name cannot exceed ~1_val~ characters in length.
      const key = allianceKey(name);
      if (alliance(key)) return by.tellCliloc(1063428); // That alliance name is not available.
      by.tellCliloc(1070750, undefined, { args: o.name });
      guildMessage(other, 1070780, g.name);
      // A new alliance: both are asked in, the proposer leading; the other's acceptance makes both members.
      saveAlliance(key, { name, leader: id, members: [], pending: [] });
      setAlliance(id, key);
      setAlliance(other, key);
      engine.announce('guild.alliance', { alliance: name, proposed: g.name, to: o.name });
    }

    /** The window to declare war: the hours and the kills. */
    function warDeclaration(by: Being, id: string, other: string): void {
      const war = findWar(id, other, true);
      present(
        by,
        warWindow({ hours: war?.hours ?? 0, kills: war?.maxKills ?? 0 }),
        (pressed, text) => {
          const g = guild(id);
          const o = guild(other);
          if (!g || !o || !isMember(by, g)) return;
          if (pressed !== 'declare') return otherGuildGump(by, id, other);
          if (!may(g, by, Can.war)) return by.tellCliloc(1063440);
          if (notLeader(by, id)) return;
          const theirs = allianceOf(other);
          if (theirs && allianceLeader(theirs.key) !== other) {
            by.tellCliloc(1063239, undefined, { args: `${o.name}\t${theirs.a.name}` });
            const theirLead = allianceLeader(theirs.key);
            if (theirLead)
              by.tellCliloc(1070707, undefined, { args: guild(theirLead)?.name ?? '' });
            return;
          }
          if (findWar(id, other)) return;
          const number = (said: string | undefined): number =>
            Math.max(Math.min(Number.parseInt(said ?? '', 10) || 0, 0xffff), 0);
          const [maxKills, hours] = [number(text['kills']), number(text['hours'])];
          const had = findWar(id, other, true);
          const terms = (requester: boolean, opponent: string, opponentName: string): War => ({
            opponent,
            opponentName,
            kills: 0,
            maxKills,
            hours,
            began: 0,
            requester,
          });
          update(id, (one) => {
            one.pendingWars = [
              ...(one.pendingWars ?? []).filter((w) => w.opponent !== other),
              { ...(had ?? terms(true, other, o.name)), maxKills, hours, requester: true },
            ];
          });
          update(other, (one) => {
            const kept = (one.pendingWars ?? []).find((w) => w.opponent === id);
            one.pendingWars = [
              ...(one.pendingWars ?? []).filter((w) => w.opponent !== id),
              { ...(kept ?? terms(false, id, g.name)), maxKills, hours, requester: false },
            ];
          });
          if (had)
            by.tellCliloc(1070752); // The proposal has been updated.
          else guildMessage(other, 1070781, sideName(id)); // ~1_val~ has proposed a war.
          by.tellCliloc(1070751, undefined, { args: sideName(other) }); // War proposal has been sent to ~1_val~.
          engine.announce('guild.war', {
            guild: g.name,
            opponent: o.name,
            proposed: true,
            hours,
            kills: maxKills,
          });
        },
      );
    }

    /** The window to found a guild. */
    function createGump(by: Being, name = 'Guild Name', abbreviation = ''): void {
      const accepting = by.saved['acceptGuildInvites'] === true;
      present(by, createWindow({ name, abbreviation, accepting }), (pressed, text) => {
        if (!by.isPlayer || idOf(by)) return;
        if (pressed === 'invites') {
          const now = by.saved['acceptGuildInvites'] !== true;
          by.save('acceptGuildInvites', now ? true : undefined);
          return by.tellCliloc(now ? 1070699 : 1070698); // You are now accepting / ignoring guild invitations.
        }
        if (pressed !== 'ok') return;
        const wanted = fixHtml((text['name'] ?? '').trim());
        const abbr = fixHtml((text['abbreviation'] ?? '').trim());
        const taken = (field: 'name' | 'abbreviation', value: string): boolean =>
          ids().some((one) => guild(one)?.[field] === value);
        // An Endless Journey account "Cannot create new guilds but can join existing ones" (Publish 99; endless-accounts.ts).
        if (use<EndlessAccounts>('endless-accounts')?.refuse(by) === true) return;
        if (wanted.length <= 0) return by.tellCliloc(1070884); // Guild name cannot be blank.
        if (abbr.length <= 0) return by.tellCliloc(1070885); // You must provide a guild abbreviation.
        if (wanted.length > NAME_MOST)
          return by.tellCliloc(1063036, undefined, { args: String(NAME_MOST) });
        if (abbr.length > ABBREVIATION_MOST)
          return by.tellCliloc(1063037, undefined, { args: String(ABBREVIATION_MOST) });
        if (taken('abbreviation', abbr) || !acceptable(abbr)) return by.tellCliloc(501153); // That abbreviation is not available.
        if (taken('name', wanted) || !acceptable(wanted)) return by.tellCliloc(1063000); // That guild name is not available.
        const paid =
          bank()?.takeFromBank(by, REGISTRATION_FEE) ?? by.bankBox.takeGold(REGISTRATION_FEE);
        if (!paid) return by.tellCliloc(1063001, undefined, { args: String(REGISTRATION_FEE) }); // You do not possess the ~1_val~ gold piece fee required to create a guild.
        by.tellCliloc(1060398, undefined, { args: String(REGISTRATION_FEE) }); // ~1_AMOUNT~ gold has been withdrawn from your bank box.
        by.tellCliloc(1063238); // Your new guild has been founded.
        foundGuild(by, wanted, abbr);
      });
    }

    // ---- speaking to one's guild and alliance ---------------------------------------------

    const u16 = (n: number): number[] => [(n >> 8) & 0xff, n & 0xff];
    const u32 = (n: number): number[] => [
      (n >>> 24) & 0xff,
      (n >>> 16) & 0xff,
      (n >>> 8) & 0xff,
      n & 0xff,
    ];
    /** Packet 0xAE, a line of speech in Unicode. */
    function speech(from: Being, type: number, hue: number, text: string): Uint8Array {
      const name = [...from.name.slice(0, 29)].map((c) => c.charCodeAt(0) & 0xff);
      const body = [
        ...u32(from.serial),
        ...u16(from.body),
        type,
        ...u16(hue),
        ...u16(3),
        0x45,
        0x4e,
        0x55,
        0,
        ...name,
        ...Array.from({ length: 30 - name.length }, () => 0),
        ...[...text].flatMap((c) => u16(c.charCodeAt(0))),
        0,
        0,
      ];
      const length = 3 + body.length;
      return Uint8Array.from([0xae, ...u16(length), ...body]);
    }

    /** PlayerMobile.DoSpeech under the new system: guild and alliance speech go to them, wherever they are. */
    function chat(by: Being, type: number, text: string, hue: number): boolean {
      if (type !== 13 && type !== 14) return false;
      const id = idOf(by);
      if (!id) {
        by.tellCliloc(1063142); // You are not in a guild!
        return true;
      }
      const colourOf = hue >= 2 && hue <= 0x3e9 ? hue : 0x3b2;
      let hearers: Being[];
      if (type === 14) {
        const found = allianceOf(id);
        if (!found || !found.a.members.includes(id)) {
          by.tellCliloc(1071020); // You are not in an alliance!
          return true;
        }
        hearers = found.a.members.flatMap((one) => {
          const g = guild(one);
          return g ? online(g) : [];
        });
      } else hearers = online(guild(id)!);
      const packet = speech(by, type, colourOf, text);
      for (const who of hearers) who.send(packet);
      // Staff of a higher rank nearby hear it as speech.
      const overheard = speech(by, 0, 0x3b2, `[${type === 14 ? 'Alliance' : 'Guild'}]: ${text}`);
      for (const who of by.nearby(8))
        if (who.isPlayer && who.staffRank >= 1 && who.staffRank > by.staffRank) who.send(overheard);
      return true;
    }

    // ---- a world coming from before Samurai Empire ----------------------------------------

    /** Guilds of the older system, taken over: the leader leads, the rest are members, votes start afresh, wars and the stone's lists end. */
    function convert(id: string): void {
      const g = guild(id);
      if (!g || g.ranks) return;
      const now = Date.now();
      save(id, {
        ...g,
        ranks: Object.fromEntries(
          g.members.map((serial) => [serial, serial === g.leader ? LEADER : MEMBER]),
        ),
        titles: {},
        votes: {},
        seen: Object.fromEntries(g.members.map((serial) => [serial, now])),
        pendingWars: [],
        wars: [],
        candidates: [],
        accepted: [],
        allies: [],
        enemies: [],
        declarations: [],
        invitations: [],
        lastFealty: now,
      });
      // Every member's, in the game or not (what is kept of a character either way: engine.character): all of them are taken over.
      for (const serial of g.members) {
        const who = shard.being(serial) ?? engine.character(serial);
        if (who)
          carryOver(
            {
              serial,
              get saved() {
                return who.saved;
              },
              save: (key, value) => who.save(key, value),
            },
            id,
          );
      }
    }
    /** What a member kept on themselves under the older system: their title moves to the guild, their fealty goes. */
    function carryOver(
      who: {
        serial: number;
        saved: Readonly<Record<string, unknown>>;
        save(key: string, value: unknown): void;
      },
      id: string,
    ): void {
      const title = who.saved['guildTitle'];
      if (typeof title === 'string' && title)
        update(id, (g) => {
          if (!g.titles?.[who.serial]) g.titles = { ...g.titles, [who.serial]: title };
        });
      if (who.saved['guildTitle'] !== undefined) who.save('guildTitle', undefined);
      if (who.saved['guildFealty'] !== undefined) who.save('guildFealty', undefined);
    }
    for (const id of ids()) convert(id);

    /** The older system's guildstones stand on as decorations of their houses, chopped for a deed. */
    function adoptStones(): void {
      const addons = use<Addons>('addons');
      for (const id of ids()) {
        const g = guild(id);
        const stone = shard.thing(g?.stone ?? 0);
        if (!g || !stone?.exists) continue;
        if (stone.graphic === OLD_STONE) engine.setGraphic(stone, NEW_STONE);
        stone.set('guild', undefined);
        stone.set('guildName', g.name);
        stone.set('abbreviation', g.abbreviation);
        const house =
          stone.spot && stone.map !== undefined
            ? engine.houseAt({ map: stone.map, ...stone.spot })
            : undefined;
        if (addons && addons.placedBy(stone) === undefined)
          addons.adopt([stone], 'guildstone deed', house?.serial ?? 0, house?.owner ?? 0, {
            answers: 'guilds',
            deedData: { guildName: g.name, abbreviation: g.abbreviation },
          });
        update(id, (one) => {
          one.stone = 0;
        });
      }
    }
    after(0, adoptStones);

    /** An axe taken to a guildstone: by its house's owner (by anyone, if it stands in no house), for a deed to a guildstone. */
    function chopped(by: Being, piece: Thing): void {
      const spot = piece.spot;
      const house =
        spot && piece.map !== undefined ? engine.houseAt({ map: piece.map, ...spot }) : undefined;
      if (house && house.owner !== by.serial) return;
      const name = String(piece.data['guildName'] ?? piece.givenName ?? '');
      const abbreviation = String(piece.data['abbreviation'] ?? '');
      if (spot) engine.soundAt({ map: by.map, ...spot }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      const addons = use<Addons>('addons');
      if (!addons?.takeOff(piece)) piece.remove();
      const deed = by.give('guildstone deed', 1);
      deed?.set('guildName', name);
      deed?.set('abbreviation', abbreviation);
    }

    /** A deed to a guildstone, used in one's own house: the stone stands where they point, as a decoration. */
    function useStoneDeed(deed: Thing, by: Being): void {
      if (!deed.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const here = engine.houseAt(by);
      if (!here || here.owner !== by.serial) return by.tellCliloc(502092); // You must be in your house to do this.
      by.tellCliloc(1062838); // Where would you like to place this decoration?
      by.pickThen((picked) => {
        const spot = picked?.spot;
        if (!spot || !deed.exists) return;
        if (!deed.holder?.is(by)) return by.tellCliloc(1042001);
        const at = { map: by.map, x: spot.x, y: spot.y, z: spot.z ?? by.z };
        const house = engine.houseAt(at);
        if (!house || house.owner !== by.serial) return by.tellCliloc(1042036); // That location is not in your house.
        const stone = shard.create('guildstone', at);
        if (!stone) return;
        engine.setGraphic(stone, NEW_STONE);
        const name = String(deed.data['guildName'] ?? '');
        const abbreviation = String(deed.data['abbreviation'] ?? '');
        if (name) stone.rename(name);
        stone.set('guildName', name);
        stone.set('abbreviation', abbreviation);
        use<Addons>('addons')?.adopt([stone], 'guildstone deed', house.serial, by, {
          answers: 'guilds',
          deedData: { guildName: name, abbreviation },
        });
        deed.consume(1);
      });
    }

    // ---- the clock, coming and going --------------------------------------------------------

    // The wars looked at once a minute; and the leader counted again once a day.
    every(60, () => {
      for (const id of ids()) checkWars(id);
      for (const id of ids()) if (Date.now() - (guild(id)?.lastFealty ?? 0) > DAY) elect(id);
    });

    onLogin((who) => {
      const id = idOf(who);
      if (!id) return;
      carryOver(who, id);
      update(id, (g) => {
        g.seen = { ...g.seen, [who.serial]: Date.now() };
      });
    });
    onLogout(({ serial }) => {
      // A guild window left open by one who leaves the game is open no longer: they may be invited again.
      showing.delete(serial);
      const id = guildIdOf(serial);
      if (id)
        update(id, (g) => {
          g.seen = { ...g.seen, [serial]: Date.now() };
        });
    });

    // ---- how members stand to others, and how they are named ---------------------------------

    /** How each who looks stands to someone, theirs worked out once; nothing for one of no guild. */
    function relationTo(
      target: Being,
    ): ((viewer: Being) => 'ally' | 'enemy' | undefined) | undefined {
      const b = idOf(target);
      if (!b) return undefined;
      return (viewer) => {
        const a = idOf(viewer);
        if (!a) return undefined;
        if (a === b || isAlly(a, b)) return 'ally';
        return isWar(a, b) ? 'enemy' : undefined;
      };
    }
    const relation = (viewer: Being, target: Being): 'ally' | 'enemy' | undefined =>
      relationTo(target)?.(viewer);
    const warring = (who: Being): boolean => {
      const id = idOf(who);
      const g = guild(id);
      return (
        g !== undefined && (g.type !== 'standard' || (guild(leaderFor(id!))?.wars ?? []).length > 0)
      );
    };

    nameAs((who, viewer) => {
      if (!who.isPlayer) return undefined;
      const id = idOf(who);
      const g = guild(id);
      if (!g) return undefined;
      const shows = who.saved['displayGuildTitle'] !== false;
      const typed = g.type !== 'standard';
      const title = titleOf(g, who.serial).trim();
      // A click on them: "[title, ABC]" over them, as before the expansion.
      if (viewer) {
        if (!shows && !typed) return undefined;
        return {
          above: `[${title ? `${title}, ` : ''}${g.abbreviation}]${typed ? ` (${TYPE_NAMES[g.type]})` : ''}`,
        };
      }
      // Their tooltip: the abbreviation after the name, and the title with the guild's name beneath;
      // from Stygian Abyss as the titles menu has them chosen (titles.ts).
      const chosen = engine.era.atLeast('sa')
        ? use<{ guildOverhead(who: Being): boolean; guildSubtitle(who: Being): boolean }>('titles')
        : undefined;
      const overhead = chosen ? chosen.guildOverhead(who) : true;
      const subtitle = (shows || typed) && (chosen ? chosen.guildSubtitle(who) : true);
      if (!overhead && !subtitle) return undefined;
      return {
        ...(overhead ? { after: `[${g.abbreviation}]` } : {}),
        ...(subtitle ? { above: title ? `${title}, ${g.name}` : g.name } : {}),
      };
    });

    // ---- for staff --------------------------------------------------------------------------

    const view = (id: string) => {
      const g = guild(id)!;
      const allied = allianceOf(id);
      return {
        id,
        system: 'new',
        name: g.name,
        abbreviation: g.abbreviation,
        type: g.type,
        charter: g.charter,
        website: g.website,
        leader: { serial: g.leader, name: nameOf(g.leader) },
        members: g.members.map((serial) => ({
          serial,
          name: nameOf(serial),
          rank: rankOf(g, serial),
          title: titleOf(g, serial),
          online: shard.being(serial)?.connected === true,
          lastOn: g.seen?.[serial] ? new Date(g.seen[serial]).toISOString() : null,
          votesFor: g.votes?.[serial] ?? null,
        })),
        alliance: allied
          ? {
              name: allied.a.name,
              member: allied.a.members.includes(id),
              leads: allianceLeader(allied.key) === id,
            }
          : null,
        wars: (g.wars ?? []).map((w) => ({
          opponent: w.opponent,
          name: guild(w.opponent)?.name ?? w.opponentName,
          kills: w.kills,
          theirKills: findWar(w.opponent, id)?.kills ?? 0,
          maxKills: w.maxKills,
          hours: w.hours,
          began: w.began ? new Date(w.began).toISOString() : null,
          ends: w.hours > 0 ? new Date(w.began + w.hours * 3600_000).toISOString() : null,
        })),
        proposals: (g.pendingWars ?? []).map((w) => ({
          opponent: w.opponent,
          name: guild(w.opponent)?.name ?? w.opponentName,
          proposedByUs: w.requester,
          maxKills: w.maxKills,
          hours: w.hours,
        })),
      };
    };

    /** What staff may do to a guild from the panel and the API. A sentence saying what was done, or a problem. */
    function manage(order: Record<string, unknown>): { done: string } | { problem: string } {
      const id = String(order['guild'] ?? '');
      const g = guild(id);
      if (!g) return { problem: `There is no guild "${id}".` };
      if (order['disband'] === true) {
        disband(id);
        return { done: `${g.name} is disbanded.` };
      }
      const member = order['member'] === undefined ? undefined : Number(order['member']);
      if (member !== undefined && !g.members.includes(member))
        return { problem: `${nameOf(member)} is not a member of ${g.name}.` };
      if (member !== undefined && order['remove'] === true) {
        removeMember(member, id);
        return { done: `${nameOf(member)} is out of ${g.name}.` };
      }
      if (member !== undefined && order['rank'] !== undefined) {
        const rank = Number(order['rank']);
        if (!Number.isInteger(rank) || rank < RONIN || rank > LEADER)
          return { problem: 'A rank is from 0 (Ronin) to 4 (Guild Leader).' };
        if (rank === LEADER) setLeader(id, member);
        else if (member === g.leader) return { problem: 'Make another the leader first.' };
        else
          update(id, (one) => {
            one.ranks = { ...one.ranks, [member]: rank };
          });
        refresh(id);
        return { done: `${nameOf(member)} is now of rank ${rank} in ${g.name}.` };
      }
      if (member !== undefined && order['title'] !== undefined) {
        const title = fixHtml(String(order['title']).trim()).slice(0, TITLE_MOST);
        update(id, (one) => {
          one.titles = { ...one.titles };
          if (title) one.titles[member] = title;
          else delete one.titles[member];
        });
        refresh(id);
        return { done: `${nameOf(member)}'s guild title is ${title ? `"${title}"` : 'gone'}.` };
      }
      if (order['endWar'] !== undefined) {
        const other = String(order['endWar']);
        if (!findWar(id, other) && !findWar(id, other, true))
          return { problem: `${g.name} is not at war with "${other}", nor asked.` };
        for (const [a, b] of [
          [id, other],
          [other, id],
        ] as const)
          update(a, (one) => {
            one.wars = (one.wars ?? []).filter((w) => w.opponent !== b);
            one.pendingWars = (one.pendingWars ?? []).filter((w) => w.opponent !== b);
          });
        refreshRelations(id);
        refreshRelations(other);
        engine.announce('guild.war', {
          guild: g.name,
          opponent: guild(other)?.name ?? other,
          ended: 'staff',
        });
        return {
          done: `The war between ${g.name} and ${guild(other)?.name ?? other} is over, won by neither.`,
        };
      }
      if (order['leaveAlliance'] === true) {
        if (!allianceOf(id)) return { problem: `${g.name} is in no alliance.` };
        setAlliance(id, undefined);
        return { done: `${g.name} is out of its alliance.` };
      }
      const changes: string[] = [];
      for (const field of ['name', 'abbreviation', 'charter', 'website'] as const) {
        if (order[field] === undefined) continue;
        const value = fixHtml(String(order[field]).trim());
        const most = {
          name: NAME_MOST,
          abbreviation: ABBREVIATION_MOST,
          charter: CHARTER_MOST,
          website: CHARTER_MOST,
        }[field];
        if (value.length > most)
          return { problem: `The ${field} may be ${most} characters at most.` };
        if ((field === 'name' || field === 'abbreviation') && !value)
          return { problem: `The ${field} cannot be blank.` };
        if (
          (field === 'name' || field === 'abbreviation') &&
          ids().some((one) => one !== id && guild(one)?.[field] === value)
        )
          return { problem: `Another guild has that ${field}.` };
        update(id, (one) => {
          one[field] = value;
        });
        changes.push(field);
      }
      if (changes.length === 0) return { problem: 'Nothing to do: say what to change.' };
      refresh(id);
      return { done: `${guild(id)!.name}: ${changes.join(', ')} changed.` };
    }

    /** Opens a guild's window to a staff member. */
    function showTo(staff: Being, id: string): boolean {
      if (!staff.isStaff || !guild(id)) return false;
      infoGump(staff, id);
      return true;
    }

    provide('guilds', {
      guildOf: (who: Being) => {
        const id = idOf(who);
        const g = guild(id);
        // With their title in it, for the titles menu (titles.ts).
        return id && g
          ? { id, name: g.name, abbreviation: g.abbreviation, title: titleOf(g, who.serial).trim() }
          : undefined;
      },
      relation,
      relationTo,
      warring,
      details: (id: string) => {
        const g = guild(id);
        return g
          ? {
              leader: leaderOf(id),
              members: [...g.members],
              type: g.type,
              atWar:
                (guild(leaderFor(id))?.wars ?? []).length > 0 || (g.pendingWars ?? []).length > 0,
              alliance: allianceOf(id)?.a.name,
            }
          : undefined;
      },
      dismiss: (serial: number, id: string, cliloc?: number) => removeMember(serial, id, cliloc),
      memberOf: (serial: number) => {
        const id = guildIdOf(serial);
        const g = guild(id);
        return id && g
          ? { id, name: g.name, rank: rankOf(g, serial), title: titleOf(g, serial) }
          : undefined;
      },
      /** Whether two characters, by serial, are of one guild: a house's guild-secured containers (game/housing/houses.ts). */
      sameGuild: (a: number, b: number) => {
        const id = guildIdOf(a);
        return id !== undefined && id === guildIdOf(b);
      },
      /** From Endless Journey, whether two characters are of one guild or of allied guilds: a house's alliance-secured containers (game/housing/houses.ts). */
      sameAlliance: (a: number, b: number) => {
        const [one, other] = [guildIdOf(a), guildIdOf(b)];
        return one !== undefined && other !== undefined && (one === other || isAlly(one, other));
      },
      rankOf: (serial: number) => {
        const g = guild(guildIdOf(serial));
        return g ? rankOf(g, serial) : undefined;
      },
      guildButton: (who: Being) => {
        if (!who.isPlayer) return;
        const id = idOf(who);
        if (id) infoGump(who, id);
        else createGump(who);
      },
      chat,
      chopped,
      useStoneDeed,
      // The older system's deed, stone and teleporter do nothing from Samurai Empire on.
      found: async () => undefined,
      useStone: () => undefined,
      moveStone: () => undefined,
      list: () => ({
        system: 'new',
        guilds: ids().map(view),
        alliances: store
          .keys()
          .filter((key) => key.startsWith('alliance:'))
          .flatMap((key) => {
            const a = alliance(key)!;
            return [
              { name: a.name, leader: a.leader ?? null, members: a.members, pending: a.pending },
            ];
          }),
      }),
      manage,
      showTo,
    } satisfies NewGuilds & Record<string, unknown>);
  },
  {
    about:
      "Guilds from Samurai Empire on, the new guild system: founded from the paperdoll's guild button, with ranks, invitations, a roster, votes for the leader, alliances, wars with kills and time limits, guild and alliance chat, and green and orange names.",
    since: 'se',
  },
);
