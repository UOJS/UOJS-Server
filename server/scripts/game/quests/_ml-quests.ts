import type { Being, EraKey, Thing } from '@uojs/server/scripting';

/**
 * The quests of Mondain's Legacy, as their scripts describe them: what each
 * quest is called and says, what it asks (its objectives), what it gives
 * (its rewards), the chain it belongs to, and who gives it. The engine
 * (ml-quests.ts) keeps who holds which, shows the windows and does the rest.
 *
 * Not a script itself. A file of quests describes them at its top level with
 * `mlQuest`, `chain` and `mlQuester` (and `mlStarter` for an item that starts a
 * quest), and exports its givers and items as any script does:
 *
 *     mlQuest({
 *       key: 'vile poison',
 *       title: 1073071, description: 1073072, refuse: 1073073,
 *       uncomplete: 1073074, complete: 1073075,
 *       chain: 'blighted grove', next: 'rock and hard place',
 *       objectives: [obtain('ancient seed', 'ancient seed', 1, { image: 0x1aa2 })],
 *       rewards: [{ item: 'trinket bag', name: 1072341 }],
 *     });
 *     chain('blighted grove', ['vile poison', 'rock and hard place', ...]);
 *     mlQuester('jamal', { quests: ['vile poison'] });
 *
 * Quests, chains and givers are kept by name, so a player's quests are saved
 * by name too, and no list of quest types is needed. Everything here is from
 * Mondain's Legacy on (`since: 'ml'`) unless a quest says otherwise.
 */

/** What is said: a cliloc number, or words (which may hold the client's HTML). */
export type Message = number | string;

/**
 * Which items an objective means: an item kind by name ("ancient seed"), a
 * plain item's graphic, or several of either.
 */
export type ItemMatch = string | number | readonly (string | number)[];

/** Kill so many of some kinds of creature, anywhere or within a region. */
export interface SlayObjective {
  kind: 'slay';
  /** The creatures' kinds, as their scripts name them. */
  creatures: readonly string[];
  /** What the window calls them: "Gnaws". */
  name: string;
  amount: number;
  /** A region by name (a town's or dungeon's from the content, or one a script marked out) the kill must be in. */
  region?: string;
  seconds?: number;
  /** Which of those creatures count, where not every one: the men alone, of the Black Order's sects. */
  which?(victim: Being): boolean;
  /** Told after each kill that counts while more are still wanted, after the count: "Blood from the creature goes into Jaacar's barrel." */
  killMessage?: number;
}

/**
 * Have so many of something, marked as quest items with "Toggle Quest Item"
 * from one's own menu (or given as a quest's reward that is a quest item).
 */
export interface ObtainObjective {
  kind: 'obtain';
  items: ItemMatch;
  name: string;
  amount: number;
  /** Its picture in the window, by graphic, and that picture's hue. */
  image?: number;
  hue?: number;
  seconds?: number;
}

/**
 * Take so many of something to another giver: made in the pack as quest
 * items when the quest is accepted (or, for a quest a starting item gave,
 * that item itself), and delivered by talking to the giver of `to`.
 */
export interface DeliverObjective {
  kind: 'deliver';
  /** What is made, by kind name or graphic; and what counts as it. */
  item: string | number;
  name: string;
  amount: number;
  /** The giver it goes to, by its creature kind. */
  to: string;
  /** What the window calls them: "Elder Tolokal (Sanctuary)". */
  toName: string;
  seconds?: number;
}

/** Lead the giver, an escort, into a region. */
export interface EscortObjective {
  kind: 'escort';
  /** The region by name, on the map the escort is on. */
  region: string;
  /** What the window calls it, as the client's words, where not by the region's name. */
  label?: number;
  /** What its escort gains on arrival: ten fame and 200 Compassion, if not said. */
  fame?: number;
  compassion?: number;
  seconds?: number;
}

