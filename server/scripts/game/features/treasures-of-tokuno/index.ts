import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, selectionGrid, windowKind } from '../../_ui/index.ts';
import { dressArtifact } from '../../items/_artifacts.ts';
import { JEWELS } from '../../items/_loot-arms.ts';
import { materialNamed } from '../../crafting/_materials.ts';
import type { SeasonalEvent } from '../seasonal-events/_data.ts';
import { propertyOf } from '../../items/_properties.ts';
import { CLASSIC_SLAYER_GROUPS } from '../../items/_slayers.ts';
import {
  GREATER_TREASURES,
  HEIRLOOM_NAMES,
  LATER_TREASURES,
  LESSER_PIGMENTS,
  METAL_PIGMENTS,
  MINOR_DROPS,
  MINOR_TREASURES,
  PIGMENTS,
  type TokunoRound,
  type TokunoTreasure,
} from './_artifacts.ts';

/**
 * The Treasures of Tokuno, from Samurai Empire on: the lost
 * treasures of the Empire, which Tokuno's creatures give to those who fight
 * them, and Ihara Soko, the Imperial Minister of Trade in Zento, who takes
 * ten of them for one greater treasure.
 *
 * - A creature killed on Tokuno (or in the Yomotsu Mines or the Fan Dancer's
 *   Dojo, which count too), of any fame, never tamed nor summoned and
 *   not in a house nor on a boat, is told to each player who earned a share
 *   of it by the harm they did (their looting rights, the most harmful
 *   first), as long as they are alive, on Tokuno too and within eighteen
 *   tiles. Each earns points: its fame, and a hundredth more for each point
 *   of the square root of their luck. Their chance of a treasure is then
 *   0.000863316841 x 10^(0.00000425531915 x points) (about one
 *   in a thousand at first, one in a hundred at 25,000 points). One who wins
 *   is given one of the twenty minor treasures at random (the first list: the
 *   kasa, do, arms, hood, helm, forks, nunchaku, Exiler, gloves, bow, legs,
 *   bokuto, fans, Destroyer, tome, urn, swords, pigments, flute and chest),
 *   with a sound and a word of it (1062317), in their pack, or else their
 *   bank box (1079730), or else at their feet (1072523); their points go back
 *   to nothing, and nobody else is given one for that creature.
 * - Ihara Soko, coming within three tiles of him, says how many have been
 *   handed in (1071013, 1070981) and shows the minor treasures in the pack in
 *   a window of pictures (1071012): one clicked is his, and counted.
 *   A Chest of Heirlooms he takes only while it is locked and trapped as it
 *   came; Pigments of Tokuno only of no colour. At ten he says so (1070980)
 *   and shows the greater rewards (1070985): Swords of Prosperity, Sword of
 *   the Stampede, Wind's Edge, Darkened Sky, The Horselord, Rune Beetle
 *   Carapace, Kasa of the Raj-in, Stormgrip, Tome of Lost Knowledge, or
 *   Pigments of Tokuno, which shows the ten colours (1070986), each of fifty
 *   uses. The one chosen goes into the pack and ten are taken off the count
 *   (1070984); one with no room for it is told so (500722, 1070982) and
 *   chooses again when they come back. Closing a window, he says where they
 *   stand. Going seven tiles from him closes his windows.
 * - The treasures are artifacts with properties of their own (_artifacts.ts).
 *   The Ancient Urn and the Honorable Swords are each of one of thirty-five
 *   names; the Flute of Renewal slays one of the six super slayers of the era
 *   and gets back a use every five minutes, up to its 300 (game/skills/barding.ts); the
 *   Chest of Heirlooms is locked (95 to pick), trapped, and holds ten of
 *   Samurai Empire's arms, armour, hats and jewels of one to five properties
 *   of 20 to 80. The Pigments of Tokuno dye an artifact, or a thing of a
 *   coloured metal or leather, not worn nor locked down (1070929 to 1070932).
 *
 * - The Treasures came three times, and from Mondain's Legacy on the "Which
 *   Treasures of Tokuno" setting says which is held (the first, unless
 *   changed). In the second, the pigments Tokuno's creatures give are metal
 *   ones (one use, of one of the metal hues; six times as likely as any other
 *   treasure), and the colours Ihara Soko offers are the nine metal ones
 *   (1079579 to 1079587). In the third they are lesser pigments (one use, of
 *   one of ten colours, 1071450 to 1071459), with Leurocian's Mempo of
 *   Fortune besides, and he offers no pigments. He takes the minor treasures
 *   of all three whichever is held.
 *
 * It is off until staff turn on
 * the "Tokuno's creatures give treasures" setting. Ihara Soko takes treasures
 * whether or not they are given. He comes with the world's spawns of Tokuno;
 * the blockers about him (the decoration file 'Tokuno/treasures of tokuno.cfg', which the
 * decoration leaves to this) are placed with "[tokunotreasures", taken away
 * with "[tokunotreasures remove" and told of with "[tokunotreasures status";
 * also from the panel's World page, and as the "treasures-of-tokuno" service.
 *
 * What is done differently: a greater reward is not
 * made for one whose pack is full (rather than left at their feet with the
 * count still kept): they choose again. The explosion trap on the chest is of
 * trap power 100: this server's traps do one amount, which is also how hard
 * they are to disarm, where the trap would do 100 to 300 harm (ten times 10
 * to 30). The Ancient Urn and Honorable Swords are named in plain words, not
 * in the client's ("Ancient Urn of ~1_name~"). A tamed creature that was
 * later set free counts here, as this server does not keep a creature's
 * past owners.
 */

