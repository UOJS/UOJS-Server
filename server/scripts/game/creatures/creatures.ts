import { system, type Being, type Creature, type Spot } from '@uojs/server/scripting';
import { spawning } from './_spawning.ts';
import { RUNS_BELOW_MS, chaseMs } from './_chase.ts';
import { beginsToRun, runsOn } from './_flight.ts';
import { JUKA_EMPOWERED } from './_tokuno-creatures.ts';

/**
 * How creatures think, and how spawners are kept topped up.
 *
 * Decisions made here, and why:
 *
 * - Creatures are saved, as everything else in the world is (but for those
 *   made `passing`: what is summoned or called up for a moment), and are put
 *   back as the server starts; each is picked up here again by its spawner.
 *   A wandering creature is not written every step: the save looks over a
 *   share of them each second and writes those that have changed.
 * - A creature only thinks while a player is close enough to see it. With no
 *   one near it checks back occasionally and otherwise costs nothing.
 * - Creatures follow the same movement rules as players, including not
 *   cutting diagonally past a blocked corner. One rule for everything is
 *   simpler and never looks wrong.
 *
 * The server makes a creature and takes one out of the world, moves it a
 * step by the rules everything walks by, and finds a way round a wall. When
 * one moves, where to, whom it goes for and when it gives up is all here,
 * and it is offered to the rest of the game under the name "creatures".
 *
 * A system may hold the spawners within stretches of a map while something of
 * its own fills them (`holdSpawners`: the Treasures of the Sorcerer's
 * Dungeon's rooms): a spawner standing in one makes nothing until it is let
 * go (`releaseSpawners`), and, if it says so, the creatures it had are taken
 * away as it is held; let go, it fills again at once. The holds are kept in
 * the store, by whose they are, and so last over a restart.
 *
 * A creature sent somewhere with a shepherd's crook (`herd`) walks there at
 * a herding pace before it does anything else of its own accord (before Age
 * of Shadows, only when not in a fight). A player lingering in the world
 * after leaving the game is prey like any other.
 *
 * A creature whose kind rummages through corpses (`rummages`), nobody's and
 * not summoned, has the corpses system look about it as it thinks
 * (game/combat/corpses.ts). One running from a fight is
 * told so each time it takes to its heels, as the order "fleeing" about
 * whom it runs from (`Creature.order`, the script's onOrder), so that its
 * script may do what it does as it flees: an elite ninja hides.
 *
 * A kind that goes only for the evil, or only for the good (`goesFor`),
 * picks its prey by karma: a player's own, and for a pet or what was
 * summoned its master's. It fights back whoever strikes it, as any does. A
 * creature is heard as it turns on someone (its anger sound), and now and
 * then as it stands (its idle one): its kind's own where it says them
 * (`sounds`), or counted from its first (`sound`).
 *
 * One after somebody, or running from them, goes at a pace of its own
 * (_chase.ts), which is seldom quicker than a player walks. Its steps are timed
 * apart from its thoughts, so it thinks as often whatever that pace is.
 *
 * One whose kind sends back the summoned (`dispels`) does so as a blow lands
 * between it and something summoned, whichever struck, and only while it is
 * nobody's: a dragon tamed does not.
 */

/** A creature further than this from every player is asleep. */
const AWAKE_RANGE = 18 + 6;
/** Every sleeper is looked at again about once in so many seconds, whatever else wakes it. */
const SLEEPERS_ROUND_SECONDS = 30;
const MAX_PATHS_AT_ONCE = 4;
/** How quickly a herded creature walks, while it has somewhere to go. */
const HERDED_STEP_MS = 300;
/** How late a step in a fight may be for the next to be timed from when it was due: two of the server's ticks. */
const JUST_NOW_MS = 100;
/** How long a creature driven off roams where it stopped running before it heads home again. */
const ROAM_AFTER_FLIGHT_SECONDS = 60;

/** What a creature that casts knows one of. */
const SCHOOLS = ['Magery', 'Necromancy', 'Spellweaving', 'Mysticism', 'Chivalry'] as const;

/** A creature's five sounds, in the order they follow one another from its kind's first. */
const VOICES = ['idle', 'anger', 'attack', 'hurt', 'death'] as const;

const rand = (n: number): number => Math.floor(Math.random() * n);
const between = (min: number, max: number): number => min + rand(max - min + 1);

