import {
  item,
  system,
  type Being,
  type Creature,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import type { Gathering } from '../../crafting/gathering.ts';
import { DYES } from './_data.ts';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Beverages } from '../../items/beverages.ts';
import {
  confirm,
  confirmSheet,
  previews,
  windowKind,
  type ConfirmOptions,
} from '../../_ui/index.ts';

/**
 * What Time of Legends' bulk orders give that is a thing of its own (Publish
 * 95, 17 November 2016, and Publish 96's additions), and what two of its
 * recipe scrolls teach (index.ts and _data.ts have the lists):
 *
 * - **A reward title deed** (1155604) of each trade's titles, the title in
 *   its tooltip: used from the pack, the title is its user's (1155605),
 *   chosen from their titles; one they have already is refused (1073626).
 * - **The rock hammer** (1124598), a smith's and a tinker's reward: a mining
 *   tool of 500 uses that finds granite, for one who has learnt to mine
 *   stone and is set to, one time in two rather than three in twenty
 *   (game/crafting/gathering.ts).
 * - **A specially lined keg for powder of fortification** (1157221), a
 *   tinker's: powder dropped on it fills it, to 250 uses; used from the pack,
 *   it puts a use in the powder there (or a new powder of one use), its
 *   fullness in its tooltip.
 * - **The automaton actuator** (1156997) and **the blackrock moonstone**
 *   (1156993), a tinker's: what the Kotl automaton head, the black rod and
 *   Dr. Spector's lenses are made of. **The blackrock automaton head**
 *   (1157022, "Rebuilt Blackrock Automaton Head"), a tinker's best reward:
 *   blessed; used by a grandmaster tinker (1157006 otherwise), in three
 *   seconds (1157007 while it is) it becomes a blackrock automaton, a pet of
 *   four hands bonded to them, where they have the hands for it.
 * - **The master chef's apron** (1157228), a cook's: a full apron of an
 *   exceptional bonus to Cooking of 10 to 30 (1072395), while worn.
 * - **The special natural dyes** (1112137: "Wind Azul natural dye" and the
 *   rest), an alchemist's, a cook's and (for spellbooks only, 1157205) a
 *   scribe's: five uses, each colouring a thing in the pack that a natural
 *   dye would (game/crafting/staining.ts), or a spellbook.
 * - **The plum tree** (1157312), a cook's: an add-on of a house
 *   (game/housing/addons.ts). Picked within two paces it gives a plum (501016), one to
 *   four on it, growing again half an hour after the last (501017, 501015).
 *   A plum (1157208) is eaten as fruit is.
 * - **The fermentation barrel** (1124526), a cook's: one kind of fruit
 *   (grapes, apples, peaches, pears or plums), twenty to eighty, and yeast,
 *   dropped in (1157243, 1157246, 1157256, 1157244, 1157245); "Begin
 *   Fermentation" (1157231, asked 1157240) and a day later it is done:
 *   opened, it is a good batch by its opener's Cooking and Alchemy against
 *   the yeast's bacterial resistance, a bottle of wine for every four fruit,
 *   each poured into the pack (named for its fruit, its vintage and its
 *   distiller), or spoiled (1157258). "Empty Barrel" (1157232, asked 1157235)
 *   starts it again; "Rename Vintage" (1157233) names the wine, fifteen
 *   letters at most, before it ferments (1157238).
 * - **Yeast** (1150453), of a bacterial resistance of one to five (1150455,
 *   "--" to "++"): from High Seas on orcs' bodies (half of them; every orc
 *   brute's), for the distillers of that era, and the fermentation barrel.
 * - **The Kotl black rod** (1156990), of recipe 170: a quarter staff, an
 *   artifact of Mage Weapon -0, Spell Channeling, Faster Casting 2, Lower
 *   Mana Cost 5 and Lower Reagent Cost 10, lasting 255. **Dr. Spector's
 *   lenses** (1156991), of recipe 457: glasses, an artifact of Intelligence
 *   Bonus 8, Mana Regeneration 4, Spell Damage Increase 12, Lower Mana Cost 8
 *   and Lower Reagent Cost 10, resisting 5, 10, 14, 20 and 20, lasting 255.
 * - **The gingerbread cookie** (1031233), of recipe 599: blessed, it begs
 *   not to be eaten six times in seven (1077396 to 1077409), and is eaten the
 *   seventh.
 *
 * The Kotl automaton head of recipe 458, the gargoyles' Kotl black rod of
 * recipe 170 (1156994) and a fallen automaton's broken head and its repair
 * are game/features/kotl-city/automatons.ts's and game/crafting/crafting.ts's; the blackrock automaton breaks
 * and is mended as a Kotl automaton does. Left out, for want of what it
 * belongs to: the holiday sweets' toothache, which no other sweet here gives.
 *
 * Offered as "bulk-order-rewards".
 */

