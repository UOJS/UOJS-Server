import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, escapeMarkup, liveGroup, previews, sample, windowKind } from '../../_ui/index.ts';
import {
  ARENAS,
  DEFAULT_RULES,
  RATING_STEP,
  RIDING_PENALTY,
  START_RATING,
  arenaNamed,
  lineTiles,
  nextRule,
  rulesFrom,
  titlesFor,
  within,
  type ArenaDefinition,
  type Mode,
  type Rect,
  type Rules,
} from './_data.ts';
import type { Mounts } from '../../creatures/mounts.ts';
import type { Pets } from '../../creatures/pets.ts';
import { POTIONS } from '../../items/potions.ts';

/**
 * The duelling arenas of High Seas, from Publish 73 (17 November 2011), with
 * Publish 74's changes (31 January 2012): the arena titles, everyone made
 * whole when a duel ends, and no inviting a duellist to a party from outside.
 * The arenas are in the Lost Lands on both facets, in Haven and in Ocllo
 * (_data.ts).
 *
 * - **The arena stone**, used from within ten tiles by a player who is not
 *   young (1116002), opens the arena's menu (1115619): host a duel, join one,
 *   see the duels booked, see one's stats, see the arena's rankings, and
 *   whether duel invitations are ignored (they are, until one says not:
 *   1116210, 1116211). One already in a session sees that session instead.
 * - **Hosting**, the host sets the rules (1115787), starting from the last
 *   they set: how many may take part (2 to 10), a public or private room, a
 *   survival or team battle, ranked or not, a time limit of 5, 10, 15, 20 or
 *   30 minutes, the pet slots each may bring (0 to 5), and whether riding or
 *   flying, ranged weapons, summoning spells and field spells are allowed;
 *   and potions: all, none, or none that heal. There is no entry fee.
 *   With OK the session is open (1115800) for ten minutes. A public one is
 *   listed for any at the stone to join; to a private one the host invites
 *   those within twelve tiles of the stone who accept invitations, are alive,
 *   not young, not banned from it, and (as the shard's setting has it) not
 *   playing from the host's own address. The invited are shown the rules and
 *   choose to enter. In a team battle each who joins goes to the smaller side,
 *   Order or Chaos, and the host may move anyone across or ban them; in a
 *   survival battle each fights alone.
 * - **Starting**, with the arena free and no duel booked before it, the
 *   arena gate opens beside the stone (1115875) and the duellists have ninety
 *   seconds to walk into it; otherwise the session waits in the booking queue
 *   (1115960) and begins ten seconds after the arena is free (1153141). One
 *   with more pets than the rules allow is sent to the Arena Manager's stable
 *   (1115974). Each is put in a corner of their own, their pets beside them,
 *   and the corners are parted by lines no one crosses. When all are in, or
 *   the ninety seconds are up, the fight begins five seconds later (1115964)
 *   in a grid of fire. If only one side came, the duel is called off
 *   (1116476). Until it begins nobody may cast or strike.
 * - **The fight**: those of the other side are seen as enemies, one's own
 *   side as allies, and fighting them is no crime, on either facet; nobody
 *   outside the arena may harm or help anyone in it, nor anyone in it anyone
 *   outside. The rules are kept every second: a rider or flier where it is
 *   forbidden is put down, warned before the fight (1115997) and hurt during
 *   it, 37 the first time and 237 after (1115998); a ranged weapon goes to
 *   the pack (1115996); anything summoned is sent away (1149603); a forbidden
 *   field spell fails; a forbidden potion will not open; and no one travels
 *   in or out by magic. Nobody loots another's corpse in the arena (1010054).
 *   A side wins when it alone has anyone alive, five seconds after the last
 *   of the others falls; one that alone is left after the others have gone
 *   wins too; at the time limit the duel is a draw. The winners are told
 *   (1115975), the losers (1116489, 1116488); everyone sees the results
 *   (1115990) and is put out forty seconds later (1115965, 1115973), the
 *   living beside the stone, whole again and cured, the dead beside the
 *   Arena Manager, who offers them life, as an exit banner does a ghost
 *   beside it. Their corpses go with them. A banner, used once the fight has
 *   begun, takes one out of it (1115969, 1115968 before).
 * - **Stats**: each duel fought, won, lost or drawn, survival and team apart,
 *   the duellists one killed and was killed by (the last twelve), shown to
 *   others only while one's stats are open (1149597, 1149598). A ranked duel
 *   moves each duellist's rating in the arena's rankings for its battle mode,
 *   from 10,000: 33 up for a win, 33 down for a loss, nothing for a draw.
 * - **Titles** (Publish 74): Fledgling Gladiator for the first duel, Budding
 *   Gladiator at 50, Gladiator at 100, Well-Known Gladiator at 250 and
 *   Veteran Gladiator at 500, each a reward title (1152067) to be chosen
 *   from the title window (game/features/collections/index.ts).
 * - **The Arena Manager** keeps a stable (game/creatures/stables.ts) and offers life to a
 *   ghost who comes within four tiles of her.
 *
 * Staff raise the arenas' stones, banners and managers with "[arenas raise"
 * (on Felucca and Trammel, as they are open), take them away with "[arenas
 * lower", call off a duel with "[arenas cancel <arena>", clear an arena's
 * rankings with "[arenas reset <arena>"; also from the panel's World page,
 * and as the "arenas" service. Told: `arenas.duel-started`,
 * `arenas.duel-ended`, `arenas.title`.
 *
 * What is done differently: the duels themselves are not kept over a
 * restart (anyone left in an arena is put out when next they come into the
 * game); stats and rankings are. A ban takes the banned player out of the
 * session, not the host. A session is full at its own number of entries.
 * Everyone who entered the arena is counted in a duel's stats and
 * rankings, not only those still in it at the end, so that leaving cannot
 * save a loss. A draw moves nobody's rating. One who leaves the game in the
 * middle of a duel has left the arena: if one side alone is left it has won
 * at once, and what the duel came to is counted for the one who left when
 * next they come into the game.
 */

/** The window kinds: the arena's menus, and its yes-or-no questions. */
const MENU = windowKind(0x1a0, import.meta.url, "the arena stone's menus"),
  CONFIRM = windowKind(0x1a1, import.meta.url, "the arenas' questions");
const STONE_RANGE = 10;
const INVITE_RANGE = 12;
const MENU_RANGE = 15;
const PENDING_SECONDS = 600;
const GATE_SECONDS = 90;
const START_SECONDS = 5;
const ALL_IN_SECONDS = 3;
const END_SECONDS = 5;
const KICK_SECONDS = 40;
const BOOKED_SECONDS = 10;
const CANCEL_SECONDS = 5;
const MANAGER_RANGE = 4;
const BANNER_RANGE = 2;
const WHITE = 0x7fff;
const FIELD_SPELLS = new Set([
  'Fire Field',
  'Poison Field',
  'Paralyze Field',
  'Energy Field',
  'Wall of Stone',
]);
const TRAVEL_SPELLS = new Set(['Recall', 'Gate Travel', 'Mark', 'Sacred Journey']);
const HEAL_POTIONS = new Set(['lesser heal potion', 'heal potion', 'greater heal potion']);
const POTION_KINDS = new Set(Object.keys(POTIONS));
/** The rules menu's buttons, by the numbers the client knows them by (7, the entry fee of later years, is not here). */
const RULE_BUTTONS: Record<keyof Rules, number> = {
  entries: 1,
  room: 2,
  mode: 4,
  ranked: 5,
  minutes: 6,
  petSlots: 8,
  ridingFlying: 9,
  ranged: 10,
  summons: 11,
  fields: 12,
  potions: 13,
};

// ---- the windows, drawn from plain values ---------------------------------------------

/** A dark see-through box, as the arena's windows are made of. */
const box = <T>(sheet: Sheet<T>, x: number, y: number, width: number, height: number): Sheet<T> =>
  sheet.tiled(x, y, width, height, 2624).alpha(x, y, width, height);
/** The client's words in white, a line tall. */
const label = <T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  cliloc: number,
  width = 200,
  args?: string,
): Sheet<T> =>
  sheet.cliloc(x, y, width, 20, cliloc, { color: WHITE, ...(args !== undefined ? { args } : {}) });
/** The script's words in white markup, a line tall. */
const words = <T>(sheet: Sheet<T>, x: number, y: number, text: string, width = 170): Sheet<T> =>
  sheet.html(x, y, width, 20, `<BASEFONT COLOR=#FFFFFF>${escapeMarkup(text)}</BASEFONT>`);
/** The arena's windows: on stone (9200), where they first opened. */
const arenaSheet = <T>(kind: number, width: number, height: number): Sheet<T> =>
  new Sheet<T>({ kind, at: [30, 30], width, height, frame: 0 }).panel(0, 0, width, height, 9200);

/** A rule's value as its row shows it: the client's words, or the script's. */
type RuleValue = { cliloc: number } | { words: string };
/** A rule's row: its name (the client's words), its value, and the rule it changes. */
interface RuleRow {
  label: number;
  value: RuleValue;
  key?: keyof Rules;
}
const yesNo = (on: boolean): number => (on ? 1152994 : 1152995);
const potionWords = (rules: Rules): string =>
  rules.potions === 'all' ? 'ALL OK' : rules.potions === 'none' ? 'NONE' : 'NO HEALING';
/** A session's rules, row by row, in the order the game lists them. */
function ruleRows(rules: Rules, arena: string): RuleRow[] {
  return [
    { label: 1115780, value: { words: String(rules.entries) }, key: 'entries' }, // Maximum Entries
    { label: 1116146, value: { cliloc: rules.room === 'public' ? 1116494 : 1116495 }, key: 'room' }, // Room Type
    { label: 1115785, value: { words: arena } }, // Arena
    {
      label: 1115781,
      value: { cliloc: rules.mode === 'survival' ? 1116492 : 1116493 },
      key: 'mode',
    }, // Battle Mode
    { label: 1150173, value: { cliloc: yesNo(rules.ranked) }, key: 'ranked' }, // Ranked
    { label: 1115782, value: { words: `${rules.minutes} minutes` }, key: 'minutes' }, // Time Limit
    { label: 1115783, value: { words: String(rules.petSlots) }, key: 'petSlots' }, // Pet Slots
    { label: 1115784, value: { cliloc: yesNo(rules.ridingFlying) }, key: 'ridingFlying' }, // Riding/Flying
    { label: 1115786, value: { cliloc: yesNo(rules.ranged) }, key: 'ranged' }, // Ranged Weapons
    { label: 1149604, value: { cliloc: yesNo(rules.summons) }, key: 'summons' }, // Summoning Spells
    { label: 1151915, value: { cliloc: yesNo(rules.fields) }, key: 'fields' }, // Field Spells
    { label: 1151916, value: { words: potionWords(rules) }, key: 'potions' }, // Potion
  ];
}
const valueAt = <T>(sheet: Sheet<T>, x: number, y: number, value: RuleValue): Sheet<T> =>
  'cliloc' in value ? label(sheet, x, y, value.cliloc, 170) : words(sheet, x, y, value.words);

/** A yes-or-no question of the arena's: its title and words, and its yes and no (each the client's words). */
function confirmSheet(view: {
  title: number;
  body: number;
  yes: number;
  no: number;
}): Sheet<boolean> {
  const sheet = arenaSheet<boolean>(CONFIRM, 330, 200);
  box(sheet, 8, 8, 314, 20);
  label(sheet, 12, 10, view.title, 300);
  box(sheet, 8, 35, 314, 125);
  sheet.cliloc(12, 38, 306, 118, view.body, WHITE);
  box(sheet, 8, 167, 314, 25);
  sheet.button(10, 170, true, [4023, 4025], { id: 1 });
  label(sheet, 45, 170, view.yes, 120);
  sheet.button(170, 170, false, [4017, 4019], { id: 2 });
  return label(sheet, 205, 170, view.no, 120);
}

