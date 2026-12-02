import { system, type Being, type Creature, type Spot } from '@uojs/server/scripting';

/**
 * The Stygian Abyss's mini-champions, from Stygian Abyss on: how the Abyss
 * is peopled. Publish 60 brought them as "sets of layered spawn areas within
 * the Stygian Abyss dungeon": two or three waves of creatures, each harder
 * than the last, and then a Renowned one. The game's spawn files hardly
 * people the Abyss at all; these do.
 *
 * Thirteen of them (UOGuide's Mini-Champs and Cavern of the Discarded pages
 * give the waves; the places are where the Abyss's own areas of those names
 * lie): the Crimson Veins, the Fairy Dragon Lair (the Stygian Dragon's lair's
 * entrance), the Abyssal Lair's entrance, the Cavern of the Discarded's
 * three clans of ratmen (Ribbon, Scratch and Chitter: two waves only), the
 * Passage of Tears, the Lands of the Lich, the Secret Garden, the Fire Temple
 * Ruins, the Enslaved Goblins, the Skeletal Dragon's (four waves) and the
 * Lava Caldera.
 *
 * Each wave is so many of each of its kinds about the place (within thirty
 * tiles, brought back if they stray ten further): as many as the wave asks
 * of a kind are out at once, and each slain is followed by another, until
 * that many of every kind have been slain, at most twice as many less one
 * of a kind coming in all (UOGuide: "20 / 39" for the Secret Garden's
 * pixies). Only those slain count: one taken away does not. The last wave
 * slain, the place is quiet for five minutes, then begins again. A restart
 * changes nothing: a wave's creatures are still out, its slain still counted.
 *
 * Any creature slain about one (within its thirty tiles) may carry its
 * ingredient for Imbuing: game/crafting/imbuing.ts asks `placeOf` which it is. Left out:
 * Meraktus's in the Labyrinth, which is of later years.
 *
 * Also the maddening horrors "near the entrance of the Medusa's Lair"
 * (UOGuide), as a spawn point of the world's spawns (`spawnPoints`), there
 * being none in the game's spawn files: at the lair's mouth, where its
 * instance's gate returns those who leave.
 *
 * Staff place them (`[minichamps`, the panel's World page, POST
 * /api/world/ter-mur "mini-champs"). Told: `mini-champs.level` as one comes
 * to a new wave, `mini-champs.done` when its Renowned falls.
 */

const MAP = 5;
const RANGE = 30;
const STRAY = 10;
const RESTART = 5 * 60;

