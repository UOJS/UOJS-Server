import { system, type Being, type EraKey, type Thing } from '@uojs/server/scripting';

/**
 * Publish 16's specialization books, from Lord Blackthorn's Revenge's last
 * days on: four books a grandmaster reads to learn more of their trade, each
 * kept with the player for good once read (`saved`, by its flag).
 *
 * - "Crafting Glass With Glassblowing", for a grandmaster alchemist: the
 *   alchemist's Glassblowing (game/crafting/crafting.ts), with a blowpipe at a forge.
 * - "Making Valuables With Stonecrafting", for a grandmaster carpenter: the
 *   carpenter's Masonry, with a mallet and chisel.
 * - "Finding Glass-Quality Sand", for a grandmaster miner: sand dug from the
 *   shores and the desert (game/crafting/gathering.ts).
 * - "Mining For Quality Stone", for a grandmaster miner: granite dug from a
 *   vein as well as ore, once the pickaxe or shovel is set to it.
 * - From Stygian Abyss on, "Making valuables with Basket Weaving", for a
 *   grandmaster tinker: the tinker's baskets and the softened reeds they
 *   are woven of (game/crafting/crafting.ts). Publish 60's notes: "GM Tinkers are required
 *   to read the book on basket weaving available from Ter Mur NPCs"; the
 *   gargoyles' tinkers sell it (10,625 gold).
 * - From Stygian Abyss on, Sutek's "Mechanical Life Manual", the reward of
 *   his quest "Perfect Timing" (features/mad-scientist/quests.ts), for a grandmaster
 *   tinker: the three modified clockwork assemblies (game/crafting/crafting.ts) and the
 *   mechanical pets built of them (game/features/mad-scientist/index.ts). Once read it is known
 *   for good, whether or not its reader is still a grandmaster: a tinker
 *   of sixty builds a pet of an assembly.
 * - From Stygian Abyss on, "Mining for Quality Gems", for a grandmaster
 *   miner: a gem dug from a vein one time in ten in place of ore, once the
 *   pickaxe or shovel is set to ore and gems (game/crafting/gathering.ts). The smiths
 *   of Ter Mur sell it (10,625 gold).
 *
 * A book is read from the pack, by one with a hundred of its skill by its
 * base, who has not learnt it: it is learnt and the book is used up. What is
 * learnt is used only while its reader is still a grandmaster. The
 * glassblower (the gargoyles' alchemist) sells the two glass books, the
 * stone crafter the two stone ones, at over ten thousand gold each, and buys
 * them back at five thousand. Both stand in the gargoyle city of Ilshenar,
 * Ver Lor Reg, where the books were first sold: the alchemist by the mages'
 * sign ("Ter-Ort-Lem"), the stone crafter in the shop signed "Lap-In-Lem",
 * the stone-maker's. They are spawn points of this system's own, raised
 * with the world's spawns (game/creatures/world-spawns.ts).
 *
 * Staff teach or take away any of them (`POST /api/characters/specialization`,
 * or the panel's character page), whether the character is in the game or
 * not. `specialization.learned` and `specialization.forgotten` are told of
 * each change.
 *
 * Offered to the rest of the game as "specializations".
 */

export interface SpecializationBook {
  /** What it teaches, as it is kept with a player (`saved`) and asked for by the API. */
  readonly flag: Specialization;
  /** The book, by its kind's name. */
  readonly kind: string;
  /** What the book is called. */
  readonly title: string;
  readonly graphic: number;
  /** In stones. */
  readonly weight: number;
  /** The skill its reader must be a grandmaster of. */
  readonly skill: string;
  /** What is said to one who is not. */
  readonly notMaster: string;
  /** What is said as it is learnt. */
  readonly learnt: string;
  /** The expansion that brought it: Publish 16's four are of Lord Blackthorn's Revenge's days. */
  readonly since: EraKey;
}

export type Specialization =
  | 'glassblowing'
  | 'masonry'
  | 'sandMining'
  | 'stoneMining'
  | 'basketWeaving'
  | 'mechanicalLife'
  | 'gemMining';

