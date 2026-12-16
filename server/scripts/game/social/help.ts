import { system, type Being, type Spot } from '@uojs/server/scripting';
import {
  Sheet,
  escapeMarkup,
  column,
  list,
  live,
  menu,
  previews,
  sample,
  text,
  window,
  windowKind,
  type Art,
} from '../_ui/index.ts';
import type { Factions } from '../features/factions/index.ts';
import type { Houses } from '../housing/houses.ts';
import type { Pets } from '../creatures/pets.ts';

/**
 * The client's Help button: the help menu, paging staff, the page queue, and
 * being helped out of somewhere one is stuck.
 *
 * The same in every era:
 *
 * - The Help button (packet 0x9B) opens the help menu, or, for one who has a
 *   page in the queue already, asks whether to leave it as it is or take it
 *   back. One whose paging staff have squelched cannot ask for help.
 * - The menu's choices: a general question; being physically
 *   stuck; another player harassing (verbal harassment or exploiting, or
 *   physical harassment); and "Other" (a bug, a suggestion, the account,
 *   anything else). A young player is offered the way to Haven too. Every
 *   choice but the way to Haven and "stuck" asks for a description, which is
 *   put in the queue as a page of its kind; a page for verbal harassment
 *   takes the pager's speech log (what they heard in the last twenty minutes)
 *   with it.
 * - "Stuck": in a house from Age of Shadows on, one is put outside it; in
 *   jail one is told "You'll need a better jailbreak plan than that!"; a
 *   sigil's carrier may not; otherwise one who has used it fewer than two
 *   times in a day, who has not fought in thirty seconds, is not frozen,
 *   is no criminal and (before Age of Shadows) no murderer is shown the stuck
 *   menu of towns; anyone else's "stuck" becomes a page. Frozen while the
 *   menu is open (three minutes at most), they choose a town and are taken
 *   to one of its five spots between ten seconds and two minutes later,
 *   frozen until then, with their pets that follow or guard them: on
 *   Trammel if they were there, on Felucca if they were there, and from any
 *   other map to Felucca for a murderer, Trammel for anyone else (Felucca
 *   before Trammel opens). In the Lost Lands the towns are Papua and Delucia;
 *   on Ter Mur (from Stygian Abyss, which brings it) the Royal City and the
 *   Holy City, on Ter Mur, but for one in the Valley of Eodon (or the way
 *   into it on Felucca), who is offered Britannia's and taken to Trammel.
 * - Until a page is handled its sender is told where it stands in the queue
 *   a second after paging and every two minutes after; a sender who has left
 *   the game by then loses their page. Staff are told a page is waiting, and
 *   a pager with no staff in the game is told so.
 * - Staff work the queue in the game ("[pages") or on the admin panel's
 *   Help pages page (GET /api/pages and the /api/pages/* actions): go to the
 *   sender, to the handler or to where the page was sent from; handle a page
 *   and then mark it handled or abandon it; delete an unhandled one; read a
 *   verbal harassment page's speech log; and answer the sender, in their own
 *   words or with one of the shard's predefined responses. An answer reaches
 *   the sender as a "Message" window, or waits for them to come back
 *   (seven days at most).
 *
 * UOJS's own, for staff, beyond the game's queue:
 *
 * - A page can be assigned to a staff account (handling it takes it), marked
 *   urgent (urgent pages come first in the queue, and so in the place each
 *   sender is told; harassment pages start urgent while the "Harassment pages
 *   start urgent" setting is on), and given staff notes, which the player
 *   never sees. "[pages" shows each.
 * - Every page that leaves the queue is kept in the page history with its
 *   whole record and how it ended (handled, answered and closed, deleted,
 *   taken back by its sender, or gone with its sender at logout): the newest
 *   5,000 of the last 180 days, by month, through `archive` alone.
 * - "Keep a page when its sender logs out" (off by default, as the game was):
 *   on, a page whose sender leaves stays in the queue marked away, and they
 *   are told its place again as they come back; after a restart likewise.
 * - "[stuck" (staff) shows the stuck menu for someone clicked, which takes
 *   them at once; "[speechlog" (game masters) shows what someone has heard;
 *   "[pagingsquelch" stops someone paging, or lets them again.
 *
 * Left out, as of other clients or other shards: the house design context that blocks paging (the
 * custom house tool), the Siege shard's Felucca rule, the speech log sent by
 * e-mail and staff history reports. A young player is taken to the Haven the
 * era has (New Haven only from Mondain's Legacy, anywhere on whose island
 * they are already there). The queue and the
 * answers waiting are kept with the world, so a reading of the scripts loses
 * nothing; a page whose sender is not in the game after a restart goes at
 * its first status (or stays, away, as the setting says). Each is announced as "help.paged",
 * "help.handled", "help.abandoned", "help.answered", "help.removed", "help.assigned",
 * "help.noted", "help.urgent" and "help.stuck". Offered to the rest of the game as "help".
 */

/** The kinds of page, with what the menu and the queue call each. */
export const PAGE_TYPES = {
  bug: 'Bug',
  stuck: 'Stuck',
  account: 'Account',
  question: 'Question',
  suggestion: 'Suggestion',
  other: 'Other',
  verbal: 'Verbal Harassment',
  physical: 'Physical Harassment',
} as const;
export type PageType = keyof typeof PAGE_TYPES;

/** A line someone heard, for a speech log. */
export interface Heard {
  from: number;
  name: string;
  text: string;
  /** Real time, in milliseconds. */
  at: number;
}

/** A page in the queue, as it is kept. */
export interface Page {
  id: number;
  sender: number;
  senderName: string;
  account: string | undefined;
  type: PageType;
  message: string;
  /** Real time it was sent, in milliseconds. */
  sent: number;
  at: Required<Spot>;
  /** Who is handling it: a character in the game, or someone on the admin panel (by name alone). */
  handler?: { serial?: number; name: string };
  /** What the pager heard in the twenty minutes before a page for verbal harassment. */
  speechLog?: Heard[];
  /** What has been done about it: answers, and how it ended. */
  responses: { by: string; text: string; at: number }[];
  /** The staff account it is assigned to, who assigned it and when (real time). */
  assigned?: { account: string; by: string; at: number };
  /** Staff's own notes on it, oldest first: never shown to the player. */
  notes?: { by: string; text: string; at: number }[];
  /** Marked urgent, by whom and when: urgent pages come first. */
  urgent?: { by: string; at: number };
  /** Since when (real time) its sender has been out of the game, where pages are kept through a logout. */
  away?: number;
  /** When (real time) it was first handled or answered, and by whom. */
  firstHandled?: number;
  firstBy?: string;
}

/** How a page left the queue. */
export type PageOutcome = 'handled' | 'answered' | 'deleted' | 'cancelled' | 'logout';

/** A page that has left the queue, as the page history keeps it. */
export interface PastPage {
  id: number;
  sender: number;
  senderName: string;
  account: string | undefined;
  type: PageType;
  message: string;
  sent: number;
  at: Required<Spot>;
  /** When it left the queue (real time). */
  ended: number;
  outcome: PageOutcome;
  /** Who ended it: a staff member, or the sender (taken back, or gone). */
  endedBy: string;
  /** Who was handling it as it left, if anyone. */
  handler?: string;
  assigned?: string;
  urgent: boolean;
  firstHandled?: number;
  firstBy?: string;
  responses: { by: string; text: string; at: number }[];
  notes: { by: string; text: string; at: number }[];
  /** For verbal harassment, the last of what the pager heard (300 lines at most). */
  speechLog?: Heard[];
}

/** An answer waiting for a sender who was not in the game. */
interface Waiting {
  sender: number;
  from: string;
  text: string;
  expires: number;
}

/** What this system offers under the name "help". */
export interface Help {
  /** The Help button (packet 0x9B). */
  request(by: Being): void;
  /** The queue in its order: urgent pages first, then oldest first. */
  pages(): Page[];
  /** The pages that have left the queue, newest first (the last 180 days, 5,000 at most). */
  history(): PastPage[];
  /** Whether a page stays in the queue while its sender is out of the game (the setting). */
  keepsAway(): boolean;
  /** Assigns a page to a staff account, or with none takes the assignment off. Why not, if not. */
  assign(id: number, account: string | undefined, by: Being | string): string | undefined;
  /** Adds a staff note to a page, never shown to its sender. */
  note(id: number, by: Being | string, text: string): string | undefined;
  /** Marks a page urgent, or not. */
  setUrgent(id: number, on: boolean, by: Being | string): string | undefined;
  /** The predefined responses staff answer with. */
  predefined(): { title: string; message: string }[];
  setPredefined(list: { title: string; message: string }[]): void;
  /** Takes a page on: by a character, or by someone on the panel by name. Why not, if not. */
  handle(id: number, by: Being | string): string | undefined;
  /** Gives a page up again, by whoever was handling it. */
  abandon(id: number, by: Being | string): string | undefined;
  /** Marks a page handled and takes it from the queue: by whoever is handling it. */
  handled(id: number, by: Being | string): string | undefined;
  /** Deletes a page nobody is handling. */
  remove(id: number, by: Being | string): string | undefined;
  /**
   * Answers a page's sender: now if they are in the game, when they come back if not. With
   * `close`, the page then leaves the queue as answered (one another is handling may not be).
   */
  answer(id: number, by: Being | string, text: string, close?: boolean): string | undefined;
  /** Shows someone the stuck menu, as "[stuck" does: by staff it takes them at once. */
  stuckMenu(who: Being, by: Being): void;
  /** Whether someone may page staff at all. */
  maySend(who: Being): boolean;
  /** Stops someone paging staff, or lets them again, by someone's say-so (help.paging). */
  setPagingSquelched(who: Being, on: boolean, by?: string, reason?: string): void;
}