/**
 * Something the quest's own script decides: lines of words for the window,
 * and so much progress (one, if not said), which the script sets with
 * `MlQuests.progress`.
 */
export interface SimpleObjective {
  kind: 'simple';
  lines?: readonly string[];
  /** Words for the window in place of lines: a cliloc, or words of its own. */
  description?: Message;
  amount?: number;
  seconds?: number;
}

/** One question of a quiz: its question, its right answers (one is shown), and the wrong ones shown beside it. */
export interface Question {
  question: number;
  answers: readonly Message[];
  wrong: readonly Message[];
}

/**
 * A quiz: so many questions, each asked in a window of its own (the quest's
 * script opens it with `MlQuests.ask`). A wrong answer fails the quest.
 */
export interface QuestionsObjective {
  kind: 'questions';
  questions: readonly Question[];
  amount: number;
  description?: Message;
}

/**
 * Raise a skill to so much, as an apprentice of a skill trainer of New
 * Haven: done once the skill's base reaches it. In its area (a region by
 * name, from the content's regions) the skill comes faster while the quest
 * is held, with words on coming into the area and on leaving it
 * (game/features/new-haven/index.ts).
 */
export interface ApprenticeObjective {
  kind: 'apprentice';
  /** The skill, as the game names it: "Resisting Spells". */
  skill: string;
  /** What its base must reach. */
  cap: number;
  area?: string;
  enter?: Message;
  leave?: Message;
  /** Done is one step: never more than one. */
  amount?: undefined;
}

export type MlObjective =
  | ApprenticeObjective
  | SlayObjective
  | ObtainObjective
  | DeliverObjective
  | EscortObjective
  | SimpleObjective
  | QuestionsObjective;

/**
 * Something a quest gives: an item (so many of it: one pile if it piles,
 * that many if not), or something else the quest's script gives itself
 * (`give`), a skill or a school of magic. Each is named in the window.
 */
export interface MlReward {
  name: Message;
  item?: string | number;
  amount?: number;
  hue?: number;
  give?(who: Being): void;
}

export interface MlQuestDef {
  /** The name it is kept by: "vile poison". */
  key: string;
  title: Message;
  description: Message;
  /** What the giver says to one who refuses it, to one who talks to them before it is done, and once it is done. */
  refuse?: Message;
  uncomplete?: Message;
  /** Without it, a quest done goes straight to its rewards (or gives them, where none is an item). */
  complete?: Message;
  /** What the window says of a quest failed, where not "You have failed to meet the conditions of the quest." */
  failed?: Message;
  objectives: readonly MlObjective[];
  rewards: readonly MlReward[];
  /** False for a quest done when any one of its objectives is: "Only one of the following". */
  allObjectives?: boolean;
  /** Never offered again once done. */
  doneOnce?: boolean;
  /** Seconds before it may be taken again once done (0, at once). */
  restartDelay?: number;
  /** Seconds before it may be taken again once resigned (or failed, as a quiz is by a wrong answer): none, if not said. */
  resignDelay?: number;
  /** Remembered as done, though it may be taken again at once: for another quest or a giver to ask after. */
  forceRemember?: boolean;
  /** The chain it is part of (see `chain`), and the quest of the chain offered at once when this one's rewards are given. */
  chain?: string;
  next?: string;
  /** False for one whose window has no page of objectives. */
  showDescription?: boolean;
  /** True for one whose rewards may be refused. Every reward listed is given; none is chosen among. */
  canRefuseReward?: boolean;
  /** "You've completed a quest!  Don't forget to collect your reward." if not said. */
  completeMessage?: number;
  /** The sound played to one who accepts it: 0x5B4 if not said (the Town Cryer's quests play 0x2E8). */
  acceptSound?: number;
  /** Quests, by key, that must have been done before it is offered: each one remembered as done (`doneOnce` or `forceRemember`). */
  after?: readonly string[];
  /** Who may be offered it, beyond the engine's own rules: a race, a skill. */
  canOffer?(who: Being): boolean;
  /**
   * Whether it may be ended now, beyond its objectives being met: asked as its
   * giver is spoken to about it done, and again before anything is taken or
   * given for it. False, and the giver says its `uncomplete` words, the quest
   * is kept as it stands and may be brought back (a bounty whose captive has
   * strayed from the officer: "not yet"). Any time, if not said.
   */
  canComplete?(who: Being): boolean;
  /** Accepted, after the engine has done its part (made what is to be delivered, set an escort going). */
  onAccept?(who: Being): void;
  /** Done: its objectives met, before the rewards are collected. */
  onCompleted?(who: Being): void;
  /** Its rewards given, as the quest is put away. */
  onRewarded?(who: Being): void;
  /** Its rewards refused (one that `canRefuseReward`), as the quest is put away. */
  onRefusedReward?(who: Being): void;
  /** Resigned, or failed and put away, after the engine has done its part. */
  onResigned?(who: Being): void;
  /** Talked to its giver about it before it is done. */
  onInProgress?(who: Being): void;
  /** Something marked for one of its objectives to have ("Toggle Quest Item"): what is said of it (Flint's barrels are heavy). */
  onObtained?(who: Being, thing: Thing): void;
  /**
   * The quest it is one form of, for one offered as one of several (see
   * `variants`): its wait after it is done is kept under that one's key, and
   * a giver's tiers count it as that one.
   */
  recordAs?: string;
  /** The eras it is for: from Mondain's Legacy on, if not said. */
  since?: EraKey;
  until?: EraKey;
}

