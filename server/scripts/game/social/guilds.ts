import { system, type Being, type Thing } from '@uojs/server/scripting';
import {
  Sheet,
  ask as askDialog,
  askSheet,
  previews,
  sample,
  windowKind,
  type Art,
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
 * The stone's windows are the game's own, as the client draws them: its
 * menu, the guildmaster's, the WAR menu, the roster and candidates, the
 * charter, the wars, the type, and the lists of members and guilds chosen
 * from by a round button, eleven to a page the client turns. What it asks
 * to be typed is asked in a window of UOJS's.
 *
 * Each member declares fealty to one of the guild; whoever has most is
 * guildmaster, counted once a day and whenever the guildmaster leaves.
 *
 * Guildmates (and allies) are green to each other, and guilds at war orange,
 * as are Order and Chaos guilds to each other: harming them is no crime,
 * even under Trammel's rules, where those at war may not be helped by
 * outsiders. A member's abbreviation and title are shown over their name
 * ("[Guildmaster, ABC]"), where they choose to show it, and always in an
 * Order or Chaos guild. In Age of Shadows their tooltip has the abbreviation
 * after the name whatever they choose, and beneath it, where they show it,
 * their title and the guild's name.
 *
 * A choice made in a list or typed leads back to the menu it was made from,
 * or to the same list while more wait in it: candidates, and the guilds
 * peace may be made with, whose wars may be accepted or refused, or whose
 * challenges may be taken back.
 *
 * Guilds are kept in the system's store, with each member's fealty, so
 * that it counts whether they are in the game or not; each member's guild,
 * title and choice to show their abbreviation with the member. A character
 * deleted leaves its guild. Offered as "guilds".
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
  /**
   * To whom each member is loyal, by the member's serial: kept with the guild, so the count of a
   * guildmaster hears every member, in the game or not. A guild from before it was kept here has
   * none, and its members' fealty is read from them as they are in the game.
   */
  fealty?: Record<string, number>;
}

