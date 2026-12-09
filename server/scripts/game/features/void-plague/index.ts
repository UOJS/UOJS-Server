import { system, type Being, type Creature, type Spot } from '@uojs/server/scripting';
import { KORPRE, ORTANORD, PATHS, voidDrops, voidOf, type Path } from './_data.ts';

/**
 * The Void Plague, from Stygian Abyss on: "An invasion of Ter Mur by
 * creatures from the Void" (Publish 60). They come as korpre, small
 * slime-like things, and evolve by what they do, along three paths of three
 * forms each, the third the strongest:
 *
 * - by killing (any korpre that kills something): betballem, ballem, and the
 *   Usagralem Ballem;
 * - by grouping (a korpre with two more of its kind within twelve tiles when
 *   its time comes, all of them at once; later, any two void creatures):
 *   anlorzen, anlorlem, anlorvaglem;
 * - by surviving (one whose time comes alone): anzuanord, relanord, vasanord.
 *
 * A void creature's time comes thirty minutes to two hours after it appears;
 * once on a path it keeps to it, and the third form evolves no further. Each
 * evolving now and then (one time in twenty, before and after) brings forth
 * an ortanord nearby, a by-product of no path. What evolves takes the place
 * of what it was, at its spawn point.
 *
 * Their bodies: void orbs for Imbuing (one time in twenty, more for each
 * stage: a vasanord's four in twenty), void essence from the first stage on
 * (2% for each stage and three more), and from the strongest a void core one
 * time in eight or so (12%), beside their loot.
 *
 * Where they spawn: the two korpre points whose places the game's spawn data
 * keeps by name ("Korpre 1" about 475, 3188 and "Korpre 6" about 1152,
 * 3640, with eleven and nine), as spawn points of the world's spawns
 * (`spawnPoints`, game/creatures/world-spawns.ts). The others' places are not known.
 *
 * Told: `void-plague.evolved` (`from`, `to`, `path`, and where).
 */

/** Minutes until a void creature's time comes: thirty to a hundred and twenty. */
const MUTATE_MINUTES = [30, 120] as const;
const GROUP_RANGE = 12;
const GROUP_AMOUNT = 2;
const ORTANORD_CHANCE = 0.05;
const TER_MUR = 5;

/** The korpre spawn points the game's spawn data keeps by name. */
const POINTS = [
  { id: 'void plague:korpre 1', name: 'Korpre 1', x: 475, y: 3188, z: 37, range: 25, max: 11 },
  { id: 'void plague:korpre 6', name: 'Korpre 6', x: 1152, y: 3640, z: -42, range: 15, max: 9 },
].map((point) => ({
  ...point,
  map: TER_MUR,
  minDelay: 300,
  maxDelay: 600,
  entries: [{ kind: KORPRE, max: point.max }],
  since: 'sa' as const,
}));

interface Creatures {
  succeed?(old: Creature, made: Creature): void;
}

export interface VoidPlague {
  /** Evolves a void creature now, by a path (its own, once it has one): what it became. */
  mutate(creature: Creature, path: Path): Creature | undefined;
  /** How many void creatures there are of each kind, in the world now. */
  status(): Record<string, number>;
  spawnPoints(): readonly (typeof POINTS)[number][];
}

/** How near a player must be for a creature to be awake and thinking: the creatures' own reach of it. */
const AWAKE_RANGE = 18 + 6;

