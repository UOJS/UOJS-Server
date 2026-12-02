import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  creature,
  item,
  lootPack,
  poisonBite,
  system,
  type Being,
  type SystemTools,
} from '../src/scripting/index.ts';
import { wordsByNumber } from '../src/scripting/runtime.ts';
import { leaveWorld } from '../src/world/departure.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, type Scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const GOLD = 0x0eed;
const HATCHET = 0x0f43;
const KATANA = 0x13ff;

/** A scene with every script read, and a system's tools to use as the system would. */
async function withSystem(
  s: Scene = scene(),
  name = 'wave-tests',
): Promise<{ s: Scene; t: SystemTools }> {
  let tools: SystemTools | undefined;
  s.scripts.builtin(system(name, (handed) => void (tools = handed)));
  await s.scripts.load(null);
  assert.ok(tools);
  return { s, t: tools };
}

/** What leaving the world needs of a scene. */
const departing = (s: Scene) => ({
  world: s.world,
  loop: s.loop,
  combat: s.combat,
  magic: s.magic,
  afflictions: { clear: () => undefined } as never,
});

/** The numbers of the client's own lines (0xC1) a mobile has been sent, with whom each is said over. */
const numbered = (s: Scene, mobile: Mobile): { cliloc: number; over: number }[] =>
  s.packets(mobile, 0xc1).map((p) => ({ cliloc: p.readUInt32BE(14), over: p.readUInt32BE(3) }));

describe('a restart of the shard, in a test', () => {
  test('what is saved is there after it, creatures too, and nothing else: no timer; the clock runs on', async () => {
    const { s, t } = await withSystem();
    const player = s.person(1, 'Keeper', 10, 10);
    s.give(player, GOLD, 250);
    t.store.set('kept', { n: 7 });
    const lying = t.shard.create(GOLD, { x: 12, y: 12 }, 40);
    const passing = t.shard.create(GOLD, { x: 13, y: 12 }, 5, { passing: true });
    const beast = t.shard.spawn('nightmare', { x: 14, y: 14 });
    assert.ok(lying && passing && beast);
    assert.equal(s.world.items.get(passing.serial)?.transient, true);
    let fired = 0;
    t.engine.later(5, () => fired++);
    s.clock.advance(3000);
    assert.ok(t.engine.now() >= 3);
    const run = t.engine.run;

    const again = await withSystem(s.restart());
    const after = again.t;
    assert.ok(after.engine.now() >= 3, 'the game clock runs on from where it stood');
    assert.notEqual(after.engine.run, run, 'and this start is not the last one');
    again.s.clock.advance(10_000);
    assert.equal(fired, 0, 'a timer does not wait over a restart');
    assert.deepEqual(after.store.get('kept'), { n: 7 });
    assert.equal(after.shard.thing(lying.serial)?.amount, 40);
    assert.equal(after.shard.thing(passing.serial), undefined, 'what was passing is gone');
    assert.equal(after.shard.being(beast.serial)?.kind, 'nightmare', 'the creature is saved');
    assert.ok(after.shard.creature(beast.serial, 'nightmare', run), 'and is the same one');
    assert.equal(after.shard.players().length, 0, 'nobody is in the game');

    // Their character is kept, and comes back in with what they had, where they stood.
    const entered: string[] = [];
    after.onLogin((who) => void entered.push(who.name));
    const back = again.s.enter(1);
    assert.deepEqual(entered, ['Keeper']);
    assert.deepEqual([back.x, back.y], [10, 10]);
    assert.equal(again.s.scripts.being(back).pack?.gold, 250);

    // And again: what has changed since is saved over what was.
    after.store.set('kept', { n: 8 });
    const third = await withSystem(again.s.restart());
    assert.deepEqual(third.t.store.get('kept'), { n: 8 });
    assert.equal(third.t.shard.thing(lying.serial)?.amount, 40);
  });
});

describe('a creature whose serial was kept', () => {
  test('is that creature only while it is in the world and of the kind said; from a start before creatures were saved, nobody', async () => {
    const { s, t } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const beast = t.shard.spawn('nightmare', { x: 14, y: 14 });
    assert.ok(beast);
    assert.ok(t.shard.creature(beast.serial)?.is(beast));
    assert.ok(t.shard.creature(beast.serial, 'Nightmare')?.is(beast));
    assert.ok(t.shard.creature(beast.serial, ['horse', 'nightmare'], t.engine.run)?.is(beast));
    assert.equal(t.shard.creature(beast.serial, 'horse'), undefined, 'of another kind');
    assert.ok(t.shard.creature(beast.serial, 'nightmare', t.engine.run - 1)?.is(beast));
    // A serial kept from a start before creatures were saved was handed out again since.
    s.world.creaturesSavedSince = t.engine.run;
    assert.equal(t.shard.creature(beast.serial, 'nightmare', t.engine.run - 1), undefined);
    assert.ok(t.shard.creature(beast.serial, 'nightmare', t.engine.run)?.is(beast));
    assert.equal(t.shard.creature(player.serial), undefined, 'a player is no creature');
    assert.equal(t.shard.creature(undefined), undefined);
    beast.remove();
    assert.equal(t.shard.creature(beast.serial, 'nightmare'), undefined, 'gone');
  });
});

