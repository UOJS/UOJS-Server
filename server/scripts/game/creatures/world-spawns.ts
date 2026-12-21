import {
  SPAWNER_LIMITS,
  checkSpawnerSpec,
  system,
  type Being,
  type SpawnEntry,
  type SpawnStage,
  type SpawnerSpec,
} from '@uojs/server/scripting';

/**
 * The world's spawns, from the content folder's spawns.json: what fills the
 * facets, raised as this server's spawners when staff ask.
 *
 * Every spawn point on a map the world has, whose expansion's era has come,
 * becomes one spawner, an ordinary one that staff see, edit, export and
 * import as any other: named as the point is, said to be the world's
 * (`source: "world"`), and known by the point's own id (`uid` "world:<id>"),
 * the same on every shard and every time it is raised. It keeps each kind of
 * creature the point keeps, as many of each as the point says, and no more in
 * all than the point keeps; roams as far as it says, and waits between its
 * least and its most delay. A kind this server has no script for in its era
 * is left out. Points already raised are not raised twice: asked again after
 * the world has moved to a later era, only what the new era brings is added
 * (Malas, its towns and Doom, with Age of Shadows), and what it took away is
 * taken away (the Haven of before's people, its points being until Mondain's
 * Legacy, which has New Haven's).
 *
 * What a point says of how it spawns is said by its spawner:
 * - a group (all at once, and again only when all are gone) is a spawner of
 *   waves;
 * - one that spawns in sequence (as the spawns do for Old Haven's Drelgor and
 *   the Abyss) is a spawner of stages, a stage for each of its subgroups in
 *   number: as many of a stage killed as its subgroup's first entry says move
 *   it on to the next, after the last the first again; and a subgroup's reset
 *   time is its stage's, falling back to the subgroup it says (the first, if
 *   none). A group that spawns in sequence brings a stage all at once;
 * - one that wakes when a player comes near is set off by a player within so
 *   many tiles: it makes all it keeps, and is set off again only when all are
 *   gone and its delay has passed;
 * - a subgroup of a point that is not in sequence comes together, as a pack;
 * - an entry's hue, name and what it names after its kind for its making (an
 *   Eodon tribesman's tribe, "Kurak"; the Great Ape's "true", that it moves
 *   about its cave) are its entry's, handed to each creature it makes (kept as
 *   its `spawnArgs`, and told it by the order "spawn args");
 * - a height its entries all keep (a tower's upper floor) is the one height
 *   its spawner places at.
 * What is left out, as the spawns never use it: triggers and GOTO tags that
 * hold or move a sequence, and an entry's own height where the others differ.
 *
 * What a point grows rather than spawns (the crops of the farmers' fields:
 * wheat, vegetables, cotton and flax) is handed to the "crops" system
 * (game/crafting/cloth.ts), which keeps it planted;
 * a camp it keeps (a brigand, orc, lizardman or rat camp) to the "camps"
 * system (game/world/camps.ts), which raises another a while after each is gone;
 * the things of Mondain's Legacy's quests that lie about (`GROUND_THINGS`: the
 * miniature mushrooms, minotaur artifacts and the rest) are its spawner's items,
 * from that era on, left lying till someone takes them;
 * a dungeon's treasure chests to the "treasure-chests" system
 * (game/world/treasure-chests.ts), which makes another a while after each is
 * opened and gone. What
 * kinds were left out, for want of a script in the era, is told staff,
 * the commonest first.
 *
 * Beside the content folder's points, the game's own systems may keep points
 * of their own (`POINT_SYSTEMS`, each offering `spawnPoints()`): where the
 * spawn files stand nobody the game had, as the gargoyle city's alchemist
 * and stone crafter, who sold Publish 16's books (game/skills/specializations.ts), and
 * Mondain's Legacy's town escorts beside the townsfolk's (quests/town-escorts.ts), and
 * those its quests ask for whom the files leave out (quests/ml-by-hand.ts), and
 * the Abyss's maddening horrors at the Medusa's Lair (game/features/champion-spawns/mini-champs.ts), and
 * the Void Plague's korpre on Ter Mur (game/features/void-plague/index.ts), and the regions'
 * own spawns, the fields of Britain, Yew, Skara Brae and Moonglow (game/world/region-spawns.ts), and Dermott the
 * weaver in Vesper (quests/sa-by-hand.ts), and the Ritual's givers and Night
 * Terrors on Ter Mur (quests/the-ritual.ts), and Publish 97's new
 * tameables where the publish says they are (pet-training.ts). A system may say what becomes
 * of a content point (`REVISE_SYSTEMS`): High Seas' revamped Covetous's
 * (game/features/void-pool/index.ts). They are raised, counted and taken away with the
 * rest. A kind such a system raises itself (`ownsKinds`: Navrey, whom her
 * lair's pillars keep) is left out of the content's points.
 *
 * Staff do it with [worldspawns (or "remove" to take them all away again),
 * or from the panel; the spawners made are ordinary ones, listed and saved
 * as any other, and once raised what staff change of one is kept: raising
 * the spawns again never puts it back as the point had it.
 *
 * A world whose spawns were raised before every point was one spawner (a
 * spawner for each kind a plain point kept, and the points that needed more
 * run by this system out of sight) is brought over once, as the server
 * starts: each point's spawners become its one spawner, keeping the first's
 * number, and the points that were run out of sight are raised as spawners.
 */

