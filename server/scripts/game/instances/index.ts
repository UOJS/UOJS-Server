import {
  system,
  untilScriptsRead,
  type Being,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Pets } from '../creatures/pets.ts';
import {
  instanceKind,
  instanceKinds,
  roomsOf,
  type Instance,
  type InstanceKind,
  type Instances,
  type LeftWhy,
  type Room,
} from './_api.ts';

/**
 * Runs the instances scripts name (`_api.ts`): a room of its own for each
 * party, taken in and kept in, the away put out, the time kept, and everyone
 * sent back where they came from as it ends, as the scripts are read again,
 * or after a restart as they come back. What was made for one is taken away
 * as it ends, and anything left from before a restart as the server starts.
 * The pets that came in with someone go back with them: at once, to where
 * they are sent back, if they are put out while away, and as the server
 * starts if a restart ended theirs.
 *
 * Staff see what is open on the panel's World page and in the API, and end
 * one or put someone out; in the game, "[instance".
 */

/** Magic that would carry someone out of an instance. */
const TRAVEL = new Set(['recall', 'gate travel', 'sacred journey', 'mark']);
const HOME = 'instanceHome';
/** One kept (`keep`) as the scripts are read again or the server stops. */
interface Kept {
  id: number;
  kind: string;
  room: number;
  ran: number;
  left: number | null;
  data: Record<string, unknown>;
  members: number[];
  everyone: number[];
  pets: [number, number[]][];
  made: number[];
}

interface Home {
  id: number;
  kind: string;
  map: number;
  x: number;
  y: number;
  z: number;
}

/** Where each member goes back to, and the pets that came in with them: kept in the store, by member, over a restart. */
type Homes = Record<string, Home & { pets: number[] }>;

/** Whether a spot is in a room. */
const inRoom = (room: Room, spot: Spot): boolean =>
  (spot.map ?? 0) === room.map &&
  spot.x >= room.x &&
  spot.y >= room.y &&
  spot.x < room.x + room.width &&
  spot.y < room.y + room.height;