export const SPECIALIZATION_BOOKS: readonly SpecializationBook[] = [
  {
    flag: 'glassblowing',
    kind: 'glassblowing book',
    title: 'Crafting Glass With Glassblowing',
    graphic: 0x0ff4,
    weight: 5,
    skill: 'Alchemy',
    notMaster: 'Only a Grandmaster Alchemist can learn from this book.',
    learnt:
      'You have learned to make items from glass.  You will need to find miners to mine fine sand for you to make these items.',
    since: 'lbr',
  },
  {
    flag: 'masonry',
    kind: 'masonry book',
    title: 'Making Valuables With Stonecrafting',
    graphic: 0x0fbe,
    weight: 1,
    skill: 'Carpentry',
    notMaster: 'Only a Grandmaster Carpenter can learn from this book.',
    learnt:
      'You have learned to make items from stone. You will need miners to gather stones for you to make these items.',
    since: 'lbr',
  },
  {
    flag: 'sandMining',
    kind: 'sand mining book',
    title: 'Finding Glass-Quality Sand',
    graphic: 0x0ff4,
    weight: 2,
    skill: 'Mining',
    notMaster: 'Only a Grandmaster Miner can learn from this book.',
    learnt:
      'You have learned how to mine fine sand.  Target sand areas when mining to look for fine sand.',
    since: 'lbr',
  },
  {
    flag: 'stoneMining',
    kind: 'stone mining book',
    title: 'Mining For Quality Stone',
    graphic: 0x0fbe,
    weight: 1,
    skill: 'Mining',
    notMaster: 'Only a Grandmaster Miner can learn from this book.',
    learnt: 'You have learned to mine for stones.  Target mountains when mining to find stones.',
    since: 'lbr',
  },
  {
    flag: 'basketWeaving',
    kind: 'basket weaving book',
    title: 'Making valuables with Basket Weaving',
    graphic: 0x0fbe,
    weight: 1,
    skill: 'Tinkering',
    notMaster: 'Only a Grandmaster Tinker can learn from this book.',
    learnt:
      'You have learned to make baskets. You will need gardeners to make reeds out of plants for you to make these items.',
    since: 'sa',
  },
  {
    flag: 'mechanicalLife',
    kind: 'mechanical life manual',
    title: 'Mechanical Life Manual',
    graphic: 0x0ff4,
    weight: 2,
    skill: 'Tinkering',
    notMaster: 'Only a Grandmaster Tinker can learn from this book.',
    learnt: 'You have learned how to build mechanical companions.',
    since: 'sa',
  },
  {
    flag: 'gemMining',
    kind: 'gem mining book',
    title: 'Mining for Quality Gems',
    graphic: 0x0fbe,
    weight: 1,
    skill: 'Mining',
    notMaster: 'Only a Grandmaster Miner can learn from this book.',
    learnt: 'You have learned to mine for gems.  Target mountains when mining to find gems.',
    since: 'sa',
  },
];

/** What this system offers under the name "specializations". */
export interface Specializations {
  /** Whether someone has learnt what a book teaches (whether or not they are still a grandmaster). */
  knows(who: Being, flag: Specialization): boolean;
  /** Whether someone may use what a book taught them now: learnt, and a grandmaster of its skill by its base. Staff always. */
  canUse(who: Being, flag: Specialization): boolean;
  /** What is kept of someone, as their learnt flags, of the books the world's era has: for a character not in the game. */
  known(saved: Readonly<Record<string, unknown>>): Partial<Record<Specialization, boolean>>;
  /** Someone reads a book they hold. */
  read(who: Being, book: Thing): void;
  /** Teaches or takes away what a book teaches, from someone in the game or by serial: false if nothing changed. `by` names the staff member. */
  set(who: Being | number, flag: Specialization, learned: boolean, by?: string): boolean;
  /** The gargoyle city's sellers of the books, as spawn points for the world's spawns (game/creatures/world-spawns.ts). */
  spawnPoints(): readonly SellerPoint[];
}

/** A spawn point as the world's spawns have them. */
export interface SellerPoint {
  id: string;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  max: number;
  minDelay: number;
  maxDelay: number;
  entries: readonly { kind: string; max: number }[];
  since: 'lbr';
}