type MainPress = 'host' | 'join' | 'booked' | 'stats' | 'rankings' | 'ignore' | 'cancel';
/** Arena Menu - Main: host or join a duel, the booked duels, one's stats, the rankings, and invitations ignored or not. */
function mainSheet(ignoring: boolean): Sheet<MainPress> {
  const sheet = arenaSheet<MainPress>(MENU, 300, 295);
  box(sheet, 8, 8, 284, 27);
  box(sheet, 8, 41, 284, 51);
  box(sheet, 8, 98, 284, 164);
  box(sheet, 8, 268, 284, 20);
  label(sheet, 12, 12, 1115619, 280); // Arena Menu - Main
  sheet.cliloc(12, 47, 274, 40, 1115620, WHITE); // You can host/join a duel or check your duel stats.
  label(sheet, 45, 105, 1115621); // Host a duel
  label(sheet, 45, 130, 1115622); // Join a duel
  label(sheet, 45, 155, 1115925); // See booked duels
  label(sheet, 45, 180, 1115623); // Check your stats
  label(sheet, 45, 205, 1150128); // Check arena rankings
  label(sheet, 45, 230, ignoring ? 1116155 : 1116156); // Ignore duel invite (ON) / (OFF)
  const choices: readonly MainPress[] = ['host', 'join', 'booked', 'stats', 'rankings', 'ignore'];
  choices.forEach((one, i) => sheet.button(10, 105 + i * 25, one, [4023, 4024], { id: i + 1 }));
  sheet.button(8, 268, 'cancel', [4017, 4019], { id: 7 });
  return label(sheet, 42, 268, 1150300, 150); // CANCEL
}

type RulesPress = 'back' | 'ok' | { rule: keyof Rules };
/** Arena Menu - Rules, as the host sets them: each rule a button that turns it to its next. */
function rulesSheet(rows: readonly RuleRow[]): Sheet<RulesPress> {
  const sheet = arenaSheet<RulesPress>(MENU, 315, 385);
  box(sheet, 8, 8, 299, 27);
  box(sheet, 8, 40, 200, 312);
  box(sheet, 210, 40, 97, 312);
  box(sheet, 8, 358, 299, 20);
  label(sheet, 12, 12, 1115787, 290); // Arena Menu - Rules
  rows.forEach((row, i) => {
    const y = 47 + i * 25;
    if (row.key)
      sheet.button(10, y, { rule: row.key }, [4005, 4007], { id: RULE_BUTTONS[row.key] });
    label(sheet, 45, y, row.label, 170);
    valueAt(sheet, 220, y, row.value);
  });
  sheet.button(8, 358, 'back', [4014, 4016], { id: 99 });
  label(sheet, 45, 358, 1150154, 100); // BACK
  sheet.button(225, 358, 'ok', [4023, 4025], { id: 50 });
  return words(sheet, 260, 358, 'OK', 60);
}

/** A session's rules, to look at. */
function rulesShownSheet(rows: readonly RuleRow[]): Sheet<'back'> {
  const sheet = arenaSheet<'back'>(MENU, 315, 385);
  box(sheet, 8, 8, 299, 27);
  box(sheet, 8, 40, 299, 312);
  box(sheet, 8, 358, 299, 20);
  label(sheet, 12, 10, 1115787, 290); // Arena Menu - Rules
  rows.forEach((row, i) => {
    label(sheet, 20, 47 + i * 25, row.label, 170);
    valueAt(sheet, 193, 47 + i * 25, row.value);
  });
  sheet.button(8, 358, 'back', [4014, 4016], { id: 99 });
  return label(sheet, 45, 358, 1150154, 100); // BACK
}

/** A duellist as the windows list them: their name, in their side's hue. */
export interface Duellist {
  name: string;
  hue: number;
}
type QueuePress =
  | 'start'
  | 'cancel duel'
  | 'invite'
  | 'booked'
  | 'rules'
  | 'close'
  | { stats: number }
  | { ban: number }
  | { swap: number };

/**
 * Arena Menu - Queuing: what may be done with the session, and its
 * duellists, each with their stats (and, for the host, banned or moved to
 * the other side).
 */
function queueSheet(view: {
  host: boolean;
  team: boolean;
  duellists: readonly Duellist[];
}): Sheet<QueuePress> {
  const width = view.duellists.length > 5 ? 400 : 300;
  const sheet = arenaSheet<QueuePress>(MENU, width, 377);
  box(sheet, 8, 8, width - 16, 25);
  label(sheet, 12, 10, 1115624, width - 20); // Arena Menu - Queuing
  box(sheet, 8, 40, width - 16, 133);
  box(sheet, 8, 180, width - 16, 25);
  label(sheet, 12, 183, view.team ? 1116392 : 1115763, width - 20); // Team: Order (Blue) / Chaos (Red) : Participant list
  box(sheet, 8, 212, width - 16, 130);
  box(sheet, 8, 350, width - 16, 20);
  const choices: readonly QueuePress[] = ['start', 'cancel duel', 'invite', 'booked', 'rules'];
  choices.forEach((one, i) => sheet.button(10, 45 + i * 25, one, [4023, 4025], { id: i + 1 }));
  label(sheet, 45, 45, 1115625, 150); // Start the duel
  label(sheet, 45, 70, 1115626, 150); // Cancel the duel
  label(sheet, 45, 95, 1116147, 150); // Invite a duelist
  label(sheet, 45, 120, 1115925, 150); // See booked duels
  label(sheet, 45, 145, 1153084, 150); // See the rules
  let y = 215;
  view.duellists.forEach((one, i) => {
    let x = i >= 5 ? 210 : 10;
    if (i === 5) y = 215;
    sheet.button(x, y, { stats: i }, [4011, 4013], { id: 50 + i });
    x += 37;
    if (view.host) {
      sheet.button(x, y, { ban: i }, [4017, 4019], { id: 100 + i });
      x += 37;
      if (view.team) {
        sheet.button(x, y, { swap: i }, [4026, 4029], { id: 200 + i });
        x += 37;
      }
    }
    sheet.text(x, y, one.name, one.hue);
    y += 25;
  });
  sheet.button(8, 349, 'close', [4017, 4019], { id: 9 });
  return label(sheet, 45, 349, 1150300, 120); // CANCEL
}

/** A session open to join: how many of how many, and its host; whether this one may join it. */
export interface OpenSession {
  count: string;
  host: string;
  joinable: boolean;
}
/** Arena Menu - Entry: the sessions open to join, ten at the most. */
function entrySheet(sessions: readonly OpenSession[]): Sheet<'back' | { duel: number }> {
  const sheet = arenaSheet<'back' | { duel: number }>(MENU, 310, 365);
  box(sheet, 8, 8, 294, 25);
  label(sheet, 12, 11, 1115842, 290); // Arena Menu - Entry
  box(sheet, 8, 40, 294, 290);
  label(sheet, 10, 42, 1115848, 200); // Host Player
  sessions.slice(0, 10).forEach((one, i) => {
    const y = 70 + i * 25;
    if (one.joinable) sheet.button(10, y, { duel: i }, [4005, 4007], { id: 1 + i });
    sheet.text(54, y, one.count, 0x480).text(103, y, one.host, 0x480);
  });
  sheet.button(8, 337, 'back', [4014, 4016], { id: 99 });
  return label(sheet, 45, 337, 1150154, 100); // BACK
}

/** Arena Menu - Details: a session's duellists and rules, to enter (joining, or invited) or to look at as its gate opens. */
function detailsSheet(view: {
  duellists: readonly Duellist[];
  rules: readonly RuleRow[];
  why: 'joining' | 'invited' | 'details';
}): Sheet<'back' | 'entry'> {
  const sheet = arenaSheet<'back' | 'entry'>(MENU, 500, 460);
  box(sheet, 8, 8, 484, 25);
  label(sheet, 12, 10, 1115872, 480); // Arena Menu - Details
  box(sheet, 8, 38, 200, 365);
  box(sheet, 212, 38, 280, 365);
  label(sheet, 12, 40, 1115763, 190); // Participant List
  label(sheet, 216, 40, 1115818, 270); // Rules
  view.duellists.forEach((one, i) => sheet.text(15, 80 + i * 25, one.name, one.hue));
  view.rules.forEach((row, i) => {
    label(sheet, 220, 80 + i * 25, row.label, 170);
    valueAt(sheet, 395, 80 + i * 25, row.value);
  });
  if (view.why === 'details') return sheet.cliloc(20, 412, 460, 40, 1115874, 0x7d06); // The arena gate has opened near the arena stone...
  sheet.button(8, 433, 'back', [4014, 4016], { id: 99 });
  label(sheet, 45, 433, view.why === 'invited' ? 1150300 : 1150154, 100); // CANCEL : BACK
  sheet.button(407, 433, 'entry', [4023, 4025], { id: 1 });
  return label(sheet, 442, 433, 1115873, 60); // ENTRY
}

/** Arena Menu - Booking Status: the duels booked, by arena and host, eleven at the most. */
function bookedSheet(booked: readonly { arena: string; host: string }[]): Sheet<'back'> {
  const sheet = arenaSheet<'back'>(MENU, 310, 370);
  box(sheet, 8, 8, 294, 25);
  label(sheet, 12, 12, 1115926, 290); // Arena Menu - Booking Status
  box(sheet, 8, 40, 294, 295);
  label(sheet, 10, 42, 1115785, 90); // Arena
  label(sheet, 106, 42, 1115848, 200); // Host Player
  booked
    .slice(0, 11)
    .forEach((one, i) =>
      sheet.text(15, 70 + i * 25, one.arena, 0x480).text(106, 70 + i * 25, one.host, 0x480),
    );
  sheet.button(8, 343, 'back', [4014, 4016], { id: 99 });
  return label(sheet, 45, 343, 1150154, 100); // BACK
}

