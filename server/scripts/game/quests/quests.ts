import { system, type Being, type CanvasPart, type Thing } from '@uojs/server/scripting';
import {
  QUEST_COLOURS,
  offerAccepted,
  previews,
  questConversation,
  questCount,
  questItemInfo,
  questLog,
  questLogUpdated,
  questOffer,
  questWords,
  quitChosen,
  quitConfirm,
  windowKind,
  type Answer,
  type QuestLogPage,
  type QuitChoice,
  type Sheet,
  type SlotPress,
} from '../_ui/index.ts';
import {
  QUESTS,
  QUEST_LOG_MESSAGE_SLOT,
  QUEST_LOG_PROGRESS_SLOT,
  type Gathering,
  type ItemInfo,
  type Message,
  type Objective,
  type ObjectiveDef,
  type ObjectiveView,
  type Quest,
  type QuestDef,
  type Quester,
  type Quests,
} from './_quests.ts';

/**
 * The quest engine of these eras (quests, their objectives and
 * conversations, questers, quest items and the quest regions), on which the
 * game's quests are written: the Summoning in Doom,
 * Uzeraan's Turmoil, Dark Tides, the Witch Apprentice, the Collector, the
 * Solen quests, and Samurai Empire's Haochi's Trials and Emino's Undertaking. A quest line describes itself with `quest` (_quests.ts).
 *
 * A player is on one quest at a time. A quester offers it in the offer
 * window ("I accept!" / "No thanks, I decline."); once accepted, the quest
 * goes by conversations (the "Conversation Event" window, read with its
 * button) and objectives (the Quest Log, with each objective's message and
 * how far along it is, newest first, a page each), with a picture of what is
 * wanted beside them where there is one. A new objective shows the "Quest
 * Log Updated" button. Twice a second the quest's objectives are asked how
 * they stand; a creature the player kills is told to them.
 *
 * The player's own menu has View Quest Log, Quest Conversation and Cancel
 * Quest; a quester's has Talk. The client's quest button opens the log too.
 * Cancelling asks first, in a window of its own. A quest done (or, for one that
 * may never be taken again, cancelled) is not offered again until its
 * restart delay is up. Items of a quest still needed may go only into the
 * top of the player's pack (1049343) and not to anyone else (1049344), and
 * stay with them when they die. A quest may mark a creature as free to set
 * upon a young player for its sake.
 *
 * All of it is saved with the player: the quest, its conversations and
 * objectives and what each keeps, and when each quest done may be taken
 * again. Staff see and end a player's quest with "[quest".
 *
 * Quests are kept by name, so no list of quest types is needed to save
 * them. The client's quest button (0xD7, 0x32) did nothing in these eras;
 * here it opens the log, as the menu's entry does.
 * Offered as "quests".
 */

interface ObjState {
  key: string;
  progress: number;
  done: boolean;
  read: boolean;
  data: Record<string, unknown>;
}
interface QuestState {
  key: string;
  data: Record<string, unknown>;
  objectives: ObjState[];
  conversations: { key: string; read: boolean }[];
}

/** The window kinds, one of each open at a time. */
const OFFER = windowKind(0x51, import.meta.url, 'the quest offer'),
  CANCEL = windowKind(0x52, import.meta.url, 'cancelling a quest'),
  UPDATED = windowKind(0x53, import.meta.url, 'Quest Log Updated'),
  OBJECTIVES = windowKind(0x54, import.meta.url, 'the quest log'),
  CONVERSATIONS = windowKind(0x55, import.meta.url, 'the quest conversations'),
  INFO = windowKind(0x56, import.meta.url, 'the pictures of what a quest wants');

// ---- the windows, each drawn from plain data ----

/** The offer of a quest (QuestOfferGump): its name, what it offers, its picture. */
interface OfferView {
  name: Message;
  offer: Message;
  picture: number;
}
const offerWindow = (view: OfferView) => questOffer({ kind: OFFER, ...view });

/** The quest log (QuestObjectivesGump): a page each objective, the newest first. */
const logWindow = (pages: readonly QuestLogPage<SlotPress>[]) =>
  questLog<SlotPress>({ kind: OBJECTIVES, closable: false, pages });

/** The conversations (QuestConversationsGump): a page each, the newest first. */
const conversationsSheet = (pages: readonly Message[]) =>
  questConversation({ kind: CONVERSATIONS, closable: false, pages });