/** How a quest's giver behaves. */
export interface MlQuesterDef {
  /** The quests it offers, by key, one of them at random among those it may. */
  quests: readonly string[];
  /** The era it gives quests from, for a kind that is someone else before it (the animal trainer, a quest giver from Time of Legends): from Mondain's Legacy, if not said. */
  since?: EraKey;
  /** Within how many tiles it talks to someone who comes up to it, as if double-clicked; never, if not said. */
  autoTalkRange?: number;
  /** Within how many tiles it may call out to someone coming near (ten, if not said; below nought never), at most once a `speakDelay` (sixty seconds). */
  autoSpeakRange?: number;
  speakDelay?: number;
  /** An escort: its quest's escort objective is leading it. */
  escort?: boolean;
  /**
   * Quests, by key, it ends whoever gave them: one offered elsewhere (a Town
   * Cryer article's, from Endless Journey) is shown and rewarded by this
   * giver as if had from it. Only those it gave itself, if not said.
   */
  takesIn?: readonly string[];
  /**
   * Spoken to (double-clicked) by someone, before anything else: true if the
   * giver's own script has done what that means (a quest begun elsewhere
   * ended where it stands), and the engine does nothing more.
   */
  onTalk?(giver: Being, who: Being): boolean | void;
  /** What it says when it has nothing for someone: 1080107, if not said; or what it says to each, by why (a Sea Market officer's, who wants a galleon). */
  nothing?: Message | ((who: Being) => Message);
  /** Which of its quests this one of its kind offers, where they differ one to another (a town escort's destination): all of `quests`, if not said. */
  offers?(giver: Being): readonly string[];
  /** What it calls out to those coming near, one of these at random: 1074183 to 1074223, if not said. */
  callouts?: readonly number[];
  /**
   * A giver of tiered quests (Stygian Abyss's hunter, tinker and alchemist of
   * the Royal City): its quests in tiers, the first open to all, each later
   * one only once someone has done so many of the tier before it (counted
   * each time one is done). It offers one at random of the quests of every
   * tier open to them; each tier's quests wait its own time once done (their
   * `restartDelay`). `quests` is then every quest of its tiers.
   */
  tiers?: readonly MlTier[];
}

/** A tier of a giver's quests, and how many of the tier before it someone must have done for it to open. */
export interface MlTier {
  quests: readonly string[];
  unlock: number;
}

