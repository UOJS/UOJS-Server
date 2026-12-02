import assert from 'node:assert/strict';
import { ManualClock } from '@uojs/protocol';
import { createLogger } from '../../src/log.ts';
import { creature, type Being, type Creature } from '../../src/scripting/index.ts';
import { ScriptSystem } from '../../src/scripting/runtime.ts';
import { SqliteStore } from '../../src/storage/sqlite-store.ts';
import { GameLoop } from '../../src/world/game-loop.ts';
import type { MapDefinition } from '../../src/world/definitions.ts';
import { answerGump, answerTarget } from '../../src/world/interaction.ts';
import type { ItemRecord } from '../../src/world/item.ts';
import { Mobile } from '../../src/world/mobile.ts';
import { SkillUseSystem } from '../../src/world/skill-use.ts';
import { withSpells } from '../../src/world/spellbook.ts';
import { World } from '../../src/world/world.ts';
import { AfflictionSystem, CombatSystem, MagicSystem, NpcSystem, Reagent } from './engines.ts';
import { withGame } from './game.ts';
import { TEST_MAPS } from './terrain.ts';

/**
 * A whole game assembled by hand on the flat test map, with a clock the test
 * turns: every one of the game's scripts, people with packs, spellbooks and
 * reagents, and ways to speak, pick and cast as a client would.
 */
const PACK = 0x0e75,
  SPELLBOOK = 0x0efa;

/** What the pets system offers, as far as these tests ask it. */
export interface Pets {
  adopt(pet: Creature, master: Being | number): void;
  petsOf(master: Being): Being[];
  handsFull(master: Being): number;
  loyalty(creature: Being): number | undefined;
  mood(creature: Being): string | undefined;
}

/** Those told of every packet any scene's client is sent, as it is sent (the window goldens, window-goldens.ts). */
export const sentPackets = new Set<(packet: Uint8Array, to: Mobile) => void>();

/**
 * A scene, which can also be begun afresh as the shard is by a restart: `restart()` saves the
 * world as the server saves it, and hands back a new scene read from that save, the old one
 * stopped. In the new one the game's clock (`engine.now()`) runs on from where it stood, every
 * timer is gone, nobody is in the game, and every script is started again; what is saved is
 * there: things, characters, creatures (but those made `passing`), corpses, houses, spawners, the
 * era and what each system keeps in its `store`. The kinds a test built in are built in again. A character is brought back into the game with
 * `enter(serial)`. The world's own clock (`engine.wallClock()`, `Date.now`) runs on, as it does
 * while a server is down: a test that wants time to have passed moves it itself. What a script
 * file keeps outside its kinds (a table at the top of the file) is the one thing a true restart
 * clears that this does not, the file being read only once by a test.
 */
export type Scene = ReturnType<typeof build> & { restart(): Scene };

export function scene(maps: readonly MapDefinition[] = TEST_MAPS): Scene {
  return restartable(build(maps), maps, undefined);
}

function restartable(
  made: ReturnType<typeof build>,
  maps: readonly MapDefinition[],
  kept: SqliteStore | undefined,
): Scene {
  return Object.assign(made, {
    restart(): Scene {
      const { world, loop } = made;
      // Where those in the game stand is written with them, as a save writes it.
      for (const mobile of world.players) world.changes.character(mobile.serial);
      // And every creature as it stands, as the server's last save as it stops writes them.
      world.creatureKeeper?.check(true);
      // The first save writes all there is (nothing of a scene has been saved before); later ones what has changed since.
      const store = kept ?? SqliteStore.open(':memory:');
      store.flush(world);
      assert.deepEqual(store.problems, [], 'the world could not all be saved');
      loop.stop();
      // The kinds built in are the server's own, there again as it starts: a test's own among them.
      return restartable(build(maps, store, made.scripts.builtins), maps, store);
    },
  });
}