/** The "Quest Log Updated" button (QuestLogUpdatedGump). */
const updatedWindow = () => questLogUpdated({ kind: UPDATED, closable: true });

/** The pictures of what is wanted (QuestItemInfoGump). */
const infoSheet = (items: readonly ItemInfo[]) =>
  questItemInfo({ kind: INFO, closable: true, items });

/** What the window asking to cancel a quest says: a quest that teaches the game asks in other words. */
interface CancelView {
  tutorial: boolean;
  name: Message;
  /** Whether it may be taken again after it is given up. */
  restartable: boolean;
}
const QUIT: readonly QuitChoice[] = [
  { name: 'quit', cliloc: 1049005, y: 175, on: true }, // Yes, I really want to quit!
  { name: 'stay', cliloc: 1049006, y: 210 }, // No, I don't want to quit.
];
const { white: WHITE, darkGreen: DARK_GREEN } = QUEST_COLOURS;
/** Cancelling a quest (QuestCancelGump). */
function cancelWindow(view: CancelView): Sheet<'okay'> {
  const body: CanvasPart[] = view.tutorial
    ? [{ x: 25, y: 55, cliloc: 1060836, width: 300, height: 120, color: WHITE }] // This quest will give you valuable information, skills and equipment...
    : [
        { x: 25, y: 60, cliloc: 1049001, width: 300, height: 20, color: WHITE }, // You have chosen to abort your quest:
        { x: 25, y: 81, picture: 0x25e7 },
        questWords(48, 80, 280, 20, view.name, DARK_GREEN),
        { x: 25, y: 120, cliloc: 1049002, width: 280, height: 20, color: WHITE }, // Can this quest be restarted after quitting?
        { x: 25, y: 141, picture: 0x25e7 },
        {
          x: 48,
          y: 140,
          cliloc: view.restartable ? 1049016 : 1049017,
          width: 280,
          height: 20,
          color: DARK_GREEN & 0x7fff,
        }, // Yes / No
      ];
  return quitConfirm({ kind: CANCEL, body, choices: QUIT });
}

const SUMMONING: OfferView = { name: 1050025, offer: 1050020, picture: 0x15b5 }; // The Summoning
const ABOUT = 'The quest engine of the eras before Mondain’s Legacy';
previews(
  'quest offer',
  {
    'the Summoning': {
      draw: () => offerWindow(SUMMONING),
      leads: { okay: { window: 'quest conversation', preview: 'one' } },
    },
    "a quest line's own words": () =>
      offerWindow({
        name: 'The Solen Matriarch',
        offer: 'Help the <I>colony</I>, and it will remember you.',
        picture: 0x15c9,
      }),
  },
  { description: `${ABOUT}: a quester offers a quest.`, file: import.meta.url },
);
previews(
  'quest conversation',
  {
    one: () => conversationsSheet([1050027]),
    three: () => conversationsSheet([1054073, 'Splendid! Gather <B>fungus</B>.', 1054061]),
  },
  {
    description: `${ABOUT}: what is said on a quest, the newest first, a page each.`,
    file: import.meta.url,
  },
);
previews(
  'quest log',
  {
    'in progress': () => logWindow([{ message: 1050026, progress: 1049078 }]),
    "a quest line's count": () =>
      logWindow([
        {
          message: 1050028,
          progress: questCount({ heading: 1050019, count: 300, of: 1000, hue: 100 }),
        },
        { message: 1050026, progress: 1049077 },
      ]),
  },
  {
    description: `${ABOUT}: the objectives, the newest first, a page each, with how each is coming along.`,
    file: import.meta.url,
  },
);
previews(
  'quest log updated',
  {
    button: {
      draw: updatedWindow,
      leads: { log: { window: 'quest log', preview: 'in progress' } },
    },
  },
  { description: `${ABOUT}: a new objective given.`, file: import.meta.url },
);
previews(
  'quest item info',
  {
    two: () =>
      infoSheet([
        { name: 1015016, item: 0xf88 }, // Nightshade
        { name: 'Zoogi fungus', item: 0x26b7 },
      ]),
  },
  { description: `${ABOUT}: pictures of what is wanted.`, file: import.meta.url },
);
previews(
  'quest cancel',
  {
    'may be restarted': () => cancelWindow({ tutorial: false, name: 1050025, restartable: true }),
    'never again': () =>
      cancelWindow({ tutorial: false, name: 'The Solen Matriarch', restartable: false }),
    'a quest that teaches': () =>
      cancelWindow({ tutorial: true, name: 1049019, restartable: true }),
  },
  { description: `${ABOUT}: whether to give a quest up.`, file: import.meta.url },
);
const FOREVER = Number.MAX_SAFE_INTEGER;
const corpseAt = (
  shard: { thingsAt(spot: { map: number; x: number; y: number; z: number }): Thing[] },
  victim: Being,
): Thing | undefined =>
  shard
    .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
    .filter((thing) => thing.graphic === 0x2006)
    .at(-1);