/** An item that starts a quest when its owner double-clicks it in their pack. */
export interface MlStarterDef {
  quests: readonly string[];
  /** Seconds it lasts before it crumbles away (counted ten at a time); for ever, if not said. */
  lifespan?: number;
}

/** Every quest, chain, giver and starting item described, by name. */
export const ML_QUESTS = new Map<string, MlQuestDef>();
export const ML_CHAINS = new Map<string, readonly string[]>();
export const ML_QUESTERS = new Map<string, MlQuesterDef>();
export const ML_STARTERS = new Map<string, MlStarterDef>();

const bare = (kind: string): string => kind.trim().toLowerCase().replaceAll(' ', '');

/** Describes a quest. */
export function mlQuest(def: MlQuestDef): MlQuestDef {
  ML_QUESTS.set(def.key, def);
  return def;
}

/** Describes a chain of quests by name: its quests in order. The first is the one a chain is begun by, and kept under once it is done. */
export function chain(key: string, quests: readonly string[]): readonly string[] {
  ML_CHAINS.set(key, [...quests]);
  return quests;
}

/** Names a kind of creature as a quest giver. */
export function mlQuester(kind: string, def: MlQuesterDef): MlQuesterDef {
  ML_QUESTERS.set(bare(kind), def);
  for (const range of [def.autoTalkRange ?? -1, def.autoSpeakRange ?? SPEAK_RANGE])
    if (range > furthest) furthest = range;
  return def;
}

/** How far off a quest giver calls out to someone coming near, where it does not say. */
export const SPEAK_RANGE = 10;
/** Nobody is heard from further off than this. */
const FURTHEST_SPOKEN = 18;
let furthest = 0;
/** The furthest any quest giver speaks or calls out from: no one further off need be looked for. */
export const speakReach = (): number => Math.min(FURTHEST_SPOKEN, furthest);

/**
 * Quests offered as one of several forms, by a name a giver lists in place of
 * them: one form at random among those that may be offered (a hunt of
 * fifteen lowland boura or of twenty ruddy ones). Each form is a quest of its
 * own whose `recordAs` is that name.
 */
export const ML_VARIANTS = new Map<string, readonly string[]>();
/** How likely each form is beside the others, where they are not as likely as each other: by the form's key. */
export const ML_VARIANT_ODDS = new Map<string, number>();

/**
 * Names a quest offered as one of several forms (each a quest with `recordAs`
 * this name). With `odds`, a number for each form in order, a form is as
 * likely as its number beside the others'; each as likely, if not said.
 */
export function variants(
  key: string,
  forms: readonly string[],
  odds?: readonly number[],
): readonly string[] {
  ML_VARIANTS.set(key, [...forms]);
  forms.forEach((form, i) => {
    const weight = odds?.[i];
    if (weight !== undefined && weight > 0) ML_VARIANT_ODDS.set(form, weight);
    else ML_VARIANT_ODDS.delete(form);
  });
  return forms;
}

/** Names a kind of item as one that starts a quest. */
export function mlStarter(kind: string, def: MlStarterDef): MlStarterDef {
  ML_STARTERS.set(bare(kind), def);
  return def;
}

/**
 * What else is told whenever a quest's rewards are given, each under a name
 * of its own: another system's way to give what comes of a quest (the
 * Spellweaving chains teach their school by it). A listener throwing harms
 * nothing else.
 */
export const ML_REWARDED = new Map<string, (who: Being, key: string) => void>();

/** Is told whenever someone is given a quest's rewards, by the quest's key. */
export function whenRewarded(name: string, listener: (who: Being, key: string) => void): void {
  ML_REWARDED.set(name, listener);
}

/** The kind a giver or an item is kept under. */
export const kindKey = bare;

// ---- objectives, in a word ----

