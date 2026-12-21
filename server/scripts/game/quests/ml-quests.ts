import {
  client,
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { sayCliloc } from '../people/_people.ts';
import type { Quests } from './_quests.ts';
import {
  QUEST_COLOURS,
  Sheet,
  mlQuestConversation,
  mlQuestSheet,
  previews,
  questWords,
  quitChosen,
  quitConfirm,
  windowKind,
  type QuitChoice,
} from '../_ui/index.ts';
import { isNamed } from '../items/_item-match.ts';
import {
  ML_CHAINS,
  ML_QUESTERS,
  ML_QUESTS,
  ML_REWARDED,
  ML_STARTERS,
  ML_VARIANTS,
  ML_VARIANT_ODDS,
  SPEAK_RANGE,
  speakReach,
  kindKey,
  type HeldQuest,
  type ItemMatch,
  type Message,
  type MlObjective,
  type MlQuestDef,
  type MlQuests,
  type MlQuesterDef,
  type MlTier,
  type QuestionsObjective,
} from './_ml-quests.ts';

/**
 * The quests of Mondain's Legacy, on which the game's quests from it on are
 * written (_ml-quests.ts describes them). These sit beside the quest engine
 * of the eras before (quests.ts), whose quests go on as they were.
 *
 * - A player holds up to ten quests at once ("You are too busy with other
 *   tasks at this time."), each had from a giver (a creature named one with
 *   `mlQuester`) or an item (`mlStarter`). Double-clicking a giver talks to it:
 *   first it takes what is delivered to it; then, if a quest from one of its
 *   kind is held, it speaks of that one (done, it gives its rewards or asks for
 *   them; not yet, it says so); then, unless ten are held, it takes up a chain
 *   the player has begun with it, or offers one of its quests at random among
 *   those it may. With nothing to offer it says "I'm sorry, I have nothing for
 *   you at this time." A giver may talk to whoever comes within a range of it,
 *   and calls out to those coming within ten tiles, half the time, at most
 *   once a minute. Its tooltip says "Quest Giver".
 * - A quest is offered when the player may have it: its own conditions, not
 *   held already, not a chain's first quest while the chain is begun, no
 *   other quest of its chain held, not waiting out its restart ("I can not
 *   offer you the quest again." for one done once; "for about so many more
 *   days" for one with a delay), and no objective of the same kind of thing
 *   as one held, unless the two are of different chains.
 * - The quest window (one at a time, at 75,25, closed only by its buttons) has
 *   pages: the quest log (a row each, newest first, red for a failed one),
 *   the description, the objectives, the rewards, and the giver's words on
 *   refusing, on a quest not yet done, on one done, and on one failed. Its
 *   buttons are numbered as the client has them for macros: Close 0, Close
 *   Quest 1, Refuse 2, Resign 3, Accept 4, Accept Reward 5, Previous 6, Next
 *   7, Complete 8, staff's Complete Quest 9, Refuse Reward 10, the log's rows
 *   from 11. Resigning asks in a window of its own whether to quit the quest
 *   or its whole chain. The client's quest button opens the log; a quest of
 *   the engine before held beside these is a row of it too, which opens that
 *   quest's own log.
 * - Objectives: kill so many of some creatures (anywhere, or in a region),
 *   credited to everyone with a right to the creature's loot; have so many of
 *   something marked as quest items with "Toggle Quest Item" from one's own
 *   menu (only at the top of one's pack); deliver what the quest makes in the
 *   pack to another giver ("You do not have room in your backpack for this."
 *   and the quest is not taken if it will not fit); lead the giver, an escort,
 *   to a region (escorts.ts), failed after two minutes out of its sight, or
 *   if its escort dies or abandons it; something the quest's own script
 *   decides; a quiz of questions; or a skill raised, as an apprentice of New
 *   Haven's (done by game/features/new-haven/index.ts). One may be timed, counting down each
 *   second its owner is in the game: run out unfinished, it fails ("You failed
 *   to complete an objective in time!").
 * - Quest items show in hue 0x04EA with "Quest Item" in their tooltip; they go
 *   only into the top of their owner's pack, to nobody else, not to a vendor,
 *   are not used, and a pile of them is not split; they stay with their owner
 *   when they die; one put on is a quest item no more. They go when the quest
 *   is done (the counted ones, the rest unmarked), and on resigning the
 *   delivered ones go and the rest are unmarked.
 * - An item that starts a quest offers it when double-clicked in the pack;
 *   one with a lifespan crumbles when it is up.
 * - A giver of tiered quests (`tiers`, Stygian Abyss's Royal City) offers
 *   one at random of the quests of every tier open to the player: the first
 *   tier always, each later one once they have done so many of the tier
 *   before it (counted, and saved, each time one is done). A quest of several
 *   forms (`variants`: fifteen lowland boura or twenty ruddy ones) is offered
 *   as one choice, then one of its forms (each as likely, or as the quest
 *   says); its wait and count are kept under
 *   its name. A quest may say something as one of its things is marked
 *   (`onObtained`).
 * - Done, a quest's rewards are given (every one of them: an item, so many
 *   of it, in the pack or at the feet; or what the quest's script gives), and
 *   its chain's next quest is offered at once. What it asked for is taken once,
 *   before the rewards are shown: the window of rewards shut without choosing,
 *   its giver shows it again and asks for nothing more (an escort's, whose giver
 *   is gone by then, from its row of the quest log). A quest may say that it
 *   cannot be ended yet though its objectives are met (`canComplete`): its
 *   giver then says its words for a quest not done, and nothing is taken or
 *   given. A quest done once, or with a
 *   restart delay, or to be remembered, is remembered: a chain's under its
 *   first quest. Resigning remembers nothing, but of a quest that says how
 *   long it waits after one resigns it (`resignDelay`: a quiz failed).
 *
 * Saved with the player: the quests held, how far along each objective is
 * and how long it has left, the chains begun and where each is, and the
 * quests remembered with when they may be taken again (for ever, for one
 * without a delay). Staff see and change all of it from the panel and with
 * "[mlquest".
 *
 * Offered as "ml-quests" (MlQuests, and what the staff's panel asks); also
 * told by escorts.ts of a quest's escort.
 */

const ACCEPT_SOUND = 0x5b4;
const RESIGN_SOUND = 0x5b3;
const COMPLETE_SOUND = 0x5b5;
const UPDATE_SOUND = 0x5b6;
const QUEST_HUE = 0x04ea;
const MOST_QUESTS = 10;
const LABEL = 0x481;
const RED = 0x3c00;
const TITLE_COLOR = 0x2710;
/** Light green, as the client's 15 bits have it. */
const LABEL_COLOR = 0x15f90 & 0x7fff;

/** The windows, by kind. */
const QUEST_WINDOW = windowKind(0x6d51, import.meta.url, "Mondain's Legacy's quest window");
const RESIGN_WINDOW = windowKind(0x6d52, import.meta.url, 'resigning a quest');
const QUESTION_WINDOW = windowKind(0x6d53, import.meta.url, "a quiz's question");

/** The quest window's buttons, by the numbers the client has for them. */
const Button = {
  close: 0,
  closeQuest: 1,
  refuseQuest: 2,
  resignQuest: 3,
  acceptQuest: 4,
  acceptReward: 5,
  previous: 6,
  next: 7,
  complete: 8,
  completeQuest: 9,
  refuseReward: 10,
  firstRow: 11,
  /** A row of the log for a quest of the engine of the eras before. */
  olderQuest: 99,
} as const;

const SECTIONS = [
  'main',
  'description',
  'objectives',
  'rewards',
  'refuse',
  'complete',
  'inProgress',
  'failed',
] as const;
type Section = (typeof SECTIONS)[number];

/** How far along an objective is (-1 failed), and how long a timed one has left. */
interface ObjState {
  progress: number;
  seconds?: number;
  /** For a quiz: the question being asked, and those answered. */
  asking?: number;
  answered?: number[];
}
/** A quest held: by key, who it was had from, and its objectives. */
interface HeldState {
  key: string;
  /** The kind of creature (or of item, with `item`) it was had from, and which one. */
  giver?: string;
  giverSerial?: number;
  item?: boolean;
  /** "Return to": the giver's name and region, as they were when it was taken. */
  returnTo?: string;
  /** Its things have been taken by its giver, and only its rewards are left to collect: they are not asked for again. */
  taken?: true;
  objectives: ObjState[];
}
/** Where a chain begun stands: the quest to take next (or held), and from whom. */
interface ChainState {
  quest: string;
  giver?: string;
}
/** A quest remembered: when it may be taken again; `once` for one never again; `forever` for a record without a delay, kept until staff forget it. */
interface DoneState {
  until: number;
  once?: true;
  forever?: true;
}

/** Who a quest is had from: a creature or an item, by its kind and serial. */
interface GiverRef {
  kind: string;
  serial?: number;
  item: boolean;
}

/** What the quest window shows. */
interface View {
  section: Section;
  key?: string;
  offer: boolean;
  /** The rewards of a quest done, to be accepted. */
  completed: boolean;
  /** Who it is offered by, or who it was finished with (a delivery's giver). */
  giver?: GiverRef;
}

interface Escorts {
  leadProblem(escort: Creature, by: Being): number | string | undefined;
  lead(escort: Creature, by: Being, region: string, owner: string): boolean;
  dismiss(escort: Creature, seconds: number): void;
  escortOf(by: Being): Creature | undefined;
}

/** "17", "4:05", "1:00:00". */
function formatSeconds(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  const two = (n: number): string => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${two(minutes)}:${two(rest)}`;
  if (minutes > 0) return `${minutes}:${two(rest)}`;
  return String(rest);
}

const maxOf = (o: MlObjective): number =>
  o.kind === 'escort' ? 1 : Math.max(1, Math.round(o.amount ?? 1));
const secondsOf = (o: MlObjective): number =>
  'seconds' in o && typeof o.seconds === 'number' && o.seconds > 0 ? Math.round(o.seconds) : 0;
const isDone = (o: MlObjective, s: ObjState | undefined): boolean => (s?.progress ?? 0) >= maxOf(o);
const isFailed = (s: ObjState | undefined): boolean => s?.progress === -1;

/** Done, by its objectives: all of them, or any one for a quest of "only one of the following". */
function questDone(def: MlQuestDef, states: readonly ObjState[]): boolean {
  const all = def.allObjectives !== false;
  for (let i = 0; i < def.objectives.length; i++) {
    if (isDone(def.objectives[i]!, states[i])) {
      if (!all) return true;
    } else if (all) return false;
  }
  return all;
}
function questFailed(def: MlQuestDef, states: readonly ObjState[]): boolean {
  const all = def.allObjectives !== false;
  for (let i = 0; i < def.objectives.length; i++) {
    if (isFailed(states[i])) {
      if (all) return true;
    } else if (!all) return false;
  }
  return !all && def.objectives.length > 0;
}

/** The kind of thing an objective is about, for the rule that two quests held may not ask for the same. */
const objectiveType = (o: MlObjective): string | undefined =>
  o.kind === 'slay'
    ? o.creatures[0] && `creature:${kindKey(o.creatures[0])}`
    : o.kind === 'obtain'
      ? `item:${String(typeof o.items === 'object' ? o.items[0] : o.items)}`
      : o.kind === 'deliver'
        ? `item:${String(o.item)}`
        : undefined;

const anyItemRewards = (def: MlQuestDef): boolean =>
  def.rewards.some((reward) => reward.item !== undefined);

// ---- the windows, each drawn from plain data ----

/** What the quest window's buttons stand for: its buttons by name, and a row of the log by its place among the quests held. */
type MlButton = Exclude<keyof typeof Button, 'firstRow'>;
type MlPress = MlButton | { row: number };

/** One objective as the quest window lists it: what it asks, and how far along it is. */
type ObjectiveLine =
  | { kind: 'slay'; what: string; region?: string; total: number; seconds?: number }
  | { kind: 'obtain'; what: string; image?: number; hue?: number; total: number; seconds?: number }
  | { kind: 'deliver'; what: string; to: string; seconds?: number }
  | { kind: 'apprentice'; skill: number; cap: number }
  | { kind: 'escort'; label?: number; region: string; seconds?: number }
  | { kind: 'lines'; lines: readonly string[]; seconds?: number }
  | { kind: 'description'; description: Message }
  | { kind: 'none' };

/** A quest as its window shows it. */
interface QuestShown {
  title: Message;
  chain: boolean;
  failed: boolean;
  description: Message;
  showDescription: boolean;
  /** All of its objectives to be done, or only one. */
  all: boolean;
  objectives: readonly ObjectiveLine[];
  /** "Return to": the giver's name and region, where it is held. */
  returnTo?: string;
  rewards: readonly Message[];
  canRefuseReward: boolean;
  refuse?: Message;
  uncomplete?: Message;
  complete?: Message;
  failedText?: Message;
}

/** Everything the quest window shows, as plain values. */
interface MlWindowView {
  section: Section;
  offer: boolean;
  /** The rewards of a quest done, to be accepted. */
  completed: boolean;
  /** The seal at the top right: a picture, or the staff's button to finish the quest held. */
  emblem: number | 'staff';
  /** The log: the quests held, newest first, each with its place among them. */
  rows: readonly { title: Message; failed: boolean; index: number }[];
  /** A quest of the engine of the eras before, held beside these: its name. */
  older?: Message;
  quest?: QuestShown;
}

const { white: WHITE, darkGreen: DARK_GREEN, lightGreen: LIGHT_GREEN } = QUEST_COLOURS;

/** The quest window (MondainQuestGump), at 75, 25, closed only by its buttons. */
function mlWindow(view: MlWindowView): Sheet<MlPress> {
  const sheet = mlQuestSheet<MlPress>({
    kind: QUEST_WINDOW,
    closable: false,
    height: 500,
    emblem:
      view.emblem === 'staff' ? { value: 'completeQuest', id: Button.completeQuest } : view.emblem,
  });
  const btn = (x: number, y: number, up: number, down: number, name: MlButton) =>
    sheet.button(x, y, name, [up, down], { id: Button[name] });
  const header = (): Sheet<MlPress> =>
    sheet.cliloc(130, 45, 270, 16, view.offer ? 1049010 : 1046026, WHITE); // Quest Offer / Quest Log
  if (view.section === 'main') {
    sheet.cliloc(130, 45, 270, 16, 1046026, WHITE); // Quest Log
    let offset = 140;
    for (const row of view.rows) {
      sheet
        .add(questWords(98, offset, 270, 21, row.title, row.failed ? RED : WHITE))
        .button(368, offset, { row: row.index }, [0x26b0, 0x26b1], {
          id: Button.firstRow + row.index,
        });
      offset += 21;
    }
    if (view.older !== undefined)
      sheet
        .add(questWords(98, offset, 270, 21, view.older, WHITE))
        .button(368, offset, 'olderQuest', [0x26b0, 0x26b1], { id: Button.olderQuest });
    btn(313, 455, 0x2eec, 0x2eee, 'close');
    return sheet;
  }
  const q = view.quest;
  if (!q) return sheet;
  const title = questWords(160, 70, 200, 40, q.title, DARK_GREEN);
  const offerButtons = (): void => {
    if (view.offer) {
      btn(95, 455, 0x2ee0, 0x2ee2, 'acceptQuest');
      btn(313, 455, 0x2ef2, 0x2ef4, 'refuseQuest');
    } else {
      btn(95, 455, 0x2ef5, 0x2ef7, 'resignQuest');
      btn(313, 455, 0x2eec, 0x2eee, 'closeQuest');
    }
  };
  const conversation = (text: Message | undefined, height = 180): Sheet<MlPress> =>
    mlQuestConversation(sheet, { title: q.title, text: text ?? '', height });
  switch (view.section) {
    case 'description':
      header();
      if (q.failed) sheet.cliloc(160, 80, 200, 32, 500039, RED); // Failed!
      sheet
        .add(title)
        .cliloc(98, 140, 312, 16, q.chain ? 1075024 : 1072202, TITLE_COLOR) // Description (quest chain) / Description
        .add(questWords(98, 156, 312, 180, q.description, LIGHT_GREEN, true));
      offerButtons();
      if (q.showDescription) btn(275, 430, 0x2ee9, 0x2eeb, 'next');
      return sheet;
    case 'objectives': {
      offerButtons();
      header();
      sheet
        .add(title)
        .cliloc(98, 140, 312, 16, 1049073, TITLE_COLOR) // Objective:
        .cliloc(98, 156, 312, 16, q.all ? 1072208 : 1072209, TITLE_COLOR); // All of the following / Only one of the following
      const TOP = 172;
      /** The lines there is room for between the heading and the buttons. */
      const ROOM = 16;
      let offset = TOP;
      const line = (cliloc: number, words: string, width = 120): void => {
        sheet.cliloc(103, offset, width, 16, cliloc, LABEL_COLOR).text(223, offset, words, LABEL);
        offset += 16;
      };
      const more = (seconds: number | undefined): number => (seconds !== undefined ? 1 : 0);
      const back = q.returnTo !== undefined ? 1 : 0;
      /** The lines an objective takes, as it is drawn below. */
      const linesOf = (o: ObjectiveLine): number =>
        o.kind === 'slay'
          ? 1 + (view.offer ? 0 : (o.region !== undefined ? 1 : 0) + 1 + back) + more(o.seconds)
          : o.kind === 'obtain'
            ? view.offer
              ? 1 + (o.seconds !== undefined || o.image !== undefined ? 1 : 0)
              : 2 + back + more(o.seconds)
            : o.kind === 'deliver'
              ? 2 + more(o.seconds)
              : o.kind === 'escort'
                ? 1 + more(o.seconds)
                : o.kind === 'apprentice'
                  ? 1
                  : o.kind === 'lines'
                    ? o.lines.length + more(o.seconds)
                    : 0;
      // A quest of more objectives than the window has room for lists them over several pages, turned with the same buttons.
      const paged = q.objectives.reduce((sum, o) => sum + linesOf(o), 0) > ROOM;
      let page = 1;
      if (paged) {
        sheet.page(1);
        btn(130, 430, 0x2eef, 0x2ef1, 'previous');
      }
      const timeLeft = (seconds: number | undefined): void => {
        if (seconds !== undefined) line(1062379, formatSeconds(seconds)); // Est. time remaining:
      };
      const progress = (total: number): void => {
        line(3000087, String(total)); // Total
        if (q.returnTo !== undefined) line(1074782, q.returnTo); // Return to
      };
      for (const o of q.objectives) {
        if (paged && offset > TOP && offset + linesOf(o) * 16 > TOP + ROOM * 16) {
          sheet.turn(275, 430, page + 1, [0x2ee9, 0x2eeb]);
          sheet.page(++page);
          sheet.turn(130, 430, page - 1, [0x2eef, 0x2ef1]);
          offset = TOP;
        }
        if (o.kind === 'slay') {
          sheet.cliloc(98, offset, 30, 16, 1072204, LABEL_COLOR).text(133, offset, o.what, LABEL); // Slay
          offset += 16;
          if (!view.offer) {
            if (o.region !== undefined) {
              sheet
                .cliloc(103, offset, 312, 20, 1018327, LABEL_COLOR) // Location
                .add(questWords(223, offset, 312, 20, o.region, WHITE));
              offset += 16;
            }
            progress(o.total);
          }
          timeLeft(o.seconds);
        } else if (o.kind === 'obtain') {
          sheet.cliloc(98, offset, 40, 16, 1072205, LABEL_COLOR).text(143, offset, o.what, LABEL); // Obtain
          if (o.image !== undefined) sheet.item(350, offset, o.image, { hue: o.hue ?? 0 });
          offset += 16;
          if (view.offer) {
            if (o.seconds !== undefined) timeLeft(o.seconds);
            else if (o.image !== undefined) offset += 16;
            continue;
          }
          progress(o.total);
          timeLeft(o.seconds);
        } else if (o.kind === 'deliver') {
          sheet.cliloc(98, offset, 40, 16, 1072207, LABEL_COLOR).text(143, offset, o.what, LABEL); // Deliver
          offset += 16;
          line(1072379, o.to); // Deliver to
          timeLeft(o.seconds);
        } else if (o.kind === 'apprentice') {
          sheet.cliloc(98, offset, 200, 16, 1077485, {
            color: LABEL_COLOR,
            args: `#${1044060 + Math.max(0, o.skill)}\t${o.cap}`,
          }); // Increase ~1_SKILL~ to ~2_VALUE~
          offset += 16;
        } else if (o.kind === 'escort') {
          sheet.cliloc(98, offset, 312, 16, 1072206, LABEL_COLOR); // Escort to
          if (o.label !== undefined) sheet.cliloc(173, offset, 200, 16, o.label, WHITE);
          else sheet.add(questWords(173, offset, 200, 16, o.region, WHITE));
          offset += 16;
          timeLeft(o.seconds);
        } else if (o.kind === 'lines') {
          for (const words of o.lines) {
            offset += 16;
            sheet.text(98, offset, words, LABEL);
          }
          if (o.seconds !== undefined) {
            offset += 16;
            sheet
              .cliloc(103, offset, 120, 16, 1062379, LABEL_COLOR) // Est. time remaining:
              .text(223, offset, formatSeconds(o.seconds), LABEL);
          }
        } else if (o.kind === 'description') {
          if (typeof o.description === 'number')
            sheet.cliloc(98, offset, 310, 300, o.description, LABEL_COLOR);
          else sheet.add(questWords(98, offset, 310, 300, o.description, LIGHT_GREEN));
        }
      }
      if (!paged) btn(130, 430, 0x2eef, 0x2ef1, 'previous');
      btn(275, 430, 0x2ee9, 0x2eeb, 'next');
      return sheet;
    }
    case 'rewards': {
      header();
      sheet.add(title).cliloc(98, 140, 312, 16, 1072201, TITLE_COLOR); // Reward
      let offset = 163;
      for (const reward of q.rewards) {
        sheet
          .picture(105, offset, 0x4b9)
          .add(
            questWords(133, offset, 280, q.rewards.length === 1 ? 100 : 16, reward, LIGHT_GREEN),
          );
        offset += 16;
      }
      if (view.completed) {
        btn(95, 455, 0x2ee0, 0x2ee2, 'acceptReward');
        if (q.canRefuseReward) btn(313, 430, 0x2ef2, 0x2ef4, 'refuseReward');
        else btn(313, 455, 0x2ee6, 0x2ee8, 'close');
      } else {
        offerButtons();
        btn(130, 430, 0x2eef, 0x2ef1, 'previous');
      }
      return sheet;
    }
    case 'refuse':
      conversation(q.refuse);
      btn(313, 455, 0x2ee6, 0x2ee8, 'close');
      return sheet;
    case 'inProgress':
      conversation(q.uncomplete);
      btn(313, 455, 0x2ee6, 0x2ee8, 'close');
      return sheet;
    case 'complete':
      conversation(q.complete);
      btn(313, 455, 0x2ee6, 0x2ee8, 'close');
      btn(95, 455, 0x2ee9, 0x2eeb, 'complete');
      return sheet;
    case 'failed':
      conversation(q.failedText ?? 'You have failed to meet the conditions of the quest.', 240);
      btn(313, 455, 0x2ee6, 0x2ee8, 'close');
      return sheet;
  }
  return sheet;
}

