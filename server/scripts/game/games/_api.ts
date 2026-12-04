import {
  untilScriptsRead,
  type ApiAction,
  type ApiAnswer,
  type ApiRead,
  type Being,
  type Creature,
  type SystemTools,
  type Thing,
} from '@uojs/server/scripting';
import {
  button,
  confirmDialog,
  live,
  row,
  text,
  window,
  type Laid,
  type LiveOptions,
  type LiveWindow,
  type ThemeRef,
} from '../_ui/index.ts';
import {
  declareInstance,
  instancesOf,
  type Instance,
  type InstanceKind,
  type Instances,
  type LeftWhy,
} from '../instances/_api.ts';
import { scheduleOf } from '../schedule/_api.ts';
export {
  teams,
  type Side,
  type TeamHallEntry,
  type TeamRecord,
  type Teams,
  type TeamsKept,
  type TeamsSpec,
} from './_teams.ts';
export {
  waves,
  type SpawnFrom,
  type WaveGroup,
  type WaveSpawn,
  type Waves,
  type WavesSpec,
} from './_waves.ts';
export {
  difficulty,
  difficultyWords,
  levelOpen,
  type Difficulty,
  type DifficultyEach,
  type DifficultyModifier,
  type DifficultyOf,
  type DifficultySpec,
} from './_difficulty.ts';
export {
  KIND_PICK,
  RARITY,
  draw,
  picks,
  picksWindow,
  type DrawOptions,
  type Pick,
  type PickOffer,
  type PickPress,
  type PickAnswer,
  type PickUses,
  type PickReroll,
  type PickBanish,
  type PickSkip,
  type Picked,
  type Picks,
  type PicksSpec,
  type PicksView,
  type Rarity,
} from './_picks.ts';
export {
  phaseBar,
  phases,
  type Phase,
  type PhaseHud,
  type PhaseObjective,
  type PhaseOf,
  type Phases,
  type PhasesSpec,
} from './_phases.ts';
export {
  BREATH_BALL,
  BREATH_FIRE,
  SUMMON_GLOW,
  WARNED_HARM,
  breath,
  glow,
  lane,
  laneTiles,
  stomp,
  telegraphs,
  warnedStrike,
  type Breath,
  type Placed,
  type Strike,
  type Telegraphs,
} from './_telegraph.ts';
export {
  BLOCKER,
  FAR,
  KINDS,
  LEGEND,
  WAYS,
  lay as layItems,
  layouts,
  placeHash,
  placeMix,
  plan as planLayout,
  type Art,
  type KindRule,
  type Laid,
  type Layout,
  type LayoutCheck,
  type LayoutItem,
  type Layouts,
  type LayoutsSpec,
  type LegendEntry,
  type Piece,
  type Plan,
  type PlanView,
  type Scatter,
  type TileKind,
} from './_layout.ts';
export { revive, type Revive, type ReviveSpec } from './_revive.ts';
import { apart } from './_area.ts';
export {
  apart,
  inArea,
  inBox,
  areaWords,
  fieldMap,
  FELUCCA,
  FELUCCA_SETTING,
  TRAMMEL,
  type Area,
} from './_area.ts';
import { capital } from './_words.ts';
export { capital, clock, placeNumber, plural, weighted } from './_words.ts';
export { kit, type Kit, type KitHome, type KitItem, type KitSpec } from './_kit.ts';
export { zones, type Zone, type Zones, type ZonesSpec } from './_zones.ts';
export {
  status,
  type Status,
  type StatusSpec,
  type StatusPieces,
  type StatusDescribe,
  type RunCommon,
  type GateAt,
  type GateSpot,
  type SeasonSaid,
  type PartSaid,
  type StaffOrder,
  type LibraryOrder,
  type StaffAnswer,
  type StaffActs,
  type LibraryStatus,
} from './_status.ts';
export { purse, type Purse, type PurseSpec, type PurseOptions } from './_purse.ts';
export { levels, type Levels, type LevelsSpec } from './_levels.ts';
export {
  building,
  type BuildBack,
  type BuildKind,
  type BuildMenuPress,
  type BuildMenuView,
  type BuildPurse,
  type BuildSpec,
  type BuildSpent,
  type BuildWords,
  type Building,
  type Built,
  type StructurePress,
  type StructureView,
} from './_build.ts';
export {
  attacks,
  fan,
  patchTiles,
  wayTowards,
  within as inFront,
  type Attacker,
  type Attacks,
  type AttacksSpec,
  type AttackKind,
  type Striking,
  type PickOptions,
  type Harming,
  type OrbitState,
  type Aim as AttackAim,
  type Effect as AttackEffect,
  type Reach as AttackReach,
  type Patch as AttackPatch,
} from './_attacks.ts';
export {
  foes,
  type Foe,
  type FoeCore,
  type FoeEffect,
  type FoeHit,
  type Foes,
  type FoesListener,
  type FoesSpec,
  type FoeSpawn,
  type Heals,
} from './_foes.ts';
export {
  steering,
  along,
  type Follow,
  type Mover,
  type Route,
  type Steering,
  type SteeringSpec,
  type Way,
} from './_steering.ts';
// Ready-made window pages a game composes into its own windows: the shop, goals and titles, Halls,
// the season, and the frames of a gate, a HUD and a reckoning.
export * from './_pages.ts';
export {
  progression,
  whoSaid,
  type KeysStore,
  type Progression,
  type ProgressionReward,
  type ProgressionSpec,
  type ProgressionUpgrade,
  type ProgressionWare,
  type ProgressionWords,
  type PurchasesStore,
  type RewardRow,
  type UnlockRow,
  type UpgradeRow,
  type WareRow,
} from './_progression.ts';
export {
  achievements,
  goalMet,
  type Achievements,
  type AchievementsSpec,
  type Goal,
  type GoalRow,
  type Title,
  type TitleStanding,
} from './_achievements.ts';
export { drops, type Drop, type DropKind, type Drops, type DropsSpec } from './_drops.ts';
export {
  allyCreature,
  earnedTooltip,
  foeCreature,
  gateItem,
  rewardItem,
  type GameCreatureLook,
  type Earned,
  type EarnedWords,
  type GateItemSpec,
  type RewardItemSpec,
  type RewardLook,
} from './_things.ts';
export { huds, showResult, type Huds, type HudsSpec } from './_huds.ts';
import { checkGround, findGroundSoon, groundRead, type GroundReport } from './_ground.ts';
export {
  checkGround,
  findGround,
  findGroundSoon,
  type GroundReport,
  type GroundSearch,
  type GroundSpot,
} from './_ground.ts';

type Room = readonly [x: number, y: number, width: number, height: number];
/** Every game's fields, by system: where a search for ground must not suggest. */
const everyGamesFields = new Map<string, { map: () => number; rooms: readonly Room[] }>();
import {
  bonusesOf,
  seasonsOf,
  weeksOf,
  type Bonuses,
  type BonusesSpec,
  type Seasons,
  type SeasonsSpec,
  type Weeks,
  type WeeklySpec,
  ordinal,
  seasonName,
} from './_seasons.ts';

export {
  EVENT_HOURS,
  EVENT_MULTIPLIER,
  EVENTS_KEPT,
  FEATURED_BONUS,
  MONTH_NAMES,
  ordinal,
  seasonKey,
  seasonName,
  seasonOfKey,
  times,
  weekDraw,
  type Bonus,
  type Bonuses,
  type BonusesSpec,
  type Champion,
  type SeasonEntry,
  type SeasonOf,
  type Seasons,
  type SeasonsSpec,
  type SeasonSettled,
  type StaffEvent,
  type Weeks,
  type WeeklySpec,
} from './_seasons.ts';

/**
 * Games: what every game of a shard's own is built on. A game (Britannian
 * Survivors, Siege of the Keep, a shard's own) is a system that takes parties
 * through a gate onto fields of their own, runs them there, and keeps what they
 * did. What is the same in every such game is here, declared rather than
 * written again:
 *
 * - what is kept for each account (`accounts`), in the system's own store, in
 *   the shape the game gives it;
 * - the gate players begin from (`gate`): placed and taken away by staff, and
 *   walked onto or double-clicked to open the game's own window;
 * - the fields, as rooms of an instance kind (`fields`), and the runs on them
 *   (`runs`): who is on which, joining, leaving, ending, and every run ended
 *   as the scripts are read again or someone leaves the game;
 * - a party called from beside the gate to come along (`call`);
 * - the Halls of best runs, the totals, the rewards earned and the titles worn;
 * - the rules of the field: no magic, skills, arms, trading or hiding of one's
 *   own, and nothing on it harmed from outside (`rules`);
 * - the creatures of a run steered by the game and nothing else, and any left
 *   from a reading before taken away;
 * - the game's command, and the reads, actions and events every game offers
 *   staff on the panel and in the API, for the game to lay beside its own.
 *
 * A game calls `game(tools, spec)` inside its own `system()`, with the tools it
 * is given: what is kept, the settings and the API stay the game's own, under
 * its own name. Everything the game does that is its own (its rounds, its
 * horde, its windows) it writes itself, with what `game` hands back.
 *
 * The game's own scripts import this as `../games/_api.ts`; a shard's own as
 * `@uojs/server/games`. The scripting guide's "Game modes" page walks through a
 * small game built on it.
 */

/** Someone on a run. A game's own holder carries more: its windows, its scores. */
export interface GameHolder {
  serial: number;
  name: string;
  /** Whose account what they do is kept for: the account, or "character <serial>" for one with none. */
  owner: string;
  /** Gone from the run: how (an outcome of the game's own). */
  left?: string;
  /** Out of the game for now, and still on the run until the time to come back is up. */
  offline?: boolean;
}

/** A run on a field. A game's own run carries everything else it needs. */
export interface GameRun<H extends GameHolder = GameHolder> {
  id: number;
  /** The field it is on: its number, from 1. */
  field: { number: number };
  instance: Instance<{ run: number }>;
  holders: H[];
  /** When it began, by the game's clock (`engine.now()`). */
  began: number;
  /** Its end has begun: nothing more is done on it. */
  ending: boolean;
}

/** An entry in a Hall: whose it was, and whatever the game ranks it by. */
export interface HallEntry {
  readonly names: readonly string[];
  readonly owners: readonly string[];
}

/** A reward a game hands over: a thing made of `kind`, and the title it lets one wear, if any. */
export interface GameReward {
  key: string;
  kind: string;
  name: string;
  /** The title worn after the name, if it gives one. */
  title?: string;
  /** What it was earned for, written on it. */
  feat: string;
}

/** What is kept of an account for the rewards: a game's kept shape holds these beside its own. */
export interface RewardsKept {
  /** Rewards handed over, by the serial of the thing. */
  taken?: Record<string, number>;
  /** Every reward ever earned: kept, so that one earned stays earned. */
  won?: string[];
  /** The title worn, of those earned: null for none. */
  wearing?: string | null;
}

/** The rules of the field: words for each thing forbidden there (false to allow it). */
export interface FieldRules {
  cast?: string | false;
  skill?: string | false;
  /** Using what one carries. */
  use?: string | false;
  equip?: string | false;
  trade?: string | false;
  hide?: string | false;
  /** Helping, or being helped by, anyone across the field's edge. */
  help?: string | false;
  /** Flying (a gargoyle's), where the game would have it forbidden. */
  fly?: string | false;
  /** Lifting, dropping and putting things, quietly: true unless said. */
  handling?: boolean;
  /** Nothing harms anyone on the field, nor the game's own creatures, from outside the game: true unless said. */
  noHarm?: boolean;
  /** No harm at all to those on the field, whatever does it: for a game whose players command rather than fight. */
  harmless?: boolean;
  /** Harm allowed between two on the field, past `noHarm` and `harmless`: foes in a game of sides (the teams part's `mayHarm`). */
  harm?(by: Being, target: Being): boolean;
  /** Others the rules hold as on the field, though on no run: those who watch one. */
  also?(who: Being): boolean;
}