describe('what a creature is called', () => {
  test('a long name is kept whole, and a title is shown after the name without being part of it', async () => {
    const { s, t } = await withSystem();
    const beast = t.shard.spawn('nightmare', { x: 14, y: 14 });
    assert.ok(beast);
    beast.rename('Kranostil The Insane The Archmage');
    assert.equal(beast.name, 'Kranostil The Insane The Archmage');
    beast.rename('Bertram');
    beast.setTitle('the seeker of adventure');
    assert.equal(beast.name, 'Bertram');
    assert.equal(beast.title, 'the seeker of adventure');
    const mobile = s.world.mobiles.get(beast.serial);
    assert.ok(mobile);
    assert.equal(s.world.nameParts?.(mobile, undefined)?.after, 'the seeker of adventure');
    assert.equal(t.engine.nameParts(beast, undefined).after, 'the seeker of adventure');
    beast.setTitle(undefined);
    assert.equal(beast.title, undefined);
    assert.equal(t.engine.nameParts(beast, undefined).after, '');
    // A player's titles are a system's.
    const who = s.scripts.being(s.person(1, 'Player', 10, 10));
    who.setTitle('the pretender');
    assert.equal(who.title, undefined);
  });
});

describe('a death that gives no awards', () => {
  test('is said of a kind, or of one creature, and never of a player', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('husk', {
        name: 'a husk',
        bodies: [50],
        hits: [10, 10],
        damage: [1, 2],
        noKillAwards: true,
        sounds: { idle: 0x4d8, death: 0x4d6 },
        eats: ['meat', 'fish'],
        carves: { meat: 2, scales: { amount: 7, colour: 'red' } },
        goesFor: 'evil',
        swims: true,
        aggroRange: 8,
      }),
    );
    const { t } = await withSystem(s);
    const husk = t.shard.spawn('husk', { x: 14, y: 14 });
    const beast = t.shard.spawn('nightmare', { x: 15, y: 14 });
    assert.ok(husk && beast);
    assert.equal(husk.noKillAwards, true);
    assert.equal(husk.natural?.noKillAwards, true);
    assert.equal(beast.noKillAwards, false);
    beast.setNoKillAwards(true);
    assert.equal(beast.noKillAwards, true);
    beast.setNoKillAwards(undefined);
    assert.equal(beast.noKillAwards, false);
    husk.setNoKillAwards(false);
    assert.equal(husk.noKillAwards, false, 'its last form pays');
    assert.equal(s.scripts.being(s.person(1, 'Player', 10, 10)).noKillAwards, false);
    // What else its kind says that the world keeps no record of.
    assert.deepEqual(husk.natural?.sounds, { idle: 0x4d8, death: 0x4d6 });
    assert.deepEqual(husk.natural?.eats, ['meat', 'fish']);
    assert.deepEqual(husk.natural?.carves?.scales, { amount: 7, colour: 'red' });
    assert.equal(husk.natural?.goesFor, 'evil');
    assert.equal(husk.natural?.swims, true);
    assert.equal(beast.natural?.swims, false);
    assert.equal(beast.natural?.sounds, undefined);
    // One that goes only for the evil is not named a murderer to everyone.
    assert.equal(s.world.mobiles.get(husk.serial)?.npc?.definition.notoriety, 3);
  });
});