const TOL = 'tol' as const;
const DAY_MS = 86_400_000;
const random = (n: number): number => Math.floor(Math.random() * n);

/** The fruits a barrel ferments: each kind, the look of its fruit, and its words (1157249 onward). */
const FRUITS: readonly { name: string; kinds: readonly string[]; graphics: readonly number[] }[] = [
  { name: 'grape', kinds: ['bunch of grapes', 'grapes'], graphics: [0x09d1, 0x0d1a] },
  { name: 'apple', kinds: ['apple'], graphics: [0x09d0] },
  { name: 'peach', kinds: ['peach'], graphics: [0x09d2] },
  { name: 'pear', kinds: ['pear'], graphics: [0x0994] },
  { name: 'plum', kinds: ['plum'], graphics: [0x9e86] },
];
const fruitCliloc = (fruit: number): number => 1157249 + fruit;
const FRUIT_LEAST = 20;

/** The fermentation barrel's two questions: beginning its fermentation, and emptying it. OKAY does it. */
const BEGIN_FERMENTING: ConfirmOptions = {
  title: { cliloc: 1157234 }, // Fermentation Barrel
  text: { cliloc: 1157240 }, // Are you sure you wish to start the fermentation process?
  kind: windowKind(0x7fd2, import.meta.url, "a barrel's fermentation begun"),
};
const EMPTY_BARREL: ConfirmOptions = {
  title: { cliloc: 1157234 }, // Fermentation Barrel
  text: 'Are you sure you wish to end the fermentation process? All progress and materials will be lost!',
  kind: windowKind(0x7fd3, import.meta.url, 'a fermentation barrel emptied'),
};
previews(
  'fermentation barrel',
  {
    'fermentation begun?': () => confirmSheet(BEGIN_FERMENTING),
    'emptied?': () => confirmSheet(EMPTY_BARREL),
  },
  {
    description:
      'The fermentation barrel, a bulk order reward: beginning its fermentation, and emptying it, are asked first.',
    file: import.meta.url,
  },
);
const FRUIT_MOST = 80;
const FERMENTING_MS = DAY_MS;

const KEG_MOST = 250;
const ROCK_HAMMER_USES = 500;
const PLUM_TREE_REGROW_S = 30 * 60;

const CORPSE = 0x2006;
const SPELLBOOKS = new Set([0x0efa, 0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50, 0x2d9d, 0x225a]);
const COOKIE_PLEAS = [0, 1077396, 1077397, 1077405, 1077406, 1077407, 1077408, 1077409];

interface Pets {
  adopt(pet: Creature, master: Being): void;
  bond(pet: Being): boolean;
  handsFull(master: Being): number;
  readonly hands: number;
}

const rewards = (thing: { engine: Thing['engine'] }): BulkOrderRewards | undefined =>
  thing.engine.service<BulkOrderRewards>('bulk-order-rewards');

export interface BulkOrderRewards {
  useTitleDeed(deed: Thing, by: Being): void;
  useKeg(keg: Thing, by: Being): void;
  fillKeg(keg: Thing, given: Thing, by: Being): boolean;
  activateHead(head: Thing, by: Being): void;
  useDye(dye: Thing, by: Being): void;
  pickPlum(piece: Thing, by: Being): void;
  fillBarrel(barrel: Thing, given: Thing, by: Being): boolean;
  useBarrel(barrel: Thing, by: Being): void;
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
}