interface Wave {
  readonly [kind: string]: number;
}
/** Each mini-champion: its name, where it stands, and its waves (the last the Renowned). */
export const MINI_CHAMPS: readonly {
  key: string;
  name: string;
  at: Required<Spot>;
  waves: readonly Wave[];
}[] = [
  {
    key: 'crimson veins',
    name: 'the Crimson Veins',
    at: { map: MAP, x: 974, y: 161, z: -10 },
    waves: [
      { fireant: 20, lavasnake: 10, lavalizard: 10 },
      { efreet: 5, firegargoyle: 5 },
      { lavaelemental: 10, firedaemon: 5 },
      { fireelementalrenowned: 1 },
    ],
  },
  {
    key: 'fairy dragon lair',
    name: 'the Fairy Dragon Lair',
    at: { map: MAP, x: 887, y: 273, z: 4 },
    waves: [{ fairydragon: 25 }, { wyvern: 10 }, { forgottenservant: 10 }, { wyvernrenowned: 1 }],
  },
  {
    key: 'abyssal lair',
    name: "the Abyssal Lair's entrance",
    at: { map: MAP, x: 987, y: 328, z: 11 },
    waves: [
      { greatermongbat: 20, imp: 20 },
      { daemon: 10 },
      { pitfiend: 5 },
      { devourerrenowned: 1 },
    ],
  },
  {
    key: 'clan ribbon',
    name: "Clan Ribbon's (the Cavern of the Discarded)",
    at: { map: MAP, x: 915, y: 501, z: -11 },
    waves: [
      { clanribbonplaguerat: 10, clanrs: 10 },
      { clanribbonplaguerat: 10, clanrc: 10 },
      { vitavirenowned: 1 },
    ],
  },
  {
    key: 'clan scratch',
    name: "Clan Scratch's (the Cavern of the Discarded)",
    at: { map: MAP, x: 950, y: 552, z: -13 },
    waves: [{ clanssw: 10, clanss: 10 }, { clanssw: 10, clansh: 10 }, { tikitavirenowned: 1 }],
  },
  {
    key: 'clan chitter',
    name: "Clan Chitter's (the Cavern of the Discarded)",
    at: { map: MAP, x: 980, y: 491, z: -11 },
    waves: [
      { clockworkscorpion: 10, clanca: 10 },
      { clockworkscorpion: 10, clanct: 10 },
      { rakktavirenowned: 1 },
    ],
  },
  {
    key: 'passage of tears',
    name: 'the Passage of Tears',
    at: { map: MAP, x: 684, y: 579, z: -14 },
    waves: [
      { acidslug: 10, corrosiveslime: 20 },
      { acidelemental: 10 },
      { interredgrizzle: 3 },
      { acidelementalrenowned: 1 },
    ],
  },
  {
    key: 'lands of the lich',
    name: 'the Lands of the Lich',
    at: { map: MAP, x: 530, y: 658, z: 9 },
    waves: [
      { wraith: 5, spectre: 10, shade: 5, skeleton: 30, zombie: 20 },
      { bonemagi: 5, skeletalmage: 10, boneknight: 10, skeletalknight: 10, wailingbanshee: 10 },
      { skeletallich: 5, rottingcorpse: 20 },
      { ancientlichrenowned: 1 },
    ],
  },
  {
    key: 'secret garden',
    name: 'the Secret Garden',
    at: { map: MAP, x: 434, y: 701, z: 29 },
    waves: [{ pixie: 20 }, { wisp: 15 }, { darkwisp: 10 }, { pixierenowned: 1 }],
  },
  {
    key: 'fire temple',
    name: 'the Fire Temple Ruins',
    at: { map: MAP, x: 546, y: 760, z: -91 },
    waves: [
      { lavasnake: 20, lavalizard: 10, fireant: 10 },
      { lavaserpent: 10, hellcat: 10, hellhound: 10 },
      { firedaemon: 5, lavaelemental: 10 },
      { firedaemonrenowned: 1 },
    ],
  },
  {
    key: 'enslaved goblins',
    name: 'the Enslaved Goblins',
    at: { map: MAP, x: 578, y: 799, z: -45 },
    waves: [
      { enslavedgraygoblin: 10, enslavedgreengoblin: 15 },
      { enslavedgoblinscout: 10, enslavedgoblinkeeper: 10 },
      { enslavedgoblinmage: 5, enslavedgreengoblinalchemist: 5 },
      { graygoblinmagerenowned: 1, greengoblinalchemistrenowned: 1 },
    ],
  },
  {
    key: 'skeletal dragon',
    name: "the Skeletal Dragon's",
    at: { map: MAP, x: 677, y: 824, z: -108 },
    waves: [
      { patchworkskeleton: 5, skeleton: 15 },
      { boneknight: 5, skeletalknight: 5 },
      { bonemagi: 5, skeletalmage: 2 },
      { skeletallich: 2 },
      { skeletaldragonrenowned: 1 },
    ],
  },
  {
    key: 'lava caldera',
    name: 'the Lava Caldera',
    at: { map: MAP, x: 578, y: 900, z: -72 },
    waves: [
      { lavasnake: 10, lavalizard: 10, fireant: 20 },
      { lavaserpent: 10, hellcat: 10, hellhound: 10 },
      { firedaemon: 5, lavaelemental: 10 },
      { firedaemonrenowned: 1 },
    ],
  },
];

/** The maddening horrors at the mouth of the Medusa's Lair, as a spawn point of the world's spawns. */
const HORRORS = {
  id: 'abyss:maddening horrors',
  name: "Maddening horrors at the Medusa's Lair",
  map: MAP,
  x: 818,
  y: 755,
  z: 50,
  range: 10,
  max: 3,
  minDelay: 300,
  maxDelay: 600,
  entries: [{ kind: 'maddeninghorror', max: 3 }],
  since: 'sa',
} as const;

/** Where one stands now: its wave (from 0), how many of each kind are slain and have come in this wave, and when it begins again if it is resting (by the wall clock, in seconds, as it is kept over a restart). */
interface Run {
  level: number;
  slain: Record<string, number>;
  spawned: Record<string, number>;
  restartAt?: number;
}