/** The answers to resigning a quest (MondainResignGump): a chain's quest may be quit with its whole chain. */
const resignChoices = (chain: boolean): QuitChoice[] => [
  ...(chain ? [{ name: 'chain', cliloc: 1075023, y: 145 }] : []), // Yes, I want to quit this entire chain!
  { name: 'quest', cliloc: 1049005, y: 180, on: true }, // Yes, I really want to quit this quest!
  { name: 'none', cliloc: 1049006, y: 215 }, // No, I don't want to quit.
];
const resignWindow = (chain: boolean): Sheet<'okay'> =>
  quitConfirm({
    kind: RESIGN_WINDOW,
    // This quest will give you valuable information, skills and equipment...
    body: [{ x: 25, y: 55, cliloc: 1060836, width: 300, height: 120, color: WHITE }],
    choices: resignChoices(chain),
  });

/** A question of a quiz (QuestionsObjective's window): the question, and its answers in order, one of them right. */
interface QuestionView {
  question: number;
  choices: readonly { text: Message; right: boolean }[];
}
function questionWindow(view: QuestionView): Sheet<'right' | 'wrong'> {
  const sheet = new Sheet<'right' | 'wrong'>({
    kind: QUESTION_WINDOW,
    at: [0, 0],
    width: 400,
    height: 300,
    frame: 0,
    closable: false,
  })
    .picture(0, 0, 1228)
    .picture(40, 78, 95)
    .tiled(49, 87, 301, 3, 96)
    .picture(350, 78, 97)
    .cliloc(40, 40, 320, 40, view.question, 8);
  // The right answer is the client's button 1, the wrong ones from 2.
  let wrong = 2;
  view.choices.forEach((choice, i) => {
    sheet.button(49, 104 + i * 40, choice.right ? 'right' : 'wrong', [2224, 2224], {
      id: choice.right ? 1 : wrong++,
    });
    if (typeof choice.text === 'number') sheet.cliloc(80, 102 + i * 40, 200, 18, choice.text, 0);
    else sheet.html(80, 102 + i * 40, 200, 18, `<BASEFONT COLOR=#000008>${choice.text}</BASEFONT>`);
  });
  return sheet;
}