/** What Arena Menu - Stats shows of someone. */
export interface StatsView {
  name: string;
  /** Their reward title: the client's words (`#n`) or the script's. */
  title: string;
  survival: readonly number[];
  team: readonly number[];
  /** The latest five, as wins and losses: W-L-W. */
  latest: string;
  kills: number;
  deaths: number;
  /** Each fight of theirs, latest first: when, killed or killed by, and whom. */
  record: readonly { date: string; killedBy: boolean; opponent: string }[];
  /** Whether the one looking keeps their own stats open. */
  open: boolean;
}
/** Arena Menu - Stats: wins, losses and draws of each kind, the latest, kills and deaths, and the record. */
function statsSheet(view: StatsView): Sheet<'back' | 'open'> {
  const sheet = arenaSheet<'back' | 'open'>(MENU, 580, 440);
  box(sheet, 8, 8, 564, 50);
  label(sheet, 12, 12, 1115976, 560); // Arena Menu - Stats
  label(sheet, 12, 32, 1149602, 560, `${view.name}\t${view.title}`);
  box(sheet, 8, 64, 222, 340);
  box(sheet, 232, 64, 340, 340);
  label(sheet, 12, 66, 1115983, 218); // Stats - Survival
  label(sheet, 15, 100, 1115977, 100); // Wins
  label(sheet, 15, 125, 1115978, 100); // Losses
  label(sheet, 15, 150, 1115979, 100); // Draws
  label(sheet, 12, 182, 1116485, 218); // Stats - Team Battle
  label(sheet, 15, 215, 1115977, 100);
  label(sheet, 15, 240, 1115978, 100);
  label(sheet, 15, 265, 1115979, 100);
  label(sheet, 15, 298, 1116486, 218); // Stats - Others
  label(sheet, 15, 330, 1115980, 100); // Latest Stats
  label(sheet, 15, 355, 1115981, 100); // Kills
  label(sheet, 15, 380, 1115982, 100); // Deaths
  label(sheet, 236, 66, 1115984, 330); // Kill/Death Stats
  [view.survival, view.team].forEach((counts, kind) =>
    counts.forEach((n, i) => sheet.text(128, (kind ? 215 : 100) + i * 25, String(n), 0x480)),
  );
  sheet
    .text(128, 330, view.latest, 0x480)
    .text(128, 355, String(view.kills), 0x480)
    .text(128, 380, String(view.deaths), 0x480);
  view.record.forEach((one, i) => {
    const y = 103 + i * 25;
    sheet.text(237, y, one.date, 0x480);
    label(sheet, 340, y, one.killedBy ? 1115987 : 1115986, 80); // KILLED BY : KILLED
    sheet.text(429, y, one.opponent, 0x480);
  });
  sheet.button(8, 412, 'back', [4014, 4016], { id: 99 });
  label(sheet, 45, 412, 1150154, 100); // BACK
  sheet.button(408, 412, 'open', [4014, 4016], { id: 1 });
  return label(sheet, 442, 412, view.open ? 1149594 : 1149595, 130); // OPEN STATS (ON) / (OFF)
}

type RankingsPress = 'top' | 'mine' | 'view' | 'next' | 'previous' | 'back';
/** Arena Menu - Survival or Team Rankings: ten to a page (the one looking lit), the pages turned by the arrows, and the other kind's. */
function rankingsSheet(view: {
  mode: Mode;
  rows: readonly { rank: number; name: string; rating: number; mine: boolean }[];
  /** Whether there is a page before this one, and one after. */
  previous?: boolean;
  next?: boolean;
}): Sheet<RankingsPress> {
  const sheet = arenaSheet<RankingsPress>(MENU, 520, 395);
  const team = view.mode === 'team';
  box(sheet, 8, 8, 504, 25);
  label(sheet, 12, 12, team ? 1150130 : 1150131, 500); // Arena Menu - Survival Rankings : Team Rankings
  box(sheet, 8, 38, 504, 322);
  sheet.button(10, 42, 'top', [4005, 4007], { id: 1 });
  label(sheet, 45, 42, 1150159, 100); // TOP RANKING
  sheet.button(143, 42, 'mine', [4005, 4007], { id: 2 });
  label(sheet, 178, 42, 1150160, 100); // MY RANKING
  sheet.button(278, 42, 'view', [4005, 4007], { id: 3 });
  label(sheet, 313, 42, team ? 1150133 : 1150132, 190); // VIEW TEAM RANKINGS / VIEW SURVIVAL RANKINGS
  label(sheet, 10, 70, 1150170, 50); // RANK
  label(sheet, 60, 70, 1150171, 50); // NAME
  label(sheet, 435, 70, 1150172, 75); // RATING
  view.rows.forEach((one, i) => {
    const y = 95 + i * 25;
    const hue = one.mine ? 0x35 : 0x480;
    sheet
      .text(10, y, String(one.rank), hue)
      .text(60, y, one.name, hue)
      .text(435, y, String(one.rating), hue);
  });
  if (view.next) sheet.button(462, 367, 'next', [4005, 4007], { id: 4 });
  if (view.previous) sheet.button(428, 367, 'previous', [4014, 4016], { id: 5 });
  sheet.button(8, 367, 'back', [4014, 4016], { id: 99 });
  return label(sheet, 45, 367, 1150154, 100); // BACK
}

/** Arena Menu - Results: the winner (a side, a duellist, or a draw) and who killed whom. */
function resultsSheet(view: {
  winner: string;
  kills: readonly { victim: string; killer: string }[];
}): Sheet<'close'> {
  const sheet = arenaSheet<'close'>(MENU, 371, 370);
  box(sheet, 8, 8, 355, 25);
  label(sheet, 12, 10, 1115990, 350); // Arena Menu - Results
  box(sheet, 8, 40, 355, 295);
  label(sheet, 100, view.winner === '#1116483' ? 75 : 50, 1153207, 250, view.winner); // Winner: ~1_VAL~
  view.kills.forEach((one, i) => {
    sheet.text(20, 100 + i * 25, one.victim, 0x480);
    label(sheet, 158, 100 + i * 25, 1115986, 100); // KILLED
    sheet.text(260, 100 + i * 25, one.killer, 0x480);
  });
  sheet.button(8, 343, 'close', [4017, 4019], { id: 1 });
  return label(sheet, 42, 343, 1150300, 150); // CANCEL
}

const SAMPLE_RULES = ruleRows(DEFAULT_RULES, 'Haven');
const SAMPLE_DUELLISTS: Duellist[] = [
  { name: sample.name(4), hue: 487 },
  { name: sample.name(5), hue: 37 },
  { name: sample.name(6), hue: 487 },
];
previews(
  'arena',
  {
    main: {
      draw: () => mainSheet(false),
      leads: {
        host: 'rules',
        join: 'entry',
        booked: 'booked',
        stats: 'stats',
        rankings: 'rankings',
      },
    },
    rules: { draw: () => rulesSheet(SAMPLE_RULES), leads: { ok: 'queuing', back: 'main' } },
    queuing: {
      draw: () => queueSheet({ host: true, team: true, duellists: SAMPLE_DUELLISTS }),
      leads: (pressed) =>
        pressed === 'rules'
          ? 'the rules'
          : pressed === 'booked'
            ? 'booked'
            : pressed === 'cancel duel'
              ? { window: 'arena question', preview: 'cancel the duel' }
              : typeof pressed === 'object' && pressed !== null && 'ban' in pressed
                ? { window: 'arena question', preview: 'ban' }
                : undefined,
    },
    'queuing, survival of seven': () =>
      queueSheet({
        host: false,
        team: false,
        duellists: sample.names(7).map((name) => ({ name, hue: 0x480 })),
      }),
    'the rules': () => rulesShownSheet(SAMPLE_RULES),
    entry: {
      draw: () =>
        entrySheet([
          { count: '1/2', host: sample.name(4), joinable: true },
          { count: '3/8', host: sample.name(7), joinable: false },
        ]),
      leads: (pressed) => (typeof pressed === 'object' ? 'joining' : undefined),
    },
    joining: () =>
      detailsSheet({ duellists: SAMPLE_DUELLISTS, rules: SAMPLE_RULES, why: 'joining' }),
    invited: () =>
      detailsSheet({ duellists: SAMPLE_DUELLISTS, rules: SAMPLE_RULES, why: 'invited' }),
    'the gate open': () =>
      detailsSheet({ duellists: SAMPLE_DUELLISTS, rules: SAMPLE_RULES, why: 'details' }),
    booked: () =>
      bookedSheet([
        { arena: 'Haven', host: sample.name(4) },
        { arena: 'Vesper', host: sample.name(6) },
      ]),
    stats: () =>
      statsSheet({
        name: sample.name(5),
        title: 'None',
        survival: [3, 1, 0],
        team: [5, 4, 1],
        latest: 'W-L-W',
        kills: 12,
        deaths: 7,
        record: [
          { date: '1/15/2026', killedBy: false, opponent: sample.name(4) },
          { date: '1/14/2026', killedBy: true, opponent: sample.name(6) },
        ],
        open: true,
      }),
    rankings: {
      draw: () =>
        rankingsSheet({
          mode: 'team',
          rows: sample.names(10).map((name, i) => ({
            rank: i + 1,
            name,
            rating: 10200 - i * 40,
            mine: i === 3,
          })),
          next: true,
        }),
      leads: { view: 'survival rankings' },
    },
    'survival rankings': () => rankingsSheet({ mode: 'survival', rows: [] }),
    results: () =>
      resultsSheet({
        winner: '#1116479',
        kills: [
          { victim: sample.name(5), killer: sample.name(4) },
          { victim: sample.name(6), killer: sample.name(4) },
        ],
      }),
    'a draw': () => resultsSheet({ winner: '#1116483', kills: [] }),
  },
  {
    description:
      "High Seas' duelling arenas: the arena stone's menus, from hosting or joining a duel to its results, the stats and the rankings.",
    file: import.meta.url,
  },
);
previews(
  'arena question',
  {
    ban: () => confirmSheet({ title: 1115834, body: 1115835, yes: 1115836, no: 1115837 }),
    'cancel the duel': () =>
      confirmSheet({ title: 1115819, body: 1115820, yes: 1115821, no: 1115822 }),
    'leave the arena': () =>
      confirmSheet({ title: 1115969, body: 1115970, yes: 1006044, no: 1006045 }),
  },
  {
    description:
      "The arenas' yes-or-no questions: a duellist banned, a session cancelled, the arena left by its banner.",
    file: import.meta.url,
  },
);

const NO_HARM = { cliloc: 1001018 }; // You cannot perform negative acts on your target.
const NO_HELP = { cliloc: 1001017 }; // You cannot perform beneficial acts on your target.

type Stage = 'pending' | 'booked' | 'gate' | 'starting' | 'fighting' | 'ended';

interface Duel {
  id: number;
  arena: ArenaDefinition;
  host: number;
  rules: Rules;
  /** In a team battle Order and Chaos; in a survival battle each duellist alone. */
  teams: number[][];
  banned: Set<number>;
  warned: Set<number>;
  stage: Stage;
  /** Game seconds: when a session expires, when the gate's ninety seconds are up, when the fight ends. */
  expires: number;
  deadline: number;
  endsAt: number;
  /** Who came into the arena, and where each starts. */
  entered: Set<number>;
  starts: Map<number, Rect>;
  /** Who killed whom: by the victim's serial, the killer's name. */
  kills: Map<number, string>;
  gate?: number;
  /** The side that won, or null for a draw; undefined until it ends. */
  winner?: number | null;
}

interface Stats {
  survival: [number, number, number];
  team: [number, number, number];
  kills: number;
  deaths: number;
  record: { opponent: string; killedBy: boolean; at: number }[];
  openStats: boolean;
  ignoreInvites: boolean;
  profile?: Partial<Rules>;
}

type Rankings = Record<Mode, Record<string, number>>;
interface Raised {
  stone: number;
  banners: number[];
  spawner: number;
}

export interface DuelView {
  id: number;
  arena: string;
  host: { serial: number; name: string };
  stage: Stage;
  rules: Rules;
  teams: { serial: number; name: string }[][];
  secondsLeft: number | null;
  /** The arena gate, while it stands. */
  gate: number | null;
}
export interface ArenasStatus {
  arenas: {
    key: string;
    name: string;
    map: number;
    open: boolean;
    raised: boolean;
    stone: number | null;
    banners: number;
    manager: boolean;
    duel: DuelView | null;
    pending: DuelView[];
    booked: DuelView[];
    rankings: Record<Mode, { serial: number; name: string; rating: number }[]>;
  }[];
}
export type ArenaAction =
  | { act: 'raise'; arena?: string }
  | { act: 'lower'; arena?: string }
  | { act: 'cancel'; arena: string }
  | { act: 'reset'; arena: string };