interface Young {
  isYoung(who: Being): boolean;
}

/** The stuck menu's towns: their names (cliloc) and five spots in each. */
const TOWNS: readonly {
  name: string;
  cliloc: number;
  spots: readonly (readonly [number, number, number])[];
}[] = [
  {
    name: 'Britain',
    cliloc: 1011028,
    spots: [
      [1522, 1757, 28],
      [1519, 1619, 10],
      [1457, 1538, 30],
      [1607, 1568, 20],
      [1643, 1680, 18],
    ],
  },
  {
    name: 'Trinsic',
    cliloc: 1011029,
    spots: [
      [2005, 2754, 30],
      [1993, 2827, 0],
      [2044, 2883, 0],
      [1876, 2859, 20],
      [1865, 2687, 0],
    ],
  },
  {
    name: 'Vesper',
    cliloc: 1011030,
    spots: [
      [2973, 891, 0],
      [3003, 776, 0],
      [2910, 727, 0],
      [2865, 804, 0],
      [2832, 927, 0],
    ],
  },
  {
    name: 'Minoc',
    cliloc: 1011031,
    spots: [
      [2498, 392, 0],
      [2433, 541, 0],
      [2445, 501, 15],
      [2501, 469, 15],
      [2444, 420, 15],
    ],
  },
  {
    name: 'Yew',
    cliloc: 1011032,
    spots: [
      [490, 1166, 0],
      [652, 1098, 0],
      [650, 1013, 0],
      [536, 979, 0],
      [464, 970, 0],
    ],
  },
  {
    name: 'Cove',
    cliloc: 1011033,
    spots: [
      [2230, 1159, 0],
      [2218, 1203, 0],
      [2247, 1194, 0],
      [2236, 1224, 0],
      [2273, 1231, 0],
    ],
  },
];
const LOST_LANDS: typeof TOWNS = [
  {
    name: 'Papua',
    cliloc: 1011057,
    spots: [
      [5720, 3109, -1],
      [5677, 3176, -3],
      [5678, 3227, 0],
      [5769, 3206, -2],
      [5777, 3270, -1],
    ],
  },
  {
    name: 'Delucia',
    cliloc: 1011058,
    spots: [
      [5216, 4033, 37],
      [5262, 4049, 37],
      [5284, 4006, 37],
      [5189, 3971, 39],
      [5243, 3960, 37],
    ],
  },
];

/** Ter Mur's, from Stygian Abyss (where its map is): the Royal City and the Holy City. */
const TER_MUR_TOWNS: typeof TOWNS = [
  {
    name: 'Royal City',
    cliloc: 1112571,
    spots: [
      [750, 3440, -20],
      [709, 3444, -20],
      [802, 3431, -10],
      [848, 3450, -19],
      [738, 3486, -19],
    ],
  },
  {
    name: 'Holy City',
    cliloc: 1112572,
    spots: [
      [997, 3869, -42],
      [961, 3921, -42],
      [996, 3962, -42],
    ],
  },
];

const FELUCCA = 0;
const TRAMMEL = 1;
const TER_MUR = 5;
/** How long a speech log keeps a line. */
const LOG_MS = 20 * 60_000;
/** How far speech carries, as the server's speech does. */
const HEARING = 15;
/** How long an answer waits for its sender. */
const ANSWER_WAITS_MS = 7 * 86_400_000;
const STATUS_SECONDS = 120;
const DAY_MS = 86_400_000;
/** The page history keeps the pages of the last 180 days, the newest 5,000 at most. */
const HISTORY_DAYS = 180;
const HISTORY_MOST = 5000;
/** Trimmed to the most a hundred over it, so a full history is not written afresh at every page. */
const HISTORY_SLACK = 100;
/** The most of a speech log the history keeps with a page. */
const HISTORY_LOG_LINES = 300;
/** The most staff notes on a page, and the longest. */
const NOTES_MOST = 50;
const NOTE_LENGTH = 1000;
/** The kinds of window, so the help menu and a page's window stay open beside others. */
const KIND = {
  help: windowKind(0x4801, import.meta.url, 'the help menu'),
  prompt: windowKind(0x4802, import.meta.url, "a page's description"),
  stuck: windowKind(0x4803, import.meta.url, 'the stuck menu'),
  queue: windowKind(0x4804, import.meta.url, 'the page queue'),
  entry: windowKind(0x4805, import.meta.url, 'a page in the queue'),
  sent: windowKind(0x4806, import.meta.url, 'a help message waiting'),
  response: windowKind(0x4807, import.meta.url, 'the help response'),
  notify: windowKind(0x4808, import.meta.url, 'a page waiting'),
  log: windowKind(0x4809, import.meta.url, 'a speech log'),
  already: windowKind(0x6fc0, import.meta.url, 'a help request already open'),
} as const;

// ---- the windows, each drawn from a plain view ------------------------------------------------

/** The help menu's round buttons (5540, 5541). */
const ROUND: Art = [5540, 5541];
/** The help menu's words for each choice, as the game's help menu has them. */
const CHOICE = {
  haven: 'Young Player Haven Transport. Select this option if you want to be transported to Haven.',
  question:
    'General question about Ultima Online. Select this option if you have a general gameplay question, need help learning to use a skill, or if you would like to search the UO Knowledge Base.',
  stuck:
    'My character is physically stuck in the game. This choice only covers cases where your character is physically stuck in a location they cannot move out of. This option will only work two times in 24 hours.',
  harassed:
    'Another player is harassing me. Another player is verbally harassing your character. When you select this option you will be sending a text log to the staff of this shard.',
  other:
    'Other. If you are experiencing a problem in the game that does not fall into one of the other categories, please use this option.',
  bug: 'Report a bug. Use this option to tell the staff of a problem with the game. Your report will be read, though staff may not be able to reply to each one.',
  suggestion:
    'Suggestion for the Game. If you would like to make a suggestion for the game, choose this option.',
  account:
    'Account Management. For questions regarding your account, such as a forgotten password, please choose this option.',
  otherInGame:
    'Other. If you are experiencing a problem in the game that does not fall into one of the other categories, and requires in-game assistance, use this option.',
} as const;

/** What the help menu's buttons stand for: a kind of page, the way to Haven, stuck, or closing it. */
type HelpPress = 'close' | 'haven' | 'stuck' | Exclude<PageType, 'stuck'>;

/**
 * The help menu, as the game's: three pages the client turns, the first of
 * the menu (with the way to Haven first for a young player), the second
 * "Other", the third harassment.
 */
function helpMenu(view: { young: boolean }): Sheet<HelpPress> {
  const sheet = new Sheet<HelpPress>({
    width: 540,
    height: 430,
    frame: 2600,
    kind: KIND.help,
    at: [50, 25],
  });
  // The game's window is drawn from (50, 25): every place here is the game's, less that.
  const option = (y: number, height: number, value: HelpPress, words: string): void =>
    void sheet.button(30, y, value, ROUND).html(60, y, 450, height, words, { scroll: true });
  const turnTo = (y: number, height: number, page: number, words: string): void =>
    void sheet.turn(30, y, page, ROUND).html(60, y, 450, height, words, { scroll: true });
  sheet
    .cliloc(100, 25, 360, 40, 1001002) // <CENTER><U>Ultima Online Help Menu</U></CENTER>
    .button(375, 390, 'close', [2073, 2072])
    .page(1);
  if (view.young) {
    option(50, 58, 'haven', CHOICE.haven);
    option(115, 58, 'question', CHOICE.question);
    option(180, 58, 'stuck', CHOICE.stuck);
    turnTo(245, 58, 3, CHOICE.harassed);
    turnTo(310, 58, 2, CHOICE.other);
  } else {
    option(65, 74, 'question', CHOICE.question);
    option(145, 74, 'stuck', CHOICE.stuck);
    turnTo(225, 74, 3, CHOICE.harassed);
    turnTo(305, 74, 2, CHOICE.other);
  }
  sheet.page(2);
  option(65, 74, 'bug', CHOICE.bug);
  option(145, 74, 'suggestion', CHOICE.suggestion);
  option(225, 74, 'account', CHOICE.account);
  option(305, 74, 'other', CHOICE.otherInGame);
  return sheet
    .page(3)
    .button(30, 65, 'verbal', ROUND)
    .cliloc(60, 65, 450, 145, 1062572, { back: true, scroll: true }) // Another player is harassing me (or Exploiting). VERBAL HARASSMENT ...
    .button(30, 215, 'physical', ROUND)
    .cliloc(60, 215, 450, 145, 1062573, { back: true, scroll: true }) // PHYSICAL HARASSMENT ...
    .turn(100, 365, 1, ROUND)
    .cliloc(130, 365, 335, 40, 1001015); // NO  - I meant to ask for help with another matter.
}