export interface Guilds {
  /** The guild someone is in: its id and name. */
  guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
  /** How two stand by their guilds: one guild or allied, at war, or neither. */
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  /** The same, to be asked of many who see someone at once: undefined if they are of no guild. */
  relationTo(target: Being): ((viewer: Being) => 'ally' | 'enemy' | undefined) | undefined;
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

/** The game's buttons down the guildstone's windows, and its blank where a choice is not to be had. */
const ARROW: Art = [4005, 4007];
const BACK_ARROW: Art = [4014, 4016];
const NOT_HERE = 4020;
/** The game's names in its markup: as they are, with nothing in them taken for markup. */
const plain = (words: string): string => words.replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The guildstone's windows, as the game draws them: a 5054 frame round a 3000 panel, where the game opens them. */
function guildSheet<T>(height: 400 | 440): Sheet<T> {
  return new Sheet<T>({ width: 550, height, frame: 5054, kind: GUILD_WINDOW, at: [20, 30] }).panel(
    10,
    10,
    530,
    height - 20,
    3000,
  );
}

/** What a member sees of their guild at its stone. */
export interface GuildstoneView {
  name: string;
  /** The guildmaster, with their guild title before their name ("Lord: Alys"). */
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

/** The guildstone's menu, to its members: the game's own, its buttons numbered as the game numbers them. */
export function guildstoneMenu(view: GuildstoneView): Sheet<GuildstonePress> {
  const sheet = guildSheet<GuildstonePress>(400);
  sheet.html(20, 15, 200, 35, plain(view.name));
  if (view.guildmaster !== undefined) sheet.html(220, 15, 250, 35, plain(view.guildmaster));
  sheet.button(20, 50, 'fealty', ARROW, { id: 1 }).cliloc(55, 50, 100, 20, 1013022); // Loyal to
  if (view.loyalTo === undefined)
    sheet.cliloc(55, 70, 470, 20, 1018002); // yourself
  else sheet.html(55, 70, 470, 20, plain(view.loyalTo));
  sheet
    .button(215, 50, 'display', ARROW, { id: 2 })
    .cliloc(250, 50, 170, 20, 1013023) // Display guild abbreviation
    .cliloc(250, 70, 50, 20, view.showsAbbreviation ? 1011262 : 1011263) // on / off
    .button(20, 100, 'roster', ARROW, { id: 3 })
    .cliloc(55, 100, 470, 30, 1011086) // View the current roster.
    .button(20, 130, 'recruit', ARROW, { id: 4 })
    .cliloc(55, 130, 470, 30, 1011085); // Recruit someone into the guild.
  if (view.hasCandidates)
    sheet.button(20, 160, 'candidates', ARROW, { id: 5 }).cliloc(55, 160, 470, 30, 1011093); // View list of candidates who have been sponsored to the guild.
  else sheet.picture(20, 160, NOT_HERE).cliloc(55, 160, 470, 30, 1013031); // There are currently no candidates for membership.
  sheet
    .button(20, 220, 'charter', ARROW, { id: 6 })
    .cliloc(55, 220, 470, 30, 1011087) // View the guild's charter.
    .button(20, 250, 'resign', ARROW, { id: 7 })
    .cliloc(55, 250, 470, 30, 1011092) // Resign from the guild.
    .button(20, 280, 'wars', ARROW, { id: 8 })
    .cliloc(55, 280, 470, 30, 1011095); // View list of guilds you are at war with.
  if (view.master)
    sheet.button(20, 310, 'master', ARROW, { id: 9 }).cliloc(55, 310, 470, 30, 1011094); // Access guildmaster functions.
  else sheet.picture(20, 310, NOT_HERE).cliloc(55, 310, 470, 30, 1018013); // Reserved for guildmaster
  return sheet.button(20, 360, 'exit', ARROW, { id: 0 }).cliloc(55, 360, 470, 30, 1011441); // EXIT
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
  | 'back'
  | 'exit';

/** The guildmaster's type of guild, as the game words it. */
const TYPE_LINES: Readonly<Record<GuildType, number>> = {
  standard: 1013059, // Change guild type: Currently Standard
  order: 1013057, // Change guild type: Currently Order
  chaos: 1013058, // Change guild type: Currently Chaos
};

/** The guildmaster's functions, the guild's type named; the candidates a choice only where there are some. */
export function guildmasterMenu(type: GuildType, hasCandidates: boolean): Sheet<MasterPress> {
  const sheet = guildSheet<MasterPress>(400)
    .cliloc(20, 15, 510, 35, 1011121) // <center>GUILDMASTER FUNCTIONS</center>
    .button(20, 40, 'name', ARROW, { id: 2 })
    .cliloc(55, 40, 470, 30, 1011107) // Set the guild name.
    .button(20, 70, 'abbreviation', ARROW, { id: 3 })
    .cliloc(55, 70, 470, 30, 1011109) // Set the guild's abbreviation.
    .button(20, 100, 'type', ARROW, { id: 4 })
    .cliloc(55, 100, 470, 30, TYPE_LINES[type])
    .button(20, 130, 'charter', ARROW, { id: 5 })
    .cliloc(55, 130, 470, 30, 1011112) // Set the guild's charter.
    .button(20, 160, 'dismiss', ARROW, { id: 6 })
    .cliloc(55, 160, 470, 30, 1011113) // Dismiss a member.
    .button(20, 190, 'war', ARROW, { id: 7 })
    .cliloc(55, 190, 470, 30, 1011114); // Go to the WAR menu.
  if (hasCandidates)
    sheet.button(20, 220, 'candidates', ARROW, { id: 8 }).cliloc(55, 220, 470, 30, 1013056); // Administer the list of candidates
  else sheet.picture(20, 220, NOT_HERE).cliloc(55, 220, 470, 30, 1013031); // There are currently no candidates for membership.
  return sheet
    .button(20, 250, 'title', ARROW, { id: 9 })
    .cliloc(55, 250, 470, 30, 1011117) // Set the guildmaster's title.
    .button(20, 280, 'grant', ARROW, { id: 10 })
    .cliloc(55, 280, 470, 30, 1011118) // Grant a title to another member.
    .button(20, 310, 'move', ARROW, { id: 11 })
    .cliloc(55, 310, 470, 30, 1011119) // Move this guildstone.
    .button(20, 360, 'back', ARROW, { id: 1 })
    .cliloc(55, 360, 245, 30, 1011120) // Return to the main menu.
    .button(300, 360, 'exit', ARROW, { id: 0 })
    .cliloc(335, 360, 100, 30, 1011441); // EXIT
}

/** How a guild stands at war: whether it is at war, has been invited to it, has declared it. */
export interface WarView {
  atWar: boolean;
  invited: boolean;
  declared: boolean;
}
export type WarPress = 'declare' | 'peace' | 'accept' | 'reject' | 'rescind' | 'back';

/** The WAR menu: declaring war on a guild found by name, and what may be done with the wars there are, line under line. */
export function warMenuWindow(view: WarView): Sheet<WarPress> {
  const sheet = guildSheet<WarPress>(440)
    .cliloc(20, 10, 510, 35, 1011105) // <center>WAR FUNCTIONS</center>
    .button(20, 40, 'declare', ARROW, { id: 1 })
    .cliloc(55, 40, 400, 30, 1011099); // Declare war through guild name search.
  let y = 160;
  const choice = (value: WarPress, id: number, cliloc: number): void => {
    sheet.button(20, y, value, ARROW, { id }).cliloc(55, y, 400, 30, cliloc);
    y += 30;
  };
  const none = (cliloc: number): void => {
    sheet.cliloc(20, y, 400, 30, cliloc);
    y += 30;
  };
  if (view.atWar)
    choice('peace', 2, 1011103); // Declare peace.
  else none(1013033); // No current wars
  if (view.invited) {
    choice('accept', 3, 1011100); // Accept war invitations.
    choice('reject', 4, 1011101); // Reject war invitations.
  } else none(1018012); // No current invitations received for war.
  if (view.declared)
    choice('rescind', 5, 1011102); // Rescind your war declarations.
  else none(1013055); // No current war declarations
  return sheet.button(20, 400, 'back', ARROW, { id: 6 }).cliloc(55, 400, 400, 35, 1011104); // Return to the previous menu.
}

/** Eleven to a page, as the game lists a guild's members and guilds. */
const PER_PAGE = 11;

/**
 * A list of names over pages the client turns, eleven to each: the game's
 * list of members or of guilds. Round buttons beside them where one is to be
 * chosen (each its place in the list), the window's own words and buttons
 * drawn first, on every page.
 */
function nameList<T>(sheet: Sheet<T>, names: readonly string[], choose: boolean): Sheet<T> {
  names.forEach((name, i) => {
    if (i % PER_PAGE === 0) {
      const page = i / PER_PAGE + 1;
      if (i !== 0) sheet.turn(300, 370, page, ARROW).cliloc(335, 370, 200, 35, 1011066); // Next page (the game's box is 300 wide, past the window's edge: the words are the same)
      sheet.page(page);
      if (i !== 0) sheet.turn(20, 370, page - 1, BACK_ARROW).cliloc(55, 370, 300, 35, 1011067); // Previous page
    }
    const y = 35 + (i % PER_PAGE) * 30;
    if (choose) sheet.radio(20, y, `pick ${i}`, { id: i, art: [208, 209] });
    sheet.text(choose ? 55 : 20, y, name.trim() || '(empty)', 0);
  });
  return sheet;
}

/** The roster (the guild's name over it) or the candidates (the game's words): names over pages, and the way back. */
export function guildNames(
  heading: { guild: string } | 'candidates',
  names: readonly string[],
): Sheet<'back'> {
  const sheet = guildSheet<'back'>(440);
  if (heading === 'candidates')
    sheet.cliloc(20, 10, 500, 35, 1013030); // <center> Candidates </center>
  else sheet.html(20, 10, 500, 35, `<center>${plain(heading.guild)}</center>`);
  sheet.button(20, 400, 'back', ARROW, { id: 1 }).cliloc(55, 400, 300, 35, 1011120); // Return to the main menu.
  return nameList(sheet, names, false);
}

/** The guild's charter and its website, as the game shows them. */
export function guildCharter(charter: string, website: string): Sheet<'back' | 'website'> {
  const sheet = guildSheet<'back' | 'website'>(400)
    .button(20, 360, 'back', ARROW, { id: 1 })
    .cliloc(55, 360, 300, 35, 1011120); // Return to the main menu.
  if (charter.trim() === '')
    sheet.cliloc(20, 20, 400, 35, 1013032); // No charter has been defined.
  else sheet.html(20, 20, 510, 75, plain(charter.trim()), { back: true, scroll: true });
  sheet.button(20, 200, 'website', ARROW, { id: 2 }).cliloc(55, 200, 300, 20, 1011122); // Visit the guild website :
  if (website.trim() !== '') sheet.html(55, 220, 300, 20, plain(website.trim()));
  return sheet;
}

/** A guild's wars over three pages: at war with, declared on, declared on us; each guild by its name. */
export interface WarsView {
  enemies: readonly string[];
  declared: readonly string[];
  invitations: readonly string[];
}
export function guildWars(view: WarsView): Sheet<'back'> {
  const sheet = guildSheet<'back'>(440)
    .cliloc(20, 10, 500, 35, 1011133) // <center>WARFARE STATUS</center>
    .button(20, 400, 'back', ARROW, { id: 1 })
    .cliloc(55, 400, 300, 35, 1011120); // Return to the main menu.
  const pages: [heading: number, none: number, names: readonly string[]][] = [
    [1011134, 1013033, view.enemies], // We are at war with: / No current wars
    [1011136, 1018012, view.declared], // Guilds that we have declared war on: / No current invitations received for war.
    [1011135, 1013055, view.invitations], // Guilds that have declared war on us: / No current war declarations
  ];
  pages.forEach(([heading, none, names], i) => {
    const page = i + 1;
    sheet.page(page);
    if (page < 3) sheet.turn(375, 375, page + 1, [5224, 5224]).cliloc(410, 373, 100, 25, 1011066); // Next page
    if (page > 1) sheet.turn(30, 375, page - 1, [5223, 5223]).cliloc(65, 373, 150, 25, 1011067); // Previous page
    sheet.cliloc(20, 45, 400, 20, heading);
    if (names.length === 0) sheet.cliloc(20, 65, 400, 20, none);
    else names.forEach((name, n) => sheet.html(20, 65 + n * 20, 300, 20, plain(name)));
  });
  return sheet;
}

/** What is chosen from a list of members or guilds, and its words: its title, its button's, and its other button's. */
export type PickKind =
  | 'fealty'
  | 'dismiss'
  | 'grant'
  | 'candidates'
  | 'declare'
  | 'peace'
  | 'accept'
  | 'reject'
  | 'rescind';
const PICKS: Readonly<
  Record<PickKind, { title: number; ok: number; other?: number; cancelId: number }>
> = {
  fealty: { title: 1011097, ok: 1011098, cancelId: 0 }, // Declare your fealty / I have selected my new lord.
  dismiss: { title: 1011124, ok: 1011125, cancelId: 2 }, // Whom do you wish to dismiss? / Kick them out!
  grant: { title: 1011118, ok: 1011127, cancelId: 2 }, // Grant a title to another member. / I dub thee...
  candidates: { title: 1013075, ok: 1013076, other: 1013077, cancelId: 2 }, // Accept or Refuse candidates for membership / Accept / Refuse
  declare: { title: 1011065, ok: 1011068, cancelId: 2 }, // Select the guild you wish to declare war on. / Send the challenge!
  peace: { title: 1011137, ok: 1011138, cancelId: 2 }, // Select the guild you wish to declare peace with. / Send the olive branch.
  accept: { title: 1011147, ok: 1011100, cancelId: 2 }, // Select the guild to accept the invitations: / Accept war invitations.
  reject: { title: 1011148, ok: 1011101, cancelId: 2 }, // Select the guild to reject their invitations: / Reject war invitations.
  rescind: { title: 1011150, ok: 1011102, cancelId: 2 }, // Select the guild to rescind our invitations: / Rescind your war declarations.
};
/** 'ok' (or, of the candidates, 'ok' to accept and 'cancel' to refuse) with the place in the list of the one chosen. */
export type PickPress = 'ok' | 'cancel';

/** One of a list of members or guilds to choose, by a round button, over pages: the game's own. */
export function guildPick(kind: PickKind, names: readonly string[]): Sheet<PickPress> {
  const { title, ok, other, cancelId } = PICKS[kind];
  const sheet = guildSheet<PickPress>(440)
    .cliloc(20, 10, 400, 35, title)
    .button(20, 400, 'ok', ARROW, { id: 1 })
    .cliloc(55, 400, 245, 30, ok)
    .button(300, 400, 'cancel', ARROW, { id: cancelId })
    .cliloc(335, 400, 100, 35, other ?? 1011012); // CANCEL
  return nameList(sheet, names, true);
}

/** The place in the list of the one chosen in a pick: nothing if none was. */
export function pickedOf(answer: { checked: readonly string[] }): number | undefined {
  const on = answer.checked.find((name) => name.startsWith('pick '));
  const at = on === undefined ? NaN : Number(on.slice(5));
  return Number.isInteger(at) && at >= 0 ? at : undefined;
}

/** The guild's type to choose, as the game offers it: Standard, Order (its shield) or Chaos (its shield). */
export function guildTypeWindow(): Sheet<GuildType | 'cancel'> {
  return guildSheet<GuildType | 'cancel'>(400)
    .cliloc(20, 15, 510, 30, 1013062) // <center>Change Guild Type Menu</center>
    .cliloc(50, 50, 450, 30, 1013066) // Please select the type of guild you would like to change to
    .button(20, 100, 'standard', ARROW, { id: 1 })
    .cliloc(85, 100, 300, 30, 1013063) // Standard guild
    .button(20, 150, 'order', ARROW, { id: 2 })
    .item(50, 143, 7109)
    .cliloc(85, 150, 300, 30, 1013064) // Order guild (the game's box is 300 tall, past the window's foot: the words are the same)
    .button(20, 200, 'chaos', ARROW, { id: 3 })
    .item(45, 200, 7107)
    .cliloc(85, 200, 300, 30, 1013065) // Chaos guild
    .button(300, 360, 'cancel', ARROW, { id: 4 })
    .cliloc(335, 360, 150, 30, 1011012); // CANCEL
}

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
const MANY = Array.from({ length: 14 }, (_, i) => `${sample.name(i)} ${i + 1}`);
const toTheMenu = { back: { window: 'guildstone', preview: 'a member' } };

previews(
  'guildstone',
  {
    'a member': {
      draw: () => guildstoneMenu({ ...SAMPLE_STONE, loyalTo: sample.name(3) }),
      leads: {
        fealty: { window: 'guildstone pick', preview: 'fealty' },
        roster: { window: 'guildstone list', preview: 'roster' },
        charter: { window: 'guild charter', preview: 'a charter' },
        wars: { window: 'guild wars', preview: 'at war' },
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
        name: 'Honourable Company of Britain',
        guildmaster: 'Lord Protector: Abernathy Quillfeather',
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
      draw: () => guildmasterMenu('standard', true),
      leads: {
        name: { window: 'guildstone question', preview: 'name' },
        abbreviation: { window: 'guildstone question', preview: 'abbreviation' },
        type: { window: 'guild type', preview: 'the choice' },
        charter: { window: 'guildstone question', preview: 'charter' },
        dismiss: { window: 'guildstone pick', preview: 'dismiss' },
        war: { window: 'guild war menu', preview: 'at war' },
        candidates: { window: 'guildstone pick', preview: 'candidates' },
        title: { window: 'guildstone question', preview: 'title' },
        grant: { window: 'guildstone pick', preview: 'dub' },
        back: { window: 'guildstone', preview: 'the guildmaster, with candidates' },
      },
    },
    'a Chaos guild, no candidates': () => guildmasterMenu('chaos', false),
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
        peace: { window: 'guildstone pick', preview: 'peace' },
        accept: { window: 'guildstone pick', preview: 'accept' },
        reject: { window: 'guildstone pick', preview: 'reject' },
        rescind: { window: 'guildstone pick', preview: 'rescind' },
        back: { window: 'guildmaster functions', preview: 'a standard guild' },
      },
    },
  },
  { description: "The guildmaster's WAR menu.", file: import.meta.url },
);
previews(
  'guildstone list',
  {
    roster: {
      draw: () => guildNames({ guild: 'Order of the Rose' }, MEMBERS.slice(0, 5)),
      leads: toTheMenu,
    },
    'two pages of members': {
      draw: () => guildNames({ guild: 'Order of the Rose' }, MANY),
      leads: toTheMenu,
    },
    candidates: { draw: () => guildNames('candidates', MEMBERS.slice(6, 8)), leads: toTheMenu },
  },
  {
    description: "The guild's roster and its candidates, from the guildstone's menu.",
    file: import.meta.url,
  },
);
previews(
  'guild charter',
  {
    'a charter': {
      draw: () => guildCharter('To keep the roads safe.', 'www.example.com'),
      leads: toTheMenu,
    },
    'none yet': { draw: () => guildCharter('', ''), leads: toTheMenu },
  },
  {
    description: "The guild's charter and website, from the guildstone's menu.",
    file: import.meta.url,
  },
);
previews(
  'guild wars',
  {
    'at war': {
      draw: () =>
        guildWars({ enemies: ['Black Hand'], declared: [], invitations: ['The Grey Wolves'] }),
      leads: toTheMenu,
    },
  },
  { description: "The guild's wars, from the guildstone's menu.", file: import.meta.url },
);
previews(
  'guildstone pick',
  {
    fealty: () => guildPick('fealty', MEMBERS.slice(0, 4)),
    dismiss: () => guildPick('dismiss', MEMBERS),
    'two pages': () => guildPick('dismiss', MANY),
    candidates: () => guildPick('candidates', MEMBERS.slice(6, 8)),
    dub: {
      draw: () => guildPick('grant', MEMBERS.slice(0, 4)),
      leads: { ok: { window: 'guildstone question', preview: 'title' } },
    },
    declare: () => guildPick('declare', ['Black Hand', 'The Most Honourable Company of Britain']),
    peace: () => guildPick('peace', ['Black Hand']),
    accept: () => guildPick('accept', ['The Grey Wolves']),
    reject: () => guildPick('reject', ['The Grey Wolves']),
    rescind: () => guildPick('rescind', ['Black Hand']),
  },
  {
    description: 'A member or a guild to choose, from the guildstone and its guildmaster.',
    file: import.meta.url,
  },
);
previews(
  'guild type',
  { 'the choice': () => guildTypeWindow() },
  {
    description: "The guild's type, Standard, Order or Chaos, chosen by its guildmaster.",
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
  ({ engine, shard, store, provide, every, on, nameAs }) => {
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
    /** Tells every member the client's words, and after them a name: these words have no place in them for one. */
    const tellMembers = (g: Guild, cliloc: number, text: string): void => {
      for (const serial of g.members)
        shard.being(serial)?.tellCliloc(cliloc, undefined, { affix: { text } });
    };
    /** A guild as the messages of war and peace name it: "Black Hand (BH)". */
    const named = (id: string): string => {
      const g = guild(id);
      return g ? `${g.name} (${g.abbreviation})` : '';
    };
    const nameOf = (serial: number): string => shard.nameOf(serial) ?? 'someone';
    /** To whom a member is loyal: as the guild keeps it, else as they carry it (a guild from before), else its guildmaster. */
    const fealtyOf = (g: Guild, serial: number): number => {
      const kept = g.fealty?.[serial];
      if (kept !== undefined) return kept;
      const carried = shard.being(serial)?.saved['guildFealty'];
      return typeof carried === 'number' ? carried : g.leader;
    };
    /** A member's fealty declared: kept with the guild, and with them for what reads it there. */
    function declareFealty(id: string, who: Being, to: number): void {
      const g = guild(id);
      if (!g) return;
      save(id, { ...g, fealty: { ...g.fealty, [who.serial]: to } });
      who.save('guildFealty', to);
    }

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
      g.fealty = { ...g.fealty, [who.serial]: g.leader };
      save(id, g);
      who.save('guild', id);
      who.save('guildTitle', title || undefined);
      who.save('guildFealty', g.leader);
      who.showAfresh();
    }

    function leave(serial: number, id: string, cliloc = 1018028): void {
      const g = guild(id);
      // One who has left since a list was opened may be in another guild by now, which is not this one's to end.
      if (!g || !g.members.includes(serial)) return;
      g.members = g.members.filter((one) => one !== serial);
      if (g.fealty) {
        g.fealty = { ...g.fealty };
        delete g.fealty[serial];
      }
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
        let vote = fealtyOf(g, serial);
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

    // A character deleted leaves its guild, which counts its guildmaster again if it was theirs.
    on('character.deleted', (data) => {
      const serial = Number(data['serial']);
      for (const id of ids()) if (guild(id)?.members.includes(serial)) leave(serial, id);
    });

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
      const loyal = fealtyOf(g, by.serial);
      const shown = by.saved['displayGuildTitle'] !== false;
      const title = shard.being(g.leader)?.saved['guildTitle'];
      const view: GuildstoneView = {
        name: g.name,
        ...(g.members.includes(g.leader)
          ? {
              guildmaster:
                typeof title === 'string' && title.trim()
                  ? `${title.trim()}: ${nameOf(g.leader)}`
                  : nameOf(g.leader),
            }
          : {}),
        ...(loyal !== by.serial ? { loyalTo: nameOf(loyal) } : {}),
        showsAbbreviation: shown,
        hasCandidates: g.candidates.length > 0,
        master: leader,
      };
      guildstoneMenu(view).showThen(by, (answer) => {
        if (!answer || !near(stone, by) || !guild(id)) return;
        const now = guild(id)!;
        if (!now.members.includes(by.serial) && !by.isStaff) return;
        const back = (): void => mainMenu(stone, by, id);
        switch (answer.pressed) {
          case 'fealty':
            return pickMember(by, now, 'fealty', (serial) => declareFealty(id, by, serial), back);
          case 'display':
            by.save('displayGuildTitle', shown ? false : undefined);
            by.showAfresh();
            return back();
          case 'roster':
            return void guildNames({ guild: now.name }, now.members.map(nameOf)).showThen(
              by,
              (pressed) => pressed && back(),
            );
          case 'recruit':
            return recruit(stone, by, id);
          case 'candidates':
            return void guildNames('candidates', now.candidates.map(nameOf)).showThen(
              by,
              (pressed) => pressed && back(),
            );
          case 'charter':
            return void guildCharter(now.charter, now.website).showThen(by, (pressed) => {
              if (!pressed) return;
              const site = guild(id)?.website.trim();
              if (pressed.pressed === 'website' && site)
                by.openBrowser(/^https?:\/\//i.test(site) ? site : `http://${site}`);
              back();
            });
          case 'resign':
            return leave(by.serial, id);
          case 'wars': {
            const names = (of: string[]): string[] => of.map((other) => guild(other)?.name ?? '?');
            return void guildWars({
              enemies: names(now.enemies),
              declared: names(now.declarations),
              invitations: names(now.invitations),
            }).showThen(by, (pressed) => pressed && back());
          }
          case 'master':
            if (leader) masterMenu(stone, by, id);
        }
      });
    }

    /**
     * One of a list chosen by its round button: nothing is done if they cancel, close it, or choose none.
     * Unless they closed it, `after` shows what comes next, told whether one was chosen.
     */
    function pickOne<V>(
      by: Being,
      kind: PickKind,
      of: readonly { value: V; label: string }[],
      then: (value: V, pressed: PickPress) => void | Promise<void>,
      after: (chosen: boolean) => void,
    ): void {
      guildPick(
        kind,
        of.map((one) => one.label),
      ).showThen(by, (answer) => {
        if (!answer) return;
        // The candidates' other button refuses the one chosen; every other list's cancels.
        if (answer.pressed === 'cancel' && kind !== 'candidates') return after(false);
        const at = pickedOf(answer);
        const one = at === undefined ? undefined : of[at];
        if (!one) return after(false);
        const done = then(one.value, answer.pressed);
        if (done) void done.then(() => after(true));
        else after(true);
      });
    }

    function pickMember(
      by: Being,
      g: Guild,
      kind: PickKind,
      then: (serial: number, pressed: PickPress) => void | Promise<void>,
      after: (chosen: boolean) => void,
      among: readonly number[] = g.members,
    ): void {
      pickOne(
        by,
        kind,
        among.map((serial) => ({ value: serial, label: nameOf(serial) })),
        (serial, pressed) => (among.includes(serial) ? then(serial, pressed) : undefined),
        after,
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
          if (!g || !near(stone, by)) return;
          if (picked) invite(g, id, by, picked.being);
          mainMenu(stone, by, id);
        },
        undefined,
        { ground: false },
      );
    }

    /** Someone picked to join: the guildmaster's are accepted, another member's wait as candidates. */
    function invite(g: Guild, id: string, by: Being, target: Being | undefined): void {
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
    }

    function masterMenu(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      const again = (): void => masterAgain(stone, by, id);
      guildmasterMenu(g.type, g.candidates.length > 0).showThen(by, async (answer) => {
        const now = guild(id);
        if (!answer || !now || !leadsNow(stone, by, id)) return;
        switch (answer.pressed) {
          case 'name': {
            const name = await ask(by, 'name');
            if (!leadsNow(stone, by, id)) return;
            if (name && ids().some((other) => other !== id && guild(other)?.name === name))
              by.tell(`${name} conflicts with the name of an existing guild.`);
            else if (name) {
              save(id, { ...guild(id)!, name });
              stone.rename(name);
              tellMembers(guild(id)!, 1018024, name); // The name of your guild has changed:
            }
            return again();
          }
          case 'abbreviation': {
            const abbreviation = await ask(by, 'abbreviation');
            if (!leadsNow(stone, by, id)) return;
            if (
              abbreviation &&
              ids().some((other) => other !== id && guild(other)?.abbreviation === abbreviation)
            )
              by.tell(`${abbreviation} conflicts with the abbreviation of an existing guild.`);
            else if (abbreviation) {
              save(id, { ...guild(id)!, abbreviation });
              tellMembers(guild(id)!, 1018025, abbreviation); // Your guild abbreviation has changed:
              for (const serial of guild(id)!.members) shard.being(serial)?.showAfresh();
            }
            return again();
          }
          case 'type':
            return void guildTypeWindow().showThen(by, (picked) => {
              const g2 = guild(id);
              const type = picked?.pressed;
              if (!g2 || !type || !leadsNow(stone, by, id)) return;
              if (type === 'cancel' || type === g2.type) return again();
              if (g2.typeChanged !== undefined && Date.now() - g2.typeChanged < WEEK)
                by.tellCliloc(1011142); // You have already changed your guild type recently.
              else {
                save(id, { ...g2, type, typeChanged: Date.now() });
                tellMembers(guild(id)!, 1018022, TYPE_NAMES[type]); // Guild Message: Your guild type has changed:
                for (const serial of g2.members) shard.being(serial)?.showAfresh();
              }
              again();
            });
          case 'charter': {
            const charter = await ask(by, 'charter');
            if (!leadsNow(stone, by, id)) return;
            if (charter !== undefined) save(id, { ...guild(id)!, charter });
            const website = await ask(by, 'website');
            if (!leadsNow(stone, by, id)) return;
            if (website !== undefined) save(id, { ...guild(id)!, website });
            return again();
          }
          case 'dismiss':
            return pickMember(
              by,
              now,
              'dismiss',
              (serial) => (leadsNow(stone, by, id) ? leave(serial, id) : undefined),
              again,
            );
          case 'war':
            return warMenu(stone, by, id);
          case 'candidates':
            return candidatesList(stone, by, id);
          case 'title': {
            const title = await ask(by, 'master title');
            if (!leadsNow(stone, by, id)) return;
            if (title !== undefined) by.save('guildTitle', title || undefined);
            by.showAfresh();
            return again();
          }
          case 'grant':
            return pickMember(
              by,
              now,
              'grant',
              async (serial) => {
                const title = await ask(by, 'title');
                const member = shard.being(serial);
                if (title === undefined || !member || !leadsNow(stone, by, id)) return;
                if (!guild(id)?.members.includes(serial)) return;
                member.save('guildTitle', title || undefined);
                member.tellCliloc(1018026, undefined, { affix: { text: title } }); // Your guild title has changed :
                member.showAfresh();
              },
              again,
            );
          case 'move': {
            for (const thing of by.pack?.contents() ?? [])
              if (thing.kind === 'guild teleporter') thing.remove();
            const teleporter = by.give('guild teleporter', 1);
            teleporter?.set('guild', id);
            by.tellCliloc(501133); // Use the teleporting object placed in your backpack to move this guildstone.
            return again();
          }
          case 'back':
            return mainMenu(stone, by, id);
        }
      });
    }

    /** The candidates, accepted or refused one after another until none is left. */
    function candidatesList(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      pickMember(
        by,
        g,
        'candidates',
        (serial, pressed) => {
          const now = guild(id);
          if (!now || !leadsNow(stone, by, id) || !now.candidates.includes(serial)) return;
          now.candidates = now.candidates.filter((one) => one !== serial);
          if (pressed === 'ok') now.accepted.push(serial);
          save(id, now);
        },
        (chosen) => {
          const now = guild(id);
          if (chosen && now && leadsNow(stone, by, id) && now.candidates.length > 0)
            candidatesList(stone, by, id);
          else masterAgain(stone, by, id);
        },
        g.candidates,
      );
    }

    /** Whether someone leads the guild now, or is staff, and is by its stone: asked again after every window and question, since the guild may have a new guildmaster by the answer. */
    function leadsNow(stone: Thing, by: Being, id: string): boolean {
      const g = guild(id);
      return g !== undefined && near(stone, by) && (g.leader === by.serial || by.isStaff);
    }

    /** The guildmaster's menu once more after something was done from it, for one who still leads the guild. */
    function masterAgain(stone: Thing, by: Being, id: string): void {
      if (leadsNow(stone, by, id)) masterMenu(stone, by, id);
    }

    function warMenu(stone: Thing, by: Being, id: string): void {
      const g = guild(id);
      if (!g) return;
      type Kept = 'enemies' | 'declarations' | 'invitations';
      /** One of a list of guilds; then the WAR menu for a war declared, else the same list while any are left in it. */
      const choose = (
        kind: PickKind,
        list: Kept | string[],
        then: (other: string) => void,
      ): void => {
        const of = typeof list === 'string' ? (guild(id)?.[list] ?? []) : list;
        pickOne(
          by,
          kind,
          of.flatMap((other) => {
            const o = guild(other);
            return o ? [{ value: other, label: o.name }] : [];
          }),
          (other) => (of.includes(other) && leadsNow(stone, by, id) ? then(other) : undefined),
          (chosen) => {
            const now = guild(id);
            if (!now || !leadsNow(stone, by, id)) return;
            if (chosen && typeof list !== 'string') warMenu(stone, by, id);
            else if (chosen && typeof list === 'string' && now[list].length > 0)
              choose(kind, list, then);
            else masterMenu(stone, by, id);
          },
        );
      };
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
        if (!answer || !leadsNow(stone, by, id)) return;
        switch (answer.pressed) {
          case 'declare': {
            const text = await ask(by, 'war');
            if (!leadsNow(stone, by, id)) return;
            if (text === undefined) return warMenu(stone, by, id);
            if (text.length < 3)
              return by.tell('Search string must be at least three letters in length.');
            const words = text.toLowerCase().split(/\s+/);
            const found = ids().filter((other) =>
              words.every((word) => guild(other)?.name.toLowerCase().includes(word)),
            );
            if (found.length === 0) {
              warMenu(stone, by, id);
              return by.tellCliloc(1018003); // No guilds found matching - try another name in the search
            }
            return choose('declare', found, (other) => {
              const ours = guild(id);
              if (!ours) return;
              if (other === id) return by.tellCliloc(501184); // You cannot declare war against yourself!
              if (ours.enemies.includes(other) || ours.declarations.includes(other))
                return by.tellCliloc(501183); // You are already at war with that guild.
              update(id, (o) => ({ ...o, declarations: [...o.declarations, other] }));
              update(other, (o) => ({ ...o, invitations: [...o.invitations, id] }));
              tellMembers(guild(id)!, 1018019, named(other)); // Guild Message: Your guild has sent an invitation for war:
              tellMembers(guild(other)!, 1018021, named(id)); // Guild Message: Your guild has received an invitation to war:
            });
          }
          case 'peace':
            return choose('peace', 'enemies', (other) => {
              update(id, (o) => ({ ...o, enemies: o.enemies.filter((one) => one !== other) }));
              update(other, (o) => ({ ...o, enemies: o.enemies.filter((one) => one !== id) }));
              tellMembers(guild(id)!, 1018018, named(other)); // Guild Message: You are now at peace with this guild:
              refreshAll(id, other);
            });
          case 'accept':
            return choose('accept', 'invitations', (other) => {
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
              tellMembers(guild(id)!, 1018020, ` ${named(other)}`); // Guild Message: Your guild is now at war.
              refreshAll(id, other);
            });
          case 'reject':
            return choose('reject', 'invitations', (other) => {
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
            return choose('rescind', 'declarations', (other) => {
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

    /** How each who looks stands to someone, theirs worked out once; nothing for one of no guild. */
    function relationTo(
      target: Being,
    ): ((viewer: Being) => 'ally' | 'enemy' | undefined) | undefined {
      const theirs = idOf(target);
      if (!theirs) return undefined;
      const b = guild(theirs)!;
      return (viewer) => {
        const ours = idOf(viewer);
        if (!ours) return undefined;
        if (ours === theirs) return 'ally';
        const a = guild(ours)!;
        if (a.allies.includes(theirs)) return 'ally';
        if (a.enemies.includes(theirs)) return 'enemy';
        if (a.type !== 'standard' && b.type !== 'standard' && a.type !== b.type) return 'enemy';
        return undefined;
      };
    }
    const relation = (viewer: Being, target: Being): 'ally' | 'enemy' | undefined =>
      relationTo(target)?.(viewer);

    const warring = (who: Being): boolean => {
      const g = guild(idOf(who));
      return g !== undefined && (g.enemies.length > 0 || g.type !== 'standard');
    };

    nameAs((who, viewer) => {
      const id = idOf(who);
      const g = guild(id);
      // Their tooltip in Age of Shadows: the abbreviation always after the name (Publish 19, 30 July 2003), and
      // beneath it, where they show it or their guild has a type, their title and the guild's name.
      if (g && !viewer && engine.era.atLeast('aos')) {
        const typed = g.type !== 'standard';
        const sort = typed ? ` (${TYPE_NAMES[g.type]})` : '';
        const title = String(who.saved['guildTitle'] ?? '').trim();
        const beneath = title ? `${title}, ${g.name} Guild${sort}` : `${g.name}${sort}`;
        return {
          after: `[${g.abbreviation}]`,
          ...(typed || who.saved['displayGuildTitle'] !== false ? { above: beneath } : {}),
        };
      }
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
      relationTo,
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
                votesFor: fealtyOf(g, serial),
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