export interface TreasuresOfTokuno {
  /** Places the blockers about Ihara Soko: how many. Nothing where Tokuno is not open. */
  generate(): number;
  remove(): number;
  status(): {
    drops: boolean;
    /** Which of the three is held: 1, 2 or 3. */
    which: TokunoRound;
    placed: boolean;
    blockers: number;
    ihara: boolean;
    players: { serial: number; name: string; points: number; turnIns: number }[];
  };
  /** Makes one of the treasures, minor or greater, by its key (a pigment's key for coloured pigments), in a container or someone's pack. */
  make(into: Thing | Being, key: string): Thing | undefined;
  /** What a player has earned towards a treasure, and handed in to Ihara Soko. */
  pointsOf(who: Being): number;
  turnInsOf(who: Being): number;
  usePigments(pigments: Thing, by: Being): void;
}

interface Locks {
  lock(chest: Thing, strength?: number, hardest?: number): void;
  trap(chest: Thing, harm: number): void;
  isLocked(thing: Thing): boolean;
  isTrapped(thing: Thing): boolean;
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
  kindOf(thing: Thing): string | undefined;
}

const TOKUNO = 4;
const FILE = 'Tokuno/treasures of tokuno.cfg';
const BLOCKER = 0x21a4;
const PER_REWARD = 10;
const NEAR = 3,
  LEAVE = 7;
const TURN_IN = windowKind(0x71, import.meta.url, "Ihara Soko's turn-in");
const REDEEM = windowKind(0x72, import.meta.url, "Ihara Soko's rewards");

// ---- Ihara Soko's windows (the game's own) ------------------------------------------------------

/** A tile of his windows: the item on it, and its words (the client's, or a name). */
interface Tile {
  graphic: number;
  hue: number;
  label: number | string;
  tooltip?: number;
}

/**
 * The image tile buttons window: two across, five down a page the client
 * turns with Next and Back, each a button (standing for its place among the
 * tiles) with its item and words, and CANCEL: the selection grid in Ihara
 * Soko's look.
 */
const tilesSheet = (
  kind: number,
  header: number,
  list: readonly Tile[],
): Sheet<number | 'cancel'> =>
  selectionGrid<number, 'cancel'>({
    look: 'tokuno',
    kind,
    at: [10, 10],
    title: header,
    cancel: { value: 'cancel', cliloc: 1060051 }, // CANCEL
    entries: list.map((tile, i) => ({
      value: i,
      item: { graphic: tile.graphic, hue: tile.hue, at: [15, 10] as const },
      label: typeof tile.label === 'number' ? { cliloc: tile.label } : tile.label,
      ...(tile.tooltip !== undefined ? { tooltip: tile.tooltip } : {}),
    })),
  });

/** The greater treasures to choose from, or the pigments' colours, as each of the three Treasures had them: metal colours in the second, no pigments in the third. */
const redeemTiles = (pigments: boolean, round: TokunoRound = 1): { key: string; tile: Tile }[] =>
  pigments
    ? (round === 2 ? METAL_PIGMENTS : PIGMENTS).map((one) => ({
        key: one.key,
        tile: { graphic: 0x0eff, hue: one.hue, label: one.cliloc },
      }))
    : GREATER_TREASURES.filter((one) => round !== 3 || one.special !== 'pigments').map((one) => ({
        key: one.key,
        tile: {
          graphic: one.graphic,
          hue: one.hues[0] ?? 0,
          label: one.cliloc,
          tooltip: one.about,
        },
      }));