/** Asks for a description of what is wrong: OKAY sends it, typed in `text`. */
function describeSheet(): Sheet<'okay' | 'cancel'> {
  return new Sheet<'okay' | 'cancel'>({
    width: 540,
    height: 350,
    frame: 2600,
    kind: KIND.prompt,
    at: [50, 50],
  })
    .cliloc(214, 30, 200, 24, 1062524) // Enter Description
    .cliloc(70, 58, 420, 48, 1062638) // Please enter a brief description (up to 200 characters) of your problem:
    .panel(50, 98, 440, 200, 3500)
    .entry(70, 118, 400, 'text')
    .button(125, 305, 'okay', [2074, 2075])
    .button(355, 305, 'cancel', [2073, 2072]);
}

/** Tells staff a page is waiting, and when (the wall clock's date, as words): its button opens the queue. */
function waitingSheet(view: { when: string }): Sheet<'open'> {
  return new Sheet<'open'>({
    width: 241,
    height: 93,
    frame: 2620,
    kind: KIND.notify,
    at: [180, 50],
    closable: false,
  })
    .html(7, 10, 227, 25, '<CENTER>There Is A Page In Queue', { back: true })
    .button(90, 35, 'open', [247, 248])
    .picture(18, 39, 57)
    .picture(193, 39, 59)
    .html(7, 58, 227, 25, `<CENTER>${view.when}`, { back: true });
}

/** An answer waiting for its sender: the game's small Message window, whose button reads it. */
function messageSheet(): Sheet<'read'> {
  return new Sheet<'read'>({
    width: 92,
    height: 75,
    frame: 0xa3c,
    kind: KIND.sent,
    at: [30, 30],
    closable: false,
  })
    .tiled(5, 7, 82, 61, 0xa40)
    .alpha(5, 7, 82, 61)
    .tiled(9, 11, 21, 53, 0xbbc)
    .button(10, 12, 'read', [0x7d2, 0x7d2])
    .cliloc(34, 28, 65, 24, 3001002, { color: 0xffffff }); // Message
}

/** An answer's window: who it is from and to, what it says; OKAY puts it away. */
function responseSheet(view: { from: string; to: string; text: string }): Sheet<'okay' | 'cancel'> {
  return new Sheet<'okay' | 'cancel'>({
    width: 540,
    height: 430,
    frame: 2600,
    kind: KIND.response,
    at: [50, 25],
  })
    .cliloc(100, 15, 360, 40, 1062610) // <CENTER><U>Ultima Online Help Response</U></CENTER>
    .html(30, 65, 480, 290, escapeMarkup(`${view.from} tells ${view.to}: ${view.text}`), {
      scroll: true,
    })
    .cliloc(30, 365, 480, 40, 1062611) // Clicking the OKAY button will remove the reponse you have received.
    .button(350, 392, 'okay', [2074, 2075])
    .button(425, 392, 'cancel', [2073, 2072]);
}

/** A page as the queue shows it. */
interface QueuedView {
  id: number;
  type: PageType;
  message: string;
  handled: boolean;
  urgent: boolean;
  /** The staff account it is assigned to, if any. */
  assigned?: string;
  notes: number;
  /** Its sender is out of the game, where pages are kept through a logout. */
  away: boolean;
}

/** What else a page in the queue is marked with: assigned, notes, away; nothing for none. */
function queueMarks(page: QueuedView): string {
  const marks = [
    page.assigned !== undefined && `Assigned to ${escapeMarkup(page.assigned)}`,
    page.notes > 0 && (page.notes === 1 ? '1 staff note' : `${page.notes} staff notes`),
    page.away && 'Sender away',
  ].filter(Boolean);
  return marks.length > 0 ? `<br><basefont color=#404040>${marks.join(', ')}.</basefont>` : '';
}

/**
 * The queue, five to a page the client turns: each page's kind, words and whether it is handled,
 * urgent ones marked so (and first), with whom it is assigned to, its notes and an away sender
 * under; and its button (standing for its id).
 */
function queueSheet(queue: readonly QueuedView[]): Sheet<number> {
  const sheet = new Sheet<number>({
    width: 410,
    height: 448,
    frame: 0xa3c,
    kind: KIND.queue,
    at: [30, 30],
  });
  queue.forEach((page, i) => {
    if (i % 5 === 0) {
      sheet.page(i / 5 + 1);
      if (i > 0) sheet.turn(12, 12, i / 5, [0xfae, 0xfb0]);
      if (i + 5 < queue.length) sheet.turn(368, 12, i / 5 + 2, [0xfa5, 0xfa7]);
    }
    const y = 44 + (i % 5) * 80;
    const state = page.handled
      ? '<basefont color=#0000FF>[<u>Handling</u>]</basefont>'
      : '<basefont color=#FF0000>[<u>Unhandled</u>]</basefont>';
    const urgent = page.urgent ? '<basefont color=#FF0000>[<b>Urgent</b>]</basefont> ' : '';
    sheet
      .html(
        12,
        y,
        350,
        70,
        `${urgent}[${PAGE_TYPES[page.type]}] ${escapeMarkup(page.message)} ${state}${queueMarks(page)}`,
        {
          back: true,
          scroll: true,
        },
      )
      .button(370, y + 24, page.id, [0xfa5, 0xfa7]);
  });
  return sheet;
}

/** What staff may do about a page, as its window's buttons stand for. */
type EntryAction =
  'sender' | 'delete' | 'handle' | 'handler' | 'abandon' | 'handled' | 'location' | 'log';
type EntryPress = 'send' | EntryAction | { predefined: number };

/** A page as its window shows it: every line as words, what may be done, and the predefined responses' titles. */
interface EntryView {
  sent: string;
  sender: string;
  handler: string;
  /** The staff account it is assigned to, or "Nobody". */
  assigned: string;
  location: string;
  type: PageType;
  urgent: boolean;
  /** How many staff notes it has (read on the admin panel). */
  notes: number;
  message: string;
  actions: readonly EntryAction[];
  predefined: readonly string[];
}

const ACTION_LABEL: Readonly<Record<EntryAction, string>> = {
  sender: 'Go to Sender',
  delete: 'Delete Page',
  handle: 'Handle Page',
  handler: 'Go to Handler',
  abandon: 'Abandon Page',
  handled: 'Page Handled',
  location: 'Go to Page Location',
  log: 'View Speech Log',
};

/** What staff may do about a page: by whether it is theirs, handled, and has a speech log. */
function actionsOf(view: {
  own: boolean;
  handled: boolean;
  mine: boolean;
  log: boolean;
}): EntryAction[] {
  const actions: EntryAction[] = [];
  if (!view.own) actions.push('sender');
  if (!view.handled) actions.push('delete', 'handle');
  else if (!view.mine) actions.push('handler');
  else actions.push('abandon', 'handled');
  actions.push('location');
  if (view.log) actions.push('log');
  return actions;
}

/**
 * One page, and what staff can do about it: its lines, a box to answer in
 * with its Send, the actions up from the foot, and on a second page the
 * client turns the predefined responses.
 */