function build(
  maps: readonly MapDefinition[],
  saved?: SqliteStore,
  builtins: readonly Parameters<ScriptSystem['builtin']>[0][] = [],
) {
  const clock = new ManualClock();
  const world = new World(maps);
  // A world that was saved is read back before anything is made of it, as the server reads its own when it starts.
  saved?.load(world);
  // The game's clock runs on from where it stood at the save.
  const loop = new GameLoop(
    clock,
    50,
    (error) => {
      throw error;
    },
    world.savedClockMs,
  );
  loop.onTick(() => world.trades.validate());
  const npcs = new NpcSystem(world, loop);
  const combat = new CombatSystem(world, loop, npcs);
  npcs.combat = combat;
  const afflictions = new AfflictionSystem(world, loop, combat);
  const magic = new MagicSystem(world, loop, combat, afflictions);
  const skills = new SkillUseSystem(world, loop);
  const scripts = new ScriptSystem({
    world,
    loop,
    npcs,
    combat,
    afflictions,
    log: createLogger('silent'),
    teleport: (mobile, to) => world.relocate(mobile, to),
  });
  npcs.scripts = scripts;
  withGame(scripts);
  // A beast that takes a real tamer, which none of the server's own few does.
  scripts.builtin(
    creature('nightmare', {
      name: 'a nightmare',
      bodies: [116],
      hits: [200, 200],
      damage: [10, 12],
      wrestling: 80,
      taming: 95.1,
      petSlots: 2,
    }),
  );
  // Those a test added to the scene before (not the ones every scene has, made afresh above).
  const had = new Set(scripts.builtins.map((kind) => `${kind.made}:${kind.key}`));
  for (const kind of builtins) if (!had.has(`${kind.made}:${kind.key}`)) scripts.builtin(kind);
  scripts.attach({ skills });
  void scripts.load(null);
  world.arrived = (mobile) => scripts.stepped(mobile);
  loop.start();
  const events: { type: string; data: Record<string, unknown> }[] = [];
  world.events.subscribe((event) => void events.push({ type: event.type, data: event.data }));
  const sent = new Map<Mobile, Buffer[]>();
  const told = (mobile: Mobile): string[] =>
    (sent.get(mobile) ?? [])
      .filter((p) => p[0] === 0x1c)
      .map((p) => p.subarray(44, p.length - 1).toString('latin1'));
  /** The client's own words someone has been told, by number (0xC1). */
  const clilocs = (mobile: Mobile): number[] =>
    (sent.get(mobile) ?? []).filter((p) => p[0] === 0xc1).map((p) => p.readUInt32BE(14));
  const pets = (): Pets => world.services.get('pets') as unknown as Pets;
  /** Gives a mobile a client that keeps what it is sent. */
  const connect = (mobile: Mobile): void => {
    const packets: Buffer[] = [];
    sent.set(mobile, packets);
    mobile.client = {
      version: undefined,
      send: (packet) => {
        packets.push(packet);
        for (const told of sentPackets) told(packet, mobile);
      },
    };
  };
  return {
    clock,
    world,
    loop,
    npcs,
    combat,
    magic,
    skills,
    scripts,
    events,
    told,
    clilocs,
    pets,
    /** The packets of a kind a mobile's client has been sent. */
    packets: (mobile: Mobile, id: number): Buffer[] =>
      (sent.get(mobile) ?? []).filter((p) => p[0] === id),
    person(
      serial: number,
      name: string,
      x: number,
      y: number,
      skillSet: Record<number, number> = {},
    ): Mobile {
      const record = {
        serial,
        name,
        female: false,
        body: 400,
        hue: 0,
        map: 0,
        x,
        y,
        z: 0,
        direction: 0,
        str: 60,
        dex: 50,
        int: 100,
        skills: Object.fromEntries(
          Object.entries(skillSet).map(([id, points]) => [id, points * 10]),
        ),
      };
      world.addCharacter(record);
      const mobile = new Mobile(record);
      connect(mobile);
      world.add(mobile);
      const pack = world.items.create(PACK, { kind: 'equipped', parent: serial, layer: 21 });
      const book = world.items.create(SPELLBOOK, {
        kind: 'container',
        parent: pack.serial,
        x: 1,
        y: 1,
      });
      world.items.setData(book, withSpells((1n << 64n) - 1n));
      for (const reagent of Object.values(Reagent))
        world.items.create(reagent, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 10);
      return mobile;
    },
    /**
     * Brings a character the world has kept back into the game, as logging in does: after a
     * `restart()`, or for one who had left. They have what was saved with them, the systems are told
     * a player has entered (`onLogin`), and the regions they stand in are told.
     */
    enter(serial: number): Mobile {
      const record = world.characters.get(serial);
      assert.ok(record, `the world keeps no character 0x${serial.toString(16)}`);
      assert.ok(!world.mobiles.has(serial), `${record.name} is in the world already`);
      const mobile = new Mobile(record);
      connect(mobile);
      world.add(mobile);
      world.events.emit('player.enter', { serial, name: mobile.name, account: '' });
      scripts.moved(mobile);
      return mobile;
    },
    give(mobile: Mobile, graphic: number, amount = 1): ItemRecord {
      const pack = world.items.equippedOn(mobile.serial, 21);
      assert.ok(pack);
      return world.items.create(
        graphic,
        { kind: 'container', parent: pack.serial, x: 5, y: 5 },
        amount,
      );
    },
    /** Says something aloud, as the client would. */
    say: (mobile: Mobile, text: string): void => scripts.heard(mobile, text),
    /** Presses a button on a window a mobile has open (0 closes it). */
    answer: (mobile: Mobile, serial: number, typeId: number, button: number): void =>
      answerGump(mobile, serial, typeId, { button, switches: [], text: new Map() }),
    /** Answers the cursor a mobile has been handed. */
    pick(mobile: Mobile, at: Mobile | ItemRecord | { x: number; y: number }): void {
      const request = mobile.targetRequest;
      assert.ok(request, `${mobile.name} has no cursor to answer`);
      answerTarget(
        mobile,
        request.id,
        false,
        'serial' in at
          ? { serial: at.serial, x: 0, y: 0, z: 0 }
          : { serial: 0, x: at.x, y: at.y, z: 0 },
      );
    },
    /** Casts a spell and, once the words are said, aims it. */
    cast(
      caster: Mobile,
      spell: number,
      at?: Mobile | ItemRecord | { x: number; y: number },
    ): string[] {
      const before = told(caster).length;
      clock.advance(800);
      caster.mana = caster.manaMax;
      magic.cast(caster, spell);
      // Aimed the moment the cursor comes up, as a quick hand would: a blow meanwhile takes the cursor away.
      for (let waited = 0; waited < 2600 && !(at && caster.targetRequest); waited += 50)
        clock.advance(50);
      if (at && caster.targetRequest) this.pick(caster, at);
      return told(caster).slice(before);
    },
    creatureNear(mobile: Mobile, range = 3): Mobile | undefined {
      return world.mobilesInRange(mobile.map, mobile.x, mobile.y, range).find((other) => other.npc);
    },
  };
}

/** Runs with dice that always roll the same. */
export function withLuck<T>(roll: number, run: () => T): T {
  const real = Math.random;
  Math.random = () => roll;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}
