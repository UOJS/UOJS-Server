import {
  creature,
  item,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Pets } from '../../creatures/pets.ts';
import type { Specializations } from '../../skills/specializations.ts';
import { ingotKind } from '../../crafting/_materials.ts';
import { confirmDialog, previews, windowKind } from '../../_ui/index.ts';
import type { HeritageItems } from '../heritage-items/index.ts';

const BEGIN_WINDOW = windowKind(0x7f8c, import.meta.url, 'the mad scientist quest begun');

/** Whether to begin the recipe, against the clock. */
const beginSheet = () =>
  confirmDialog({
    title: 'Begin Mad Scientist Quest',
    text: 'You have a limited amount of time to complete the recipe. Start now?',
    kind: BEGIN_WINDOW,
  });

previews(
  'mad scientist quest',
  { asked: beginSheet },
  {
    description:
      "A clockwork mechanism double-clicked in the pack: whether to begin Sutek's recipe.",
    file: import.meta.url,
  },
);

/**
 * Sutek the Mage's workshop and his mechanical pets, from Stygian Abyss on.
 *
 * Sutek, "the only quest giver in the Stygian Abyss", has his workshop
 * south-west of Clan Scratch in the Cavern of the Discarded (Ter Mur, 917,
 * 594, -14), its tables strewn with what his inventions are made of: a
 * feather, shafts, power crystals, potions, barrel hoops and staves, bones,
 * essences, rope, logs, scales, stones, beeswax, thorns, boards, gears,
 * wax, leather, wires of four metals, ingots of four, oil of vitriol, three
 * powders and nails (fifty-five things, each fixed where it lies). His quest,
 * "Perfect Timing" (features/mad-scientist/quests.ts), hands its taker a clockwork
 * mechanism, of one of seven clockwork creatures, lasting an hour:
 *
 * - Used, it asks whether to begin ("You have a limited amount of time to
 *   complete the recipe. Start now?"). Begun, its holder says what it needs
 *   ("I need to add some ~1_INGREDIENT~."), one of the workshop's things at
 *   random, and has fifteen seconds to use one of those from within two
 *   paces. The right one ("You've successfully added this ingredient.") and
 *   the next is asked for, with fifteen seconds more; the wrong one ("That
 *   is not the right ingredient.") and the need is said again, the time
 *   running on. Used again meanwhile, the mechanism says the need again.
 * - Ten to twenty ingredients in all (uo.com's account of the quest: "The
 *   list is 10 to 20 items, and some may repeat"). Time up first: "You fail
 *   to find the next ingredient in time. Your clockwork assembly crumbles."
 *   and the mechanism is gone (the quest is resigned to begin again).
 * - All of them, and the clockwork creature stands a moment beside its
 *   maker, then fails and vanishes ("The training clockwork fails and the
 *   creature vanishes."); the mechanism is a completed clockwork assembly,
 *   lasting ten minutes, to be marked as the quest's and shown to Sutek. His
 *   reward is his Mechanical Life Manual (game/skills/specializations.ts).
 *
 * The manual read, a tinker makes the modified clockwork assemblies
 * (game/crafting/crafting.ts: a clockwork assembly, a power crystal and one, two or three
 * void essences, for a leather wolf, a clockwork scorpion or a vollem).
 * Used from the pack by one who has read it, with sixty Tinkering and the
 * hands for it, an assembly is built into a pet of its user's: a leather
 * wolf of a hundred leather and a flask of oil, a clockwork scorpion of a
 * hundred bronze ingots and ten gears, a vollem (two hands) of fifty bronze
 * ingots and twenty-five white scales. A clockwork scorpion and a vollem
 * never bond (game/creatures/pets.ts).
 *
 * Sutek's dirty gear (1115722) comes with his manual. Used, it is polished
 * (1115723) into a gear of Dawn's Music Box (game/features/heritage-items):
 * a rare song one time in twenty, else common or uncommon alike.
 *
 * Staff place the workshop (`[sutek`, the panel's World page, POST
 * /api/world/ter-mur "workshop"). Told: `sutek.mechanism` when a recipe is
 * begun, failed or completed, `sutek.pet` when a pet is built.
 */

const MAP = 5;
const at = (x: number, y: number, z: number): Required<Spot> => ({ map: MAP, x, y, z });
const SUTEK = at(917, 594, -14);