const ABOUT = "Mondain's Legacy's quests";
const SAMPLE_QUEST: QuestShown = {
  title: 1073071, // the first of the Blighted Grove's
  chain: true,
  failed: false,
  description: 1073072,
  showDescription: true,
  all: true,
  objectives: [
    { kind: 'slay', what: '10 Bog Things', region: 'the Blighted Grove', total: 3 },
    { kind: 'obtain', what: '5 Mandrake Root', image: 0xf86, total: 2, seconds: 245 },
    { kind: 'deliver', what: '1 Sealed Letter', to: 'Lissbet the Flower Girl' },
    { kind: 'escort', region: 'Sanctuary' },
  ],
  returnTo: 'Hulluk (Heartwood)',
  rewards: [1072341, 1074634],
  canRefuseReward: false,
  refuse: 1073073,
  uncomplete: 1073074,
  complete: 1073075,
};
const sampleAt = (section: Section, changes: Partial<MlWindowView> = {}): MlWindowView => ({
  section,
  offer: false,
  completed: false,
  emblem: 0x1580,
  rows: [],
  quest: SAMPLE_QUEST,
  ...changes,
});
previews(
  'ml quest window',
  {
    log: {
      draw: () =>
        mlWindow(
          sampleAt('main', {
            emblem: 0x15a9,
            rows: [
              { title: 1073071, failed: false, index: 1 },
              { title: 'A long quest title that runs on and on', failed: true, index: 0 },
            ],
            older: 1050025, // The Summoning
          }),
        ),
      leads: (pressed) => (typeof pressed === 'object' ? 'description' : undefined),
    },
    'empty log': () => mlWindow(sampleAt('main', { emblem: 0x15a9 })),
    offer: {
      draw: () => mlWindow(sampleAt('description', { offer: true })),
      leads: { next: 'objectives offered', refuseQuest: 'refused' },
    },
    'objectives offered': {
      draw: () => mlWindow(sampleAt('objectives', { offer: true })),
      leads: { previous: 'offer', next: 'rewards offered' },
    },
    'rewards offered': {
      draw: () => mlWindow(sampleAt('rewards', { offer: true })),
      leads: { previous: 'objectives offered', refuseQuest: 'refused' },
    },
    description: {
      draw: () => mlWindow(sampleAt('description', { quest: { ...SAMPLE_QUEST, failed: true } })),
      leads: {
        next: 'objectives',
        closeQuest: 'log',
        resignQuest: { window: 'ml quest resign', preview: 'a chain' },
      },
    },
    objectives: {
      draw: () => mlWindow(sampleAt('objectives')),
      leads: { previous: 'description', closeQuest: 'log' },
    },
    "the staff's seal": () => mlWindow(sampleAt('objectives', { emblem: 'staff' })),
    'every kind of objective': () =>
      mlWindow(
        sampleAt('objectives', {
          quest: {
            ...SAMPLE_QUEST,
            all: false,
            objectives: [
              { kind: 'apprentice', skill: 25, cap: 50 },
              { kind: 'escort', label: 1074781, region: '', seconds: 3600 },
              { kind: 'lines', lines: ['Tend the garden', 'Water the roses'], seconds: 17 },
              { kind: 'description', description: 'Answer every question <I>rightly</I>.' },
            ],
          },
        }),
      ),
    'rewards earned': () => mlWindow(sampleAt('rewards', { completed: true })),
    'rewards to refuse': () =>
      mlWindow(
        sampleAt('rewards', {
          completed: true,
          quest: { ...SAMPLE_QUEST, rewards: [1072341], canRefuseReward: true },
        }),
      ),
    refused: () => mlWindow(sampleAt('refuse')),
    'not yet done': () => mlWindow(sampleAt('inProgress')),
    done: { draw: () => mlWindow(sampleAt('complete')), leads: { complete: 'rewards earned' } },
    failed: () =>
      mlWindow(sampleAt('failed', { quest: { ...SAMPLE_QUEST, failedText: undefined } })),
  },
  {
    description: `${ABOUT}: the quest window, its log, a quest's pages and its giver's words.`,
    file: import.meta.url,
  },
);
previews(
  'ml quest resign',
  {
    'a chain': () => resignWindow(true),
    'one quest': () => resignWindow(false),
  },
  { description: `${ABOUT}: whether to resign a quest held.`, file: import.meta.url },
);
previews(
  'ml quest question',
  {
    'four answers': () =>
      questionWindow({
        question: 1075698,
        choices: [
          { text: 1075699, right: false },
          { text: 1075700, right: true },
          { text: 'A word of the <I>script</I>', right: false },
          { text: 1075701, right: false },
        ],
      }),
  },
  {
    description: `${ABOUT}: a question of a quiz (the Cloak of Humility's).`,
    file: import.meta.url,
  },
);