function entrySheet(view: EntryView): Sheet<EntryPress> {
  const bottom = 356;
  const label = 2100;
  const sheet = new Sheet<EntryPress>({
    width: 410,
    height: 456,
    frame: 0xa3c,
    kind: KIND.entry,
    at: [30, 30],
  })
    .page(1)
    .text(18, 18, 'Sent:', label)
    .text(128, 18, view.sent, label)
    .text(18, 38, 'Sender:', label)
    .text(128, 38, view.sender, label)
    .text(18, 58, 'Handler:', label)
    .text(128, 58, view.handler, label)
    .text(18, 78, 'Assigned To:', label)
    .text(128, 78, view.assigned, label)
    .text(18, 98, 'Page Location:', label)
    .text(128, 98, view.location, label)
    .text(18, 118, 'Page Type:', label)
    .text(
      128,
      118,
      `${PAGE_TYPES[view.type]}${view.urgent ? ' (Urgent)' : ''}`,
      view.urgent ? 38 : label,
    )
    .text(18, 138, 'Staff Notes:', label)
    .text(128, 138, view.notes === 0 ? 'None' : `${view.notes}, read on the admin panel`, label)
    .text(18, 158, 'Message:', label)
    .html(128, 158, 250, 60, escapeMarkup(view.message), { back: true, scroll: true })
    .button(18, bottom, 'send', [0xfab, 0xfad])
    .tiled(52, bottom + 1, 340, 80, 0xa40)
    .tiled(53, bottom + 2, 338, 78, 0xbbc)
    .entry(55, bottom + 2, 336, 'message')
    .turn(18, bottom - 22, 2, [0xfa5, 0xfa7])
    .text(52, bottom - 22, 'Predefined Response', label);
  view.actions.forEach((action, i) =>
    sheet
      .button(18, bottom - (i + 2) * 22, action, [0xfa5, 0xfa7])
      .text(52, bottom - (i + 2) * 22, ACTION_LABEL[action], label),
  );
  sheet.page(2).turn(18, 18, 1, [0xfae, 0xfb0]);
  if (view.predefined.length === 0)
    return sheet.text(52, 18, 'There are no predefined responses.', label);
  sheet.text(52, 18, 'Back', label);
  view.predefined.forEach((title, i) =>
    sheet
      .button(18, 40 + i * 22, { predefined: i }, [0xfa5, 0xfa7])
      .text(52, 40 + i * 22, title, label),
  );
  return sheet;
}

/** The stuck menu: "Chose a town:", a button beside each town's name (standing for its place in the list), and CANCEL. */
function stuckSheet(view: { towns: readonly number[] }): Sheet<number | 'cancel'> {
  const sheet = new Sheet<number | 'cancel'>({
    width: 270,
    height: 320,
    frame: 2600,
    kind: KIND.stuck,
    at: [150, 50],
    closable: false,
  }).cliloc(50, 20, 250, 35, 1011027); // Chose a town:
  view.towns.forEach((town, i) =>
    sheet.button(50, 55 + 35 * i, i, [208, 209]).cliloc(75, 55 + 35 * i, 335, 40, town),
  );
  return sheet.button(55, 263, 'cancel', [4005, 4007]).cliloc(90, 265, 200, 35, 1011012); // CANCEL
}

/** A line of a speech log as its window shows it: when (the wall clock's time, as words), who said it, what. */
interface HeardView {
  time: string;
  name: string;
  text: string;
}
type LogPress = { page: number };

/** What someone heard in the last twenty minutes, over pages the server turns. */
const speechLogSheet = (whose: string, lines: readonly HeardView[], page: number) =>
  window<LogPress>(
    { title: `Speech log of ${whose}`, width: 460, most: [1000, 460], kind: KIND.log, gap: 'm' },
    list<HeardView, LogPress>({
      items: lines,
      page,
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (line) => [
        column<LogPress>(
          { grow: 1, gap: 'xs' },
          text(`${line.time}  ${line.name}`, { tone: 'muted', crop: true, width: 'grow' }),
          text(line.text, { wrap: true, width: 'grow' }),
        ),
      ],
      empty: text('Nothing was heard.', { tone: 'muted' }),
    }),
  );

/** For one who has a page in the queue already: leave it as it is, or take it back. */
const alreadyOpenSheet = () =>
  window<'leave' | 'remove'>(
    { title: 'Help', width: 340, kind: KIND.already, gap: 'm' },
    text(
      'You already have an open help request. We will have someone assist you as soon as possible. What would you like to do?',
      { wrap: true },
    ),
    menu<'leave' | 'remove'>({
      items: [
        { value: 'leave', label: 'Leave my old help request like it is.' },
        { value: 'remove', label: 'Remove my help request from the queue.' },
      ],
    }),
  );

// ---- previews -----------------------------------------------------------------------------------

const HELP = { description: 'The Help button', file: import.meta.url };
const SAMPLE_DATE = 'Sun, 29 Nov 2026 18:04:12 GMT';
const samplePage = (i: number): QueuedView => ({
  id: i + 1,
  type: (['question', 'stuck', 'bug', 'verbal', 'account', 'other', 'physical'] as const)[i % 7]!,
  message: sample.words(1 + (i % 3)),
  handled: i % 4 === 1,
  urgent: i === 0,
  ...(i % 3 === 1 ? { assigned: 'tess' } : {}),
  notes: i % 4 === 1 ? 2 : 0,
  away: i === 2,
});
const sampleEntry = (changes: Partial<EntryView> = {}): EntryView => ({
  sent: SAMPLE_DATE,
  sender: `${sample.name(0)} (1495, 1628, 10) [Felucca]`,
  handler: 'Unhandled',
  assigned: 'Nobody',
  location: '(1495, 1628, 10) [Felucca]',
  type: 'question',
  urgent: false,
  notes: 0,
  message: sample.words(2),
  actions: actionsOf({ own: false, handled: false, mine: false, log: false }),
  predefined: ['Ignore them', 'See the website'],
  ...changes,
});
const sampleHeard = (count: number): HeardView[] =>
  Array.from({ length: count }, (_, i) => ({
    time: `18:${String(10 + (i % 50)).padStart(2, '0')}:0${i % 10}`,
    name: sample.name(i % 3),
    text: sample.words(1 + (i % 3)),
  }));

previews(
  'help menu',
  {
    'the menu': {
      draw: () => helpMenu({ young: false }),
      leads: {
        question: { window: 'help description', preview: 'empty' },
        stuck: { window: 'stuck menu', preview: 'Britannia' },
        bug: { window: 'help description', preview: 'empty' },
        suggestion: { window: 'help description', preview: 'empty' },
        account: { window: 'help description', preview: 'empty' },
        other: { window: 'help description', preview: 'empty' },
        verbal: { window: 'help description', preview: 'empty' },
        physical: { window: 'help description', preview: 'empty' },
      },
    },
    'for a young player': {
      draw: () => helpMenu({ young: true }),
      leads: {
        question: { window: 'help description', preview: 'empty' },
        stuck: { window: 'stuck menu', preview: 'Britannia' },
      },
    },
  },
  { ...HELP, description: "The Help button's menu: what help is asked for, over three pages." },
);
previews(
  'help description',
  { empty: describeSheet },
  { ...HELP, description: 'What is wrong, asked for before a page goes in the queue.' },
);
previews(
  'help page waiting',
  {
    'a page': {
      draw: () => waitingSheet({ when: SAMPLE_DATE }),
      leads: { open: { window: 'help queue', preview: 'three pages' } },
    },
  },
  { ...HELP, description: 'Staff told a page is waiting in the queue.' },
);
previews(
  'help message',
  {
    waiting: {
      draw: messageSheet,
      leads: { read: { window: 'help response', preview: 'an answer' } },
    },
  },
  { ...HELP, description: "A staff member's answer waiting for the one who paged." },
);
previews(
  'help response',
  {
    'an answer': {
      draw: () => responseSheet({ from: 'GM Tess', to: sample.name(0), text: sample.words(2) }),
      leads: { cancel: { window: 'help message', preview: 'waiting' } },
    },
    'a long answer': () =>
      responseSheet({ from: 'GM Tess', to: sample.name(1), text: sample.words(12) }),
  },
  { ...HELP, description: "A staff member's answer to a page." },
);
previews(
  'help queue',
  {
    'three pages': {
      draw: () => queueSheet(Array.from({ length: 3 }, (_, i) => samplePage(i))),
      leads: () => ({ window: 'help page', preview: 'unhandled' }),
    },
    'seven, over two pages': {
      draw: () => queueSheet(Array.from({ length: 7 }, (_, i) => samplePage(i))),
      leads: () => ({ window: 'help page', preview: 'unhandled' }),
    },
  },
  { ...HELP, description: 'The page queue staff work, five to a page.' },
);
previews(
  'help page',
  {
    unhandled: {
      draw: () => entrySheet(sampleEntry()),
      leads: { handle: 'handling it, with a speech log' },
    },
    'handling it, with a speech log': {
      draw: () =>
        entrySheet(
          sampleEntry({
            handler: 'GM Tess',
            assigned: 'tess',
            type: 'verbal',
            urgent: true,
            notes: 2,
            actions: actionsOf({ own: false, handled: true, mine: true, log: true }),
          }),
        ),
      leads: { log: { window: 'help speech log', preview: 'a few lines' }, abandon: 'unhandled' },
    },
    'handled by another': () =>
      entrySheet(
        sampleEntry({
          handler: 'GM Rowan',
          actions: actionsOf({ own: false, handled: true, mine: false, log: false }),
        }),
      ),
    'no predefined responses': () => entrySheet(sampleEntry({ predefined: [] })),
  },
  { ...HELP, description: 'One page in the queue, and what staff can do about it.' },
);
previews(
  'stuck menu',
  {
    Britannia: () => stuckSheet({ towns: TOWNS.map((town) => town.cliloc) }),
    'the Lost Lands': () => stuckSheet({ towns: LOST_LANDS.map((town) => town.cliloc) }),
    'Ter Mur': () => stuckSheet({ towns: TER_MUR_TOWNS.map((town) => town.cliloc) }),
  },
  { ...HELP, description: 'The towns one who is stuck may be taken to.' },
);
previews(
  'help speech log',
  {
    'nothing heard': () => speechLogSheet(sample.name(0), [], 0),
    'a few lines': () => speechLogSheet(sample.name(0), sampleHeard(4), 0),
    'many, the last page': () => speechLogSheet(sample.name(0), sampleHeard(40), 99),
  },
  { ...HELP, description: 'What a player heard in the last twenty minutes, for staff.' },
);
previews(
  'help already open',
  { 'a page in the queue': alreadyOpenSheet },
  { ...HELP, description: 'The Help button pressed by one with a page in the queue already.' },
);

