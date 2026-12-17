import { system, type Being, type CanvasPart, type Thing } from '@uojs/server/scripting';
import {
  QUEST_COLOURS,
  conversationOffer,
  offerAccepted,
  previews,
  questCount,
  questWords,
  raw,
  reader,
  windowKind,
} from '../../_ui/index.ts';
import {
  quest,
  type Gathering,
  type Objective,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';
import { payFromBank } from '../../economy/_bank.ts';

/**
 * The Collector, from Age of Shadows on: a
 * quest of the quest engine (game/quests/quests.ts), called "Fishing for Rainbow Pearls".
 *
 * Elwood McCarrin, the well-known collector, in Haven, asked from his menu
 * ("Talk"), offers it; declined, he is flustered. He sends whoever takes it
 * on four errands, one after another, and between them each wants telling
 * how it went:
 *
 * - Six rainbow pearls, fished up in shellfish: while they are wanted, every
 *   cast that would bring something up brings up a shellfish instead, with a
 *   pearl in it half the time.
 * - A portrait by Alberta Giacco at the Colored Canvas in Vesper: sat on the
 *   stool before her easel (on Trammel) for thirty seconds; one who gets up
 *   too soon is told she must start again with a fresh canvas.
 * - Gabriel Piete's autograph, at Britain's Conservatory of Music: he will
 *   sign only sheet music of one of his songs, which an impresario sells for
 *   ten gold (from the pack, or else the bank) at one of three theaters,
 *   chosen when Gabriel is asked: Britain's, Nujel'm's or Jhelom's. An
 *   impresario at another says they have run out.
 * - Toy figurines from Tomas O'Neerlan in Trinsic: he hands over enchanted
 *   paints (blessed, and kept in the pack while the quest lasts) with which
 *   the images of four creatures, chosen at random among twenty-one, are
 *   captured: each a painted image, which shows the creature's figurine. A
 *   greater mongbat will do for a mongbat. The creatures wanted may set upon
 *   a young player for its sake. Tomas takes the paints back.
 *
 * At last Elwood gives a bag: 500 to 1,000 gold, a magic weapon, or a piece
 * of armour, a shield or a jewel, with two properties of 20 to 30 per cent,
 * and a section of an obsidian statue. With no room for it in the pack he
 * says so, and waits to be asked again. The quest may be taken again at
 * once. Alberta, Gabriel, Tomas and the impresarios talk only to one on the
 * errand that concerns them.
 *
 * The obsidian: one section used on another in the pack makes a partially
 * reconstructed statue, and so on until ten are one: an obsidian statue of
 * one of fifty-nine people (or, one time in sixty, of whoever finished it).
 * A partial statue may be taken apart from its menu ("Disassemble").
 *
 * How it is done:
 * - The fishing system asks the quest first what is fished up (the engine's
 *   `gather`).
 * - The plain-text messages over the obsidian ("Something Happened.") and the
 *   paints' plain-text lines are said to the player alone, as lines of
 *   their own; the client's numbered ones are shown over the thing.
 *
 * Offered as "quest-collector": the paints', the images' and the obsidian's
 * use, and the obsidian's menu.
 */

const KEY = 'the collector';
const TRAMMEL = 1;
const STOOL = { map: TRAMMEL, x: 2899, y: 706, z: 0 };
const PEARLS = 6;
const BAG = 0x0e76;
const SHEET_MUSIC_WINDOW = windowKind(
  0x0c01,
  import.meta.url,
  "the impresario's sheet music offer",
);
const IMAGE_WINDOW = windowKind(0x7f31, import.meta.url, 'a painted image');
const THEATERS = ['Jhelom', 'Britain', "Nujel'm"] as const; // Utility.Random(3): 1 Britain, 2 Nujel'm, anything else Jhelom

/** The creatures whose images may be wanted (ImageType.cs): each by its kind, its figurine, where the figurine sits in the image's window, and what it is called. */
export const IMAGES: readonly {
  kind: string;
  figurine: number;
  x: number;
  y: number;
  called: string;
}[] = [
  { kind: 'betrayer', figurine: 9734, x: 75, y: 45, called: 'betrayer' },
  { kind: 'bogling', figurine: 9735, x: 75, y: 45, called: 'bogling' },
  { kind: 'bogthing', figurine: 9736, x: 60, y: 47, called: 'bog thing' },
  { kind: 'gazer', figurine: 9615, x: 75, y: 45, called: 'Gazer' },
  { kind: 'beetle', figurine: 9743, x: 60, y: 55, called: 'giant beetle' },
  { kind: 'giantblackwidow', figurine: 9667, x: 55, y: 52, called: 'Black Widow Spider' },
  { kind: 'scorpion', figurine: 9657, x: 65, y: 47, called: 'Giant Scorpion' },
  { kind: 'jukamage', figurine: 9758, x: 75, y: 45, called: 'Juka mage' },
  { kind: 'jukawarrior', figurine: 9759, x: 75, y: 45, called: 'Juka warrior' },
  { kind: 'lich', figurine: 9636, x: 75, y: 45, called: 'Liche' },
  { kind: 'meermage', figurine: 9756, x: 75, y: 45, called: 'Meer mage' },
  { kind: 'meerwarrior', figurine: 9757, x: 75, y: 45, called: 'Meer warrior' },
  { kind: 'mongbat', figurine: 9638, x: 70, y: 50, called: 'Mongbat' },
  { kind: 'mummy', figurine: 9639, x: 75, y: 45, called: 'Mummy' },
  { kind: 'pixie', figurine: 9654, x: 75, y: 45, called: 'Pixie' },
  { kind: 'plaguebeast', figurine: 9747, x: 60, y: 45, called: 'plague beast' },
  { kind: 'sandvortex', figurine: 9750, x: 60, y: 43, called: 'sand vortex' },
  { kind: 'stonegargoyle', figurine: 9614, x: 75, y: 45, called: 'Stone Gargoyle' },
  { kind: 'swampdragon', figurine: 9753, x: 50, y: 55, called: 'swamp dragon' },
  { kind: 'wisp', figurine: 8448, x: 75, y: 45, called: 'wisp' },
  { kind: 'juggernaut', figurine: 9746, x: 55, y: 38, called: 'juggernaut' },
];

/**
 * The impresario's offer of sheet music for ten gold, as the game's
 * conversation offers are drawn: his words, "I accept." (on at first) or
 * "No thanks, I decline.", and OKAY. Accepted is `okay` pressed with
 * `accept` on (`offerAccepted`).
 */
const sheetMusicOffer = () =>
  // Sure, I have some sheet music for a Gabriel Piete song. I'd be happy to sell you a copy for 10 gold.
  conversationOffer({ kind: SHEET_MUSIC_WINDOW, text: 1055107 });

/** A painted image's window: the creature's figurine in its frame, placed where it sits best. */
const paintedImage = (image: { figurine: number; x: number; y: number }) =>
  reader({
    kind: IMAGE_WINDOW,
    at: [75, 25],
    width: 150,
    height: 125,
    frame: 0,
    panel: { art: 0xa3c, x: 45, y: 20, width: 100, height: 100 },
  })
    .panel(52, 29, 86, 82, 0xbb8)
    .item(image.x, image.y, image.figurine);

previews(
  'sheet music offer',
  { 'the offer': () => sheetMusicOffer() },
  {
    description:
      "The Collector: an impresario at the theater Gabriel Piete named offers his song's sheet music for ten gold.",
    file: import.meta.url,
  },
);
previews(
  'painted image',
  Object.fromEntries(
    [0, 2, 9, 20].map((i) => [IMAGES[i]!.called, () => paintedImage(IMAGES[i]!)] as const),
  ),
  {
    description:
      "The Collector: a creature's image captured with Tomas's enchanted paints, double-clicked.",
    file: import.meta.url,
  },
);
/** An image's name, as the client numbers it (ImageTypeInfo.Name). */
const imageName = (i: number): number => {
  const figurine = IMAGES[i]?.figurine ?? 0;
  return figurine < 0x4000 ? 1020000 + figurine : 1078872 + figurine;
};

/** Who an obsidian statue may be of (Obsidian.m_Names): the first, nobody, is its maker. */
const STATUE_NAMES: readonly (string | null)[] = [
  null,
  'an aggressive cavalier',
  'a beguiling rogue',
  'a benevolent physician',
  'a brilliant artisan',
  'a capricious adventurer',
  'a clever beggar',
  'a convincing charlatan',
  'a creative inventor',
  'a creative tinker',
  'a cunning knave',
  'a dauntless explorer',
  'a despicable ruffian',
  'an earnest malcontent',
  'an exultant animal tamer',
  'a famed adventurer',
  'a fanatical crusader',
  'a fastidious clerk',
  'a fearless hunter',
  'a festive harlequin',
  'a fidgety assassin',
  'a fierce soldier',
  'a fierce warrior',
  'a frugal magnate',
  'a glib pundit',
  'a gnomic shaman',
  'a graceful noblewoman',
  'a idiotic madman',
  'a imaginative designer',
  'an inept conjurer',
  'an innovative architect',
  'an inventive blacksmith',
  'a judicious mayor',
  'a masterful chef',
  'a masterful woodworker',
  'a melancholy clown',
  'a melodic bard',
  'a merciful guard',
  'a mirthful jester',
  'a nervous surgeon',
  'a peaceful scholar',
  'a prolific gardener',
  'a quixotic knight',
  'a regal aristocrat',
  'a resourceful smith',
  'a reticent alchemist',
  'a sanctified priest',
  'a scheming patrician',
  'a shrewd mage',
  'a singing minstrel',
  'a skilled tailor',
  'a squeamish assassin',
  'a stoic swordsman',
  'a studious scribe',
  'a thought provoking writer',
  'a treacherous scoundrel',
  'a troubled poet',
  'an unflappable wizard',
  'a valiant warrior',
  'a wayward fool',
];
const PARTIAL = 2,
  WHOLE = 10;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const directionTo = (from: { x: number; y: number }, to: { x: number; y: number }): number => {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  return [
    [7, 0, 1],
    [6, -1, 2],
    [5, 4, 3],
  ][dy + 1]![dx + 1]!;
};

/** Four of the images, none twice (ImageTypeInfo.RandomList). */
export function randomImages(count: number): number[] {
  const left = IMAGES.map((_, i) => i);
  const chosen: number[] = [];
  for (let i = 0; i < count && left.length > 0; i++)
    chosen.push(left.splice(random(left.length), 1)[0]!);
  return chosen;
}

/**
 * Elwood before Mondain's Legacy, in Haven as it was, by its lake: the spawn files give only his
 * place in New Haven. A point of the world's spawns (game/creatures/world-spawns.ts).
 */
const OLD_HAVEN_ELWOOD = {
  id: 'collector:elwood old haven',
  name: 'Elwood McCarrin, Haven',
  map: 1,
  x: 3666,
  y: 2652,
  z: 0,
  range: 0,
  max: 1,
  minDelay: 300,
  maxDelay: 600,
  entries: [{ kind: 'elwoodmccarrin', max: 1 }],
  area: { x1: 3666, y1: 2652, x2: 3666, y2: 2652 },
  since: 'aos',
  until: 'ml',
} as const;

export default system(
  'quest-collector',
  ({ engine, provide, use, after, onLogout }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    const ours = (who: Being): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === KEY ? q : undefined;
    };
    const imagesOf = (o: Pick<Objective, 'data'>): number[] =>
      Array.isArray(o.data['images']) ? (o.data['images'] as number[]) : [];
    const doneOf = (o: Pick<Objective, 'data'>): boolean[] =>
      Array.isArray(o.data['done']) ? (o.data['done'] as boolean[]) : [];

    /** When each sitter sat down on Alberta's stool, by the game's clock (not kept across a restart). */
    const sitting = new Map<number, number>();
    onLogout((who) => void sitting.delete(who.serial));

    /** Elwood's reward, in a bag: false, and nothing given, if it will not go in their pack. */
    function reward(who: Being): boolean {
      const pack = who.pack;
      if (!pack || !pack.fits(BAG, 1)) return false;
      const bag = pack.add(BAG, 1);
      if (!bag) return false;
      bag.add(0x0eed, between(500, 1000));
      const weapon = Math.random() < 0.5;
      use<{
        make(
          into: Thing,
          magic: {
            properties: number;
            intensity: readonly [number, number];
            kinds?: Record<string, number>;
          },
          killer?: Being,
          exact?: boolean,
        ): Thing | undefined;
      }>('magic-items')?.make(
        bag,
        {
          properties: 2,
          intensity: [20, 30],
          kinds: weapon
            ? { weapon: 1, ranged: 1, armour: 0, shield: 0, jewel: 0 }
            : { weapon: 0, ranged: 0, armour: 1, shield: 1, jewel: 1 },
        },
        undefined,
        true,
      );
      bag.add('obsidian', 1);
      who.refreshStatus();
      return true;
    }

    // ---- the quest ----

    const after1 = (objective: string) => (q: Quest) => void q.addObjective(objective);
    const then = (conversation: string) => (o: Objective) => o.quest.addConversation(conversation);
    const loose = (message: number) => ({ message, logged: false });

    quest({
      key: KEY,
      name: 1020549, // Fishing for Rainbow Pearls
      offer: 1055081, // <I>Elwood greets you warmly, like an old friend he's not quite sure he ever had.</I>  Hello. Yes. Sit down. Please...
      picture: 0x15a9,
      restartDelay: 0,
      since: 'aos',
      conversations: {
        'dont offer': loose(1055080), // <I>Elwood looks up from his ale as you greet him.</I>  What's that? Who me? No, no. You must be looking for someone else.
        decline: loose(1055082), // <I>Elwood looks a bit flustered and nearly knocks over his bottle of ale.</I>  Well, I see. It's like that, is it?...
        accept: { message: 1055083, onRead: after1('fish pearls') }, // <I>Elwood slaps his knee and grins at you.</I>  Yes. Yes. That's the spirit...
        'during fish': loose(1055089), // <I>Elwood looks up as you tap him on the shoulder.</I>  Good. Good. You're back. Wait. You don't have the rainbow pearls I need...
        'return pearls': { message: 1055090, onRead: after1('find alberta') }, // <I>Elwood jumps slightly when you call his name.</I>  What. I'm awake. Oh, It's you. Hey, look at those pearls...
        'alberta painting': { message: 1055092, onRead: after1('sit on the stool') }, // <I>Alberta looks up from the painting she is working on and faces you.</I>  Excuse me...
        'alberta stool': loose(1055096), // <I>Alberta looks at you sympathetically.</I>  Don't worry, this will only take a few seconds...
        'alberta end painting': { message: 1055098, onRead: after1('return painting') }, // <I>Alberta stands back from the canvas and surveys her work.</I>  Not too bad...
        'alberta after painting': loose(1055102), // <I>Alberta stops cleaning her brushes and looks your way.</I>  Don't worry, I'll send the painting to Elwood once it's dry...
        'during painting 1': loose(1055094), // <I>Elwood yawns and stretches, then focuses his gaze on you.</I>  Hello. Do I know you?...
        'during painting 2': loose(1055097), // <I>Elwood drums his fingers on the counter then looks up at you expectantly.</I>  Ah, finally. I'm famished...
        'return painting': { message: 1055100, onRead: after1('find gabriel') }, // <I>Elwood notices you immediately and waves you over.</I>  You're back. Good...
        'gabriel autograph': {
          message: 1055103,
          onRead: (q) => void q.addObjective('find sheet music', { theater: THEATERS[random(3)] }),
        }, // <I>Gabriel sighs loudly as you address him...</I>  WHAT?!?...
        'gabriel no sheet music': loose(1055111), // <I>Gabriel does not look happy to see you.</I>  Do you have any sheet music? No...
        'no sheet music': loose(1055106), // Sheet music for a Gabriel Piete song? No, I'm sorry, but we've run out...
        'get sheet music': { message: 1055109, onRead: after1('return sheet music') }, // The theater impresario hands you some sheet of music for one of Gabriel Piete's songs.
        'gabriel sheet music': { message: 1055113, onRead: after1('return autograph') }, // <I>Gabriel looks up impatiently as you approach.</I>  Good. We can finally be done with one another...
        'gabriel ignore': loose(1055118), // <I>Gabriel ignores you.</I>
        'during autograph 1': loose(1055105), // <I>Elwood jumps and almost falls from his stool when you tap his shoulder.</I>...
        'during autograph 2': loose(1055112), // <I>Elwood seems to be studying the bottom of his bottle of ale as you approach.</I>...
        'during autograph 3': loose(1055115), // <I>Elwood scratches his ear then notices you.</I>  Good day. What brings you to the Albatross?...
        'return autograph': { message: 1055116, onRead: after1('find tomas') }, // <I>Elwood looks up eagerly as you tell him about the autographed sheet music.</I>...
        'tomas toys': {
          message: 1055119,
          onRead: (q) =>
            void q.addObjective('capture images', {
              images: randomImages(4),
              done: [false, false, false, false],
            }),
        }, // <I>Tomas smiles freely as you speak to him.</I>...
        'tomas during collecting': loose(1055129), // <I>Tomas greets you warmly as you approach.</I>  'Tis good to see you...
        'return images': { message: 1055131, onRead: after1('return toys') }, // <I>Tomas grins as you walk toward him.</I>  I see that you have collected all of the images we need...
        'during toys 1': loose(1055123), // <I>You watch as Elwood spins around blissfully on his stool.</I>...
        'during toys 2': loose(1055130), // <I>Elwood suddenly stops and beckons you over to him.</I>...
        'during toys 3': loose(1055133), // <I>Elwood is singing as you greet him.</I>  Come. Join in. It's a Gabriel Piete song...
        end: { message: 1055134, onRead: (q) => q.complete() }, // <I>Elwood takes a sip of his ale as you address him.</I>  Ah. That's the stuff. Ale...
        'full end': { message: 1055135, onRead: after1('make room') }, // <I>Elwood stares at you as you approach.</I>  I know you... Noticed that your backpack is full...
        'full end again': loose(1055135),
      },
      objectives: {
        'fish pearls': {
          message: 1055084, // Fish up shellfish from Lake Haven and collect rainbow pearls.
          max: PEARLS,
          renderProgress: (o) =>
            o.completed
              ? undefined
              : questCount({ heading: 1055085, count: o.progress, of: PEARLS }), // Rainbow pearls collected:
          onComplete: (o) => void o.quest.addObjective('return pearls'),
        },
        'return pearls': { message: 1055088, onComplete: then('return pearls') }, // You've collected enough rainbow pearls. Speak to Elwood to give them to him and get your next task.
        'find alberta': { message: 1055091, onComplete: then('alberta painting') }, // Go to Vesper and speak to Alberta Giacco at the Colored Canvas.
        'sit on the stool': {
          message: 1055093, // Sit on the stool in front of Alberta's easel so that she can paint your portrait. You'll need to sit there for about 30 seconds.
          check(o) {
            const who = o.quest.who;
            const begun = sitting.get(who.serial);
            if (
              who.map === STOOL.map &&
              who.x === STOOL.x &&
              who.y === STOOL.y &&
              who.z === STOOL.z
            ) {
              if (begun === undefined) sitting.set(who.serial, engine.now());
              else if (engine.now() - begun > 30) {
                sitting.delete(who.serial);
                o.complete();
              }
            } else if (begun !== undefined) {
              sitting.delete(who.serial);
              who.tellCliloc(1055095, undefined, { hue: 0x26 }); // You must remain seated on the stool until the portrait is complete. Alberta will now have to start again with a fresh canvas.
            }
          },
          onComplete: then('alberta end painting'),
        },
        'return painting': { message: 1055099, onComplete: then('return painting') }, // Return to Elwood and let him know that the painting is complete.
        'find gabriel': { message: 1055101, onComplete: then('gabriel autograph') }, // Go to Britain and obtain the autograph of renowned minstrel, Gabriel Piete...
        'find sheet music': { message: 1055104, onComplete: then('get sheet music') }, // Find some sheet music for one of Gabriel's songs. Try speaking to an impresario from one of the theaters in the land.
        'return sheet music': { message: 1055110, onComplete: then('gabriel sheet music') }, // Speak to Gabriel to have him autograph the sheet music.
        'return autograph': { message: 1055114, onComplete: then('return autograph') }, // Speak to Elwood to give him the autographed sheet music.
        'find tomas': { message: 1055117, onComplete: then('tomas toys') }, // Go to Trinsic and speak to Tomas O'Neerlan, the famous toymaker.
        'capture images': {
          message: 1055120, // Use the enchanted paints to capture the image of all of the creatures listed below.
          completed: (o) => doneOf(o).length > 0 && doneOf(o).every(Boolean),
          ignoresYoung: (o, creature) =>
            !o.completed && imagesOf(o).some((i) => IMAGES[i]?.kind === bare(creature.kind)),
          renderProgress(o) {
            if (o.completed) return undefined;
            const done = doneOf(o);
            // A row for each image, placed from the corner of the log's place.
            return raw(
              imagesOf(o).flatMap((image, i): CanvasPart[] => [
                questWords(0, 20 * i, 200, 100, imageName(image), QUEST_COLOURS.blue),
                { x: 130, y: 20 * i, text: ' : ', hue: 0x64 },
                questWords(150, 20 * i, 100, 100, done[i] ? 1055121 : 1055122, QUEST_COLOURS.blue), // Complete / Incomplete
              ]),
            );
          },
          onComplete: (o) => void o.quest.addObjective('return images'),
        },
        'return images': { message: 1055128, onComplete: then('return images') }, // You now have all of the creature images you need. Return to Tomas O'Neerlan so that he can make the toy figurines.
        'return toys': { message: 1055132 }, // Return to Elwood with news that the toy figurines will be delivered when ready.
        'make room': { message: 1055136 }, // Return to Elwood for your reward when you have some room in your backpack.
      },
      onAccept: (q) => q.addConversation('accept'),
      onDecline: (who) => quests()?.showConversation(who, KEY, 'decline'),
      // A shellfish in place of whatever was to be caught, with a rainbow pearl in it half the time (Fishing.SpecialHarvest).
      onGather(q, gathering: Gathering): boolean {
        if (gathering.what !== 'fish') return false;
        const o = q.find('fish pearls');
        if (!o || o.completed) return false;
        if (Math.random() < 0.5) {
          q.who.tellCliloc(1055086, undefined, { hue: 0x59 }); // You pull a shellfish out of the water, and find a rainbow pearl inside of it.
          o.setProgress(o.progress + 1);
        } else q.who.tellCliloc(1055087, undefined, { hue: 0x2c }); // You pull a shellfish out of the water, but it doesn't have a rainbow pearl.
        return true;
      },
      onCancel: (q) => void sitting.delete(q.who.serial),
    });

    // ---- Elwood (ElwoodMcCarrin.OnTalk) ----

    function elwoodTalks(npc: Being, who: Being): void {
      const engineOf = quests();
      if (!engineOf) return;
      npc.face(directionTo(npc, who));
      const q = ours(who);
      if (!q) {
        if (!engineOf.of(who) && engineOf.canOffer(who, KEY).ok) engineOf.offer(who, KEY);
        else engineOf.showConversation(who, KEY, 'dont offer');
        return;
      }
      const finish = (objective: string): boolean => {
        const o = q.find(objective);
        if (!o || o.completed) return false;
        o.complete();
        return true;
      };
      if (q.inProgress('fish pearls')) return q.addConversation('during fish');
      if (finish('return pearls')) return;
      if (q.inProgress('find alberta')) return q.addConversation('during painting 1');
      if (q.inProgress('sit on the stool')) return q.addConversation('during painting 2');
      if (finish('return painting')) return;
      if (q.inProgress('find gabriel')) return q.addConversation('during autograph 1');
      if (q.inProgress('find sheet music')) return q.addConversation('during autograph 2');
      if (q.inProgress('return sheet music')) return q.addConversation('during autograph 3');
      if (finish('return autograph')) return;
      if (q.inProgress('find tomas')) return q.addConversation('during toys 1');
      if (q.inProgress('capture images')) return q.addConversation('during toys 2');
      if (q.inProgress('return images')) return q.addConversation('during toys 3');
      if (finish('return toys')) return q.addConversation(reward(who) ? 'end' : 'full end');
      const room = q.find('make room');
      if (!room || room.completed) return;
      if (reward(who)) {
        room.complete();
        q.addConversation('end');
      } else q.addConversation('full end again');
    }

    // ---- Alberta (AlbertaGiacco.OnTalk) ----

    const albertaTalks = (npc: Being, who: Being): void => {
      const q = ours(who);
      if (!q) return;
      npc.face(directionTo(npc, who));
      const find = q.find('find alberta');
      if (find && !find.completed) return find.complete();
      if (q.inProgress('sit on the stool')) return q.addConversation('alberta stool');
      if (q.inProgress('return painting')) q.addConversation('alberta after painting');
    };

    // ---- Gabriel (GabrielPiete.OnTalk) ----

    const gabrielTalks = (npc: Being, who: Being): void => {
      const q = ours(who);
      if (!q) return;
      npc.face(directionTo(npc, who));
      const find = q.find('find gabriel');
      if (find && !find.completed) return find.complete();
      if (q.inProgress('find sheet music')) return q.addConversation('gabriel no sheet music');
      const music = q.find('return sheet music');
      if (music && !music.completed) return music.complete();
      if (q.inProgress('return autograph')) q.addConversation('gabriel ignore');
    };

    // ---- the impresario (Impresario.OnTalk, SheetMusicOfferGump) ----

    function offerSheetMusic(who: Being): void {
      sheetMusicOffer().showThen(who, (answer) => {
        if (!offerAccepted(answer)) return;
        const o = ours(who)?.find('find sheet music');
        if (!o || o.completed) return;
        if (who.pay(10) || payFromBank(who, 10)) {
          who.refreshStatus();
          return o.complete();
        }
        who.tellCliloc(1055108); // You don't have enough gold to buy the sheet music.
      });
    }

    const impresarioTalks = (npc: Being, who: Being): void => {
      const q = ours(who);
      const o = q?.find('find sheet music');
      if (!q || !o || o.completed) return;
      npc.face(directionTo(npc, who));
      const theater = String(o.data['theater'] ?? '');
      if (engine.inPlace(theater, { map: who.map, x: who.x, y: who.y })) offerSheetMusic(who);
      else q.addConversation('no sheet music');
    };

    // ---- Tomas (TomasONeerlan.OnTalk) ----

    const tomasTalks = (npc: Being, who: Being): void => {
      const q = ours(who);
      if (!q) return;
      npc.face(directionTo(npc, who));
      const find = q.find('find tomas');
      if (find && !find.completed) {
        const pack = who.pack;
        const paints = pack?.fits(0x0fc1, 1) ? pack.add('enchanted paints', 1) : undefined;
        if (!paints) return who.tellCliloc(1046260); // You need to clear some space in your inventory to continue with the quest...
        quests()?.mark(paints, KEY);
        return find.complete();
      }
      if (q.inProgress('capture images')) return q.addConversation('tomas during collecting');
      const back = q.find('return images');
      if (!back || back.completed) return;
      who.pack
        ?.contents()
        .find((thing) => thing.kind === 'enchanted paints')
        ?.consume(1);
      back.complete();
    };

    const onlyDuring =
      (...objectives: string[]) =>
      (_npc: Being, who: Being): boolean => {
        const q = ours(who);
        return !!q && objectives.some((one) => q.inProgress(one));
      };

    after(0, () => {
      const engineOf = quests();
      engineOf?.quester('elwood mccarrin', { talk: elwoodTalks });
      engineOf?.quester('alberta giacco', {
        canTalk: onlyDuring('find alberta', 'sit on the stool', 'return painting'),
        talk: albertaTalks,
      });
      engineOf?.quester('gabriel piete', {
        canTalk: onlyDuring(
          'find gabriel',
          'find sheet music',
          'return sheet music',
          'return autograph',
        ),
        talk: gabrielTalks,
      });
      engineOf?.quester('impresario', {
        canTalk: onlyDuring('find sheet music'),
        talk: impresarioTalks,
      });
      engineOf?.quester('tomas oneerlan', {
        canTalk: onlyDuring('find tomas', 'capture images', 'return images'),
        talk: tomasTalks,
      });
    });

    // ---- the enchanted paints, and what they make ----

    /** EnchantedPaints.OnDoubleClick and its target: the image of a creature wanted is captured. */
    function usePaints(paints: Thing, by: Being): void {
      const q = ours(by);
      if (!q?.inProgress('capture images')) return by.tellCliloc(1010085); // You cannot use this.
      by.tell('Target the creature whose image you wish to create.');
      by.pickThen(
        (picked) => {
          if (!paints.exists || !by.pack || !paints.isWithin(by.pack)) return;
          const o = ours(by)?.find('capture images');
          if (!o || o.completed) return by.tellCliloc(1010085); // You cannot use this.
          const creature = picked?.being;
          if (!creature) return by.tell('You have no interest in that.');
          // A greater mongbat will do for a mongbat.
          const kind =
            bare(creature.kind) === 'greatermongbat'
              ? 'mongbat'
              : creature.isPlayer
                ? ''
                : bare(creature.kind);
          const images = imagesOf(o);
          const slot = images.findIndex((i) => IMAGES[i]?.kind === kind);
          if (slot < 0) return by.tellCliloc(1055124); // You have no interest in capturing the image of this creature.
          const done = doneOf(o);
          if (done[slot]) return by.tell('You have already captured the image of this creature');
          done[slot] = true;
          o.set('done', [...done]);
          by.tellCliloc(1055125); // The enchanted paints swirl for a moment then an image begins to take shape. *Click*
          const image = by.give('painted image', 1) ?? by.drop('painted image', 1);
          if (image) {
            image.set('image', images[slot]);
            image.rename(`a painted image of: ${IMAGES[images[slot]!]!.called}`); // 1060847: #1055126 #name
          }
          o.recheck();
        },
        undefined,
        { ground: false },
      );
    }

    /** PaintedImage's window: the creature's figurine. */
    function viewImage(image: Thing, by: Being): void {
      const at =
        image.holder ??
        (image.spot && image.map !== undefined ? { map: image.map, ...image.spot } : undefined);
      if (!at || at.map !== by.map || by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
      const info = IMAGES[Number(image.data['image'] ?? 0)] ?? IMAGES[0]!;
      paintedImage(info).showThen(by, () => undefined);
    }

    // ---- the obsidian statue ----

    const quantityOf = (thing: Thing): number =>
      Math.max(1, Math.min(WHOLE, Number(thing.data['quantity'] ?? 1)));
    /** Obsidian.Quantity's setter: its picture and its name go with how many sections it is. */
    function setQuantity(thing: Thing, quantity: number, statue?: string): void {
      const q = Math.max(1, Math.min(WHOLE, quantity));
      thing.set('quantity', q);
      if (statue !== undefined) thing.set('statue', statue);
      const graphic = q < PARTIAL ? 0x1ea7 : q < WHOLE ? 0x1f13 : 0x12cb;
      if (thing.graphic !== graphic) engine.setGraphic(thing, graphic);
      thing.rename(
        q < PARTIAL
          ? 'a section of an obsidian statue'
          : q < WHOLE
            ? 'a partially reconstructed obsidian statue'
            : `an obsidian statue of ${String(thing.data['statue'] ?? '')}`,
      ); // 1055137 / 1055138 / 1055139
    }

    /** Obsidian.OnDoubleClick and its target: one piece put to another in the pack. */
    function useObsidian(obsidian: Thing, by: Being): void {
      if (quantityOf(obsidian) >= WHOLE) return;
      const pack = by.pack;
      if (!pack || !obsidian.isWithin(pack)) return by.tellCliloc(500309, obsidian, { hue: 0x2c }); // Nothing Happens.
      by.pickThen(
        (picked) => {
          const target = picked?.thing;
          if (!obsidian.exists || quantityOf(obsidian) >= WHOLE || !target) return;
          if (
            obsidian.isWithin(pack) &&
            target.isWithin(pack) &&
            target.kind === 'obsidian' &&
            target.serial !== obsidian.serial &&
            quantityOf(target) < WHOLE
          ) {
            const mine = quantityOf(obsidian);
            const theirs = quantityOf(target);
            if (theirs + mine <= WHOLE) {
              setQuantity(target, theirs + mine);
              obsidian.remove();
            } else {
              const delta = WHOLE - theirs;
              setQuantity(target, WHOLE);
              setQuantity(obsidian, mine - delta);
            }
            if (quantityOf(target) >= WHOLE) {
              const name = STATUE_NAMES[random(STATUE_NAMES.length)];
              setQuantity(target, WHOLE, name ?? by.name);
            }
            return by.tell('Something Happened.');
          }
          by.tellCliloc(500309, obsidian, { hue: 0x2c }); // Nothing Happens.
        },
        undefined,
        { ground: false },
      );
    }

    /** A partial statue's menu: Disassemble, into as many sections as it was made of (Obsidian.DisassembleEntry). */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (thing.kind !== 'obsidian' || viewer.dead || !viewer.pack || !thing.isWithin(viewer.pack))
        return [];
      const quantity = quantityOf(thing);
      if (quantity < PARTIAL || quantity >= WHOLE) return [];
      return [
        {
          cliloc: 6142, // Disassemble
          range: 2,
          run() {
            const now = quantityOf(thing);
            if (
              !thing.exists ||
              viewer.dead ||
              !viewer.pack ||
              !thing.isWithin(viewer.pack) ||
              now < PARTIAL ||
              now >= WHOLE
            )
              return;
            for (let i = 0; i < now - 1; i++)
              if (!viewer.give('obsidian', 1)) viewer.drop('obsidian', 1);
            setQuantity(thing, 1);
          },
        },
      ];
    }

    provide('quest-collector', {
      usePaints,
      viewImage,
      useObsidian,
      thingMenu,
      spawnPoints: () => [OLD_HAVEN_ELWOOD],
    });
  },
  {
    about:
      "The Collector (Fishing for Rainbow Pearls): Elwood McCarrin's errands for rainbow pearls, a portrait, an autograph and toy figurines.",
    since: 'aos',
  },
);