export interface GameSpec<R extends GameRun<H>, H extends GameHolder, O extends string = string> {
  /** The system's name, as `system()` is given it. */
  system: string;
  /** The game's name, as players and staff see it: "Siege of the Keep". */
  title: string;
  /** What one run is called, and many: "siege", "sieges". "run", "runs" if not said. */
  run?: readonly [one: string, many: string];
  /** The most in a party. */
  most: number;
  /** The map the gate and the fields are on now. */
  map(): number;
  /** The look of the windows the library draws for the game (calling, giving up): the plain look if not said. */
  theme?: ThemeRef;
  /** The store's key for an account's record: "account:<owner>" if not said. */
  accountKey?(owner: string): string;

  gate?: {
    /** The item kind the gate is made of. */
    kind: string;
    /** Its name, without "the": "Siege Gate". */
    name: string;
    spot: { x: number; y: number; z?: number };
    /** Where it stands, in words: "beside Britain's moongate". */
    at: string;
    /** And more of where, for the panel and the command: ", west of its stones". */
    more?: string;
    /** How near one must be to use it, and to be called from beside it: 8 if not said. */
    reach?: number;
    /** Opens the game's own window of the gate to someone beside it, not on a run. */
    open(who: Being, gate: Thing): void;
    /** Why someone may not go through it now, past what every game asks (dead, on a run, somewhere else of the kind). */
    barred?(who: Being): string | undefined;
  };

  fields: Omit<InstanceKind<{ run: number }>, 'name' | 'rooms' | 'most' | 'onLeave' | 'onEnd'> & {
    /** The instance kind's name. */
    kind: string;
    /** Each field, on the map the game is on: its corner and size. */
    rooms: readonly (readonly [x: number, y: number, width: number, height: number])[];
    /** How a run ends for one who leaves its field another way than its end (gave up, put off by staff). */
    left(why: LeftWhy): O;
    /** How a run ends when its instance ends (empty, out of time, by staff). */
    ended(why: LeftWhy): O;
    /** How a run ends as the scripts are read again. */
    interrupted: O;
    /** How a run's end is told to the instances system, as its field ends: "ended" if not said. */
    why?(outcome: O, run: R): LeftWhy;
    /** The tiles round each room that are its edge, never stood on: left out of the ground check. None if not said. */
    edge?: number;
    file: string;
  };

  /** Words of the game's own, where every game's would not do. */
  words?: {
    /** Someone on a run already, at the gate: "You hold a keep already." */
    busy?: string;
    /** Someone on no run, asked to leave one: "You hold no keep." */
    none?: string;
    /** One put off the field by staff. */
    putOff?: string;
    /** Staff asked to take away a gate that is not placed. */
    noGate?: string;
    /** Someone being asked to a run, at the gate: "You are already being asked to the field." */
    asked?: string;
    /** A run called off before it began, its leader not coming. */
    calledOff?: string;
    /** Every field taken, as someone would begin. */
    full?: string;
    /** The fields cannot be had at all (the shard's instances are not running), as someone would begin: `full` if not said. */
    unreachable?: string;
    /** Staff emptied the Halls. */
    hallsEmptied?: string;
  };

  /** The rules of the field. */
  rules?: FieldRules;

  /**
   * How long one who leaves the game mid-run may be out of it and come back to it, in seconds: their
   * place kept, the run going on, and their windows opened again as they come back. Past it, they
   * have left it. 90 if not said; `false`, none: leaving the game leaves the run at once.
   */
  rejoin?: number | false;

  /**
   * How long a run has left, in seconds, where the game keeps its own clock (one that stops while
   * the field holds still); null for no end. If not said, the field's own time, or the stage's
   * from the phases part.
   */
  timeLeft?(run: R): number | null;
  /** One back in the game in time: their run's windows opened again for them. The command's `reopen` if not said. */
  rejoined?(run: R, holder: H, who: Being): void;

  /** The line for a field, when every one is taken: how long one is held for the first in it. 60 seconds if not said. */
  line?: { seconds?: number };

  /**
   * Watching a run from its field: on unless `false`. The library takes watchers there and home,
   * keeps them within the field and beside whom they follow, and draws their window unless the
   * game gives its own.
   */
  watch?:
    | false
    | {
        /** The window kind of the watching window the library draws. */
        kind?: number;
        /** The game's own watching window, instead of the library's. */
        window?(run: R, watcher: GameWatcher): ReturnType<LiveOptions<number, WatchPress>['draw']>;
        /** Lines of the game's own in the library's window: the clock, the score. */
        lines?(run: R): readonly string[];
        /** Those a watcher may follow: those on the run (and in the world) if not said. */
        standing?(run: R): readonly H[];
        /** Where a watcher may stand: the field's room if not said. */
        bounds?(run: R): readonly [x: number, y: number, width: number, height: number];
        /** The light the field is seen by, if the game sets one. */
        light?(run: R): number | undefined;
        /** More done as someone begins or stops watching (the weather). */
        started?(run: R, who: Being): void;
        stopped?(run: R, who: Being): void;
      };

  /**
   * The Halls of best runs. An entry is the game's own shape: a party's (`names`, `owners`, as
   * `HallEntry`) unless the game says otherwise with `same`.
   */
  halls?: {
    /** The Halls listed (the status, the panel). */
    keys(): readonly string[];
    /** How many entries each keeps. */
    size: number;
    /** Which of two entries of a Hall is better: below nothing for the first. */
    better(a: object, b: object, key: string): number;
    /** Whether two entries are the same party's (or character's): each keeps only its best. The same owners if not said. */
    same?(a: object, b: object): boolean;
    /** The store's key for a Hall: "hall:<key>" if not said. */
    store?(key: string): string;
    /** Whether a store key is a Hall's, for emptying them all (those of weeks gone too): the listed Halls' if not said. */
    isHall?(storeKey: string): boolean;
  };

  /** The totals of every run, from nothing: { runs: 0, ... }. */
  totals?: Readonly<Record<string, number>>;

  /**
   * The rewards: every one, those an account's record earns now, and whether their titles are shown
   * after the name. Leave `titles` out when the game wears its titles another way (`achievements`).
   */
  rewards?: {
    all: readonly GameReward[];
    earnedBy(owner: string): readonly string[];
    titles?(): boolean;
  };

  /**
   * Seasons: a calendar month's standings by the points the game counts (`g.seasons.count`),
   * settled as it turns, its top places named champions for the game to crown.
   */
  seasons?: SeasonsSpec;
  /** A weekly challenge: the week by the shard's calendar, its Halls (`g.weeks.hall`) let go after a while. */
  weekly?: WeeklySpec;
  /** Staff's bonus events: the game's earnings the richer for a while (`g.bonuses.of(run)`), or a field featured. */
  bonuses?: BonusesSpec<R>;

  /** The game's own creatures and things on its fields, by serial: steered by the game alone, and safe from outside harm. */
  owns?(serial: number): boolean;
  /** Creature kinds of the game: any left from a reading before, not its own now, are taken away. */
  kinds?(kind: string): boolean;
  /**
   * The game's own item kinds (its gems, its defences), whose work is counted as the game's on the
   * Performance page and the Games page, beside its creatures (`kinds`). The gate and the rewards
   * are counted whether or not this says so.
   */
  things?(kind: string): boolean;

  /** Someone has left a run before its end: what they did is the game's to keep. Their `left` is set. */
  onLeft?(run: R, holder: H, outcome: O): void;
  /** A run ends: those still on it (each `left` set) are the game's to reckon. Its instance is ended after. */
  onEnd?(run: R, outcome: O, left: readonly H[]): void;
}

/** One who watches a run, from its field: on no run, and of no harm to anything there, nor harmed. */
export interface GameWatcher {
  serial: number;
  /** Where they came from, and their hit points then. */
  home: { map: number; x: number; y: number; z: number; hits: number };
  /** The light they saw by before. */
  light: number;
  /** Whom their view follows, by serial: kept within sight of them as they go. Nothing while they walk freely. */
  following?: number;
  window?: LiveWindow<number>;
}

/** What a watcher presses in their window: Leave, or Follow someone (pressed again, nobody). */
export type WatchPress = 'leave' | { follow: number };

/** What the watching window the library draws shows. */
export interface WatchView {
  /** The game's name. */
  title: string;
  field: number;
  /** Lines of the game's own: the clock, the score. */
  lines: readonly string[];
  /** Those on the run, and whether each is followed. */
  holders: readonly { serial: number; name: string }[];
  following?: number;
}

/** The watching window the library draws for a game that has none of its own: its preview, too. */
export function watchWindow(view: WatchView, look: { kind?: number; theme?: ThemeRef } = {}) {
  return window<WatchPress>(
    {
      width: 300,
      gap: 's',
      ...(look.kind !== undefined ? { kind: look.kind } : {}),
      ...(look.theme !== undefined ? { theme: look.theme } : {}),
      at: [20, 60],
      closable: false,
      header: row(
        { gap: 's', width: 'grow', align: 'center' },
        text('Watching', { tone: 'heading', size: 'big' }),
        text(`${view.title}, field ${view.field}`, { tone: 'muted', crop: true, width: 'grow' }),
        button<WatchPress>('leave', { look: 'small', label: 'Leave', labelTone: 'muted' }),
      ),
    },
    view.lines.map((line) => text(line, { size: 'small', wrap: true })),
    view.holders.map((one) =>
      row(
        { gap: 's', width: 'grow', align: 'center' },
        text(one.name, {
          crop: true,
          width: 'grow',
          ...(view.following === one.serial ? { tone: 'heading' as const } : {}),
        }),
        button<WatchPress>(
          { follow: one.serial },
          { look: 'small', label: view.following === one.serial ? 'Following' : 'Follow' },
        ),
      ),
    ),
  );
}

/** Something earned, to be brought back to whoever earned it: see `Game.bringBack`. */
export interface BringBack {
  /** What it is called: "the Prospector's Pouch". */
  name: string;
  /** Its thing's kind. */
  kind: string;
  /** Its serial as kept, if kept. */
  serial: number | undefined;
  /** Of those of its kind not written as any account's, one that is still this one's (handed over before owners were written). */
  also?(one: Thing): boolean;
  /** Only those of its kind that are this one (a season's award, of its season). */
  is?(one: Thing): boolean;
  /** Keeps where it is now, by serial. */
  remember(serial: number): void;
  /** Makes another: its serial, or why not. */
  make(): number | null | string;
  /** Says what was done: the thing's serial, and whether it was made anew. */
  told(item: number | null, made: boolean): void;
}

/** How a party is gathered at the gate: see `Game.gather`. */
export interface GatherOptions<A> {
  /** How long each has to answer. */
  seconds: number;
  /** The leader's choice, made at the gate already: they are not asked. */
  leading?: A;
  /**
   * The game's own say before anyone is asked (what is open to the leader, say): why not, if it may
   * not begin. Asked after the library's own (dead, on a run or asked already, somewhere else of the
   * kind, the gate's `barred`) and before a field is looked for.
   */
  check?(leader: Being): string | undefined;
  /**
   * Asks someone, calling back their choice (null: not coming); what closes the asking. A plain
   * "come along?" of the game's look if not said, whose yes is `true`.
   */
  ask?(
    who: Being,
    leading: boolean,
    others: readonly string[],
    answer: (choice: A | null) => void,
  ): () => void;
  /**
   * The game's own window for the plain asking (left as `ask` is said): drawn in place of the
   * "come along?" of the game's look, for as long as each has to answer; its yes (`true`) is `true`.
   */
  askWindow?(who: Being, leading: boolean): Laid<boolean>;
  /** Begins the run on the field held (by index) with those coming. */
  ready(index: number, going: readonly { who: Being; choice: A }[]): void;
}