const ORDER = ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'];
/** The systems asked for spawn points of their own, beside the content folder's. */
const POINT_SYSTEMS = [
  'specializations',
  'town-escorts',
  // Mondain's Legacy's quest people, things and creatures the spawn files leave out (quests/ml-by-hand.ts).
  'ml-quests-by-hand',
  'mini-champs',
  'void-plague',
  'underworld',
  'sa-givers',
  'the-ritual',
  // Kotl City's automaton statues, which it raises and wakes itself (game/features/kotl-city/index.ts).
  'kotl-city',
  // Publish 97's new tameables, where the publish says they are (pet-training.ts).
  'pet-training',
  // Endless Journey's Khaldun on Trammel, as Felucca's (game/features/treasures-of-khaldun/index.ts).
  'treasures-of-khaldun',
  // Endless Journey's town criers at the banks, the starting inns and the Eodon moongate (game/features/town-cryer/index.ts).
  'town-cryer',
  // The regions' own spawns: the crops of the farmers' fields and the sheep of Yew's (game/world/region-spawns.ts).
  'region-spawns',
  // Elwood McCarrin in Haven as it was, before Mondain's Legacy (game/features/collector/index.ts).
  'quest-collector',
];
/**
 * The systems asked what becomes of a content point in the world's era
 * (`revise`, giving the points it is now, or nothing to leave it): High
 * Seas' revamped Covetous ends the old points of its Void Pool and third
 * level, and gives its first level its own creatures (game/features/void-pool/index.ts);
 * Endless Journey ends the towns' wandering criers (game/features/town-cryer/index.ts).
 */
const REVISE_SYSTEMS = ['void-pool', 'town-cryer'];
/**
 * The quest things the spawn files leave lying, by their names there: each the kind of item it is
 * here. All are of Mondain's Legacy's quests (game/quests/, game/features/heritage/quests.ts).
 */
const GROUND_THINGS: Readonly<Record<string, string>> = {
  ariellesbauble: 'arielles bauble',
  batteredbucket: 'battered bucket',
  miniaturemushroom: 'miniature mushroom',
  minotaurartifact: 'minotaur artifact',
  prismaticcrystal: 'prismatic crystal',
  samplesofcorruptedwater: 'samples of corrupted water',
  sosariasap: 'sosaria sap',
};
/** How the world's spawns are kept: 2, each point one spawner with all it says. A world of 1 (no mark) is brought over as the server starts. */
const KEPT_AS = 2;
/** How the world's spawners place: 1, within their points' areas and keeping to their points. */
const PLACED_AS = 1;
/**
 * Points whose room is too small for the people they name, by their id: each keeps all it names
 * instead. The Royal City's tinker's shop names a tinker and Aliabeth the Tinker with room for one,
 * so that whichever came first kept the other away for good, and her two quests with them (the
 * weaver's shop there has room for both its own).
 */