/** What his inventions are made of: the word for what is asked, and each thing on his tables with its own word, look and colour. */
const INGREDIENTS: readonly {
  need: number;
  spot: Required<Spot>;
  graphic: number;
  cliloc: number;
  hue?: number;
}[] = [
  { need: 1023578, spot: at(921, 598, -8), graphic: 0x1bd3, cliloc: 1023578 }, // feathers
  { need: 1027125, spot: at(918, 591, -14), graphic: 0x1bd6, cliloc: 1027125 }, // shafts
  { need: 1112811, spot: at(917, 589, -5), graphic: 0x1f1c, cliloc: 1112811 }, // power crystal
  { need: 1112811, spot: at(926, 597, -4), graphic: 0x1f19, cliloc: 1112811 },
  { need: 1023852, spot: at(926, 593, -8), graphic: 0x183b, cliloc: 1023852 }, // yellow potion
  { need: 1011228, spot: at(931, 601, -14), graphic: 0x1db7, cliloc: 1011228 }, // barrel hoops
  { need: 1011228, spot: at(931, 601, -12), graphic: 0x1db7, cliloc: 1011228 },
  { need: 1027857, spot: at(932, 600, -14), graphic: 0x1eb2, cliloc: 1027857 }, // barrel staves
  { need: 1027857, spot: at(933, 600, -14), graphic: 0x1eb3, cliloc: 1027857 },
  { need: 1023786, spot: at(925, 605, -14), graphic: 0x21fc, cliloc: 1023786 }, // bones
  { need: 1031066, spot: at(926, 599, -5), graphic: 0x2d92, cliloc: 1031066 }, // fetid essence
  { need: 1112327, spot: at(926, 589, -3), graphic: 0x2d92, cliloc: 1112327, hue: 0x835 }, // void essence
  { need: 1055029, spot: at(916, 602, -4), graphic: 0x2d87, cliloc: 1055029, hue: 0x481 }, // spirit essence
  { need: 1020934, spot: at(911, 589, -13), graphic: 0x14f8, cliloc: 1020934 }, // rope
  { need: 1020934, spot: at(919, 581, -14), graphic: 0x14fa, cliloc: 1020934 },
  { need: 1021217, spot: at(910, 590, -13), graphic: 0x1bdf, cliloc: 1021217 }, // wooden logs
  { need: 1021217, spot: at(916, 609, -14), graphic: 0x1be1, cliloc: 1021217 },
  { need: 1021217, spot: at(939, 593, -14), graphic: 0x1bde, cliloc: 1021217 },
  { need: 1021217, spot: at(911, 602, -14), graphic: 0x1be2, cliloc: 1021217 },
  { need: 1023853, spot: at(916, 601, -6), graphic: 0x1841, cliloc: 1023853 }, // purple potion
  { need: 1113463, spot: at(921, 588, -8), graphic: 0x26b5, cliloc: 1029905 }, // scales
  { need: 1113463, spot: at(923, 603, -6), graphic: 0x26b2, cliloc: 1029905 },
  { need: 1112813, spot: at(927, 605, -14), graphic: 0x177a, cliloc: 1112813 }, // white stone
  { need: 1112866, spot: at(931, 583, -14), graphic: 0x1776, cliloc: 1112866 }, // dark stone
  { need: 1025154, spot: at(926, 600, -6), graphic: 0x1425, cliloc: 1025154 }, // beeswax
  { need: 1025154, spot: at(925, 603, -8), graphic: 0x1426, cliloc: 1025154 },
  { need: 1112818, spot: at(928, 595, -14), graphic: 0x3022, cliloc: 1112818 }, // thorns
  { need: 1112818, spot: at(928, 596, -14), graphic: 0x3022, cliloc: 1112818 },
  { need: 1021189, spot: at(939, 592, -14), graphic: 0x1bdb, cliloc: 1021189 }, // wooden boards
  { need: 1021189, spot: at(928, 590, -14), graphic: 0x1bdc, cliloc: 1021189 },
  { need: 1021189, spot: at(911, 591, -14), graphic: 0x1bd8, cliloc: 1021189 },
  { need: 1021189, spot: at(916, 598, -14), graphic: 0x1bd9, cliloc: 1021189 },
  { need: 1112814, spot: at(922, 577, -14), graphic: 0x1772, cliloc: 1112814 }, // brown stone
  { need: 1023851, spot: at(925, 603, -8), graphic: 0x183e, cliloc: 1023851 }, // red potion
  { need: 1023853, spot: at(921, 597, -10), graphic: 0x1839, cliloc: 1023853 },
  { need: 1023848, spot: at(921, 596, -7), graphic: 0x1844, cliloc: 1023848 }, // blue potion
  { need: 1011200, spot: at(920, 597, -8), graphic: 0x1051, cliloc: 1024177 }, // gears
  { need: 1016492, spot: at(916, 600, -6), graphic: 0x142b, cliloc: 1025162 }, // melted wax
  { need: 1016492, spot: at(926, 595, -7), graphic: 0x142a, cliloc: 1025162 },
  { need: 1112812, spot: at(924, 588, -14), graphic: 0x1078, cliloc: 1024216 }, // leather
  { need: 1026265, spot: at(910, 589, -8), graphic: 0x1879, cliloc: 1026265 }, // copper wire
  { need: 1026264, spot: at(910, 589, -13), graphic: 0x1878, cliloc: 1026264 }, // gold wire
  { need: 1026263, spot: at(910, 589, -10), graphic: 0x1877, cliloc: 1026263 }, // silver wire
  { need: 1026262, spot: at(910, 589, -6), graphic: 0x1876, cliloc: 1026262 }, // iron wire
  { need: 1027158, spot: at(911, 588, -14), graphic: 0x1bfa, cliloc: 1027158 }, // silver ingots
  { need: 1027158, spot: at(928, 603, -14), graphic: 0x1bf7, cliloc: 1027158 },
  { need: 1027146, spot: at(914, 581, -14), graphic: 0x1bee, cliloc: 1027146 }, // gold ingots
  { need: 1027146, spot: at(922, 594, -14), graphic: 0x1beb, cliloc: 1027146 },
  { need: 1027140, spot: at(914, 580, -14), graphic: 0x1be5, cliloc: 1027140 }, // copper ingots
  { need: 1027140, spot: at(916, 590, -11), graphic: 0x1be8, cliloc: 1027140 },
  { need: 1027152, spot: at(915, 580, -14), graphic: 0x1bf1, cliloc: 1027152 }, // iron ingots
  { need: 1027152, spot: at(912, 602, -15), graphic: 0x1bf4, cliloc: 1027152 },
  { need: 1077482, spot: at(916, 601, -8), graphic: 0x098d, cliloc: 1077482 }, // oil of vitriol
  { need: 1112815, spot: at(920, 597, -6), graphic: 0x0b48, cliloc: 1112815, hue: 0x497 }, // black powder
  { need: 1112816, spot: at(926, 602, -6), graphic: 0x241d, cliloc: 1112816 }, // white powder
  { need: 1112817, spot: at(926, 594, -4), graphic: 0x241e, cliloc: 1112817 }, // blue powder
  { need: 1024142, spot: at(915, 589, -14), graphic: 0x102e, cliloc: 1024142 }, // nails
];
/** Every need there is, once each: what an ingredient asked for is drawn from. */
export const NEEDS: readonly number[] = [...new Set(INGREDIENTS.map((one) => one.need))];

