import {
  effectiveEntries,
  system,
  type Being,
  type Shape,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { fillTreasure, findIn } from './_data.ts';
import {
  quest,
  randomBrightHue,
  type Objective,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';

/**
 * Haochi's Trials, the quest of a new samurai at the
 * samurai's dojo on Malas, from Samurai Empire on (offered until Mondain's
 * Legacy's Publish 44 ended it), on the quest
 * engine (game/quests/quests.ts): the quest, its
 * objectives and conversations, its people and creatures
 * (features/dojo-quests/people-haochi.ts), its things (features/dojo-quests/items.ts),
 * and the regions that run it ("Samurai start
 * location" and the quest regions within it).
 *
 * It is offered to a samurai (profession 6) on no quest who steps into the
 * courtyard by the faded sign (QuestOfferRegion, 368,772 7x5); it is a
 * tutorial, never offered again once taken, done or cancelled. Stepping
 * into the shrine east of the courtyard (CancelQuestRegion, 388,772 9x9)
 * while on it asks whether to cancel it, and does not let them in. Leaving
 * the courtyard (360-400 x 760-780) the first time explains the radar map.
 * Then Daimyo Haochi sets seven trials, each behind a gate his guardsmen
 * keep shut (QuestNoEntryRegion, 1063163) until the trial is given:
 *
 * 1. down the green path (reaching it completes the step) two troubled
 *    groups: kill three young ronin or three cursed souls (each kill told,
 *    1063038/1063039; the first of each a word on karma). Haochi gives a
 *    leather do;
 * 2. down the yellow path a test of courage: attack the fierce dragon or the
 *    deadly imp. Haochi gives leather suneate to one who faced the dragon;
 * 3. down the blue path the injured wolves: kill one (Honorable Execution is
 *    what Haochi asks). Haochi gives leather hiro sode;
 * 4. down the red path the gypsy Relnia and the diseased cats that plague
 *    her: hand her gold (she takes one coin, deliberately, not to rob new
 *    players) or kill a cat. Haochi gives one who
 *    gave her gold a bag of leather hiro sode and a jin-baori;
 * 5. fetch Haochi's katana from the treasure room (the tile by it hands it
 *    over); one thing may be taken from the treasure chests, and Haochi will
 *    know (1063077); a second is refused (1063247). The chests are full again
 *    two minutes after anything is taken. A lost katana is told of by
 *    Haochi, and the tile hands over another;
 * 6. light a candle by the altar;
 * 7. kill three young ninja. Haochi gives a daisho of one to three magic
 *    properties (10 to 30) and a leather do
 *    of one to three (10 to 20), and the quest is done.
 *
 * Every reward goes into the pack. The quest's own regions
 * are marked out here, not being in the content's
 * regions. The trials' gates keep out every
 * pet and summoned creature, whoever's it is and however far its master has
 * come (only a player can be on the quest); wild creatures come and go.
 *
 * The world's spawns place its people (Haochi, his guardsmen,
 * Relnia, the dragon and the imp), and none of the trials' fighters at
 * all. "[haochi" (admins) raises
 * what is not yet there: the quest's things from its decoration file
 * "Malas/haochi's trials quest.cfg" (the candles, the treasure chests and
 * the katana's tile, which the world's [decorate leaves out); a spawner for
 * each of the quest's people at its point in the spawn files, unless one
 * stands there already; and spawners for the trials' fighters, inferred
 * from the quest's words and the dojo's rooms as the map has them: four
 * young ronin in the first trial's north room (337,763) and four cursed
 * souls in its south room (340,777), four injured wolves by the third
 * trial's door (345,714), three diseased cats by Relnia (382,712) and four
 * young ninja in the east hall (415,745), each two minutes to come back.
 * With "[haochi remove" and "[haochi status"; also as the "haochi" service.
 */

export interface Haochi {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; people: number; things: number; spawners: number; on: number };
  stepGenerator(generator: Thing, who: Being): void;
  useCandle(candle: Thing, by: Being): void;
}

interface MagicItems {
  enchant(
    thing: Thing,
    kind: string,
    magic: { properties: number; intensity: readonly [number, number] },
    luck?: number,
    crafted?: boolean,
    exact?: boolean,
  ): void;
}

const KEY = 'haochis trials';
const MALAS = 3;
const SAMURAI = 6;

/** Rectangles: x, y, width and height. */
type Rect = readonly [x: number, y: number, width: number, height: number];
const inRect = (r: Rect, at: { map?: number | undefined; x: number; y: number }): boolean =>
  at.map === MALAS && at.x >= r[0] && at.x < r[0] + r[2] && at.y >= r[1] && at.y < r[1] + r[3];

/** The "Samurai start location". */
const START: Rect = [320, 690, 115, 100];
const OFFER: Rect = [368, 772, 7, 5];
const CANCEL: Rect = [388, 772, 9, 9];
/** The trials' gates, and the objective each waits for. */
const GATES: readonly { rect: Rect; after: string }[] = [
  { rect: [363, 747, 6, 6], after: 'first trial intro' },
  { rect: [364, 738, 5, 4], after: 'second trial intro' },
  { rect: [363, 727, 6, 6], after: 'third trial intro' },
  { rect: [377, 722, 6, 6], after: 'fourth trial intro' },
  { rect: [391, 729, 4, 5], after: 'fifth trial intro' },
  { rect: [391, 738, 4, 4], after: 'sixth trial intro' },
  { rect: [397, 747, 4, 5], after: 'seventh trial intro' },
];
/** Where reaching completes a trial's first step (QuestCompleteObjectiveRegion). */
const REACHED: readonly { rect: Rect; completes: string }[] = [
  { rect: [333, 768, 11, 3], completes: 'first trial intro' },
  { rect: [328, 729, 22, 22], completes: 'second trial intro' },
  { rect: [328, 696, 23, 23], completes: 'third trial intro' },
  { rect: [369, 697, 23, 22], completes: 'fourth trial intro' },
];
/** The courtyard the radar map's conversation waits for them to leave. */
const COURTYARD = { x1: 360, x2: 400, y1: 760, y2: 780 };

/** The people the spawn files stand about the dojo, by kind. */
const PEOPLE = new Set(['haochi', 'haochisguardsman', 'relnia', 'deadlyimp', 'fiercedragon']);
/** The trials' fighters, which the spawn files place nowhere (inferred: see above). */
const FIGHTERS = [
  { kind: 'youngronin', count: 4, x: 337, y: 763, z: -1, range: 3 },
  { kind: 'cursedsoul', count: 4, x: 340, y: 777, z: -1, range: 4 },
  { kind: 'injuredwolf', count: 4, x: 345, y: 714, z: -1, range: 3 },
  { kind: 'diseasedcat', count: 3, x: 382, y: 712, z: -1, range: 3 },
  { kind: 'youngninja', count: 4, x: 415, y: 745, z: -1, range: 5 },
];
const FIGHTERS_BACK = 120;
const DECORATION_FILE = "Malas/haochi's trials quest.cfg";
const DECORATION_KINDS: Readonly<Record<string, string>> = {
  HonorCandle: 'honor candle',
  HaochisTreasureChest: 'haochis treasure chest',
  HaochisKatanaGenerator: 'haochis katana generator',
};

const CHEST = 'haochis treasure chest';
const CANDLE_UNLIT = 0x1433,
  CANDLE_LIT = 0x1430;
const CANDLE_SECONDS = 20;
const BAG = 0x0e76;
const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const random = (n: number): number => Math.floor(Math.random() * n);
const professionOf = (who: Being): number => Number(who.saved['profession'] ?? 0);
const rectShape = (r: Rect): Shape => [r[0], r[1], r[2], r[3]];

export default system(
  'haochi',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    after,
    command,
    onGive,
    onHarm,
    onHandle,
    forbid,
    region,
  }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    const mine = (who: Being): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === KEY ? q : undefined;
    };
    const open = (q: Quest, key: string): Objective | undefined => {
      const o = q.find(key);
      return o && !o.completed ? o : undefined;
    };
    const noRoom = (who: Being): void => who.tellCliloc(1046260); // You need to clear some space in your inventory to continue with the quest.  Come back here when you have more space in your inventory.
    /** HaochisTrialsQuest.HasLostHaochisKatana. */
    const lostKatana = (q: Quest): boolean =>
      q.inProgress('fifth trial return') && !findIn(q.who.pack, 'haochis katana');

    // ---- the quest ------------------------------------------------------------------

    quest({
      key: KEY,
      name: 1063022, // Haochi's Trials
      offer: 1063023, // <i>As you enter the courtyard you notice a faded sign. It reads: </i> Welcome to your new home, Samurai. ... Seek Daimyo Haochi for guidance. <i>Will you accept the challenge?</i>
      picture: 0x15d7,
      tutorial: true,
      restartDelay: Infinity,
      since: 'se',
      // Offered no more from Mondain's Legacy: Publish 44 (30 April 2007) ended the profession quests, new players starting in New Haven.
      canOffer: (who) => professionOf(who) === SAMURAI && !engine.era.atLeast('ml'),
      conversations: {
        accept: { message: 1049092, onRead: (q) => void q.addObjective('find haochi') }, // <I><U>Important Quest Information</U></I> ...
        radar: { message: 1063033, logged: false }, // To view the surrounding area, you should learn about the Radar Map...
        'first trial intro': {
          message: 1063029, // Greetings. I am Daimyo Haochi, the Feudal Lord of this region. ...
          onRead: (q) => void q.addObjective('first trial intro'),
        },
        'first trial kill': {
          message: 1063031, // Beyond you are two troubled groups. ...
          onRead: (q) => void q.addObjective('first trial kill', { cursedSouls: 0, youngRonin: 0 }),
        },
        'gain karma cursed soul': { message: 1063040, logged: false }, // You have just gained some karma for killing a Cursed Soul...
        'gain karma young ronin': { message: 1063041, logged: false }, // You have just lost some karma for killing a Young Ronin...
        'second trial intro': {
          // It is good that you rid the land of the Cursed Souls... / ...of those dishonorable Samurai...
          message: (q) => (q.find('first trial return')?.data['cursedSoul'] ? 1063045 : 1063046),
          onRead: (q) => void q.addObjective('second trial intro'),
        },
        'second trial attack': {
          message: 1063057, // Beyond the guards is a test of courage.  You must face your fear and attack a...
          onRead: (q) => void q.addObjective('second trial attack'),
        },
        'third trial intro': {
          // You faced the dragon knowing it would be your certain death... / Fear remains in your eyes but you have learned that not all is...
          message: (q) => (q.find('second trial return')?.data['dragon'] ? 1063060 : 1063059),
          onRead: (q) => void q.addObjective('third trial intro'),
        },
        'third trial kill': {
          message: 1063062, // A pack of wolves circle your feet. They have been injured and are in pain...
          onRead: (q) => void q.addObjective('third trial kill'),
        },
        'fourth trial intro': {
          message: 1063065, // <I>Daimyo Haochi smiles as you walk up to him. Quietly he says:</I> ...
          onRead: (q) => void q.addObjective('fourth trial intro'),
        },
        'fourth trial cats': {
          message: 1063067, // <I>You approach a disheveled gypsy standing near a small shed...
          onRead: (q) => void q.addObjective('fourth trial cats'),
        },
        'fifth trial intro': {
          // Respect comes from allowing another to make their own decisions... / You showed respect by helping another out while allowing the gypsy...
          message: (q) => (q.find('fourth trial return')?.data['killedCat'] ? 1063071 : 1063070),
          onRead: (q) => void q.addObjective('fifth trial intro', { stolenTreasure: false }),
        },
        'fifth trial return': {
          message: 1063248, // <i>The guards let you through without question, and pay you no mind as...
          onRead: (q) => void q.addObjective('fifth trial return'),
        },
        'lost sword': { message: 1063074, logged: false }, // You have lost my sword? ...
        'sixth trial intro': {
          // I thank you for returning this sword. However, you should admonished... / Thank you for returning this sword to me and leaving the remaining...
          message: (q) => (q.find('fifth trial intro')?.data['stolenTreasure'] ? 1063077 : 1063076),
          onRead: (q) => void q.addObjective('sixth trial intro'),
        },
        'seventh trial intro': {
          message: 1063079, // You have done well young Samurai. There is but one thing left to do. ...
          onRead: (q) => void q.addObjective('seventh trial intro'),
        },
        end: { message: 1063125, onRead: (q) => q.complete() }, // You have proven yourself young one. You will continue to improve as your skills...
      },
      objectives: {
        'find haochi': {
          message: 1063026, // Speak to Daimyo Haochi.
          onComplete: (o) => o.quest.addConversation('first trial intro'),
        },
        'first trial intro': {
          message: 1063030, // Follow the green path. The guards will now let you through.
          onComplete: (o) => o.quest.addConversation('first trial kill'),
        },
        'first trial kill': {
          message: 1063032, // Kill 3 Young Ronin or 3 Cursed Souls. Return to Daimyo Haochi when you have finished.
          max: 3,
          onKill(o, victim) {
            const kind = bare(victim.kind);
            const souls = Number(o.data['cursedSouls'] ?? 0);
            const ronin = Number(o.data['youngRonin'] ?? 0);
            const who = o.quest.who;
            if (kind === 'cursedsoul') {
              if (souls === 0) o.quest.addConversation('gain karma cursed soul');
              o.set('cursedSouls', souls + 1);
              who.tellCliloc(1063038, undefined, { args: String(souls + 1) }); // Cursed Souls killed:  ~1_COUNT~
            } else if (kind === 'youngronin') {
              if (ronin === 0) o.quest.addConversation('gain karma young ronin');
              o.set('youngRonin', ronin + 1);
              who.tellCliloc(1063039, undefined, { args: String(ronin + 1) }); // Young Ronin killed:  ~1_COUNT~
            }
            o.setProgress(
              Math.max(Number(o.data['cursedSouls'] ?? 0), Number(o.data['youngRonin'] ?? 0)),
            );
          },
          onComplete: (o) =>
            void o.quest.addObjective('first trial return', {
              cursedSoul: Number(o.data['cursedSouls'] ?? 0) > Number(o.data['youngRonin'] ?? 0),
            }),
        },
        'first trial return': {
          message: 1063044, // The first trial is complete. Return to Daimyo Haochi.
          onComplete: (o) => o.quest.addConversation('second trial intro'),
        },
        'second trial intro': {
          message: 1063047, // Follow the yellow path. The guards will now let you through.
          onComplete: (o) => o.quest.addConversation('second trial attack'),
        },
        'second trial attack': {
          message: 1063058, // Choose your opponent and attack one with all your skill.
        },
        'second trial return': {
          message: 1063229, // The second trial is complete.  Return to Daimyo Haochi.
          onComplete: (o) => o.quest.addConversation('third trial intro'),
        },
        'third trial intro': {
          message: 1063061, // The next trial will test your benevolence. Follow the blue path. The guards will now let you through.
          onComplete: (o) => o.quest.addConversation('third trial kill'),
        },
        'third trial kill': {
          message: 1063063, // Use your Honorable Execution skill to finish off the wounded wolf. ...
          onKill(o, victim) {
            if (bare(victim.kind) === 'injuredwolf') o.complete();
          },
          onComplete: (o) => void o.quest.addObjective('third trial return'),
        },
        'third trial return': {
          message: 1063064, // Return to Daimyo Haochi.
          onComplete: (o) => o.quest.addConversation('fourth trial intro'),
        },
        'fourth trial intro': {
          message: 1063066, // Follow the red path and pass through the guards to the entrance of the fourth trial.
          onComplete: (o) => o.quest.addConversation('fourth trial cats'),
        },
        'fourth trial cats': {
          message: 1063068, // Give the gypsy gold or hunt one of the cats to eliminate the undue need it has placed on the gypsy.
          onKill(o, victim) {
            if (bare(victim.kind) !== 'diseasedcat') return;
            o.complete();
            o.quest.addObjective('fourth trial return', { killedCat: true });
          },
        },
        'fourth trial return': {
          message: 1063242, // You have made your choice.  Return now to Daimyo Haochi.
          onComplete: (o) => o.quest.addConversation('fifth trial intro'),
        },
        'fifth trial intro': {
          message: 1063072, // Retrieve Daimyo Haochi's katana from the treasure room.
          onComplete: (o) => o.quest.addConversation('fifth trial return'),
        },
        'fifth trial return': {
          message: 1063073, // Give the sword to Daimyo Haochi.
        },
        'sixth trial intro': {
          message: 1063078, // Light one of the candles near the altar and return to Daimyo Haochi.
          onComplete: (o) => void o.quest.addObjective('sixth trial return'),
        },
        'sixth trial return': {
          message: 1063252, // You have done as requested.  Return to Daimyo Haochi.
          onComplete: (o) => o.quest.addConversation('seventh trial intro'),
        },
        'seventh trial intro': {
          message: 1063080, // Three young Ninja must be dealt with. Your job is to kill them. When you have done so, return to Daimyo Haochi.
          max: 3,
          onKill(o, victim) {
            if (bare(victim.kind) === 'youngninja') o.setProgress(o.progress + 1);
          },
          onComplete: (o) => void o.quest.addObjective('seventh trial return'),
        },
        'seventh trial return': {
          message: 1063253, // The executions are complete.  Return to the Daimyo.
          onComplete: (o) => o.quest.addConversation('end'),
        },
      },
      onAccept: (q) => q.addConversation('accept'),
      check(q) {
        if (q.data['sentRadar'] === true) return;
        const who = q.who;
        if (
          who.map === MALAS &&
          who.x >= COURTYARD.x1 &&
          who.x <= COURTYARD.x2 &&
          who.y >= COURTYARD.y1 &&
          who.y <= COURTYARD.y2
        )
          return;
        q.set('sentRadar', true);
        q.addConversation('radar');
      },
      // HaochisKatana.CanDrop: never while they are on the quest.
      needs: (_q, thing) => thing.kind === 'haochis katana',
    });

    // ---- Haochi (Haochi.OnTalk) -------------------------------------------------------

    /** A bag of a bright colour (GetNewContainer). */
    function newBag(who: Being): Thing | undefined {
      const bag = who.give(BAG, 1);
      bag?.setHue(randomBrightHue());
      return bag;
    }

    function haochiTalks(who: Being): void {
      const q = mine(who);
      if (!q) return;
      if (lostKatana(q)) return q.addConversation('lost sword');
      const find = open(q, 'find haochi');
      if (find) return find.complete();
      const first = open(q, 'first trial return');
      if (first) {
        who.give(0x27c6, 1); // leather do
        return first.complete();
      }
      const second = open(q, 'second trial return');
      if (second) {
        if (second.data['dragon'] === true) who.give(0x2786, 1); // leather suneate
        return second.complete();
      }
      const third = open(q, 'third trial return');
      if (third) {
        who.give(0x277e, 1); // leather hiro sode
        return third.complete();
      }
      const fourth = open(q, 'fourth trial return');
      if (fourth) {
        if (fourth.data['killedCat'] !== true) {
          const bag = newBag(who);
          bag?.add(0x277e, 1); // leather hiro sode
          bag?.add(0x27a1, 1); // jin-baori
        }
        return fourth.complete();
      }
      const fifth = open(q, 'fifth trial return');
      if (fifth) {
        const katana = findIn(who.pack, 'haochis katana');
        if (!katana) return;
        katana.remove();
        fifth.complete();
        return q.addConversation('sixth trial intro');
      }
      const sixth = open(q, 'sixth trial return');
      if (sixth) return sixth.complete();
      const seventh = open(q, 'seventh trial return');
      if (seventh) {
        const magic = use<MagicItems>('magic-items');
        const daisho = who.give(0x27a9, 1);
        if (daisho)
          magic?.enchant(
            daisho,
            'weapon',
            { properties: 1 + random(3), intensity: [10, 30] },
            0,
            false,
            true,
          );
        const armour = who.give(0x27c6, 1); // leather do
        if (armour)
          magic?.enchant(
            armour,
            'armour',
            { properties: 1 + random(3), intensity: [10, 20] },
            0,
            false,
            true,
          );
        return seventh.complete();
      }
    }

    after(0, () => {
      const q = quests();
      if (!q) return;
      q.quester('haochi', {
        talkNumber: 0,
        canTalk: (_npc, who) => mine(who) !== undefined,
        autoTalkRange: () => 2,
        talk: (_npc, who) => haochiTalks(who),
      });
    });

    // Relnia.OnDragDrop: gold for the gypsy, of which she takes one coin.
    onGive((giver, receiver, thing) => {
      if (bare(receiver.kind) !== 'relnia' || thing.graphic !== 0x0eed) return undefined;
      const q = mine(giver);
      const o = q && open(q, 'fourth trial cats');
      if (!q || !o) return undefined;
      o.complete();
      q.addObjective('fourth trial return', { killedCat: false });
      giver.tellCliloc(1063241, receiver); // I thank thee.  This gold will be a great help to me and mine!
      return true;
    });

    // DeadlyImp and FierceDragon.AggressiveAction: setting upon either is the courage the second trial asks.
    onHarm((attacker, target) => {
      const kind = bare(target.kind);
      if (!attacker.isPlayer || (kind !== 'deadlyimp' && kind !== 'fiercedragon')) return;
      const q = mine(attacker);
      const o = q && open(q, 'second trial attack');
      if (!q || !o) return;
      o.complete();
      q.addObjective('second trial return', { dragon: kind === 'fiercedragon' });
    });

    // ---- the quest's things ------------------------------------------------------------

    /** HaochisKatanaGenerator.OnMoveOver. */
    function stepGenerator(_generator: Thing, who: Being): void {
      if (!who.isPlayer) return;
      const q = mine(who);
      if (!q) return;
      if (lostKatana(q)) {
        if (!who.pack?.fits(0x13ff, 1) || !who.give('haochis katana', 1)) noRoom(who);
        return;
      }
      const o = open(q, 'fifth trial intro');
      if (!o) return;
      if (!who.pack?.fits(0x13ff, 1) || !who.give('haochis katana', 1)) return noRoom(who);
      o.complete();
    }

    function douse(candle: Thing): void {
      candle.set('litUntil', undefined);
      engine.setGraphic(candle, CANDLE_UNLIT);
    }

    /**
     * HonorCandle.OnDoubleClick: lit for twenty seconds, silently; on the sixth trial, lit in honour.
     * When it goes out is kept on it by the wall clock, so that one left burning as the shard
     * stopped is not lit for ever: past its time it may be lit again, and is put out as the shard starts.
     */
    function useCandle(candle: Thing, by: Being): void {
      if (candle.graphic === CANDLE_LIT && Number(candle.data['litUntil'] ?? 0) > Date.now())
        return;
      const until = Date.now() + CANDLE_SECONDS * 1000;
      candle.set('litUntil', until);
      engine.setGraphic(candle, CANDLE_LIT);
      after(CANDLE_SECONDS, () => {
        if (candle.exists && candle.data['litUntil'] === until) douse(candle);
      });
      const q = by.isPlayer ? mine(by) : undefined;
      if (!q) return;
      open(q, 'sixth trial intro')?.complete();
      by.tellCliloc(1063251, candle); // You light a candle in honor.
    }

    const inChest = (thing: Thing): Thing | undefined =>
      thing.container?.kind === CHEST ? thing.container : undefined;

    // HaochisTreasureChest.CheckLift: one on the fifth trial may take one thing; nobody else anything.
    forbid('lift', (by, thing) => {
      if (!inChest(thing) || by.isStaff) return undefined;
      const o = mine(by)?.find('fifth trial intro');
      if (!o) return true;
      return o.data['stolenTreasure'] === true
        ? { cliloc: 1063247 } // The guard is watching you carefully!  It would be unwise to remove another item from here.
        : undefined;
    });
    // CheckHold and CheckItemUse: nothing goes into it, and what is in it is not to be used where it lies.
    forbid('put', (by, { into }) =>
      !by.isStaff && 'graphic' in into && into.kind === CHEST ? true : undefined,
    );
    forbid('use', (by, thing) => (!by.isStaff && inChest(thing) ? true : undefined));
    // OnItemLifted: they took something, and the chest is full again two minutes later.
    onHandle((by, _thing, how, from) => {
      if (how !== 'lift' || from?.kind !== CHEST) return;
      mine(by)?.find('fifth trial intro')?.set('stolenTreasure', true);
      const chest = from;
      after(120, () => chest.exists && fillTreasure(chest));
    });

    // ---- the regions (Regions.xml: "Samurai start location") ---------------------------

    // QuestOfferRegion: a samurai on no quest is offered it in the courtyard.
    region('haochi offer', [rectShape(OFFER)], {
      map: MALAS,
      onEnter(who) {
        const engineQ = quests();
        if (!who.isPlayer || !engineQ || engineQ.of(who)) return;
        if (engineQ.canOffer(who, KEY).ok) engineQ.offer(who, KEY);
      },
    });
    // QuestCompleteObjectiveRegion: reaching a trial completes its first step.
    for (const [i, one] of REACHED.entries())
      region(`haochi trial ${i + 1}`, [rectShape(one.rect)], {
        map: MALAS,
        onEnter(who) {
          const q = mine(who);
          if (q) open(q, one.completes)?.complete();
        },
      });
    // QuestNoEntryRegion and CancelQuestRegion.
    forbid('step', (who, to) => {
      const at = { map: to.map ?? who.map, x: to.x, y: to.y };
      if (!inRect(START, at)) return undefined;
      if (inRect(CANCEL, at)) {
        const q = mine(who);
        if (!q) return undefined;
        if (!quests()?.askingToCancel(who)) q.beginCancel();
        return { quiet: true };
      }
      const gate = GATES.find((one) => inRect(one.rect, at));
      // Staff pass every gate.
      if (!gate || who.isStaff) return undefined;
      return mine(who)?.find(gate.after) ? undefined : { cliloc: 1063163 };
    });
    // QuestNoEntryRegion.OnMoveInto keeps out every pet and summoned creature (only a player can be on the quest), whoever's it
    // is; the wild come and go. The cancelling ground lets creatures by.
    forbid('creatureStep', (who, to) => {
      if (who.masterSerial === undefined && !who.summoned) return undefined;
      const at = { map: to.map ?? who.map, x: to.x, y: to.y };
      const here = { map: who.map, x: who.x, y: who.y };
      return GATES.some((one) => inRect(one.rect, at) && !inRect(one.rect, here))
        ? true
        : undefined;
    });

    // ---- raising it (for staff) -------------------------------------------------------

    interface Built {
      things: number[];
      spawners: number[];
    }
    const built = (): Built | undefined => store.get<Built>('built');
    const malasOpen = (): boolean =>
      engine.era.atLeast('se') && engine.maps().some((map) => map.id === MALAS && map.open);
    // A candle left burning as the shard stopped is put out, when its twenty seconds are up; and the
    // treasure chest, if something had been taken from it, is full again (its two minutes went with the stop).
    after(1, () => {
      for (const serial of built()?.things ?? []) {
        const candle = shard.thing(serial);
        if (
          candle?.exists &&
          candle.kind === CHEST &&
          candle.contents().reduce((sum, one) => sum + one.amount, 0) < 75
        )
          fillTreasure(candle);
        if (!candle?.exists || candle.kind !== 'honor candle' || candle.graphic !== CANDLE_LIT)
          continue;
        const until = Number(candle.data['litUntil'] ?? 0);
        if (until <= Date.now()) douse(candle);
        else
          after((until - Date.now()) / 1000, () => {
            if (candle.exists && candle.data['litUntil'] === until) douse(candle);
          });
      }
    });

    function place(kind: string, spot: Required<Spot>): Thing | undefined {
      const thing = shard.create(kind, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      return thing;
    }

    function generate(): number {
      if (built() || !malasOpen()) return 0;
      const b: Built = { things: [], spawners: [] };
      for (const list of engine.decoration().lists) {
        const kind = DECORATION_KINDS[list.type];
        if (list.file !== DECORATION_FILE || !kind) continue;
        for (const [x, y, z] of list.spots) {
          const spot = { map: MALAS, x, y, z };
          if (shard.thingsAt(spot).some((thing) => thing.kind === kind)) continue;
          const thing = place(kind, spot);
          if (!thing) continue;
          if (kind === 'haochis katana generator') thing.setHidden(true);
          if (kind === CHEST) fillTreasure(thing);
          b.things.push(thing.serial);
        }
      }
      // The quest's people at their spawn points, where none stands already (the world's spawns raise the same points).
      const spawners = engine.spawners(MALAS);
      for (const point of engine.spawnPoints()) {
        if (point.map !== MALAS || !inRect(START, point)) continue;
        for (const entry of point.entries) {
          const kind = bare(entry.kind);
          if (!PEOPLE.has(kind)) continue;
          if (
            spawners.some(
              (one) =>
                one.x === point.x &&
                one.y === point.y &&
                effectiveEntries(one).some((entry) => !entry.item && entry.kind === kind),
            )
          )
            continue;
          b.spawners.push(
            engine.addSpawner({
              kind,
              count: entry.max,
              map: MALAS,
              x: point.x,
              y: point.y,
              z: point.z,
              range: Math.max(1, point.range),
              respawnSeconds: Math.max(1, Math.round((point.minDelay + point.maxDelay) / 2)),
            }).id,
          );
        }
      }
      for (const one of FIGHTERS)
        b.spawners.push(
          engine.addSpawner({ ...one, map: MALAS, respawnSeconds: FIGHTERS_BACK }).id,
        );
      store.set('built', b);
      return b.things.length + b.spawners.length;
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of b.things) {
        const thing = shard.thing(serial);
        if (thing) [taken] = [taken + 1, thing.remove()];
      }
      for (const id of b.spawners) if (engine.removeSpawner(id)) taken++;
      store.delete('built');
      return taken;
    }

    function status(): {
      raised: boolean;
      people: number;
      things: number;
      spawners: number;
      on: number;
    } {
      const b = built();
      return {
        raised: b !== undefined,
        people: engine
          .creatures()
          .filter((one) => one.map === MALAS && PEOPLE.has(bare(one.kind)) && inRect(START, one))
          .length,
        things: b?.things.filter((serial) => shard.thing(serial)?.exists).length ?? 0,
        spawners: b?.spawners.length ?? 0,
        on: shard.players().filter((who) => mine(who)).length,
      };
    }

    command('haochi', {
      access: 'admin',
      usage: 'haochi [remove | status]',
      help: "raises what Haochi's Trials needs at the samurai's dojo on Malas: its candles, treasure chests and the katana's tile, spawners for Haochi, his guardsmen, Relnia, the dragon and the imp where none stands, and the trials' young ronin, cursed souls, wolves, cats and young ninja; with remove takes them away; with status says how it stands",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of Haochi's Trials' things and spawners.`);
        if (args[0] === 'status') {
          const s = status();
          return by.tell(
            s.raised
              ? `Haochi's Trials: ${s.people} people standing, ${s.things} things, ${s.spawners} spawners; ${s.on} players on the quest.`
              : `Haochi's Trials is not raised (${s.people} of its people stand, from the world's spawns).`,
          );
        }
        if (built()) return by.tell("Haochi's Trials is already raised.");
        if (!malasOpen())
          return by.tell(
            "Haochi's Trials is at the samurai's dojo on Malas, from Samurai Empire on, which this world does not have.",
          );
        by.tell(`Raised ${generate()} of Haochi's Trials' things and spawners.`);
      },
    });

    provide('haochi', {
      generate,
      remove,
      status,
      stepGenerator,
      useCandle,
    } satisfies Haochi & Record<string, unknown>);
  },
  {
    about:
      "Haochi's Trials, the new samurai's quest at the samurai's dojo on Malas, from Samurai Empire on.",
    since: 'se',
    // Nothing goes into the treasure chest; what a thing does where it may not go (a ticket destroyed, a treasure gone to sand) is done first.
    after: ['houses', 'ml-dungeons', 'ml-quests', 'mysticism', 'niporailem'],
  },
);