export const slay = (
  name: string,
  amount: number,
  creatures: string | readonly string[],
  options: {
    region?: string;
    seconds?: number;
    which?: (victim: Being) => boolean;
    killMessage?: number;
  } = {},
): SlayObjective => ({
  kind: 'slay',
  creatures: typeof creatures === 'string' ? [creatures] : creatures,
  name,
  amount,
  ...options,
});

export const obtain = (
  items: ItemMatch,
  name: string,
  amount: number,
  options: { image?: number; hue?: number; seconds?: number } = {},
): ObtainObjective => ({ kind: 'obtain', items, name, amount, ...options });

export const deliver = (
  item: string | number,
  name: string,
  amount: number,
  to: string,
  toName: string,
  options: { seconds?: number } = {},
): DeliverObjective => ({ kind: 'deliver', item, name, amount, to, toName, ...options });

export const apprentice = (
  skill: string,
  cap: number,
  options: { area?: string; enter?: Message; leave?: Message } = {},
): ApprenticeObjective => ({ kind: 'apprentice', skill, cap, ...options });

export const escort = (
  region: string,
  options: { label?: number; fame?: number; compassion?: number; seconds?: number } = {},
): EscortObjective => ({ kind: 'escort', region, ...options });

/** A held quest as the engine tells the rest of the game of it. */
export interface HeldQuest {
  readonly key: string;
  readonly def: MlQuestDef;
  /** The kind of creature (or item) it was had from, if any. */
  readonly giver: string | undefined;
  readonly objectives: readonly {
    readonly kind: MlObjective['kind'];
    readonly progress: number;
    readonly max: number;
    /** Seconds left, for a timed one. */
    readonly seconds: number | undefined;
    readonly completed: boolean;
    readonly failed: boolean;
  }[];
  readonly completed: boolean;
  readonly failed: boolean;
}

/** What the engine offers to quest scripts and to the rest of the game, as "ml-quests". */
export interface MlQuests {
  /** The quests someone holds, oldest first. */
  held(who: Being): HeldQuest[];
  /** Whether someone holds a quest, by key. */
  holds(who: Being, key: string): boolean;
  /** Whether someone has done a quest and it is remembered (a restart record is kept for it). */
  done(who: Being, key: string): boolean;
  /** Forgets that someone did a quest (its restart record goes), as heritage does of the quests it asked for: true if it was remembered. */
  forget(who: Being, key: string): boolean;
  /** Offers someone a quest in its window, as a giver (or a starting item) would; with `giver`, as from that one. False if it may not be offered. */
  offer(who: Being, key: string, giver?: Being | Thing): boolean;
  /** Sets how far along one of someone's objectives is (by its place in the quest's list), as a quest's own script does for a `simple` one. */
  progress(who: Being, key: string, objective: number, progress: number): void;
  /**
   * Gives someone a quest's rewards where they stand, with no window, once
   * its objectives are met (as a quest whose end is a place reached or a
   * deed done, not a giver talked to): the chain's next quest is then
   * offered as from `giver`, if one is said. False if they hold no such
   * quest, or it is not done.
   */
  reward(who: Being, key: string, giver?: Being): boolean;
  /** Opens the next question of a quest's quiz. */
  ask(who: Being, key: string): void;
  /** Toggles an item's quest item status for someone's quests, as "Toggle Quest Item" does: true if a quest wanted it. */
  toggle(who: Being, thing: Thing): boolean;
  /** Marks a thing just given someone for the first quest they hold that asks for it, without a word, as a reward that is a quest item is: true if one did. What a collection gives for a quest. */
  claim(who: Being, thing: Thing): boolean;
  /** Is told whenever a quest's rewards are given, under a name of the teller's own (so that reading the scripts again replaces it): a school taught, a title earned. See `whenRewarded`. */
  onRewarded(name: string, listener: (who: Being, key: string) => void): void;
  /** Opens someone's quest log. */
  questButton(who: Being): void;
  /** How many times someone has done each of the givers' tiered quests, by key. */
  tiersDone(who: Being): Readonly<Record<string, number>>;
}