/** The clockwork creatures a mechanism may be of: their word, name and body. */
export const CLOCKWORKS: readonly { word: number; name: string; body: number }[] = [
  { word: 1075914, name: 'an exodus overseer', body: 0x2f4 },
  { word: 1029734, name: 'a betrayer', body: 0x2ff },
  { word: 1112861, name: 'a clockwork scorpion', body: 0x2cd },
  { word: 1112860, name: 'a vollem', body: 0x125 },
  { word: 1029746, name: 'a juggernaut', body: 0x300 },
  { word: 1075915, name: 'an exodus minion', body: 0x2f5 },
  { word: 1112859, name: 'a leather wolf', body: 0x2e3 },
];

/** The mechanical pets: each assembly's word, the pet, the hands it takes, and what building it uses, with the words for each one short. */
export const ASSEMBLIES: Readonly<
  Record<
    string,
    {
      cliloc: number;
      pet: string;
      hands: number;
      needs: readonly { kind: string; amount: number; short: number }[];
    }
  >
> = {
  'leather wolf assembly': {
    cliloc: 1113031,
    pet: 'leatherwolf',
    hands: 1,
    needs: [
      { kind: 'leather', amount: 100, short: 1113058 },
      { kind: 'oil flask', amount: 1, short: 1113059 },
    ],
  },
  'clockwork scorpion assembly': {
    cliloc: 1113032,
    pet: 'clockworkscorpion',
    hands: 1,
    needs: [
      { kind: ingotKind('bronze'), amount: 100, short: 1113060 },
      { kind: 'gears', amount: 10, short: 1113061 },
    ],
  },
  'vollem assembly': {
    cliloc: 1113033,
    pet: 'vollem',
    hands: 2,
    needs: [
      { kind: ingotKind('bronze'), amount: 50, short: 1113060 },
      { kind: 'white scales', amount: 25, short: 1113062 },
    ],
  },
};

