import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  Sheet,
  circuitPad,
  drawCircuit,
  previews,
  windowKind,
  type CircuitWay,
} from '../../_ui/index.ts';
import { dressArtifact } from '../../items/_artifacts.ts';
import { PARAGON_ARTIFACTS, type Artifact } from '../../creatures/_paragon-artifacts.ts';
import type { Alacrity } from '../../skills/alacrity.ts';
import type { Locks } from '../../items/locks.ts';
import type { LootRevamp } from '../../items/loot-revamp.ts';
import type { Parties } from '../../social/parties.ts';
import type { PuzzleChests } from '../../items/puzzle-chests.ts';
import {
  ALACRITY_SKILLS,
  ANCIENT_GUARDIAN,
  ARMOUR,
  ARTIFACT_PACK_HUE,
  CACHE,
  CHEST_ARTIFACTS,
  CIRCUIT_PATHS,
  DECORATIONS,
  DECORATION_CHANCE,
  DECORATIVE_MINORS,
  DEEPER_MAP_CHANCE,
  DEEP_FINDS,
  DISARM_REACH,
  DISARM_TICK,
  EODON,
  EQUIPMENT,
  FELUCCA,
  FUNCTIONAL_MINORS,
  GARGISH_OF,
  GEMS,
  GEM_BASE,
  GOLD,
  GOLD_PILE,
  GUARDIANS,
  GUARDIAN_CHANCE,
  GUARDIAN_LEASH,
  HOARD,
  JEWELS,
  KIT_PRICE,
  LOCK_SKILL,
  MALAS,
  MALAS_DECORATIONS,
  MATERIALS,
  MATERIAL_COUNT,
  OCTOPUS_GEMS,
  PACKAGES,
  POWER_SKILLS,
  POWER_VALUE,
  QUALITY_GRAPHIC,
  REAGENTS,
  REAGENT_COUNT,
  REFINEMENT_ROLLS,
  SLIDER_FIRST,
  SLIDER_STYLES,
  SPAWNS,
  SPECIAL_CHANCE,
  SPECIAL_MATERIALS,
  SPECIAL_MATERIAL_COUNT,
  STASH,
  SUPPLY,
  SUPPLY_FINDS,
  SURE_DISARM_SECONDS,
  TRANSCENDENCE_SKILLS,
  TRANSCENDENCE_TENTHS,
  TRAP_LEVEL,
  TRAP_POWER,
  TROVE,
  UNLOCK_MAGERY,
  WEAPONS,
  armsFacet,
  budgetRange,
  byFacet,
  circuitSize,
  qualityFor,
  type Package,
  type Quality,
} from './_forgotten-treasures.ts';

/**
 * The chests of Endless Journey's treasure maps, as Publish 105 "Forgotten
 * Treasures" (18 June 2019) made them; the maps themselves are
 * index.ts's, and the tables _forgotten-treasures.ts's.
 *
 * - **Its quality**: set as the chest rises, by its digger's Cartography
 *   (what they wear counting): a gold chest where a roll up to a hundred
 *   times its level comes under the skill, a standard (metal) one where
 *   another comes under twice it, a rusty one otherwise, each of its own
 *   look. Quality sets how much of a find there is, the range of its
 *   bonuses, the sort of crafting materials and the strength of its magic
 *   arms (a rusty chest's from the lower half of their range, a gold
 *   chest's from the upper).
 * - **What comes up about it**: four to eight, from the level's creatures
 *   of its facet (the Valley of Eodon's its own), seven in ten of them
 *   guardians, never one that may be tamed; a guardian is never tameable,
 *   and one led more than 25 tiles off is brought back. "Stash, Supply and
 *   Cache are balanced for solo play; Hoard and Trove are geared toward
 *   groups." Its lock cannot be picked nor opened by magic while one of
 *   them lives (1046448).
 * - **Its lock**: picked from 11, 76, 84, 92 and 100 Lockpicking by level;
 *   Magic Unlock opens a Stash, a Supply or a Cache with 50, 80 and 100
 *   Magery, and never a Hoard or a Trove. A failed pick breaks nothing
 *   now ("Failing to unlock a chest no longer destroys items"): the lock
 *   picked after one has failed, a grubber comes up and makes off with a
 *   piece of the loot (1159062), carried until it is killed.
 * - **Its trap**: every chest is trapped, and opening a trapped one only
 *   says so (1159008); Telekinesis and Magic Untrap do nothing to it. Only
 *   its finder may take it apart with Remove Trap ("That is not your
 *   chest!"), within two tiles, then kept at from within sixteen, alive:
 *   every ten seconds Remove Trap is checked, from three quarters of the
 *   skill to fifty above (to 100 where that is less), and each failure
 *   blows up in their face (fire, 10 to 30 a level of the trap: 1, 3, 5, 6
 *   and 7 by the chest's) and brings up an Ancient Chest Guardian if none
 *   is up: one of the level's creatures, golden-red and as strong as a
 *   paragon, untameable, leaving nothing on its body, to be killed before
 *   the chest opens. With 100 Remove Trap a single try is made, from 80
 *   to 120 and ten more a level after the Stash, and is sure once the
 *   chest has been up 20, 60, 180, 420 or 540 seconds. Remove Trap no
 *   longer reveals.
 * - **What it holds**, by level, profession, quality and facet:
 *   - a bag of gold (10,000 to 40,000 in a Stash, up to 50,000 to 70,000
 *     in a Trove, in piles of 20,000) and a bag of gems (seven, or nine or
 *     eleven from a better chest, of each kind, five more a level);
 *   - magic arms of the profession and the facet's own (an Assassin's
 *     Trammel chest daggers, a Ranger's Malas one repeating crossbows): six,
 *     eight, twelve, eighteen and thirty-six by level, and half the time
 *     one more for each other in the finder's party; their budget 250 to
 *     what the piece may hold in a Stash or a Supply, 500 to 1,300 deeper,
 *     the finder's luck drawing them up;
 *   - a Mage's Stash, a bag of reagents of its facet (20, 40 or 60);
 *   - an Artisan's Stash, Armor Refinement's components (two, four or six
 *     tries, nine in ten each); an Artisan's Stash or Supply crafting
 *     materials of its quality (50 or 100: spined to barbed leather, oak to
 *     frostwood, dull copper to verite), and an Artisan's Supply its
 *     facet's special materials (Malas's Mondain's Legacy ingredients, Ter
 *     Mur's essences; one to three of each);
 *   - one time in ten short of a Trove, a map a level deeper;
 *   - scrolls, as many as its level (one fewer with a deeper map): of
 *     transcendence in a Stash, a Hoard or a Trove (by profession; a tenth
 *     to half a point, to seven tenths on Felucca), of alacrity from a
 *     Supply, and on Felucca of power from a Cache for all but an Artisan
 *     (by profession; 105, or 110 from a gold chest);
 *   - a decoration, one time in ten in a Supply (a decorative minor
 *     artifact in a backpack of its own colour) to one in two in a Trove
 *     (the profession's: the skull tiled floor, an ancient weapon, the
 *     hourglass, a creeping vine; on Malas a piece of a coffin);
 *   - a special find, one time in ten in a Supply to three in four in a
 *     Trove: in a Supply the profession's (the Legendary Mapmaker's Glasses,
 *     the Publish 67 artifacts, a skeleton key, tasty treats, the Shield
 *     Engraving Tool or an Artisan's recipe) or a functional minor
 *     artifact; deeper the new arms, the skull gnarled staff, the skull
 *     longsword and the octopus necklace, a gargoyle's half the time,
 *     imbuable in an Artisan's chest (exceptional) and of random magic in
 *     the others; an Artisan's Cache may hold a recipe instead.
 * - The trap training kits, the Circuit, Cylinder and Slider Trap Training
 *   Kits, sold by the Collector of Oddities at the Lycaeum for 99,375 gold:
 *   Remove Trap on one in the pack gives its puzzle (the circuit's grid of
 *   nine nodes below 80 Remove Trap, sixteen below 100, twenty-five at it;
 *   the cylinders' hints fewer as the skill rises; the slider's picture of
 *   eight pieces), and solving it checks Remove Trap.
 *
 * Told: treasure.disarmed, treasure.guardian, treasure.grubber.
 * Offered as "forgotten-treasures".
 */

