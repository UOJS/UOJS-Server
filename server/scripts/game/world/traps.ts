import { system, type Being, type ResistKind, type Spot, type Thing } from '@uojs/server/scripting';
import { GAS_TRAPS, MUSHROOM, SAW_TRAPS, SPIKE_TRAPS, STONE_FACES } from './traps-items.ts';

/**
 * What the dungeons' traps do (game/world/traps-items.ts), in every era.
 *
 * A trap goes off when someone steps onto it, and some also when someone
 * comes within a few tiles of it (a "passive" trigger): never for
 * staff, nor from more than a few steps above or below it (its height and
 * eight up, to sixteen below). Each waits a while before it can go off again.
 *
 * - A spike trap (stepped on; six seconds between): its spikes spring out a
 *   second later and stay out five seconds; everyone standing on it is hurt
 *   by one to six times six. "You stepped onto a spike trap!" (500852).
 * - A saw trap (stepped on): five to fifteen to whoever stepped on it
 *   (500853).
 * - A gas trap (stepped on, by a player): a lesser poison (500855).
 * - A giant spike trap (stepped on, or come within three of): its spikes
 *   show, and whoever is on it takes ten seven-sided dice of harm (10d7).
 * - A mushroom (come within two of): it puffs open, two four-sided dice of
 *   harm half a second later, and shuts after two seconds; outside a dungeon
 *   it is gone instead.
 * - A fire column (stepped on, or come within three of, no more than every
 *   two seconds): a warning flame, and ten to forty of fire to whoever is on
 *   it half a second later.
 * - A stone face (come within two of): it breathes fire for two seconds, and
 *   a second in, everyone within a tile of it takes three fifteen-sided dice
 *   (3d15); the harmless one only breathes.
 * - A flame spurt, which nobody sees: while a player stands within three of
 *   it, a flame stands on it, roaring as it lights. Coming within a tile
 *   burns a player for one to ten, and stepping onto it one to thirty, with
 *   a cry and (for a human) a flinch.
 *
 * Staff pass over a flame spurt and players who step onto it are burned, as
 * was meant (a slip in the original's check for staff let everyone through
 * unhurt). Damage is of no kind and resisted by nothing, except the fire
 * column's, which is all fire from Age of Shadows on. A coloured trap's
 * effects are shown in their own colours, not tinted the trap's.
 */

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const dice = (count: number, sides: number): number =>
  Array.from({ length: count }, () => between(1, sides)).reduce((sum, n) => sum + n, 0);

/** How long each kind waits after going off, and how near it may be set off from without being stepped on. */
const KINDS: Readonly<
  Record<string, { reset: number; passive?: { range: number; delay: number } }>
> = {
  'spike trap': { reset: 6 },
  'saw trap': { reset: 0 },
  'gas trap': { reset: 0 },
  'giant spike trap': { reset: 0, passive: { range: 3, delay: 0 } },
  'mushroom trap': { reset: 0, passive: { range: 2, delay: 0 } },
  'fire column trap': { reset: 0.5, passive: { range: 3, delay: 2 } },
  'stone face trap': { reset: 0, passive: { range: 2, delay: 0 } },
  'harmless stone face trap': { reset: 0, passive: { range: 2, delay: 0 } },
};
const FURTHEST = 3;
/** Every kind that goes off as someone comes by. */
const SET_OFF: ReadonlySet<string> = new Set([...Object.keys(KINDS), 'flame spurt trap']);

export interface Traps {
  /** Sets a trap off, as though `who` had stepped onto it. */
  trigger(trap: Thing, who: Being): void;
}