previews(
  'ihara soko',
  {
    'the minor treasures, two pages': () =>
      tilesSheet(
        TURN_IN,
        1071012, // Click a minor artifact to give it to Ihara Soko.
        MINOR_TREASURES.slice(0, 12).map((one, i) => ({
          graphic: one.graphic,
          hue: 0,
          label: i === 3 ? 'Ancient Urn of Akira' : one.cliloc,
        })),
      ),
    'the greater treasures': () =>
      tilesSheet(
        REDEEM,
        1070985,
        redeemTiles(false).map((one) => one.tile),
      ),
    'the pigments': () =>
      tilesSheet(
        REDEEM,
        1070986,
        redeemTiles(true).map((one) => one.tile),
      ),
  },
  {
    description:
      "Ihara Soko of the Treasures of Tokuno: the minor treasures carried, to hand in, and the greater ones to choose from (or the pigments' colours) for ten.",
    file: import.meta.url,
  },
);
/** The sum for the chance of a treasure, by points. */
const A = 0.000863316841,
  B = 0.00000425531915;
/** The Flute of Renewal's uses, and how often one comes back (BaseInstrument's ChargeReplenishRate). */
const FLUTE_USES = 300;
/** What a Chest of Heirlooms may hold (Loot.ChestOfHeirloomsContains): Samurai Empire's armour, hats, weapons and bow, and jewels. */
const HEIRLOOMS = [
  // m_SEArmorTypes
  0x2774,
  0x27c6,
  0x278a,
  0x277e,
  0x2776,
  0x277a,
  0x278e,
  0x2793,
  0x2792,
  0x2791,
  0x2786,
  0x2778,
  0x2777,
  0x2781,
  0x2785,
  0x277d,
  0x278d,
  0x2775,
  0x2780,
  0x2779,
  0x2788,
  0x2784,
  0x2789,
  0x27c7,
  0x278b,
  0x277f,
  0x279d,
  0x27d2,
  // m_SEHatTypes
  0x278f,
  0x2798,
  // m_SEWeaponTypes
  0x27a8,
  0x27a9,
  0x27ad,
  0x27a7,
  0x27a2,
  0x27ae,
  0x27af,
  0x27ab,
  0x27a3,
  0x27a6,
  0x27a4,
  // m_SERangedWeaponTypes
  0x27a5,
  // m_JewelryTypes
  ...JEWELS,
];
const HATS = new Set([0x278f, 0x2798]);

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (min: number, max: number): number => min + random(max - min + 1);
const bare = (kind: string | undefined): string => (kind ?? '').toLowerCase().replaceAll(' ', '');

