import {
  client,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Pets } from '../../creatures/pets.ts';
import { questCount } from '../../_ui/index.ts';
import {
  quest,
  randomBrightHue,
  type ItemInfo,
  type Objective,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';

/**
 * Uzeraan's Turmoil, the quest a new warrior,
 * magician or paladin is given in Haven, on Trammel, from Age of Shadows on,
 * on the quest engine (game/quests/quests.ts): the quest, its objectives and
 * conversations, its people (Uzeraan, Schmendrick, the Dryad and the mansion
 * guards) and its things (the teleporter and the horn among them: features/uzeraans-turmoil/items.ts).
 *
 * A guard of Uzeraan's mansion offers it to one who comes within three tiles
 * (or chooses Talk) and is a warrior, magician or paladin (professions 1, 2
 * and 5) on no quest; it is a tutorial, so cancelling it asks in other words,
 * and once taken it is never offered again, done or cancelled. Then:
 *
 * - find Uzeraan in the mansion's hall. A paladin is first sent to tithe 500
 *   gold at the shrine by the doors (500 tithing points; told 1060240 each
 *   time they tithe less), and back to Uzeraan;
 * - slay horde minions in the mountain pass, anywhere on Haven's island:
 *   five (a paladin, one; then learning of karma, which is done by reading
 *   it or by a second kill; then five in all). The first kill shows the
 *   help topic on healing. Then report to Uzeraan, who gives a bag: a mage
 *   five mark and five recall scrolls and five runes, the others 300 gold
 *   and six each of night sight and lesser heal potions;
 * - step onto the mansion's teleporter, which now leads to the mines, and
 *   find Schmendrick there; then his apprentice's body, which holds the
 *   scroll of power; hand the scroll to Uzeraan (a bag: a treasure map,
 *   youthful for the young, a shovel, and the Horn of Retreat);
 * - the teleporter leads to the Dryad's grove: she hands over fertile dirt,
 *   which goes to Uzeraan (a mage: twenty of each reagent and three scrolls
 *   of the first three circles; the others 300 gold, 25 bandages and five
 *   lesser heal potions);
 * - a vial of blood from the chest in the hut north of the mansion; within
 *   thirty tiles of the hut a horde minion springs out once. Uzeraan gives
 *   a mage four explosion scrolls and a magical wizard's hat, the others a
 *   broadsword, cutlass, katana, longsword, scimitar or viking sword of three
 *   magic properties (20 to 40), a silver
 *   slayer;
 * - a daemon bone, from the zombies and skeletons of the haunted graveyard
 *   (the teleporter leads there, but for a paladin, who is to use Sacred
 *   Journey on the rune north of Uzeraan): one body in four holds one, found
 *   by opening it. Uzeraan pays a 2,000 gold bank check and an enchanted
 *   sextant, and the teleporter leads to Haven's bank;
 * - cash the check in a bank box: the banker's talk, and the quest is done.
 *
 * Leaving the mansion the first time shows the radar map's conversation.
 * A lost scroll, dirt, vial or bone is told of by Uzeraan; Schmendrick
 * writes another scroll on a blank one, the Dryad makes dirt of an apple,
 * the chest gives another vial and the graveyard another bone. A magician
 * with fewer than thirty of any reagent is told so each time Uzeraan
 * speaks to them. Uzeraan recharges the horn of a young player. The quest's
 * creatures may set upon a young player: horde minions on the island, the
 * restless souls of Schmendrick's cave once he is found, the graveyard's
 * undead. The restless souls leave alone, until struck, whoever is still
 * looking for him. Uzeraan and Schmendrick offer to raise a ghost who comes
 * within four tiles. The militia fighters' bodies cannot be looted.
 *
 * The mansion stands in the Haven of before New Haven, which client data
 * from before 6.0.0.0 has: where the world's map has New Haven nothing is
 * raised, and staff are told why. That Haven is of the eras before
 * Mondain's Legacy, whose era brought New Haven (Publish 2007) in its place:
 * from Mondain's Legacy the quest is not raised, and what was raised is
 * taken away as the world moves on to it; a quest held then stays in its
 * holder's log, to be resigned.
 *
 * The world's spawns place none of its people. "[haven" (admins) raises them, and the
 * quest's own decoration from its file 'Trammel/uzeraan turmoil quest.cfg'
 * (the teleporter at 3597,2582 and the blood chest at 3456,2558, which the
 * world's [decorate leaves out), with "[haven remove" and "[haven status";
 * also as the "haven" service. Where each person stands is inferred from
 * the decoration and the quest's own words, no spawn file having them:
 *
 * - Uzeraan at 3594,2585,0: in the hall, the rune of the graveyard (Haven's
 *   decoration, 3594,2581) to his north, the shrine's ankh (3606,2582) to
 *   his east before the front doors (3612,2587), the teleporter beside him;
 * - two mansion guards inside the front doors, at 3610,2586,0 and
 *   3610,2589,0, within the mansion's bounds (3573-3611 x 2568-2606), so
 *   the radar map's talk waits until one leaves it;
 * - Schmendrick at 5213,1818,0, by the fires and the death vortex of the
 *   cave's decoration (5205-5211 x 1814-1818);
 * - his apprentice's body at 5255,1817,0 in the cave's east chamber, its
 *   lit lantern a tile south of it;
 * - the Dryad at 3552,2686,2, a few tiles from where the teleporter leaves
 *   one in her grove (3557,2690), south-west of the mansion.
 *
 * It also raises two spawners the world's spawn files lack for Trammel's
 * Haven (theirs are New Haven's): seventeen horde minions in the mountain
 * pass, as Felucca's Haven has them (3619,2814, fifty tiles, an hour), and
 * eight restless souls in Schmendrick's cave (5233,1832, thirty tiles, five
 * minutes), inferred.
 *
 * What is done differently: a magician who lacks reagents is told so
 * and the talk goes on regardless. The conversation of the horn
 * says the mansion guards recharge it too, and here they do, as Uzeraan
 * does. The help topic links in the conversations are the client's own;
 * the one help topic the quest sends itself (29, healing, on the first
 * kill) is sent by packet 0xBF, 0x17. The Mondain's Legacy rule that the horn works only in
 * Trammel and Malas, and the Time of Lore rule that pays the 2,000 gold into
 * the bank in place of a check, are of eras not built.
 */

export interface Haven {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; people: number; things: number; spawners: number; on: number };
  stepTeleporter(teleporter: Thing, who: Being): void;
  useBloodChest(chest: Thing, by: Being): void;
  searchApprentice(corpse: Thing, by: Being): void;
  useHorn(horn: Thing, by: Being): void;
  useHornGate(gate: Thing, who: Being): void;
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

const KEY = 'uzeraan turmoil';
const TRAMMEL = 1;
const WARRIOR = 1,
  MAGICIAN = 2,
  PALADIN = 5;

type Rect = readonly [x1: number, y1: number, x2: number, y2: number];
const MANSION: Rect = [3573, 2568, 3611, 2606];
const ISLAND: Rect = [3314, 2345, 3814, 3095];
const CAVE: Rect = [5199, 1812, 5271, 1865];
const GRAVEYARD: Rect = [3391, 2639, 3424, 2664];
const within = (r: Rect, at: { map?: number | undefined; x: number; y: number }): boolean =>
  at.map === TRAMMEL && at.x >= r[0] && at.x <= r[2] && at.y >= r[1] && at.y <= r[3];

const at = (x: number, y: number, z: number): Required<Spot> => ({ map: TRAMMEL, x, y, z });
/** Where the horn's gate leads: Uzeraan's teleporter (UzeraanTurmoilHorn). */
const MANSION_HALL = at(3597, 2582, 0);
/** Where the mansion's teleporter leads (UzeraanTurmoilTeleporter.GetDestination). */
const TO_MINES = at(5222, 1858, 0),
  TO_GROVE = at(3557, 2690, 2),
  TO_GRAVEYARD = at(3422, 2653, 48),
  TO_BANK = at(3624, 2610, 0);
/** The hut of the blood chest, about which the ambush lies in wait (GetDaemonBloodObjective). */
const HUT = at(3456, 2558, 50);

/** Where the quest's people stand (inferred: see above). */
const PEOPLE: readonly { kind: string; spot: Required<Spot>; facing: number }[] = [
  { kind: 'uzeraan', spot: at(3594, 2585, 0), facing: 4 },
  { kind: 'mansion guard', spot: at(3610, 2586, 0), facing: 2 },
  { kind: 'mansion guard', spot: at(3610, 2589, 0), facing: 2 },
  { kind: 'schmendrick', spot: at(5213, 1818, 0), facing: 6 },
  { kind: 'dryad', spot: at(3552, 2686, 2), facing: 3 },
];
const APPRENTICE = at(5255, 1817, 0);
/** The quest's own decoration, by its class name in the file, and the kind each is here. */
const DECORATION_FILE = 'Trammel/uzeraan turmoil quest.cfg';
const DECORATION_KINDS: Readonly<Record<string, string>> = {
  UzeraanTurmoilTeleporter: 'uzeraan turmoil teleporter',
  DaemonBloodChest: 'daemon blood chest',
};
/** The spawners Trammel's Haven lacks: Felucca's horde minions of the mountain pass, and the restless souls of the cave (inferred). */
const SPAWNERS = [
  { kind: 'hordeminion', count: 17, ...at(3619, 2814, 21), range: 50, respawnSeconds: 3600 },
  { kind: 'restlesssoul', count: 8, ...at(5233, 1832, 0), range: 30, respawnSeconds: 300 },
];

const REAGENTS = [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d];
const SWORDS = ['broadsword', 'cutlass', 'katana', 'longsword', 'scimitar', 'viking sword'];
const BAG = 0x0e76;
const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const random = (n: number): number => Math.floor(Math.random() * n);

const professionOf = (who: Being): number => Number(who.saved['profession'] ?? 0);

/** The first of a kind in a container, however deep (FindItemByType). */
function findIn(container: Thing | undefined, kind: string): Thing | undefined {
  if (!container) return undefined;
  for (const thing of container.contents()) {
    if (thing.kind === kind) return thing;
    if (thing.isContainer || thing.contents().length > 0) {
      const found = findIn(thing, kind);
      if (found) return found;
    }
  }
  return undefined;
}
/** How many of a graphic a container holds, however deep (GetAmount). */
function amountIn(container: Thing | undefined, graphic: number): number {
  if (!container) return 0;
  return container
    .contents()
    .reduce(
      (sum, thing) =>
        sum +
        (thing.graphic === graphic ? thing.amount : 0) +
        (thing.isContainer || thing.contents().length > 0 ? amountIn(thing, graphic) : 0),
      0,
    );
}

/** Has a quest's item been lost while it is to be handed in (HasLostScrollOfPower and the rest)? */
const lost = (q: Quest, objective: string, kind: string): boolean =>
  q.inProgress(objective) && !findIn(q.who.pack, kind);
const lostScroll = (q: Quest): boolean =>
  lost(q, 'return scroll of power', 'schmendrick scroll of power');
const lostDirt = (q: Quest): boolean => lost(q, 'return fertile dirt', 'quest fertile dirt');
const lostBlood = (q: Quest): boolean => lost(q, 'return daemon blood', 'quest daemon blood');
const lostBone = (q: Quest): boolean => lost(q, 'return daemon bone', 'quest daemon bone');

/** A help topic (0xBF, 0x17): opens a topic of the client's help. */
function helpTopic(who: Being, topic: number, display = false): void {
  const packet = new Uint8Array(11);
  const view = new DataView(packet.buffer);
  packet[0] = 0xbf;
  view.setUint16(1, 11);
  view.setUint16(3, 0x17);
  packet[5] = 1;
  view.setInt32(6, topic);
  packet[10] = display ? 1 : 0;
  who.send(packet);
}

const KILL_STEPS = ['first', 'learn karma', 'others'] as const;
type KillStep = (typeof KILL_STEPS)[number];
const stepOf = (o: Objective): KillStep =>
  KILL_STEPS.includes(o.data['step'] as KillStep) ? (o.data['step'] as KillStep) : 'first';

const info = (name: number, item: number): ItemInfo => ({ name, item });

export default system(
  'haven',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    after,
    command,
    onArrive,
    onGive,
    onHandle,
    onLogout,
    forbid,
  }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    /** Their quest, if it is this one. */
    const mine = (who: Being): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === KEY ? q : undefined;
    };
    const young = (who: Being): boolean =>
      use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) ?? who.saved['young'] === true;
    const noRoom = (who: Being): void => who.tellCliloc(1046260); // You need to clear some space in your inventory to continue with the quest.  Come back here when you have more space in your inventory.
    const roomFor = (who: Being, graphic: number): boolean => who.pack?.fits(graphic, 1) === true;

    /** A bag of a bright colour in their pack, for what a quester hands over (GetNewContainer); nothing if it will not fit. */
    function newBag(who: Being): Thing | undefined {
      if (!roomFor(who, BAG)) return undefined;
      const bag = who.pack?.add('bag');
      bag?.setHue(randomBrightHue());
      return bag;
    }
    const several = (into: Thing, what: string | number, times: number): void => {
      for (let i = 0; i < times; i++) into.add(what, 1);
    };

    /** Moves someone, and the pets close beside them, to a spot (BaseCreature.TeleportPets). */
    function carry(who: Being, to: Required<Spot>): void {
      const near =
        use<Pets>('pets')
          ?.petsOf(who)
          .filter((pet) => pet.map === who.map && who.distanceTo(pet) <= 3) ?? [];
      engine.teleport(who, to);
      for (const pet of near) engine.teleport(pet, to);
    }

    // ---- the quest ------------------------------------------------------------------

    quest({
      key: KEY,
      name: 1049007, // Uzeraan's Turmoil
      offer: 1049008, // <I>The guard speaks to you as you come closer... </I> Greetings traveler! Uzeraan, the lord of this house and overseer of this city - Haven, has requested an audience with you...
      picture: (who) =>
        professionOf(who) === WARRIOR ? 0x15c9 : professionOf(who) === MAGICIAN ? 0x15c1 : 0x15d3,
      tutorial: true,
      restartDelay: Infinity,
      since: 'aos',
      canOffer: (who) => [WARRIOR, MAGICIAN, PALADIN].includes(professionOf(who)),
      conversations: {
        accept: { message: 1049092, onRead: (q) => void q.addObjective('find uzeraan begin') }, // <I><U>Important Quest Information</U></I> During your quest, any important information that a NPC gives you, will appear in a window such as this one...
        tithe: { message: 1060209, onRead: (q) => void q.addObjective('tithe gold') }, // <I>Uzeraan greets you as you approach...</I> ... it is time that I teach you a thing or two about the way of the Paladin...
        'first task': {
          // Good luck young warrior. / Good luck young mage. / Good luck young Paladin!
          message: (q) =>
            professionOf(q.who) === WARRIOR
              ? 1049088
              : professionOf(q.who) === MAGICIAN
                ? 1049386
                : 1060388,
          info: [info(1023676, 0x0e68)], // glowing rune
          onRead: (q) => void q.addObjective('kill horde minions', { step: 'first' }),
        },
        report: {
          // <I>You give your report to Uzeraan and after a while, he begins to speak...</I> Your report is grim, but all hope is not lost!...
          message: (q) => (professionOf(q.who) === MAGICIAN ? 1049387 : 1049119),
          info: [info(1026153, 0x1822), info(1048032, 0x0e76)], // teleporter, a bag
          onRead: (q) => void q.addObjective('find schmendrick'),
        },
        schmendrick: {
          // <I>Schmendrick barely pays you any attention as you approach him...</I>
          message: (q) => (professionOf(q.who) === PALADIN ? 1060749 : 1049322),
          info: [info(1023637, 0x0e34)], // scroll
          onRead: (q) => void q.addObjective('find apprentice'),
        },
        'scroll of power': {
          message: 1049325, // <I>Uzeraan carefully unravels the scroll and begins to read...</I> This is wonderful, friend!...
          info: [info(1048030, 0x14eb), info(1023969, 0x0f81), info(1049117, 0x0fc4)], // a Treasure Map, Fertile Dirt, Horn of Retreat
          onRead: (q) => void q.addObjective('find dryad'),
        },
        dryad: { message: 1049326, onRead: (q) => void q.addObjective('return fertile dirt') }, // <I>The Dryad watches hungrily as you approach...</I> Fertile Dirt, eh?...
        'fertile dirt': {
          message: (q) => (professionOf(q.who) === MAGICIAN ? 1049388 : 1049329), // <I>Uzeraan takes the dirt from you and smiles...</I> Wonderful!...
          info: [info(1023965, 0x0f7d), info(1022581, 0x0a22)], // Daemon Blood, lantern
          onRead: (q) => void q.addObjective('get daemon blood'),
        },
        'daemon blood': {
          message: (q) => daemonBloodMessage(q),
          info: [info(1017412, 0x0f80)],
          onRead: (q) => void q.addObjective('get daemon bone'),
        }, // Daemon Bone
        'daemon blood paladin': {
          message: (q) => daemonBloodMessage(q),
          info: [info(1017412, 0x0f80), info(1060577, 0x1f14)],
          onRead: (q) => void q.addObjective('get daemon bone'),
        }, // Daemon Bone, Recall Rune
        'daemon bone': { message: 1049335, onRead: (q) => void q.addObjective('cash bank check') }, // <I>As you hand Uzeraan the final reagent, he nods at you with approval...</I> ...2000 gold in the form of a check and a magical sextant...
        banker: { message: 1060137, onRead: (q) => q.complete() }, // <I>The banker smiles at you and greets you in a loud and robust voice...</I> ...you are now free to explore the world on your own.
        radar: { message: 1049660, logged: false }, // If you are leaving the mansion, you should learn about the Radar Map...
        'lost scroll uzeraan': { message: 1049377, logged: false }, // You return without the scroll??? All hope is lost without it, friend...
        'lost scroll schmendrick': { message: 1049345, logged: false }, // You've lost the scroll?  Argh!  I will have to try and re-construct the scroll from memory.  Bring me a blank scroll...
        'lost dirt uzeraan': { message: 1049374, logged: false }, // You return without Fertile Dirt?  It is imperative that we get all of the ingredients friend...
        'lost dirt dryad': { message: 1049359, logged: false }, // You've lost the dirt I gave you? ... Bring me an apple, and I shall see what I can do...
        'dryad apple': { message: 1049360, logged: false }, // <I>The Dryad sticks the apple into the ground and you watch it rot before your eyes...</I>
        'lost blood': { message: 1049375, logged: false }, // You return without a Vial of Blood?  It is imperative that we get all of the ingredients friend...
        'lost bone': { message: 1049376, logged: false }, // You return without a Daemon Bone?  It is imperative that we get all of the ingredients friend...
        'few reagents': { message: 1049390, logged: false }, // I don't feel comfortable sending you into a potentially dangerous situation with as few reagents as you have in your pack...
      },
      objectives: {
        'find uzeraan begin': {
          message: 1046039, // Find Uzeraan.  Uzeraan will explain what you need to do next.
          onComplete: (o) =>
            o.quest.addConversation(professionOf(o.quest.who) === PALADIN ? 'tithe' : 'first task'),
        },
        'tithe gold': {
          message: 1060386, // Go to the shrine inside of Uzeraan's Mansion, near the front doors and tithe at least 500 gold. Return to Uzeraan when you are done.
          check(o) {
            const who = o.quest.who;
            const now =
              use<{ tithingOf(who: Being): number }>('chivalry')?.tithingOf(who) ??
              Number(who.saved['tithing'] ?? 0);
            const before = typeof o.data['old'] === 'number' ? o.data['old'] : -1;
            if (now >= 500) return o.complete();
            if (now > before && before >= 0) who.tellCliloc(1060240, undefined, { hue: 0x41 }); // You must have at least 500 tithing points before you can continue in your quest.
            if (now !== before) o.set('old', now);
          },
          onComplete: (o) => void o.quest.addObjective('find uzeraan first task'),
        },
        'find uzeraan first task': {
          message: 1060387, // Return to Uzeraan, now that you have enough tithing points to continue your quest.
          onComplete: (o) => o.quest.addConversation('first task'),
        },
        'kill horde minions': {
          message: (o) => ({ first: 1049089, 'learn karma': 1060389, others: 1060507 })[stepOf(o)], // Find the mountain pass beyond the house... / You have just gained some Karma for killing the horde minion... / Continue driving back the Horde Minions, as Uzeraan instructed you to do.
          max: (o) =>
            professionOf(o.quest.who) === PALADIN
              ? { first: 1, 'learn karma': 2, others: 5 }[stepOf(o)]
              : 5,
          completed: (o) => (stepOf(o) === 'learn karma' && o.read) || o.progress >= o.max,
          renderProgress: (o) =>
            o.completed ? undefined : questCount({ heading: 1049090, count: o.progress }), // Horde Minions killed:
          onRead: (o) => o.recheck(),
          ignoresYoung: (_o, creature) =>
            bare(creature.kind) === 'hordeminion' && within(ISLAND, creature),
          onKill(o, victim, corpse) {
            const where = corpse?.spot ? { ...corpse.spot, map: corpse.map } : victim;
            if (bare(victim.kind) !== 'hordeminion' || !within(ISLAND, where)) return;
            if (o.progress === 0) helpTopic(o.quest.who, 29); // HEALING
            o.setProgress(o.progress + 1);
          },
          onComplete(o) {
            const q = o.quest;
            const step = stepOf(o);
            if (professionOf(q.who) !== PALADIN || step === 'others')
              return void q.addObjective('find uzeraan about report');
            const next = q.addObjective('kill horde minions', {
              step: step === 'first' ? 'learn karma' : 'others',
            });
            next.setProgress(o.progress);
          },
        },
        'find uzeraan about report': {
          message: 1049091, // It's no use... The Horde Minions are too many.  They are appearing out of nowhere. Return to Uzeraan and report your findings.
          onComplete: (o) => o.quest.addConversation('report'),
        },
        'find schmendrick': {
          message: 1049120, // Prepare for battle and step onto the teleporter, located against the wall in the main hall of Uzeraan's mansion. Find Schmendrick within the mines.
          ignoresYoung: (o, creature) =>
            o.completed && bare(creature.kind) === 'restlesssoul' && within(CAVE, creature),
          onComplete: (o) => o.quest.addConversation('schmendrick'),
        },
        'find apprentice': {
          message: 1049323, // Find Schmendrick's apprentice who is somewhere in the mining cave.  The apprentice has the scroll of power needed by Uzeraan.
          onComplete: (o) => void o.quest.addObjective('return scroll of power'),
        },
        'return scroll of power': {
          message: 1049324, // You have obtained the scroll of power!  Find your way out of the cave. Hand the scroll to Uzeraan (drag and drop) once you arrive in his mansion.
          onComplete: (o) => o.quest.addConversation('scroll of power'),
        },
        'find dryad': {
          message: 1049358, // Find the Dryad in the woods of Haven and get a patch of fertile dirt from her. Use Uzeraan's teleporter to get there if necessary.
          onComplete: (o) => o.quest.addConversation('dryad'),
        },
        'return fertile dirt': {
          message: 1049327, // You have acquired the Fertile Dirt! Return to the mansion (North-East of the Dryad's Grove) and hand it to Uzeraan.
          onComplete: (o) => o.quest.addConversation('fertile dirt'),
        },
        'get daemon blood': {
          message: 1049361, // Bring back a vial of blood. Follow the road leading north from the mansion and walk into the hut to find the chest that contains the vial
          check(o) {
            const who = o.quest.who;
            if (o.data['ambushed'] === true || who.map !== TRAMMEL || who.distanceTo(HUT) > 30)
              return;
            const spot = { map: TRAMMEL, x: who.x - 1, y: who.y - 2, z: who.z };
            const z = engine.standableZ(spot);
            if (z === undefined) return;
            o.set('ambushed', true);
            who.tellCliloc(1049330, who, { hue: 0x3b2 }); // You have been ambushed! Fight for your honor!!!
            // Of the moment: not saved.
            const minion = shard.spawn('horde minion', { ...spot, z }, { passing: true });
            minion?.attack(who);
          },
          onComplete: (o) => void o.quest.addObjective('return daemon blood'),
        },
        'return daemon blood': {
          message: 1049332, // You have the vial of blood! Return to Uzeraan's mansion and hand him the vial.
          onComplete: (o) =>
            o.quest.addConversation(
              professionOf(o.quest.who) === PALADIN ? 'daemon blood paladin' : 'daemon blood',
            ),
        },
        'get daemon bone': {
          // Use your Sacred Journey ability on the rune to the North of Uzeraan to travel to the graveyard. / Use Uzeraan's teleporter to get to the Haunted graveyard. Slay the undead until you find a Daemon Bone.
          message: (o) => (professionOf(o.quest.who) === PALADIN ? 1060755 : 1049362),
          ignoresYoung: (_o, creature) =>
            ['zombie', 'skeleton'].includes(bare(creature.kind)) && within(GRAVEYARD, creature),
          killEvent: (o) => !o.completed || lostBone(o.quest),
          onKill(o, victim, corpse) {
            if (!corpse || !['zombie', 'skeleton'].includes(bare(victim.kind))) return;
            if (
              !within(GRAVEYARD, {
                ...(corpse.spot ?? { x: victim.x, y: victim.y, z: victim.z }),
                map: corpse.map,
              })
            )
              return;
            if (Math.random() < 0.25) o.set('corpse', corpse.serial);
          },
          onComplete: (o) => void o.quest.addObjective('return daemon bone'),
        },
        'return daemon bone': {
          message: 1049334, // Head East of here (or use the Horn of Retreat) to return to Uzeraan's Mansion and deliver the bone to Uzeraan.
          onComplete: (o) => o.quest.addConversation('daemon bone'),
        },
        'cash bank check': {
          message: 1049336, // Locate the Haven Bank (use the teleporter in Uzeraan's Mansion if necessary), which lies South-East of Uzeraan's Mansion.  Once there, cash your check.
          onComplete: (o) => o.quest.addConversation('banker'),
        },
      },
      onAccept: (q) => q.addConversation('accept'),
      // The first time they leave the mansion, the radar map is explained (UzeraanTurmoilQuest.Slice).
      check(q) {
        if (q.data['hasLeftTheMansion'] === true || within(MANSION, q.who)) return;
        q.set('hasLeftTheMansion', true);
        q.addConversation('radar');
      },
      // QuestItem.CanDrop: the scroll while it is to be handed in; the dirt, vial and bone for as long as the quest lasts.
      needs: (q, thing) =>
        thing.kind === 'schmendrick scroll of power'
          ? q.inProgress('return scroll of power')
          : ['quest fertile dirt', 'quest daemon blood', 'quest daemon bone'].includes(
              thing.kind ?? '',
            ),
    });

    /** The conversation of the daemon's blood: a mage's, in plain words (its cliloc, 1049389, is the wrong one). */
    function daemonBloodMessage(q: Quest): number | string {
      if (professionOf(q.who) !== MAGICIAN) return 1049333; // <I>You hand Uzeraan the Vial of Blood, which he hastily accepts...</I> ... Take this magical silver sword to aid you in your battle...
      return (
        '<I>You hand Uzeraan the Vial of Blood, which he hastily accepts...</I><BR><BR>' +
        'Excellent work!  Only one reagent remains and the spell is complete!  The final requirement is a <I>Daemon Bone</I>, which will not be as easily acquired as the previous two components.<BR><BR>' +
        'There is a haunted graveyard on this island, which is the home to many undead creatures.   Dispose of the undead as you see fit.  Be sure to search their remains after you have smitten them, to check for a <I>Daemon Bone</I>.  ' +
        "I'm quite sure that you will find what we seek, if you are thorough enough with your extermination.<BR><BR>" +
        "Take these explosion spell scrolls and  magical wizard's hat to aid you in your battle.  The scrolls should help you make short work of the undead.<BR><BR>" +
        'Return here when you have found a <I>Daemon Bone</I>.'
      );
    }

    // ---- Uzeraan (Uzeraan.OnTalk) ----------------------------------------------------

    function uzeraanTalks(npc: Being, who: Being): void {
      const q = mine(who);
      if (!q) return;
      const sayTo = (cliloc: number, focus = true): void => {
        if (focus) quests()?.focus(npc, who);
        who.tellCliloc(cliloc, npc);
      };
      if (lostScroll(q)) return q.addConversation('lost scroll uzeraan');
      if (lostDirt(q)) return q.addConversation('lost dirt uzeraan');
      if (lostBlood(q)) return q.addConversation('lost blood');
      if (lostBone(q)) return q.addConversation('lost bone');
      if (
        professionOf(who) === MAGICIAN &&
        REAGENTS.some((graphic) => amountIn(who.pack, graphic) < 30)
      )
        q.addConversation('few reagents');
      const open = (key: string): Objective | undefined => {
        const o = q.find(key);
        return o && !o.completed ? o : undefined;
      };
      const begin = open('find uzeraan begin') ?? open('find uzeraan first task');
      if (begin) return begin.complete();
      const report = open('find uzeraan about report');
      if (report) {
        const bag = newBag(who);
        if (!bag) return noRoom(who);
        if (professionOf(who) === MAGICIAN) {
          bag.add('mark scroll', 5);
          bag.add('recall scroll', 5);
          several(bag, 'recall rune', 5);
        } else {
          bag.add('gold', 300);
          several(bag, 'night sight potion', 6);
          several(bag, 'lesser heal potion', 6);
        }
        return report.complete();
      }
      if (open('return scroll of power')) return sayTo(1049378); // Hand me the scroll, if you have it.
      if (open('return fertile dirt')) return sayTo(1049381); // Hand me the Fertile Dirt, if you have it.
      if (open('return daemon blood')) return sayTo(1049379); // Hand me the Vial of Blood, if you have it.
      if (open('return daemon bone')) return sayTo(1049380); // Hand me the Daemon Bone, if you have it.
      sayTo(1049357, false); // I have nothing more for you at this time.
    }

    /** What Uzeraan takes from them (Uzeraan.OnDragDrop): true if taken, false if handed back, nothing if it is not the quest's. */
    function handToUzeraan(npc: Being, who: Being, thing: Thing): boolean | undefined {
      const q = mine(who);
      if (!q) return undefined;
      if (thing.kind === 'uzeraan turmoil horn') return rechargeHorn(npc, who, thing);
      const open = (key: string): Objective | undefined => {
        const o = q.find(key);
        return o && !o.completed ? o : undefined;
      };
      /** Gives the reward, takes the item and moves the quest on; or, if the reward will not fit, hands the item back. */
      const take = (o: Objective, reward: () => boolean): boolean => {
        if (!reward()) {
          noRoom(who);
          return false;
        }
        thing.remove();
        o.complete();
        return true;
      };
      switch (thing.kind) {
        case 'schmendrick scroll of power': {
          const o = open('return scroll of power');
          if (!o) return undefined;
          return take(o, () => {
            const bag = newBag(who);
            if (!bag) return false;
            use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
              'treasure-maps',
            )?.make(bag, young(who) ? 0 : 1, TRAMMEL);
            bag.add('shovel', 1);
            bag.add('uzeraan turmoil horn', 1);
            return true;
          });
        }
        case 'quest fertile dirt': {
          const o = open('return fertile dirt');
          if (!o) return undefined;
          return take(o, () => {
            const bag = newBag(who);
            if (!bag) return false;
            if (professionOf(who) === MAGICIAN) {
              for (const graphic of REAGENTS) bag.add(graphic, 20);
              // Loot.RandomScroll(0, 23, Regular): of the first three circles.
              for (let i = 0; i < 3; i++) bag.add(client.scrolls[random(24)]!, 1);
            } else {
              bag.add('gold', 300);
              bag.add('bandage', 25);
              several(bag, 'lesser heal potion', 5);
            }
            return true;
          });
        }
        case 'quest daemon blood': {
          const o = open('return daemon blood');
          if (!o) return undefined;
          return take(o, () => {
            if (professionOf(who) === MAGICIAN) {
              const bag = newBag(who);
              if (!bag) return false;
              bag.add('explosion scroll', 4);
              bag.add('magic wizards hat', 1);
              return true;
            }
            const name = SWORDS[random(SWORDS.length)]!;
            const graphic = engine.named(name)?.graphic ?? 0x0f61;
            if (!roomFor(who, graphic)) return false;
            const sword = who.pack?.add(name, 1);
            if (!sword) return false;
            use<MagicItems>('magic-items')?.enchant(
              sword,
              'weapon',
              { properties: 3, intensity: [20, 40] },
              0,
              false,
              true,
            );
            sword.set('slayer', 'silver');
            return true;
          });
        }
        case 'quest daemon bone': {
          const o = open('return daemon bone');
          if (!o) return undefined;
          return take(o, () => {
            const bag = newBag(who);
            if (!bag) return false;
            bag.add('bank check', 1)?.set('worth', 2000);
            bag.add('enchanted sextant', 1);
            return true;
          });
        }
      }
      return undefined;
    }

    /** A horn handed in is recharged for the young (Uzeraan.OnDragDrop); it goes back either way. */
    function rechargeHorn(npc: Being, who: Being, horn: Thing): false {
      if (!young(who)) {
        who.tellCliloc(1114333); // You must be young to have this item recharged.
        return false;
      }
      if (Number(horn.data['charges'] ?? 0) < 10) {
        who.tellCliloc(1049384, npc); // I have recharged the item for you.
        horn.set('charges', 10);
      } else who.tellCliloc(1049385, npc); // That doesn't need recharging yet.
      return false;
    }

    // ---- Schmendrick and the Dryad ---------------------------------------------------

    function schmendrickTalks(npc: Being, who: Being, fromMenu: boolean): void {
      const q = mine(who);
      if (!q) return;
      if (lostScroll(q)) {
        quests()?.focus(npc, who);
        return q.addConversation('lost scroll schmendrick');
      }
      const o = q.find('find schmendrick');
      if (o && !o.completed) {
        quests()?.focus(npc, who);
        return o.complete();
      }
      if (fromMenu) {
        quests()?.focus(npc, who);
        who.tellCliloc(1049357, npc); // I have nothing more for you at this time.
      }
    }

    function dryadTalks(npc: Being, who: Being, fromMenu: boolean): void {
      const q = mine(who);
      if (!q) return;
      if (lostDirt(q)) {
        quests()?.focus(npc, who);
        return q.addConversation('lost dirt dryad');
      }
      const o = q.find('find dryad');
      if (o && !o.completed) {
        quests()?.focus(npc, who);
        if (!roomFor(who, 0x0f81) || !who.give('quest fertile dirt', 1)) return noRoom(who);
        return o.complete();
      }
      if (fromMenu) {
        quests()?.focus(npc, who);
        who.tellCliloc(1049357, npc); // I have nothing more for you at this time.
      }
    }

    after(0, () => {
      const q = quests();
      if (!q) return;
      q.quester('uzeraan', {
        canTalk: (_npc, who) => mine(who) !== undefined,
        autoTalkRange: () => 3,
        talk: (npc, who) => uzeraanTalks(npc, who),
      });
      q.quester('schmendrick', {
        canTalk: (_npc, who) => mine(who)?.find('find schmendrick') !== undefined,
        autoTalkRange: () => 7,
        talk: schmendrickTalks,
      });
      q.quester('dryad', {
        canTalk: (_npc, who) => mine(who)?.find('find dryad') !== undefined,
        autoTalkRange: () => 4,
        talk: dryadTalks,
      });
      // MansionGuard: offers the quest to one on no quest who may take it.
      q.quester('mansion guard', {
        canTalk: (_npc, who) => !quests()?.of(who) && quests()?.canOffer(who, KEY).ok === true,
        autoTalkRange: () => 3,
        talk(npc, who) {
          const engineQ = quests();
          if (!engineQ || engineQ.of(who) || !engineQ.canOffer(who, KEY).ok) return;
          npc.face(directionTo(npc, who));
          engineQ.offer(who, KEY);
        },
      });
    });

    onGive((giver, receiver, thing) => {
      const kind = bare(receiver.kind);
      if (kind === 'uzeraan') return handToUzeraan(receiver, giver, thing);
      // The horn's conversation says the guards recharge it too.
      if (kind === 'mansionguard' && thing.kind === 'uzeraan turmoil horn' && mine(giver))
        return rechargeHorn(receiver, giver, thing);
      if (
        kind === 'schmendrick' &&
        thing.graphic === 0x0e34 &&
        thing.kind !== 'schmendrick scroll of power'
      ) {
        // Schmendrick.OnDragDrop: a blank scroll becomes another scroll of power for one who lost theirs.
        const q = mine(giver);
        if (!q || !lostScroll(q)) return undefined;
        quests()?.focus(receiver, giver);
        if (!roomFor(giver, 0x0e34) || !giver.give('schmendrick scroll of power', 1)) {
          noRoom(giver);
          return false;
        }
        giver.tellCliloc(1049346); // Schmendrick scribbles on the scroll for a few moments and hands you the finished product.
        return true;
      }
      if (kind === 'dryad' && thing.graphic === 0x09d0) {
        // Dryad.OnDragDrop: an apple, for one who lost their dirt.
        const q = mine(giver);
        if (!q || !lostDirt(q)) return undefined;
        quests()?.focus(receiver, giver);
        if (!roomFor(giver, 0x0f81) || !giver.give('quest fertile dirt', 1)) {
          noRoom(giver);
          return false;
        }
        q.addConversation('dryad apple');
        return true;
      }
      return undefined;
    });

    // ---- the quest's things ----------------------------------------------------------

    /** UzeraanTurmoilTeleporter.GetDestination. */
    function destination(who: Being): Required<Spot> | undefined {
      const q = mine(who);
      if (!q) return undefined;
      if (q.inProgress('find schmendrick') || q.inProgress('find apprentice') || lostScroll(q))
        return TO_MINES;
      if (q.inProgress('find dryad') || lostDirt(q)) return TO_GROVE;
      if (professionOf(who) !== PALADIN && (q.inProgress('get daemon bone') || lostBone(q)))
        return TO_GRAVEYARD;
      if (q.inProgress('cash bank check')) return TO_BANK;
      return undefined;
    }

    function stepTeleporter(_teleporter: Thing, who: Being): void {
      if (!who.isPlayer) return;
      const to = destination(who);
      if (!to) return who.tellCliloc(500309); // Nothing Happens.
      who.sound(0x1fe);
      carry(who, to);
    }

    const reaches = (by: Being, thing: Thing): boolean => {
      const spot = thing.holder ?? (thing.spot ? { ...thing.spot, map: thing.map } : undefined);
      return spot !== undefined && by.distanceTo(spot) <= 2;
    };

    function useBloodChest(chest: Thing, by: Being): void {
      const q = by.isPlayer && reaches(by, chest) ? mine(by) : undefined;
      const o = q?.find('get daemon blood');
      if (q && ((o && !o.completed) || lostBlood(q))) {
        if (!roomFor(by, 0x0f7d) || !by.give('quest daemon blood', 1))
          return by.tellCliloc(1049338, undefined, { hue: 0x22 }); // You find a vial of blood, but can't pick it up because your pack is too full...
        by.tellCliloc(1049331, undefined, { hue: 0x22 }); // You take a vial of blood from the chest and put it in your pack.
        if (o && !o.completed) o.complete();
        return;
      }
      // Anyone else opens it as the metal chest it is.
      if (reaches(by, chest)) by.lookIn(chest);
      else by.tellCliloc(1019045); // I can't reach that.
    }

    function searchApprentice(corpse: Thing, by: Being): void {
      if (!reaches(by, corpse)) return;
      const o = by.isPlayer ? mine(by)?.find('find apprentice') : undefined;
      if (o && !o.completed) {
        if (!roomFor(by, 0x0e34) || !by.give('schmendrick scroll of power', 1))
          return by.tellCliloc(1049146, undefined, { hue: 0x22 }); // You find the scroll, but can't pick it up because your pack is too full...
        by.tellCliloc(1049147, undefined, { hue: 0x22 }); // You find the scroll and put it in your pack.
        return o.complete();
      }
      by.tellCliloc(1049143, undefined, { hue: 0x22 }); // This is the corpse of a wizard's apprentice.  You can't bring yourself to search it without a good reason.
    }

    /**
     * The gates open now, by serial. Each closes by a timer, which a shard
     * that stops does not keep: whatever is still listed as the scripts are
     * read is closed then.
     */
    const openGates = (): number[] => store.get<number[]>('gates') ?? [];
    const gateOpened = (gate: Thing): void => store.set('gates', [...openGates(), gate.serial]);
    function closeGate(gate: Thing): void {
      const rest = openGates().filter((serial) => serial !== gate.serial);
      if (rest.length > 0) store.set('gates', rest);
      else store.delete('gates');
      if (gate.exists) gate.remove();
    }
    after(0, () => {
      for (const serial of openGates()) shard.thing(serial)?.remove();
      store.delete('gates');
    });

    /** The horns being played, until their gate opens. */
    const playing = new Set<number>();

    /** HornOfRetreat.OnDoubleClick. */
    function useHorn(horn: Thing, by: Being): void {
      if (!by.pack || !horn.isWithin(by.pack)) return by.tellCliloc(1042001, horn); // That must be in your pack for you to use it.
      if (!mine(by)) return by.tellCliloc(500309, horn); // Nothing Happens.
      if (playing.has(horn.serial)) return by.tellCliloc(1042144, horn); // This is currently in use.
      const charges = Number(horn.data['charges'] ?? 0);
      if (charges <= 0) return by.tellCliloc(1042544, horn); // This item is out of charges.
      by.animate(34, 7);
      by.sound(0xff);
      by.tellCliloc(1049115); // You play the horn and a sense of peace overcomes you...
      horn.set('charges', charges - 1);
      playing.add(horn.serial);
      const hue = horn.hue;
      after(5, () => {
        playing.delete(horn.serial);
        if (by.gone) return;
        // HornOfRetreatMoongate: for the one who played it alone, for ten seconds.
        const spot = { map: by.map, x: by.x, y: by.y, z: by.z };
        const gate = shard.create('uzeraan turmoil horn gate', spot);
        if (!gate) return;
        gate.place(spot);
        gate.setFixed(true);
        gate.setHue(hue);
        gate.set('caster', by.serial);
        by.sound(0x20e);
        by.tellCliloc(1049102, gate, { args: by.name }); // Quickly ~1_NAME~! Onward through the gate!
        gateOpened(gate);
        after(10, () => closeGate(gate));
      });
    }

    function useHornGate(gate: Thing, who: Being): void {
      if (use<{ inJail(who: Being): boolean }>('jail')?.inJail(who)) return who.tellCliloc(1114345); // You'll need a better jailbreak plan than that!
      if (who.serial !== gate.data['caster'] || !gate.exists) return;
      // The gate closes behind them.
      closeGate(gate);
      carry(who, MANSION_HALL);
      who.sound(0x1fe);
    }

    // The check cashed in a bank box (BankCheck.OnDoubleClick): told after the check has done its work.
    onHandle((by, thing, how) => {
      if (how !== 'use') return;
      if (thing.kind === 'bank check' && thing.isWithin(by.bankBox)) {
        return void after(0, () => {
          const o = mine(by)?.find('cash bank check');
          if (o && !o.completed) o.complete();
        });
      }
      // A graveyard body that holds a daemon bone (Corpse.Open).
      const q = mine(by);
      const o = q?.find('get daemon bone');
      if (!q || !o || o.data['corpse'] !== thing.serial || (o.completed && !lostBone(q))) return;
      if (!roomFor(by, 0x0f80) || !by.give('quest daemon bone', 1))
        return by.tellCliloc(1049342, undefined, { hue: 0x22 }); // Rummaging through the bones you find a Daemon Bone, but can't pick it up because your pack is too full...
      o.set('corpse', undefined);
      by.tellCliloc(1049341, undefined, { hue: 0x22 }); // You rummage through the bones and find a Daemon Bone!  You quickly place the item in your pack.
      if (!o.completed) o.complete();
    });

    // RestlessSoul.IsEnemy: in the cave, the souls leave alone whoever is still looking for Schmendrick, unless struck.
    forbid('harm', (by, target) => {
      if (by.isPlayer || !target.isPlayer || bare(by.kind) !== 'restlesssoul' || !within(CAVE, by))
        return undefined;
      if (by.quarrels.aggressors.has(target.serial)) return undefined;
      return mine(target)?.inProgress('find schmendrick')
        ? 'The restless souls leave you be.'
        : undefined;
    });

    // MilitiaFighterCorpse.Open: nobody may loot a militia fighter.
    forbid('use', (by, thing) =>
      thing.data['militia'] === true && !by.isStaff
        ? "Thinking about his sacrifice, you can't bring yourself to loot the body of this militia fighter."
        : undefined,
    ); // 1049661

    // ---- Uzeraan and Schmendrick raise the dead (OnMovement) --------------------------

    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onLogout((who) => void lastSpot.delete(who.serial));
    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (!who.dead || who.frozen) return;
      for (const npc of who.nearby(4)) {
        const kind = bare(npc.kind);
        if ((kind !== 'uzeraan' && kind !== 'schmendrick') || npc.isPlayer) continue;
        const was =
          before &&
          before.map === npc.map &&
          Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= 4;
        if (was || !npc.lineTo(who)) continue;
        if (engine.standableZ({ map: who.map, x: who.x, y: who.y, z: who.z }) === undefined) {
          who.tellCliloc(502391); // Thou can not be resurrected there!
          continue;
        }
        npc.face(directionTo(npc, who));
        who.sound(0x214);
        who.effect(0x376a, { speed: 10, duration: 16 });
        engine.offerResurrection(npc, who, () => {
          if (who.dead && !npc.gone && who.distanceTo(npc) <= 8) engine.resurrect(who);
        });
        break;
      }
    });

    // ---- raising it (for staff) -------------------------------------------------------

    interface Built {
      people: number[];
      things: number[];
      spawners: number[];
    }
    const built = (): Built | undefined => store.get<Built>('built');
    // The mansion stands only in the Haven of before New Haven: on a map with New Haven there is nowhere to raise it.
    const open = (): boolean =>
      engine.era.atLeast('aos') &&
      !engine.era.atLeast('ml') &&
      engine.haven === 'old haven' &&
      engine.maps().some((map) => map.id === TRAMMEL && map.open);

    function place(kind: string | number, spot: Required<Spot>): Thing | undefined {
      const thing = shard.create(kind, spot);
      if (!thing) return undefined;
      thing.place(spot);
      thing.setFixed(true);
      return thing;
    }

    function generate(): number {
      if (built() || !open()) return 0;
      const b: Built = { people: [], things: [], spawners: [] };
      for (const person of PEOPLE) {
        const one: Creature | undefined = shard.spawn(person.kind, person.spot);
        if (!one) continue;
        one.setHome(person.spot, 0);
        one.face(person.facing);
        b.people.push(one.serial);
      }
      // The apprentice's body, a lit lantern a tile south of it.
      const corpse = place('schmendrick apprentice corpse', APPRENTICE);
      if (corpse) {
        // A body's amount is whose body it is: a man's. Put down again, so that whoever is near sees it so.
        corpse.setAmount(0x190);
        corpse.place(APPRENTICE);
        corpse.set(
          'apprentice',
          [
            'Aldric',
            'Bertram',
            'Cedric',
            'Edmund',
            'Godfrey',
            'Hugh',
            'Jasper',
            'Osric',
            'Piers',
            'Roland',
            'Tobias',
          ][random(11)],
        );
        b.things.push(corpse.serial);
        const lantern = place(0x0a22, { ...APPRENTICE, y: APPRENTICE.y + 1 });
        if (lantern) b.things.push(lantern.serial);
      }
      // The quest's own decoration, where none of its kind stands already.
      for (const list of engine.decoration().lists) {
        const kind = DECORATION_KINDS[list.type];
        if (list.file !== DECORATION_FILE || !kind) continue;
        for (const [x, y, z] of list.spots) {
          const spot = at(x, y, z);
          if (shard.thingsAt(spot).some((thing) => thing.kind === kind)) continue;
          const thing = place(kind, spot);
          if (thing) b.things.push(thing.serial);
        }
      }
      for (const spawner of SPAWNERS) b.spawners.push(engine.addSpawner(spawner).id);
      store.set('built', b);
      return b.people.length + b.things.length + b.spawners.length;
    }

    /** One of the people raised, by the serial kept of them: they are saved, and so there after a restart. */
    const person = (serial: number): Creature | undefined =>
      shard.creature(
        serial,
        PEOPLE.map((one) => one.kind),
      );

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of b.people) {
        const one = person(serial);
        if (one) [taken] = [taken + 1, engine.remove(one)];
      }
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
        people: b?.people.filter((serial) => person(serial)).length ?? 0,
        things: b?.things.filter((serial) => shard.thing(serial)?.exists).length ?? 0,
        spawners: b?.spawners.length ?? 0,
        on: shard.players().filter((who) => mine(who)).length,
      };
    }

    command('haven', {
      access: 'admin',
      usage: 'haven [remove | status]',
      help: "raises the people of Uzeraan's Turmoil in Trammel's Haven (Uzeraan, his guards, Schmendrick and his apprentice's body, the Dryad), the quest's teleporter and blood chest, and the horde minions and restless souls; with remove takes them away; with status says how it stands",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(
            `Took away ${remove()} of Uzeraan's Turmoil's people, things and spawners.`,
          );
        if (args[0] === 'status') {
          const s = status();
          return by.tell(
            s.raised
              ? `Uzeraan's Turmoil: ${s.people} people, ${s.things} things, ${s.spawners} spawners; ${s.on} players on the quest.`
              : "Uzeraan's Turmoil is not raised.",
          );
        }
        if (built()) return by.tell("Uzeraan's Turmoil is already raised.");
        if (engine.era.atLeast('ml'))
          return by.tell(
            "Uzeraan's Turmoil is in the Haven of before New Haven, which Mondain's Legacy's era does not have: New Haven's skill trainers and their apprentice quests are in its place.",
          );
        if (engine.era.atLeast('aos') && engine.haven !== 'old haven')
          return by.tell(
            "Uzeraan's Turmoil is in Uzeraan's mansion, and this world's map has New Haven where it stood: it wants client data from before client 6.0.0.0.",
          );
        if (!open())
          return by.tell(
            "Uzeraan's Turmoil is in Trammel's Haven, from Age of Shadows on, which this world does not have.",
          );
        by.tell(`Raised ${generate()} of Uzeraan's Turmoil's people, things and spawners.`);
      },
    });

    // Moved on to Mondain's Legacy, the world has New Haven in place of the Haven of before: what was raised goes.
    if (built() && engine.era.atLeast('ml')) remove();

    provide('haven', {
      generate,
      remove,
      status,
      stepTeleporter,
      useBloodChest,
      searchApprentice,
      useHorn,
      useHornGate,
    } satisfies Haven & Record<string, unknown>);
  },
  {
    about:
      "Uzeraan's Turmoil, the new warrior's, mage's and paladin's quest in Haven, from Age of Shadows on.",
    since: 'aos',
  },
);

/** The direction from one spot to another: 0 is north, and round by the east to 7. */
function directionTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const rx = (to.x - from.x - (to.y - from.y)) * 44;
  const ry = (to.x - from.x + (to.y - from.y)) * 44;
  const ax = Math.abs(rx);
  const ay = Math.abs(ry);
  if ((ay >> 1) - ax >= 0) return ry > 0 ? 3 : 7;
  if ((ax >> 1) - ay >= 0) return rx > 0 ? 1 : 5;
  if (rx >= 0 && ry >= 0) return 2;
  if (rx >= 0 && ry < 0) return 0;
  if (rx < 0 && ry < 0) return 6;
  return 4;
}