/** Ilshenar's gargoyle city, Ver Lor Reg: where its alchemist and its stone crafter stand. */
const ILSHENAR = 2;
/** One seller, standing alone within so many paces of a spot, back five to ten minutes after it is gone. */
const seller = (
  id: string,
  name: string,
  kind: string,
  at: { x: number; y: number; range: number },
): SellerPoint => ({
  id,
  name,
  map: ILSHENAR,
  ...at,
  z: 0,
  max: 1,
  minDelay: 300,
  maxDelay: 600,
  entries: [{ kind, max: 1 }],
  since: 'lbr',
});
export const SELLERS: readonly SellerPoint[] = [
  seller('ver-lor-reg-glassblower', "Ver Lor Reg's alchemist, by the mages' sign", 'glassblower', {
    x: 839,
    y: 578,
    range: 2,
  }),
  seller(
    'ver-lor-reg-stonecrafter',
    "Ver Lor Reg's stone crafter, in the stone-maker's shop",
    'stonecrafter',
    { x: 791, y: 634, range: 3 },
  ),
];

export default system(
  'specializations',
  ({ engine, shard, provide }) => {
    const bookOf = (flag: Specialization): SpecializationBook | undefined =>
      SPECIALIZATION_BOOKS.find((book) => book.flag === flag);

    const knows = (who: Being, flag: Specialization): boolean => who.saved[flag] === true;
    const canUse = (who: Being, flag: Specialization): boolean => {
      const book = bookOf(flag);
      return who.isStaff || (!!book && knows(who, flag) && who.baseSkill(book.skill) >= 100);
    };

    function set(
      who: Being | number,
      flag: Specialization,
      learned: boolean,
      by?: string,
    ): boolean {
      const book = bookOf(flag);
      const online = typeof who === 'number' ? shard.being(who) : who;
      const serial = typeof who === 'number' ? who : who.serial;
      const kept = online?.isPlayer ? undefined : engine.character(serial);
      if (!book || (!online?.isPlayer && !kept)) return false;
      const was = (online?.isPlayer ? online.saved : kept!.saved)[flag] === true;
      if (was === learned) return false;
      if (online?.isPlayer) online.save(flag, learned ? true : undefined);
      else kept!.save(flag, learned ? true : undefined);
      engine.announce(learned ? 'specialization.learned' : 'specialization.forgotten', {
        ...(online?.isPlayer ? engine.describe(online) : { serial, name: kept?.name ?? '' }),
        specialization: flag,
        book: book.title,
        ...(by ? { by } : {}),
      });
      return true;
    }

    provide('specializations', {
      knows,
      canUse,
      // Only the books of the world's era: basket weaving and the Mechanical Life Manual from Stygian Abyss.
      known: (saved) =>
        Object.fromEntries(
          SPECIALIZATION_BOOKS.filter((book) => engine.era.atLeast(book.since)).map((book) => [
            book.flag,
            saved[book.flag] === true,
          ]),
        ) as Record<Specialization, boolean>,
      read(who, thing) {
        const book = SPECIALIZATION_BOOKS.find((one) => one.kind === thing.kind);
        if (!book || !who.isPlayer || !engine.era.atLeast(book.since)) return;
        if (!thing.holder?.is(who)) return who.tellCliloc(1042001); // That must be in your pack for you to use it.
        if (who.baseSkill(book.skill) < 100) return who.tell(book.notMaster);
        if (knows(who, book.flag)) return who.tell('You have already learned this information.');
        set(who, book.flag, true);
        who.tell(book.learnt);
        thing.consume(1);
      },
      set,
      spawnPoints: () => SELLERS,
    } satisfies Specializations);
  },
  {
    since: 'lbr',
    about:
      "Publish 16's specialization books: Glassblowing and Masonry for grandmaster alchemists and carpenters, sand and granite for grandmaster miners; from Stygian Abyss basket weaving and Sutek's Mechanical Life Manual for grandmaster tinkers, and gems for grandmaster miners.",
  },
);