export default system(
  'treasures-of-tokuno',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    command,
    every,
    onHurt,
    onDeath,
    onArrive,
    onLogout,
  }) => {
    const mine = settings({
      drops: {
        label: "Tokuno's creatures give treasures",
        help: "The minor treasures of Tokuno, earned by fame on Tokuno's creatures, as the first Treasures of Tokuno had them. Off unless turned on. Ihara Soko takes them either way.",
        type: 'boolean',
        default: false,
      },
      which: {
        label: 'Which Treasures of Tokuno',
        help: "The Treasures of Tokuno came three times. The second gives metal pigments, and Ihara Soko offers the metal colours; the third gives lesser pigments and Leurocian's Mempo of Fortune, and he offers no pigments. From Mondain's Legacy on; before it, always the first.",
        type: 'choice',
        default: 'first',
        options: ['first', 'second', 'third'],
      },
    });
    /** Which of the three is held: the later two are of Mondain's Legacy's time. */
    const round = (): TokunoRound =>
      !engine.era.atLeast('ml') ? 1 : mine.which === 'second' ? 2 : mine.which === 'third' ? 3 : 1;

    const pointsOf = (who: Being): number => Number(who.saved['tokunoPoints'] ?? 0);
    const turnInsOf = (who: Being): number => Number(who.saved['tokunoTurnIns'] ?? 0);

    // ---- who earned a share of a creature (looting rights) -------------

    const harmDone = new Map<number, { by: Map<number, number>; lastHits: number }>();
    const responsible = (by: Being | undefined): Being | undefined =>
      by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
    function noteHarm(who: Being, by: Being | undefined, amount: number): void {
      if (who.isPlayer || (who.map !== TOKUNO && who.map !== 3)) return;
      const entry = harmDone.get(who.serial) ?? {
        by: new Map<number, number>(),
        lastHits: who.hitsMax,
      };
      harmDone.set(who.serial, entry);
      const player = responsible(by);
      if (player && amount > 0)
        entry.by.set(player.serial, (entry.by.get(player.serial) ?? 0) + amount);
    }
    onHurt((who, by, amount) => {
      noteHarm(who, by, amount);
      const entry = harmDone.get(who.serial);
      if (entry) entry.lastHits = who.hits;
    });
    every(60, () => {
      for (const serial of harmDone.keys()) if (!shard.being(serial)) harmDone.delete(serial);
    });
    /** Those with a share, the most harmful first: the first to strike counts a quarter more. */
    function rightsOf(victim: Being): number[] {
      const entry = harmDone.get(victim.serial);
      if (!entry || entry.by.size === 0) return [];
      const rights = [...entry.by].map(([serial, harm], i) => ({
        serial,
        harm: i === 0 ? Math.trunc(harm * 1.25) : harm,
      }));
      rights.sort((a, b) => b.harm - a.harm);
      const top = rights[0]!.harm;
      const hits = victim.hitsMax;
      const least = Math.trunc(top / (hits >= 3000 ? 16 : hits >= 1000 ? 8 : hits >= 200 ? 4 : 2));
      return rights.filter((one) => one.harm >= least).map((one) => one.serial);
    }

    // ---- where the treasures are to be had (CheckLocation) -------------------------

    function counts(who: Being): boolean {
      const spot = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (
        engine.houseAt(spot) ||
        use<{ shipOf(who: Being): number | undefined }>('boats')?.shipOf(who) !== undefined
      )
        return false;
      if (engine.inPlace('Yomotsu Mines', spot) || engine.inPlace("Fan Dancer's Dojo", spot))
        return true;
      return who.map === TOKUNO;
    }

    onDeath((victim, killer) => {
      if (victim.isPlayer) return;
      // The blow that killed it is harm done too: what it had left when last hurt.
      noteHarm(victim, killer, harmDone.get(victim.serial)?.lastHits ?? victim.hitsMax);
      const rights = rightsOf(victim);
      harmDone.delete(victim.serial);
      if (!mine.drops || !engine.era.atLeast('se')) return;
      if (victim.summoned || victim.masterSerial !== undefined || victim.noKillAwards) return;
      const fame = victim.natural?.fame ?? 0;
      if (fame <= 0 || !counts(victim)) return;
      for (const serial of rights) {
        const who = shard.being(serial);
        if (!who?.isPlayer || who.dead || who.map !== victim.map || who.distanceTo(victim) > 18)
          continue;
        if (!counts(who)) continue;
        if (award(who, fame)) return;
      }
    });

    /** A kill, for one player: points, and perhaps a treasure. True if one was given. */
    function award(who: Being, fame: number): boolean {
      const luck = Math.max(0, propertyOf(who, 'luck'));
      const points = pointsOf(who) + Math.max(0, Math.trunc(fame * (1 + Math.sqrt(luck) / 100)));
      who.save('tokunoPoints', points);
      const chance = A * Math.pow(10, B * points);
      if (chance <= Math.random()) return false;
      const drops = MINOR_DROPS[round()];
      const treasure = minorOf(drops[random(drops.length)]!)!;
      who.sound(0x5b4);
      who.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      let made = make(who, treasure.key);
      if (!made) {
        made = who.bankBox.fits(treasure.graphic, 1) ? make(who.bankBox, treasure.key) : undefined;
        if (made) who.tellCliloc(1079730); // The item has been placed into your bank box.
      }
      if (!made) {
        made = who.drop(treasure.kind ?? treasure.graphic, 1);
        if (made) dress(made, treasure, false);
        who.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      }
      who.save('tokunoPoints', 0);
      shard.emit('artifact', { ...engine.describe(who), artifact: treasure.key });
      return true;
    }

    // ---- the treasures themselves -------------------------------------------------

    /** A minor treasure of any of the three, by its key. */
    const minorOf = (key: string): TokunoTreasure | undefined =>
      MINOR_TREASURES.find((one) => one.key === key) ??
      LATER_TREASURES.find((one) => one.key === key);

    /** Makes a treasure by its key, or Pigments of Tokuno of a colour by the colour's key. */
    function make(into: Thing | Being, key: string): Thing | undefined {
      const pigment =
        PIGMENTS.find((one) => one.key === key) ?? METAL_PIGMENTS.find((one) => one.key === key);
      const minor = minorOf(key);
      const treasure = minor ?? GREATER_TREASURES.find((one) => one.key === key);
      const what = pigment
        ? 'pigments of tokuno'
        : treasure
          ? (treasure.kind ?? treasure.graphic)
          : undefined;
      if (what === undefined) return undefined;
      if ('graphic' in into) {
        // A container: only if it has room.
        if (typeof what === 'number' && !into.fits(what, 1)) return undefined;
        if (typeof what === 'string' && !into.fits(0x0eff, 1)) return undefined;
      } else if (!into.pack?.fits(typeof what === 'number' ? what : 0x0eff, 1)) return undefined;
      const made = 'graphic' in into ? into.add(what, 1) : into.give(what, 1);
      if (!made) return undefined;
      if (pigment) {
        made.set('artifact', true);
        made.set('cliloc', 1070933);
        made.set('colour', pigment.cliloc);
        made.set('uses', 50);
        made.setHue(pigment.hue);
        made.set('tokuno', 'greater');
        return made;
      }
      dress(made, treasure!, minor !== undefined);
      return made;
    }

    function dress(made: Thing, treasure: TokunoTreasure, minor: boolean): void {
      dressArtifact(made, treasure);
      made.set('tokuno', minor ? 'minor' : 'greater');
      if (treasure.blessed) made.set('blessed', true);
      switch (treasure.special) {
        case 'urn':
        case 'swords': {
          const name = HEIRLOOM_NAMES[random(HEIRLOOM_NAMES.length)]!;
          made.set('heirloomOf', name);
          made.rename(
            `${treasure.special === 'urn' ? 'Ancient Urn' : 'Honorable Swords'} of ${name}`,
          );
          made.set('weight', treasure.special === 'urn' ? 1 : 5);
          break;
        }
        case 'pigments':
          made.set('uses', 10);
          made.set('colour', undefined);
          break;
        case 'metal pigments': {
          // One of the metal hues, or one time in thirty none.
          const hue = random(30);
          made.set('uses', 1);
          made.set('colour', undefined);
          made.set('pigment', 'metal');
          made.setHue(hue === 0 ? 0 : 0x960 + hue);
          break;
        }
        case 'lesser pigments': {
          const colour = LESSER_PIGMENTS[random(LESSER_PIGMENTS.length)]!;
          made.set('uses', 1);
          made.set('colour', colour.cliloc);
          made.set('pigment', 'lesser');
          made.setHue(colour.hue);
          break;
        }
        case 'flute': {
          // SlayerGroup.RandomSuperSlayerAOS: the six super slayers of Age of Shadows' groups (the fey's is Mondain's Legacy's, and Time of Legends' groups later still).
          const supers = CLASSIC_SLAYER_GROUPS.map((group) => group.super.name).filter(
            (name) => name !== 'fey',
          );
          made.set('slayer', supers[random(supers.length)]);
          made.set('uses', FLUTE_USES);
          made.set('maxUses', FLUTE_USES);
          made.set('replenishedAt', Date.now());
          break;
        }
        case 'chest':
          fillHeirlooms(made);
          break;
      }
    }

    /** ChestOfHeirlooms: locked (95, 140 at most), an explosion trap, and ten magic things of Samurai Empire. */
    function fillHeirlooms(chest: Thing): void {
      const magic = use<MagicItems>('magic-items');
      for (let i = 0; i < 10; i++) {
        const graphic = HEIRLOOMS[random(HEIRLOOMS.length)]!;
        const thing = chest.add(graphic, 1);
        if (!thing) continue;
        const kind = magic?.kindOf(thing) ?? (HATS.has(graphic) ? 'armour' : undefined);
        if (kind)
          magic?.enchant(
            thing,
            kind,
            { properties: between(1, 5), intensity: [20, 80] },
            0,
            false,
            true,
          );
      }
      const locks = use<Locks>('locks');
      locks?.lock(chest, 95, 140);
      locks?.trap(chest, 100);
    }

    // ---- the Pigments of Tokuno (BasePigmentsOfTokuno) ------------------------------

    const spotOf = (thing: Thing): Being | Spot | undefined =>
      thing.holder ?? (thing.spot ? { ...thing.spot, map: thing.map } : undefined);
    const within = (by: Being, thing: Thing, range: number): boolean => {
      const at = spotOf(thing);
      return (
        at !== undefined && (!thing.holder || thing.holder.is(by)) && by.distanceTo(at) <= range
      );
    };
    /** Pigments, of a colour or none: the Pigments of Tokuno, and Mondain's Legacy's bleach (quests/ml-quest-artifacts.ts). */
    const isPigments = (thing: Thing): boolean =>
      thing.kind === 'pigments of tokuno' || thing.kind === 'bleach';
    /** IsValidItem: an artifact, or a thing of a metal, leather or wood of colour; never pigments. */
    const dyeable = (thing: Thing): boolean => {
      if (isPigments(thing)) return false;
      if (thing.data['artifact'] === true) return true;
      // The holiday gifts that take pigments: 2017's jewelry box, 2018's wreath (game/features/holiday-gifts/index.ts).
      if (thing.kind === 'jewelry box' || thing.kind === 'holiday wreath') return true;
      const material = thing.data['material'];
      return typeof material === 'string' && materialNamed(material) !== undefined;
    };

    function usePigments(pigments: Thing, by: Being): void {
      if (!within(by, pigments, 3)) return by.tellCliloc(502436); // That is not accessible.
      by.tellCliloc(1070929); // Select the artifact or enhanced magic item to dye.
      by.pickThen(
        (picked) => {
          const uses = Number(pigments.data['uses'] ?? 0);
          if (!pigments.exists || uses <= 0 || !within(by, pigments, 3)) return;
          const target = picked?.thing;
          if (!target) return by.tellCliloc(1070931); // You can only dye artifacts and enhanced magic items with this tub.
          if (!within(by, target, 3)) return by.tellCliloc(502436); // That is not accessible.
          if (target.holder?.is(by) && target.container === undefined)
            return by.tellCliloc(1070930); // Can't dye artifacts or enhanced magic items that are being worn.
          if (target.data['lockedDown'] !== undefined) return by.tellCliloc(1070932); // You may not dye artifacts and enhanced magic items which are locked down.
          if (isPigments(target)) return by.tellCliloc(1042417); // You cannot dye that.
          if (!dyeable(target)) return by.tellCliloc(1070931); // You can only dye artifacts and enhanced magic items with this tub.
          target.setHue(pigments.hue);
          if (uses - 1 <= 0) pigments.remove();
          else pigments.set('uses', uses - 1);
          by.sound(0x23e);
        },
        undefined,
        { ground: false },
      );
    }

    // ---- Ihara Soko (IharaSoko, ToTTurnInGump, ToTRedeemGump) ------------------------

    const isIhara = (being: Being): boolean => !being.isPlayer && bare(being.kind) === 'iharasoko';
    const open = new Map<number, Map<number, () => void>>();
    /** Closes one of his windows without its closing counting as an answer. */
    const closing = new Set<string>();
    function closeWindow(who: Being, kind: number): void {
      const close = open.get(who.serial)?.get(kind);
      if (!close) return;
      open.get(who.serial)?.delete(kind);
      closing.add(`${who.serial}:${kind}`);
      close();
      closing.delete(`${who.serial}:${kind}`);
    }
    const hasWindow = (who: Being, kind: number): boolean =>
      open.get(who.serial)?.has(kind) === true;

    /** One of his windows, kept so that he may take it away without its closing counting as an answer. */
    function tiles(
      who: Being,
      kind: number,
      header: number,
      list: readonly Tile[],
      then: (index: number | undefined) => void,
    ): void {
      const mineOpen = open.get(who.serial) ?? new Map<number, () => void>();
      open.set(who.serial, mineOpen);
      closeWindow(who, kind);
      const close = tilesSheet(kind, header, list).showThen(who, (answer) => {
        if (mineOpen.get(kind) === close) mineOpen.delete(kind);
        if (closing.has(`${who.serial}:${kind}`)) return;
        then(typeof answer?.pressed === 'number' ? answer.pressed : undefined);
      });
      mineOpen.set(kind, close);
    }

    /** What may be handed to him (FindRedeemableItems): the minor treasures anywhere in the pack. */
    function redeemable(who: Being): Thing[] {
      const locks = use<Locks>('locks');
      const found: Thing[] = [];
      const look = (inside: Thing): void => {
        for (const thing of inside.contents()) {
          if (thing.data['tokuno'] === 'minor') {
            // The later Treasures' pigments are his whatever their colour.
            const chest =
              thing.data['pigment'] !== undefined
                ? undefined
                : MINOR_TREASURES.find((one) => one.cliloc === thing.data['cliloc'])?.special;
            const fine =
              chest === 'chest'
                ? locks?.isLocked(thing) === true && locks.isTrapped(thing)
                : chest === 'pigments'
                  ? thing.data['colour'] === undefined
                  : true;
            if (fine) found.push(thing);
          }
          if (thing.contents().length > 0) look(thing);
        }
      };
      if (who.pack) look(who.pack);
      return found;
    }

    const sayCount = (npc: Being, who: Being): void => {
      const n = turnInsOf(who);
      if (n === 0)
        who.tellCliloc(1071013, npc); // Bring me 10 of the lost treasures of Tokuno and I will reward you with a valuable item.
      else if (n < PER_REWARD)
        who.tellCliloc(1070981, npc, { args: `${n}\t${PER_REWARD}` }); // You have turned in ~1_COUNT~ minor artifacts. Turn in ~2_NUM~ to receive a reward.
      else who.tellCliloc(1070982, npc); // When you wish to choose your reward, you have but to approach me again.
    };

    function showTurnIn(npc: Being, who: Being, list: Thing[]): void {
      tiles(
        who,
        TURN_IN,
        1071012, // Click a minor artifact to give it to Ihara Soko.
        list.map((thing) => ({
          graphic: thing.graphic,
          hue: thing.hue,
          label: thing.named ? thing.name : thing.label,
        })),
        (index) => {
          if (npc.gone || who.distanceTo(npc) > LEAVE) return;
          const thing = index === undefined ? undefined : list[index];
          if (!thing) return sayCount(npc, who);
          if (!thing.exists || !who.pack || !thing.isWithin(who.pack)) return;
          // Still his to take: a chest opened, or pigments given a colour, since the window was shown is not.
          if (!redeemable(who).some((one) => one.serial === thing.serial)) {
            const left = redeemable(who);
            if (left.length > 0) showTurnIn(npc, who, left);
            return;
          }
          thing.remove();
          const n = turnInsOf(who) + 1;
          who.save('tokunoTurnIns', n);
          if (n >= PER_REWARD) {
            who.tellCliloc(1070980, npc); // Congratulations! You have turned in enough minor treasures to earn a greater reward.
            closeWindow(who, TURN_IN);
            if (!hasWindow(who, REDEEM)) showRedeem(npc, who, false);
            return;
          }
          who.tellCliloc(1070981, npc, { args: `${n}\t${PER_REWARD}` }); // You have turned in ~1_COUNT~ minor artifacts. Turn in ~2_NUM~ to receive a reward.
          const left = redeemable(who);
          if (left.length > 0) showTurnIn(npc, who, left);
        },
      );
    }

    function showRedeem(npc: Being, who: Being, pigments: boolean): void {
      const list = redeemTiles(pigments, round());
      tiles(
        who,
        REDEEM,
        pigments ? 1070986 : 1070985,
        list.map((one) => one.tile),
        (index) => {
          if (npc.gone || who.distanceTo(npc) > LEAVE) return;
          const chosen = index === undefined ? undefined : list[index];
          if (!chosen) return sayCount(npc, who);
          if (turnInsOf(who) < PER_REWARD) return;
          // The pigments are a choice of colours.
          if (!pigments && chosen.key === 'pigments of tokuno') {
            closeWindow(who, TURN_IN);
            return showRedeem(npc, who, true);
          }
          const made = make(who, chosen.key);
          if (!made) {
            who.tellCliloc(500722, npc); // You don't have enough room in your backpack!
            return who.tellCliloc(1070982, npc); // When you wish to choose your reward, you have but to approach me again.
          }
          who.save('tokunoTurnIns', Math.max(0, turnInsOf(who) - PER_REWARD));
          who.tellCliloc(1070984, npc, {
            args: made.named ? made.name : `#${made.label}`,
          }); // You have earned the gratitude of the Empire. I have placed the ~1_OBJTYPE~ in your backpack.
          shard.emit('reward', { ...engine.describe(who), reward: chosen.key });
        },
      );
    }

    // IharaSoko.OnMovement: coming near, and going away.
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onLogout((who) => {
      lastSpot.delete(who.serial);
      open.delete(who.serial);
    });
    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (who.dead) return;
      const was = (npc: Being, range: number): boolean =>
        before !== undefined &&
        before.map === npc.map &&
        Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= range;
      for (const npc of who.nearby(LEAVE + 1)) {
        if (!isIhara(npc)) continue;
        const near = who.distanceTo(npc) <= NEAR && Math.abs(npc.z - who.z) < 16;
        if (near && !was(npc, NEAR)) {
          if (turnInsOf(who) >= PER_REWARD) {
            who.tellCliloc(1070980, npc); // Congratulations! You have turned in enough minor treasures to earn a greater reward.
            closeWindow(who, TURN_IN);
            if (!hasWindow(who, REDEEM)) showRedeem(npc, who, false);
          } else {
            sayCount(npc, who);
            const list = redeemable(who);
            if (list.length > 0 && !hasWindow(who, TURN_IN)) showTurnIn(npc, who, list);
          }
        }
        if (who.distanceTo(npc) > LEAVE && was(npc, LEAVE)) {
          closeWindow(who, REDEEM);
          closeWindow(who, TURN_IN);
        }
      }
    });

    // ---- the blockers about him, for staff ------------------------------------------

    const built = (): number[] | undefined => store.get<number[]>('built');
    const tokunoOpen = (): boolean =>
      engine.era.atLeast('se') && engine.maps().some((map) => map.id === TOKUNO && map.open);

    function generate(): number {
      if (built() || !tokunoOpen()) return 0;
      const made: number[] = [];
      for (const list of engine.decoration().lists) {
        if (list.file !== FILE || !list.maps.includes(TOKUNO)) continue;
        for (const [x, y, z] of list.spots) {
          const spot = { map: TOKUNO, x, y, z };
          if (shard.thingsAt(spot).some((thing) => thing.graphic === list.graphic)) continue;
          const thing = shard.create(list.graphic || BLOCKER, spot);
          if (!thing) continue;
          thing.place(spot);
          thing.setFixed(true);
          // A blocker: seen by staff alone, and in the way of everyone.
          thing.setHidden(true);
          made.push(thing.serial);
        }
      }
      store.set('built', made);
      return made.length;
    }

    function remove(): number {
      const b = built();
      if (!b) return 0;
      let taken = 0;
      for (const serial of b) {
        const thing = shard.thing(serial);
        if (thing?.exists) {
          thing.remove();
          taken++;
        }
      }
      store.delete('built');
      return taken;
    }

    function status(): ReturnType<TreasuresOfTokuno['status']> {
      const b = built();
      return {
        drops: mine.drops,
        which: round(),
        placed: b !== undefined,
        blockers: b?.filter((serial) => shard.thing(serial)?.exists).length ?? 0,
        ihara: shard.everyone().some((one) => isIhara(one) && !one.dead),
        players: shard
          .players()
          .filter((who) => pointsOf(who) > 0 || turnInsOf(who) > 0)
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            points: pointsOf(who),
            turnIns: turnInsOf(who),
          })),
      };
    }

    command('tokunotreasures', {
      access: 'admin',
      usage: 'tokunotreasures [remove | status]',
      help: 'places the blockers about Ihara Soko in Zento, for the Treasures of Tokuno; with remove takes them away; with status says how the treasures stand',
      run(by, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of the Treasures of Tokuno's blockers.`);
        if (args[0] === 'status') {
          const s = status();
          return by.tell(
            `Treasures of Tokuno (the ${['first', 'second', 'third'][s.which - 1]}): Tokuno's creatures ${s.drops ? 'give' : 'do not give'} treasures; Ihara Soko ${s.ihara ? 'stands' : 'is not in the world (he comes with the world spawns)'}; ${s.placed ? `${s.blockers} blockers placed` : 'his blockers are not placed'}.`,
          );
        }
        if (built()) return by.tell("Ihara Soko's blockers are already placed.");
        if (!tokunoOpen())
          return by.tell(
            'The Treasures of Tokuno are in Zento, on Tokuno, from Samurai Empire on, which this world does not have.',
          );
        by.tell(`Placed ${generate()} blockers about Ihara Soko.`);
      },
    });

    provide('treasures-of-tokuno', {
      generate,
      remove,
      status,
      make,
      pointsOf,
      turnInsOf,
      usePigments,
      // How it stands among the seasonal events (game/features/seasonal-events/index.ts): on or off, with no season.
      seasonalEvent: (): SeasonalEvent => ({
        key: 'treasures-of-tokuno',
        name: 'Treasures of Tokuno',
        since: 'se',
        publish: 'Samurai Empire',
        mode: mine.drops ? 'on' : 'off',
        running: mine.drops && engine.era.atLeast('se'),
        season: null,
        setting: { script: 'system:treasures-of-tokuno', name: 'drops' },
        about: "Tokuno's creatures give its minor treasures, which Ihara Soko trades.",
      }),
    } satisfies TreasuresOfTokuno & { seasonalEvent(): SeasonalEvent });
  },
  {
    about:
      "The Treasures of Tokuno, from Samurai Empire on: minor artifacts earned by fame on Tokuno's creatures, ten of them traded with Ihara Soko in Zento for a greater one; from Mondain's Legacy on, any of the three that were held.",
    since: 'se',
  },
);