describe('regions', () => {
  test('one who leaves the world has left the region, and one standing in it as the scripts are read again was there already', async () => {
    const s = scene();
    const seen: string[] = [];
    s.scripts.builtin(
      system('grounds', ({ region }) => {
        region('the grounds', [[0, 0, 20, 20]], {
          onEnter: (who, already) => void seen.push(`in ${who.name}${already ? ' already' : ''}`),
          onLeave: (who, gone) => void seen.push(`out ${who.name}${gone ? ' gone' : ''}`),
        });
      }),
    );
    await s.scripts.load(null);
    const player = s.person(1, 'Walker', 10, 10);
    s.scripts.moved(player);
    assert.deepEqual(seen, ['in Walker']);
    await s.scripts.load(null);
    assert.deepEqual(seen, ['in Walker', 'in Walker already']);
    s.world.relocate(player, { x: 30, y: 30, z: 0 });
    s.scripts.moved(player);
    s.world.relocate(player, { x: 10, y: 10, z: 0 });
    s.scripts.moved(player);
    assert.deepEqual(seen.slice(2), ['out Walker', 'in Walker']);
    leaveWorld(departing(s), player, 'acct');
    assert.deepEqual(seen.slice(4), ['out Walker gone']);
    // Back in the game, they come into it as anyone does.
    s.enter(1);
    assert.deepEqual(seen.slice(5), ['in Walker']);
  });
});

describe("a rule that forbids in the client's own words", () => {
  test('is handed back by number for any kind of rule, and told as those words', async () => {
    const s = scene();
    s.scripts.builtin(
      system('rules', ({ forbid }) => {
        forbid('lift', () => ({ cliloc: 1010631 }));
        forbid('use', (_by, thing) => ({ cliloc: 1042971, args: `no ${thing.amount}` }));
        forbid('drop', () => ({ quiet: true }));
        forbid('step', () => ({ cliloc: 1063163, args: 'never' }) as never);
      }),
    );
    const { t } = await withSystem(s);
    const player = s.person(1, 'Player', 10, 10);
    const who = s.scripts.being(player);
    const coins = s.give(player, GOLD, 3);
    assert.equal(s.world.forbidden?.('lift', player, coins), '#1010631');
    assert.equal(s.world.forbidden?.('use', player, coins), '#1042971\tno 3');
    assert.equal(s.world.forbidden?.('drop', player, coins), '#');
    assert.equal(s.world.forbidden?.('step', player, { x: 11, y: 10 }), '#1063163');
    assert.deepEqual(wordsByNumber('#1042971\tno 3'), { cliloc: 1042971, args: 'no 3' });
    assert.equal(wordsByNumber('#1 of the best'), undefined, 'ordinary words');

    const why = t.engine.forbidden('lift', who, s.scripts.thing(coins));
    assert.equal(why, '#1010631');
    const lines = s.told(player).length;
    who.tell(why);
    assert.deepEqual(numbered(s, player).at(-1), { cliloc: 1010631, over: 0xffffffff });
    const before = s.packets(player, 0xc1).length;
    who.tell('#');
    assert.equal(s.packets(player, 0xc1).length, before, 'a refusal without a word');
    assert.equal(s.told(player).length, lines, 'and none of it as plain text');
  });
});

describe('a system whose setup fails half way', () => {
  test('is taken down whole, and the others run on', async () => {
    const s = scene();
    let ticks = 0;
    let heard = 0;
    s.scripts.builtin(
      system('half', ({ forbid, every, command, on, provide, region }) => {
        forbid('lift', () => 'Never.');
        every(1, () => ticks++);
        command('half', { help: 'half a command', run: () => undefined });
        on('player.enter', () => heard++);
        provide('half', { ask: () => 1 });
        region('half ground', [[0, 0, 5, 5]]);
        throw new Error('the rest of it could not be set up');
      }),
    );
    s.scripts.builtin(system('whole', ({ forbid }) => void forbid('drop', () => 'Not here.')));
    await s.scripts.load(null);
    const player = s.person(1, 'Player', 10, 10);
    const coins = s.give(player, GOLD, 3);
    assert.equal(s.world.forbidden?.('lift', player, coins), undefined, 'its rule is not in force');
    assert.equal(s.world.forbidden?.('drop', player, coins), 'Not here.', "another's is");
    s.clock.advance(5000);
    assert.equal(ticks, 0, 'its timer is called off');
    s.world.events.emit('player.enter', { serial: 1, name: 'Player' });
    assert.equal(heard, 0, 'it hears nothing');
    assert.equal(s.world.services.get('half'), undefined, 'and offers nothing');
    s.world.relocate(player, { x: 2, y: 2, z: 0 });
    assert.deepEqual(s.scripts.being(player).regions, [], 'its region is no region');
    const summary = s.scripts.summary().systems as { key: string; failed?: boolean }[];
    assert.equal(summary.find((one) => one.key === 'half')?.failed, true);
    assert.equal(summary.find((one) => one.key === 'whole')?.failed, undefined);
    assert.ok(s.scripts.errors.some((error) => error.message.includes('could not be set up')));
  });
});