export interface ForgottenTreasures {
  /** A chest risen from one of Endless Journey's maps: its quality, lock, trap, treasure, and what comes up about it. */
  dug(chest: Thing, map: Thing, by: Being, at: Required<Spot>): number[];
  /** Fills a chest of a level, profession, quality and facet, as a finder's. */
  fill(chest: Thing, how: ChestHow, finder: Being): void;
  /** One of a level's creatures of a facet, about a spot: a guardian if said. */
  spawn(
    level: number,
    at: Required<Spot>,
    eodon: boolean,
    guardian: boolean,
    target?: Being,
  ): Creature | undefined;
  /** Remove Trap aimed at a treasure chest: the disarming begun, or why not. */
  disarm(chest: Thing, by: Being): void;
  /** Remove Trap aimed at a trap training kit: its puzzle. */
  train(kit: Thing, by: Being): void;
  /** Whether someone is taking a chest's trap apart now. */
  disarming(by: Being): boolean;
  status(): ForgottenStatus;
}
export interface ChestHow {
  level: number;
  package: Package;
  quality: Quality;
  facet: number;
  eodon: boolean;
}
export interface ForgottenStatus {
  disarming: { by: string; chest: number; level: number }[];
  ancientGuardians: number;
  kitPrice: number;
}

const GRUBBER = 'grubber';
const CIRCUIT_WINDOW = windowKind(0x7c31, import.meta.url, 'the trap kit circuit');
const SLIDER_WINDOW = windowKind(0x7c32, import.meta.url, 'the trap kit slider');

/** The circuit kit's board, as plain values: its nodes (9, 16 or 25) and those stepped. */
export interface TrapCircuitView {
  size: 9 | 16 | 25;
  stepped: readonly number[];
}

/**
 * The circuit trap training kit's Trap Disarm Mechanism: its frame of the
 * client's pictures, the grid of nodes in a box as big as it needs, and the
 * directional controls.
 */
function trapCircuitSheet(view: TrapCircuitView): Sheet<CircuitWay> {
  const side = Math.sqrt(view.size);
  const box = view.size === 9 ? 150 : view.size === 16 ? 190 : 230;
  const sheet = new Sheet<CircuitWay>({
    width: 580,
    height: 410,
    frame: 0,
    kind: CIRCUIT_WINDOW,
    at: [5, 30],
  });
  sheet
    .panel(50, 0, 530, 410, 0xa28)
    .panel(95, 20, 442, 90, 0xa28)
    .panel(90, 115, box, box, 0xa28)
    .panel(100, 125, box - 20, box - 20, 0x1400)
    .panel(365, 120, 178, 210, 0x1400)
    .picture(0, 0, 0x28c8)
    .picture(547, 0, 0x28c9)
    .picture(140, 40, 0x28d3)
    .picture(420, 40, 0x28d3)
    .picture(365, 115, 0x28d4)
    .picture(365, 288, 0x28d4)
    .picture(414, 189, 0x589)
    .picture(435, 210, 0xa52);
  drawCircuit(sheet, { look: 'trap', side, x: 110, y: 135, stepped: view.stepped });
  sheet
    .cliloc(210, 35, 212, 45, 1159005) // <center>Trap Disarm Mechanism</center>
    .cliloc(210, 60, 212, 70, 1153748) // <center>Use the Directional Controls to</center>
    .cliloc(210, 75, 212, 85, 1159006); // <center>disarm the trap</center>
  return circuitPad(sheet, { look: 'trap', x: 408, y: 185, stands: (way) => way });
}

