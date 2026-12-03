import { system, type Being, type Thing } from '@uojs/server/scripting';
import { gameTime } from '../../items/clocks.ts';
import type { Beverages } from '../../items/beverages.ts';
import type { Maps } from '../../items/maps.ts';
import type { TreasureMaps } from '../treasure-maps/index.ts';
import type { Virtues } from '../../social/virtues.ts';
import { questCount } from '../../_ui/index.ts';
import {
  quest,
  randomBrightHue,
  type Gathering,
  type Objective,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';

/**
 * The Witch's Apprentice, from Age of Shadows on: a quest of the quest engine
 * (game/quests/quests.ts).
 *
 * Grizelda the Hag, asked from her menu ("Talk"), offers it: her apprentice
 * went up the road towards Yew's graveyard and has not come back. Within
 * eight tiles of one of five spots along that road (one chosen when the
 * quest is taken), on Felucca or Trammel, the apprentice's charred corpse
 * is found, and the imp Zeefzorpul is seen for a moment stealing a scrap of
 * paper from it. Examined, the corpse is gone and the Hag must be told. She
 * wants imps killed until one gives up Zeefzorpul's hiding place: one to
 * four of them, by chance; the last leaves a map of one of twenty places,
 * pinned, and a magic flute. Played from the pack within four tiles of the
 * place (within eight it sparkles), the flute calls Zeefzorpul up for three
 * seconds, who hands over the Hag's Magic Brew Recipe.
 *
 * The recipe lists three ingredients, one after another, each chosen at
 * random among fifteen and never twice: five of a creature's parts (sheep
 * liver from sheep, a rabbit's foot from rabbits and jack rabbits, mongbat
 * wings, chicken gizzards, rat tails from rats, giant rats and sewer rats,
 * frog's legs from bull frogs, deer hearts from hinds and great harts,
 * lizard tongues from lava lizards and lizardmen, slime ooze, spirit essence
 * from ghouls, spectres, shades, wraiths and bogles), gathered by killing
 * them; or swamp water (an empty mug, goblet or pitcher dipped into swamp ground
 * within two paces), red mushrooms (cut with a blade from the map's own red
 * mushrooms), bones from hallowed ground (a grave dug with a pick or
 * shovel), a star chart (the night sky looked at through a spyglass, from
 * six in the evening until five in the morning), or Captain Blackheart's
 * whiskey. Blackheart, at Buccaneer's Den, shares his whiskey only with one
 * who wears a tricorne hat and is well drunk (twenty or more); the first
 * time he is asked he says so, and the quest waits on it. Creatures whose
 * parts are wanted, and the imps, may set upon a young player for its sake.
 *
 * Told everything has been gathered, the Hag gives a bag: thirty of each of
 * the eight reagents, a cauldron, a bottle of magical moonfire brew, a
 * treasure map of the first to fourth level of her facet, 2,000 to 2,200
 * gold, a magic weapon, or a piece of armour, a shield or a jewel, with two
 * properties of 20 to 30 per cent, and, for one who is drunk, her hangover
 * cure; and 250 points of Sacrifice. With no room for the bag, she waits.
 * The quest may be taken again five minutes after it is done; within them
 * she says she is in no mood for it.
 *
 * How it is done, and why:
 * - The quest asks its systems first what is fished, dug, cut, dipped and
 *   looked at (the engine's `gather`). A grave must be dug
 *   from within two paces, as any mining is, and the swamp dipped from
 *   within two, as a trough is filled.
 * - The client's "target by resource" macro (newer clients) is not offered
 *   by the server, so graves and mushrooms are had with the tool's cursor.
 * - Among the Hag's armour a hat is never chosen, since it would get no
 *   properties; the piece is armour, a shield or a jewel.
 * - The apprentice's corpse is gone seven minutes after it was found, as a
 *   corpse is; if the quest still wants it, another is found there.
 *
 * Offered as "quest-witch-apprentice": the corpse's and the flute's use.
 */

const KEY = "the witch's apprentice";
const FELUCCA = 0,
  TRAMMEL = 1;
type At = readonly [x: number, y: number, z: number];

/** Where the apprentice's corpse may lie (FindApprenticeObjective), and where Zeefzorpul may hide (WitchApprenticeQuest). */
const CORPSE_SPOTS: readonly At[] = [
  [778, 1158, 0],
  [698, 1443, 0],
  [785, 1548, 0],
  [734, 1504, 0],
  [819, 1266, 0],
];
const ZEEFZORPUL_SPOTS: readonly At[] = [
  [1226, 1573, 0],
  [1929, 1148, 0],
  [1366, 2723, 0],
  [1675, 2984, 0],
  [2177, 3367, 10],
  [1171, 3594, 0],
  [1010, 2667, 5],
  [1591, 2156, 5],
  [2592, 464, 60],
  [474, 1654, 0],
  [897, 2411, 0],
  [1471, 2505, 5],
  [1257, 872, 16],
  [2581, 1118, 0],
  [2513, 1102, 0],
  [1608, 3371, 0],
  [4687, 1179, 0],
  [3704, 2196, 20],
  [3346, 572, 0],
  [569, 1309, 0],
];

/** The recipe's ingredients, in order: what each is called, how many, and the creatures whose bodies give it. */
export const INGREDIENTS: readonly {
  name: number;
  quantity: number;
  creatures: readonly string[];
}[] = [
  { name: 1055020, quantity: 5, creatures: ['sheep'] }, // sheep liver
  { name: 1055021, quantity: 5, creatures: ['rabbit', 'jackrabbit'] }, // rabbit's foot
  { name: 1055022, quantity: 5, creatures: ['mongbat', 'greatermongbat'] }, // mongbat wing
  { name: 1055023, quantity: 5, creatures: ['chicken'] }, // chicken gizzard
  { name: 1055024, quantity: 5, creatures: ['rat', 'giantrat', 'sewerrat'] }, // rat tail
  { name: 1055025, quantity: 5, creatures: ['bullfrog'] }, // frog's leg
  { name: 1055026, quantity: 5, creatures: ['hind', 'greathart'] }, // deer heart
  { name: 1055027, quantity: 5, creatures: ['lavalizard', 'lizardman'] }, // lizard tongue
  { name: 1055028, quantity: 5, creatures: ['slime'] }, // slime ooze
  { name: 1055029, quantity: 5, creatures: ['ghoul', 'spectre', 'shade', 'wraith', 'bogle'] }, // spirit essence
  { name: 1055030, quantity: 1, creatures: [] }, // Swamp Water
  { name: 1055031, quantity: 1, creatures: [] }, // Freshly Cut Red Mushrooms
  { name: 1055032, quantity: 1, creatures: [] }, // Bones Buried In Hallowed Ground
  { name: 1055033, quantity: 1, creatures: [] }, // Star Chart
  { name: 1055034, quantity: 1, creatures: [] }, // Captain Blackheart's Whiskey
];
export const SWAMP_WATER = 10,
  RED_MUSHROOMS = 11,
  BONES = 12,
  STAR_CHART = 13,
  WHISKEY = 14;

/** Swamp ground, by its land tiles (BaseBeverage's m_SwampTiles); red mushrooms and graves, by the map's own fixtures. */
const SWAMP: readonly (readonly [number, number])[] = [
  [0x9c4, 0x9eb],
  [0x3d65, 0x3d65],
  [0x3dc0, 0x3dd9],
  [0x3ddb, 0x3ddc],
  [0x3dde, 0x3ef0],
  [0x3ff6, 0x3ff6],
  [0x3ffc, 0x3ffe],
];
const MUSHROOMS = [0x0d15, 0x0d16];
const GRAVES = [0x0ed3, 0x0edf, 0x0ee0, 0x0ee1, 0x0ee2, 0x0ee8];
const TRICORNE = 0x171b;
const HELM = 6;
const BAG = 0x0e76;
const REAGENTS = [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d];
const CAULDRON = 0x0974;
const CORPSE_MINUTES = 7;

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const bare = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const atOf = (value: unknown): At | undefined =>
  Array.isArray(value) && value.length === 3 ? (value as unknown as At) : undefined;
const onBritannia = (who: Being): boolean => who.map === FELUCCA || who.map === TRAMMEL;

/** Another ingredient, none of those already on the list (IngredientInfo.RandomIngredient). */
export function randomIngredient(old: readonly number[]): number {
  const left = INGREDIENTS.map((_, i) => i).filter((i) => !old.includes(i));
  return left[random(left.length)] ?? 0;
}

/** The way from one spot to another, 0 north and round by the east to 7. */
const directionTo = (from: { x: number; y: number }, to: { x: number; y: number }): number => {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  return [
    [7, 0, 1],
    [6, -1, 2],
    [5, 4, 3],
  ][dy + 1]![dx + 1]!;
};

export default system(
  'quest-witch-apprentice',
  ({ engine, shard, store, provide, use, after, every }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    const ours = (who: Being): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === KEY ? q : undefined;
    };

    /** The ingredients on an ingredient objective's list, the last the one wanted now; and whether Blackheart has been asked. */
    const listOf = (o: Pick<Objective, 'data'>): number[] =>
      Array.isArray(o.data['ingredients']) ? (o.data['ingredients'] as number[]) : [0];
    const wanted = (o: Pick<Objective, 'data'>): number => listOf(o).at(-1) ?? 0;
    const met = (o: Objective): boolean => o.data['met'] === true;

    /** FindIngredientObjective.NextStep: the next ingredient, or back to the Hag once three are had. */
    function nextStep(o: Objective): void {
      const q = o.quest;
      q.who.tellCliloc(1055046); // You have completed your current task on the Hag's Magic Brew Recipe list.
      const list = listOf(o);
      if (list.length < 3)
        q.addObjective('find ingredient', {
          ingredients: [...list, randomIngredient(list)],
          met: false,
        });
      else q.addObjective('return ingredients');
    }

    /** The imp, seen for three seconds and gone, with a puff of smoke at each end. */
    function showImp(map: number, at: At, facing: Being | undefined, then?: () => void): void {
      const spot = { map, x: at[0], y: at[1], z: at[2] };
      engine.sparkle(spot, 0x3728, 0x1fe);
      // Seen only a moment: not saved.
      const imp = engine.makeCreature('zeefzorpul', spot, 0, undefined, { passing: true });
      if (imp) {
        // Exactly there: making a creature may otherwise set it a step or two off.
        engine.teleport(imp, spot);
        // Seen for three seconds where he appears, he does not take a step in them.
        imp.setFrozen(true);
        imp.data['called'] = true;
        if (facing) imp.face(directionTo(imp, facing));
      }
      // Gone on the game's clock, that a reading of the scripts meanwhile does not leave him standing.
      engine.later(3, () => {
        if (imp && !imp.gone) {
          engine.sparkle({ map: imp.map, x: imp.x, y: imp.y, z: imp.z }, 0x3728, 0x1fe);
          imp.remove();
        }
      });
      if (then) after(3, then);
    }

    // ---- the apprentice's corpse ----

    const corpseOf = (o: Objective): Thing | undefined => {
      const serial = o.data['corpse'];
      const one = typeof serial === 'number' ? shard.thing(serial) : undefined;
      return one?.exists && one.kind === 'hag apprentice corpse' ? one : undefined;
    };
    /** Every apprentice's corpse lying about, by serial, with when it was found: each is gone seven minutes after. */
    const corpses = (): Record<string, number> =>
      store.get<Record<string, number>>('corpses') ?? {};
    every(30, () => {
      const lying = Object.entries(corpses());
      if (lying.length === 0) return;
      const now = Date.now();
      const left: Record<string, number> = {};
      for (const [serial, made] of lying) {
        const one = shard.thing(Number(serial));
        if (!one?.exists) continue;
        if (now - made >= CORPSE_MINUTES * 60_000) one.remove();
        else left[serial] = made;
      }
      store.set('corpses', left);
    });

    /** HagApprenticeCorpse.Open: the right corpse, examined from within two paces, is what was sought. */
    function examineCorpse(corpse: Thing, by: Being): void {
      const at = corpse.spot;
      if (!at || corpse.map !== by.map || by.distanceTo(at) > 2) return;
      const q = ours(by);
      const o = q?.find('find apprentice');
      if (o && !o.completed) {
        if (o.data['corpse'] !== corpse.serial) return by.tellCliloc(1055047, corpse); // You examine the corpse, but it doesnt fit the description of the particular apprentice the Hag tasked you with finding.
        o.complete();
        corpse.remove();
        return;
      }
      by.tellCliloc(1055048, corpse); // You examine the corpse, but find nothing of interest.
    }

    // ---- the flute ----

    /** MagicFlute.OnDoubleClick: near enough to where Zeefzorpul hides, he is drawn out. */
    function playFlute(flute: Thing, by: Being): void {
      const o = ours(by)?.find('find zeefzorpul');
      if (!o || o.completed) return;
      const at = atOf(o.data['imp']);
      if (!at) return;
      const spot = { x: at[0], y: at[1] };
      if (!onBritannia(by) || by.distanceTo(spot) > 8) return by.tellCliloc(1055053); // Nothing happens. Zeefzorpul must not be hiding in this area.
      if (by.distanceTo(spot) > 4) return by.tellCliloc(1055052); // The flute sparkles. Zeefzorpul must be in a good hiding place nearby.
      flute.remove();
      o.complete();
    }

    // ---- the reward ----

    /** What Grizelda gives for the ingredients, in a bag of a bright colour: false, and nothing given, if it will not go in their pack. */
    function reward(npc: Being, who: Being): boolean {
      const pack = who.pack;
      if (!pack || !pack.fits(BAG, 1)) return false;
      const bag = pack.add(BAG, 1);
      if (!bag) return false;
      bag.setHue(randomBrightHue());
      for (const reagent of REAGENTS) bag.add(reagent, 30);
      bag.add(CAULDRON, 1);
      bag.add('moonfire brew', 1);
      use<TreasureMaps>('treasure-maps')?.make(
        bag,
        between(1, 4),
        npc.map === FELUCCA ? FELUCCA : TRAMMEL,
      );
      bag.add(0x0eed, between(2000, 2200));
      // A weapon, or a piece of armour, a shield or a jewel, each with two properties of 20 to 30 per cent (BaseRunicTool.ApplyAttributesTo).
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
      if ((use<Beverages>('beverages')?.bacOf(who) ?? 0) > 0) bag.add('hangover cure', 1);
      who.refreshStatus();
      return true;
    }

    // ---- the quest ----

    quest({
      key: KEY,
      name: 1055042, // "The Witch's Apprentice"
      offer: 1055001, // <I>The ancient, wrinkled hag looks up from her vile-smelling cauldron...</I> Eh? Who is it? Who's there?  Come to trouble an old woman have you?...
      picture: 0x15d3,
      restartDelay: 5 * 60,
      since: 'aos',
      conversations: {
        'dont offer': { message: 1055000, logged: false }, // What's that?  Who's there?  What do you want with me?...
        accept: {
          message: 1055002,
          onRead: (q) =>
            void q.addObjective('find apprentice', {
              spot: CORPSE_SPOTS[random(CORPSE_SPOTS.length)],
            }),
        }, // <I>Somewhat out of character for the vile old witch, she actually seems delighted that you've accepted her offer.</I>...
        'during corpse search': { message: 1055003, logged: false }, // What're you doing back here?  I thought I told you to go find my lost Apprentice!...
        'apprentice corpse': {
          message: 1055004,
          onRead: (q) => void q.addObjective('find grizelda about murder'),
        }, // You inspect the charred and bloodied corpse, recognizing it from the Hag's description as the lost Apprentice...
        murder: {
          message: 1055005,
          onRead: (q) => void q.addObjective('kill imps', { max: between(1, 4) }),
        }, // <I>The wrinkled old Hag looks up from her cauldron of boiling innards.</I>  Bah!  Back already?...
        'during imp search': { message: 1055006, logged: false }, // Have you found that vile little Zeefzorpul yet?...
        'imp death': {
          message: 1055007,
          onRead: (q) => void q.addObjective('find zeefzorpul', { imp: q.data['imp'] }),
        }, // <I>The wretched imp cries out for mercy.</I>  Forgive me! You master!...
        zeefzorpul: { message: 1055008, onRead: (q) => void q.addObjective('return recipe') }, // <I>In a puff of smoke that smells of brimstone, the imp Zeefzorpul appears.</I>...
        recipe: {
          message: 1055009,
          onRead: (q) =>
            void q.addObjective('find ingredient', {
              ingredients: [randomIngredient([])],
              met: false,
            }),
        }, // <I>The wart-covered witch looks up from pouring fetid scraps of meat into her cauldron.</I>  You've dealt with that troublesome imp Zeefzorpul?...
        'during ingredients': { message: 1055012, logged: false }, // You've returned already have you?  And what of your task?...
        'blackheart first': {
          message: 1055010, // <I>The bawdy old pirate captain looks up from his bottle of Wild Harpy whiskey, as drunk as any man you've ever seen...</I>  Whut tha blazes...
          onRead(q) {
            const o = q.find('find ingredient');
            if (o) q.addObjective('find ingredient', { ingredients: listOf(o), met: true });
          },
        },
        'no pirate': { message: 1055058, logged: false }, // <I>Captain Blackheart looks up from his drink, almost tipping over his chair as he looks you up and down.</I>  You again?...
        'no pirate drunk': { message: 1055056, logged: false }, // <I>The inebriated pirate looks up at you with a wry grin.</I>  Well hello again, me little matey...
        'no pirate tricorne': { message: 1055057, logged: false }, // <I>Captain Blackheart looks up from polishing his cutlass, glaring at you with red-rimmed eyes.</I>...
        'no pirate tricorne drunk': { message: 1055059, logged: false }, // <I>The filthy Captain flashes a pleased grin at you as he looks you up and down.</I>  Well that's more like it...
        'blackheart pirate first': {
          message: 1055054,
          onRead: (q) => q.find('find ingredient') && nextStep(q.find('find ingredient')!),
        }, // <I>The bawdy old pirate captain looks up from his bottle of Wild Harpy whiskey...</I>  Avast ye, ye loveable pirate!...
        'blackheart pirate': {
          message: 1055011,
          onRead: (q) => q.find('find ingredient') && nextStep(q.find('find ingredient')!),
        }, // <I>The drunken pirate, Captain Blackheart, looks up from his bottle of whiskey with a pleased expression.</I>  Well looky here!...
        end: { message: 1055013, onRead: (q) => q.complete() }, // <I>The horrible wretch of a witch looks up from her vile experiments and focuses her one good eye on you.</I>...
        'recently finished': { message: 1055064, logged: false }, // You again? Listen, you little wretch, I'm in no mood for any of your nonsense...
      },
      objectives: {
        'find apprentice': {
          message: 1055014, // To the west of the Hag's house lies the road between Skara Brae and Yew...
          // FindApprenticeObjective.CheckProgress: near the spot, the corpse is found, and the imp seen taking the scrap of paper.
          check(o) {
            const who = o.quest.who;
            const at = atOf(o.data['spot']);
            if (
              !at ||
              corpseOf(o) ||
              !onBritannia(who) ||
              who.distanceTo({ x: at[0], y: at[1] }) > 8
            )
              return;
            const spot = { map: who.map, x: at[0], y: at[1], z: at[2] };
            const corpse = shard.create('hag apprentice corpse', spot);
            if (!corpse) return;
            // A man's body, of a skin of the usual colours: a corpse shows its body by its amount.
            corpse.setAmount(0x190);
            corpse.setHue(between(1002, 1058) | 0x8000);
            o.set('corpse', corpse.serial);
            store.set('corpses', { ...corpses(), [corpse.serial]: Date.now() });
            who.tellCliloc(1055049, corpse); // * You see a strange imp stealing a scrap of paper from the bloodied corpse *
            showImp(who.map, at, undefined);
          },
          onComplete: (o) => o.quest.addConversation('apprentice corpse'),
        },
        'find grizelda about murder': {
          message: 1055015, // Return to the Hag to tell her of the vile imp Zeefzorpul's role in the murder of her Apprentice...
          onComplete: (o) => o.quest.addConversation('murder'),
        },
        'kill imps': {
          message: 1055016, // Search the realm for any imps you can find, and slash, bash, mash, or fry them with magics...
          max: (o) => Number(o.data['max'] ?? 1),
          ignoresYoung: (o, creature) => !o.completed && bare(creature.kind) === 'imp',
          onKill(o, victim) {
            if (bare(victim.kind) === 'imp') o.setProgress(o.progress + 1);
          },
          // The last imp gives up a map of where Zeefzorpul hides, and the flute that calls him.
          onComplete(o) {
            const who = o.quest.who;
            const at = ZEEFZORPUL_SPOTS[random(ZEEFZORPUL_SPOTS.length)]!;
            const map = who.give('map item', 1) ?? who.drop('map item', 1);
            const maps = use<Maps>('maps');
            if (map && maps) {
              maps.show(
                map,
                who.map === FELUCCA ? FELUCCA : TRAMMEL,
                [at[0] - 200, at[1] - 200, at[0] + 200, at[1] + 200],
                200,
                200,
              );
              maps.pinWorld(map, at[0], at[1]);
            }
            if (!who.give('magic flute', 1)) who.drop('magic flute', 1);
            who.tellCliloc(1055061); // You have received a map and a magic flute.
            o.quest.set('imp', at);
            o.quest.addConversation('imp death');
          },
        },
        'find zeefzorpul': {
          message: 1055017, // Find the location shown in the map that the imp gave you...
          // Zeefzorpul, drawn out, hands over the recipe, and is gone.
          onComplete(o) {
            const q = o.quest;
            const at = atOf(o.data['imp']);
            if (!at) return;
            showImp(q.who.map, at, q.who, () => {
              if (!q.current || q.conversations.some((one) => one.key === 'zeefzorpul')) return;
              q.who.tellCliloc(1055062); // You have received the Magic Brew Recipe.
              q.addConversation('zeefzorpul');
            });
          },
        },
        'return recipe': {
          message: 1055018, // Return to the old Hag and tell her you have recovered her Magic Brew Recipe...
          onComplete: (o) => o.quest.addConversation('recipe'),
        },
        'find ingredient': {
          message: (o) =>
            met(o)
              ? 1055055
              : listOf(o).length === 1
                ? 1055019
                : listOf(o).length === 2
                  ? 1055044
                  : 1055045, // still after Blackheart's whiskey / The first / second / final ingredient is :
          max: (o) => INGREDIENTS[wanted(o)]?.quantity ?? 1,
          renderProgress(o) {
            if (o.completed) return undefined;
            const info = INGREDIENTS[wanted(o)]!;
            return questCount({ heading: info.name, count: o.progress, of: info.quantity });
          },
          ignoresYoung: (o, creature) =>
            !o.completed && (INGREDIENTS[wanted(o)]?.creatures ?? []).includes(bare(creature.kind)),
          onKill(o, victim) {
            const info = INGREDIENTS[wanted(o)];
            if (!info?.creatures.includes(bare(victim.kind))) return;
            o.quest.who.tellCliloc(1055043, undefined, { args: `#${info.name}` }); // You gather a ~1_INGREDIENT_NAME~ from the corpse.
            o.setProgress(o.progress + 1);
          },
          // The whiskey is Blackheart's to hand over; anything else, and on to the next.
          onComplete(o) {
            if (wanted(o) !== WHISKEY) nextStep(o);
          },
        },
        'return ingredients': {
          message: 1055050, // You have gathered all the ingredients listed in the Hag's Magic Brew Recipe...
          onComplete: (o) => o.quest.addConversation('end'),
        },
      },
      onAccept: (q) => q.addConversation('accept'),
      onGather(q, gathering: Gathering): boolean {
        const o = q.find('find ingredient');
        if (!o || o.completed) return false;
        const who = q.who;
        const ingredient = wanted(o);
        const { what, at } = gathering;
        const ground = what === 'stars' ? undefined : engine.groundAt(at);
        if (what === 'fill' && ingredient === SWAMP_WATER) {
          if (
            !ground ||
            who.distanceTo(at) > 2 ||
            !SWAMP.some(([low, high]) => ground.land >= low && ground.land <= high)
          )
            return false;
          gathering.tool?.remove();
          who.tellCliloc(1055035); // You dip the container into the disgusting swamp water, collecting enough for the Hag's vile stew.
          o.complete();
          return true;
        }
        if (what === 'cut' && ingredient === RED_MUSHROOMS) {
          if (!ground?.fixtures.some((id) => MUSHROOMS.includes(id))) return false;
          who.tellCliloc(1055036); // You slice a red cap mushroom from its stem.
          o.complete();
          return true;
        }
        if (what === 'dig' && ingredient === BONES) {
          if (!ground?.fixtures.some((id) => GRAVES.includes(id))) return false;
          who.tellCliloc(1055037); // You finish your grim work, finding some of the specific bones listed in the Hag's recipe.
          o.complete();
          return true;
        }
        if (what === 'stars' && ingredient === STAR_CHART) {
          const { hours } = gameTime(who.map, who.x);
          if (hours >= 5 && hours <= 17) {
            who.tellCliloc(1055039); // You gaze up into the sky, but it is not dark enough to see any stars.
            return true;
          }
          who.tellCliloc(1055040); // You gaze up into the glittering night sky.  With great care, you compose a chart of the most prominent star patterns.
          o.complete();
          return true;
        }
        return false;
      },
    });

    // ---- the Hag (Grizelda.OnTalk) ----

    function grizeldaTalks(npc: Being, who: Being): void {
      const engineOf = quests();
      if (!engineOf) return;
      npc.face(directionTo(npc, who));
      const q = ours(who);
      if (!q) {
        if (engineOf.of(who)) return engineOf.showConversation(who, KEY, 'dont offer');
        const can = engineOf.canOffer(who, KEY);
        if (can.ok) {
          npc.sound(0x20);
          npc.sound(0x206);
          engineOf.offer(who, KEY);
        } else if (can.restarting) {
          npc.sound(0x259);
          npc.sound(0x206);
          engineOf.showConversation(who, KEY, 'recently finished');
        }
        return;
      }
      const grumbles = (conversation: string): void => {
        npc.sound(0x259);
        npc.sound(0x206);
        q.addConversation(conversation);
      };
      if (q.inProgress('find apprentice')) return grumbles('during corpse search');
      const murder = q.find('find grizelda about murder');
      if (murder && !murder.completed) {
        npc.sound(0x420);
        npc.sound(0x20);
        return murder.complete();
      }
      if (q.inProgress('kill imps') || q.inProgress('find zeefzorpul'))
        return grumbles('during imp search');
      // Zeefzorpul drawn out, but his handing over of the recipe never seen (the three seconds he stands were cut short): it is told now.
      if (
        q.find('find zeefzorpul')?.completed &&
        !q.find('return recipe') &&
        !q.conversations.some((one) => one.key === 'zeefzorpul')
      ) {
        who.tellCliloc(1055062); // You have received the Magic Brew Recipe.
        return q.addConversation('zeefzorpul');
      }
      const recipe = q.find('return recipe');
      if (recipe && !recipe.completed) {
        npc.sound(0x258);
        npc.sound(0x41b);
        return recipe.complete();
      }
      if (q.inProgress('find ingredient')) return grumbles('during ingredients');
      const back = q.find('return ingredients');
      if (!back || back.completed) return;
      if (!reward(npc, who)) return who.tellCliloc(1046260); // You need to clear some space in your inventory to continue with the quest...
      use<Virtues>('virtues')?.award(who, 'sacrifice', 250, [1054160, 1054160]); // You have gained in sacrifice.
      npc.sound(0x253);
      npc.sound(0x20);
      back.complete();
    }

    // ---- Captain Blackheart (Blackheart.OnTalk) ----

    function blackheartTalks(npc: Being, who: Being): void {
      npc.face(directionTo(npc, who));
      npc.animate(33, 20);
      const q = ours(who);
      const o = q?.find('find ingredient');
      if (q && o && !o.completed && wanted(o) === WHISKEY) {
        npc.sound(Math.random() < 0.5 ? 0x42e : 0x43f);
        const hat = who.worn().find((one) => one.layer === HELM)?.thing;
        const tricorne = hat?.graphic === TRICORNE;
        const bac = use<Beverages>('beverages')?.bacOf(who) ?? 0;
        if (tricorne && bac >= 20) {
          const before = met(o);
          o.complete();
          q.addConversation(before ? 'blackheart pirate' : 'blackheart pirate first');
        } else if (!met(o)) {
          o.complete();
          q.addConversation('blackheart first');
        } else {
          q.addConversation(
            tricorne
              ? bac > 0
                ? 'no pirate tricorne drunk'
                : 'no pirate tricorne'
              : bac > 0
                ? 'no pirate drunk'
                : 'no pirate',
          );
        }
        return;
      }
      npc.sound(0x42c);
      who.tellCliloc(1055041, npc); // The drunken pirate shakes his fist at you and goes back to drinking.
    }

    after(0, () => {
      quests()?.quester('grizelda', { talk: grizeldaTalks });
      quests()?.quester('blackheart', { talk: blackheartTalks });
      // Zeefzorpul talks to nobody (CanTalkTo: false).
      quests()?.quester('zeefzorpul', {
        talkNumber: 0,
        canTalk: () => false,
        talk: () => undefined,
      });
    });

    provide('quest-witch-apprentice', { examineCorpse, playFlute });
  },
  {
    about:
      "The Witch's Apprentice: Grizelda the Hag's lost apprentice, the imp Zeefzorpul, and her Magic Brew's ingredients.",
    since: 'aos',
  },
);
