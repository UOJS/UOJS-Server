import {
  system,
  type Being,
  type CanvasPart,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import {
  Sheet,
  button,
  byHand,
  classicConfirm,
  column,
  dataTable,
  item,
  itemBox,
  list,
  live,
  pickFromThen,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  windowSlot,
  type Node,
  type SlotPress,
  type Words,
} from '../../_ui/index.ts';
import type { GuildPageView } from '../../social/guilds-se.ts';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { EndlessAccounts } from '../../social/endless-accounts.ts';
import { DOOM_ARTIFACTS } from '../doom/_artifacts.ts';
import { PARAGON_ARTIFACTS, type Artifact } from '../../creatures/_paragon-artifacts.ts';
import { GREATER_TREASURES, MINOR_TREASURES } from '../treasures-of-tokuno/_artifacts.ts';
import {
  BATTLE,
  CITIES,
  FACET,
  GARGISH,
  MOST_SILVER,
  POTIONS,
  RESIGN_DAYS,
  REWARDS,
  SAYS,
  START_SILVER,
  STATS_LINES,
  TRAPS,
  VICE_HUE,
  VIRTUE_HUE,
  VVV_ARTIFACTS,
  WAND_CHARGES,
  cityOf,
  rewardOf,
  type PotionKind,
  type Reward,
  type TrapKind,
  type VvVCity,
} from './_data.ts';

/**
 * Vice vs Virtue, from High Seas: Publish 86 (25 September 2014) put it in
 * the factions' place ("All players have been removed from Factions"), so a
 * world in High Seas has it and no factions, and the eras before have the
 * factions and not this (game/features/factions/index.ts is until High Seas). The numbers below
 * are the game's own as kept in `_data.ts`; Publish 86's notes give the rules.
 *
 * Joining, by guilds:
 * - From the guild window's My Guild page (game/social/guilds-se.ts): "Join Vice vs
 *   Virtue" (1155556), then the signup window (1155565, 1155566) and "I
 *   Accept!". Only a guild's member, and not one who is young (1155562). They
 *   are told so (1155564, 1063156) and are a member at once. A first member
 *   is given 2,000 silver; one who joins again begins at none ("Points reset
 *   to zero when a player rejoins VvV"). At most 10,000 is held.
 * - "Resign Vice vs Virtue" (1155557), asked twice (1155558), begins three
 *   days of quitting (1155559); one leaving their guild meanwhile begins them
 *   too (1155580). They are a member, and fought, until they come into the
 *   game after the three days (1155561).
 * - Every guild is against every other: only one's own guild and its
 *   alliance are friends. A member shows "[VvV]" after their name on
 *   Felucca.
 *
 * Who may fight whom: on Felucca ("non-consensual PvP facets"), a member is
 * orange to every member not of their guild or alliance, and may be fought
 * without crime; between them help is refused anywhere. A non-member who
 * attacks a member who had not attacked them first becomes a participant:
 * orange to members and fought freely, until a member kills them, two hours
 * pass since they last fought, or they leave Felucca (Publish 87: the flag
 * "will now be removed after 2 hours, or the participant is killed by a VvV
 * player, whichever comes first"). A non-member who helps a member who is in a
 * fight with another member becomes one too, on that member's side. A
 * participant loses no skills on death. A member killed with an enemy's harm
 * on them loses a third of every skill for twenty minutes (the factions'
 * loss, "stat loss" as Publish 86 calls it). Each enemy that harmed them is
 * credited with the kill, the most harmful the kill and the rest assists;
 * their kills and deaths are counted for good.
 *
 * The battles:
 * - When members of at least two guilds not allied are in the game, a battle
 *   begins in one of the eight cities on Felucca (Britain, Jhelom, Minoc,
 *   Moonglow, Ocllo, Skara Brae, Trinsic, Yew; not the last one, nor any
 *   staff have set aside), told to every member (1154721). A member coming in
 *   is told of it, or that more are needed (1154936), or that one has just
 *   ended (1154722). It lasts thirty minutes, or until a side's bar is full
 *   at 10,000 points; five minutes after, another may begin.
 * - The city's guards are off while it lasts (and its fields may be cast).
 *   A member in the city is shown the battle's window: the leading sides'
 *   bars, their own side's, the last three things that happened and the time
 *   left; a sigil's picture when one is out. A non-member coming in is
 *   warned (1155583) with a way to the nearest moongate (1155647); still in
 *   the city a minute later, they are open to attack (1155584).
 * - Points: every second, 20 to a side that is alone in the city (its
 *   members alive, seen and not in a house), told every two minutes (1154957;
 *   or 1154958 when the city is held by none); 100 for a kill, though not for
 *   the same victim again within five minutes (Publish 89's numbers); 1,000
 *   for an altar; 500 for a sigil handed in.
 * - The altars: three in the city, one lit at a time ("Fight for the
 *   altar!"), the first a minute in, the next two minutes after one is
 *   claimed. Members in the city have an arrow to it. One side alone on it
 *   for sixteen flames of two seconds lights its four braziers in turn and
 *   claims it; anyone of another side stepping on it puts the flames out.
 * - The sigil: hidden at one of the city's spots one to three minutes in,
 *   and a minute after one is handed in. A member finds it by Detecting
 *   Hidden (their skill is their chance); passing within four tiles of it
 *   with 80 or more, from High Seas' Detecting Hidden in passing (a chance
 *   of their skill in three hundred), they sense something hidden near, and
 *   it stays hidden.
 *   It is taken only by Stealing, at 100 or more (1005225 otherwise), and
 *   taken thus from whoever carries it; the Priests of Vice and of Virtue
 *   come to the city as it is first taken. Its carrier may not leave the
 *   city nor travel by magic; logging out sends it back. Dropped on either
 *   priest, from two tiles, it is handed in, and the priests go four seconds
 *   later.
 * - Silver, to a side for each: an altar 100, a sigil 100, a kill 50, a trap
 *   disarmed 50, winning 100, each with 50 more for every side against it;
 *   none for holding the city (Publish 87). When the battle ends every member
 *   of each side who fought in it is given their side's silver (up to their
 *   10,000), the silver of its kills, altars and sigils five times over where
 *   their own guild had them and twice over where an allied guild did
 *   (Publish 87's first update), and its score, with their own kills,
 *   deaths and the rest, and sees the battle's end (1154945 and the counts).
 *   Guilds' totals are kept for the guild leaderboard.
 *
 * The Silver Traders ("Vice vs Virtue Reward Vendor", 1155513) stand by
 * each battle city's bank on Felucca: to a member within three tiles they
 * show what silver buys (`REWARDS`), and to anyone else 1155585. What is
 * bought is a VvV item (1154937), of use only to members (1155496): potions
 * in kegs, the Essence of Courage, war steeds, Vice's and Virtue's hair dye
 * and robes, five trap kits, cannon turrets' plans, mana spikes, the Forged
 * Royal Pardon, a Scroll of Transcendence of ten points in a skill at
 * random, the dungeons' floor tiles, the shrines' and dungeons' banners, the
 * morph earrings, artifacts, and its own arms. Arms and artifacts are their
 * buyer's alone, of 255 durability and Antique; worth nothing to Clean Up
 * Britannia. A gargoyle hands the trader a crimson cincture or the three
 * glasses, unworn, for its gargish make (1155534).
 *
 * What the items do is `features/vice-vs-virtue/items.ts`'s to say, and is done here: the
 * potions (anti paralysis, supernova, stat loss removal, greater stamina),
 * the traps (laid in a battle's city, twenty at most, proximity or tripwire,
 * seen by their layer's side, found by Detecting Hidden, noticed in passing
 * by an enemy of 80 or more within six tiles ("[trapped]", a chance of their
 * skill in six hundred), disarmed by Remove Trap), the turrets (ten at most, twenty shots), the mana spike, the steeds
 * (bonded, their battle readiness kept by the Essence of Courage).
 *
 * What is done differently: occupation is by who is in the city now, not by
 * the sides that have ever scored there; a warned non-member is open to
 * attack only if still in the city a minute later (and for as long as they
 * stay), and is warned afresh if they left in time and come again; a kill is the most
 * harmful enemy's; the silver of a side goes to all who fought for it, not
 * only those still in the city at the end; Moonglow's sigil spot written far
 * outside the town is left out; the shocking trap's harm is energy; a turret
 * scans for enemies of its layer only. A turret's stone base, of 8,100 hit
 * points, may be struck down by its layer's foes, and the turret goes with it.
 * Left out: the "enhanced rules" (fighting on every facet, the battle's
 * travel limits), which are later.
 *
 * From Endless Journey an Endless Journey account "Can participate in VvV but
 * do not gain occupation points in active towns" (Publish 99;
 * game/social/endless-accounts.ts): its members hold no city for their side.
 *
 * Kept in the system's store. Offered as "vvv". Events vvv.joined,
 * .resigning, .left, .battle, .ended, .scored, .reward. Staff: "[vvv" says
 * where it stands, "[vvv start", "[vvv end", "[vvv kick", "[vvv traders".
 */

/** How long a non-member who fought or helped a member stays in the fight (Publish 87: two hours). */
const PARTICIPANT_MINUTES = 120;
const MINUTE = 60_000,
  DAY = 86_400_000;
const SKILL_LOSS_SECONDS = 20 * 60;
const TRAP_SEEN = 39818,
  TRAP_HUE = 0x3d8;
const STATUS_KIND = windowKind(0x7a10, import.meta.url, "a Vice vs Virtue battle's status"),
  WARN_KIND = windowKind(0x7a70, import.meta.url, 'a Vice vs Virtue battle warning'),
  SIGNUP_KIND = windowKind(0x7a71, import.meta.url, 'Vice vs Virtue Signup'),
  STATS_KIND = windowKind(0x7a13, import.meta.url, "a Vice vs Virtue battle's end"),
  REWARD_KIND = windowKind(0x7a14, import.meta.url, 'the Silver Trader'),
  BOARD_KIND = windowKind(0x7a15, import.meta.url, "Vice vs Virtue's leaderboards"),
  TRAP_KIND = windowKind(0x7a16, import.meta.url, 'a Vice vs Virtue trap kit');

// ---- the windows, each drawn from plain data ------------------------------------------------

/** The signup window (ConfirmSignup): its words, I Accept! (true) and Cancel. */
const signupWindow = () =>
  classicConfirm({
    kind: SIGNUP_KIND,
    width: 360,
    height: 300,
    at: [50, 50],
    frame: 0,
    parts: [
      { x: 0, y: 0, panel: [360, 300], art: 83 },
      { x: 0, y: 25, cliloc: SAYS.signupTitle, width: 360, height: 20, color: 0x7fff },
      { x: 10, y: 55, cliloc: SAYS.signup, width: 340, height: 165, color: 0x7fff },
      { x: 10, y: 268, agree: true, art: [0xfa5, 0xfa7] },
      { x: 45, y: 268, cliloc: SAYS.accept, width: 100, height: 20, color: 0x7fff },
      { x: 325, y: 268, agree: false, art: [0xfb1, 0xfb3] },
      { x: 285, y: 268, text: 'Cancel', hue: 0x481 },
    ],
  });

/** The warning to one in a battle's city who is not a member, with the moongate. */
const warnWindow = () =>
  new Sheet<'moongate'>({ kind: WARN_KIND, width: 500, height: 200, at: [50, 50], frame: 0 })
    .panel(0, 0, 500, 200, 83)
    .cliloc(0, 25, 500, 20, SAYS.warningTitle, 0x7c00)
    .cliloc(10, 55, 480, 100, SAYS.warning, 0x7fff)
    .button(463, 168, 'moongate', [4005, 4007])
    .cliloc(250, 171, 250, 20, SAYS.toMoongate, 0x7fff);

/** What a battle's status shows one in it: the three leading, the last words, their own side, the time left. */
interface StatusView {
  teams: readonly { name: string; score: number }[];
  /** The newest first. */
  messages: readonly string[];
  mine?: { name: string; score?: number };
  sigil: boolean;
  /** "mm:ss". */
  left: string;
}
/** The battle's status (VvVBattleStatusGump): a bar for each side as far along as its score is of what wins. */
function statusWindow(view: StatusView): Sheet<never> {
  const width = (score: number): number =>
    Math.max(1, Math.min(216, Math.round((score * 216) / BATTLE.scoreToWin)));
  const sheet = new Sheet<never>({
    kind: STATUS_KIND,
    width: 400,
    height: 340,
    at: [50, 50],
    frame: 0,
  }).picture(0, 0, 30566);
  if (view.sigil) sheet.picture(200, 300, 30583);
  view.teams.forEach((t, i) =>
    sheet.text(87, 115 + 31 * i, t.name, 0x481).panel(145, 120 + 31 * i, width(t.score), 12, 30584),
  );
  view.messages.forEach((words, i) => sheet.text(98, 206 + i * 16, words, 0x59));
  if (view.mine) {
    sheet.text(87, 268, view.mine.name, 0x481);
    if (view.mine.score !== undefined) sheet.panel(145, 271, width(view.mine.score), 12, 30584);
  }
  return sheet.text(210, 21, view.left, 0x26);
}

/** A side's numbers at a battle's end, in the order of the window's lines (STATS_LINES). */
interface SideStats {
  name: string;
  values: readonly number[];
}
/** The battle's end (VvVBattleEndGump): each side's numbers, the winner first; as tall as its sides. */
function statsWindow(sides: readonly SideStats[]): Sheet<never> {
  const parts: CanvasPart[] = [
    { x: 0, y: 0, panel: [500, 100 + sides.length * 240], art: 83 },
    { x: 0, y: 40, cliloc: SAYS.battleEnded, width: 500, height: 20, color: 0x7fff },
  ];
  let y = 80;
  for (const t of sides) {
    parts.push({ x: 40, y, text: t.name, hue: 0x481 });
    y += 22;
    STATS_LINES.forEach((cliloc, i) => {
      parts.push({
        x: 40,
        y,
        cliloc,
        width: 420,
        height: 20,
        color: 0x7fff,
        args: (t.values[i] ?? 0).toLocaleString('en-US'),
      });
      y += 20;
    });
    y += 18;
  }
  return new Sheet<never>({
    kind: STATS_KIND,
    width: 500,
    height: y + 20,
    at: [50, 50],
    frame: 0,
  }).add(...parts);
}

/** A reward of the Silver Trader's, as its window lists it. */
interface RewardRow {
  key: string;
  graphic: number;
  hue: number;
  name: Words;
  cost: number;
}
type RewardPress = { buy: string } | { page: number };
/** The Silver Trader's rewards: what each is and costs, over pages, with the silver one has. */
function rewardsWindow(view: {
  silver: number;
  rewards: readonly RewardRow[];
  page: number;
}): Sheet<RewardPress> {
  const box = itemBox(view.rewards.map((one) => one.graphic));
  return window<RewardPress>(
    { title: { cliloc: SAYS.vendor }, width: 450, height: 520, kind: REWARD_KIND, gap: 'm' },
    text(`Silver: ${view.silver.toLocaleString('en-US')}`, { tone: 'gold' }),
    list<RewardRow, RewardPress>({
      items: view.rewards,
      page: view.page,
      rowHeight: box[1],
      height: 'grow',
      gap: 's',
      pager: { turn: (to) => ({ page: to }) },
      row: (one) => [
        item(one.graphic, { hue: one.hue, box }),
        column(
          { gap: 'xs', grow: 1 },
          text(one.name, { crop: true, width: 'grow' }),
          text(`${one.cost.toLocaleString('en-US')} silver`, { tone: 'gold' }),
        ),
        button<RewardPress>({ buy: one.key }, { label: 'Buy' }),
      ],
    }),
  );
}

/** A line of the leaderboards: a player's, or a guild's (with no deaths or assists). */
interface BoardRow {
  name: string;
  score: number;
  kills: number;
  deaths?: number;
  assists?: number;
  returned: number;
}
type BoardPress = { which: 'players' | 'guilds' } | { page: number };
/** Vice vs Virtue's leaderboards: the twenty best players or guilds by score, over pages. */
function boardWindow(view: {
  which: 'players' | 'guilds';
  rows: readonly BoardRow[];
  page: number;
}): Sheet<BoardPress> {
  const players = view.which === 'players';
  const count = (n: number | undefined): Node<never> => text((n ?? 0).toLocaleString('en-US'));
  return window<BoardPress>(
    { title: { cliloc: SAYS.leaderboards }, width: 600, height: 520, kind: BOARD_KIND, gap: 'm' },
    row(
      { gap: 'l' },
      button<BoardPress>(
        { which: 'players' },
        { look: players ? 'lit' : 'pick', label: 'Players', labelTone: players ? 'lit' : 'label' },
      ),
      button<BoardPress>(
        { which: 'guilds' },
        { look: players ? 'pick' : 'lit', label: 'Guilds', labelTone: players ? 'label' : 'lit' },
      ),
    ),
    dataTable<BoardRow & { place: number }, BoardPress>({
      columns: [
        { title: '#', width: 'fit', align: 'end' },
        { title: players ? 'Player' : 'Guild' },
        { title: 'Score', width: 'fit', align: 'end' },
        { title: 'Kills', width: 'fit', align: 'end' },
        ...(players
          ? [
              { title: 'Deaths', width: 'fit' as const, align: 'end' as const },
              { title: 'Assists', width: 'fit' as const, align: 'end' as const },
            ]
          : []),
        { title: 'Sigils returned', width: 'fit', align: 'end' },
      ],
      rows: view.rows.map((one, i) => ({ ...one, place: i + 1 })),
      page: view.page,
      height: 'grow',
      stripes: true,
      pager: { turn: (to) => ({ page: to }) },
      cells: (one) => [
        text(String(one.place)),
        text(one.name, { crop: true, width: 'grow' }),
        count(one.score),
        count(one.kills),
        ...(players ? [count(one.deaths), count(one.assists)] : []),
        count(one.returned),
      ],
      empty: text('Nobody has fought yet.', { tone: 'muted' }),
    }),
  );
}

/** A reward's name where the client has none of its own: its key, in capitals ("Vvv Robe" becomes "Robe"). */
const rewardName = (reward: Reward): string =>
  reward.key.replace(/^vvv /, '').replace(/\b\w/g, (c) => c.toUpperCase());

/** The two ways a trap is set. */
const DEPLOYS = [
  { value: 'proximity', label: 'Proximity' },
  { value: 'tripwire', label: 'Tripwire' },
] as const;
type Deploy = (typeof DEPLOYS)[number]['value'];

/**
 * The place on the guild window's My Guild page (game/social/guilds-se.ts)
 * where Vice vs Virtue's buttons go: Join, or Resign (lit once asked to be
 * sure) and Leaderboards, placed as the game places them.
 */
const GUILD_PAGE = windowSlot<GuildPageView>('guild page');
type GuildPagePress = 'join' | 'resign' | 'leaderboards';
const guildPageBoxes = (
  member: boolean,
  resigning: boolean,
  press: (value: GuildPagePress) => SlotPress,
): Node<SlotPress> =>
  byHand<SlotPress>((s) =>
    member
      ? s
          .panel(65, 400, 170, 26, 0x2486)
          .button(67, 405, press('resign'), [0x4b9, 0x4ba])
          .cliloc(92, 403, 170, 26, SAYS.resignButton, resigning ? 0x5000 : 0)
          .panel(255, 400, 170, 26, 0x2486)
          .button(257, 405, press('leaderboards'), [0x4b9, 0x4ba])
          .cliloc(282, 403, 150, 26, SAYS.leaderboards)
      : s
          .panel(65, 400, 170, 26, 0x2486)
          .button(67, 405, press('join'), [0x4b9, 0x4ba])
          .cliloc(92, 403, 170, 26, SAYS.joinButton),
  );

const ABOUT = 'Vice vs Virtue (High Seas)';
const SAMPLE_TEAMS = ['Vice', 'Virtue', 'The Order of the Silver Serpent'];
previews(
  'vvv signup',
  { signup: () => signupWindow() },
  {
    description: `${ABOUT}: joining, from the guild window's My Guild page.`,
    file: import.meta.url,
  },
);
previews(
  'vvv warning',
  { warned: () => warnWindow() },
  {
    description: `${ABOUT}: one who is not a member, in a city where a battle is fought.`,
    file: import.meta.url,
  },
);
previews(
  'vvv battle status',
  {
    begun: () =>
      statusWindow({
        teams: SAMPLE_TEAMS.map((name) => ({ name, score: 0 })),
        messages: [],
        sigil: false,
        left: '30:00',
      }),
    'near the end': () =>
      statusWindow({
        teams: SAMPLE_TEAMS.map((name, i) => ({ name, score: [4500, 3000, 120][i]! })),
        messages: [
          `${sample.name(4)} has stolen the sigil!`,
          `${sample.name(5)} has claimed an altar for Vice!`,
          'The battle has begun!',
        ],
        mine: { name: 'Virtue', score: 3000 },
        sigil: true,
        left: '02:41',
      }),
  },
  {
    description: `${ABOUT}: a battle's status, shown to every member in its city as it changes.`,
    file: import.meta.url,
  },
);
previews(
  'vvv battle end',
  {
    'two sides': () =>
      statsWindow(
        SAMPLE_TEAMS.slice(0, 2).map((name, i) => ({
          name,
          values: STATS_LINES.map((_, j) => (i + 1) * (j + 3) * 7),
        })),
      ),
  },
  { description: `${ABOUT}: a battle's end, every side's numbers.`, file: import.meta.url },
);
const SAMPLE_REWARDS = (): RewardRow[] =>
  REWARDS.map((one) => ({
    key: one.key,
    graphic: one.graphic,
    hue: one.hue,
    name: one.cliloc ? { cliloc: one.cliloc } : rewardName(one),
    cost: one.cost,
  }));
previews(
  'vvv silver trader',
  {
    'first page': () => rewardsWindow({ silver: 12_500, rewards: SAMPLE_REWARDS(), page: 0 }),
    'last page': () => rewardsWindow({ silver: 0, rewards: SAMPLE_REWARDS(), page: 99 }),
  },
  {
    description: `${ABOUT}: a Silver Trader double-clicked by a member: the rewards for silver.`,
    file: import.meta.url,
  },
);
const SAMPLE_BOARD = (count: number): BoardRow[] =>
  sample.names(count).map((name, i) => ({
    name,
    score: (count - i) * 125,
    kills: count - i,
    deaths: i,
    assists: i * 2,
    returned: i % 3,
  }));
previews(
  'vvv leaderboards',
  {
    players: {
      draw: () => boardWindow({ which: 'players', rows: SAMPLE_BOARD(20), page: 0 }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'which' in pressed
          ? pressed.which === 'guilds'
            ? 'guilds'
            : 'players'
          : undefined,
    },
    guilds: {
      draw: () =>
        boardWindow({
          which: 'guilds',
          rows: SAMPLE_BOARD(4).map(({ name, score, kills, returned }) => ({
            name,
            score,
            kills,
            returned,
          })),
          page: 0,
        }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'which' in pressed
          ? pressed.which === 'guilds'
            ? 'guilds'
            : 'players'
          : undefined,
    },
    empty: () => boardWindow({ which: 'players', rows: [], page: 0 }),
  },
  {
    description: `${ABOUT}: the leaderboards, from the guild window's My Guild page.`,
    file: import.meta.url,
  },
);

/** The altar's look: its stone floor, the virtue tiles at its corners, its edges and its braziers. */
const FLOOR = 1822,
  BRAZIER = 6570,
  TORCH = 6571;
const CORNER_TILES = [
  [5283, 5291, 5299, 5307, 5315, 5323, 5331, 5390],
  [39372, 39380, 39388, 39396, 39404, 39412, 39420, 39428],
] as const;
const EDGES: readonly (readonly [number, number, number])[] = [
  [1866, -1, -3],
  [1847, 0, -3],
  [1868, 1, -3],
  [1868, 3, -1],
  [1846, 3, 0],
  [1867, 3, 1],
  [1869, -1, 3],
  [1823, 0, 3],
  [1867, 1, 3],
  [1866, -3, -1],
  [1865, -3, 0],
  [1869, -3, 1],
];
const BRAZIERS: readonly (readonly [number, number])[] = [
  [3, -3],
  [3, 3],
  [-3, 3],
  [-3, -3],
];
/** The flames round a held altar, in turn. */
const FLAMES: readonly (readonly [number, number])[] = [
  [-1, -2],
  [0, -2],
  [1, -2],
  [2, -2],
  [2, -1],
  [2, 0],
  [2, 1],
  [2, 2],
  [1, 2],
  [0, 2],
  [-1, 2],
  [-2, 2],
  [-2, 1],
  [-2, 0],
  [-2, -1],
  [-2, -2],
];

interface Member {
  name: string;
  silver: number;
  active: boolean;
  /** When quitting ends, if they are quitting. */
  resignAt?: number;
  /** Whether they were ever a member: one who joins again begins at no silver. */
  joinedBefore?: boolean;
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  stolen: number;
  returned: number;
  disarmed: number;
  totalKills: number;
  totalDeaths: number;
}
interface GuildStats {
  name: string;
  score: number;
  kills: number;
  returned: number;
}
interface PlayerStats {
  name: string;
  /** Their guild, by id, as they fought: whose kills, altars and sigils are theirs five times over. */
  guild?: string;
  kills: number;
  deaths: number;
  assists: number;
  stolen: number;
  returned: number;
  disarmed: number;
}
interface Team {
  key: string;
  name: string;
  /** Its guilds, by id. */
  guilds: string[];
  score: number;
  silver: number;
  /** Of its silver, what its kills, altars and sigils brought (Publish 87): in all, and by the guilds that had them. */
  earned?: number;
  earnedBy?: Record<string, number>;
  kills: number;
  deaths: number;
  assists: number;
  stolen: number;
  returned: number;
  vice: number;
  virtue: number;
  disarmed: number;
  players: Record<string, PlayerStats>;
}
interface AltarState {
  at: { x: number; y: number; z: number };
  pieces: number[];
  braziers: number[];
  torches: number[];
  lit: boolean;
  /** Who holds it now, and how far the flames have gone. */
  holder?: string;
  ticks?: number;
}
interface Battle {
  city: string;
  startedAt: number;
  endsAt: number;
  teams: Team[];
  messages: string[];
  altars: AltarState[];
  altarIndex: number;
  nextAltarAt?: number;
  nextSigilAt?: number;
  sigil?: number;
  sigilHome?: { x: number; y: number; z: number };
  sigilStolen?: boolean;
  priests: number[];
  traps: number[];
  turrets: number[];
  killCooldown: Record<string, number>;
  lastOccupation: number;
  nextAnnouncement: number;
  nextManaSpike: number;
  spikeEndsAt: number;
  warned: number[];
  /** Of those warned, the ones whose minute is still running, by serial: when they were warned. */
  warnedAt?: Record<string, number>;
  seen: Record<string, string>;
}

export interface ViceVsVirtue {
  /** Whether someone is an active member (a pet or summons is its master's). */
  isVvV(who: Being): boolean;
  /** A member, or a non-member who has joined their fights. */
  isCombatant(who: Being): boolean;
  /** Whether two are at odds: both in it, and neither of the other's guild or alliance. */
  foes(a: Being, b: Being): boolean;
  /** As `foes`, where they may fight: on Felucca. */
  enemies(viewer: Being, target: Being): boolean;
  /** The same, to be asked of many who see someone at once: undefined if they have no part in it. */
  enemiesOf(target: Being): ((viewer: Being) => boolean) | undefined;
  isVvVItem(thing: Thing): boolean;
  carriesSigil(who: Being): boolean;
  /** Whether someone stands in the city of a battle being fought, where the guards are off. */
  unguarded(who: Being | Spot): boolean;
  silverOf(serial: number): number | undefined;
  setSilver(serial: number, silver: number): number | undefined;
}

export default system(
  'vvv',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    command,
    forbid,
    nameAs,
    onArrive,
    onDeath,
    onGive,
    onHarm,
    onHurt,
    onLogin,
    onLogout,
    onUseBeing,
    on,
  }) => {
    const random = (n: number): number => Math.floor(Math.random() * n);
    const between = (lo: number, hi: number): number => lo + random(hi - lo + 1);

    // ---- the store -----------------------------------------------------------------

    const member = (serial: number): Member | undefined => store.get<Member>(`member:${serial}`);
    const saveMember = (serial: number, m: Member): void => store.set(`member:${serial}`, m);
    const memberSerials = (): number[] =>
      store
        .keys()
        .filter((key) => key.startsWith('member:'))
        .map((key) => Number(key.slice(7)));
    const guildStats = (id: string): GuildStats | undefined => store.get<GuildStats>(`guild:${id}`);
    const exempt = (): string[] => store.get<string[]>('exempt') ?? [];
    const battle = (): Battle | undefined => store.get<Battle>('battle');
    const saveBattle = (b: Battle | undefined): void =>
      b ? store.set('battle', b) : store.delete('battle');
    const cooldownEnds = (): number => store.get<number>('cooldownEnds') ?? 0;

    type Guilds = {
      guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
      relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
      details(id: string): { alliance?: string; members: number[] } | undefined;
    };
    const guilds = (): Guilds | undefined => use<Guilds>('guilds');
    const guildOf = (who: Being) => guilds()?.guildOf(who);
    const isYoung = (who: Being): boolean =>
      use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;
    const nameOf = (serial: number): string =>
      shard.nameOf(serial) ?? member(serial)?.name ?? 'someone';

    /** Who answers for a being: a pet's or a summons's master. */
    const owner = (who: Being): Being => (who.master && !who.isPlayer ? who.master : who);

    function isVvV(who: Being): boolean {
      const one = owner(who);
      return one.isPlayer && member(one.serial)?.active === true;
    }
    /** A participant's record: when they last fought or helped, and whom they helped (they are no foe of that one's side). An earlier save kept the time alone. */
    type Participant = { at: number; friend?: number };
    const participantOf = (serial: number): Participant | undefined => {
      const kept = store.get<Participant | number>(`participant:${serial}`);
      const one = typeof kept === 'number' ? { at: kept } : kept;
      return one && Date.now() - one.at < PARTICIPANT_MINUTES * MINUTE ? one : undefined;
    };
    const isParticipant = (who: Being): boolean => participantOf(owner(who).serial) !== undefined;
    const isCombatant = (who: Being): boolean => isVvV(who) || isParticipant(who);

    /** Of one guild, or guilds of one alliance. */
    function allied(a: Being, b: Being): boolean {
      const [x, y] = [owner(a), owner(b)];
      if (x.is(y)) return true;
      const [ga, gb] = [guildOf(x), guildOf(y)];
      if (ga && gb && ga.id === gb.id) return true;
      if (ga !== undefined && gb !== undefined && guilds()?.relation(x, y) === 'ally') return true;
      // One who came into the fight by helping a member is of that member's side.
      const friendly = (one: Being, to: Being, guild: { id: string } | undefined): boolean => {
        const friend = participantOf(one.serial)?.friend;
        if (friend === undefined) return false;
        if (friend === to.serial) return true;
        const theirs = shard.being(friend);
        const friendGuild = theirs ? guildOf(theirs) : undefined;
        return friendGuild !== undefined && friendGuild.id === guild?.id;
      };
      return friendly(x, y, gb) || friendly(y, x, ga);
    }
    function foes(a: Being, b: Being): boolean {
      const [x, y] = [owner(a), owner(b)];
      if (x.is(y) || !x.isPlayer || !y.isPlayer) return false;
      if (!isCombatant(x) || !isCombatant(y)) return false;
      return !allied(x, y);
    }
    const enemies = (viewer: Being, target: Being): boolean =>
      viewer.map === FACET && target.map === FACET && foes(viewer, target);
    /** Whether each who looks is an enemy of someone; nothing for one who has no part in it. */
    const enemiesOf = (target: Being): ((viewer: Being) => boolean) | undefined =>
      target.map === FACET && isCombatant(owner(target))
        ? (viewer) => enemies(viewer, target)
        : undefined;

    /** A side of a battle: its alliance, or the guild alone. */
    function teamKeyOf(who: Being): { key: string; name: string; guild: string } | undefined {
      const g = guildOf(owner(who));
      if (!g) return undefined;
      const alliance = guilds()?.details(g.id)?.alliance;
      return alliance
        ? { key: `alliance:${alliance}`, name: alliance, guild: g.id }
        : { key: `guild:${g.id}`, name: g.abbreviation || g.name, guild: g.id };
    }

    const tellVvV = (cliloc: number, args?: string): void => {
      for (const who of shard.players())
        if (isVvV(who))
          who.tellCliloc(cliloc, undefined, { hue: 0x34, ...(args !== undefined ? { args } : {}) });
    };

    // ---- joining and leaving -----------------------------------------------------------

    function join(who: Being): string | undefined {
      if (!who.isPlayer) return 'Only players join.';
      const g = guildOf(who);
      if (!g) return 'Only a member of a guild may join Vice vs Virtue.';
      if (isYoung(who)) {
        who.tellCliloc(SAYS.young);
        return 'Young players may not join.';
      }
      const was = member(who.serial);
      if (was?.active) {
        if (was.resignAt !== undefined) return 'They are quitting Vice vs Virtue.';
        return 'They are a member already.';
      }
      saveMember(who.serial, {
        ...(was ?? blank(who)),
        name: who.name,
        active: true,
        resignAt: undefined,
        // A first member has 2,000; one who rejoins begins at none.
        silver: was?.joinedBefore ? 0 : START_SILVER,
        joinedBefore: true,
      });
      who.tellCliloc(SAYS.joined);
      who.tellCliloc(SAYS.guildUpdated, undefined, { args: g.name });
      who.showAfresh();
      engine.announce('vvv.joined', { ...engine.describe(who), guild: g.name });
      after(0, () => checkBattle(who));
      return undefined;
    }
    const blank = (who: Being): Member => ({
      name: who.name,
      silver: 0,
      active: false,
      score: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      stolen: 0,
      returned: 0,
      disarmed: 0,
      totalKills: 0,
      totalDeaths: 0,
    });

    /** Begins someone's three days of quitting: false if they were not a member, or were quitting already. */
    function resign(serial: number, quitGuild = false): boolean {
      const m = member(serial);
      if (!m?.active || m.resignAt !== undefined) return false;
      const who = shard.being(serial);
      const days = who?.isStaff ? 1 / 1440 : RESIGN_DAYS;
      saveMember(serial, { ...m, resignAt: Date.now() + days * DAY });
      if (quitGuild) who?.tellCliloc(SAYS.quitGuild);
      engine.announce('vvv.resigning', { serial, name: m.name, until: Date.now() + days * DAY });
      return true;
    }
    /** Out of it, at once: at the end of their quitting, or by staff. */
    function remove(serial: number, why: 'resigned' | 'staff'): boolean {
      const m = member(serial);
      if (!m?.active) return false;
      saveMember(serial, { ...m, active: false, resignAt: undefined });
      const who = shard.being(serial);
      if (who) {
        who.tellCliloc(SAYS.noLonger);
        who.showAfresh();
        // What only a member may wear comes off.
        for (const { thing } of who.worn()) if (isVvVItem(thing)) who.stow(thing);
      }
      engine.announce('vvv.left', { serial, name: m.name, why });
      return true;
    }
    function checkResignation(who: Being): void {
      const m = member(who.serial);
      if (m?.active && m.resignAt !== undefined && m.resignAt <= Date.now())
        remove(who.serial, 'resigned');
    }

    /** The signup window (ConfirmSignup): its words, and I Accept!. */
    function showSignup(who: Being): void {
      if (isYoung(who)) return who.tellCliloc(SAYS.young);
      signupWindow().showThen(who, (answer) => {
        if (answer?.pressed !== true) return;
        const problem = join(who);
        if (problem && !problem.startsWith('Young')) who.tell(problem);
      });
    }

    /** The guild window's My Guild page: Vice vs Virtue's buttons drawn there, and pressed (game/social/guilds-se.ts). */
    GUILD_PAGE.fill('vice vs virtue', {
      draw: (view, press) =>
        guildPageBoxes(member(view.serial)?.active === true, view.resigning, (value) =>
          press(value),
        ),
      answer: (value, view) => {
        const who = shard.being(view.serial);
        if (who) guildPagePressed(who, value as GuildPagePress, view);
      },
    });
    /** One of its buttons on the page pressed; asked to be sure of resigning, the page is shown again. */
    function guildPagePressed(who: Being, pressed: GuildPagePress, view: GuildPageView): void {
      if (pressed === 'join') {
        if (isYoung(who)) who.tellCliloc(SAYS.young);
        else showSignup(who);
      } else if (pressed === 'resign') {
        const m = member(who.serial);
        if (m?.resignAt !== undefined) who.tellCliloc(SAYS.inResign);
        else if (view.resigning) {
          who.tellCliloc(SAYS.resigning);
          resign(who.serial);
        } else {
          who.tellCliloc(SAYS.resignSure);
          view.again?.(true);
        }
      } else showLeaderboard(who, 'players');
    }

    // Leaving a guild while a member begins the three days.
    on('guild.left', (data) => {
      const serial = Number(data['serial']);
      if (Number.isFinite(serial) && member(serial)?.active) resign(serial, true);
    });

    onLogin((who) => {
      after(1, () => {
        if (who.gone) return;
        checkResignation(who);
        after(1, () => !who.gone && checkBattle(who));
      });
    });

    // A member shows "[VvV]" after their name on Felucca.
    nameAs((who) =>
      who.isPlayer && who.map === FACET && isVvV(who) ? { after: '[VvV]' } : undefined,
    );

    // ---- who may do what to whom ------------------------------------------------------

    // Members at odds may not help one another, anywhere.
    forbid('help', (by, target) => {
      if (by.isStaff || owner(by).is(owner(target))) return undefined;
      if (foes(by, target)) return { cliloc: 1001017 }; // You cannot perform beneficial acts on your target.
      helped(owner(by), owner(target));
      return undefined;
    });

    // A non-member who attacks a member, unprovoked, on Felucca joins the fight.
    onHarm((attacker, target) => {
      const [by, to] = [owner(attacker), owner(target)];
      if (!by.isPlayer || by.isStaff || !to.isPlayer || by.is(to) || by.map !== FACET) return;
      if (isVvV(by) || !isVvV(to) || allied(by, to)) return;
      if (by.quarrels.aggressors.has(to.serial)) return;
      participate(by);
    });
    /** A non-member who helps a member in a fight with another member, on Felucca, joins it on that member's side. */
    function helped(by: Being, to: Being): void {
      if (!by.isPlayer || !to.isPlayer || by.map !== FACET || to.map !== FACET) return;
      if (isVvV(by) || !isVvV(to)) return;
      const fighting = [...to.quarrels.aggressors.keys(), ...to.quarrels.aggressed.keys()].some(
        (serial) => {
          const other = shard.being(serial);
          return other !== undefined && isVvV(other);
        },
      );
      if (fighting) participate(by, to);
    }
    /** Makes a participant of a non-member, or begins their two hours again. */
    function participate(who: Being, friend?: Being): void {
      if (isVvV(who)) return;
      const was = participantOf(who.serial);
      // Their time is not written afresh at every blow.
      if (was && was.friend === (friend?.serial ?? was.friend) && Date.now() - was.at < 30_000)
        return;
      const side = friend?.serial ?? was?.friend;
      store.set(`participant:${who.serial}`, {
        at: Date.now(),
        ...(side !== undefined ? { friend: side } : {}),
      } satisfies Participant);
      if (!was) who.showAfresh();
    }
    // A participant is one for two hours after they last fought or helped, and only on Felucca.
    every(10, () => {
      for (const key of store.keys()) {
        if (!key.startsWith('participant:')) continue;
        const serial = Number(key.slice(12));
        const who = shard.being(serial);
        if (participantOf(serial) !== undefined && (!who || who.map === FACET)) continue;
        store.delete(key);
        who?.showAfresh();
      }
    });

    // The harm each one did each member and participant, for the kill's credit.
    const harm = new Map<number, Map<number, number>>();
    /** Their hit points when last hurt: what the blow that kills them takes. */
    const lastHits = new Map<number, number>();
    function harmedOne(who: Being, by: Being | undefined, amount: number): void {
      if (!who.isPlayer || !by || amount <= 0 || !isCombatant(who)) return;
      const from = owner(by);
      if (!from.isPlayer || from.is(who)) return;
      const done = harm.get(who.serial) ?? new Map<number, number>();
      done.set(from.serial, (done.get(from.serial) ?? 0) + amount);
      harm.set(who.serial, done);
    }
    onHurt((who, by, amount) => {
      harmedOne(who, by, amount);
      if (who.isPlayer && isCombatant(who)) lastHits.set(who.serial, who.hits);
    });

    onDeath((victim, killer) => {
      // The blow that killed them is harm done too: what they had left when last hurt.
      harmedOne(
        victim,
        killer,
        use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(victim) ??
          lastHits.get(victim.serial) ??
          victim.hitsMax,
      );
      lastHits.delete(victim.serial);
      const done = harm.get(victim.serial);
      harm.delete(victim.serial);
      if (!victim.isPlayer) return;
      dropSigilOf(victim);
      // A participant is one no longer once a member kills them (Publish 87).
      if (isParticipant(victim) && killer && isVvV(killer) && !owner(killer).is(victim)) {
        store.delete(`participant:${victim.serial}`);
        after(0, () => !victim.gone && victim.showAfresh());
      }
      if (!isCombatant(victim) && !isParticipant(victim)) return;
      const tally = new Map(done ?? []);
      const blow = killer ? owner(killer) : undefined;
      if (blow?.isPlayer && !blow.is(victim) && !tally.has(blow.serial)) tally.set(blow.serial, 1);
      const foesOf = [...tally.entries()]
        .map(([serial, amount]) => [shard.being(serial), amount] as const)
        .filter((pair): pair is readonly [Being, number] => pair[0] !== undefined)
        .filter(([who]) => foes(victim, who))
        .sort((a, b) => b[1] - a[1]);
      if (foesOf.length === 0) return;
      skillLoss(victim);
      const vm = member(victim.serial);
      if (vm?.active) saveMember(victim.serial, { ...vm, totalDeaths: vm.totalDeaths + 1 });
      const b = battle();
      foesOf.forEach(([who], i) => {
        const km = member(who.serial);
        if (!km?.active) return;
        saveMember(who.serial, { ...km, totalKills: km.totalKills + 1 });
        if (b && vm?.active && inBattle(who, b) && inBattle(victim, b))
          score(i === 0 ? 'kill' : 'assist', who, victim);
      });
    });

    /** Who is under skill loss, by serial, until when by the game's clock: kept, that a restart or a reload neither ends it early nor leaves it on. */
    const skillLosses = (): Record<string, number> =>
      store.get<Record<string, number>>('skillLoss') ?? {};
    const inSkillLoss = {
      has: (serial: number): boolean => (skillLosses()[String(serial)] ?? 0) > engine.now(),
    };
    /** A third of every skill taken: laid afresh, on what they have without it. */
    function loseSkills(who: Being): void {
      for (const name of engine.skillNames()) who.setSkillMod(`vvv loss: ${name}`, name, undefined);
      for (const name of engine.skillNames()) {
        const points = who.skill(name);
        if (points > 0) who.setSkillMod(`vvv loss: ${name}`, name, -points / 3);
      }
    }
    function skillLoss(who: Being): void {
      if (inSkillLoss.has(who.serial)) return;
      store.set('skillLoss', {
        ...skillLosses(),
        [String(who.serial)]: engine.now() + SKILL_LOSS_SECONDS,
      });
      loseSkills(who);
      engine.later(SKILL_LOSS_SECONDS, () => endSkillLosses());
    }
    // Skill loss is not shed by leaving the game and coming back; one whose time ran out meanwhile is let go.
    onLogin((who) => {
      if (inSkillLoss.has(who.serial)) loseSkills(who);
      else clearSkillLoss(who.serial);
    });
    function clearSkillLoss(serial: number): boolean {
      const all = skillLosses();
      const was = (all[String(serial)] ?? 0) > engine.now();
      if (all[String(serial)] !== undefined) {
        const { [String(serial)]: _gone, ...rest } = all;
        void _gone;
        store.set('skillLoss', rest);
      }
      const now = shard.being(serial);
      if (now)
        for (const name of engine.skillNames())
          now.setSkillMod(`vvv loss: ${name}`, name, undefined);
      return was;
    }
    /** Those whose time is up let go: the loss taken off those in the game now, and off the rest as they come back. */
    function endSkillLosses(): void {
      const now = engine.now();
      for (const [serial, until] of Object.entries(skillLosses()))
        if (until <= now) clearSkillLoss(Number(serial));
    }
    // As the scripts are read: the loss laid again on those in the game who are still under it (a restart lost
    // it, a reload kept it), and taken from those whose time ran out while no timer was left to end it.
    for (const serial of Object.keys(skillLosses())) {
      const who = shard.being(Number(serial));
      if (!who) continue;
      if (inSkillLoss.has(who.serial)) loseSkills(who);
      else clearSkillLoss(who.serial);
    }
    every(10, endSkillLosses);

    // ---- the battles -----------------------------------------------------------------

    const cityOfBattle = (b: Battle): VvVCity => cityOf(b.city)!;
    const inCity = (at: Being | Spot, city: VvVCity): boolean =>
      (at.map ?? FACET) === FACET && engine.inPlace(city.name, at);
    const inBattle = (who: Being | Spot, b: Battle | undefined = battle()): boolean =>
      b !== undefined && inCity(who, cityOfBattle(b));
    const unguarded = (who: Being | Spot): boolean => inBattle(who);

    /** The sides of members in the game not of one guild or alliance, less one: how many may fight. */
    function enemyGuildCount(): number {
      const keys = new Set<string>();
      for (const who of shard.players()) {
        if (!isVvV(who)) continue;
        const t = teamKeyOf(who);
        if (t) keys.add(t.key);
      }
      return keys.size - 1;
    }

    function checkBattle(who?: Being): void {
      if (who && !isVvV(who)) return;
      const b = battle();
      if (b) {
        if (who) {
          who.tellCliloc(SAYS.battleActive, undefined, {
            args: `#${cityOfBattle(b).cliloc}`,
            hue: 0x34,
          });
          if (inBattle(who, b)) {
            showStatus(who, b);
            pointToAltar(who, b);
          }
        }
        return;
      }
      if (enemyGuildCount() < 1) {
        who?.tellCliloc(SAYS.needMore, undefined, { hue: 0x34 });
        return;
      }
      if (cooldownEnds() > Date.now()) {
        who?.tellCliloc(SAYS.concluded, undefined, { hue: 0x34 });
        return;
      }
      begin();
    }

    function begin(key?: string): Battle | undefined {
      if (battle()) return undefined;
      const last = store.get<string>('lastCity');
      const open = CITIES.filter((c) => !exempt().includes(c.key) && c.key !== last);
      const city =
        (key ? cityOf(key) : undefined) ??
        open[random(open.length)] ??
        (last && !exempt().includes(last) ? cityOf(last) : undefined);
      if (!city) {
        for (const who of shard.players())
          if (isVvV(who)) who.tell('[Guild][VvV] All VvV cities are currently exempt.');
        return undefined;
      }
      const now = Date.now();
      const b: Battle = {
        city: city.key,
        startedAt: now,
        endsAt: now + BATTLE.minutes * MINUTE,
        teams: [],
        messages: [],
        altars: city.altars.map((at) => raiseAltar(at)),
        altarIndex: -1,
        nextAltarAt: now + BATTLE.firstAltarSeconds * 1000,
        nextSigilAt: now + between(BATTLE.sigilSeconds[0], BATTLE.sigilSeconds[1]) * 1000,
        priests: [],
        traps: [],
        turrets: [],
        killCooldown: {},
        lastOccupation: now,
        nextAnnouncement: 0,
        nextManaSpike: 0,
        spikeEndsAt: 0,
        warned: [],
        seen: {},
      };
      store.set('lastCity', city.key);
      saveBattle(b);
      tellVvV(SAYS.battleActive, `#${city.cliloc}`);
      engine.announce('vvv.battle', { city: city.name, endsAt: b.endsAt });
      shard.log(`A Vice vs Virtue battle has begun in ${city.name}.`);
      return b;
    }

    function raiseAltar(at: { x: number; y: number; z: number }): AltarState {
      const pieces: number[] = [];
      const braziers: number[] = [];
      const lay = (graphic: number, dx: number, dy: number, dz = 0): Thing | undefined => {
        const made = shard.create(graphic, {
          map: FACET,
          x: at.x + dx,
          y: at.y + dy,
          z: at.z + dz,
        });
        if (!made) return undefined;
        made.setFixed(true);
        made.set('vvvAltar', true);
        pieces.push(made.serial);
        return made;
      };
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) lay(FLOOR, dx, dy);
      const virtue = random(8);
      const [a, b] = [CORNER_TILES[0][virtue]!, CORNER_TILES[1][virtue]!];
      for (const [tile, dx, dy] of [
        [a, -2, -2],
        [a + 1, -2, -1],
        [a + 2, -1, -1],
        [a + 3, -1, -2],
        [a, 1, 1],
        [a + 1, 1, 2],
        [a + 2, 2, 2],
        [a + 3, 2, 1],
        [b, -2, 1],
        [b + 1, -1, 1],
        [b + 2, -2, 2],
        [b + 3, -1, 2],
        [b, 1, -2],
        [b + 1, 2, -2],
        [b + 2, 1, -1],
        [b + 3, 2, -1],
      ] as const)
        lay(tile, dx, dy, 5);
      for (const [graphic, dx, dy] of EDGES) lay(graphic, dx, dy);
      for (const [dx, dy] of BRAZIERS) {
        const made = lay(BRAZIER, dx, dy);
        if (made) braziers.push(made.serial);
      }
      return { at, pieces, braziers, torches: [], lit: false };
    }
    function razeAltar(altar: AltarState): void {
      for (const serial of [...altar.pieces, ...altar.torches]) shard.thing(serial)?.remove();
    }

    const team = (b: Battle, who: Being): Team | undefined => {
      const t = teamKeyOf(who);
      if (!t) return undefined;
      let found = b.teams.find((one) => one.key === t.key);
      if (!found) {
        found = {
          key: t.key,
          name: t.name,
          guilds: [],
          score: 0,
          silver: 0,
          kills: 0,
          deaths: 0,
          assists: 0,
          stolen: 0,
          returned: 0,
          vice: 0,
          virtue: 0,
          disarmed: 0,
          players: {},
        };
        b.teams.push(found);
      }
      if (!found.guilds.includes(t.guild)) found.guilds.push(t.guild);
      return found;
    };
    const statsOf = (t: Team, who: Being): PlayerStats => {
      const stats = (t.players[String(who.serial)] ??= {
        name: who.name,
        kills: 0,
        deaths: 0,
        assists: 0,
        stolen: 0,
        returned: 0,
        disarmed: 0,
      });
      const guild = guildOf(owner(who))?.id;
      if (guild !== undefined && stats.guild === undefined) stats.guild = guild;
      return stats;
    };
    /** Silver for a kill, an altar or a sigil, had by these: theirs and their guilds' five times over at the end, their allies' twice (Publish 87). */
    function earn(t: Team, amount: number, by: readonly Being[]): void {
      t.silver += amount;
      t.earned = (t.earned ?? 0) + amount;
      const earnedBy = (t.earnedBy ??= {});
      const guilds = new Set(
        by.map((who) => guildOf(owner(who))?.id).filter((id) => id !== undefined),
      );
      for (const id of guilds) earnedBy[id] = (earnedBy[id] ?? 0) + amount;
    }
    /** What a member who fought for a side is given of its silver at the end. */
    function silverOf(t: Team, stats: PlayerStats): number {
      const earned = t.earned ?? 0;
      const own = stats.guild !== undefined ? (t.earnedBy?.[stats.guild] ?? 0) : 0;
      return t.silver - earned + own * BATTLE.guildFactor + (earned - own) * BATTLE.allyFactor;
    }
    /** The sides against one: the battle's other sides. */
    const opposition = (b: Battle, t: Team): number =>
      b.teams.filter((o) => o.key !== t.key).length;
    const silverFor = (b: Battle, t: Team, amount: number): number =>
      amount + opposition(b, t) * BATTLE.perOpponent;
    const say = (b: Battle, text: string): void => {
      b.messages.push(text);
      if (b.messages.length > 20) b.messages.splice(0, b.messages.length - 20);
    };

    type Scored = 'kill' | 'assist' | 'steal' | 'vice' | 'virtue' | 'disarm';
    function score(type: Scored, by: Being, victim?: Being): void {
      const b = battle();
      if (!b) return;
      const t = team(b, by);
      if (!t) return;
      const mine = statsOf(t, by);
      switch (type) {
        case 'kill': {
          mine.kills++;
          t.kills++;
          if (victim) {
            const vt = team(b, victim);
            if (vt) {
              statsOf(vt, victim).deaths++;
              vt.deaths++;
            }
            const until = b.killCooldown[String(victim.serial)] ?? 0;
            if (until <= Date.now()) {
              t.score += BATTLE.kill;
              earn(t, silverFor(b, t, BATTLE.silver.kill), [by]);
              say(b, `${by.name} has killed ${victim.name}!`);
              b.killCooldown[String(victim.serial)] =
                Date.now() + BATTLE.killCooldownMinutes * MINUTE;
            }
          }
          break;
        }
        case 'assist':
          mine.assists++;
          t.assists++;
          break;
        case 'steal':
          mine.stolen++;
          t.stolen++;
          say(b, `${by.name} has stolen the sigil!`);
          break;
        case 'vice':
        case 'virtue':
          t.score += BATTLE.turnIn;
          earn(t, silverFor(b, t, BATTLE.silver.turnIn), [by]);
          mine.returned++;
          t.returned++;
          if (type === 'vice') t.vice++;
          else t.virtue++;
          say(b, `${by.name} has returned the sigil!`);
          break;
        case 'disarm':
          mine.disarmed++;
          t.disarmed++;
          t.silver += silverFor(b, t, BATTLE.silver.disarm);
          say(b, `${by.name} has disarmed a trap!`);
          break;
      }
      saveBattle(b);
      engine.announce('vvv.scored', {
        ...engine.describe(by),
        how: type,
        side: t.name,
        score: t.score,
      });
      checkScore(b);
    }

    function checkScore(b: Battle): void {
      const leader = leaderOf(b);
      if (leader && leader.score >= BATTLE.scoreToWin) return void end();
      refreshAll(b);
    }
    const leaderOf = (b: Battle): Team | undefined =>
      [...b.teams].sort((x, y) => y.score - x.score)[0];

    function end(): boolean {
      const b = battle();
      if (!b) return false;
      for (const altar of b.altars) razeAltar(altar);
      for (const serial of [...b.traps, ...b.turrets, ...(b.sigil ? [b.sigil] : [])])
        removeThing(serial);
      for (const serial of b.priests) {
        const priest = priestOf(serial);
        if (priest) engine.remove(priest);
      }
      // Its tally: the winner's silver, then each side's to all who fought for it.
      const leader = leaderOf(b);
      if (leader) leader.silver += silverFor(b, leader, BATTLE.silver.win);
      const city = cityOfBattle(b);
      for (const t of b.teams) {
        for (const [key, stats] of Object.entries(t.players)) {
          const serial = Number(key);
          const m = member(serial);
          if (!m?.active) continue;
          saveMember(serial, {
            ...m,
            silver: Math.min(MOST_SILVER, m.silver + silverOf(t, stats)),
            score: m.score + t.score,
            kills: m.kills + stats.kills,
            deaths: m.deaths + stats.deaths,
            assists: m.assists + stats.assists,
            stolen: m.stolen + stats.stolen,
            returned: m.returned + stats.returned,
            disarmed: m.disarmed + stats.disarmed,
          });
        }
        for (const id of t.guilds) {
          const g = guildStats(id) ?? {
            name:
              shard
                .players()
                .map(guildOf)
                .find((one) => one?.id === id)?.name ?? id,
            score: 0,
            kills: 0,
            returned: 0,
          };
          store.set(`guild:${id}`, {
            ...g,
            score: g.score + t.score,
            kills: g.kills + t.kills,
            returned: g.returned + t.returned,
          });
        }
      }
      saveBattle(undefined);
      store.set('cooldownEnds', Date.now() + BATTLE.cooldownMinutes * MINUTE);
      for (const who of shard.players()) {
        if (!isVvV(who) || !inCity(who, city)) continue;
        who.pointAt(undefined);
        showStats(who, b);
      }
      tellVvV(SAYS.concluded);
      engine.announce('vvv.ended', {
        city: city.name,
        winner: leader?.name ?? null,
        sides: b.teams.map((t) => ({ name: t.name, score: t.score, silver: t.silver })),
      });
      after(BATTLE.cooldownMinutes * 60, () => checkBattle());
      return true;
    }
    function removeThing(serial: number): void {
      const thing = shard.thing(serial);
      if (!thing) return;
      for (const linked of (thing.data['links'] as number[] | undefined) ?? [])
        shard.thing(linked)?.remove();
      const turret = thing.data['base'];
      if (typeof turret === 'number') shard.thing(turret)?.remove();
      thing.remove();
    }

    // Every second, while a battle is fought.
    let ticks = 0;
    every(1, () => {
      ticks++;
      const b = battle();
      if (!b) {
        if (ticks % 10 === 0 && cooldownEnds() <= Date.now() && enemyGuildCount() >= 1) begin();
        return;
      }
      const now = Date.now();
      if (now >= b.endsAt) return void end();
      const city = cityOfBattle(b);
      participation(b, city);
      // Held a second at a time (Publish 89: "20 per second of occupation").
      b.lastOccupation = now;
      occupation(b, city);
      if (!battle()) return;
      if (b.nextAltarAt !== undefined && now >= b.nextAltarAt) {
        b.nextAltarAt = undefined;
        b.altarIndex = (b.altarIndex + 1) % b.altars.length;
        const altar = b.altars[b.altarIndex];
        if (altar) altar.lit = true;
        say(b, 'Fight for the altar!');
        for (const who of shard.players()) if (inCity(who, city)) pointToAltar(who, b);
      }
      if (ticks % BATTLE.altarTickSeconds === 0) holdAltars(b);
      if (!battle()) return;
      if (b.nextSigilAt !== undefined && now >= b.nextSigilAt && !shard.thing(b.sigil ?? 0)) {
        b.nextSigilAt = undefined;
        placeSigil(b, city);
      }
      // The sigil taken and its priests gone (slain, or taken away): they come again.
      if (b.sigilStolen && b.sigil !== undefined && ticks % 10 === 0) spawnPriests(b);
      turretsScan(b);
      saveBattle(b);
      if (ticks % 5 === 0) refreshAll(b);
    });

    /** Who is in the city: members shown the battle, non-members warned. */
    function participation(b: Battle, city: VvVCity): void {
      for (const who of shard.players()) {
        if (!inCity(who, city) || who.isStaff) continue;
        if (isVvV(who)) {
          const t = team(b, who);
          if (t && !who.dead) {
            statsOf(t, who);
            b.seen[String(who.serial)] = t.key;
          }
        } else if (!b.warned.includes(who.serial)) {
          b.warned.push(who.serial);
          (b.warnedAt ??= {})[String(who.serial)] = Date.now();
          warn(who);
        } else if (b.warnedAt?.[String(who.serial)] === undefined) {
          // Warned, their minute run, and still here: open to attack for as long as they stay.
          participate(who);
        }
      }
      // The minute of each one warned, by the clock, so that a restart does not lose it.
      for (const [key, at] of Object.entries(b.warnedAt ?? {})) {
        if (Date.now() - at < BATTLE.warnSeconds * 1000) continue;
        delete b.warnedAt![key];
        const serial = Number(key);
        warnings.get(serial)?.();
        warnings.delete(serial);
        const who = shard.being(serial);
        if (who && !who.gone && inCity(who, city) && !isVvV(who)) {
          if (!isParticipant(who)) who.tellCliloc(SAYS.openToAttack);
          participate(who);
        } else {
          // Gone from the city in time: warned afresh if they come again.
          b.warned = b.warned.filter((one) => one !== serial);
        }
      }
    }
    /** The warning windows open, by serial: how each is closed. */
    const warnings = new Map<number, () => void>();
    function warn(who: Being): void {
      warnings.set(
        who.serial,
        warnWindow().showThen(who, (answer) => {
          if (answer?.pressed === 'moongate') toMoongate(who);
        }),
      );
    }
    function toMoongate(who: Being): void {
      const gates =
        use<{
          gates(): readonly {
            map: number;
            towns: readonly { x: number; y: number; z: number }[];
          }[];
        }>('public-moongates')?.gates() ?? [];
      const near = gates
        .filter((g) => g.map === who.map)
        .flatMap((g) => g.towns)
        .sort(
          (x, y) => who.distanceTo({ ...x, map: who.map }) - who.distanceTo({ ...y, map: who.map }),
        )[0];
      if (near) {
        use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, {
          map: who.map,
          x: who.x,
          y: who.y,
          z: who.z,
        });
        engine.teleport(who, { map: who.map, x: near.x + 1, y: near.y + 1, z: near.z });
      } else {
        who.tellCliloc(SAYS.openToAttack);
        participate(who);
      }
    }

    /** Every second: a side alone in the city holds it. */
    function occupation(b: Battle, city: VvVCity): void {
      const present = new Map<string, Being>();
      for (const who of shard.players()) {
        if (!isVvV(who) || who.dead || who.hidden || !inCity(who, city)) continue;
        if (engine.houseAt({ map: who.map, x: who.x, y: who.y, z: who.z })) continue;
        if (use<EndlessAccounts>('endless-accounts')?.isEndless(who) === true) continue;
        const t = team(b, who);
        if (t) present.set(t.key, who);
      }
      const announce = Date.now() >= b.nextAnnouncement;
      if (present.size === 1) {
        const [key] = [...present.keys()];
        const t = b.teams.find((one) => one.key === key)!;
        t.score += BATTLE.occupy;
        if (announce) tellVvV(SAYS.occupying, t.name);
        // Its bar is shown afresh with the rest every five seconds; a win ends it at once.
        if (t.score >= BATTLE.scoreToWin) {
          saveBattle(b);
          return void end();
        }
      } else if (announce) tellVvV(SAYS.unoccupied);
      if (announce) b.nextAnnouncement = Date.now() + BATTLE.announceSeconds * 1000;
    }

    /** Every two seconds: who stands on the lit altar. */
    function holdAltars(b: Battle): void {
      const altar = b.altars.find((one) => one.lit);
      if (!altar) return;
      const on = shard
        .players()
        .filter(
          (who) =>
            !who.dead &&
            who.map === FACET &&
            Math.abs(who.x - altar.at.x) <= 2 &&
            Math.abs(who.y - altar.at.y) <= 2 &&
            isVvV(who) &&
            guildOf(who) !== undefined,
        );
      const sides = new Set(on.map((who) => teamKeyOf(who)!.key));
      // None on it, or another side on it: the flames go out.
      if (sides.size !== 1 || (altar.holder && !sides.has(altar.holder))) {
        if (altar.holder) {
          for (const serial of altar.torches) shard.thing(serial)?.remove();
          altar.torches = [];
          altar.holder = undefined;
          altar.ticks = 0;
        }
        if (sides.size !== 1) return;
      }
      const [key] = [...sides];
      altar.holder = key;
      const tick = altar.ticks ?? 0;
      const flame = FLAMES[tick];
      if (flame)
        engine.sparkle(
          { map: FACET, x: altar.at.x + flame[0], y: altar.at.y + flame[1], z: altar.at.z + 7 },
          0x3709,
          0x208,
        );
      // A brazier lit at every fourth flame.
      if ((tick + 1) % 4 === 0) {
        const brazier = shard.thing(altar.braziers[Math.floor(tick / 4)] ?? 0);
        const spot = brazier?.spot;
        if (spot) {
          const torch = shard.create(TORCH, {
            map: FACET,
            x: spot.x,
            y: spot.y,
            z: (spot.z ?? 0) + 17,
          });
          if (torch) {
            torch.setFixed(true);
            altar.torches.push(torch.serial);
          }
          engine.soundAt({ map: FACET, ...spot }, 0x47);
        }
      }
      altar.ticks = tick + 1;
      if (altar.ticks < BATTLE.altarTicks) return;
      // Claimed.
      altar.lit = false;
      altar.holder = undefined;
      altar.ticks = 0;
      const torches = altar.torches;
      altar.torches = [];
      after(120, () => torches.forEach((serial) => shard.thing(serial)?.remove()));
      const t = b.teams.find((one) => one.key === key) ?? team(b, on[0]!);
      if (!t) return;
      engine.sparkle({ map: FACET, ...altar.at }, 0x373a, 0x11b);
      t.score += BATTLE.altar;
      earn(
        t,
        silverFor(b, t, BATTLE.silver.altar),
        on.filter((who) => team(b, who)?.key === t.key),
      );
      say(b, `${t.name} claimed the altar!`);
      for (const who of shard.players()) if (inCity(who, cityOfBattle(b))) who.pointAt(undefined);
      b.nextAltarAt = Date.now() + BATTLE.nextAltarSeconds * 1000;
      engine.announce('vvv.scored', { how: 'altar', side: t.name, score: t.score });
      saveBattle(b);
      checkScore(b);
    }
    function pointToAltar(who: Being, b: Battle): void {
      const altar = b.altars.find((one) => one.lit);
      if (altar && isVvV(who)) who.pointAt({ map: FACET, ...altar.at });
    }

    // ---- the sigil -----------------------------------------------------------------------

    function placeSigil(b: Battle, city: VvVCity): void {
      const home = city.sigils[random(city.sigils.length)]!;
      const sigil = shard.create('vvv sigil', { map: FACET, ...home });
      if (!sigil) return;
      sigil.setHidden(true);
      sigil.setFixed(true);
      b.sigil = sigil.serial;
      b.sigilHome = home;
      b.sigilStolen = false;
    }
    const sigilThing = (): Thing | undefined => {
      const b = battle();
      return b?.sigil ? shard.thing(b.sigil) : undefined;
    };
    const carriesSigil = (who: Being): boolean => {
      const sigil = sigilThing();
      return sigil !== undefined && sigil.holder?.is(who) === true;
    };
    /** The sigil goes back to where it lay, hidden again. */
    function sendSigilHome(): void {
      const b = battle();
      const sigil = sigilThing();
      if (!b || !sigil || !b.sigilHome) return;
      sigil.place({ map: FACET, ...b.sigilHome });
      sigil.setHidden(true);
      sigil.setFixed(true);
    }
    function dropSigilOf(who: Being): void {
      // A cursed thing, it falls to the ground where its carrier died, to be taken again.
      const sigil = sigilThing();
      if (!sigil || !sigil.holder?.is(who)) return;
      sigil.place({ map: who.map, x: who.x, y: who.y, z: who.z });
    }
    /** The sigil carried by nobody in the world (one held over a shutdown, its carrier not back) goes home, to be taken again. */
    function sigilAstray(): void {
      const sigil = sigilThing();
      if (!sigil || sigil.spot) return;
      const holder = sigil.holder;
      if (!holder || !shard.being(holder.serial)) sendSigilHome();
    }
    after(0, sigilAstray);
    every(10, sigilAstray);
    onLogout((who) => {
      const sigil = sigilThing();
      if (sigil && sigil.holder?.serial === who.serial) sendSigilHome();
      harm.delete(who.serial);
      warnings.delete(who.serial);
      if ((trapWait.get(who.serial) ?? 0) <= Date.now()) trapWait.delete(who.serial);
    });

    function stealSigil(by: Being, sigil: Thing): void {
      const b = battle();
      if (!b || b.sigil !== sigil.serial) return by.tellCliloc(502710); // You can't steal that!
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyParticipants);
      if (by.skill('Stealing') < 100) return by.tellCliloc(SAYS.useStealing);
      const holder = sigil.holder;
      if (holder?.is(by)) return;
      if (holder && !foes(by, holder)) return by.tellCliloc(502710); // You can't steal that!
      const at = holder ?? sigil.spot;
      if (!at || by.distanceTo(holder ?? { map: sigil.map ?? FACET, ...sigil.spot! }) > 1)
        return by.tellCliloc(502703); // You must be standing next to an item to steal it.
      if (sigil.hidden && !holder) return by.tellCliloc(502710);
      sigil.setFixed(false);
      if (!by.pack || !sigil.putIn(by.pack)) return by.tellCliloc(502710);
      by.tellCliloc(502724); // You succesfully steal the item.
      holder?.tellCliloc(502714); // You notice an attempt to steal...
      if (!b.sigilStolen) {
        b.sigilStolen = true;
        spawnPriests(b);
      }
      saveBattle(b);
      score('steal', by);
    }
    /** A priest by a serial the battle keeps: saved, with the robe of its side, it is there after a restart too. */
    const priestOf = (serial: number): Being | undefined => shard.creature(serial, 'vvvpriest');
    function spawnPriests(b: Battle): void {
      if (b.priests.some((serial) => priestOf(serial))) return;
      const [x, y, w, h] = cityOfBattle(b).priests;
      b.priests = (['vice', 'virtue'] as const).flatMap((side) => {
        const at = { map: FACET, x: x + random(w), y: y + random(h) };
        const priest = shard.spawn('vvv priest', { ...at, z: engine.standableZ(at) ?? 0 });
        if (!priest) return [];
        priest.data['side'] = side;
        priest.rename(side === 'vice' ? 'the Priest of Vice' : 'the Priest of Virtue');
        priest.dress(0x4b9d, 22, { hue: side === 'vice' ? VICE_HUE : VIRTUE_HUE });
        return [priest.serial];
      });
    }
    // The sigil handed in to a priest.
    onGive((giver, receiver, thing) => {
      if (receiver.kind === 'vvvpriest') {
        const b = battle();
        if (!b || thing.serial !== b.sigil || !isVvV(giver) || giver.distanceTo(receiver) > 2)
          return false;
        const side = receiver.data['side'] === 'vice' ? 'vice' : 'virtue';
        thing.remove();
        b.sigil = undefined;
        b.nextSigilAt = Date.now() + BATTLE.nextSigilSeconds * 1000;
        const priests = b.priests;
        b.priests = [];
        b.sigilStolen = false;
        saveBattle(b);
        after(4, () =>
          priests.forEach((serial) => {
            const priest = priestOf(serial);
            if (priest) engine.remove(priest);
          }),
        );
        score(side, giver);
        return true;
      }
      if (receiver.kind === 'silvertrader') return convertForGargoyle(giver, receiver, thing);
      if (isSteed(receiver) && thing.kind === 'essence of courage') {
        if (!receiver.master?.is(giver)) return false;
        readiness(receiver, thing.amount);
        thing.remove();
        return true;
      }
      return false;
    });

    // Its carrier keeps to the city.
    forbid('step', (who, to) => {
      if (!who.isPlayer || !carriesSigil(who)) return undefined;
      const b = battle();
      if (!b || inBattle({ map: who.map, ...to }, b)) return undefined;
      return true;
    });

    // ---- finding hidden things: the sigil and the traps ---------------------------------------

    /** Detecting Hidden at a spot: the sigil and the enemy traps within reach of it. */
    function reveal(by: Being, at: Spot, range: number): number {
      if (!isVvV(by)) return 0;
      const skill = by.skill('Detecting Hidden');
      let found = 0;
      const near = (thing: Thing): boolean => {
        const spot = thing.spot;
        return (
          spot !== undefined &&
          thing.map === (at.map ?? by.map) &&
          Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y)) <= range
        );
      };
      const sigil = sigilThing();
      if (sigil && sigil.hidden && !sigil.holder && near(sigil) && random(100) <= skill) {
        showSigil(sigil);
        found++;
      }
      for (const serial of battle()?.traps ?? []) {
        const trap = shard.thing(serial);
        if (!trap || !trap.hidden || !near(trap)) continue;
        if (!trapFoe(trap, by)) continue;
        if (random(100) <= skill) {
          showTrap(trap);
          found++;
        }
      }
      return found;
    }
    const showSigil = (sigil: Thing): void => sigil.setHidden(false);

    /**
     * Detecting Hidden in passing (`skills/passive-detection.ts`, at most once in two seconds, from
     * High Seas): a walker of 80 or more may sense the hidden sigil within four tiles, a roll out of
     * three hundred against their skill; sensed, they are told something is hidden near, and it
     * stays hidden. An enemy trap within six may be noticed, out of six hundred: "[trapped]" over it
     * for the walker alone, and it shows (hidden traps are not drawn at all here, so it is shown for
     * the words to stand over it).
     */
    function sense(who: Being, range: number): boolean {
      const b = battle();
      if (!b || who.map !== FACET || !isVvV(who) || !isCombatant(who)) return false;
      const skill = who.skill('Detecting Hidden');
      if (skill < 80) return false;
      let sensed = false;
      const sigil = sigilThing();
      if (
        sigil &&
        sigil.hidden &&
        !sigil.holder &&
        sigil.spot &&
        who.distanceTo({ map: FACET, ...sigil.spot }) <= Math.min(range, 4) &&
        random(300) < skill
      )
        sensed = true;
      for (const serial of [...b.traps]) {
        const trap = shard.thing(serial);
        const spot = trap?.spot;
        if (!trap || !spot || !trap.hidden || !trapFoe(trap, who)) continue;
        if (who.distanceTo({ map: FACET, ...spot }) > Math.min(range, 6)) continue;
        if (random(600) < skill) {
          showTrap(trap);
          who.tellCliloc(500813, trap, { hue: 0x21 }); // [trapped]
        }
      }
      return sensed;
    }

    // A trap goes off for an enemy who comes near (proximity) or steps on it (tripwire).
    onArrive((who) => {
      if (!who.isPlayer || who.map !== FACET) return;
      const b = battle();
      if (!b || !isCombatant(who)) return;
      for (const serial of [...b.traps]) {
        const trap = shard.thing(serial);
        const spot = trap?.spot;
        if (!trap || !spot || !trapFoe(trap, who)) continue;
        const distance = who.distanceTo({ map: FACET, ...spot });
        const proximity = trap.data['deploy'] !== 'tripwire';
        if ((proximity && distance <= 3) || (!proximity && distance === 0)) detonate(trap, who);
      }
    });

    // ---- the traps -------------------------------------------------------------------------

    const trapOwner = (trap: Thing): Being | undefined =>
      shard.being(Number(trap.data['owner'] ?? 0));
    /** Whether a trap goes off for someone: a combatant at odds with its layer (or anyone's, if its layer is gone). */
    function trapFoe(trap: Thing, who: Being): boolean {
      const layer = trapOwner(trap);
      if (!isCombatant(who)) return false;
      if (!layer) return true;
      return foes(layer, who);
    }
    const linksOf = (trap: Thing): Thing[] => {
      const root = shard.thing(Number(trap.data['parent'] ?? trap.serial)) ?? trap;
      return [
        root,
        ...((root.data['links'] as number[] | undefined) ?? []).map((s) => shard.thing(s)),
      ].filter((one): one is Thing => one !== undefined);
    };
    function showTrap(trap: Thing): void {
      for (const one of linksOf(trap)) {
        one.setHidden(false);
        one.setSeenBy(undefined);
        engine.setGraphic(one, TRAP_SEEN);
      }
    }
    function takeTrap(trap: Thing): void {
      const b = battle();
      const all = linksOf(trap);
      for (const one of all) one.remove();
      if (b) {
        const gone = new Set(all.map((one) => one.serial));
        b.traps = b.traps.filter((serial) => !gone.has(serial));
        saveBattle(b);
      }
    }
    function detonate(trap: Thing, who: Being): void {
      const kind = trap.data['trap'] as TrapKind;
      const numbers = TRAPS[kind];
      if (!numbers) return;
      const layer = trapOwner(trap);
      takeTrap(trap);
      let amount = between(numbers.harm[0], numbers.harm[1]);
      if (trap.data['deploy'] === 'tripwire') amount *= 2;
      const combat = use<{
        harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
      }>('combat');
      const specials = use<{
        wound?(who: Being, seconds: number): void;
        beginBleed?(attacker: Being, target: Being, splinter: boolean): boolean;
      }>('weapon-abilities');
      const at = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (layer) engine.harmed(layer, who);
      combat?.harm(who, amount, { ...numbers.kinds }, layer);
      switch (kind) {
        case 'explosion':
          engine.sparkle(at, 0x36bd, 0x307);
          break;
        case 'poison':
          who.poison(4, layer);
          engine.sparkle(at, 0x1145, 0x230);
          break;
        case 'freezing':
          who.paralyze(5);
          engine.sparkle(at, 0x374a, 0x1fb);
          break;
        case 'shocking':
          who.lightning();
          specials?.wound?.(who, 3);
          break;
        case 'blades':
          engine.sparkle(at, 0x11ad, 0x218);
          if (specials?.beginBleed?.(layer ?? who, who, false)) who.tellCliloc(1060160); // You are bleeding!
          break;
      }
    }
    function disarmTrap(by: Being, trap: Thing): boolean {
      if (trap.kind !== 'vvv trap') return false;
      if (!isVvV(by)) {
        by.tellCliloc(SAYS.onlyVvV);
        return true;
      }
      const layer = trapOwner(trap);
      const mine = layer?.is(by) === true;
      if (mine || (by.skill('Remove Trap') - 80) / 20 > Math.random()) {
        const kind = trap.data['trap'];
        takeTrap(trap);
        const kit = by.give('vvv trap kit');
        kit?.set('trap', kind);
        kit?.set('vvv', true);
        if (!mine && layer && !allied(by, layer) && battle()) score('disarm', by);
        else if (!mine && !layer && battle()) score('disarm', by);
      } else detonate(trap, by);
      return true;
    }

    /** A trap kit used: proximity or tripwire, then where. */
    function useTrapKit(kit: Thing, by: Being): void {
      if (!kit.holder?.is(by)) return by.tellCliloc(1042004); // That must be in your pack for you to use it
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyParticipants);
      const b = battle();
      if (!b || !inBattle(by, b)) return by.tellCliloc(SAYS.onlyBattle);
      if (b.traps.filter((s) => shard.thing(s)).length >= BATTLE.maxTraps)
        return by.tellCliloc(1155407); // The trap limit for this battle has been reached!
      if ((trapWait.get(by.serial) ?? 0) > Date.now()) return by.tellCliloc(1155408); // You must wait a few moments before attempting to place another trap.
      pickFromThen<(typeof DEPLOYS)[number]>(
        by,
        {
          title: 'Trap Kit',
          intro: 'How will the trap be set?',
          kind: TRAP_KIND,
          items: DEPLOYS,
          label: (one) => one.label,
        },
        (choice) => {
          if (choice === undefined || !kit.exists) return;
          const deploy: Deploy = choice.value;
          by.tellCliloc(1155409); // Where do you want to place the trap?
          by.pickThen(
            (picked) => {
              const spot = picked?.spot ?? picked?.thing?.spot;
              if (!spot || !kit.exists) return;
              const there = { map: by.map, ...spot };
              if (!battle() || !inBattle(there)) return by.tellCliloc(SAYS.onlyBattle);
              if (by.distanceTo(there) > 2 || !by.lineTo(there)) return by.tellCliloc(1042261); // You cannot place the trap there.
              if (deploy === 'proximity') return layTraps(kit, by, deploy, [there]);
              by.tellCliloc(1155410); // Target the location to run the tripwire...
              by.pickThen(
                (end) => {
                  const to = end?.spot ?? end?.thing?.spot;
                  if (!to || !kit.exists) return;
                  const far = Math.max(Math.abs(to.x - there.x), Math.abs(to.y - there.y));
                  if (far === 0 || far > 3) return by.tellCliloc(1011577); // This is an invalid location.
                  const line: Spot[] = [there];
                  for (let i = 1; i <= far; i++)
                    line.push({
                      map: by.map,
                      x: there.x + Math.round(((to.x - there.x) * i) / far),
                      y: there.y + Math.round(((to.y - there.y) * i) / far),
                      z: there.z,
                    });
                  layTraps(kit, by, deploy, line);
                },
                undefined,
                { ground: true },
              );
            },
            undefined,
            { ground: true },
          );
        },
      );
    }
    const trapWait = new Map<number, number>();
    function layTraps(
      kit: Thing,
      by: Being,
      deploy: 'proximity' | 'tripwire',
      spots: Spot[],
    ): void {
      const b = battle();
      if (!b) return;
      const kind = kit.data['trap'];
      const side = teamKeyOf(by)?.key;
      const seers = shard.players().filter((p) => p.is(by) || (side && teamKeyOf(p)?.key === side));
      const made: Thing[] = [];
      for (const spot of spots) {
        const trap = shard.create('vvv trap', {
          ...spot,
          z: spot.z ?? engine.standableZ(spot) ?? by.z,
        });
        if (!trap) continue;
        trap.set('trap', kind);
        trap.set('deploy', deploy);
        trap.set('owner', by.serial);
        trap.setFixed(true);
        trap.setHue(TRAP_HUE);
        trap.setHidden(true);
        trap.setSeenBy(seers.map((p) => p.serial));
        made.push(trap);
      }
      const [root, ...links] = made;
      if (!root) return by.tellCliloc(1042261);
      root.set(
        'links',
        links.map((one) => one.serial),
      );
      for (const one of links) one.set('parent', root.serial);
      b.traps.push(...made.map((one) => one.serial));
      saveBattle(b);
      kit.remove();
      trapWait.set(by.serial, Date.now() + 30_000);
      by.tellCliloc(deploy === 'tripwire' ? 1155411 : 1155412); // *You successfully lay the tripwire* / *You successfully set the trap*
    }

    // ---- the cannon turrets -------------------------------------------------------------------

    const TURRET_RANGE = 8,
      TURRET_RELOAD = 10_000,
      TURRET_SHOTS = 20;
    /** The base: a stone, of a hard thing's 8,100 hit points. */
    const TURRET_BASE = 1822,
      TURRET_BASE_HITS = 8_100;
    /** A blow at a turret's base: only its layer's foes harm it. */
    function turretStruck(thing: Thing, by: Being | undefined): number | void {
      const turret = shard.thing(Number(thing.data['turret'] ?? 0));
      const layer = turret ? shard.being(Number(turret.data['owner'] ?? 0)) : undefined;
      if (!by || !isCombatant(by) || (layer && !foes(layer, by))) return 0;
      return undefined;
    }
    /** Struck to nothing, the turret is gone with it. */
    function turretDestroyed(thing: Thing): void {
      const serial = Number(thing.data['turret'] ?? 0);
      const b = battle();
      shard.thing(serial)?.remove();
      thing.remove();
      if (b) {
        b.turrets = b.turrets.filter((one) => one !== serial);
        saveBattle(b);
      }
    }
    const TURRET_LOOKS = { east: 16920, south: 16921, west: 16918, north: 16919 } as const;
    function useTurretPlans(plans: Thing, by: Being): void {
      if (!plans.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      const b = battle();
      if (!b || !inBattle(by, b)) return by.tellCliloc(SAYS.onlyBattle);
      if (b.turrets.filter((s) => shard.thing(s)).length >= BATTLE.maxTurrets)
        return by.tellCliloc(1155502); // The turret limit for this battle has been reached!
      by.tellCliloc(1155504); // Where would you like to place the turret?
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !plans.exists) return;
          const there = { map: by.map, ...spot };
          if (!battle() || !inBattle(there) || by.distanceTo(there) > 3 || !by.lineTo(there))
            return by.tellCliloc(1042261);
          // Its stone base, which may be struck down (game/combat/damageable.ts).
          const base = shard.create(TURRET_BASE, there);
          const turret = shard.create('vvv cannon turret', { ...there, z: (there.z ?? 0) + 5 });
          if (!base || !turret) return;
          base.setFixed(true);
          base.set('cliloc', 1155505);
          base.set('turret', turret.serial);
          use<{ make(thing: Thing, options: { hits: number; owner: string }): void }>(
            'damageable',
          )?.make(base, { hits: TURRET_BASE_HITS, owner: 'vvv' });
          turret.setFixed(true);
          turret.set('owner', by.serial);
          turret.set('shots', TURRET_SHOTS);
          turret.set('base', base.serial);
          plans.remove();
          b.turrets.push(turret.serial);
          saveBattle(b);
        },
        undefined,
        { ground: true },
      );
    }
    function turretsScan(b: Battle): void {
      const now = Date.now();
      for (const serial of [...b.turrets]) {
        const turret = shard.thing(serial);
        const spot = turret?.spot;
        if (!turret || !spot) {
          b.turrets = b.turrets.filter((s) => s !== serial);
          continue;
        }
        if (Number(turret.data['nextShot'] ?? 0) > now) continue;
        const layer = shard.being(Number(turret.data['owner'] ?? 0));
        const at = { map: turret.map ?? FACET, ...spot };
        const target = engine
          .beingsNear(at, TURRET_RANGE)
          .filter(
            (who) => !who.dead && who.isPlayer && (layer ? foes(layer, who) : isCombatant(who)),
          )
          .filter((who) => turret.engine && who.lineTo(at))
          .sort((x, y) => x.distanceTo(at) - y.distanceTo(at))[0];
        if (!target) continue;
        const dx = target.x - spot.x,
          dy = target.y - spot.y;
        const facing =
          Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
        engine.setGraphic(turret, TURRET_LOOKS[facing]);
        engine.soundAt(at, 0x664);
        engine.fly(target, target, 0x36e4, 5, 0x207);
        if (layer) engine.harmed(layer, target);
        use<{ harm(t: Being, n: number, k: Record<string, number>, f?: Being): void }>(
          'combat',
        )?.harm(target, between(75, 100), { physical: 100 }, layer);
        const shots = Number(turret.data['shots'] ?? 0) - 1;
        turret.set('shots', shots);
        turret.set('nextShot', now + TURRET_RELOAD);
        if (shots <= 0) {
          removeThing(serial);
          b.turrets = b.turrets.filter((s) => s !== serial);
        }
      }
    }

    // ---- the mana spike ---------------------------------------------------------------------

    function useManaSpike(spike: Thing, by: Being): void {
      if (!spike.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      const b = battle();
      if (!b || !inBattle(by, b)) return by.tellCliloc(SAYS.onlyBattle);
      if (b.nextManaSpike > Date.now()) return by.tellCliloc(1155497); // The ground is too charged to use a mana spike!
      if (by.mana < 50) return by.tellCliloc(1155509); // You lack the mana required to use this.
      by.tellCliloc(1155499); // *You drive the spike into the ground!*
      by.setMana(0);
      b.nextManaSpike = Date.now() + 5 * MINUTE;
      b.spikeEndsAt = Date.now() + 2 * MINUTE;
      saveBattle(b);
      spike.remove();
      const city = cityOfBattle(b);
      for (const who of shard.everyone()) {
        if (!inCity(who, city) || who.dead || !foes(who, by)) continue;
        if (who.hidden) who.reveal();
        who.lightning();
        engine.harmed(by, who);
        use<{ harm(t: Being, n: number, k: Record<string, number>, f?: Being): void }>(
          'combat',
        )?.harm(who, between(50, 75), { energy: 100 }, by);
        who.tellCliloc(1155498); // *Your body convulses as energy surges through it!*
      }
    }
    // While its charge lasts, none of the battle may hide.
    forbid('skill', (by, skill) => {
      if (skill !== 'Hiding' && skill !== 'Stealth') return undefined;
      const b = battle();
      if (!b || b.spikeEndsAt <= Date.now() || !inBattle(by, b)) return undefined;
      by.tellCliloc(1155500); // *Your body is too charged with electrical energy to hide!*
      return true;
    });

    // ---- the steeds ---------------------------------------------------------------------------

    const READINESS_MOST = 20;
    const steedKind = (kind: string): boolean => kind === 'vvvwarhorse' || kind === 'vvvwarostard';
    const isSteed = (who: Being): boolean => steedKind(who.kind);
    type PetsApi = {
      adopt(pet: Creature, master: Being): void;
      bond(pet: Being): boolean;
      handsFull(master: Being): number;
      idOf(pet: Being): number | undefined;
      readonly hands: number;
    };
    /** A steed's readiness, kept by the number it is saved under as a pet (which stays with it through a stable or a restart). */
    interface Readiness {
      readiness: number;
      at: number;
    }
    const steedKey = (steed: Being): string | undefined => {
      const id = use<PetsApi>('pets')?.idOf(steed);
      return id === undefined ? undefined : `steed:${id}`;
    };
    const readinessOf = (steed: Being): Readiness | undefined => {
      const key = steedKey(steed);
      return key ? store.get<Readiness>(key) : undefined;
    };
    function useStatuette(statuette: Thing, by: Being): void {
      if (!statuette.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      const pets = use<PetsApi>('pets');
      if (!pets) return;
      if (pets.handsFull(by) + 1 > pets.hands) return by.tellCliloc(1049645); // You have too many followers to summon that creature.
      const kind = statuette.data['steed'] === 'ostard' ? 'vvv war ostard' : 'vvv war horse';
      const steed = shard.spawn(kind, { map: by.map, x: by.x, y: by.y, z: by.z });
      if (!steed) return;
      steed.setHue(statuette.hue);
      pets.adopt(steed, by);
      pets.bond(steed);
      const key = steedKey(steed);
      if (key) store.set(key, { readiness: 8, at: Date.now() + DAY } satisfies Readiness);
      statuette.remove();
    }
    function readiness(steed: Being, add: number, next?: number): void {
      const key = steedKey(steed);
      if (!key) return;
      const kept = store.get<Readiness>(key) ?? { readiness: 8, at: Date.now() + DAY };
      const was = kept.readiness;
      const now = Math.max(0, Math.min(READINESS_MOST, was + add));
      store.set(key, { readiness: now, at: next ?? kept.at });
      const master = steed.master;
      if (now <= 0) {
        master?.tellCliloc(1155550); // *Your steed has depleted it's battle readiness!*
        store.delete(key);
        engine.remove(steed);
        return;
      }
      if (now === was) return;
      master?.tellCliloc(
        now > was
          ? now === READINESS_MOST
            ? 1155553 // *Your steed is at maximum battle readiness!*
            : 1155552 // *Your steed's battle readiness has increased!*
          : now < 5
            ? 1155551 // *Your steed's battle readiness is dangerously low!*
            : 1155549, // *Your steed's battle readiness is fading...*
      );
    }
    // A point of readiness lost a day.
    every(600, () => {
      for (const who of engine.creaturesOfKind(steedKind)) {
        const kept = readinessOf(who);
        if (!kept || kept.at > Date.now()) continue;
        readiness(who, -1, Date.now() + DAY);
      }
    });
    // Let go, a steed is gone.
    on('pet.released', (data) => {
      const pet = data['pet'] as { serial?: number } | undefined;
      const one = shard.being(Number(pet?.serial ?? 0));
      if (one && isSteed(one)) engine.remove(one);
    });

    // ---- the potions ----------------------------------------------------------------------------

    const potionWait = new Map<string, number>();
    function useKeg(keg: Thing, by: Being): void {
      if (!keg.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      const kind = keg.data['potion'] as PotionKind;
      if (!POTIONS[kind]) return;
      const potion = by.give(`${kind} potion`);
      if (!potion) return by.tellCliloc(1155570); // Your backpack could not hold the item.
      potion.set('vvv', true);
      by.tellCliloc(502242); // You pour some of the keg's contents into an empty bottle...
      by.tellCliloc(502243); // ...and place it into your backpack.
      by.sound(0x240);
      const left = Number(keg.data['charges'] ?? 10) - 1;
      if (left <= 0) keg.remove();
      else keg.set('charges', left);
    }
    function drink(potion: Thing, by: Being): void {
      if (!potion.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      const kind = potion.data['potion'] as PotionKind;
      const numbers = POTIONS[kind];
      if (!numbers) return;
      const hands = by.worn().filter(({ layer }) => layer === 1 || layer === 2);
      if (hands.length >= 2) return by.tellCliloc(502172); // You must have a free hand to drink a potion.
      const key = `${by.serial}:${kind}`;
      // The greater stamina potion's ten seconds hold every kind back.
      const wait = Math.max(
        potionWait.get(key) ?? 0,
        potionWait.get(`${by.serial}:greater stamina`) ?? 0,
      );
      if (wait > Date.now()) {
        const left = wait - Date.now();
        return left > 2 * MINUTE
          ? by.tellCliloc(1114110, undefined, { args: String(Math.floor(left / MINUTE)) })
          : by.tellCliloc(1114109, undefined, { args: String(Math.floor(left / 1000)) });
      }
      const combat = use<{
        harm(t: Being, n: number, k: Record<string, number>, f?: Being): void;
      }>('combat');
      switch (kind) {
        case 'anti paralysis':
          if (!by.paralyzed) return by.tellCliloc(1155544); // You are not currently paralyzed
          by.setParalyzed(false);
          by.setStam(Math.floor(by.stam / 2));
          break;
        case 'stat loss removal':
          if (!inSkillLoss.has(by.serial)) return by.tellCliloc(1155542); // You are not currently under the effects of stat loss.
          clearSkillLoss(by.serial);
          by.tellCliloc(1155540); // You feel the effects of your stat loss fade.
          break;
        case 'greater stamina':
          for (let i = 1; i <= 10; i++)
            after(i, () => {
              if (by.gone || by.dead) return;
              by.setStam(Math.min(by.stamMax, by.stam + between(10, 13)));
            });
          break;
        case 'supernova': {
          const at = { map: by.map, x: by.x, y: by.y, z: by.z };
          engine.sparkle(at, 0x3709, 0x1dd);
          after(1, () => {
            if (by.gone) return;
            for (const who of engine.beingsNear(at, 5)) {
              if (who.is(by) || who.dead || engine.forbidden('harm', by, who)) continue;
              engine.harmed(by, who);
              combat?.harm(who, between(40, 60), { fire: 100 }, by);
            }
          });
          break;
        }
      }
      by.reveal();
      by.sound(0x2d6);
      if (numbers.cooldown > 0) potionWait.set(key, Date.now() + numbers.cooldown * 1000);
      potion.consume(1);
    }

    // ---- the pardon, the dye ---------------------------------------------------------------

    function usePardon(pardon: Thing, by: Being): void {
      if (!pardon.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      if (by.murders.long <= 0 && by.murders.short <= 0)
        return by.tell('You have no murder counts to be pardoned of.');
      // In the heat of battle with another player; a monster's quarrel does not count.
      const withPlayers = (quarrels: ReadonlyMap<number, { player: boolean }>): boolean =>
        [...quarrels.values()].some((one) => one.player);
      if (withPlayers(by.quarrels.aggressors) || withPlayers(by.quarrels.aggressed))
        return by.tellCliloc(1116588); // You cannot use a forged pardon while in combat.
      by.setMurders(0, 0);
      by.tell('You have been pardoned from all murder counts.');
      by.showAfresh();
      pardon.remove();
    }
    function useHairDye(dye: Thing, by: Being): void {
      if (!dye.holder?.is(by)) return by.tellCliloc(1042004);
      if (!isVvV(by)) return by.tellCliloc(SAYS.onlyVvV);
      const hair = by.worn().filter(({ layer }) => layer === 11 || layer === 16);
      if (hair.length === 0) return by.tellCliloc(502623); // You have no hair to dye and cannot use this
      for (const { thing } of hair) thing.setHue(dye.hue);
      by.tellCliloc(501199); // You dye your hair
      dye.remove();
    }

    // ---- VvV items ---------------------------------------------------------------------------

    function isVvVItem(thing: Thing): boolean {
      return thing.data['vvv'] === true;
    }
    const itemProblem = (by: Being, thing: Thing): { cliloc: number } | undefined => {
      if (by.isStaff || !isVvVItem(thing)) return undefined;
      if (!isVvV(by)) return { cliloc: 1155496 }; // This item can only be used by VvV participants!
      const mine = thing.data['vvvOwner'];
      if (typeof mine === 'number' && mine !== by.serial) return { cliloc: 501023 }; // You must be the owner to use this item.
      return undefined;
    };
    forbid('equip', (by, thing) => itemProblem(by, thing));
    forbid('use', (by, thing) => (thing.kind === 'vvv trap' ? undefined : itemProblem(by, thing)));
    function tooltip(thing: Thing): { cliloc: number; args?: string }[] {
      if (!isVvVItem(thing)) return [];
      const lines: { cliloc: number; args?: string }[] = [];
      if (thing.kind === 'vvv potion keg')
        lines.push({ cliloc: 1155569, args: String(thing.data['charges'] ?? 10) }); // Potions: ~1_val~
      lines.push({ cliloc: SAYS.vvvItem });
      if (typeof thing.data['vvvOwner'] === 'number')
        lines.push({ cliloc: 1072304, args: nameOf(Number(thing.data['vvvOwner'])) }); // Owned by ~1_name~
      return lines;
    }
    const beingTooltip = (who: Being): { cliloc: number }[] =>
      who.kind === 'silvertrader' ? [{ cliloc: SAYS.vendor }] : [];

    // ---- the Silver Traders ----------------------------------------------------------------

    interface Placed {
      spawners: number[];
    }
    function place(): number {
      const placed: Placed = store.get<Placed>('placed') ?? { spawners: [] };
      if (!engine.maps().some((one) => one.id === FACET && one.open)) return 0;
      let made = 0;
      for (const city of CITIES) {
        const at = { map: FACET, x: city.trader.x, y: city.trader.y };
        if (
          engine
            .spawners(FACET)
            .some((s) => s.kind === 'silver trader' && s.x === at.x && s.y === at.y)
        )
          continue;
        placed.spawners.push(
          engine.addSpawner({
            kind: 'silver trader',
            count: 1,
            ...at,
            z: engine.standableZ(at) ?? city.trader.z,
            range: 0,
            respawnSeconds: 300,
          }).id,
        );
        made++;
      }
      if (made > 0) store.set('placed', placed);
      return made;
    }
    function unplace(): number {
      const placed = store.get<Placed>('placed');
      let taken = 0;
      for (const id of placed?.spawners ?? []) if (engine.removeSpawner(id)) taken++;
      store.delete('placed');
      return taken;
    }

    onUseBeing((by, target) => {
      if (target.kind !== 'silvertrader') return;
      if (by.distanceTo(target) > 3) return true;
      if (!isVvV(by)) {
        target.say('You have no silver to trade with. Join Vice vs Virtue and return to me.'); // 1155585
        return true;
      }
      showRewards(by, target);
      return true;
    });

    /** The Silver Trader's rewards, kept open at its page while they stand by the trader. */
    function showRewards(by: Being, trader: Being): void {
      live<number, RewardPress>(by, {
        state: 0,
        draw: (page) => {
          const m = member(by.serial);
          if (!m) return undefined;
          return rewardsWindow({
            silver: m.silver,
            rewards: REWARDS.map((one) => ({
              key: one.key,
              graphic: one.graphic,
              hue: one.hue,
              name: one.cliloc ? { cliloc: one.cliloc } : rewardName(one),
              cost: one.cost,
            })),
            page,
          });
        },
        answer: ({ pressed }, page) => {
          if (by.distanceTo(trader) > 3) return undefined;
          if ('page' in pressed) return pressed.page;
          const reward = rewardOf(pressed.buy);
          if (reward) buy(by, reward);
          return page;
        },
      });
    }

    /** Buys a reward for its silver: the thing made, or why not. */
    function buy(by: Being, reward: Reward): string | undefined {
      const m = member(by.serial);
      if (!m?.active) return 'Only a member may trade silver.';
      if (m.silver < reward.cost) {
        by.tellCliloc(1155586); // You do not have enough silver to purchase this item.
        return 'Not enough silver.';
      }
      if (!by.pack) return 'No pack.';
      const made = makeReward(by, reward);
      if (!made) {
        by.tellCliloc(1155570); // Your backpack could not hold the item.  Free up some space and try again.
        return 'Their pack could not hold it.';
      }
      saveMember(by.serial, { ...m, silver: m.silver - reward.cost });
      engine.announce('vvv.reward', {
        ...engine.describe(by),
        reward: reward.key,
        cost: reward.cost,
      });
      return undefined;
    }

    /** Makes a reward into someone's pack, marked a VvV item, and their own where it is to be worn. */
    function makeReward(by: Being, reward: Reward): Thing | undefined {
      const make = reward.make;
      let made: Thing | undefined;
      let worn = false;
      if ('artifact' in make) {
        const artifact = artifactOf(make.artifact);
        if (!artifact) return undefined;
        made = by.give(artifact.graphic);
        if (!made) return undefined;
        dressArtifact(made, artifact);
        if (make.artifact.includes('wand')) {
          made.set('arcaneCharges', WAND_CHARGES);
          made.set('arcaneMost', WAND_CHARGES);
        }
        worn = true;
      } else {
        made = by.give(make.item);
        if (!made) return undefined;
        for (const [key, value] of Object.entries(make.data ?? {})) made.set(key, value);
        if (make.hue !== undefined) made.setHue(make.hue);
        worn =
          made.arms !== undefined || made.wornOn !== undefined || made.data['artifact'] === true;
        if (make.item === 'scroll of transcendence') {
          const skills = engine.skillNames();
          made.set('skill', skills[random(skills.length)]);
          made.set('value', 10);
        }
        if (make.item === 'vvv potion keg') made.set('charges', 10);
        // A banner of its own look, an ostard's statuette an ostard's.
        if (make.item === 'vvv banner' || make.item === 'vvv steed statuette')
          engine.setGraphic(made, reward.graphic);
      }
      made.set('vvv', true);
      if (worn) {
        made.set('vvvOwner', by.serial);
        // Antique, and of the most durability: as every reward of arms is.
        if (!made.kind?.includes('spellbook')) {
          const props = { ...((made.data['properties'] as Record<string, number>) ?? {}) };
          props['antique'] = 1;
          made.set('properties', props);
        }
        if (made.data['maxHits'] === undefined || made.data['maxHits'] === 0) {
          made.set('hits', 255);
          made.set('maxHits', 255);
        }
      }
      return made;
    }
    const ALL_ARTIFACTS: readonly Artifact[] = [
      ...VVV_ARTIFACTS,
      ...DOOM_ARTIFACTS,
      ...PARAGON_ARTIFACTS,
      ...GREATER_TREASURES,
      ...MINOR_TREASURES,
    ];
    const artifactOf = (key: string): Artifact | undefined =>
      ALL_ARTIFACTS.find((one) => one.key === key);

    /** A gargoyle hands the trader a human artifact of theirs, whole and unworn, for its gargish make. */
    function convertForGargoyle(by: Being, trader: Being, thing: Thing): boolean {
      if (!isVvV(by) || by.race !== 'gargoyle') return false;
      const from = GARGISH.find((one) => one.from === thing.kind);
      const mine = thing.data['vvvOwner'];
      if (!from || !isVvVItem(thing) || (typeof mine === 'number' && mine !== by.serial)) {
        trader.say('I cannot convert that.');
        return false;
      }
      if (Number(thing.data['hits'] ?? 255) < 255 || Number(thing.data['maxHits'] ?? 255) < 255) {
        trader.say('I cannot convert that.');
        return false;
      }
      const made = by.give(from.graphic);
      if (!made) return false;
      for (const [key, value] of Object.entries(thing.data))
        if (key !== 'cliloc') made.set(key, value);
      made.set('cliloc', from.cliloc);
      made.setHue(thing.hue);
      if (from.properties)
        made.set('properties', {
          ...((thing.data['properties'] as Record<string, number>) ?? {}),
          ...from.properties,
        });
      if (from.resists) made.set('resists', { ...from.resists });
      thing.remove();
      return true;
    }
    every(30, () => {
      // A trader speaks to a gargoyle member nearby now and then.
      for (const trader of engine.creaturesOfKind((kind) => kind === 'silvertrader')) {
        if (Number(trader.data['nextSpeak'] ?? 0) > Date.now()) continue;
        const near = trader
          .nearby(6)
          .find((who) => who.isPlayer && who.race === 'gargoyle' && isVvV(who));
        if (!near) continue;
        trader.data['nextSpeak'] = Date.now() + 25_000;
        trader.say(
          'I will convert your human artifacts to gargoyle versions if you hand them to me.',
        ); // 1155534
      }
    });

    // ---- the windows ------------------------------------------------------------------------

    function showStatus(who: Being, b: Battle): void {
      const left = Math.max(0, b.endsAt - Date.now());
      const mm = String(Math.floor(left / MINUTE)).padStart(2, '0');
      const ss = String(Math.floor((left % MINUTE) / 1000)).padStart(2, '0');
      const mine = teamKeyOf(who);
      const t = mine ? b.teams.find((one) => one.key === mine.key) : undefined;
      statusWindow({
        teams: [...b.teams].sort((x, y) => y.score - x.score).slice(0, 3),
        messages: b.messages.slice(-3).reverse(),
        ...(mine ? { mine: { name: mine.name, ...(t ? { score: t.score } : {}) } } : {}),
        sigil: sigilThing() !== undefined,
        left: `${mm}:${ss}`,
      }).showThen(who, () => {});
    }
    function refreshAll(b: Battle): void {
      const city = cityOfBattle(b);
      for (const who of shard.players()) if (isVvV(who) && inCity(who, city)) showStatus(who, b);
    }
    function showStats(who: Being, b: Battle): void {
      const sides = [...b.teams]
        .sort((x, y) => y.score - x.score)
        .map((t) => ({
          name: t.name,
          values: [
            t.silver,
            t.score,
            t.kills,
            t.assists,
            t.deaths,
            t.stolen,
            t.returned,
            t.vice,
            t.virtue,
            t.disarmed,
          ],
        }));
      statsWindow(sides).showThen(who, () => {});
    }
    /** The leaderboards, kept open as they turn between players and guilds. */
    function showLeaderboard(who: Being, which: 'players' | 'guilds'): void {
      const rows = (of: 'players' | 'guilds'): BoardRow[] =>
        of === 'players'
          ? memberSerials()
              .map((serial) => member(serial)!)
              .filter((m) => m.active)
              .sort((a, b) => b.score - a.score)
              .slice(0, 20)
              .map((m) => ({
                name: m.name,
                score: m.score,
                kills: m.kills,
                deaths: m.deaths,
                assists: m.assists,
                returned: m.returned,
              }))
          : store
              .keys()
              .filter((key) => key.startsWith('guild:'))
              .map((key) => store.get<GuildStats>(key)!)
              .sort((a, b) => b.score - a.score)
              .slice(0, 20)
              .map((g) => ({ name: g.name, score: g.score, kills: g.kills, returned: g.returned }));
      live<{ which: 'players' | 'guilds'; page: number }, BoardPress>(who, {
        state: { which, page: 0 },
        draw: (now) => boardWindow({ which: now.which, rows: rows(now.which), page: now.page }),
        answer: ({ pressed }, now) =>
          'which' in pressed ? { which: pressed.which, page: 0 } : { ...now, page: pressed.page },
      });
    }

    // ---- what other systems ask --------------------------------------------------------------

    const itemHooks = {
      useKeg,
      drink,
      useTrapKit,
      useTurretPlans,
      useManaSpike,
      useStatuette,
      usePardon,
      useHairDye,
      useSigil: (sigil: Thing, by: Being) => {
        if (!sigil.holder) by.tellCliloc(SAYS.useStealing);
      },
    };

    /** For the panel and the API. */
    function status() {
      const b = battle();
      const actives = memberSerials()
        .map((serial) => [serial, member(serial)!] as const)
        .filter(([, m]) => m.active);
      return {
        placed: (store.get<Placed>('placed')?.spawners.length ?? 0) > 0,
        traders: store.get<Placed>('placed')?.spawners.length ?? 0,
        members: actives.length,
        participants: store
          .keys()
          .filter((key) => key.startsWith('participant:') && participantOf(Number(key.slice(12))))
          .length,
        exempt: exempt(),
        cities: CITIES.map((c) => ({ key: c.key, name: c.name, exempt: exempt().includes(c.key) })),
        cooldownEnds: cooldownEnds() > Date.now() ? cooldownEnds() : null,
        battle: b
          ? {
              city: cityOfBattle(b).name,
              startedAt: b.startedAt,
              endsAt: b.endsAt,
              sides: [...b.teams]
                .sort((x, y) => y.score - x.score)
                .map((t) => ({
                  name: t.name,
                  score: t.score,
                  silver: t.silver,
                  kills: t.kills,
                  deaths: t.deaths,
                  returned: t.returned,
                  players: Object.keys(t.players).length,
                })),
              altar: b.altars.findIndex((a) => a.lit),
              sigil: b.sigil ? (b.sigilStolen ? 'taken' : 'hidden') : null,
              traps: b.traps.length,
              turrets: b.turrets.length,
              messages: b.messages.slice(-5),
            }
          : null,
        top: actives
          .sort((a, b2) => b2[1].score - a[1].score)
          .slice(0, 10)
          .map(([serial, m]) => ({
            serial,
            name: m.name,
            score: m.score,
            silver: m.silver,
            kills: m.kills,
          })),
      };
    }
    /** A character's standing, for their read. */
    function of(serial: number) {
      const m = member(serial);
      if (!m) return null;
      return {
        active: m.active,
        silver: m.silver,
        resigningUntil: m.resignAt ?? null,
        participant: participantOf(serial) !== undefined,
        score: m.score,
        kills: m.kills,
        deaths: m.deaths,
        assists: m.assists,
        stolen: m.stolen,
        returned: m.returned,
        disarmed: m.disarmed,
        totalKills: m.totalKills,
        totalDeaths: m.totalDeaths,
      };
    }
    function setSilver(serial: number, silver: number): number | undefined {
      const m = member(serial);
      if (!m) return undefined;
      const now = Math.max(0, Math.min(MOST_SILVER, Math.round(silver)));
      saveMember(serial, { ...m, silver: now });
      return now;
    }
    function setExempt(key: string, on: boolean): boolean {
      if (!cityOf(key)) return false;
      const list = exempt().filter((one) => one !== key);
      store.set('exempt', on ? [...list, key] : list);
      return true;
    }

    command('vvv', {
      access: 'gm',
      usage: 'vvv [start [city] | end | kick | traders [remove] | exempt <city> | include <city>]',
      help: 'Vice vs Virtue, from High Seas: where it stands, begin or end a battle, put someone out, place the Silver Traders',
      run(by, args) {
        const [what, ...rest] = args;
        if (what === 'start') {
          const made = begin(rest.join(' ') || undefined);
          return by.tell(
            made ? `A battle has begun in ${cityOf(made.city)!.name}.` : 'No battle was begun.',
          );
        }
        if (what === 'end')
          return by.tell(end() ? 'The battle has ended.' : 'No battle is being fought.');
        if (what === 'traders')
          return by.tell(
            rest[0] === 'remove'
              ? `Took away ${unplace()} Silver Traders.`
              : `Placed ${place()} Silver Traders.`,
          );
        if (what === 'exempt' || what === 'include')
          return by.tell(
            setExempt(rest.join(' ').toLowerCase(), what === 'exempt') ? 'Done.' : 'No such city.',
          );
        if (what === 'kick')
          return void by.pickThen((picked) => {
            const who = picked?.being;
            if (!who?.isPlayer) return;
            by.tell(
              remove(who.serial, 'staff')
                ? `${who.name} has been removed from VvV.`
                : `${who.name} is not an active VvV member.`,
            );
          });
        const s = status();
        by.tell(
          s.battle
            ? `A battle in ${s.battle.city}: ${s.battle.sides.map((t) => `${t.name} ${t.score}`).join(', ') || 'no sides yet'}.`
            : `No battle. ${s.members} members; ${s.traders} Silver Traders placed.`,
        );
      },
    });

    provide('vvv', {
      isVvV,
      isCombatant,
      foes,
      enemies,
      enemiesOf,
      isVvVItem,
      carriesSigil,
      unguarded,
      silverOf: (serial: number) => member(serial)?.silver,
      setSilver,
      join,
      resign,
      remove,
      showSignup,
      showLeaderboard,
      stealSigil,
      reveal,
      sense,
      disarmTrap,
      /** Begins a battle now, in a city by its key or one at random: the city's name, or nothing. */
      begin: (city?: string) => {
        const made = begin(city);
        return made ? { city: cityOf(made.city)!.name } : undefined;
      },
      end,
      place,
      unplace,
      setExempt,
      status,
      of,
      buy: (by: Being, key: string) => {
        const reward = rewardOf(key);
        return reward ? buy(by, reward) : 'No such reward.';
      },
      tooltip,
      beingTooltip,
      // A turret's stone base, as game/combat/damageable.ts asks.
      struck: (thing: Thing, by: Being | undefined) =>
        thing.data['turret'] !== undefined ? turretStruck(thing, by) : 0,
      destroyed: (thing: Thing) => {
        if (thing.data['turret'] !== undefined) turretDestroyed(thing);
      },
      skillLoss,
      inSkillLoss: (serial: number) => inSkillLoss.has(serial),
      checkBattle: () => checkBattle(),
      ...itemHooks,
    } satisfies ViceVsVirtue & Record<string, unknown>);
  },
  {
    about:
      "Vice vs Virtue, from High Seas (Publish 86, in the factions' place): guilds' members fight on Felucca, the battles for the eight cities with their altars, sigil and priests, silver and the Silver Traders' rewards.",
    since: 'hs',
  },
);