describe('a handle on a being', () => {
  test('is no distance from anyone on another map', async () => {
    const { s } = await withSystem();
    const [a, b] = [s.person(1, 'A', 10, 10), s.person(2, 'B', 12, 10)];
    const [first, second] = [s.scripts.being(a), s.scripts.being(b)];
    assert.equal(first.distanceTo(second), 2);
    assert.equal(first.distanceTo({ x: 12, y: 10 }), 2, 'a spot that says no map is on theirs');
    assert.equal(first.distanceTo({ x: 12, y: 10, map: 1 }), Infinity);
    b.map = 1;
    assert.equal(first.distanceTo(second), Infinity);
  });

  test("says the client's own words over its head to those near, but for one left out", async () => {
    const { s, t } = await withSystem();
    const [a, b] = [s.person(1, 'A', 10, 10), s.person(2, 'B', 12, 10)];
    const guard = t.shard.spawn('nightmare', { x: 11, y: 11 });
    assert.ok(guard);
    guard.sayCliloc(1007037, { except: s.scripts.being(b) });
    assert.deepEqual(numbered(s, a).at(-1), { cliloc: 1007037, over: guard.serial });
    assert.equal(numbered(s, b).length, 0);
    guard.say('#501603');
    assert.deepEqual(numbered(s, b).at(-1), { cliloc: 501603, over: guard.serial });
    guard.say('Halt!', 946);
    const spoken = s.packets(a, 0xae).at(-1);
    assert.ok(spoken);
    assert.equal(spoken.readUInt16BE(10), 946, 'in the colour said');
  });

  test('a player who has left the world says and sounds nothing; a creature removed has its last words', async () => {
    const { s, t } = await withSystem();
    const [a, b] = [s.person(1, 'A', 10, 10), s.person(2, 'B', 12, 10)];
    const gone = s.scripts.being(b);
    leaveWorld(departing(s), b, 'acct');
    assert.equal(gone.gone, true);
    const before = [
      s.packets(a, 0xae).length,
      s.packets(a, 0x54).length,
      s.packets(a, 0xc1).length,
    ];
    gone.say('Boo.');
    gone.emote('waves');
    gone.sound(0x1fe);
    gone.sayCliloc(501603);
    assert.deepEqual(
      [s.packets(a, 0xae).length, s.packets(a, 0x54).length, s.packets(a, 0xc1).length],
      before,
    );
    const beast = t.shard.spawn('nightmare', { x: 11, y: 11 });
    assert.ok(beast);
    beast.remove();
    beast.say('Farewell.');
    assert.equal(s.packets(a, 0xae).length, (before[0] ?? 0) + 1);
  });
});

describe('what a thing is as a weapon', () => {
  test('tells an axe from a blade', async () => {
    const { s } = await withSystem();
    const player = s.person(1, 'Player', 10, 10);
    const hatchet = s.scripts.thing(s.give(player, HATCHET)).arms?.weapon;
    const katana = s.scripts.thing(s.give(player, KATANA)).arms?.weapon;
    assert.ok(hatchet && katana, 'the scene knows both as weapons');
    assert.equal(hatchet.axe, true);
    assert.equal(katana.axe, false);
  });
});

describe('loot', () => {
  test('a pack drawn a number of times at random is drawn so many times, each afresh', async () => {
    const pack = lootPack('gems', [2, 5]);
    assert.equal(pack.length, 1);
    assert.deepEqual(pack[0]?.times, [2, 5]);
    assert.equal(lootPack('gems', 3).length, 3, 'a plain number is as it was');

    const s = scene();
    s.scripts.builtin(
      creature('hoarder', {
        name: 'a hoarder',
        bodies: [50],
        hits: [10, 10],
        damage: [1, 2],
        loot: [...lootPack('gems', [3, 3]), ...lootPack('gems', [0, 0])],
      }),
    );
    const { t } = await withSystem(s);
    const hoarder = t.shard.spawn('hoarder', { x: 14, y: 14 });
    const chest = t.shard.create(0x0e75, { x: 15, y: 15 });
    assert.ok(hoarder && chest);
    t.engine.lootInto(hoarder, chest);
    const gems = chest.contents().reduce((sum, thing) => sum + thing.amount, 0);
    assert.equal(gems, 3);
  });

  test('a poisonous bite tells its poison as abilities do, one above what it poisons with', () => {
    assert.equal(poisonBite({ level: 3 }).poisonLevel, 4);
    assert.equal(poisonBite({ level: 0 }).poisonLevel, 1);
  });
});

