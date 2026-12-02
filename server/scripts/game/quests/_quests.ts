import type { Being, EraKey, Thing } from '@uojs/server/scripting';
import {
  QUEST_COLOURS,
  QUEST_LOG_MESSAGE,
  QUEST_LOG_PROGRESS,
  questWords,
  raw,
  windowSlot,
  type Child,
  type QuestMessage,
  type QuestPlace,
} from '../_ui/index.ts';

/**
 * The quests of the quest engine, as a quest line's
 * script describes one: what it is called and offers, its conversations and
 * its objectives, each by a name of the line's own, and what happens as they
 * are read and done. The engine (quests.ts) keeps who is on which, shows the
 * windows, and calls these back.
 *
 * Not a script itself: quest lines import `quest` from here and describe
 * themselves with it; the engine finds them all in `QUESTS`.
 */

/** What is said: a cliloc number, or words (which may hold the client's HTML). */
export type Message = QuestMessage;

/** A picture of something wanted, beside a conversation or an objective: what it is called, and its graphic. */
export interface ItemInfo {
  name: Message;
  item: number;
}

/** A quest someone is on, as the engine hands it to a quest line. */
export interface Quest {
  readonly key: string;
  readonly def: QuestDef;
  /** Whose it is. */
  readonly who: Being;
  /** What the quest line keeps of its own, saved with the player. */
  readonly data: Readonly<Record<string, unknown>>;
  set(key: string, value: unknown): void;
  /** The objectives given so far, oldest first. */
  readonly objectives: readonly Objective[];
  /** The conversations kept in the log, oldest first. */
  readonly conversations: readonly { key: string; read: boolean }[];
  /** Whether this is still the quest they are on. */
  readonly current: boolean;
  /** The newest objective of a name, if it has been given (FindObjective). */
  find(objective: string): Objective | undefined;
  /** Whether an objective of a name has been given and is not yet done (IsObjectiveInProgress). */
  inProgress(objective: string): boolean;
  /** Has a conversation shown, and kept in the log unless it is not logged. */
  addConversation(conversation: string): void;
  /** Gives an objective, with data of its own; the "Quest Log Updated" button is shown. */
  addObjective(objective: string, data?: Record<string, unknown>): Objective;
  showLog(): void;
  showConversations(): void;
  showLogUpdated(): void;
  /** Asks them whether they would cancel the quest. */
  beginCancel(): void;
  /** Ends the quest unfinished, as cancelling does, without asking. */
  cancel(): void;
  /** Ends the quest done. */
  complete(): void;
}

/** An objective given, as the engine hands it to a quest line. */
export interface Objective {
  readonly key: string;
  readonly quest: Quest;
  /** How far along it is, and how far it goes (MaxProgress: one, if not said). */
  readonly progress: number;
  readonly max: number;
  readonly completed: boolean;
  /** Whether its window has been read. */
  readonly read: boolean;
  /** What the quest line keeps of this objective of its own, saved with it. */
  readonly data: Readonly<Record<string, unknown>>;
  set(key: string, value: unknown): void;
  /** Sets how far along it is, which may complete it (CurProgress). */
  setProgress(progress: number): void;
  /** Completes it at once (Complete). */
  complete(): void;
  /** Asks again whether it is done, for an objective whose `completed` has changed its mind (CheckCompletionStatus). */
  recheck(): void;
}

/**
 * An objective as the quest log draws it: plain data, read as the log is
 * shown (for a quest line's own words and progress there, and previews).
 */
export interface ObjectiveView {
  readonly key: string;
  readonly progress: number;
  readonly max: number;
  readonly completed: boolean;
  readonly read: boolean;
  readonly data: Readonly<Record<string, unknown>>;
  /** Its quest: its key, and what the quest line keeps of its own. */
  readonly quest: { readonly key: string; readonly data: Readonly<Record<string, unknown>> };
}

/**
 * What a quest line puts in a place of the quest log: words (the client's
 * by number, or its own) in the log's blue, or boxes of its own laid out in
 * the place's box (`questCount`, so many done of so many). Nothing leaves the
 * game's words there.
 */
export type LogPlace = QuestPlace<never> | undefined;