const rewardsSystem = system(
  'bulk-order-rewards',
  ({ engine, shard, provide, use, onDeath }) => {
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);

    // ---- the reward title deed ------------------------------------------------------------

    function useTitleDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const title = Number(deed.data['title'] ?? 0);
      if (!title) return;
      const titles = use<{ grantTitle(who: Being, title: number): boolean }>('collections');
      const held = (by.saved['rewardTitles'] as number[] | undefined) ?? [];
      const granted = titles
        ? titles.grantTitle(by, title)
        : !held.includes(title) && (by.save('rewardTitles', [...held, title]), true);
      if (!granted) return by.tellCliloc(1073626); // You already have that title!
      by.tellCliloc(1155605, undefined, { args: `#${title}` }); // Thou hath been bestowed the title ~1_TITLE~!
      deed.remove();
    }

    // ---- the powder of fortification keg --------------------------------------------------

    const chargesOf = (keg: Thing): number => Math.max(0, Number(keg.data['charges'] ?? 0));
    function fillKeg(keg: Thing, given: Thing, by: Being): boolean {
      if (given.kind !== 'powder of fortifying') return false;
      const now = chargesOf(keg);
      if (now >= KEG_MOST) return false;
      const uses = Math.max(0, Number(given.data['uses'] ?? 0));
      const add = Math.min(uses, KEG_MOST - now);
      keg.set('charges', now + add);
      by.sound(0x247);
      if (add >= uses) given.remove();
      else given.set('uses', uses - add);
      return false;
    }
    function useKeg(keg: Thing, by: Being): void {
      if (!inPack(keg, by) || chargesOf(keg) <= 0 || !by.pack) return;
      const powder = by.pack.contents().find((one) => one.kind === 'powder of fortifying');
      if (powder) powder.set('uses', Number(powder.data['uses'] ?? 0) + 1);
      else {
        if (!by.pack.fits(4102, 1)) return by.tellCliloc(1080016); // That container cannot hold more weight.
        const made = by.pack.add('powder of fortifying', 1, { apart: true });
        if (!made) return by.tellCliloc(1080016);
        made.set('uses', 1);
      }
      keg.set('charges', chargesOf(keg) - 1);
      by.sound(0x247);
    }

    // ---- the blackrock automaton head -----------------------------------------------------

    const activating = new Set<number>();
    function activateHead(head: Thing, by: Being): void {
      if (!by.isPlayer) return;
      if (by.baseSkill('Tinkering') < 100) return by.tellCliloc(1157006); // You must be a Grandmaster Tinker to activate an Automaton.
      if (activating.has(head.serial)) return by.tellCliloc(1157007); // The Automaton is already being activated.
      activating.add(head.serial);
      engine.later(3, () => {
        activating.delete(head.serial);
        if (!head.exists || by.gone) return;
        const pets = use<Pets>('pets');
        const automaton = shard.spawn('blackrock automaton', {
          map: by.map,
          x: by.x,
          y: by.y,
          z: by.z,
        });
        if (!automaton) return;
        if (!pets || pets.handsFull(by) + (automaton.natural?.petSlots ?? 1) > pets.hands) {
          by.tellCliloc(1049607); // You have too many followers to control that creature.
          return void engine.remove(automaton);
        }
        pets.adopt(automaton, by);
        pets.bond(automaton);
        head.remove();
        by.sound(0x23b);
        engine.announce('bulk-orders.automaton', {
          ...engine.describe(by),
          automaton: automaton.serial,
        });
      });
    }

    // ---- the special natural dyes ---------------------------------------------------------

    function useDye(dye: Thing, by: Being): void {
      by.tellCliloc(1112139); // Select the item you wish to dye.
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!dye.exists || !thing) return;
          if (!inPack(thing, by)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
          const booksOnly = dye.data['booksOnly'] === true;
          const takes = booksOnly
            ? SPELLBOOKS.has(thing.graphic)
            : SPELLBOOKS.has(thing.graphic) ||
              use<{ dyeable(thing: Thing): boolean }>('staining')?.dyeable(thing) === true;
          if (!takes) return by.tellCliloc(1042083); // You cannot dye that.
          thing.setHue(dye.hue);
          by.sound(0x23e);
          const left = Number(dye.data['uses'] ?? 1) - 1;
          if (left > 0) dye.set('uses', left);
          else dye.remove();
        },
        undefined,
        { ground: false },
      );
    }

    // ---- the plum tree ---------------------------------------------------------------------

    /** The tree's trunk, which keeps how many plums hang on it, of either of its pieces. */
    const trunkOf = (piece: Thing): Thing | undefined =>
      piece.kind === 'plum tree'
        ? piece
        : piece.spot && piece.map !== undefined
          ? shard
              .thingsAt({ map: piece.map, x: piece.spot.x, y: piece.spot.y, z: piece.spot.z })
              .find((one) => one.kind === 'plum tree')
          : undefined;
    function plumsOn(trunk: Thing): number {
      const regrows = Number(trunk.data['regrowsAt'] ?? 0);
      if (trunk.data['plums'] === undefined || (regrows > 0 && engine.wallClock() >= regrows)) {
        trunk.set('plums', 1 + random(4));
        trunk.set('regrowsAt', undefined);
      }
      return Number(trunk.data['plums'] ?? 0);
    }
    function pickPlum(piece: Thing, by: Being): void {
      const trunk = trunkOf(piece);
      if (!trunk?.spot) return;
      if (by.map !== trunk.map || by.distanceTo(trunk.spot) > 2) return by.tellCliloc(1019045, by); // I can't reach that.
      const plums = plumsOn(trunk);
      if (plums <= 0) return by.tellCliloc(501017); // There is no more fruit on this tree
      if (!by.pack?.fits(0x9e86, 1)) return by.tellCliloc(501015); // There is no room in your backpack for the fruit.
      by.give('plum', 1);
      trunk.set('plums', plums - 1);
      if (plums - 1 <= 0) trunk.set('regrowsAt', engine.wallClock() + PLUM_TREE_REGROW_S);
      by.tellCliloc(501016); // You pick some fruit and put it in your backpack.
    }

    // ---- the fermentation barrel ----------------------------------------------------------

    interface Barrel {
      fruit?: number;
      count?: number;
      resistance?: number;
      endsAt?: number;
      fermented?: boolean;
      bad?: boolean;
      bottles?: number;
      vintage?: string;
      maker?: string;
    }
    const barrelOf = (barrel: Thing): Barrel => (barrel.data['barrel'] as Barrel | undefined) ?? {};
    const keepBarrel = (barrel: Thing, state: Barrel): void =>
      barrel.set('barrel', Object.keys(state).length > 0 ? { ...state } : undefined);
    const fruitOf = (thing: Thing): number =>
      FRUITS.findIndex(
        (one) =>
          (thing.kind !== undefined && one.kinds.includes(thing.kind)) ||
          one.graphics.includes(thing.graphic),
      );
    const fermenting = (state: Barrel): boolean => state.endsAt !== undefined && !state.fermented;

    function fillBarrel(barrel: Thing, given: Thing, by: Being): boolean {
      const state = barrelOf(barrel);
      if (state.fermented) {
        by.tellCliloc(1157245); // The fermentation barrel is not empty. Empty it first to add fruit and yeast.
        return false;
      }
      if (fermenting(state)) {
        by.tellCliloc(1157244); // You may not add anything to the fermentation barrel after fermentation has begun.
        return false;
      }
      if (given.kind === 'yeast') {
        if ((state.resistance ?? 0) > 0) {
          by.tellCliloc(1157256); // You have already added yeast to the barrel.
          return false;
        }
        state.resistance = Math.max(1, Math.min(5, Number(given.data['resistance'] ?? 1)));
        keepBarrel(barrel, state);
        given.consume(1);
        return false;
      }
      const fruit = fruitOf(given);
      if (fruit < 0) {
        by.tellCliloc(1157246); // You may only put fruit and yeast in the fermentation barrel.
        return false;
      }
      if (state.fruit !== undefined && state.fruit !== fruit) {
        by.tellCliloc(1157243); // You may only put one type of fruit in the fermentation barrel at one time. Empty the barrel first.
        return false;
      }
      const count = state.count ?? 0;
      const add = Math.min(given.amount, FRUIT_MOST - count);
      if (add <= 0) return false;
      state.fruit = fruit;
      state.count = count + add;
      keepBarrel(barrel, state);
      given.consume(add);
      return false;
    }

    function useBarrel(barrel: Thing, by: Being): void {
      if (!barrel.spot && !inPack(barrel, by)) return;
      if (barrel.spot && (by.map !== barrel.map || by.distanceTo(barrel.spot) > 2)) return;
      const state = barrelOf(barrel);
      // A day on, opened: a good batch by its opener's Cooking and Alchemy, against the yeast's resistance.
      if (fermenting(state) && Date.now() >= Number(state.endsAt)) {
        state.fermented = true;
        const skill =
          ((by.skill('Cooking') + by.skill('Alchemy')) / 2) * ((state.resistance ?? 1) / 4);
        state.bad = skill < random(225);
        state.bottles = state.bad ? 0 : Math.floor((state.count ?? 0) / 4);
        keepBarrel(barrel, state);
      }
      if (!state.fermented) return;
      if (state.bad) return by.tellCliloc(1157258); // *You gently taste the fermentation...it's spoiled! You should probably empty the barrel*
      if ((state.bottles ?? 0) <= 0) return;
      if (!by.pack?.fits(0x09c7, 1)) return by.tellCliloc(500720); // You don't have enough room in your backpack!
      const bottle = by.pack.add('bottle of fermented wine', 1, { apart: true });
      if (!bottle) return by.tellCliloc(500720);
      bottle.set('fruit', state.fruit ?? 0);
      if (state.vintage) bottle.set('vintage', state.vintage);
      if (state.maker) bottle.set('distiller', state.maker);
      by.sound(0x240);
      by.tell('You pour the wine into a bottle and place it in your backpack.');
      state.bottles = (state.bottles ?? 0) - 1;
      keepBarrel(barrel, state);
    }

    async function beginFermentation(barrel: Thing, by: Being): Promise<void> {
      const state = barrelOf(barrel);
      if (fermenting(state)) return by.tellCliloc(1157237); // The fermentation process has already begun.
      if ((state.resistance ?? 0) <= 0 || (state.count ?? 0) < FRUIT_LEAST)
        return by.tellCliloc(1157255); // You do not have enough fruit or yeast to begin fermentation.
      const yes = await confirm(by, BEGIN_FERMENTING);
      const now = barrelOf(barrel);
      if (!yes || !barrel.exists) return by.tellCliloc(1157241); // The fermentation process has not been started.
      if (fermenting(now) || now.fermented) return;
      now.endsAt = Date.now() + FERMENTING_MS;
      now.maker = by.name;
      keepBarrel(barrel, now);
      by.tellCliloc(1157239); // The fermentation process has begun.
    }
    async function emptyBarrel(barrel: Thing, by: Being): Promise<void> {
      if (!(await confirm(by, EMPTY_BARREL)) || !barrel.exists) return;
      keepBarrel(barrel, {});
      by.tellCliloc(1157236); // You empty the contents of the barrel.
    }
    function renameVintage(barrel: Thing, by: Being): void {
      if (fermenting(barrelOf(barrel))) return by.tellCliloc(1157238); // You may not rename the vintage once the fermentation process has begun.
      by.tellCliloc(1157242); // What do you wish to call this vintage?
      by.promptThen((text) => {
        const name = text?.trim().replaceAll('<', '(').replaceAll('>', ')');
        if (!name || !barrel.exists) return;
        if (name.length > 15) return by.tell('That label is unacceptable. Please try again.');
        const state = barrelOf(barrel);
        if (fermenting(state) || state.fermented) return by.tellCliloc(1157238);
        keepBarrel(barrel, { ...state, vintage: name });
      });
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (thing.kind !== 'fermentation barrel' || viewer.dead) return [];
      const state = barrelOf(thing);
      const filled = (state.resistance ?? 0) > 0 || (state.count ?? 0) > 0;
      return [
        {
          cliloc: 1157231, // Begin Fermentation
          range: 3,
          enabled: !state.fermented && filled,
          run: () => void beginFermentation(thing, viewer),
        },
        {
          cliloc: 1157232, // Empty Barrel
          range: 3,
          enabled: filled,
          run: () => void emptyBarrel(thing, viewer),
        },
        {
          cliloc: 1157233, // Rename Vintage
          range: 3,
          enabled: !state.fermented,
          run: () => renameVintage(thing, viewer),
        },
      ];
    }

    // ---- yeast on orcs' bodies, from High Seas --------------------------------------------

    const YEASTY: Readonly<Record<string, number>> = {
      orc: 0.5,
      orcbrute: 1,
      orcbomber: 0.5,
      orccaptain: 0.5,
      orcchopper: 0.5,
      orcishlord: 0.5,
      orcishmage: 0.5,
      orcscout: 0.5,
    };
    // What it carried is found on its body.
    onDeath((victim) => {
      if (!engine.era.atLeast('hs') || victim.isPlayer || victim.master !== undefined) return;
      if (victim.summoned) return;
      const chance = YEASTY[(victim.kind ?? '').replace(/[^a-z]/g, '')];
      if (chance === undefined || Math.random() >= chance) return;
      shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === CORPSE)
        .at(-1)
        ?.add('yeast', 1);
    });

    provide('bulk-order-rewards', {
      useTitleDeed,
      useKeg,
      fillKeg,
      activateHead,
      useDye,
      pickPlum,
      fillBarrel,
      useBarrel,
      thingMenu,
    } satisfies BulkOrderRewards);
  },
  {
    about:
      "Time of Legends' bulk order rewards: title deeds, the rock hammer, the powder keg, the blackrock automaton head, the master chef's apron, the special natural dyes, the plum tree and the fermentation barrel; and yeast on orcs' bodies from High Seas.",
    since: 'hs',
  },
);