/** Which of the eight directions leads towards somewhere so far east and south: 0 is north, and round by the east. */
/** The step each way takes, by direction: 0 is north, and round by the east to 7. */
const STEP_OFFSETS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

function directionTowards(dx: number, dy: number): number {
  const key = `${Math.sign(dx)},${Math.sign(dy)}`;
  const table: Record<string, number> = {
    '0,-1': 0,
    '1,-1': 1,
    '1,0': 2,
    '1,1': 3,
    '0,1': 4,
    '-1,1': 5,
    '-1,0': 6,
    '-1,-1': 7,
  };
  return table[key] ?? rand(8);
}

interface Combat {
  canFight(attacker: Being, target: Being | undefined): boolean;
}

/** What the pets script offers, as far as a creature's thinking asks it. */
interface Pets {
  /** Thinks for a creature that has a master or was summoned: how many milliseconds until its next thought, or nothing if it is neither. */
  think(self: Creature): number | undefined;
}

interface PetsForCreatures {
  dismiss(summoned: Being): void;
}

export default system(
  'creatures',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    after,
    every,
    on,
    onHurt,
    onPlaced,
    onLogout,
    adjust,
  }) => {
    const now = (): number => Math.round(engine.now() * 1000);
    const mine = settings({
      preAosHitPoints: {
        label: 'Hit points as before Age of Shadows',
        help: 'Before Age of Shadows a creature with fewer than a thousand hit points has five thirds of what its script says (100/60, rounded down); from it on, what its script says. On by default before Age of Shadows, off from it on. Creatures with a thousand or more are always as their script says.',
        type: 'boolean',
        default: true,
        byEra: { aos: false },
      },
    });

    /** A creature's hit points as the setting has them: five thirds, rounded down, below a thousand. */
    const scaled = (hits: number): number =>
      mine.preAosHitPoints && hits < 1000 ? Math.trunc((hits * 100) / 60) : hits;
    const hitRange = (hits: readonly [number, number]): readonly [number, number] => [
      scaled(hits[0]),
      scaled(hits[1]),
    ];

    /**
     * Brings the creatures alive into the range their kind is now made with, once the setting has really changed (from the
     * panel, or by the era moving, which reads the scripts again): as hurt as they were, five thirds up or three fifths
     * down, held to the range. Only those made by the other setting are moved: a creature whose hit points lie within its
     * kind's range as that setting made it, nobody's and nothing more. What was deliberately made otherwise is its own: a
     * paragon's five-fold hit points, a pet's (halved on taming, or trained), an empowered juka lord's, a Despise army's.
     */
    function conformHits(wasPreAos: boolean): void {
      const before = (hits: number): number =>
        wasPreAos && hits < 1000 ? Math.trunc((hits * 100) / 60) : hits;
      for (const who of shard.everyone()) {
        const kind = who.natural?.hits;
        if (!kind || who.isPlayer || who.summoned || who.dead) continue;
        if (who.masterSerial !== undefined || who.data['paragon'] === true) continue;
        // Juka empowerment owns these hit points until its restore hook or timer takes it off.
        if (who.data[JUKA_EMPOWERED] === true) continue;
        const [low, high] = hitRange(kind);
        if (who.hitsMax >= low && who.hitsMax <= high) continue;
        // Made otherwise than the old setting makes its kind: some script's doing, and left be.
        if (who.hitsMax < before(kind[0]) || who.hitsMax > before(kind[1])) continue;
        const moved =
          who.hitsMax < low
            ? Math.trunc((who.hitsMax * 100) / 60)
            : Math.trunc((who.hitsMax * 60) / 100);
        who.setHitsMax(Math.min(high, Math.max(low, moved)));
      }
    }
    /** The setting the creatures alive were made by, kept so that a load (a restart, a reload) moves nobody unless it changed. */
    function settled(): void {
      const was = store.get<boolean>('preAosHitPoints');
      const is = mine.preAosHitPoints === true;
      if (was === is) return;
      store.set('preAosHitPoints', is);
      // Never kept before: what is alive was made by the setting as it is.
      if (was !== undefined) conformHits(was);
    }
    on('scripts.setting', (data) => {
      if (data['script'] === 'system:creatures' && data['setting'] === 'preAosHitPoints') settled();
    });
    settled();

    /** Each creature's next thought: how to call it off. */
    const thinking = new Map<number, () => void>();
    /** Creatures with no player near enough to keep them awake: they have no next thought, and wait to be woken. */
    const asleep = new Map<number, Creature>();
    /** Directions still to walk on a route round an obstacle, and where it was heading. */
    const routes = new Map<number, { path: number[]; goal: { x: number; y: number } }>();
    /** Earliest time another route may be searched for, so a stuck creature does not search every step. */
    const nextPathAt = new Map<number, number>();
    /** When each creature in a fight may next take a step, which is not when it thinks. */
    const nextStepAt = new Map<number, number>();
    /** Each creature's next step in a fight, where it falls between two thoughts: how to call it off. */
    const striding = new Map<number, () => void>();
    /** The spawners: what each makes, when, where, and what keeps it waiting (_spawning.ts). */
    const spawners = spawning({ engine, shard, store, after, every, on, onPlaced, use });
    /** When each ghost may next be offered resurrection, by serial. */
    const offered = new Map<number, number>();
    let pathsAt = -1;
    let pathsNow = 0;

    // ---- thinking -------------------------------------------------------------

    /** Sets a creature's next thought. One at peace `canWait` a moment for it when the server is busy; one in a fight, or doing as it is bid, never does. */
    function thinkAfter(self: Creature, ms: number, canWait = false): void {
      if (asleep.delete(self.serial)) engine.rest(self, false);
      thinking.get(self.serial)?.();
      thinking.set(
        self.serial,
        after(ms / 1000, () => think(self), { canWait }),
      );
    }

    /** A creature has come into the world: it has its first thought a moment later. */
    function wake(self: Creature): void {
      thinkAfter(self, between(200, 1500), true);
    }

    /** A creature is leaving the world: nothing more is thought for it, and its spawner may make another in a while. */
    function forget(self: Creature): void {
      if (asleep.delete(self.serial)) engine.rest(self, false);
      thinking.get(self.serial)?.();
      thinking.delete(self.serial);
      routes.delete(self.serial);
      nextPathAt.delete(self.serial);
      nextStepAt.delete(self.serial);
      stand(self);
      leftSpawner(self);
    }

    /** A creature is no longer its spawner's to count, which may make another in a while: it has died, or been tamed. */
    const leftSpawner = (self: Creature): void => spawners.leftSpawner(self);

    /**
     * A creature has become another (a void creature evolving, game/features/void-plague/index.ts): the new one takes
     * the old one's place among its spawner's, so that the spawner does not make another for it.
     * The new one must have been made for the same spawner.
     */
    const succeed = (old: Creature, made: Creature): void => spawners.succeed(old, made);

    /**
     * Whether a creature runs from its fight. An animal runs whenever it is hurt to its kind's share. One that fights as a
     * fighter does (`fleesByChance`) only now and then, once so hurt: each time it thinks, one time in ten, or more by as many
     * hits as its foe has above its own; and once it runs it keeps running until it has more than half its health again
     * (a caster, mana enough too), casting nothing meanwhile.
     */
    function fleeing(self: Creature, target: Being): boolean {
      const numbers = self.natural;
      // A paragon fights to the death.
      if (numbers?.flees === undefined || self.data['paragon'] === true) return false;
      const hurt = self.hits <= self.hitsMax * numbers.flees;
      if (!numbers.fleesByChance) return hurt;
      if (self.data['running'] === true) {
        const caster = SCHOOLS.some((school) => self.skill(school) > 0);
        const mana = caster ? { now: self.mana, max: self.manaMax } : undefined;
        if (!runsOn(self.hits, self.hitsMax, mana)) delete self.data['running'];
        return self.data['running'] === true;
      }
      if (!hurt || self.summoned || self.masterSerial !== undefined) return false;
      const roll = Math.floor(Math.random() * 100);
      if (!beginsToRun(self.hits, self.hitsMax, numbers.flees, target.hits, roll)) return false;
      self.data['running'] = true;
      return true;
    }

    /**
     * A creature's own sound for the moment: the one its kind says for it (`sounds`; 0 is silence), or else counted from
     * its kind's first (`sound`), which has five in a row: idle, anger, attack, hurt, death.
     */
    function voice(self: Being, which: (typeof VOICES)[number]): void {
      const numbers = self.natural;
      const own = numbers?.sounds?.[which];
      const heard =
        own ?? (numbers?.sound !== undefined ? numbers.sound + VOICES.indexOf(which) : undefined);
      if (heard !== undefined && heard > 0) self.sound(heard);
    }

    /**
     * The karma a creature judges someone by, where its kind goes only for the evil or only for the good: a player's
     * own, and for what serves a player (a pet, something summoned) its master's.
     */
    function karmaOf(who: Being): number {
      if (who.isPlayer) return Number(who.saved['karma'] ?? 0);
      const master = who.masterSerial === undefined ? undefined : shard.being(who.masterSerial);
      return master ? karmaOf(master) : (who.natural?.karma ?? 0);
    }
    /** Whether a creature's kind would go for someone unprovoked: anyone, or only the evil (karma below nothing), or only the good (above it). */
    function preysOn(self: Being, other: Being): boolean {
      const goesFor = self.natural?.goesFor;
      if (goesFor === undefined) return true;
      const karma = karmaOf(other);
      return goesFor === 'evil' ? karma < 0 : karma > 0;
    }

    /** The pace a creature's script has set it for a while (a fire beetle's, quickened by a harmful spell), in milliseconds a step. */
    function paceSet(self: Creature): number | undefined {
      const paced = self.data['stepSeconds'];
      return typeof paced === 'number' ? Math.round(paced * 1000) : undefined;
    }

    /** How long a step takes a wild creature that is after someone, or running from them (_chase.ts). */
    function chasePace(self: Creature): number {
      return (
        paceSet(self) ??
        chaseMs(
          {
            kind: self.kind,
            dex: self.dex,
            hits: self.hits,
            hitsMax: self.hitsMax,
            stam: self.stam,
            stamMax: self.stamMax,
            paragon: self.data['paragon'] === true,
            quicker: self.boost?.speed ?? 1,
            chaseSeconds: self.natural?.chaseSeconds,
          },
          engine.era.atLeast('aos'),
        )
      );
    }

    /** Calls off the step a creature was to take before its next thought. */
    function stand(self: Creature): void {
      striding.get(self.serial)?.();
      striding.delete(self.serial);
    }

    /**
     * Has a creature in a fight go after its foe, or run from them, until it next thinks: a step as each falls due, at
     * its own pace (`chasePace`). One that could not step tries again at its next thought.
     */
    function stride(self: Creature, target: Being, runs: boolean): void {
      stand(self);
      // Much may have happened since it thought: it may be gone, at a spell, or after somebody else.
      if (self.gone || self.casting || !self.fighting?.is(target) || !mayFight(self, target))
        return;
      const at = now();
      const due = nextStepAt.get(self.serial) ?? 0;
      if (at >= due) {
        const pace = chasePace(self);
        const { x, y } = self;
        // One put to flight since it last thought runs at once.
        if (runs || putToFlight(self)) runFrom(self, target, pace < RUNS_BELOW_MS);
        else close(self, target, pace < RUNS_BELOW_MS);
        // A step can be onto something that takes it out of the world.
        if (self.gone || (self.x === x && self.y === y)) return;
        // Timed from when this one was due, if that was only just now: the server's ticks would otherwise slow it.
        nextStepAt.set(self.serial, (at - due <= JUST_NOW_MS ? due : at) + pace);
      }
      const wait = Math.max(1, (nextStepAt.get(self.serial) ?? at) - at);
      striding.set(
        self.serial,
        after(wait / 1000, () => stride(self, target, runs)),
      );
    }

    /**
     * Whether a creature may still fight whom it is after: not once they have hidden or gone, nor dragged too far from
     * home, when it gives up and goes back. One with no home to keep to follows the fight.
     */
    function mayFight(self: Creature, target: Being): boolean {
      if (use<Combat>('combat')?.canFight(self, target) !== true) return false;
      const leash = self.range + 12;
      return (
        self.roams ||
        (Math.abs(self.x - self.home.x) <= leash && Math.abs(self.y - self.home.y) <= leash)
      );
    }

    /** Whether a creature is put to flight for a while, whatever its health. */
    const putToFlight = (self: Creature): boolean =>
      typeof self.data['fleeUntil'] === 'number' && self.data['fleeUntil'] > engine.now();

    /** A step away from someone, or to either side of straight away. */
    function runFrom(self: Creature, target: Being, running: boolean): void {
      const away = directionTowards(self.x - target.x, self.y - target.y);
      for (const facing of [away, (away + 1) & 7, (away + 7) & 7])
        if (self.step(facing, running)) return;
    }

    /** A step nearer someone, but for one near enough to fight them, which turns to face them. */
    function close(self: Creature, target: Being, running: boolean): void {
      // One that fights from a distance closes only until it has a clear shot.
      const reach = self.weapon.ranged?.range;
      if (reach !== undefined && self.distanceTo(target) <= reach && self.lineTo(target)) {
        const towards = directionTowards(target.x - self.x, target.y - self.y);
        if (self.facing !== towards) self.face(towards);
        return;
      }
      approach(self, target, running);
    }

    /** One decision for one creature: stand, turn, or take a step, staying near home. */
    function think(self: Creature): void {
      thinking.delete(self.serial);
      stand(self);
      const numbers = self.natural;
      if (self.gone || !numbers) return;
      const stepMs = paceSet(self) ?? Math.round(numbers.stepSeconds * 1000);

      // A player keeps what is near awake, whether or not they are being played: one lingering after leaving is still there to be found.
      // With none near it sleeps: it has no next thought until a player comes (see `onPlaced` below).
      if (!engine.playerNear(self, AWAKE_RANGE)) {
        asleep.set(self.serial, self);
        return engine.rest(self, true);
      }

      // What its kind does of its own accord. That may be the end of it: a script can take a creature out of the world.
      engine.creatureThinks(self);
      if (self.gone) return;
      // Now and then it rummages through the corpses about it.
      if (numbers.rummages && !self.summoned && self.masterSerial === undefined && !self.dead)
        use<{ rummage(self: Being): void }>('corpses')?.rummage(self);
      // In the middle of a spell it stands where it is, as anyone must.
      if (self.casting) return thinkAfter(self, 250);
      // One that cannot walk (a prisoner in chains) stays where it is, whatever it would do.
      if (self.data['cantWalk'] === true) return thinkAfter(self, 1000);
      // Now and then it makes the sound of its kind.
      if (Math.random() < 0.03) voice(self, 'idle');
      // One another system steers (a creature bound to a Despise wisp orb, game/features/despise/index.ts) does as that system bids: `steer` says when it thinks next.
      const steeredBy = self.data['steeredBy'];
      if (typeof steeredBy === 'string') {
        const steered = use<{ steer(self: Creature): number | undefined }>(steeredBy)?.steer(self);
        if (steered !== undefined) return self.gone ? undefined : thinkAfter(self, steered);
      }
      // One that has a master, or was summoned, does as it is bid and not as its kind would.
      const bidden = use<Pets>('pets')?.think(self);
      if (bidden !== undefined) return self.gone ? undefined : thinkAfter(self, bidden);
      // Herded with a shepherd's crook, it walks where it was sent: from Age of Shadows on even in a fight, before it only when not in one.
      if (engine.era.atLeast('aos') && herded(self)) return thinkAfter(self, HERDED_STEP_MS);
      // In a fight it thinks as often as its kind does, however fast it goes: how often it uses what it can do is not its pace's to say.
      if (fight(self, numbers.aggroRange))
        return self.gone ? undefined : thinkAfter(self, Math.round(numbers.stepSeconds * 600));
      if (herded(self)) return thinkAfter(self, HERDED_STEP_MS);

      // Mostly keep still, like an animal grazing; move in short bursts.
      if (Math.random() < 0.35) return thinkAfter(self, between(1500, 5000), true);

      const dx = self.home.x - self.x;
      const dy = self.home.y - self.y;
      const roamUntil = self.data['roamUntil'];
      const roaming = typeof roamUntil === 'number' && roamUntil > engine.now();
      if (!roaming && roamUntil !== undefined) delete self.data['roamUntil'];
      // Just run from a fight, it does not yet head home: it roams where it is. One staff placed by hand has no home
      // to keep to, and always wanders where it will (as one added in the game does).
      const free = roaming || self.roams;
      const strayed = !free && (Math.abs(dx) > self.range || Math.abs(dy) > self.range);
      // A home range of nought keeps it on its spot: it turns about there, and walks back to it when moved off it (the
      // game's spawners: a creature with a home and no range to wander goes only home).
      if (self.range === 0 && !strayed && !free) {
        if (Math.random() < 0.4) self.face(rand(8));
        return thinkAfter(self, between(1500, 5000), true);
      }
      let facing = self.facing;
      if (strayed) facing = directionTowards(dx, dy);
      else if (Math.random() < 0.4) facing = rand(8);
      // Within its range, it does not step out of it: it turns back about (towards home) instead.
      if (!strayed && !free) {
        const [ox, oy] = STEP_OFFSETS[facing & 7]!;
        if (Math.abs(dx - ox) > self.range || Math.abs(dy - oy) > self.range) {
          self.face(directionTowards(dx, dy));
          return thinkAfter(self, between(1500, 5000), true);
        }
      }

      if (!self.step(facing)) {
        // Blocked straight ahead: face that way if it was not already, and somewhere else next time if it was.
        self.face(self.facing !== facing ? facing : rand(8));
      }
      thinkAfter(self, stepMs + rand(200), true);
    }

    /**
     * The fighting half of a creature's thinking: pick a fight if it is hostile
     * and a player has come close, and close in on whoever it is fighting.
     * Returns true if the creature is in a fight. Swinging itself is the fight's
     * own business (game/combat/combat.ts); this only moves the creature.
     */
    function fight(self: Creature, aggroRange: number): boolean {
      if (!use<Combat>('combat')) return false;

      if (!self.fighting && aggroRange > 0) {
        const far = (other: Being): number =>
          Math.abs(other.x - self.x) + Math.abs(other.y - self.y);
        // Staff are left alone, so they can watch without being chased. What it cannot see, hidden or behind a wall, it does not go for.
        // It goes for people, and for what serves them: a pet, or something summoned.
        const [prey] = engine
          .peopleNear(self, aggroRange)
          // Nor whom a rule says it may not harm: a savage leaves those in its tribe's paint alone (tribes.ts).
          .filter(
            (other) =>
              (other.isPlayer
                ? other.staffRank === 0
                : other.masterSerial !== undefined || other.summoned) &&
              !other.dead &&
              !other.hidden &&
              !other.is(self) &&
              // One that goes only for the evil, or only for the good, lets the rest pass; it still fights back whoever strikes it.
              preysOn(self, other) &&
              self.lineTo(other) &&
              engine.forbidden('harm', self, other) === undefined,
          )
          .sort((a, b) => far(a) - far(b));
        if (prey) {
          self.attack(prey);
          // It is heard as it turns on someone.
          voice(self, 'anger');
        }
      }

      const target = self.fighting;
      if (!target) return false;
      if (!mayFight(self, target)) {
        self.stopFighting();
        return false;
      }

      // Badly hurt, an animal runs: away from whoever it was fighting, and out of the fight.
      // (Or put to flight for a while, as Dispel Evil puts the evil.)
      if (fleeing(self, target) || putToFlight(self)) {
        stride(self, target, true);
        if (self.gone) return true;
        // Its script hears that it runs.
        self.order('fleeing', target);
        if (self.gone) return true;
        if (self.distanceTo(target) > 10) {
          // Driven off: it keeps its home, but roams where it stopped running for a while before it heads back, or it
          // would walk straight back to what it ran from.
          self.stopFighting();
          self.data['roamUntil'] = engine.now() + ROAM_AFTER_FLIGHT_SECONDS;
        }
        return true;
      }
      // Near enough already it only turns to face them, whether or not a step is due.
      const reach = Math.max(1, self.weapon.ranged?.range ?? 1);
      const near = self.distanceTo(target) <= 1;
      if (near || (self.distanceTo(target) <= reach && self.lineTo(target)))
        close(self, target, false);
      else stride(self, target, false);
      return true;
    }

    /**
     * Takes a creature one step nearer someone, round what stands in the way if
     * need be. True if it is beside them already, in which case it turns to
     * face them. It runs, unless told to walk.
     */
    function approach(self: Creature, target: Being, running = true): boolean {
      const dx = target.x - self.x;
      const dy = target.y - self.y;
      const towards = directionTowards(dx, dy);
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1) {
        if (self.facing !== towards) self.face(towards);
        return true;
      }
      // On a route round an obstacle: keep to it while it still leads to where the target is.
      const route = routes.get(self.serial);
      if (
        route &&
        route.path.length > 0 &&
        Math.abs(route.goal.x - target.x) <= 2 &&
        Math.abs(route.goal.y - target.y) <= 2
      ) {
        if (self.step(route.path[0] ?? 0, running)) {
          route.path.shift();
          return false;
        }
      }
      routes.delete(self.serial);

      // Otherwise head straight for the target, trying the directions either side.
      for (const facing of [towards, (towards + 1) & 7, (towards + 7) & 7])
        if (self.step(facing, running)) return false;

      // Blocked: look for a way round, but not more than once a second.
      const at = now();
      if (at >= (nextPathAt.get(self.serial) ?? 0) && mayFindPath()) {
        nextPathAt.set(self.serial, at + 1000);
        const path = self.pathTo(target);
        if (path) routes.set(self.serial, { path, goal: { x: target.x, y: target.y } });
      }
      return false;
    }

    /**
     * A path search usually takes well under a millisecond but can take several
     * (measured on the real map: 0.06 ms typical, 9 ms worst). Capping how many
     * run at one moment keeps a crowd of blocked creatures from stretching it;
     * the ones that miss out try again on their next think.
     */
    function mayFindPath(): boolean {
      const at = now();
      if (pathsAt !== at) {
        pathsAt = at;
        pathsNow = 0;
      }
      return pathsNow++ < MAX_PATHS_AT_ONCE;
    }

    // ---- herding --------------------------------------------------------------

    /**
     * Sends a creature walking somewhere, as a shepherd's crook does: to a spot, or after someone
     * (the shepherd, who clicked themselves) for as long as they are near.
     */
    function herd(self: Being, to: Spot | Being): void {
      self.data['herd'] = 'serial' in to ? { follow: to.serial } : { x: to.x, y: to.y };
    }

    /**
     * A step for a creature being herded, if it is: towards where it was sent,
     * trying either side of the straight way if that is blocked. It stops once
     * there, or once that is more than fifteen tiles off (as the crow flies).
     * True if it was being herded and so has had its turn.
     */
    function herded(self: Creature): boolean {
      const goal = self.data['herd'] as { x: number; y: number } | { follow: number } | undefined;
      if (!goal) return false;
      const leader = 'follow' in goal ? shard.being(goal.follow) : undefined;
      const to =
        'follow' in goal
          ? leader && leader.map === self.map
            ? { x: leader.x, y: leader.y }
            : undefined
          : goal;
      const distance = to ? Math.hypot(to.x - self.x, to.y - self.y) : Infinity;
      if (!to || distance < 1 || distance > 15) {
        delete self.data['herd'];
        return false;
      }
      const towards = directionTowards(to.x - self.x, to.y - self.y);
      for (const facing of [towards, (towards + 1) & 7, (towards + 7) & 7])
        if (self.step(facing)) return true;
      self.face(towards);
      return true;
    }

    // ---- healers --------------------------------------------------------------

    /**
     * A healer offers to restore any dead player who comes within a few tiles.
     * Called by the healer's script each time it thinks. Whom it will raise is
     * its own to say (`judge`: words to refuse with, or to say and raise them
     * anyway); a town's healer serves the virtuous.
     */
    function offerLife(
      healer: Being,
      judge?: (ghost: Being) => { refuse?: string; say?: string } | undefined,
    ): void {
      for (const ghost of engine.beingsNear(healer, 4)) {
        // One it can see: not a ghost on the other side of a wall.
        if (!ghost.connected || !ghost.dead || !ghost.isPlayer || !healer.lineTo(ghost)) continue;
        // Ask once, not on every thought while they stand there.
        const at = now();
        if ((offered.get(ghost.serial) ?? 0) > at) continue;
        offered.set(ghost.serial, at + 15_000);
        // A healer serves the virtuous.
        const verdict = judge
          ? judge(ghost)
          : ghost.criminal
            ? { refuse: '#501222' } // Thou art a criminal.  I shall not resurrect thee.
            : ghost.murderer
              ? { refuse: '#501223' } // Thou'rt not a decent and good person. I shall not resurrect thee.
              : Number(ghost.saved['karma'] ?? 0) < 0
                ? { say: '#501224' } // Thou hast strayed from the path of virtue, but thou still deservest a second chance.
                : undefined;
        if (verdict?.refuse) {
          healer.say(verdict.refuse);
          continue;
        }
        if (verdict?.say) healer.say(verdict.say);
        engine.offerResurrection(healer, ghost, () => {
          const near = Math.abs(ghost.x - healer.x) <= 6 && Math.abs(ghost.y - healer.y) <= 6;
          if (near && !healer.gone && engine.resurrect(ghost))
            healer.say(`Rise, ${ghost.name}. Thou art whole again.`);
        });
      }
    }

    /**
     * Some creatures send back what was summoned against them (`dispels`): as a blow lands between the two, whichever
     * struck it, and only while the creature is nobody's (a dragon tamed does not). Always before Samurai Empire; from it
     * one blow in ten, but for Barracoon, who always does. The raised dead are not sent back.
     */
    function sendsBack(self: Being, summoned: Being): void {
      if (!self.natural?.dispels || self.isPlayer || self.dead) return;
      if (self.masterSerial !== undefined || self.summoned) return;
      if (!summoned.summoned || summoned.data['animated'] || summoned.is(self)) return;
      if (engine.era.atLeast('se') && self.kind !== 'barracoon' && Math.random() >= 0.1) return;
      // Once the blow is dealt with: what is struck is not taken out of the world under the fight's feet.
      engine.later(0, () => {
        if (summoned.gone || self.gone) return;
        summoned.sound(0x201);
        use<PetsForCreatures>('pets')?.dismiss(summoned);
      });
    }
    adjust('damage', (attacker, target) => {
      sendsBack(target, attacker);
      sendsBack(attacker, target);
    });

    // A pack fights as one: when one of it is hurt, those of the same pack near it turn on whoever did it.
    onHurt((who, by) => {
      const numbers = who.natural;
      if (!numbers || !by || by.dead) return;
      if (numbers.pack === undefined || who.masterSerial !== undefined) return;
      for (const other of engine.beingsNear(who, 8)) {
        if (
          other.is(who) ||
          other.is(by) ||
          other.dead ||
          other.fighting ||
          other.masterSerial !== undefined ||
          other.natural?.pack !== numbers.pack
        )
          continue;
        (other as Creature).attack(by);
      }
    });

    // What is kept of a player goes as they leave.
    onLogout(({ serial }) => void offered.delete(serial));

    // A player has come to be somewhere, by a step or any other way: whatever sleeps near enough to be kept awake by them
    // has its next thought on the next tick.
    onPlaced((player) => {
      if (asleep.size === 0) return;
      for (const other of engine.restingNear(player, AWAKE_RANGE)) {
        const sleeper = asleep.get(other.serial);
        if (sleeper) thinkAfter(sleeper, 0, true);
      }
    });
    // And a net under that: each sleeper is looked at again about twice a minute, in case something other than a player's
    // coming has brought the two together (a creature carried to where a player stands).
    let round = asleep.values();
    every(1, () => {
      for (let left = Math.ceil(asleep.size / SLEEPERS_ROUND_SECONDS); left > 0; left--) {
        let next = round.next();
        if (next.done) {
          round = asleep.values();
          next = round.next();
          if (next.done) return;
        }
        const sleeper = next.value;
        if (sleeper.gone) asleep.delete(sleeper.serial);
        else if (engine.playerNear(sleeper, AWAKE_RANGE)) thinkAfter(sleeper, 0, true);
      }
    });

    // Whatever was alive when the scripts were last read, or was put back from the save, is picked up here.
    for (const creature of engine.creatures()) {
      spawners.adopt(creature);
      engine.rest(creature, false);
      wake(creature);
    }

    provide('creatures', {
      hitRange,
      wake,
      forget,
      leftSpawner,
      succeed,
      clearSpawner: spawners.clearSpawner,
      holdSpawners: spawners.holdSpawners,
      releaseSpawners: spawners.releaseSpawners,
      isHeld: spawners.isHeld,
      /** What a spawner is doing now: its state, what it has out, its kills and stage, and how long it waits. */
      spawnerStatus: spawners.status,
      /** Empties a spawner and fills it again at once, begun afresh. */
      respawn: spawners.respawn,
      /** What a spawner has out, by serial. */
      spawned: spawners.outOfSpawner,
      offerLife,
      approach,
      herd,
    });
  },
  'How creatures think (wandering, picking fights, giving chase), how spawners are kept full, and healers offering life to ghosts.',
);
