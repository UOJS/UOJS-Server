import { creature, system, type Being } from '@uojs/server/scripting';
import { look } from '../../people/_giver.ts';
import { PRIMER_MASTERIES, type Masteries } from '../../skills/_masteries.ts';
import { quest, type Quest, type Quests } from '../../quests/_quests.ts';
import { FOE_DAY, LEGEND_FOES } from '../valley-of-one/_data.ts';
import { QUEST_COLOURS, Sheet, previews, questWords, raw, windowKind } from '../../_ui/index.ts';

/**
 * A Time For Legends, from Time of Legends (Publish 90, 8 October 2015), on
 * the quest engine (game/quests/quests.ts): Hawkwind, the Time Lord, in the Valley of
 * Eodon (Ter Mur, 684,1867), sets those who come within three tiles of him
 * on "the path of the Master".
 *
 * - He offers it to one who has a mastery yet to learn (any but a bard's,
 *   which their own quests give): "Greetings Brave Traveler!" (1156339).
 *   Accepted, they choose their path from a window (1156340) of the
 *   masteries they have not yet begun; closing it unchosen gives the quest
 *   up. Talking to him again before choosing opens the window again, in
 *   place of the one open, and the quest goes on.
 * - The foe is Hawkwind's foe of the day, the same for everyone, drawn anew
 *   once a day among the champions, the peerless and the Dragon Turtle:
 *   Semidar, Mephitis, Rikktor, Lord Oaks, Neira, Barracoon, Serado,
 *   Meraktus, Ilhenir, Twaulo, the Abyssal Infernal, the Primeval Lich,
 *   Corgul, the Dragon Turtle, Dread Horn, Travesty, Chief Paroxysmus, Lady
 *   Melisande, the Monstrous Interred Grizzle and the Shimmering Effusion.
 *   "Prove yourself to Hawkwind, defeat thy foe in order to begin your
 *   journey among the Legendary" (1156341): the foe of the day when they
 *   chose, slain by them (or with them, as the quest engine counts kills).
 * - Done, at once: "You have proven your prowess on the battlefield and
 *   have completed the first step on the path of the Master!", a Book of
 *   Masteries and the first volume of the mastery chosen (game/skills/masteries.ts).
 *   It may be taken again at once, for another mastery.
 *
 * He cannot be harmed, and his paperdoll is for staff alone. Staff draw a
 * new foe of the day from the panel or with "[timeforlegends new" (the
 * reference server's NewTargetOfTheDay). Offered as "quest-time-for-legends":
 * `status()`, `newFoe()`. Told: `quest-time-for-legends.foe`.
 */

const KEY = 'a time for legends';
const PATH_WINDOW = windowKind(0x7a52, import.meta.url, 'Choose Your Path');

/** A mastery to choose, as the window of paths lists it: its skill, and the client's name for it. */
interface PathView {
  skill: string;
  cliloc: number;
}

/** The window of paths (ChooseMasteryGump): a button for each mastery not yet begun, 20 apart. */
function pathWindow(paths: readonly PathView[]): Sheet<{ path: string }> {
  const sheet = new Sheet<{ path: string }>({
    kind: PATH_WINDOW,
    width: 400,
    height: 500,
    frame: 0,
    at: [50, 50],
  })
    .picture(0, 0, 8000)
    .picture(20, 37, 8001)
    .picture(20, 107, 8002)
    .picture(20, 177, 8001)
    .picture(20, 247, 8002)
    .picture(20, 317, 8001)
    .picture(20, 387, 8002)
    .picture(20, 457, 8003)
    .add({ x: 125, y: 40, cliloc: 1156340, width: 345, height: 16 }); // Choose Your Path
  paths.forEach((one, i) =>
    sheet
      .button(30, 60 + i * 20, { path: one.skill }, [4005, 4007], { id: i + 1 })
      .cliloc(75, 60 + i * 20, 200, 16, one.cliloc, 0x000f),
  );
  return sheet;
}

previews(
  'choose your path',
  {
    'every mastery': () => pathWindow(PRIMER_MASTERIES),
    'two left': () => pathWindow(PRIMER_MASTERIES.slice(-2)),
  },
  {
    description:
      "A Time For Legends: Hawkwind's quest accepted, the mastery to begin on the path of the Master.",
    file: import.meta.url,
  },
);

export interface TimeForLegends {
  status(): { era: boolean; foe: string; cliloc: number; secondsLeft: number };
  /** Draws a new foe of the day: its kind. */
  newFoe(): string;
}

const hawkwind = creature(
  'hawkwind',
  look({
    name: 'Hawkwind',
    title: 'the Time Lord',
    hue: 33823,
    hair: [8252, 1129],
    beard: [8267, 1129],
    stats: [100, 75, 75],
    stands: true,
    since: 'tol',
    wears: [[0x7816, 22, 0]],
  }),
);