export default system(
  'traps',
  ({ engine, shard, provide, use, onArrive, onLogin, onLogout, every, after }) => {
    /** When each trap may next go off: stepped on, and from near by. In the engine's seconds; not saved. */
    const nextActive = new Map<number, number>();
    const nextPassive = new Map<number, number>();
    /** Where each one who moves was last, to know who has just come within a trap's reach. */
    const last = new Map<number, { map: number; x: number; y: number; z: number }>();
    /** The flame standing on each flame spurt, while one does. */
    const spurts = new Map<number, number>();

    const where = (trap: Thing): Required<Spot> | undefined =>
      trap.spot && trap.map !== undefined
        ? { map: trap.map, x: trap.spot.x, y: trap.spot.y, z: trap.spot.z ?? 0 }
        : undefined;
    /** In a trap's range: within so many tiles, and not too far above or below. */
    const inRange = (
      trap: Required<Spot>,
      at: { x: number; y: number; z: number },
      range: number,
    ): boolean =>
      trap.z + 8 >= at.z &&
      at.z + 16 > trap.z &&
      Math.max(Math.abs(at.x - trap.x), Math.abs(at.y - trap.y)) <= range;
    const hurt = (
      who: Being,
      amount: number,
      kinds?: Partial<Record<ResistKind, number>>,
    ): void => {
      if (kinds && engine.era.atLeast('aos')) use<Combat>('combat')?.harm(who, amount, kinds);
      else who.damage(amount);
    };
    const onTile = (at: Required<Spot>): Being[] =>
      shard.at(at).filter((one) => !one.dead && Math.abs(one.z - at.z) < 16);
    const say = (who: Being, cliloc: number): void => who.tellCliloc(cliloc, who, { hue: 0x22 });

    function trigger(trap: Thing, who: Being): void {
      const at = where(trap);
      if (!at || who.isStaff) return;
      const base = trap.graphic;
      switch (trap.kind) {
        case 'spike trap': {
          if (who.dead) return;
          const type =
            SPIKE_TRAPS.find((one) => base >= one.base && base <= one.out) ?? SPIKE_TRAPS[0]!;
          engine.sparkle(at, type.base + 1, 0x22c);
          for (const one of onTile(at)) hurt(one, between(1, 6) * 6);
          say(who, 500852); // You stepped onto a spike trap!
          after(1, () => {
            if (!trap.exists) return;
            engine.setGraphic(trap, type.out);
            after(5, () => {
              if (!trap.exists) return;
              engine.setGraphic(trap, type.base);
              engine.sparkle(at, type.out - 1, 0);
            });
          });
          return;
        }
        case 'saw trap':
          if (who.dead) return;
          engine.sparkle(at, (SAW_TRAPS.includes(base) ? base : SAW_TRAPS[2]!) + 1, 0x21c);
          hurt(who, between(5, 15));
          return say(who, 500853); // You stepped onto a blade trap!
        case 'gas trap':
          if (who.dead || !who.isPlayer) return;
          engine.sparkle(at, (GAS_TRAPS.includes(base) ? base : GAS_TRAPS[2]!) - 2, 0x231);
          who.poison(0);
          return say(who, 500855); // You are enveloped by a noxious gas cloud!
        case 'giant spike trap':
          engine.sparkle(at, 0x1d99, 0);
          if (!who.dead && inRange(at, who, 0)) hurt(who, dice(10, 7));
          return;
        case 'mushroom trap': {
          if (who.dead || base !== MUSHROOM.shut) return;
          engine.setGraphic(trap, MUSHROOM.open);
          engine.soundAt(at, 0x306);
          after(0.5, () => void (!who.dead && hurt(who, dice(2, 4))));
          after(2, () => {
            if (!trap.exists) return;
            // Reset where it belongs, in a dungeon; anywhere else it was a passing thing.
            if (engine.placeAt(at)?.kind === 'dungeon') engine.setGraphic(trap, MUSHROOM.shut);
            else trap.remove();
          });
          return;
        }
        case 'fire column trap':
          engine.sparkle(at, 0x3709, 0x225);
          if (!who.dead && inRange(at, who, 0))
            after(0.5, () => void (!who.dead && hurt(who, between(10, 40), { fire: 100 })));
          return;
        case 'stone face trap':
        case 'harmless stone face trap': {
          if (who.dead) return;
          const face =
            STONE_FACES.find((one) => base >= one.base && base <= one.fire) ?? STONE_FACES[1]!;
          engine.soundAt(at, 0x359);
          engine.setGraphic(trap, face.fire);
          after(2, () => void (trap.exists && engine.setGraphic(trap, face.base)));
          if (trap.kind === 'stone face trap')
            after(1, () => {
              for (const one of engine.beingsNear(at, 1))
                if (!one.dead && !one.isStaff) hurt(one, dice(3, 15));
            });
          return;
        }
      }
    }

    /** A flame spurt burns a player who comes close, more so one who steps onto it. */
    function spurt(trap: Thing, who: Being, onto: boolean): void {
      if (!who.isPlayer || who.dead || who.isStaff) return;
      hurt(who, onto ? between(1, 30) : between(1, 10));
      who.sound(who.female ? 0x327 : 0x437);
      if (!onto && who.bodyType === 'human') who.animate(20, 1);
      lightSpurt(trap);
    }

    function lightSpurt(trap: Thing): void {
      const at = where(trap);
      if (!at || (spurts.has(trap.serial) && shard.thing(spurts.get(trap.serial)!)?.exists)) return;
      // Never saved: after a restart nothing would know to put it out.
      const flame = shard.create(0x3709, at, 1, { passing: true });
      if (!flame) return;
      flame.place(at);
      flame.setFixed(true);
      spurts.set(trap.serial, flame.serial);
      engine.soundAt(at, 0x309);
    }

    onArrive((who) => {
      const was = last.get(who.serial);
      last.set(who.serial, { map: who.map, x: who.x, y: who.y, z: who.z });
      if (who.isStaff) return;
      const from = was && was.map === who.map ? { x: was.x, y: was.y, z: was.z } : undefined;
      for (const trap of engine.thingsNear(who, FURTHEST, { kinds: SET_OFF })) {
        if (trap.kind === undefined || trap.container !== undefined) continue;
        const at = where(trap);
        if (!at) continue;
        const now = { x: who.x, y: who.y, z: who.z };
        // Having come within range: within it now, and not where they stood before, at the height they stood there.
        const entered = (range: number): boolean =>
          inRange(at, now, range) && !(from && inRange(at, from, range));
        if (trap.kind === 'flame spurt trap') {
          if (inRange(at, now, 0) && !(from && from.x === at.x && from.y === at.y))
            spurt(trap, who, true);
          else if (entered(1)) spurt(trap, who, false);
          continue;
        }
        const kind = KINDS[trap.kind];
        if (!kind) continue;
        const time = engine.now();
        if (entered(0) && time >= (nextActive.get(trap.serial) ?? 0)) {
          nextActive.set(trap.serial, time + kind.reset);
          nextPassive.set(trap.serial, time + kind.reset);
          trigger(trap, who);
        } else if (
          kind.passive &&
          entered(kind.passive.range) &&
          time >= (nextPassive.get(trap.serial) ?? 0)
        ) {
          nextPassive.set(trap.serial, time + kind.passive.delay);
          trigger(trap, who);
        }
      }
    });

    // Each flame spurt keeps its flame up while a player is near, and puts it out when none is.
    every(1, () => {
      for (const [serial, flame] of spurts) {
        const trap = shard.thing(serial);
        const at = trap && where(trap);
        const near =
          at !== undefined &&
          engine
            .beingsNear(at, 3)
            .some(
              (one) =>
                one.isPlayer && !one.dead && !one.isStaff && at.z + 8 >= one.z && one.z + 16 > at.z,
            );
        if (near) continue;
        shard.thing(flame)?.remove();
        spurts.delete(serial);
      }
    });
    // One who comes into the game has moved nowhere: where they stand is where they were, and no trap goes off for it.
    onLogin((who) => void last.set(who.serial, { map: who.map, x: who.x, y: who.y, z: who.z }));
    // Those who have gone are forgotten: a player on leaving the game, a creature now and then.
    onLogout((who) => void last.delete(who.serial));
    every(60, () => {
      for (const serial of last.keys()) if (!shard.being(serial)) last.delete(serial);
    });

    provide('traps', { trigger } satisfies Traps);
  },
  "The dungeons' traps: spikes, saws, gas, giant spikes, mushrooms, fire columns, stone faces and flame spurts, and what each does as it goes off.",
);
