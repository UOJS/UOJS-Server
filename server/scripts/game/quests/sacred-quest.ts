import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { mlQuest, type MlQuests } from './_ml-quests.ts';

/**
 * The Sacred Quest, "La Insep Om", from Stygian Abyss on: the way into the
 * Stygian Abyss past its guardians.
 *
 * The Shrine of Singularity stands in the Holy City of Ter Mur (995, 3802,
 * -19). One who says its mantra, "unorus", within two tiles of it (the
 * Mantra of the Shrine of Singularity, a book beside it, gives the word) is
 * offered the quest: four questions of the Book of Circles (the book south
 * of the shrine), each from twenty, with three wrong answers beside the
 * right one. A wrong answer ends it (1112680), and the shrine will not offer
 * it again for a day (the uo.com account of the quest says a day), a wait
 * kept with the player across a restart. Answered rightly four times, the seeker feels "a strange
 * energy" (1112700) and is let past the guardians for good: the Tomb of
 * Kings' bridge (game/features/tomb-of-kings/index.ts) and the Underworld's way into the Abyss
 * (game/world/) ask `mayEnter`. Said again by one who has done it, the
 * mantra brings only peaceful contemplation (1112697).
 *
 * Staff place the shrine (`[sacredquest`, the panel's World page, POST
 * /api/world/ter-mur "shrine"); the books beside it are the world's
 * decoration. The panel's character view shows who has done it, and staff
 * may give it or take it away (POST /api/characters/sacred-quest). Told:
 * `sacred-quest.completed`.
 */

export const QUEST = 'la insep om';
const SHRINE = { map: 5, x: 995, y: 3802, z: -19 } as const;
const MANTRA = 'unorus';
const DAY = 86_400;

/** The twenty questions of the Book of Circles, each with its right answers and the wrong ones shown beside one. */
const QUESTIONS = [
  { question: 1112601, answers: [1112656], wrong: [1112661, 1112664, 1112660] }, // Which of these is a Principle? Control
  { question: 1112602, answers: [1112656], wrong: [1112662, 1112658, 1112657] }, // From what Principle does Direction spring? Control
  { question: 1112603, answers: [1112660], wrong: [1112663, 1112661, 1112656] }, // From Passion springs which Virtue? Feeling
  { question: 1112604, answers: [1112661], wrong: [1112667, 1112656, 1112666] }, // From Diligence springs which Virtue? Persistence
  { question: 1112605, answers: [1112669], wrong: [1112652, 1112645, 1112644] }, // Is any Virtue more important than another? No
  { question: 1112606, answers: [1112649], wrong: [1112646, 1112669, 1112644] }, // Are each of the Virtues considered to be equal? All are equal
  { question: 1112607, answers: [1112668], wrong: [1112653, 1112654, 1112655] }, // Of how many Virtues does the Circle consist? Eight
  { question: 1112608, answers: [1112662], wrong: [1112663, 1112664, 1112665] }, // Passion combined with Control yields which Virtue? Balance
  { question: 1112609, answers: [1112658, 1112657], wrong: [1112656, 1112661] }, // Achievement is created in part by which Principle? Diligence, Passion
  { question: 1112610, answers: [1112664], wrong: [1112665, 1112663, 1112662] }, // If you join Diligence with Control, which Virtue is provided? Precision
  { question: 1112611, answers: [1112665], wrong: [1112666, 1112663, 1112664] }, // The absence of the Principles is called what? Chaos
  { question: 1112612, answers: [1112666], wrong: [1112663, 1112664, 1112662] }, // The existence of Chaos points to which Virtue? Order
  { question: 1112613, answers: [1112667], wrong: [1112659, 1112661, 1112656] }, // Unifying the three Principles forms what? Singularity
  { question: 1112614, answers: [1112667], wrong: [1112647, 1112663, 1112659] }, // Which is the eighth Virtue? Singularity
  { question: 1112615, answers: [1112667], wrong: [1112663, 1112659, 1112647] }, // Which is the first Virtue? Singularity
  { question: 1112616, answers: [1112667], wrong: [1112661, 1112660, 1112658] }, // In what can you find all of the Principles? Singularity
  { question: 1112617, answers: [1112669], wrong: [1112670] }, // Does the Circle have an end? No
  { question: 1112618, answers: [1112670], wrong: [1112669] }, // Are each of the Principles considered equal? Yes
  { question: 1112619, answers: [1112671], wrong: [1112672, 1112673, 1112647] }, // As with the Circle, how long does our society continue? Forever
  { question: 1112620, answers: [1112656], wrong: [1112665, 1112666, 1112664] }, // Which of these is one of the Virtues? Control
] as const;

const quests = (by: Being | Thing): MlQuests | undefined =>
  by.engine.service<MlQuests>('ml-quests');