export default system(
  'void-plague',
  ({ engine, shard, provide, use, onDeath, onSpawn, every, command }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const random = (n: number): number => Math.floor(Math.random() * n);
    /**
     * When each void creature's time comes, by serial. The time is kept on the creature too
     * (`data.voidDue`, on the game's clock, which runs on over a restart), so one saved before a
     * restart keeps its time after it.
     */
    const due = new Map<number, number>();
    const schedule = (creature: Creature): void => {
      const at =
        engine.now() + (MUTATE_MINUTES[0] + random(MUTATE_MINUTES[1] - MUTATE_MINUTES[0] + 1)) * 60;
      creature.data.voidDue = at;
      due.set(creature.serial, at);
    };

    onSpawn((creature) => {
      const of = voidOf(creature.kind);
      if (of && of.stage < 3) schedule(creature);
    });

    // Those put back after a restart, by the time each kept; one with none is given its time now.
    for (const creature of engine.creaturesOfKind((kind) => (voidOf(kind)?.stage ?? 3) < 3)) {
      if (creature.dead) continue;
      const at = creature.data.voidDue;
      if (typeof at === 'number') due.set(creature.serial, at);
      else schedule(creature);
    }

    function ortanord(near: Creature): void {
      for (let tries = 0; tries < 25; tries++) {
        const x = near.x + random(11) - 5;
        const y = near.y + random(11) - 5;
        const z = engine.standableZ({ map: near.map, x, y });
        if (z === undefined) continue;
        const made = engine.makeCreature(ORTANORD, { map: near.map, x, y, z }, 10);
        made?.lightning();
        return;
      }
      // Nowhere about it to stand: where the creature itself stands.
      engine
        .makeCreature(ORTANORD, { map: near.map, x: near.x, y: near.y, z: near.z }, 10)
        ?.lightning();
    }

    function mutate(creature: Creature, asked: Path): Creature | undefined {
      const of = voidOf(creature.kind);
      if (!of || of.stage >= 3 || creature.dead) return undefined;
      const path = of.path ?? asked;
      if (Math.random() < ORTANORD_CHANCE) ortanord(creature);
      const into = PATHS[path][of.stage]!;
      const at: Spot = { map: creature.map, x: creature.x, y: creature.y, z: creature.z };
      // One placed by hand stays without a home as it grows; any other keeps the home it had.
      const made = engine.makeCreature(into, at, creature.range, creature.spawner, {
        roams: creature.roams,
      });
      if (!made) return undefined;
      if (!creature.roams) made.setHome(creature.home, creature.range);
      use<Creatures>('creatures')?.succeed?.(creature, made);
      if (Math.random() < ORTANORD_CHANCE) ortanord(made);
      due.delete(creature.serial);
      engine.remove(creature);
      shard.emit('evolved', {
        from: creature.kind,
        to: into,
        path,
        serial: made.serial,
        map: at.map,
        x: at.x,
        y: at.y,
      });
      return made;
    }

    /** Its fellows near enough to evolve with it: of its own kind while a korpre, any void creature after. */
    function fellows(creature: Creature): Creature[] {
      const of = voidOf(creature.kind);
      return engine
        .beingsNear(creature, GROUP_RANGE)
        .filter(
          (other): other is Creature =>
            !other.is(creature) &&
            !other.dead &&
            !other.isPlayer &&
            voidOf(other.kind) !== undefined &&
            (of?.stage !== 0 || other.kind === creature.kind),
        );
    }

    // When a void creature's time comes: with two fellows near, they evolve together; alone, it has survived.
    every(10, () => {
      if (!sa()) return;
      const now = engine.now();
      for (const [serial, at] of [...due]) {
        if (now < at) continue;
        const creature = shard.being(serial) as Creature | undefined;
        if (!creature || creature.dead || creature.isPlayer) {
          due.delete(serial);
          continue;
        }
        // One with no player near enough to wake it does not think, and so does not evolve, until one comes
        // (but one on the path of killing, which is always about).
        if (voidOf(creature.kind)?.path !== 'killing' && !engine.playerNear(creature, AWAKE_RANGE))
          continue;
        const group = fellows(creature);
        if (group.length >= GROUP_AMOUNT) {
          mutate(creature, 'grouping');
          for (const other of group) mutate(other, 'grouping');
        } else mutate(creature, 'survival');
      }
    });

    onDeath((victim, killer) => {
      due.delete(victim.serial);
      if (!sa()) return;
      // A void creature that kills grows by it.
      if (killer && !killer.isPlayer && !killer.dead && voidOf(killer.kind))
        mutate(killer as Creature, 'killing');
      // What its body holds.
      const of = voidOf(victim.kind);
      if (!of || victim.isPlayer || victim.master !== undefined || victim.summoned) return;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      if (!body) return;
      for (const drop of voidDrops(of.stage))
        if (Math.random() < drop.chance) body.add(drop.item, 1);
    });

    function status(): Record<string, number> {
      const counts: Record<string, number> = {};
      for (const one of engine.creatures())
        if (voidOf(one.kind) || one.kind === ORTANORD)
          counts[one.kind] = (counts[one.kind] ?? 0) + 1;
      return counts;
    }

    command('voidplague', {
      access: 'gm',
      help: 'how many of the Void Plague are in the world, by kind',
      run(by: Being) {
        const counts = Object.entries(status());
        by.tell(
          counts.length > 0
            ? `The Void Plague: ${counts.map(([kind, n]) => `${n} ${kind}`).join(', ')}.`
            : 'None of the Void Plague are in the world.',
        );
      },
    });

    provide('void-plague', {
      mutate,
      status,
      spawnPoints: () => (sa() ? POINTS : []),
    } satisfies VoidPlague);
  },
  {
    since: 'sa',
    about:
      "The Void Plague, from Stygian Abyss on: korpre on Ter Mur that evolve by killing, grouping or surviving into the void's nine creatures, whose bodies hold void orbs for Imbuing, void essence and void cores.",
  },
);