export default system(
  'instances',
  ({ engine, shard, store, every, forbid, onLogin, onLogout, provide, command, use }) => {
    const open = new Map<number, Running>();
    /** Which instance each one in an instance is in, by serial. */
    const memberOf = new Map<number, Running>();
    /** When each who has left the game while in one left it. */
    const awaySince = new Map<number, number>();
    const pets = () => use<Pets>('pets');
    const homes = (): Homes => store.get<Homes>('homes') ?? {};
    const forgetHome = (serial: number): void => {
      if (!homes()[serial]) return;
      const rest = { ...homes() };
      delete rest[serial];
      store.set('homes', rest);
    };
    /**
     * Sends a member's pets that came in with them back to where the member goes back to, while the member is
     * out of the game: each still theirs and still in the room (`room`, or any of its kind's if not said).
     */
    function petsHome(owner: number, brought: readonly number[], room?: Room): void {
      const home = homes()[owner];
      if (!home) return;
      const spec = instanceKind(home.kind);
      const rooms = room ? [room] : spec ? roomsOf(spec) : [];
      for (const serial of new Set([...brought, ...home.pets])) {
        const pet = shard.being(serial);
        if (!pet || pet.gone || pet.isPlayer || pet.masterSerial !== owner) continue;
        if (rooms.length > 0 && !rooms.some((one) => inRoom(one, pet))) continue;
        engine.teleport(pet, { map: home.map, x: home.x + 1, y: home.y, z: home.z });
      }
    }
    let nextId = store.get<number>('nextId') ?? 1;

    // What was made for instances before a restart (or a reading) and is still about: taken away,
    // but for what is made for those that are kept.
    const keptBefore = store.get<Kept[]>('kept') ?? [];
    // This start of the shard is numbered: a reading of the scripts keeps the number, a restart makes
    // another. A kept one's `onRestore` is told which: after a restart, those in it are out of the game.
    const restarted = store.get<number>('run') !== engine.run;
    store.set('run', engine.run);
    const keptMade = new Set(keptBefore.flatMap((one) => one.made));
    for (const serial of store.get<number[]>('made') ?? []) {
      if (keptMade.has(serial)) continue;
      const one = shard.being(serial);
      if (one && !one.isPlayer) (one as Creature).remove();
      else shard.thing(serial)?.remove();
    }
    store.set('made', [...keptMade]);
    const keepMade = (): void =>
      store.set(
        'made',
        [...open.values()].flatMap((one) => [...one.made]),
      );
    /** Made things to be written down: at most once a second, however many are made (a horde's worth). */
    let madeChanged = false;
    /** Those kept, as they stand: saved every second, and as anyone comes or goes. */
    const saveKept = (): void =>
      store.set(
        'kept',
        [...open.values()]
          .filter((one) => one.open && one.spec.keep)
          .map((one): Kept => ({
            id: one.id,
            kind: one.kind,
            room: one.roomNumber,
            ran: engine.now() - one.began,
            left: one.timeLeft(),
            data: one.data,
            members: [...one.current],
            everyone: [...one.ever],
            pets: [...one.petsOf],
            made: [...one.made],
          })),
      );

    class Running implements Instance {
      readonly id: number;
      readonly kind: string;
      readonly title: string;
      readonly room: Room;
      readonly roomNumber: number;
      readonly entry: Required<Spot>;
      readonly began: number;
      endsAt: number | null;
      readonly data: Record<string, unknown>;
      readonly spec: InstanceKind;
      readonly made = new Set<number>();
      readonly current = new Set<number>();
      readonly ever = new Set<number>();
      /** Each member's pets that came in with them, by member. */
      readonly petsOf = new Map<number, number[]>();
      open = true;
      /** Ending: those in it are being put out, and its emptying must not end it again. */
      ending = false;

      constructor(
        spec: InstanceKind,
        roomNumber: number,
        room: Room,
        data: Record<string, unknown>,
        kept?: Kept,
      ) {
        if (kept) this.id = kept.id;
        else {
          this.id = nextId++;
          store.set('nextId', nextId);
        }
        this.began = engine.now() - (kept?.ran ?? 0);
        this.kind = spec.name;
        this.title = spec.title ?? spec.name;
        this.spec = spec;
        this.room = room;
        this.roomNumber = roomNumber;
        const dx = spec.entry?.dx ?? Math.floor(room.width / 2);
        const dy = spec.entry?.dy ?? Math.floor(room.height / 2);
        const x = room.x + dx;
        const y = room.y + dy;
        this.entry = {
          map: room.map,
          x,
          y,
          z: spec.entry?.z ?? engine.standableZ({ map: room.map, x, y }) ?? 0,
        };
        this.endsAt = kept
          ? kept.left === null
            ? null
            : engine.now() + kept.left
          : spec.lasts
            ? this.began + spec.lasts
            : null;
        this.data = data;
      }

      get members(): readonly number[] {
        return [...this.current];
      }
      get everyone(): readonly number[] {
        return [...this.ever];
      }
      beings(): Being[] {
        return this.members.flatMap((serial) => {
          const one = shard.being(serial);
          return one && !one.gone ? [one] : [];
        });
      }
      has(who: Being | number): boolean {
        return this.current.has(typeof who === 'number' ? who : who.serial);
      }
      spot(dx: number, dy: number, z?: number): Required<Spot> {
        const x = this.room.x + dx;
        const y = this.room.y + dy;
        return {
          map: this.room.map,
          x,
          y,
          z: z ?? engine.standableZ({ map: this.room.map, x, y }) ?? 0,
        };
      }
      contains(spot: Spot): boolean {
        return inRoom(this.room, spot);
      }
      timeLeft(): number | null {
        return this.endsAt === null ? null : Math.max(0, this.endsAt - engine.now());
      }
      setEnd(seconds: number | null): void {
        // Written down for one kept within the second, with the rest.
        this.endsAt = seconds === null ? null : engine.now() + Math.max(0, seconds);
      }
      tell(words: string): void {
        for (const one of this.beings()) one.tell(words);
      }

      add(who: Being, at?: Spot | 'here'): string | undefined {
        if (!this.open) return 'It has ended.';
        if (this.current.has(who.serial)) return undefined;
        if (memberOf.has(who.serial)) return `${who.name} is in another already.`;
        if (this.current.size >= (this.spec.most ?? 8)) return 'It is full.';
        if (who.dead && !this.ever.has(who.serial)) return 'The dead may not go in.';
        const back = returnSpot(this, who) ?? { map: who.map, x: who.x, y: who.y, z: who.z };
        const home: Home = {
          id: this.id,
          kind: this.kind,
          map: back.map ?? who.map,
          x: back.x,
          y: back.y,
          z: back.z ?? engine.standableZ({ map: back.map ?? who.map, x: back.x, y: back.y }) ?? 0,
        };
        if (this.spec.sendBack !== false) who.save(HOME, home);
        this.current.add(who.serial);
        this.ever.add(who.serial);
        memberOf.set(who.serial, this);
        const n = this.current.size - 1;
        const here = at === 'here';
        const there: Spot = here
          ? { map: who.map, x: who.x, y: who.y, z: who.z }
          : (at ?? {
              ...this.entry,
              x: this.entry.x + ((n % 3) - 1),
              y: this.entry.y + (Math.floor(n / 3) % 3) - 1,
            });
        // Their pets near them come too, unless ridden.
        const brought: number[] = [];
        if (this.spec.pets !== false)
          for (const pet of pets()?.petsOf(who) ?? [])
            if (!pet.gone && !pet.dead && pet.map === who.map && who.distanceTo(pet) <= 5)
              brought.push(pet.serial);
        if (!here) {
          engine.teleport(who, {
            map: this.room.map,
            x: there.x,
            y: there.y,
            ...(there.z !== undefined ? { z: there.z } : {}),
          });
          for (const serial of brought) {
            const pet = shard.being(serial);
            if (pet) engine.teleport(pet, { map: this.room.map, x: there.x + 1, y: there.y });
          }
        }
        this.petsOf.set(who.serial, brought);
        if (this.spec.sendBack !== false)
          store.set('homes', { ...homes(), [who.serial]: { ...home, pets: brought } });
        awaySince.delete(who.serial);
        if (this.spec.keep) saveKept();
        engine.announce('instance.entered', {
          id: this.id,
          kind: this.kind,
          ...engine.describe(who),
        });
        engine.attempt(`instances: ${this.kind} onEnter`, () => {
          this.spec.onEnter?.(this, who);
        });
        return undefined;
      }

      remove(who: Being | number, why: LeftWhy = 'left'): void {
        const serial = typeof who === 'number' ? who : who.serial;
        if (!this.current.has(serial)) return;
        this.current.delete(serial);
        memberOf.delete(serial);
        awaySince.delete(serial);
        const one = shard.being(serial);
        const brought = this.petsOf.get(serial) ?? [];
        if (one && !one.gone) sendHome(one, brought, this);
        // Away: they are sent back as they come back; their pets go now, not to be left in the room.
        else petsHome(serial, brought, this.room);
        forgetHome(serial);
        this.petsOf.delete(serial);
        if (this.spec.keep) saveKept();
        engine.announce('instance.left', {
          id: this.id,
          kind: this.kind,
          serial,
          ...(one ? engine.describe(one) : {}),
          why,
        });
        engine.attempt(`instances: ${this.kind} onLeave`, () => {
          this.spec.onLeave?.(this, one && !one.gone ? one : undefined, serial, why);
        });
        if (
          this.open &&
          !this.ending &&
          this.current.size === 0 &&
          this.spec.endsEmpty !== false &&
          why !== 'interrupted'
        )
          this.end('empty');
      }

      end(why: LeftWhy = 'ended'): void {
        if (!this.open || this.ending) return;
        this.ending = true;
        for (const serial of [...this.current]) this.remove(serial, why);
        this.open = false;
        engine.attempt(`instances: ${this.kind} onEnd`, () => {
          this.spec.onEnd?.(this, why);
        });
        for (const serial of this.made) {
          const one = shard.being(serial);
          if (one && !one.isPlayer) (one as Creature).remove();
          else shard.thing(serial)?.remove();
        }
        this.made.clear();
        open.delete(this.id);
        keepMade();
        if (this.spec.keep) saveKept();
        engine.announce('instance.closed', {
          id: this.id,
          kind: this.kind,
          why,
          seconds: Math.round(engine.now() - this.began),
          everyone: [...this.ever],
        });
      }

      spawn(kind: string, at: Spot, count = 1): Creature[] {
        const made: Creature[] = [];
        for (let i = 0; i < Math.max(1, count); i++) {
          // Saved for one kept over a restart, as it is; of the moment for one that is not.
          const one = shard.spawn(
            kind,
            { map: this.room.map, ...at },
            { passing: this.spec.keep !== true },
          );
          if (!one) continue;
          this.keep(one);
          made.push(one);
        }
        return made;
      }
      create(
        kind: string | number,
        at: Spot,
        options: { hue?: number; passing?: boolean } = {},
      ): Thing | undefined {
        const thing = shard.create(kind, { map: this.room.map, ...at }, 1, {
          passing: options.passing ?? true,
        });
        if (!thing) return undefined;
        thing.setFixed(true);
        if (options.hue !== undefined) thing.setHue(options.hue);
        this.keep(thing);
        return thing;
      }
      keep(made: Being | Thing): void {
        // A creature of one not kept over a restart is not saved: the restart ends it (not someone's pet).
        if (this.spec.keep !== true && 'isPlayer' in made && !made.isPlayer && !made.master)
          (made as Creature).setPassing(true);
        this.made.add(made.serial);
        madeChanged = true;
      }
      exit(at: Spot, options: { hue?: number; name?: string } = {}): Thing | undefined {
        const gate = this.create('instance exit', at, { passing: false });
        if (!gate) return undefined;
        if (options.hue !== undefined) gate.setHue(options.hue);
        if (options.name !== undefined) gate.rename(options.name);
        return gate;
      }
    }

    /** Where a kind sends someone put out, if it says. */
    function returnSpot(running: Running, who: Being): Spot | undefined {
      const to = running.spec.returnTo;
      if (!to) return undefined;
      if (typeof to !== 'function') return to;
      let spot: Spot | undefined;
      engine.attempt(`instances: ${running.kind} returnTo`, () => {
        spot = to(running, who);
      });
      return spot;
    }

    /** Sends someone back where they came from (or where their instance sends them), with the pets that came with them. */
    function sendHome(who: Being, brought: readonly number[], from?: Running): void {
      const saved = who.saved[HOME] as Home | undefined;
      who.save(HOME, undefined);
      if (!saved) return;
      const now =
        from && typeof from.spec.returnTo === 'function' ? returnSpot(from, who) : undefined;
      const home = now
        ? {
            map: now.map ?? saved.map,
            x: now.x,
            y: now.y,
            z: now.z ?? engine.standableZ({ map: now.map ?? saved.map, x: now.x, y: now.y }) ?? 0,
          }
        : saved;
      if (who.frozen) who.setFrozen(false);
      engine.teleport(who, { map: home.map, x: home.x, y: home.y, z: home.z });
      for (const serial of brought) {
        const pet = shard.being(serial);
        if (pet && !pet.gone)
          engine.teleport(pet, { map: home.map, x: home.x + 1, y: home.y, z: home.z });
      }
    }

    const roomsTaken = (kind: string): Set<number> =>
      new Set(
        [...open.values()]
          .filter((one) => one.open && one.kind.toLowerCase() === kind.toLowerCase())
          .map((one) => one.roomNumber),
      );

    const service: Instances = {
      kinds: instanceKinds,
      open(kindName, party, options = {}) {
        const spec = instanceKind(kindName);
        if (!spec) return { error: `There is no kind of instance called ${kindName}.` };
        const going = party.filter((who) => !who.gone);
        if (going.length === 0 && !options.empty) return { error: 'Nobody is going in.' };
        if (going.length > (spec.most ?? 8))
          return { error: `At most ${spec.most ?? 8} may go in.` };
        const busy = going.find((who) => memberOf.has(who.serial));
        if (busy) return { error: `${busy.name} is in another already.` };
        const taken = roomsTaken(spec.name);
        const rooms = roomsOf(spec);
        let number: number;
        if (options.room !== undefined) {
          if (!Number.isInteger(options.room) || !rooms[options.room])
            return { error: `${spec.title ?? spec.name} has no room ${options.room + 1}.` };
          if (taken.has(options.room))
            return { error: `That ${spec.title ?? spec.name} is taken.` };
          number = options.room;
        } else {
          number = rooms.findIndex((_, i) => !taken.has(i));
          if (number < 0)
            return {
              error: `Every ${spec.title ?? spec.name} is taken. Try again in a little while.`,
            };
        }
        const running = new Running(
          spec,
          number,
          rooms[number]!,
          options.data ? { ...(options.data as Record<string, unknown>) } : {},
        );
        open.set(running.id, running);
        try {
          spec.build?.(running);
        } catch (error) {
          running.end('interrupted');
          return {
            error: `It could not be made ready: ${error instanceof Error ? error.message : String(error)}`,
          };
        }
        engine.announce('instance.opened', {
          id: running.id,
          kind: running.kind,
          room: running.roomNumber,
          party: going.map((who) => engine.describe(who)),
        });
        for (const who of going) running.add(who);
        if (spec.keep) saveKept();
        return running as unknown as Instance<never>;
      },
      get: (id) => open.get(id),
      of: (who) => memberOf.get(typeof who === 'number' ? who : who.serial),
      all: () => [...open.values()],
      at: (spot) => [...open.values()].find((one) => one.open && one.contains(spot)),
      inRoom: (kindName, room) =>
        [...open.values()].find(
          (one) =>
            one.open &&
            one.kind.toLowerCase() === kindName.toLowerCase() &&
            one.roomNumber === room,
        ),
      leave(who, why = 'left') {
        const serial = typeof who === 'number' ? who : who.serial;
        const running = memberOf.get(serial);
        if (!running) return false;
        running.remove(serial, why);
        return true;
      },
      free: (kindName) => service.freeRooms(kindName).length,
      freeRooms: (kindName) => {
        const spec = instanceKind(kindName);
        if (!spec) return [];
        const taken = roomsTaken(spec.name);
        return roomsOf(spec)
          .map((_, i) => i)
          .filter((i) => !taken.has(i));
      },
    };
    provide<Instances>('instances', service);

    // The rules while in one: kept in its room, and no magic that would carry one out.
    forbid('step', (who, to) => {
      const running = memberOf.get(who.serial);
      if (!running || running.spec.keepIn === false || running.contains({ ...to, map: who.map }))
        return undefined;
      return 'You may go no further: leave by the way out.';
    });
    forbid('cast', (caster, spell) => {
      const running = memberOf.get(caster.serial);
      if (!running || running.spec.noTravel === false || !TRAVEL.has(spell.toLowerCase()))
        return undefined;
      return 'That magic will not carry you out of here.';
    });

    // Away: kept their place for a while; back in time, they are back in it.
    onLogout(({ serial }) => {
      if (memberOf.has(serial)) awaySince.set(serial, engine.now());
    });
    onLogin((player) => {
      if (memberOf.has(player.serial)) {
        awaySince.delete(player.serial);
        return;
      }
      // One who was in an instance that has ended (or the server restarted) is sent back.
      const home = player.saved[HOME] as Home | undefined;
      if (!home) return;
      sendHome(player, []);
      const words = instanceKind(home.kind)?.returnWords;
      if (words !== null)
        player.tell(
          words ?? 'What you were in ended while you were away. You are back where you went in.',
        );
    });

    // Those kept, open again: their members still in them (away, after a restart, until they come back).
    for (const kept of keptBefore) {
      const spec = instanceKind(kept.kind);
      const room = spec ? roomsOf(spec)[kept.room] : undefined;
      if (!spec || !spec.keep || !room) {
        // Its kind is gone: those online are sent back now, the rest as they come back.
        for (const serial of kept.members) {
          const one = shard.being(serial);
          if (one && !one.gone && one.isPlayer) sendHome(one, []);
        }
        continue;
      }
      const running = new Running(spec, kept.room, room, kept.data ?? {}, kept);
      if (kept.id >= nextId) {
        nextId = kept.id + 1;
        store.set('nextId', nextId);
      }
      for (const serial of kept.made) running.made.add(serial);
      for (const serial of kept.everyone) running.ever.add(serial);
      for (const [serial, brought] of kept.pets) running.petsOf.set(serial, brought);
      for (const serial of kept.members) {
        running.current.add(serial);
        memberOf.set(serial, running);
        const one = shard.being(serial);
        if (!one || one.gone || restarted) awaySince.set(serial, engine.now());
      }
      open.set(running.id, running);
      engine.attempt(`instances: ${running.kind} onRestore`, () => {
        spec.onRestore?.(running, restarted);
      });
    }
    // Those whose instance a restart ended, or whose kind is gone: their pets go back to where they will be sent.
    for (const serial of Object.keys(homes()).map(Number)) {
      if (memberOf.has(serial)) continue;
      petsHome(serial, []);
      forgetHome(serial);
    }
    keepMade();
    saveKept();

    every(1, () => {
      const time = engine.now();
      for (const running of [...open.values()]) {
        if (!running.open) continue;
        if (running.endsAt !== null && time >= running.endsAt) {
          // Its own way, if it has one: told once, and it ends as the script says.
          const onTime = running.spec.onTime;
          if (onTime) {
            running.endsAt = null;
            engine.attempt(`instances: ${running.kind} onTime`, () => {
              onTime(running);
            });
            continue;
          }
          running.tell('Your time is up.');
          running.end('time');
          continue;
        }
        const away = running.spec.away === undefined ? 300 : running.spec.away;
        for (const serial of running.members) {
          const since = awaySince.get(serial);
          if (away !== null && since !== undefined && time - since >= away)
            running.remove(serial, 'away');
          if (!running.open) break;
        }
        if (!running.open) continue;
        engine.attempt(`instances: ${running.kind} onTick`, () => {
          running.spec.onTick?.(running);
        });
      }
      // What was made and is gone already (slain, used up) is forgotten, and the rest written down.
      if (madeChanged || time % 30 < 1) {
        for (const running of open.values())
          for (const serial of running.made)
            if (!shard.being(serial) && !shard.thing(serial)) running.made.delete(serial);
        keepMade();
        madeChanged = false;
      }
      saveKept();
    });

    // Read again: each one ends, and everyone is sent back, before the new reading begins.
    // Those kept are kept as they stand, to be open again as the new reading begins.
    untilScriptsRead(() => {
      saveKept();
      for (const running of [...open.values()]) if (!running.spec.keep) running.end('interrupted');
      keepMade();
    });

    command('instance', {
      access: 'gm',
      usage: 'instance [list | leave | end <id> | out]',
      help: 'lists the instances open; "leave" takes you out of yours; "end <id>" ends one; "out" puts out whoever you click',
      run(by, args) {
        const [what, more] = [args[0]?.toLowerCase() ?? 'list', args[1]];
        if (what === 'list') {
          const all = [...open.values()];
          if (all.length === 0) return by.tell('No instance is open.');
          for (const one of all)
            by.tell(
              `${one.id}: ${one.title}, room ${one.roomNumber + 1}, ${one.members.length} in it${one.timeLeft() !== null ? `, ${Math.ceil(one.timeLeft()!)}s left` : ''}`,
            );
          return;
        }
        if (what === 'leave')
          return void (service.leave(by, 'staff') || by.tell('You are in none.'));
        if (what === 'end') {
          const running = open.get(Number(more));
          if (!running) return by.tell(`There is no instance ${more ?? '?'} open.`);
          running.end('staff');
          return by.tell(`${running.title} ${running.id} is ended.`);
        }
        if (what === 'out')
          return by.pickThen((picked) => {
            const who = picked?.being;
            if (!who || !service.leave(who, 'staff')) return by.tell('They are in none.');
            by.tell(`${who.name} is put out.`);
          }, 'Whom should be put out?');
        by.tell('Say list, leave, end <id> or out.');
      },
    });
  },
  'Instances: a private copy of a place for each party, kept in, timed, and everyone sent back as it ends.',
);