export default system(
  'help',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    command,
    every,
    after,
    onSpeech,
    onLogin,
    onLogout,
  }) => {
    const rules = settings({
      keepAway: {
        label: 'Keep a page when its sender logs out',
        help: 'Off, as the game was: a page goes when its sender leaves the game. On, it stays in the queue marked away, and they are told its place again as they come back. An answer waits for them either way.',
        type: 'boolean',
        default: false,
      },
      harassmentUrgent: {
        label: 'Harassment pages start urgent',
        help: 'A page about verbal or physical harassment is marked urgent as it is sent, so it comes first in the queue. Staff can take the mark off.',
        type: 'boolean',
        default: true,
      },
    });

    // ---- what is kept ----------------------------------------------------------

    /** The queue as it is kept: in the order sent. */
    const pages = (): Page[] => store.get<Page[]>('pages') ?? [];
    /** The queue in its order: urgent pages first, then oldest first (in the order sent, for those sent together). */
    const queue = (): Page[] =>
      pages()
        .map((page, order) => ({ page, order }))
        .sort(
          (a, b) =>
            Number(b.page.urgent !== undefined) - Number(a.page.urgent !== undefined) ||
            a.page.sent - b.page.sent ||
            a.order - b.order,
        )
        .map(({ page }) => page);
    const keep = (list: Page[]): void => store.set('pages', list);
    const pageOf = (id: number): Page | undefined => pages().find((p) => p.id === id);
    const pageFrom = (serial: number): Page | undefined => pages().find((p) => p.sender === serial);
    const change = (id: number, edit: (page: Page) => void): void =>
      keep(pages().map((p) => (p.id === id ? (edit(p), p) : p)));
    const waiting = (): Waiting[] =>
      (store.get<Waiting[]>('waiting') ?? []).filter((w) => w.expires > Date.now());
    const predefined = (): { title: string; message: string }[] =>
      store.get<{ title: string; message: string }[]>('predefined') ?? [];

    // The page history, a key to each month (by when a page ended), so a page leaving the queue
    // writes only its month afresh.
    const HISTORY_KEY = 'history.';
    const monthOf = (time: number): string => new Date(time).toISOString().slice(0, 7);
    const historyMonths = (): string[] =>
      store
        .keys()
        .filter((key) => key.startsWith(HISTORY_KEY))
        .sort();
    /** The pages that have left the queue, newest first: the last 180 days, 5,000 at most. */
    function history(): PastPage[] {
      const since = Date.now() - HISTORY_DAYS * DAY_MS;
      return historyMonths()
        .flatMap((key) => store.get<PastPage[]>(key) ?? [])
        .filter((past) => past.ended >= since)
        .sort((a, b) => b.ended - a.ended || b.id - a.id)
        .slice(0, HISTORY_MOST);
    }
    /**
     * The one way into the page history: a page as it leaves the queue, with how it ended and
     * who ended it. Months older than 180 days are let go, and the oldest pages once there are
     * more than 5,000.
     */
    function archive(page: Page, outcome: PageOutcome, by: string): void {
      const now = Date.now();
      const past: PastPage = {
        id: page.id,
        sender: page.sender,
        senderName: page.senderName,
        account: page.account,
        type: page.type,
        message: page.message,
        sent: page.sent,
        at: page.at,
        ended: now,
        outcome,
        endedBy: by,
        ...(page.handler ? { handler: page.handler.name } : {}),
        ...(page.assigned ? { assigned: page.assigned.account } : {}),
        urgent: page.urgent !== undefined,
        ...(page.firstHandled !== undefined
          ? { firstHandled: page.firstHandled, firstBy: page.firstBy ?? by }
          : {}),
        responses: page.responses,
        notes: page.notes ?? [],
        ...(page.speechLog ? { speechLog: page.speechLog.slice(-HISTORY_LOG_LINES) } : {}),
      };
      const key = HISTORY_KEY + monthOf(now);
      store.set(key, [...(store.get<PastPage[]>(key) ?? []), past]);
      // What is older than 180 days goes a month at a time; the oldest pages over the most, a hundred at a time.
      const oldest = monthOf(now - HISTORY_DAYS * DAY_MS);
      const months = historyMonths();
      for (const month of months) if (month.slice(HISTORY_KEY.length) < oldest) store.delete(month);
      let total = months.reduce(
        (sum, month) => sum + (store.get<PastPage[]>(month)?.length ?? 0),
        0,
      );
      if (total <= HISTORY_MOST + HISTORY_SLACK) return;
      for (const month of historyMonths()) {
        const kept = store.get<PastPage[]>(month) ?? [];
        const drop = Math.min(kept.length, total - HISTORY_MOST);
        if (drop === kept.length) store.delete(month);
        else store.set(month, kept.slice(drop));
        total -= drop;
        if (total <= HISTORY_MOST) break;
      }
    }

    /** When each page next tells its sender where it stands, by the game's clock in seconds. Not kept: after a restart each is told a second in. */
    const nextStatus = new Map<number, number>();
    /** What each player in the game has heard lately (their speech log), for a page about verbal harassment. */
    const heard = new Map<number, Heard[]>();
    /** Those with the help menu open, who are not shown it twice. */
    const helpOpen = new Set<number>();
    // A help menu left open by one who leaves the game is open no longer: the Help button answers them again.
    // Nor is what they heard kept once they have gone.
    onLogout(({ serial }) => {
      helpOpen.delete(serial);
      heard.delete(serial);
    });

    const nameOf = (by: Being | string): string => (typeof by === 'string' ? by : by.name);
    const isHandler = (page: Page, by: Being | string): boolean =>
      typeof by === 'string'
        ? page.handler?.serial === undefined && page.handler?.name === by
        : page.handler?.serial === by.serial;

    // ---- the help menu -----------------------------------------------------------

    const maySend = (who: Being): boolean =>
      !(who.isPlayer && who.saved['pagingSquelched'] === true);
    function allowedToPage(who: Being): boolean {
      if (maySend(who)) return true;
      who.tell('You cannot request help, sorry.');
      return false;
    }

    function request(by: Being): void {
      if (helpOpen.has(by.serial) || !allowedToPage(by)) return;
      if (pageFrom(by.serial)) return void contained(by);
      showHelp(by);
    }

    /** For one who has a page already: leave it, or take it back. */
    async function contained(by: Being): Promise<void> {
      const choice = (await alreadyOpenSheet().show(by))?.pressed;
      const page = pageFrom(by.serial);
      if (choice === 'remove' && page && !page.handler) {
        by.tellCliloc(1005307, undefined, { hue: 0x35 }); // Removed help request.
        return removePage(page, by.name, 'cancelled');
      }
      by.tellCliloc(1005306, undefined, { hue: 0x35 }); // Help request unchanged.
    }

    const isYoung = (who: Being): boolean => use<Young>('young')?.isYoung(who) === true;
    /** The help menu: three pages, the first of the menu, the second "Other", the third harassment. */
    function showHelp(by: Being): void {
      helpOpen.add(by.serial);
      helpMenu({ young: isYoung(by) }).showThen(by, (answer) => {
        helpOpen.delete(by.serial);
        chosen(by, answer?.pressed);
      });
    }

    function chosen(by: Being, button: HelpPress | undefined): void {
      if (button === undefined || button === 'close')
        return by.tellCliloc(501235, undefined, { hue: 0x35 }); // Help request aborted.
      if (button === 'haven') return toHaven(by);
      if (button === 'stuck') {
        if (engine.era.atLeast('aos') && use<Houses>('houses')?.putOutside(by)) return;
        if (inJail(by)) return by.tellCliloc(1114345, undefined, { hue: 0x35 }); // You'll need a better jailbreak plan than that!
        if (use<Factions>('factions')?.carriesSigil(by) || use<Factions>('vvv')?.carriesSigil(by))
          return by.tellCliloc(1061632); // You can't do that while carrying the sigil.
        if (
          canUseStuck(by) &&
          !inCombat(by) &&
          !by.frozen &&
          !by.criminal &&
          (engine.era.atLeast('aos') || !by.murderer)
        )
          return stuckMenu(by, by);
        if (allowedToPage(by)) prompt(by, 'stuck');
        return;
      }
      if (allowedToPage(by)) prompt(by, button);
    }

    const inJail = (who: Being): boolean =>
      who.regions.some((region) => region.toLowerCase().includes('jail'));

    /** The young player's way to Haven: the era's own Haven, New Haven from Mondain's Legacy (its bank, as a new character starts there). */
    function toHaven(by: Being): void {
      if (!isYoung(by)) return;
      if (inJail(by)) return by.tellCliloc(1114345, undefined, { hue: 0x35 });
      const name = engine.era.atLeast('ml') ? 'New Haven' : 'Haven';
      const haven = engine.cities().find((city) => city.name === name);
      if (!haven) return;
      const here = { map: by.map, x: by.x, y: by.y };
      if (
        by.regions.some((region) => region.toLowerCase().includes('haven')) ||
        engine.inPlace(name === 'New Haven' ? 'Haven Island' : 'Haven', here) ||
        (by.map === haven.map && by.distanceTo(haven) <= 40)
      )
        // The client's words (1041529) were reworded for New Haven: before it, the Haven of then is named.
        return name === 'New Haven'
          ? by.tellCliloc(1041529) // You're already in New Haven.
          : by.tell("You're already in Haven.");
      engine.teleport(by, haven);
    }

    /** Asks for a description of what is wrong. */
    function prompt(by: Being, type: PageType): void {
      describeSheet().showThen(by, (answer) => {
        if (answer?.pressed !== 'okay') return by.tellCliloc(501235, undefined, { hue: 0x35 }); // Help request aborted.
        const text = answer.typed('text').trim();
        if (text.length === 0) {
          by.tell('You must enter a description.');
          return prompt(by, type);
        }
        by.tellCliloc(501234, undefined, { hue: 0x35 }); // The next available Counselor/Game Master will respond as soon as possible.
        enqueue(by, type, text);
      });
    }

    // ---- the queue -------------------------------------------------------------------

    const isHarassment = (type: PageType): boolean => type === 'verbal' || type === 'physical';

    function enqueue(by: Being, type: PageType, message: string): void {
      const all = pages().filter((p) => p.sender !== by.serial);
      const id = store.get<number>('nextId') ?? 1;
      store.set('nextId', id + 1);
      const log =
        type === 'verbal'
          ? (heard.get(by.serial) ?? []).filter((line) => Date.now() - line.at <= LOG_MS)
          : undefined;
      const urgent = rules.harassmentUrgent && isHarassment(type);
      const page: Page = {
        id,
        sender: by.serial,
        senderName: by.name,
        account: by.account,
        type,
        message: message.slice(0, 1000),
        sent: Date.now(),
        at: { map: by.map, x: by.x, y: by.y, z: by.z },
        ...(log ? { speechLog: log } : {}),
        responses: [],
        ...(urgent ? { urgent: { by: 'the help menu', at: Date.now() } } : {}),
      };
      keep([...all, page]);
      nextStatus.set(id, engine.now() + 1);
      const staff = shard.players().filter((one) => one.isStaff && one.connected);
      for (const one of staff)
        if (!pages().some((p) => p.handler?.serial === one.serial)) notify(one);
      if (staff.length === 0)
        by.tell(
          'We are sorry, but no staff members are currently available to assist you.  Your page will remain in the queue until one becomes available, or until you cancel it manually.',
        );
      shard.emit('paged', {
        id,
        type,
        typeName: PAGE_TYPES[type],
        sender: by.serial,
        name: by.name,
        message: page.message,
        map: by.map,
        x: by.x,
        y: by.y,
        urgent,
      });
    }

    /** Tells staff a page is waiting. */
    function notify(staff: Being): void {
      waitingSheet({ when: new Date().toUTCString() }).showThen(
        staff,
        (answer) => answer?.pressed === 'open' && showQueue(staff),
      );
    }

    /** What the queue's old "response" line said of each way a page leaves it. */
    const ENDED: Readonly<Record<PageOutcome, string>> = {
      handled: '[Handled]',
      answered: '[Answered]',
      deleted: '[Deleted]',
      cancelled: '[Canceled]',
      logout: '[Logout]',
    };

    /** A page leaves the queue: into the page history, with how it ended and who ended it. */
    function removePage(page: Page, by: string, why: PageOutcome): void {
      keep(pages().filter((p) => p.id !== page.id));
      nextStatus.delete(page.id);
      archive(page, why, by);
      shard.emit('removed', {
        id: page.id,
        sender: page.sender,
        name: page.senderName,
        why,
        by,
        response: ENDED[why],
      });
    }

    /**
     * A page whose sender is not in the game: gone with them, as the game had it, or kept and
     * marked away where the setting says. False when it is gone.
     */
    function senderAway(page: Page): boolean {
      if (!rules.keepAway) {
        removePage(page, page.senderName, 'logout');
        return false;
      }
      if (page.away === undefined) change(page.id, (p) => (p.away = Date.now()));
      return true;
    }

    // Each page tells its sender where it stands; one whose sender has gone is dropped, or kept away.
    every(1, () => {
      const now = engine.now();
      queue().forEach((page, index) => {
        const due = nextStatus.get(page.id) ?? now;
        if (due > now) return;
        nextStatus.set(page.id, now + STATUS_SECONDS);
        // A handler who has left the game hands the page back.
        if (page.handler?.serial !== undefined && !shard.being(page.handler.serial)?.connected)
          change(page.id, (p) => delete p.handler);
        const sender = shard.being(page.sender);
        if (!sender?.connected) return void senderAway(page);
        sender.tellCliloc(1008077, undefined, { affix: { text: String(index + 1) } }); // Thank you for paging. Queue status :
        sender.tellCliloc(1008084); // You can reference our website at www.uo.com or contact us at support@uo.com. To cancel your page, please select the help button again and select cancel.
      });
    });

    /** The account a staff member is known by: their account, or a name from the panel. */
    const accountOf = (by: Being | string): string =>
      typeof by === 'string' ? by.replace(/^game:/, '') : (by.account ?? by.name);

    /** Sets or takes off a page's assignment, announced as help.assigned when it changes. */
    function setAssigned(page: Page, account: string | undefined, by: Being | string): void {
      if (page.assigned?.account.toLowerCase() === account?.toLowerCase()) return;
      change(page.id, (p) => {
        if (account === undefined) delete p.assigned;
        else p.assigned = { account, by: nameOf(by), at: Date.now() };
      });
      shard.emit('assigned', {
        id: page.id,
        sender: page.sender,
        name: page.senderName,
        account: account ?? null,
        by: nameOf(by),
      });
    }

    /** The first time a page is handled or answered: how long it waited, for the figures. */
    const firstHandled = (page: Page, by: Being | string): void => {
      if (page.firstHandled === undefined)
        change(page.id, (p) => {
          p.firstHandled = Date.now();
          p.firstBy = nameOf(by);
        });
    };

    function handle(id: number, by: Being | string): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      if (page.handler) return 'Someone is already handling that page.';
      // One page at a time for whoever handles.
      if (typeof by !== 'string' && pages().some((p) => p.handler?.serial === by.serial))
        return 'You are already handling a page.';
      change(
        id,
        (p) =>
          (p.handler =
            typeof by === 'string' ? { name: by } : { serial: by.serial, name: by.name }),
      );
      firstHandled(page, by);
      shard.emit('handled', { id, by: nameOf(by), sender: page.sender, name: page.senderName });
      // Handling a page takes it.
      setAssigned(pageOf(id) ?? page, accountOf(by), by);
      return undefined;
    }

    function abandon(id: number, by: Being | string): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      if (!isHandler(page, by)) return 'You are not handling that page.';
      change(id, (p) => delete p.handler);
      shard.emit('abandoned', { id, by: nameOf(by) });
      // Given back to the queue: nobody's, if it was theirs.
      if (page.assigned?.account.toLowerCase() === accountOf(by).toLowerCase())
        setAssigned(page, undefined, by);
      return undefined;
    }

    function handled(id: number, by: Being | string): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      if (!isHandler(page, by)) return 'You are not handling that page.';
      removePage(page, nameOf(by), 'handled');
      return undefined;
    }

    function remove(id: number, by: Being | string): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      if (page.handler) return 'Someone is handling that page, it can not be deleted.';
      removePage(page, nameOf(by), 'deleted');
      return undefined;
    }

    /** Words as staff typed them for a player or for each other: no control characters, trimmed. */
    const cleaned = (text: string, most: number): string =>
      text
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
        .trim()
        .slice(0, most);

    function answer(
      id: number,
      by: Being | string,
      text: string,
      close = false,
    ): string | undefined {
      const page = pageOf(id);
      const words = cleaned(text, 1000);
      if (!page) return 'That page has been removed.';
      if (!words) return 'Write something to send.';
      if (close && page.handler && !isHandler(page, by))
        return 'Someone else is handling that page: it is theirs to close.';
      change(id, (p) =>
        p.responses.push({ by: nameOf(by), text: `[Response] ${words}`, at: Date.now() }),
      );
      firstHandled(page, by);
      deliver(page.sender, nameOf(by), words);
      shard.emit('answered', {
        id,
        by: nameOf(by),
        sender: page.sender,
        name: page.senderName,
        text: words,
      });
      if (close) removePage(pageOf(id) ?? page, nameOf(by), 'answered');
      return undefined;
    }

    function assign(
      id: number,
      account: string | undefined,
      by: Being | string,
    ): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      const to = account?.trim() || undefined;
      if (to === undefined && !page.assigned) return 'That page is not assigned to anyone.';
      setAssigned(page, to, by);
      return undefined;
    }

    function note(id: number, by: Being | string, text: string): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      const words = cleaned(text, NOTE_LENGTH);
      if (!words) return 'Write something to note.';
      if ((page.notes?.length ?? 0) >= NOTES_MOST) return `A page has ${NOTES_MOST} notes at most.`;
      change(
        id,
        (p) => (p.notes = [...(p.notes ?? []), { by: nameOf(by), text: words, at: Date.now() }]),
      );
      shard.emit('noted', {
        id,
        sender: page.sender,
        name: page.senderName,
        by: nameOf(by),
        text: words,
      });
      return undefined;
    }

    function setUrgent(id: number, on: boolean, by: Being | string): string | undefined {
      const page = pageOf(id);
      if (!page) return 'That page has been removed.';
      if ((page.urgent !== undefined) === on) return undefined;
      change(id, (p) => {
        if (on) p.urgent = { by: nameOf(by), at: Date.now() };
        else delete p.urgent;
      });
      shard.emit('urgent', {
        id,
        sender: page.sender,
        name: page.senderName,
        urgent: on,
        by: nameOf(by),
      });
      return undefined;
    }

    /** An answer: shown now, or kept for when they come back. */
    function deliver(sender: number, from: string, text: string): void {
      const who = shard.being(sender);
      const expires = Date.now() + ANSWER_WAITS_MS;
      if (who?.connected) return messageSent(who, from, text, expires);
      keepAnswer(sender, from, text, expires);
    }

    /** Kept for its sender, until the time it was given at first runs out: a logout does not give it more. */
    function keepAnswer(sender: number, from: string, text: string, expires: number): void {
      store.set('waiting', [...waiting(), { sender, from, text, expires }]);
    }

    /** The Message window; one who leaves the game with it unread finds it again when they come back. */
    function messageSent(who: Being, from: string, text: string, expires: number): void {
      messageSheet().showThen(who, () =>
        who.connected
          ? response(who, from, text, expires)
          : keepAnswer(who.serial, from, text, expires),
      );
    }

    /** An answer's window: OKAY puts the answer away, anything else keeps it waiting under its button. */
    function response(who: Being, from: string, text: string, expires: number): void {
      responseSheet({ from, to: who.name, text }).showThen(who, (answer) => {
        if (answer?.pressed === 'okay') return;
        if (who.connected) messageSent(who, from, text, expires);
        else keepAnswer(who.serial, from, text, expires);
      });
    }

    onLogin((player) => {
      // A page kept while they were away: back in the queue as theirs, and its place told again a moment on.
      const kept = pageFrom(player.serial);
      if (kept?.away !== undefined) {
        change(kept.id, (p) => delete p.away);
        nextStatus.set(kept.id, engine.now() + 1);
      }
      // Answers that waited are handed over two seconds after their sender comes back.
      const theirs = waiting().filter((w) => w.sender === player.serial);
      if (theirs.length === 0) return;
      store.set(
        'waiting',
        waiting().filter((w) => w.sender !== player.serial),
      );
      after(2, () => {
        for (const w of theirs) messageSent(player, w.from, w.text, w.expires);
      });
    });

    // ---- the queue in the game ----------------------------------------------------------

    const where = (spot: Spot): string =>
      `(${spot.x}, ${spot.y}, ${spot.z ?? 0}) [${engine.mapName(spot.map ?? 0)}]`;

    /** The queue, five to a page, urgent ones first. A page whose sender is not in the game is dropped, or kept away. */
    function showQueue(staff: Being): void {
      for (const page of pages()) if (!shard.being(page.sender)?.connected) senderAway(page);
      const list = queue();
      if (list.length === 0) return staff.tell('The page queue is empty.');
      const view = list.map((page): QueuedView => ({
        id: page.id,
        type: page.type,
        message: page.message,
        handled: page.handler !== undefined,
        urgent: page.urgent !== undefined,
        ...(page.assigned ? { assigned: page.assigned.account } : {}),
        notes: page.notes?.length ?? 0,
        away: page.away !== undefined,
      }));
      queueSheet(view).showThen(staff, (answer) => {
        const id = answer?.pressed;
        if (id === undefined) return;
        const page = pageOf(id);
        if (!page) {
          staff.tell('That page has been removed.');
          return showQueue(staff);
        }
        showEntry(staff, page);
      });
    }

    /** One page, and what staff can do about it. */
    function showEntry(staff: Being, page: Page): void {
      const sender = shard.being(page.sender);
      const mine = isHandler(page, staff);
      const view: EntryView = {
        sent: new Date(page.sent).toUTCString(),
        sender: `${page.senderName} ${sender ? where(sender) : ''}`,
        handler: page.handler?.name ?? 'Unhandled',
        assigned: page.assigned?.account ?? 'Nobody',
        location: where(page.at),
        type: page.type,
        urgent: page.urgent !== undefined,
        notes: page.notes?.length ?? 0,
        message: page.message,
        actions: actionsOf({
          own: page.sender === staff.serial,
          handled: page.handler !== undefined,
          mine,
          log: page.speechLog !== undefined,
        }),
        predefined: predefined().map((p) => p.title),
      };
      entrySheet(view).showThen(staff, (reply) => {
        if (!reply) return;
        const now = pageOf(page.id);
        if (!now) {
          staff.tell('That page has been removed.');
          return showQueue(staff);
        }
        const again = (): void => showEntry(staff, pageOf(page.id) ?? now);
        const go = (to: Being | Spot | undefined, done: string, missing: string): void => {
          if (!to) return staff.tell(missing);
          engine.teleport(staff, 'serial' in to ? { map: to.map, x: to.x, y: to.y, z: to.z } : to);
          staff.tell(done);
        };
        const told = (problem: string | undefined, done: string): void =>
          staff.tell(problem ?? done);
        const pressed = reply.pressed;
        switch (pressed) {
          case 'sender':
            go(
              shard.being(now.sender),
              "You have been teleported to that page's sender.",
              'That character is not in the world.',
            );
            return again();
          case 'handler':
            if (now.handler?.serial === undefined)
              staff.tell(
                now.handler
                  ? 'That page is handled from the admin panel.'
                  : 'Nobody is handling that page.',
              );
            else
              go(
                shard.being(now.handler.serial),
                "You have been teleported to that page's handler.",
                'That character is not in the world.',
              );
            return again();
          case 'location':
            go(
              now.at,
              'You have been teleported to the original page location.',
              'That location is not in the world.',
            );
            return again();
          case 'handle':
            told(handle(now.id, staff), 'You are now handling the page.');
            return again();
          case 'delete':
            told(remove(now.id, staff), 'You delete the page.');
            return showQueue(staff);
          case 'abandon':
            told(abandon(now.id, staff), 'You abandon the page.');
            return showQueue(staff);
          case 'handled':
            told(
              handled(now.id, staff),
              'You mark the page as handled, and remove it from the queue.',
            );
            return showQueue(staff);
          case 'send': {
            const text = reply.typed('message').trim();
            if (text) answer(now.id, staff, text);
            return again();
          }
          case 'log':
            speechLog(staff, now.senderName, now.speechLog ?? []);
            return again();
          default: {
            const chosen = predefined()[pressed.predefined];
            if (chosen) {
              change(now.id, (p) =>
                p.responses.push({
                  by: staff.name,
                  text: `[PreDef] ${chosen.title}`,
                  at: Date.now(),
                }),
              );
              firstHandled(now, staff);
              deliver(now.sender, staff.name, chosen.message);
              shard.emit('answered', {
                id: now.id,
                by: staff.name,
                sender: now.sender,
                name: now.senderName,
                text: chosen.message,
                predefined: chosen.title,
              });
            }
            return again();
          }
        }
      });
    }

    /** A speech log, over pages: each line's time (the wall clock's, in UTC), who said it and what. */
    function speechLog(staff: Being, whose: string, log: readonly Heard[]): void {
      const lines = log.map((line) => ({
        time: new Date(line.at).toISOString().slice(11, 19),
        name: line.name,
        text: line.text,
      }));
      live<number, LogPress>(staff, {
        state: 0,
        draw: (page) => speechLogSheet(whose, lines, page),
        answer: ({ pressed }) => pressed.page,
      });
    }

    command('pages', {
      access: 'gm',
      help: 'opens the page queue, or the page you are handling',
      run(by) {
        const mine = pages().find((p) => p.handler?.serial === by.serial);
        if (mine) return showEntry(by, mine);
        showQueue(by);
      },
    });

    command('speechlog', {
      access: 'gm',
      help: 'shows what a player has heard in the last twenty minutes: then click them',
      run(by) {
        by.pickThen((picked) => {
          const who = picked?.being;
          if (!who?.isPlayer) return by.tell("Speech logs aren't supported on that target.");
          if (!who.is(by) && by.staffRank <= who.staffRank)
            return by.tell(
              `You don't have the required access level to view ${who.female ? 'her' : 'his'} speech log.`,
            );
          const log = (heard.get(who.serial) ?? []).filter(
            (line) => Date.now() - line.at <= LOG_MS,
          );
          if (log.length === 0) return by.tell(`${who.female ? 'She' : 'He'} has no speech log.`);
          speechLog(by, who.name, log);
        }, 'Target a player to view his speech log.');
      },
    });

    command('pagingsquelch', {
      access: 'gm',
      usage: 'pagingsquelch [reason]',
      help: 'stops a player paging staff, or lets them again: then click them',
      run(by, args) {
        const reason = args.join(' ').trim();
        by.pickThen((picked) => {
          const who = picked?.being;
          if (!who?.isPlayer) return by.tell('That is not a player.');
          const on = who.saved['pagingSquelched'] !== true;
          setPagingSquelched(who, on, by.name, reason || undefined);
          by.tell(
            on ? `${who.name} can no longer page staff.` : `${who.name} may page staff again.`,
          );
        });
      },
    });

    function setPagingSquelched(who: Being, on: boolean, by?: string, reason?: string): void {
      const was = who.saved['pagingSquelched'] === true;
      who.save('pagingSquelched', on || undefined);
      if (was !== on)
        shard.emit('paging', {
          serial: who.serial,
          name: who.name,
          squelched: on,
          by: by ?? 'a script',
          ...(reason ? { reason } : {}),
        });
    }

    // What each player hears is kept twenty minutes, for a page about harassment.
    onSpeech((speaker, text) => {
      const line: Heard = { from: speaker.serial, name: speaker.name, text, at: Date.now() };
      for (const hearer of [speaker, ...speaker.nearby(HEARING)]) {
        if (!hearer.isPlayer || !hearer.connected) continue;
        const log = (heard.get(hearer.serial) ?? []).filter((one) => line.at - one.at <= LOG_MS);
        log.push(line);
        heard.set(hearer.serial, log);
      }
    });

    // ---- stuck --------------------------------------------------------------------------

    /** Who may use the stuck menu: twice in a day. */
    const usesOf = (who: Being): number[] =>
      Array.isArray(who.saved['stuckUses']) ? (who.saved['stuckUses'] as number[]) : [];
    const canUseStuck = (who: Being): boolean =>
      usesOf(who).filter((at) => Date.now() - at <= DAY_MS).length < 2;
    const usedStuck = (who: Being): void =>
      who.save('stuckUses', [...usesOf(who).filter((at) => Date.now() - at <= DAY_MS), Date.now()]);
    /** In a fight: a blow struck at another in the last thirty seconds. */
    const inCombat = (who: Being): boolean =>
      [...who.quarrels.aggressed.values()].some((q) => engine.now() - q.at < 30);
    const inLostLands = (who: Being): boolean =>
      (who.map === FELUCCA || who.map === TRAMMEL) &&
      ((who.x >= 5120 && who.y >= 2304) ||
        who.regions.some((r) => r.toLowerCase() === 'terathan keep'));

    /** The Valley of Eodon (Time of Legends), on Ter Mur, and the way into it on Felucca: of Britannia, as the stuck menu sees it. */
    const inEodon = (who: Being): boolean =>
      engine.era.atLeast('tol') &&
      ((who.map === FELUCCA && who.x >= 6975 && who.x <= 7042 && who.y >= 2048 && who.y <= 2115) ||
        (who.map === TER_MUR && who.x <= 1087 && who.y >= 1344 && who.y <= 2495));
    /** On Ter Mur, but for the Valley of Eodon: its own towns, and taken there on Ter Mur. */
    const onTerMur = (who: Being): boolean => who.map === TER_MUR && !inEodon(who);

    /** The stuck menu: shown to `by` for `who`. Chosen by the stuck themselves it takes a while and counts as a use; by staff it is at once. */
    function stuckMenu(who: Being, by: Being): void {
      const own = who.is(by);
      const towns = onTerMur(who) ? TER_MUR_TOWNS : inLostLands(who) ? LOST_LANDS : TOWNS;
      // Held where they are while they choose, three minutes at most.
      if (own) who.setFrozen(true);
      let open = true;
      const close = stuckSheet({ towns: towns.map((town) => town.cliloc) }).showThen(
        by,
        (answer) => {
          open = false;
          if (own) who.setFrozen(false);
          if (
            use<Factions>('factions')?.carriesSigil(who) ||
            use<Factions>('vvv')?.carriesSigil(who)
          )
            return who.tellCliloc(1061632); // You can't do that while carrying the sigil.
          const index = answer?.pressed;
          const town = typeof index === 'number' ? towns[index] : undefined;
          if (!town) {
            if (own) who.tellCliloc(1010588); // You choose not to go to any city.
            return;
          }
          if (!own) return take(who, town, by);
          who.tellCliloc(1010589); // You will be teleported within the next two minutes.
          usedStuck(who);
          who.setFrozen(true);
          after(10 + Math.random() * 110, () => take(who, town));
        },
      );
      if (own) {
        after(180, () => {
          if (!open) return;
          open = false;
          close();
          who.setFrozen(false);
        });
      }
    }

    /** Taken from the stuck menu: to a spot of the town, on the map the rules say, with the pets that follow. */
    function take(who: Being, town: (typeof TOWNS)[number], by?: Being): void {
      const was = shard.being(who.serial);
      if (!was) return;
      was.setFrozen(false);
      if (use<Factions>('factions')?.carriesSigil(was) || use<Factions>('vvv')?.carriesSigil(was))
        return was.tellCliloc(1061632); // You can't do that while carrying the sigil.
      const [x, y, z] = town.spots[Math.floor(Math.random() * town.spots.length)]!;
      const trammelOpen = engine.maps().some((map) => map.id === TRAMMEL && map.open);
      // A town of Ter Mur's is on Ter Mur, whatever brought one to its menu.
      const terMurTown = TER_MUR_TOWNS.includes(town);
      let map = terMurTown
        ? TER_MUR
        : was.map === TRAMMEL || inEodon(was)
          ? TRAMMEL
          : was.map === FELUCCA
            ? FELUCCA
            : was.murderer
              ? FELUCCA
              : TRAMMEL;
      if (map === TRAMMEL && !trammelOpen) map = FELUCCA;
      const from: Required<Spot> = { map: was.map, x: was.x, y: was.y, z: was.z };
      if (!engine.teleport(was, { map, x, y, z })) return;
      use<Pets>('pets')?.bringAlong(was, from);
      shard.emit('stuck', {
        serial: was.serial,
        name: was.name,
        town: town.name,
        map,
        x,
        y,
        ...(by ? { by: by.name } : {}),
      });
    }

    command('stuck', {
      access: 'gm',
      help: 'shows the stuck menu for someone, which takes them to the town you choose at once: then click them',
      run(by) {
        by.pickThen((picked) => {
          const who = picked?.being;
          if (!who) return;
          if (who.staffRank >= by.staffRank && !who.is(by))
            return by.tell("You can't do that to someone with higher Accesslevel than you!");
          stuckMenu(who, by);
        });
      },
    });

    provide('help', {
      request,
      pages: queue,
      history,
      keepsAway: () => rules.keepAway,
      assign,
      note,
      setUrgent,
      predefined,
      setPredefined: (list: { title: string; message: string }[]) =>
        store.set(
          'predefined',
          list
            .slice(0, 50)
            .map((p) => ({ title: p.title.slice(0, 60), message: p.message.slice(0, 1000) })),
        ),
      handle,
      abandon,
      handled,
      remove,
      answer,
      stuckMenu,
      maySend,
      setPagingSquelched,
    } satisfies Help);
  },
  'The Help button: the help menu, paging staff and the page queue, and the stuck menu.',
);
