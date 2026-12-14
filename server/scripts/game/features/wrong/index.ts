import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  BARRED_DOORS,
  BEDROLLS,
  BEDROLL_HOURS,
  CELL,
  ENTRANCE,
  FIXTURES,
  HOT_CHESTS,
  HOT_CHEST_LOOKS,
  HOT_HUE,
  JAIL,
  MAZE_WALLS,
  PRISON,
  ROOMS,
  STEALABLES,
  TUNNELS,
  spotOf,
} from './_data.ts';
import type { Locks } from '../../items/locks.ts';

/**
 * High Seas' revamped Wrong (Publish 74, 31 January 2012), on Felucca and
 * Trammel. Its creatures are their own scripts, its spawns the world's
 * (RevampedSpawns' Wrong points from High Seas), and its prisoners' quest
 * game/features/wrong/quests.ts. What is here:
 *
 * - **The Prison of Nightmares** (its third level): "You start in a cell in
 *   the center": one who dies in it is put back in the cell (1152076), and
 *   raised there, every other time; nobody harms anyone in the cell. "Can
 *   you find your way through a maze of vanishing walls?": the maze's walls
 *   are unseen, and show while anyone stands beside one. "Watch out for the
 *   Jailor – he will put you back in your cell!": a demonic jailor's blow
 *   takes whoever it lands on (with their pets) back to the cell; one who
 *   casts harm on him may only walk for fifteen seconds (500111); and one
 *   who comes within three tiles of him is frozen in terror for five
 *   (1080342, 1005603), once a minute. He sees the hidden.
 * - **The barred doors** of the prison's rooms: locked, picked open (or
 *   opened by Unlock, from 100 Magery) for ten seconds before they lock again.
 * - **The treasure room** ("Find the treasure room and steal some enchanted
 *   items"): seven locked chests, each with a scroll and one to three magic
 *   weapons, armour or jewels made by the random item generator (a budget of
 *   400 to 1,400), coloured 1258; one weapon in a hundred is Assassin Honed
 *   (Publish 74's property). Picked, a chest fills and locks again ten
 *   minutes later. "These items have a security enchantment": carried in
 *   Wrong, a stolen item burns its carrier, ten to thirteen of fire every
 *   three seconds (1152086 now and then); put anywhere but its chest or the
 *   pack, it goes back to its chest (1152083); carried out of Wrong, the
 *   enchantment lifts (1152085) and it is its own colour again.
 * - **The bedrolls** ("Search prisoners' bedrolls to see what they've been
 *   up to"): eighty in the prisoners' rooms, laid out afresh every two
 *   hours. Searched from beside it, a bedroll is gone: three lead to a
 *   mysterious tunnel (1152265) out of the rooms, and those coming in from
 *   the tunnels outside come out among them; any other is a trap half the
 *   time (forty of fire), or one time in a hundred soap (1152267), or
 *   nothing (1152212).
 * - **Fezzik's stinking cauldron**: hurt, half the time (at most every two
 *   minutes) the ogre cook drops one, which ten seconds later lets out one or
 *   two gooey maggots; they slime the ground they leave ("You suddenly find
 *   yourself unable to run.") and are gone after three minutes.
 * - **The new stealables** ("New Stealables"): the Blankets of Darkness
 *   (artifact rarity 8) and the Torture Racks (10), stolen from 100
 *   Stealing (game/skills/thievery.ts) and back days later.
 *
 * Its loot is the random item generator's (game/items/loot-revamp.ts). Staff place its
 * pieces (`[wrong`, POST /api/world/wrong, the panel's World tools); events
 * `wrong.captured`, `.stolen`, `.searched`. Offered as "wrong".
 */

const FACETS = [0, 1] as const;
const WRONG = 'Wrong';
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);
const inRect = (rect: readonly [number, number, number, number], at: Spot): boolean =>
  at.x >= rect[0] && at.x < rect[0] + rect[2] && at.y >= rect[1] && at.y < rect[1] + rect[3];
const MAGERY_SCROLLS = 0x1f2d;
const TERROR_RANGE = 3;