/** What `game` hands back: everything every game does, for the game's own to build on. */
/**
 * A piece of the library a game takes up for its runs (waves, phases, difficulty, teams, falling
 * and reviving, drops, picks, a field's layout): what it shows of a run on the panel's Games page
 * and in the `game` read, and what it lets go of as someone leaves or a run ends.
 */
export interface GamePart<R extends GameRun<H>, H extends GameHolder = GameHolder> {
  /** Its name in the `game` read: `waves`, `phase`, `difficulty`, `teams`... */
  readonly name: string;
  /** A line of words for the panel about a run, or nothing to say. */
  line?(run: R): string | null;
  /** What the `game` read gives of a run, or nothing. */
  view?(run: R): Record<string, unknown> | null;
  /** Someone has left a run (it goes on without them). */
  left?(run: R, holder: H): void;
  /** A run has ended, after the game's own `onEnd`: what is held for it let go. */
  ended?(run: R): void;
  /** What it says of the game as a whole in the `game` read (its currency, its goals), by its name under `about`. */
  about?(): Record<string, unknown> | null;
  /** Faults of its own for the ground check of a field (by its number from 1), at their places on the map: a layout's tiles cut off from its start. */
  ground?(field: number): { x: number; y: number; why: string }[];
}

export interface Game<R extends GameRun<H>, H extends GameHolder, O extends string = string> {
  readonly spec: GameSpec<R, H, O>;
  /** The system's own tools the game was built on, for the library's parts to use. */
  readonly tools: SystemTools;
  /** A part of the library taken up: shown on the panel, told of leaving and ending. */
  part(part: GamePart<R, H>): void;
  /** The parts taken up, by name. */
  parts(): readonly GamePart<R, H>[];
  /** What each part says of a run, as the `game` read gives it, by name: a part that says nothing of a run is left out. */
  partsOf(run: R): Record<string, { line: string | null; view: Record<string, unknown> | null }>;
  /** Seconds a run has left: its field's own end, or the time its stage has (the phases part); null for neither. */
  timeLeftOf(run: R): number | null;

  // ---- accounts
  /** Whose account someone's doings are kept for. */
  ownerOf(who: Being): string;
  /** The same for a character by serial, in the game or not: nothing for no such character. */
  ownerOfSerial(serial: number): string | undefined;
  /** What is kept for an account, in the game's shape. */
  kept<K extends object>(owner: string): Partial<K>;
  /** Changes some of what is kept for an account, leaving the rest. */
  keep<K extends object>(owner: string, some: Partial<K>): void;
  /** Every account with anything kept. */
  owners(): string[];
  /** Whose account a holder of the shard's currencies is, as the game keeps it: for a currency, shop or unlock set kept in the game's own records. */
  ownerOfHolder(holder: { account?: string; serial?: number }): string | undefined;
  /** And whom the shard's currencies are to ask of, for an account (or a character with none). */
  whoOf(owner: string): string | number;

  // ---- the gate
  gateThing(): Thing | undefined;
  placeGate(): ApiAnswer;
  removeGate(): ApiAnswer;
  /** Where the gate stands, for a status. */
  gateAt(): { serial: number; map: number; x: number; y: number } | null;
  near(who: Being, gate: Thing): boolean;
  /** Why someone may not go through the gate now. */
  barred(who: Being): string | undefined;
  /** The gate used: its window, if they may. For the gate item's `onUse`. */
  useGate(gate: Thing, by: Being): void;
  /** Party members beside the gate who could come along. */
  companions(leader: Being, gate: Thing): Being[];

  // ---- fields and runs
  instances(): Instances | undefined;
  /** The fields free now, by index. */
  freeFields(forWho?: Being | number): number[];
  /**
   * A party gathered at the gate before its run begins: a field held for it, each asked (the
   * leader too, unless they chose already) and given so many seconds to answer, and the run
   * begun (`ready`) with those coming, each beside the gate, once all have answered or time is
   * up. Called off if the leader does not come. Why not, if it cannot be gathered.
   */
  gather<A>(leader: Being, gate: Thing, options: GatherOptions<A>): string | undefined;
  /** Whether someone is asked to a run being gathered, or leads one. */
  asked(who: Being | number): boolean;
  /** Into the line for a field: what is said of it. */
  joinLine(who: Being): string;
  /** Out of the line: what is said of it. */
  leaveLine(who: Being): string;
  /**
   * A gate window's line and watch buttons, answered alike for every game that has them:
   * `'line'` and `'leave line'` (what is said of it told, the window drawn again), and
   * `{ watch: field }` (the run on that field watched, or why not told: "That siege is over.").
   * `'kept'` for the window to stay open, `'closed'` for it to close (watching), and nothing for
   * any other press, which is the game's own.
   */
  gatePress(by: Being, pressed: unknown): 'kept' | 'closed' | undefined;
  /** Someone's place in the line, from 1. */
  placeInLine(who: Being | number): number | undefined;
  /**
   * The line as a gate shows it to someone: only where they may go (nothing bars them) and no
   * field is free, with their place if they are in it; nothing otherwise (`linePiece` draws it).
   */
  lineView(who: Being): { place?: number } | undefined;
  /** Those in the line, first first. */
  line(): { serial: number; name: string }[];
  /** A new run's number. */
  nextId(): number;
  /** Opens a field's instance for a run. Why not, if it cannot be. */
  openField(index: number, id: number): Instance<{ run: number }> | string;
  /** Every run under way. */
  readonly runs: ReadonlyMap<number, R>;
  /** The runs under way and not ending, in the order they began: what a gate or the Games page lists. */
  runsUnderWay(): R[];
  /**
   * Something done for every run under way every so many seconds (its round), each run's apart:
   * one going wrong is told, under the game's system and the field, and the others go on.
   */
  eachRun(seconds: number, does: (run: R) => void): void;
  /** A run made: under way from now. */
  start(run: R): void;
  /**
   * A run begun on a field (by index) with a party, the usual way: a new number, the field opened
   * (why not, if it cannot be), the run made by the game (`make`), each of the party joined by the
   * game (`join`: why not told to them), the field closed again if nobody got on ("Nobody could go
   * onto the field."), and the run started. The run, for the game's own beginning, or why not.
   */
  beginRun(
    index: number,
    party: readonly Being[],
    how: {
      make(id: number, instance: Instance<{ run: number }>): R;
      join(run: R, who: Being): string | undefined;
    },
  ): R | string;
  run(id: number): R | undefined;
  /** Someone onto a run's field, at a spot of it, as the holder given. Why not, if they may not. */
  join(run: R, who: Being, at: Parameters<Instance['add']>[1], holder: H): string | undefined;
  holderOf(who: Being | number): { run: R; holder: H } | undefined;
  inRun(who: Being | number): boolean;
  present(run: R): H[];
  tell(run: R, words: string): void;
  hear(run: R, sound: number): void;
  /** Someone off a run before its end. */
  leave(run: R, holder: H, outcome: O): void;
  /** A run ended. Its instance ended with it (`interrupted`, or as the instance's own end says). */
  end(run: R, outcome: O, why?: LeftWhy): void;
  /** Ends the run on a field, by staff. */
  endField(field: number): ApiAnswer;
  /** A party member beside the gate, asked to come along by the leader: in the game's own window of asking, or one of the game's look if none. */
  call(
    run: R,
    who: Being,
    options: {
      leader: Being;
      seconds: number;
      draw?(): ReturnType<LiveOptions<null, boolean>['draw']>;
      /** Brings them onto the run: why not, if they may not. */
      come(): string | undefined;
      /** Said to the party once they come. */
      came: string;
    },
  ): void;
  /**
   * Asks someone on a run whether they would give it up: off the field if they say so. In the
   * game's own window, or one of the game's look if none. Not once the run is ending, unless
   * `whileEnding` (a game whose run ends a while after its last moment, as dawn is celebrated).
   */
  giveUp(
    run: R,
    holder: H,
    draw?: () => ReturnType<LiveOptions<null, boolean>['draw']>,
    options?: { whileEnding?: boolean },
  ): void;
  /** For the horde, and the game's other creatures: the game moves them, and those of a run gone go. */
  steer(self: Creature): number | undefined;

  // ---- watching
  /** Takes someone onto a run's field to watch it: why not, if they may not. */
  watch(by: Being, run: R): string | undefined;
  /** Someone stops watching, and is taken home. */
  stopWatching(serial: number): void;
  /** The run someone watches. */
  watchingOf(who: Being | number): R | undefined;
  /** Those watching a run. */
  watchers(run: R): GameWatcher[];
  /** A watcher's view follows someone on the run, taken to them at once; pressed again, nobody. */
  follow(run: R, watcher: GameWatcher, serial: number): void;

  // ---- Halls, totals, rewards
  hallOf<E extends object = HallEntry>(key: string): E[];
  /**
   * A Hall entry for those at a run's end: their names and owners, then the game's own fields in
   * the order given, then when (`at`: the wall clock, whole seconds).
   */
  hallEntry<F extends object>(
    holders: readonly H[],
    fields: F,
  ): { names: string[]; owners: string[] } & F & { at: number };
  /** How long a run has gone on by the game's clock, in whole seconds (rounded): for its Hall entry, reckoning and events. */
  secondsOf(run: R): number;
  /** An entry into a Hall, if better than the party's own before: its place, if it has one. */
  enterHall<E extends object>(key: string, entry: E): number | undefined;
  resetHalls(): ApiAnswer;
  /** Each Hall's first so many. */
  halls<E extends object = HallEntry>(top: number): Record<string, E[]>;
  totals(): Record<string, number>;
  addTotals(counts: Readonly<Record<string, number>>): void;
  /** The rewards an account has earned: those its record earns now, and any earned before. */
  earnedOf(owner: string): string[];
  rewardOf(key: string): GameReward | undefined;
  /** The title someone wears, if they wear one they have earned. */
  titleOf(who: Being): string | undefined;
  /** The reward whose title is worn by an account, if earned. */
  wearing(owner: string): string | null;
  wear(owner: string, key: string | null): void;
  /** Whether a reward earned is gone from the world. */
  lost(owner: string, key: string): boolean;
  /** Whether a reward someone's account earned is away from them (gone, in a house, with another): one they may take again. */
  away(who: Being, key: string): boolean;
  /** A thing made for someone, into the pack (else at their feet), written with who earned it, when, and what more. */
  make(who: Being, kind: string, written?: Readonly<Record<string, unknown>>): Thing | undefined;
  /** A reward made for someone: kept as handed over. */
  handOver(who: Being, key: string): Thing | undefined;
  /** A reward earned, taken again: the very one brought back from wherever it is, or another where it is gone. What is said of it. */
  takeAgain(who: Being, key: string): string;
  /**
   * Brings back something earned and handed over before: the very one, to the pack from wherever
   * it is (worn, in a house, carried by another, on the ground), found by its serial, or else by
   * its kind among everything in the world as this account's; or, where it is gone from the world,
   * a new one in its place. Never a second while the first is about. What is said of it.
   */
  bringBack(by: Being, what: BringBack): string;
  /** After a run: the rewards an account has newly earned (from those earned before), handed over to whoever is here and kept. */
  award(owner: string, had: readonly string[], who: Being | undefined): string[];

