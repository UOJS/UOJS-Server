import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  ARMIES,
  ARMY_NAMES,
  ARTIFACTS,
  CAULDRON_CHARGES,
  CORA_RESPAWN,
  CORA_SPOT,
  DAY,
  DIRECTION_WORDS,
  FELUCCA,
  FOUR_HOURS,
  GARGISH,
  GATES,
  GATE_SPREAD,
  GROWTH,
  HARVEST_MAP_USES,
  LEVEL1,
  LEVEL1_KINDS,
  LEVEL3,
  LEVEL3_AREAS,
  LUMBER_SPOTS,
  MINER_SPOTS,
  POOL_CENTRE,
  POOL_HITS,
  POOL_REGION,
  POOL_TILES,
  POOL_WALLS,
  RESTART_MINUTES,
  REWARDS,
  SCHOOLS,
  SCHOOL_RANGE,
  SCHOOL_SHOWN,
  SMELTER_USES,
  TRAMMEL,
  VELA_SPOT,
  VOID_KINDS,
  WAVE_BONUS,
  WAYS,
  WOODSMAN_USES,
  artifactChance,
  battlePoints,
  creatureStage,
  kindOfRoll,
  killScore,
  nextWaveSeconds,
  rollTop,
  stageOf,
  waveSize,
} from './_data.ts';
import {
  button,
  column,
  previews,
  row,
  text,
  window,
  windowKind,
  type Laid,
} from '../../_ui/index.ts';
import { rewardsSheet, showRewardsList, type RewardRow, type RewardsView } from '../_turn-in.ts';
import { METALS, WOODS, boardKind, ingotKind, materialOf } from '../../crafting/_materials.ts';

// ---- the windows --------------------------------------------------------------------------------

/** Vela's rewards (a kind of its own: it was the veteran rewards' before). */
const REWARDS_WINDOW = windowKind(0x7670, import.meta.url, "Vela's Void Pool rewards");
const STATUS_WINDOW = windowKind(0x7f7c, import.meta.url, "the Void Pool's standing");

/** Vela's rewards for so many points: each in its material's colour where it may be had, grey where not. */
const rewardsView = (points: number): RewardsView<number> => ({
  title: { cliloc: 1152531 }, // The Void Pool
  points,
  balance: `Reward points: ${points}`,
  verb: 'Buy',
  described: 3,
  rewards: REWARDS.map((def, index): RewardRow<number> => {
    const material = [...METALS, ...WOODS].find((one) => one.name === def.material);
    return {
      key: index,
      graphic: def.graphic,
      hue: points >= def.points ? (material?.hue ?? 0) : 0x3e9,
      name: { cliloc: def.cliloc },
      cost: def.points,
    };
  }),
});

/** Where the battle for the Void Pool stands, and their part in it, as lines; and OK. */
const statusSheet = (lines: readonly string[]): Laid<'okay'> =>
  window<'okay'>(
    { title: { cliloc: 1152531 }, width: 380, gap: 'm', kind: STATUS_WINDOW }, // The Void Pool
    column(
      { gap: 's' },
      lines.map((line, i) => text(line, { wrap: true, ...(i === 0 ? { tone: 'heading' } : {}) })),
    ),
    row(
      { justify: 'end', width: 'grow' },
      button('okay', {
        look: 'okay',
        label: text({ cliloc: 1011036 }, { tone: 'label', width: 80 }), // OKAY
      }),
    ),
  );

previews(
  'void pool',
  {
    "Vela's rewards": () => rewardsSheet(rewardsView(450), 0, REWARDS_WINDOW),
    "Vela's rewards, the last page": () => rewardsSheet(rewardsView(6000), 9, REWARDS_WINDOW),
    'between battles': () =>
      statusSheet([
        'The Void Pool (Felucca)',
        'Next battle: starts in 12 min.',
        'Your score this battle: 0',
        'Your best single battle: 1240',
        'Your overall total: 5210',
        'Your reward points: 450 (see Vela in Cove for rewards)',
        'Best wave: 14 (2026-03-02, 9100 points)',
      ]),
    'not defended': () =>
      statusSheet([
        'The Void Pool (Trammel)',
        'The pool is not defended on this facet.',
        'Your score this battle: 0',
        'Your best single battle: 0',
        'Your overall total: 0',
        'Your reward points: 0 (see Vela in Cove for rewards)',
      ]),
  },
  {
    description:
      "The Void Pool of Covetous: Vela's rewards for its points, and where the battle stands.",
    file: import.meta.url,
  },
);

/**
 * High Seas' revamped Covetous and its Void Pool (Publish 76, 15 June 2012),
 * on Felucca and Trammel.
 *
 * - **The Void Pool** (the second level): "the players' task is to defend
 *   the Void Pool from Cora's minions. Cora will invade the dungeon with
 *   endless waves of monsters. Each wave is tougher than the last. The
 *   monsters do not drop loot, and instead players score points for making
 *   kills or assisting in making kills." Fifteen minutes after the last
 *   battle (1152526), with someone in the pool's region, a battle begins
 *   (1152527) against one of Cora's five armies, chosen afresh: the abyss,
 *   Repond, the undead, reptiles or elementals. Each wave (1152528) comes
 *   through two gates, one and a half times the greater of five and twice
 *   the wave's root of them, at the wave's level, and makes for the pool by
 *   its two ways; the next comes ten seconds after the first and then every
 *   30 to 90 seconds, the sooner the later the wave. Each of them in the
 *   pool's walls batters them three times in four each second, and half of
 *   those blows tell (1152529); the fifteenth, and the battle is lost
 *   (1152530). Their bodies hold nothing (1152684) and are gone in a minute.
 * - **Points.** A kill counts to the battle's score of each who harmed it
 *   (their pets for them) by its level, and clearing a wave adds 125 times
 *   its stage to each who helped and is there. At the battle's end each
 *   there is told how they did (1152650) and given reward points (1152649):
 *   each wave they helped with counts its own stage (twice on Felucca), the
 *   stage being none for the first wave and then one for every five waves.
 *   The game's scripts count every wave at the battle's last stage, which
 *   pays the early waves as the late ones: not followed. The best single
 *   battle, each one's best and total score, and the twenty best battles are
 *   kept for each facet; a new best wave is told to all.
 * - **Vela** the sorceress in Cove ("Once you have gained enough void pool
 *   points visit Vela the Sorceress in Cove") gives the rewards for points:
 *   cauldrons of transmutation (bronze to verite, ash to bloodwood), harvest
 *   maps and smelter's and woodsman's talismans of the coloured metals and
 *   woods, a temporary forge and the magical fish finder, the Bracelet of
 *   Protection, Hephaestus and Blight of the Tundra (and their gargish forms),
 *   into the pack (1073621; else 1074361).
 * - **Covetous's other levels**: the first's gazers, headless and harpies
 *   are the revamp's own (the strange gazer, headless miner, dazzled harpy
 *   and vampire mongbat: game/creatures/world-spawns.ts asks `revise`), the Void Pool's
 *   region and the third level keep none of the old points: the third
 *   level's nine areas are kept by Cora's armies themselves, levels five to
 *   fifteen, each area of an army chosen again two to five minutes after it
 *   is cleared, its kills counting to the overall scores. Cora comes in her
 *   lair an hour or an hour and a half after she is slain.
 * - **The artifacts**: from the eleventh wave a void creature slain gives
 *   one who fought it one of the five (the Prismatic Lenses, Brightblade,
 *   Bracelet of Protection, Blight of the Tundra and Hephaestus) one time in
 *   a thousand and a thousandth more for each wave past the tenth (sixty at
 *   most), Cora three times in ten (1062317); a gargoyle the gargish form.
 * - No magic takes anyone to the Void Pool's region, and nothing is marked
 *   there ("Use of travel spells near the Void Pool in Covetous is
 *   impossible").
 * - **The rewards' ways**: a harvest map leads to a vein or a stand of trees
 *   (its place and facet in its tooltip); whoever has it in their pack and
 *   digs or chops there finds its metal or wood, the place never worked out,
 *   for its uses. A smelter's talisman worn makes smelting its ore sure, for
 *   any skill; a woodsman's gives two to five logs more of its wood. A
 *   cauldron, placed in one's own house, turns three ingots, ore, boards or
 *   logs of its material into one ingot or board of the next (gold to agapite
 *   and so on), 5,000 of them. A temporary forge stands two to five tiles
 *   away, anywhere but in a house, and its owner may destroy it with an axe
 *   (it cannot be re-deeded). The fish finder shows where fish are
 *   schooling (150 schools on Felucca and Trammel, 50 on Ilshenar and
 *   Tokuno), and a fisher with it in their pack within twenty tiles of one
 *   is ten times as likely to catch the waters' rare fish (game/skills/fishing.ts),
 *   until the school moves on five to eight minutes after it is first fished.
 *   Deeds, maps and talismans last a day; a cauldron, a forge and a finder
 *   four hours (1072515).
 *
 * Staff place the pool, Vela and Cora's lair (`[voidpool`, POST
 * /api/world/void-pool, the panel's World tools) and may start or end a
 * battle; events `void-pool.started`, `.wave`, `.lost`, `.points` (also as
 * a battle the shard stopped in is paid when the scripts are read again),
 * `.artifact`, `.reward`, `.record`. Offered as "void-pool".
 */