export default system(
  'ml-quests',
  ({
    engine,
    shard,
    store,
    use,
    provide,
    every,
    after,
    onDeath,
    onArrive,
    onLogin,
    onLogout,
    onUseBeing,
    onHandle,
    onGearChange,
    forbid,
    command,
  }) => {
    // ---- what is known ----

    const defOf = (key: string): MlQuestDef | undefined => {
      const def = ML_QUESTS.get(key);
      if (!def) return undefined;
      if (!engine.era.atLeast(def.since ?? 'ml')) return undefined;
      if (def.until && engine.era.atLeast(def.until)) return undefined;
      return def;
    };
    const questerOf = (being: Being): MlQuesterDef | undefined => {
      if (being.isPlayer) return undefined;
      const quester = ML_QUESTERS.get(kindKey(being.kind));
      // A kind that gives quests only from a later era is only itself before it.
      return quester && (!quester.since || engine.era.atLeast(quester.since)) ? quester : undefined;
    };
    const chainOf = (def: MlQuestDef): readonly string[] | undefined =>
      def.chain ? ML_CHAINS.get(def.chain) : undefined;
    const firstOfChain = (def: MlQuestDef): boolean => chainOf(def)?.[0] === def.key;
    /** The key a quest done is remembered under: its chain's first quest's, the quest it is a form of, or its own. */
    const recordKeyOf = (def: MlQuestDef): string =>
      def.chain ? (chainOf(def)?.[0] ?? def.key) : (def.recordAs ?? def.key);
    const escorts = (): Escorts | undefined => use<Escorts>('escorts');
    const creatureOf = (serial: number | undefined): Creature | undefined =>
      serial === undefined
        ? undefined
        : engine.creatures().find((one) => one.serial === serial && !one.gone);

    // ---- what is kept of a player ----

    const heldOf = (saved: Readonly<Record<string, unknown>>): HeldState[] =>
      Array.isArray(saved['mlQuests']) ? (saved['mlQuests'] as HeldState[]) : [];
    const chainsOf = (saved: Readonly<Record<string, unknown>>): Record<string, ChainState> =>
      (saved['mlQuestChains'] as Record<string, ChainState> | undefined) ?? {};
    const doneOf = (saved: Readonly<Record<string, unknown>>): Record<string, DoneState> =>
      (saved['mlQuestsDone'] as Record<string, DoneState> | undefined) ?? {};

    const held = (who: Being): HeldState[] => heldOf(who.saved);
    const find = (who: Being, key: string): HeldState | undefined =>
      held(who).find((q) => q.key === key);
    const writeHeld = (who: Being, change: (list: HeldState[]) => void): void => {
      const list = structuredClone(held(who));
      change(list);
      who.save('mlQuests', list.length > 0 ? list : undefined);
    };
    const writeQuest = (who: Being, key: string, change: (q: HeldState) => void): void =>
      writeHeld(who, (list) => {
        const q = list.find((one) => one.key === key);
        if (q) change(q);
      });
    const writeChains = (
      who: Being,
      change: (chains: Record<string, ChainState>) => void,
    ): void => {
      const chains = { ...chainsOf(who.saved) };
      change(chains);
      who.save('mlQuestChains', Object.keys(chains).length > 0 ? chains : undefined);
    };
    const writeDone = (who: Being, change: (done: Record<string, DoneState>) => void): void => {
      const done = { ...doneOf(who.saved) };
      change(done);
      who.save('mlQuestsDone', Object.keys(done).length > 0 ? done : undefined);
    };
    /** How many times someone has done each tiered quest, by its key (a quest of several forms under the name it is offered by). */
    const tiersDoneOf = (saved: Readonly<Record<string, unknown>>): Record<string, number> =>
      (saved['mlTierQuests'] as Record<string, number> | undefined) ?? {};
    /** Every quest in a giver's tiers, by the key it is counted under. */
    const tieredKeys = (): Set<string> =>
      new Set(
        [...ML_QUESTERS.values()].flatMap((q) => (q.tiers ?? []).flatMap((tier) => tier.quests)),
      );
    /** The quests of every tier open to someone: the first, then each whose tier before it they have done enough of. */
    function openTiers(who: Being, tiers: readonly MlTier[]): string[] {
      const done = tiersDoneOf(who.saved);
      const open: string[] = [];
      let before = 0;
      for (const tier of tiers) {
        if (before >= tier.unlock || who.isStaff) open.push(...tier.quests);
        before = tier.quests.reduce((sum, key) => sum + (done[key] ?? 0), 0);
      }
      return open;
    }
    const freshObjectives = (def: MlQuestDef): ObjState[] =>
      def.objectives.map((o) =>
        secondsOf(o) > 0 ? { progress: 0, seconds: secondsOf(o) } : { progress: 0 },
      );
    const statesOf = (who: Being, key: string, def: MlQuestDef): ObjState[] =>
      find(who, key)?.objectives ?? freshObjectives(def);

    // ---- quest items ----

    function matches(match: ItemMatch, thing: Thing): boolean {
      const list = typeof match === 'object' ? match : [match];
      return list.some((one) => {
        if (typeof one === 'number') return thing.graphic === one;
        // By kind, and a plain item by its look, material and colour: coloured ingots are not iron ones (game/items/_item-match.ts).
        return isNamed(engine, one, thing);
      });
    }
    const markedFor = (thing: Thing): string | undefined =>
      thing.questItem && typeof thing.data['mlQuest'] === 'string'
        ? (thing.data['mlQuest'] as string)
        : undefined;
    function mark(thing: Thing, key: string, delivery = false): void {
      thing.setQuestItem(true);
      // A thing may keep its own colour as a quest item (`hidesQuestHue` in its data: the De Boors' bag and shield).
      if (thing.data['hidesQuestHue'] !== true) thing.setShownHue(QUEST_HUE);
      thing.set('mlQuest', key);
      if (delivery) thing.set('mlDelivery', true);
    }
    function unmark(thing: Thing): void {
      thing.setQuestItem(false);
      thing.setShownHue(undefined);
      thing.set('mlQuest', undefined);
      thing.set('mlDelivery', undefined);
    }
    /** What lies at the top of someone's pack, marked for a quest, of what an objective means. */
    const markedIn = (who: Being, key: string, match: ItemMatch): Thing[] =>
      (who.pack?.contents() ?? []).filter(
        (thing) => markedFor(thing) === key && matches(match, thing),
      );
    const countMarked = (who: Being, key: string, match: ItemMatch): number =>
      markedIn(who, key, match).reduce((sum, thing) => sum + thing.amount, 0);
    /** An obtain objective is as far along as what is marked for it, up to what it asks. */
    function refreshObtained(who: Being, key: string): void {
      const def = defOf(key);
      const q = find(who, key);
      // What a giver has taken already is counted as it was, though it is in the pack no more.
      if (!def || !q || q.taken) return;
      const progress = def.objectives.map((o, i) =>
        o.kind === 'obtain' && !isFailed(q.objectives[i])
          ? Math.min(maxOf(o), countMarked(who, key, o.items))
          : undefined,
      );
      if (progress.every((p, i) => p === undefined || p === q.objectives[i]?.progress)) return;
      writeQuest(who, key, (one) =>
        progress.forEach((p, i) => {
          const o = one.objectives[i];
          if (p !== undefined && o) o.progress = p;
        }),
      );
    }

    // ---- telling ----

    const say = (giver: Being | undefined, what: Message): void => {
      if (!giver) return;
      if (typeof what === 'number') sayCliloc(giver, what);
      else giver.say(what);
    };
    /** Words over a giver that only one player sees, or to the player alone from an item. */
    const sayTo = (who: Being, giver: Being | undefined, text: string): void =>
      giver ? who.tellCliloc(1042971, giver, { args: text }) : who.tell(text);
    const titleText = (title: Message): string => (typeof title === 'number' ? `#${title}` : title);

    function announce(
      type: string,
      who: Being,
      key: string,
      more: Record<string, unknown> = {},
    ): void {
      shard.emit(type, { ...engine.describe(who), quest: key, ...more });
    }

    /** Its objectives met: told so, with its own say. */
    function completed(who: Being, def: MlQuestDef): void {
      who.tellCliloc(def.completeMessage ?? 1072273, undefined, { hue: 0x23 }); // You've completed a quest!  Don't forget to collect your reward.
      who.sound(COMPLETE_SOUND);
      engine.attempt(`ml quest ${def.key}, completed`, () => def.onCompleted?.(who));
    }

    /** Sets an objective's progress, telling of its quest being done (or its failing) as that comes. */
    function setProgress(who: Being, key: string, index: number, progress: number): void {
      const def = defOf(key);
      const q = find(who, key);
      const o = def?.objectives[index];
      if (!def || !q || !o || !q.objectives[index]) return;
      const wasDone = questDone(def, q.objectives);
      const wasObjective = isDone(o, q.objectives[index]);
      const value = Math.max(-1, Math.min(maxOf(o), Math.round(progress)));
      writeQuest(who, key, (one) => void (one.objectives[index]!.progress = value));
      const now = find(who, key)!.objectives;
      if (value === -1 && !isFailed(q.objectives[index])) announce('failed', who, key);
      if (!wasDone && questDone(def, now)) completed(who, def);
      else if (!wasObjective && isDone(o, now[index])) who.sound(UPDATE_SOUND);
    }
    const fail = (who: Being, key: string, index: number): void => setProgress(who, key, index, -1);

    // ---- may it be offered (CanOffer, Delayed) ----

    /** Whether a quest is remembered as done. */
    const doneBefore = (who: Being, key: string): boolean => {
      const def = defOf(key);
      return doneOf(who.saved)[def ? recordKeyOf(def) : key] !== undefined;
    };

    /** Why a quest may not be offered someone; `said` if the reason has been said to them. */
    function offerProblem(
      who: Being,
      def: MlQuestDef,
      giver: Being | undefined,
      speak: boolean,
    ): 'no' | 'said' | undefined {
      if (!who.isPlayer || who.dead) return 'no';
      if (find(who, def.key)) return 'no';
      if (
        def.canOffer &&
        engine.attempt(`ml quest ${def.key}, may it be offered`, () => def.canOffer!(who)) !== true
      )
        return 'no';
      // One that follows on from others: each of them done first (staff's quests are not remembered, and they need none).
      if (!who.isStaff && def.after?.some((key) => !doneBefore(who, key))) return 'no';
      // From Stygian Abyss on, an apprentice quest is not offered while a scroll of alacrity's time runs (game/skills/alacrity.ts).
      if (
        def.objectives.some((o) => o.kind === 'apprentice') &&
        use<{ active(who: Being): unknown }>('alacrity')?.active(who) !== undefined
      ) {
        if (speak) who.tellCliloc(1077951); // You are already under the effect of an accelerated skillgain scroll.
        return speak ? 'said' : 'no';
      }
      const list = held(who);
      if (def.chain) {
        // A chain begun is not begun again; nor is one of its quests taken while another is held.
        if (chainsOf(who.saved)[def.chain] && firstOfChain(def)) return 'no';
        if (list.some((q) => q.key !== def.key && defOf(q.key)?.chain === def.chain)) return 'no';
      }
      // Waiting out its restart, the record being a chain's first quest's for one of a chain.
      const recordKey = recordKeyOf(def);
      const record = doneOf(who.saved)[recordKey];
      if (record) {
        if (record.once || def.doneOnce) {
          if (speak) say(giver, 1075454); // I can not offer you the quest again.
          return speak ? 'said' : 'no';
        }
        const left = record.until - Date.now();
        if (left > 0) {
          if (speak) {
            const days = left / 86_400_000;
            const hours = left / 3_600_000;
            const minutes = left / 60_000;
            sayTo(
              who,
              giver,
              days > 1
                ? `I cannot offer this quest again for about ${Math.round(days)} more days.`
                : hours > 1
                  ? `I cannot offer this quest again for about ${Math.round(hours)} more hours.`
                  : minutes > 1
                    ? `I cannot offer this quest again for about ${Math.round(minutes)} more minutes.`
                    : 'I can offer this quest again very soon.',
            );
          }
          return speak ? 'said' : 'no';
        }
      }
      // No two quests held asking for the same kind of thing, unless they are of different chains.
      for (const o of def.objectives) {
        const type = objectiveType(o);
        if (!type) continue;
        for (const q of list) {
          const other = defOf(q.key);
          if (!other) continue;
          if (
            other.objectives.some((x) => objectiveType(x) === type) &&
            (!def.chain || def.chain === other.chain)
          )
            return 'no';
        }
      }
      return undefined;
    }

    /** An expired record of a quest with a delay is forgotten once the quest is offered again. */
    function forgetExpired(who: Being, def: MlQuestDef): void {
      const recordKey = recordKeyOf(def);
      const record = doneOf(who.saved)[recordKey];
      if (record && !record.once && !record.forever && record.until <= Date.now())
        writeDone(who, (done) => void delete done[recordKey]);
    }

    /**
     * One of some quests to offer, at random among those that may be (each
     * asked first, then one chosen). With one quest only, why it may not be
     * is said; `said` tells whether anything was.
     */
    function randomQuest(
      who: Being,
      keys: readonly string[],
      giver: Being | undefined,
    ): { key?: string; said: boolean } {
      // A quest of several forms is one choice among the rest, then one of its forms that may be.
      const choices = keys
        .map((key) =>
          (ML_VARIANTS.get(key) ?? [key])
            .map(defOf)
            .filter((d): d is MlQuestDef => d !== undefined),
        )
        .filter((forms) => forms.length > 0);
      const open = choices
        .map((forms) => forms.filter((def) => offerProblem(who, def, giver, false) === undefined))
        .filter((forms) => forms.length > 0);
      if (open.length > 0) {
        const forms = open[Math.floor(Math.random() * open.length)]!;
        // One form as likely as another, unless the quest says how likely each is.
        const weight = (def: MlQuestDef): number => ML_VARIANT_ODDS.get(def.key) ?? 1;
        let roll = Math.random() * forms.reduce((sum, def) => sum + weight(def), 0);
        const chosen = forms.find((def) => (roll -= weight(def)) < 0) ?? forms[forms.length - 1]!;
        return { key: chosen.key, said: false };
      }
      if (choices.length === 1)
        return { said: offerProblem(who, choices[0]![0]!, giver, true) === 'said' };
      return { said: false };
    }

    // ---- the quest window ----

    /** The view each player has open, for what its buttons mean. */
    const views = new Map<number, View>();

    /** An objective as the window lists it, from its quest's description and how far along it is. */
    function lineOf(o: MlObjective, s: ObjState | undefined): ObjectiveLine {
      const seconds = secondsOf(o) > 0 ? (s?.seconds ?? 0) : undefined;
      const timed = seconds !== undefined ? { seconds } : {};
      const total = Math.max(0, s?.progress ?? 0);
      if (o.kind === 'slay')
        return {
          kind: 'slay',
          what: `${maxOf(o)} ${o.name}`,
          ...(o.region ? { region: o.region } : {}),
          total,
          ...timed,
        };
      if (o.kind === 'obtain')
        return {
          kind: 'obtain',
          what: `${maxOf(o)} ${o.name}`,
          ...(o.image ? { image: o.image, hue: o.hue ?? 0 } : {}),
          total,
          ...timed,
        };
      if (o.kind === 'deliver')
        return { kind: 'deliver', what: `${maxOf(o)} ${o.name}`, to: o.toName, ...timed };
      if (o.kind === 'apprentice')
        return { kind: 'apprentice', skill: client.skills.indexOf(o.skill), cap: o.cap };
      if (o.kind === 'escort')
        return {
          kind: 'escort',
          region: o.region,
          ...(o.label ? { label: o.label } : {}),
          ...timed,
        };
      if (o.kind === 'simple' && o.lines) return { kind: 'lines', lines: o.lines, ...timed };
      if ('description' in o && o.description !== undefined)
        return { kind: 'description', description: o.description };
      return { kind: 'none' };
    }

    /** What the quest window shows someone, as plain values. */
    function windowView(who: Being, view: View): MlWindowView {
      const def = view.key ? defOf(view.key) : undefined;
      // Staff may finish a quest held from its window.
      const staff = who.isStaff && view.key && !view.offer && find(who, view.key);
      const base = {
        section: view.section,
        offer: view.offer,
        completed: view.completed,
        emblem: staff ? ('staff' as const) : view.key ? 0x1580 : 0x15a9,
      };
      if (view.section === 'main') {
        const list = held(who);
        const rows: { title: Message; failed: boolean; index: number }[] = [];
        for (let i = list.length - 1; i >= 0; i--) {
          const q = list[i]!;
          const d = defOf(q.key);
          if (d) rows.push({ title: d.title, failed: questFailed(d, q.objectives), index: i });
        }
        // A quest of the engine of the eras before, held beside these: its own log.
        const older = use<Quests>('quests')?.of(who);
        return { ...base, rows, ...(older ? { older: older.def.name } : {}) };
      }
      if (!def || !view.key) return { ...base, rows: [] };
      const states = statesOf(who, view.key, def);
      const returnTo = find(who, view.key)?.returnTo;
      return {
        ...base,
        rows: [],
        quest: {
          title: def.title,
          chain: def.chain !== undefined && def.chain !== '',
          failed: questFailed(def, states),
          description: def.description,
          showDescription: def.showDescription !== false,
          all: def.allObjectives !== false,
          objectives: def.objectives.map((o, i) => lineOf(o, states[i])),
          ...(returnTo ? { returnTo } : {}),
          rewards: def.rewards.map((reward) => reward.name),
          canRefuseReward: def.canRefuseReward === true,
          ...(def.refuse !== undefined ? { refuse: def.refuse } : {}),
          ...(def.uncomplete !== undefined ? { uncomplete: def.uncomplete } : {}),
          ...(def.complete !== undefined ? { complete: def.complete } : {}),
          ...(def.failed !== undefined ? { failedText: def.failed } : {}),
        },
      };
    }

    function show(who: Being, view: View): void {
      if (!who.isPlayer) return;
      views.set(who.serial, view);
      mlWindow(windowView(who, view)).showThen(who, (answer) => {
        if (views.get(who.serial) === view) views.delete(who.serial);
        if (answer) answered(who, view, answer.pressed);
      });
    }
    const showLog = (who: Being): void =>
      show(who, { section: 'main', offer: false, completed: false });
    const showQuest = (
      who: Being,
      key: string,
      section: Section,
      giver?: GiverRef,
      offer = false,
      done = false,
    ): void => show(who, { section, key, offer, completed: done, ...(giver ? { giver } : {}) });

    function answered(who: Being, view: View, button: MlPress): void {
      const key = view.key;
      if (typeof button === 'object') {
        const q = view.section === 'main' ? held(who)[button.row] : undefined;
        if (!q) return;
        // An escort's quest done, its rewards not yet taken: the escort is gone, so they are collected here.
        const def = defOf(q.key);
        if (
          def &&
          def.objectives.some((o) => o.kind === 'escort') &&
          questDone(def, q.objectives) &&
          mayComplete(who, def)
        )
          return finish(who, q.key, undefined);
        showQuest(who, q.key, 'description');
        return;
      }
      switch (button) {
        case 'closeQuest':
          return showLog(who);
        case 'acceptQuest':
          if (view.offer && key) accept(who, key, view.giver);
          return;
        case 'refuseQuest':
          if (view.offer && key) refuse(who, key, view.giver);
          return;
        case 'resignQuest':
          if (!view.offer && key && find(who, key)) showResign(who, key);
          return;
        case 'acceptReward':
          if (!view.offer && key && view.section === 'rewards' && view.completed)
            giveRewards(who, key, view.giver, true);
          return;
        case 'refuseReward':
          if (
            !view.offer &&
            key &&
            view.section === 'rewards' &&
            view.completed &&
            defOf(key)?.canRefuseReward
          )
            giveRewards(who, key, view.giver, false);
          return;
        case 'previous':
          if (view.section === 'objectives' || (view.section === 'rewards' && !view.completed))
            show(who, { ...view, section: SECTIONS[SECTIONS.indexOf(view.section) - 1]! });
          return;
        case 'next':
          if (view.section === 'description' || view.section === 'objectives')
            show(who, { ...view, section: SECTIONS[SECTIONS.indexOf(view.section) + 1]! });
          return;
        case 'complete': {
          if (view.offer || !key || view.section !== 'complete') return;
          const def = defOf(key);
          const q = find(who, key);
          if (!def || !q || !questDone(def, q.objectives)) return who.tellCliloc(1074861); // You do not have everything you need!
          return finish(who, key, view.giver);
        }
        case 'completeQuest':
          if (who.isStaff && key && find(who, key)) staffComplete(who, key);
          return;
        case 'olderQuest':
          return void use<{ questButton?(who: Being): void }>('quests')?.questButton?.(who);
      }
    }

    /**
     * A quest done, its items checked and taken: its rewards asked to be accepted, or given where
     * none is an item. The items are taken once: one who shuts the window of rewards (or leaves
     * the game with it open) is shown it again by the giver, and asked for nothing more.
     */
    function finish(who: Being, key: string, giver: GiverRef | undefined): void {
      const def = defOf(key);
      if (!def) return;
      if (!mayComplete(who, def)) return notYet(who, key, giver);
      if (!find(who, key)?.taken) {
        if (!takeItems(who, key)) return who.tellCliloc(1074861); // You do not have everything you need!
        writeQuest(who, key, (one) => void (one.taken = true));
      }
      if (anyItemRewards(def)) showQuest(who, key, 'rewards', giver, false, true);
      else giveRewards(who, key, giver, true);
    }

    /** The window of a quest done: the giver's words, or straight on to its rewards. */
    function showComplete(who: Being, key: string, giver: GiverRef | undefined): void {
      const def = defOf(key);
      if (!def) return;
      if (def.complete === undefined) return finish(who, key, giver);
      if (!mayComplete(who, def)) return notYet(who, key, giver);
      showQuest(who, key, 'complete', giver);
    }

    /** Whether a quest whose objectives are met may be ended now, by its own say (`canComplete`). */
    function mayComplete(who: Being, def: MlQuestDef): boolean {
      return (
        !def.canComplete ||
        engine.attempt(`ml quest ${def.key}, may it be ended`, () => def.canComplete!(who)) === true
      );
    }
    /** Not yet: the giver's words for a quest not done, and the quest kept as it stands. */
    function notYet(who: Being, key: string, giver: GiverRef | undefined): void {
      showQuest(who, key, 'inProgress', giver);
      engine.attempt(`ml quest ${key}, in progress`, () => defOf(key)?.onInProgress?.(who));
    }

    // ---- resigning (MondainResignGump) ----

    function showResign(who: Being, key: string): void {
      const def = defOf(key);
      if (!def) return;
      const choices = resignChoices(def.chain !== undefined && def.chain !== '');
      resignWindow(def.chain !== undefined && def.chain !== '').showThen(who, (answer) => {
        if (answer?.pressed !== 'okay' || !find(who, key)) return;
        const chosen = quitChosen(answer, choices);
        if (def.chain && chosen === 'chain') resign(who, key, true);
        else if (chosen === 'quest') resign(who, key, false);
        else if (chosen === 'none') showLog(who);
      });
    }

    // ---- the life of a quest ----

    const refOf = (giver: Being | Thing | undefined): GiverRef | undefined =>
      giver === undefined
        ? undefined
        : 'isPlayer' in giver
          ? { kind: kindKey(giver.kind), serial: giver.serial, item: false }
          : giver.kind
            ? { kind: kindKey(giver.kind), serial: giver.serial, item: true }
            : undefined;
    const beingOf = (ref: GiverRef | undefined): Being | undefined =>
      ref && !ref.item && ref.serial !== undefined ? shard.being(ref.serial) : undefined;
    const thingOf = (ref: GiverRef | undefined): Thing | undefined =>
      ref?.item && ref.serial !== undefined ? shard.thing(ref.serial) : undefined;

    /** Offers a quest in its window. */
    function offer(who: Being, key: string, giver: GiverRef | undefined): boolean {
      const def = defOf(key);
      if (!def || offerProblem(who, def, beingOf(giver), false) !== undefined) return false;
      showQuest(who, key, 'description', giver, true);
      return true;
    }

    function accept(who: Being, key: string, giver: GiverRef | undefined, force = false): boolean {
      const def = defOf(key);
      if (!def || find(who, key)) return false;
      if (!force) {
        if (held(who).length >= MOST_QUESTS) {
          who.tellCliloc(1075141); // You are too busy with other tasks at this time.
          return false;
        }
        if (offerProblem(who, def, beingOf(giver), false) !== undefined) return false;
      }
      forgetExpired(who, def);
      const npc = beingOf(giver);
      const place = npc ? engine.placeAt({ map: npc.map, x: npc.x, y: npc.y })?.name : undefined;
      const state: HeldState = {
        key,
        ...(giver ? { giver: giver.kind, item: giver.item } : {}),
        ...(giver?.serial !== undefined ? { giverSerial: giver.serial } : {}),
        ...(npc ? { returnTo: place ? `${npc.name} (${place})` : npc.name } : {}),
        objectives: freshObjectives(def),
      };
      if (!state.item) delete state.item;
      who.sound(def.acceptSound ?? ACCEPT_SOUND);
      who.tellCliloc(1049019); // You have accepted the Quest.
      writeHeld(who, (list) => void list.push(state));
      // Where a chain stands: at this quest, had from this giver.
      if (def.chain)
        writeChains(
          who,
          (chains) =>
            void (chains[def.chain!] = { quest: key, ...(giver ? { giver: giver.kind } : {}) }),
        );
      // What is to be delivered is made in the pack; a quest begun by an item delivers the item itself.
      for (const [i, o] of def.objectives.entries()) {
        if (o.kind !== 'deliver') continue;
        const starting = thingOf(giver);
        if (giver?.item && starting) {
          mark(starting, key, true);
          continue;
        }
        if (!makeDeliveries(who, key, o.item, maxOf(o))) {
          who.tellCliloc(503200); // You do not have room in your backpack for this.
          who.tellCliloc(1075574); // Could not create all the necessary items. Your quest has not advanced.
          writeQuest(who, key, (q) => void (q.objectives[i]!.progress = -1));
          announce('failed', who, key);
          removeQuest(who, key, false, false);
          return false;
        }
      }
      // A giver that is an escort sets out with them.
      const quester = npc && questerOf(npc);
      const escortObjective = def.objectives.find((o) => o.kind === 'escort');
      const escort = npc && quester?.escort && escortObjective ? creatureOf(npc.serial) : undefined;
      if (escort && escortObjective?.kind === 'escort') {
        if (escorts()?.lead(escort, who, escortObjective.region, 'ml-quests'))
          sayCliloc(escort, 1042806, escortObjective.region); // Lead on! Payment will be made when we arrive at ~1_DESTINATION~!
      }
      announce('accepted', who, key, giver ? { giver: giver.kind } : {});
      engine.attempt(`ml quest ${key}, accepted`, () => def.onAccept?.(who));
      return true;
    }

    /** Makes what a quest is to deliver, marked, in the pack: false (and nothing made) if it does not all fit. */
    function makeDeliveries(
      who: Being,
      key: string,
      what: string | number,
      amount: number,
    ): boolean {
      const pack = who.pack;
      const graphic = typeof what === 'number' ? what : engine.named(what)?.graphic;
      if (!pack || graphic === undefined) return false;
      const piles = engine.stacks(graphic);
      const made: Thing[] = [];
      let left = amount;
      while (left > 0) {
        const n = piles ? Math.min(left, 60_000) : 1;
        const thing = pack.fits(graphic, n) ? pack.add(what, n, { apart: true }) : undefined;
        if (!thing) {
          for (const one of made) one.remove();
          return false;
        }
        mark(thing, key, true);
        made.push(thing);
        left -= n;
      }
      return true;
    }

    function refuse(who: Being, key: string, giver: GiverRef | undefined): void {
      const def = defOf(key);
      if (!def) return;
      // A chain's later quest refused is where the chain is taken up again.
      if (def.chain && !firstOfChain(def))
        writeChains(
          who,
          (chains) =>
            void (chains[def.chain!] = { quest: key, ...(giver ? { giver: giver.kind } : {}) }),
        );
      announce('refused', who, key);
      showQuest(who, key, 'refuse', giver, true);
    }

    function resign(who: Being, key: string, wholeChain: boolean): void {
      const def = defOf(key);
      const q = find(who, key);
      if (!q) return;
      who.sound(RESIGN_SOUND);
      if (def?.chain && !wholeChain)
        writeChains(who, (chains) => {
          // Resigned at its first quest, the chain is not begun; later, it is taken up again here.
          if (firstOfChain(def)) delete chains[def.chain!];
          else
            chains[def.chain!] = { quest: key, ...(q.giver && !q.item ? { giver: q.giver } : {}) };
        });
      // What was obtained is unmarked; what was to be delivered goes.
      for (const thing of who.pack?.contents() ?? [])
        if (markedFor(thing) === key) {
          if (thing.data['mlDelivery'] === true) thing.remove();
          else unmark(thing);
        }
      // A giver that is an escort gives up on them.
      const escort = q.giverSerial !== undefined && !q.item ? creatureOf(q.giverSerial) : undefined;
      if (escort && escort.masterSerial === who.serial) {
        sayCliloc(escort, 1005653); // Hmmm.  I seem to have lost my master.
        escort.sound(RESIGN_SOUND);
        escorts()?.dismiss(escort, 45);
      }
      removeQuest(who, key, wholeChain, false);
      // One with a wait after resigning (a quiz failed) may not be taken again until it is up.
      const delay = def?.resignDelay ?? 0;
      if (def && delay > 0 && !who.isStaff) {
        const recordKey = recordKeyOf(def);
        writeDone(who, (done) => void (done[recordKey] = { until: Date.now() + delay * 1000 }));
      }
      announce('resigned', who, key, { chain: wholeChain });
      engine.attempt(`ml quest ${key}, resigned`, () => def?.onResigned?.(who));
    }

    /** Puts a quest away: with `removeChain` its chain too; with `record`, remembered as done where it is to be. */
    function removeQuest(who: Being, key: string, removeChain: boolean, record: boolean): void {
      const def = defOf(key) ?? ML_QUESTS.get(key);
      const q = find(who, key);
      if (def?.chain && removeChain) writeChains(who, (chains) => void delete chains[def.chain!]);
      if (
        record &&
        def &&
        q &&
        questDone(def, q.objectives) &&
        ((def.restartDelay ?? 0) > 0 || def.forceRemember || def.doneOnce) &&
        !def.next &&
        !who.isStaff
      ) {
        const recordKey = recordKeyOf(def);
        const delay = Math.max(0, def.restartDelay ?? 0);
        writeDone(
          who,
          (done) =>
            void (done[recordKey] = {
              until: Date.now() + delay * 1000,
              ...(def.doneOnce ? { once: true as const } : {}),
              ...(delay <= 0 ? { forever: true as const } : {}),
            }),
        );
      }
      writeHeld(who, (list) => {
        const at = list.findIndex((one) => one.key === key);
        if (at >= 0) list.splice(at, 1);
      });
    }

    /** Whether a quest's items are all there (failing a delivery short of them), and if so takes them. */
    function takeItems(who: Being, key: string): boolean {
      const def = defOf(key);
      const q = find(who, key);
      if (!def || !q) return false;
      for (const [i, o] of def.objectives.entries()) {
        if (!isDone(o, q.objectives[i])) continue;
        if (o.kind === 'obtain' && countMarked(who, key, o.items) < maxOf(o)) return false;
        if (o.kind === 'deliver' && !q.item && countMarked(who, key, o.item) < maxOf(o)) {
          who.tellCliloc(1074813); // You have failed to complete your delivery.
          fail(who, key, i);
          return false;
        }
      }
      // So many of each are taken; the rest are quest items no more.
      for (const o of def.objectives) {
        const match = o.kind === 'obtain' ? o.items : o.kind === 'deliver' ? o.item : undefined;
        if (match === undefined) continue;
        let left = maxOf(o);
        for (const thing of markedIn(who, key, match)) {
          unmark(thing);
          if (left <= 0) continue;
          if (thing.amount > left) {
            thing.setAmount(thing.amount - left);
            left = 0;
          } else {
            left -= thing.amount;
            thing.remove();
          }
        }
      }
      for (const thing of who.pack?.contents() ?? []) if (markedFor(thing) === key) unmark(thing);
      return true;
    }

    /** Its rewards given (or refused), the quest put away and its chain's next quest offered at once. */
    function giveRewards(
      who: Being,
      key: string,
      giver: GiverRef | undefined,
      give: boolean,
    ): void {
      const def = defOf(key);
      const q = find(who, key);
      if (!def || !q || !questDone(def, q.objectives)) return;
      if (give)
        for (const reward of def.rewards) {
          engine.attempt(`ml quest ${key}, a reward given`, () => reward.give?.(who));
          if (reward.item === undefined) continue;
          const graphic =
            typeof reward.item === 'number' ? reward.item : engine.named(reward.item)?.graphic;
          if (graphic === undefined) continue;
          const amount = Math.max(1, Math.round(reward.amount ?? 1));
          const piles = engine.stacks(graphic);
          const pack = who.pack;
          for (let j = 0; j < (piles ? 1 : amount); j++) {
            const n = piles ? amount : 1;
            const thing = pack?.fits(graphic, n)
              ? pack.add(reward.item, n)
              : who.drop(reward.item, n);
            if (!thing) continue;
            if (reward.hue) thing.setHue(reward.hue);
            who.tellCliloc(1074360, undefined, {
              args: typeof reward.name === 'number' ? `#${reward.name}` : reward.name,
            }); // You receive a reward: ~1_REWARD~
            // A reward that is itself a quest item may count toward another quest.
            if (thing.questItem) rewardItem(who, thing);
          }
        }
      const next = def.next ? defOf(def.next) : undefined;
      const from =
        giver ??
        (q.giver
          ? {
              kind: q.giver,
              item: q.item === true,
              ...(q.giverSerial !== undefined ? { serial: q.giverSerial } : {}),
            }
          : undefined);
      removeQuest(who, key, !def.next, true);
      // A tiered quest done counts toward opening its giver's next tier.
      const counted = def.recordAs ?? key;
      if (tieredKeys().has(counted)) {
        const done = { ...tiersDoneOf(who.saved) };
        done[counted] = (done[counted] ?? 0) + 1;
        who.save('mlTierQuests', done);
      }
      if (give) {
        engine.attempt(`ml quest ${key}, rewarded`, () => def.onRewarded?.(who));
        for (const [name, listener] of ML_REWARDED)
          engine.attempt(`ml quests, ${name} told of a reward`, () => listener(who, key));
      } else engine.attempt(`ml quest ${key}, rewards refused`, () => def.onRefusedReward?.(who));
      announce('completed', who, key, { rewarded: give });
      // The chain's next quest is where it stands now, and is offered at once.
      if (next && def.chain && next.chain === def.chain) {
        writeChains(
          who,
          (chains) =>
            void (chains[def.chain!] = {
              quest: next.key,
              ...(from && !from.item ? { giver: from.kind } : {}),
            }),
        );
        const { key: offered } = randomQuest(who, [next.key], beingOf(from));
        if (offered) showQuest(who, offered, 'description', from, true);
      }
    }

    /** Something given for a quest (a collection's replica) is marked for the first quest held that asks for it, without a word but that of the quest being done. */
    function claim(who: Being, thing: Thing): boolean {
      for (const q of held(who)) {
        const def = defOf(q.key);
        if (!def) continue;
        const j = def.objectives.findIndex(
          (o, i) => o.kind === 'obtain' && !isFailed(q.objectives[i]) && matches(o.items, thing),
        );
        const o = def.objectives[j];
        if (!o) continue;
        const wasDone = questDone(def, q.objectives);
        const wasObjective = isDone(o, q.objectives[j]);
        mark(thing, q.key);
        refreshObtained(who, q.key);
        const now = find(who, q.key)!.objectives;
        if (!wasDone && questDone(def, now)) completed(who, def);
        else if (!wasObjective && isDone(o, now[j])) who.sound(UPDATE_SOUND);
        return true;
      }
      return false;
    }

    /** A reward that is a quest item counts toward the first quest held that wants it. */
    function rewardItem(who: Being, thing: Thing): boolean {
      for (const q of held(who)) {
        const def = defOf(q.key);
        const wants = def?.objectives.some((o) => o.kind === 'obtain' && matches(o.items, thing));
        if (!wants) continue;
        mark(thing, q.key);
        refreshObtained(who, q.key);
        return true;
      }
      return false;
    }

    // ---- talking to a giver (MondainQuester.OnTalk) ----

    /** What is to be delivered to this giver: true if something was. */
    function deliveryArrived(who: Being, npc: Being): boolean {
      const kind = kindKey(npc.kind);
      for (const q of held(who)) {
        const def = defOf(q.key);
        if (!def) continue;
        for (const [i, o] of def.objectives.entries()) {
          if (o.kind !== 'deliver' || kindKey(o.to) !== kind) continue;
          // Delivered and taken already, its rewards not yet collected: they are shown again.
          if (q.taken) {
            showComplete(who, q.key, refOf(npc));
            return true;
          }
          if (isFailed(q.objectives[i])) {
            who.tellCliloc(1074813); // You have failed to complete your delivery.
            continue;
          }
          // All of it, or the delivery fails.
          if (!q.item && countMarked(who, q.key, o.item) < maxOf(o)) {
            who.tellCliloc(1074813); // You have failed to complete your delivery.
            fail(who, q.key, i);
          } else setProgress(who, q.key, i, maxOf(o));
          const now = find(who, q.key);
          if (now && questDone(def, now.objectives)) {
            who.tellCliloc(1046258, undefined, { hue: 0x23 }); // Your quest is complete.
            showComplete(who, q.key, refOf(npc));
          }
          return true;
        }
      }
      return false;
    }

    /** A quest from a giver of this kind (or one of these quests, for an item) held: spoken of, and true. */
    function inProgress(
      who: Being,
      q: HeldState | undefined,
      giver: GiverRef | undefined,
      fromGiver: boolean,
    ): boolean {
      const def = q && defOf(q.key);
      if (!q || !def) return false;
      if (questDone(def, q.objectives)) {
        if (fromGiver && def.complete === undefined && !anyItemRewards(def))
          finish(who, q.key, giver);
        else showComplete(who, q.key, giver);
      } else if (questFailed(def, q.objectives)) showQuest(who, q.key, 'failed', giver);
      else {
        showQuest(who, q.key, 'inProgress', giver);
        engine.attempt(`ml quest ${q.key}, in progress`, () => def.onInProgress?.(who));
      }
      return true;
    }

    function talk(npc: Being, who: Being): void {
      const quester = questerOf(npc);
      if (!quester || !who.isPlayer || who.dead) return;
      if (
        quester.onTalk &&
        engine.attempt(`ml quests, ${npc.kind} spoken to`, () => quester.onTalk!(npc, who)) === true
      )
        return;
      const ref = refOf(npc)!;
      // A giver that is an escort goes with one at a time.
      if (quester.escort) {
        const escort = creatureOf(npc.serial);
        const problem = escort ? escorts()?.leadProblem(escort, who) : undefined;
        if (problem === 'theirs') {
          const q = held(who).find((one) => one.giverSerial === npc.serial);
          if (q) showQuest(who, q.key, 'inProgress', ref);
          return;
        }
        if (problem !== undefined) return say(npc, problem);
      }
      if (deliveryArrived(who, npc)) return;
      if (
        inProgress(
          who,
          held(who).find(
            (q) => !q.item && (q.giver === ref.kind || quester.takesIn?.includes(q.key) === true),
          ),
          ref,
          true,
        )
      )
        return;
      if (held(who).length >= MOST_QUESTS) return who.tellCliloc(1075141); // You are too busy with other tasks at this time.
      // A chain begun with a giver of this kind is taken up again first.
      for (const state of Object.values(chainsOf(who.saved))) {
        if (state.giver !== ref.kind) continue;
        const { key } = randomQuest(who, [state.quest], undefined);
        if (key) return showQuest(who, key, 'description', ref, true);
      }
      const own = quester.tiers
        ? openTiers(who, quester.tiers)
        : ((quester.offers &&
            engine.attempt(`ml quests, what ${npc.kind} offers`, () => quester.offers!(npc))) ??
          quester.quests);
      const { key, said } = randomQuest(who, own, npc);
      if (key) return showQuest(who, key, 'description', ref, true);
      if (!said)
        say(
          npc,
          typeof quester.nothing === 'function'
            ? quester.nothing(who)
            : (quester.nothing ?? 1080107),
        ); // I'm sorry, I have nothing for you at this time.
    }

    onUseBeing((by, target) => {
      if (!questerOf(target)) return;
      if (by.isPlayer && !by.dead) talk(target, by);
      return true;
    });

    // Coming near a giver: it may talk to them, and call out to them now and then.
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    const spokenAt = new Map<number, number>();
    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (who.dead || who.hidden) return;
      const was = (npc: Being, range: number): boolean =>
        before !== undefined &&
        before.map === npc.map &&
        Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= range;
      for (const npc of who.nearby(speakReach())) {
        const quester = questerOf(npc);
        if (!quester) continue;
        const talkRange = quester.autoTalkRange ?? -1;
        if (talkRange >= 0 && who.distanceTo(npc) <= talkRange && !was(npc, talkRange))
          talk(npc, who);
        const speakRange = quester.autoSpeakRange ?? SPEAK_RANGE;
        const now = Date.now();
        if (
          speakRange >= 0 &&
          who.distanceTo(npc) <= speakRange &&
          !was(npc, speakRange) &&
          npc.lineTo(who) &&
          now >= (spokenAt.get(npc.serial) ?? 0) + (quester.speakDelay ?? 60) * 1000
        ) {
          if (Math.random() < 0.5)
            sayCliloc(
              npc,
              quester.callouts
                ? (quester.callouts[Math.floor(Math.random() * quester.callouts.length)] ?? 1074183)
                : 1074183 + Math.floor(Math.random() * 41),
            );
          spokenAt.set(npc.serial, now);
        }
      }
    });

    // ---- items that start a quest (BaseQuestItem) ----

    const starterOf = (thing: Thing) =>
      thing.kind ? ML_STARTERS.get(kindKey(thing.kind)) : undefined;

    function useStarter(by: Being, thing: Thing): void {
      const starter = starterOf(thing);
      if (!starter || !by.isPlayer || by.dead) return;
      track(thing);
      if (thing.movable && !(by.pack && thing.isWithin(by.pack))) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
      const ref = refOf(thing)!;
      if (
        inProgress(
          by,
          held(by).find((q) => starter.quests.includes(q.key)),
          ref,
          false,
        )
      )
        return;
      if (held(by).length >= MOST_QUESTS) return by.tellCliloc(1075141); // You are too busy with other tasks at this time.
      for (const state of Object.values(chainsOf(by.saved))) {
        if (state.giver !== ref.kind) continue;
        const { key } = randomQuest(by, [state.quest], undefined);
        if (key) return showQuest(by, key, 'description', ref, true);
      }
      const { key, said } = randomQuest(by, starter.quests, undefined);
      if (key) return showQuest(by, key, 'description', ref, true);
      if (!said) by.tellCliloc(1075141); // You are too busy with other tasks at this time.
    }
    onHandle((by, thing, how) => {
      if (how === 'use' && starterOf(thing)) useStarter(by, thing);
    });

    // A starting item is blessed; one with a lifespan crumbles when it is up, counted ten seconds at a time.
    const LIFESPANS = 'lifespans';
    const tracked = (): number[] => store.get<number[]>(LIFESPANS) ?? [];
    function track(thing: Thing): void {
      const starter = starterOf(thing);
      if (starter && thing.data['blessed'] !== true) thing.set('blessed', true);
      if (!starter?.lifespan || typeof thing.data['mlLifespan'] === 'number') return;
      thing.set('mlLifespan', starter.lifespan);
      store.set(LIFESPANS, [...tracked(), thing.serial]);
    }
    every(10, () => {
      for (const who of shard.players())
        for (const thing of who.pack?.contents() ?? [])
          if (thing.kind && starterOf(thing)) track(thing);
      const keep: number[] = [];
      for (const serial of tracked()) {
        const thing = shard.thing(serial);
        if (!thing?.exists) continue;
        const left = Number(thing.data['mlLifespan'] ?? 0) - 10;
        if (left > 0) {
          thing.set('mlLifespan', left);
          keep.push(serial);
          continue;
        }
        const owner = thing.holder;
        if (owner?.isPlayer) {
          const key = markedFor(thing);
          if (key) {
            const q = find(owner, key);
            const def = defOf(key);
            const index = def?.objectives.findIndex((o) => o.kind === 'deliver') ?? -1;
            if (q && index >= 0) {
              owner.tellCliloc(1074813); // You have failed to complete your delivery.
              fail(owner, key, index);
            }
          }
        }
        thing.remove();
      }
      if (keep.length !== tracked().length) store.set(LIFESPANS, keep);
    });

    // ---- objectives: kills (OnKilledBy, for every holder of looting rights) ----

    onDeath((victim, killer) => {
      if (victim.isPlayer) return escortDies(victim);
      // Nothing summoned counts, nor a death that gives no awards (a form changed for another).
      if (victim.summoned || victim.noKillAwards) return;
      const kind = kindKey(victim.kind);
      const spot = { map: victim.map, x: victim.x, y: victim.y };
      const inRegion = (region: string): boolean =>
        engine.inPlace(region, spot) || victim.regions.includes(region);
      const by = killer?.isPlayer ? killer : killer?.master?.isPlayer ? killer.master : undefined;
      // Who had a right to its loot is known once the corpses system has had its say.
      after(0, () => {
        const rights =
          use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
        const credited = rights.length > 0 ? rights : by ? [by.serial] : [];
        for (const serial of new Set(credited)) {
          const who = shard.being(serial);
          if (who?.isPlayer) killed(who, victim, kind, inRegion);
        }
      });
    });

    function killed(
      who: Being,
      victim: Being,
      kind: string,
      inRegion: (region: string) => boolean,
    ): void {
      const list = held(who);
      // The newest quest first, and one still wanting it before one that has its fill.
      let found: { key: string; index: number; done: boolean } | undefined;
      search: for (let i = list.length - 1; i >= 0; i--) {
        const q = list[i]!;
        const def = defOf(q.key);
        if (!def) continue;
        for (let j = def.objectives.length - 1; j >= 0; j--) {
          const o = def.objectives[j]!;
          if (o.kind !== 'slay' || isFailed(q.objectives[j])) continue;
          if (!o.creatures.some((c) => kindKey(c) === kind)) continue;
          if (o.region && !inRegion(o.region)) continue;
          if (
            o.which &&
            engine.attempt(`ml quest ${q.key}, which kills count`, () => o.which!(victim)) !== true
          )
            continue;
          if (!isDone(o, q.objectives[j])) {
            found = { key: q.key, index: j, done: false };
            break search;
          }
          found ??= { key: q.key, index: j, done: true };
        }
      }
      if (!found) return;
      const o = defOf(found.key)!.objectives[found.index]!;
      const progress = (): number =>
        find(who, found.key)?.objectives[found.index]?.progress ?? maxOf(o);
      if (!found.done) setProgress(who, found.key, found.index, progress() + 1);
      const left = maxOf(o) - progress();
      if (left <= 0)
        who.tellCliloc(1075050); // You have killed all the required quest creatures of this type.
      else {
        who.tellCliloc(1075051, undefined, { args: String(left) }); // You have killed a quest creature. ~1_val~ more left.
        // A quest's own word for each kill that still counts: the blood going into Jaacar's barrel.
        if (o.kind === 'slay' && o.killMessage !== undefined) who.tellCliloc(o.killMessage);
      }
    }

    // ---- objectives: things marked as quest items ("Toggle Quest Item") ----

    function toggle(who: Being, thing: Thing): boolean {
      const pack = who.pack;
      if (!pack || thing.container?.serial !== pack.serial) {
        who.tellCliloc(1074769); // An item must be in your backpack (and not in a container within) to be toggled as a quest item.
        return false;
      }
      const owner = markedFor(thing);
      if (owner) {
        const def = defOf(owner);
        const q = find(who, owner);
        // Something to be delivered stays marked; something obtained is unmarked, and counts no more.
        if (
          q &&
          def &&
          thing.data['mlDelivery'] !== true &&
          def.objectives.some((o) => o.kind === 'obtain' && matches(o.items, thing))
        ) {
          unmark(thing);
          refreshObtained(who, owner);
          who.tellCliloc(1072354); // You remove Quest Item status from the item
          return true;
        }
        if (!q) {
          unmark(thing);
          who.tellCliloc(1072354); // You remove Quest Item status from the item
          return true;
        }
        who.tellCliloc(1072355, undefined, { hue: 0x23 }); // That item does not match any of your quest criteria
        return false;
      }
      const list = held(who);
      for (let i = list.length - 1; i >= 0; i--) {
        const q = list[i]!;
        const def = defOf(q.key);
        if (!def) continue;
        for (let j = def.objectives.length - 1; j >= 0; j--) {
          const o = def.objectives[j]!;
          if (o.kind !== 'obtain' || isFailed(q.objectives[j]) || !matches(o.items, thing))
            continue;
          const wasDone = questDone(def, q.objectives);
          const wasObjective = isDone(o, q.objectives[j]);
          mark(thing, q.key);
          refreshObtained(who, q.key);
          who.tellCliloc(1072353); // You set the item to Quest Item status
          engine.attempt(`ml quest ${q.key}, obtained`, () => def.onObtained?.(who, thing));
          const now = find(who, q.key)!.objectives;
          if (!wasDone && questDone(def, now)) completed(who, def);
          else if (!wasObjective && isDone(o, now[j])) who.sound(UPDATE_SOUND);
          return true;
        }
      }
      who.tellCliloc(1072355, undefined, { hue: 0x23 }); // That item does not match any of your quest criteria
      return false;
    }

    /** Targets one item after another until they cancel. */
    function toggling(who: Being): void {
      if (who.dead) return;
      who.tellCliloc(1072352); // Target the item you wish to toggle Quest Item status on <ESC> to cancel
      const next = (): void =>
        who.pickThen(
          (picked) => {
            if (!picked) return;
            if (picked.thing) toggle(who, picked.thing);
            else who.tellCliloc(1074769); // An item must be in your backpack (and not in a container within) to be toggled as a quest item.
            next();
          },
          undefined,
          { ground: false },
        );
      next();
    }

    /** One's own menu has "Toggle Quest Item". */
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!viewer.is(target) || viewer.dead || !viewer.isPlayer) return [];
      return [{ cliloc: 6169, range: 0, run: () => toggling(viewer) }]; // Toggle Quest Item
    }

    // ---- the rules of quest items ----

    const NOT_HERE =
      'An item must be in your backpack (and not in a container within) to be toggled as a quest item.'; // 1074769
    const NOT_TO_OTHERS =
      'You can only drop quest items into the top-most level of your backpack while you still need them for your quest.'; // 1049343
    forbid('drop', (by, thing) => (thing.questItem && !by.isStaff ? NOT_HERE : undefined));
    forbid('put', (by, { thing, into }) => {
      if (!thing.questItem || by.isStaff) return undefined;
      if (!('graphic' in into)) return NOT_TO_OTHERS;
      const pack = by.pack;
      if (!pack) return NOT_HERE;
      // Into the pack itself, or onto something lying at its top (where it goes in beside it).
      if (into.serial === pack.serial) return undefined;
      return !into.isContainer && into.container?.serial === pack.serial ? undefined : NOT_HERE;
    });
    forbid('trade', (by, { thing }) =>
      thing?.questItem && !by.isStaff ? NOT_TO_OTHERS : undefined,
    );
    forbid('use', (by, thing) => (thing.questItem && !by.isStaff ? true : undefined));
    // Put on, it is a quest item no more.
    onGearChange((who) => {
      for (const { thing } of who.worn()) {
        if (!thing.questItem) continue;
        const key = markedFor(thing);
        unmark(thing);
        who.tellCliloc(1074769); // An item must be in your backpack (and not in a container within) to be toggled as a quest item.
        if (key) refreshObtained(who, key);
      }
    });

    // ---- timed objectives: a second at a time while their owner is in the game ----

    every(1, () => {
      for (const who of shard.players()) {
        const list = held(who);
        if (list.length === 0) continue;
        const failing: { key: string; index: number }[] = [];
        let changed = false;
        const next = structuredClone(list);
        for (const q of next) {
          const def = defOf(q.key);
          if (!def) continue;
          def.objectives.forEach((o, i) => {
            const s = q.objectives[i];
            if (!s || secondsOf(o) <= 0 || isFailed(s)) return;
            if ((s.seconds ?? 0) > 0) {
              s.seconds = (s.seconds ?? 0) - 1;
              changed = true;
            } else if (!isDone(o, s)) failing.push({ key: q.key, index: i });
          });
        }
        if (changed) who.save('mlQuests', next);
        for (const { key, index } of failing) {
          who.tellCliloc(1072258); // You failed to complete an objective in time!
          fail(who, key, index);
        }
        escortsGone(who);
      }
    });

    // ---- escorts (escorts.ts tells of the quest's escort) ----

    const escortIndex = (def: MlQuestDef, q: HeldState): number =>
      def.objectives.findIndex(
        (o, i) => o.kind === 'escort' && !isDone(o, q.objectives[i]) && !isFailed(q.objectives[i]),
      );
    const escortQuest = (who: Being, escort: Being): HeldState | undefined =>
      held(who).find((q) => !q.item && q.giverSerial === escort.serial);
    function failEscort(who: Being, key: string): void {
      const def = defOf(key);
      const q = find(who, key);
      const index = def && q ? escortIndex(def, q) : -1;
      if (index < 0) return;
      who.tellCliloc(1071194); // You have failed your escort quest…
      who.sound(RESIGN_SOUND);
      fail(who, key, index);
    }
    /** A quest whose escort is gone from the world before it is done is put away. */
    function escortsGone(who: Being): void {
      for (const q of held(who)) {
        const def = defOf(q.key);
        if (!def || q.item || q.giverSerial === undefined || questDone(def, q.objectives)) continue;
        if (!def.objectives.some((o) => o.kind === 'escort')) continue;
        if (creatureOf(q.giverSerial)) continue;
        failEscort(who, q.key);
        removeQuest(who, q.key, false, false);
      }
    }
    /** One who dies loses their escort, which is gone three seconds later. */
    function escortDies(victim: Being): void {
      const escort = escorts()?.escortOf(victim);
      if (!escort || !escortQuest(victim, escort)) return;
      after(3, () => {
        if (escort.gone) return;
        sayCliloc(escort, 500901); // Ack!  My escort has come to haunt me!
        const q = escortQuest(victim, escort);
        if (q) failEscort(victim, q.key);
        escort.remove();
      });
    }

    function escortArrived(escort: Creature, escorter: Being): void {
      const q = escortQuest(escorter, escort);
      const def = q && defOf(q.key);
      if (!q || !def) return;
      const index = escortIndex(def, q);
      const o = def.objectives[index];
      if (!o || o.kind !== 'escort') return;
      setProgress(escorter, q.key, index, 1);
      const now = find(escorter, q.key);
      if (!now || !questDone(def, now.objectives)) return;
      escorter.tellCliloc(1046258, undefined, { hue: 0x23 }); // Your quest is complete.
      if (anyItemRewards(def)) showQuest(escorter, q.key, 'rewards', undefined, false, true);
      else giveRewards(escorter, q.key, undefined, true);
      use<{ awardFame(who: Being, offset: number, tell?: boolean): void }>('fame')?.awardFame(
        escorter,
        o.fame ?? 10,
        true,
      );
      use<{ compassion(who: Being, prisoner: boolean, quest?: { amount: number }): void }>(
        'virtues',
      )?.compassion(escorter, false, { amount: o.compassion ?? 200 });
    }
    function escortLost(escort: Creature, escorter: Being | undefined): void {
      const q = escorter && escortQuest(escorter, escort);
      if (escorter && q) failEscort(escorter, q.key);
    }
    function escortAbandoned(escort: Creature, by: Being): void {
      const q = escortQuest(by, escort);
      if (q) failEscort(by, q.key);
    }

    // ---- quizzes (QAndAGump) ----

    function ask(who: Being, key: string): void {
      const def = defOf(key);
      const q = find(who, key);
      const index = def?.objectives.findIndex((o) => o.kind === 'questions') ?? -1;
      if (!def || !q || index < 0) return;
      const o = def.objectives[index] as QuestionsObjective;
      const s = q.objectives[index]!;
      const answered = s.answered ?? [];
      const open = o.questions.map((_, i) => i).filter((i) => !answered.includes(i));
      if (open.length === 0) return;
      const asking =
        s.asking !== undefined && open.includes(s.asking)
          ? s.asking
          : open[Math.floor(Math.random() * open.length)]!;
      writeQuest(who, key, (one) => void (one.objectives[index]!.asking = asking));
      const entry = o.questions[asking]!;
      const answer = entry.answers[Math.floor(Math.random() * entry.answers.length)];
      const choices: { text: Message; right: boolean }[] = entry.wrong.map((text) => ({
        text,
        right: false,
      }));
      choices.splice(Math.floor(Math.random() * (choices.length + 1)), 0, {
        text: answer ?? '',
        right: true,
      });
      questionWindow({ question: entry.question, choices }).showThen(who, (reply) => {
        if (!reply || !find(who, key)) return;
        if (reply.pressed === 'right') {
          writeQuest(who, key, (one) => {
            const mine = one.objectives[index]!;
            mine.answered = [...(mine.answered ?? []), asking];
            delete mine.asking;
          });
          setProgress(who, key, index, find(who, key)!.objectives[index]!.progress + 1);
          const now = find(who, key);
          if (now && questDone(def, now.objectives)) showComplete(who, key, undefined);
          else ask(who, key);
        } else {
          showQuest(who, key, 'failed');
          resign(who, key, false);
        }
      });
    }

    // ---- logging in and out ----

    onLogin((who) => {
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      // What is marked for a quest no longer held (resigned while away, by staff) is put right.
      const keys = new Set(held(who).map((q) => q.key));
      for (const thing of who.pack?.contents() ?? []) {
        const key = markedFor(thing);
        if (key === undefined || keys.has(key)) continue;
        if (thing.data['mlDelivery'] === true) thing.remove();
        else unmark(thing);
      }
      for (const key of keys) refreshObtained(who, key);
    });
    onLogout((who) => {
      views.delete(who.serial);
      lastSpot.delete(who.serial);
    });

    // ---- the quest button (0xD7, 0x32) ----

    function questButton(who: Being): void {
      if (!who.isPlayer) return;
      showLog(who);
    }

    // ---- for staff ----

    function heldQuest(
      saved: Readonly<Record<string, unknown>>,
      q: HeldState,
    ): HeldQuest | undefined {
      const def = defOf(q.key);
      if (!def) return undefined;
      return {
        key: q.key,
        def,
        giver: q.giver,
        objectives: def.objectives.map((o, i) => ({
          kind: o.kind,
          progress: Math.max(0, q.objectives[i]?.progress ?? 0),
          max: maxOf(o),
          seconds: secondsOf(o) > 0 ? (q.objectives[i]?.seconds ?? 0) : undefined,
          completed: isDone(o, q.objectives[i]),
          failed: isFailed(q.objectives[i]),
        })),
        completed: questDone(def, q.objectives),
        failed: questFailed(def, q.objectives),
      };
    }

    /** What the panel shows of a character's quests, from what is saved with them, in the game or not. */
    function describe(saved: Readonly<Record<string, unknown>>): unknown {
      return {
        held: heldOf(saved).flatMap((q) => {
          const one = heldQuest(saved, q);
          return one
            ? [
                {
                  key: one.key,
                  title: titleText(one.def.title),
                  giver: one.giver ?? null,
                  chain: one.def.chain ?? null,
                  objectives: one.objectives.map((o) => ({ ...o, seconds: o.seconds ?? null })),
                  completed: one.completed,
                  failed: one.failed,
                },
              ]
            : [
                {
                  key: q.key,
                  title: q.key,
                  giver: q.giver ?? null,
                  chain: null,
                  objectives: [],
                  completed: false,
                  failed: false,
                  unknown: true,
                },
              ];
        }),
        chains: Object.entries(chainsOf(saved)).map(([chain, state]) => ({
          chain,
          quest: state.quest,
          giver: state.giver ?? null,
        })),
        waits: Object.entries(doneOf(saved)).map(([quest, record]) => ({
          quest,
          until: record.once || record.forever ? null : new Date(record.until).toISOString(),
          forever: record.once === true || record.forever === true,
          once: record.once === true,
        })),
        // The tiered quests (Stygian Abyss's Royal City), each with how many times it has been done.
        tiers: Object.entries(tiersDoneOf(saved)).map(([quest, done]) => ({ quest, done })),
        tieredQuests: [...tieredKeys()]
          .filter((key) => (ML_VARIANTS.get(key) ?? [key]).some((one) => defOf(one)))
          .sort(),
        quests: [...ML_QUESTS.keys()].filter((key) => defOf(key)).sort(),
        chainNames: [...ML_CHAINS.keys()].sort(),
      };
    }

    /** Staff set how many times someone has done a tiered quest (0 forgets it). */
    function staffTier(c: Character, key: string, done: number): { error: string } | string {
      if (!tieredKeys().has(key))
        return { error: `"${key}" is not one of a giver's tiered quests.` };
      if (!Number.isInteger(done) || done < 0 || done > 10_000)
        return { error: 'Say how many times, from 0 to 10000.' };
      const all = { ...tiersDoneOf(c.saved) };
      if (done === 0) delete all[key];
      else all[key] = done;
      c.save('mlTierQuests', Object.keys(all).length > 0 ? all : undefined);
      return `${c.name} has done "${key}" ${done} time${done === 1 ? '' : 's'}.`;
    }

    function status(): unknown {
      const players = shard
        .players()
        .flatMap((who) =>
          held(who).length > 0
            ? [{ serial: who.serial, name: who.name, quests: held(who).map((q) => q.key) }]
            : [],
        );
      // The givers standing in the world now, where the world's spawns put them: only the creatures
      // of the givers' kinds are looked at, once, not every creature in the world three times.
      let inWorld = 0;
      let escortsIn = 0;
      let escortsLed = 0;
      for (const one of engine.creaturesOfKind((kind) => ML_QUESTERS.has(kindKey(kind)))) {
        if (one.gone) continue;
        const quester = questerOf(one);
        if (!quester) continue;
        inWorld++;
        if (quester.escort !== true) continue;
        escortsIn++;
        if (one.masterSerial !== undefined) escortsLed++;
      }
      return {
        quests: [...ML_QUESTS.keys()].filter((key) => defOf(key)).length,
        tieredGivers: [...ML_QUESTERS.values()].filter((q) => q.tiers).length,
        chains: ML_CHAINS.size,
        givers: ML_QUESTERS.size,
        inWorld,
        // Of them, the escorts (the town escorts and the quests' own), and how many are being led now.
        escorts: escortsIn,
        escortsLed,
        starters: ML_STARTERS.size,
        players,
      };
    }

    function staffComplete(who: Being, key: string): void {
      const def = defOf(key);
      const q = find(who, key);
      if (!def || !q) return;
      writeQuest(who, key, (one) =>
        def.objectives.forEach((o, i) => void (one.objectives[i]!.progress = maxOf(o))),
      );
      who.tellCliloc(1046258, undefined, { hue: 0x23 }); // Your quest is complete.
      showQuest(who, key, 'complete');
      completed(who, def);
    }

    /** A character as staff change them: in the game (a Being), or what is saved of them while away. */
    interface Character {
      name: string;
      online: Being | undefined;
      saved: Readonly<Record<string, unknown>>;
      save(key: string, value: unknown): void;
    }

    /** Staff's changes to someone's quests. Words for staff, or what is wrong. */
    function staffQuest(
      c: Character,
      key: string,
      action: string,
      objective?: number,
      progress?: number,
    ): { error: string } | string {
      const def = defOf(key);
      if (!def) return { error: `There is no quest "${key}" in this era.` };
      const list = heldOf(c.saved);
      const q = list.find((one) => one.key === key);
      const who = c.online;
      switch (action) {
        case 'start': {
          if (q) return { error: `${c.name} holds "${key}" already.` };
          if (who) {
            if (!accept(who, key, undefined, true))
              return {
                error: `"${key}" could not be begun: ${who.name}'s pack has no room for what it needs.`,
              };
            return `${c.name} holds "${key}".`;
          }
          if (def.objectives.some((o) => o.kind === 'deliver' || o.kind === 'escort'))
            return {
              error: `"${key}" makes things in the pack or sets an escort going: begin it while ${c.name} is in the game.`,
            };
          c.save('mlQuests', [
            ...list,
            { key, objectives: freshObjectives(def) } satisfies HeldState,
          ]);
          return `${c.name} holds "${key}".`;
        }
        case 'complete':
          if (!q) return { error: `${c.name} does not hold "${key}".` };
          if (who) staffComplete(who, key);
          else
            c.save(
              'mlQuests',
              list.map((one) =>
                one.key === key
                  ? {
                      ...one,
                      objectives: def.objectives.map((o, i) => ({
                        ...one.objectives[i],
                        progress: maxOf(o),
                      })),
                    }
                  : one,
              ),
            );
          return `"${key}" is done: ${c.name} collects its rewards from its giver.`;
        case 'resign':
          if (!q) return { error: `${c.name} does not hold "${key}".` };
          if (who) resign(who, key, false);
          else {
            const rest = list.filter((one) => one.key !== key);
            c.save('mlQuests', rest.length > 0 ? rest : undefined);
            if (def.chain) {
              const chains = { ...chainsOf(c.saved) };
              if (firstOfChain(def)) delete chains[def.chain];
              else
                chains[def.chain] = {
                  quest: key,
                  ...(q.giver && !q.item ? { giver: q.giver } : {}),
                };
              c.save('mlQuestChains', Object.keys(chains).length > 0 ? chains : undefined);
            }
          }
          return `${c.name} has resigned "${key}".`;
        case 'set': {
          if (!q) return { error: `${c.name} does not hold "${key}".` };
          const o = objective !== undefined ? def.objectives[objective] : undefined;
          if (!o || objective === undefined)
            return {
              error: `"${key}" has no objective ${objective}: it has ${def.objectives.length}, counted from 0.`,
            };
          if (progress === undefined || !Number.isFinite(progress))
            return { error: 'Say the progress.' };
          const value = Math.max(-1, Math.min(maxOf(o), Math.round(progress)));
          if (who) setProgress(who, key, objective, value);
          else
            c.save(
              'mlQuests',
              list.map((one) =>
                one.key === key
                  ? {
                      ...one,
                      objectives: one.objectives.map((s, i) =>
                        i === objective ? { ...s, progress: value } : s,
                      ),
                    }
                  : one,
              ),
            );
          return `${c.name}'s "${key}", objective ${objective}: ${value === -1 ? 'failed' : `${value} of ${maxOf(o)}`}.`;
        }
      }
      return { error: '"action" must be start, complete, resign or set.' };
    }

    function staffWait(c: Character, key: string | undefined): string {
      const done = { ...doneOf(c.saved) };
      if (key === undefined) {
        c.save('mlQuestsDone', undefined);
        return `${c.name} may take every quest again.`;
      }
      const had = key in done;
      delete done[key];
      c.save('mlQuestsDone', Object.keys(done).length > 0 ? done : undefined);
      return had
        ? `${c.name} may take "${key}" again.`
        : `${c.name} was not waiting to take "${key}".`;
    }

    function staffChain(
      c: Character,
      name: string,
      remove: boolean,
      quest?: string,
      giver?: string,
    ): { error: string } | string {
      const quests = ML_CHAINS.get(name);
      if (!quests) return { error: `There is no chain "${name}".` };
      const chains = { ...chainsOf(c.saved) };
      if (remove) {
        const had = name in chains;
        delete chains[name];
        c.save('mlQuestChains', Object.keys(chains).length > 0 ? chains : undefined);
        return had ? `${c.name} may begin "${name}" afresh.` : `${c.name} had not begun "${name}".`;
      }
      if (!quest || !quests.includes(quest) || quest === quests[0])
        return {
          error: `Say which of "${name}"'s quests after its first it is to be taken up at: ${quests.slice(1).join(', ')}.`,
        };
      chains[name] = { quest, ...(giver ? { giver: kindKey(giver) } : {}) };
      c.save('mlQuestChains', chains);
      return `${c.name}'s "${name}" is taken up again at "${quest}".`;
    }

    command('mlquest', {
      access: 'gm',
      usage: 'mlquest [start <quest> | complete [quest] | reset]',
      help: "shows the Mondain's Legacy quests of a player you pick; start gives them one, complete finishes one (or all they hold), reset takes them all away with their chains and waits",
      async run(by, args) {
        const picked = await by.pick('Whose quests?', { ground: false });
        const who = picked?.being;
        if (!who?.isPlayer) return by.tell('That is not a player.');
        const c: Character = {
          name: who.name,
          online: who,
          saved: who.saved,
          save: (k, v) => who.save(k, v),
        };
        const verb = args[0];
        const named = args.slice(1).join(' ').trim().toLowerCase();
        if (verb === 'start') {
          if (!named) return by.tell('Say which quest: [mlquest start <quest>.');
          const said = staffQuest(c, named, 'start');
          return by.tell(typeof said === 'string' ? said : said.error);
        }
        if (verb === 'complete') {
          const keys = named ? [named] : held(who).map((q) => q.key);
          if (keys.length === 0) return by.tell(`${who.name} holds no quest.`);
          for (const key of keys) {
            const said = staffQuest(c, key, 'complete');
            by.tell(typeof said === 'string' ? said : said.error);
          }
          return;
        }
        if (verb === 'reset') {
          for (const q of held(who)) removeQuest(who, q.key, true, false);
          for (const thing of who.pack?.contents() ?? [])
            if (markedFor(thing) !== undefined) {
              if (thing.data['mlDelivery'] === true) thing.remove();
              else unmark(thing);
            }
          who.save('mlQuestChains', undefined);
          who.save('mlQuestsDone', undefined);
          who.save('mlTierQuests', undefined);
          return by.tell(
            `${who.name} holds no quest now, has begun no chain, has done no tiered quest, and may take every quest again.`,
          );
        }
        const list = held(who);
        by.tell(
          list.length > 0
            ? `${who.name} holds: ${list
                .map((q) => {
                  const one = heldQuest(who.saved, q);
                  return one
                    ? `${q.key} (${one.objectives.map((o) => (o.failed ? 'failed' : `${o.progress}/${o.max}`)).join(', ')}${one.completed ? ', done' : ''})`
                    : q.key;
                })
                .join('; ')}.`
            : `${who.name} holds no quest.`,
        );
        const chains = Object.entries(chainsOf(who.saved));
        if (chains.length > 0)
          by.tell(
            `Chains begun: ${chains.map(([name, s]) => `${name} at ${s.quest}`).join(', ')}.`,
          );
        const waits = Object.keys(doneOf(who.saved));
        if (waits.length > 0) by.tell(`Remembered: ${waits.join(', ')}.`);
      },
    });

    // ---- tooltips ----

    function tooltip(thing: Thing): TooltipLine[] {
      const lines: TooltipLine[] = [];
      const starter = thing.kind ? starterOf(thing) : undefined;
      if (starter) track(thing);
      if (starter?.lifespan) {
        const left = Number(thing.data['mlLifespan'] ?? starter.lifespan);
        lines.push({ cliloc: 1072517, args: String(Math.max(0, left)) }); // Lifespan: ~1_val~ seconds
      }
      if (thing.questItem || starter) lines.push({ cliloc: 1072351 }); // Quest Item
      return lines;
    }
    const beingTooltip = (who: Being): TooltipLine[] =>
      questerOf(who) ? [{ cliloc: 1072269 }] : []; // Quest Giver

    const characterOf = (
      serial: number,
      name: string,
      saved: Readonly<Record<string, unknown>>,
      save: (props: Record<string, unknown>) => void,
    ): Character => {
      const online = shard.being(serial);
      if (online?.isPlayer)
        return { name, online, saved: online.saved, save: (k, v) => online.save(k, v) };
      let now: Record<string, unknown> = { ...saved };
      return {
        name,
        online: undefined,
        get saved() {
          return now;
        },
        save(k, v) {
          now = { ...now };
          if (v === undefined) delete now[k];
          else now[k] = v;
          save(now);
        },
      };
    };

    provide('ml-quests', {
      held: (who: Being) =>
        held(who).flatMap((q) => {
          const one = heldQuest(who.saved, q);
          return one ? [one] : [];
        }),
      holds: (who: Being, key: string) => find(who, key) !== undefined,
      done: (who: Being, key: string) => key in doneOf(who.saved),
      forget: (who: Being, key: string) => {
        if (!(key in doneOf(who.saved))) return false;
        writeDone(who, (done) => void delete done[key]);
        return true;
      },
      offer: (who: Being, key: string, giver?: Being | Thing) => offer(who, key, refOf(giver)),
      /** A quest given up for someone, as its Resign button does (a bounty hunter's whose binding pole is gone). */
      resign: (who: Being, key: string) => resign(who, key, false),
      progress: (who: Being, key: string, objective: number, progress: number) =>
        setProgress(who, key, objective, progress),
      reward: (who: Being, key: string, giver?: Being) => {
        const def = defOf(key);
        const q = find(who, key);
        if (!def || !q || !questDone(def, q.objectives) || !mayComplete(who, def)) return false;
        giveRewards(who, key, refOf(giver), true);
        return true;
      },
      ask,
      toggle,
      claim,
      onRewarded: (name: string, listener: (who: Being, key: string) => void) =>
        void ML_REWARDED.set(name, listener),
      questButton,
      // The rest of the game's, and the panel's.
      menu,
      tooltip,
      beingTooltip,
      escortArrived,
      escortLost,
      escortAbandoned,
      status,
      describe,
      /** Staff's changes, by a character's serial, name and what is saved of them (and how to save it, for one not in the game). */
      staffQuest: (
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { quest: string; action: string; objective?: number; progress?: number },
      ) =>
        staffQuest(
          characterOf(serial, name, saved, save),
          change.quest,
          change.action,
          change.objective,
          change.progress,
        ),
      staffTier: (
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { quest: string; done: number },
      ) => staffTier(characterOf(serial, name, saved, save), change.quest, change.done),
      tiersDone: (who: Being) => ({ ...tiersDoneOf(who.saved) }),
      staffWait: (
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        quest?: string,
      ) => staffWait(characterOf(serial, name, saved, save), quest),
      staffChain: (
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { chain: string; remove?: boolean; quest?: string; giver?: string },
      ) =>
        staffChain(
          characterOf(serial, name, saved, save),
          change.chain,
          change.remove === true,
          change.quest,
          change.giver,
        ),
    } satisfies MlQuests & Record<string, unknown>);
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's quests: givers and starting items, up to ten quests held, chains, slay, obtain, deliver, escort and timed objectives, quest items, rewards and restart delays; the quest window and the quest button.",
  },
);