export interface ConversationDef {
  message: Message | ((q: Quest) => Message);
  info?: readonly ItemInfo[];
  /** False for one shown but not kept in the log. */
  logged?: boolean;
  /** Its window has been closed, read. */
  onRead?(q: Quest): void;
}

export interface ObjectiveDef {
  message: Message | ((o: Objective) => Message);
  max?: number | ((o: Objective) => number);
  info?: readonly ItemInfo[];
  /** Whether it is done, where that is more than its progress reaching its most. */
  completed?(o: Objective): boolean;
  /** What the log shows in place of its message (the box at 70, 130) and of "completed"/"in progress" (the box at 70, 260). */
  renderMessage?(o: ObjectiveView): LogPlace;
  renderProgress?(o: ObjectiveView): LogPlace;
  onComplete?(o: Objective): void;
  onRead?(o: Objective): void;
  /** Twice a second while `timer` says (while it is not done, if not said): how it is coming along. */
  check?(o: Objective): void;
  timer?(o: Objective): boolean;
  /** Its quest's player killed a creature (and its body, if it has one), while `killEvent` says (while it is not done, if not said). */
  onKill?(o: Objective, victim: Being, corpse: Thing | undefined): void;
  killEvent?(o: Objective, victim: Being, corpse: Thing | undefined): boolean;
  /** Whether a creature may set upon its quest's player though they are young. */
  ignoresYoung?(o: Objective, creature: Being): boolean;
}

export interface QuestDef {
  /** The name the quest is kept by: "the summoning". */
  key: string;
  name: Message;
  /** What the offer window says: a message, or one by whom it is offered to and the data it would begin with (the Solen Matriarch's, by whether they are a friend of her colony). */
  offer: Message | ((who: Being, data: Readonly<Record<string, unknown>>) => Message);
  /** The client's picture for the offer window. */
  picture: number | ((who: Being) => number);
  /** A quest that teaches the game: cancelling it asks in other words (1060836). */
  tutorial?: boolean;
  /** Seconds before it may be taken again once done: 0 at once (and nothing is kept), Infinity never (nor after cancelling it). */
  restartDelay: number;
  /** Who may be offered it, beyond not being on a quest nor waiting out its restart: a profession, say. */
  canOffer?(who: Being): boolean;
  conversations: Readonly<Record<string, ConversationDef>>;
  objectives: Readonly<Record<string, ObjectiveDef>>;
  onAccept?(q: Quest): void;
  /** Cancelled: after it has ended. */
  onCancel?(q: Quest): void;
  /** Declined at its offer, after they are told so: Elwood's flustered reply. */
  onDecline?(who: Being, data: Readonly<Record<string, unknown>>): void;
  /** Something had from the world (see `Gathering`) by one on this quest: true if the quest took it, and nothing else is to come of it. */
  onGather?(q: Quest, gathering: Gathering): boolean;
  onComplete?(q: Quest): void;
  /** Twice a second while they are in the game, before the objectives are checked (Slice). */
  check?(q: Quest): void;
  /** Whether one of the quest's items is still needed: it may then go only into the top of their pack, and stays with them when they die. Any item marked with this quest's key, if not said. */
  needs?(q: Quest, thing: Thing): boolean;
  /** The eras it is for, as a script's. */
  since?: EraKey;
  until?: EraKey;
}

/**
 * What someone has gone to get from the world, told to their quest before
 * the game gives anything for it: a
 * fish caught ("fish", in place of the fish), a spot dug with a pick or a
 * shovel ("dig"), something cut with a blade ("cut"), an empty vessel dipped
 * into the ground ("fill"), the sky looked at through a spyglass ("stars").
 * The spot is the one picked (where they stand, for "stars"); the tool is
 * what was used, where there is one.
 */
export interface Gathering {
  what: 'fish' | 'dig' | 'cut' | 'fill' | 'stars';
  at: { map: number; x: number; y: number; z?: number };
  tool?: Thing;
}

/** Every quest a line has described, by key. */
export const QUESTS = new Map<string, QuestDef>();

/**
 * The quest log's two places a quest line may draw in, an objective's
 * message and its progress: each line fills them under its quest's key (from
 * its objectives' `renderMessage` and `renderProgress`), and the log draws
 * only the line of the quest shown (`drawBy`), or the game's words where it
 * drew nothing.
 */