mlQuest({
  key: QUEST,
  since: 'sa',
  title: 1112681, // La Insep Om
  description: 1112682,
  refuse: 1112683,
  uncomplete: 1112684,
  complete: 1112700,
  failed: 1112680,
  showDescription: false,
  doneOnce: true,
  resignDelay: DAY,
  objectives: [
    {
      kind: 'questions',
      amount: 4,
      description: 'Answer 4 questions correctly.',
      questions: QUESTIONS,
    },
  ],
  rewards: [],
  onAccept: (who) => quests(who)?.ask(who, QUEST),
  onRewarded(who) {
    who.sound(0x1e0);
    who.effect(0x3709, { speed: 1, duration: 30 });
    who.engine.service<SacredQuest>('sacred-quest')?.setEntry(who, true, 'quest');
  },
});

export interface SacredQuest {
  /** Whether someone may pass the guardians into the Abyss: one who has done the quest, or staff. */
  mayEnter(who: Being): boolean;
  /** Gives someone the quest done, or takes it away. */
  setEntry(who: Being, done: boolean, why?: string): void;
  generate(): number;
  remove(): number;
  status(): { placed: boolean; done: { serial: number; name: string }[] };
}

const shrine = item('shrine of singularity', {
  name: 'the Shrine of Singularity',
  graphic: 0x48a8,
  since: 'sa',
});

const sacredQuest = system(
  'sacred-quest',
  ({ engine, shard, store, provide, onSpeech, command }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const mayEnter = (who: Being): boolean => who.isStaff || who.saved['abyssEntry'] === true;
    function setEntry(who: Being, done: boolean, why = 'staff'): void {
      who.save('abyssEntry', done ? true : undefined);
      if (done) shard.emit('completed', { ...engine.describe(who), why });
    }

    onSpeech((speaker, text) => {
      if (!sa() || !speaker.isPlayer || speaker.dead || text.trim().toLowerCase() !== MANTRA)
        return;
      const at = engine
        .thingsNear(speaker, 2)
        .find(
          (thing) =>
            thing.kind === 'shrine of singularity' &&
            thing.container === undefined &&
            thing.spot !== undefined &&
            speaker.distanceTo(thing.spot) <= 2,
        );
      if (!at) return;
      speaker.sound(0xf9);
      const q = quests(speaker);
      if (!q) return;
      if (speaker.saved['abyssEntry'] === true) return speaker.tellCliloc(1112697); // You enter a state of peaceful contemplation, focusing on the meaning of Singularity.
      const held = q.held(speaker).find((one) => one.key === QUEST);
      if (held) return held.completed ? q.questButton(speaker) : q.ask(speaker, QUEST);
      if (!q.offer(speaker, QUEST, at)) speaker.tellCliloc(1112685, speaker, { hue: 0x47e }); // You need more time to contemplate the Book of Circles before trying again.
    });

    // ---- the shrine, for staff ------------------------------------------------------

    const placed = (): number | undefined => store.get<number>('shrine');
    function generate(): number {
      const was = placed();
      if (was !== undefined && shard.thing(was)?.exists) return 0;
      if (!engine.maps().some((map) => map.id === SHRINE.map && map.open)) return 0;
      const made = shard.create('shrine of singularity', SHRINE);
      if (!made) return 0;
      made.place(SHRINE);
      made.setFixed(true);
      store.set('shrine', made.serial);
      return 1;
    }
    function remove(): number {
      const was = placed();
      store.delete('shrine');
      const thing = was === undefined ? undefined : shard.thing(was);
      if (!thing?.exists) return 0;
      thing.remove();
      return 1;
    }
    const status = (): { placed: boolean; done: { serial: number; name: string }[] } => ({
      placed: placed() !== undefined && shard.thing(placed()!)?.exists === true,
      done: shard
        .players()
        .filter((who) => who.saved['abyssEntry'] === true)
        .map((who) => ({ serial: who.serial, name: who.name })),
    });

    command('sacredquest', {
      access: 'admin',
      usage: 'sacredquest [remove]',
      help: 'places the Shrine of Singularity in the Holy City of Ter Mur, where the Sacred Quest is begun; with remove takes it away',
      run(by, args) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} shrine.`);
        const made = generate();
        by.tell(
          made > 0
            ? 'Placed the Shrine of Singularity.'
            : 'The Shrine of Singularity stands already, or Ter Mur is not open.',
        );
      },
    });

    provide('sacred-quest', {
      mayEnter,
      setEntry,
      generate,
      remove,
      status,
    } satisfies SacredQuest);
  },
  {
    since: 'sa',
    about:
      "The Sacred Quest, from Stygian Abyss on: the Shrine of Singularity's mantra, the Book of Circles' questions, and the right to pass the guardians into the Stygian Abyss.",
  },
);

export default [shrine, sacredQuest];
