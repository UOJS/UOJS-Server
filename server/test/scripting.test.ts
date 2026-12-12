import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { createLogger } from '../src/log.ts';
import { UoServer } from '../src/server.ts';
import {
  creature,
  fireBreath,
  item,
  poisonBite,
  regenerate,
  skill,
  spell,
  summon,
  system,
  type Being,
  type Creature,
  type CreatureScript,
  type Picked,
  type Canvas,
  type SystemTools,
} from '../src/scripting/index.ts';
import { systemMessage } from '../src/network/outgoing/world.ts';
import { trackGroundTime } from '../src/world/decay.ts';

const DECAY_MS = 60 * 60_000;
import { MagicSystem } from './support/engines.ts';
import { SkillUseSystem } from '../src/world/skill-use.ts';
import { answerGump, answerTarget } from '../src/world/interaction.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { ScriptSystem, canvasLayout } from '../src/scripting/runtime.ts';
import { AfflictionSystem } from './support/engines.ts';
import { CombatSystem } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { drop, equip, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { Mobile } from '../src/world/mobile.ts';
import { graphicNamed, nameOfGraphic } from '../src/world/item-names.ts';
import { NpcSystem } from './support/engines.ts';
import { TradeSystem } from './support/engines.ts';
import { GAME, GAME_DIR, inBestiary, withGame } from './support/game.ts';
import { loadEngine } from '../src/engines.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, testTerrain, writeClientData } from './support/terrain.ts';

const PACK = 0x0e75,
  GOLD = 0x0eed,
  DAGGER = 0x0f52,
  CORPSE = 0x2006,
  FENCING = 42;
/** Where the examples that come with the server are. */
const EXAMPLES = join(import.meta.dirname, '..', 'scripts', 'examples');

interface Scene {
  clock: ManualClock;
  loop: GameLoop;
  /** The log the scripts write to: silent, unless a test puts something in its place to listen. */
  log: ReturnType<typeof createLogger>;
  world: World;
  npcs: NpcSystem;
  combat: CombatSystem;
  afflictions: AfflictionSystem;
  scripts: ScriptSystem;
  /** A player with a pack and a client, so that creatures near them are awake. */
  player(serial: number, x: number, y: number, skills?: Record<number, number>): Mobile;
  told(mobile: Mobile): string[];
  /** What was said aloud in a mobile's hearing. */
  heard(mobile: Mobile): string[];
  give(mobile: Mobile, what: string | number, amount?: number): ItemRecord;
}

function scene(): Scene {
  const clock = new ManualClock();
  const world = new World(TEST_MAPS);
  const loop = new GameLoop(clock, 50, (error) => {
    throw error;
  });
  const npcs = new NpcSystem(world, loop);
  const combat = new CombatSystem(world, loop, npcs);
  npcs.combat = combat;
  const afflictions = new AfflictionSystem(world, loop, combat);
  const log = createLogger('silent');
  const scripts = new ScriptSystem({
    world,
    loop,
    npcs,
    combat,
    afflictions,
    log,
    teleport: (mobile, to) => world.relocate(mobile, to),
  });
  npcs.scripts = scripts;
  // The fight, its era's numbers, and how creatures think are three of the game's scripts, and every scene here has them.
  for (const kind of GAME)
    if (
      kind.made === 'system' &&
      (kind.key === 'combat' || kind.key === 'combat-rules' || kind.key === 'creatures')
    )
      scripts.builtin(kind);
  // Players in these scenes do not hit back: what is measured is what the scripts do, not what a fist adds to it.
  const attack = combat.attack.bind(combat);
  combat.attack = (attacker, target) =>
    attacker.npc || attacker.warMode ? attack(attacker, target) : false;
  loop.start();
  clock.advance(5000);
  const sent = new Map<Mobile, Buffer[]>();
  return {
    clock,
    loop,
    world,
    npcs,
    combat,
    afflictions,
    scripts,
    log,
    player(serial, x, y, skills = {}) {
      const record = {
        serial,
        name: `P${serial}`,
        female: false,
        body: 400,
        hue: 0,
        map: 0,
        x,
        y,
        z: 0,
        direction: 0,
        str: 100,
        dex: 50,
        int: 50,
        skills: Object.fromEntries(Object.entries(skills).map(([id, points]) => [id, points * 10])),
      };
      world.addCharacter(record);
      const mobile = new Mobile(record);
      const mine: Buffer[] = [];
      sent.set(mobile, mine);
      mobile.client = { version: undefined, send: (packet) => void mine.push(packet) };
      world.add(mobile);
      world.items.create(PACK, { kind: 'equipped', parent: serial, layer: 21 });
      return mobile;
    },
    told: (mobile) =>
      (sent.get(mobile) ?? [])
        .filter((p) => p[0] === 0x1c)
        .map((p) => p.subarray(44, p.length - 1).toString('latin1')),
    heard: (mobile) =>
      (sent.get(mobile) ?? [])
        .filter((p) => p[0] === 0xae)
        .map((p) =>
          Buffer.from(p.subarray(48, p.length - 2))
            .swap16()
            .toString('utf16le'),
        ),
    give(mobile, what, amount = 1) {
      const pack = world.items.equippedOn(mobile.serial, 21);
      assert.ok(pack);
      const made = scripts.createItem(
        what,
        { kind: 'container', parent: pack.serial, x: 1, y: 1 },
        amount,
      );
      assert.ok(made, `could not make ${String(what)}`);
      return made;
    },
  };
}

/** Poison, paralysis and the like are one of the game's scripts, which the handles ask: a scene that poisons anyone needs it. */
function withAfflictions(s: Scene): Scene {
  for (const kind of GAME)
    if (kind.made === 'system' && kind.key === 'afflictions') s.scripts.builtin(kind);
  return s;
}

/** The casting of spells is one of the game's scripts, and so is what spells leave on people: a scene where anything is cast needs both. */
function withMagic(s: Scene): Scene {
  for (const kind of GAME)
    if (
      kind.made === 'system' &&
      (kind.key === 'magic' || kind.key === 'magic-rules' || kind.key === 'afflictions')
    )
      s.scripts.builtin(kind);
  return s;
}

/** A script as it is listed, without what the panel manages it by: how it is named for its settings and for switching it, and the settings themselves. */
function bare<T extends object>(listed: T): Omit<T, 'ref' | 'script' | 'settings'> {
  const {
    ref: _ref,
    script: _script,
    settings: _settings,
    ...rest
  } = listed as T & { ref?: unknown; script?: unknown; settings?: unknown };
  return rest;
}

/** Shops and the bank are one of the game's scripts: a scene with a shopkeeper in it needs it. */
function withTrade(s: Scene): Scene {
  for (const kind of GAME)
    if (kind.made === 'system' && kind.key === 'trade') s.scripts.builtin(kind);
  return s;
}

/** Runs with dice that always roll the same. */
function withLuck<T>(roll: number, run: () => T): T {
  const real = Math.random;
  Math.random = () => roll;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

/** A plain target for tests: stands still, hits for exactly five, never goes looking for a fight. */
const DUMMY: CreatureScript = {
  name: 'a dummy',
  bodies: [1],
  hits: [100, 100],
  damage: [10, 10],
  swingSeconds: 2,
  wrestling: 100,
};

describe('creature scripts in simulated time', () => {
  test('a script is told of its creature being born, thinking, noticing, hearing and being used', async () => {
    const s = scene();
    const log: string[] = [];
    s.scripts.builtin(
      creature('greeter', {
        ...DUMMY,
        onSpawn: (self) => void log.push(`born as ${self.kind} at ${self.x},${self.y}`),
        onThink: (self) => void (self.data['thoughts'] = Number(self.data['thoughts'] ?? 0) + 1),
        onNotice: (self, who) => self.say(`Well met, ${who.name}.`),
        onSpeech: (self, speaker, text) =>
          void (/hello/i.test(text) && self.say(`Hello yourself, ${speaker.name}.`)),
        onUse: (self, by) => self.emote(`bows to ${by.name}`),
      }),
    );
    await s.scripts.load(null);
    const greeter = s.npcs.spawn('greeter', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(greeter);
    assert.deepEqual(log, ['born as greeter at 30,30']);
    assert.equal(greeter.name, 'a dummy');

    // Nobody near: a creature does not think, and so neither does its script.
    s.clock.advance(20_000);
    assert.equal(s.scripts.being(greeter).data['thoughts'], undefined);

    const visitor = s.player(1, 31, 30);
    s.clock.advance(10_000);
    assert.ok(Number(s.scripts.being(greeter).data['thoughts']) >= 2);
    // Noticed once, and not again for half a minute.
    assert.deepEqual(s.heard(visitor), ['Well met, P1.']);
    s.clock.advance(31_000);
    assert.equal(s.heard(visitor).filter((line) => line === 'Well met, P1.').length, 2);

    s.scripts.heard(visitor, 'good morrow');
    s.scripts.heard(visitor, 'Hello there');
    assert.equal(s.heard(visitor).at(-1), 'Hello yourself, P1.');

    assert.equal(s.scripts.usedCreature(visitor, greeter), true);
    assert.equal(s.heard(visitor).at(-1), '*bows to P1*');
    // From across the map it is not used, and a creature with no script has nothing to say.
    s.world.relocate(visitor, { x: 40, y: 30, z: 0 });
    assert.equal(s.scripts.usedCreature(visitor, greeter), false);
    const cow = s.npcs.spawn('cow', { map: 0, x: 40, y: 31, z: 0 });
    assert.ok(cow);
    assert.equal(s.scripts.usedCreature(visitor, cow), false);
  });

  test('a script has its say in a fight: whether to swing, how hard a blow lands, being hurt and dying', async () => {
    const s = scene();
    const log: string[] = [];
    let swings = true;
    s.scripts.builtin(item('test blade', { name: 'a test blade', graphic: DAGGER }));
    s.scripts.builtin(
      creature('brute', {
        ...DUMMY,
        gold: [7, 7],
        loot: [
          { item: GOLD, amount: [3, 3] },
          { item: 'test blade' },
          { item: 'test blade', chance: 0 },
          { item: 'no such thing' },
        ],
        onSwing: () => swings,
        // Whatever the dice and the armour made of it, the blow lands for exactly four.
        onHit: (_self, target, damage) => (log.push(`hit ${target.name} for ${damage}`), 4),
        onHurt: (self, by, amount) =>
          void log.push(`hurt ${amount} by ${by?.name ?? 'nobody'}, ${self.hits} left`),
        onDeath: (self, killer, corpse) =>
          void log.push(
            `died to ${killer?.name ?? 'nobody'}, corpse ${corpse ? 'there' : 'missing'}`,
          ),
      }),
    );
    await s.scripts.load(null);
    // What is measured is what scripts make of a blow, so creatures have their scripts' own hit points, not the pre-AOS five thirds.
    s.scripts.setSetting('system:creatures', 'preAosHitPoints', false);
    const victim = s.player(1, 31, 30);
    const brute = s.npcs.spawn('brute', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(brute);

    swings = false;
    withLuck(0, () => {
      s.combat.attack(brute, victim);
      s.clock.advance(100);
    });
    assert.equal(victim.hits, victim.hitsMax, 'it swung though its script said not to');

    swings = true;
    withLuck(0, () => s.clock.advance(2100));
    assert.equal(victim.hits, victim.hitsMax - 4);
    assert.match(log[0] ?? '', /^hit P1 for \d+$/);

    s.combat.stop(brute);
    s.combat.stop(victim);
    log.length = 0;
    s.combat.damage(brute, 30, victim);
    assert.deepEqual(log, ['hurt 30 by P1, 70 left']);
    s.combat.kill(brute, victim);
    assert.equal(log.at(-1), 'died to P1, corpse there');

    // What it leaves: its gold as ever, and what its script lists. A thing that does not exist is a fault in the script, said once.
    const corpse = s.world.items.at(0, 30, 30).find((thing) => thing.itemId === CORPSE);
    assert.ok(corpse);
    const left = s.world.items
      .childrenOf(corpse.serial)
      .map((thing) => [thing.itemId, thing.amount, thing.data?.kind ?? null]);
    assert.deepEqual(
      left.sort(),
      [
        [GOLD, 3, null],
        [GOLD, 7, null],
        [DAGGER, 1, 'test blade'],
      ].sort(),
    );
    assert.deepEqual(
      s.scripts.errors.map((e) => e.message),
      ['there is no item called "no such thing"'],
    );
  });

  test('abilities: fire from a distance, poison in a bite, mending, and calling for help when half dead', async () => {
    const s = withAfflictions(scene());
    s.scripts.builtin(creature('helper', { ...DUMMY, name: 'a helper' }));
    s.scripts.builtin(
      creature('drake', {
        ...DUMMY,
        aggroRange: 10,
        abilities: [
          fireBreath({ every: 10, damage: [20, 20], range: 8 }),
          poisonBite({ chance: 1, level: 2 }),
          regenerate({ every: 5, amount: [10, 10] }),
          summon('helper', { below: 0.5, count: 2, says: 'To me!' }),
        ],
      }),
    );
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.describeCreature('drake'), {
      scripted: true,
      abilities: ['fire breath', 'poison bite', 'regenerates', 'summons helper'],
    });
    assert.deepEqual(s.scripts.describeCreature('cow'), { scripted: false, abilities: [] });

    const victim = s.player(1, 36, 30);
    const drake = s.npcs.spawn('drake', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(drake);
    // It sees its prey six tiles off, goes for them, and breathes on the way: 20, no more, until ten seconds have passed.
    victim.hitsMax = victim.hits = 1000;
    s.clock.advance(6000);
    assert.equal(drake.combatant, victim);
    s.clock.advance(1000);
    const burnt = victim.hitsMax - victim.hits;
    assert.ok(burnt >= 20, `only ${burnt} lost to the fire`);

    // Its bite poisons, at the strength asked for.
    s.clock.advance(8000);
    assert.equal(victim.poison?.level, 2);

    // Hurt, it mends ten at a time; and at half its health it calls two helpers, once, who join the fight.
    s.combat.damage(drake, 30, victim);
    const before = drake.hits;
    s.clock.advance(6000);
    assert.ok(drake.hits >= before + 10);
    s.combat.damage(drake, drake.hits - 40, victim);
    const helpers = [...s.npcs.npcs].filter((m) => m.npc?.kind === 'helper');
    assert.equal(helpers.length, 2);
    assert.ok(helpers.every((helper) => helper.combatant === victim));
    assert.ok(s.heard(victim).includes('To me!'));
    s.combat.damage(drake, 5, victim);
    assert.equal(
      [...s.npcs.npcs].filter((m) => m.npc?.kind === 'helper').length,
      2,
      'called for help twice',
    );
  });

  test('a script that throws is caught, said once, and stops nothing', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('broken', {
        ...DUMMY,
        aggroRange: 5,
        onThink() {
          throw new Error('I have no idea what I am doing');
        },
      }),
    );
    await s.scripts.load(null);
    const victim = s.player(1, 31, 30);
    const broken = s.npcs.spawn('broken', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(broken);
    s.clock.advance(10_000);
    // It went on being a creature: it found its prey and hurt them.
    assert.equal(broken.combatant, victim);
    assert.ok(victim.hits < victim.hitsMax);
    assert.ok(s.scripts.errors.length >= 2);
    assert.deepEqual(
      [s.scripts.errors[0]?.where, s.scripts.errors[0]?.message],
      ['creature broken, onThink', 'I have no idea what I am doing'],
    );
    // Each one is kept, but the log and the event stream are told of the fault once a minute, not four times a second.
    assert.equal(
      s.world.events.since(0).filter((event) => event.type === 'script.error').length,
      1,
    );
  });

  test('a script that fails after a wait is caught too, and the boss fights on', async () => {
    // Left uncaught, such a failure would end the shard's process, and drop every player.
    const uncaught: unknown[] = [];
    const listen = (reason: unknown): void => void uncaught.push(reason);
    process.on('unhandledRejection', listen);
    try {
      const s = scene();
      s.scripts.builtin(
        creature('boss', {
          ...DUMMY,
          aggroRange: 5,
          abilities: [
            {
              name: 'slow curse',
              think: async () => {
                await Promise.resolve();
                throw new Error('the curse went wrong');
              },
            },
          ],
          onSpawn(self) {
            self.after(1, async () => {
              await Promise.resolve();
              throw new Error('the timer went wrong');
            });
          },
        }),
      );
      await s.scripts.load(null);
      const victim = s.player(1, 31, 30);
      const boss = s.npcs.spawn('boss', { map: 0, x: 30, y: 30, z: 0 }, 0);
      assert.ok(boss);
      s.clock.advance(10_000);
      await new Promise((settled) => setImmediate(settled));

      assert.deepEqual(uncaught, [], 'a failure left for the process');
      // It went on fighting with the rest of what it is.
      assert.equal(boss.combatant, victim);
      assert.ok(victim.hits < victim.hitsMax);
      const said = new Set(s.scripts.errors.map((e) => `${e.where}: ${e.message}`));
      assert.ok(said.has('creature boss, slow curse: the curse went wrong'), [...said].join('\n'));
      assert.ok(said.has('creature boss, a timer: the timer went wrong'), [...said].join('\n'));
    } finally {
      process.off('unhandledRejection', listen);
    }
  });

  test('the handles do what they say: harm, help, moving, making and timing', async () => {
    const s = withAfflictions(scene());
    let self: Creature | undefined;
    s.scripts.builtin(creature('helper', { ...DUMMY, name: 'a helper' }));
    s.scripts.builtin(creature('adept', { ...DUMMY, onSpawn: (me) => void (self = me) }));
    await s.scripts.load(null);
    const friend = s.player(1, 32, 30);
    const staff = s.player(2, 33, 30);
    staff.accessLevel = 2;
    const mobile = s.npcs.spawn('adept', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(mobile && self);
    const [near, far] = self.nearby(5);
    assert.ok(near && far);
    assert.deepEqual(
      [
        near.name,
        near.isPlayer,
        near.isStaff,
        far.isStaff,
        self.distanceTo(near),
        near.is(far),
        near.is(s.scripts.being(friend)),
      ],
      ['P1', true, false, true, 2, false, true],
    );
    assert.deepEqual(
      self.prey(5).map((being: Being) => being.name),
      ['P1'],
      'staff are not prey',
    );

    near.damage(30, self);
    assert.equal(friend.hits, friend.hitsMax - 30);
    near.heal(10);
    assert.equal(friend.hits, friend.hitsMax - 20);
    assert.equal(near.poison(1, self), true);
    assert.equal(near.poisoned, true);
    assert.equal(near.cure(), true);
    assert.equal(near.drainMana(20), 20);
    assert.equal(friend.mana, 30);
    assert.equal(near.drainMana(100), 30);
    friend.stam = 10;
    near.refresh(15);
    assert.equal(friend.stam, 25);
    near.paralyze(2);
    assert.equal(friend.paralyzed, true);
    s.clock.advance(2100);
    assert.equal(friend.paralyzed, false);
    near.tell('A word in your ear.');
    assert.equal(s.told(friend).at(-1), 'A word in your ear.');

    assert.equal(near.moveTo({ x: 40, y: 40 }), true);
    assert.deepEqual([friend.x, friend.y], [40, 40]);
    assert.equal(self.moveTo({ x: 5000, y: 5 }), false, 'off the map');

    const coins = near.give(GOLD, 25);
    assert.deepEqual([coins?.amount, coins?.holder?.name, coins?.name], [25, 'P1', '']);
    assert.equal(near.give('no such thing'), undefined);
    const dropped = self.drop(GOLD, 5);
    // Wherever it has wandered to by now.
    assert.deepEqual(dropped?.spot, { x: self.x, y: self.y, z: 0 });

    const helpers = self.spawn('helper', { count: 3 });
    assert.equal(helpers.length, 3);
    assert.ok(
      helpers.every(
        (helper) =>
          helper.kind === 'helper' &&
          self?.distanceTo(helper) !== undefined &&
          self.distanceTo(helper) <= 1,
      ),
    );
    assert.deepEqual(self.spawn('no such creature'), []);

    assert.deepEqual([self.ready('roar', 10), self.ready('roar', 10)], [true, false]);
    s.clock.advance(10_000);
    assert.equal(self.ready('roar', 10), true);

    let rang = 0;
    self.after(2, () => void rang++);
    s.clock.advance(1900);
    assert.equal(rang, 0);
    s.clock.advance(200);
    assert.equal(rang, 1);
    // A timer does not outlive the creature that set it.
    self.after(2, () => void rang++);
    self.remove();
    s.clock.advance(3000);
    assert.equal(rang, 1);
    assert.equal(s.npcs.npcs.has(mobile), false);
  });

  test('a way round a wall: to someone, or to a tile, to stand beside it; none when too far', () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    // The test map's wall runs from (20,30) to (20,38); the two stand either side of its middle.
    const walker = s.scripts.being(s.player(1, 18, 34));
    const other = s.scripts.being(s.player(2, 23, 34));
    const ends = (path: number[] | undefined): { x: number; y: number } => {
      assert.ok(path, 'a way is found');
      let at = { map: 0, x: 18, y: 34, z: 0 };
      for (const direction of path) {
        const step = s.world.tryStep(at, direction);
        assert.ok(step, `step ${direction} from ${at.x},${at.y} is blocked`);
        at = { map: 0, ...step };
      }
      return at;
    };
    const near = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
      Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
    assert.ok(near(ends(walker.pathTo(other)), other));
    // A tile, with nobody on it: the wall's own far side.
    const tile = { x: 21, y: 34 };
    const path = walker.pathTo(tile);
    assert.ok(path && path.length >= 5, 'round the wall, not through it');
    assert.ok(near(ends(path), tile));
    assert.deepEqual(walker.pathTo({ x: 19, y: 35 }), [], 'beside it already');
    assert.equal(walker.pathTo({ x: 60, y: 60 }), undefined, 'too far');
  });
});

describe('item scripts in simulated time', () => {
  test('a kind has its own numbers as a weapon, and its say when it lands', async () => {
    const s = scene();
    s.scripts.builtin(
      item('thorn', {
        name: 'a thorn',
        graphic: DAGGER,
        hue: 0x44,
        weapon: { skill: 'Fencing', damage: [20, 20], speed: 40, strength: 60 },
        onHit: (_thing, wielder, target, damage) => (
          wielder.tell(`It bites ${target.name}.`),
          damage + 7
        ),
      }),
    );
    await s.scripts.load(null);
    const fighter = s.player(1, 30, 30, { [FENCING]: 100 });
    const victim = s.player(2, 31, 30);
    fighter.warMode = true;
    const plain = s.give(fighter, DAGGER);
    const thorn = s.give(fighter, 'thorn');
    assert.deepEqual(
      [thorn.itemId, thorn.hue, thorn.data],
      [DAGGER, 0x44, { kind: 'thorn', name: 'a thorn' }],
    );
    // The same graphic, and two different weapons.
    assert.deepEqual(s.world.weaponOf(plain)?.damage, [3, 15]);
    assert.deepEqual(
      [
        s.world.weaponOf(thorn)?.damage,
        s.world.weaponOf(thorn)?.speed,
        s.world.weaponOf(thorn)?.strength,
        s.world.weaponOf(thorn)?.action,
      ],
      [[20, 20], 40, 60, 10],
    );

    s.world.items.move(thorn, { kind: 'equipped', parent: fighter.serial, layer: 1 });
    s.clock.advance(5000);
    withLuck(0, () => {
      s.combat.attack(fighter, victim);
      s.clock.advance(100);
    });
    // Twenty, less half for no Tactics, a fifth more for strength 100: 12, halved against a player, and seven on top.
    assert.equal(victim.hits, victim.hitsMax - 13);
    assert.deepEqual(s.told(fighter), ['It bites P2.']);

    // Too weak for it: the kind's strength is what is asked for, not the plain dagger's.
    const weak = s.player(3, 35, 35);
    weak.str = 30;
    const other = s.give(weak, 'thorn');
    assert.equal(lift(s.world, weak, other.serial, 1), undefined);
    equip(s.world, weak, other.serial, 1, weak.serial);
    assert.equal(other.place.kind, 'container');
  });

  test('using, wearing, stepping on, and remembering', async () => {
    const s = scene();
    const log: string[] = [];
    s.scripts.builtin(
      item('tonic', {
        name: 'a tonic',
        graphic: 0x0f0c,
        onUse(thing, by) {
          const sips = Number(thing.data['sips'] ?? 2);
          by.heal(10);
          thing.set('sips', sips - 1);
          thing.rename(`a tonic (${sips - 1} left)`);
          if (sips - 1 === 0) thing.remove();
        },
      }),
    );
    s.scripts.builtin(
      item('band', {
        graphic: 0x108a,
        onEquip: (_t, by) => void log.push(`on ${by.name}`),
        onUnequip: (_t, by) => void log.push(`off ${by.name}`),
      }),
    );
    s.scripts.builtin(
      item('snare', {
        graphic: 0x1125,
        onStep: (thing, who) => (log.push(`${who.name} stepped`), thing.remove()),
      }),
    );
    // Every coin there is, however it was made, is of this kind.
    s.scripts.builtin(
      item('coin', {
        graphic: GOLD,
        everyOne: true,
        onUse: (thing, by) => by.tell(`You count ${thing.amount}.`),
      }),
    );
    await s.scripts.load(null);
    const user = s.player(1, 30, 30);
    const stranger = s.player(2, 40, 40);
    s.combat.setHits(user, 50);

    const tonic = s.give(user, 'tonic');
    assert.equal(s.scripts.use(user, tonic), true);
    assert.equal(user.hits, 60);
    assert.deepEqual(tonic.data, { kind: 'tonic', name: 'a tonic (1 left)', props: { sips: 1 } });
    // Out of reach it is refused, and the dead use nothing.
    assert.equal(s.scripts.use(stranger, tonic), true);
    assert.equal(s.told(stranger).at(-1), 'That is too far away.');
    assert.equal(user.hits, 60);
    assert.equal(s.scripts.use(user, tonic), true);
    assert.equal(s.world.items.get(tonic.serial), undefined, 'the empty tonic is still there');

    const coins = s.world.items.create(
      GOLD,
      {
        kind: 'container',
        parent: s.world.items.equippedOn(user.serial, 21)?.serial ?? 0,
        x: 1,
        y: 1,
      },
      40,
    );
    assert.equal(s.scripts.thing(coins).kind, 'coin');
    assert.equal(s.scripts.use(user, coins), true);
    assert.equal(s.told(user).at(-1), 'You count 40.');
    // Something of no scripted kind is not the scripts' to use.
    assert.equal(s.scripts.use(user, s.give(user, DAGGER)), false);

    const band = s.give(user, 'band');
    assert.equal(lift(s.world, user, band.serial, 1), undefined);
    equip(s.world, user, band.serial, 8, user.serial);
    assert.equal(band.place.kind, 'equipped');
    assert.equal(lift(s.world, user, band.serial, 1), undefined);
    assert.deepEqual(log, ['on P1', 'off P1']);

    const snare = s.scripts.createItem('snare', { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    assert.ok(snare);
    s.scripts.stepped(user);
    s.world.relocate(user, { x: 31, y: 30, z: 0 });
    s.scripts.stepped(user);
    assert.equal(log.at(-1), 'P1 stepped');
    assert.equal(s.world.items.get(snare.serial), undefined);

    // Things that stack are one pile; things that do not are made one by one, at most twenty.
    assert.equal(s.give(user, GOLD, 500).amount, 500);
    const before = s.world.items.size;
    s.give(user, 'band', 50);
    assert.equal(s.world.items.size, before + 20);
  });
});

describe('what scripts ask of each other and of what is dropped or looked at', () => {
  test('a creature can be told to do something; an item can take what is dropped on it, and say what it is', async () => {
    const s = scene();
    const log: string[] = [];
    s.scripts.builtin(
      creature('hound', {
        ...DUMMY,
        name: 'a hound',
        onOrder: (self, what, about) =>
          void log.push(`${self.name} told to ${what} ${about?.name ?? 'nobody'}`),
      }),
    );
    // A font takes coins, one at a time, and will have nothing else; it counts them and says so when looked at.
    s.scripts.builtin(
      item('font', {
        graphic: 0x0e7d,
        alsoGraphics: [0x0e7e],
        everyOne: true,
        onReceive(thing, given) {
          if (given.graphic !== GOLD) return false;
          thing.set('coins', Number(thing.data['coins'] ?? 0) + 1);
          return true;
        },
        onLook: (thing) =>
          thing.data['coins'] ? `a font holding ${String(thing.data['coins'])} coins` : undefined,
      }),
    );
    // A plain box has no say in what is dropped on it.
    s.scripts.builtin(item('plain', { graphic: 0x0e76 }));
    await s.scripts.load(null);

    const master = s.player(1, 30, 30);
    const hound = s.npcs.spawn('hound', { map: 0, x: 31, y: 30, z: 0 }, 0);
    const cow = s.npcs.spawn('cow', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(hound && cow);
    assert.equal(s.scripts.order(hound, 'fetch', master), true);
    assert.equal(s.scripts.being(hound).order('sit'), true);
    assert.deepEqual(log, ['a hound told to fetch P1', 'a hound told to sit nobody']);
    assert.equal(s.scripts.order(cow, 'fetch'), false, 'a creature with no script took an order');

    // Either graphic is a font, however the item came to be.
    const font = s.give(master, 0x0e7e);
    assert.equal(s.scripts.thing(font).kind, 'font');
    assert.equal(s.scripts.looks(font), undefined);
    const coins = s.give(master, GOLD, 3);
    const dagger = s.give(master, DAGGER);
    const dropOn = (thing: ItemRecord, onto: ItemRecord): void => {
      assert.equal(lift(s.world, master, thing.serial, thing.amount), undefined);
      drop(s.world, master, thing.serial, 0xffff, 0xffff, 0, onto.serial);
    };
    // One coin of the pile is taken and the rest go back where they were; twice more and they are gone.
    dropOn(coins, font);
    assert.deepEqual(
      [coins.amount, coins.place.kind, font.data?.props],
      [2, 'container', { coins: 1 }],
    );
    dropOn(coins, font);
    dropOn(coins, font);
    assert.equal(s.world.items.get(coins.serial), undefined);
    assert.equal(s.scripts.looks(font), 'a font holding 3 coins');
    // What it will not have goes back where it was.
    const was = dagger.place;
    dropOn(dagger, font);
    assert.deepEqual(dagger.place, was);
    assert.deepEqual(font.data?.props, { coins: 3 });
    assert.equal(s.scripts.looks(dagger), undefined);
  });

  test('the handles can kill, and show a bolt of lightning', async () => {
    const s = scene();
    let self: Creature | undefined;
    s.scripts.builtin(
      creature('judge', { ...DUMMY, name: 'a judge', onSpawn: (me) => void (self = me) }),
    );
    await s.scripts.load(null);
    const guilty = s.player(1, 31, 30);
    const judge = s.npcs.spawn('judge', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(judge && self);
    const [them] = self.nearby(3);
    assert.ok(them);
    them.lightning();
    them.slay(self);
    assert.equal(guilty.dead, true);
    assert.equal(them.dead, true);
    const death = s.world.events.since(0).find((event) => event.type === 'mobile.death');
    assert.equal((death?.data['killer'] as { name: string } | null)?.name, 'a judge');
  });
});

describe('scripted systems in simulated time', () => {
  /** Runs a system in a scene and hands back its tools, so a test can use them as the system would. */
  const withSystem = async (s: Scene, name = 'tests'): Promise<SystemTools> => {
    let tools: SystemTools | undefined;
    s.scripts.builtin(system(name, (handed) => void (tools = handed)));
    await s.scripts.load(null);
    assert.ok(tools);
    return tools;
  };
  const say = (s: Scene, who: Mobile, line: string): boolean => s.scripts.command(who, line);

  test('a system hears what happens: events, arrivals and departures, deaths and speech', async () => {
    const s = scene();
    const t = await withSystem(s);
    const log: string[] = [];
    t.on(
      'mobile.death',
      (data) => void log.push(`event: ${(data['victim'] as { name: string }).name} died`),
    );
    t.on('skill.*', (_data, type) => void log.push(`event: ${type}`));
    t.onLogin((player) => void log.push(`${player.name} arrived`));
    t.onLogout((who) => void log.push(`${who.name} left`));
    t.onDeath(
      (victim, killer) => void log.push(`${victim.name} fell to ${killer?.name ?? 'nobody'}`),
    );
    t.onSpeech((speaker, text) => void log.push(`${speaker.name} said ${text}`));

    const one = s.player(1, 30, 30);
    const two = s.player(2, 31, 30);
    s.world.events.emit('player.enter', { serial: 1, name: 'P1' });
    s.world.events.emit('player.leave', { serial: 2, name: 'P2' });
    s.world.events.emit('skill.gain', { serial: 1 });
    s.world.events.emit('vendor.bought', {});
    s.scripts.heard(one, 'hello there');
    s.combat.kill(two, one);
    assert.deepEqual(log, [
      'P1 arrived',
      'P2 left',
      'event: skill.gain',
      'P1 said hello there',
      'event: P2 died',
      'P2 fell to P1',
    ]);

    // What a system announces goes out under its own name, for webhooks and the API.
    t.shard.emit('milestone', { n: 1 });
    t.shard.emit('tests.other', {});
    assert.deepEqual(
      s.world.events
        .since(0)
        .slice(-2)
        .map((event) => event.type),
      ['tests.milestone', 'tests.other'],
    );
  });

  test('a system adds commands, for players or for staff; the server keeps its own', async () => {
    const s = scene();
    s.scripts = s.scripts;
    const t = await withSystem(s);
    const ran: string[] = [];
    t.command('wave', {
      help: 'wave at everyone',
      run: (by, args) => void ran.push(`${by.name} waved ${args.join('+')}`),
    });
    t.command('smite', {
      help: 'strike someone down',
      usage: 'smite <name>',
      access: 'gm',
      run: (by) => void ran.push(`${by.name} smote`),
    });
    t.command('oops', {
      help: 'goes wrong',
      run() {
        throw new Error('this command is broken');
      },
    });
    t.command('later', {
      help: 'goes wrong after a wait',
      run: async () => Promise.reject(new Error('broken later')),
    });
    assert.throws(
      () => t.command('wave', { help: 'again', run: () => undefined }),
      /already belongs to the system "tests"/,
    );
    assert.throws(
      () => t.command('two words', { help: '', run: () => undefined }),
      /will not do as a command/,
    );
    assert.throws(() => t.command('help', { help: '', run: () => undefined }), /the server's own/);

    const player = s.player(1, 30, 30);
    const gm = s.player(2, 31, 30);
    gm.accessLevel = 1;
    assert.equal(say(s, player, '[wave to all'), true);
    assert.equal(say(s, player, '[WAVE'), true);
    assert.deepEqual(ran, ['P1 waved to+all', 'P1 waved ']);
    // What is not theirs to use is not a command to them at all: it is something they said.
    assert.equal(say(s, player, '[smite P2'), false);
    assert.equal(say(s, gm, '[smite P1'), true);
    assert.equal(say(s, player, '[dance'), false);
    assert.equal(say(s, player, 'wave'), false, 'ordinary speech');
    // Asking for help lists what one may use, and whatever a system adds to that for them.
    t.help((by) => (by.isStaff ? ['Staff may also smile.'] : undefined));
    t.help(() => {
      throw new Error('a bad helper');
    });
    assert.equal(say(s, player, '[help'), true);
    assert.deepEqual(s.told(player), [
      '[wave - wave at everyone',
      '[oops - goes wrong',
      '[later - goes wrong after a wait',
    ]);
    assert.equal(say(s, gm, '[help'), true);
    assert.deepEqual(s.told(gm), [
      '[help - lists the commands you can use',
      '[wave - wave at everyone',
      '[smite <name> - strike someone down',
      '[oops - goes wrong',
      '[later - goes wrong after a wait',
      'Staff may also smile.',
    ]);
    assert.deepEqual(
      s.scripts
        .commandsFor((permission) => s.scripts.permissionTier(permission) === 'gm')
        .map((c) => c.usage),
      ['wave', 'smite <name>', 'oops', 'later'],
    );
    s.scripts.errors.length = 0;

    // Staff are told when there is no such command, which to a player is only something they said.
    // What staff do with a staff command is logged and announced; a player's command is nobody's business.
    assert.equal(say(s, gm, '[dance'), true);
    assert.equal(s.told(gm).at(-1), 'Unknown command "dance". Try [help.');
    assert.deepEqual(
      s.world.events
        .since(0)
        .filter((event) => event.type === 'staff.command')
        .map((event) => event.data['command']),
      ['[smite P1'],
    );

    // A command that fails, at once or after a wait, is the system's fault and nobody else's trouble.
    assert.equal(say(s, player, '[oops'), true);
    assert.equal(say(s, player, '[later'), true);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(
      s.scripts.errors.map((e) => [e.where, e.message]),
      [
        ['system tests, the command oops', 'this command is broken'],
        ['system tests, the command later', 'broken later'],
      ],
    );
  });

  test('a system keeps records, and runs on timers; reading the scripts again takes the old ones down', async () => {
    const s = scene();
    const t = await withSystem(s, 'ledger');
    assert.equal(t.store.get('count'), undefined);
    t.store.set('count', 3);
    t.store.set('names', { a: ['x', 'y'] });
    assert.deepEqual(
      [t.store.get<number>('count'), t.store.get('names'), t.store.keys()],
      [3, { a: ['x', 'y'] }, ['count', 'names']],
    );
    t.store.delete('count');
    assert.deepEqual(t.store.keys(), ['names']);
    // Marked for saving, each under its system (the game's own systems mark theirs too: the creatures' setting).
    assert.deepEqual(
      [...s.world.changes.scriptData.values()].filter((one) => one.system === 'ledger'),
      [
        { system: 'ledger', key: 'count' },
        { system: 'ledger', key: 'names' },
      ],
    );

    let ticks = 0;
    let rang = 0;
    t.every(2, () => void ticks++);
    t.after(5, () => void rang++);
    s.clock.advance(5100);
    assert.deepEqual([ticks, rang], [2, 1]);
    // Read again: the system is set up afresh, and what the old reading set going has stopped.
    await s.scripts.load(null);
    s.clock.advance(10_000);
    assert.deepEqual([ticks, rang], [2, 1]);
    // What it kept is still there for the new reading.
    const again = (s.scripts.summary().systems as { key: string; keeps: number }[]).find(
      (sys) => sys.key === 'ledger',
    );
    assert.equal(again?.keeps, 1);
  });

  test('a system marks out regions, and is told when a player crosses their edge, by foot or by magic', async () => {
    const s = scene();
    const t = await withSystem(s);
    const log: string[] = [];
    t.region(
      'the glade',
      [
        [40, 40, 5, 5],
        [50, 40, 2, 2],
      ],
      {
        onEnter: (who) => void log.push(`${who.name} in`),
        onLeave: (who) => void log.push(`${who.name} out`),
      },
    );
    assert.throws(() => t.region('nowhere', []), /covers nowhere/);
    const walker = s.player(1, 39, 42);
    const cow = s.npcs.spawn('cow', { map: 0, x: 41, y: 41, z: 0 }, 0);
    assert.ok(cow);
    const stepTo = (x: number, y: number): void => {
      s.world.relocate(walker, { x, y, z: 0 });
      s.scripts.stepped(walker);
    };
    stepTo(40, 42);
    stepTo(41, 42);
    stepTo(45, 42);
    // From one part of it straight to another is not leaving.
    s.world.relocate(walker, { x: 44, y: 44, z: 0 });
    s.scripts.moved(walker);
    s.world.relocate(walker, { x: 51, y: 41, z: 0 });
    s.scripts.moved(walker);
    s.scripts.stepped(cow);
    assert.deepEqual(log, ['P1 in', 'P1 out', 'P1 in']);
    const listed = (
      s.scripts.summary().systems as { key: string; regions: { name: string }[] }[]
    ).find((sys) => sys.key === 'tests');
    assert.deepEqual(
      listed?.regions.map((r) => r.name),
      ['the glade'],
    );
  });

  test('the world at large: who is here, finding someone, telling everyone, making things', async () => {
    const s = scene();
    const t = await withSystem(s);
    const one = s.player(1, 30, 30);
    s.player(2, 31, 30);
    s.npcs.spawn('cow', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.deepEqual(
      t.shard
        .players()
        .map((p) => p.name)
        .sort(),
      ['P1', 'P2'],
    );
    assert.deepEqual(
      [
        t.shard.find(' p2 ')?.serial,
        t.shard.find('nobody'),
        t.shard.being(1)?.name,
        t.shard.nameOf(2),
        t.shard.nameOf(99),
      ],
      [2, undefined, 'P1', 'P2', undefined],
    );
    t.shard.broadcast('Hear this.');
    assert.equal(s.told(one).at(-1), 'Hear this.');
    assert.equal(t.shard.spawn('cow', { x: 33, y: 33 })?.kind, 'cow');
    assert.equal(t.shard.spawn('unicorn', { x: 33, y: 33 }), undefined);
    assert.deepEqual(t.shard.create('gold', { x: 34, y: 34 }, 50)?.spot, { x: 34, y: 34, z: 0 });
  });

  test('a player can be asked things, pays in gold, and is remembered between visits', async () => {
    const s = scene();
    await withSystem(s);
    const mobile = s.player(1, 30, 30);
    const other = s.player(2, 31, 30);
    const player = s.scripts.being(mobile);

    // Gold: counted from the pack, taken from as many piles as it takes, and never part-taken.
    assert.equal(player.gold, 0);
    s.give(mobile, GOLD, 60);
    const second = s.world.items.create(
      GOLD,
      { kind: 'container', parent: s.world.items.equippedOn(1, 21)?.serial ?? 0, x: 9, y: 9 },
      50,
    );
    assert.equal(player.gold, 110);
    assert.equal(player.pay(500), false);
    assert.equal(player.gold, 110);
    assert.equal(player.pay(100), true);
    assert.deepEqual([player.gold, second.amount], [10, 10]);

    // What is saved is on the character's record, which is what is written to disk.
    assert.deepEqual(player.saved, {});
    player.save('title', 'the Bold');
    player.save('visits', 3);
    player.save('visits', undefined);
    assert.deepEqual(
      [player.saved, mobile.record.props],
      [{ title: 'the Bold' }, { title: 'the Bold' }],
    );
    assert.ok(s.world.changes.characters.has(1));

    // A click: on someone, on something, on the ground; or none.
    const pick = async (answer: (id: number) => void): Promise<Picked | undefined> => {
      const asked = player.pick('Pick.');
      assert.ok(mobile.targetRequest);
      answer(mobile.targetRequest.id);
      return asked;
    };
    assert.equal(
      (
        await pick((id) =>
          answerTarget(mobile, id, false, { serial: other.serial, x: 0, y: 0, z: 0 }),
        )
      )?.being?.name,
      'P2',
    );
    assert.equal(
      (
        await pick((id) =>
          answerTarget(mobile, id, false, { serial: second.serial, x: 0, y: 0, z: 0 }),
        )
      )?.thing?.amount,
      10,
    );
    assert.deepEqual(
      await pick((id) => answerTarget(mobile, id, false, { serial: 0, x: 44, y: 45, z: 0 })),
      { spot: { map: 0, x: 44, y: 45, z: 0 } },
    );
    assert.equal(
      await pick((id) => answerTarget(mobile, id, true, { serial: 0, x: 0, y: 0, z: 0 })),
      undefined,
    );
    assert.equal(s.told(mobile).filter((line) => line === 'Pick.').length, 4);

    // A question in a window, with a line to type in: answered or closed.
    const answer = (button: number, text: Record<number, string> = {}): void => {
      const [serial, open] = [...mobile.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open);
      answerGump(mobile, serial, open.typeId, {
        button,
        switches: [],
        text: new Map(Object.entries(text).map(([id, value]) => [Number(id), value])),
      });
    };
    const question = (title: string): Canvas => ({
      width: 340,
      height: 150,
      parts: [
        { x: 20, y: 14, text: title },
        { x: 24, y: 84, entry: 'name', width: 292 },
        { x: 24, y: 116, button: 'left' },
        { x: 60, y: 116, button: 'right' },
      ],
    });
    let asked = player.show(question('A fork in the road'));
    answer(2, { 1: '  Stormhold  ' });
    assert.deepEqual(await asked, { button: 'right', text: { name: 'Stormhold' }, checked: [] });
    asked = player.show(question('A fork in the road'));
    answer(0);
    assert.equal(await asked, undefined);
    // Asked the same kind of thing twice, the first is taken as closed.
    const first = player.show(question('One'));
    const later = player.show(question('Two'));
    assert.equal(await first, undefined);
    answer(1);
    assert.equal((await later)?.button, 'left');
    // A creature cannot be asked anything.
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(cow);
    assert.deepEqual(
      [
        await s.scripts.being(cow).pick(),
        await s.scripts.being(cow).show(question('')),
        s.scripts.being(cow).saved,
      ],
      [undefined, undefined, {}],
    );
  });

  test('what systems and players are remembered by is written to the database and read back', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-script-data-'));
    try {
      const path = join(dir, 'world.db');
      const world = new World(TEST_MAPS);
      let store = SqliteStore.open(path);
      store.load(world);
      world.addCharacter({
        serial: 1,
        name: 'Kept',
        female: false,
        body: 400,
        hue: 0,
        map: 0,
        x: 1,
        y: 1,
        z: 0,
        direction: 0,
        str: 10,
        dex: 10,
        int: 10,
        props: { guild: 'guild:1' },
      });
      world.setScriptData('fellowships', 'guild:1', { name: 'Stormhold', members: [1] });
      world.setScriptData('fellowships', 'gone', 1);
      store.flush(world);
      world.setScriptData('fellowships', 'gone', undefined);
      store.flush(world);
      store.close();

      const again = new World(TEST_MAPS);
      store = SqliteStore.open(path);
      store.load(again);
      store.close();
      assert.deepEqual(
        [...(again.scriptData.get('fellowships') ?? [])],
        [['guild:1', { name: 'Stormhold', members: [1] }]],
      );
      assert.deepEqual(again.characters.get(1)?.props, { guild: 'guild:1' });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('rules, windows, spells and skills as scripts', () => {
  const withSystem = async (s: Scene, name = 'tests'): Promise<SystemTools> => {
    let tools: SystemTools | undefined;
    s.scripts.builtin(system(name, (handed) => void (tools = handed)));
    await s.scripts.load(null);
    assert.ok(tools);
    return tools;
  };
  const NOWHERE = 0xffffffff;

  test('an arrival on a tile is told to every system that minds, and one that goes wrong keeps it from none', async () => {
    const s = scene();
    const t = await withSystem(s);
    const heard: string[] = [];
    t.onArrive(() => {
      throw new Error('a bad listener');
    });
    t.onArrive((who) => void heard.push(`${who.name} at ${who.x},${who.y}`));
    const one = s.player(1, 39, 41);
    s.scripts.stepped(one);
    assert.deepEqual(heard, ['P1 at 39,41']);
    assert.deepEqual(
      [s.scripts.errors.at(-1)?.where, s.scripts.errors.at(-1)?.message],
      ['system tests, onArrive', 'a bad listener'],
    );
  });

  test('a system lays down rules, and the server asks them before the thing is done', async () => {
    const s = scene();
    const t = await withSystem(s);
    t.region('the glade', [[40, 40, 5, 5]]);
    t.region('elsewhere', [[40, 40, 5, 5]], { map: 1 });
    // A rule that throws forbids nothing, and is reported.
    t.forbid('harm', () => {
      throw new Error('a bad rule');
    });
    t.forbid(
      'harm',
      (_by, target) => target.in('the glade') && 'There is no fighting in the glade.',
    );
    t.forbid('lift', (_by, thing) => thing.graphic === DAGGER);
    t.forbid('drop', (by, thing) => thing.graphic === GOLD && `${by.name} may not litter.`);
    t.forbid('step', (who, to) => who.name === 'P1' && to.x === 99);
    t.forbid('speak', (_speaker, text) => text.includes('plugh') && 'Not that word.');
    assert.throws(
      () => (t.forbid as (what: string, rule: () => boolean) => void)('swim', () => true),
      /is not something a rule can forbid/,
    );

    const one = s.player(1, 39, 41);
    const two = s.player(2, 41, 41);
    one.warMode = true;
    assert.deepEqual(
      [
        s.scripts.being(two).regions,
        s.scripts.being(two).in('the glade'),
        s.scripts.being(one).in('the glade'),
        s.scripts.being(two).map,
      ],
      [['the glade'], true, false, 0],
    );

    // Harm: the fight is not begun, and harm that comes some other way with a name to it does not land.
    assert.equal(s.combat.attack(one, two), false);
    assert.equal(s.told(one).at(-1), 'There is no fighting in the glade.');
    s.combat.damage(two, 10, one);
    assert.equal(two.hits, two.hitsMax);
    s.combat.damage(two, 10);
    assert.equal(two.hits, two.hitsMax - 10, "harm with nobody to blame is not a rule's business");
    assert.equal(s.scripts.errors.at(-1)?.where, 'system tests, the rule on harm');
    // Out of the glade, the rule has nothing to say.
    s.world.relocate(two, { x: 38, y: 41, z: 0 });
    assert.equal(s.combat.attack(one, two), true);
    s.combat.stop(one);

    // Taking and leaving: true forbids with the server's own words, a string with the rule's.
    const dagger = s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 39, y: 42, z: 0 });
    const coins = s.world.items.create(GOLD, { kind: 'world', map: 0, x: 39, y: 42, z: 0 }, 5);
    assert.notEqual(lift(s.world, one, dagger.serial, 1), undefined);
    assert.equal(s.told(one).at(-1), 'You may not take that.');
    assert.equal(lift(s.world, one, coins.serial, 5), undefined);
    drop(s.world, one, coins.serial, 40, 41, 0, NOWHERE);
    assert.equal(s.told(one).at(-1), 'P1 may not litter.');
    assert.deepEqual(
      [one.holding, coins.place.kind === 'world' && coins.place.x],
      [undefined, 39],
      'what may not be left goes back where it was',
    );

    // The rest are asked where the server handles steps and speech; here, what they are told and what they answer.
    assert.equal(
      s.world.forbidden?.('step', one, { x: 99, y: 41, z: 0 }),
      'You may not go that way.',
    );
    assert.equal(s.world.forbidden?.('step', two, { x: 99, y: 41, z: 0 }), undefined);
    assert.equal(s.world.forbidden?.('speak', one, 'xyzzy plugh'), 'Not that word.');
    assert.equal(s.world.forbidden?.('speak', one, 'hello'), undefined);
    assert.deepEqual(
      (s.scripts.summary().systems as { key: string; rules: string[] }[]).find(
        (sys) => sys.key === 'tests',
      )?.rules,
      ['harm', 'lift', 'drop', 'step', 'speak'],
    );

    // A region is on one map. Read again, the rules are gone with the rest.
    assert.deepEqual(
      [
        s.scripts.being(one).regions,
        (s.scripts.summary().systems as { key: string; regions: { name: string; map: number }[] }[])
          .find((sys) => sys.key === 'tests')
          ?.regions.map((r) => [r.name, r.map]),
      ],
      [
        [],
        [
          ['the glade', 0],
          ['elsewhere', 1],
        ],
      ],
    );
    s.world.relocate(two, { x: 41, y: 41, z: 0 });
    await s.scripts.load(null);
    assert.equal(s.combat.attack(one, two), true);
  });

  test('a spell as a script: new or in place of one in the book, cast as any spell is', async () => {
    const s = withMagic(scene());
    const magic = new MagicSystem(s.world, s.loop, s.combat, s.afflictions);
    const log: string[] = [];
    let ready = true;
    s.scripts.builtin(creature('dummy', DUMMY));
    s.scripts.builtin(
      spell('chill', {
        words: 'An Flam',
        circle: 2,
        mana: 7,
        reagents: ['black pearl'],
        target: 'harmful',
        canCast: () => (ready ? undefined : 'The stars are wrong.'),
        cast(caster, { being }, casting) {
          log.push(
            `${caster.name} chills ${being?.name} with ${casting.name} at ${casting.magery}`,
          );
          if (being) casting.strike(being, 10);
        },
      }),
    );
    // Two of the book's own, as the game's scripts describe them: each says its place in the book.
    s.scripts.builtin(
      spell('Clumsy', {
        book: 1,
        words: 'Uus Jux',
        circle: 1,
        target: 'harmful',
        cast: () => void log.push("the book's own clumsy"),
      }),
    );
    s.scripts.builtin(
      spell('Magic Arrow', {
        book: 5,
        words: 'In Por Ylem',
        circle: 1,
        target: 'harmful',
        cast: () => undefined,
      }),
    );
    assert.throws(
      () => spell('misplaced', { book: 65, words: 'x', circle: 1, cast: () => undefined }),
      /a place in a book that is not 1 to 64/,
    );
    s.scripts.builtin(
      spell('butterfingers', {
        replaces: 'clumsy',
        words: 'Uus Jux Por',
        circle: 1,
        target: 'harmful',
        cast: (_caster, { being }) => void log.push(`${being?.name} fumbles`),
      }),
    );
    s.scripts.builtin(
      spell('mend', {
        words: 'In Mani',
        circle: 1,
        cast: (caster, target) =>
          void log.push(`${caster.name} mends, aimed at ${Object.keys(target).length} things`),
      }),
    );
    s.scripts.builtin(
      spell('lost', { replaces: 'Nonesuch', words: 'x', circle: 1, cast: () => undefined }),
    );
    s.scripts.builtin(
      spell('gritty', {
        words: 'x',
        circle: 1,
        reagents: ['powdered unicorn'],
        cast: () => undefined,
      }),
    );
    assert.throws(
      () => spell('ninth', { words: 'x', circle: 9, cast: () => undefined }),
      /a circle from 1 to 8/,
    );
    const t = await withSystem(s);
    assert.deepEqual(
      s.scripts.errors.map((e) => e.message),
      [
        'the spell "lost" would replace "Nonesuch", and the book has no spell of that name',
        'the spell "gritty" asks for "powdered unicorn", and there is no item called that',
      ],
    );
    assert.deepEqual(
      (
        s.scripts.summary().spells as {
          key: string;
          id: number;
          book: number | null;
          replaces: string | null;
        }[]
      ).map((sp) => [sp.key, sp.id, sp.book, sp.replaces]),
      [
        ['butterfingers', 1, 1, 'clumsy'],
        ['magic arrow', 5, 5, null],
        // The spells in no book are numbered by name, whatever order they are read in.
        ['chill', 1000, null, null],
        ['gritty', 1001, null, null],
        ['mend', 1002, null, null],
      ],
    );

    const mobile = s.player(1, 30, 30, { 25: 100 });
    const caster = s.scripts.being(mobile);
    const dummy = s.npcs.spawn('dummy', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(dummy);
    const aim = (at: Mobile): void => {
      s.clock.advance(1000);
      assert.ok(mobile.targetRequest, 'a targeting cursor');
      answerTarget(mobile, mobile.targetRequest.id, false, {
        serial: at.serial,
        x: at.x,
        y: at.y,
        z: at.z,
      });
      // What is struck would fight back, and a blow can break the next casting: this is about the spells.
      s.combat.stop(at);
      s.clock.advance(1000);
    };

    // A new spell is not in anyone's book: asked for by its number alone it is refused. A script gives leave.
    magic.cast(mobile, 1000);
    assert.equal(s.told(mobile).at(-1), 'You do not have that spell!');
    assert.equal(caster.cast('no such spell'), false);
    ready = false;
    assert.equal(caster.cast('chill'), false);
    assert.equal(s.told(mobile).at(-1), 'The stars are wrong.');
    ready = true;

    // Cast as any spell: the words, the wait, the cursor; then reagents, the roll, and the mana.
    assert.equal(caster.cast('Chill'), true);
    assert.ok(s.heard(mobile).includes('An Flam'));
    aim(dummy);
    assert.equal(s.told(mobile).at(-1), 'More reagents are needed for this spell.');
    const pearls = s.give(mobile, 'black pearl', 3);
    const mana = mobile.mana;
    withLuck(0, () => {
      assert.equal(caster.cast('chill'), true);
      aim(dummy);
    });
    assert.deepEqual(
      [log, pearls.amount, mobile.mana],
      [['P1 chills a dummy with chill at 100'], 2, mana - 7],
    );
    assert.ok(
      dummy.hits < dummy.hitsMax,
      "the spell's damage landed, by the server's own reckoning",
    );
    // Free of reagents, as from a wand; the mana is still spent.
    withLuck(0, () => {
      assert.equal(caster.cast('chill', { free: true }), true);
      aim(dummy);
    });
    assert.deepEqual([log.length, pearls.amount, mobile.mana], [2, 2, mana - 14]);

    // One that replaces a spell of the book's is that spell from now on, by its number as the client asks for it.
    withLuck(0, () => {
      assert.equal(caster.cast('clumsy'), true);
      aim(dummy);
      assert.equal(caster.cast('mend'), true);
      s.clock.advance(1000);
    });
    assert.deepEqual(log.slice(2), ['a dummy fumbles', 'P1 mends, aimed at 0 things']);
    assert.equal(magic.spell(1)?.words, 'Uus Jux Por');
    assert.ok(!log.includes("the book's own clumsy"));
    assert.equal(magic.spell(5)?.name, 'Magic Arrow', 'the rest of the book is as it was');

    // A rule may forbid a spell by name; and harm by a spell is harm.
    t.forbid('cast', (_caster, name) => name === 'mend');
    s.clock.advance(1000);
    assert.equal(caster.cast('mend'), false);
    assert.equal(s.told(mobile).at(-1), 'You may not cast that here.');
    t.forbid('harm', (_by, target) => !target.isPlayer && 'Leave it be.');
    const before = dummy.hits;
    assert.equal(caster.cast('chill', { free: true }), true);
    aim(dummy);
    assert.deepEqual(
      [s.told(mobile).at(-1), dummy.hits >= before, log.length],
      ['Leave it be.', true, 4],
    );
  });

  test('a skill as a script: what using it from the list does, and skills read, tried and set by name', async () => {
    const s = scene();
    const skills = new SkillUseSystem(s.world, s.loop);
    s.scripts.attach({ skills });
    const used: string[] = [];
    s.scripts.builtin(
      skill('Begging', { delay: 3, use: (by) => void used.push(`${by.name} begs`) }),
    );
    s.scripts.builtin(
      skill('hiding', {
        use: async (by) => Promise.reject(new Error(`${by.name} could not hide`)),
      }),
    );
    s.scripts.builtin(skill('Tracking'));
    const t = await withSystem(s);
    assert.deepEqual(
      s.scripts.errors.map((e) => e.message),
      [
        'the skill "Tracking" is one of the client\'s, so its script needs a use() that says what using it does',
      ],
    );
    assert.deepEqual((s.scripts.summary().skills as Record<string, unknown>[]).map(bare), [
      { key: 'Begging', file: 'built in', id: 6, delay: 3, own: false, usable: true },
      { key: 'Hiding', file: 'built in', id: 21, delay: 10, own: false, usable: true },
    ]);

    const mobile = s.player(1, 30, 30);
    skills.use(mobile, 6);
    skills.use(mobile, 6);
    assert.deepEqual(
      [used, s.told(mobile).at(-1)],
      [['P1 begs'], 'You must wait a few moments to use another skill.'],
    );
    s.clock.advance(3100);
    skills.use(mobile, 6);
    assert.equal(used.length, 2);
    // The script's way of hiding is used in place of the server's; its failing, after a wait, is its own.
    s.clock.advance(3100);
    skills.use(mobile, 21);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(
      [mobile.hidden, s.scripts.errors.at(-1)?.where, s.scripts.errors.at(-1)?.message],
      [false, 'skill hiding', 'P1 could not hide'],
    );
    // A skill nobody speaks for is as it was.
    s.clock.advance(11_000);
    skills.use(mobile, 0);
    assert.equal(s.told(mobile).at(-1), 'That skill cannot be used directly.');
    t.forbid('skill', (_by, name) => name === 'Begging' && 'Not here.');
    skills.use(mobile, 6);
    assert.deepEqual([s.told(mobile).at(-1), used.length], ['Not here.', 2]);

    const player = s.scripts.being(mobile);
    player.setSkill('Magery', 55.5);
    assert.deepEqual(
      [player.skill('magery'), player.skill('Animal Taming'), mobile.skills[25]],
      [55.5, 0, 555],
    );
    assert.deepEqual(
      [
        withLuck(0, () => player.checkSkill('Animal Taming', 0.5)),
        withLuck(0.99, () => player.checkSkill('Magery', 0.5)),
      ],
      [true, false],
    );
    assert.ok(player.skill('Animal Taming') > 0, 'trying is how a skill improves');
    assert.throws(() => player.skill('Juggling'), /there is no skill called "Juggling"/);
  });

  test('an item is told when its wearer is struck, when it is put down, and when its time on the ground is up', async () => {
    const s = scene();
    // What decays, and when, is one of the game's scripts; the server keeps the time each thing was put down.
    trackGroundTime(s.world, s.loop);
    s.scripts.builtin(
      GAME.find((kind) => kind.made === 'system' && kind.key === 'decay') ??
        system('decay', () => undefined),
    );
    const log: string[] = [];
    s.scripts.builtin(creature('dummy', DUMMY));
    s.scripts.builtin(
      item('thornmail', {
        graphic: 0x1415,
        armour: 20,
        onStruck(thing, wearer, attacker, damage) {
          log.push(`${wearer.name} struck by ${attacker.name} for ${damage} in ${thing.kind}`);
          return Math.floor(damage / 2);
        },
        onDrop: (thing, by) =>
          void log.push(`${by.name} put down ${thing.kind} at ${thing.spot?.x},${thing.spot?.y}`),
        onDecay: (thing) => thing.data['keep'] !== true,
      }),
    );
    await s.scripts.load(null);
    const mobile = s.player(1, 30, 30);
    const dummy = s.npcs.spawn('dummy', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(dummy);
    const mail = s.scripts.createItem('thornmail', { kind: 'equipped', parent: 1, layer: 13 });
    assert.ok(mail);
    assert.equal(s.scripts.struck(dummy, mobile, 20), 10);
    // In the pack it is not worn, and has no say.
    const spare = s.give(mobile, 'thornmail');
    assert.equal(log.length, 1);
    // And in a fight, where the server asks: every blow that lands is told to it.
    withLuck(0, () => {
      s.combat.attack(dummy, mobile);
      s.clock.advance(2500);
    });
    assert.ok(
      log.length > 1 &&
        log.every((line) => /^P1 struck by a dummy for \d+ in thornmail$/.test(line)),
      log.join('; '),
    );
    s.combat.stop(dummy);

    log.length = 0;
    assert.equal(lift(s.world, mobile, spare.serial, 1), undefined);
    drop(s.world, mobile, spare.serial, 30, 31, 0, NOWHERE);
    assert.deepEqual(log, ['P1 put down thornmail at 30,31']);
    // Its hour up, one that would stay stays, and has another hour; the other goes as anything does.
    const kept = s.scripts.createItem('thornmail', { kind: 'world', map: 0, x: 29, y: 30, z: 0 });
    assert.ok(kept);
    s.scripts.thing(kept).set('keep', true);
    s.clock.advance(DECAY_MS + 61_000);
    assert.deepEqual(
      [s.world.items.get(kept.serial) !== undefined, s.world.items.get(spare.serial)],
      [true, undefined],
    );
    s.scripts.thing(kept).set('keep', false);
    s.clock.advance(5 * 60_000);
    assert.ok(s.world.items.get(kept.serial), 'it was given another hour');
    s.clock.advance(DECAY_MS);
    assert.equal(s.world.items.get(kept.serial), undefined);
  });
});

describe('what a shard adds that the game never had', () => {
  const withSystem = async (s: Scene, name = 'tests'): Promise<SystemTools> => {
    let tools: SystemTools | undefined;
    s.scripts.builtin(system(name, (handed) => void (tools = handed)));
    await s.scripts.load(null);
    assert.ok(tools);
    return tools;
  };

  test('regions of any shape: rectangles, circles and polygons', async () => {
    const s = scene();
    const t = await withSystem(s);
    t.region('the ring', [{ circle: [50, 50, 3] }]);
    t.region('the wedge', [
      {
        polygon: [
          [60, 60],
          [70, 60],
          [60, 70],
        ],
      },
    ]);
    t.region('both', [[80, 80, 2, 2], { circle: [90, 90, 1] }]);
    for (const bad of [
      { circle: [1, 2] },
      {
        polygon: [
          [1, 1],
          [2, 2],
        ],
      },
      [1, 2, 0, 5],
      { circle: [1, 2, Number.NaN] },
    ])
      assert.throws(() => t.region('bad', [bad as never]), /has a shape that is not/);
    const where = (x: number, y: number): readonly string[] =>
      s.scripts.being(Object.assign(s.player(900 + x * 100 + y, x, y))).regions;
    // A circle is every tile within its radius of the centre, as the crow flies.
    assert.deepEqual(
      [where(50, 50), where(53, 50), where(52, 52), where(53, 51), where(54, 50)],
      [['the ring'], ['the ring'], ['the ring'], [], []],
    );
    // A polygon is what its outline holds, the outline included.
    assert.deepEqual(
      [
        where(61, 61),
        where(60, 60),
        where(65, 65),
        where(66, 65),
        where(70, 60),
        where(59, 61),
        where(64, 67),
      ],
      [['the wedge'], ['the wedge'], ['the wedge'], [], ['the wedge'], [], []],
    );
    assert.deepEqual(
      [where(81, 81), where(82, 81), where(90, 91), where(91, 91)],
      [['both'], [], ['both'], []],
    );
    // A region may be only so high: one floor of a building, with the floors above and below outside it.
    t.region('upstairs', [[100, 100, 4, 4]], { heights: [20, 39] });
    assert.throws(
      () => t.region('upside down', [[1, 1, 1, 1]], { heights: [5, 1] }),
      /heights that are not a lowest and a highest/,
    );
    const climber = s.player(5000, 101, 101);
    const floors = [0, 20, 39, 40].map((z) => {
      s.world.relocate(climber, { x: 101, y: 101, z });
      return s.scripts.being(climber).in('upstairs');
    });
    assert.deepEqual(floors, [false, true, true, false]);
  });

  test('a system changes the numbers the server works out: hits, damage, spells, and how skills improve', async () => {
    const s = withMagic(scene());
    new MagicSystem(s.world, s.loop, s.combat, s.afflictions);
    s.scripts.builtin(creature('dummy', DUMMY));
    s.scripts.builtin(
      spell('sting', {
        words: 'An Test',
        circle: 1,
        target: 'harmful',
        cast: (_c, { being }, casting) => void (being && casting.strike(being, 30)),
      }),
    );
    const t = await withSystem(s);
    const mobile = s.player(1, 30, 30, { 25: 100 });
    const dummy = s.npcs.spawn('dummy', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(dummy);
    assert.throws(
      () => (t.adjust as (what: string, change: () => number) => void)('luck', () => 1),
      /is not a number a system can adjust/,
    );

    // Blows: whether they land, and how hard.
    let chance = 1;
    const seen: number[] = [];
    t.adjust('hitChance', (attacker, target, reckoned) => {
      if (attacker.isPlayer) return undefined;
      seen.push(reckoned);
      return target.name === 'P1' ? chance : reckoned;
    });
    t.adjust('damage', () => {
      throw new Error('a bad sum');
    });
    t.adjust('damage', (attacker, _target, damage) => (attacker.isPlayer ? damage : 3));
    t.adjust('damage', (attacker, _target, damage) => (attacker.isPlayer ? damage : damage + 1));
    s.combat.attack(dummy, mobile);
    s.clock.advance(2500);
    assert.equal(
      mobile.hits,
      mobile.hitsMax - 8,
      'two blows, each made 3 and then 4 by the two systems in turn',
    );
    assert.ok(
      seen.length >= 2 && seen.every((n) => n === 1.25),
      `handed the chance as the server reckoned it: ${seen.join(',')}`,
    );
    assert.equal(s.scripts.errors.at(-1)?.where, 'system tests, adjusting damage');
    chance = 0;
    s.clock.advance(6000);
    assert.equal(mobile.hits, mobile.hitsMax - 8, 'with no chance of a hit, none lands');
    s.combat.stop(dummy);

    // Spells: what their damage comes to.
    t.adjust('spellDamage', (_caster, target, damage) => (target.isPlayer ? damage : 7));
    const before = dummy.hits;
    withLuck(0, () => {
      assert.equal(s.scripts.being(mobile).cast('sting', { free: true }), true);
      s.clock.advance(1000);
      assert.ok(mobile.targetRequest);
      answerTarget(mobile, mobile.targetRequest.id, false, {
        serial: dummy.serial,
        x: dummy.x,
        y: dummy.y,
        z: dummy.z,
      });
    });
    assert.equal(dummy.hits, before - 7);
    s.combat.stop(dummy);

    assert.deepEqual(
      (s.scripts.summary().systems as { key: string; adjusts: string[] }[]).find(
        (sys) => sys.key === 'tests',
      )?.adjusts,
      ['hitChance', 'damage', 'spellDamage'],
    );
    // A creature can cast too: it has no cursor to be handed, so the spell is aimed for it. (Reading the scripts again, to add
    // the creature, takes the adjustments above down with everything else the system had set up.)
    s.scripts.builtin(
      creature('hedge wizard', {
        ...DUMMY,
        name: 'a hedge wizard',
        onThink: (self) =>
          void (self.ready('sting', 5) && self.cast('sting', { at: self.prey(10)[0] ?? self })),
      }),
    );
    await s.scripts.load(null);
    const wizard = s.npcs.spawn('hedgewizard', { map: 0, x: 35, y: 30, z: 0 }, 0);
    assert.ok(wizard);
    wizard.skills[25] = 1000;
    wizard.mana = 50;
    const hurt = mobile.hits;
    withLuck(0, () => s.clock.advance(3000));
    assert.ok(mobile.hits < hurt, "the creature's spell landed");
    assert.ok(s.heard(mobile).includes('An Test'), 'and its words were heard');
    s.npcs.remove(wizard);
    // And a player's casting may be aimed for them, as a wand that strikes what its holder is fighting would.
    const again = dummy.hits;
    withLuck(0, () => {
      assert.equal(
        s.scripts.being(mobile).cast('sting', { free: true, at: s.scripts.being(dummy) }),
        true,
      );
      s.clock.advance(1000);
    });
    assert.ok(dummy.hits < again && mobile.targetRequest === undefined, 'no cursor was asked for');
    s.combat.stop(dummy);

    // Skills: a beginner always improves, unless a system says nobody does; and it can be made certain.
    const player = s.scripts.being(mobile);
    let rate: number | undefined = 0;
    t.adjust('skillGain', (_who, name, usual) => (name === 'Anatomy' ? rate : usual));
    for (let i = 0; i < 5; i++) player.checkSkill('Anatomy', 0.5);
    assert.equal(player.skill('Anatomy'), 0);
    rate = undefined;
    withLuck(0, () => player.checkSkill('Anatomy', 0.5));
    assert.equal(player.skill('Anatomy'), 0.1);
    player.setSkill('Anatomy', 90);
    rate = 1;
    withLuck(0.999, () => player.checkSkill('Anatomy', 0.5));
    assert.equal(player.skill('Anatomy'), 90.1);
    assert.deepEqual(
      (s.scripts.summary().systems as { key: string; adjusts: string[] }[]).find(
        (sys) => sys.key === 'tests',
      )?.adjusts,
      ['skillGain'],
    );
  });

  test('rules on what is worn and on trade', async () => {
    const s = withTrade(scene());
    const trade = new TradeSystem(s.world, new GameLoop(s.clock), s.npcs, createLogger('silent'));
    trade.names = {
      version: () => s.scripts.version,
      find: (name) => s.scripts.named(name),
      make: (kind, place, amount) => s.scripts.createItem(kind, place, amount),
    };
    s.scripts.builtin(
      creature('pedlar', {
        ...DUMMY,
        name: 'a pedlar',
        invulnerable: true,
        sells: [{ item: 'dagger', price: 9, buys: 4 }],
      }),
    );
    const t = await withSystem(s);
    t.forbid('equip', (by, thing) => thing.graphic === DAGGER && `${by.name} is sworn to peace.`);
    t.forbid(
      'buy',
      (buyer, vendor) => buyer.name === 'P1' && `No, ${buyer.name}, not from ${vendor.name}.`,
    );
    t.forbid('sell', (seller) => seller.name === 'P1');
    const one = s.player(1, 31, 30);
    const two = s.player(2, 31, 31);
    const pedlar = s.npcs.spawn('pedlar', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(pedlar);

    const dagger = s.give(one, DAGGER);
    assert.equal(lift(s.world, one, dagger.serial, 1), undefined);
    equip(s.world, one, dagger.serial, 1, one.serial);
    assert.deepEqual(
      [s.told(one).at(-1), one.holding, dagger.place.kind],
      ['P1 is sworn to peace.', undefined, 'container'],
    );

    // The vendor says why, and no window opens; for anyone else it is business as usual.
    trade.heard(one, 'vendor buy', []);
    assert.equal(s.heard(one).at(-1), 'No, P1, not from a pedlar.');
    trade.heard(one, 'vendor sell', []);
    assert.equal(s.heard(one).at(-1), 'I will not buy from thee.');
    trade.heard(two, 'vendor buy', []);
    assert.doesNotMatch(
      s.heard(two).at(-1) ?? '',
      /not from|will not/,
      'someone the rule has nothing against is served',
    );
    // A client that asks to buy without having been shown anything is refused all the same.
    s.give(one, GOLD, 100);
    trade.buy(one, pedlar.serial, [{ serial: 0, amount: 1 }]);
    assert.equal(
      s.world.items
        .childrenOf(s.world.items.equippedOn(1, 21)?.serial ?? 0)
        .filter((i) => i.itemId === GOLD)[0]?.amount,
      100,
    );
  });

  test('a window whose parts the script places', async () => {
    const s = scene();
    await withSystem(s);
    const mobile = s.player(1, 30, 30);
    const canvas: Canvas = {
      width: 300,
      height: 200,
      parts: [
        { x: 10, y: 10, text: 'A board', hue: 0x35 },
        { x: 10, y: 30, panel: [280, 100] },
        { x: 20, y: 40, picture: 2103 },
        { x: 60, y: 40, item: DAGGER, hue: 0x21 },
        { x: 20, y: 140, words: 'Long\nwords', width: 200, height: 40, scroll: true },
        { x: 20, y: 110, entry: 'move', width: 100, value: 'e4' },
        { x: 130, y: 110, check: 'draw', on: true },
        { x: 200, y: 170, button: 'play', art: [247, 248] },
        { x: 240, y: 170, button: 'resign' },
      ],
    };
    const laid = canvasLayout(canvas, undefined).layout;
    assert.equal(
      laid.toString(),
      '{ resizepic 0 0 5054 300 200 }{ text 10 10 53 0 }{ resizepic 10 30 3000 280 100 }{ gumppic 20 40 2103 }{ tilepichue 60 40 3922 33 }{ htmlgump 20 140 200 40 1 1 1 }{ textentry 20 110 100 20 0 1 2 }{ checkbox 130 110 210 211 1 1 }{ button 200 170 247 248 1 0 1 }{ button 240 170 4005 4007 1 0 2 }',
    );
    assert.deepEqual(laid.lines, ['A board', 'Long<br>words', 'e4']);
    assert.ok(
      !canvasLayout({ ...canvas, frame: 0 }, undefined)
        .layout.toString()
        .includes('5054'),
      'no frame when none is wanted',
    );

    const shown = s.scripts.being(mobile).show(canvas);
    const [serial, open] = [...mobile.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    answerGump(mobile, serial, open.typeId, {
      button: 2,
      switches: [1],
      text: new Map([[1, ' Nf3 ']]),
    });
    assert.deepEqual(await shown, { button: 'resign', text: { move: 'Nf3' }, checked: ['draw'] });
    // A button by its own number, past 65535 as the game's telescope numbers one; closed, or a button it never had, is no answer.
    const press = (button: number) => {
      const answered = s.scripts
        .being(mobile)
        .show({ ...canvas, parts: [...canvas.parts, { x: 0, y: 0, button: 'far', id: 70000 }] });
      const [open, gump] = [...mobile.gumps.entries()].at(-1) ?? [];
      assert.ok(open !== undefined && gump);
      answerGump(mobile, open, gump.typeId, { button, switches: [], text: new Map() });
      return answered;
    };
    assert.equal((await press(70000))?.button, 'far');
    assert.equal(await press(0), undefined);
    assert.equal(await press(9), undefined, 'a button the window never had');
    // A creature is shown nothing.
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(cow);
    assert.equal(await s.scripts.being(cow).show(canvas), undefined);
  });

  test("a skill of the shard's own: kept with the character, read and tried by name, used from a window", async () => {
    const s = scene();
    const used: string[] = [];
    s.scripts.builtin(
      skill('Juggling', {
        delay: 2,
        use: (by) => void used.push(`${by.name} juggles at ${by.skill('juggling')}`),
      }),
    );
    s.scripts.builtin(skill('Lore'));
    s.scripts.builtin(skill('Whistling', { cap: 30 }));
    assert.throws(() => skill('x'), /will not do as the name of a skill/);
    const t = await withSystem(s);
    assert.deepEqual(s.scripts.errors, []);
    assert.deepEqual(
      (s.scripts.summary().skills as { key: string; usable: boolean }[]).map((sk) => [
        sk.key,
        sk.usable,
      ]),
      [
        ['Juggling', true],
        ['Lore', false],
        ['Whistling', false],
      ],
    );
    assert.equal(s.scripts.ownSkillCount, 3);

    const mobile = s.player(1, 30, 30);
    const player = s.scripts.being(mobile);
    assert.deepEqual([player.skill('Juggling'), player.skill(' lore ')], [0, 0]);
    // A beginner always improves, and is told, since no list in the client will show it.
    assert.equal(
      withLuck(0, () => player.checkSkill('Juggling', 0.5)),
      true,
    );
    assert.deepEqual(
      [player.skill('Juggling'), s.told(mobile).at(-1), mobile.record.props],
      [
        0.1,
        'Your skill in Juggling has increased by 0.1. It is now 0.1.',
        { skills: { juggling: 1 } },
      ],
    );
    assert.ok(s.world.changes.characters.has(1), 'marked for saving');
    assert.ok(
      s.world.events
        .since(0)
        .some(
          (event) =>
            event.type === 'skill.gain' &&
            event.data['skillName'] === 'Juggling' &&
            event.data['points'] === 0.1,
        ),
    );
    player.setSkill('Lore', 72.5);
    assert.deepEqual(
      [player.skill('Lore'), mobile.record.props?.['skills']],
      [72.5, { juggling: 1, lore: 725 }],
    );
    // Past the beginner's certainty it is the game's own rule; and a master has no more to learn.
    assert.equal(
      withLuck(0.999, () => player.checkSkill('Lore', 0.5)),
      false,
    );
    assert.equal(player.skill('Lore'), 72.5);
    player.setSkill('Lore', 100);
    withLuck(0, () => player.checkSkill('Lore', 0.5));
    assert.equal(player.skill('Lore'), 100);
    // One with a cap of its own goes no higher, set or learnt.
    player.setSkill('Whistling', 80);
    withLuck(0, () => player.checkSkill('Whistling', 0.5));
    assert.equal(player.skill('Whistling'), 30);
    // How fast a shard's own skills come is a system's to say, as for the game's.
    t.adjust('skillGain', (_who, name, usual) => (name === 'Juggling' ? 0 : usual));
    withLuck(0, () => player.checkSkill('Juggling', 0.5));
    assert.equal(player.skill('Juggling'), 0.1);

    // What "[skills" shows, and using one from it: on the clock every skill shares.
    assert.deepEqual(s.scripts.ownSkillsOf(player), [
      { name: 'Juggling', points: 0.1, usable: true },
      { name: 'Lore', points: 100, usable: false },
      { name: 'Whistling', points: 30, usable: false },
    ]);
    s.scripts.useOwnSkill(player, 'Juggling');
    s.scripts.useOwnSkill(player, 'juggling');
    assert.deepEqual(
      [used, s.told(mobile).at(-1)],
      [['P1 juggles at 0.1'], 'You must wait a few moments to use another skill.'],
    );
    s.clock.advance(2100);
    s.scripts.useOwnSkill(player, 'Lore');
    assert.equal(used.length, 1, 'a skill with no use is only ever tested by other scripts');
    t.forbid('skill', (_by, name) => name === 'Juggling' && 'Not in here.');
    s.scripts.useOwnSkill(player, 'Juggling');
    assert.deepEqual([used.length, s.told(mobile).at(-1)], [1, 'Not in here.']);
    // A creature has none; and a name nobody has described is a mistake.
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(cow);
    s.scripts.being(cow).setSkill('Lore', 50);
    assert.equal(s.scripts.being(cow).skill('Lore'), 0);
    assert.throws(() => player.skill('Whittling'), /there is no skill called "Whittling"/);
  });

  test('spells that are not in the book are learnt, kept and forgotten', async () => {
    const s = withMagic(scene());
    new MagicSystem(s.world, s.loop, s.combat, s.afflictions);
    s.scripts.builtin(
      spell('chill', {
        words: 'An Flam',
        circle: 2,
        reagents: ['black pearl', 0x0f88],
        cast: () => undefined,
      }),
    );
    s.scripts.builtin(
      spell('Clumsy', { book: 1, words: 'Uus Jux', circle: 1, cast: () => undefined }),
    );
    s.scripts.builtin(
      spell('butterfingers', {
        replaces: 'Clumsy',
        words: 'Uus Jux',
        circle: 1,
        cast: () => undefined,
      }),
    );
    await withSystem(s);
    assert.deepEqual(s.scripts.newSpells(), [
      { key: 'chill', words: 'An Flam', circle: 2, reagents: ['black pearl', 'nightshade'] },
    ]);
    const mobile = s.player(1, 30, 30);
    const player = s.scripts.being(mobile);
    assert.deepEqual([player.spells, player.knows('chill')], [[], false]);
    assert.deepEqual(
      [
        player.learn(' Chill '),
        player.learn('chill'),
        player.spells,
        player.knows('CHILL'),
        mobile.record.props,
      ],
      [true, false, ['chill'], true, { spells: ['chill'] }],
    );
    assert.ok(s.world.changes.characters.has(1));
    assert.throws(() => player.learn('butterfingers'), /is in the spellbook/);
    assert.throws(() => player.learn('fireball'), /there is no scripted spell called "fireball"/);
    assert.deepEqual(
      [player.forget('chill'), player.forget('chill'), player.spells, mobile.record.props],
      [true, false, [], { spells: [] }],
    );
    // Staff know every one, to try them; a creature knows none.
    const gm = s.player(2, 31, 30);
    gm.accessLevel = 1;
    const cow = s.npcs.spawn('cow', { map: 0, x: 33, y: 30, z: 0 }, 0);
    assert.ok(cow);
    assert.deepEqual(
      [
        s.scripts.being(gm).spells,
        s.scripts.being(cow).spells,
        s.scripts.being(cow).learn('chill'),
      ],
      [['chill'], [], false],
    );
  });

  test('packets as they stand: seen, taken, and sent', async () => {
    const s = scene();
    const t = await withSystem(s);
    const mobile = s.player(1, 30, 30);
    const log: string[] = [];
    let take = false;
    t.onPacket(0x06, (player, packet) => {
      log.push(`${player.name} sent ${Buffer.from(packet).toString('hex')}`);
      packet[1] = 0xff;
      return take;
    });
    t.onPacket(0x06, () => {
      throw new Error('a bad reader');
    });
    t.onPacket(0xfe, () => true, { length: 5 });
    t.onPacket(0xfd, () => true, { length: 0 });
    for (const bad of [
      () => t.onPacket(256, () => true),
      () => t.onPacket(1.5, () => true),
      () => t.onPacket(0xfc, () => true, { length: -1 }),
    ])
      assert.throws(bad, /a packet's/);

    const bytes = Buffer.from([0x06, 0x40, 0x00, 0x00, 0x01]);
    assert.equal(s.scripts.packet(mobile, 0x06, bytes), false, 'seen, and left for the server');
    take = true;
    assert.equal(s.scripts.packet(mobile, 0x06, bytes), true, 'taken: the server leaves it be');
    assert.deepEqual(
      [log, bytes[1]],
      [['P1 sent 0640000001', 'P1 sent 0640000001'], 0x40],
      'each reader has a copy of its own',
    );
    assert.equal(s.scripts.errors.at(-1)?.where, 'system tests, the packet 0x6');
    assert.equal(s.scripts.packet(mobile, 0x07, bytes), false);
    assert.deepEqual(
      [
        s.scripts.packetLength(0xfe),
        s.scripts.packetLength(0xfd),
        s.scripts.packetLength(0x06),
        s.scripts.packetLength(0xfc),
      ],
      [5, 0, undefined, undefined],
    );
    assert.deepEqual(
      (s.scripts.summary().systems as { key: string; packets: number[] }[]).find(
        (sys) => sys.key === 'tests',
      )?.packets,
      [0x06, 0xfe, 0xfd],
    );

    // Sent as it stands: here, the bytes of a line of text, which the client shows as one.
    s.scripts.being(mobile).send(systemMessage('Raw, but well formed.'));
    s.scripts.being(mobile).send(new Uint8Array());
    assert.equal(s.told(mobile).at(-1), 'Raw, but well formed.');
    // Read again, nobody is asking for packets any more.
    await s.scripts.load(null);
    assert.deepEqual(
      [s.scripts.packet(mobile, 0x06, bytes), s.scripts.packetLength(0xfe)],
      [false, undefined],
    );
  });
});

describe('names for things', () => {
  test('every name in the shops that come with the server is the name of something', () => {
    // The shops are scripts: every creature the game's own scripts describe that sells or buys anything.
    const shops = GAME.flatMap((kind) =>
      kind.made === 'creature' && kind.script.sells ? [[kind.key, kind.script] as const] : [],
    );
    // The hand-written shops, among the townsfolk written from ServUO's vendors.
    for (const key of [
      'alchemist',
      'animaltrainer',
      'architect',
      'armourer',
      'baker',
      'blacksmith',
      'bowyer',
      'butcher',
      'carpenter',
      'cook',
      'farmer',
      'healer',
      'keeperofchivalry',
      'mage',
      'mapmaker',
      'provisioner',
      'realestatebroker',
      'tailor',
      'tinker',
      'weaponsmith',
    ])
      assert.ok(
        shops.some(([shop]) => shop === key),
        'a shop: ' + key,
      );
    for (const [shop, script] of shops) {
      // A creature sold as a pet, shown by its figurine, is a creature: the stables tests buy them.
      // One listed by graphic, as ServUO's lists have it, needs no name.
      for (const name of [
        ...(script.sells ?? []).filter((ware) => ware.shows === undefined).map((ware) => ware.item),
        ...Object.keys(script.alsoBuys ?? {}),
      ]) {
        if (typeof name === 'number') continue;
        // A plain thing the server knows, or a kind the game's scripts describe: an apple pie, a creature sold as a pet.
        const scripted = GAME.some(
          (kind) =>
            ((kind.made === 'item' || kind.made === 'creature') &&
              [kind.key, kind.script.name?.toLowerCase()].includes(name.toLowerCase())) ||
            kind.key === name.toLowerCase().replaceAll(' ', ''),
        );
        assert.ok(
          graphicNamed(name) !== undefined || scripted,
          `the ${shop} lists "${name}", which is not the name of anything`,
        );
      }
    }
    void withGame;
    assert.deepEqual(
      [
        graphicNamed('Dagger'),
        graphicNamed(' magic arrow scroll '),
        graphicNamed('reactive armor scroll'),
        graphicNamed('unicorn horn'),
      ],
      [0x0f52, 0x1f32, 0x1f2d, undefined],
    );
    assert.equal(nameOfGraphic(0x0eed), 'gold');
  });

  test('from Age of Shadows on, prices follow trade: five hundred kept, dearer as bought, cheaper as sold back, bought back at three quarters', async () => {
    const s = withTrade(scene());
    s.world.setEra('aos', { by: 'a test', backup: null });
    const trade = new TradeSystem(s.world, new GameLoop(s.clock), s.npcs, createLogger('silent'));
    trade.names = {
      version: () => s.scripts.version,
      find: (name) => s.scripts.named(name),
      make: (kind, place, amount) => s.scripts.createItem(kind, place, amount),
    };
    s.scripts.builtin(
      creature('grocer', {
        ...DUMMY,
        name: 'a grocer',
        invulnerable: true,
        sells: [
          { item: 'garlic', price: 3, buys: 1 },
          { item: 'dagger', price: 9, buys: 4 },
        ],
      }),
    );
    await s.scripts.load(null);
    // A gold's change for every ten bought or sold, to see it happen.
    s.scripts.setSetting('system:trade', 'economyStep', 10);
    const buyer = s.player(1, 31, 30);
    const grocer = s.npcs.spawn('grocer', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(grocer);
    s.give(buyer, GOLD, 1000);
    trade.heard(buyer, 'vendor buy', []);
    const shelf = s.world.items.childrenOf(
      s.world.items.equippedOn(grocer.serial, 0x1a)?.serial ?? 0,
    );
    const [garlic, daggers] = [
      shelf.find((i) => i.itemId === 0x0f84),
      shelf.find((i) => i.itemId === DAGGER),
    ];
    assert.ok(garlic && daggers);
    // Five hundred of what piles up; what does not is kept as before.
    assert.deepEqual([garlic.amount, daggers.amount], [500, 20]);
    const gold = (): number =>
      s.world.items
        .childrenOf(s.world.items.equippedOn(1, 21)?.serial ?? 0)
        .filter((i) => i.itemId === GOLD)
        .reduce((sum, i) => sum + i.amount, 0);
    trade.buy(buyer, grocer.serial, [{ serial: garlic.serial, amount: 25 }]);
    assert.equal(gold(), 1000 - 25 * 3);
    // Twenty-five bought: two gold dearer each.
    trade.buy(buyer, grocer.serial, [{ serial: garlic.serial, amount: 1 }]);
    assert.equal(gold(), 1000 - 25 * 3 - 5);
    // Sold back at three quarters of that, and every ten sold takes a gold off.
    const sold = s.world.items
      .childrenOf(s.world.items.equippedOn(1, 21)?.serial ?? 0)
      .find((i) => i.itemId === 0x0f84);
    assert.ok(sold);
    const before = gold();
    trade.sell(buyer, grocer.serial, [{ serial: sold.serial, amount: 20 }]);
    assert.equal(gold(), before + 20 * Math.floor(5 * 0.75));
    trade.buy(buyer, grocer.serial, [{ serial: garlic.serial, amount: 1 }]);
    assert.equal(gold(), before + 20 * 3 - 3);
  });

  test('a name is a scripted kind first, then a plain thing; a name nothing is known by is left off the shelves and said once', async () => {
    const s = withTrade(scene());
    const warned: string[] = [];
    s.log.warn = (message) => void warned.push(message);
    const trade = new TradeSystem(s.world, new GameLoop(s.clock), s.npcs);
    trade.names = {
      version: () => s.scripts.version,
      find: (name) => s.scripts.named(name),
      make: (kind, place, amount) => s.scripts.createItem(kind, place, amount),
    };
    // A shard's own dagger: the name now means this, wherever it is used.
    s.scripts.builtin(item('dagger', { name: 'a fine dagger', graphic: DAGGER, hue: 0x35 }));
    // A kind that is simply every item of a graphic has no identity beyond the graphic.
    s.scripts.builtin(item('coin', { graphic: GOLD, everyOne: true }));
    s.scripts.builtin(
      creature('pedlar', {
        ...DUMMY,
        invulnerable: true,
        sells: [
          { item: 'dagger', price: 9, buys: 4 },
          { item: 'unicorn horn', price: 500 },
          { item: 'apple', price: 3 },
        ],
        alsoBuys: { coin: 1 },
      }),
    );
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.named('dagger'), {
      itemId: DAGGER,
      kind: 'dagger',
      hue: 0x35,
      label: 'a fine dagger',
    });
    assert.deepEqual(
      [s.scripts.named('coin'), s.scripts.named('apple'), s.scripts.named('unicorn horn')],
      [{ itemId: GOLD }, { itemId: 0x09d0 }, undefined],
    );
    // Loot and gifts take the same names.
    const buyer = s.player(1, 31, 30);
    assert.deepEqual(
      [
        s.give(buyer, 'apple', 3).itemId,
        s.give(buyer, 'dagger').data?.kind,
        s.give(buyer, 'coin', 5).data,
      ],
      [0x09d0, 'dagger', undefined],
    );

    const pedlar = s.npcs.spawn('pedlar', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(pedlar);
    trade.heard(buyer, 'vendor buy', []);
    trade.heard(buyer, 'vendor buy', []);
    assert.deepEqual(warned, [
      'system trade: a vendor lists "unicorn horn", which is not the name of anything; it is left off the shelves',
    ]);
    const shelves = s.world.items
      .childrenOf(s.world.items.equippedOn(pedlar.serial, 0x1a)?.serial ?? 0)
      .map((thing) => [thing.itemId, thing.hue]);
    assert.deepEqual(shelves, [
      [DAGGER, 0x35],
      [0x09d0, 0],
    ]);
  });
});

describe('scripts on disk', () => {
  // Inside the project, so that a script's import of the server's scripting module is found as a shard's would be.
  let dir: string;
  const write = (name: string, text: string): Promise<void> => writeFile(join(dir, name), text);
  const kind = (name: string, hits: number): string =>
    `import { creature } from '@uojs/server/scripting';\nexport default creature('${name}', { name: 'a ${name}', bodies: [1], hits: [${hits}, ${hits}], damage: [1, 2] });\n`;

  before(async () => {
    dir = await mkdtemp(join(import.meta.dirname, 'scripts-'));
    await mkdir(join(dir, 'creatures'));
  });
  after(() => rm(dir, { recursive: true, force: true }));

  test('every script in the folder is read; a bad one is reported and the rest are unaffected; reading again takes up changes', async () => {
    const s = scene();
    await write('creatures/imp.ts', kind('imp', 20));
    await write(
      'creatures/typed.ts',
      `import { creature, type Creature } from '@uojs/server/scripting';\nconst greet = (self: Creature): void => self.say('typed');\nexport default creature('typed', { basedOn: 'cow', name: 'a typed cow', onSpawn: greet });\n`,
    );
    await write(
      'two.mjs',
      `import { creature, item } from '@uojs/server/scripting';\nexport const a = creature('first of two', { basedOn: 'rabbit' });\nexport const b = item('second of two', { graphic: 0xeed });\n`,
    );
    await write('_helpers.ts', `export const shared = 1;\n`);
    await write(
      'broken.ts',
      `import { creature } from '@uojs/server/scripting';\nexport default creature('broken', {\n`,
    );
    await write('throws.ts', `throw new Error('not today');\n`);
    await write('empty.ts', `export const nothing = 1;\n`);
    await write(
      'nameless.ts',
      `import { creature } from '@uojs/server/scripting';\nexport default creature('nameless', { hits: [1, 1] });\n`,
    );
    await write(
      'orphan.ts',
      `import { creature } from '@uojs/server/scripting';\nexport default creature('orphan', { basedOn: 'unicorn of legend' });\n`,
    );
    await write('readme.txt', 'not a script');

    assert.deepEqual(await s.scripts.load(dir), {
      creatures: 5,
      items: 1,
      systems: 3,
      spells: 0,
      skills: 0,
      failed: 3,
    });
    const { creatures } = s.world.content;
    assert.deepEqual(
      [creatures['imp']?.hits, creatures['imp']?.name, creatures['imp']?.notoriety],
      [[20, 20], 'a imp', 3],
    );
    // Based on another kind, it has that kind's numbers and its own name; and a name of several words is one word as a key.
    assert.deepEqual(
      [creatures['typed']?.name, creatures['typed']?.hits, creatures['firstoftwo']?.bodies],
      ['a typed cow', [18, 18], [205]],
    );
    assert.ok(
      creatures['cow'] && !creatures['broken'] && !creatures['nameless'] && !creatures['orphan'],
    );
    assert.deepEqual(s.scripts.itemKinds(), [
      { key: 'second of two', name: 'second of two', graphic: 0xeed, hue: 0, plain: false },
    ]);

    const failures = Object.fromEntries(s.scripts.errors.map((e) => [e.where, e.message]));
    assert.deepEqual(Object.keys(failures).sort(), [
      'broken.ts',
      'empty.ts',
      'nameless.ts',
      'orphan.ts',
      'throws.ts',
    ]);
    assert.equal(failures['throws.ts'], 'not today');
    assert.equal(
      failures['empty.ts'],
      'it exports nothing made with creature(), item(), system(), spell(), skill() or kernel()',
    );
    assert.match(failures['nameless.ts'] ?? '', /needs bodies, hits and damage/);
    const summary = s.scripts.summary();
    assert.deepEqual(
      (summary.creatures as { key: string; file: string }[]).map((c) => [c.key, c.file]).sort(),
      [
        ['firstoftwo', 'two.mjs'],
        ['imp', 'creatures/imp.ts'],
        ['nameless', 'nameless.ts'],
        ['orphan', 'orphan.ts'],
        ['typed', 'creatures/typed.ts'],
      ],
    );

    // A creature already in the world takes up its kind's new numbers when the scripts are read again.
    const visitor = s.player(1, 31, 30);
    const imp = s.npcs.spawn('imp', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(imp && visitor);
    await write(
      'creatures/imp.ts',
      kind('imp', 99).replace("name: 'a imp'", "name: 'an imp', aggroRange: 6"),
    );
    await rm(join(dir, 'throws.ts'));
    assert.deepEqual(await s.scripts.load(), {
      creatures: 5,
      items: 1,
      systems: 3,
      spells: 0,
      skills: 0,
      failed: 2,
    });
    assert.deepEqual(
      [
        imp.npc?.definition.hits,
        imp.npc?.definition.aggroRange,
        s.world.content.creatures['imp']?.notoriety,
      ],
      [[99, 99], 6, 6],
    );
    s.clock.advance(3000);
    assert.equal(imp.combatant, visitor, 'it did not take up its new temper');

    // Reading the data files again does not lose the scripted kinds.
    s.world.content = {
      ...s.world.content,
      creatures: { cow: s.world.content.creatures['cow'] as never },
    };
    s.scripts.apply();
    assert.ok(s.world.content.creatures['imp'] && s.world.content.creatures['cow']);
  });
});

/** The scripts that come with the server, the built-in ones, and the ways staff reach scripts, on a running server. */
describe('settings a script offers, and switching scripts off', () => {
  let dir: string;
  before(async () => {
    dir = await mkdtemp(join(import.meta.dirname, 'scripts-'));
    await mkdir(join(dir, 'systems'));
    await mkdir(join(dir, 'spells'));
  });
  after(() => rm(dir, { recursive: true, force: true }));

  test('a system offers settings, reads them live, and they are kept; what will not do is refused', async () => {
    const s = scene();
    const seen: unknown[] = [];
    let mine: { limit: number; loud: boolean; greeting: string; mood: string } | undefined;
    s.scripts.builtin(
      system('tests', ({ settings, command }) => {
        mine = settings({
          limit: {
            label: 'The limit',
            help: 'How many.',
            type: 'number',
            default: 5,
            min: 1,
            max: 10,
            unit: 'things',
          },
          share: { label: 'The share', type: 'number', default: 0.5, min: 0, max: 1, step: 0.1 },
          loud: { label: 'Loud', type: 'boolean', default: false },
          greeting: { label: 'The greeting', type: 'text', default: 'Hail', maxLength: 8 },
          mood: { label: 'The mood', type: 'choice', default: 'calm', options: ['calm', 'cross'] },
        });
        command('limit', { help: 'Says the limit.', run: () => void seen.push(mine?.limit) });
      }),
    );
    await s.scripts.load(null);
    assert.ok(mine);
    assert.deepEqual([mine.limit, mine.loud, mine.greeting, mine.mood], [5, false, 'Hail', 'calm']);
    type Listed = {
      key: string;
      script: string;
      settings: {
        key: string;
        label: string;
        type: string;
        value: unknown;
        default: unknown;
        changed: boolean;
        unit?: string;
      }[];
    };
    const listed = (): Listed | undefined =>
      (s.scripts.summary().systems as Listed[]).find((sys) => sys.key === 'tests');
    assert.equal(listed()?.script, 'system:tests');
    assert.deepEqual(
      listed()?.settings.map((st) => [st.key, st.type, st.value, st.changed]),
      [
        ['limit', 'number', 5, false],
        ['share', 'number', 0.5, false],
        ['loud', 'boolean', false, false],
        ['greeting', 'text', 'Hail', false],
        ['mood', 'choice', 'calm', false],
      ],
    );
    assert.deepEqual(
      [listed()?.settings[0]?.label, listed()?.settings[0]?.unit],
      ['The limit', 'things'],
    );

    // Changed, it is what the script reads from then on, with no reading of the scripts again; and it is saved with the world.
    assert.deepEqual(s.scripts.setSetting('system:tests', 'limit', 8), {
      label: 'The limit',
      value: 8,
    });
    s.scripts.setSetting('system:tests', 'loud', true);
    s.scripts.setSetting('system:tests', 'mood', 'cross');
    s.scripts.setSetting('system:tests', 'share', 0.3);
    assert.deepEqual([mine.limit, mine.loud, mine.mood], [8, true, 'cross']);
    assert.deepEqual(s.world.scriptData.get('~scripts')?.get('system:tests'), {
      limit: 8,
      loud: true,
      mood: 'cross',
      share: 0.3,
    });
    assert.deepEqual(
      listed()?.settings.map((st) => st.changed),
      [true, true, true, false, true],
    );
    await s.scripts.load();
    assert.deepEqual(
      [mine.limit, mine.loud],
      [8, true],
      'reading the scripts again lost what was set',
    );

    // What a setting will not take is refused, and says why.
    assert.throws(
      () => s.scripts.setSetting('system:tests', 'limit', 11),
      /The limit: it cannot be more than 10/,
    );
    assert.throws(
      () => s.scripts.setSetting('system:tests', 'limit', 2.5),
      /it must be a whole number/,
    );
    assert.throws(() => s.scripts.setSetting('system:tests', 'limit', '3'), /it must be a number/);
    assert.throws(
      () => s.scripts.setSetting('system:tests', 'loud', 'yes'),
      /it is either on or off/,
    );
    assert.throws(
      () => s.scripts.setSetting('system:tests', 'greeting', 'Well met, traveller'),
      /it cannot be longer than 8 characters/,
    );
    assert.throws(
      () => s.scripts.setSetting('system:tests', 'mood', 'merry'),
      /it must be one of: calm, cross/,
    );
    assert.throws(
      () => s.scripts.setSetting('system:tests', 'nonesuch', 1),
      /there is no setting "nonesuch" on system tests/,
    );
    assert.throws(() => s.scripts.setSetting('system:nobody', 'limit', 1), /there is no setting/);
    assert.equal(mine.limit, 8);

    // Put back, it is as the script has it, and nothing is kept for it.
    assert.deepEqual(s.scripts.setSetting('system:tests', 'limit', undefined), {
      label: 'The limit',
      value: 5,
    });
    for (const key of ['loud', 'mood', 'share']) s.scripts.setSetting('system:tests', key, null);
    assert.deepEqual(
      [mine.limit, mine.loud, s.world.scriptData.get('~scripts')?.get('system:tests')],
      [5, false, undefined],
    );

    // What was kept and no longer fits what is offered is passed over, not obeyed.
    s.world.setScriptData('~scripts', 'system:tests', { limit: 99, loud: 'very' });
    assert.deepEqual([mine.limit, mine.loud], [5, false]);

    // A script whose own default would be refused is a mistake in the script, and is reported as one.
    s.scripts.builtin(
      system(
        'muddled',
        ({ settings }) =>
          void settings({ limit: { label: 'L', type: 'number', default: 20, max: 10 } }),
      ),
    );
    await s.scripts.load();
    assert.match(
      s.scripts.errors.at(-1)?.message ?? '',
      /the setting "limit" has a default that it would not itself accept/,
    );
  });

  test('a spell, a skill, a creature and an item offer settings in their scripts, read by what they are and their name', async () => {
    const s = withMagic(scene());
    s.scripts.builtin(
      creature('dummy', {
        ...DUMMY,
        settings: { temper: { label: 'Temper', type: 'number', default: 3 } },
      }),
    );
    s.scripts.builtin(
      item('lucky coin', {
        graphic: 0x0eed,
        settings: { luck: { label: 'Luck', type: 'boolean', default: true } },
      }),
    );
    s.scripts.builtin(
      skill('Begging', {
        settings: { alms: { label: 'Alms', type: 'number', default: 2, min: 0 } },
        use: (by) =>
          void by.tell(`alms ${String(by.engine.settingsOf('skill', 'Begging')['alms'])}`),
      }),
    );
    s.scripts.builtin(
      spell('sting', {
        words: 'An Test',
        circle: 1,
        target: 'harmful',
        settings: { harm: { label: 'Harm it does', type: 'number', default: 4, min: 0, max: 50 } },
        cast: (caster, { being }) =>
          void being?.damage(Number(caster.engine.settingsOf('spell', 'sting')['harm'])),
      }),
    );
    await s.scripts.load(null);
    const { engine } = s.scripts.being(s.player(1, 30, 30));
    assert.deepEqual(
      [
        engine.settingsOf('item', 'lucky coin'),
        engine.settingsOf('skill', 'begging'),
        engine.settingsOf('spell', 'Sting'),
      ],
      [{ luck: true }, { alms: 2 }, { harm: 4 }],
    );
    // A creature's own settings stand beside the numbers every creature has.
    const dummy = engine.settingsOf('creature', 'dummy');
    assert.deepEqual(
      [dummy['temper'], dummy['hitsMax'], Object.keys(dummy).length > 10],
      [3, 100, true],
    );
    assert.deepEqual(engine.settingsOf('spell', 'no such spell'), {});
    type Listed = { key: string; settings: { key: string; value: unknown }[] };
    const summary = s.scripts.summary();
    assert.deepEqual(
      (summary.spells as Listed[])
        .find((sp) => sp.key === 'sting')
        ?.settings.map((st) => [st.key, st.value]),
      [['harm', 4]],
    );
    assert.ok(
      ((s.scripts.settingsFor('creature:dummy')?.settings ?? []) as { key: string }[]).some(
        (st) => st.key === 'temper',
      ),
      'a creature has its own settings beside its numbers, had by asking for them',
    );
    s.scripts.setSetting('spell:sting', 'harm', 9);
    s.scripts.setSetting('item:lucky coin', 'luck', false);
    assert.deepEqual(
      [engine.settingsOf('spell', 'sting'), engine.settingsOf('item', 'lucky coin')],
      [{ harm: 9 }, { luck: false }],
    );
  });

  test("a script switched off is passed over, and switched on it is back; one that stood in for the game's lets the game's back in", async () => {
    const s = scene();
    await writeFile(
      join(dir, 'systems', 'greeter.ts'),
      `import { system } from '@uojs/server/scripting';\nexport default system('greeter', ({ provide }) => provide('greeter', { hail: () => 'Hail' }));\n`,
    );
    await writeFile(
      join(dir, 'spells', 'chill.ts'),
      `import { spell } from '@uojs/server/scripting';\nexport default spell('chill', { words: 'An Flam', circle: 2, cast: () => undefined });\n`,
    );
    await s.scripts.load(dir);
    type Listed = { key: string; ref: string };
    const refOf = (kind: 'systems' | 'spells', key: string): string | undefined =>
      (s.scripts.summary()[kind] as Listed[]).find((it) => it.key === key)?.ref;
    const greeter = refOf('systems', 'greeter');
    assert.equal(greeter, 'systems/greeter.ts#system:greeter');
    assert.ok(s.world.services.has('greeter') && refOf('spells', 'chill'));
    assert.ok(greeter);

    const counts = await s.scripts.switchScript(greeter, false);
    assert.deepEqual(
      [counts.systems, s.world.services.has('greeter'), refOf('systems', 'greeter')],
      [3, false, undefined],
    );
    assert.deepEqual(s.scripts.summary().off, [
      { ref: greeter, made: 'system', key: 'greeter', file: 'systems/greeter.ts', game: false },
    ]);
    assert.deepEqual(s.world.scriptData.get('~scripts')?.get('off'), [greeter]);
    // It stays off through another reading of the scripts, and is back when switched on.
    await s.scripts.load();
    assert.equal(s.world.services.has('greeter'), false);
    await s.scripts.switchScript(greeter, true);
    assert.deepEqual(
      [
        s.world.services.has('greeter'),
        s.scripts.summary().off,
        s.world.scriptData.get('~scripts')?.get('off'),
      ],
      [true, [], undefined],
    );
    await assert.rejects(
      s.scripts.switchScript('systems/nonesuch.ts#system:nonesuch', false),
      /there is no such script to switch/,
    );
    assert.deepEqual(s.scripts.errors, []);
  });
});

describe("a shard's own in place of the game's", () => {
  let dir: string;
  before(async () => {
    dir = await mkdtemp(join(import.meta.dirname, 'scripts-'));
    await mkdir(join(dir, 'systems'));
    await mkdir(join(dir, 'engines'));
  });
  after(() => rm(dir, { recursive: true, force: true }));

  test("a system of the same name as one of the game's is the one that runs, and is asked in its place", async () => {
    const s = scene();
    withGame(s.scripts);
    // A shard where every wound is twice as deep, and nothing else of the fight is changed but that there is none.
    await writeFile(
      join(dir, 'systems', 'combat.ts'),
      `import { system, type Being } from '@uojs/server/scripting';
export default system('combat', ({ provide }) => {
  provide('combat', {
    setHits: (who: Being, hits: number) => who.setHits(hits),
    recover: () => undefined,
    canFight: () => false,
    attack: () => false,
    stop: () => undefined,
    absorbed: (_target: Being, damage: number) => damage,
    damage: (target: Being, amount: number) => target.setHits(target.hits - amount * 2),
    kill: () => undefined,
    resurrect: () => false,
    handsChanged: () => undefined,
  });
});
`,
    );
    await s.scripts.load(dir);
    assert.deepEqual(
      s.scripts.errors,
      [],
      "taking the place of one of the game's is not a mistake",
    );
    const systems = s.scripts.summary().systems as { key: string; file: string }[];
    assert.deepEqual(
      systems.filter((sys) => sys.key === 'combat').map((sys) => sys.file),
      ['systems/combat.ts'],
    );
    assert.ok(
      systems.some((sys) => sys.key === 'magic' && sys.file !== 'systems/magic.ts'),
      "the rest of the game is still the game's",
    );

    const mobile = s.player(1, 30, 30);
    s.combat.damage(mobile, 5);
    assert.equal(mobile.hits, mobile.hitsMax - 10, "the server asked the shard's system");
    // And so do the handles the other scripts use.
    s.scripts.being(mobile).damage(3);
    assert.equal(mobile.hits, mobile.hitsMax - 16);
    assert.equal(s.combat.attack(mobile, mobile), false);

    // Taken away again, the game's own is back.
    await rm(join(dir, 'systems', 'combat.ts'));
    await s.scripts.load();
    s.combat.setHits(mobile, mobile.hitsMax);
    s.combat.damage(mobile, 5);
    assert.equal(mobile.hits, mobile.hitsMax - 5);
  });

  test("an engine in a shard's folder is read in place of the game's, and the game's where the shard has none", async () => {
    await writeFile(
      join(dir, 'engines', 'combat.ts'),
      `export const whose = 'the shard';\nexport class CombatSystem {}\n`,
    );
    const folders = [dir, GAME_DIR];
    const own = await loadEngine<{ whose?: string; CombatSystem: unknown }>('combat', folders);
    assert.equal(own.whose, 'the shard');
    const games = await loadEngine<{ whose?: string; MagicSystem: unknown }>('magic', folders);
    assert.deepEqual([games.whose, typeof games.MagicSystem], [undefined, 'function']);
    // A shard with no folder at all is no obstacle, and an engine that is nowhere is said to be.
    assert.equal(
      typeof (await loadEngine<{ MagicSystem: unknown }>('magic', [null, GAME_DIR])).MagicSystem,
      'function',
    );
    await assert.rejects(
      loadEngine('nonesuch', folders),
      /the engine "nonesuch" is in none of the scripts folders/,
    );
  });
});

describe('scripts on a running server', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];
  const start = async (): Promise<void> => {
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      scriptsDir: EXAMPLES,
      staffAccounts: { boss: 'admin' },
    });
    await server.listen();
  };
  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        cityIndex: 1,
      });
    return client;
  };
  /**
   * The window open on a client with a line holding these words, whatever its kind (the examples'
   * windows are laid out by the window library, which numbers kinds as it will); waits for it.
   */
  const windowOf = async (
    client: UoClient,
    words: string,
  ): Promise<{ serial: number; lines: string[]; layout: string }> => {
    const find = () =>
      [...client.gumps].find(([, gump]) => gump.lines.some((line) => line.includes(words)));
    await client.until(() => find() !== undefined, `a window with "${words}"`);
    const [serial, gump] = find()!;
    return { serial, lines: gump.lines, layout: gump.layout };
  };
  const read = (path: string, query = ''): Record<string, unknown> =>
    server.actions.reads[path]?.('test', new URLSearchParams(query)) as Record<string, unknown>;
  const act = async (path: string, body: Record<string, unknown> = {}): Promise<string> => {
    const result = await server.actions.actions[path]?.run(body, 'test');
    return typeof result === 'string' ? result : (result?.message ?? '');
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-scripts-'));
    await start();
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('the examples that come with the server all load, beside the built-in ones', () => {
    const whole = read('/api/scripts') as {
      creatures: { key: string; file: string; abilities: string[]; hooks: string[] }[];
      items: { key: string; file: string; everyOne: boolean }[];
      errors: unknown[];
    };
    assert.deepEqual(whole.errors, []);
    // The game's animals and monsters are hundreds, each a file of its own: counted here, and looked at in a test of their own.
    const bestiary = whole.creatures.filter(
      (c) => c.file.startsWith('game/') && inBestiary(c.file.slice('game/'.length)),
    );
    // Those that came with expansions after the world's are listed apart, as from another era: this pre-AOS world has
    // two hundred and fifty and more of its own (Age of Shadows' own, the arcane daemon and the rest, among the later).
    assert.ok(bestiary.length > 250, `${bestiary.length} animals and monsters`);
    const summary = { ...whole, creatures: whole.creatures.filter((c) => !bestiary.includes(c)) };
    const systems = (
      summary as unknown as {
        systems: {
          key: string;
          file: string;
          commands: { name: string }[];
          regions: { name: string }[];
          timers: number;
        }[];
      }
    ).systems;
    const systemsListed = systems.map((sys) => [
      sys.key,
      sys.file,
      sys.commands.map((c) => c.name),
      sys.regions.map((r) => r.name),
      sys.timers,
    ]);
    // The examples' systems, exactly; the game's are too many to list here, and grow, so a few of each sort.
    assert.deepEqual(
      systemsListed.filter(([, file]) => !String(file).startsWith('game/')),
      [
        ['academy', 'systems/academy.ts', [], ['the academy'], 0],
        ['character-sheet', 'systems/character-sheet.ts', ['sheet'], [], 0],
        ['cinder-warden', 'creatures/cinder-warden.ts', [], [], 0],
        ['fellowships', 'systems/fellowships.ts', ['fellowship', 'f'], [], 0],
        ['harvest-fair', 'systems/harvest-fair.ts', ['fair'], [], 0],
        ['noticeboard', 'systems/noticeboard.ts', ['notices'], [], 0],
        ['pit-fighting', 'systems/pit-fighting.ts', ['pit'], [], 0],
        ['sanctuary', 'systems/sanctuary.ts', [], ['the sanctuary'], 1],
        ['sunken-crypt', 'systems/sunken-crypt.ts', ['crypt'], [], 0],
      ],
    );
    for (const key of [
      'afflictions',
      'boats',
      'champion-spawns',
      'combat',
      'crafting',
      'guilds',
      'houses',
      'law',
      'magic',
      'parties',
      'pets',
      'props',
      'staff',
      'trade',
      'treasure-maps',
      'world-spawns',
      'young',
    ])
      assert.ok(
        systemsListed.some(([one]) => one === key),
        'a system: ' + key,
      );
    assert.deepEqual(systemsListed.find(([one]) => one === 'staff')?.[2], [
      'self',
      'multi',
      'm',
      'serial',
      'area',
      'range',
      'screen',
      'region',
      'contained',
      'everyone',
      'ipaddress',
      'facet',
      'world',
      'global',
      'count',
      'list',
      'where',
      'who',
      'tele',
      'move',
      'go',
      'places',
      'add',
      'static',
      'spawn',
      'spawner',
      'spawners',
      'delspawner',
      'clear',
      'res',
      'kill',
      'hide',
      'unhide',
      'freeze',
      'unfreeze',
      'squelch',
      'unsquelch',
      'blessed',
      'kick',
      'shavehead',
      'shavebeard',
      'firewall',
      'tell',
      'bc',
      'sm',
      'delete',
      'remove',
      'dupe',
      'wipe',
      'wipeitems',
      'wipenpcs',
      'get',
      'set',
      'increase',
      'inc',
      'kind',
      'gettype',
      'addtopack',
      'addtocont',
      'bringtopack',
      'shutdown',
      'skill',
      'setskill',
      'house',
      'demolish',
      'houses',
      'save',
      'stats',
    ]);
    assert.deepEqual(systemsListed.find(([one]) => one === 'props')?.[2], ['props']);
    const academy = (
      summary as unknown as {
        systems: {
          key: string;
          rules: string[];
          adjusts: string[];
          regions: { shapes: unknown[] }[];
        }[];
      }
    ).systems.find((sys) => sys.key === 'academy');
    assert.deepEqual(
      [academy?.rules, academy?.adjusts, academy?.regions[0]?.shapes],
      [['buy'], ['skillGain'], [{ circle: [1430, 1650, 8] }]],
    );
    const more = summary as unknown as {
      systems: { key: string; rules: string[] }[];
      spells: {
        key: string;
        file: string;
        id: number;
        book: number | null;
        replaces: string | null;
        circle: number;
      }[];
      skills: { key: string; file: string; delay: number }[];
    };
    assert.deepEqual(more.systems.find((sys) => sys.key === 'sanctuary')?.rules, ['harm']);
    // Every spell of the book is one of the game's scripts, each in a file of its own; the example is the one that is in no book.
    assert.deepEqual(
      [
        more.spells.length,
        more.spells.filter((sp) => sp.book !== null && sp.file.startsWith('game/spells/')).length,
      ],
      [65, 64],
    );
    assert.deepEqual(
      more.spells.slice(0, 2).map((sp) => [sp.key, sp.file, sp.book]),
      [
        ['clumsy', 'game/spells/magery/circle-1/clumsy.ts', 1],
        ['create food', 'game/spells/magery/circle-1/create-food.ts', 2],
      ],
    );
    assert.deepEqual(more.spells.at(-1), {
      key: 'frost bolt',
      name: 'frost bolt',
      file: 'spells/frost-bolt.ts',
      id: 1000,
      circle: 3,
      words: 'Des Flam Por',
      target: 'harmful',
      book: null,
      replaces: null,
      reagents: ['black pearl', 'nightshade'],
      ref: 'spells/frost-bolt.ts#spell:frost bolt',
      script: 'spell:frost bolt',
      settings: [],
    });
    // What using a skill does is a script too: the game's own (its Begging here replaced by the example's), and the examples' two.
    assert.deepEqual(
      more.skills
        .filter((sk) => sk.file.startsWith('game/'))
        .map((sk) => sk.key)
        .sort(),
      [
        'Anatomy',
        'Animal Lore',
        'Animal Taming',
        'Arms Lore',
        'Detecting Hidden',
        'Discordance',
        'Evaluating Intelligence',
        'Forensic Evaluation',
        'Hiding',
        'Imbuing',
        'Inscription',
        'Item Identification',
        'Meditation',
        'Peacemaking',
        'Poisoning',
        'Provocation',
        'Remove Trap',
        'Spirit Speak',
        'Stealing',
        'Stealth',
        'Taste Identification',
        'Tracking',
      ],
    );
    assert.deepEqual(more.skills.filter((sk) => !sk.file.startsWith('game/')).map(bare), [
      { key: 'Begging', file: 'skills/begging.ts', id: 6, delay: 10, own: false, usable: true },
      { key: 'Foraging', file: 'skills/foraging.ts', id: null, delay: 8, own: true, usable: true },
    ]);
    // The people and the summoned, by hand and written from ServUO's vendors (the townsfolk); the examples' own besides.
    for (const key of [
      'alchemist',
      'ancientwyrm',
      'animaltrainer',
      'architect',
      'armourer',
      'baker',
      'banker',
      'blacksmith',
      'bladespirits',
      'boglurker',
      'cinderhound',
      'cinderwarden',
      'bowyer',
      'butcher',
      'carpenter',
      'cook',
      'energyvortex',
      'farmer',
      'guard',
      'healer',
      'herbalist',
      'mage',
      'mapmaker',
      'provisioner',
      'realestatebroker',
      'summonedairelemental',
      'summoneddaemon',
      'summonedearthelemental',
      'summonedfireelemental',
      'summonedwaterelemental',
      'tailor',
      'tinker',
      'towncrier',
      'gossip',
      'weaponsmith',
      'wyrmling',
    ])
      assert.ok(
        summary.creatures.some((c) => c.key === key),
        'a creature: ' + key,
      );
    assert.ok(
      summary.creatures.filter((c) => c.file.startsWith('game/people/townsfolk/')).length >= 40,
      'the townsfolk',
    );
    // Coloured ore and ingots are a kind each, in one file (game/crafting/materials.ts); the rest are listed by name.
    // So are the twenty potions (game/items/potions-items.ts).
    const potions = new Set(
      summary.items.filter((i) => i.file === 'game/items/potions-items.ts').map((i) => i.key),
    );
    assert.equal(potions.size, 20);
    const coloured = (key: string): boolean =>
      (/ (ore|ingots)$/.test(key) && key !== 'ore') || potions.has(key);
    assert.equal(
      summary.items.filter((i) => coloured(i.key) && i.file === 'game/crafting/materials.ts')
        .length,
      16,
    );
    assert.deepEqual(
      summary.items
        .filter((i) => !i.file.startsWith('game/'))
        .map((i) => i.key)
        .sort(),
      [
        'crypt door',
        'ember shard',
        'emberheart staff',
        'healing potion',
        'longsword of fire',
        'pit stone',
        'rusty trap',
        'tome of frost',
        "traveller's flask",
        'wand of frost',
      ],
    );
    // What the game has always had is written as scripts too, inside the server.
    const game = [...summary.creatures, ...summary.items]
      .filter((k) => k.file.startsWith('game/') && !coloured(k.key))
      .map((k) => k.key)
      .sort();
    // A few of each sort, to see each sort is there: the game's kinds are too many to list here, and grow.
    for (const key of [
      'alchemist',
      'ankh',
      'bandage',
      'banker',
      'blank map',
      'chest',
      'craft tool',
      'door',
      'dough',
      'ethereal horse',
      'food',
      'gathering tool',
      'guard',
      'lockpick',
      'map of britain',
      'moongate',
      'ore',
      'public moongate',
      'recall rune',
      'runebook',
      'spell scroll',
      'spellbook',
      'summoneddaemon',
      'tinker',
      'treasure map',
    ])
      assert.ok(game.includes(key), 'the game has ' + key);
    assert.equal(new Set(game).size, game.length, 'each kind once');
    assert.equal(
      [...summary.creatures, ...summary.items].filter((k) => k.file === 'built in').length,
      0,
      'nothing of the game is built into the server any more',
    );
    const wyrm = summary.creatures.find((c) => c.key === 'ancientwyrm');
    assert.deepEqual(
      [wyrm?.file, wyrm?.abilities, wyrm?.hooks],
      [
        'creatures/ancient-wyrm.ts',
        ['fire breath', 'summons wyrmling', 'enrages'],
        ['onNotice', 'onDeath'],
      ],
    );
    assert.deepEqual(
      summary.creatures.find((c) => c.key === 'healer')?.file,
      'game/people/townsfolk/healer.ts',
    );
    assert.deepEqual(
      [
        summary.items.find((i) => i.key === 'bandage')?.everyOne,
        summary.items.find((i) => i.key === 'bandage')?.file,
      ],
      [true, 'game/skills/bandaging.ts'],
    );

    const listed = (
      read('/api/creatures', 'q=wyrm')['creatures'] as {
        key: string;
        scripted: boolean;
        abilities: string[];
      }[]
    ).map((c) => [c.key, c.scripted, c.abilities.length]);
    // The ice wyrm came with a later expansion than this world's (Exploring the Deep), and is not among them.
    assert.deepEqual(listed, [
      ['wyrmling', true, 1],
      ['ancientwyrm', true, 3],
      ['shadowwyrm', true, 3],
      ['whitewyrm', true, 1],
    ]);
  });

  test('a scripted townsperson greets, answers and bows to a player; a scripted item is found, made, used and saved', async () => {
    const boss = await join_('boss');
    const serial = boss.player?.serial ?? 0;
    const { x, y } = boss.position;
    assert.match(
      await act('/api/creatures/spawn', { kind: 'gossip', x: x + 1, y, count: 1 }),
      /Spawned 1/,
    );
    await boss.until(
      () => [...boss.mobiles.values()].some((m) => m.body === 400 || m.body === 401),
      'the crier to appear',
    );
    // Staff are not greeted as prey would be, so the crier is spoken to.
    boss.say('What news?');
    await boss.until(
      () => boss.journal.some((line) => /the gossip: The roads north of town/.test(line)),
      'the news',
    );
    const crier = [...boss.mobiles.values()].find(
      (m) => m.serial !== serial && (m.body === 400 || m.body === 401),
    );
    assert.ok(crier);
    await boss.use(crier.serial);
    await boss.until(
      () => boss.journal.some((line) => /the gossip: Good day to you, Boss\./.test(line)),
      'the greeting',
    );
    assert.equal(crier.notoriety, 7);

    // Found by name, ahead of the bare graphics, and made as its kind.
    const found = read('/api/items/search', "q=traveller's flask") as {
      kinds: { kind: string; itemId: number; name: string }[];
    };
    assert.deepEqual(found.kinds, [
      { kind: "traveller's flask", itemId: 0x0f0b, name: "a traveller's flask", stackable: false },
    ]);
    await assert.rejects(
      act('/api/items/create', { kind: 'no such thing', character: serial }),
      /no kind of item called/,
    );
    assert.match(
      await act('/api/items/create', { kind: "traveller's flask", character: serial }),
      /Boss's pack/,
    );
    const pack = boss.backpack;
    assert.ok(pack);
    const flask = (await boss.openContainer(pack.serial)).find((i) => i.itemId === 0x0f0b);
    assert.ok(flask);
    assert.equal(await boss.look(flask.serial), "a traveller's flask");

    const mobile = server.ctx.world.mobiles.get(serial);
    assert.ok(mobile);
    mobile.stam = 1;
    await boss.use(flask.serial);
    await boss.until(
      () => boss.systemMessages.includes('You take a draught and feel less weary.'),
      'the draught',
    );
    assert.equal(mobile.stam, 21);
    assert.equal(await boss.look(flask.serial), "a traveller's flask (4 left)");

    // What the flask remembers is saved with it, and is there after a restart.
    boss.disconnect();
    await server.stop();
    await start();
    const saved = server.ctx.world.items.get(flask.serial);
    assert.deepEqual(saved?.data, {
      kind: "traveller's flask",
      name: "a traveller's flask (4 left)",
      props: { draughts: 4 },
    });
  });

  test('a scripted shopkeeper sells by name, scripted kinds and plain things alike, and buys them back', async () => {
    const boss = await join_('boss');
    const serial = boss.player?.serial ?? 0;
    const { x, y } = boss.position;
    assert.match(
      await act('/api/creatures/spawn', { kind: 'herbalist', x: x - 1, y, count: 1 }),
      /Spawned 1/,
    );
    await boss.until(
      () =>
        boss.journal.length >= 0 &&
        [...boss.mobiles.values()].some((m) => m.x === x - 1 && (m.body === 400 || m.body === 401)),
      'the herbalist',
    );
    const listed = (
      read('/api/creatures', 'q=herbalist')['creatures'] as { key: string; sells: number }[]
    )[0];
    assert.deepEqual([listed?.key, listed?.sells], ['herbalist', 5]);

    // A scripted kind goes by its own name and colour; a plain thing by the client's name for its graphic.
    const wares = await boss.browse();
    assert.deepEqual(
      wares.map((w) => [w.name, w.price, w.amount]),
      [
        ['a healing potion', 15, 20],
        ["a traveller's flask", 40, 5],
        [String(1020000 + 0x0f0e), 5, 20],
        [String(1020000 + 0x0f85), 3, 20],
        [String(1020000 + 0x0f84), 3, 20],
      ],
    );
    const line = (name: string): number => wares.find((w) => w.name === name)?.serial ?? 0;
    await boss.buy([
      { serial: line('a healing potion'), amount: 3 },
      { serial: line(String(1020000 + 0x0f0e)), amount: 2 },
    ]);
    await boss.until(
      () =>
        boss.journal.some((entry) =>
          /Here are the goods you requested|total of thy purchase/.test(entry),
        ),
      'the sale',
    );

    // What was bought as a kind is that kind, with its behaviour; what was bought plain is plain.
    const pack = server.ctx.world.items.equippedOn(serial, 21);
    assert.ok(pack);
    const owned = (): ItemRecord[] => [...server.ctx.world.items.childrenOf(pack.serial)];
    const potions = owned().filter((thing) => thing.data?.kind === 'healing potion');
    assert.equal(
      potions.reduce((sum, thing) => sum + thing.amount, 0),
      3,
    );
    assert.equal(
      owned()
        .filter((thing) => thing.itemId === 0x0f0e && thing.data?.kind === undefined)
        .reduce((sum, thing) => sum + thing.amount, 0),
      2,
    );
    const sold = server.ctx.world.events
      .since(0)
      .filter((event) => event.type === 'vendor.bought')
      .at(-1);
    assert.deepEqual(sold?.data['items'], [
      { itemId: 0x0f0c, amount: 3, kind: 'healing potion' },
      { itemId: 0x0f0e, amount: 2 },
    ]);
    const mobile = server.ctx.world.mobiles.get(serial);
    assert.ok(mobile && potions[0]);
    server.ctx.combat.setHits(mobile, 20);
    await boss.use(potions[0].serial);
    await boss.until(() => (boss.player?.hits ?? 0) > 20, 'the potion to heal');

    // It buys back what it says it buys: the kind as the kind, at the kind's price, and things it only buys.
    server.ctx.scripts.createItem(
      'nightshade',
      { kind: 'container', parent: pack.serial, x: 1, y: 1 },
      4,
    );
    // A plain bottle of the potion's graphic is not a healing potion, and the alchemist does not take it for one.
    const lookalike = server.ctx.world.items.create(
      0x0f0c,
      { kind: 'container', parent: pack.serial, x: 2, y: 2 },
      1,
    );
    const offers = await boss.offers();
    const priced = offers.map((offer) => [offer.name, offer.price]).sort();
    assert.ok(
      priced.some(([name, price]) => name === 'a healing potion' && price === 7),
      JSON.stringify(priced),
    );
    assert.ok(priced.some(([name, price]) => name === String(1020000 + 0x0f0e) && price === 3));
    assert.ok(priced.some(([name, price]) => name === String(1020000 + 0x0f88) && price === 2));
    assert.equal(
      offers.some((offer) => offer.serial === lookalike.serial),
      false,
      'a plain bottle was taken for a potion',
    );
    boss.disconnect();
  });

  test('fellowships, a whole feature in one script: founded, joined, spoken in, and still there after a restart', async () => {
    const founder = await join_('boss');
    const recruit = await join_('pat');
    const says = (client: UoClient, pattern: RegExp, what: string): Promise<void> =>
      client.until(() => client.systemMessages.some((line) => pattern.test(line)), what);

    // A player's own help now lists what the system added.
    recruit.say('[help');
    await says(
      recruit,
      /^\[fellowship \[create \| invite \| leave\] - your fellowship/,
      'the list of commands',
    );
    recruit.say('[fellowship');
    await says(recruit, /You belong to no fellowship/, 'being told so');

    // Founding asks for a name in a window. Staff found for nothing.
    founder.say('[fellowship create');
    // The library's `ask`: OKAY is button 1, the box to type in is entry 1.
    const naming = await windowOf(founder, 'What shall it be called?');
    founder.pressGump(naming.serial, 1, { 1: 'Stormhold' });
    await says(founder, /You have founded Stormhold\./, 'the founding');
    assert.ok(
      server.ctx.world.events
        .since(0)
        .some(
          (event) => event.type === 'fellowships.created' && event.data['name'] === 'Stormhold',
        ),
    );

    // Inviting is a click on someone, who is then asked in a window.
    founder.say('[fellowship invite');
    await founder.waitForTarget();
    founder.targetObject(recruit.player?.serial ?? 0);
    const invitation = await windowOf(recruit, 'Boss invites you to join Stormhold.');
    assert.ok(invitation.lines.includes('Join'), 'Join is its first button');
    recruit.pressGump(invitation.serial, 1);
    await says(founder, /^\[Stormhold\] Pat has joined\.$/, 'the news of it');

    recruit.say('[f well met');
    await says(founder, /^\[Stormhold\] Pat: well met$/, 'guild talk');
    founder.say('[fellowship');
    await says(founder, /^Stormhold: Boss \(leader\); Pat\.$/, 'the roll');

    // The roll and each member's place on it are saved, and are there after a restart.
    founder.disconnect();
    recruit.disconnect();
    await server.stop();
    await start();
    const back = await join_('pat');
    await says(back, /^\[Stormhold\] You are the only one here\.$/, 'being greeted as a member');
    back.say('[fellowship');
    await says(back, /^Stormhold: Boss \(leader\), away; Pat\.$/, 'the roll after a restart');
    back.say('[fellowship leave');
    await says(back, /You have left Stormhold\./, 'leaving');
    back.disconnect();
  });

  test('the newer examples in play: a noticeboard window, begging, a wand that casts a scripted spell, and rules', async () => {
    const pat = await join_('pat');
    const says = (client: UoClient, pattern: RegExp, what: string): Promise<void> =>
      client.until(() => client.systemMessages.some((line) => pattern.test(line)), what);
    const { world, npcs, scripts } = server.ctx;
    const mobile = world.mobiles.get(pat.player?.serial ?? 0);
    assert.ok(mobile);

    // The noticeboard: a window of the script's own, read, written on and ticked.
    pat.say('[notices');
    let board = await windowOf(pat, 'The board is bare.');
    assert.ok(board.lines.some((line) => line.includes('The noticeboard')));
    assert.ok(board.lines.includes('Pin up a notice:'));
    pat.pressGump(board.serial, 1, { 1: 'Arrows for sale' });
    await says(pat, /Your notice is pinned to the board\./, 'the notice going up');
    pat.say('[notices');
    board = await windowOf(pat, 'Pat: Arrows for sale');
    assert.ok(board.layout.includes('{ checkbox '), "one's own notice can be ticked");
    pat.pressGump(board.serial, 1, { 1: '' }, [1]);
    await says(pat, /Taken down\./, 'the notice coming down');
    assert.deepEqual(world.scriptData.get('noticeboard')?.get('notices'), []);

    // Begging, which the server has no way of its own to use: from the skill list, then a click.
    const crier = npcs.spawn(
      'gossip',
      { map: mobile.map, x: mobile.x + 1, y: mobile.y, z: mobile.z },
      0,
    );
    assert.ok(crier);
    pat.useSkill(6);
    await pat.waitForTarget();
    pat.targetObject(crier.serial);
    await says(
      pat,
      /They take pity on you and give you \d+ gold\.|They seem unwilling to give you any money\./,
      'an answer to the begging',
    );

    // The wand: a scripted item casting a scripted spell, with no book and no reagents.
    scripts.being(mobile).setSkill('Magery', 100);
    mobile.mana = 50;
    const wand = scripts.createItem('wand of frost', {
      kind: 'container',
      parent: pat.backpack?.serial ?? 0,
      x: 10,
      y: 10,
    });
    const rabbit = npcs.spawn(
      'rabbit',
      { map: mobile.map, x: mobile.x, y: mobile.y + 2, z: mobile.z },
      0,
    );
    assert.ok(wand && rabbit);
    const full = rabbit.hits;
    for (let tries = 0; tries < 6 && rabbit.hits === full && !rabbit.dead; tries++) {
      await pat.use(wand.serial);
      await pat.waitForTarget();
      pat.targetObject(rabbit.serial);
      // The spell's end is the server's, which sends nothing when the recovery passes: so look, not wait for a packet.
      for (let wait = 0; wait < 200; wait++) {
        if (
          mobile.castTimer === undefined &&
          !mobile.spellTarget &&
          server.ctx.loop.now() >= mobile.nextSpellAt
        )
          break;
        await new Promise((done) => setTimeout(done, 50));
      }
      await pat.ping();
    }
    assert.ok(rabbit.dead || rabbit.hits < full, 'the frost bolt landed');
    assert.ok(Number(wand.data?.props?.['charges']) < 15, 'each casting begun uses a charge');
    assert.ok(
      world.events
        .since(0)
        .some((event) => event.type === 'spell.cast' && event.data['spell'] === 'frost bolt'),
    );

    // A skill of the shard's own, from the window that lists them.
    pat.say('[help');
    await says(pat, /^\[skills - the skills this shard adds/, 'the list of commands');
    pat.say('[skills');
    const skills = await windowOf(pat, 'Foraging: 0.0');
    assert.ok(skills.lines.includes('Use Foraging'));
    // Begging, a moment ago, started the clock every skill shares; this is not about waiting it out.
    mobile.nextSkillAt = 0;
    pat.pressGump(skills.serial, 1);
    await says(
      pat,
      /You find \d+ (ginseng|garlic|mandrake root|nightshade)\.|You search the ground and find nothing of use\./,
      'something from foraging',
    );
    await says(
      pat,
      /Your skill in Foraging has increased by 0\.1\. It is now 0\.1\./,
      'word of having improved',
    );

    // A spell that is not in the book: learnt from a tome, then cast from the window that lists what is known.
    pat.say('[spells');
    pat.pressGump(
      (await windowOf(pat, 'You know no spells but those of the spellbook.')).serial,
      0,
    );
    const tome = scripts.createItem('tome of frost', {
      kind: 'container',
      parent: pat.backpack?.serial ?? 0,
      x: 20,
      y: 20,
    });
    assert.ok(tome);
    await pat.use(tome.serial);
    await says(pat, /You have learnt Frost Bolt\./, 'learning the spell');
    assert.deepEqual(
      [world.items.get(tome.serial), mobile.record.props?.['spells']],
      [undefined, ['frost bolt']],
    );
    for (const name of ['black pearl', 'nightshade']) scripts.being(mobile).give(name, 5);
    const target = npcs.spawn(
      'rabbit',
      { map: mobile.map, x: mobile.x + 2, y: mobile.y + 1, z: mobile.z },
      0,
    );
    assert.ok(target);
    const casts = world.events.since(0).filter((event) => event.type === 'spell.cast').length;
    await pat.until(
      () => server.ctx.loop.now() >= mobile.nextSpellAt,
      'the last spell to be recovered from',
    );
    pat.say('[spells');
    const book = await windowOf(pat, 'Cast frost bolt');
    assert.ok(
      book.lines.includes('frost bolt: Des Flam Por') &&
        book.lines.includes('Circle 3, black pearl, nightshade'),
      book.lines.join(' / '),
    );
    pat.pressGump(book.serial, 1);
    await pat.waitForTarget();
    pat.targetObject(target.serial);
    await pat.until(
      () => world.events.since(0).filter((event) => event.type === 'spell.cast').length > casts,
      'the casting',
    );

    // A window of placed parts.
    pat.say('[sheet');
    const sheet = await windowOf(pat, 'Spells beyond the book');
    assert.deepEqual(
      [
        sheet.lines.some((line) => line.includes('Pat')),
        // The figures are in the theme's gold, so their lines are markup around the words.
        sheet.lines.some((line) => line.includes('frost bolt')),
        sheet.lines.some((line) => line.includes('open country')),
      ],
      [true, true, true],
    );
    pat.pressGump(sheet.serial, 2); // Close

    // A packet the server has never heard of, which a script has said it will take; and one sent as it stands.
    scripts.builtin(
      system('test-packets', ({ onPacket }) => {
        onPacket(
          0xfe,
          (player, packet) => (
            player.send(systemMessage(`Got ${Buffer.from(packet).toString('hex')}.`)),
            true
          ),
          { length: 5 },
        );
      }),
    );

    // Rules, asked where the server handles each thing: speech, a step, using something.
    scripts.builtin(
      system('test-rules', ({ forbid, adjust }) => {
        adjust('buyPrice', (buyer, vendor, price) =>
          buyer.name === 'Pat' && vendor.name.endsWith('the mage') ? price * 2 : price,
        );
        adjust('sellPrice', () => 1);
        forbid('speak', (_speaker, text) => text.includes('plugh') && 'Not that word.');
        forbid('step', (who) => who.name === 'Pat');
        forbid('use', (_by, thing) => thing.kind === 'wand of frost' && 'It is too cold to hold.');
      }),
    );
    await scripts.load();
    // A system has a say in what a vendor asks and pays: this mage charges Pat double, and pays a coin for anything.
    const mage = npcs.spawn(
      'mage',
      { map: mobile.map, x: mobile.x + 1, y: mobile.y + 1, z: mobile.z },
      0,
    );
    assert.ok(mage);
    mage.name = 'Costwyn the mage';
    const wares = await pat.browse('costwyn buy');
    assert.equal(
      wares.find((ware) => ware.itemId === 0x0efa)?.price,
      36,
      'a spellbook is 18 to anyone else',
    );
    const offers = await pat.offers('costwyn sell');
    assert.ok(
      offers.length > 0 && offers.every((offer) => offer.price === 1),
      JSON.stringify(offers),
    );
    npcs.remove(mage);
    pat.send(Buffer.from([0xfe, 1, 2, 3, 4]));
    await says(pat, /^Got fe01020304\.$/, "the script's answer to its own packet");
    const lee = await join_('lee');
    const heard = lee.heard.length;
    pat.say('xyzzy plugh');
    await says(pat, /Not that word\./, 'being told the word is not allowed');
    pat.say('hello there');
    await lee.until(() => lee.heard.length > heard, 'ordinary speech');
    assert.ok(
      !lee.heard.some((line) => /plugh/.test(JSON.stringify(line))),
      'what was forbidden was heard by nobody',
    );
    const at = [mobile.x, mobile.y];
    assert.notEqual(await pat.step((mobile.direction & 7) as number), 'confirmed');
    await says(pat, /You may not go that way\./, 'being told the way is barred');
    assert.deepEqual([mobile.x, mobile.y], at);
    assert.equal(await lee.step(0), 'confirmed', 'the rule is about Pat');
    await pat.use(wand.serial);
    await says(pat, /It is too cold to hold\./, 'being told the wand may not be used');
    pat.disconnect();
    lee.disconnect();
  });

  test('scripts are read again on request, and an item kind is a weapon in play', async () => {
    assert.match(
      await act('/api/scripts/reload'),
      /^Scripts read again: \d{3} creature kinds, \d+ item kinds, \d+ systems, 65 spells and \d+ skills\.$/,
    );
    assert.ok(server.ctx.world.events.since(0).some((event) => event.type === 'scripts.loaded'));
    assert.match(await act('/api/content/reload'), /^Content reloaded/);
    assert.ok(
      server.ctx.world.content.creatures['ancientwyrm'],
      'reading the data again lost the scripted kinds',
    );

    const sword = server.ctx.scripts.createItem('longsword of fire', {
      kind: 'world',
      map: 0,
      x: 20,
      y: 20,
      z: 0,
    });
    assert.ok(sword);
    assert.deepEqual(
      [
        server.ctx.world.weaponOf(sword)?.damage,
        server.ctx.world.weaponOf(sword)?.strength,
        sword.hue,
      ],
      [[8, 36], 25, 0x489],
    );
  });
});