const NEEDED = [10, 20] as const;
const SECONDS_EACH = 15;
const MECHANISM_SECONDS = 3600;
const COMPLETED_SECONDS = 600;

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

export interface MadScientist {
  generate(): number;
  remove(): number;
  status(): unknown;
  /** A clockwork mechanism used: begun, or its need said again. */
  useMechanism(mechanism: Thing, by: Being): void;
  /** One of the workshop's things used. */
  useIngredient(ingredient: Thing, by: Being): void;
  /** A modified clockwork assembly used: built into a pet. */
  build(assembly: Thing, by: Being): void;
  /** Something that lasts only so long, to be gone when its time is up. */
  lasting(thing: Thing, seconds: number): void;
  /** Whether someone has read the Mechanical Life Manual. */
  knowsMechanicalLife(who: Being): boolean;
  /** What someone working the recipe needs now (its word), and how many more after it; nothing for one not working it. */
  workingOn(who: Being): { need: number; left: number } | undefined;
}
const scientist = (of: Being | Thing): MadScientist | undefined =>
  of.engine.service<MadScientist>('mad-scientist');

// ---- its things ------------------------------------------------------------------

const ingredient = item('sutek ingredient', {
  graphic: 0x1bd3,
  since: 'sa',
  onUse: (thing, by) => scientist(by)?.useIngredient(thing, by),
});

const lifespanLine = (thing: Thing): { cliloc: number; args: string }[] => {
  const expires = thing.data['expires'];
  return typeof expires === 'number'
    ? [
        {
          cliloc: 1072517, // Lifespan: ~1_val~ seconds
          args: String(Math.max(0, Math.round((expires - Date.now()) / 1000))),
        },
      ]
    : [];
};

const mechanism = item('clockwork mechanism', {
  graphic: 0x1eae,
  hue: 0x450,
  since: 'sa',
  onCreate(thing) {
    thing.set('weight', 1);
    thing.set('clockwork', Math.floor(Math.random() * CLOCKWORKS.length));
    scientist(thing)?.lasting(thing, MECHANISM_SECONDS);
  },
  onLook: (thing) => ({
    cliloc: 1112858, // ~1_TYPE~ clockwork mechanism
    args: `#${CLOCKWORKS[Number(thing.data['clockwork'] ?? 0)]?.word ?? 1112861}`,
  }),
  onUse: (thing, by) => scientist(by)?.useMechanism(thing, by),
  tooltip: (thing) => [{ cliloc: 1072351 }, ...lifespanLine(thing)], // Quest Item
});

const completed = item('completed clockwork assembly', {
  graphic: 0x1eae,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1112879); // completed clockwork assembly
    thing.set('weight', 1);
    scientist(thing)?.lasting(thing, COMPLETED_SECONDS);
  },
  tooltip: (thing) => lifespanLine(thing),
});

/** Sutek's dirty gear: used, polished into a music box gear of a song rare one time in twenty, else common or uncommon alike. */
const dirtyGear = item('suteks dirty gear', {
  graphic: 0x1053,
  hue: 1102,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1115722); // Sutek's Dirty Gear
    thing.set('weight', 1);
  },
  onUse(thing, by) {
    const heritage = by.engine.service<HeritageItems>('heritage-items');
    if (!heritage) return;
    const roll = Math.random();
    const rarity = roll < 0.05 ? 'rare' : Math.random() < 0.5 ? 'common' : 'uncommon';
    const gear = by.give('dawns music gear', 1);
    if (!gear) return;
    heritage.setGearTrack(gear, rarity);
    by.tellCliloc(1115723); // You have polished the dirty gear...
    thing.consume(1);
  },
});