interface Placed {
  /** Each facet's pieces, by kind of piece, as serials. */
  maps: Record<string, { maze: number[]; doors: number[]; fixtures: number[]; chests: number[] }>;
  /** When the bedrolls are next laid out, in milliseconds since 1970. */
  bedrollsAt?: number;
  bedrolls?: Record<string, number[]>;
  /** The stealable artifacts: what lies at each slot, and when an empty one fills again (milliseconds since 1970). */
  stealables?: Record<string, { serial?: number; nextAt?: number }>;
}

export interface Wrong {
  /** Takes someone (and their pets) back to the prison's cell: a jailor's blow. */
  capture(who: Being, by?: Being): void;
  useBedroll(bedroll: Thing, by: Being): void;
  /** Fezzik has been hurt: half the time, a stinking cauldron. */
  fezzikHurt(fezzik: Creature): void;
  /** A demonic jailor thinks: the hidden are found, and terror for whoever is near. */
  jailorThinks(jailor: Creature): void;
  /** A stealable artifact was stolen (game/skills/thievery.ts): its keeper gives it. True if given. */
  stolen(thing: Thing, by: Being): boolean;
  place(): number;
  remove(): number;
  staff(action: string): string | { error: string };
  status(): Record<string, unknown>;
}

export default system(
  'wrong',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    region,
    onArrive,
    onDeath,
    onLogout,
    forbid,
    adjust,
    command,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const placed = (): Placed => store.get<Placed>('placed') ?? { maps: {} };
    const save = (all: Placed): void => store.set('placed', all);
    const locks = (): Locks | undefined => use<Locks>('locks');
    const pets = () => use<{ bringAlong(master: Being, from: Spot): void }>('pets');
    const inWrong = (who: Being): boolean =>
      engine.inPlace(WRONG, { map: who.map, x: who.x, y: who.y });

    for (const map of FACETS) {
      region('Wrong Entrance', [ENTRANCE], { map });
      region('Wrong prison', [PRISON], {
        map,
        onLeave: (who) => void raisedOnce.delete(who.serial),
      });
      region('Wrong cell', [JAIL], { map });
    }

    // ---- the prison ----------------------------------------------------------------------------

    /** Those raised in the cell once already, who stay dead the next time: forgotten as they leave the prison, or the game. */
    const raisedOnce = new Set<number>();
    onLogout((who) => void raisedOnce.delete(who.serial));

    function toCell(who: Being, by?: Being): void {
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      const cell = { map: who.map, ...CELL };
      engine.sparkle(cell, 0x3728, 0x1fe);
      if (!engine.teleport(who, cell)) return;
      pets()?.bringAlong(who, from);
      shard.emit('captured', { ...engine.describe(who), ...(by ? { jailor: by.serial } : {}) });
    }
    function capture(who: Being, by?: Being): void {
      if (!hs() || who.dead || (!who.isPlayer && who.masterSerial === undefined)) return;
      toCell(who, by);
      who.tellCliloc(1152076, who); // You are captured by the jailor and returned to your cell.
    }

    onDeath((victim) => {
      if (!hs() || !victim.isPlayer || !victim.in('Wrong prison')) return;
      after(1, () => {
        if (victim.gone) return;
        toCell(victim);
        if (!raisedOnce.has(victim.serial)) {
          engine.resurrect(victim);
          raisedOnce.add(victim.serial);
        } else raisedOnce.delete(victim.serial);
        after(2, () => {
          if (!victim.gone) victim.tellCliloc(1152076, victim); // You are captured by the jailor and returned to your cell.
        });
      });
    });
    forbid('harm', (by, target) =>
      hs() && (by.in('Wrong cell') || target.in('Wrong cell')) ? true : undefined,
    );
    // A prisoner may not be harmed until someone leads it out.
    forbid('harm', (_by, target) =>
      target.kind === 'wrongprisoner' &&
      typeof (target.data['escort'] as { for?: unknown } | undefined)?.for !== 'string'
        ? true
        : undefined,
    );

    // The jailor: harmed by a spell, its caster may only walk; and terror for those who come near.
    const walking = new Set<number>();
    adjust('spellDamage', (caster, target) => {
      if (!hs() || target.kind !== 'demonicjailor' || !caster.isPlayer || caster.dead) return;
      if (walking.has(caster.serial)) return;
      walking.add(caster.serial);
      caster.setSpeed('walk');
      caster.effect(0x376a, { speed: 6, duration: 1 });
      caster.sound(0x204);
      caster.tellCliloc(500111); // You are frozen and cannot move.
      // On the game's clock, that a reading of the scripts meanwhile does not leave them walking for good.
      engine.later(15, () => {
        walking.delete(caster.serial);
        if (!caster.gone) caster.setSpeed('normal');
      });
    });
    const terrorAt = new Map<number, number>();
    const terrified = new Set<number>();
    function terrorise(jailor: Creature, title: string): void {
      if ((terrorAt.get(jailor.serial) ?? 0) > engine.now()) return;
      const near = jailor
        .nearby(TERROR_RANGE)
        .find((one) => one.isPlayer && !one.isStaff && !one.dead && !terrified.has(one.serial));
      if (!near) return;
      terrorAt.set(jailor.serial, engine.now() + 60);
      terrified.add(near.serial);
      near.setFrozen(true);
      // Terror slices into your very being, destroying any chance of resisting ~1_name~ you might have had
      near.tellCliloc(1080342, undefined, { args: title, hue: 33 });
      // On the game's clock, that a reading of the scripts meanwhile does not leave them frozen.
      engine.later(5, () => {
        terrified.delete(near.serial);
        if (near.gone) return;
        near.setFrozen(false);
        near.tellCliloc(1005603); // You can move again!
      });
    }
    /** A jailor thinks (its script calls this): the hidden near him are found, and terror for whoever comes close. */
    function jailorThinks(jailor: Creature): void {
      if (!hs() || jailor.dead || !jailor.ready('looks about', 1)) return;
      for (const other of jailor.nearby(8))
        if (other.isPlayer && other.hidden && !other.isStaff) other.reveal();
      terrorise(jailor, 'the demonic jailor');
    }

    // ---- the maze and the doors --------------------------------------------------------------

    onArrive((who) => {
      if (!hs() || !inRect(PRISON, who)) return;
      const nearby = engine.thingsNear(who, 2).filter((thing) => thing.data['wrongMaze'] === true);
      for (const wall of nearby) {
        const at = wall.spot;
        if (!at) continue;
        const beside = engine
          .beingsNear({ map: wall.map ?? who.map, x: at.x, y: at.y, z: at.z ?? 0 }, 1)
          .some((one) => !one.dead);
        if (wall.hidden === beside) wall.setHidden(!beside);
      }
    });

    const relocking = new Set<number>();
    function relockSoon(door: Thing): void {
      if (relocking.has(door.serial)) return;
      relocking.add(door.serial);
      after(10, () => {
        relocking.delete(door.serial);
        if (!door.exists) return;
        if (engine.doorIsOpen(door)) engine.swingDoor(door);
        locks()?.lock(door, 76, 110);
      });
    }

    // ---- the treasure room -------------------------------------------------------------------

    function fillChest(chest: Thing): void {
      for (const thing of chest.contents()) thing.remove();
      const count = between(2, 4);
      chest.add(MAGERY_SCROLLS + random(64), 1);
      const maker = use<{
        make(
          into: Thing,
          magic: { properties: number; intensity: readonly [number, number] },
          killer?: Being,
          exact?: boolean,
        ): Thing | undefined;
      }>('magic-items');
      const revamp = use<{
        clear(thing: Thing): void;
        generate(thing: Thing, options: { budget: number; exact?: boolean }): void;
        sortOf(thing: Thing): string | undefined;
      }>('loot-revamp');
      for (let i = 1; i < count; i++) {
        const made = maker?.make(chest, { properties: 5, intensity: [50, 100] }, undefined, true);
        if (!made) continue;
        if (revamp?.sortOf(made)) {
          revamp.clear(made);
          revamp.generate(made, { budget: between(400, 1400), exact: true });
        }
        if (made.arms?.weapon && Math.random() < 0.01) {
          const props = { ...((made.data['properties'] as Record<string, unknown>) ?? {}) };
          props['assassinHoned'] = 1;
          made.set('properties', props);
        }
        made.set('hotHue', made.hue);
        made.setHue(HOT_HUE);
        made.set('hotChest', chest.serial);
      }
      locks()?.lock(chest, 82, 92);
    }

    // After a restart, what waited to lock again (its moment lost with the server) locks now: the chests filled anew.
    after(5, () => {
      if (!hs()) return;
      for (const pieces of Object.values(store.get<Placed>('placed')?.maps ?? {})) {
        for (const serial of pieces.chests) {
          const chest = shard.thing(serial);
          if (chest && chest.data['locked'] !== true) fillChest(chest);
        }
        for (const serial of pieces.doors) {
          const door = shard.thing(serial);
          if (!door || door.data['locked'] === true) continue;
          if (engine.doorIsOpen(door)) engine.swingDoor(door);
          locks()?.lock(door, 76, 110);
        }
      }
    });

    locks()?.watch({
      picked: (thing) => opened(thing),
      unlocked: (thing) => opened(thing),
    });
    function opened(thing: Thing): void {
      if (!hs()) return;
      if (thing.data['wrongDoor'] === true) return relockSoon(thing);
      if (thing.data['wrongChest'] !== true || relocking.has(thing.serial)) return;
      relocking.add(thing.serial);
      after(10 * 60, () => {
        relocking.delete(thing.serial);
        if (thing.exists) fillChest(thing);
      });
    }

    const chestOf = (thing: Thing): Thing | undefined => {
      const serial = thing.data['hotChest'];
      return typeof serial === 'number' ? shard.thing(serial) : undefined;
    };
    /** A stolen item put where it may not go goes back to its chest. */
    function homeward(by: Being, thing: Thing): true {
      const chest = chestOf(thing);
      after(0, () => {
        if (!thing.exists) return;
        if (chest?.exists) thing.putIn(chest);
        else thing.remove();
      });
      by.tellCliloc(1152083); // The stolen item magically returns to the trunk where you found it.
      return true;
    }
    forbid('put', (by, { thing, into }) => {
      if (typeof thing.data['hotChest'] !== 'number') return;
      const chest = chestOf(thing);
      if (
        into.serial === chest?.serial ||
        into.serial === by.pack?.serial ||
        into.serial === by.serial
      )
        return;
      return homeward(by, thing);
    });
    forbid('drop', (by, thing) =>
      typeof thing.data['hotChest'] === 'number' ? homeward(by, thing) : undefined,
    );
    forbid('trade', (by, { thing }) =>
      thing && typeof thing.data['hotChest'] === 'number' ? homeward(by, thing) : undefined,
    );

    /** Everything carried, however deep, and what is worn or held: a stolen item burns in the hand as in the pack. */
    const carried = (who: Being): Thing[] => {
      const out: Thing[] = [];
      const walk = (box: Thing): void => {
        for (const one of box.contents()) {
          out.push(one);
          if (one.isContainer) walk(one);
        }
      };
      const pack = who.pack;
      for (const { thing } of who.worn()) if (thing.serial !== pack?.serial) out.push(thing);
      if (pack) walk(pack);
      return out;
    };
    every(3, () => {
      if (!hs()) return;
      for (const who of shard.players()) {
        const hot = carried(who).filter((thing) => typeof thing.data['hotChest'] === 'number');
        if (hot.length === 0) continue;
        if (inWrong(who)) {
          if (who.dead) continue;
          who.damage(
            Math.max(
              1,
              Math.round((between(10, 13) * (100 - Math.min(70, who.resists.fire))) / 100),
            ),
          );
          if (Math.random() < 0.2) who.tellCliloc(1152086); // Ouch! These stolen items are hot!
          continue;
        }
        for (const thing of hot) {
          thing.set('hotChest', undefined);
          const was = thing.data['hotHue'];
          thing.setHue(typeof was === 'number' ? was : 0);
          thing.set('hotHue', undefined);
        }
        who.tellCliloc(1152085); // The curse is removed from the item you stole!
        shard.emit('stolen', { ...engine.describe(who), items: hot.length, from: 'treasure room' });
      }
    });

    // ---- the bedrolls ------------------------------------------------------------------------

    function layBedrolls(map: number): number[] {
      const made: Thing[] = [];
      for (const [x, y, z, graphic] of BEDROLLS) {
        const bed = shard.create(
          graphic === 0x0a56 ? 'wrong bedroll south' : 'wrong bedroll east',
          {
            map,
            x,
            y,
            z,
          },
        );
        if (!bed) continue;
        bed.setFixed(true);
        made.push(bed);
      }
      const tunnels: Thing[] = [];
      for (const [i, outside] of TUNNELS.entries()) {
        const tunnel = shard.create('mysterious tunnel', spotOf(map, outside));
        if (!tunnel) continue;
        tunnel.setFixed(true);
        tunnels.push(tunnel);
        if (i < 3) {
          // Three tunnels from outside come out at a bedroll, and that bedroll leads out to them.
          const bed = made[random(made.length)];
          if (!bed?.spot) continue;
          tunnel.set('to', { map, x: bed.spot.x, y: bed.spot.y, z: bed.spot.z ?? 0 });
          bed.set('to', spotOf(map, outside));
        } else {
          // The others come out in a room, and a bedroll near there leads out to them.
          const room = ROOMS[random(ROOMS.length)]!;
          tunnel.set('to', spotOf(map, room));
          const bed = made.find(
            (one) =>
              one.data['to'] === undefined &&
              one.spot !== undefined &&
              Math.max(Math.abs(one.spot.x - room[0]), Math.abs(one.spot.y - room[1])) <= 4,
          );
          bed?.set('to', spotOf(map, outside));
        }
      }
      return [...made, ...tunnels].map((one) => one.serial);
    }

    function relayBedrolls(): void {
      const all = placed();
      for (const map of FACETS) {
        const key = String(map);
        if (!all.maps[key]) continue;
        for (const serial of all.bedrolls?.[key] ?? []) shard.thing(serial)?.remove();
        all.bedrolls = { ...(all.bedrolls ?? {}), [key]: layBedrolls(map) };
      }
      all.bedrollsAt = Date.now() + BEDROLL_HOURS * 60 * 60 * 1000;
      save(all);
    }

    function useBedroll(bed: Thing, by: Being): void {
      if (!hs() || by.dead) return;
      const at = bed.spot;
      if (!at || by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
      by.reveal();
      const to = bed.data['to'] as Required<Spot> | undefined;
      const map = bed.map ?? by.map;
      if (to) {
        const tunnel = shard.create('mysterious tunnel', { map, x: at.x, y: at.y, z: at.z ?? 0 });
        tunnel?.setFixed(true);
        tunnel?.set('to', to);
        engine.soundAt({ map, ...at }, 0x3bd);
        if (tunnel) {
          const all = placed();
          const key = String(map);
          all.bedrolls = {
            ...(all.bedrolls ?? {}),
            [key]: [...(all.bedrolls?.[key] ?? []), tunnel.serial],
          };
          save(all);
        }
      } else if (Math.random() < 0.5) {
        bed.sayCliloc(502999, undefined, 0x3b2); // You set off a trap!
        by.damage(Math.max(1, Math.round((40 * (100 - Math.min(70, by.resists.fire))) / 100)));
        engine.sparkle({ map, ...at, z: at.z ?? 0 }, 0x36bd, 0x307);
      } else if (Math.random() < 0.01) {
        engine.soundAt({ map, ...at }, 0x247);
        if (Math.random() < 0.5 && by.give('soap', 1))
          by.tellCliloc(1152268, undefined, { args: 'soap' }); // You find ~1_val~.
        else shard.create('soap', { map, x: at.x, y: at.y, z: at.z ?? 0 });
      } else {
        engine.soundAt({ map, ...at }, 0x3e3);
        by.tellCliloc(1152212); // You tear the bedroll to pieces but find nothing.
      }
      shard.emit('searched', { ...engine.describe(by), tunnel: to !== undefined });
      bed.remove();
    }

    // ---- Fezzik and his maggots --------------------------------------------------------------

    function fezzikHurt(fezzik: Creature): void {
      if (!hs() || Math.random() >= 0.5 || !fezzik.ready('stinking cauldron', 120)) return;
      // Ten seconds' worth, never saved; and it bursts whatever comes, so that none is left standing.
      const cauldron = shard.create(
        'stinking cauldron',
        { map: fezzik.map, x: fezzik.x, y: fezzik.y, z: fezzik.z },
        1,
        { passing: true },
      );
      if (!cauldron) return;
      cauldron.setFixed(true);
      engine.later(10, () => {
        const at = cauldron.spot;
        if (!cauldron.exists || !at) return;
        const map = cauldron.map ?? fezzik.map;
        for (let i = between(1, 2); i > 0; i--) {
          const spot = nearSpot({ map, x: at.x, y: at.y, z: at.z ?? 0 }, 2);
          // Gone in three minutes, and not saved.
          const maggots = engine.makeCreature('gooeymaggots', spot, 6, undefined, {
            passing: true,
          });
          if (maggots)
            engine.later(3 * 60, () => {
              lastSpot.delete(maggots.serial);
              if (!maggots.gone) engine.remove(maggots);
            });
        }
        engine.sparkle({ map, x: at.x, y: at.y, z: at.z ?? 0 }, 0x3728, 0);
        cauldron.remove();
      });
    }
    function nearSpot(at: Required<Spot>, range: number): Required<Spot> {
      for (let tries = 0; tries < 10; tries++) {
        const [x, y] = [at.x + between(-range, range), at.y + between(-range, range)];
        const z = engine.standableZ({ map: at.map, x, y });
        if (z !== undefined) return { map: at.map, x, y, z };
      }
      return at;
    }
    // Gooey maggots slime where they have been.
    const lastSpot = new Map<number, Required<Spot>>();
    onArrive((who) => {
      if (who.isPlayer || who.kind !== 'gooeymaggots') return;
      const was = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y, z: who.z });
      if (!was || (was.x === who.x && was.y === who.y)) return;
      const slime = shard.create('gooey maggot slime', was, 1, { passing: true });
      if (!slime) return;
      slime.setFixed(true);
      engine.later(10, () => (slime.exists ? slime.remove() : undefined));
    });
    onDeath((victim) => {
      lastSpot.delete(victim.serial);
      terrorAt.delete(victim.serial);
    });

    // ---- the stealables -----------------------------------------------------------------------

    function layStealable(key: string): void {
      const [map, i] = key.split(':').map(Number) as [number, number];
      const def = STEALABLES[i];
      if (!def || !open(map)) return;
      const at = spotOf(map, def.at);
      const pieces: Thing[] = [];
      if (def.kind.startsWith('torture rack')) {
        const east = def.kind.endsWith('east');
        const parts = east
          ? [
              [0x4aab, 0, 0],
              [0x4aa3, 0, 1],
              [0x4aa2, 0, 2],
            ]
          : [
              [0x4aa0, 0, 0],
              [0x4aa1, 1, 0],
              [0x4aad, 2, 0],
            ];
        for (const [graphic, dx, dy] of parts as [number, number, number][]) {
          const piece = shard.create('torture rack', { ...at, x: at.x + dx, y: at.y + dy });
          if (!piece) continue;
          if (piece.graphic !== graphic) engine.setGraphic(piece, graphic);
          pieces.push(piece);
        }
      } else {
        const made = shard.create(def.kind, at);
        if (made) pieces.push(made);
      }
      const first = pieces[0];
      for (const piece of pieces) {
        piece.setFixed(true);
        piece.set('stealable', 'wrong');
        piece.set('stealSlot', key);
        piece.set(
          'stealPieces',
          pieces.map((one) => one.serial),
        );
      }
      const all = placed();
      all.stealables = { ...(all.stealables ?? {}), [key]: first ? { serial: first.serial } : {} };
      save(all);
    }

    function stolen(thing: Thing, by: Being): boolean {
      const key = thing.data['stealSlot'];
      if (typeof key !== 'string' || !by.pack) return false;
      const def = STEALABLES[Number(key.split(':')[1])];
      if (!def) return false;
      const pieces = (thing.data['stealPieces'] as number[] | undefined) ?? [thing.serial];
      if (def.kind.startsWith('torture rack')) {
        const deed = by.pack.add(`${def.kind} deed`, 1);
        if (!deed) return false;
        for (const serial of pieces) shard.thing(serial)?.remove();
      } else {
        thing.setFixed(false);
        thing.set('stealable', undefined);
        thing.set('stealSlot', undefined);
        thing.set('stealPieces', undefined);
        if (!thing.putIn(by.pack)) return false;
      }
      const all = placed();
      const [low, high] = def.minutes;
      all.stealables = {
        ...(all.stealables ?? {}),
        [key]: { nextAt: Date.now() + between(low, high) * 60 * 1000 },
      };
      save(all);
      shard.emit('stolen', { ...engine.describe(by), artifact: def.kind });
      return true;
    }

    every(60, () => {
      if (!hs()) return;
      const all = store.get<Placed>('placed');
      if (!all) return;
      if ((all.bedrollsAt ?? 0) <= Date.now()) relayBedrolls();
      for (const [key, slot] of Object.entries(all.stealables ?? {})) {
        if (slot.serial !== undefined && shard.thing(slot.serial)?.exists) continue;
        if ((slot.nextAt ?? 0) > Date.now()) continue;
        layStealable(key);
      }
    });

    // ---- placing -------------------------------------------------------------------------------

    function place(): number {
      if (!hs()) return 0;
      const all = placed();
      let made = 0;
      for (const map of FACETS) {
        const key = String(map);
        if (!open(map) || all.maps[key]) continue;
        const fixed = (what: string | number, at: Required<Spot>): Thing | undefined => {
          const thing = shard.create(what, at);
          thing?.setFixed(true);
          return thing;
        };
        const maze = MAZE_WALLS.flatMap(([graphic, spots]) =>
          spots.flatMap((spot) => {
            const wall = fixed(graphic, spotOf(map, spot));
            if (!wall) return [];
            wall.set('wrongMaze', true);
            wall.setHidden(true);
            return [wall.serial];
          }),
        );
        const doors = BARRED_DOORS.flatMap(([graphic, spots]) =>
          spots.flatMap((spot) => {
            const door = fixed(graphic, spotOf(map, spot));
            if (!door) return [];
            door.set('wrongDoor', true);
            door.set('lockable', true);
            locks()?.lock(door, 76, 110);
            return [door.serial];
          }),
        );
        const fixtures = FIXTURES.flatMap(([graphic, spots]) =>
          spots.flatMap((spot) => {
            const thing = fixed(graphic, spotOf(map, spot));
            return thing ? [thing.serial] : [];
          }),
        );
        const chests = HOT_CHESTS.flatMap((spot, i) => {
          const chest = fixed(HOT_CHEST_LOOKS[i <= 3 ? 0 : 1], spotOf(map, spot));
          if (!chest) return [];
          chest.set('wrongChest', true);
          fillChest(chest);
          return [chest.serial];
        });
        all.maps[key] = { maze, doors, fixtures, chests };
        made += maze.length + doors.length + fixtures.length + chests.length;
        save(all);
        for (const i of STEALABLES.keys()) layStealable(`${map}:${i}`);
      }
      relayBedrolls();
      return made;
    }

    function remove(): number {
      const all = store.get<Placed>('placed');
      if (!all) return 0;
      let taken = 0;
      for (const pieces of Object.values(all.maps))
        for (const serial of [
          ...pieces.maze,
          ...pieces.doors,
          ...pieces.fixtures,
          ...pieces.chests,
        ]) {
          shard.thing(serial)?.remove();
          taken++;
        }
      for (const serials of Object.values(all.bedrolls ?? {}))
        for (const serial of serials) shard.thing(serial)?.remove();
      for (const slot of Object.values(all.stealables ?? {})) {
        const thing = slot.serial !== undefined ? shard.thing(slot.serial) : undefined;
        for (const serial of (thing?.data['stealPieces'] as number[] | undefined) ?? [])
          shard.thing(serial)?.remove();
        thing?.remove();
      }
      store.delete('placed');
      return taken;
    }

    function staff(action: string): string | { error: string } {
      if (action === 'place') {
        const made = place();
        return made > 0
          ? `Placed ${made} of Wrong's pieces.`
          : "Wrong's pieces stand already, or Felucca and Trammel are not open.";
      }
      if (action === 'remove') return `Took away ${remove()} of Wrong's pieces.`;
      if (action === 'bedrolls') {
        if (!store.get('placed')) return { error: "Wrong's pieces are not placed." };
        relayBedrolls();
        return "Wrong's bedrolls are laid out afresh.";
      }
      if (action === 'refill') {
        let filled = 0;
        for (const pieces of Object.values(placed().maps))
          for (const serial of pieces.chests) {
            const chest = shard.thing(serial);
            if (!chest) continue;
            fillChest(chest);
            filled++;
          }
        return `Filled and locked ${filled} of the treasure room's chests.`;
      }
      return { error: 'Do: place, remove, bedrolls or refill.' };
    }

    function status(): Record<string, unknown> {
      const all = store.get<Placed>('placed');
      const now = Date.now();
      return {
        placed: all !== undefined,
        facets: FACETS.map((map) => {
          const pieces = all?.maps[String(map)];
          const chests = (pieces?.chests ?? []).map((serial) => shard.thing(serial));
          return {
            map,
            placed: pieces !== undefined,
            mazeWalls: pieces?.maze.length ?? 0,
            doors: pieces?.doors.length ?? 0,
            chests: chests.filter((one) => one?.exists).length,
            chestsLocked: chests.filter((one) => one?.data['locked'] === true).length,
            hotItems: chests.reduce((sum, one) => sum + (one?.contents().length ?? 0), 0),
            bedrolls: (all?.bedrolls?.[String(map)] ?? []).filter(
              (serial) => shard.thing(serial)?.kind?.startsWith('wrong bedroll') === true,
            ).length,
          };
        }),
        bedrollsInMinutes: all?.bedrollsAt
          ? Math.max(0, Math.ceil((all.bedrollsAt - now) / 60000))
          : null,
        stealables: Object.entries(all?.stealables ?? {}).map(([key, slot]) => {
          const [map, i] = key.split(':').map(Number) as [number, number];
          const here = slot.serial !== undefined && shard.thing(slot.serial)?.exists === true;
          return {
            map,
            artifact: STEALABLES[i]?.kind,
            standing: here,
            backInHours:
              here || !slot.nextAt ? null : Math.max(0, Math.ceil((slot.nextAt - now) / 3600000)),
          };
        }),
        captured: raisedOnce.size,
      };
    }

    command('wrong', {
      access: 'gm',
      usage: 'wrong [place | remove | bedrolls | refill | status]',
      help: "places Wrong's prison maze, barred doors, treasure room, bedrolls and stealables on Felucca and Trammel; remove takes them away",
      run(by, args) {
        const action = args[0] ?? 'place';
        if (action === 'status') return by.tell(JSON.stringify(status()));
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('wrong', {
      capture,
      useBedroll,
      fezzikHurt,
      jailorThinks,
      stolen,
      place,
      remove,
      staff,
      status,
    } satisfies Wrong);
  },
  {
    since: 'hs',
    about:
      "High Seas' revamped Wrong (Publish 74): the Prison of Nightmares with its cell, maze and jailor, the treasure room's enchanted items, the bedrolls and their tunnels, Fezzik's cauldron, and its stealables.",
  },
);