const legends = system(
  'quest-time-for-legends',
  ({ engine, store, provide, use, after, command, onUseBeing, onLogout }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const quests = (): Quests | undefined => use<Quests>('quests');
    const masteries = (): Masteries | undefined => use<Masteries>('masteries');
    const bare = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');

    interface Foe {
      kind: string;
      /** When it gives way to another, by the wall clock. */
      until: number;
    }
    function foe(): Foe {
      const kept = store.get<Foe>('foe');
      if (kept && kept.until > Date.now() && LEGEND_FOES.some(([kind]) => kind === kept.kind))
        return kept;
      return draw();
    }
    function draw(): Foe {
      const [kind] = LEGEND_FOES[Math.floor(Math.random() * LEGEND_FOES.length)]!;
      const drawn = { kind, until: Date.now() + FOE_DAY * 1000 };
      store.set('foe', drawn);
      engine.announce('quest-time-for-legends.foe', { foe: kind });
      return drawn;
    }
    const clilocOf = (kind: string): number =>
      LEGEND_FOES.find(([one]) => one === kind)?.[1] ?? 1049078;

    /** The masteries someone has yet to begin: every one but a bard's, of the era. */
    const unlearned = (who: Being) =>
      PRIMER_MASTERIES.filter(
        (one) => engine.era.atLeast(one.since) && (masteries()?.level(who, one.skill) ?? 0) <= 0,
      );

    quest({
      key: KEY,
      name: 1156338, // A Time For Legends
      offer: 1156339, // Greetings Brave Traveler!<br><br>Throughout my travels in time...
      picture: 0x1581,
      restartDelay: 0,
      since: 'tol',
      canOffer: (who) => tol() && unlearned(who).length > 0,
      conversations: {},
      objectives: {
        'slay foe': {
          message: 1156341, // Prove yourself to Hawkwind, defeat thy foe in order to begin your journey among the Legendary.
          // The foe and whether it is slain, placed from the corner of the log's place.
          renderProgress(o) {
            const kind = String(o.quest.data['foe'] ?? '');
            if (!kind) return o.completed ? 1049077 : 1049078; // completed / in progress
            return raw([
              questWords(0, 0, 150, 100, clilocOf(kind), QUEST_COLOURS.blue),
              questWords(160, 0, 10, 100, ':', QUEST_COLOURS.blue),
              questWords(165, 0, 150, 100, o.completed ? 1046033 : 1046034, QUEST_COLOURS.blue),
            ]);
          },
          onKill(o, victim) {
            if (!victim.isPlayer && bare(victim.kind) === o.quest.data['foe']) o.complete();
          },
          onComplete: (o) => o.quest.complete(),
        },
      },
      onAccept: (q) => choosePath(q),
      onComplete(q) {
        const who = q.who;
        who.tellCliloc(1156342); // You have proven your prowess on the battlefield and have completed the first step on the path of the Master!
        who.tellCliloc(1156209); // You have received a mastery primer!
        who.tellCliloc(1152339, undefined, { args: '#1028794' }); // A reward of ~1_ITEM~ has been placed in your backpack.
        who.give('book of masteries', 1) ?? who.drop('book of masteries', 1);
        const skill = String(q.data['mastery'] ?? '');
        if (skill) masteries()?.givePrimer(who, skill, 1);
      },
    });

    /** The window of paths each player was shown last, by its number: one drawn over by another is not answered. */
    const pathShown = new Map<number, number>();
    onLogout(({ serial }) => void pathShown.delete(serial));
    let pathsShown = 0;
    /**
     * The window of paths (ChooseMasteryGump): a mastery not yet begun,
     * chosen; closed, the quest given up. Shown again (they talked to him
     * again before choosing), it takes the place of the one open, which is
     * not closed by them, and the quest goes on, as the game's.
     */
    function choosePath(q: Quest): void {
      const who = q.who;
      const open = unlearned(who).map((one) => ({ skill: one.skill, cliloc: one.cliloc }));
      const mine = ++pathsShown;
      pathShown.set(who.serial, mine);
      pathWindow(open).showThen(who, (answer) => {
        if (pathShown.get(who.serial) !== mine) return;
        pathShown.delete(who.serial);
        const now = quests()?.of(who);
        if (!now || now.key !== KEY || now.objectives.length > 0) return;
        const chosen = answer?.pressed.path;
        if (!chosen || !unlearned(who).some((one) => one.skill === chosen)) return now.cancel();
        now.set('mastery', chosen);
        now.set('foe', foe().kind);
        now.addObjective('slay foe');
      });
    }
    function talk(npc: Being, who: Being): void {
      if (!tol() || !who.isPlayer || who.dead) return;
      const engineQuests = quests();
      if (!engineQuests) return;
      const q = engineQuests.of(who);
      if (q?.key === KEY && q.objectives.length === 0) return choosePath(q);
      if (q) return;
      npc.face(directionTo(npc, who));
      engineQuests.offer(who, KEY);
    }
    const directionTo = (from: Being, to: Being): number =>
      ((Math.round(Math.atan2(to.x - from.x, from.y - to.y) / (Math.PI / 4)) % 8) + 8) % 8;

    // Double-clicked, he talks; his paperdoll is for staff alone.
    onUseBeing((by, target) => {
      if (target.isPlayer || target.kind !== 'hawkwind' || by.isStaff) return;
      talk(target, by);
      return true;
    });

    after(0, () =>
      quests()?.quester('hawkwind', {
        talk,
        autoTalkRange: () => 3,
      }),
    );

    command('timeforlegends', {
      access: 'gm',
      usage: 'timeforlegends [new]',
      help: "[timeforlegends (new): Hawkwind's foe of the day, or a new one drawn.",
      run(by: Being, args: string[]) {
        const now = args[0] === 'new' ? draw() : foe();
        by.tell(`Hawkwind's foe of the day: ${now.kind}.`);
      },
    });

    provide('quest-time-for-legends', {
      status: () => {
        const now = foe();
        return {
          era: tol(),
          foe: now.kind,
          cliloc: clilocOf(now.kind),
          secondsLeft: Math.max(0, Math.round((now.until - Date.now()) / 1000)),
        };
      },
      newFoe: () => draw().kind,
    } satisfies TimeForLegends);
  },
  {
    about:
      "Hawkwind's A Time For Legends, from Time of Legends: the first volume of a skill mastery and a Book of Masteries for slaying his foe of the day.",
    since: 'tol',
  },
);

export default [hawkwind, legends];