  // ---- the command and the API
  /** The game's command: its run window again, `leave`, and staff's place, remove, end and status. */
  command(
    name: string,
    options: {
      help: string;
      reopen(run: R, holder: H): void;
      /** Asks them to give it up: the game's look of giving up if not said. */
      leave?(run: R, holder: H): void;
      describe(): string;
      /** Where the gate stands, in words, told those who ask with no run. */
      find: string;
    },
  ): void;
  /** A script's answer, for an action: an error is a 409 unless it says otherwise. */
  said(answer: ApiAnswer): ApiAnswer;
  /** The actions every game offers, for the game to lay beside its own. */
  readonly actions: {
    place: ApiAction;
    remove: ApiAction;
    end: ApiAction;
    'off-field': ApiAction;
    'reset-hall': ApiAction;
  };
  /** The events every game emits, for the game's list. */
  readonly events: {
    'gate-placed': string;
    'gate-removed': string;
    'run-started': string;
    'run-ended': string;
    'reward-earned': string;
    watching: string;
    'reward-reclaimed': string;
  };
  /** The seasons: counted, ranked, settled; with staff's read, action and event. Inert unless the spec has `seasons`. */
  readonly seasons: Seasons;
  /** The weeks, for a weekly challenge and its Halls. */
  readonly weeks: Weeks;
  /** Staff's bonus events: what they make of a run, the gate's lines, staff's reads, actions and events. */
  readonly bonuses: Bonuses<R>;
  /**
   * The read every game offers as `game`, in one shape for all: the gate, the fields, the runs and
   * who is on each, the line, the season's top three, the week and staff's bonus events. The
   * panel's Games page lists every game by it.
   */
  readonly overviewRead: ApiRead;
  /** The fields' ground checked, on the map the game is on now. */
  checkGround(): GroundReport[];
  /** The read every game offers as `ground`: the same, for the panel and the API. */
  readonly groundRead: ApiRead;
  /** The read every game offers as `find-ground`: open ground for fields of the game's size, nearest its fields (or a spot) first. */
  readonly findGroundRead: ApiRead;
  /** A read every game may offer: a character's standing, from the game's own. */
  standingRead(summary: string, of: (serial: number) => unknown): ApiRead;
}