const ROOM_FOR_ALL: ReadonlySet<string> = new Set(['8263a24b-7f69-416a-95be-2d5b0db6db2e']);
/** Whether the spawners of `ROOM_FOR_ALL`, raised before, have been given their room: 1. */
const ROOM_GIVEN = 1;
/** A creature kind as the server keys it: "Energy Vortex" is "energyvortex". */
const keyOf = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
/** A point's spawner's own name for files, from the point's id: the same on every shard. */
const uidOf = (id: string): string => `world:${id}`.replace(/[^A-Za-z0-9_.:-]/g, '-').slice(0, 64);
const within = (n: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, Math.round(n)));

export interface WorldSpawns {
  /** Raises spawners for every point not yet raised: how many points and spawners were made, and how many points were left out for want of creatures. */
  generate(): { points: number; spawners: number; skipped: number; unknown: string[] };
  /** Takes away every spawner raised from the world's spawns, and their creatures. How many were taken. */
  remove(): number;
  /** How many points there are (the content's and the game's own systems'), how many are open in this era, and how many have been raised. */
  status(): { points: number; open: number; raised: number };
}

export default system(
  'world-spawns',
  ({ engine, shard, store, provide, use, command, after }) => {
    /** The points raised, each with its spawner (none for a point whose crops, camp or chests a system keeps, or whose spawner staff took away). */
    const raised = (): Record<string, number[]> =>
      store.get<Record<string, number[]>>('raised') ?? {};
    type Point = ReturnType<typeof engine.spawnPoints>[number];
    type PointEntry = Point['entries'][number];
    type Reviser = { revise?(point: Point): readonly Point[] | undefined };
    /**
     * The content's points as the world has them: less what a system raises itself, and as the
     * systems that revise points make them. Worked out again only when what it is made from has
     * changed (the content's points, the kinds owned, a reviser started again with the scripts):
     * each system's revising goes by the point alone, and the panel's map asks how many there are
     * every few seconds.
     */
    let contentKept:
      | {
          from: readonly Point[];
          owned: string;
          revisers: readonly (Reviser | undefined)[];
          points: readonly Point[];
        }
      | undefined;
    const contentPoints = (): readonly Point[] => {
      // What a system raises itself (Navrey, by her lair's pillars) is left out of the content's points.
      const ownedKinds = POINT_SYSTEMS.flatMap(
        (name) => use<{ ownsKinds?(): readonly string[] }>(name)?.ownsKinds?.() ?? [],
      ).map(keyOf);
      const from = engine.spawnPoints();
      const owned = ownedKinds.join('|');
      const revisers = REVISE_SYSTEMS.map((name) => use<Reviser>(name));
      const kept = contentKept;
      if (
        kept &&
        kept.from === from &&
        kept.owned === owned &&
        kept.revisers.every((one, i) => one === revisers[i])
      )
        return kept.points;
      const owns = new Set(ownedKinds);
      const points = from
        .map((point) =>
          owns.size > 0 && point.entries.some((entry) => owns.has(keyOf(entry.kind)))
            ? { ...point, entries: point.entries.filter((entry) => !owns.has(keyOf(entry.kind))) }
            : point,
        )
        .filter((point) => point.entries.length > 0)
        .flatMap((point) => {
          for (const reviser of revisers) {
            const now = reviser?.revise?.(point);
            if (now) return [...now];
          }
          return [point];
        })
        .map((point) => (ROOM_FOR_ALL.has(point.id) ? { ...point, max: roomOf(point) } : point));
      contentKept = { from, owned, revisers, points };
      return points;
    };
    /** Room for as many as a point's entries ask for between them. */
    const roomOf = (point: Point): number => point.entries.reduce((sum, one) => sum + one.max, 0);
    /** Every point: the content folder's, and the game's own systems'. */
    const allPoints = (): readonly Point[] => {
      const content = contentPoints();
      return [
        ...content,
        ...POINT_SYSTEMS.flatMap(
          (name) => use<{ spawnPoints?(): readonly Point[] }>(name)?.spawnPoints?.() ?? [],
        ),
      ];
    };
    const eraAt = (): number => ORDER.indexOf(engine.era.key);

    const openPoints = () => {
      const maps = engine.maps().filter((map) => map.open);
      return allPoints().filter((point) => {
        const map = maps.find((one) => one.id === point.map);
        return map !== undefined && point.x < map.width && point.y < map.height && inEraNow(point);
      });
    };
    /** Whether a point is of the world's era: come, and not taken away by a later one (the Haven of before's, by Mondain's Legacy). */
    const inEraNow = (point: Point): boolean =>
      (point.since === undefined || ORDER.indexOf(point.since) <= eraAt()) &&
      (point.until === undefined || ORDER.indexOf(point.until) > eraAt());

    /**
     * The kinds a point's spawner may make now: every creature there is, and from Mondain's Legacy
     * the quest things left lying, by their names in the spawn files.
     */
    const knownKinds = (): Set<string> => {
      const known = new Set(engine.creatureKinds());
      if (engine.era.atLeast('ml'))
        for (const [kind, thing] of Object.entries(GROUND_THINGS))
          if (engine.named(thing)) known.add(kind);
      return known;
    };

    // ---- a point's spawner ------------------------------------------------------------------

    /**
     * The kinds at each spot a spawner of someone else's already keeps there (a quest's own
     * command raised it: game/features/dojo-quests/haochi.ts, game/features/dojo-quests/emino.ts),
     * which a point there does not raise again. The world's own spawners are not among them.
     */
    function othersStanding(ours: ReadonlySet<number>): Set<string> {
      const standing = new Set<string>();
      for (const one of engine.spawners())
        if (!ours.has(one.id) && one.spec?.source !== 'world')
          standing.add(`${one.map}:${one.x}:${one.y}:${one.kind}`);
      return standing;
    }

    const subgroupOf = (entry: PointEntry): number => entry.subgroup ?? 0;

    /**
     * The spawner a point is raised as: its kind (its first entry's, as a summary), how many it
     * keeps, how far it roams, its respawn time and everything else in its spec. Nothing where none
     * of its kinds is known (or all are kept there by another's spawner); the checker's words where
     * what it says will not do.
     */
    function spawnerOf(
      point: Point,
      known: ReadonlySet<string>,
      standing: ReadonlySet<string>,
    ):
      | {
          kind: string;
          count: number;
          z: number;
          range: number;
          respawnSeconds: number;
          spec: SpawnerSpec;
        }
      | { problem: string }
      | undefined {
      const kept = point.entries.filter(
        (entry) =>
          known.has(keyOf(entry.kind)) &&
          !standing.has(`${point.map}:${point.x}:${point.y}:${keyOf(entry.kind)}`),
      );
      if (kept.length === 0) return undefined;
      const sequential = point.sequential !== undefined;
      // A sequence's subgroups in number, each a stage; its first entry says what ends it and when it falls back.
      const subgroups = sequential ? [...new Set(kept.map(subgroupOf))].sort((a, b) => a - b) : [];
      const entries = kept.map((one): SpawnEntry => {
        const thing = GROUND_THINGS[keyOf(one.kind)];
        const entry: SpawnEntry = {
          kind: thing ?? keyOf(one.kind),
          ...(thing ? { item: true } : {}),
          max: within(one.max, 0, SPAWNER_LIMITS.count),
        };
        if (one.hue !== undefined) entry.hue = one.hue;
        if (one.name !== undefined) entry.name = one.name.slice(0, 80);
        if (sequential) entry.stage = subgroups.indexOf(subgroupOf(one));
        else if (subgroupOf(one) > 0) entry.pack = within(subgroupOf(one), 1, 100);
        if (one.args && one.args.length > 0)
          entry.args = one.args.slice(0, 8).map((arg) => arg.slice(0, 80));
        return entry;
      });
      const stages = subgroups.map((group): SpawnStage => {
        const leader = point.entries.find((entry) => subgroupOf(entry) === group);
        const stage: SpawnStage = { kills: within(leader?.killsNeeded ?? 0, 0, 10_000) };
        if (leader?.resetMinutes) stage.resetMinutes = within(leader.resetMinutes, 0, 7 * 24 * 60);
        const to = leader?.resetTo === undefined ? -1 : subgroups.indexOf(leader.resetTo);
        if (to > 0) stage.resetTo = to;
        // As the world's sequences always have: what is left of a stage goes when the next begins.
        stage.clear = true;
        return stage;
      });
      // No more in all than the point keeps (nothing said is no bound but its entries'), nor than its entries may make.
      const wanted = entries.reduce((sum, entry) => sum + (entry.max ?? 0), 0);
      const count = within(
        point.max > 0 ? Math.min(point.max, wanted) : wanted,
        1,
        SPAWNER_LIMITS.count,
      );
      const least = within(
        Math.min(point.minDelay, point.maxDelay),
        0,
        SPAWNER_LIMITS.delaySeconds,
      );
      const most = within(Math.max(point.minDelay, point.maxDelay), 0, SPAWNER_LIMITS.delaySeconds);
      const respawnSeconds = Math.max(1, Math.round((least + most) / 2));
      // A height every entry keeps is the one its spawner places at; where they differ, none is kept.
      const heights = new Set(point.entries.map((entry) => entry.z));
      const z = heights.size === 1 ? [...heights][0] : undefined;
      const spec: SpawnerSpec = {
        uid: uidOf(point.id),
        ...(point.name.trim() ? { name: point.name.trim().slice(0, 80) } : {}),
        source: 'world',
        entries,
        minDelay: least,
        maxDelay: most,
        ...(sequential
          ? {
              mode: 'stages' as const,
              stages,
              // A group in sequence brings each stage all at once.
              ...(point.group ? { perSpawn: Math.min(count, SPAWNER_LIMITS.perSpawn) } : {}),
            }
          : point.group
            ? { mode: 'wave' as const }
            : {}),
        // Set off by a player near, and again only when all are gone and its delay has passed.
        ...(point.proximity !== undefined
          ? {
              trigger: {
                range: within(point.proximity, 1, SPAWNER_LIMITS.triggerRange),
                ...(point.maxDelay > 0 ? { cooldown: respawnSeconds } : {}),
              },
            }
          : {}),
        ...(z !== undefined ? { zMin: z, zMax: z } : {}),
        ...placing(point),
      };
      const checked = checkSpawnerSpec(spec, (kind, item) =>
        item ? engine.named(kind) !== undefined : known.has(kind),
      );
      if ('problem' in checked) return { problem: checked.problem };
      return {
        kind: entries[0]!.kind,
        count,
        z: point.z,
        range: within(point.range, 1, SPAWNER_LIMITS.range),
        respawnSeconds,
        spec: checked.spec,
      };
    }

    /**
     * Where a point's creatures appear and what they keep to, as its spawn file says: within its
     * area where that is not the square of its range (a shopkeeper's is the point's own tile,
     * inside the shop), and within its range of the point itself, unless the point says each keeps
     * to where it appeared.
     */
    function placing(point: Point): Pick<SpawnerSpec, 'rects' | 'wander'> {
      // Content extracted before the points' areas were kept says none: raised as before, for placeAsPoints to give them later.
      if (!placingKnown()) return {};
      return {
        // An area over a map's edge (a few points' are) is kept to the tiles a spawner may name.
        ...(point.area
          ? {
              rects: [
                {
                  x1: within(point.area.x1, 0, 10_000),
                  y1: within(point.area.y1, 0, 10_000),
                  x2: within(point.area.x2, 0, 10_000),
                  y2: within(point.area.y2, 0, 10_000),
                },
              ],
            }
          : {}),
        ...(point.homeRelative ? {} : { wander: within(point.range, 0, SPAWNER_LIMITS.range) }),
      };
    }

    /** Whether the content's points say their areas and homes (content extracted before they were kept says none). */
    const placingKnown = (): boolean =>
      engine.spawnPoints().some((point) => point.area !== undefined || point.homeRelative === true);

    /**
     * A world raised before the points' areas were kept: each point's spawner is given where its
     * creatures appear and what they keep to, once, and its creatures are made again there. One
     * staff have moved, or given an area or a wander of their own, is left as it is.
     */
    function placeAsPoints(): void {
      if (store.get<number>('placedAs') === PLACED_AS) return;
      // Content extracted before the points' areas were kept says none: wait for content that does.
      if (!placingKnown()) return;
      const byId = new Map(allPoints().map((point) => [point.id, point]));
      let changed = 0;
      for (const [id, ids] of Object.entries(raised())) {
        const point = byId.get(id);
        const spawner = ids[0] === undefined ? undefined : engine.spawner(ids[0]);
        if (!point || !spawner || spawner.spec?.source !== 'world') continue;
        if (spawner.spec.rects !== undefined || spawner.spec.wander !== undefined) continue;
        if (
          spawner.x !== point.x ||
          spawner.y !== point.y ||
          spawner.z !== point.z ||
          spawner.map !== point.map
        )
          continue;
        const more = placing(point);
        if (Object.keys(more).length === 0) continue;
        try {
          if (engine.changeSpawner(spawner.id, { spec: { ...spawner.spec, ...more } })) changed++;
        } catch (error) {
          shard.warn(
            `The world's spawn point ${id} keeps its spawner as it was: ${(error as Error).message}`,
          );
        }
      }
      store.set('placedAs', PLACED_AS);
      if (changed > 0)
        shard.log(
          `The world's spawns given their points' areas and homes: ${changed} spawners, their creatures made again.`,
        );
    }

    /** A world whose spawns were raised before `ROOM_FOR_ALL`: those points' spawners are given their room, once. One staff gave another number is left as it is. */
    function giveRoom(): void {
      if (store.get<number>('roomGiven') === ROOM_GIVEN) return;
      const done = raised();
      // Never raised, or raised with nothing of these: there is nothing to put right, now or later.
      for (const point of contentPoints()) {
        if (!ROOM_FOR_ALL.has(point.id)) continue;
        const id = done[point.id]?.[0];
        const spawner = id === undefined ? undefined : engine.spawner(id);
        if (!spawner || spawner.spec?.source !== 'world') continue;
        const was = engine.spawnPoints().find((one) => one.id === point.id)?.max;
        if (spawner.count === was && spawner.count < point.max)
          engine.changeSpawner(spawner.id, { count: point.max });
      }
      store.set('roomGiven', ROOM_GIVEN);
    }

    // ---- bringing over a world raised before ------------------------------------------------

    /**
     * A world whose spawns were raised before every point was one spawner: what each point raised
     * becomes its one spawner, keeping the first's number (a plain point kept one for each of its
     * kinds; the rest are taken away), and the points this system ran out of sight are raised. Once.
     * The creatures of what is changed are made again, as for any spawner changed: as the server
     * starts there are none yet, so nobody sees it.
     */
    function bringOver(): void {
      if (store.get<number>('keptAs') === KEPT_AS) return;
      const run = store.get<Record<string, { out?: number[] }>>('managed') ?? {};
      // What the system had out is not looked for: no creature outlasts the server, and the serials it kept are
      // handed out again as the server starts, so they would now be others (a ship's captain, a townsman).
      const done = { ...raised() };
      if (Object.keys(done).length === 0 && Object.keys(run).length === 0) {
        store.delete('managed');
        store.set('keptAs', KEPT_AS);
        return;
      }
      const known = knownKinds();
      const byId = new Map(allPoints().map((point) => [point.id, point]));
      const standing = othersStanding(new Set(Object.values(done).flat()));
      let changed = 0;
      let added = 0;
      for (const [id, ids] of Object.entries(done)) {
        const [keep, ...rest] = ids.filter((one) => engine.spawner(one) !== undefined);
        if (keep === undefined) continue;
        const point = byId.get(id);
        const made = point ? spawnerOf(point, known, standing) : undefined;
        if (!made || 'problem' in made) {
          // A point the content no longer has, or nothing of it known now: what stands is marked as the world's, and kept.
          for (const [n, one] of [keep, ...rest].entries()) {
            const spec = engine.spawner(one)?.spec ?? {};
            if (spec.source === undefined)
              engine.changeSpawner(one, {
                spec: { ...spec, source: 'world', ...(n === 0 ? { uid: uidOf(id) } : {}) },
              });
          }
          if (made) shard.warn(`The world's spawn point ${id} is kept as it was: ${made.problem}`);
          continue;
        }
        engine.changeSpawner(keep, made);
        for (const other of rest) engine.removeSpawner(other);
        done[id] = [keep];
        changed++;
      }
      // The points the system ran itself, out of sight, are raised as spawners.
      const open = new Set(openPoints().map((point) => point.id));
      for (const id of Object.keys(run)) {
        const point = byId.get(id);
        if (done[id] || !point || !open.has(id)) continue;
        const made = spawnerOf(point, known, standing);
        if (!made || 'problem' in made) continue;
        done[id] = [engine.addSpawner({ ...made, map: point.map, x: point.x, y: point.y }).id];
        added++;
      }
      store.set('raised', done);
      store.delete('managed');
      store.delete('run');
      store.delete('seenAt');
      store.set('keptAs', KEPT_AS);
      if (changed + added > 0)
        shard.log(
          `The world's spawns brought over: ${changed} points made one spawner each, ${added} points the system ran itself raised as spawners.`,
        );
    }

    // ---- raising and taking away ------------------------------------------------------------

    /** Takes away what was raised for points whose era has gone (the world has moved on past them): how many points. */
    function retire(): number {
      const gone = new Set(
        allPoints()
          .filter((point) => !inEraNow(point))
          .map((point) => point.id),
      );
      let retired = 0;
      const done = { ...raised() };
      for (const id of Object.keys(done)) {
        if (!gone.has(id)) continue;
        for (const spawner of done[id] ?? []) engine.removeSpawner(spawner);
        delete done[id];
        retired++;
      }
      if (retired > 0) store.set('raised', done);
      return retired;
    }

    function generate(): { points: number; spawners: number; skipped: number; unknown: string[] } {
      bringOver();
      // What was raised for an era the world has moved past goes first.
      retire();
      const known = knownKinds();
      /** The kinds left out, by how many of them were wanted. */
      const missing = new Map<string, number>();
      const done = { ...raised() };
      let points = 0;
      let spawners = 0;
      let skipped = 0;
      const ours = new Set(Object.values(done).flat());
      // A point's spawner already standing (brought in from a file, or raised before its point was written down) is its own.
      const byUid = new Map<string, number>();
      for (const one of engine.spawners())
        if (one.spec?.source === 'world' && one.spec.uid) byUid.set(one.spec.uid, one.id);
      const standing = othersStanding(ours);
      for (const point of openPoints()) {
        if (done[point.id]) continue;
        const already = byUid.get(uidOf(point.id));
        if (already !== undefined) {
          done[point.id] = [already];
          continue;
        }
        // A field of crops is planted by the crops system, and a camp kept by the camps system, beside whatever creatures the point keeps.
        const sown = use<{ sow(point: Point): boolean }>('crops')?.sow(point) === true;
        const camped = use<{ keep(point: Point): boolean }>('camps')?.keep(point) === true;
        // A dungeon's treasure chests are kept by the treasure chests system (game/world/treasure-chests.ts).
        const chested =
          use<{ keep(point: Point): boolean }>('treasure-chests')?.keep(point) === true;
        // And the things Mondain's Legacy's dungeons keep (the Citadel's crate, the crystal field's crystal) are theirs, as the Twisted Weald's cotton and briar are the peerless'.
        const elsewhere = new Set([
          ...(use<{ kinds(): string[] }>('crops')?.kinds() ?? []),
          ...(use<{ kinds(): string[] }>('camps')?.kinds() ?? []),
          ...(use<{ kinds(): string[] }>('treasure-chests')?.kinds() ?? []),
          ...(use<{ kinds(): string[] }>('ml-dungeons')?.kinds() ?? []),
          ...(use<{ kinds(): string[] }>('peerless')?.kinds() ?? []),
          // Stygian Abyss's serpents' nests are its lairs' (game/features/peerless/sa.ts).
          ...(use<{ kinds(): string[] }>('sa-peerless')?.kinds() ?? []),
          // High Seas' Exodus Dungeon's supply caches are the Exodus Encounter's (game/features/exodus/index.ts).
          ...(use<{ kinds(): string[] }>('exodus-encounter')?.kinds() ?? []),
          // Time of Legends' dragon turtle nests and tiger cub enclosures are the Valley of One's (features/valley-of-one/index.ts).
          ...(use<{ kinds(): string[] }>('valley-of-one')?.kinds() ?? []),
        ]);
        for (const entry of point.entries)
          if (!known.has(keyOf(entry.kind)) && !elsewhere.has(keyOf(entry.kind)))
            missing.set(keyOf(entry.kind), (missing.get(keyOf(entry.kind)) ?? 0) + entry.max);
        const creatures = point.entries.some((entry) => known.has(keyOf(entry.kind)));
        if ((sown || camped || chested) && !creatures) {
          done[point.id] = [];
          points++;
          continue;
        }
        if (!creatures) {
          skipped++;
          continue;
        }
        const made = spawnerOf(point, known, standing);
        // Every kind it keeps is kept there already, by another's spawner.
        if (!made) {
          done[point.id] = [];
          points++;
          continue;
        }
        if ('problem' in made) {
          shard.warn(`The world's spawn point ${point.id} is left out: ${made.problem}`);
          skipped++;
          continue;
        }
        done[point.id] = [
          engine.addSpawner({ ...made, map: point.map, x: point.x, y: point.y }).id,
        ];
        points++;
        spawners++;
      }
      store.set('raised', done);
      const unknown = [...missing].sort((a, b) => b[1] - a[1]).map(([kind]) => kind);
      engine.announce('world.spawns', { points, spawners, skipped, unknown: unknown.slice(0, 50) });
      return { points, spawners, skipped, unknown };
    }

    function remove(): number {
      bringOver();
      let taken = 0;
      for (const ids of Object.values(raised()))
        for (const id of ids) if (engine.removeSpawner(id)) taken++;
      // And any of the world's brought in from a file, not raised here.
      for (const one of engine.spawners())
        if (one.spec?.source === 'world' && engine.removeSpawner(one.id)) taken++;
      store.set('raised', {});
      taken += use<{ clear(): number }>('crops')?.clear() ?? 0;
      taken += use<{ clear(): number }>('camps')?.clear() ?? 0;
      taken += use<{ clear(): number }>('treasure-chests')?.clear() ?? 0;
      return taken;
    }

    const status = (): { points: number; open: number; raised: number } => ({
      points: allPoints().length,
      open: openPoints().length,
      raised: Object.keys(raised()).length,
    });

    // Brought over as the server starts, once every system is running (some offer points of their own).
    after(0, () => {
      bringOver();
      placeAsPoints();
      giveRoom();
      raiseNew();
    });

    /**
     * In a world whose spawns were raised, the points it has not yet (one an update brought, as
     * Elwood's in Haven as it was; or what a later era opened) are raised as it starts: staff need not
     * raise them again. What staff took away stays away (its point is kept, with no spawner).
     */
    function raiseNew(): void {
      const done = raised();
      if (Object.keys(done).length === 0) return;
      const fresh = openPoints().filter((point) => done[point.id] === undefined);
      if (fresh.length === 0) return;
      const made = generate();
      if (made.spawners > 0)
        shard.log(
          `Raised ${made.spawners} spawners at ${made.points} spawn points new to this world.`,
        );
    }

    command('worldspawns', {
      access: 'gm',
      usage: 'worldspawns [remove]',
      help: "raises spawners from the world's spawns, for the maps and era the world has; with remove, takes them away again",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} spawners raised from the world's spawns.`);
        const made = generate();
        by.tell(
          `Raised ${made.spawners} spawners at ${made.points} spawn points${made.skipped ? `; ${made.skipped} points had no creature this server knows` : ''}.`,
        );
        if (made.unknown.length > 0)
          by.tell(
            `Left out, for want of a script in this era: ${made.unknown.slice(0, 20).join(', ')}${made.unknown.length > 20 ? `, and ${made.unknown.length - 20} more` : ''}.`,
          );
      },
    });

    provide('world-spawns', { generate, remove, status } satisfies WorldSpawns);
  },
  "The world's spawns: spawners raised, when staff ask, from the spawn files for the maps and era the world has.",
);