export const QUEST_LOG_MESSAGE_SLOT = windowSlot<ObjectiveView>('quest log message');
export const QUEST_LOG_PROGRESS_SLOT = windowSlot<ObjectiveView>('quest log progress');

/** What a line puts in a place, as boxes: its words placed from the box's corner, as the game's go. */
function placed(said: LogPlace, at: { width: number; height: number }): Child<never> {
  return typeof said === 'number' || typeof said === 'string'
    ? raw([questWords(0, 0, at.width, at.height, said, QUEST_COLOURS.blue)])
    : said;
}

/** Describes a quest for the engine. */
export function quest(def: QuestDef): QuestDef {
  QUESTS.set(def.key, def);
  const hook =
    (which: 'renderMessage' | 'renderProgress', at: { width: number; height: number }) =>
    (o: ObjectiveView) =>
      placed(def.objectives[o.key]?.[which]?.(o), at);
  QUEST_LOG_MESSAGE_SLOT.fill(def.key, { draw: hook('renderMessage', QUEST_LOG_MESSAGE) });
  QUEST_LOG_PROGRESS_SLOT.fill(def.key, { draw: hook('renderProgress', QUEST_LOG_PROGRESS) });
  return def;
}

/** What the engine offers to quest lines and to the rest of the game, as "quests". */
export interface Quests {
  /** The quest someone is on, if any. */
  of(who: Being): Quest | undefined;
  /** Whether a quest may be offered them (CanOfferQuest), and whether it is because they are waiting out its restart that it may not. */
  canOffer(who: Being, key: string): { ok: boolean; restarting: boolean };
  /** Shows them the offer of a quest, with the data it is to begin with. False if it may not be offered. */
  offer(who: Being, key: string, data?: Record<string, unknown>): boolean;
  /** Names a kind of creature as a quester, who speaks to whoever is near or chooses "Talk" from its menu. */
  quester(kind: string, script: Quester): void;
  /** Whether a creature may set upon a young player for their quest's sake (IgnoreYoungProtection). */
  ignoresYoung(who: Being, creature: Being): boolean;
  /** Whether an item stays with someone who dies, for their quest's sake. */
  keepsOnDeath(who: Being, thing: Thing): boolean;
  /** Marks an item as one of a quest's. */
  mark(thing: Thing, key: string): Thing;
  /** Has a quester turn to someone and gesture. */
  focus(quester: Being, to: Being): void;
  /**
   * Shows someone one of a quest's conversations as one not kept in the log,
   * whether or not they are on that quest, with data for its message (a
   * quester's word to one it will not offer the quest to). Its reading does
   * nothing.
   */
  showConversation(
    who: Being,
    key: string,
    conversation: string,
    data?: Record<string, unknown>,
  ): void;
  /** Tells someone's quest of something they have had from the world (`Gathering`): true if the quest took it, and the caller is to give nothing for it. */
  gather(who: Being, gathering: Gathering): boolean;
  /** Whether someone is being asked whether they would cancel their quest (has that window open). */
  askingToCancel(who: Being): boolean;
}

export interface Quester {
  /** The menu's word for talking: 6146, "Talk", if not said. 0 for none. */
  talkNumber?: number;
  /** Whether it will speak to someone at all. */
  canTalk?(npc: Being, who: Being): boolean;
  /** From how near it speaks to someone who comes up to it (GetAutoTalkRange); not at all, if not said. */
  autoTalkRange?(npc: Being, who: Being): number;
  talk(npc: Being, who: Being, fromMenu: boolean): void;
  /** Entries of its own on its menu after Talk: Horus's "Speak Password". One shown but not to be chosen has a range below 0. */
  menu?(npc: Being, who: Being): { cliloc: number; range: number; run: () => void }[];
}

/** A bright hue at random, for the bags quest items come in. */
export const randomBrightHue = (): number => {
  const hues =
    Math.random() < 0.1
      ? [0x62, 0x71]
      : [0x03, 0x0d, 0x13, 0x1c, 0x21, 0x30, 0x37, 0x3a, 0x44, 0x59];
  return hues[Math.floor(Math.random() * hues.length)] ?? 0x03;
};