export interface MiniChamps {
  generate(): number;
  remove(): number;
  status(): unknown;
  spawnPoints(): readonly (typeof HORRORS)[];
  /** Which mini-champion a spot is about (within its reach), by key; nothing elsewhere. */
  placeOf(spot: Required<Spot>): string | undefined;
}

export default system(
  'mini-champs',
  ({ engine, shard, store, provide, onDeath, every, command }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const open = (): boolean => engine.maps().some((map) => map.id === MAP && map.open);
    const runs = (): Record<string, Run> | undefined =>
      store.get<Record<string, Run>>('runs') ?? undefined;
    const saveRuns = (r: Record<string, Run>): void => store.set('runs', r);
    /** The creatures out for each, by serial, with their kind; each carries its place and kind (`miniChamp`), to be found again after a restart. */
    const out = new Map<string, Map<number, string>>();

    // After a restart a wave's creatures are still out, and are its again; what had come of it and
    // is neither out nor slain (gone, as from a start before creatures were kept) may come again.
    {
      const was = runs();
      for (const one of engine.creatures()) {
        const mark = one.data['miniChamp'] as { key?: string; kind?: string } | undefined;
        if (!mark?.key || !mark.kind || one.dead) continue;
        if (!was?.[mark.key]) {
          engine.remove(one);
          continue;
        }
        const creatures = out.get(mark.key) ?? new Map<number, string>();
        out.set(mark.key, creatures);
        creatures.set(one.serial, mark.kind);
      }
      if (was) {
        for (const [key, run] of Object.entries(was)) {
          const spawned: Record<string, number> = { ...run.slain };
          for (const kind of out.get(key)?.values() ?? []) spawned[kind] = (spawned[kind] ?? 0) + 1;
          run.spawned = spawned;
        }
        saveRuns(was);
      }
    }

    function generate(): number {
      if (!sa() || !open()) return 0;
      const was = runs() ?? {};
      let made = 0;
      for (const champ of MINI_CHAMPS) {
        if (was[champ.key]) continue;
        was[champ.key] = { level: 0, slain: {}, spawned: {} };
        made++;
      }
      saveRuns(was);
      return made;
    }

    function clear(key: string): void {
      for (const serial of out.get(key)?.keys() ?? []) {
        const one = shard.being(serial);
        if (one && !one.isPlayer) engine.remove(one);
      }
      out.delete(key);
    }

    function remove(): number {
      const was = runs();
      if (!was) return 0;
      for (const key of Object.keys(was)) clear(key);
      store.delete('runs');
      return Object.keys(was).length;
    }

    /** Begins a wave afresh, or rests after the last. */
    function advance(key: string, run: Run): void {
      const champ = MINI_CHAMPS.find((one) => one.key === key);
      if (!champ) return;
      clear(key);
      run.slain = {};
      run.spawned = {};
      if (run.level + 1 >= champ.waves.length) {
        run.level = 0;
        run.restartAt = Date.now() / 1000 + RESTART;
        shard.emit('done', { champ: key, name: champ.name });
        return;
      }
      run.level++;
      shard.emit('level', { champ: key, name: champ.name, level: run.level + 1 });
    }

    // A creature of a wave slain counts toward it.
    onDeath((victim) => {
      if (victim.isPlayer || victim.noKillAwards) return;
      for (const [key, creatures] of out) {
        const kind = creatures.get(victim.serial);
        if (kind === undefined) continue;
        creatures.delete(victim.serial);
        const all = runs();
        const run = all?.[key];
        if (!all || !run) return;
        run.slain[kind] = (run.slain[kind] ?? 0) + 1;
        saveRuns(all);
        return;
      }
    });

    /** A spot within the place's reach where something may stand. */
    function spotNear(at: Required<Spot>): Required<Spot> | undefined {
      for (let tries = 0; tries < 12; tries++) {
        const x = at.x + Math.floor(Math.random() * (RANGE * 2 + 1)) - RANGE;
        const y = at.y + Math.floor(Math.random() * (RANGE * 2 + 1)) - RANGE;
        const z = engine.standableZ({ map: at.map, x, y });
        if (z !== undefined && Math.abs(z - at.z) <= 20) return { map: at.map, x, y, z };
      }
      return engine.standableZ(at) !== undefined ? at : undefined;
    }

    every(5, () => {
      const all = runs();
      if (!all || !sa() || !open()) return;
      const known = new Set(engine.creatureKinds());
      const now = Date.now() / 1000;
      let changed = false;
      for (const champ of MINI_CHAMPS) {
        const run = all[champ.key];
        if (!run) continue;
        if (run.restartAt !== undefined) {
          if (now < run.restartAt) continue;
          delete run.restartAt;
          changed = true;
          shard.emit('level', { champ: champ.key, name: champ.name, level: 1 });
        }
        const wave = champ.waves[run.level] ?? {};
        const creatures = out.get(champ.key) ?? new Map<number, string>();
        out.set(champ.key, creatures);
        // Those gone without being slain are forgotten; those that strayed are brought back.
        for (const [serial] of creatures) {
          const one = shard.being(serial);
          if (!one || one.dead) {
            creatures.delete(serial);
            continue;
          }
          if (one.map !== MAP || one.distanceTo(champ.at) > RANGE + STRAY) {
            const back = spotNear(champ.at);
            if (back) engine.teleport(one, back);
          }
        }
        // A kind the server has no script for in this era counts as slain, so that the wave is not held up by it.
        const done = Object.entries(wave).every(
          ([kind, wanted]) => !known.has(kind) || (run.slain[kind] ?? 0) >= wanted,
        );
        if (done) {
          advance(champ.key, run);
          changed = true;
          continue;
        }
        for (const [kind, wanted] of Object.entries(wave)) {
          if (!known.has(kind)) continue;
          let alive = [...creatures.values()].filter((one) => one === kind).length;
          while (alive < wanted && (run.spawned[kind] ?? 0) < wanted * 2 - 1) {
            const spot = spotNear(champ.at);
            const made: Creature | undefined = spot && engine.makeCreature(kind, spot, RANGE);
            if (!made) break;
            made.setHome(champ.at, RANGE);
            made.data['miniChamp'] = { key: champ.key, kind };
            creatures.set(made.serial, kind);
            run.spawned[kind] = (run.spawned[kind] ?? 0) + 1;
            alive++;
            changed = true;
          }
        }
      }
      if (changed) saveRuns(all);
    });

    function status(): unknown {
      const all = runs();
      const known = new Set(engine.creatureKinds());
      return {
        placed: all !== undefined,
        champs: MINI_CHAMPS.map((champ) => {
          const run = all?.[champ.key];
          return {
            key: champ.key,
            name: champ.name,
            ...champ.at,
            placed: run !== undefined,
            level: run ? run.level + 1 : 0,
            levels: champ.waves.length,
            resting: run?.restartAt !== undefined,
            wave: run
              ? Object.entries(champ.waves[run.level] ?? {}).map(([kind, wanted]) => ({
                  kind,
                  wanted,
                  slain: run.slain[kind] ?? 0,
                  spawned: run.spawned[kind] ?? 0,
                  known: known.has(kind),
                }))
              : [],
            out: out.get(champ.key)?.size ?? 0,
          };
        }),
      };
    }

    command('minichamps', {
      access: 'admin',
      usage: 'minichamps [remove | status]',
      help: "places the Stygian Abyss's thirteen mini-champions on Ter Mur; with remove takes them away with their creatures",
      run(by: Being, args) {
        if (args[0] === 'remove')
          return by.tell(`Took away ${remove()} of the Abyss's mini-champions.`);
        if (args[0] === 'status') return by.tell(JSON.stringify(status()));
        const made = generate();
        by.tell(
          made > 0
            ? `Placed ${made} of the Abyss's mini-champions.`
            : "The Abyss's mini-champions stand already, or Ter Mur is not open in this era.",
        );
      },
    });

    provide('mini-champs', {
      generate,
      remove,
      status,
      spawnPoints: () => [HORRORS],
      placeOf: (spot) =>
        MINI_CHAMPS.find(
          (champ) =>
            spot.map === champ.at.map &&
            Math.max(Math.abs(spot.x - champ.at.x), Math.abs(spot.y - champ.at.y)) <= RANGE,
        )?.key,
    } satisfies MiniChamps);
  },
  {
    since: 'sa',
    about:
      "The Stygian Abyss's mini-champions, from Stygian Abyss on: thirteen places of the Abyss peopled in waves, each ending in a Renowned creature, and the maddening horrors at the Medusa's Lair.",
  },
);
