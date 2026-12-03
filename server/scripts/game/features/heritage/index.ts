import { creature, system, type Being, type Creature } from '@uojs/server/scripting';
import { look } from '../../people/_giver.ts';
import type { MlQuests } from '../../quests/_ml-quests.ts';
import { offerConfirm, previews, windowKind } from '../../_ui/index.ts';

/**
 * Heritage, from Mondain's Legacy on: a human may become an elf, and an elf
 * a human, once they have learnt the lessons of the other people.
 *
 * - Darius the Wise (an elf, at the Heartwood's gate on either Britannia)
 *   asks six of an elf's lessons, each a quest of its own: the Joys of Life
 *   (Arielle), Defending the Herd (Bravehorn), Caretaker of the Land
 *   (Strongroot), Seasons (Maul), the Balance of Nature (the Huntsman) and
 *   the Wisdom of the Sphynx (Enigma). Nedrick the Iron Worker (a human, in
 *   Jhelom and at the Heartwood's gate) asks four of a human's: Ingenuity
 *   (Sledge), Heave Ho! (Patricus), Responsibility (Lissbet) and the All
 *   Season Adventurer (Belulah). Each of those quests is remembered once done
 *   (game/quests/ml-quests.ts), until heritage takes the memory of them.
 * - Double-clicked, or come within seven tiles of, either speaks to someone
 *   of the other race, and not to one of their own ("He's too busy right
 *   now, so he ignores you."), nor to one hidden. He says their name, then:
 *   to one who has done none of his lessons, why one comes to him and where
 *   the lessons are, a line each ten seconds; to one who has done some, that
 *   there is more to do and the titles of those left, a line each two
 *   seconds; to one who has done them all, the story of their path, a line
 *   each ten seconds, and then he asks in a window whether they are sure.
 *   He tells each player their own, over his head for them alone, so that
 *   he may speak with several at once, though only once at a time with each.
 * - Sure, they must be alive ("Only the living may proceed..."), not
 *   riding, in their own body and under no disguise or Incognito ("You may
 *   only proceed while in your original state..."), not casting, wearing nothing but their pack, hair and beard
 *   ("To proceed you must be unburdened by equipment..."), and unhurt ("You
 *   must be healthy to proceed..."). Then the client's own window opens for
 *   them to choose how they will look, for a minute (it is closed after).
 *   Chosen, if all of that is still so and the window is still theirs, they
 *   are of the race (game core: their body, a skin, hair and beard the race
 *   may have, from what they chose), the quests are forgotten, and they are
 *   told so ("You are now fully initiated into the Elven culture." / "You
 *   are now fully human."). Closed, "You may try this again later...".
 * - A gargoyle (Stygian Abyss) is neither's to teach: both are too busy for
 *   one, as for one of their own people. The lessons lead only between
 *   humans and elves.
 *
 * Offered as "heritage": `reply(by, { looks? })`, which the server asks with
 * what the client's race window answers; `status()` and `check(who)` (why
 * someone may not go on, or nothing), and `talk(giver, who)`.
 */

type Race = 'human' | 'elf';

interface Heritage {
  race: Race;
  /** Are you sure...? */
  confirm: number;
  /** You have begun to walk the path... */
  incomplete: number;
  /** The heading of the lessons still to do: "You yet must perform these services:". */
  remaining: number;
  /** The lessons asked: each a quest, by key, with its title. */
  quests: readonly (readonly [key: string, title: number])[];
  /** What is said to one who has done none of them. */
  intro: readonly number[];
  /** What is said to one who has done them all. */
  story: readonly number[];
}

/** Darius's words to one who has done every lesson. */
const STORY = [1074004, 1074005, 1074006, 1074007];

const HERITAGES: Readonly<Record<string, Heritage>> = {
  darius: {
    race: 'elf',
    confirm: 1073642, // Are you sure you want to follow the elven ways?
    incomplete: 1074002, // You have begun to walk the path of reclaiming your heritage, but you have not learned all the lessons before you.
    remaining: 1074003, // You yet must perform these services:
    quests: [
      ['the joys of life', 1072787],
      ['defending the herd', 1072785],
      ['caretaker of the land', 1072783],
      ['seasons', 1072782],
      ['the balance of nature', 1072786],
      ['wisdom of the sphynx', 1072784],
    ],
    // The client's words carry on past the great bear to the rest of his lessons, and the choice not to take them.
    intro: [1073998, 1073999, 1074000, 1074001, 1074398, 1074399, 1074400],
    story: STORY,
  },
  nedrick: {
    race: 'human',
    confirm: 1073643, // Are you sure you wish to embrace your humanity?
    incomplete: 1074412, // You have made a good start but have more yet to do.
    remaining: 1074413, // You must yet perform these deeds:
    quests: [
      ['ingenuity', 1074350],
      ['heave ho', 1074351],
      ['responsibility', 1074352],
      ['all season adventurer', 1074353],
    ],
    intro: [1074403, 1074404, 1074405, 1074406, 1074407, 1074408, 1074409, 1074411],
    // His own words, not the elves' story of being born once more an elf.
    story: [1074410], // You have proven yourself capable and commited and so I will grant you the transformation you seek.
  },
};