/** A Thing's name as the client's words: set once as it is made. */
const named = (cliloc: number) => (thing: Thing) => thing.set('cliloc', cliloc);

const KEG_FULLNESS: readonly [below: number, cliloc: number][] = [
  [0, 502246], // The keg is empty.
  [5, 502248],
  [20, 502249],
  [30, 502250],
  [40, 502251],
  [47, 502252],
  [54, 502254],
  [70, 502253],
  [80, 502255],
  [90, 502256],
  [100, 502257],
];

const beverages = (thing: Thing): Beverages | undefined =>
  thing.engine.service<Beverages>('beverages');
const YEAST_LABELS = ['--', '-', '+-', '+', '++'];

export default [
  rewardsSystem,
  item('bulk order title deed', {
    graphic: 0x14f0,
    since: TOL,
    onCreate: named(1155604), // A Deed for a Reward Title
    onUse: (deed, by) => rewards(deed)?.useTitleDeed(deed, by),
    tooltip: (deed): TooltipLine[] =>
      deed.data['title'] ? [{ cliloc: 1114057, args: `#${Number(deed.data['title'])}` }] : [], // ~1_NOTHING~
  }),
  item('rock hammer', {
    graphic: 0x9e7e,
    since: TOL,
    onCreate(hammer) {
      hammer.set('cliloc', 1124598); // rock hammer
      hammer.set('weight', 5);
      hammer.set('uses', ROCK_HAMMER_USES);
    },
    // It digs as a pickaxe does (game/crafting/gathering.ts).
    onUse: (hammer, by) => by.engine.service<Gathering>('gathering')?.begin(by, hammer),
    tooltip: (hammer) => [{ cliloc: 1060584, args: String(Number(hammer.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
  }),
  item('powder of fortifying keg', {
    graphic: 0x1940,
    hue: 2419,
    since: TOL,
    onCreate(keg) {
      keg.set('cliloc', 1157221); // A specially lined keg for powder of fortification.
      keg.set('weight', 15);
    },
    onUse: (keg, by) => rewards(keg)?.useKeg(keg, by),
    onReceive: (keg, given, by) => rewards(keg)?.fillKeg(keg, given, by) ?? false,
    tooltip(keg) {
      const charges = Math.max(0, Number(keg.data['charges'] ?? 0));
      const share = Math.trunc((charges / KEG_MOST) * 100);
      const words =
        share <= 0 ? 502246 : (KEG_FULLNESS.find(([below]) => share < below)?.[1] ?? 502258); // ... The keg is completely full.
      return [{ cliloc: 1060584, args: String(charges) }, { cliloc: words }];
    },
  }),
  item('automaton actuator', { graphic: 0x9ce9, since: TOL, onCreate: named(1156997) }),
  item('blackrock moonstone', {
    graphic: 0x9caa,
    hue: 1175,
    since: TOL,
    onCreate: named(1156993), // Black Moonstone
  }),
  item('blackrock automaton head', {
    graphic: 0x9db1,
    alsoGraphics: [0x9db2],
    hue: 1175,
    since: TOL,
    onCreate(head) {
      head.set('blessed', true);
      head.set('nameLine', { cliloc: 1157022, args: '#1157178' }); // Rebuilt ~1_MATTYPE~ Automaton Head
    },
    onUse: (head, by) => rewards(head)?.activateHead(head, by),
  }),
  item("master chef's apron", {
    graphic: 0x153d,
    hue: 1990,
    since: TOL,
    onCreate(apron) {
      apron.set('cliloc', 1157228); // Master Chef's Apron
      const bonus = Math.round(40 - Math.log(7 + random(397)) * 5);
      apron.set('exceptionalBonus', { trade: 'Cooking', bonus });
    },
    tooltip(apron) {
      const kept = apron.data['exceptionalBonus'] as { bonus?: number } | undefined;
      return [{ cliloc: 1072395, args: `#1044073\t${Number(kept?.bonus ?? 0)}` }]; // ~1_NAME~ Exceptional Bonus: ~2_val~%
    },
  }),
  item('special natural dye', {
    graphic: 0x182b,
    since: TOL,
    onCreate(dye) {
      dye.set('cliloc', 1112136); // natural dye
      dye.set('weight', 1);
      if (dye.data['uses'] === undefined) dye.set('uses', 5);
    },
    onLook(dye) {
      const colour = DYES[String(dye.data['dye'] ?? '')];
      return colour ? { cliloc: 1112137, args: `#${colour.cliloc}` } : undefined; // ~1_COLOR~ natural dye
    },
    onUse: (dye, by) => rewards(dye)?.useDye(dye, by),
    tooltip: (dye) => [
      { cliloc: 1060584, args: String(Number(dye.data['uses'] ?? 0)) }, // uses remaining: ~1_val~
      ...(dye.data['booksOnly'] === true ? [{ cliloc: 1157205 }] : []), // Spellbook Only Dye
    ],
  }),
  item('plum tree', {
    graphic: 0x9e38,
    since: TOL,
    onCreate: named(1029965), // plum tree
    onUse: (piece, by) => rewards(piece)?.pickPlum(piece, by),
  }),
  item('plum tree canopy', {
    graphic: 0x9e39,
    since: TOL,
    onCreate: named(1029965),
    onUse: (piece, by) => rewards(piece)?.pickPlum(piece, by),
  }),
  item('plum', {
    graphic: 0x9e86,
    since: TOL,
    onCreate(plum) {
      plum.set('cliloc', 1157208); // plum
      plum.set('fill', 1);
    },
    onUse: (plum, by) =>
      void plum.engine.service<{ eat(who: Being, thing: Thing): boolean }>('food')?.eat(by, plum),
  }),
  item('fermentation barrel', {
    graphic: 0x9e36,
    alsoGraphics: [0x9e37],
    since: TOL,
    onCreate: named(1124526), // Fermentation Barrel
    onUse: (barrel, by) => rewards(barrel)?.useBarrel(barrel, by),
    onReceive: (barrel, given, by) => rewards(barrel)?.fillBarrel(barrel, given, by) ?? false,
    tooltip(barrel) {
      const state = barrel.data['barrel'] as
        { fruit?: number; vintage?: string; fermented?: boolean; bottles?: number } | undefined;
      return [
        ...(state?.vintage ? [{ cliloc: 1157254, args: state.vintage }] : []),
        ...(state?.fruit !== undefined ? [{ cliloc: fruitCliloc(state.fruit) }] : []),
        ...(state?.fermented ? [{ cliloc: 1157259, args: String(state.bottles ?? 0) }] : []), // Bottles Remaining: ~1_VAL~
      ];
    },
  }),
  item('bottle of fermented wine', {
    graphic: 0x09c7,
    since: TOL,
    onCreate(bottle) {
      bottle.set('content', 'wine');
      bottle.set('quantity', 5);
    },
    onUse: (bottle, by) => beverages(bottle)?.use(by, bottle),
    onLook(bottle) {
      const state = beverages(bottle)?.stateOf(bottle);
      return state && state.quantity > 0
        ? { cliloc: 1049519, args: `#${fruitCliloc(Number(bottle.data['fruit'] ?? 0))}` } // a bottle of ~1_DRINK_NAME~
        : beverages(bottle)?.nameOf(bottle);
    },
    tooltip: (bottle) => [
      ...(typeof bottle.data['vintage'] === 'string'
        ? [{ cliloc: 1157254, args: String(bottle.data['vintage']) }]
        : []),
      ...(typeof bottle.data['distiller'] === 'string'
        ? [{ cliloc: 1150679, args: String(bottle.data['distiller']) }] // Distiller: ~1_NAME~
        : []),
      ...(beverages(bottle)?.tooltip(bottle) ?? []),
    ],
  }),
  item('yeast', {
    graphic: 0x0e28,
    hue: 2418,
    since: 'hs',
    onCreate(yeast) {
      yeast.set('cliloc', 1150453); // yeast
      if (yeast.data['resistance'] === undefined) {
        const roll = random(100);
        yeast.set(
          'resistance',
          roll <= 5 ? 5 : roll <= 10 ? 4 : roll <= 20 ? 3 : roll <= 40 ? 2 : 1,
        );
      }
    },
    tooltip: (yeast) => [
      {
        cliloc: 1150455, // Bacterial Resistance: ~1_VAL~
        args: YEAST_LABELS[Math.max(1, Math.min(5, Number(yeast.data['resistance'] ?? 1))) - 1]!,
      },
    ],
  }),
  item('kotl black rod', {
    graphic: 0x0e89,
    alsoGraphics: [0x0e8a],
    since: TOL,
    onCreate: (rod) =>
      dressArtifact(rod, {
        key: 'kotl black rod',
        cliloc: 1156990, // kotl black rod
        graphic: 0x0e89,
        hues: [1150],
        properties: {
          mageWeapon: 0,
          spellChanneling: 1,
          castSpeed: 2,
          lowerManaCost: 5,
          lowerReagentCost: 10,
        },
        durability: 255,
      }),
  }),
  // The gargoyles' form, a gnarled staff of theirs, of the same scroll (game/crafting/crafting.ts).
  item('gargish kotl black rod', {
    graphic: 0x48b8,
    alsoGraphics: [0x48b9],
    since: TOL,
    onCreate: (rod) =>
      dressArtifact(rod, {
        key: 'gargish kotl black rod',
        cliloc: 1156994, // gargish kotl black rod
        graphic: 0x48b8,
        hues: [1150],
        properties: {
          mageWeapon: 0,
          spellChanneling: 1,
          castSpeed: 2,
          lowerManaCost: 5,
          lowerReagentCost: 10,
        },
        durability: 255,
      }),
  }),
  item('dr spectors lenses', {
    graphic: 0x2fb8,
    since: TOL,
    onCreate: (lenses) =>
      dressArtifact(lenses, {
        key: 'dr spectors lenses',
        cliloc: 1156991, // Dr. Spector's lenses
        graphic: 0x2fb8,
        hues: [0],
        properties: {
          intBonus: 8,
          regenMana: 4,
          spellDamage: 12,
          lowerManaCost: 8,
          lowerReagentCost: 10,
        },
        baseResists: { physical: 5, fire: 10, cold: 14, poison: 20, energy: 20 },
        durability: 255,
      }),
  }),
  item('ginger bread cookie', {
    graphic: 0x2be1,
    alsoGraphics: [0x2be2],
    since: TOL,
    onCreate(cookie) {
      cookie.set('cliloc', 1031233); // Gingerbread Cookie
      cookie.set('blessed', true);
      cookie.set('fill', 1);
      if (Math.random() < 0.5) cookie.engine.setGraphic(cookie, 0x2be2);
    },
    onUse(cookie, by) {
      if (!cookie.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const plea = COOKIE_PLEAS[random(COOKIE_PLEAS.length)]!;
      if (plea !== 0) return cookie.sayCliloc(plea);
      by.engine.service<{ eat(who: Being, thing: Thing): boolean }>('food')?.eat(by, cookie);
    },
  }),
];