export default system(
  'quests',
  ({
    engine,
    shard,
    provide,
    use,
    every,
    onDeath,
    onArrive,
    forbid,
    command,
    onLogin,
    onLogout,
  }) => {
    const defOf = (key: string): QuestDef | undefined => {
      const def = QUESTS.get(key);
      if (!def) return undefined;
      if (def.since && !engine.era.atLeast(def.since)) return undefined;
      if (def.until && engine.era.atLeast(def.until)) return undefined;
      return def;
    };
    const stateOf = (who: Being): QuestState | undefined =>
      who.saved['quest'] as QuestState | undefined;
    const write = (who: Being, change: (state: QuestState) => void): void => {
      const now = stateOf(who);
      if (!now) return;
      const copy: QuestState = structuredClone(now);
      change(copy);
      who.save('quest', copy);
    };

    // ---- the windows open, so that one of a kind may be closed (CloseGump) ----
    const open = new Map<number, Map<number, () => void>>();
    const offering = new Set<number>();
    function showWindow<T>(
      who: Being,
      sheet: Sheet<T>,
      then: (answer: Answer<T> | undefined) => void,
    ): void {
      const kind = sheet.options.kind ?? 0;
      const mine = open.get(who.serial) ?? new Map<number, () => void>();
      open.set(who.serial, mine);
      const close = sheet.showThen(who, (answer) => {
        if (mine.get(kind) === close) mine.delete(kind);
        then(answer);
      });
      mine.set(kind, close);
    }
    const closeWindow = (who: Being, kind: number): void => {
      const close = open.get(who.serial)?.get(kind);
      open.get(who.serial)?.delete(kind);
      close?.();
    };
    onLogout((who) => {
      open.delete(who.serial);
      offering.delete(who.serial);
      lastSpot.delete(who.serial);
    });

    // ---- handles ----

    const ended = new WeakMap<Quest, QuestState>();

    function handle(who: Being): Quest | undefined {
      const state = stateOf(who);
      const def = state && defOf(state.key);
      if (!state || !def) return undefined;
      const key = state.key;
      // Once ended, the quest is still read as it was, for what its ending does (cancelling reads the objectives after the quest is cleared).
      const live = (): QuestState | undefined =>
        stateOf(who)?.key === key ? stateOf(who) : ended.get(q);
      const q: Quest = {
        key,
        def,
        who,
        get data() {
          return live()?.data ?? {};
        },
        set(name, value) {
          write(who, (s) => {
            if (value === undefined) delete s.data[name];
            else s.data[name] = value;
          });
        },
        get objectives() {
          return (live()?.objectives ?? []).map((_o, i) => objective(q, i));
        },
        get conversations() {
          return live()?.conversations ?? [];
        },
        get current() {
          return stateOf(who)?.key === key;
        },
        find(name) {
          const list = live()?.objectives ?? [];
          for (let i = list.length - 1; i >= 0; i--)
            if (list[i]!.key === name) return objective(q, i);
          return undefined;
        },
        inProgress(name) {
          const o = q.find(name);
          return o !== undefined && !o.completed;
        },
        addConversation: (name) => addConversation(q, name),
        addObjective: (name, data) => addObjective(q, name, data),
        showLog: () => showLog(q),
        showConversations: () => showConversations(q),
        showLogUpdated: () => showLogUpdated(q),
        beginCancel: () => beginCancel(q),
        cancel: () => endQuest(q, false),
        complete: () => endQuest(q, true),
      };
      return q;
    }

    function objective(q: Quest, index: number): Objective {
      const st = (): ObjState | undefined =>
        stateOf(q.who)?.key === q.key
          ? stateOf(q.who)?.objectives[index]
          : ended.get(q)?.objectives[index];
      const def = (): ObjectiveDef | undefined => q.def.objectives[st()?.key ?? ''];
      const o: Objective = {
        get key() {
          return st()?.key ?? '';
        },
        quest: q,
        get progress() {
          return st()?.progress ?? 0;
        },
        get max() {
          const max = def()?.max;
          return typeof max === 'function' ? max(o) : (max ?? 1);
        },
        get completed() {
          const d = def();
          return d?.completed ? d.completed(o) : o.progress >= o.max;
        },
        get read() {
          return st()?.read ?? false;
        },
        get data() {
          return st()?.data ?? {};
        },
        set(name, value) {
          write(q.who, (s) => {
            const one = s.objectives[index];
            if (!one) return;
            if (value === undefined) delete one.data[name];
            else one.data[name] = value;
          });
        },
        setProgress(progress) {
          write(q.who, (s) => {
            const one = s.objectives[index];
            if (one) one.progress = Math.max(0, Math.round(progress));
          });
          o.recheck();
        },
        complete() {
          o.setProgress(o.max);
        },
        recheck() {
          const one = st();
          if (!one || one.done || !o.completed) return;
          write(q.who, (s) => {
            const mine = s.objectives[index];
            if (mine) mine.done = true;
          });
          engine.attempt(`quest ${q.key}, objective ${one.key} completed`, () =>
            def()?.onComplete?.(o),
          );
        },
      };
      return o;
    }

    const messageOf = <T>(message: Message | ((x: T) => Message), x: T): Message =>
      typeof message === 'function' ? message(x) : message;
    /** An objective as plain data, for the log's places a quest line draws in. */
    const viewOf = (o: Objective): ObjectiveView => ({
      key: o.key,
      progress: o.progress,
      max: o.max,
      completed: o.completed,
      read: o.read,
      data: o.data,
      quest: { key: o.quest.key, data: o.quest.data },
    });

    // ---- what happens on a quest (QuestSystem) ----

    function addConversation(q: Quest, name: string): void {
      const conv = q.def.conversations[name];
      if (!conv || !q.current) return;
      const logged = conv.logged !== false;
      if (logged) write(q.who, (s) => void s.conversations.push({ key: name, read: false }));
      closeWindow(q.who, INFO);
      closeWindow(q.who, OBJECTIVES);
      closeWindow(q.who, CONVERSATIONS);
      conversationsWindow(q, logged ? q.conversations.map((c) => c.key) : [name], !logged);
      if (conv.info) infoWindow(q.who, conv.info);
    }

    function addObjective(q: Quest, name: string, data: Record<string, unknown> = {}): Objective {
      write(
        q.who,
        (s) =>
          void s.objectives.push({
            key: name,
            progress: 0,
            done: false,
            read: false,
            data: { ...data },
          }),
      );
      const o = objective(q, (stateOf(q.who)?.objectives.length ?? 1) - 1);
      showLogUpdated(q);
      return o;
    }

    function endQuest(q: Quest, completed: boolean): void {
      if (!q.current) return;
      const who = q.who;
      ended.set(q, stateOf(who)!);
      if (completed) engine.attempt(`quest ${q.key}, completing`, () => q.def.onComplete?.(q));
      who.save('quest', undefined);
      for (const kind of [OBJECTIVES, CONVERSATIONS, INFO, UPDATED, CANCEL]) closeWindow(who, kind);
      who.pointAt();
      const delay = q.def.restartDelay;
      if ((completed && delay > 0) || (!completed && delay === Infinity)) {
        const done = { ...((who.saved['questsDone'] as Record<string, number> | undefined) ?? {}) };
        done[q.key] = delay === Infinity ? FOREVER : Date.now() + delay * 1000;
        who.save('questsDone', done);
      }
      shard.emit(completed ? 'completed' : 'cancelled', { ...engine.describe(who), quest: q.key });
      if (!completed) engine.attempt(`quest ${q.key}, cancelled`, () => q.def.onCancel?.(q));
    }

    function canOffer(who: Being, key: string): { ok: boolean; restarting: boolean } {
      const def = defOf(key);
      if (!def || !who.isPlayer || offering.has(who.serial))
        return { ok: false, restarting: false };
      if (
        def.canOffer &&
        engine.attempt(`quest ${key}, may it be offered`, () => def.canOffer!(who)) !== true
      )
        return { ok: false, restarting: false };
      const done = (who.saved['questsDone'] as Record<string, number> | undefined) ?? {};
      const until = done[key];
      if (until !== undefined) {
        if (Date.now() < until) return { ok: false, restarting: true };
        const rest = { ...done };
        delete rest[key];
        who.save('questsDone', rest);
      }
      return { ok: true, restarting: false };
    }

    function offer(who: Being, key: string, data: Record<string, unknown> = {}): boolean {
      const def = defOf(key);
      if (!def || stateOf(who) || !canOffer(who, key).ok) return false;
      offering.add(who.serial);
      const picture = typeof def.picture === 'function' ? def.picture(who) : def.picture;
      const offered = typeof def.offer === 'function' ? def.offer(who, data) : def.offer;
      showWindow(who, offerWindow({ name: def.name, offer: offered, picture }), (answer) => {
        offering.delete(who.serial);
        if (answer?.pressed !== 'okay') return;
        if (offerAccepted(answer)) accept(who, key, data);
        else {
          who.tellCliloc(1049018); // You have declined the Quest.
          engine.attempt(`quest ${key}, declined`, () => def.onDecline?.(who, data));
        }
      });
      return true;
    }

    function accept(who: Being, key: string, data: Record<string, unknown>): void {
      if (stateOf(who) || !defOf(key)) return;
      who.save('quest', {
        key,
        data: { ...data },
        objectives: [],
        conversations: [],
      } satisfies QuestState);
      who.tellCliloc(1049019); // You have accepted the Quest.
      shard.emit('accepted', { ...engine.describe(who), quest: key });
      const q = handle(who);
      if (q) engine.attempt(`quest ${key}, accepted`, () => q.def.onAccept?.(q));
    }

    // ---- the windows ----

    function showLogUpdated(q: Quest): void {
      closeWindow(q.who, UPDATED);
      showWindow(q.who, updatedWindow(), (answer) => {
        if (answer?.pressed === 'log' && q.current) showLog(q);
      });
    }

    function showLog(q: Quest): void {
      const objectives = q.objectives;
      if (objectives.length === 0 || !q.current) return;
      for (const kind of [INFO, UPDATED, OBJECTIVES, CONVERSATIONS]) closeWindow(q.who, kind);
      // The newest objective first, each on its own page: the game's words, or the quest line's own.
      const pages = objectives
        .slice()
        .reverse()
        .map((o): QuestLogPage<SlotPress> => {
          const def = q.def.objectives[o.key];
          const view = viewOf(o);
          return {
            message:
              QUEST_LOG_MESSAGE_SLOT.drawBy(q.key, view) ?? (def ? messageOf(def.message, o) : ''),
            progress:
              QUEST_LOG_PROGRESS_SLOT.drawBy(q.key, view) ?? (o.completed ? 1049077 : 1049078),
          };
        });
      showWindow(q.who, logWindow(pages), (answer) => {
        if (answer?.pressed !== 'okay' || !q.current) return;
        // Every objective not yet read is read now (newest last).
        const list = q.objectives;
        for (let i = list.length - 1; i >= 0; i--) {
          const o = list[i]!;
          if (o.read) continue;
          write(q.who, (s) => {
            const one = s.objectives[i];
            if (one) one.read = true;
          });
          engine.attempt(`quest ${q.key}, objective ${o.key} read`, () =>
            q.def.objectives[o.key]?.onRead?.(o),
          );
        }
      });
      const last = objectives.at(-1);
      const info = last && q.def.objectives[last.key]?.info;
      if (info) infoWindow(q.who, info);
    }

    function showConversations(q: Quest): void {
      if (q.conversations.length === 0) return;
      for (const kind of [INFO, OBJECTIVES, CONVERSATIONS]) closeWindow(q.who, kind);
      conversationsWindow(
        q,
        q.conversations.map((c) => c.key),
        false,
      );
      const info = q.def.conversations[q.conversations.at(-1)!.key]?.info;
      if (info) infoWindow(q.who, info);
    }

    /** A conversation of a quest shown loose, to someone who need not be on it (AddConversation on a quest not taken): read, it does nothing. */
    function showConversation(
      who: Being,
      key: string,
      name: string,
      data: Record<string, unknown> = {},
    ): void {
      const def = defOf(key);
      const conv = def?.conversations[name];
      if (!def || !conv) return;
      const none = (): void => undefined;
      // A stand-in for a quest not taken, that its message may read its data; nothing done to it is kept.
      const loose: Quest = {
        key,
        def,
        who,
        data,
        set: none,
        objectives: [],
        conversations: [],
        current: false,
        find: () => undefined,
        inProgress: () => false,
        addConversation: none,
        addObjective: () => {
          throw new Error('a conversation shown loose has no quest to add to');
        },
        showLog: none,
        showConversations: none,
        showLogUpdated: none,
        beginCancel: none,
        cancel: none,
        complete: none,
      };
      for (const kind of [INFO, OBJECTIVES, CONVERSATIONS]) closeWindow(who, kind);
      conversationsWindow(loose, [name], true);
      if (conv.info) infoWindow(who, conv.info);
    }

    /** QuestConversationsGump: the conversations named, newest first, a page each. `loose` is for one not kept in the log. */
    function conversationsWindow(q: Quest, names: readonly string[], loose: boolean): void {
      const pages = names
        .slice()
        .reverse()
        .map((name) => {
          const conv = q.def.conversations[name];
          return conv ? messageOf(conv.message, q) : '';
        });
      showWindow(q.who, conversationsSheet(pages), (answer) => {
        if (answer?.pressed !== 'okay' || !q.current) return;
        if (loose) {
          const conv = q.def.conversations[names[0] ?? ''];
          engine.attempt(`quest ${q.key}, conversation ${names[0]} read`, () => conv?.onRead?.(q));
          return;
        }
        const list = q.conversations;
        for (let i = list.length - 1; i >= 0; i--) {
          const c = list[i]!;
          if (c.read) continue;
          write(q.who, (s) => {
            const one = s.conversations[i];
            if (one) one.read = true;
          });
          engine.attempt(`quest ${q.key}, conversation ${c.key} read`, () =>
            q.def.conversations[c.key]?.onRead?.(q),
          );
        }
      });
    }

    /** QuestItemInfoGump: pictures of what is wanted. */
    function infoWindow(who: Being, info: readonly ItemInfo[]): void {
      showWindow(who, infoSheet(info), () => undefined);
    }

    function beginCancel(q: Quest): void {
      if (!q.current) return;
      const view: CancelView = {
        tutorial: q.def.tutorial === true,
        name: q.def.name,
        restartable: q.def.restartDelay < Infinity,
      };
      showWindow(q.who, cancelWindow(view), (answer) => {
        if (answer?.pressed !== 'okay' || !q.current) return;
        if (quitChosen(answer, QUIT) === 'quit') {
          q.who.tellCliloc(1049015); // You have canceled your quest.
          endQuest(q, false);
        } else q.who.tellCliloc(1049014); // You have chosen not to cancel your quest.
      });
    }

    // ---- twice a second: the quest and its objectives are asked how they stand (Slice) ----

    every(0.5, () => {
      for (const who of shard.players()) {
        const q = stateOf(who) && handle(who);
        if (!q) continue;
        engine.attempt(`quest ${q.key}, checking`, () => q.def.check?.(q));
        const list = q.objectives;
        for (let i = list.length - 1; i >= 0; i--) {
          const o = list[i]!;
          const def = q.def.objectives[o.key];
          if (!def?.check || !q.current) continue;
          const timer = def.timer ? def.timer(o) : !o.completed;
          if (timer) engine.attempt(`quest ${q.key}, objective ${o.key}`, () => def.check!(o));
        }
      }
    });

    // ---- kills (OnKilledBy, for every holder of looting rights) ----

    onDeath((victim, killer) => {
      // Nothing summoned counts, nor a death that gives no awards (a form changed for another).
      if (victim.isPlayer || victim.summoned || victim.noKillAwards) return;
      const by = killer?.isPlayer ? killer : killer?.master?.isPlayer ? killer.master : undefined;
      // Who had a right to its loot (the corpses system knows, before or after it has had its say of this death).
      const rights =
        use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(victim) ?? [];
      const credited = rights.length > 0 ? rights : by ? [by.serial] : [];
      const corpse = corpseAt(shard, victim);
      for (const serial of new Set(credited)) {
        const who = shard.being(serial);
        if (who?.isPlayer) killedBy(who, victim, corpse);
      }
    });

    function killedBy(who: Being, victim: Being, corpse: Thing | undefined): void {
      const q = handle(who);
      if (!q) return;
      const list = q.objectives;
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i]!;
        const def = q.def.objectives[o.key];
        if (!def?.onKill || !q.current) continue;
        const wanted = def.killEvent ? def.killEvent(o, victim, corpse) : !o.completed;
        if (wanted)
          engine.attempt(`quest ${q.key}, objective ${o.key} kill`, () =>
            def.onKill!(o, victim, corpse),
          );
      }
    }

    // ---- questers (BaseQuester) ----

    const questers = new Map<string, Quester>();
    const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
    const questerOf = (being: Being): Quester | undefined =>
      being.isPlayer ? undefined : questers.get(bare(being.kind));
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();

    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (who.dead) return;
      for (const npc of who.nearby(12)) {
        const quester = questerOf(npc);
        if (!quester?.autoTalkRange) continue;
        const range = quester.autoTalkRange(npc, who);
        if (range < 0 || who.distanceTo(npc) > range) continue;
        const was =
          before &&
          before.map === npc.map &&
          Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= range;
        if (was) continue;
        if (quester.canTalk && !quester.canTalk(npc, who)) continue;
        engine.attempt(`quester ${npc.kind}, talking`, () => quester.talk(npc, who, false));
      }
    });
    onLogin((who) => void lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y }));

    /** What the client's menu offers: a quester's Talk; on oneself, the quest's own entries. */
    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (viewer.is(target)) {
        const q = handle(viewer);
        if (!q) return [];
        return [
          ...(q.objectives.length > 0 ? [{ cliloc: 6154, range: 0, run: () => showLog(q) }] : []), // View Quest Log
          ...(q.conversations.length > 0
            ? [{ cliloc: 6156, range: 0, run: () => showConversations(q) }]
            : []), // Quest Conversation
          { cliloc: 6155, range: 0, run: () => beginCancel(q) }, // Cancel Quest
        ];
      }
      const quester = questerOf(target);
      if (!quester || viewer.dead) return [];
      const number = quester.talkNumber ?? 6146; // Talk
      const talk =
        number > 0 && (!quester.canTalk || quester.canTalk(target, viewer))
          ? [
              {
                cliloc: number,
                range: 12,
                run: () => !viewer.dead && quester.talk(target, viewer, true),
              },
            ]
          : [];
      const own = quester.menu
        ? (engine.attempt(`quester ${target.kind}, its menu`, () =>
            quester.menu!(target, viewer),
          ) ?? [])
        : [];
      return [...talk, ...own];
    }

    // ---- the quest's items (QuestItem) ----

    function needs(who: Being, thing: Thing): boolean {
      const marked = thing.data['quest'];
      const q = handle(who);
      if (!q) return false;
      if (q.def.needs)
        return (
          engine.attempt(`quest ${q.key}, does it need an item`, () => q.def.needs!(q, thing)) ===
          true
        );
      return typeof marked === 'string' && marked === q.key;
    }
    const DROP_IT =
      'You can only drop quest items into the top-most level of your backpack while you still need them for your quest.'; // 1049343
    forbid('drop', (by, thing) => (!by.isStaff && needs(by, thing) ? DROP_IT : undefined));
    forbid('put', (by, { thing, into }) => {
      if (by.isStaff || !needs(by, thing)) return undefined;
      if ('graphic' in into) return by.pack && into.serial === by.pack.serial ? undefined : DROP_IT;
      // Handed to a quester, who takes it or hands it back (its quest line's onGive); never to another player.
      return into.isPlayer
        ? 'You decide against trading the item.  You still need it for your quest.'
        : undefined; // 1049344
    });
    forbid('trade', (by, { thing }) =>
      thing && !by.isStaff && needs(by, thing)
        ? 'You decide against trading the item.  You still need it for your quest.'
        : undefined,
    );

    // ---- young players (IgnoreYoungProtection) ----

    function ignoresYoung(who: Being, creature: Being): boolean {
      const q = handle(who);
      if (!q) return false;
      return q.objectives.some(
        (o) => q.def.objectives[o.key]?.ignoresYoung?.(o, creature) === true,
      );
    }

    function focus(npc: Being, to: Being): void {
      npc.animate(Math.random() < 0.5 ? 17 : [32, 33, 34][Math.floor(Math.random() * 3)]!, 7);
      const dx = Math.sign(to.x - npc.x);
      const dy = Math.sign(to.y - npc.y);
      const direction = [
        [7, 0, 1],
        [6, -1, 2],
        [5, 4, 3],
      ][dy + 1]![dx + 1]!;
      if (direction >= 0) npc.face(direction);
    }

    // ---- the quest button (0xD7, 0x32) ----

    function questButton(who: Being): void {
      const q = handle(who);
      if (!q) return who.tell('You are not on a quest.');
      if (q.objectives.length > 0) showLog(q);
      else showConversations(q);
    }

    // ---- for staff ----

    function status(): {
      quests: { key: string; on: number }[];
      players: { serial: number; name: string; quest: string; objective: string | undefined }[];
    } {
      const players = shard.players().flatMap((who) => {
        const state = stateOf(who);
        return state
          ? [
              {
                serial: who.serial,
                name: who.name,
                quest: state.key,
                objective: state.objectives.at(-1)?.key,
              },
            ]
          : [];
      });
      return {
        quests: [...QUESTS.keys()]
          .filter((key) => defOf(key))
          .map((key) => ({ key, on: players.filter((p) => p.quest === key).length })),
        players,
      };
    }
    /** Ends a player's quest, as cancelling it does, and with `forget` lets them take every quest again. */
    function staffEnd(serial: number, forget: boolean): string {
      const who = shard.being(serial);
      if (!who?.isPlayer) return 'There is no such player in the game.';
      const q = handle(who);
      if (q) endQuest(q, false);
      else who.save('quest', undefined);
      if (forget) who.save('questsDone', undefined);
      return `${who.name}: ${q ? `"${q.key}" ended` : 'on no quest'}${forget ? '; every quest may be taken again' : ''}.`;
    }

    command('quest', {
      access: 'gm',
      usage: 'quest [end | reset]',
      help: 'shows the quest of a player you pick; with end, cancels it; with reset, also lets them take every quest again',
      async run(by, args) {
        const picked = await by.pick('Whose quest?', { ground: false });
        const who = picked?.being;
        if (!who?.isPlayer) return by.tell('That is not a player.');
        if (args[0] === 'end' || args[0] === 'reset')
          return by.tell(staffEnd(who.serial, args[0] === 'reset'));
        const state = stateOf(who);
        const done = Object.keys(
          (who.saved['questsDone'] as Record<string, number> | undefined) ?? {},
        );
        by.tell(
          state
            ? `${who.name} is on "${state.key}": ${state.objectives.map((o) => `${o.key}${o.done ? ' (done)' : ` ${o.progress}`}`).join(', ') || 'no objective yet'}.`
            : `${who.name} is on no quest.`,
        );
        if (done.length > 0) by.tell(`Waiting to take again: ${done.join(', ')}.`);
      },
    });

    /** Something had from the world, asked of their quest first, before anything is given. */
    function gather(who: Being, gathering: Gathering): boolean {
      const q = handle(who);
      if (!q?.def.onGather) return false;
      return (
        engine.attempt(`quest ${q.key}, gathering ${gathering.what}`, () =>
          q.def.onGather!(q, gathering),
        ) === true
      );
    }

    provide('quests', {
      of: handle,
      canOffer,
      offer,
      gather,
      quester: (kind: string, script: Quester) => void questers.set(bare(kind), script),
      ignoresYoung,
      keepsOnDeath: (who: Being, thing: Thing) => needs(who, thing),
      mark: (thing: Thing, key: string) => (thing.set('quest', key), thing),
      focus,
      showConversation,
      askingToCancel: (who: Being) => open.get(who.serial)?.has(CANCEL) === true,
      menu,
      questButton,
      status,
      staffEnd,
    } satisfies Quests & Record<string, unknown>);
  },
  'The quest engine: one quest at a time, offered by questers, with its conversations, objectives and quest log, its items, and the quest button.',
);
