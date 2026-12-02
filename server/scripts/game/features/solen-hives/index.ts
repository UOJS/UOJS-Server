import { system, type Being, type Thing } from '@uojs/server/scripting';
import { PLANT_HUES } from '../plants/items.ts';
import type { Beverages } from '../../items/beverages.ts';
import { questCount } from '../../_ui/index.ts';
import {
  quest,
  type Objective,
  type ObjectiveView,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';

/**
 * The three quests of the Solen hives, from Age of Shadows on, on the quest
 * engine (game/quests/quests.ts). The hives run under both
 * Felucca and Trammel: the black colony and the red.
 *
 * - The Ambitious Solen Queen (an ambitious queen of either colony) would be
 *   the next Matriarch: kill five queens of her own colony (not the other's,
 *   nor infiltrator queens), come back, then hand her fifty zoogi fungus at
 *   once. She gives a bag of sending, ten to twelve measures of powder of
 *   translocation and 250 to 350 gold; what will not fit in the pack is owed
 *   until they come back with room.
 * - The Solen Matriarch speaks only to friends of her colony and to those on
 *   her quest; anyone may feed her a plant seed, which she eats, and offers
 *   the quest. Kill seven infiltrators of the other colony, come back, pour
 *   eight gallons of water (forty measures: a pitcher holds five) into the
 *   water vats of her lair (under Trammel for the red, Felucca for the
 *   black), come back: they are made a friend of her colony. Then she turns a
 *   pile of zoogi fungus (handed to her, or picked from her menu's "Process
 *   zoogi fungus") into powder of translocation, a measure for each two up
 *   to a hundred, and gives 250 to 350 gold. A friend asks again, to have
 *   more fungus processed.
 * - A friend of a colony is not set upon by its solens, workers, warriors,
 *   queens and infiltrators alike, nor are their pets; their pets will not
 *   go for those solens. Hurting one of the colony ends the friendship:
 *   "The solen revoke their friendship." A player is a friend of one colony
 *   at most (`solenFriendship` in what is saved of them).
 * - The Naturalist (in several towns) wants the Solen Hive's four egg nests
 *   studied: thirty seconds standing in each, unbroken (at fifteen the notes
 *   are written up). A fifth, secret nest may be studied too. He gives a
 *   seed of a random plant, rare pink, magenta or aqua, or, for one who
 *   studied the secret nest, rare fire red, white or black.
 *
 * Every quest may be taken again at once, and cancelled at any time with
 * nothing to give back. Each quester, asked by someone on another quest,
 * says they seem busy. A quest's killing objective lets its creatures set
 * upon a young player.
 *
 * The questers are placed by the world's spawns, the water vats by the
 * world's decoration ([decorate, from "Britannia/solen matriarch quest.cfg").
 * Staff see how things stand, and make a picked player a friend of a colony
 * or of none, with "[solen". Offered as "solen".
 *
 * Differences: the seed's plant cannot be grown, as this server has no
 * plant system yet. A friend ordering a pet at one of the colony is not
 * told "You can not force your pet to attack a creature you are protected
 * from.": the pet simply will not fight it. A friend
 * who attacks one of the colony is fought back at once, though the
 * friendship ends only when one is hurt.
 */

const AMBITIOUS = 'ambitious queen';
const MATRIARCH = 'solen matriarch';
const STUDY = 'study of solen';

type Colony = 'red' | 'black';
const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const COLONY: Readonly<Record<string, Colony>> = Object.fromEntries([
  ...[
    'redsolenqueen',
    'redsolenwarrior',
    'redsolenworker',
    'redsoleninfiltratorqueen',
    'redsoleninfiltratorwarrior',
  ].map((kind) => [kind, 'red'] as const),
  ...[
    'blacksolenqueen',
    'blacksolenwarrior',
    'blacksolenworker',
    'blacksoleninfiltratorqueen',
    'blacksoleninfiltratorwarrior',
  ].map((kind) => [kind, 'black'] as const),
]);
const QUEENS: Readonly<Record<Colony, string>> = { red: 'redsolenqueen', black: 'blacksolenqueen' };
/** The infiltrators a matriarch of a colony wants dead: the other colony's. */
const INFILTRATORS: Readonly<Record<Colony, readonly string[]>> = {
  red: ['blacksoleninfiltratorwarrior', 'blacksoleninfiltratorqueen'],
  black: ['redsoleninfiltratorwarrior', 'redsoleninfiltratorqueen'],
};
const QUESTER_KINDS = [
  'redambitioussolenqueen',
  'blackambitioussolenqueen',
  'redsolenmatriarch',
  'blacksolenmatriarch',
  'naturalist',
];

/** The egg nests of the Solen Hive (NestArea.cs), each as rectangles of [x, y, width, height]; the last is the secret one. */
const NESTS: readonly {
  special: boolean;
  rects: readonly (readonly [number, number, number, number])[];
}[] = [
  { special: false, rects: [[5861, 1787, 26, 25]] },
  {
    special: false,
    rects: [
      [5734, 1788, 14, 50],
      [5748, 1800, 3, 34],
      [5751, 1808, 2, 20],
    ],
  },
  { special: false, rects: [[5907, 1908, 19, 43]] },
  {
    special: false,
    rects: [
      [5721, 1926, 24, 29],
      [5745, 1935, 7, 22],
    ],
  },
  {
    special: true,
    rects: [
      [5651, 1853, 21, 32],
      [5672, 1857, 6, 20],
    ],
  },
];
const NEST_COUNT = NESTS.filter((nest) => !nest.special).length;
const nestAt = (x: number, y: number): number =>
  NESTS.findIndex((nest) =>
    nest.rects.some(([rx, ry, w, h]) => x >= rx && x < rx + w && y >= ry && y < ry + h),
  );

/** The pieces of the water vats facing east and south, and where the vats of the lair stand (pouring asks of the add-on's spot; a piece stands at most three tiles from it). */
const VAT_PIECES = new Set([
  0x1558, 0x14de, 0x1552, 0x14df, 0x1554, 0x1559, 0x1550, 0x1555, 0x14d7, 0x1551, 0x1556,
]);
const inLair = (x: number, y: number): boolean =>
  x > 5784 - 2 && x < 5814 + 4 && y > 1903 - 2 && y < 1934 + 4;
/** The map each colony's vats are on: the red colony's under Trammel, the black's under Felucca. */
const VAT_MAP: Readonly<Record<Colony, number>> = { red: 1, black: 0 };

/** The plants the Naturalist's seeds may be of (Naturalist.OnTalk). */
const PLANTS = [
  'campion flowers',
  'poppies',
  'snowdrops',
  'bulrushes',
  'lilies',
  'pampas grass',
  'rushes',
  'elephant ear plant',
  'fern',
  'ponytail palm',
  'small palm',
  'century plant',
  'water plant',
  'snake plant',
  'prickly pear cactus',
  'barrel cactus',
  'tribarrel cactus',
];

const oneOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

interface Owed {
  bag: boolean;
  powder: boolean;
  gold: boolean;
}

export interface Solen {
  /** The colony someone is a friend of, if any. */
  friendOf(who: Being): Colony | undefined;
  /** Makes a player a friend of a colony, or of none. */
  befriend(who: Being, colony: Colony | undefined): void;
  status(): {
    questers: Record<string, number>;
    vats: number;
    on: Record<string, number>;
    friends: { red: number; black: number };
  };
}

export default system(
  'solen',
  ({ engine, shard, provide, use, after, onGive, onHurt, onDeath, forbid, command }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    const colonyOf = (q: Pick<Quest, 'data'>): Colony => (q.data['red'] === true ? 'red' : 'black');

    // ---- friendship (SolenHelper) ------------------------------------------------------

    /** The player who answers for someone: themselves, or a pet's or a summoned creature's master. */
    const answering = (who: Being): Being | undefined =>
      who.isPlayer ? who : who.master?.isPlayer ? who.master : undefined;
    const friendOf = (who: Being): Colony | undefined => {
      const player = answering(who);
      const colony = player?.saved['solenFriendship'];
      return colony === 'red' || colony === 'black' ? colony : undefined;
    };
    const befriend = (who: Being, colony: Colony | undefined): void =>
      who.save('solenFriendship', colony);
    const colonyOfCreature = (who: Being): Colony | undefined =>
      who.isPlayer || who.masterSerial !== undefined ? undefined : COLONY[bare(who.kind)];

    // A solen leaves friends of its colony, and their pets, alone (IsEnemy), unless they have gone for it; their pets will not go for it.
    forbid('harm', (by, target) => {
      const mine = colonyOfCreature(by);
      if (mine && friendOf(target) === mine && !by.quarrels.aggressors.has(target.serial))
        return true;
      const theirs = colonyOfCreature(target);
      if (theirs && !by.isPlayer && by.masterSerial !== undefined && friendOf(by) === theirs)
        return true;
      return undefined;
    });

    /** OnRedDamage and OnBlackDamage: a friend who hurts one of the colony is a friend no longer. */
    function hurtBy(solen: Being, by: Being | undefined): void {
      const colony = colonyOfCreature(solen);
      const player = by && answering(by);
      if (!colony || !player || friendOf(player) !== colony) return;
      player.tellCliloc(1054103, player, { hue: 0x3b2 }); // The solen revoke their friendship. You will now be considered an intruder.
      befriend(player, undefined);
    }
    onHurt((who, by) => hurtBy(who, by));
    onDeath((victim, killer) => {
      if (!victim.isPlayer) hurtBy(victim, killer);
    });

    // ---- what the questers hand out -----------------------------------------------------

    /** PlaceInBackpack: into the pack if it fits there, or not at all. */
    function place(who: Being, what: string, graphic: number, amount = 1): Thing | undefined {
      const pack = who.pack;
      if (!pack || !pack.fits(graphic, amount)) return undefined;
      return who.give(what, amount);
    }
    const faceTo = (npc: Being, who: Being): void => {
      const dx = Math.sign(who.x - npc.x);
      const dy = Math.sign(who.y - npc.y);
      if (dx !== 0 || dy !== 0)
        npc.face(
          [
            [7, 0, 1],
            [6, -1, 2],
            [5, 4, 3],
          ][dy + 1]![dx + 1]!,
        );
    };

    /** AmbitiousQueenQuest.GiveRewardTo: what is still owed after giving what fits. */
    function ambitiousReward(who: Being, owed: Owed): Owed {
      const left = { ...owed };
      if (left.bag && place(who, 'bag of sending', 0x0e76)) {
        who.tellCliloc(1054074, undefined, { hue: 0x59 }); // You have been given a bag of sending.
        left.bag = false;
      }
      if (left.powder && place(who, 'powder of translocation', 0x26b8, between(10, 12))) {
        who.tellCliloc(1054075, undefined, { hue: 0x59 }); // You have been given some powder of translocation.
        left.powder = false;
      }
      if (left.gold && place(who, 'gold', 0x0eed, between(250, 350))) {
        who.tellCliloc(1054076, undefined, { hue: 0x59 }); // You have been given some gold.
        left.gold = false;
      }
      return left;
    }
    const owesNothing = (owed: Owed): boolean => !owed.bag && !owed.powder && !owed.gold;

    /** SolenMatriarchQuest.GiveRewardTo. */
    function matriarchReward(who: Being): boolean {
      if (!place(who, 'gold', 0x0eed, between(250, 350))) return false;
      who.tellCliloc(1054076); // You have been given some gold.
      return true;
    }

    const killsProgress = (o: ObjectiveView, label: number) =>
      o.completed ? undefined : questCount({ heading: label, count: o.progress, of: o.max });

    // ---- the Ambitious Solen Queen --------------------------------------------------------

    quest({
      key: AMBITIOUS,
      name: 1054146, // Ambitious Solen Queen Quest
      offer: 1054060, // <I>The Solen queen considers you eagerly for a moment then says,</I> Yes. Yes, I think you could be of use...
      picture: 0x15c9,
      restartDelay: 0,
      since: 'aos',
      conversations: {
        'dont offer': { message: 1054059, logged: false }, // <I>The Solen queen considers you for a moment then says,</I> Hmmm... I could perhaps benefit from your assistance, but you seem to be busy...
        accept: { message: 1054061, onRead: (q) => void q.addObjective('kill queens') }, // <I>The Solen queen smiles as you decide to help her.</I> Excellent. We'll worry about the zoogi fungus later...
        'during kills': { message: 1054066, logged: false }, // <I>The Solen queen looks up as you approach.</I> You're back, but you have not yet eliminated 5 queens from my colony...
        'gather fungi': { message: 1054068, onRead: (q) => void q.addObjective('gather fungi') }, // <I>The Solen queen looks pleased to see you.</I> Splendid! ... gather some zoogi fungus for me...
        'during fungi': { message: 1054070, logged: false }, // <I>The Solen queen looks up as you approach.</I> Do you have the zoogi fungus?...
        end: {
          message: 1054073, // <I>The Solen queen smiles as she takes the zoogi fungus from you.</I> Wonderful! ... Please accept this bag of sending and some powder of translocation as a reward...
          onRead(q) {
            const owed = ambitiousReward(q.who, { bag: true, powder: true, gold: true });
            if (owesNothing(owed)) return q.complete();
            q.set('owed', owed);
            q.addConversation('full pack');
          },
        },
        // <I>The Solen queen looks at you with a smile.</I> While I'd like to finish conducting our business, it seems that you're a bit overloaded with equipment at the moment...
        'full pack': {
          message: 1054077,
          onRead: (q) => void q.addObjective('get reward', { ...(q.data['owed'] as Owed) }),
        },
        'full pack again': { message: 1054077, logged: false },
        end2: { message: 1054078, onRead: (q) => q.complete() }, // <I>The Solen queen looks up as you approach.</I> Ah good, you've returned. I will conclude our business by giving you any remaining rewards...
      },
      objectives: {
        'kill queens': {
          message: (o) => (colonyOf(o.quest) === 'red' ? 1054062 : 1054063), // Kill 5 red/black solen queens.
          max: 5,
          renderProgress: (o) => killsProgress(o, colonyOf(o.quest) === 'red' ? 1054064 : 1054065), // Red/Black Solen Queens killed:
          ignoresYoung: (o, creature) =>
            !o.completed && bare(creature.kind) === QUEENS[colonyOf(o.quest)],
          onKill(o, victim) {
            if (bare(victim.kind) === QUEENS[colonyOf(o.quest)]) o.setProgress(o.progress + 1);
          },
          onComplete: (o) => void o.quest.addObjective('return after kills'),
        },
        // You've completed your task of slaying solen queens. Return to the ambitious queen who asked for your help.
        'return after kills': {
          message: 1054067,
          onComplete: (o) => o.quest.addConversation('gather fungi'),
        },
        // Gather zoogi fungus until you have 50 of them, then give them to the ambitious queen you are helping.
        'gather fungi': { message: 1054069, onComplete: (o) => o.quest.addConversation('end') },
        'get reward': { message: 1054148, onComplete: (o) => o.quest.addConversation('end2') }, // Return to the ambitious solen queen for your reward.
      },
      onAccept: (q) => q.addConversation('accept'),
    });

    /** BaseAmbitiousSolenQueen.OnTalk. */
    function ambitiousTalk(npc: Being, who: Being, colony: Colony): void {
      faceTo(npc, who);
      const engineOf = quests();
      if (!engineOf) return;
      const q = engineOf.of(who);
      if (q?.key === AMBITIOUS && colonyOf(q) === colony) {
        if (q.inProgress('kill queens')) return q.addConversation('during kills');
        const back = q.find('return after kills');
        if (back && !back.completed) return back.complete();
        if (q.inProgress('gather fungi')) return q.addConversation('during fungi');
        const last = q.find('get reward');
        if (!last || last.completed) return;
        const owed = ambitiousReward(who, {
          bag: last.data['bag'] === true,
          powder: last.data['powder'] === true,
          gold: last.data['gold'] === true,
        });
        for (const [key, value] of Object.entries(owed)) last.set(key, value);
        if (owesNothing(owed)) last.complete();
        else q.addConversation('full pack again');
        return;
      }
      if (!q && engineOf.canOffer(who, AMBITIOUS).ok)
        engineOf.offer(who, AMBITIOUS, { red: colony === 'red' });
      else engineOf.showConversation(who, AMBITIOUS, 'dont offer');
    }

    // ---- the Solen Matriarch ---------------------------------------------------------------

    quest({
      key: MATRIARCH,
      name: 1054147, // Solen Matriarch Quest
      // <I>The Solen Matriarch smiles happily as you greet her.</I> Hello again. It is always good to see a friend of our colony... /
      // <I>The Solen Matriarch smiles happily as she eats the seed you offered.</I> I think you for that seed... I could make you a friend of my colony...
      offer: (who, data) =>
        friendOf(who) === (data['red'] === true ? 'red' : 'black') ? 1054083 : 1054082,
      picture: 0x15c9,
      restartDelay: 0,
      since: 'aos',
      conversations: {
        // <I>The Solen Matriarch smiles as you greet her.</I> It is good to see you again. I would offer to process some zoogi fungus for you, but you seem to be busy... /
        // <I>The Solen Matriarch smiles as she eats the seed you offered.</I> Thank you for that seed... I would offer to make you a friend of my colony, but you seem to be busy...
        'dont offer': {
          message: (q) => (q.data['friend'] === true ? 1054081 : 1054079),
          logged: false,
        },
        accept: { message: 1054084, onRead: (q) => void q.addObjective('kill infiltrators') }, // <I>The Solen Matriarch looks pleased that you've accepted.</I> Very good. Please start by hunting some infiltrators...
        'during kills': { message: 1054089, logged: false }, // <I>The Solen Matriarch looks up as you approach.</I> You're back, but you have not yet eliminated 7 infiltrators...
        'gather water': { message: 1054091, onRead: (q) => void q.addObjective('gather water') }, // <I>The Solen Matriarch nods favorably as you approach her.</I> Marvelous! ... Please decant 8 gallons of fresh water into our water vats.
        'during water': { message: 1054094, logged: false }, // <I>The Solen Matriarch looks up as you approach.</I> You're back, but you have not yet gathered 8 gallons of water...
        // <I>The Solen Matriarch listens as you report the completion of your tasks to her.</I> I give you my thanks for your help, and I will gladly process some zoogi fungus... /
        // ... and I will gladly make you a friend of my solen colony...
        'process fungi': {
          message: (q) => (q.data['wasFriend'] === true ? 1054097 : 1054096),
          onRead: (q) => void q.addObjective('process fungi'),
        },
        'during fungi': { message: 1054099, logged: false }, // <I>The Solen Matriarch smiles as you greet her.</I> I will gladly process some zoogi fungus into powder of translocation for you...
        // <I>The Solen Matriarch looks at you with a smile.</I> While I'd like to finish conducting our business, it seems that you're a bit overloaded with equipment at the moment...
        'full pack': { message: 1054102, onRead: (q) => void q.addObjective('get reward') },
        'full pack again': { message: 1054102, logged: false },
        end: { message: 1054101, onRead: (q) => q.complete() }, // <I>The Solen Matriarch smiles as you greet her.</I> Ah good, you've returned. I will conclude our business by giving you gold I owe you...
      },
      objectives: {
        'kill infiltrators': {
          message: (o) => (colonyOf(o.quest) === 'red' ? 1054086 : 1054085), // Kill 7 black/red solen infiltrators.
          max: 7,
          renderProgress: (o) => killsProgress(o, colonyOf(o.quest) === 'red' ? 1054088 : 1054087), // Black/Red Solen Infiltrators killed:
          ignoresYoung: (o, creature) =>
            !o.completed && INFILTRATORS[colonyOf(o.quest)].includes(bare(creature.kind)),
          onKill(o, victim) {
            if (INFILTRATORS[colonyOf(o.quest)].includes(bare(victim.kind)))
              o.setProgress(o.progress + 1);
          },
          onComplete: (o) => void o.quest.addObjective('return after kills'),
        },
        // You've completed your task of slaying solen infiltrators. Return to the Matriarch who gave you this task.
        'return after kills': {
          message: 1054090,
          onComplete: (o) => o.quest.addConversation('gather water'),
        },
        'gather water': {
          message: 1054092, // Gather 8 gallons of water for the water vats of the solen ant lair.
          max: 40,
          renderProgress: (o) =>
            o.completed
              ? undefined
              : questCount({ heading: 1054093, count: Math.floor(o.progress / 5), of: o.max / 5 }), // Gallons of Water gathered:
          onComplete: (o) => void o.quest.addObjective('return after water'),
        },
        'return after water': {
          message: 1054095, // You've completed your task of gathering water. Return to the Matriarch who gave you this task.
          onComplete(o) {
            const q = o.quest;
            q.set('wasFriend', friendOf(q.who) === colonyOf(q));
            q.addConversation('process fungi');
            befriend(q.who, colonyOf(q));
          },
        },
        'process fungi': {
          message: 1054098, // Give the Solen Matriarch a stack of zoogi fungus to process into powder of translocation.
          onComplete(o) {
            if (matriarchReward(o.quest.who)) o.quest.complete();
            else o.quest.addConversation('full pack');
          },
        },
        'get reward': { message: 1054149, onComplete: (o) => o.quest.addConversation('end') }, // Return to the solen matriarch for your reward.
      },
      onAccept: (q) => q.addConversation('accept'),
    });

    const onMatriarchQuest = (who: Being, colony: Colony): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === MATRIARCH && colonyOf(q) === colony ? q : undefined;
    };

    /** BaseSolenMatriarch.OnTalk. */
    function matriarchTalk(npc: Being, who: Being, colony: Colony): void {
      faceTo(npc, who);
      const engineOf = quests();
      if (!engineOf) return;
      const q = onMatriarchQuest(who, colony);
      if (q) {
        if (q.inProgress('kill infiltrators')) return q.addConversation('during kills');
        const kills = q.find('return after kills');
        if (kills && !kills.completed) return kills.complete();
        if (q.inProgress('gather water')) return q.addConversation('during water');
        const water = q.find('return after water');
        if (water && !water.completed) return water.complete();
        if (q.inProgress('process fungi')) return q.addConversation('during fungi');
        const last = q.find('get reward');
        if (!last || last.completed) return;
        if (matriarchReward(who)) last.complete();
        else q.addConversation('full pack again');
        return;
      }
      if (friendOf(who) !== colony) return;
      offerMatriarch(who, colony);
    }

    function offerMatriarch(who: Being, colony: Colony): void {
      const engineOf = quests();
      if (!engineOf) return;
      if (!engineOf.of(who) && engineOf.canOffer(who, MATRIARCH).ok)
        engineOf.offer(who, MATRIARCH, { red: colony === 'red' });
      else
        engineOf.showConversation(who, MATRIARCH, 'dont offer', {
          friend: friendOf(who) === colony,
        });
    }

    /** BaseSolenMatriarch.OnGivenFungi: a measure of powder for each two fungi, up to a hundred. */
    function givenFungi(npc: Being, who: Being, fungi: Thing, colony: Colony): void {
      faceTo(npc, who);
      const o = onMatriarchQuest(who, colony)?.find('process fungi');
      if (!o || o.completed) return;
      const amount = Math.min(100, Math.floor(fungi.amount / 2));
      if (amount <= 0) return;
      fungi.consume(amount * 2 >= fungi.amount ? fungi.amount : amount * 2);
      // AddToBackpack: at their feet, if it will not go in.
      if (!place(who, 'powder of translocation', 0x26b8, amount))
        who.drop('powder of translocation', amount);
      who.tellCliloc(1054100); // You receive some powder of translocation.
      o.complete();
    }

    // ---- the Naturalist --------------------------------------------------------------------

    quest({
      key: STUDY,
      name: 1054041, // "Study of the Solen Hive"
      offer: 1054042, // <I>The Naturalist looks up from his notes, regarding you with a hopeful look in his eyes.</I> Um..yes..excuse me...
      picture: 0x15c7,
      restartDelay: 0,
      since: 'aos',
      conversations: {
        'dont offer': { message: 1054052, logged: false }, // <I>The Naturalist looks up from his scribbled notes.</I> Greetings! ... You seem a little preoccupied with another task right now...
        accept: {
          message: 1054043,
          onRead: (q) => void q.addObjective('study nests', { studied: [], state: 0 }),
        }, // Ah! This is splendid news! Each time an assistant travels into the Solen Hive...
        'during study': { message: 1054049, logged: false }, // <I>The Naturalist looks up from his notes with a frustrated look on his face.</I> Haven't you finished the task I appointed you yet?...
        end: { message: 1054050, onRead: (q) => q.complete() }, // <I>The Naturalist looks up from his notes with a pleased expression on his face.</I> Ah! Thank you, my goodly apprentice!...
        'special end': { message: 1054051, onRead: (q) => q.complete() }, // <I>The Naturalist looks up from his notes with an ecstatic look upon his face.</I> Oh my! These notes you've brought me...
        'full pack': { message: 1054053, logged: false }, // <I>The Naturalist looks at you with a friendly expression.</I> I see you've returned with information for me...
      },
      objectives: {
        'study nests': {
          message: 1054044, // Find an entrance to the Solen Hive, and search within for the Solen Egg Nests...
          max: NEST_COUNT,
          // Every nest, the secret one too, may be studied until they report back (GetTimerEvent is always true).
          timer: () => true,
          check: studyNests,
          renderProgress: (o) => killsProgress(o, 1054055), // Solen Nests Studied :
          onComplete: (o) => void o.quest.addObjective('return to naturalist'),
        },
        // You have studied enough Solen Egg Nests to gather a fair amount of useful information. Return to the Naturalist who gave you this task.
        'return to naturalist': {
          message: 1054048,
          renderProgress: () => questCount({ heading: 1054055, count: NEST_COUNT, of: NEST_COUNT }), // Solen Nests Studied :
        },
      },
      onAccept(q) {
        const naturalist = shard.being(Number(q.data['naturalist']));
        naturalist?.sound(0x431);
        q.addConversation('accept');
      },
    });

    /** StudyNestsObjective.CheckProgress, twice a second. */
    function studyNests(o: Objective): void {
      const who = o.quest.who;
      const underground = who.map === 0 || who.map === 1;
      const studied = (o.data['studied'] as number[] | undefined) ?? [];
      const current = o.data['current'] as number | undefined;
      const state = (o.data['state'] as number | undefined) ?? 0;
      if (current !== undefined) {
        const nest = NESTS[current]!;
        if (underground && nestAt(who.x, who.y) === current) {
          if (state === 0) return;
          // By the real clock: what an objective knows is saved, and the game's own clock begins again when the shard does.
          const time = (Date.now() - Number(o.data['begin'] ?? 0)) / 1000;
          if (time > 30) {
            o.set('studied', [...studied, current]);
            o.set('state', 0);
            if (nest.special) {
              who.tellCliloc(1054057); // You complete your examination of this bizarre Egg Nest. The Naturalist will undoubtedly be quite interested in these notes!
              o.set('special', true);
            } else {
              who.tellCliloc(1054054); // You have completed your study of this Solen Egg Nest. You put your notes away.
              if (!o.completed) o.setProgress(o.progress + 1);
            }
          } else if (state === 1 && time > 15) {
            if (!nest.special) who.tellCliloc(1054058); // You begin recording your completed notes on a bit of parchment.
            o.set('state', 2);
          }
        } else {
          if (state !== 0) who.tellCliloc(1054046); // You abandon your study of the Solen Egg Nest without gathering the needed information.
          o.set('current', undefined);
        }
        return;
      }
      if (!underground) return;
      const found = nestAt(who.x, who.y);
      if (found < 0) return;
      o.set('current', found);
      o.set('begin', Date.now());
      if (studied.includes(found)) {
        o.set('state', 0);
        return who.tellCliloc(1054047); // You glance at the Egg Nest, realizing you've already studied this one.
      }
      o.set('state', 1);
      who.tellCliloc(NESTS[found]!.special ? 1054056 : 1054045); // You notice something very odd about this Solen Egg Nest. You begin taking notes. / You begin studying the Solen Egg Nest to gather information.
      who.sound(who.female ? 0x30b : 0x419);
    }

    /** Naturalist.OnTalk. */
    function naturalistTalk(npc: Being, who: Being): void {
      const engineOf = quests();
      if (!engineOf) return;
      const q = engineOf.of(who);
      // The one who set the study hears of it (saved, they are there after a restart); with that one gone from the world, any does.
      const setBy = q?.key === STUDY ? shard.being(Number(q.data['naturalist'])) : undefined;
      const theirs =
        q?.data['naturalist'] === npc.serial ||
        !setBy ||
        setBy.dead ||
        bare(setBy.kind) !== 'naturalist';
      if (q?.key === STUDY && theirs) {
        const study = q.find('study nests');
        if (!study) return;
        if (!study.completed) {
          npc.sound(0x41f);
          return q.addConversation('during study');
        }
        const back = q.find('return to naturalist');
        if (!back || back.completed) return;
        const special = study.data['special'] === true;
        const colour = special
          ? oneOf(['fire red', 'white', 'black'])
          : oneOf(['pink', 'magenta', 'aqua']);
        const seed = place(who, 'seed', 0x0dcf);
        if (!seed) return q.addConversation('full pack');
        seed.set('plantType', oneOf(PLANTS));
        seed.set('plantHue', colour);
        seed.setHue(PLANT_HUES[colour]!.hue);
        back.complete();
        npc.sound(0x449);
        npc.sound(0x41b);
        return q.addConversation(special ? 'special end' : 'end');
      }
      if (!q && engineOf.canOffer(who, STUDY).ok) {
        npc.sound(0x42f);
        engineOf.offer(who, STUDY, { naturalist: npc.serial });
      } else {
        npc.sound(0x448);
        engineOf.showConversation(who, STUDY, 'dont offer');
      }
    }

    // ---- the questers ----------------------------------------------------------------------

    after(0, () => {
      const engineOf = quests();
      if (!engineOf) return;
      for (const colony of ['red', 'black'] as const) {
        engineOf.quester(`${colony}ambitioussolenqueen`, {
          talk: (npc, who) => ambitiousTalk(npc, who, colony),
        });
        engineOf.quester(`${colony}solenmatriarch`, {
          canTalk: (_npc, who) =>
            friendOf(who) === colony || onMatriarchQuest(who, colony) !== undefined,
          talk: (npc, who) => matriarchTalk(npc, who, colony),
          // "Process zoogi fungus", while she would.
          menu: (npc, who) =>
            !who.dead && onMatriarchQuest(who, colony)?.inProgress('process fungi')
              ? [
                  {
                    cliloc: 6184,
                    range: 12,
                    run: () =>
                      who.pickThen((picked) => {
                        const fungi = picked?.thing;
                        if (!picked) return who.tellCliloc(1042021, undefined, { hue: 0x59 }); // Cancelled.
                        if (fungi?.kind !== 'zoogi fungus') return;
                        if (!who.pack || !fungi.isWithin(who.pack)) return who.tellCliloc(1042001); // That must be in your pack for you to use it.
                        givenFungi(npc, who, fungi, colony);
                      }),
                  },
                ]
              : [],
        });
      }
      engineOf.quester('naturalist', { talk: naturalistTalk });

      // Water poured into the vats of a matriarch's lair (Beverage.Pour_OnTarget).
      use<Beverages>('beverages')?.onPour((by, vessel, into, state) => {
        if (
          state.drink !== 'water' ||
          !VAT_PIECES.has(into.graphic) ||
          !into.spot ||
          !inLair(into.spot.x, into.spot.y)
        )
          return false;
        const q = quests()?.of(by);
        const o = q?.key === MATRIARCH ? q.find('gather water') : undefined;
        if (!q || !o || o.completed || into.map !== VAT_MAP[colonyOf(q)]) return true;
        const poured = Math.min(state.quantity, o.max - o.progress);
        use<Beverages>('beverages')?.fill(vessel, 'water', state.quantity - poured);
        o.setProgress(o.progress + poured);
        return true;
      });
    });

    const questerColony = (kind: string): Colony => (kind.startsWith('red') ? 'red' : 'black');
    onGive((giver, receiver, thing) => {
      const kind = bare(receiver.kind);
      if (!giver.isPlayer) return undefined;
      // BaseAmbitiousSolenQueen.OnDragDrop: the fifty zoogi fungus, all at once.
      if (kind === 'redambitioussolenqueen' || kind === 'blackambitioussolenqueen') {
        const q = quests()?.of(giver);
        if (
          thing.kind !== 'zoogi fungus' ||
          q?.key !== AMBITIOUS ||
          colonyOf(q) !== questerColony(kind)
        )
          return undefined;
        faceTo(receiver, giver);
        const o = q.find('gather fungi');
        if (!o || o.completed) return undefined;
        if (thing.amount < 50) {
          giver.tellCliloc(1054072, receiver); // Our arrangement was for 50 of the zoogi fungus. Please return to me when you have that amount.
          return false;
        }
        const all = thing.amount === 50;
        thing.consume(50);
        o.complete();
        return all;
      }
      // BaseSolenMatriarch.OnDragDrop: a seed is eaten, and the quest offered; zoogi fungus is processed.
      if (kind === 'redsolenmatriarch' || kind === 'blacksolenmatriarch') {
        const colony = questerColony(kind);
        if (thing.kind === 'seed') {
          if (onMatriarchQuest(giver, colony))
            giver.tellCliloc(1054080, receiver); // Thank you for that plant seed. Those have such wonderful flavor.
          else offerMatriarch(giver, colony);
          thing.consume(thing.amount);
          return true;
        }
        if (thing.kind === 'zoogi fungus') {
          givenFungi(receiver, giver, thing, colony);
          return !thing.exists;
        }
      }
      return undefined;
    });

    // ---- for staff -------------------------------------------------------------------------

    function status(): ReturnType<Solen['status']> {
      const questers: Record<string, number> = Object.fromEntries(
        QUESTER_KINDS.map((kind) => [kind, 0]),
      );
      for (const one of engine.creatures())
        if (questers[one.kind] !== undefined) questers[one.kind]!++;
      let vats = 0;
      for (const map of [0, 1]) {
        for (const [x, y] of [
          [5806, 1919],
          [5797, 1926],
        ] as const)
          if (shard.thingsAt({ map, x, y }).some((thing) => thing.graphic === 0x1558)) vats++;
      }
      const on: Record<string, number> = { [AMBITIOUS]: 0, [MATRIARCH]: 0, [STUDY]: 0 };
      const friends = { red: 0, black: 0 };
      for (const who of shard.players()) {
        const key = quests()?.of(who)?.key;
        if (key && on[key] !== undefined) on[key]!++;
        const colony = friendOf(who);
        if (colony) friends[colony]++;
      }
      return { questers, vats, on, friends };
    }

    command('solen', {
      access: 'gm',
      usage: 'solen [friend red | black | none]',
      help: "shows the Solen quests' questers, water vats and players; with friend, makes a player you pick a friend of a colony, or of none",
      async run(by, args) {
        if (args[0] === 'friend') {
          const colony =
            args[1] === 'red' || args[1] === 'black'
              ? args[1]
              : args[1] === 'none'
                ? undefined
                : null;
          if (colony === null) return by.tell('Usage: [solen friend red | black | none');
          const picked = await by.pick('Whom?', { ground: false });
          const who = picked?.being;
          if (!who?.isPlayer) return by.tell('That is not a player.');
          befriend(who, colony);
          return by.tell(
            `${who.name} is ${colony ? `a friend of the ${colony} solen colony` : 'a friend of neither solen colony'}.`,
          );
        }
        const now = status();
        by.tell(
          `Questers: ${Object.entries(now.questers)
            .map(([kind, n]) => `${kind} ${n}`)
            .join(', ')}. Water vats placed: ${now.vats} of 4 ([decorate places them).`,
        );
        by.tell(
          `On the quests: ${Object.entries(now.on)
            .map(([key, n]) => `${key} ${n}`)
            .join(', ')}. Friends in the game: red ${now.friends.red}, black ${now.friends.black}.`,
        );
      },
    });

    provide('solen', { friendOf, befriend, status } satisfies Solen);
  },
  {
    since: 'aos',
    about:
      "The Solen hives' quests: the Ambitious Solen Queen, the Solen Matriarch and her colony's friendship, and the Naturalist's study of the egg nests.",
  },
);