const assemblies = Object.entries(ASSEMBLIES).map(([kind, one]) =>
  item(kind, {
    graphic: 0x1ea8,
    alsoGraphics: [0x1eac],
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', one.cliloc);
      thing.set('weight', 5);
    },
    onUse: (thing, by) => scientist(by)?.build(thing, by),
  }),
);

/** The clockwork creature a finished recipe shows a moment before it fails: unharmed, unmoving, harming nobody. */
const training = creature('training clockwork', {
  name: 'a clockwork creature',
  since: 'sa',
  bodies: [0x2cd],
  hits: [100, 100],
  damage: [1, 1],
  wrestling: 0,
  aggroRange: 0,
  invulnerable: true,
});

// ---- the system ------------------------------------------------------------------

interface Built {
  sutek: number;
  ingredients: number[];
}

/** One working a recipe: how many are left to add, what is wanted now, and the mechanism. */
interface Working {
  left: number;
  need: number;
  mechanism: number;
  /** Counts the turns, so that an old turn's time running out does nothing. */
  turn: number;
}

const madScientist = system(
  'mad-scientist',
  ({ engine, shard, store, provide, use, every, command, forbid }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const open = (): boolean => engine.maps().some((map) => map.id === MAP && map.open);
    const built = (): Built | undefined => store.get<Built>('built');
    const thing = (serial: number | undefined): Thing | undefined => {
      const one = serial === undefined ? undefined : shard.thing(serial);
      return one?.exists ? one : undefined;
    };

    // ---- placing it ----

    function placeSutek(b: Built): void {
      // Sutek himself, by his kept serial (he is saved, and his serial never another's): made again only if he is gone.
      const there = shard.creature(b.sutek, 'sutek');
      if (there && !there.dead) return;
      const made = engine.makeCreature('sutek', SUTEK, 5);
      b.sutek = made?.serial ?? 0;
    }

    function generate(): number {
      if (!sa() || !open() || built()) return 0;
      const b: Built = { sutek: 0, ingredients: [] };
      for (const one of INGREDIENTS) {
        const made = shard.create('sutek ingredient', one.spot);
        if (!made) continue;
        made.place(one.spot);
        made.setFixed(true);
        if (made.graphic !== one.graphic) engine.setGraphic(made, one.graphic);
        if (one.hue) made.setHue(one.hue);
        made.set('cliloc', one.cliloc);
        made.set('need', one.need);
        made.set('weight', 0);
        b.ingredients.push(made.serial);
      }
      placeSutek(b);
      store.set('built', b);
      return b.ingredients.length + (b.sutek ? 1 : 0);
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of b.ingredients) {
        const one = thing(serial);
        if (one) {
          one.remove();
          taken++;
        }
      }
      const sutek = shard.creature(b.sutek, 'sutek');
      if (sutek) {
        engine.remove(sutek);
        taken++;
      }
      store.delete('built');
      return taken;
    }

    // Sutek comes back if he is gone (looked for every minute).
    every(60, () => {
      const b = built();
      if (!b || !sa()) return;
      placeSutek(b);
      store.set('built', b);
    });

    // ---- what lasts only so long ----

    const lasting = (one: Thing, seconds: number): void => {
      const until = Date.now() + seconds * 1000;
      one.set('expires', until);
      store.set('lasting', {
        ...(store.get<Record<string, number>>('lasting') ?? {}),
        [one.serial]: until,
      });
    };
    every(10, () => {
      const kept: Record<string, number> = {};
      const now = Date.now();
      for (const [serial, until] of Object.entries(
        store.get<Record<string, number>>('lasting') ?? {},
      )) {
        const one = thing(Number(serial));
        if (!one) continue;
        if (until <= now) {
          for (const [who, job] of working) if (job.mechanism === one.serial) working.delete(who);
          one.remove();
        } else kept[serial] = until;
      }
      store.set('lasting', kept);
    });

    // ---- the recipe ----

    const working = new Map<number, Working>();

    /** Says what is wanted now, over its holder's head, for all about to see. */
    function bark(by: Being, job: Working): void {
      for (const one of [by, ...by.nearby(18).filter((near) => near.isPlayer)])
        one.tellCliloc(1112821, by, { args: `#${job.need}` }); // I need to add some ~1_INGREDIENT~.
    }

    function nextNeed(by: Being, job: Working): void {
      job.need = NEEDS[Math.floor(Math.random() * NEEDS.length)]!;
      job.left--;
      job.turn++;
      const turn = job.turn;
      bark(by, job);
      engine.later(SECONDS_EACH, () => {
        if (working.get(by.serial) !== job || job.turn !== turn) return;
        working.delete(by.serial);
        by.tellCliloc(1112822); // You fail to find the next ingredient in time. Your clockwork assembly crumbles.
        thing(job.mechanism)?.remove();
        engine.announce('sutek.mechanism', { ...engine.describe(by), outcome: 'failed' });
      });
    }

    // The mechanism stays with whoever was given it: not put down, not handed over, and into nothing but their own pack.
    const isMechanism = (one: Thing): boolean => one.kind === 'clockwork mechanism';
    forbid('drop', (by, one) => (isMechanism(one) && !by.isStaff ? true : undefined));
    forbid('trade', (by, { thing: one }) =>
      one && isMechanism(one) && !by.isStaff ? true : undefined,
    );
    forbid('put', (by, { thing: one, into }) => {
      if (!isMechanism(one) || by.isStaff) return undefined;
      if (!('graphic' in into)) return into.is(by) ? undefined : true;
      return by.pack !== undefined && into.serial === by.pack.serial ? undefined : true;
    });

    async function useMechanism(mech: Thing, by: Being): Promise<void> {
      if (!sa() || !by.isPlayer) return;
      if (!by.pack || !mech.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const job = working.get(by.serial);
      if (job) return bark(by, job);
      const answer = await beginSheet().show(by);
      if (answer?.pressed !== true || working.has(by.serial) || !mech.exists) return;
      const started: Working = {
        left: roll(NEEDED[0], NEEDED[1]),
        need: 0,
        mechanism: mech.serial,
        turn: 0,
      };
      working.set(by.serial, started);
      engine.announce('sutek.mechanism', { ...engine.describe(by), outcome: 'begun' });
      nextNeed(by, started);
    }

    function useIngredient(one: Thing, by: Being): void {
      const job = working.get(by.serial);
      if (!job || !one.spot || by.distanceTo({ map: one.map ?? MAP, ...one.spot }) > 2) return;
      if (Number(one.data['need']) !== job.need) {
        by.tellCliloc(1112820); // That is not the right ingredient.
        return bark(by, job);
      }
      by.tellCliloc(1112819); // You've successfully added this ingredient.
      if (job.left > 0) return nextNeed(by, job);
      working.delete(by.serial);
      job.turn++;
      finish(by, job);
    }

    /** The recipe done: the creature shown a moment and gone, and a completed assembly in its maker's pack. */
    function finish(by: Being, job: Working): void {
      const mech = thing(job.mechanism);
      const kind = CLOCKWORKS[Number(mech?.data['clockwork'] ?? 0)] ?? CLOCKWORKS[2]!;
      mech?.remove();
      by.give('completed clockwork assembly', 1);
      engine.announce('sutek.mechanism', { ...engine.describe(by), outcome: 'completed' });
      const spot = { map: by.map, x: by.x, y: by.y, z: by.z };
      // Shown only a moment: not saved.
      const shown: Creature | undefined = engine.makeCreature(
        'trainingclockwork',
        spot,
        0,
        undefined,
        {
          passing: true,
        },
      );
      if (!shown) return;
      shown.setBody(kind.body);
      shown.rename(kind.name);
      shown.setFrozen(true);
      engine.later(5, () => {
        by.sound(0xfa);
        by.sound(0x5bc);
        by.sound(0x5c7);
        engine.sparkle(spot, 0x1fd4, 0);
        // A column of sparks over it, five high.
        for (let j = 0; j < 5; j++)
          for (const spark of [0x1aa1, 0x1a9f, 0x1a8])
            engine.sparkle({ ...spot, z: spot.z + 10 + j * 20 }, spark, 0);
        by.tellCliloc(1112987, by); // The training clockwork fails and the creature vanishes.
        engine.later(1, () => !shown.gone && engine.remove(shown));
      });
    }

    // ---- the mechanical pets ----

    const knowsMechanicalLife = (who: Being): boolean =>
      who.isStaff || use<Specializations>('specializations')?.knows(who, 'mechanicalLife') === true;

    /**
     * Every pile of a kind in a pack, however deep: of a plain kind (leather, gears), anything of its look that was
     * made as no kind of its own, and of its colour where the kind has one (white scales, not a dragon's red).
     */
    function pilesOf(by: Being, kind: string): Thing[] {
      const named = engine.named(kind);
      const plain = named !== undefined && named.kind === undefined;
      const found: Thing[] = [];
      const search = (inside: Thing): void => {
        for (const one of inside.contents()) {
          const alike = plain
            ? one.madeAs === undefined &&
              one.graphic === named.graphic &&
              (named.hue === undefined || one.hue === named.hue)
            : one.kind === kind;
          if (alike && !one.questItem) found.push(one);
          else if (one.isContainer) search(one);
        }
      };
      if (by.pack) search(by.pack);
      return found;
    }
    const countOf = (by: Being, kind: string): number =>
      pilesOf(by, kind).reduce((sum, one) => sum + one.amount, 0);

    function build(assembly: Thing, by: Being): void {
      if (!sa() || !by.isPlayer || !assembly.kind) return;
      const plan = ASSEMBLIES[assembly.kind];
      if (!plan) return;
      if (!knowsMechanicalLife(by)) return by.tellCliloc(1113034); // You haven't read the Mechanical Life Manual. Talking to Sutek might help!
      if (!by.pack || !assembly.isWithin(by.pack)) return by.tellCliloc(1071944); // The clockwork assembly must be in your backpack to construct a golem.
      if (by.skill('Tinkering') < 60) return by.tellCliloc(1113054); // You must be a Journeyman or higher Tinker to construct a mechanical pet.
      const pets = use<Pets>('pets');
      if (!pets) return;
      if (pets.handsFull(by) + plan.hands > pets.hands) return by.tellCliloc(1049607); // You have too many followers to control that creature.
      for (const need of plan.needs)
        if (countOf(by, need.kind) < need.amount) return by.tellCliloc(need.short); // You need ... to construct a mechanical pet.
      const spot = { map: by.map, x: by.x, y: by.y, z: by.z };
      const pet = engine.makeCreature(plan.pet, spot, 0);
      if (!pet) return;
      for (const need of plan.needs) {
        let left = need.amount;
        for (const pile of pilesOf(by, need.kind)) {
          if (left <= 0) break;
          const taken = Math.min(left, pile.amount);
          pile.consume(taken);
          left -= taken;
        }
      }
      pets.adopt(pet, by);
      assembly.remove();
      by.sound(0x241);
      engine.announce('sutek.pet', { ...engine.describe(by), pet: plan.pet });
    }

    function status(): unknown {
      const b = built();
      const sutek = b ? shard.creature(b.sutek, 'sutek') : undefined;
      return {
        placed: b !== undefined,
        ingredients: b ? b.ingredients.filter((serial) => thing(serial)).length : 0,
        sutek: sutek !== undefined && !sutek.dead,
        working: working.size,
      };
    }

    command('sutek', {
      access: 'gm',
      usage: 'sutek [remove | status]',
      help: "places Sutek the Mage's workshop in the Stygian Abyss on Ter Mur: Sutek and the fifty-five things of his tables; with remove takes them away",
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of Sutek's workshop's things.`);
        if (args[0] === 'status') return by.tell(JSON.stringify(status()));
        const made = generate();
        by.tell(
          made > 0
            ? `Placed ${made} of Sutek's workshop's things.`
            : "Sutek's workshop stands already, or Ter Mur is not open in this era.",
        );
      },
    });

    provide('mad-scientist', {
      generate,
      remove,
      status,
      useMechanism: (mech, by) => void useMechanism(mech, by),
      useIngredient,
      build,
      lasting,
      knowsMechanicalLife,
      workingOn(who) {
        const job = working.get(who.serial);
        return job ? { need: job.need, left: job.left } : undefined;
      },
    } satisfies MadScientist);
  },
  {
    since: 'sa',
    about:
      "Sutek the Mage's workshop in the Stygian Abyss, from Stygian Abyss on: his quest's clockwork mechanism and its timed recipe, and the mechanical pets a tinker who has read his manual builds of modified clockwork assemblies.",
  },
);

export default [ingredient, mechanism, completed, dirtyGear, ...assemblies, training, madScientist];