/** Builds a game on the system's own tools. Call it once, as the system begins. */
export function game<R extends GameRun<H>, H extends GameHolder, O extends string = string>(
  tools: SystemTools,
  spec: GameSpec<R, H, O>,
): Game<R, H, O> {
  const { engine, shard, store, forbid, adjust, nameAs, onLogout, onLogin, every, after } = tools;

  // The game's creatures and things work as the game: counted to it on the Performance page.
  tools.countWork((label) => {
    const of = /^(creature|item) (.+?), /.exec(label);
    if (!of) return false;
    const kind = of[2]!;
    return of[1] === 'creature'
      ? spec.kinds?.(kind) === true
      : kind === spec.gate?.kind ||
          spec.things?.(kind) === true ||
          (spec.rewards?.all.some((reward) => reward.kind === kind) ?? false);
  });
  const [one, many] = spec.run ?? ['run', 'runs'];
  const busy = spec.words?.busy ?? `You are on a ${one} already.`;
  const none = spec.words?.none ?? `You are on no ${one}.`;
  const reach = spec.gate?.reach ?? 8;
  const rejoin = spec.rejoin ?? 90;
  /** The game's own way of opening someone's run window again: its command's. */
  let reopen: ((run: R, holder: H) => void) | undefined;
  /** The library's parts the game has taken up. */
  const parts: GamePart<R, H>[] = [];
  const eachPart = (what: string, does: (part: GamePart<R, H>) => void): void => {
    for (const part of parts)
      engine.attempt(`${spec.system} ${part.name} ${what}`, () => does(part));
  };

  // ---- accounts ---------------------------------------------------------------------------------

  const accountKey = spec.accountKey ?? ((owner: string) => `account:${owner}`);
  const ownerOf = (who: Being): string => who.account ?? `character ${who.serial}`;
  const ownerOfSerial = (serial: number): string | undefined => {
    const who = shard.being(serial);
    return who ? ownerOf(who) : engine.accountOfCharacter(serial);
  };
  const kept = <K extends object>(owner: string): Partial<K> =>
    store.get<Partial<K>>(accountKey(owner)) ?? {};
  const keep = <K extends object>(owner: string, some: Partial<K>): void =>
    store.set(accountKey(owner), { ...kept<K>(owner), ...some });
  const prefix = accountKey('');
  const owners = (): string[] =>
    store
      .keys()
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));

  const ownerOfHolder = (holder: { account?: string; serial?: number }): string | undefined =>
    holder.account ?? (holder.serial !== undefined ? `character ${holder.serial}` : undefined);
  const whoOf = (owner: string): string | number =>
    /^character \d+$/.test(owner) ? Number(owner.slice('character '.length)) : owner;

  // ---- fields and runs --------------------------------------------------------------------------

  const runs = new Map<number, R>();
  const onRun = new Map<number, R>();
  let nextRun = 1;
  const instances = (): Instances | undefined => instancesOf(engine);
  let fieldsOn: number | undefined;
  /** Names the fields' instance kind, on the map the game is on now. */
  function declareFields(): void {
    const map = spec.map();
    if (fieldsOn === map) return;
    fieldsOn = map;
    const {
      kind,
      rooms,
      left,
      ended,
      interrupted: _interrupted,
      why: _why,
      edge: _edge,
      ...rest
    } = spec.fields;
    declareInstance<{ run: number }>({
      ...rest,
      name: kind,
      rooms: rooms.map(([x, y, width, height]) => ({ map, x, y, width, height })),
      most: spec.most,
      // One out of the game is put out once the time to come back is up (the run's own end else).
      away: rejoin === false ? null : rejoin,
      onLeave(instance, _who, serial, why) {
        // Put off as the field ends: the run's end reckons with them, as it ends.
        if (instance.ending) return;
        const run = runs.get(instance.data.run);
        const holder = run?.holders.find((h) => h.serial === serial && !h.left);
        if (!run || !holder) return;
        if (why === 'staff')
          shard.being(serial)?.tell(spec.words?.putOff ?? 'The staff have put you off the field.');
        leave(run, holder, left(why));
      },
      onEnd(instance, why) {
        const run = runs.get(instance.data.run);
        if (run) end(run, why === 'interrupted' ? spec.fields.interrupted : ended(why));
      },
    });
  }
  declareFields();
  /** Parties being gathered at the gate, by leader; and fields held for the first in line, by index. */
  interface Gathering {
    leader: number;
    index: number;
    asked: Map<number, unknown>;
    closers: (() => void)[];
    done: boolean;
  }
  const gatherings = new Map<number, Gathering>();
  const heldFor = new Map<number, number>();
  const waiting: number[] = [];
  const freeFields = (forWho?: Being | number): number[] => {
    declareFields();
    const serial = typeof forWho === 'number' ? forWho : forWho?.serial;
    const gathered = new Set([...gatherings.values()].filter((g) => !g.done).map((g) => g.index));
    const free = (instances()?.freeRooms(spec.fields.kind) ?? []).filter(
      (index) => !gathered.has(index) && (!heldFor.has(index) || heldFor.get(index) === serial),
    );
    // One held for them first.
    return free.sort(
      (a, b) => Number(heldFor.get(b) === serial) - Number(heldFor.get(a) === serial),
    );
  };
  function openField(index: number, id: number): Instance<{ run: number }> | string {
    declareFields();
    heldFor.delete(index);
    const opened = instances()?.open<{ run: number }>(spec.fields.kind, [], {
      room: index,
      empty: true,
      data: { run: id },
    });
    if (!opened) return 'The fields are closed.';
    return 'error' in opened ? opened.error : opened;
  }

  const holderOf = (who: Being | number): { run: R; holder: H } | undefined => {
    const serial = typeof who === 'number' ? who : who.serial;
    const run = onRun.get(serial);
    const holder = run?.holders.find((h) => h.serial === serial && !h.left);
    return run && holder ? { run, holder } : undefined;
  };
  const inRun = (who: Being | number): boolean => holderOf(who) !== undefined;
  const present = (run: R): H[] => run.holders.filter((h) => !h.left);
  const tell = (run: R, words: string): void => {
    for (const h of present(run)) shard.being(h.serial)?.tell(words);
    for (const w of watchers(run)) shard.being(w.serial)?.tell(words);
  };
  const hear = (run: R, sound: number): void => {
    for (const h of present(run)) shard.being(h.serial)?.hear(sound);
  };

  function join(
    run: R,
    who: Being,
    at: Parameters<Instance['add']>[1],
    holder: H,
  ): string | undefined {
    if (present(run).length >= spec.most) return 'The party is full.';
    const why = run.instance.add(who, at);
    if (why) return why;
    run.holders.push(holder);
    onRun.set(who.serial, run);
    return undefined;
  }

  function leave(run: R, holder: H, outcome: O): void {
    if (holder.left) return;
    holder.left = outcome;
    onRun.delete(holder.serial);
    spec.onLeft?.(run, holder, outcome);
    eachPart('left', (part) => part.left?.(run, holder));
  }

  /** Runs whose end has begun: a game may mark its run `ending` itself, a little before. */
  const ended = new WeakSet<R>();
  function end(run: R, outcome: O, why?: LeftWhy): void {
    if (ended.has(run)) return;
    ended.add(run);
    run.ending = true;
    const left = present(run);
    for (const holder of left) {
      holder.left = outcome;
      onRun.delete(holder.serial);
    }
    spec.onEnd?.(run, outcome, left);
    eachPart('ended', (part) => part.ended?.(run));
    for (const watcher of watchers(run)) stopWatching(watcher.serial);
    runs.delete(run.id);
    bonuses.forget(run);
    if (run.instance.open && !run.instance.ending)
      run.instance.end(why ?? spec.fields.why?.(outcome, run) ?? 'ended');
    after(0, offerNext);
  }

  function endField(field: number): ApiAnswer {
    const run = [...runs.values()].find((r) => r.field.number === field);
    if (!run) return { error: `There is no ${one} on field ${field}.`, status: 404 };
    tell(run, `The staff have ended the ${one}.`);
    end(run, spec.fields.ended('staff'));
    return `The ${one} on field ${field} is ended.`;
  }

  // ---- the gate ---------------------------------------------------------------------------------

  const gateName = spec.gate ? `the ${spec.gate.name}` : 'the gate';
  const gateThing = (): Thing | undefined => {
    const serial = store.get<number>('gate');
    const thing = serial === undefined ? undefined : shard.thing(serial);
    return thing?.exists ? thing : undefined;
  };
  function placeGate(): ApiAnswer {
    const gate = spec.gate;
    if (!gate) return { error: `${capital(spec.title)} has no gate.`, status: 404 };
    if (gateThing()) return { error: `${capital(gateName)} stands already.` };
    const map = spec.map();
    const spot = { map, ...gate.spot };
    const thing = shard.create(gate.kind, spot);
    if (!thing) return { error: 'The gate could not be placed.' };
    thing.place(spot);
    thing.setFixed(true);
    store.set('gate', thing.serial);
    shard.emit('gate-placed', { map, x: gate.spot.x, y: gate.spot.y });
    return `${capital(gateName)} stands ${gate.at} (${gate.spot.x}, ${gate.spot.y}, ${engine.mapName(map)}).`;
  }
  function removeGate(): ApiAnswer {
    const thing = gateThing();
    if (!thing)
      return {
        error: spec.words?.noGate ?? `There is no ${spec.gate?.name ?? 'gate'} placed.`,
        status: 404,
      };
    thing.remove();
    store.delete('gate');
    shard.emit('gate-removed', {});
    return `${capital(gateName)} is taken away. ${capital(many)} under way go on.`;
  }
  const gateAt = (): { serial: number; map: number; x: number; y: number } | null => {
    const gate = gateThing();
    const spot = gate?.spot;
    return gate && spot
      ? { serial: gate.serial, map: gate.map ?? spec.map(), x: spot.x, y: spot.y }
      : null;
  };
  const near = (who: Being, gate: Thing): boolean => {
    const spot = gate.spot;
    return gate.exists && spot !== undefined && who.map === gate.map && apart(who, spot) <= reach;
  };
  function barred(who: Being): string | undefined {
    if (who.dead) return 'The dead may not pass the gate.';
    if (inRun(who) || watchingRun.has(who.serial)) return busy;
    if (asked(who)) return spec.words?.asked ?? `You are being asked to a ${one} already.`;
    if (instances()?.of(who)) return 'You are somewhere else of the kind already.';
    return spec.gate?.barred?.(who);
  }
  function useGate(gate: Thing, by: Being): void {
    if (!by.isPlayer) return;
    if (!near(by, gate)) return by.tell('You are too far from the gate.');
    if (inRun(by)) return by.tell(busy);
    spec.gate?.open(by, gate);
  }
  function companions(leader: Being, gate: Thing): Being[] {
    const party =
      engine.service<{ membersOf(who: Being): Being[] }>('parties')?.membersOf(leader) ?? [];
    return party
      .filter((m) => !m.is(leader) && m.connected && near(m, gate) && barred(m) === undefined)
      .slice(0, spec.most - 1);
  }

  function call(
    run: R,
    who: Being,
    options: {
      leader: Being;
      seconds: number;
      draw?(): ReturnType<LiveOptions<null, boolean>['draw']>;
      come(): string | undefined;
      came: string;
    },
  ): void {
    live<null, boolean>(who, {
      state: null,
      closeAfter: options.seconds,
      draw: () =>
        options.draw?.() ??
        confirmDialog({
          title: spec.title,
          text: `${options.leader.name} calls you to come along on a ${one} of ${spec.title}. Come within ${options.seconds} seconds, from beside the gate.`,
          yes: 'Come along',
          no: 'Not now',
          width: 340,
          ...(spec.theme !== undefined ? { theme: spec.theme } : {}),
        }),
      answer: ({ pressed }) => {
        if (!pressed) return undefined;
        if (run.ending || !runs.has(run.id)) {
          who.tell(`The ${one} you were called to is over.`);
          return undefined;
        }
        const gate = gateThing();
        const why =
          barred(who) ??
          (gate && near(who, gate) ? undefined : 'You are too far from the gate now.');
        const no = why ?? options.come();
        if (no) who.tell(no);
        else tell(run, options.came);
        return undefined;
      },
    });
  }

  function giveUp(
    run: R,
    holder: H,
    draw?: () => ReturnType<LiveOptions<null, boolean>['draw']>,
    options: { whileEnding?: boolean } = {},
  ): void {
    const who = shard.being(holder.serial);
    if (!who) return;
    const over = (): boolean => Boolean(holder.left) || (run.ending && !options.whileEnding);
    live<null, boolean>(who, {
      state: null,
      draw: () => {
        if (over()) return undefined;
        return (
          draw?.() ??
          confirmDialog({
            title: spec.title,
            text:
              present(run).length <= 1
                ? `Give up the ${one}? You are the last on the field: it ends, and what you did is kept.`
                : `Give up the ${one}? You go home; the rest of the party goes on.`,
            yes: 'Give up',
            no: 'Stay',
            width: 340,
            ...(spec.theme !== undefined ? { theme: spec.theme } : {}),
          })
        );
      },
      answer: ({ pressed }) => {
        if (pressed && !over()) run.instance.remove(who, 'left');
        return undefined;
      },
    });
  }

  // ---- gathering a party, and the line for a field ------------------------------------------------

  const asked = (who: Being | number): boolean => {
    const serial = typeof who === 'number' ? who : who.serial;
    return [...gatherings.values()].some((g) => !g.done && g.asked.has(serial));
  };
  function gather<A>(leader: Being, gate: Thing, options: GatherOptions<A>): string | undefined {
    const stop = barred(leader) ?? options.check?.(leader);
    if (stop) return stop;
    const index = freeFields(leader)[0];
    if (index === undefined) {
      const full = spec.words?.full ?? 'Every field is taken: try again soon.';
      return instances() ? full : (spec.words?.unreachable ?? full);
    }
    heldFor.delete(index);
    leaveLine_(leader.serial);
    const others = companions(leader, gate);
    const gathering: Gathering = {
      leader: leader.serial,
      index,
      asked: new Map<number, unknown>([
        [leader.serial, options.leading],
        ...others.map((o) => [o.serial, undefined] as const),
      ]),
      closers: [],
      done: false,
    };
    gatherings.set(leader.serial, gathering);
    const finish = (): void => {
      gathering.done = true;
      gatherings.delete(leader.serial);
      for (const close of gathering.closers) close();
    };
    const callOff = (): void => {
      if (gathering.done) return;
      finish();
      const words = spec.words?.calledOff ?? `The ${one} is called off.`;
      for (const serial of gathering.asked.keys()) shard.being(serial)?.tell(words);
      after(0, offerNext);
    };
    const settle = (): void => {
      if (gathering.done) return;
      if (gathering.asked.get(leader.serial) === null) return callOff();
      if ([...gathering.asked.values()].some((a) => a === undefined)) return;
      finish();
      const going = [...gathering.asked.entries()].flatMap(([serial, choice]) => {
        const who = shard.being(serial);
        if (choice === null || choice === undefined || !who || who.gone || !who.connected)
          return [];
        if (!near(who, gate)) {
          who.tell(`You must be beside the gate when the ${one} begins.`);
          return [];
        }
        if (who.dead || inRun(who) || watchingRun.has(who.serial)) return [];
        const why = spec.gate?.barred?.(who);
        if (why) {
          who.tell(why);
          return [];
        }
        return [{ who, choice: choice as A }];
      });
      if (!going.some(({ who }) => who.serial === leader.serial)) return void after(0, offerNext);
      options.ready(index, going);
    };
    const names = others.map((o) => o.name);
    const ask =
      options.ask ??
      ((
        who: Being,
        leading: boolean,
        _others: readonly string[],
        answer: (c: A | null) => void,
      ) => {
        const asking = live<null, boolean>(who, {
          state: null,
          closeAfter: options.seconds,
          draw: () =>
            options.askWindow?.(who, leading) ??
            confirmDialog({
              title: spec.title,
              text: `${leader.name} calls you to come along on a ${one} of ${spec.title}. Answer within ${options.seconds} seconds, and be beside the gate as it begins.`,
              yes: 'Come along',
              no: 'Not now',
              width: 340,
              ...(spec.theme !== undefined ? { theme: spec.theme } : {}),
            }),
          answer: ({ pressed }) => {
            answer(pressed ? (true as A) : null);
            return undefined;
          },
        });
        return () => asking.close();
      });
    for (const who of [leader, ...others]) {
      const leading = who.serial === leader.serial;
      if (leading && options.leading !== undefined) continue;
      gathering.closers.push(
        ask(who, leading, leading ? names : [], (choice) => {
          if (gathering.done) return;
          gathering.asked.set(who.serial, choice);
          if (!leading && choice === null) leader.tell(`${who.name} stays behind.`);
          settle();
        }),
      );
    }
    if (options.leading !== undefined && others.length > 0)
      leader.tell(
        `Waiting for ${names.join(', ')} to answer, for up to ${options.seconds} seconds.`,
      );
    after(options.seconds, () => {
      if (gathering.done) return;
      for (const [serial, answer] of gathering.asked)
        if (answer === undefined) gathering.asked.set(serial, null);
      settle();
    });
    settle();
    return undefined;
  }

  const lineSeconds = spec.line?.seconds ?? 60;
  const placeInLine = (who: Being | number): number | undefined => {
    const at = waiting.indexOf(typeof who === 'number' ? who : who.serial);
    return at >= 0 ? at + 1 : undefined;
  };
  function leaveLine_(serial: number): void {
    const at = waiting.indexOf(serial);
    if (at >= 0) waiting.splice(at, 1);
    for (const [index, held] of heldFor)
      if (held === serial) {
        heldFor.delete(index);
        after(0, offerNext);
      }
  }
  function joinLine(who: Being): string {
    if (inRun(who) || watchingRun.has(who.serial)) return busy;
    const place = placeInLine(who);
    if (place !== undefined) return `You are ${ordinal(place)} in line for a field.`;
    if (freeFields(who).length > 0) return 'A field is free: begin at the gate.';
    waiting.push(who.serial);
    return `Every field is taken. You are ${ordinal(waiting.length)} in line, and will be told when one is free.`;
  }
  function leaveLine(who: Being): string {
    if (placeInLine(who) === undefined && ![...heldFor.values()].includes(who.serial))
      return 'You are not in line.';
    leaveLine_(who.serial);
    return 'You leave the line.';
  }
  function gatePress(by: Being, pressed: unknown): 'kept' | 'closed' | undefined {
    if (pressed === 'line' || pressed === 'leave line') {
      by.tell(pressed === 'line' ? joinLine(by) : leaveLine(by));
      by.redraw();
      return 'kept';
    }
    if (typeof pressed !== 'object' || pressed === null || !('watch' in pressed)) return undefined;
    const field = pressed.watch;
    const run = [...runs.values()].find((r) => r.field.number === field);
    const why = run ? watch(by, run) : `That ${one} is over.`;
    if (!why) return 'closed';
    by.tell(why);
    return 'kept';
  }
  /** A field free, and someone in line: it is held for the first of them, for a while. */
  function offerNext(): void {
    while (waiting.length > 0) {
      const index = freeFields(-1)[0];
      if (index === undefined) return;
      const serial = waiting.shift()!;
      const who = shard.being(serial);
      if (!who || who.gone || !who.connected || inRun(who) || watchingRun.has(serial)) continue;
      heldFor.set(index, serial);
      who.tell(
        `A field is free, and held for you: begin at the ${spec.gate?.name ?? 'gate'} within ${lineSeconds} seconds.`,
      );
      who.sound(0x1e9);
      const gate = gateThing();
      if (gate && near(who, gate) && !inRun(who)) spec.gate?.open(who, gate);
      after(lineSeconds, () => {
        if (heldFor.get(index) !== serial) return;
        heldFor.delete(index);
        shard.being(serial)?.tell('The field held for you is given to the next in line.');
        offerNext();
      });
    }
  }

  // ---- watching ---------------------------------------------------------------------------------

  const watchSpec = spec.watch === false ? undefined : (spec.watch ?? {});
  const watchersOf = new Map<number, Map<number, GameWatcher>>();
  const watchingRun = new Map<number, R>();
  /** Saved on a watcher: where they came from, for their coming back after the shard stops. */
  const HOME = `${spec.system} watching`;
  const watchers = (run: R): GameWatcher[] => [...(watchersOf.get(run.id)?.values() ?? [])];
  const watchingOf = (who: Being | number): R | undefined =>
    watchingRun.get(typeof who === 'number' ? who : who.serial);
  const boundsOf = (run: R): readonly [number, number, number, number] =>
    watchSpec?.bounds?.(run) ?? spec.fields.rooms[run.field.number - 1]!;
  const within = (run: R, at: { map?: number; x: number; y: number }): boolean => {
    const [x, y, w, h] = boundsOf(run);
    return (
      (at.map ?? run.instance.room.map) === run.instance.room.map &&
      at.x >= x &&
      at.y >= y &&
      at.x < x + w &&
      at.y < y + h
    );
  };
  /** Those a watcher may follow: in the world, on the run. */
  const followable = (run: R): { holder: H; being: Being }[] =>
    (watchSpec?.standing?.(run) ?? present(run)).flatMap((holder) => {
      const one = shard.being(holder.serial);
      return one && !one.gone ? [{ holder, being: one }] : [];
    });
  /** A spot a little way from someone on a field, within its edge, where a watcher may stand. */
  function besideOf(
    run: R,
    of: { x: number; y: number },
  ): {
    map: number;
    x: number;
    y: number;
    z: number;
  } {
    const [bx, by, w, h] = boundsOf(run);
    const map = run.instance.room.map;
    const x = Math.min(bx + w - 2, Math.max(bx + 1, of.x + 3));
    const y = Math.min(by + h - 2, Math.max(by + 1, of.y + 3));
    return { map, x, y, z: engine.standableZ({ map, x, y }) ?? 0 };
  }
  const middleOf = (run: R): { x: number; y: number } => {
    const [x, y, w, h] = boundsOf(run);
    return { x: x + Math.floor(w / 2), y: y + Math.floor(h / 2) };
  };
  function drawWatch(run: R, watcher: GameWatcher) {
    if (watchSpec?.window) return watchSpec.window(run, watcher);
    return watchWindow(
      {
        title: spec.title,
        field: run.field.number,
        lines: watchSpec?.lines?.(run) ?? [],
        holders: present(run).map((h) => ({ serial: h.serial, name: h.name })),
        ...(watcher.following !== undefined ? { following: watcher.following } : {}),
      },
      {
        ...(watchSpec?.kind !== undefined ? { kind: watchSpec.kind } : {}),
        ...(spec.theme !== undefined ? { theme: spec.theme } : {}),
      },
    );
  }
  function watch(by: Being, run: R): string | undefined {
    if (!watchSpec) return `${capital(many)} may not be watched here.`;
    if (by.dead) return 'The dead may not pass the gate.';
    if (inRun(by) || watchingRun.has(by.serial)) return busy;
    const barredBy = spec.gate?.barred?.(by);
    if (barredBy) return barredBy;
    if (!runs.has(run.id) || run.ending) return `That ${one} is over.`;
    const home = { map: by.map, x: by.x, y: by.y, z: by.z, hits: by.hits };
    const first = followable(run)[0];
    // Their view follows the first on the run, until they choose another, or none.
    const watcher: GameWatcher = {
      serial: by.serial,
      home,
      light: by.lightLevel,
      ...(first ? { following: first.holder.serial } : {}),
    };
    let those = watchersOf.get(run.id);
    if (!those) watchersOf.set(run.id, (those = new Map()));
    those.set(by.serial, watcher);
    watchingRun.set(by.serial, run);
    by.save(HOME, home);
    engine.teleport(by, besideOf(run, first?.being ?? middleOf(run)));
    const light = watchSpec.light?.(run);
    if (light !== undefined) by.setLight(light);
    watchSpec.started?.(run, by);
    watcher.window = live<number, WatchPress>(by, {
      state: 0,
      every: 1,
      draw: () => (runs.has(run.id) ? drawWatch(run, watcher) : undefined),
      answer: ({ pressed }) => {
        if (pressed === 'leave') {
          stopWatching(by.serial);
          return undefined;
        }
        follow(run, watcher, pressed.follow);
        return 0;
      },
    });
    tell(run, `${by.name} has come to watch.`);
    shard.emit('watching', { field: run.field.number, serial: by.serial, name: by.name });
    return undefined;
  }
  function follow(run: R, watcher: GameWatcher, serial: number): void {
    const one = shard.being(watcher.serial);
    const them = followable(run).find((f) => f.holder.serial === serial);
    if (!one || !them) return;
    if (watcher.following === serial) {
      delete watcher.following;
      one.tell(`You no longer follow ${them.holder.name}: you stand where you like.`);
      return;
    }
    watcher.following = serial;
    engine.teleport(one, besideOf(run, them.being));
    one.tell(`You follow ${them.holder.name}.`);
  }
  function stopWatching(serial: number): void {
    const run = watchingRun.get(serial);
    const watcher = run ? watchersOf.get(run.id)?.get(serial) : undefined;
    if (!run || !watcher) return;
    watchersOf.get(run.id)?.delete(serial);
    if (watchersOf.get(run.id)?.size === 0) watchersOf.delete(run.id);
    watchingRun.delete(serial);
    watcher.window?.close();
    const one = shard.being(serial);
    if (!one || one.gone) return;
    one.setLight(watcher.light);
    watchSpec?.stopped?.(run, one);
    engine.teleport(one, watcher.home);
    one.save(HOME, undefined);
  }
  if (watchSpec) {
    // Each second: a watcher gone from the world stops; one off the field is brought back onto it;
    // one who follows is kept within sight of them, or on to the next when they go.
    every(1, () => {
      for (const run of runs.values())
        for (const watcher of watchers(run)) {
          const one = shard.being(watcher.serial);
          if (!one || one.gone) {
            stopWatching(watcher.serial);
            continue;
          }
          if (!within(run, one)) {
            engine.teleport(one, besideOf(run, middleOf(run)));
            continue;
          }
          if (watcher.following === undefined) continue;
          const them = followable(run).find((f) => f.holder.serial === watcher.following);
          if (!them) {
            const next = followable(run)[0];
            if (next) watcher.following = next.holder.serial;
            else delete watcher.following;
            continue;
          }
          if (apart(one, them.being) > 8) engine.teleport(one, besideOf(run, them.being));
        }
    });
    // A watcher keeps within the field's edge.
    forbid('step', (who, spot) => {
      const run = watchingRun.get(who.serial);
      return run && !within(run, { map: spot.map ?? who.map, x: spot.x, y: spot.y })
        ? { quiet: true }
        : undefined;
    });
    // One who watched as the shard stopped (or the scripts were read again) comes back where they were.
    onLogin((player) => {
      const home = player.saved[HOME] as GameWatcher['home'] | undefined;
      if (!home || watchingRun.has(player.serial)) return;
      player.save(HOME, undefined);
      const onAField = (): boolean =>
        player.map === spec.map() &&
        spec.fields.rooms.some(
          ([x, y, w, h]) => player.x >= x && player.y >= y && player.x < x + w && player.y < y + h,
        );
      if (!onAField()) return;
      after(0, () => {
        if (player.gone || !onAField() || inRun(player)) return;
        engine.teleport(player, home);
        player.tell(
          `The ${one} you watched ended while you were away. You are back where you were.`,
        );
      });
    });
  }

  // ---- Halls, totals, rewards -------------------------------------------------------------------

  const HALL = (key: string): string => spec.halls?.store?.(key) ?? `hall:${key}`;
  /** The same party's: the same owners, in any order. */
  const sameParty = (a: object, b: object): boolean => {
    const one = (a as HallEntry).owners;
    const other = (b as HallEntry).owners;
    return one.length === other.length && one.every((o) => other.includes(o));
  };
  const hallOf = <E extends object = HallEntry>(key: string): E[] =>
    store.get<E[]>(HALL(key)) ?? [];
  const hallEntry = <F extends object>(
    holders: readonly H[],
    fields: F,
  ): { names: string[]; owners: string[] } & F & { at: number } => ({
    names: holders.map((h) => h.name),
    owners: holders.map((h) => h.owner),
    ...fields,
    at: Math.round(engine.wallClock()),
  });
  const secondsOf = (run: R): number => Math.round(engine.now() - run.began);
  function enterHall<E extends object>(key: string, entry: E): number | undefined {
    const halls = spec.halls;
    if (!halls) return undefined;
    const same = (a: object): boolean => (halls.same ?? sameParty)(a, entry);
    const better = (a: object, b: object): number => halls.better(a, b, key);
    const hall = hallOf<E>(key);
    const before = hall.find(same);
    if (before && better(entry, before) >= 0) return undefined;
    const next = [...hall.filter((e) => !same(e)), entry].sort(better).slice(0, halls.size);
    store.set(HALL(key), next);
    const at = next.indexOf(entry);
    return at >= 0 ? at + 1 : undefined;
  }
  function resetHalls(): ApiAnswer {
    const halls = spec.halls;
    const listed = new Set((halls?.keys() ?? []).map(HALL));
    for (const key of store.keys())
      if (halls?.isHall ? halls.isHall(key) : listed.has(key)) store.delete(key);
    return spec.words?.hallsEmptied ?? 'Every Hall is emptied.';
  }
  const halls = <E extends object = HallEntry>(top: number): Record<string, E[]> =>
    Object.fromEntries(
      (spec.halls?.keys() ?? []).map((key) => [key, hallOf<E>(key).slice(0, top)]),
    );
  const totals = (): Record<string, number> => ({
    ...spec.totals,
    ...store.get<Record<string, number>>('totals'),
  });
  function addTotals(counts: Readonly<Record<string, number>>): void {
    const sum = totals();
    for (const [key, value] of Object.entries(counts)) sum[key] = (sum[key] ?? 0) + value;
    store.set('totals', sum);
  }

  const rewardOf = (key: string): GameReward | undefined =>
    spec.rewards?.all.find((r) => r.key === key);
  function earnedOf(owner: string): string[] {
    const rewards = spec.rewards;
    if (!rewards) return [];
    const now = rewards.earnedBy(owner);
    const before = kept<RewardsKept>(owner).won ?? [];
    return rewards.all.map((r) => r.key).filter((key) => now.includes(key) || before.includes(key));
  }
  const wearing = (owner: string): string | null => {
    const key = kept<RewardsKept>(owner).wearing;
    return key && earnedOf(owner).includes(key) ? key : null;
  };
  const wear = (owner: string, key: string | null): void =>
    keep<RewardsKept>(owner, { wearing: key });
  const titleOf = (who: Being): string | undefined => {
    const key = wearing(ownerOf(who));
    return key ? rewardOf(key)?.title : undefined;
  };
  const lost = (owner: string, key: string): boolean => {
    const serial = kept<RewardsKept>(owner).taken?.[key];
    return serial === undefined || !shard.thing(serial)?.exists;
  };
  function make(
    who: Being,
    kind: string,
    written: Readonly<Record<string, unknown>> = {},
  ): Thing | undefined {
    const given =
      who.give(kind) ?? shard.create(kind, { map: who.map, x: who.x, y: who.y, z: who.z });
    if (!given) return undefined;
    const calendar = scheduleOf(engine);
    given.set('earnedBy', who.name);
    given.set(
      'earnedOn',
      calendar
        ? calendar.show(calendar.now()).slice(0, 10)
        : new Date(engine.wallClock() * 1000).toISOString().slice(0, 10),
    );
    // Whose it is (an account, or a character with none): for taking it again to find it, whatever it is called by.
    given.set('earnedOwner', ownerOf(who));
    for (const [key, value] of Object.entries(written)) given.set(key, value);
    return given;
  }
  function handOver(who: Being, key: string): Thing | undefined {
    const reward = rewardOf(key);
    if (!reward) return undefined;
    const given = make(who, reward.kind, { feat: reward.feat });
    if (!given) return undefined;
    const owner = ownerOf(who);
    keep<RewardsKept>(owner, {
      taken: { ...(kept<RewardsKept>(owner).taken ?? {}), [key]: given.serial },
    });
    return given;
  }
  function away(who: Being, key: string): boolean {
    const owner = ownerOf(who);
    if (!earnedOf(owner).includes(key)) return false;
    const serial = kept<RewardsKept>(owner).taken?.[key];
    const thing = serial === undefined ? undefined : shard.thing(serial);
    return !thing?.exists || !thing.holder?.is(who);
  }
  function takeAgain(who: Being, key: string): string {
    const owner = ownerOf(who);
    const reward = rewardOf(key);
    if (!reward || !earnedOf(owner).includes(key)) return 'That is not yours to take.';
    const remember = (serial: number): void =>
      keep<RewardsKept>(owner, {
        taken: { ...(kept<RewardsKept>(owner).taken ?? {}), [key]: serial },
      });
    return bringBack(who, {
      name: reward.name,
      kind: reward.kind,
      serial: kept<RewardsKept>(owner).taken?.[key],
      remember,
      make: () => handOver(who, key)?.serial ?? 'There is nowhere to put it.',
      told: (item, made) =>
        shard.emit('reward-reclaimed', {
          serial: who.serial,
          name: who.name,
          reward: key,
          item,
          made,
        }),
    });
  }
  function bringBack(by: Being, what: BringBack): string {
    const name = what.name.replace(/^(A|An|The) /, '');
    const owner = ownerOf(by);
    const stored = what.serial === undefined ? undefined : shard.thing(what.serial);
    const is = what.is ?? (() => true);
    const saved =
      stored &&
      stored.exists &&
      stored.madeAs === what.kind &&
      is(stored) &&
      (stored.data['earnedOwner'] === undefined || stored.data['earnedOwner'] === owner)
        ? stored
        : undefined;
    // Not where it was kept (or never kept): looked for by its kind, wherever it is in the world.
    const all = saved ? [] : engine.madeAs([what.kind]).filter((one) => one.exists && is(one));
    const there =
      saved ??
      all.find((one) => one.data['earnedOwner'] === owner) ??
      (what.also ? all.find((one) => what.also!(one)) : undefined);
    if (there) {
      if (there.holder?.is(by) && there.container?.serial === by.pack?.serial)
        return `Your ${name} is in your pack already.`;
      const pack = by.pack;
      if (!pack) return 'There is nowhere to put it.';
      // Locked down or secure in a house: let go first, as "release" would, so that it is not left
      // fixed in the pack, nor counted against the house's storage while it is gone from it.
      engine.service<{ release(thing: Thing): boolean }>('houses')?.release(there);
      if (!there.putIn(pack)) return 'There is nowhere to put it.';
      if (there.data['earnedBy'] === undefined) there.set('earnedBy', by.name);
      there.set('earnedOwner', owner);
      what.remember(there.serial);
      what.told(there.serial, false);
      return `Your ${name} is back in your pack.`;
    }
    if (what.also && all.some((one) => one.data['earnedOwner'] === undefined))
      return `An older ${name} is still in the world. Ask staff to verify its owner before reclaiming it.`;
    const made = what.make();
    if (typeof made === 'string') return made;
    what.told(made, true);
    return `The ${name} you earned is gone from the world: here is another in its place.`;
  }
  function award(owner: string, had: readonly string[], who: Being | undefined): string[] {
    const now = earnedOf(owner);
    const fresh = now.filter((key) => !had.includes(key));
    keep<RewardsKept>(owner, { won: now });
    if (who) {
      for (const key of fresh) {
        const made = handOver(who, key);
        shard.emit('reward-earned', {
          serial: who.serial,
          name: who.name,
          reward: key,
          item: made?.serial ?? null,
        });
      }
      // The first title earned is worn when none is, where titles are worn through the rewards.
      if (fresh.length > 0 && spec.rewards?.titles && !kept<RewardsKept>(owner).wearing)
        wear(owner, fresh[0]!);
    }
    return fresh;
  }

  // ---- the rules of the field, steering, leaving -------------------------------------------------

  const owns = (serial: number): boolean => spec.owns?.(serial) === true;
  const rules = spec.rules ?? {};
  /** On the field, as its rules see it: on a run, or one the game holds there too. */
  const onField = (who: Being): boolean =>
    inRun(who) || watchingRun.has(who.serial) || rules.also?.(who) === true;
  const says = (words: string | false | undefined, otherwise: string): string | false =>
    words === false ? false : (words ?? otherwise);
  const cast = says(rules.cast, 'Your own magic is of no use on the field.');
  const skill = says(rules.skill, 'Your own skills are of no use on the field.');
  const use = says(rules.use, 'That is of no use on the field.');
  const equip = says(rules.equip, 'Your own arms are of no use on the field.');
  const trade = says(rules.trade, 'Not on the field.');
  const hide = says(rules.hide, 'There is no hiding on the field.');
  const help = says(rules.help, 'Not on the field.');
  const fly = rules.fly ?? false;
  if (cast) forbid('cast', (caster) => onField(caster) && cast);
  if (skill) forbid('skill', (by) => onField(by) && skill);
  if (use) forbid('use', (by, thing) => onField(by) && thing.holder !== undefined && use);
  if (equip) forbid('equip', (by) => onField(by) && equip);
  if (rules.handling !== false) {
    forbid('lift', (by) => onField(by) && { quiet: true });
    forbid('drop', (by) => onField(by) && { quiet: true });
    forbid('put', (by) => onField(by) && { quiet: true });
  }
  if (trade) forbid('trade', (by) => onField(by) && trade);
  if (hide) forbid('hide', (who) => onField(who) && hide);
  if (fly) forbid('fly', (who) => onField(who) && fly);
  if (help) forbid('help', (by, target) => (onField(by) || onField(target)) && help);
  /** Harm the game allows on its field: between foes, in a game of sides. */
  const allowed = (by: Being | undefined, target: Being): boolean =>
    by !== undefined && rules.harm?.(by, target) === true;
  if (rules.noHarm !== false)
    forbid(
      'harm',
      (by, target) =>
        !allowed(by, target) &&
        (onField(by) || onField(target) || owns(target.serial)) && {
          quiet: true,
        },
    );
  if (rules.harmless)
    adjust('harm', (target, from, damage) =>
      onField(target) && !allowed(from, target) ? 0 : damage,
    );
  if (spec.rewards?.titles) {
    const titles = spec.rewards.titles;
    nameAs((who) => {
      if (!titles() || !who.isPlayer) return undefined;
      const title = titleOf(who);
      return title ? { after: title } : undefined;
    });
  }

  function steer(self: Creature): number | undefined {
    if (owns(self.serial)) return 2000;
    // One of a run that is gone: it goes too.
    self.remove();
    return 1000;
  }

  onLogout(({ serial }) => {
    const on = holderOf(serial);
    // Out of the game mid-run: their place kept for a while (the instance puts them out past it), or
    // gone from it at once where the game keeps no place.
    if (on && rejoin === false) on.run.instance.remove(serial, 'left');
    else if (on && !on.run.ending) {
      on.holder.offline = true;
      tell(
        on.run,
        `${on.holder.name} has gone from the world, and may come back within ${rejoin} seconds.`,
      );
    }
    stopWatching(serial);
    leaveLine_(serial);
    // One asked to a run gone: not coming.
    for (const gathering of gatherings.values())
      if (gathering.asked.has(serial) && gathering.asked.get(serial) === undefined)
        gathering.asked.set(serial, null);
  });
  // Back in the game in time: on the run again, where they were, with its windows.
  onLogin((player) => {
    const on = holderOf(player.serial);
    if (!on?.holder.offline) return;
    delete on.holder.offline;
    after(0, () => {
      if (player.gone || on.holder.left || on.run.ending) return;
      player.tell(`You are back in the ${one}.`);
      for (const other of present(on.run))
        if (other !== on.holder) shard.being(other.serial)?.tell(`${on.holder.name} is back.`);
      if (spec.rejoined) spec.rejoined(on.run, on.holder, player);
      else reopen?.(on.run, on.holder);
    });
  });
  // The scripts read again: every run ends here, and everyone is sent home, before the new reading begins.
  untilScriptsRead(() => {
    for (const run of [...runs.values()]) end(run, spec.fields.interrupted, 'interrupted');
    for (const gathering of gatherings.values()) for (const close of gathering.closers) close();
  });
  // And any of the game's creatures left from a reading before (its run gone with it) goes.
  if (spec.kinds)
    for (const creature of engine.creaturesOfKind(spec.kinds))
      if (!owns(creature.serial)) creature.remove();

  // ---- the command and the API ------------------------------------------------------------------

  const said = (answer: ApiAnswer): ApiAnswer =>
    typeof answer === 'string' ? answer : { error: answer.error, status: answer.status ?? 409 };

  function command(
    name: string,
    options: {
      help: string;
      reopen(run: R, holder: H): void;
      /** Asks them to give it up: the game's look of giving up if not said. */
      leave?(run: R, holder: H): void;
      describe(): string;
      find: string;
    },
  ): void {
    reopen = options.reopen;
    tools.command(name, {
      help: options.help,
      usage:
        '[leave | watch <field> | line | line leave]  (staff: place | remove | end <field> | status)',
      run: (by, args) => {
        const [what, more] = args.map((a) => a.toLowerCase());
        const on = holderOf(by);
        if (what === 'leave') {
          if (watchingRun.has(by.serial)) return stopWatching(by.serial);
          if (!on) return by.tell(none);
          return (options.leave ?? giveUp)(on.run, on.holder);
        }
        if (what === 'line') return by.tell(more === 'leave' ? leaveLine(by) : joinLine(by));
        if (what === 'watch') {
          const field = Number(more);
          const run = [...runs.values()].find((r) => r.field.number === field);
          const why = run ? watch(by, run) : `There is no ${one} on field ${more ?? '?'}.`;
          if (why) by.tell(why);
          return;
        }
        if (by.isStaff && what !== undefined) {
          const answer =
            what === 'place'
              ? placeGate()
              : what === 'remove'
                ? removeGate()
                : what === 'end'
                  ? endField(Number(more))
                  : what === 'status'
                    ? options.describe()
                    : { error: 'Say place, remove, end <field> or status.' };
          return by.tell(typeof answer === 'string' ? answer : answer.error);
        }
        if (on) return options.reopen(on.run, on.holder);
        by.tell(gateThing() ? options.find : `${capital(gateName)} is not open on this shard.`);
      },
    });
  }

  const where = spec.gate ? `${spec.gate.at}${spec.gate.more ?? ''}` : '';
  // ---- the calendar: seasons, weeks and staff's bonus events -------------------------------------

  const calendar = {
    engine,
    shard,
    store,
    system: spec.system,
    title: spec.title,
    every,
    untilScriptsRead,
    said,
    inUse: () => gateThing() !== undefined,
    runs: () => runs.values(),
    file: spec.fields.file,
  };
  const seasons = seasonsOf(calendar, spec.seasons);
  const weeks = weeksOf(calendar, spec.weekly);
  const bonuses = bonusesOf<R>(calendar, spec.bonuses);

  const actions: Game<R, H, O>['actions'] = {
    place: {
      label: 'Place the gate',
      summary: `Places ${gateName} ${where}.`,
      run: () => said(placeGate()),
    },
    remove: {
      label: 'Take the gate away',
      summary: `Takes ${gateName} away. ${capital(many)} under way go on.`,
      confirm: `Nobody can begin another ${one} until it is placed again.`,
      run: () => said(removeGate()),
    },
    end: {
      label: `End a ${one}`,
      summary: `Ends the ${one} on a field, and sends its party home with what they did kept.`,
      confirm: `Its party is sent home; the ${one} has no place in the Hall.`,
      params: {
        field: { label: 'Field', type: 'number', min: 1, max: spec.fields.rooms.length },
      },
      run: ({ field }) => said(endField(Number(field))),
    },
    'off-field': {
      label: `End their ${one}`,
      summary: `Ends the ${one} of someone clicked in the game, sending everyone in it home.`,
      person: true,
      confirm: 'They and everyone with them are sent home.',
      run: ({ serial }) => {
        const field = onRun.get(Number(serial))?.field.number;
        return field === undefined
          ? { error: `There is no ${one} they are in.`, status: 404 }
          : said(endField(field));
      },
    },
    'reset-hall': {
      label: 'Empty the Halls',
      summary: `Forgets every ${one} in every Hall. Records, rewards and titles are kept.`,
      confirm: 'Every Hall is emptied.',
      access: 'admin',
      run: () => said(resetHalls()),
    },
  };
  const events: Game<R, H, O>['events'] = {
    'gate-placed': `Staff placed ${gateName} (\`map\`, \`x\`, \`y\`).`,
    'gate-removed': `Staff took ${gateName} away.`,
    'run-started': `A ${one} began (\`field\`; \`holders\`, each \`serial\` and \`name\`; and more of the game's own).`,
    'run-ended': `A ${one} ended (\`field\`, \`outcome\`; and more of the game's own).`,
    'reward-earned':
      'A reward was earned and handed over (`serial`, `name`, `reward`, the `item` by its serial).',
    watching: `Someone came to watch a ${one} (\`field\`, \`serial\`, \`name\`).`,
    'reward-reclaimed':
      'A reward earned was taken again at the gate: brought back from wherever it was, or made anew where it was gone (`serial`, `name`, `reward`, `item`, `made`).',
  };
  /** The runs under way and not ending. */
  const runsUnderWay = (): R[] => [...runs.values()].filter((run) => !run.ending);
  /** Every game, alike: what the panel's Games page shows of it. */
  function overview() {
    const at = engine.now();
    const season = spec.seasons ? seasons.now() : undefined;
    return {
      title: spec.title,
      run: [one, many],
      gate: gateAt(),
      gateName: spec.gate?.name ?? null,
      fields: spec.fields.rooms.length,
      free: freeFields().length,
      most: spec.most,
      runs: runsUnderWay().map((run) => ({
        field: run.field.number,
        seconds: Math.max(0, Math.round(at - run.began)),
        left: timeLeftOf(run),
        holders: present(run).map((h) => ({
          serial: h.serial,
          name: h.name,
          offline: h.offline === true,
        })),
        watchers: watchers(run).length,
        parts: partsOf(run),
      })),
      line: waiting.map((serial) => ({ serial, name: shard.being(serial)?.name ?? null })),
      held: [...heldFor].map(([index, serial]) => ({
        field: index + 1,
        serial,
        name: shard.being(serial)?.name ?? null,
      })),
      rejoin: rejoin === false ? null : rejoin,
      season: season
        ? {
            name: seasonName(season),
            endsAt: seasons.endsAt(),
            top: seasons
              .ranked(season)
              .filter((entry) => entry.points > 0)
              .slice(0, 3)
              .map((entry, i) => ({ place: i + 1, name: entry.name, points: entry.points })),
            points: spec.seasons!.points,
          }
        : null,
      week: spec.weekly ? weeks.now() : null,
      events: spec.bonuses ? bonuses.read() : null,
      halls: spec.halls ? spec.halls.keys().length : 0,
      work: workView(),
      about: aboutOf(),
    };
  }

  /** What each part says of the game as a whole, by its name: nothing for a game whose parts say nothing. */
  function aboutOf(): Record<string, Record<string, unknown>> | null {
    const said: Record<string, Record<string, unknown>> = {};
    for (const part of parts) {
      const one = part.about
        ? engine.attempt(`${spec.system} ${part.name} about`, () => part.about!())
        : undefined;
      if (one) said[part.name] = one;
    }
    return Object.keys(said).length > 0 ? said : null;
  }

  /** Seconds a run has left: its field's own end, or the time its stage has (the phases part). */
  function timeLeftOf(run: R): number | null {
    if (spec.timeLeft) {
      const own = spec.timeLeft(run);
      return own === null ? null : Math.max(0, Math.ceil(own));
    }
    const left = run.instance.timeLeft();
    if (typeof left === 'number') return Math.max(0, Math.ceil(left));
    for (const part of parts) {
      const view = part.name === 'phase' ? part.view?.(run) : undefined;
      const stage = view?.['secondsLeft'];
      if (typeof stage === 'number') return Math.max(0, Math.ceil(stage));
    }
    return null;
  }

  /** What each part taken up says of a run: its line and its view, by name. */
  function partsOf(
    run: R,
  ): Record<string, { line: string | null; view: Record<string, unknown> | null }> {
    const said: Record<string, { line: string | null; view: Record<string, unknown> | null }> = {};
    for (const part of parts) {
      // A part that says nothing of a run (the game's currency) is left out of the run's.
      if (!part.line && !part.view) continue;
      try {
        said[part.name] = { line: part.line?.(run) ?? null, view: part.view?.(run) ?? null };
      } catch {
        said[part.name] = { line: null, view: null };
      }
    }
    return said;
  }

  /** The server's time the game took: its own and its creatures' and things', in milliseconds. */
  function workView() {
    const work = tools.work();
    if (!work) return null;
    return {
      minuteMs: work.minute.selfMs,
      tenMinutesMs: work.tenMinutes.selfMs,
      calls: work.tenMinutes.calls,
      top: work.top.map((one) => ({ label: one.label, ms: one.selfMs, calls: one.calls })),
    };
  }
  const overviewRead: ApiRead = {
    summary:
      "The game as every game shows it, for the panel's Games page: its title, the gate, the fields and how many are free, each run under way (its field, how long since it began and how long it has left, who is on it and whether each is out of the game for now, how many watch, and what each of the library's parts the game uses says of it: its wave, phase, difficulty, teams' scores, the fallen, drops lying, picks waiting, as a line of words and its numbers), the line for a field and the fields held for it, the season's top three, the week, staff's bonus events, and the server's time it took (its own, and its creatures' and things'): milliseconds over the last minute and the last ten minutes, with the work that took most.",
    read: () => overview(),
  };

  /** The fields' ground checked, on the map the game is on now. */
  const checkFields = (): GroundReport[] => {
    const reports = checkGround(engine, shard, spec.map(), spec.fields.rooms, {
      edge: spec.fields.edge ?? 0,
      ...(spec.owns ? { owns: spec.owns } : {}),
    });
    // The parts' own faults: a layout whose open tiles cannot all be reached from its start.
    for (const report of reports)
      for (const part of parts) {
        const faults = engine.attempt(`${spec.system} ${part.name} ground`, () =>
          part.ground?.(report.field),
        );
        if (!faults || faults.length === 0) continue;
        report.cutOff = (report.cutOff ?? 0) + faults.length;
        report.fit = false;
        for (const fault of faults) if (report.faults.length < 8) report.faults.push(fault);
      }
    return reports;
  };

  everyGamesFields.set(spec.system, { map: () => spec.map(), rooms: spec.fields.rooms });
  const findGroundRead: ApiRead = {
    summary:
      "Open, level, clear ground for fields of the game's size, on the map it is on now, as the ground check would pass it: nearest the game's first field first, or a spot given, passing over every game's fields. Each spot's corner, size and how far it is; how many places were looked at; and whether the search's time (two seconds of the server's, a few milliseconds at a time so the game runs on meanwhile) ran out first.",
    params: {
      x: { label: 'Near x', type: 'number', min: 0, max: 0xffff, optional: true },
      y: { label: 'Near y', type: 'number', min: 0, max: 0xffff, optional: true },
      count: { label: 'How many', type: 'number', min: 1, max: 12, optional: true },
    },
    read: (values) => {
      const map = spec.map();
      const [x0, y0, width, height] = spec.fields.rooms[0]!;
      const avoid = [...everyGamesFields.values()]
        .filter((one) => one.map() === map)
        .flatMap((one) => one.rooms);
      return findGroundSoon(
        engine,
        shard,
        map,
        { width, height },
        {
          near: {
            x: typeof values.x === 'number' ? values.x : x0,
            y: typeof values.y === 'number' ? values.y : y0,
          },
          count: typeof values.count === 'number' ? values.count : spec.fields.rooms.length,
          edge: spec.fields.edge ?? 0,
          avoid,
          ...(spec.owns ? { owns: spec.owns } : {}),
        },
      );
    },
  };

  const standingRead = (summary: string, of: (serial: number) => unknown): ApiRead => ({
    summary,
    character: true,
    read: ({ serial }) => of(Number(serial)) ?? null,
  });

  return {
    spec,
    tools,
    part: (part) => {
      const same = parts.findIndex((one) => one.name === part.name);
      if (same >= 0) parts.splice(same, 1, part);
      else parts.push(part);
    },
    parts: () => parts,
    partsOf,
    timeLeftOf,
    ownerOf,
    ownerOfSerial,
    kept,
    keep,
    owners,
    ownerOfHolder,
    whoOf,
    gateThing,
    placeGate,
    removeGate,
    gateAt,
    near,
    barred,
    useGate,
    companions,
    instances,
    freeFields,
    gather,
    asked,
    joinLine,
    leaveLine,
    gatePress,
    placeInLine,
    lineView: (who) => {
      if (barred(who) !== undefined || freeFields(who).length > 0) return undefined;
      const place = placeInLine(who);
      return place !== undefined ? { place } : {};
    },
    line: () =>
      waiting.map((serial) => ({ serial, name: shard.nameOf(serial) ?? `character ${serial}` })),
    nextId: () => nextRun++,
    openField,
    runs,
    runsUnderWay,
    eachRun: (seconds, does) =>
      every(seconds, () => {
        for (const run of [...runs.values()])
          engine.attempt(`${spec.system} field ${run.field.number}`, () => does(run));
      }),
    start: (run) => void runs.set(run.id, run),
    beginRun: (index, party, how) => {
      const id = nextRun++;
      const opened = openField(index, id);
      if (typeof opened === 'string') return opened;
      const run = how.make(id, opened);
      for (const who of party) {
        const why = how.join(run, who);
        if (why) who.tell(why);
      }
      if (run.holders.length === 0) {
        opened.end('ended');
        return 'Nobody could go onto the field.';
      }
      runs.set(run.id, run);
      return run;
    },
    run: (id) => runs.get(id),
    join,
    holderOf,
    inRun,
    present,
    tell,
    hear,
    leave,
    end,
    endField,
    call,
    giveUp,
    steer,
    watch,
    stopWatching,
    watchingOf,
    watchers,
    follow,
    hallOf,
    hallEntry,
    secondsOf,
    enterHall,
    resetHalls,
    halls,
    totals,
    addTotals,
    earnedOf,
    rewardOf,
    titleOf,
    wearing,
    wear,
    lost,
    away,
    make,
    handOver,
    takeAgain,
    bringBack,
    award,
    command,
    said,
    actions,
    events,
    seasons,
    weeks,
    bonuses,
    overviewRead,
    checkGround: checkFields,
    groundRead: groundRead(checkFields),
    findGroundRead,
    standingRead,
  };
}