/** The slider kit's picture, as plain values: its style, and the piece in each of the nine places (0 for the empty one). */
export interface SliderView {
  style: number;
  order: readonly number[];
}

/** The slider trap training kit: the picture, and each piece a button that slides it. */
function sliderSheet(view: SliderView): Sheet<{ slide: number }> {
  const sheet = new Sheet<{ slide: number }>({
    width: 270,
    height: 445,
    frame: 0,
    kind: SLIDER_WINDOW,
    at: [100, 100],
  });
  sheet.panel(0, 0, 270, 445, 0x6db).picture(15, 20, 0x9ced + view.style * 9);
  view.order.forEach((piece, i) => {
    if (piece === 0) return;
    const x = [15, 95, 175][i % 3]!;
    const y = [20, 153, 286][Math.floor(i / 3)]!;
    sheet.button(x, y, { slide: i }, [piece, piece]);
  });
  return sheet;
}

previews(
  'trap kit circuit',
  {
    'nine nodes': () => trapCircuitSheet({ size: 9, stepped: [0, 1] }),
    'sixteen nodes': () => trapCircuitSheet({ size: 16, stepped: [0, 4, 5] }),
    'twenty-five nodes': () => trapCircuitSheet({ size: 25, stepped: [0, 1, 2, 7, 12] }),
  },
  {
    description:
      'The circuit trap training kit: a path through a grid of nodes, from the top left to the bottom right, stepped by the directional controls. Its size grows with Remove Trap.',
    file: import.meta.url,
  },
);
const sampleFirst = SLIDER_FIRST + 9;
previews(
  'trap kit slider',
  {
    shuffled: () =>
      sliderSheet({
        style: 1,
        order: [
          sampleFirst + 3,
          sampleFirst,
          sampleFirst + 6,
          sampleFirst + 1,
          0,
          sampleFirst + 2,
          sampleFirst + 4,
          sampleFirst + 7,
          sampleFirst + 5,
        ],
      }),
  },
  {
    description:
      'The slider trap training kit: eight pieces of a picture in a frame of nine, slid into the empty place until they are in order.',
    file: import.meta.url,
  },
);

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);
const pickOne = <T>(list: readonly T[]): T => list[random(list.length)]!;