const SPEAK_RANGE = 7;
const CONFIRM_WINDOW = windowKind(0x6d60, import.meta.url, 'heritage: are you sure');
const RACE_WINDOW_SECONDS = 60;
const LAYER_HAIR = 11;
const LAYER_BEARD = 16;
const LAYER_PACK = 21;
const LAYER_MOUNT = 25;

const darius = creature(
  'darius',
  look({
    name: 'Darius',
    title: 'the Wise',
    race: 'elf',
    hue: 0x8385,
    hair: [0x2fce, 0x1bc],
    stands: true,
    wears: [
      [0x2d25, 2, 0], // wild staff
      [0x170d, 3, 0x1bb], // sandals
      [0x2b70, 6, 0], // gemmed circlet
      [0x1fa1, 17, 0x3], // tunic
    ],
  }),
);
const nedrick = creature(
  'nedrick',
  look({
    name: 'Nedrick',
    title: 'the Iron Worker',
    hue: 0x8419,
    hair: [0x203b, 0x464],
    beard: [0x203f, 0x464],
    stands: true,
    wears: [
      [0x1711, 3, 0], // thigh boots
      [0x1539, 4, 0x528], // long pants
      [0x1efd, 5, 0x4c3], // fancy shirt
      [0x1fa1, 17, 0x3], // tunic
    ],
  }),
);

/** The body each race is in, alive, for a man and a woman: one in any other is not in their own. */
const OWN_BODIES: Readonly<Record<string, readonly number[]>> = {
  human: [400, 401],
  elf: [605, 606],
  gargoyle: [666, 667],
};

export { darius, nedrick };

/**
 * The window asking whether they are sure, as the game sends it: the offer
 * (240 by 135 on 9250), the giver's question in the client's black, OKAY as
 * the client's button 1 and CANCEL as its close.
 */
const sureSheet = (question: number) =>
  offerConfirm({
    kind: CONFIRM_WINDOW,
    at: [50, 50],
    text: { cliloc: question },
    color: 0,
    ids: [1, 0],
  });

previews(
  'heritage',
  {
    'to become an elf': () => sureSheet(HERITAGES['darius']!.confirm),
    'to become a human': () => sureSheet(HERITAGES['nedrick']!.confirm),
  },
  {
    description:
      "Darius or Nedrick asks one who has learnt every lesson of the other people whether they are sure, before the client's race window opens.",
    file: import.meta.url,
  },
);