const FACETS = [FELUCCA, TRAMMEL] as const;
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const inRect = (rect: readonly [number, number, number, number], at: { x: number; y: number }) =>
  at.x >= rect[0] && at.x < rect[0] + rect[2] && at.y >= rect[1] && at.y < rect[1] + rect[3];
const inPool = (at: { x: number; y: number }): boolean =>
  POOL_REGION.some((rect) => inRect(rect, at));
const GATE = 0x0f6c;
const VOID_CORPSE = 'voidCorpse';
const POINTS = 'voidPoolPoints';
const REGION = 'Void Pool';
const STUCK = 120;
const TALISMAN_LAYER = 9;

interface Wave {
  wave: number;
  stage: number;
  creatures: Set<number>;
  credit: Set<number>;
  /** How many of it have yet to come through the gates. */
  coming: number;
}
interface Battle {
  ongoing: boolean;
  wave: number;
  hits: number;
  army: number;
  nextStart: number;
  nextWave: number;
  waves: Wave[];
  score: Map<number, number>;
}
interface Stats {
  bestSingle: Record<string, number>;
  overall: Record<string, number>;
  top: { total: number; date: string; score: Record<string, number> }[];
  bestWave?: { waves: number; total: number; date: string; score: Record<string, number> };
}
interface Placed {
  maps: Record<string, { pool: number[]; vela?: number; coraAt?: number }>;
}
type Point = {
  id: string;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  entries: readonly { kind: string; max: number }[];
  since?: string;
  until?: string;
};
const ERAS = ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'];
const before = (a: string | undefined, b: string): boolean =>
  a === undefined || ERAS.indexOf(a) < ERAS.indexOf(b);

export interface VoidPool {
  /** A character's Void Pool reward points. */
  points(who: Being): number;
  addPoints(who: Being, amount: number): number;
  /** A creature of Covetous comes into its strength (its script asks, a moment after it is made). */
  grow(creature: Creature): void;
  /** A creature of the pool has died; the killer, if any, has its credit though the blow that killed it was its first. */
  died(creature: Creature, corpse: Thing | undefined, killer?: Being): void;
  coraThinks(cora: Creature): void;
  /** Someone has stepped onto one of Cora's cracks: all their mana is drained. */
  crackStepped(crack: Thing, who: Being): void;
  /** Steers a wave's creature along its way to the pool (game/creatures/creatures.ts asks). */
  steer(creature: Creature): number | undefined;
  showRewards(by: Being, vela?: Being): void;
  buy(by: Being, index: number): string | { error: string };
  showStatus(by: Being): void;
  /** The best wave board read: the record battle of the reader's facet, and each defender's score in it. */
  showBestWave(by: Being): void;
  /** Whether a fisher is within reach of a fish school with a fish finder in their pack, marking it fished (game/skills/fishing.ts asks). */
  schoolFor(by: Being): boolean;
  useFishFinder(finder: Thing, by: Being): void;
  /** The metal or wood a harvest map in someone's pack forces where they dig or chop (game/crafting/gathering.ts asks): its name, with the map spent a use. */
  harvestMapFor(
    by: Being,
    what: 'ore' | 'wood',
    at: { map: number; x: number; y: number },
    bank: number,
    spend?: boolean,
  ): string | undefined;
  /** Whether a worn smelter's talisman makes this smelt sure (game/crafting/gathering.ts asks), spending a use. */
  smelterAssists(by: Being, metal: string | undefined): boolean;
  /** How many more logs a worn woodsman's talisman gives (game/crafting/gathering.ts asks), spending a use. */
  woodsmanBonus(by: Being, wood: string | undefined): number;
  useCauldronDeed(deed: Thing, by: Being): void;
  useCauldron(cauldron: Thing, by: Being): void;
  useForgeDeed(deed: Thing, by: Being): void;
  /** An axe taken to a temporary forge by its owner destroys it (game/crafting/gathering.ts asks): true if it was one. */
  chop(by: Being, thing: Thing): boolean;
  /** Makes a reward as Vela gives it, for staff and the shop. */
  makeReward(into: Thing, index: number): Thing | undefined;
  /** Makes one of the rewards by its kind and material, as Vela gives it: Time of Legends' bulk orders give them too (game/features/bulk-orders/index.ts). */
  makeKept(into: Thing, kind: string, material: string): Thing | undefined;
  /** The world's spawn points as the revamp has them (game/creatures/world-spawns.ts asks). */
  revise(point: Point): readonly Point[] | undefined;
  travelForbidden(how: string, spot: Spot): string | undefined;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
  /** What Vela's tooltip adds: "Covetous Void Pool Reward Vendor". */
  beingTooltip(who: Being): readonly { cliloc: number }[];
  place(): number;
  remove(): number;
  staff(action: string, options?: { map?: number }): string | { error: string };
  status(): Record<string, unknown>;
}