export interface Arenas {
  status(): ArenasStatus;
  /** A staff action: words saying what was done, or `{ error }`. */
  staff(action: ArenaAction): string | { error: string };
  /** Whether a spot is on an arena's floor, where no creature of the world's spawns is put (game/creatures/_spawning.ts). */
  keepsSpawnsOff(spot: Spot): boolean;
  useStone(stone: Thing, by: Being): void;
  useBanner(banner: Thing, by: Being): void;
  enterGate(gate: Thing, by: Being): void;
  /** How two players stand in a duel being fought: the same side, the other side, or neither (game/law/crime.ts). */
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  /** The same, to be asked of many who see someone at once: undefined if they are in no duel being fought. */
  relationTo(target: Being): ((viewer: Being) => 'ally' | 'enemy' | undefined) | undefined;
  /** Whether a player is on an arena's guarded ground (game/law/guards.ts). */
  guards(who: Being): boolean;
  /** Whether someone may not ask another into a party: a duellist in a duel they are no part of (game/social/parties.ts). */
  barsInvite(leader: Being, target: Being): boolean;
  statsOf(who: Being): Stats;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const freshStats = (): Stats => ({
  survival: [0, 0, 0],
  team: [0, 0, 0],
  kills: 0,
  deaths: 0,
  record: [],
  openStats: true,
  ignoreInvites: true,
});

export default system(
  'arenas',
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
    on,
    onDeath,
    onArrive,
    onLogin,
    onLogout,
    forbid,
    region,
  }) => {
    const mine = settings({
      sameAddress: {
        label: 'Keep players of one address apart',
        help: 'Whether players connected from the same address may not join each other’s duels, as the arenas had it.',
        type: 'boolean',
        default: true,
      },
    });
    const hs = (): boolean => engine.era.atLeast('hs');
    const mapOpen = (map: number): boolean =>
      engine.maps().some((one) => one.id === map && one.open);
    const pets = (): Pets | undefined => use<Pets>('pets');
    const mounts = (): Mounts | undefined => use<Mounts>('mounts');
    const isYoung = (who: Being): boolean =>
      use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;

    // ---- a player's stats --------------------------------------------------------

    function statsOf(who: Being): Stats {
      const kept = who.saved['arenaStats'] as Partial<Stats> | undefined;
      return { ...freshStats(), ...(kept ?? {}) };
    }
    const saveStats = (who: Being, stats: Stats): void => who.save('arenaStats', stats);
    const totalDuels = (stats: Stats): number =>
      [...stats.survival, ...stats.team].reduce((a, b) => a + b, 0);

    // ---- the duels, by arena --------------------------------------------------------

    interface ArenaState {
      current?: Duel;
      pending: Duel[];
      booked: Duel[];
      blocked: Set<string>;
    }
    const states = new Map<string, ArenaState>(
      ARENAS.map((arena) => [arena.key, { pending: [], booked: [], blocked: lineTiles(arena) }]),
    );
    const stateOf = (arena: ArenaDefinition): ArenaState => states.get(arena.key)!;
    let nextId = 1;

    const raisedOf = (): Record<string, Raised> =>
      store.get<Record<string, Raised>>('raised') ?? {};
    const isRaised = (arena: ArenaDefinition): boolean => raisedOf()[arena.key] !== undefined;
    const arenaOfThing = (thing: Thing): ArenaDefinition | undefined =>
      typeof thing.data['arena'] === 'string' ? arenaNamed(thing.data['arena']) : undefined;

    const participants = (duel: Duel): number[] => duel.teams.flat();
    const teamOf = (duel: Duel, serial: number): number =>
      duel.teams.findIndex((team) => team.includes(serial));
    const allDuels = (): Duel[] =>
      [...states.values()].flatMap((state) => [
        ...(state.current ? [state.current] : []),
        ...state.pending,
        ...state.booked,
      ]);
    const duelOf = (who: Being): Duel | undefined =>
      allDuels().find((duel) => participants(duel).includes(who.serial));
    const tellAll = (duel: Duel, cliloc: number, inArena = false): void => {
      for (const serial of participants(duel)) {
        const who = shard.being(serial);
        if (who && (!inArena || inArenaOf(who, duel.arena))) who.tellCliloc(cliloc);
      }
    };

    /** The arena whose floor someone stands on. */
    function arenaAt(who: { map: number; x: number; y: number }): ArenaDefinition | undefined {
      if (who.map > 1) return undefined;
      return ARENAS.find((arena) => arena.map === who.map && within(arena.floor, who.x, who.y));
    }
    const inArenaOf = (who: Being, arena: ArenaDefinition): boolean => arenaAt(who) === arena;
    /** The duel being fought (or about to be, or just ended) in the arena someone stands in. */
    const duelHere = (who: Being): Duel | undefined => {
      const arena = arenaAt(who);
      return arena ? stateOf(arena).current : undefined;
    };
    const begun = (duel: Duel): boolean =>
      duel.stage === 'gate' || duel.stage === 'starting' || duel.stage === 'fighting';
    const prefight = (duel: Duel): boolean => duel.stage === 'gate' || duel.stage === 'starting';

    // ---- the windows ------------------------------------------------------------------

    /** One of the arena's windows open: the sheet shown, and what a press of it does. */
    interface Shown {
      sheet: Sheet<unknown>;
      then(pressed: unknown): void;
    }
    /** The arena's windows open, of a kind: each player's, drawn from what it shows and answered once. */
    const windowsOpen = () =>
      liveGroup<Shown, unknown>({
        draw: (shown) => shown.sheet,
        answer: (answer, shown) => void shown.then(answer.pressed),
      });
    /** The stone's menus open (the session's window among them), and the questions open. */
    const menus = windowsOpen();
    const questions = windowsOpen();
    /** Shows one of the arena's windows, in place of the one of its kind open (a menu, or a question). */
    function show<T>(who: Being, sheet: Sheet<T>, then: (pressed: T) => void): void {
      (sheet.options.kind === CONFIRM ? questions : menus).show(who, {
        sheet: sheet as Sheet<unknown>,
        then: (pressed) => then(pressed as T),
      });
    }
    const closeMenu = (who: Being): void => menus.close(who);
    /** The arena's stone, for whether one who answers a window is still near it. */
    const nearStone = (who: Being, arena: ArenaDefinition, range = MENU_RANGE): boolean =>
      who.map === arena.map && who.distanceTo({ x: arena.stone.x, y: arena.stone.y }) <= range;

    /** A yes-or-no question (the arena's confirmations): `yes` runs if they agree. */
    function confirm(
      who: Being,
      title: number,
      body: number,
      yesLabel: number,
      noLabel: number,
      yes: () => void,
    ): void {
      show(who, confirmSheet({ title, body, yes: yesLabel, no: noLabel }), (agreed) => {
        if (agreed) yes();
      });
    }
    /** How each duellist of a session is shown: their name, in their side's hue. */
    const duellists = (duel: Duel): Duellist[] =>
      participants(duel).map((serial) => ({
        name: nameOf(serial),
        hue: duel.rules.mode === 'team' ? (duel.teams[0]!.includes(serial) ? 487 : 37) : 0x480,
      }));

    function stoneMenu(who: Being, arena: ArenaDefinition): void {
      const stats = statsOf(who);
      show(who, mainSheet(stats.ignoreInvites), (pressed) => {
        if (!nearStone(who, arena)) return;
        switch (pressed) {
          case 'host':
            if (duelOf(who)) return who.tellCliloc(1116387); // Please wait until the session which you participated is finished completely.
            return rulesMenu(who, arena, rulesFrom(stats.profile));
          case 'join': {
            const open = joinable(arena, who);
            if (open.length === 0) return who.tellCliloc(1115966); // There are no duel sessions available.
            return joinMenu(who, arena);
          }
          case 'booked':
            return bookedMenu(who, arena);
          case 'stats':
            return statsMenu(who, arena, who);
          case 'rankings':
            return rankingsMenu(who, arena, 'team');
          case 'ignore': {
            const now = statsOf(who);
            now.ignoreInvites = !now.ignoreInvites;
            saveStats(who, now);
            who.tellCliloc(now.ignoreInvites ? 1116210 : 1116211); // You are now ignoring invitations. / You are now accepting invitations.
            return stoneMenu(who, arena);
          }
        }
      });
    }

    function rulesMenu(who: Being, arena: ArenaDefinition, rules: Rules): void {
      show(who, rulesSheet(ruleRows(rules, arena.name)), (pressed) => {
        if (!nearStone(who, arena)) return;
        if (pressed === 'back') return stoneMenu(who, arena);
        if (typeof pressed === 'object')
          return rulesMenu(who, arena, nextRule(rules, pressed.rule));
        if (pressed !== 'ok') return;
        if (duelOf(who)) return who.tellCliloc(1116387); // Please wait until the session which you participated is finished completely.
        const duel = createDuel(who, arena, rules);
        const stats = statsOf(who);
        stats.profile = rules;
        saveStats(who, stats);
        who.tellCliloc(1115800); // You have created a new duel session.
        pendingMenu(who, duel);
      });
    }

    function createDuel(host: Being, arena: ArenaDefinition, rules: Rules): Duel {
      const duel: Duel = {
        id: nextId++,
        arena,
        host: host.serial,
        rules,
        teams: [[host.serial], []],
        banned: new Set(),
        warned: new Set(),
        stage: 'pending',
        expires: engine.now() + PENDING_SECONDS,
        deadline: 0,
        endsAt: 0,
        entered: new Set(),
        starts: new Map(),
        kills: new Map(),
      };
      stateOf(arena).pending.push(duel);
      return duel;
    }

    const isPending = (duel: Duel): boolean => stateOf(duel.arena).pending.includes(duel);
    const sameAddress = (a: Being, b: Being): boolean =>
      mine.sameAddress &&
      !a.isStaff &&
      !b.isStaff &&
      a.address !== undefined &&
      a.address === b.address;
    const hasSameAddress = (who: Being, duel: Duel): boolean =>
      participants(duel).some((serial) => {
        const other = shard.being(serial);
        return other !== undefined && !other.is(who) && sameAddress(who, other);
      });
    const joinable = (arena: ArenaDefinition, who: Being): Duel[] =>
      stateOf(arena).pending.filter(
        (duel) =>
          duel.rules.room === 'public' &&
          participants(duel).length < duel.rules.entries &&
          !duel.banned.has(who.serial),
      );
    const nameOf = (serial: number): string => shard.nameOf(serial) ?? 'Unknown';

    function pendingMenu(who: Being, duel: Duel): void {
      const list = participants(duel);
      const isHost = duel.host === who.serial;
      const view = { host: isHost, team: duel.rules.mode === 'team', duellists: duellists(duel) };
      show(who, queueSheet(view), (pressed) => {
        if (pressed === 'close') return;
        if (!isPending(duel)) return who.tellCliloc(1115957); // This session has expired. Please create a new session and try again.
        if (typeof pressed === 'object') return pressedOn(pressed);
        switch (pressed) {
          case 'start':
            if (!isHost) return who.tellCliloc(1115949); // Only the session's host may use this function.
            if (list.length < 2) return who.tellCliloc(1115958); // To start a duel, you will need to gather more players/participants.
            return book(duel);
          case 'cancel duel':
            return confirm(who, 1115819, 1115820, 1115821, 1115822, () => {
              if (!isPending(duel)) return who.tellCliloc(1115957);
              if (duel.host === who.serial) closeSession(duel, true);
              else removeFromSession(duel, who.serial, false);
            });
          case 'invite':
            if (!isHost) return who.tellCliloc(1115949);
            return invite(who, duel);
          case 'booked':
            return bookedMenu(who, duel.arena);
          case 'rules':
            return rulesShown(who, duel);
        }
      });
      /** A duellist's own buttons: their stats; for the host, banned or moved to the other side. */
      function pressedOn(pressed: { stats: number } | { ban: number } | { swap: number }): void {
        if ('stats' in pressed) {
          const chosen = list[pressed.stats];
          const other = chosen !== undefined ? shard.being(chosen) : undefined;
          return other ? statsMenu(who, duel.arena, other) : pendingMenu(who, duel);
        }
        if (!isHost) return;
        if ('ban' in pressed) {
          const chosen = list[pressed.ban];
          if (chosen === undefined) return;
          if (chosen === who.serial) {
            who.tellCliloc(1115838); // You cannot ban yourself!
            return pendingMenu(who, duel);
          }
          return confirm(who, 1115834, 1115835, 1115836, 1115837, () => {
            if (!isPending(duel)) return who.tellCliloc(1115957);
            removeFromSession(duel, chosen, true);
          });
        }
        const chosen = list[pressed.swap];
        if (chosen === undefined) return;
        if (swapSides(duel, chosen)) shard.being(chosen)?.tellCliloc(1116462); // The host player has moved you to another team.
        return refreshSession(duel);
      }
    }

    /** Shows the session's window afresh to everyone in it who has it open. */
    function refreshSession(duel: Duel): void {
      for (const serial of participants(duel)) {
        const who = shard.being(serial);
        if (who && menus.windowOf(who)) pendingMenu(who, duel);
      }
    }

    function rulesShown(who: Being, duel: Duel): void {
      show(who, rulesShownSheet(ruleRows(duel.rules, duel.arena.name)), (pressed) => {
        if (pressed === 'back' && isPending(duel)) pendingMenu(who, duel);
      });
    }

    function invite(host: Being, duel: Duel): void {
      host.pickThen(
        (picked) => {
          if (!isPending(duel)) return host.tellCliloc(1115957);
          const target = picked?.being;
          if (!target?.isPlayer) {
            host.tellCliloc(503348); // You can only do this to players.
            return pendingMenu(host, duel);
          }
          const stats = statsOf(target);
          if (participants(duel).length >= duel.rules.entries)
            host.tellCliloc(1115954); // This session is already full.
          else if (target.dead)
            host.tellCliloc(1116148); // You cannot invite dead players.
          else if (isYoung(target))
            host.tellCliloc(1116154); // You cannot invite young players.
          else if (stats.ignoreInvites)
            host.tellCliloc(1116157); // The player is not accepting invitations.
          else if (participants(duel).includes(target.serial) || duelOf(target))
            host.tellCliloc(1116150); // The player has already joined in the session.
          else if (duel.banned.has(target.serial))
            host.tellCliloc(1116151); // You have already banned the player once.
          else if (!nearStone(target, duel.arena, INVITE_RANGE))
            host.tellCliloc(1116149); // The targeted player is too far away from the arena stone.
          else if (sameAddress(host, target)) host.tellCliloc(1116150);
          else if (!target.is(host)) {
            host.tellCliloc(1116152); // You have sent the invitation to the player.
            target.tellCliloc(1116212); // You have been invited to a duel.  Select the "OK" button to join this duel.
            offerMenu(target, duel, 'invited');
          }
          pendingMenu(host, duel);
        },
        undefined,
        { ground: false },
      );
    }

    function joinMenu(who: Being, arena: ArenaDefinition): void {
      const list = joinable(arena, who);
      const sessions = list.map((duel) => ({
        count: `${participants(duel).length}/${duel.rules.entries}`,
        host: nameOf(duel.host),
        joinable: !hasSameAddress(who, duel),
      }));
      show(who, entrySheet(sessions), (pressed) => {
        if (!nearStone(who, arena)) return;
        if (pressed === 'back') return stoneMenu(who, arena);
        const duel = list[pressed.duel];
        if (!duel) return;
        if (!isPending(duel)) return who.tellCliloc(1115957); // This session has expired. Please create a new session and try again.
        offerMenu(who, duel, 'joining');
      });
    }

    /** A session's details and rules: to enter it (joining from the list, or invited), or to look at before a duel begins. */
    function offerMenu(who: Being, duel: Duel, why: 'joining' | 'invited' | 'details'): void {
      const view = {
        duellists: duellists(duel),
        rules: ruleRows(duel.rules, duel.arena.name),
        why,
      };
      show(who, detailsSheet(view), (pressed) => {
        if (pressed === 'back' && why === 'joining') {
          if (joinable(duel.arena, who).length > 0) joinMenu(who, duel.arena);
          return;
        }
        if (pressed === 'entry') tryJoin(who, duel);
      });
    }

    function tryJoin(who: Being, duel: Duel): void {
      if (participants(duel).length >= duel.rules.entries) return who.tellCliloc(1115954); // This session is already full.
      if (duel.stage !== 'pending') return who.tellCliloc(1115953); // This session has already been closed.
      if (!isPending(duel)) return who.tellCliloc(1115957); // This session has expired. Please create a new session and try again.
      if (who.map !== duel.arena.map) return who.tellCliloc(1115959); // You need to return to the facet that you opened the session on to start this duel.
      if (duelOf(who) || duel.banned.has(who.serial) || hasSameAddress(who, duel))
        return who.tellCliloc(1116387);
      if (isYoung(who)) return who.tellCliloc(1116002); // Young players and Trial Account users may not participate in duels.
      tellAll(duel, 1115956); // A new duelist has joined your session!
      who.tellCliloc(1115955); // You have joined the session.
      if (duel.rules.mode === 'team') {
        const [order, chaos] = duel.teams as [number[], number[]];
        (order.length > chaos.length ? chaos : order).push(who.serial);
      } else {
        const last = duel.teams[duel.teams.length - 1]!;
        if (last.length === 0) last.push(who.serial);
        else duel.teams.push([who.serial]);
      }
      refreshSession(duel);
      pendingMenu(who, duel);
    }

    function swapSides(duel: Duel, serial: number): boolean {
      if (duel.stage !== 'pending' || duel.rules.mode !== 'team') return false;
      const [order, chaos] = duel.teams as [number[], number[]];
      if (order.includes(serial)) {
        order.splice(order.indexOf(serial), 1);
        chaos.push(serial);
        return true;
      }
      if (chaos.includes(serial)) {
        chaos.splice(chaos.indexOf(serial), 1);
        order.push(serial);
        return true;
      }
      return false;
    }

    function removeFromSession(duel: Duel, serial: number, ban: boolean): void {
      const index = teamOf(duel, serial);
      if (index < 0) return;
      const team = duel.teams[index]!;
      team.splice(team.indexOf(serial), 1);
      // A survival duellist's own side goes with them; Order and Chaos stay.
      if (team.length === 0 && duel.rules.mode === 'survival' && index > 1)
        duel.teams.splice(index, 1);
      const gone = shard.being(serial);
      if (gone) closeMenu(gone);
      if (ban) {
        duel.banned.add(serial);
        shard.being(duel.host)?.tellCliloc(1115951); // You have banned the specified participant.
        gone?.tell('You have been banned from the session by the host player.');
      } else {
        gone?.tellCliloc(1115948); // One of the participants has left your duel session.
        tellAll(duel, 1115948);
      }
      // The host gone, the session is no more.
      if (serial === duel.host) return closeSession(duel, true);
      refreshSession(duel);
    }

    function closeSession(duel: Duel, cancelled: boolean): void {
      const state = stateOf(duel.arena);
      state.pending = state.pending.filter((one) => one !== duel);
      state.booked = state.booked.filter((one) => one !== duel);
      if (cancelled) tellAll(duel, 1115947); // The session owner has canceled the duel.
      for (const serial of participants(duel)) {
        const who = shard.being(serial);
        if (who) closeMenu(who);
      }
      duel.teams = [[], []];
    }

    function bookedMenu(who: Being, arena: ArenaDefinition): void {
      const booked = [...states.values()]
        .flatMap((state) => state.booked)
        .map((duel) => ({ arena: duel.arena.name, host: nameOf(duel.host) }));
      show(who, bookedSheet(booked), (pressed) => {
        if (pressed !== 'back' || !nearStone(who, arena)) return;
        const duel = stateOf(arena).pending.find((one) => participants(one).includes(who.serial));
        if (duel) pendingMenu(who, duel);
        else stoneMenu(who, arena);
      });
    }

    function statsMenu(who: Being, arena: ArenaDefinition, of: Being): void {
      const stats = statsOf(of);
      if (!of.is(who) && !stats.openStats && !who.isStaff) {
        who.tell(`${of.name} keeps their arena stats to themselves.`);
        return stoneMenu(who, arena);
      }
      const title =
        typeof of.saved['rewardTitle'] === 'number'
          ? `#${of.saved['rewardTitle']}`
          : typeof of.saved['rewardTitle'] === 'string'
            ? of.saved['rewardTitle']
            : 'None';
      const latest = stats.record
        .slice(-5)
        .reverse()
        .map((one) => (one.killedBy ? 'L' : 'W'))
        .join('-');
      const view: StatsView = {
        name: of.name,
        title,
        survival: stats.survival,
        team: stats.team,
        latest,
        kills: stats.kills,
        deaths: stats.deaths,
        record: [...stats.record].reverse().map((one) => ({
          date: new Date(one.at).toLocaleDateString('en-US'),
          killedBy: Boolean(one.killedBy),
          opponent: one.opponent,
        })),
        open: statsOf(who).openStats,
      };
      show(who, statsSheet(view), (pressed) => {
        if (pressed === 'open') {
          const own = statsOf(who);
          own.openStats = !own.openStats;
          saveStats(who, own);
          who.tellCliloc(own.openStats ? 1149597 : 1149598); // You set your stats to the open mode... / closed mode...
          return statsMenu(who, arena, of);
        }
        if (pressed !== 'back' || !nearStone(who, arena)) return;
        const duel = stateOf(arena).pending.find((one) => participants(one).includes(who.serial));
        if (duel) pendingMenu(who, duel);
        else stoneMenu(who, arena);
      });
    }

    // ---- rankings -------------------------------------------------------------------------

    const rankingsOf = (arena: ArenaDefinition): Rankings =>
      store.get<Rankings>(`rankings:${arena.key}`) ?? { team: {}, survival: {} };
    const ranked = (
      arena: ArenaDefinition,
      mode: Mode,
    ): { serial: number; name: string; rating: number }[] =>
      Object.entries(rankingsOf(arena)[mode])
        .map(([serial, rating]) => ({
          serial: Number(serial),
          name: nameOf(Number(serial)),
          rating,
        }))
        .sort((a, b) => b.rating - a.rating);

    /** The rankings, ten to a page: from the top, the page the one looking is on (MY RANKING), and on or back a page. */
    function rankingsMenu(who: Being, arena: ArenaDefinition, mode: Mode, page = 0): void {
      const list = ranked(arena, mode);
      const pages = Math.max(1, Math.ceil(list.length / 10));
      const at = Math.max(0, Math.min(page, pages - 1));
      const first = at * 10;
      const rows = list.slice(first, first + 10).map((one, i) => ({
        rank: first + i + 1,
        name: one.name,
        rating: one.rating,
        mine: one.serial === who.serial,
      }));
      const sheet = rankingsSheet({ mode, rows, previous: at > 0, next: at < pages - 1 });
      show(who, sheet, (pressed) => {
        if (pressed === 'view')
          return rankingsMenu(who, arena, mode === 'team' ? 'survival' : 'team');
        if (pressed === 'top') return rankingsMenu(who, arena, mode, 0);
        if (pressed === 'mine') {
          const mine = ranked(arena, mode).findIndex((one) => one.serial === who.serial);
          return rankingsMenu(who, arena, mode, mine >= 0 ? Math.floor(mine / 10) : at);
        }
        if (pressed === 'next') return rankingsMenu(who, arena, mode, at + 1);
        if (pressed === 'previous') return rankingsMenu(who, arena, mode, at - 1);
        if (pressed === 'back' && nearStone(who, arena)) stoneMenu(who, arena);
      });
    }

    function recordRankings(duel: Duel): void {
      if (duel.winner === null || duel.winner === undefined) return;
      const all = rankingsOf(duel.arena);
      const table = all[duel.rules.mode];
      for (const serial of duel.entered) {
        const rating = table[String(serial)] ?? START_RATING;
        table[String(serial)] =
          rating + (teamOf(duel, serial) === duel.winner ? RATING_STEP : -RATING_STEP);
      }
      store.set(`rankings:${duel.arena.key}`, all);
    }

    function resultsMenu(who: Being, duel: Duel): void {
      const winner =
        duel.winner === null || duel.winner === undefined
          ? '#1116483' // DRAW
          : duel.rules.mode === 'team'
            ? duel.winner === 0
              ? '#1116479' // Order Team (Blue)
              : '#1116480' // Chaos Team (Red)
            : nameOf(duel.teams[duel.winner]?.[0] ?? 0);
      const kills = [...duel.kills].map(([victim, killer]) => ({
        victim: nameOf(victim),
        killer,
      }));
      show(who, resultsSheet({ winner, kills }), () => {});
    }

    // ---- the duel itself --------------------------------------------------------------------

    function book(duel: Duel): void {
      const state = stateOf(duel.arena);
      state.pending = state.pending.filter((one) => one !== duel);
      if (!state.current && state.booked.length === 0) {
        state.current = duel;
        openGate(duel);
      } else {
        duel.stage = 'booked';
        state.booked.push(duel);
        tellAll(duel, 1115960); // There are currently no open arenas. Your duel session has been added to the booking queue.
      }
    }

    function openGate(duel: Duel): void {
      const { arena } = duel;
      // The first of each of the first two sides start in the two end corners; the rest in turn.
      const starts = new Map<number, Rect>();
      const first = [duel.teams[0]?.[0], duel.teams[1]?.[0]];
      first.forEach((serial, i) => serial !== undefined && starts.set(serial, arena.starts[i]!));
      for (const serial of participants(duel))
        if (!starts.has(serial))
          starts.set(serial, arena.starts[starts.size % arena.starts.length]!);
      duel.starts = starts;
      const spot = { map: arena.map, ...arena.gate };
      const gate = shard.create('arena gate', spot);
      if (gate) {
        gate.place(spot);
        gate.setFixed(true);
        gate.set('duel', duel.id);
        gate.set('arena', arena.key);
        duel.gate = gate.serial;
      }
      for (const dz of [10, 20, 30, 40, 50])
        engine.sparkle({ ...spot, z: arena.gate.z + dz }, 0x1aa1, 0);
      engine.sparkle(spot, 0x3728, 0x20e);
      duel.stage = 'gate';
      duel.deadline = engine.now() + GATE_SECONDS;
      tellAll(duel, 1115875); // The arena gate has opened near the arena stone. You have ninety seconds to use the gate or you will be removed from this duel.
      for (const serial of participants(duel)) {
        const who = shard.being(serial);
        if (who) offerMenu(who, duel, 'details');
      }
    }

    function enterGate(gate: Thing, by: Being): void {
      const arena = arenaOfThing(gate);
      const duel = arena ? stateOf(arena).current : undefined;
      if (!duel || duel.id !== gate.data['duel'] || duel.stage !== 'gate') return;
      if (!by.isPlayer || by.dead || !participants(duel).includes(by.serial)) return;
      if (duel.entered.has(by.serial) && inArenaOf(by, duel.arena)) return;
      const at = gate.spot;
      if (!at || by.distanceTo(at) > 1) return;
      if (isYoung(by)) return by.tellCliloc(1149696); // As a young player, you may not enter this area.
      if ((pets()?.handsFull(by) ?? 0) > duel.rules.petSlots) return by.tellCliloc(1115974); // You currently exceed the maximum number of pet slots for this duel. Please stable your pet(s) with the arena manager before proceeding.
      const from: Spot = { map: by.map, x: by.x, y: by.y, z: by.z };
      const rect = duel.starts.get(by.serial) ?? duel.arena.starts[0]!;
      const to = spotIn(duel.arena, rect);
      engine.sparkle(from, 0x3728, 0);
      engine.teleport(by, to);
      pets()?.bringAlong(by, from);
      by.breakCasting();
      by.dismissCursor();
      engine.sparkle(to, 0x3728, 0);
      by.sound(0x1fe);
      duel.entered.add(by.serial);
      if (
        participants(duel).every((serial) => {
          const one = shard.being(serial);
          return one !== undefined && inArenaOf(one, duel.arena);
        })
      )
        after(ALL_IN_SECONDS, () => duel.stage === 'gate' && beginDuel(duel));
    }

    /** A spot in a corner of an arena, at random. */
    function spotIn(arena: ArenaDefinition, rect: Rect): Spot & { map: number; z: number } {
      const x = rect.x + random(rect.width);
      const y = rect.y + random(rect.height);
      const z = engine.standableZ({ map: arena.map, x, y }) ?? arena.stone.z;
      return { map: arena.map, x, y, z };
    }

    const teamsPresent = (duel: Duel): number[] => [
      ...new Set(
        participants(duel)
          .filter((serial) => {
            const who = shard.being(serial);
            return who !== undefined && inArenaOf(who, duel.arena);
          })
          .map((serial) => teamOf(duel, serial)),
      ),
    ];

    function beginDuel(duel: Duel): void {
      if (duel.stage !== 'gate') return;
      removeGate(duel);
      const present = teamsPresent(duel);
      if (present.length <= 1) {
        if (present.length === 1) tellAll(duel, 1116476, true); // Your duel is about to begin but the opposing team has not came to the arena. This session will be aborted and you will be ejected from the arena.
        return cancelDuel(duel);
      }
      // Whoever did not come in time is no part of it.
      for (const serial of participants(duel)) {
        if (duel.entered.has(serial)) continue;
        const index = teamOf(duel, serial);
        duel.teams[index]!.splice(duel.teams[index]!.indexOf(serial), 1);
      }
      tellAll(duel, 1115964, true); // The duel will start in 5 seconds!
      duel.stage = 'starting';
      after(START_SECONDS, () => {
        if (duel.stage !== 'starting') return;
        for (const line of duel.arena.lines)
          for (let x = line.x; x < line.x + line.width; x++)
            for (let y = line.y; y < line.y + line.height; y++)
              engine.sparkle(
                {
                  map: duel.arena.map,
                  x,
                  y,
                  z: engine.standableZ({ map: duel.arena.map, x, y }) ?? duel.arena.stone.z,
                },
                0x3709,
                0,
              );
        duel.stage = 'fighting';
        duel.endsAt = engine.now() + duel.rules.minutes * 60;
        for (const serial of participants(duel)) shard.being(serial)?.showAfresh();
        shard.emit('duel-started', {
          arena: duel.arena.key,
          mode: duel.rules.mode,
          ranked: duel.rules.ranked,
          duellists: participants(duel).map((serial) => ({ serial, name: nameOf(serial) })),
        });
      });
    }

    function removeGate(duel: Duel): void {
      if (duel.gate !== undefined) shard.thing(duel.gate)?.remove();
      duel.gate = undefined;
    }

    /** Called off before it was fought: everyone put out a little later, nothing counted. */
    function cancelDuel(duel: Duel): void {
      duel.stage = 'ended';
      duel.winner = undefined;
      removeGate(duel);
      after(CANCEL_SECONDS, () => finish(duel, false));
    }

    function endDuel(duel: Duel, winner: number | null): void {
      if (duel.stage !== 'fighting') return;
      duel.stage = 'ended';
      duel.winner = winner;
      for (const serial of participants(duel)) {
        const who = shard.being(serial);
        if (!who) continue;
        resultsMenu(who, duel);
        if (winner !== null && teamOf(duel, serial) === winner)
          who.tellCliloc(1115975); // Congratulations! You have won the duel!
        else if (winner !== null)
          who.tellCliloc(duel.teams[teamOf(duel, serial)]!.length === 1 ? 1116489 : 1116488); // You have lost the duel... : Your team has lost the duel...
        who.showAfresh();
      }
      recordStats(duel);
      if (duel.rules.ranked) recordRankings(duel);
      tellAll(duel, 1115965); // All participants will be ejected from this arena in 40 seconds.
      shard.emit('duel-ended', {
        arena: duel.arena.key,
        mode: duel.rules.mode,
        ranked: duel.rules.ranked,
        draw: winner === null,
        winners:
          winner === null
            ? []
            : (duel.teams[winner] ?? []).map((serial) => ({ serial, name: nameOf(serial) })),
        losers: participants(duel)
          .filter((serial) => winner !== null && teamOf(duel, serial) !== winner)
          .map((serial) => ({ serial, name: nameOf(serial) })),
      });
      after(KICK_SECONDS, () => finish(duel, true));
    }

    /** Results of duels that ended while a duellist was out of the world, by their serial: counted when next they come in. */
    const owedStats = (): Record<string, [Mode, number][]> =>
      store.get<Record<string, [Mode, number][]>>('owedStats') ?? {};

    function recordStats(duel: Duel): void {
      for (const serial of duel.entered) {
        const who = shard.being(serial);
        const column = duel.winner === null ? 2 : teamOf(duel, serial) === duel.winner ? 0 : 1;
        if (!who) {
          // One who left the game in the middle of it is counted all the same.
          const owed = owedStats();
          owed[String(serial)] = [...(owed[String(serial)] ?? []), [duel.rules.mode, column]];
          store.set('owedStats', owed);
          continue;
        }
        const stats = statsOf(who);
        stats[duel.rules.mode][column]++;
        saveStats(who, stats);
      }
    }

    /** Counts the duels that ended while someone was away, and gives the titles they earned. */
    function settleOwed(who: Being): void {
      const owed = owedStats();
      const results = owed[String(who.serial)];
      if (!results) return;
      delete owed[String(who.serial)];
      store.set('owedStats', owed);
      const stats = statsOf(who);
      for (const [mode, column] of results) {
        const counts = mode === 'survival' ? stats.survival : stats.team;
        if (column === 0 || column === 1 || column === 2) counts[column]++;
      }
      saveStats(who, stats);
      checkTitles(who);
    }

    /** Puts everyone out, makes the living whole, gives the titles earned, and frees the arena for the next duel booked. */
    function finish(duel: Duel, fought: boolean): void {
      const state = stateOf(duel.arena);
      for (const serial of participants(duel)) {
        const who = shard.being(serial);
        if (!who) continue;
        const winner =
          fought &&
          duel.winner !== null &&
          duel.winner !== undefined &&
          teamOf(duel, serial) === duel.winner;
        if (inArenaOf(who, duel.arena)) eject(who, duel.arena, winner);
        if (fought && duel.entered.has(serial)) checkTitles(who);
        who.tellCliloc(1115973); // Thank you for your participation! Please return to the arena stone for additional dueling opportunities!
      }
      moveCorpses(duel.arena);
      if (state.current === duel) state.current = undefined;
      for (const serial of participants(duel)) shard.being(serial)?.showAfresh();
      duel.teams = [[], []];
      const next = state.booked.shift();
      if (next) {
        state.current = next;
        tellAll(next, 1153141); // Your session has been booked. Please wait a few moments to start the fight.
        after(
          BOOKED_SECONDS,
          () => state.current === next && next.stage === 'booked' && openGate(next),
        );
      }
    }

    const ejecting = new Set<number>();
    /** Puts someone out of an arena: the living beside the stone, whole again, the dead beside the manager, who offers them life; their pets with them. */
    function eject(who: Being, arena: ArenaDefinition, winner = false): void {
      const rect = who.dead ? arena.deadEject : arena.eject;
      const z = who.dead ? arena.manager.z : arena.stone.z;
      let x = rect.x + random(rect.width);
      let y = rect.y + random(rect.height);
      if (
        x === (who.dead ? arena.manager.x : arena.stone.x) &&
        y === (who.dead ? arena.manager.y : arena.stone.y)
      ) {
        x = rect.x;
        y = rect.y + rect.height - 1;
      }
      const petsHere = (pets()?.petsOf(who) ?? []).filter((pet) => arenaAt(pet) === arena);
      ejecting.add(who.serial);
      engine.teleport(who, { map: arena.map, x, y, z });
      ejecting.delete(who.serial);
      for (const pet of petsHere) engine.teleport(pet, { map: arena.map, x, y, z });
      if (!who.dead) {
        // Publish 74: everyone is made whole when a duel ends.
        who.cure();
        who.setHits(who.hitsMax);
        who.setStam(who.stamMax);
        who.setMana(who.manaMax);
        if (winner) who.effect(0x373a, { speed: 10, duration: 15 });
      } else offerLife(who, arena);
      who.showAfresh();
    }

    function moveCorpses(arena: ArenaDefinition): void {
      for (const corpse of engine.corpses()) {
        if (
          corpse.map !== arena.map ||
          !corpse.spot ||
          !within(arena.floor, corpse.spot.x, corpse.spot.y)
        )
          continue;
        const owner = shard.being(engine.corpseOf(corpse)?.owner ?? -1);
        if (
          owner &&
          owner.map === arena.map &&
          owner.distanceTo(corpse.spot) <= 30 &&
          !arenaAt(owner)
        )
          corpse.place({ map: owner.map, x: owner.x, y: owner.y, z: owner.z });
        else {
          const spot = spotIn(arena, arena.eject);
          corpse.place(spot);
        }
      }
    }

    function checkTitles(who: Being): void {
      const collections = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      for (const title of titlesFor(totalDuels(statsOf(who)))) {
        if (!collections?.grantTitle(who, title)) continue;
        who.tellCliloc(1152067, undefined, { args: `#${title}` }); // You have gotten a new subtitle, ~1_VAL~, in reward for your duel!
        shard.emit('title', { ...engine.describe(who), title });
      }
    }

    // ---- deaths, leaving, and the rules kept every second ----------------------------------

    onDeath((victim, killer) => {
      if (!victim.isPlayer) return;
      const duel = duelHere(victim);
      if (!duel || duel.stage !== 'fighting' || !participants(duel).includes(victim.serial)) return;
      const blamed = killer?.master ?? killer;
      if (blamed) duel.kills.set(victim.serial, blamed.name);
      if (blamed?.isPlayer && !blamed.is(victim) && participants(duel).includes(blamed.serial)) {
        const lost = statsOf(victim);
        lost.deaths++;
        lost.record = [
          ...lost.record,
          { opponent: blamed.name, killedBy: true, at: Date.now() },
        ].slice(-12);
        saveStats(victim, lost);
        const won = statsOf(blamed);
        won.kills++;
        won.record = [
          ...won.record,
          { opponent: victim.name, killedBy: false, at: Date.now() },
        ].slice(-12);
        saveStats(blamed, won);
      }
      const standing = duel.teams
        .map((team, index) => ({ team, index }))
        .filter(({ team }) =>
          team.some((serial) => {
            const one = shard.being(serial);
            return (
              serial !== victim.serial &&
              one !== undefined &&
              !one.dead &&
              inArenaOf(one, duel.arena)
            );
          }),
        );
      if (standing.length === 1) after(END_SECONDS, () => endDuel(duel, standing[0]!.index));
    });

    /** Someone has gone from the arena during a duel: if one side alone is left, it has won; if none, it is over. */
    function leftDuel(duel: Duel): void {
      if (duel.stage !== 'fighting') {
        if (prefight(duel) && duel.stage === 'starting' && teamsPresent(duel).length <= 1)
          cancelDuel(duel);
        return;
      }
      const present = teamsPresent(duel);
      if (present.length === 1) endDuel(duel, present[0]!);
      else if (present.length === 0) {
        duel.stage = 'ended';
        duel.winner = undefined;
        finish(duel, false);
      }
    }

    for (const arena of ARENAS)
      region(
        `the arena of ${arena.name}`,
        [[arena.floor.x, arena.floor.y, arena.floor.width, arena.floor.height]],
        {
          map: arena.map,
          // Walked out, sent out, or gone from the game: a duellist has left the arena.
          onLeave(who) {
            if (ejecting.has(who.serial)) return;
            const duel = stateOf(arena).current;
            if (duel && participants(duel).includes(who.serial)) leftDuel(duel);
          },
        },
      );

    every(1, () => {
      const now = engine.now();
      for (const state of states.values()) {
        // Sessions not begun in ten minutes expire.
        for (const duel of state.pending.filter((one) => one.expires <= now))
          closeSession(duel, false);
        const duel = state.current;
        if (!duel || !begun(duel)) continue;
        for (const serial of participants(duel)) {
          const who = shard.being(serial);
          if (who && inArenaOf(who, duel.arena)) keepRules(duel, who);
        }
        if (!duel.rules.summons)
          for (const one of engine.beingsNear(
            { map: duel.arena.map, x: duel.arena.floor.x + 13, y: duel.arena.floor.y + 8 },
            20,
          )) {
            if (!one.summoned || arenaAt(one) !== duel.arena) continue;
            one.master?.tellCliloc(1149603); // The rules prohibit the use of summoning spells!
            engine.remove(one);
          }
        if (duel.stage === 'gate' && duel.deadline <= now) beginDuel(duel);
        else if (duel.stage === 'fighting' && duel.endsAt <= now) endDuel(duel, null);
      }
    });

    function keepRules(duel: Duel, who: Being): void {
      if (who.dead) return;
      if (!duel.rules.ridingFlying && (mounts()?.isMounted(who) === true || who.flying)) {
        if (who.flying) who.setFlying(false);
        else mounts()?.dismount(who, { dazedSeconds: 10 });
        if (prefight(duel))
          who.tellCliloc(1115997); // The rules prohibit riding a mount or flying.
        else {
          who.tellCliloc(1115998); // The rules prohibit riding a mount or flying. You have received penalty damage!
          const second = duel.warned.has(who.serial);
          duel.warned.add(who.serial);
          who.damage(RIDING_PENALTY[second ? 1 : 0]);
        }
      }
      if (!duel.rules.ranged)
        for (const held of who.inHands)
          if (held.arms?.weapon?.ranged) {
            who.stow(held);
            who.tellCliloc(1115996); // The rules prohibit the use of ranged weapons!
          }
    }

    // ---- the rules of the arenas ---------------------------------------------------------------

    const quick = (who: Being): boolean =>
      who.map <= 1 &&
      ((who.x >= 3735 && who.x < 3803 && who.y >= 2747 && who.y < 2798) ||
        (who.x >= 6059 && who.x < 6112 && who.y >= 3697 && who.y < 3753));

    forbid('harm', (by, target) => {
      if (!quick(by) && !quick(target)) return;
      const [here, there] = [arenaAt(by), arenaAt(target)];
      if (!here && !there) return;
      // Nobody outside an arena may harm anyone in it, nor the other way about.
      if (here !== there) return NO_HARM;
      const duel = stateOf(here!).current;
      if (!duel || duel.stage !== 'fighting') return NO_HARM;
    });
    forbid('help', (by, target) => {
      if (!quick(by) && !quick(target)) return;
      const [here, there] = [arenaAt(by), arenaAt(target)];
      if (here !== there) return NO_HELP;
    });
    forbid('cast', (caster, spell) => {
      if (!quick(caster)) return;
      const arena = arenaAt(caster);
      if (!arena) return;
      if (TRAVEL_SPELLS.has(spell)) return 'You cannot travel from here.';
      const duel = stateOf(arena).current;
      if (!duel) return;
      if (prefight(duel)) return { cliloc: 502629 }; // You cannot cast spells here.
      if (!duel.rules.fields && FIELD_SPELLS.has(spell)) return { cliloc: 1010391 }; // A magical aura surrounds you and prevents the spell.
    });
    forbid('use', (by, thing) => {
      if (!quick(by)) return;
      const arena = arenaAt(by);
      if (!arena) return;
      const corpse = engine.corpseOf(thing);
      if (corpse && corpse.owner !== by.serial && !by.isStaff) return { cliloc: 1010054 }; // You cannot loot that corpse!!
      if (thing.kind === 'ball of summoning' || thing.kind === 'bracelet of binding') return true;
      const duel = stateOf(arena).current;
      if (!duel || thing.kind === undefined || !POTION_KINDS.has(thing.kind)) return;
      if (
        duel.rules.potions === 'none' ||
        (duel.rules.potions === 'no healing' && HEAL_POTIONS.has(thing.kind))
      )
        return true;
    });
    forbid('equip', (by, thing) => {
      if (!quick(by)) return;
      const duel = duelHere(by);
      if (duel && !duel.rules.ranged && thing.arms?.weapon?.ranged) return { cliloc: 1115996 }; // The rules prohibit the use of ranged weapons!
    });
    forbid('step', (who, to) => {
      if (!quick(who)) return;
      const arena = arenaAt({ map: to.map ?? who.map, x: to.x, y: to.y });
      const duel = arena ? stateOf(arena).current : undefined;
      if (duel && prefight(duel) && stateOf(arena!).blocked.has(`${to.x},${to.y}`))
        return { quiet: true };
    });

    // ---- the stone, the banners, the manager --------------------------------------------------

    function useStone(stone: Thing, by: Being): void {
      const arena = arenaOfThing(stone);
      if (!arena || !hs() || !by.isPlayer) return;
      if (!stone.spot || by.map !== arena.map || by.distanceTo(stone.spot) > STONE_RANGE)
        return by.tellCliloc(502138); // That is too far away for you to use.
      if (isYoung(by)) return by.tellCliloc(1116002); // Young players and Trial Account users may not participate in duels.
      const current = stateOf(arena).current;
      if (current && participants(current).includes(by.serial)) {
        if (current.stage === 'gate') return offerMenu(by, current, 'details');
        return by.tellCliloc(1116387); // Please wait until the session which you participated is finished completely.
      }
      const pending = stateOf(arena).pending.find((duel) => participants(duel).includes(by.serial));
      if (pending) return pendingMenu(by, pending);
      const booked = [...states.values()]
        .flatMap((state) => state.booked)
        .find((duel) => participants(duel).includes(by.serial));
      if (booked) return offerMenu(by, booked, 'details');
      stoneMenu(by, arena);
    }

    function useBanner(banner: Thing, by: Being): void {
      const arena = arenaOfThing(banner);
      if (!arena || !banner.spot) return;
      if (by.distanceTo(banner.spot) > 3) return by.tellCliloc(1019045); // I can't reach that.
      if (by.dead) return offerLife(by, arena);
      const duel = stateOf(arena).current;
      if (duel && prefight(duel)) return by.tellCliloc(1115968); // You cannot exit until this duel has started.
      confirm(by, 1115969, 1115970, 1006044, 1006045, () => {
        if (arenaAt(by) !== arena) return;
        eject(by, arena);
        const now = stateOf(arena).current;
        if (now && participants(now).includes(by.serial) && now.stage === 'fighting') leftDuel(now);
      });
    }

    const offered = new Map<number, number>();
    function offerLife(ghost: Being, arena: ArenaDefinition): void {
      const now = engine.now();
      if ((offered.get(ghost.serial) ?? 0) > now) return;
      offered.set(ghost.serial, now + 15);
      ghost.sound(0x1f2);
      engine.offerResurrection(ghost, ghost, () => {
        if (!ghost.dead) return;
        engine.resurrect(ghost);
        if (arenaAt(ghost) === arena) eject(ghost, arena);
      });
    }

    // A ghost who comes near the Arena Manager, or an exit banner, is offered life; anyone left in an arena with no duel of theirs is put out.
    onArrive((who) => {
      if (!who.isPlayer || !quick(who)) return;
      if (who.dead)
        for (const near of engine.beingsNear(who, MANAGER_RANGE)) {
          if (near.isPlayer || near.kind !== 'arenamanager') continue;
          const arena = ARENAS.find(
            (one) =>
              one.map === near.map &&
              Math.abs(one.manager.x - near.x) <= 2 &&
              Math.abs(one.manager.y - near.y) <= 2,
          );
          if (arena) return offerLifeFrom(near, who, arena);
        }
      const arena = arenaAt(who);
      if (who.dead && arena)
        for (const serial of raisedOf()[arena.key]?.banners ?? []) {
          const at = shard.thing(serial)?.spot;
          if (at && who.distanceTo(at) <= BANNER_RANGE) return offerLife(who, arena);
        }
    });
    function offerLifeFrom(manager: Being, ghost: Being, arena: ArenaDefinition): void {
      const now = engine.now();
      if ((offered.get(ghost.serial) ?? 0) > now) return;
      offered.set(ghost.serial, now + 15);
      ghost.sound(0x1f2);
      engine.offerResurrection(manager, ghost, () => {
        if (ghost.dead && ghost.distanceTo(manager) <= 6) engine.resurrect(ghost);
        if (arenaAt(ghost) === arena) eject(ghost, arena);
      });
    }

    // Brought back to life in an arena, one is put out of it.
    on('player.resurrected', (data) => {
      const who = shard.being(Number(data['serial']));
      if (!who || !quick(who)) return;
      const arena = arenaAt(who);
      if (arena) after(0.2, () => arenaAt(who) === arena && !who.dead && eject(who, arena));
    });

    onLogin((who) => {
      settleOwed(who);
      const arena = arenaAt(who);
      if (!arena) return;
      const duel = stateOf(arena).current;
      if (!duel || !participants(duel).includes(who.serial)) eject(who, arena);
    });
    onLogout((who) => {
      // Their windows are forgotten: none is shown them again as the session changes.
      menus.close(who);
      questions.close(who);
      offered.delete(who.serial);
    });

    // ---- for other systems ------------------------------------------------------------------------

    function relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined {
      if (!quick(viewer) || viewer.is(target)) return undefined;
      const arena = arenaAt(viewer);
      if (!arena || arenaAt(target) !== arena) return undefined;
      const duel = stateOf(arena).current;
      if (!duel || duel.stage !== 'fighting') return undefined;
      const [a, b] = [teamOf(duel, viewer.serial), teamOf(duel, target.serial)];
      if (a < 0 || b < 0) return undefined;
      return a === b ? 'ally' : 'enemy';
    }
    /** How each who looks stands to someone; nothing for one not in a duel being fought. */
    function relationTo(
      target: Being,
    ): ((viewer: Being) => 'ally' | 'enemy' | undefined) | undefined {
      if (!quick(target)) return undefined;
      const arena = arenaAt(target);
      const duel = arena ? stateOf(arena).current : undefined;
      if (!duel || duel.stage !== 'fighting' || teamOf(duel, target.serial) < 0) return undefined;
      return (viewer) => relation(viewer, target);
    }
    const guards = (who: Being): boolean =>
      hs() &&
      quick(who) &&
      ARENAS.some(
        (arena) => isRaised(arena) && arena.map === who.map && within(arena.guarded, who.x, who.y),
      );
    function barsInvite(leader: Being, target: Being): boolean {
      const duel = duelHere(target);
      return (
        duel !== undefined &&
        begun(duel) &&
        participants(duel).includes(target.serial) &&
        !participants(duel).includes(leader.serial)
      );
    }

    // ---- raising them, for staff ----------------------------------------------------------------------

    function raise(only?: ArenaDefinition): number {
      if (!hs()) return 0;
      const all = raisedOf();
      let made = 0;
      for (const arena of ARENAS) {
        if ((only && arena !== only) || all[arena.key] || !mapOpen(arena.map)) continue;
        const at = (point: { x: number; y: number; z: number }): Spot => ({
          map: arena.map,
          ...point,
        });
        const stone = shard.create('arena stone', at(arena.stone));
        if (!stone) continue;
        stone.place(at(arena.stone));
        stone.setFixed(true);
        stone.set('arena', arena.key);
        const banners = arena.banners.flatMap((point, i) => {
          const banner = shard.create('arena exit banner', at(point));
          if (!banner) return [];
          engine.setGraphic(banner, arena.bannerGraphics[i]!);
          banner.place(at(point));
          banner.setFixed(true);
          banner.set('arena', arena.key);
          return [banner.serial];
        });
        const spawner = engine.addSpawner({
          kind: 'arenamanager',
          count: 1,
          map: arena.map,
          ...arena.manager,
          range: 0,
          respawnSeconds: 300,
        });
        all[arena.key] = { stone: stone.serial, banners, spawner: spawner.id };
        made++;
      }
      store.set('raised', all);
      return made;
    }

    function lower(only?: ArenaDefinition): number {
      const all = raisedOf();
      let taken = 0;
      for (const arena of ARENAS) {
        const raised = all[arena.key];
        if (!raised || (only && arena !== only)) continue;
        cancelAll(arena);
        shard.thing(raised.stone)?.remove();
        for (const serial of raised.banners) shard.thing(serial)?.remove();
        engine.removeSpawner(raised.spawner);
        delete all[arena.key];
        taken++;
      }
      store.set('raised', all);
      return taken;
    }

    /** Calls off every duel of an arena: the one in it, and those waiting. */
    function cancelAll(arena: ArenaDefinition): number {
      const state = stateOf(arena);
      let called = 0;
      for (const duel of [...state.pending, ...state.booked]) {
        closeSession(duel, true);
        called++;
      }
      const duel = state.current;
      if (duel) {
        tellAll(duel, 1115947); // The session owner has canceled the duel.
        duel.stage = 'ended';
        duel.winner = undefined;
        removeGate(duel);
        state.booked = [];
        finish(duel, false);
        called++;
      }
      return called;
    }

    const view = (duel: Duel): DuelView => ({
      id: duel.id,
      arena: duel.arena.key,
      host: { serial: duel.host, name: nameOf(duel.host) },
      stage: duel.stage,
      rules: duel.rules,
      teams: duel.teams.map((team) => team.map((serial) => ({ serial, name: nameOf(serial) }))),
      gate: duel.gate ?? null,
      secondsLeft:
        duel.stage === 'fighting'
          ? Math.max(0, Math.ceil(duel.endsAt - engine.now()))
          : duel.stage === 'gate'
            ? Math.max(0, Math.ceil(duel.deadline - engine.now()))
            : duel.stage === 'pending'
              ? Math.max(0, Math.ceil(duel.expires - engine.now()))
              : null,
    });

    function status(): ArenasStatus {
      const all = raisedOf();
      return {
        arenas: ARENAS.map((arena) => {
          const raised = all[arena.key];
          const state = stateOf(arena);
          return {
            key: arena.key,
            name: arena.name,
            map: arena.map,
            open: hs() && mapOpen(arena.map),
            raised: raised !== undefined,
            stone: raised && shard.thing(raised.stone)?.exists ? raised.stone : null,
            banners: raised?.banners.filter((serial) => shard.thing(serial)?.exists).length ?? 0,
            manager: shard
              .everyone()
              .some(
                (one) =>
                  one.kind === 'arenamanager' &&
                  !one.dead &&
                  one.map === arena.map &&
                  one.distanceTo({ x: arena.manager.x, y: arena.manager.y }) <= 3,
              ),
            duel: state.current ? view(state.current) : null,
            pending: state.pending.map(view),
            booked: state.booked.map(view),
            rankings: {
              team: ranked(arena, 'team').slice(0, 10),
              survival: ranked(arena, 'survival').slice(0, 10),
            },
          };
        }),
      };
    }

    function staff(action: ArenaAction): string | { error: string } {
      if (!hs()) return { error: 'The arenas are from High Seas on.' };
      const arena = action.arena === undefined ? undefined : arenaNamed(action.arena);
      if (action.arena !== undefined && !arena)
        return {
          error: `There is no arena "${action.arena}": ${ARENAS.map((one) => one.key).join(', ')}.`,
        };
      switch (action.act) {
        case 'raise': {
          const made = raise(arena);
          shard.emit('raised', { arenas: made });
          return made > 0
            ? `Raised ${made} of the arenas.`
            : 'The arenas stand already, or Felucca and Trammel are not open.';
        }
        case 'lower': {
          const taken = lower(arena);
          shard.emit('lowered', { arenas: taken });
          return `Took away ${taken} of the arenas.`;
        }
        case 'cancel': {
          if (!arena) return { error: 'Say which arena.' };
          const called = cancelAll(arena);
          return called > 0
            ? `Called off ${called} duel${called === 1 ? '' : 's'} at ${arena.name}.`
            : `No duel is under way or waiting at ${arena.name}.`;
        }
        case 'reset':
          if (!arena) return { error: 'Say which arena.' };
          store.delete(`rankings:${arena.key}`);
          return `Cleared the rankings of ${arena.name}.`;
        default:
          return { error: 'Say the action: raise, lower, cancel or reset.' };
      }
    }

    command('arenas', {
      access: 'gm',
      usage: 'arenas [raise | lower | status | cancel <arena> | reset <arena>]',
      help: "raises the duelling arenas (their stones, exit banners and Arena Managers) on Felucca and Trammel; lower takes them away; cancel calls off an arena's duels; reset clears its rankings; status says how they stand",
      run(by, args) {
        const [act, key] = args;
        if (act === 'raise' || act === 'lower' || act === 'cancel' || act === 'reset') {
          const said = staff({ act, ...(key !== undefined ? { arena: key } : {}) } as ArenaAction);
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        const s = status();
        by.tell(
          s.arenas
            .map(
              (one) =>
                `${one.name}: ${one.raised ? 'raised' : 'not raised'}${one.duel ? `, a duel ${one.duel.stage}` : ''}, ${one.pending.length} open, ${one.booked.length} booked`,
            )
            .join('; '),
        );
      },
    });

    provide('arenas', {
      keepsSpawnsOff: (spot) =>
        hs() &&
        ARENAS.some(
          (arena) => arena.map === (spot.map ?? -1) && within(arena.floor, spot.x, spot.y),
        ),
      status,
      staff,
      useStone,
      useBanner,
      enterGate,
      relation,
      relationTo,
      guards,
      barsInvite,
      statsOf,
    } satisfies Arenas);
  },
  {
    about:
      "High Seas' duelling arenas (Publish 73, with Publish 74's titles): arena stones in the Lost Lands, Haven and Ocllo to host and join duels by the host's rules, ranked or not, with stats, rankings and the gladiator titles.",
    since: 'hs',
  },
);