export default system(
  'heritage',
  ({ engine, use, provide, after, every, onUseBeing, onArrive, onLogout, shard }) => {
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const heritageOf = (being: Being): Heritage | undefined =>
      being.isPlayer ? undefined : HERITAGES[being.kind];

    /** Who is being spoken to, by whom (giver's serial), until when (the game's clock, in seconds): one conversation with each player at a time. */
    const talking = new Map<number, { giver: number; until: number }>();
    /** Whose race window is open, and for which heritage: until when (the game's clock, in seconds). */
    const pending = new Map<number, { giver: string; race: Race; until: number }>();

    const done = (who: Being, h: Heritage): boolean[] =>
      h.quests.map(([key]) => quests()?.done(who, key) === true);

    /** Why someone may not go on, said to them: or nothing, if they may. */
    function check(who: Being): number | undefined {
      if (who.race === 'gargoyle') return 1074017; // He's too busy right now, so he ignores you.
      if (who.dead) return 1073646; // Only the living may proceed...
      const worn = who.worn();
      if (worn.some(({ layer }) => layer === LAYER_MOUNT)) return 1073647; // You may not continue while mounted...
      // In another body, or going about as another (Incognito, Polymorph, a disguise kit).
      if (
        !(OWN_BODIES[who.race] ?? []).includes(who.body) ||
        use<{ kind(who: Being): string | undefined }>('disguises')?.kind(who) !== undefined
      )
        return 1073648; // You may only proceed while in your original state...
      if (who.casting) return 1073649; // One may not proceed while embracing magic...
      // Burdened: anything worn but the pack, the hair and the beard.
      if (
        worn.some(
          ({ layer }) =>
            layer <= 24 && layer !== LAYER_HAIR && layer !== LAYER_BEARD && layer !== LAYER_PACK,
        )
      )
        return 1073650; // To proceed you must be unburdened by equipment...
      if (who.hits < who.hitsMax) return 1073652; // You must be healthy to proceed...
      return undefined;
    }

    /** Lines over the giver for one player alone, one after another. */
    function tell(
      giver: Being,
      who: Being,
      lines: readonly number[],
      seconds: number,
      then?: () => void,
    ): void {
      const until = engine.now() + lines.length * seconds + 1;
      talking.set(who.serial, { giver: giver.serial, until });
      lines.forEach((line, i) =>
        after(i * seconds, () => {
          if (giver.gone || who.gone) return;
          who.tellCliloc(line, giver);
          if (i === lines.length - 1) {
            talking.delete(who.serial);
            then?.();
          }
        }),
      );
      if (lines.length === 0) {
        talking.delete(who.serial);
        then?.();
      }
    }

    function talk(giver: Being, who: Being): void {
      const h = heritageOf(giver);
      if (!h || !who.isPlayer || who.dead) return;
      const busy = talking.get(who.serial);
      // A gargoyle's people are not one the lessons lead to or from (Stygian Abyss's): he has nothing for them.
      if (
        who.hidden ||
        who.race === h.race ||
        who.race === 'gargoyle' ||
        (busy && busy.until > engine.now())
      )
        return who.tellCliloc(1074017); // He's too busy right now, so he ignores you.
      // Their name, in a colour of the dyes.
      who.tellCliloc(1042971, giver, { args: who.name, hue: 2 + Math.floor(Math.random() * 1000) });
      const state = done(who, h);
      if (state.every(Boolean)) return tell(giver, who, h.story, 10, () => confirm(giver, who, h));
      if (state.every((one) => !one)) return tell(giver, who, h.intro, 10);
      tell(
        giver,
        who,
        [
          h.incomplete,
          h.remaining,
          ...h.quests.filter((_, i) => !state[i]).map(([, title]) => title),
        ],
        2,
      );
    }

    function confirm(giver: Being, who: Being, h: Heritage): void {
      const kind = giver.kind;
      sureSheet(h.confirm).showThen(who, (answer) => {
        if (answer?.pressed !== true) return;
        const why = check(who);
        if (why !== undefined) return who.tellCliloc(why);
        pending.set(who.serial, {
          giver: kind,
          race: h.race,
          until: engine.now() + RACE_WINDOW_SECONDS,
        });
        engine.showRaceWindow(who, h.race);
        shard.emit('offered', { ...engine.describe(who), race: h.race });
      });
    }

    // A window not answered in a minute is closed.
    every(5, () => {
      const now = engine.now();
      for (const [serial, p] of pending)
        if (p.until <= now) {
          pending.delete(serial);
          const who = shard.being(serial);
          if (who) engine.showRaceWindow(who, undefined);
        }
    });

    /** The client's race window answered: the looks chosen, or nothing if it was closed. */
    function reply(
      by: Being,
      answer: {
        looks?: { hue: number; hair: number; hairHue: number; beard: number; beardHue: number };
      },
    ): void {
      const p = pending.get(by.serial);
      pending.delete(by.serial);
      if (!answer.looks) return by.tellCliloc(1073645); // You may try this again later...
      if (!p || p.until <= engine.now()) return;
      const why = check(by);
      if (why !== undefined) return by.tellCliloc(why);
      const h = HERITAGES[p.giver];
      // The lessons must still be done: they are what is given up.
      if (!h || !done(by, h).every(Boolean)) return;
      by.setRace(p.race, answer.looks);
      for (const [key] of h.quests) quests()?.forget(by, key);
      by.tellCliloc(p.race === 'elf' ? 1073653 : 1073654); // You are now fully initiated into the Elven culture. / You are now fully human.
      shard.emit('changed', { ...engine.describe(by), race: p.race, by: p.giver });
    }

    onUseBeing((by, target) => {
      if (!heritageOf(target)) return;
      if (by.isPlayer && !by.dead) talk(target, by);
      return true;
    });

    // Coming within seven tiles of either, he speaks.
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    // Gone from the game, nothing is kept of where they stood, what was being said to them or a window left open.
    onLogout((who) => {
      lastSpot.delete(who.serial);
      talking.delete(who.serial);
      pending.delete(who.serial);
    });
    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (who.dead || who.hidden) return;
      for (const giver of who.nearby(SPEAK_RANGE)) {
        if (!heritageOf(giver) || who.distanceTo(giver) > SPEAK_RANGE) continue;
        const was =
          before !== undefined &&
          before.map === giver.map &&
          Math.max(Math.abs(before.x - giver.x), Math.abs(before.y - giver.y)) <= SPEAK_RANGE;
        if (!was) talk(giver, who);
      }
    });

    provide('heritage', {
      reply,
      check: (who: Being) => check(who),
      talk: (giver: Being, who: Being) => talk(giver, who),
      status: () => ({
        givers: engine
          .creatures()
          .filter((one: Creature) => heritageOf(one) !== undefined)
          .map((one: Creature) => ({ kind: one.kind, map: one.map, x: one.x, y: one.y })),
        pending: [...pending.keys()],
        lessons: Object.fromEntries(
          Object.entries(HERITAGES).map(([giver, h]) => [
            giver,
            { race: h.race, quests: h.quests.map(([key]) => key) },
          ]),
        ),
      }),
    });
  },
  {
    since: 'ml',
    about:
      "Mondain's Legacy's heritage: Darius makes a human an elf and Nedrick an elf a human, once they have done the other people's lessons, in the client's own race window.",
  },
);
