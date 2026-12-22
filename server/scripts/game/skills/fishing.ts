import {
  client,
  system,
  type Being,
  type Picked,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import { button, previews, row, text, window, windowKind } from '../_ui/index.ts';
import type { Quests } from '../quests/_quests.ts';
import { ingotKind } from '../crafting/_materials.ts';
import { ITEM_SET } from '../items/_item-sets.ts';
import {
  DEEP_FISH,
  DUNGEON_FISH,
  LEGENDARY_CHANCE,
  RARE_CHANCE,
  RARE_FISH,
  SHORE_FISH,
  TRAP_CATCH,
  type RareFish,
  type Waters,
} from './_sea-fish.ts';
import { LAVA_FIXTURES, LAVA_LAND, type SeaFishing } from './sea-fishing.ts';

const BACKPACK = 0x0e75;

/**
 * Fishing, with special fishing nets, messages in a bottle and the sextant.
 *
 * A fishing pole is used on water within four tiles. Eight seconds later a
 * fish is caught as often as Fishing is 120, from banks of the sea eight
 * tiles a side that hold five to fifteen fish and fill again in ten to
 * twenty minutes. A pole never wears out.
 *
 * In place of a fish, by skill, in deep water (where the sea floor is water,
 * on Felucca or Trammel): a special fishing net (from 80), a big fish (80), a
 * treasure map (90) or a message in a bottle (100); anywhere: one of the
 * four magic fish, or an old boot. A net, a map or a bottle comes up on a
 * sea serpent, which must be killed for it.
 *
 * A special fishing net, cast into deep water open for twenty-five tiles
 * about, draws up three to six sea serpents, deep sea serpents, water
 * elementals and krakens (a kraken now and then carrying a message in a
 * bottle). A message in a bottle opens into an SOS: the sextant co-ordinates
 * of a wreck in deep water. Fishing within sixty tiles of it brings up what
 * the wreck held, and at last its chest, filled as a treasure chest of the
 * SOS's level with a special fishing net in it; from Age of Shadows an
 * ancient SOS's chest holds a fabled fishing net instead, which draws up
 * four more and a leviathan.
 *
 * A magic fish, eaten, gives five strength, dexterity or intelligence for a
 * minute, or ten stamina. A sextant tells where one is.
 *
 * From Mondain's Legacy on a hidden fisher is brought out of hiding by the
 * splash, and again as the line comes in; and a fisher of 80 or more finds
 * a white pearl one time in a hundred besides what they catch (1072597).
 * From Stygian Abyss on they find delicate scales two times in a hundred
 * (1113764).
 *
 * From High Seas on (Publish 68, 12 October 2010, and what followed it):
 * - **The waters' fish** (game/skills/_sea-fish.ts): before anything else a
 *   rare fish (three in four hundred) or a legendary one (one in a thousand)
 *   may bite, each in its own waters (a facet, a dungeon, the lost lands,
 *   Gravewater Lake), some only in deep water and from its own skill; the
 *   fish a pole is baited for is tried first, and twice as likely (three
 *   times with enhanced bait; what is worn may add to it, `baitBonus` in a
 *   thing's data, a share in a hundred); and from Publish 76 ten times as
 *   likely within twenty tiles of a fish school, with the magical fish
 *   finder in the pack (game/features/void-pool/index.ts). A rare fish is its fisher's, dated,
 *   one to two hundred stones ("a rare fish", 1043297), and is never
 *   anything else. Otherwise, by Fishing over 121.5: in a dungeon from 106
 *   one of its fish, in deep water from 80 one of the deep sea's, elsewhere
 *   from 50 one of the shore's; and the old catches as before.
 * - **Hooks** (Publish 71, sea-fishing.ts): a junk proof hook keeps footwear
 *   off the line four times in five; a dredging hook brings a wreck's things
 *   up barnacle covered; a lava hook fishes lava (below). Each cast wears a
 *   hook; each catch spends a use of bait.
 * - **Lava fishing** (Publish 71): with a lava hook, lava within four tiles
 *   brings up stone footwear (from 0), a cracked lava rock (80), a stone
 *   paver (85) or a searing weapon (80), each half as likely again on
 *   Felucca, or the lava's own rare fish (the Abyss's); nothing else. Its
 *   fisher's hook wears out as they fail too.
 * - **Charybdis**: her bait cast where the Oracle of the Sea shows her calls
 *   her up (game/creatures/sea-bosses.ts).
 * - **Wrecks** (Publish 68.3, 4 November 2010): an SOS's wreck also gives up
 *   fish heads, oars and unfinished furniture, and one time in twenty of
 *   those the yellow polka dot bikini. Its chest holds 10,000 gold a level;
 *   by its level a chance of one of the SOS's four artifacts (the antique
 *   wedding dress, the kelp woven leggings, the runed driftwood bow and the
 *   bronzed armor of the valkyrie, in a pack of its own), else of a grape
 *   vine or a large fishing net, else of a treasure map of its level or the
 *   next. One time in a hundred it is a ship's strongbox instead: 10,000
 *   gold, twenty gems and five to nine fine gems a level, and a hundred gold
 *   or copper ingots a level.
 *
 * From Endless Journey (Publish 101), while the Treasures of Khaldun run, a
 * Caddellite fishing pole in the Lost Lands catches Caddellite infused fish,
 * with now and then a rough meteorite (game/features/treasures-of-khaldun/index.ts).
 *
 * Offered as "fishing".
 */

const FELUCCA = 0,
  TRAMMEL = 1,
  MALAS = 3,
  TOKUNO = 4;
/** The sea, by the floor's tile, and by the water drawn over it. */
const LAND_WATER: readonly (readonly [number, number])[] = [
  [0x00a8, 0x00ab],
  [0x0136, 0x0137],
];
const STATIC_WATER: readonly (readonly [number, number])[] = [
  [0x1797, 0x179c],
  [0x346e, 0x3485],
  [0x3490, 0x34ab],
  [0x34b5, 0x35d5],
];
const within = (ranges: readonly (readonly [number, number])[], id: number): boolean =>
  ranges.some(([low, high]) => id >= low && id <= high);
const RANGE = 4;
const SECONDS = 8;
/** The layer a mount is ridden on. */
const MOUNT = 25;
const FISH = [0x09cc, 0x09cd, 0x09ce, 0x09cf];
const random = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;

/** What comes up when nothing does: the fisher is told they caught nothing, and the water keeps its fish. */
const NOTHING = 'nothing';
/** What may come up in place of a fish: who may (by skill), how often (from one point of skill to another), and whether only in deep water. */
const MUTATIONS: readonly {
  needs: number;
  low: number;
  high: number;
  deep: boolean;
  what: readonly string[];
}[] = [
  { needs: 80, low: 80, high: 1865, deep: true, what: ['special fishing net'] },
  { needs: 90, low: 80, high: 1875, deep: true, what: ['treasure map'] },
  { needs: 100, low: 80, high: 750, deep: true, what: ['message in a bottle'] },
  { needs: 80, low: 80, high: 4080, deep: true, what: ['big fish'] },
  {
    needs: 0,
    low: 125,
    high: -2375,
    deep: false,
    what: ['prized fish', 'wondrous fish', 'truly rare fish', 'peculiar fish'],
  },
  {
    needs: 0,
    low: 125,
    high: -420,
    deep: false,
    what: ['boots', 'shoes', 'sandals', 'thigh boots'],
  },
  // And last, nothing at all, though the skill held: half the time at no skill, a quarter at grandmaster.
  { needs: 0, low: 200, high: -200, deep: false, what: [NOTHING] },
];
const FOOTWEAR: Readonly<Record<string, number>> = {
  boots: 0x170b,
  shoes: 0x170f,
  sandals: 0x170d,
  'thigh boots': 0x1711,
};
/** What lava gives up, by the same reckoning: from a skill, between two points of it. */
const LAVA_FINDS: readonly { needs: number; low: number; high: number; what: readonly string[] }[] =
  [
    { needs: 0, low: 80, high: 333, what: ['stone footwear'] },
    { needs: 80, low: 80, high: 333, what: ['cracked lava rock east', 'cracked lava rock south'] },
    { needs: 85, low: 80, high: 333, what: ['stone paver'] },
    { needs: 80, low: 80, high: 4080, what: ['searing weapon'] },
  ];
/** What a wreck gives up: body parts, bones, paintings, pillows, shells, hats, odds and ends. */
const WRECKAGE: readonly (readonly number[])[] = [
  [0x1cdd, 0x1ce5, 0x1ce0, 0x1ce8, 0x1ce1, 0x1ce9, 0x1ce2, 0x1cec],
  [
    0x1ae0, 0x1ae1, 0x1ae2, 0x1ae3, 0x1ae4, 0x1b09, 0x1b0a, 0x1b0b, 0x1b0c, 0x1b0d, 0x1b0e, 0x1b0f,
    0x1b10, 0x1b15, 0x1b16,
  ],
  Array.from({ length: 10 }, (_, i) => 0x0e9f + i),
  Array.from({ length: 11 }, (_, i) => 0x13a4 + i),
  Array.from({ length: 9 }, (_, i) => 0x0fc4 + i),
  [0x1544, 0x171b], // a skull cap, a tricorne hat
  [0x1eb5, 0x0a2a, 0x0c1f, 0x1047, 0x1048, 0x1eb1, 0x1eb2, 0x1eb3, 0x1eb4],
];
/** High Seas' wreckage: fish heads (the first three), oars, unfinished drawers and legs. */
const HIGH_SEAS_WRECKAGE = [0x1e19, 0x1e1a, 0x1e1b, 0x1e2a, 0x1e2b, 0x1e71, 0x1e7a, 0x1e75];
/** The SOS's own artifacts and decorations, from High Seas. */
const SOS_ARTIFACTS = [
  'antique wedding dress',
  'kelp woven leggings',
  'runed driftwood bow',
  'valkyrie armor',
];
const SOS_DECOR = ['grape vine', 'large fishing net'];
/** The ancient wrecks' names, from Endless Journey (Publish 106). */
const WRECK_NAMES = [
  'The Beast',
  'The Crown Jewel',
  "The Dragon's Breath",
  'The Excellencia',
  'The Golden Ankh',
  'The HMS Cape',
  'The Mustang',
  'The Nymphet',
  'The Spartan',
  'The Scaly Eel',
  'The Silver Hart',
  'The Vengeance Bay Ghost Ship',
  "The Poseidon's Fury",
  'The Lusty Wench',
  'The Empire',
  'The Ararat',
  'The Rogue',
  'The Arabella',
];
/** The barnacle encrusted chest an ancient SOS may come up in, from Endless Journey. */
const BARNACLED_CHEST = 0xa30a;
const BIG_GEMS = [
  'blue diamond',
  'fire ruby',
  'brilliant amber',
  'perfect emerald',
  'dark sapphire',
  'turquoise',
  'ecru citrine',
  'white pearl',
];
const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
/** The Lost Lands, beside Britannia on Felucca and Trammel. */
const inLostLands = (x: number, y: number): boolean =>
  x >= 5120 && y >= 2304 && x < 6144 && y < 4096;
/** Gravewater Lake, in Malas. */
const inGravewater = (map: number, x: number, y: number): boolean =>
  map === MALAS &&
  ((x >= 1440 && x <= 1863 && y >= 1527 && y <= 1746) ||
    (x >= 1381 && x <= 1596 && y >= 1565 && y <= 1789));

export interface Fishing {
  begin(by: Being, pole: Thing): void;
  /**
   * Casts a pole at a spot picked for it, as its cursor does, with the same checks (a pole in the
   * pack, not already fishing, not riding, near enough water with fish in it): true when a cast was
   * begun, false when it was refused and they were told why. For a system that aims the pole
   * itself (a shard's own).
   */
  castAt(by: Being, pole: Thing, picked: Picked): boolean;
  /** The cast someone last began by answering their own cursor (not one a system aimed), taken so that it is told once: the pole, the spot, where they stood, and when. Nothing if none since. */
  takeCursorStroke(
    by: Being,
  ): { tool: number; spot: Spot; stood: Spot & { map: number }; at: number } | undefined;
  /** Whether a thing is a fishing pole: one of the poles that fish as any pole does. */
  isPole(thing: Thing): boolean;
  isDeepWater(at: { map: number; x: number; y: number }): boolean;
  useNet(net: Thing, by: Being): void;
  openBottle(bottle: Thing, by: Being): void;
  readSos(sos: Thing, by: Being): void;
  eatMagicFish(fish: Thing, by: Being): void;
  sextant(by: Being): void;
  /** Sextant co-ordinates of a spot, as the client's maps give them. */
  coordinates(at: { map: number; x: number; y: number }): string | undefined;
  /** From High Seas: what of the waters' own fish bites (a rare fish's or a common one's key), for a pole or a lobster trap. */
  rareFor(
    fisher: { fishing: number; map: number; x: number; y: number },
    how: {
      trap?: boolean;
      bait?: string;
      enhanced?: boolean;
      bump?: number;
      lavaOnly?: boolean;
      attire?: number;
      /** A fish school found with the magical fish finder (game/features/void-pool/index.ts): the rare fish's chance ten times over. */
      school?: boolean;
    },
  ): string | undefined;
}

const SOS_WINDOW = windowKind(0x7d46, import.meta.url, 'an SOS');

/** An SOS read: the passenger's words, and the ship's last place by sextant. */
const sosSheet = (where: string) =>
  window<'okay'>(
    { title: 'A message', width: 350, kind: SOS_WINDOW, gap: 'm' },
    text(
      'This is a message hastily scribbled by a passenger aboard a sinking ship. While it is probably too late to save the passengers and crew, perhaps some treasure went down with the ship! The message gives the ship’s last known sextant co-ordinates.',
      { wrap: true },
    ),
    text(where, { tone: 'heading' }),
    row({ justify: 'end', width: 'grow' }, button('okay', { look: 'okay', label: 'Okay' })),
  );

previews(
  'sos message',
  {
    'a place at sea': () => sosSheet("12o 30'N, 45o 10'W"),
    'the place lost': () => sosSheet('?????'),
  },
  { description: 'An SOS taken from a message in a bottle, read.', file: import.meta.url },
);

export default system(
  'fishing',
  ({ engine, shard, provide, use, after, onDeath }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    /** A creature of the sea, made where it is said (on the water, where nothing stands). */
    const atSea = (kind: string, at: { map: number; x: number; y: number; z: number }) =>
      engine.makeCreature(kind.toLowerCase().replaceAll(' ', ''), at, 10);
    const sea = (): SeaFishing | undefined => use<SeaFishing>('sea-fishing');
    const banks = new Map<string, { left: number; refillAt: number }>();
    const bankAt = (at: {
      map: number;
      x: number;
      y: number;
    }): { left: number; refillAt: number } => {
      const key = `${at.map}:${Math.floor(at.x / 8)}:${Math.floor(at.y / 8)}`;
      let bank = banks.get(key);
      if (!bank || engine.now() >= bank.refillAt)
        banks.set(
          key,
          (bank = { left: 5 + random(11), refillAt: engine.now() + (10 + random(11)) * 60 }),
        );
      return bank;
    };

    const isWater = (at: { map: number; x: number; y: number }): boolean => {
      const ground = engine.groundAt(at);
      return (
        !!ground &&
        (within(LAND_WATER, ground.land) || ground.fixtures.some((id) => within(STATIC_WATER, id)))
      );
    };
    const isLava = (at: { map: number; x: number; y: number }): boolean => {
      const ground = engine.groundAt(at);
      return (
        !!ground &&
        (within(LAVA_LAND, ground.land) || ground.fixtures.some((id) => within(LAVA_FIXTURES, id)))
      );
    };
    /** Deep water: the sea floor itself is water. */
    const floorIsWater = (map: number, x: number, y: number): boolean => {
      const ground = engine.groundAt({ map, x, y });
      return !!ground && within(LAND_WATER, ground.land);
    };
    /** Deep water, where the nets, maps, bottles and big fish are: the sea's own floor in Felucca, Trammel and the Tokuno Islands. */
    const isDeepWater = (at: { map: number; x: number; y: number }): boolean =>
      (at.map === FELUCCA || at.map === TRAMMEL || at.map === TOKUNO) &&
      floorIsWater(at.map, at.x, at.y);
    /** Open sea for twenty-five tiles about, as a net or a wreck needs. */
    const openSea = (map: number, x: number, y: number): boolean => {
      if (!floorIsWater(map, x, y)) return false;
      for (let offset = 5; offset <= 25; offset += 5) {
        for (const [dx, dy] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const)
          if (!floorIsWater(map, x + dx * offset, y + dy * offset)) return false;
      }
      return true;
    };

    // ---- the waters' own fish (High Seas) ------------------------------------------------

    /** A dungeon's waters: a dungeon of the regions (Mondain's Legacy's too), or Wind. */
    const inDungeon = (at: { map: number; x: number; y: number }): boolean => {
      const place = engine.placeAt(at);
      return place?.kind === 'dungeon' || place?.type === 'mondain' || place?.name === 'Wind';
    };
    const inWaters = (where: Waters, at: { map: number; x: number; y: number }): boolean => {
      if ('map' in where) return at.map === where.map;
      if ('place' in where) return engine.inPlace(where.place, at);
      if ('gravewater' in where) return inGravewater(at.map, at.x, at.y);
      const britannia = at.map === FELUCCA || at.map === TRAMMEL;
      if ('t2a' in where) return britannia && inLostLands(at.x, at.y);
      return britannia && !inLostLands(at.x, at.y);
    };

    function rareFor(
      fisher: { fishing: number; map: number; x: number; y: number },
      how: {
        trap?: boolean;
        bait?: string;
        enhanced?: boolean;
        bump?: number;
        lavaOnly?: boolean;
        attire?: number;
        school?: boolean;
      },
    ): string | undefined {
      if (!hs()) return undefined;
      const at = { map: fisher.map, x: fisher.x, y: fisher.y };
      const dungeon = inDungeon(at);
      const deep = openSea(at.map, at.x, at.y) && !dungeon;
      // What the bait is for is tried first.
      const order: RareFish[] = [
        ...RARE_FISH.filter((fish) => fish.key === how.bait),
        ...RARE_FISH.filter((fish) => fish.key !== how.bait),
      ];
      for (const fish of order) {
        if ((fish.deep && !deep) || fisher.fishing < fish.skill) continue;
        if (fish.crustacean !== (how.trap === true)) continue;
        if (!inWaters(fish.where, at)) continue;
        const strength =
          fish.key === how.bait ? (how.enhanced ? 3 : 2) + (how.attire ?? 0) / 100 : 1;
        const base = (fish.legendary ? LEGENDARY_CHANCE : RARE_CHANCE) * (how.school ? 10 : 1);
        const chance = (base + (how.bump ?? 0)) * strength;
        if (chance > Math.random()) return fish.key;
      }
      if (how.lavaOnly) return undefined;
      // Otherwise the waters' common fish, by skill.
      if (fisher.fishing / 121.5 < Math.random()) return undefined;
      if (how.trap) return fisher.fishing >= 50 ? pick(TRAP_CATCH).key : undefined;
      if (dungeon && fisher.fishing >= 106) return pick(DUNGEON_FISH).key;
      if (deep && fisher.fishing >= 80) return pick(DEEP_FISH).key;
      if (!deep && !dungeon && fisher.fishing >= 50) return pick(SHORE_FISH).key;
      return undefined;
    }

    /** What worn things add to bait, in a hundred (a fisherman's attire, `baitBonus`); a whole set its own total in place of its pieces' (the Fisherman's fifty). */
    const attire = (by: Being): number => {
      const whole = new Set<string>();
      let sum = 0;
      for (const { thing } of by.worn()) {
        const set =
          typeof thing.data['itemSet'] === 'string'
            ? ITEM_SET.get(thing.data['itemSet'])
            : undefined;
        if (set?.baitBonus !== undefined && thing.data['setWhole'] === true) {
          if (!whole.has(set.key)) sum += set.baitBonus;
          whole.add(set.key);
        } else if (typeof thing.data['baitBonus'] === 'number') sum += thing.data['baitBonus'];
      }
      return sum;
    };

    // ---- fishing ------------------------------------------------------------------------

    /** Whether someone may fish with a pole now: false, and they are told why, if not. */
    function ready(by: Being, pole: Thing): boolean {
      if (by.dead) return (by.tell('You cannot do that while dead.'), false);
      if (!pole.holder?.is(by)) return (by.tellCliloc(1042001), false); // That must be in your pack for you to use it.
      if (by.data['fishing']) return (by.tellCliloc(500972), false); // You are already fishing.
      // Nobody fishes from the saddle, nor a gargoyle in the air (Stygian Abyss).
      if (by.flying || by.worn().some(({ layer }) => layer === MOUNT))
        return (by.tellCliloc(500971), false); // You can't fish while riding!
      return true;
    }

    /** The cast each last began from their own cursor, until taken (takeCursorStroke). */
    const cursorCasts = new Map<
      number,
      { tool: number; spot: Spot; stood: Spot & { map: number }; at: number }
    >();

    function begin(by: Being, pole: Thing): void {
      if (!ready(by, pole)) return;
      by.tellCliloc(500974); // What water do you want to fish in?
      by.pickThen(
        (picked) => {
          if (picked && castAt(by, pole, picked) && picked.spot) {
            const cast = {
              tool: pole.serial,
              spot: picked.spot,
              stood: { map: by.map, x: by.x, y: by.y },
              at: engine.now(),
            };
            cursorCasts.set(by.serial, cast);
            // Kept only for the moment it is asked after, so none pile up.
            after(1, () => {
              if (cursorCasts.get(by.serial) === cast) cursorCasts.delete(by.serial);
            });
          }
        },
        undefined,
        { ground: true },
      );
    }

    /** A pole cast at a spot: what its cursor does once answered. True when the cast was begun. */
    function castAt(by: Being, pole: Thing, picked: Picked): boolean {
      const spot = picked.spot;
      if (!spot || !ready(by, pole)) return false;
      const at = { map: by.map, x: spot.x, y: spot.y };
      if (by.distanceTo(at) > RANGE) return (by.tellCliloc(500976), false); // You need to be closer to the water to fish!
      const lava = hs() && sea()?.poleOf(pole).hook === 'lava' && isLava(at);
      if (!lava && !isWater(at)) return (by.tellCliloc(500978), false); // You need water to fish in!
      if (!lava && bankAt(at).left <= 0 && !sosNear(by)) return (by.tellCliloc(503172), false); // The fish don't seem to be biting here.
      by.data['fishing'] = true;
      by.animate(12);
      after(1.5, () => {
        if (engine.era.atLeast('ml') && !by.gone) by.reveal();
        if (lava) engine.sparkle({ ...at, z: spot.z ?? 0 }, 0x1a75, 0x60a);
        else engine.sparkle({ ...at, z: spot.z ?? -5 }, 0x352d, 0x364);
      });
      after(SECONDS, () => {
        delete by.data['fishing'];
        if (by.gone || by.dead || !pole.exists || !pole.holder?.is(by)) return;
        if (by.map !== at.map || by.distanceTo(at) > RANGE) return by.tellCliloc(500976);
        if (lava) lavaCatch(by, pole, at);
        else catchAt(by, at, pole);
        if (engine.era.atLeast('ml')) by.reveal();
      });
      return true;
    }

    /** An SOS in the pack whose wreck is within sixty tiles. */
    const sosNear = (by: Being): Thing | undefined =>
      (by.pack?.contents() ?? []).find((thing) => {
        const target = thing.data['target'] as { map: number; x: number; y: number } | undefined;
        return (
          thing.kind === 'sos' &&
          target !== undefined &&
          target.map === by.map &&
          (by.map === FELUCCA || by.map === TRAMMEL) &&
          by.distanceTo(target) <= 60
        );
      });

    function catchAt(by: Being, at: { map: number; x: number; y: number }, pole?: Thing): void {
      const bank = bankAt(at);
      const wreck = sosNear(by);
      if (bank.left <= 0 && !wreck) return by.tellCliloc(503172);
      // A quest may want what is fished up in place of a fish: the Collector's rainbow pearls.
      if (use<Quests>('quests')?.gather(by, { what: 'fish', at })) return;
      // And Stygian Abyss's Underworld quests' red herring and mud puppy (game/quests/sa-quests.ts).
      if (
        use<{ fished(by: Being, at: { map: number; x: number; y: number; z?: number }): boolean }>(
          'sa-quests',
        )?.fished(by, { ...at, z: by.z })
      )
        return;
      const state = pole && hs() ? sea()?.poleOf(pole) : undefined;
      // Charybdis's bait, where the Oracle of the Sea showed her (game/creatures/sea-bosses.ts).
      if (
        pole &&
        state?.bait === 'charybdis' &&
        use<{ baited(by: Being, at: { map: number; x: number; y: number }, pole: Thing): boolean }>(
          'sea-bosses',
        )?.baited(by, at, pole)
      )
        return;
      // A quest's special SOS needs no skill to fish its chest up ("No fishing skill is needed").
      const questWreck = typeof wreck?.data['chestAlso'] === 'string';
      if (!questWreck && !by.checkSkill('Fishing', by.skill('Fishing') / 120) && !by.isStaff) {
        if (pole) sea()?.usedPole(pole, by, false);
        return by.tellCliloc(503171); // You fish a while, but fail to catch anything.
      }
      bank.left--;
      if (pole) sea()?.usedPole(pole, by, true);
      // From Endless Journey, while the Treasures of Khaldun run, a Caddellite pole in the Lost Lands catches Caddellite infused fish,
      // with now and then a rough meteorite (game/features/treasures-of-khaldun/index.ts).
      const khaldun = use<{
        harvestInfusion(by: Being, tool: Thing | undefined): string | undefined;
        harvested(by: Being, tool: Thing | undefined, how: 'fishing'): void;
      }>('treasures-of-khaldun');
      const infused = khaldun?.harvestInfusion(by, pole);
      if (infused !== undefined) khaldun?.harvested(by, pole, 'fishing');
      if (wreck) return fromWreck(by, wreck, state?.hook === 'dredging');
      bonus(by);
      // From High Seas the waters' own fish: a rare one is never anything else.
      const special = hs()
        ? rareFor(
            { fishing: by.skill('Fishing'), ...at },
            {
              ...(state?.bait ? { bait: state.bait } : {}),
              enhanced: state?.enhanced === true,
              attire: attire(by),
              // From High Seas' Publish 76, a fish school the magical fish finder shows (game/features/void-pool/index.ts).
              school: use<{ schoolFor(by: Being): boolean }>('void-pool')?.schoolFor(by) === true,
            },
          )
        : undefined;
      const rare = RARE_FISH.find((fish) => fish.key === special);
      if (rare) return giveRare(by, rare, at);
      const what = mutation(by, at, state?.hook === 'junk proof');
      if (what === NOTHING) {
        bank.left++;
        return by.tellCliloc(503171); // You fish a while, but fail to catch anything.
      }
      if (
        what === 'special fishing net' ||
        what === 'treasure map' ||
        what === 'message in a bottle'
      )
        return onSerpent(by, what, at);
      if (what === 'big fish') {
        const fish = by.drop('big fish', 1);
        fish?.set(
          'weight',
          Math.max(20, Math.trunc(225 * ((100 - Math.trunc(Math.sqrt(random(10001)))) / 100))),
        );
        fish?.set('fisher', by.name);
        fish?.setHue(Math.random() < 0.5 ? 0x847 : 0x58c);
        return by.tellCliloc(1042635); // Your fishing pole bends as you pull a big fish from the depths!
      }
      if (what && what in FOOTWEAR) {
        const footwear = by.give(FOOTWEAR[what]!, 1) ?? by.drop(FOOTWEAR[what]!, 1);
        if (footwear) footwear.setHue(0);
        return by.tellCliloc(1008124, undefined, { args: what }); // You pull out an item : ~1_ITEM~
      }
      if (what) {
        const fish = by.give(what, 1) ?? by.drop(what, 1);
        void fish;
        return by.tellCliloc(1008124, undefined, { args: what });
      }
      if (special) {
        const made = by.give(special, 1) ?? by.drop(special, 1);
        if (!made) return;
        if (infused !== undefined) made.setInfused(infused);
        by.refreshStatus();
        by.tellCliloc(1043297, undefined, { args: `#${String(made.data['cliloc'] ?? '')}` }); // You pull out ~1_ITEM~
        engine.announce('resource.gathered', {
          ...engine.describe(by),
          what: special,
          graphic: made.graphic,
          amount: 1,
        });
        return;
      }
      const graphic = pick(FISH);
      if (!by.pack?.fits(graphic, 1)) return by.tellCliloc(503176); // You do not have room in your backpack for a fish.
      by.pack.add(graphic, 1, infused !== undefined ? { infused } : undefined);
      by.refreshStatus();
      by.tellCliloc(1008124, undefined, { args: 'a fish' });
      engine.announce('resource.gathered', {
        ...engine.describe(by),
        what: 'fish',
        graphic,
        amount: 1,
      });
    }

    /** A rare or legendary fish: its fisher's, dated, of one to two hundred stones. */
    function giveRare(by: Being, rare: RareFish, at: { map: number; x: number; y: number }): void {
      const fish = by.give(rare.key, 1) ?? by.drop(rare.key, 1);
      if (!fish) return;
      const weight = Math.max(1, 200 - Math.trunc(Math.sqrt(random(40001))));
      fish.set('weight', weight);
      fish.set('fisher', by.name);
      fish.set('caught', Date.now());
      by.refreshStatus();
      by.tellCliloc(1043297, undefined, { args: 'a rare fish' });
      engine.announce('fishing.rare', {
        ...engine.describe(by),
        fish: rare.key,
        legendary: rare.legendary,
        weight,
        ...at,
      });
    }

    /** What a skilled fisher finds besides, from Mondain's Legacy: a white pearl, and from Stygian Abyss delicate scales. */
    function bonus(by: Being): void {
      if (!engine.era.atLeast('ml') || by.baseSkill('Fishing') < 80) return;
      const roll = Math.random() * 100;
      const found =
        roll < 1
          ? (['white pearl', 1072597] as const)
          : roll < 3 && engine.era.atLeast('sa')
            ? (['delicate scales', 1113764] as const)
            : undefined;
      if (!found) return;
      const made = by.give(found[0], 1) ?? by.drop(found[0], 1);
      if (made) by.tellCliloc(found[1]);
    }

    /** What else than a fish comes up: each in turn, by skill, as long as the water is deep enough. */
    function mutation(
      by: Being,
      at: { map: number; x: number; y: number },
      junkProof = false,
    ): string | undefined {
      const deep = isDeepWater(at);
      const skill = by.skill('Fishing');
      // Who may is by what they have learnt; how often, by their skill with all that adds to it.
      const learnt = by.baseSkill('Fishing');
      for (const entry of MUTATIONS) {
        if (entry.deep && !deep) continue;
        if (learnt < entry.needs) continue;
        // A junk proof hook keeps footwear off the line four times in five.
        if (junkProof && entry.what.includes('boots') && Math.random() < 0.8) continue;
        if ((skill - entry.low) / (entry.high - entry.low) > Math.random()) return pick(entry.what);
      }
      return undefined;
    }

    // ---- lava fishing (High Seas) ----------------------------------------------------------

    function lavaCatch(by: Being, pole: Thing, at: { map: number; x: number; y: number }): void {
      const skill = Math.min(120, by.skill('Fishing'));
      let found: string | undefined;
      if (by.checkSkill('Fishing', skill / 120) || by.isStaff) {
        for (const entry of LAVA_FINDS) {
          if (by.baseSkill('Fishing') < entry.needs) continue;
          let chance = (skill - entry.low) / (entry.high - entry.low);
          if (at.map === FELUCCA) chance *= 1.5;
          if (chance > Math.random()) {
            found = pick(entry.what);
            break;
          }
        }
        const state = sea()?.poleOf(pole);
        if (!found)
          found = rareFor(
            { fishing: by.skill('Fishing'), ...at },
            {
              ...(state?.bait ? { bait: state.bait } : {}),
              enhanced: state?.enhanced === true,
              lavaOnly: true,
              attire: attire(by),
            },
          );
      }
      if (!found) {
        by.tellCliloc(503171); // You fish a while, but fail to catch anything.
        // The hook wears out as they fail, the more often the less skilled.
        if (0.5 / (by.skill('Fishing') / 50) > Math.random()) sea()?.usedPole(pole, by, false);
        return;
      }
      sea()?.usedPole(pole, by, true);
      const rare = RARE_FISH.find((fish) => fish.key === found);
      if (rare) return giveRare(by, rare, at);
      if (found === 'searing weapon') {
        const weapon = randomWeapon(by);
        if (weapon) {
          sea()?.makeSearing(weapon);
          by.tell('You have pulled out an item : mysterious weapon');
        }
        return;
      }
      const made = by.give(found, 1) ?? by.drop(found, 1);
      if (made) by.tellCliloc(1008124, undefined, { args: made.name }); // You pull out an item : ~1_ITEM~
    }

    /** A weapon of the game's own, at random, in someone's pack. */
    function randomWeapon(by: Being): Thing | undefined {
      const { weapons } = engine.armsGraphics();
      if (weapons.length === 0) return undefined;
      return by.give(pick(weapons), 1) ?? by.drop(pick(weapons), 1);
    }

    /** A sea creature's pack, which it is given if it has none: what it holds is found in its body. */
    function packOf(creature: Being): Thing | undefined {
      if (creature.pack) return creature.pack;
      const { map, x, y, z } = creature;
      const pack = shard.create(BACKPACK, { map, x, y, z });
      if (!pack || creature.putOn(pack, client.layers.backpack)) return pack;
      pack.remove();
      return undefined;
    }

    // What a fished-up serpent carried goes into its body.
    onDeath((victim, _killer, corpse) => {
      if (!corpse || victim.data['fishedUp'] !== true) return;
      for (const thing of victim.pack?.contents() ?? []) thing.putIn(corpse);
    });

    /** "Uh oh! That doesn't look like a fish!": a sea serpent rises, carrying the catch. */
    function onSerpent(by: Being, what: string, at: { map: number; x: number; y: number }): void {
      let spot = { x: by.x, y: by.y };
      for (let i = 0; i < 20; i++) {
        const [x, y] = [by.x - 10 + random(21), by.y - 10 + random(21)];
        if (floorIsWater(by.map, x, y) && !engine.houseAt({ map: by.map, x, y })) {
          spot = { x, y };
          break;
        }
      }
      const serpent = atSea(Math.random() < 0.25 ? 'deep sea serpent' : 'sea serpent', {
        map: by.map,
        ...spot,
        z: -5,
      });
      if (!serpent) return;
      serpent.setHome(serpent, 10);
      serpent.data['fishedUp'] = true;
      const pack = packOf(serpent);
      if (pack) {
        if (what === 'treasure map')
          use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
            'treasure-maps',
          )?.make(pack, 1, at.map === FELUCCA ? FELUCCA : TRAMMEL);
        else if (what === 'message in a bottle') pack.add('message in a bottle', 1);
        else pack.add('special fishing net', 1);
        const bottle = pack.contents().find((thing) => thing.kind === 'message in a bottle');
        bottle?.set('facet', at.map === FELUCCA ? FELUCCA : TRAMMEL);
      }
      by.tellCliloc(503170); // Uh oh! That doesn't look like a fish!
    }

    // ---- wrecks -----------------------------------------------------------------------

    /**
     * From Endless Journey (Publish 106), an ancient SOS's wreck has a name,
     * which what is recovered from it takes ("Ancient SoS chests take the
     * shipwreck's name, as other salvage does"): one of the eighteen ships
     * a shipwreck may be, kept on the SOS.
     */
    function wreckOf(sos: Thing): string | undefined {
      if (!engine.era.atLeast('ej') || Number(sos.data['level'] ?? 1) < 4) return undefined;
      const kept = sos.data['shipwreck'];
      if (typeof kept === 'string') return kept;
      const name = pick(WRECK_NAMES);
      sos.set('shipwreck', name);
      return name;
    }
    /**
     * The chest a wreck comes up in. From Endless Journey (Publish 106: "Level 1 gives a Rusty Chest,
     * Level 2 a Legacy Wood/Metal Chest, Level 3 a Gold Chest", an ancient one "a Legacy White Wood/Metal
     * Chest or a Barnacle Encrusted Chest", a third of the time the barnacled one); before it a wooden or metal
     * chest.
     */
    function wreckChest(level: number): number {
      const legacy = Math.random() < 0.5 ? 0x0e41 : 0x0e43;
      if (!engine.era.atLeast('ej')) return Math.random() < 0.5 ? 0x0e41 : 0x0e42;
      if (level <= 1) return 0xa306;
      if (level === 2) return legacy;
      if (level === 3) return 0xa308;
      return Math.random() < 0.33 ? BARNACLED_CHEST : legacy;
    }
    const recovered = (wreck: string | undefined): string =>
      wreck ? `(Recovered from the Shipwreck of ${wreck})` : '(Recovered from a shipwreck)';

    function fromWreck(by: Being, sos: Thing, dredging = false): void {
      const also = sos.data['chestAlso'];
      const wreck = wreckOf(sos);
      // A quest's special SOS comes up with its chest at once.
      const roll = typeof also === 'string' ? 16 : random(hs() ? 17 : 16);
      let graphic: number | undefined;
      if (roll < 14) graphic = pick(WRECKAGE[Math.floor(roll / 2)]!);
      else if (roll === 14 && hs()) {
        const chance = Math.random();
        if (chance < 0.05) {
          const bikini =
            by.give('yellow polka dot bikini', 1) ?? by.drop('yellow polka dot bikini', 1);
          return by.tellCliloc(1008124, undefined, { args: bikini?.clientName ?? 'something' });
        }
        graphic =
          chance < 0.25 ? HIGH_SEAS_WRECKAGE[3 + random(5)]! : HIGH_SEAS_WRECKAGE[random(3)]!;
      }
      if (graphic !== undefined) {
        const found = by.give(graphic, 1) ?? by.drop(graphic, 1);
        found?.set('shipwrecked', true);
        // A dredging hook brings it up covered in barnacles.
        if (dredging) found?.set('barnacles', true);
        if (wreck) found?.set('shipwreck', wreck);
        found?.rename(
          dredging
            ? `barnacle covered ${found.clientName} ${recovered(wreck)}`
            : `${found.clientName} ${recovered(wreck)}`,
        );
        return by.tellCliloc(1008124, undefined, { args: found?.clientName ?? 'something' });
      }
      // The wreck's chest: one time in a hundred a ship's strongbox, otherwise a metal or wooden chest.
      const level = Math.max(1, Math.min(4, Number(sos.data['level'] ?? 1)));
      const ancient = level >= 4 && engine.era.atLeast('aos');
      const strongbox = Math.random() < 0.01;
      const facet = by.map === FELUCCA ? FELUCCA : TRAMMEL;
      let chest: Thing | undefined;
      if (strongbox && hs()) {
        chest = by.drop('ships strongbox', 1);
        if (!chest) return;
        if (level >= 4) chest.setHue(0x481);
        stockStrongbox(chest, level);
      } else {
        chest = by.drop(strongbox ? 0x0e7c : wreckChest(level), 1);
        if (!chest) return;
        if (level >= 4 && chest.graphic !== BARNACLED_CHEST) chest.setHue(0x481);
        use<{ fill(chest: Thing, level: number, finder: Being): void }>('treasure-maps')?.fill(
          chest,
          level,
          by,
        );
        if (hs()) sosExtras(chest, level, facet);
      }
      chest.add(ancient ? 'fabled fishing net' : 'special fishing net', 1);
      // From Endless Journey (Publish 106), an ancient SOS's chest holds live rock and one or two ancient aquarium nets.
      if (ancient && engine.era.atLeast('ej')) {
        chest.add('live rock', 1);
        for (let i = 1 + random(2); i > 0; i--)
          chest.add('ancient aquarium fishing net', 1, { apart: true });
      }
      if (typeof also === 'string') chest.add(also, 1);
      chest.set('shipwrecked', true);
      if (wreck) chest.set('shipwreck', wreck);
      chest.rename(`${strongbox && hs() ? "a ship's strongbox" : 'a chest'} ${recovered(wreck)}`);
      sos.remove();
      engine.announce('fishing.wreck', {
        ...engine.describe(by),
        level,
        strongbox: strongbox && hs(),
      });
      by.tellCliloc(503175); // You pull up a heavy chest from the depths of the ocean!
    }

    /** What an SOS's chest holds besides, from Publish 68.3: 10,000 gold a level, and its finds. */
    function sosExtras(chest: Thing, level: number, facet: number): void {
      // A chest of a level holds 5,000 gold a level already.
      chest.add('gold', level * 5000);
      if (0.004 * level > Math.random()) {
        const pack = chest.add(0x0e75, 1, { apart: true });
        pack?.setHue(1278);
        pack?.add(pick(SOS_ARTIFACTS), 1);
      }
      if (0.006 * level > Math.random()) chest.add(pick(SOS_DECOR), 1);
      else if (0.009 * level > Math.random())
        use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
          'treasure-maps',
        )?.make(chest, level + random(Math.min(7, level + 1) - level + 1), facet);
    }

    /** A ship's strongbox's own (Publish 68.3): 10,000 gold, twenty gems and five to nine fine gems a level, and gold or copper ingots. */
    function stockStrongbox(box: Thing, level: number): void {
      box.add('gold', 10000 * level);
      for (let i = 0; i < level * 20; i++) box.add(pick(GEMS), 1);
      const fine = level * 5 + random(5);
      for (let i = 0; i < fine; i++) box.add(pick(BIG_GEMS), 1);
      box.add(ingotKind(Math.random() < 0.5 ? 'gold' : 'copper'), level * 100);
      // Armor Refinement's components (Publish 81), as a treasure chest of its level has them (game/crafting/armour-refinement.ts).
      use<{ roll(into: Thing, rolls: number, chance: number): boolean }>('armour-refinement')?.roll(
        box,
        2 + (level >= 5 ? level - 2 : 0),
        0.1,
      );
    }

    // ---- the special net -------------------------------------------------------------

    function useNet(net: Thing, by: Being): void {
      if (net.data['inUse']) return;
      if (!net.holder?.is(by)) return by.tellCliloc(1042001);
      by.tellCliloc(1010484); // Where do you wish to use the net?
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !net.exists || net.data['inUse']) return;
          const at = { map: by.map, x: spot.x, y: spot.y };
          if (by.distanceTo(at) > 6) return by.tellCliloc(500976);
          if (!openSea(at.map, at.x, at.y)) return by.tellCliloc(1010485); // You can only use this net in deep water!
          net.set('inUse', true);
          net.place({ ...at, z: spot.z ?? -5 });
          net.setFixed(true);
          by.animate(12);
          engine.sparkle({ ...at, z: spot.z ?? -5 }, 0x352d, 0x364);
          by.tellCliloc(1010487); // You plunge the net into the sea...
          for (let i = 1; i <= 7; i++)
            after(1 + i * 1.25, () =>
              engine.sparkle(
                { map: at.map, x: at.x + random(3) - 1, y: at.y + random(3) - 1, z: spot.z ?? -5 },
                0x352d,
                0x364,
              ),
            );
          after(1 + 14 * 1.25, () => {
            by.reveal();
            const fabled = net.kind === 'fabled fishing net';
            const placeNear = (): { x: number; y: number } => {
              for (let j = 0; j < 20; j++) {
                const [x, y] = [at.x - 2 + random(5), at.y - 2 + random(5)];
                if (floorIsWater(at.map, x, y)) return { x, y };
              }
              return { x: at.x, y: at.y };
            };
            // A fabled net draws up a leviathan, or from High Seas one time in eight Osiredon (game/creatures/sea-bosses.ts).
            if (fabled) {
              const osiredon =
                hs() &&
                Math.random() < 0.125 &&
                use<{
                  raiseOsiredon(
                    at: { map: number; x: number; y: number; z: number },
                    by: Being,
                  ): boolean;
                }>('sea-bosses')?.raiseOsiredon(
                  { map: at.map, ...placeNear(), z: spot.z ?? -5 },
                  by,
                );
              if (!osiredon) {
                const leviathan = atSea('leviathan', {
                  map: at.map,
                  ...placeNear(),
                  z: spot.z ?? -5,
                });
                // Whoever raised it may be given one of its artifacts as it dies (monsters/sea/_sea-creatures.ts).
                if (leviathan) leviathan.data['fisher'] = by.serial;
                if (leviathan && !by.dead && !by.gone) leviathan.attack(by);
              }
            }
            const count =
              3 + random(4) + (net.hue !== 0x8a0 ? 1 + random(2) : 0) + (fabled ? 4 : 0);
            for (let i = 0; i < count; i++) {
              const kind = pick(['sea serpent', 'deep sea serpent', 'water elemental', 'kraken']);
              const spawn = atSea(kind, { map: at.map, ...placeNear(), z: spot.z ?? -5 });
              if (!spawn) continue;
              // A kraken may carry a bottle, whose message is of the facet the net was cast on.
              if (kind === 'kraken' && Math.random() > 0.35)
                spawn.pack
                  ?.add('message in a bottle', 1)
                  ?.set('facet', at.map === FELUCCA ? FELUCCA : TRAMMEL);
              if (!by.dead && !by.gone) spawn.attack(by);
            }
            net.remove();
          });
        },
        undefined,
        { ground: true },
      );
    }

    // ---- bottles and SOS ----------------------------------------------------------------

    /** A level for a bottle: one to three, and from Age of Shadows on one time in twenty-five an ancient one. */
    const bottleLevel = (): number =>
      engine.era.atLeast('aos') && random(25) === 9 ? 4 : 1 + random(3);

    function openBottle(bottle: Thing, by: Being): void {
      if (!bottle.holder?.is(by) || !by.pack) return by.tellCliloc(1042001);
      // One that names no facet is of Trammel, but in the Second Age, which has only Felucca.
      const facet =
        !engine.era.atLeast('uor') || bottle.data['facet'] === FELUCCA ? FELUCCA : TRAMMEL;
      const level = typeof bottle.data['level'] === 'number' ? bottle.data['level'] : bottleLevel();
      let target: { map: number; x: number; y: number } | undefined;
      for (let i = 0; i < 50 && !target; i++) {
        const [x, y] = [random(5120), random(4096)];
        if (openSea(facet, x, y)) target = { map: facet, x, y };
      }
      // A quest's special bottle (the Myrmidex Threat's captain's, Time of Legends) passes its wreck's thing and its line on.
      const also = bottle.data['chestAlso'];
      const lore = bottle.data['loreLine'];
      bottle.remove();
      const sos = by.give('sos', 1);
      if (!sos) return;
      sos.set('level', level);
      sos.set('target', target ?? { map: facet, x: 0, y: 0 });
      if (typeof also === 'string') sos.set('chestAlso', also);
      if (lore !== undefined) sos.set('loreLine', lore);
      if (level >= 4) sos.setHue(0x481);
      by.tellCliloc(501891); // You extract the message from the bottle.
    }

    function readSos(sos: Thing, by: Being): void {
      if (!sos.holder?.is(by)) return by.tellCliloc(1042001);
      const target = sos.data['target'] as { map: number; x: number; y: number } | undefined;
      const where = target ? (coordinates(target) ?? '?????') : '?????';
      sosSheet(where).showThen(by, () => undefined);
    }

    // ---- the sextant ---------------------------------------------------------------------

    /** Sextant.Format: degrees and minutes from the centre of Britannia (or of the lost lands). */
    function coordinates(at: { map: number; x: number; y: number }): string | undefined {
      let [cx, cy] = [1323, 1624];
      if (at.map === FELUCCA || at.map === TRAMMEL) {
        if (at.x >= 5120 && at.y >= 2304 && at.x < 6144 && at.y < 4096) [cx, cy] = [5936, 3112];
        else if (at.x < 0 || at.y < 0 || at.x >= 5120 || at.y >= 4096) return undefined;
      }
      let long = ((at.x - cx) * 360) / 5120;
      let lat = ((at.y - cy) * 360) / 4096;
      if (long > 180) long = -180 + (long % 180);
      if (lat > 180) lat = -180 + (lat % 180);
      const [east, south] = [long >= 0, lat >= 0];
      [long, lat] = [Math.abs(long), Math.abs(lat)];
      return `${Math.trunc(lat)}o ${Math.trunc((lat % 1) * 60)}'${south ? 'S' : 'N'}, ${Math.trunc(long)}o ${Math.trunc((long % 1) * 60)}'${east ? 'E' : 'W'}`;
    }

    function sextant(by: Being): void {
      const where = coordinates({ map: by.map, x: by.x, y: by.y });
      by.tell(where ?? 'You cannot tell where you are here.');
      // From Time of Legends: "Sextants will now provide X,Y,Z coordinates as system message when used" (Publish 90).
      if (engine.era.atLeast('tol')) by.tell(`${by.x}, ${by.y}, ${by.z}`);
    }

    // ---- magic fish ----------------------------------------------------------------------

    const MAGIC: Readonly<Record<string, 'str' | 'dex' | 'int' | 'stam'>> = {
      'prized fish': 'int',
      'wondrous fish': 'dex',
      'truly rare fish': 'str',
      'peculiar fish': 'stam',
    };
    function eatMagicFish(fish: Thing, by: Being): void {
      const effect = MAGIC[fish.kind ?? ''];
      if (!effect) return;
      if (!fish.holder?.is(by)) return by.tellCliloc(1042001);
      if (effect === 'stam') by.setStam(Math.min(by.stamMax, by.stam + 10));
      else {
        if (by.statMod(effect, 'buff') !== 0) return by.tellCliloc(502173); // You are already under a similar effect.
        by.setStatMod(effect, 'buff', 5);
        by.recomputeStats();
        after(60, () => {
          const still = shard.being(by.serial);
          if (!still) return;
          still.setStatMod(effect, 'buff', Math.max(0, still.statMod(effect, 'buff') - 5));
          still.recomputeStats();
        });
      }
      by.effect(0x375a, { speed: 10, duration: 15 });
      by.sound(0x1e7);
      by.tellCliloc(501774, by); // You swallow the fish whole!
      fish.consume(1);
    }

    provide('fishing', {
      begin,
      castAt,
      takeCursorStroke(by) {
        const cast = cursorCasts.get(by.serial);
        cursorCasts.delete(by.serial);
        return cast;
      },
      isPole: (thing: Thing): boolean =>
        thing.kind === 'fishing pole' || thing.kind === 'captain blackhearts fishing pole',
      isDeepWater,
      // Water of any depth, by its floor or what is drawn over it: where an aquarium net is cast (game/features/aquariums/index.ts).
      isWater,
      useNet,
      openBottle,
      readSos,
      eatMagicFish,
      sextant,
      coordinates,
      rareFor,
      openSea,
    } satisfies Fishing & Record<string, unknown>);
  },
  "Fishing: fish, deep-sea catches, sea serpents, special and fabled nets, messages in bottles and their wrecks, magic fish and the sextant; from Mondain's Legacy white pearls and from Stygian Abyss delicate scales; from High Seas the waters' own fish, rare and legendary, hooks, bait and lava fishing.",
);