describe('what death takes off someone', () => {
  test('is told to its kind as taken off, as when it is taken off by hand', async () => {
    const s = scene();
    const off: string[] = [];
    s.scripts.builtin(
      item('charm of tests', {
        graphic: 0x1f09,
        onUnequip: (thing, by) => void off.push(`${thing.kind} off ${by.name}`),
      }),
    );
    let changed = 0;
    s.scripts.builtin(system('gear', ({ onGearChange }) => void onGearChange(() => changed++)));
    const { t } = await withSystem(s);
    const player = s.person(1, 'Wearer', 10, 10);
    const who = s.scripts.being(player);
    const charm = who.give('charm of tests');
    const coins = s.scripts.thing(s.give(player, GOLD, 5));
    assert.ok(charm);
    const worn = s.world.items.get(charm.serial);
    assert.ok(worn);
    s.world.items.move(worn, { kind: 'equipped', parent: player.serial, layer: 6 });
    const before = changed;
    const corpse = t.engine.layCorpse(who, [charm, coins], {
      criminal: false,
      murderer: false,
      fairGame: [],
    });
    assert.deepEqual(off, ['charm of tests off Wearer']);
    assert.ok(changed > before, 'and those that mind what is worn are told');
    assert.equal(s.world.items.get(charm.serial)?.place.kind, 'container');
    assert.deepEqual(
      t.engine.corpseOf(corpse)?.worn.map((one) => one.serial),
      [charm.serial],
    );
  });
});

describe('a number the systems adjust', () => {
  test('is adjusted about a word as about someone', async () => {
    const s = scene();
    const about: unknown[] = [];
    s.scripts.builtin(
      system('adjuster', ({ adjust }) => {
        adjust('damage', (_by, target, value) => {
          about.push(typeof target === 'object' ? (target as Being).name : target);
          return value + 1;
        });
      }),
    );
    const { t } = await withSystem(s);
    const [a, b] = [s.person(1, 'A', 10, 10), s.person(2, 'B', 12, 10)];
    const [first, second] = [s.scripts.being(a), s.scripts.being(b)];
    assert.equal(t.engine.adjusted('damage', first, second, 10), 11);
    assert.equal(t.engine.adjusted('damage', first, 'a trap', 10), 11);
    assert.deepEqual(about, ['B', 'a trap']);
    // The word reaches the system as a word: nothing of its adjusting went wrong.
    assert.deepEqual(
      s.scripts.errors.filter((error) => error.where.includes('adjuster')),
      [],
    );
  });
});

describe('what the systems are told of', () => {
  test('a skill exercised, and a pile split', async () => {
    const s = scene();
    const used: string[] = [];
    const splits: number[][] = [];
    s.scripts.builtin(
      system('listener', ({ onSkillExercised, onSplit }) => {
        onSkillExercised((who: Being, skill) => void used.push(`${who.name} ${skill}`));
        onSplit((_by, taken, rest) => void splits.push([taken.amount, rest.amount]));
      }),
    );
    await s.scripts.load(null);
    const player = s.person(1, 'Player', 10, 10);
    s.world.skillExercised?.(player, 21);
    assert.deepEqual(used, ['Player Hiding']);
    const [taken, rest] = [s.give(player, GOLD, 4), s.give(player, GOLD, 6)];
    s.world.itemSplit?.(player, taken, rest);
    assert.deepEqual(splits, [[4, 6]]);
  });

  test('what is too hard to try never comes off, and what is no challenge always does', async () => {
    const { s } = await withSystem();
    const who = s.scripts.being(s.person(1, 'Player', 10, 10, { 21: 50 }));
    for (let i = 0; i < 20; i++) {
      assert.equal(who.checkSkill('Hiding', -0.2), false);
      assert.equal(who.checkSkill('Hiding', 1.3), true);
    }
    assert.equal(who.checkSkill('Hiding', Number.NaN), false);
  });
});

describe('a thing made on the ground', () => {
  test('rests on what is at the height said or just below, with no room above asked for', async () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { t } = await withSystem(s);
    const STAIR = 0x200;
    // A step two high at (10,12), and a stair's piece lying just above it, leaving no room to stand on the step.
    s.world.items.create(STAIR, { kind: 'world', map: 0, x: 10, y: 12, z: 10 });
    const onStep = t.shard.create(GOLD, { x: 10, y: 12, z: 2 }, 1);
    assert.equal(onStep?.spot?.z, 2, 'set down on the step, under what lies above');
    // Above nothing: down to the ground.
    const high = t.shard.create(GOLD, { x: 14, y: 14, z: 30 }, 1);
    assert.equal(high?.spot?.z, 0);
    // Between the ground and the step's top: on the ground.
    const between = t.shard.create(GOLD, { x: 10, y: 12, z: 1 }, 1);
    assert.equal(between?.spot?.z, 0);
  });
});
