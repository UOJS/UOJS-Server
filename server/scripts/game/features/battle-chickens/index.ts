import { system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import {
  confirmDialog,
  pickFromSheet,
  pickFromThen,
  previews,
  windowKind,
  type PickFromOptions,
} from '../../_ui/index.ts';
import type { Beverages } from '../../items/beverages.ts';
import type { Houses } from '../../housing/houses.ts';
import type { Pets } from '../../creatures/pets.ts';

/**
 * Battle chicken breeding, from Stygian Abyss on (its things are
 * game/features/battle-chickens/items.ts).
 *
 * - Eggs. A bonded chicken lizard or battle chicken lizard fed by its master
 *   may lay an egg in their pack: from the day after it bonded, one feeding a
 *   day counts, each an even chance, and no more than two eggs in a week. A
 *   wild chicken lizard has an egg on it one time in twenty, found on its
 *   body.
 * - The incubator. Locked down or secured in a house, it holds six eggs and
 *   only eggs, and they grow while they are in it (an egg taken out keeps
 *   its days and goes on when it is put back). Three days make it mature. It
 *   wants water once a day, poured from a pitcher of water (it cannot be
 *   given more than the days it has begun): at the end of each day a watering
 *   missed burns it one time in twenty, two missed one time in two, three
 *   missed for certain. A mature egg left in the incubator a further day
 *   burns too. As it ripens it darkens; mature, it takes its colour, and is a
 *   battle chicken's one time in ten if it was never short of water, one in
 *   twenty if it missed one watering, one in a hundred if it missed two.
 * - From Time of Legends, the Dragon Turtle's egg (the Dragon Turtle
 *   champion's artifact, features/valley-of-eodon/items.ts) is grown and watered as a chicken
 *   lizard egg is, and is never a battle chicken's: mature and hatched, it
 *   frees an untamed dragon turtle hatchling (1156239).
 * - Hatching. Double-clicked in the pack, and the breaking of its shell
 *   agreed to, a mature egg frees an untamed chicken lizard or battle chicken
 *   lizard at its finder's feet (1112477, 1112478); any other egg crumbles
 *   (1112447). A battle chicken lizard newly hatched runs from anyone near
 *   until someone tames it.
 * - The scale collar, thrown at an untamed battle chicken lizard: half the
 *   time beside it, a quarter at two paces, and so on less the further off,
 *   it holds it fast for thirty seconds (1112484), or until it is tamed;
 *   otherwise it falls to the ground (1112483), and it may be thrown again.
 *   While one it threw holds, it cannot be thrown again (501789).
 * - The chicken coop. Locked down or secured in a house, it keeps three
 *   chickens, chicken lizards or battle chicken lizards in all, out of the
 *   world and apart from their masters' stalls and hands: Stable from its
 *   menu, or "stable" said by it, and the chicken to be kept (1112559);
 *   Claim All, or "claim" (every one of the speaker's, as far as their hands
 *   allow; any other words with it a list to choose from). Only those with
 *   access to it at its level (co-owners, if it is only locked down) may use
 *   it, and a chicken is claimed only from the coop it was put in. Moved, a
 *   coop keeps its chickens; destroyed, they are gone with it.
 *
 * Offered as "battle-chickens".
 */

export interface BattleChickens {
  useEgg(egg: Thing, by: Being): void;
  useCollar(collar: Thing, by: Being): void;
  /** Lays an egg for a pet in its master's pack: what a feeding that lays one does. */
  layEgg(master: Being): Thing | undefined;
  /** Brings every egg's growth up to now (done every minute). */
  tend(): void;
  /** Breaks an egg's shell: the creature hatched, or nothing if it crumbled. */
  hatch(egg: Thing, by: Being): Creature | undefined;
  /** What a coop keeps: each chicken's number, its master and name. */
  cooped(coop: Thing): readonly Cooped[];
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  /** Every coop placed and what it keeps, and how many eggs are growing: for the panel. */
  status(): {
    coops: { serial: number; map: number; x: number; y: number; chickens: Cooped[] }[];
    eggsGrowing: number;
  };
}

interface Cooped {
  id: number;
  owner: number;
  name: string;
}

const HATCH_WINDOW = windowKind(0x7f88, import.meta.url, 'an egg hatched');
const CLAIM_WINDOW = windowKind(0x7f89, import.meta.url, "a chicken coop's claim list");

/** Whether to break an egg's shell: ready to hatch, or not (and it will crumble). */
const hatchSheet = (ripe: boolean) =>
  confirmDialog({
    title: 'Hatch the egg',
    text: ripe
      ? 'This egg is ready to hatch. Do you wish to break its shell?'
      : 'This egg is not ready to hatch, and will crumble if you break its shell. Do you wish to break it all the same?',
    yes: 'Break the shell',
    kind: HATCH_WINDOW,
  });

/** The chickens someone has in a coop, to pick the one to take out. */
const claimOptions = (mine: readonly Cooped[]): PickFromOptions<Cooped> => ({
  title: 'Your chickens',
  intro: 'Select a pet to retrieve from the stables:',
  items: mine,
  label: (one) => one.name,
  height: 220,
  kind: CLAIM_WINDOW,
});

previews(
  'egg hatched',
  { ready: () => hatchSheet(true), 'not ready': () => hatchSheet(false) },
  {
    description: 'A chicken lizard egg double-clicked in the pack: whether to break its shell.',
    file: import.meta.url,
  },
);
previews(
  'chicken coop claim',
  {
    'three chickens': () =>
      pickFromSheet(
        claimOptions([
          { id: 1, owner: 1, name: 'a battle chicken lizard' },
          { id: 2, owner: 1, name: 'Clucky' },
          { id: 3, owner: 1, name: 'Henrietta Plume' },
        ]),
        0,
      ),
    'one chicken': () => pickFromSheet(claimOptions([{ id: 1, owner: 1, name: 'Clucky' }]), 0),
  },
  {
    description:
      "Claim said by a chicken coop with other words: the speaker's chickens kept in it, one to take out.",
    file: import.meta.url,
  },
);

const DAY = 24 * 60 * 60 * 1000;
const EGG = 'chicken lizard egg';
/** Time of Legends' Dragon Turtle egg (features/valley-of-eodon/items.ts), grown and hatched as a chicken lizard's, but never a battle chicken's. */
const TURTLE_EGG = 'dragon turtle egg';
const isEgg = (thing: Thing): boolean => thing.kind === EGG || thing.kind === TURTLE_EGG;
const INCUBATOR = 'incubator';
const COOP = 'chicken coop';
const MOST_EGGS = 6;
const MOST_COOPED = 3;
/** What a coop keeps. */
const CHICKENS = new Set(['chicken', 'chickenlizard', 'battlechickenlizard']);
/** What lays eggs. */
const LAYERS = new Set(['chickenlizard', 'battlechickenlizard']);
/** How an egg looks as it grows: new (its kind's own look), a day on, then two. */
const [GROWING_EGG, RIPE_EGG] = [0x41be, 0x41bf];
const MATURE_HUE = 651;
const BURNT_HUE = 1109;
/** The colours a battle chicken's egg may take, which the bird hatched from it keeps. */
const BATTLE_HUES = [1173, 1160, 675, 72, 2213, 1463, 2425, 26, 1151, 1152, 101, 1159];
const STAGES = { burnt: -1, mature: 3 } as const;
const COLLAR_SECONDS = 30;
const HEARS = 12;
const STABLE = 3006126; // Stable
const CLAIM_ALL = 3006127; // Claim All

export default system(
  'battle-chickens',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    on,
    every,
    after,
    onDeath,
    onSpeech,
    onHandle,
    forbid,
  }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const houses = (): Houses | undefined => use<Houses>('houses');
    const random = (n: number): number => Math.floor(Math.random() * n);

    // ---- where a thing is placed ------------------------------------------------------

    /** Locked down or secured on a floor. */
    const placed = (thing: Thing): boolean =>
      thing.spot !== undefined &&
      thing.container === undefined &&
      (thing.data['lockedDown'] !== undefined || thing.data['secure'] !== undefined);
    /** Secured, as a container is: what an incubator must be for its eggs to grow. */
    const secured = (thing: Thing): boolean =>
      thing.spot !== undefined &&
      thing.container === undefined &&
      thing.data['secure'] !== undefined;
    const houseOf = (thing: Thing): number | undefined =>
      thing.spot && thing.map !== undefined
        ? engine.houseAt({ map: thing.map, ...thing.spot })?.serial
        : undefined;
    /** Whether someone may use a placed coop or incubator: by its secure level, co-owners if it is only locked down. */
    function mayUse(by: Being, thing: Thing): boolean {
      if (by.isStaff) return true;
      if (!placed(thing)) return false;
      const house = houseOf(thing);
      const secure = thing.data['secure'];
      if (house === undefined || !houses()) return thing.data['lockedDown'] === by.serial;
      const level =
        secure === 'owner' ||
        secure === 'co-owner' ||
        secure === 'friend' ||
        secure === 'guild' ||
        secure === 'anyone'
          ? secure
          : 'co-owner';
      return houses()!.secureAccess(by, house, level);
    }

    // ---- eggs ---------------------------------------------------------------------------

    const eggs = (): number[] => store.get<number[]>('eggs') ?? [];
    const remember = (egg: Thing): void => {
      if (!eggs().includes(egg.serial)) store.set('eggs', [...eggs(), egg.serial]);
    };
    const stageOf = (egg: Thing): number => Number(egg.data['stage'] ?? 0);
    const watered = (egg: Thing): number => Number(egg.data['water'] ?? 0);
    const incubated = (egg: Thing): number => Number(egg.data['incubated'] ?? 0);
    /** The days of growing it has begun: the waterings it may have had. */
    const daysBegun = (egg: Thing): number => Math.min(3, Math.floor(incubated(egg) / DAY) + 1);
    /** How many of its past days' waterings it went without. */
    const missed = (egg: Thing): number => Math.max(0, stageOf(egg) - watered(egg));
    const growing = (egg: Thing): boolean => {
      const holder = egg.container;
      return holder?.kind === INCUBATOR && secured(holder);
    };

    /** What it is called, by how it is: moist to dehydrated as it is short of water, burnt, or mature. */
    function label(egg: Thing): void {
      const stage = stageOf(egg);
      const cliloc =
        stage === STAGES.burnt
          ? 1112466 // a burnt chicken lizard egg
          : stage === STAGES.mature
            ? egg.data['battle'] === true
              ? 1112468
              : 1112467
            : [1112462, 1112463, 1112464, 1112465][Math.min(3, missed(egg))]!;
      egg.set('cliloc', cliloc);
    }

    function burn(egg: Thing): void {
      egg.set('stage', STAGES.burnt);
      engine.setGraphic(egg, RIPE_EGG);
      egg.setHue(BURNT_HUE);
      label(egg);
    }

    /** The end of one of its three days: a watering missed may burn it; the third ripens it. */
    function endOfDay(egg: Thing, day: number): void {
      const short = Math.max(0, day - watered(egg));
      const burns = short >= 3 ? 1 : short === 2 ? 0.5 : short === 1 ? 0.05 : 0;
      if (burns > 0 && Math.random() < burns) return burn(egg);
      egg.set('stage', day);
      if (day < STAGES.mature) engine.setGraphic(egg, day === 1 ? GROWING_EGG : RIPE_EGG);
      else {
        engine.setGraphic(egg, RIPE_EGG);
        const battle = egg.kind === TURTLE_EGG ? 0 : ([0.1, 0.05, 0.01][short] ?? 0);
        if (battle > 0 && Math.random() < battle) {
          egg.set('battle', true);
          egg.setHue(BATTLE_HUES[random(BATTLE_HUES.length)]!);
        } else egg.setHue(MATURE_HUE);
      }
      label(egg);
    }

    /**
     * Counts the time an egg has spent in a working incubator up to now (while
     * it is still there, or as it is lifted out), and grows it by that. One
     * found out of its incubator otherwise counts nothing more.
     */
    function settle(egg: Thing, still: boolean, leaving = false): void {
      const since = egg.data['since'];
      const now = Date.now();
      if ((still || leaving) && typeof since === 'number' && now > since)
        egg.set('incubated', incubated(egg) + now - since);
      egg.set('since', still ? now : undefined);
      for (;;) {
        const stage = stageOf(egg);
        if (stage === STAGES.burnt) break;
        if (stage === STAGES.mature) {
          // Left in the incubator a day past its ripening, it burns.
          if (still && incubated(egg) >= (STAGES.mature + 1) * DAY) burn(egg);
          break;
        }
        if (incubated(egg) < (stage + 1) * DAY) break;
        endOfDay(egg, stage + 1);
      }
    }

    function tend(): void {
      const kept: number[] = [];
      for (const serial of eggs()) {
        const egg = shard.thing(serial);
        if (!egg?.exists || !isEgg(egg)) continue;
        kept.push(serial);
        settle(egg, growing(egg));
      }
      store.set('eggs', kept);
    }
    every(60, tend);
    // An egg lifted out of its incubator is counted up to the moment it left.
    onHandle((by, thing, how, from) => {
      if (how !== 'lift' || !isEgg(thing) || from?.kind !== INCUBATOR) return;
      settle(thing, false, true);
    });

    // What an incubator takes: chicken lizard eggs, six at most, and only while it is placed.
    forbid('put', (by, { thing, into }) => {
      if (!('kind' in into) || (into as Thing).kind !== INCUBATOR) return undefined;
      const incubator = into as Thing;
      if (!secured(incubator)) {
        by.tellCliloc(1113711); // The incubator must be secured for the egg to grow, not locked down.
        return true;
      }
      if (!isEgg(thing)) return 'This will only accept chicken eggs.';
      if (incubator.contents().length >= MOST_EGGS)
        return `You can only put ${MOST_EGGS} chicken eggs in the incubator at a time.`;
      remember(thing);
      if (stageOf(thing) !== STAGES.burnt) thing.set('since', Date.now());
      return undefined;
    });

    /** A pitcher of water poured on an egg: once for each day it has begun, and not on a burnt one. */
    function water(by: Being, egg: Thing, vessel: Thing): void {
      const beverages = use<Beverages>('beverages');
      const state = beverages?.stateOf(vessel);
      if (!beverages || !state || state.drink !== 'water' || state.quantity <= 0) return;
      settle(egg, growing(egg));
      if (stageOf(egg) === STAGES.burnt) return by.tell('You decide not to water the burnt egg.');
      if (stageOf(egg) === STAGES.mature || watered(egg) >= daysBegun(egg))
        return by.tell("You decide not to water the egg since it doesn't need it.");
      egg.set('water', watered(egg) + 1);
      beverages.fill(vessel, 'water', state.quantity - 1);
      by.sound(0x4e);
      remember(egg);
      label(egg);
    }
    let hooked = false;
    const hookPour = (): void => {
      const beverages = use<Beverages>('beverages');
      if (hooked || !beverages) return;
      hooked = true;
      beverages.onPour((by, vessel, into) => {
        if (!isEgg(into)) return false;
        water(by, into, vessel);
        return true;
      });
    };
    after(0, hookPour);

    function useEgg(egg: Thing, by: Being): void {
      if (!by.pack || !egg.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      settle(egg, false);
      const ripe = stageOf(egg) === STAGES.mature;
      hatchSheet(ripe).showThen(by, (answer) => {
        if (answer?.pressed === true && egg.exists && by.pack && egg.isWithin(by.pack))
          hatch(egg, by);
      });
    }

    /**
     * Hatched battle chickens not yet tamed, which run from those near: marked so (`data.hatchedWild`),
     * to be found again as the server starts, as they are saved.
     */
    const wild = new Set<number>();
    for (const bird of engine.creaturesOfKind((kind) => kind === 'battlechickenlizard'))
      if (bird.data['hatchedWild'] === true && !bird.dead && bird.masterSerial === undefined)
        wild.add(bird.serial);

    function hatch(egg: Thing, by: Being): Creature | undefined {
      if (stageOf(egg) !== STAGES.mature) {
        by.tellCliloc(1112447); // You hatch the egg but it crumbles in your hands!
        egg.remove();
        return undefined;
      }
      // A Dragon Turtle egg hatches its hatchling, untamed (Time of Legends).
      if (egg.kind === TURTLE_EGG) {
        const hatchling = besideThem(by, 'dragonturtlehatchling');
        if (!hatchling) return void by.tellCliloc(500025); // There is no room here.
        by.tellCliloc(1156239); // You hatch a dragon turtle!
        engine.announce('battle-chickens.hatched', { ...engine.describe(by), dragonTurtle: true });
        egg.remove();
        return hatchling;
      }
      const battle = egg.data['battle'] === true;
      const born = besideThem(by, battle ? 'battlechickenlizard' : 'chickenlizard');
      // Nowhere for it (the incubator on their own tile, walls all round): the egg is kept for another try.
      if (!born) return void by.tellCliloc(500025); // There is no room here.
      by.tellCliloc(battle ? 1112478 : 1112477); // You hatch a battle chicken lizard!! / You hatch a chicken lizard.
      if (born && battle) {
        born.setHue(egg.hue);
        born.data['hatchedWild'] = true;
        wild.add(born.serial);
      }
      engine.announce('battle-chickens.hatched', {
        ...engine.describe(by),
        battle,
      });
      egg.remove();
      return born;
    }

    /** Makes a hatchling where the one hatching it stands, or on a tile beside them where that is taken (their own incubator there). */
    function besideThem(by: Being, kind: string): Creature | undefined {
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ] as const) {
        const made = shard.spawn(kind, { map: by.map, x: by.x + dx, y: by.y + dy, z: by.z });
        if (made) return made;
      }
      return undefined;
    }

    /** Lays an egg in a master's pack, or at their feet when they have none. */
    function layEgg(master: Being): Thing | undefined {
      const laid = master.give(EGG, 1) ?? master.drop(EGG, 1);
      if (laid) remember(laid);
      return laid;
    }

    // A bonded layer fed by its master: from the day after it bonded, once a day, an even chance, two in a week at most.
    let fedHooked = false;
    const hookFed = (): void => {
      const keeper = pets();
      if (fedHooked || !keeper) return;
      fedHooked = true;
      keeper.onFed((pet, master, bondedNow) => {
        if (!sa() || !LAYERS.has(pet.kind) || !keeper.isBonded(pet)) return;
        const id = keeper.idOf(pet);
        if (id === undefined) return;
        const key = `layer:${id}`;
        const now = Date.now();
        const record = store.get<{ next: number; laid: number[] }>(key) ?? {
          next: bondedNow ? now + DAY : now,
          laid: [],
        };
        const laid = record.laid.filter((at) => at > now - 7 * DAY);
        if (now >= record.next) {
          record.next = now + DAY;
          if (laid.length < 2 && Math.random() < 0.5 && layEgg(master)) laid.push(now);
        }
        store.set(key, { next: record.next, laid });
      });
    };
    after(0, hookFed);

    // A wild chicken lizard carries an egg one time in twenty.
    onDeath((victim) => {
      if (!sa() || victim.kind !== 'chickenlizard' || victim.masterSerial !== undefined) return;
      if (victim.summoned || Math.random() >= 0.05) return;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      const laid = body?.add(EGG, 1);
      if (laid) remember(laid);
    });

    // ---- the scale collar and the hatched battle chicken ---------------------------------

    /**
     * Battle chickens held by a collar, and until when (the game's clock); and the collars throwing
     * now. Only for the moment: being held is not saved, so a bird held as the server stops is free
     * again after it.
     */
    const held = new Map<number, { until: number; collar: number; by: number }>();

    function useCollar(collar: Thing, by: Being): void {
      if (!by.pack || !collar.isWithin(by.pack)) return by.tellCliloc(1042004); // That must be in your pack for you to use it.
      if ([...held.values()].some((one) => one.collar === collar.serial))
        return by.tellCliloc(501789); // You must wait before trying again.
      by.tellCliloc(1112481); // Which battle chicken do you wish to ensnare?
      by.pickThen((picked) => {
        const bird = picked?.being;
        if (!bird || bird.kind !== 'battlechickenlizard' || bird.masterSerial !== undefined) return;
        if (!collar.exists || !by.pack || !collar.isWithin(by.pack)) return;
        const chance = 50 / Math.max(1, Math.floor(by.distanceTo(bird)));
        if (chance <= random(100)) return by.tellCliloc(1112483); // The collar falls to the ground as the chicken deftly avoids it.
        bird.setFrozen(true);
        bird.effect(0x376a, { speed: 1, duration: 32 });
        held.set(bird.serial, {
          until: engine.now() + COLLAR_SECONDS,
          collar: collar.serial,
          by: by.serial,
        });
        by.tellCliloc(1112484); // You successfully ensnare the chicken! You best hurry before it frees itself from it!
      });
    }

    /** Way from one spot to another, 0 north round by the east to 7. */
    const away = (from: { x: number; y: number }, to: { x: number; y: number }): number => {
      const dx = Math.sign(to.x - from.x),
        dy = Math.sign(to.y - from.y);
      const ways: Record<string, number> = {
        '0,-1': 0,
        '1,-1': 1,
        '1,0': 2,
        '1,1': 3,
        '0,1': 4,
        '-1,1': 5,
        '-1,0': 6,
        '-1,-1': 7,
      };
      return ways[`${dx},${dy}`] ?? random(8);
    };

    every(1, () => {
      const now = engine.now();
      for (const [serial, hold] of held) {
        const bird = shard.being(serial);
        if (!bird || bird.dead || bird.masterSerial !== undefined || now >= hold.until) {
          held.delete(serial);
          if (bird && !bird.dead) {
            bird.setFrozen(false);
            if (bird.masterSerial === undefined) shard.being(hold.by)?.tellCliloc(1112482); // The chicken frees itself of the collar!!
          }
        }
      }
      // A battle chicken newly hatched runs from anyone near, two steps a second, until it is tamed.
      for (const serial of wild) {
        const bird = shard.being(serial);
        if (!bird || bird.dead || bird.masterSerial !== undefined) {
          wild.delete(serial);
          if (bird) delete bird.data['hatchedWild'];
          continue;
        }
        if (bird.frozen) continue;
        const near = engine
          .beingsNear(bird, 8)
          .find((one) => one.isPlayer && !one.dead && one.serial !== bird.serial);
        if (!near) continue;
        const way = away(near, bird);
        bird.step(way, true);
        bird.step(way, true);
      }
    });

    // ---- the chicken coop -------------------------------------------------------------

    /** What each coop keeps, by the coop's serial. */
    const kept = (): Record<string, Cooped[]> => store.get<Record<string, Cooped[]>>('coops') ?? {};
    const cooped = (coop: Thing): Cooped[] => kept()[String(coop.serial)] ?? [];
    const setCooped = (coop: Thing, chickens: Cooped[]): void => {
      const all = { ...kept() };
      if (chickens.length > 0) all[String(coop.serial)] = chickens;
      else delete all[String(coop.serial)];
      store.set('coops', all);
    };

    function beginStable(by: Being, coop: Thing): void {
      if (by.dead || !mayUse(by, coop) || !placed(coop)) return;
      if (cooped(coop).length >= MOST_COOPED) return by.tellCliloc(1114325); // There is no more room in your chicken coop!
      by.tellCliloc(1112559); // Which chicken do you wish to stable?
      by.pickThen(
        (picked) => {
          const pet = picked?.being;
          if (pet?.is(by)) return by.tellCliloc(502672); // HA HA HA! Sorry, I am not an inn.
          if (!pet || !CHICKENS.has(pet.kind) || pet.isPlayer) return by.tellCliloc(1112558); // You may only stable chickens in the chicken coop.
          endStable(by, coop, pet);
        },
        undefined,
        { ground: false },
      );
    }

    function endStable(by: Being, coop: Thing, pet: Being): void {
      const keeper = pets();
      if (by.dead || !keeper || !coop.exists || !mayUse(by, coop) || !placed(coop)) return;
      const creature = engine.creatures().find((one) => one.serial === pet.serial) as
        Creature | undefined;
      if (!creature || pet.masterSerial !== by.serial) return by.tellCliloc(1042562); // You do not own that pet!
      if (pet.dead) return by.tellCliloc(1049668); // Living pets only, please.
      if (pet.summoned) return by.tellCliloc(502673); // I can not stable summoned creatures.
      if (pet.fighting) return by.tellCliloc(1042564); // I'm sorry.  Your pet seems to be busy.
      if (cooped(coop).length >= MOST_COOPED) return by.tellCliloc(1114325);
      const name = pet.name;
      const id = keeper.coop(creature, by);
      setCooped(coop, [...cooped(coop), { id, owner: by.serial, name }]);
      by.tell('Your chicken has been stabled.');
      engine.announce('battle-chickens.cooped', { master: engine.describe(by), pet: name });
    }

    /** Takes a chicken out of a coop: false if its master's hands are too full. */
    function takeOut(by: Being, coop: Thing, one: Cooped): boolean {
      const keeper = pets();
      if (!keeper) return false;
      // A chicken takes one of its master's hands.
      if (keeper.handsFull(by) + 1 > keeper.hands) {
        by.tellCliloc(1049612, undefined, { args: one.name }); // ~1_NAME~ remained in the stables because you have too many followers.
        return false;
      }
      setCooped(
        coop,
        cooped(coop).filter((other) => other.id !== one.id),
      );
      return keeper.uncoop(one.id, { map: by.map, x: by.x, y: by.y, z: by.z }) !== undefined;
    }

    function claim(by: Being, coop: Thing): void {
      if (by.dead || !mayUse(by, coop) || !placed(coop)) return;
      const mine = cooped(coop).filter((one) => one.owner === by.serial);
      if (mine.length === 0) return by.tellCliloc(502671); // But I have no animals stabled with me at the moment!
      let claimed = false;
      for (const one of mine) if (takeOut(by, coop, one)) claimed = true;
      if (claimed) by.tellCliloc(1042559); // Here you go... and good day to you!
    }

    function claimList(by: Being, coop: Thing): void {
      if (by.dead || !mayUse(by, coop) || !placed(coop)) return;
      const mine = cooped(coop).filter((one) => one.owner === by.serial);
      if (mine.length === 0) return by.tellCliloc(502671);
      pickFromThen(by, claimOptions(mine), (picked) => {
        const chosen = cooped(coop).find((one) => one.id === picked?.id && one.owner === by.serial);
        if (!chosen || !coop.exists || !mayUse(by, coop)) return;
        if (takeOut(by, coop, chosen)) by.tellCliloc(1042559);
      });
    }

    /** The coop by someone, in the house they stand in, that they may use. */
    const coopNear = (by: Being): Thing | undefined =>
      engine
        .thingsNear(by, HEARS)
        .find((coop) => coop.kind === COOP && placed(coop) && mayUse(by, coop));

    onSpeech((speaker, text) => {
      if (!sa() || !speaker.isPlayer || speaker.dead) return;
      const said = text.trim().toLowerCase();
      if (!/\b(stable|claim)\b/.test(said) || said.includes('stablecount')) return;
      const coop = coopNear(speaker);
      if (!coop) return;
      if (/\bstable\b/.test(said)) return beginStable(speaker, coop);
      if (said === 'claim') claim(speaker, coop);
      else claimList(speaker, coop);
    });

    // A coop that is gone takes its chickens with it.
    every(60, () => {
      const all = kept();
      for (const [serial, chickens] of Object.entries(all)) {
        if (shard.thing(Number(serial))?.exists) continue;
        for (const one of chickens) pets()?.forgetCooped(one.id);
        delete all[serial];
        store.set('coops', all);
      }
    });
    /** A master's character deleted: their chickens are gone from every coop, nobody being left to claim them. */
    const masterGone = (serial: number): void => {
      const all = { ...kept() };
      let changed = false;
      for (const [coop, chickens] of Object.entries(all)) {
        const left = chickens.filter((one) => one.owner !== serial);
        if (left.length === chickens.length) continue;
        for (const one of chickens) if (one.owner === serial) pets()?.letGoCooped(one.id);
        changed = true;
        if (left.length > 0) all[coop] = left;
        else delete all[coop];
      }
      if (changed) store.set('coops', all);
    };
    on('character.deleted', (event) => {
      const serial = Number(event['serial']);
      if (Number.isInteger(serial) && serial > 0) masterGone(serial);
    });
    // As the server starts (the pets kept going first): masters deleted while this was not there to hear it.
    after(1, () => {
      for (const chickens of Object.values(kept()))
        for (const { owner } of chickens)
          if (
            engine.character(owner) === undefined &&
            shard.being(owner) === undefined &&
            !engine.characterLeftOut(owner)
          )
            masterGone(owner);
    });

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[] {
      if (!sa() || thing.kind !== COOP || viewer.dead || !placed(thing) || !mayUse(viewer, thing))
        return [];
      const entries: { cliloc: number; range: number; run: () => void }[] = [
        { cliloc: STABLE, range: HEARS, run: () => beginStable(viewer, thing) },
      ];
      if (cooped(thing).some((one) => one.owner === viewer.serial))
        entries.push({ cliloc: CLAIM_ALL, range: HEARS, run: () => claim(viewer, thing) });
      return entries;
    }

    function status(): ReturnType<BattleChickens['status']> {
      return {
        coops: Object.keys(kept()).flatMap((key) => {
          const serial = Number(key);
          const coop = shard.thing(serial);
          if (!coop?.exists || !coop.spot || coop.map === undefined) return [];
          return [
            {
              serial,
              map: coop.map,
              x: coop.spot.x,
              y: coop.spot.y,
              chickens: cooped(coop),
            },
          ];
        }),
        eggsGrowing: eggs().filter((serial) => {
          const egg = shard.thing(serial);
          return egg?.exists === true && growing(egg) && stageOf(egg) !== STAGES.burnt;
        }).length,
      };
    }

    provide('battle-chickens', {
      useEgg,
      useCollar,
      layEgg,
      tend,
      hatch,
      cooped,
      thingMenu,
      status,
    } satisfies BattleChickens);
  },
  'Battle chicken breeding, from Stygian Abyss on: chicken lizard eggs grown in an incubator and hatched, the scale collar, and the chicken coop.',
);