export default system(
  'void-pool',
  ({ engine, shard, store, provide, use, every, after, region, onHurt, forbid, command }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const placed = (): Placed => store.get<Placed>('placed') ?? { maps: {} };
    const isPlaced = (map: number): boolean => placed().maps[String(map)] !== undefined;
    /** Cora the Sorceress, wherever she stands: asked of the creatures by kind, not of every creature in the world. */
    const coras = () => engine.creaturesOfKind((kind) => kind === 'corathesorceress');
    const statsOf = (map: number): Stats =>
      store.get<Stats>(`stats:${map}`) ?? { bestSingle: {}, overall: {}, top: [] };
    const saveStats = (map: number, stats: Stats): void => store.set(`stats:${map}`, stats);
    const facetName = (map: number): string => (map === FELUCCA ? 'Felucca' : 'Trammel');

    for (const map of FACETS) region(REGION, POOL_REGION, { map });
    const playersIn = (map: number): Being[] =>
      shard.players().filter((who) => who.map === map && inPool(who) && !who.isStaff);
    const tellRegion = (map: number, cliloc: number, args?: string, hue?: number): void => {
      for (const who of shard.players())
        if (who.map === map && inPool(who))
          who.tellCliloc(cliloc, undefined, {
            ...(args !== undefined ? { args } : {}),
            ...(hue !== undefined ? { hue } : {}),
          });
    };

    // ---- points ------------------------------------------------------------------------------

    const points = (who: Being): number => {
      const kept = who.saved[POINTS];
      return typeof kept === 'number' && Number.isFinite(kept) ? kept : 0;
    };
    function addPoints(who: Being, amount: number): number {
      const total = Math.max(0, points(who) + amount);
      who.save(POINTS, total);
      return total;
    }

    // ---- who harmed whom ---------------------------------------------------------------------

    const harmed = new Map<number, Set<number>>();
    /** Who is credited with harming one of the pool's creatures: a player, or a pet's master. */
    function credit(who: Being, by: Being | undefined): void {
      if (who.isPlayer || !by) return;
      if (who.data['covetousLevel'] === undefined && who.kind !== 'corathesorceress') return;
      const player = by.isPlayer ? by : by.master?.isPlayer ? by.master : undefined;
      if (!player) return;
      const set = harmed.get(who.serial) ?? new Set<number>();
      set.add(player.serial);
      harmed.set(who.serial, set);
    }
    // The blow that kills is not told as harm: the killer is credited at the death (died).
    onHurt(credit);

    // ---- growth -------------------------------------------------------------------------------

    function grow(creature: Creature): void {
      if (creature.gone || creature.dead) return;
      const def = VOID_KINDS[creature.kind];
      if (!def) return;
      const kept = creature.data['covetousLevel'];
      const level = typeof kept === 'number' ? kept : 60;
      creature.data['covetousLevel'] = level;
      if (creature.data['grown'] === true) return;
      creature.data['grown'] = true;
      const stage = creatureStage(level);
      if (stage <= 1) return;
      const jitter = (): number => between(-5, 5);
      for (const skill of [
        'Resisting Spells',
        'Tactics',
        'Wrestling',
        'Anatomy',
        ...(def.mage ? ['Magery', 'Evaluating Intelligence', 'Meditation'] : []),
      ]) {
        const raised = (GROWTH.skillMax / GROWTH.maxStage) * stage + jitter();
        if (raised > creature.baseSkill(skill))
          creature.setSkill(skill, Math.min(GROWTH.skillMax, raised));
      }
      const resist = Math.trunc(GROWTH.resistMax / GROWTH.maxStage) * stage;
      const own = creature.resists;
      const resists = {
        physical: resist + jitter() - (own.physical ?? 0),
        fire: resist + jitter() - (own.fire ?? 0),
        cold: resist + jitter() - (own.cold ?? 0),
        poison: resist + jitter() - (own.poison ?? 0),
        energy: resist + jitter() - (own.energy ?? 0),
      };
      creature.setResistMod('covetous level', resists);
      // Kept with it, to be laid on again after a restart: a change to resistances is not saved.
      creature.data['covetousResists'] = resists;
      const stat = (most: number): number => Math.trunc(most / GROWTH.maxStage) * stage + jitter();
      for (const [name, most] of [
        ['str', GROWTH.str],
        ['dex', GROWTH.dex],
        ['int', GROWTH.int],
      ] as const) {
        const raised = Math.min(most, stat(most));
        if (raised > creature.rawStats[name]) creature.setRawStat(name, raised);
      }
      const vital = (most: number): number =>
        Math.min(most, Math.trunc(most / 60) * level + jitter());
      const hits = vital(GROWTH.hits);
      if (hits > creature.hitsMax) {
        creature.setHitsMax(hits);
        creature.setHits(hits);
      }
      const mana = vital(def.mage ? GROWTH.mana.magic : GROWTH.mana.plain);
      creature.setVitalsQuietly({ stam: vital(GROWTH.stam), mana });
    }

    // ---- the battles -------------------------------------------------------------------------

    // A wave's gates are never saved now; any kept from when they were are taken away.
    after(0, () => {
      for (const serial of store.get<number[]>('gates') ?? []) shard.thing(serial)?.remove();
      store.delete('gates');
    });

    const battles = new Map<number, Battle>();
    const battleOf = (map: number): Battle => {
      let battle = battles.get(map);
      if (!battle) {
        battle = {
          ongoing: false,
          wave: 0,
          hits: POOL_HITS,
          army: 0,
          nextStart: engine.now() + RESTART_MINUTES * 60,
          nextWave: 0,
          waves: [],
          score: new Map(),
        };
        battles.set(map, battle);
      }
      return battle;
    };
    /**
     * What a battle has earned so far, kept as it is earned: the battle itself is of the moment, its
     * creatures and waves not saved, so a restart or a reading of the scripts ends it, and what was
     * earned in it is paid as the scripts are read again, as a battle lost pays it.
     */
    interface Ledger {
      wave: number;
      army: number;
      /** Each defender's waves helped with, by the stage of each. */
      credits: Record<string, number[]>;
      score: Record<string, number>;
    }
    const ledgerKey = (map: number): string => `battle:${map}`;
    function keepLedger(map: number): void {
      const battle = battleOf(map);
      if (!battle.ongoing) return void store.delete(ledgerKey(map));
      const credits: Record<string, number[]> = {};
      for (const wave of battle.waves)
        for (const serial of wave.credit) (credits[String(serial)] ??= []).push(wave.stage);
      store.set(ledgerKey(map), {
        wave: battle.wave,
        army: battle.army,
        credits,
        score: Object.fromEntries(
          [...battle.score].map(([serial, value]) => [String(serial), value]),
        ),
      } satisfies Ledger);
    }

    /** Which battle a wave's creature is of, by serial. */
    const waveOf = new Map<number, { map: number; wave: Wave }>();
    /** Each wave creature's way to the pool, how far along it is, and since when it has made for its present step. */
    const ways = new Map<number, { way: number; step: number; since: number }>();

    function start(map: number): void {
      const battle = battleOf(map);
      clearBattle(map, false);
      Object.assign(battle, {
        ongoing: true,
        wave: 0,
        hits: POOL_HITS,
        army: random(ARMIES.length),
        nextStart: Number.POSITIVE_INFINITY,
        waves: [],
        score: new Map(),
      });
      tellRegion(map, 1152527, undefined, 0x2b); // The battle for the Void Pool is beginning now!
      shard.emit('started', { map, army: ARMY_NAMES[battle.army] });
      spawnWave(map);
    }

    function spawnWave(map: number): void {
      const battle = battleOf(map);
      battle.wave++;
      const stage = stageOf(battle.wave);
      const count = waveSize(battle.wave);
      const wave: Wave = {
        wave: battle.wave,
        stage,
        creatures: new Set(),
        credit: new Set(),
        coming: count,
      };
      battle.waves.push(wave);
      tellRegion(map, 1152528, String(battle.wave)); // Wave ~1_WAVE~ has begun!
      const gates = GATES.map((at) => {
        // Never saved, and closed whatever comes: a restart or a reading of the scripts leaves none open.
        const gate = shard.create(GATE, { map, ...at }, 1, { passing: true });
        gate?.setFixed(true);
        engine.soundAt({ map, ...at }, 0x20e);
        return gate;
      });
      engine.later(count * 0.8, () => {
        for (const gate of gates) {
          const at = gate?.spot;
          if (!gate?.exists || !at) continue;
          engine.sparkle({ map, x: at.x, y: at.y, z: at.z ?? 0 }, 0x376a, 0x201);
          gate.remove();
        }
      });
      const army = ARMIES[battle.army]!;
      for (let i = 0; i < count; i++) {
        const gate = GATES[i % 2]!;
        const kind = army[kindOfRoll(between(0, rollTop(stage)))]!;
        after(i * 0.75, () => {
          wave.coming--;
          if (!battle.ongoing || !battle.waves.includes(wave)) return;
          const at = spotNear({ map, ...gate }, GATE_SPREAD / 2);
          // A battle is of the moment: its creatures are not saved, and a restart ends it.
          const made = engine.makeCreature(kind, at, 1, undefined, { passing: true });
          if (!made) return;
          made.data['covetousLevel'] = battle.wave;
          made.data['voidSpawn'] = true;
          made.data['steeredBy'] = 'void-pool';
          made.setHome({ map, ...POOL_CENTRE }, 1);
          grow(made);
          wave.creatures.add(made.serial);
          waveOf.set(made.serial, { map, wave });
          ways.set(made.serial, { way: i % 2, step: 0, since: engine.now() });
        });
      }
      battle.nextWave = engine.now() + nextWaveSeconds(battle.wave, between);
      keepLedger(map);
      shard.emit('wave', { map, wave: battle.wave, stage, creatures: count });
    }

    function spotNear(at: Required<Spot>, spread: number): Required<Spot> {
      for (let tries = 0; tries < 25; tries++) {
        const [x, y] = [at.x + between(-spread, spread), at.y + between(-spread, spread)];
        const z = engine.standableZ({ map: at.map, x, y });
        if (z !== undefined) return { map: at.map, x, y, z };
      }
      return at;
    }

    function wallsHit(map: number): void {
      const battle = battleOf(map);
      if (Math.random() < 0.5) battle.hits--;
      tellRegion(map, 1152529); // The Void Pool walls have been damaged! Defend the Void Pool!
      engine.sparkle(
        {
          map,
          x: POOL_CENTRE.x + between(-3, 3),
          y: POOL_CENTRE.y + between(-3, 3),
          z: POOL_CENTRE.z + 5,
        },
        [0x36bd, 0x36b0, 0x3728][random(3)]!,
        0x307,
      );
      if (battle.hits <= 0 && battle.ongoing) lose(map);
    }

    function lose(map: number): void {
      const battle = battleOf(map);
      battle.ongoing = false;
      tellRegion(map, 1152530); // Cora's forces have destroyed the Void Pool walls. The battle is lost!
      record(map, battle.wave, battle.score);
      battle.nextStart = engine.now() + RESTART_MINUTES * 60;
      tellRegion(map, 1152526, String(RESTART_MINUTES)); // The battle for the Void Pool will begin in ~1_VALUE~ minutes.
      for (const who of playersIn(map)) {
        const stages = battle.waves
          .filter((one) => one.credit.has(who.serial))
          .map((one) => one.stage);
        pay(map, who.serial, stages);
        const score = battle.score.get(who.serial);
        if (score === undefined) continue;
        const helped = battle.waves.filter(
          (one) => one.wave > 2 && one.credit.has(who.serial),
        ).length;
        // During the battle, you helped fight back ~1_COUNT~ out of ~2_TOTAL~ waves of enemy forces. Your final wave was ~3_MAX~. Your total score for the battle was ~4_SCORE~ points.
        who.tellCliloc(1152650, undefined, {
          args: `${helped}\t${battle.wave}\t${battle.wave}\t${score}`,
        });
      }
      // Who scored in it, in the region at its end (the Town Cryer's A Forced Sacrifice asks, from Endless Journey).
      const scored = playersIn(map)
        .filter((who) => battle.score.has(who.serial))
        .map((who) => who.serial);
      shard.emit('lost', { map, wave: battle.wave, army: ARMY_NAMES[battle.army], scored });
      store.delete(ledgerKey(map));
      clearBattle(map, true);
    }

    /** A defender's reward points for the waves they helped with, by their stages: in the game or out of it. */
    function pay(map: number, serial: number, stages: readonly number[]): void {
      const earned = battlePoints(stages, map === FELUCCA);
      if (earned <= 0) return;
      const who = shard.being(serial);
      const books = who ? undefined : engine.character(serial);
      const before = who ? points(who) : Number(books?.saved[POINTS] ?? 0) || 0;
      const total = Math.max(0, before + earned);
      if (who) who.save(POINTS, total);
      else if (books) books.save(POINTS, total);
      else return;
      // For your participation in the Battle for the Void Pool on ~1_FACET~, you have received ~2_POINTS~ reward points.
      who?.tellCliloc(1152649, undefined, { args: `${facetName(map)}\t${earned}` });
      shard.emit('points', {
        ...(who ? engine.describe(who) : { serial, name: shard.nameOf(serial) ?? null }),
        map,
        points: earned,
        total,
      });
    }

    // A battle the shard stopped in the middle of (a restart, or the scripts read again) is paid now: each
    // defender's points for the waves they helped with, and its scores kept, as had it been lost.
    after(0, () => {
      for (const map of FACETS) {
        const ledger = store.get<Ledger>(ledgerKey(map));
        if (!ledger) continue;
        store.delete(ledgerKey(map));
        for (const [serial, stages] of Object.entries(ledger.credits))
          pay(map, Number(serial), stages);
        record(
          map,
          ledger.wave,
          new Map(Object.entries(ledger.score).map(([serial, value]) => [Number(serial), value])),
        );
      }
    });

    /** Takes a battle's creatures away. */
    function clearBattle(map: number, effects: boolean): void {
      for (const [serial, of] of [...waveOf]) {
        if (of.map !== map) continue;
        waveOf.delete(serial);
        ways.delete(serial);
        harmed.delete(serial);
        const one = shard.being(serial);
        if (!one || one.isPlayer) continue;
        if (effects) engine.sparkle({ map, x: one.x, y: one.y, z: one.z }, 0xdda, 0);
        engine.remove(one);
      }
    }

    /** The battle's scores kept: the twenty best, each one's best and total, and the best wave. */
    function record(map: number, wave: number, scores: ReadonlyMap<number, number>): void {
      const stats = statsOf(map);
      const score = Object.fromEntries(
        [...scores].map(([serial, value]) => [String(serial), value]),
      );
      const total = Object.values(score).reduce((sum, one) => sum + one, 0);
      const date = new Date().toISOString().slice(0, 10);
      if (total > 0) {
        stats.top = [...stats.top, { total, date, score }]
          .sort((a, b) => b.total - a.total)
          .slice(0, 20);
      }
      for (const [serial, value] of Object.entries(score)) {
        if (value > (stats.bestSingle[serial] ?? 0)) stats.bestSingle[serial] = value;
        stats.overall[serial] = (stats.overall[serial] ?? 0) + value;
      }
      if (!stats.bestWave || wave > stats.bestWave.waves) {
        stats.bestWave = { waves: wave, total, date, score };
        after(1.5, () =>
          shard.broadcast(`A new Void Pool Invasion record has been made: ${wave}!`, 2072),
        );
        shard.emit('record', { map, wave });
      }
      saveStats(map, stats);
    }

    every(1, () => {
      if (!hs()) return;
      const now = engine.now();
      for (const map of FACETS) {
        if (!isPlaced(map) || !open(map)) continue;
        const battle = battleOf(map);
        if (!battle.ongoing) {
          if (now >= battle.nextStart && playersIn(map).length > 0) start(map);
          continue;
        }
        if (now >= battle.nextWave) spawnWave(map);
        for (const [serial, of] of waveOf) {
          if (of.map !== map) continue;
          const one = shard.being(serial);
          if (!one || one.dead) continue;
          if (inRect(POOL_WALLS, one) && Math.random() > 0.25) {
            wallsHit(map);
            if (!battle.ongoing) break;
          }
        }
      }
    });

    // ---- deaths ------------------------------------------------------------------------------

    function died(creature: Creature, corpse: Thing | undefined, killer?: Being): void {
      if (!hs()) return;
      credit(creature, killer);
      const damagers = [...(harmed.get(creature.serial) ?? [])];
      harmed.delete(creature.serial);
      const level = Number(creature.data['covetousLevel'] ?? 0);
      if (creature.kind === 'corathesorceress') {
        if (Math.random() < 0.3) giveArtifact(damagers);
        const all = placed();
        const facet = all.maps[String(creature.map)];
        if (facet) {
          facet.coraAt = Date.now() + between(CORA_RESPAWN[0], CORA_RESPAWN[1]) * 1000;
          store.set('placed', all);
        }
        shard.emit('slain', { boss: 'cora', map: creature.map, fighters: damagers.length });
        return;
      }
      const of = waveOf.get(creature.serial);
      waveOf.delete(creature.serial);
      ways.delete(creature.serial);
      if (creature.data['voidSpawn'] === true) {
        if (corpse) {
          for (const thing of corpse.contents()) thing.remove();
          corpse.set(VOID_CORPSE, true);
          after(60, () => (corpse.exists ? corpse.remove() : undefined));
        }
        if (of) {
          const battle = battleOf(of.map);
          for (const serial of damagers) {
            of.wave.credit.add(serial);
            battle.score.set(serial, (battle.score.get(serial) ?? 0) + killScore(level));
          }
          of.wave.creatures.delete(creature.serial);
          // A wave is cleared once all of it have come and fallen, not while more are yet to come.
          if (of.wave.creatures.size === 0 && of.wave.coming <= 0)
            for (const serial of of.wave.credit) {
              const who = shard.being(serial);
              if (who && who.map === of.map && inPool(who) && of.wave.stage > 0)
                battle.score.set(
                  serial,
                  (battle.score.get(serial) ?? 0) + of.wave.stage * WAVE_BONUS,
                );
            }
          keepLedger(of.map);
          if (Math.random() < artifactChance(level)) giveArtifact(damagers);
        }
        return;
      }
      // The third level's: its area, and the overall scores.
      const area = creature.data['level3Area'];
      if (typeof area === 'string') level3Died(area, creature.serial);
      const rights = damagers.length;
      if (rights > 0) {
        const share = Math.trunc(killScore(level) / rights);
        if (share > 0) {
          const stats = statsOf(creature.map);
          for (const serial of damagers)
            stats.overall[String(serial)] = (stats.overall[String(serial)] ?? 0) + share;
          saveStats(creature.map, stats);
        }
      }
    }

    function giveArtifact(damagers: readonly number[]): void {
      const pool = damagers
        .map((serial) => shard.being(serial))
        .filter((who): who is Being => who !== undefined && who.isPlayer && !who.dead);
      const to = pool[random(pool.length)];
      if (!to) return;
      const base = ARTIFACTS[random(ARTIFACTS.length)]!;
      const kind = to.race === 'gargoyle' && GARGISH[base] ? GARGISH[base]! : base;
      const made = to.pack?.add(kind, 1) ?? to.bankBox.add(kind, 1);
      if (!made) return;
      to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      shard.emit('artifact', { ...engine.describe(to), artifact: kind });
    }

    forbid('use', (by, thing) => {
      if (thing.data[VOID_CORPSE] !== true || by.isStaff) return;
      by.tellCliloc(1152684, thing); // There is no loot on the corpse.
      return true;
    });

    // ---- the way to the pool -----------------------------------------------------------------

    /** The way from one tile towards another: 0 north, and round by the east to 7. */
    const DIRECTIONS: Readonly<Record<string, number>> = {
      '0,-1': 0,
      '1,-1': 1,
      '1,0': 2,
      '1,1': 3,
      '0,1': 4,
      '-1,1': 5,
      '-1,0': 6,
      '-1,-1': 7,
    };
    const towards = (dx: number, dy: number): number =>
      DIRECTIONS[`${Math.sign(dx)},${Math.sign(dy)}`] ?? 0;
    function steer(creature: Creature): number | undefined {
      const way = ways.get(creature.serial);
      if (!way) return undefined;
      // A creature that has someone to fight fights.
      if (creature.fighting || creature.prey(8).length > 0) return undefined;
      const steps = WAYS[way.way]!;
      let [x, y] = steps[Math.min(way.step, steps.length - 1)]!;
      if (
        Math.max(Math.abs(creature.x - x), Math.abs(creature.y - y)) <= 1 &&
        way.step < steps.length - 1
      ) {
        way.step++;
        way.since = engine.now();
        [x, y] = steps[way.step]!;
      }
      // Stuck two minutes on a step, with no player near to see, it is put there.
      if (
        engine.now() - way.since > STUCK &&
        !engine.beingsNear(creature, 10).some((one) => one.isPlayer && !one.isStaff)
      ) {
        const z = engine.standableZ({ map: creature.map, x, y }) ?? creature.z;
        engine.teleport(creature, { map: creature.map, x, y, z });
        way.since = engine.now();
        return 400;
      }
      const facing = towards(x - creature.x, y - creature.y);
      if (creature.x !== x || creature.y !== y)
        if (!creature.step(facing))
          if (!creature.step((facing + 1) & 7)) creature.step((facing + 7) & 7);
      return 400;
    }

    // ---- Cora --------------------------------------------------------------------------------

    function coraThinks(cora: Creature): void {
      if (!hs() || cora.dead) return;
      // Her aura: the mana of those about her, and ten of harm.
      if (cora.ready('mana aura', 5))
        for (const one of engine.beingsNear(cora, 3)) {
          if (one.is(cora) || one.dead || one.isStaff) continue;
          if (!one.isPlayer && one.masterSerial === undefined) continue;
          if (engine.forbidden('harm', cora, one) !== undefined) continue;
          const drained = one.mana > 0 ? between(1, one.mana) : 0;
          if (drained > 0) one.setMana(one.mana - drained);
          one.damage(10, cora);
          if (one.isPlayer) one.tellCliloc(1153114, undefined, { args: String(drained) }); // Cora drains ~1_VAL~ points of your mana!
        }
      // Now and then, cracks that drain all the mana of whoever steps on them.
      const wait = typeof cora.data['crackWait'] === 'number' ? cora.data['crackWait'] : 15;
      if (cora.fighting && cora.ready('mana cracks', wait)) {
        cora.data['crackWait'] = between(15, 120);
        cora.animate(17);
        for (const facing of [0, 2, 4, 6]) crackOut(cora, facing);
      }
    }
    function crackOut(cora: Creature, facing: number): void {
      const [dx, dy] = (
        { 0: [0, -1], 2: [1, 0], 4: [0, 1], 6: [-1, 0] } as Record<
          number,
          readonly [number, number]
        >
      )[facing] ?? [0, -1];
      const side = between(-8, 8);
      const end = {
        x: cora.x + dx * 10 + (dx === 0 ? side : 0),
        y: cora.y + dy * 10 + (dy === 0 ? side : 0),
      };
      const map = cora.map;
      for (let i = 1; i <= 10; i++) {
        const x = Math.round(cora.x + ((end.x - cora.x) * i) / 10);
        const y = Math.round(cora.y + ((end.y - cora.y) * i) / 10);
        after(0.01 + (i - 1) * 0.2, () => {
          const z = engine.standableZ({ map, x, y });
          if (z === undefined) return;
          // Of the moment: never saved, and gone on the game's clock, whatever is read meanwhile.
          const crack = shard.create('mana drain crack', { map, x, y, z }, 1, { passing: true });
          if (!crack) return;
          crack.setFixed(true);
          crack.set('cora', cora.serial);
          for (const one of engine.beingsNear({ map, x, y, z }, 0)) drainAll(crack, one);
          engine.later(5, () => crack.exists && crack.setHue(1153));
          engine.later(5.5, () => crack.exists && crack.remove());
        });
      }
    }
    function drainAll(crack: Thing, who: Being): void {
      const cora = shard.being(Number(crack.data['cora'] ?? 0));
      if (!cora || who.dead || who.isStaff) return;
      if (!who.isPlayer && who.masterSerial === undefined) return;
      if (engine.forbidden('harm', cora, who) !== undefined) return;
      // From Endless Journey one who drank the Sheriff of Minoc's mysterious potion, on the quest to slay her, resists it.
      if (use<{ resistsCora?(who: Being): boolean }>('town-cryer-quests')?.resistsCora?.(who)) {
        who.tellCliloc(1158288, who, { hue: 1154 }); // *You resist Cora's attack!*
        return;
      }
      who.effect(0x3779, { speed: 10, duration: 25 });
      who.setMana(0);
    }

    // ---- the third level -----------------------------------------------------------------------

    /** Each third-level area's creatures, by its key (map and area), and its army; when each empty one fills again. */
    const areas = new Map<string, { army: number; out: Set<number>; refillAt?: number }>();
    function fillArea(key: string): void {
      const [map, index] = key.split(':').map(Number) as [number, number];
      const def = LEVEL3_AREAS[index];
      if (!def) return;
      const was = areas.get(key);
      // Never the same army twice running: one of the others, drawn straight from them.
      const army =
        was && ARMIES.length > 1 && was.army >= 0 && was.army < ARMIES.length
          ? (was.army + 1 + random(ARMIES.length - 1)) % ARMIES.length
          : random(ARMIES.length);
      const out = new Set<number>();
      for (let i = 0; i < def.count; i++) {
        const rect = def.rects[random(def.rects.length)]!;
        const at = spotInRect(map, rect);
        if (!at) continue;
        const kinds = ARMIES[army]!;
        const made = engine.makeCreature(kinds[random(kinds.length)]!, at, 20);
        if (!made) continue;
        made.data['covetousLevel'] = between(5, 15);
        made.data['level3Area'] = key;
        made.data['level3Army'] = army;
        grow(made);
        out.add(made.serial);
      }
      areas.set(key, { army, out });
    }
    // The third level's creatures are saved: each area knows its own again by what is written on them, and lays
    // their grown resistances on them again. A battle's left by a reading of the scripts (a restart keeps none) are
    // of no battle now, and are taken away.
    for (const one of engine.creatures()) {
      if (one.data['voidSpawn'] === true && !waveOf.has(one.serial)) {
        engine.remove(one);
        continue;
      }
      const key = one.data['level3Area'];
      if (typeof key !== 'string' || one.dead) continue;
      const resists = one.data['covetousResists'];
      if (resists && typeof resists === 'object')
        one.setResistMod('covetous level', resists as Parameters<Creature['setResistMod']>[1]);
      const army = Number(one.data['level3Army'] ?? random(ARMIES.length));
      const area = areas.get(key) ?? { army, out: new Set<number>() };
      area.out.add(one.serial);
      areas.set(key, area);
    }
    function spotInRect(
      map: number,
      rect: readonly [number, number, number, number],
    ): Required<Spot> | undefined {
      for (let tries = 0; tries < 50; tries++) {
        const [x, y] = [rect[0] + random(rect[2]), rect[1] + random(rect[3])];
        const z = engine.standableZ({ map, x, y });
        if (z !== undefined) return { map, x, y, z };
      }
      return undefined;
    }
    function level3Died(key: string, serial: number): void {
      const area = areas.get(key);
      if (!area || !area.out.delete(serial) || area.out.size > 0) return;
      area.refillAt = engine.now() + between(2, 5) * 60;
    }

    every(10, () => {
      if (!hs()) return;
      const now = engine.now();
      for (const map of FACETS) {
        if (!isPlaced(map) || !open(map)) continue;
        for (const index of LEVEL3_AREAS.keys()) {
          const key = `${map}:${index}`;
          const area = areas.get(key);
          if (!area) fillArea(key);
          else if (area.refillAt !== undefined && now >= area.refillAt) fillArea(key);
          else
            for (const serial of area.out) {
              const one = shard.being(serial);
              if (!one || one.dead) level3Died(key, serial);
            }
        }
        // Cora, in her lair.
        const all = placed();
        const facet = all.maps[String(map)];
        if (!facet) continue;
        const cora = coras().find((one) => one.map === map && !one.dead);
        // One who stood and is gone without being slain (taken away) comes again as one slain would.
        if (!cora && facet.coraAt === Number.MAX_SAFE_INTEGER) {
          facet.coraAt = Date.now() + between(CORA_RESPAWN[0], CORA_RESPAWN[1]) * 1000;
          store.set('placed', all);
        } else if (!cora && Date.now() >= (facet.coraAt ?? 0)) {
          const made = engine.makeCreature('corathesorceress', { map, ...CORA_SPOT }, 5);
          if (made) {
            facet.coraAt = Number.MAX_SAFE_INTEGER;
            store.set('placed', all);
          }
        }
      }
    });

    // ---- what the revamp makes of the world's spawns -------------------------------------------

    function revise(point: Point): readonly Point[] | undefined {
      if (point.map !== FELUCCA && point.map !== TRAMMEL) return undefined;
      const at = { x: point.x, y: point.y };
      const covetous = inPool(at) || inRect(LEVEL3, at);
      if (!covetous && !inRect(LEVEL1, at)) return undefined;
      // A point gone by High Seas is the revamp's no business.
      if (point.until !== undefined && ERAS.indexOf(point.until) <= ERAS.indexOf('hs'))
        return undefined;
      const older = before(point.since, 'hs');
      // What stood before ends with the revamp; the Void Pool's region and the third level keep nothing of the files'.
      const old = older ? [{ ...point, until: 'hs' }] : [];
      if (covetous) return old;
      if (!point.entries.some((entry) => LEVEL1_KINDS[entry.kind] !== undefined)) return undefined;
      return [
        ...old,
        {
          ...point,
          id: `${point.id}:covetous`,
          since: older ? 'hs' : (point.since ?? 'hs'),
          entries: point.entries.map((entry) => ({
            ...entry,
            kind: LEVEL1_KINDS[entry.kind] ?? entry.kind,
          })),
        },
      ];
    }

    function travelForbidden(how: string, spot: Spot): string | undefined {
      if (!hs() || (how !== 'recallTo' && how !== 'gateTo' && how !== 'mark')) return undefined;
      const map = spot.map ?? 0;
      if ((map !== FELUCCA && map !== TRAMMEL) || !inPool(spot)) return undefined;
      return how === 'mark'
        ? 'Thy spell doth not appear to work...'
        : 'You are not allowed to travel there.';
    }

    // ---- Vela's rewards -----------------------------------------------------------------------

    function makeReward(into: Thing, index: number): Thing | undefined {
      const def = REWARDS[index];
      if (!def) return undefined;
      const made = into.add(def.kind, 1);
      if (!made) return undefined;
      const now = Date.now();
      if (def.material) {
        made.set('material', def.material);
        const material = [...METALS, ...WOODS].find((one) => one.name === def.material);
        if (material) made.setHue(material.hue);
      }
      made.set('cliloc', def.cliloc);
      switch (def.kind) {
        case 'cauldron of transmutation deed':
        case 'temporary forge deed':
          made.set('expires', now + DAY);
          break;
        case 'harvest map': {
          made.set('expires', now + DAY);
          made.set('uses', between(HARVEST_MAP_USES[0], HARVEST_MAP_USES[1]));
          const miner = METALS.some((one) => one.name === def.material);
          const table = miner ? MINER_SPOTS : LUMBER_SPOTS;
          const maps = Object.keys(table)
            .map(Number)
            .filter((map) => open(map));
          const map = maps[random(maps.length)] ?? FELUCCA;
          const spots = table[map] ?? [];
          const [x, y] = spots[random(spots.length)] ?? [0, 0];
          made.set('target', { map, x, y });
          break;
        }
        case 'smelters talisman':
          made.set('expires', now + DAY);
          made.set('uses', SMELTER_USES);
          break;
        case 'woodsmans talisman':
          made.set('expires', now + DAY);
          made.set('uses', WOODSMAN_USES);
          break;
        case 'magical fish finder':
          made.set('expires', now + FOUR_HOURS);
          break;
        default:
          // Vela's artifacts are Antique (Publish 86): they wear out the sooner, their most durability 250.
          made.set('properties', {
            ...((made.data['properties'] as Record<string, unknown>) ?? {}),
            antique: 1,
          });
          made.set('maxHits', 250);
          made.set('hits', 250);
      }
      return made;
    }

    function buy(by: Being, index: number): string | { error: string } {
      const def = REWARDS[index];
      if (!def) return { error: 'There is no such reward.' };
      if (points(by) < def.points) {
        by.tellCliloc(1073122); // You don't have enough points for that!
        return { error: `${by.name} has ${points(by)} points; it takes ${def.points}.` };
      }
      const pack = by.pack;
      if (!pack || !pack.fits(def.graphic, 1)) {
        by.tellCliloc(1074361); // The reward could not be given.  Make sure you have room in your pack.
        return { error: 'Their pack is full.' };
      }
      const made = makeReward(pack, index);
      if (!made) return { error: 'The reward could not be made.' };
      addPoints(by, -def.points);
      by.tellCliloc(1073621); // Your reward has been placed in your backpack.
      by.sound(0x5a7);
      shard.emit('reward', {
        ...engine.describe(by),
        reward: def.kind,
        material: def.material,
        points: def.points,
      });
      return `${by.name} was given ${def.kind}${def.material ? ` (${def.material})` : ''}.`;
    }

    function showRewards(by: Being, vela?: Being): void {
      if (!hs() || !by.isPlayer) return;
      if (vela && (vela.map !== by.map || by.distanceTo(vela) > 5)) return;
      showRewardsList<number>(by, {
        kind: REWARDS_WINDOW,
        view: () => rewardsView(points(by)),
        chosen: (index) => {
          if (vela && (vela.gone || vela.map !== by.map || by.distanceTo(vela) > 5)) return;
          buy(by, index);
        },
      });
    }

    function showStatus(by: Being): void {
      const map = by.map;
      const battle = battleOf(map);
      const stats = statsOf(map);
      const now = engine.now();
      const lines: string[] = [];
      lines.push(`The Void Pool (${facetName(map)})`);
      if (!isPlaced(map)) lines.push('The pool is not defended on this facet.');
      else if (battle.ongoing)
        lines.push(`Current battle: wave ${battle.wave}, walls ${battle.hits} of ${POOL_HITS}.`);
      else
        lines.push(
          `Next battle: starts in ${Math.max(0, Math.ceil((battle.nextStart - now) / 60))} min.`,
        );
      lines.push(`Your score this battle: ${battle.score.get(by.serial) ?? 0}`);
      lines.push(`Your best single battle: ${stats.bestSingle[String(by.serial)] ?? 0}`);
      lines.push(`Your overall total: ${stats.overall[String(by.serial)] ?? 0}`);
      lines.push(`Your reward points: ${points(by)} (see Vela in Cove for rewards)`);
      if (stats.bestWave)
        lines.push(
          `Best wave: ${stats.bestWave.waves} (${stats.bestWave.date}, ${stats.bestWave.total} points)`,
        );
      statusSheet(lines).showThen(by, () => undefined);
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (!hs() || !viewer.is(target) || !viewer.isPlayer || !inPool(viewer)) return [];
      if (viewer.map !== FELUCCA && viewer.map !== TRAMMEL) return [];
      return [{ cliloc: 1152531, range: 0, run: () => showStatus(viewer) }]; // The Void Pool
    }

    // ---- what the rewards do -------------------------------------------------------------------

    const expired = (thing: Thing): boolean =>
      typeof thing.data['expires'] === 'number' && thing.data['expires'] <= Date.now();
    function expire(thing: Thing): void {
      const holder = thing.holder;
      const cliloc = Number(thing.data['cliloc'] ?? 0);
      if (holder?.isPlayer) holder.tellCliloc(1072515, undefined, { args: `#${cliloc}` }); // The ~1_name~ expired...
      const at = holder ?? thing.spot;
      if (at)
        engine.sparkle({ map: thing.map ?? 0, x: at.x, y: at.y, z: at.z ?? 0 }, 0x3728, 0x201);
      thing.remove();
    }
    const LASTING = new Set([
      'cauldron of transmutation deed',
      'cauldron of transmutation',
      'harvest map',
      'smelters talisman',
      'woodsmans talisman',
      'temporary forge deed',
      'temporary forge',
      'magical fish finder',
    ]);
    const carried = (who: Being): Thing[] => {
      const out: Thing[] = [];
      const walk = (box: Thing): void => {
        for (const one of box.contents()) {
          out.push(one);
          if (one.isContainer) walk(one);
        }
      };
      if (who.pack) walk(who.pack);
      // Put by in the bank, it runs out all the same.
      walk(who.bankBox);
      for (const { thing } of who.worn()) out.push(thing);
      return out;
    };
    every(10, () => {
      for (const who of shard.players())
        for (const thing of carried(who))
          if (LASTING.has(thing.kind ?? '') && expired(thing)) expire(thing);
      const lying = store.get<number[]>('lying') ?? [];
      const left = lying.filter((serial) => {
        const thing = shard.thing(serial);
        if (!thing?.exists) return false;
        if (!expired(thing)) return true;
        expire(thing);
        return false;
      });
      if (left.length !== lying.length) store.set('lying', left);
    });
    const keepLying = (thing: Thing): void =>
      store.set('lying', [...(store.get<number[]>('lying') ?? []), thing.serial]);

    // The fish schools: where on each facet, made when first wanted; and when each fished one moves on.
    const schools = new Map<number, { x: number; y: number; movesAt?: number }[]>();
    const fishing = () => use<{ openSea?(map: number, x: number, y: number): boolean }>('fishing');
    function schoolsOf(map: number): { x: number; y: number; movesAt?: number }[] {
      const count = SCHOOLS[map];
      if (count === undefined) return [];
      let list = schools.get(map);
      if (!list) {
        list = [];
        for (let i = 0; i < count; i++) {
          const spot = schoolSpot(map);
          if (spot) list.push(spot);
        }
        schools.set(map, list);
      }
      const now = engine.now();
      for (const [i, school] of list.entries())
        if (school.movesAt !== undefined && now >= school.movesAt)
          list[i] = schoolSpot(map) ?? school;
      return list;
    }
    function schoolSpot(map: number): { x: number; y: number } | undefined {
      const { width, height } = engine.mapSize(map);
      for (let tries = 0; tries < 10; tries++) {
        const [x, y] = [random(width), random(height)];
        if (fishing()?.openSea?.(map, x, y)) return { x, y };
      }
      return undefined;
    }
    const finderOf = (by: Being): Thing | undefined =>
      carried(by).find((thing) => thing.kind === 'magical fish finder' && !expired(thing));
    const nearest = (by: Being, range: number) =>
      schoolsOf(by.map)
        .filter((one) => Math.max(Math.abs(one.x - by.x), Math.abs(one.y - by.y)) <= range)
        .sort(
          (a, b) =>
            Math.max(Math.abs(a.x - by.x), Math.abs(a.y - by.y)) -
            Math.max(Math.abs(b.x - by.x), Math.abs(b.y - by.y)),
        )[0];
    function schoolFor(by: Being): boolean {
      if (!hs() || by.dead || !finderOf(by)) return false;
      const school = nearest(by, SCHOOL_RANGE);
      if (!school) return false;
      school.movesAt ??= engine.now() + between(5, 8) * 60;
      return true;
    }
    function useFishFinder(finder: Thing, by: Being): void {
      if (!by.pack || !finder.isWithin(by.pack)) return;
      if (expired(finder)) return expire(finder);
      if (nearest(by, SCHOOL_RANGE)) return by.tellCliloc(1152647); // Fish are schooling right here!
      const school = nearest(by, SCHOOL_SHOWN);
      if (!school) return by.tellCliloc(1152637); // The fish finder shows you nothing.
      // The fish finder pulls you to the ~1_DIRECTION~.
      by.tellCliloc(1152638, undefined, {
        args: `#${DIRECTION_WORDS + towards(school.x - by.x, school.y - by.y)}`,
      });
    }

    function harvestMapFor(
      by: Being,
      what: 'ore' | 'wood',
      at: { map: number; x: number; y: number },
      bank: number,
      spend = true,
    ): string | undefined {
      if (!hs()) return undefined;
      const sort = what === 'ore' ? 'metal' : 'wood';
      const map = carried(by).find((thing) => {
        if (thing.kind !== 'harvest map' || expired(thing)) return false;
        const target = thing.data['target'] as { map: number; x: number; y: number } | undefined;
        const material = [...METALS, ...WOODS].find((one) => one.name === thing.data['material']);
        return (
          target !== undefined &&
          material?.sort === sort &&
          Number(thing.data['uses'] ?? 0) > 0 &&
          target.map === at.map &&
          Math.floor(target.x / bank) === Math.floor(at.x / bank) &&
          Math.floor(target.y / bank) === Math.floor(at.y / bank)
        );
      });
      if (!map) return undefined;
      if (!spend) return String(map.data['material']);
      const left = Number(map.data['uses']) - 1;
      if (left <= 0) map.remove();
      else map.set('uses', left);
      return String(map.data['material']);
    }

    const talisman = (by: Being, kind: string, material: string | undefined): Thing | undefined =>
      by
        .worn()
        .find(
          ({ thing, layer }) =>
            layer === TALISMAN_LAYER &&
            thing.kind === kind &&
            thing.data['material'] === material &&
            material !== undefined &&
            Number(thing.data['uses'] ?? 0) > 0 &&
            !expired(thing),
        )?.thing;
    function spendTalisman(by: Being, thing: Thing): void {
      const left = Number(thing.data['uses']) - 1;
      thing.set('uses', left);
      if (left <= 0) by.tellCliloc(1152621); // Your talisman's magic is exhausted.
    }
    function smelterAssists(by: Being, metal: string | undefined): boolean {
      if (!hs()) return false;
      const worn = talisman(by, 'smelters talisman', metal);
      if (!worn) return false;
      spendTalisman(by, worn);
      return true;
    }
    function woodsmanBonus(by: Being, wood: string | undefined): number {
      if (!hs()) return 0;
      const worn = talisman(by, 'woodsmans talisman', wood);
      if (!worn) return 0;
      spendTalisman(by, worn);
      by.tellCliloc(1152625); // The magic of your talisman guides your hands as you cut the wood.
      return between(2, 5);
    }

    const addons = () =>
      use<{
        fitProblem(
          by: Being,
          at: Required<Spot>,
          wall?: { dx: number; dy: number },
          raised?: number,
          anyFloor?: boolean,
        ): { problem: number } | { house: number };
      }>('addons');
    function useCauldronDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      if (expired(deed)) return expire(deed);
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !deed.exists) return;
          const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
          const at = { map: by.map, x: spot.x, y: spot.y, z };
          // On whatever floor of the house it is aimed at, and set at that height once made.
          const fit = addons()?.fitProblem(by, at, undefined, 0, true);
          if (!fit) return;
          if ('problem' in fit) return by.tellCliloc(fit.problem);
          const house = engine.houseAt(at);
          if (!house || house.owner !== by.serial) return by.tellCliloc(1152632); // That is not yours!
          const cauldron = shard.create('cauldron of transmutation', at);
          if (!cauldron) return;
          cauldron.place(at);
          cauldron.setFixed(true);
          cauldron.setHue(deed.hue);
          cauldron.set('material', deed.data['material']);
          cauldron.set('charges', CAULDRON_CHARGES);
          cauldron.set('owner', by.serial);
          cauldron.set('cliloc', 1152600);
          cauldron.set('expires', Date.now() + FOUR_HOURS);
          keepLying(cauldron);
          deed.remove();
        },
        'Where do you wish to place it?',
        { ground: true },
      );
    }
    function useCauldron(cauldron: Thing, by: Being): void {
      const at = cauldron.spot;
      if (!at || by.distanceTo(at) > 3) return by.tellCliloc(500295); // You are too far away to do that.
      if (expired(cauldron)) return expire(cauldron);
      by.tellCliloc(1152738); // Target ingots in your backpack to transmute them.
      by.pickThen((picked) => {
        const pile = picked?.thing;
        if (!pile || !cauldron.exists) return;
        if (by.distanceTo(at) > 3) return by.tellCliloc(500295);
        transmute(cauldron, pile, by);
      });
    }
    function transmute(cauldron: Thing, pile: Thing, by: Being): boolean {
      if (cauldron.data['owner'] !== by.serial) return (by.tellCliloc(1152632), false); // That is not yours!
      if (!by.pack || !pile.isWithin(by.pack)) return (by.tellCliloc(1042001), false);
      const material = materialOf(pile);
      if (!material || material.name !== cauldron.data['material'])
        return (by.tellCliloc(1152633), false); // The cauldron cannot transmute that
      if (pile.amount < 3) return (by.tellCliloc(1152634), false); // There is not enough to transmute
      const charges = Number(cauldron.data['charges'] ?? 0);
      if (charges <= 0) return (by.tellCliloc(1152635), false); // The cauldron's magic is exhausted
      const list = material.sort === 'wood' ? WOODS : METALS;
      const next = list[list.indexOf(material) + 1];
      if (!next) return (by.tellCliloc(1152633), false);
      let taking = Math.min(charges * 3, pile.amount);
      taking -= taking % 3;
      const making = taking / 3;
      pile.consume(taking);
      by.pack.add(material.sort === 'wood' ? boardKind(next.name) : ingotKind(next.name), making);
      cauldron.set('charges', charges - making);
      by.tellCliloc(1152636); // The cauldron transmutes the material
      by.sound([0x22, 0x23][random(2)]!);
      return true;
    }
    function useForgeDeed(deed: Thing, by: Being): void {
      if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001);
      if (expired(deed)) return expire(deed);
      by.pickThen(
        (picked) => {
          const spot = picked?.spot;
          if (!spot || !deed.exists) return;
          const distance = Math.max(Math.abs(spot.x - by.x), Math.abs(spot.y - by.y));
          if (distance < 2 || distance > 5) return by.tellCliloc(1152736); // You must stand between 2 and 5 tiles away from the targeted location to attempt to build this.
          const z = engine.standableZ({ map: by.map, x: spot.x, y: spot.y });
          if (z === undefined) return by.tellCliloc(1152735);
          const at = { map: by.map, x: spot.x, y: spot.y, z };
          if (!by.lineTo(at)) return by.tellCliloc(500237); // Target cannot be seen.
          for (let dx = -1; dx <= 1; dx++)
            for (let dy = -1; dy <= 1; dy++)
              if (engine.standableZ({ map: by.map, x: at.x + dx, y: at.y + dy }) === undefined)
                return by.tellCliloc(1152735); // The targeted location has at least one impassable tile adjacent to the structure.
          if (engine.houseAt(at) || engine.houseAt(by)) return by.tellCliloc(500269); // You cannot build that there.
          const forge = shard.create('temporary forge', at);
          if (!forge) return;
          forge.setFixed(true);
          forge.set('owner', by.serial);
          forge.set('cliloc', 1152601);
          forge.set('expires', Date.now() + FOUR_HOURS);
          keepLying(forge);
          deed.remove();
        },
        'Where do you wish to build it?',
        { ground: true },
      );
    }

    function chop(by: Being, thing: Thing): boolean {
      if (thing.kind !== 'temporary forge') return false;
      const at = thing.spot;
      if (
        !at ||
        thing.data['owner'] !== by.serial ||
        engine.houseAt({ map: thing.map ?? by.map, ...at })
      )
        return false;
      engine.soundAt({ map: thing.map ?? by.map, ...at }, 0x3b3);
      by.tellCliloc(500461); // You destroy the item.
      thing.remove();
      return true;
    }

    function showBestWave(by: Being): void {
      if (!hs() || !by.isPlayer) return;
      const best = statsOf(by.map).bestWave;
      const lines = [`The Void Pool (${facetName(by.map)})`];
      if (!best) lines.push('No battle for the Void Pool has been recorded on this facet.');
      else {
        lines.push(`Best Wave Scoreboard (${best.date})`);
        lines.push(`Total Waves: ${best.waves}`);
        lines.push(`Total Score: ${best.total}`);
        Object.entries(best.score)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 19)
          .forEach(([serial, score], i) =>
            lines.push(`${i + 1}. ${shard.nameOf(Number(serial)) ?? 'someone'}: ${score}`),
          );
      }
      statusSheet(lines).showThen(by, () => undefined);
    }

    // ---- staff --------------------------------------------------------------------------------

    function place(): number {
      if (!hs()) return 0;
      const all = placed();
      let made = 0;
      for (const map of FACETS) {
        const key = String(map);
        if (!open(map) || all.maps[key]) continue;
        const pool: number[] = [];
        const { x: x0, y: y0, size, z } = POOL_TILES;
        for (let x = x0; x < x0 + size; x++)
          for (let y = y0; y < y0 + size; y++) {
            const [west, east, north, south] = [
              x === x0,
              x === x0 + size - 1,
              y === y0,
              y === y0 + size - 1,
            ];
            const graphic =
              west && north
                ? 1886
                : west && south
                  ? 1887
                  : east && north
                    ? 1888
                    : east && south
                      ? 1885
                      : west
                        ? 1874
                        : east
                          ? 1876
                          : north
                            ? 1873
                            : south
                              ? 1875
                              : 8511 + random(6);
            const tile = shard.create(graphic, { map, x, y, z });
            if (!tile) continue;
            tile.setFixed(true);
            if (graphic < 8511) tile.setHue(1954);
            tile.rename('Void Pool');
            pool.push(tile.serial);
          }
        const vela = engine.addSpawner({
          kind: 'velathesorceress',
          count: 1,
          map,
          ...VELA_SPOT,
          range: 0,
          respawnSeconds: 60,
        });
        all.maps[key] = { pool, vela: vela.id, coraAt: 0 };
        made += pool.length + 1;
        battleOf(map).nextStart = engine.now() + RESTART_MINUTES * 60;
      }
      store.set('placed', all);
      return made;
    }

    function remove(): number {
      const all = store.get<Placed>('placed');
      if (!all) return 0;
      let taken = 0;
      for (const [key, facet] of Object.entries(all.maps)) {
        const map = Number(key);
        for (const serial of facet.pool) shard.thing(serial)?.remove();
        if (facet.vela !== undefined) engine.removeSpawner(facet.vela);
        battleOf(map).ongoing = false;
        clearBattle(map, false);
        for (const [areaKey, area] of [...areas]) {
          if (!areaKey.startsWith(`${map}:`)) continue;
          for (const serial of area.out) {
            harmed.delete(serial);
            const one = shard.being(serial);
            if (one && !one.isPlayer) engine.remove(one);
          }
          areas.delete(areaKey);
        }
        for (const one of coras()) if (one.map === map) engine.remove(one);
        taken += facet.pool.length + 1;
      }
      store.delete('placed');
      return taken;
    }

    function staff(action: string, options: { map?: number } = {}): string | { error: string } {
      const maps = options.map !== undefined ? [options.map] : [...FACETS];
      switch (action) {
        case 'place': {
          const made = place();
          return made > 0
            ? `Placed the Void Pool, Vela and Cora's lair (${made} pieces).`
            : 'The Void Pool stands already, or Felucca and Trammel are not open.';
        }
        case 'remove':
          return `Took away ${remove()} of the Void Pool's pieces.`;
        case 'start': {
          let started = 0;
          for (const map of maps)
            if (isPlaced(map) && !battleOf(map).ongoing) {
              start(map);
              started++;
            }
          return started > 0
            ? `Began ${started} battle${started === 1 ? '' : 's'}.`
            : { error: 'No battle could begin.' };
        }
        case 'end': {
          let ended = 0;
          for (const map of maps)
            if (battleOf(map).ongoing) {
              lose(map);
              ended++;
            }
          return ended > 0
            ? `Ended ${ended} battle${ended === 1 ? '' : 's'}.`
            : { error: 'No battle is on.' };
        }
        case 'clear-stats':
          for (const map of maps) store.delete(`stats:${map}`);
          return 'The Void Pool scores are cleared.';
        default:
          return { error: 'Do: place, remove, start, end or clear-stats.' };
      }
    }

    function status(): Record<string, unknown> {
      const all = store.get<Placed>('placed');
      const now = engine.now();
      const name = (serial: string): string => shard.nameOf(Number(serial)) ?? serial;
      const top = (scores: Record<string, number>) =>
        Object.entries(scores)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([serial, score]) => ({ serial: Number(serial), name: name(serial), score }));
      return {
        placed: all !== undefined,
        facets: FACETS.map((map) => {
          const battle = battleOf(map);
          const stats = statsOf(map);
          const facet = all?.maps[String(map)];
          return {
            map,
            placed: facet !== undefined,
            ongoing: battle.ongoing,
            wave: battle.wave,
            stage: stageOf(battle.wave),
            army: battle.ongoing ? ARMY_NAMES[battle.army] : null,
            walls: battle.hits,
            startsInMinutes: battle.ongoing
              ? null
              : Math.max(0, Math.ceil((battle.nextStart - now) / 60)),
            out: [...waveOf.values()].filter((one) => one.map === map).length,
            score: [...battle.score].map(([serial, score]) => ({
              serial,
              name: name(String(serial)),
              score,
            })),
            bestWave: stats.bestWave
              ? {
                  waves: stats.bestWave.waves,
                  total: stats.bestWave.total,
                  date: stats.bestWave.date,
                }
              : null,
            bestSingle: top(stats.bestSingle),
            overall: top(stats.overall),
            topBattles: stats.top.slice(0, 5).map((one) => ({ total: one.total, date: one.date })),
            level3: LEVEL3_AREAS.map((_, index) => {
              const area = areas.get(`${map}:${index}`);
              return {
                area: index + 1,
                army: area ? ARMY_NAMES[area.army] : null,
                out: area?.out.size ?? 0,
                refillsInSeconds:
                  area?.refillAt !== undefined ? Math.max(0, Math.ceil(area.refillAt - now)) : null,
              };
            }),
            cora: coras().some((one) => one.map === map && !one.dead),
            coraInMinutes:
              facet && facet.coraAt !== undefined && facet.coraAt < Number.MAX_SAFE_INTEGER
                ? Math.max(0, Math.ceil((facet.coraAt - Date.now()) / 60000))
                : null,
          };
        }),
        rewards: REWARDS.map((one, index) => ({
          index,
          kind: one.kind,
          material: one.material ?? null,
          points: one.points,
        })),
        fishSchools: Object.fromEntries([...schools].map(([map, list]) => [map, list.length])),
      };
    }

    command('voidpool', {
      access: 'player',
      usage: 'voidpool [place | remove | start | end | clear-stats | status | points <amount>]',
      help: 'shows the Void Pool battle; staff: place the pool, Vela and Cora, start or end a battle',
      run(by, args) {
        const action = args[0];
        if (!action || !by.isStaff) return showStatus(by);
        if (action === 'status') return by.tell(JSON.stringify(status()));
        if (action === 'points') {
          const amount = Number(args[1] ?? 0);
          if (!Number.isFinite(amount)) return by.tell('Give a number of points.');
          return by.tell(`Your Void Pool points are now ${addPoints(by, Math.trunc(amount))}.`);
        }
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('void-pool', {
      points,
      addPoints,
      grow,
      died,
      coraThinks,
      crackStepped: drainAll,
      steer,
      showRewards,
      buy,
      showStatus,
      showBestWave,
      schoolFor,
      useFishFinder,
      harvestMapFor,
      smelterAssists,
      woodsmanBonus,
      useCauldronDeed,
      useCauldron,
      useForgeDeed,
      chop,
      makeReward,
      makeKept: (into: Thing, kind: string, material: string) => {
        const index = REWARDS.findIndex((one) => one.kind === kind && one.material === material);
        return index < 0 ? undefined : makeReward(into, index);
      },
      revise,
      travelForbidden,
      menu,
      beingTooltip: (who: Being) => (who.kind === 'velathesorceress' ? [{ cliloc: 1152664 }] : []), // Covetous Void Pool Reward Vendor
      place,
      remove,
      staff,
      status,
    } satisfies VoidPool);
  },
  {
    since: 'hs',
    about:
      "High Seas' revamped Covetous (Publish 76): the battle for the Void Pool, its points and Vela's rewards, Cora and the third level's armies, and the rewards' ways.",
  },
);