export default system(
  'forgotten-treasures',
  ({ engine, shard, store, provide, use, every, after, onDeath }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    const locks = (): Locks | undefined => use<Locks>('locks');
    const isOurs = (chest: Thing): boolean =>
      ej() && chest.kind === 'treasure chest' && chest.data['ej'] === true;
    const levelOf = (chest: Thing): number => Number(chest.data['level'] ?? 1);
    const serials = (chest: Thing, key: string): number[] =>
      (chest.data[key] as number[] | undefined) ?? [];
    /**
     * A chest's guardian, if it still lives: saved, it guards its chest still after a restart. A
     * chest dug before creatures were saved keeps the start of the shard its guardians were of
     * ("guardiansRun"): they are gone, and their serials nobody's.
     */
    const guardianOf = (chest: Thing, serial: number): Creature | undefined => {
      const run = chest.data['guardiansRun'];
      const one = shard.creature(serial, undefined, typeof run === 'number' ? run : undefined);
      return one && !one.dead ? one : undefined;
    };
    const alive =
      (chest: Thing) =>
      (serial: number): boolean =>
        guardianOf(chest, serial) !== undefined;
    const guardiansUp = (chest: Thing): boolean => serials(chest, 'guardians').some(alive(chest));
    const ancientUp = (chest: Thing): boolean =>
      serials(chest, 'ancientGuardians').some(alive(chest));
    const whereOf = (thing: Thing): Required<Spot> | undefined =>
      thing.spot && thing.map !== undefined
        ? { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 }
        : undefined;
    const tameable = (creature: Creature): boolean => creature.natural?.taming !== undefined;
    /** The chests risen, by serial, that are still about. */
    const risen = (): Thing[] => {
      const kept = store.get<number[]>('chests') ?? [];
      const found = kept.flatMap((serial) => {
        const chest = shard.thing(serial);
        return chest?.exists ? [chest] : [];
      });
      if (found.length !== kept.length)
        store.set(
          'chests',
          found.map((chest) => chest.serial),
        );
      return found;
    };

    // ---- what comes up about a chest -------------------------------------------------------

    function spawn(
      level: number,
      at: Required<Spot>,
      eodon: boolean,
      guardian: boolean,
      target?: Being,
    ): Creature | undefined {
      const table = GUARDIANS[eodon ? EODON : at.map] ?? GUARDIANS[FELUCCA]!;
      const kinds = table[Math.max(1, Math.min(TROVE, level)) - 1]!;
      for (let tries = 0; tries < 10; tries++) {
        const x = at.x - 3 + random(7),
          y = at.y - 3 + random(7);
        const z = engine.standableZ({ map: at.map, x, y });
        if (z === undefined) continue;
        const made = shard.spawn(pickOne(kinds), { map: at.map, x, y, z });
        if (!made) return undefined;
        made.setHome({ ...at }, 5);
        // A guardian is never one that may be tamed; one that is not tameable is never to be tamed.
        if (guardian && !tameable(made)) {
          made.rename(`${made.name} (Guardian)`);
          made.data['untamable'] = true;
          made.data['treasureGuardian'] = true;
          // Publish 106's Soulbound creatures, where that publish's system is in the world.
          use<{ soulbind?(creature: Creature): void }>('forsaken-foes')?.soulbind?.(made);
        }
        if (target) made.attack(target);
        return made;
      }
      return undefined;
    }

    function dug(chest: Thing, map: Thing, by: Being, at: Required<Spot>): number[] {
      const level = Math.max(1, Math.min(TROVE, Number(map.data['level'] ?? 1)));
      const pack = PACKAGES.includes(map.data['package'] as Package)
        ? (map.data['package'] as Package)
        : pickOne(PACKAGES);
      const eodon = map.data['eodon'] === true;
      const quality =
        (chest.data['quality'] as Quality | undefined) ??
        qualityFor(level, by.skill('Cartography'), Math.random);
      chest.set('ej', true);
      chest.set('lockable', true);
      chest.set('quality', quality);
      chest.set('package', pack);
      chest.set('eodon', eodon || undefined);
      chest.set('raisedAt', engine.now());
      store.set('chests', [...(store.get<number[]>('chests') ?? []), chest.serial]);
      look(chest, quality);
      fill(chest, { level, package: pack, quality, facet: at.map, eodon }, by);
      const guardians: number[] = [];
      for (let i = between(SPAWNS[0], SPAWNS[1]); i > 0; i--) {
        const guardian = Math.random() < GUARDIAN_CHANCE;
        const made = spawn(level, at, eodon, guardian, undefined);
        if (made && guardian && made.data['treasureGuardian'] === true) guardians.push(made.serial);
      }
      return guardians;
    }

    /** A chest's look by its quality, where the client's art has it as a container; the plain chest's otherwise. */
    function look(chest: Thing, quality: Quality): void {
      const was = chest.graphic;
      engine.setGraphic(chest, QUALITY_GRAPHIC[quality]);
      if (!chest.isContainer) engine.setGraphic(chest, was);
    }

    // ---- the filling -------------------------------------------------------------------------

    function fill(chest: Thing, how: ChestHow, finder: Being): void {
      const { level, package: pack, quality, facet, eodon } = how;
      const arms = armsFacet(facet, eodon);
      const chests = locks();
      const skill = LOCK_SKILL[level] ?? 100;
      chests?.lock(chest, skill - 10, skill + 40);
      chests?.trap(chest, TRAP_POWER[level] ?? 25);
      chest.set('trapLevel', TRAP_LEVEL[level] ?? 1);
      chest.set('trapSort', 'explosion');
      // Publish 107's mysterious fragments, while Jolly Roger runs, where that system is in the world.
      use<{ chestFragment?(chest: Thing): void }>('jolly-roger')?.chestFragment?.(chest);
      if (level === STASH && pack === 'artisan')
        use<{ roll(into: Thing, rolls: number, chance: number): boolean }>(
          'armour-refinement',
        )?.roll(chest, REFINEMENT_ROLLS[quality], 0.9);
      // A map a level deeper, short of a Trove.
      let deeper = false;
      if (level < TROVE && Math.random() < DEEPER_MAP_CHANCE) {
        deeper =
          use<{
            make(
              into: Thing,
              level: number,
              facet: number,
              options?: { ej?: boolean; eodon?: boolean },
            ): Thing | undefined;
          }>('treasure-maps')?.make(chest, level + 1, facet, { ej: true, eodon }) !== undefined;
      }
      // Gold, in its own bag.
      const goldBag = bag(chest, 'bag of gold');
      let gold = between(GOLD[level]![0], GOLD[level]![1]);
      while (gold > 0) {
        const pile = Math.min(GOLD_PILE, gold);
        goldBag.add('gold', pile, { apart: true });
        gold -= pile;
      }
      // A Mage's Stash: reagents of its facet.
      if (level === STASH && pack === 'mage') {
        const regs = bag(chest, 'bag of reagents');
        const list =
          arms === 'malas' ? REAGENTS.necro : arms === 'termur' ? REAGENTS.mystic : REAGENTS.mage;
        const counts = new Map<string, number>();
        for (let i = 0; i < REAGENT_COUNT[quality]; i++) {
          const one = pickOne(list);
          counts.set(one, (counts.get(one) ?? 0) + 1);
        }
        for (const [reagent, amount] of counts) regs.add(reagent, amount);
      }
      // Gems, every kind, in their own bag.
      const gems = bag(chest, 'bag of gems');
      const each = pickOne(GEM_BASE[quality]) + (level - 1) * 5;
      for (const gem of GEMS) gems.add(gem, each);
      // An Artisan's crafting materials (Stash and Supply) and special materials (Supply).
      if (pack === 'artisan' && level <= SUPPLY)
        chest.add(pickOne(MATERIALS[quality]), MATERIAL_COUNT[level] ?? 50);
      if (pack === 'artisan' && level === SUPPLY)
        for (const kind of SPECIAL_MATERIALS[arms] ?? [])
          chest.add(kind, SPECIAL_MATERIAL_COUNT[quality], { apart: true });
      scrolls(chest, how, deeper ? level : level + 1);
      decoration(chest, how);
      specialFind(chest, how, finder);
      equipment(chest, how, finder);
    }

    /** A bag of its own look in a chest; a plain bag where the client has no such container. */
    function bag(into: Thing, kind: string): Thing {
      return into.add(kind, 1, { apart: true }) ?? into.add('bag', 1, { apart: true }) ?? into;
    }

    /** The scrolls: as many as the level (one fewer with a deeper map), of the kinds the level and facet allow. */
    function scrolls(chest: Thing, how: ChestHow, count: number): void {
      const { level, package: pack, quality, facet } = how;
      const choices: { kind: 'transcendence' | 'alacrity' | 'power'; skill: string }[] = [];
      if (level === STASH || level >= HOARD)
        for (const skill of TRANSCENDENCE_SKILLS[pack])
          choices.push({ kind: 'transcendence', skill });
      if (level >= SUPPLY)
        for (const skill of ALACRITY_SKILLS[pack]) choices.push({ kind: 'alacrity', skill });
      if (facet === FELUCCA && level >= CACHE && !how.eodon)
        for (const skill of POWER_SKILLS[pack]) choices.push({ kind: 'power', skill });
      if (choices.length === 0) return;
      for (let i = 0; i < count - 1; i++) {
        const { kind, skill } = pickOne(choices);
        if (kind === 'alacrity') {
          const scroll = use<Alacrity>('alacrity')?.make(chest, skill);
          if (!scroll) chest.add('scroll of alacrity', 1, { apart: true })?.set('skill', skill);
        } else if (kind === 'power') {
          const scroll = chest.add('power scroll', 1, { apart: true });
          scroll?.set('skill', skill);
          scroll?.set('value', POWER_VALUE[quality]);
        } else {
          const [least, most] = TRANSCENDENCE_TENTHS(facet);
          const scroll = chest.add('scroll of transcendence', 1, { apart: true });
          scroll?.set('skill', skill);
          scroll?.set('value', between(least, most) / 10);
        }
      }
    }

    /** One of the decorations, now and then. */
    function decoration(chest: Thing, how: ChestHow): void {
      const { level, package: pack, facet } = how;
      if (Math.random() >= (DECORATION_CHANCE[level] ?? 0)) return;
      if (level === SUPPLY) {
        const pack = chest.add('backpack', 1, { apart: true });
        pack?.setHue(ARTIFACT_PACK_HUE);
        artifact(pack ?? chest, pickOne(DECORATIVE_MINORS));
        return;
      }
      const list = facet === MALAS && !how.eodon ? MALAS_DECORATIONS : DECORATIONS[pack];
      chest.add(pickOne(list), 1, { apart: true });
    }

    /** One of the special finds, now and then. */
    function specialFind(chest: Thing, how: ChestHow, finder: Being): void {
      const { level, package: pack } = how;
      if (Math.random() >= (SPECIAL_CHANCE[level] ?? 0)) return;
      if (level === SUPPLY) {
        const list = [...SUPPLY_FINDS[pack], ...FUNCTIONAL_MINORS];
        const what = pickOne(list);
        if (what === 'recipe') return void chest.add('recipe scroll', 1, { apart: true });
        if (what === 'tasty treat') {
          for (let i = 0; i < 5; i++) chest.add('tasty treat', 1, { apart: true });
          return;
        }
        if (FUNCTIONAL_MINORS.includes(what)) {
          const holder = chest.add('backpack', 1, { apart: true });
          holder?.setHue(ARTIFACT_PACK_HUE);
          artifact(holder ?? chest, what);
          return;
        }
        chest.add(what, 1, { apart: true });
        return;
      }
      // An Artisan's Cache: one of its legacy recipes, as often as one of the new arms.
      if (level === CACHE && pack === 'artisan' && Math.random() < 1 / (DEEP_FINDS.length + 1))
        return void chest.add('recipe scroll', 1, { apart: true });
      const base = pickOne(DEEP_FINDS);
      const kind = Math.random() < 0.5 ? (GARGISH_OF[base] ?? base) : base;
      const made = chest.add(kind, 1, { apart: true });
      if (!made) return;
      if (kind.endsWith('octopus necklace')) gemOf(made, kind);
      if (pack === 'artisan') made.set('quality', 'exceptional');
      else magic(made, how, finder);
    }

    /** An octopus necklace's gem: its colour, and its name by it. */
    function gemOf(necklace: Thing, kind: string): void {
      const { gem, hue } = pickOne(OCTOPUS_GEMS);
      necklace.setHue(hue);
      necklace.set('gem', gem);
      necklace.rename(`${gem} ${kind}`);
    }

    /** A minor artifact by its key: the paragons' list, or the chests' own. */
    function artifact(into: Thing, key: string): Thing | undefined {
      const known: Artifact | undefined =
        PARAGON_ARTIFACTS.find((one) => one.key === key) ??
        CHEST_ARTIFACTS.find((one) => one.key === key);
      if (!known) return into.add(key, 1, { apart: true });
      const made = into.add(known.graphic, 1, { apart: true });
      if (made) dressArtifact(made, known);
      return made;
    }

    /** The magic arms, of the profession and the facet. */
    function equipment(chest: Thing, how: ChestHow, finder: Being): void {
      const { level, package: pack, facet, eodon } = how;
      const arms = armsFacet(facet, eodon);
      let count = EQUIPMENT[level] ?? 6;
      const party = use<Parties>('parties')?.membersOf(finder) ?? [finder];
      for (let i = 1; i < party.length; i++) if (Math.random() < 0.5) count++;
      const weapons = byFacet(WEAPONS[pack], arms);
      const armour = byFacet(ARMOUR[pack], arms);
      const jewels = byFacet(JEWELS, arms);
      for (let i = 0; i < count; i++) {
        const roll = random(5);
        const list = roll === 0 ? weapons : roll <= 2 ? armour : jewels;
        let made: Thing | undefined;
        for (let tries = 0; tries < 3 && !made; tries++)
          made = chest.add(pickOne(list), 1, { apart: true });
        if (made) magic(made, how, finder);
      }
    }

    /** A piece's magic: its budget by level, drawn by the chest's quality, and the finder's luck. */
    function magic(made: Thing, how: ChestHow, finder: Being): void {
      const loot = use<LootRevamp>('loot-revamp');
      if (!loot) return;
      const [least, most] = budgetRange(how.level, loot.weigh(made).most);
      const middle = Math.round((least + most) / 2);
      const [low, high] =
        how.quality === 'rusty'
          ? [least, middle]
          : how.quality === 'gold'
            ? [middle, most]
            : [least, most];
      loot.generate(made, {
        budget: between(low, high),
        luck: loot.luckOf(finder),
        felucca: how.facet === FELUCCA,
        exact: true,
      });
    }

    // ---- the lock, the grubber and the trap ---------------------------------------------------

    // Asked once every system has started: the locks start after this.
    after(0, () =>
      locks()?.watch({
        refuse(chest, by, act) {
          if (!isOurs(chest) || by.isStaff) return undefined;
          if (act === 'pick' || act === 'unlock') {
            if (guardiansUp(chest)) return 1046448; // You must first kill the guardians before you may open this chest.
            if (act === 'unlock') {
              const least = UNLOCK_MAGERY[levelOf(chest)];
              if (least === undefined || by.skill('Magery') < least) return 503099; // My spell does not seem to have an effect on that lock.
            }
            return undefined;
          }
          if (act === 'untrap' || (act === 'open' && locks()?.isTrapped(chest))) return 1159008; // That appears to be trapped, using the remove trap skill would yield better results...
          if (act === 'open' && ancientUp(chest)) return 1046448;
          return undefined;
        },
        failed(chest) {
          if (isOurs(chest)) chest.set('failedPick', true);
        },
        picked(chest, by) {
          if (!isOurs(chest) || chest.data['failedPick'] !== true) return;
          chest.set('failedPick', undefined);
          grubber(chest, by);
        },
      }),
    );

    /** A grubber comes up by a chest and makes off with a piece of its loot, if there is any to take. */
    function grubber(chest: Thing, by: Being): void {
      const at = whereOf(chest);
      if (!at) return;
      const loot = chest.contents().filter((thing) => thing.data['blessed'] !== true);
      const spot = { ...at, x: at.x + between(-1, 1), y: at.y + between(-1, 1) };
      const z = engine.standableZ(spot);
      const made = shard.spawn(GRUBBER, z === undefined ? at : { ...spot, z });
      if (!made) return;
      const taken = loot.length > 0 ? pickOne(loot) : undefined;
      // Carried in a pack of its own, to be had back from its body.
      const pack = made.pack ?? made.dress(0x0e75, 21);
      if (taken) taken.putIn(pack);
      by.tellCliloc(1159062, made, { hue: 33 }); // *A grubber appears and ganks a piece of your loot!*
      engine.announce('treasure.grubber', {
        ...engine.describe(by),
        chest: chest.serial,
        grubber: made.serial,
        took: taken?.name ?? null,
      });
    }

    /** Who is taking which chest's trap apart, by their serial. */
    const disarms = new Map<number, { chest: number; sure: boolean }>();

    function disarm(chest: Thing, by: Being): void {
      if (Number(chest.data['owner']) !== by.serial && !by.isStaff) return by.tellCliloc(1159010); // That is not your chest!
      if (disarms.has(by.serial)) return by.tellCliloc(1159059); // You are already manipulating the trigger mechanism...
      if ([...disarms.values()].some((one) => one.chest === chest.serial))
        return by.tellCliloc(1159063); // That trap is already being disarmed.
      if (ancientUp(chest)) return by.tellCliloc(1159060, by, { hue: 1150 }); // *Your attempt fails as the the mechanism jams and you are attacked by an Ancient Chest Guardian!*
      by.sound(0x241);
      by.tellCliloc(1159057, by, { hue: 1150 }); // *You delicately manipulate the trigger mechanism...*
      disarms.set(by.serial, { chest: chest.serial, sure: by.skill('Remove Trap') >= 100 });
      engine.later(DISARM_TICK, () => tick(by.serial));
    }

    function tick(serial: number): void {
      const state = disarms.get(serial);
      if (!state) return;
      const by = shard.being(serial);
      const chest = shard.thing(state.chest);
      const end = (): void => void disarms.delete(serial);
      if (!by || !chest?.exists || !locks()?.isTrapped(chest)) return end();
      if (by.dead) {
        by.tellCliloc(1159061); // Your ghostly fingers cannot manipulate the mechanism...
        return end();
      }
      const at = whereOf(chest);
      if (!at || by.map !== at.map || by.distanceTo(at) > DISARM_REACH) {
        by.tellCliloc(1159058); // You are too far away from the chest to manipulate the trigger mechanism.
        return end();
      }
      const level = levelOf(chest);
      if (state.sure) {
        // At 100 Remove Trap: one try, sure once the chest has been up long enough.
        const raised = Number(chest.data['raisedAt'] ?? 0);
        const up = engine.now() < raised ? Infinity : engine.now() - raised;
        const chance = (by.skill('Remove Trap') - 80) / (40 + (level - 1) * 10);
        if (
          up >= (SURE_DISARM_SECONDS[level] ?? 0) ||
          by.checkSkill('Remove Trap', clamp(chance), chest)
        )
          disarmed(chest, by);
        else countermeasure(chest, by);
        return end();
      }
      const skill = by.skill('Remove Trap');
      const least = Math.ceil(skill * 0.75);
      const most = least > 50 ? least + 50 : 100;
      if (by.checkSkill('Remove Trap', clamp((skill - least) / Math.max(1, most - least)), chest)) {
        disarmed(chest, by);
        return end();
      }
      countermeasure(chest, by);
      if (by.dead) return end();
      by.tellCliloc(1159057, by, { hue: 1150 }); // *You delicately manipulate the trigger mechanism...*
      engine.later(DISARM_TICK, () => tick(serial));
    }
    const clamp = (chance: number): number => Math.min(1, Math.max(0, chance));

    function disarmed(chest: Thing, by: Being): void {
      locks()?.disarm(chest);
      by.tellCliloc(1159009, by, { hue: 1150 }); // You successfully disarm the trap!
      engine.announce('treasure.disarmed', {
        ...engine.describe(by),
        chest: chest.serial,
        level: levelOf(chest),
      });
    }

    /** A failure: the trap's fire on them and their party about them, and an Ancient Chest Guardian if none is up. */
    function countermeasure(chest: Thing, by: Being): void {
      const trapLevel = Number(chest.data['trapLevel'] ?? 1);
      const harm = use<{
        harm(target: Being, amount: number, kinds: Record<string, number>): void;
      }>('combat');
      const party = use<Parties>('parties')?.membersOf(by) ?? [by];
      for (const one of party) {
        if (one.dead || one.map !== by.map || one.distanceTo(by) > 2) continue;
        const amount = between(10, 30) * trapLevel;
        if (harm) harm.harm(one, amount, { fire: 100 });
        else one.damage(amount);
        one.tellCliloc(503000, one, { hue: 0x2a }); // Your skin blisters from the heat!
      }
      engine.sparkle({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x36bd, 0x307);
      if (ancientUp(chest)) return;
      const at = whereOf(chest);
      if (!at) return;
      const made = spawn(levelOf(chest), at, chest.data['eodon'] === true, false, by);
      if (!made) return;
      made.rename(ANCIENT_GUARDIAN.name);
      made.data['untamable'] = true;
      made.data['ancientGuardian'] = chest.serial;
      made.setHue(ANCIENT_GUARDIAN.hue);
      made.setBaseStat('str', Math.trunc(made.rawStats.str * ANCIENT_GUARDIAN.str));
      made.setBaseStat('int', Math.trunc(made.rawStats.int * ANCIENT_GUARDIAN.int));
      made.setBaseStat('dex', Math.trunc(made.rawStats.dex * ANCIENT_GUARDIAN.dex));
      for (const name of engine.skillNames()) {
        const points = made.skill(name);
        if (points > 0) made.setSkill(name, points * ANCIENT_GUARDIAN.skills);
      }
      made.setHitsMax(made.hitsMax * ANCIENT_GUARDIAN.hits);
      made.setHits(made.hitsMax);
      made.setVitalsQuietly({ stam: made.stamMax, mana: made.manaMax });
      made.showAfresh();
      const still = serials(chest, 'ancientGuardians').filter(alive(chest));
      if (chest.data['guardiansRun'] !== undefined) {
        // Kept with a start of the shard from before creatures were saved: those left of then, and no start.
        chest.set('guardians', serials(chest, 'guardians').filter(alive(chest)));
        chest.set('guardiansRun', undefined);
      }
      chest.set('ancientGuardians', [...still, made.serial]);
      engine.announce('treasure.guardian', {
        ...engine.describe(by),
        chest: chest.serial,
        guardian: made.serial,
        kind: made.kind,
      });
    }

    // An Ancient Chest Guardian leaves nothing on its body.
    onDeath((victim) => {
      if (victim.data['ancientGuardian'] === undefined) return;
      engine.later(0, () => {
        const body = shard
          .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
          .filter((thing) => thing.graphic === 0x2006)
          .at(-1);
        for (const thing of body?.contents() ?? []) thing.remove();
      });
    });

    // A guardian led too far from its chest is brought back about it.
    every(5, () => {
      if (!ej()) return;
      for (const chest of risen()) {
        const at = whereOf(chest);
        if (!at) continue;
        for (const serial of serials(chest, 'guardians')) {
          const guardian = guardianOf(chest, serial);
          if (!guardian) continue;
          if (guardian.map === at.map && guardian.distanceTo(at) <= GUARDIAN_LEASH) continue;
          for (let tries = 0; tries < 10; tries++) {
            const x = at.x - 3 + random(7),
              y = at.y - 3 + random(7);
            const z = engine.standableZ({ map: at.map, x, y });
            if (z === undefined) continue;
            guardian.moveTo({ map: at.map, x, y, z });
            break;
          }
        }
      }
    });

    // ---- the trap training kits -------------------------------------------------------------

    function train(kit: Thing, by: Being): void {
      if (!by.pack || !kit.isWithin(by.pack)) return by.tellCliloc(1159010); // That is not your chest!
      if (kit.kind === 'circuit trap training kit') return circuit(kit, by);
      if (kit.kind === 'cylinder trap training kit')
        return use<PuzzleChests>('puzzle-chests')?.train(kit, by, () => trained(kit, by));
      if (kit.kind === 'slider trap training kit') return slider(kit, by);
    }

    function trained(kit: Thing, by: Being): void {
      by.tellCliloc(1159009); // You successfully disarm the trap!
      by.checkSkill('Remove Trap', clamp(by.skill('Remove Trap') / 100), kit);
    }

    /** The circuit: a path through a grid of nodes, from the top left to the bottom right, stepped by the directional controls. */
    function circuit(kit: Thing, by: Being): void {
      let path = kit.data['path'] as number[] | undefined;
      let size = Number(kit.data['size'] ?? 0) as 9 | 16 | 25;
      if (!path || path.length === 0) {
        size = circuitSize(by.baseSkill('Remove Trap'));
        path = [...pickOne(CIRCUIT_PATHS[size])];
        kit.set('path', path);
        kit.set('size', size);
        kit.set('progress', [0]);
      }
      const progress = (kit.data['progress'] as number[] | undefined) ?? [0];
      const side = Math.sqrt(size);
      trapCircuitSheet({ size, stepped: progress }).showThen(by, (answer) => {
        const way = answer?.pressed;
        if (!kit.exists || !by.pack || !kit.isWithin(by.pack)) return;
        if (way === undefined) return void kit.set('progress', [0]);
        step(kit, by, way, side, size);
      });
    }

    function step(kit: Thing, by: Being, way: string, side: number, size: number): void {
      const path = (kit.data['path'] as number[] | undefined) ?? [];
      const progress = [...((kit.data['progress'] as number[] | undefined) ?? [0])];
      const current = progress[progress.length - 1]!;
      const pick =
        way === 'up'
          ? current - side
          : way === 'down'
            ? current + side
            : way === 'left'
              ? current % side === 0
                ? -1
                : current - 1
              : (current + 1) % side === 0
                ? -1
                : current + 1;
      if (pick < 0 || pick > size - 1) {
        by.hear(0x5b6);
        return circuit(kit, by);
      }
      const next = path[progress.length];
      if (pick === next && pick === size - 1) {
        kit.set('path', undefined);
        kit.set('progress', undefined);
        return trained(kit, by);
      }
      if (pick === next) {
        by.hear(0x1f4);
        kit.set('progress', [...progress, pick]);
        return circuit(kit, by);
      }
      by.tellCliloc(1159013); // You fail to disarm the trap and reset it.
      kit.set('progress', [0]);
    }

    /** The slider: eight pieces of a picture in a frame of nine, slid into the empty place until they are in order. */
    function sliderOrder(kit: Thing): number[] {
      let order = kit.data['order'] as number[] | undefined;
      if (!order || order.length !== 9) {
        const style = random(SLIDER_STYLES);
        kit.set('style', style);
        order = shuffle(style);
        kit.set('order', order);
      }
      return order;
    }
    /** A shuffle that can be solved: an even count of pieces out of order. */
    function shuffle(style: number): number[] {
      const first = SLIDER_FIRST + style * 9;
      const pieces = Array.from({ length: 8 }, (_, i) => first + i);
      for (let i = pieces.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [pieces[i], pieces[j]] = [pieces[j]!, pieces[i]!];
      }
      let inversions = 0;
      for (let i = 0; i < pieces.length; i++)
        for (let j = i + 1; j < pieces.length; j++) if (pieces[i]! > pieces[j]!) inversions++;
      if (inversions % 2 === 1) [pieces[0], pieces[1]] = [pieces[1]!, pieces[0]!];
      const empty = random(9);
      return [...pieces.slice(0, empty), 0, ...pieces.slice(empty)];
    }
    const SLIDES: readonly (readonly number[])[] = [
      [1, 3],
      [0, 2, 4],
      [1, 5],
      [0, 4, 6],
      [1, 3, 5, 7],
      [2, 4, 8],
      [3, 7],
      [4, 6, 8],
      [5, 7],
    ];

    function slider(kit: Thing, by: Being): void {
      const order = sliderOrder(kit);
      const style = Number(kit.data['style'] ?? 0);
      sliderSheet({ style, order }).showThen(by, (answer) => {
        if (!answer || !kit.exists || !by.pack || !kit.isWithin(by.pack)) return;
        slide(kit, by, answer.pressed.slide);
      });
    }

    function slide(kit: Thing, by: Being, pick: number): void {
      const order = [...sliderOrder(kit)];
      const empty = order.indexOf(0);
      if (!SLIDES[pick]!.includes(empty)) {
        by.hear(0x051);
        return slider(kit, by);
      }
      by.hear(0x42);
      order[empty] = order[pick]!;
      order[pick] = 0;
      kit.set('order', order);
      const first = SLIDER_FIRST + Number(kit.data['style'] ?? 0) * 9;
      if (order[0] === 0 && order.slice(1).every((piece, i) => piece === first + i)) {
        kit.set('order', undefined);
        return trained(kit, by);
      }
      slider(kit, by);
    }

    provide('forgotten-treasures', {
      dug,
      fill,
      spawn,
      disarm,
      train,
      disarming: (by) => disarms.has(by.serial),
      status: () => ({
        disarming: [...disarms].map(([serial, one]) => ({
          by: shard.being(serial)?.name ?? String(serial),
          chest: one.chest,
          level: Number(shard.thing(one.chest)?.data['level'] ?? 1),
        })),
        ancientGuardians: risen().reduce(
          (sum, chest) => sum + serials(chest, 'ancientGuardians').filter(alive(chest)).length,
          0,
        ),
        kitPrice: KIT_PRICE,
      }),
    } satisfies ForgottenTreasures);
  },
  {
    about:
      "Endless Journey's treasure chests (Publish 105): quality by Cartography, guardians of the level and facet, locks by level with Magic Unlock to a Cache, the grubber, the trap that only Remove Trap takes apart with its Ancient Chest Guardians, the chests' bags, arms, scrolls, decorations and finds, and the trap training kits.",
    since: 'ej',
  },
);
