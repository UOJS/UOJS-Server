import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { disc, look, pattern } from '../scripts/game/_fx/index.ts';
import {
  declareEncounter,
  encountersOf,
  removeEncounter,
  type Credit,
} from '../scripts/game/encounters/_api.ts';
import {
  declareInstance,
  instancesOf,
  type Instance,
  type LeftWhy,
} from '../scripts/game/instances/_api.ts';
import { join } from 'node:path';
import { buildApi } from '../src/admin/admin-api.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * Instances (a room of its own for each party, kept in and timed, everyone
 * sent back) and encounters (a boss's phases, abilities warned of before
 * they strike, adds, enraging, its leash and its reward), as the
 * `instances` and `encounters` systems run them.
 */

/** Two rooms in the test map's corner (it is 64 tiles across), clear of where everyone stands. */
const ROOM = {
  map: 0,
  origin: { x: 2, y: 2 },
  size: { width: 14, height: 14 },
  count: 2,
  gap: 4,
};

describe('instances', () => {
  const setUp = () => {
    const s = scene();
    const seen: string[] = [];
    declareInstance({
      name: 'test cellar',
      rooms: ROOM,
      entry: { dx: 7, dy: 7 },
      most: 3,
      lasts: 60,
      away: 30,
      build(instance) {
        instance.data['built'] = true;
        // Kept on its spot, or it might wander out of so small a room.
        instance.spawn('nightmare', instance.spot(11, 11))[0]?.setHome(undefined, 0);
        instance.exit(instance.spot(7, 9));
      },
      onEnter: (instance, who) => void seen.push(`in ${who.name} ${instance.id}`),
      onLeave: (_instance, _who, serial, why) => void seen.push(`out ${serial} ${why}`),
      onEnd: (_instance, why) => void seen.push(`end ${why}`),
    });
    const api = () => instancesOf(s.scripts.being(s.person(99, 'Nobody', 1, 1)).engine)!;
    const being = (m: Mobile): Being => s.scripts.being(m);
    const tick = (seconds: number) => {
      for (let i = 0; i < seconds * 4; i++) s.clock.advance(250);
    };
    return { s, seen, api, being, tick };
  };

  test('a party opens one: each taken in, a room of their own, kept in it; out by the way out, back home', () => {
    const { s, seen, api, being } = setUp();
    const a = s.person(1, 'Ann', 50, 50);
    const b = s.person(2, 'Ben', 51, 50);
    const opened = api().open('test cellar', [being(a), being(b)]) as Instance;
    assert.ok(!('error' in opened), JSON.stringify(opened));
    assert.equal(opened.data['built'], true);
    assert.deepEqual([...opened.members].sort(), [a.serial, b.serial].sort());
    assert.ok(opened.contains(a) && opened.contains(b), 'both in its room');
    assert.deepEqual(seen.slice(0, 2), [`in Ann ${opened.id}`, `in Ben ${opened.id}`]);
    // A second party gets the second room; a third, none.
    const c = s.person(3, 'Cid', 52, 50);
    const second = api().open('test cellar', [being(c)]) as Instance;
    assert.equal(second.roomNumber, 1);
    assert.notEqual(second.room.x, opened.room.x);
    const d = s.person(4, 'Dee', 53, 50);
    assert.match((api().open('test cellar', [being(d)]) as { error: string }).error, /taken/);
    // Kept in: a step past its edge is forbidden; recall too.
    assert.notEqual(
      s.world.forbidden?.('step', a, { map: 0, x: opened.room.x - 1, y: a.y }),
      undefined,
    );
    assert.ok(
      s.cast(a, 32).some((line) => /will not carry you out/.test(line)),
      'no recall',
    );
    // Out by the way out: back where they were.
    const gate = [...s.world.items.all()].find(
      (item) =>
        item.place.kind === 'world' && opened.contains(item.place) && item.itemId === 0x0f6c,
    );
    assert.ok(gate, 'the way out');
    if (gate.place.kind === 'world')
      s.world.relocate(a, { map: 0, x: gate.place.x, y: gate.place.y - 1, z: 0 });
    s.scripts.use(a, gate);
    assert.deepEqual([a.x, a.y], [50, 50]);
    assert.equal(being(a).saved['instanceHome'], undefined);
    assert.ok(seen.includes(`out ${a.serial} left`));
    assert.ok(s.events.some((e) => e.type === 'instance.left'));
    // The last out ends it; what was made for it goes.
    const madeBefore = [...s.world.mobiles.values()].filter(
      (m) => m.npc && opened.contains(m),
    ).length;
    assert.equal(madeBefore, 1, 'its nightmare');
    api().leave(being(b));
    assert.equal(opened.open, false);
    assert.ok(seen.includes('end empty'));
    assert.equal(
      [...s.world.mobiles.values()].filter((m) => m.npc && opened.contains(m)).length,
      0,
    );
    assert.ok(s.events.some((e) => e.type === 'instance.closed' && e.data['why'] === 'empty'));
    void ([] as LeftWhy[]);
  });

  test('its time runs out; one away too long is put out, and sent back as they return', () => {
    const { s, seen, api, being, tick } = setUp();
    const a = s.person(1, 'Ann', 50, 50);
    const b = s.person(2, 'Ben', 51, 50);
    const opened = api().open('test cellar', [being(a), being(b)]) as Instance;
    // Ben leaves the game for longer than he may.
    s.world.remove(b);
    s.world.events.emit('player.leave', { serial: b.serial, name: b.name });
    tick(31);
    assert.ok(seen.includes(`out ${b.serial} away`));
    assert.equal(opened.open, true, 'Ann is still in it');
    const back = s.enter(b.serial);
    assert.deepEqual([back.x, back.y], [51, 50], 'sent back as he returns');
    // Time up: Ann is sent back, and it ends.
    tick(30);
    assert.equal(opened.open, false);
    assert.ok(seen.includes('end time'));
    assert.deepEqual([a.x, a.y], [50, 50]);
  });

  test('one away who comes back in time is still in it', () => {
    const { s, api, being, tick } = setUp();
    const a = s.person(1, 'Ann', 50, 50);
    const b = s.person(2, 'Ben', 51, 50);
    const opened = api().open('test cellar', [being(a), being(b)]) as Instance;
    s.world.remove(b);
    s.world.events.emit('player.leave', { serial: b.serial, name: b.name });
    tick(10);
    const back = s.enter(b.serial);
    tick(30);
    assert.ok(opened.has(back.serial), 'still in it');
    // Where they come back is where they left the game: the instance does not send them home.
    assert.notEqual(being(back).saved['instanceHome'], undefined);
    assert.ok(!s.told(back).some((line) => /ended while you were away/.test(line)));
  });

  test('a restart ends it: each is sent back as they come into the game again, and its creatures are not saved', async () => {
    const { s, api, being } = setUp();
    const a = s.person(1, 'Ann', 50, 50);
    api().open('test cellar', [being(a)]);
    assert.notDeepEqual([a.x, a.y], [50, 50]);
    const nightmare = [...s.world.mobiles.values()].find((m) => m.npc?.kind === 'nightmare')!;
    assert.ok(nightmare, 'its nightmare');
    const again = s.restart();
    assert.equal(again.world.mobiles.has(nightmare.serial), false, 'its nightmare is gone');
    const back = again.enter(a.serial);
    assert.deepEqual([back.x, back.y], [50, 50]);
    assert.ok(again.told(back).some((line) => /ended while you were away/.test(line)));
  });

  test('a room chosen, opened empty, one taken in where they stand, and sent out to a spot of its own', () => {
    const { s, api, being } = setUp();
    declareInstance({
      name: 'test lair',
      rooms: [
        { map: 0, x: 2, y: 2, width: 14, height: 14 },
        { map: 0, x: 20, y: 2, width: 14, height: 14 },
      ],
      returnTo: { map: 0, x: 40, y: 40 },
      endsEmpty: false,
    });
    assert.deepEqual(api().freeRooms('test lair'), [0, 1]);
    const lair = api().open('test lair', [], { room: 1, empty: true }) as Instance;
    assert.ok(!('error' in lair), JSON.stringify(lair));
    assert.equal(lair.roomNumber, 1);
    assert.deepEqual(api().freeRooms('test lair'), [0]);
    assert.equal(api().inRoom('test lair', 1), lair);
    assert.match(
      (api().open('test lair', [], { room: 1, empty: true }) as { error: string }).error,
      /taken/,
    );
    // One walks in themselves (the lair's gate), and is made one of it where they stand.
    const a = s.person(1, 'Ann', 25, 8);
    assert.equal(api().at(a), lair);
    assert.equal(lair.add(being(a), 'here'), undefined);
    assert.deepEqual([a.x, a.y], [25, 8]);
    assert.equal(api().of(being(a)), lair);
    // Out: to the lair's own way out, not where they went in; empty, it stays open.
    lair.remove(being(a));
    assert.deepEqual([a.x, a.y], [40, 40]);
    assert.ok(lair.open);
    lair.end();
  });

  test('a place with a clock of its own shows its time, and ends itself its own way', () => {
    const { s, api, being, tick } = setUp();
    const times: number[] = [];
    declareInstance({
      name: 'test clock',
      rooms: ROOM,
      onTime: (instance) => void times.push(instance.id),
    });
    const a = s.person(1, 'Ann', 50, 50);
    const room = api().open('test clock', [being(a)]) as Instance;
    assert.equal(room.timeLeft(), null);
    room.setEnd(5);
    assert.equal(room.timeLeft(), 5);
    tick(6);
    // Told once; not ended, and nobody told the instances' own words.
    assert.deepEqual(times, [room.id]);
    assert.ok(room.open && room.has(being(a)));
    assert.equal(room.timeLeft(), null);
    assert.ok(!s.told(a).some((line) => /time is up/.test(line)));
    room.end();
  });

  test('one kept outlasts the scripts read again and a restart, with its time and data', async () => {
    const { s, api, being, tick } = setUp();
    const restored: boolean[] = [];
    declareInstance<{ fights: number }>({
      name: 'test vault',
      rooms: ROOM,
      lasts: 600,
      keep: true,
      away: 120,
      returnTo: { map: 0, x: 40, y: 40 },
      onRestore: (_instance, restarted) => void restored.push(restarted),
    });
    const a = s.person(1, 'Ann', 50, 50);
    const vault = api().open('test vault', [being(a)], { data: { fights: 2 } }) as Instance<{
      fights: number;
    }>;
    vault.create(0x0e40, vault.spot(3, 3));
    const guard = vault.spawn('nightmare', vault.spot(5, 5))[0]!;
    s.world.mobiles.get(guard.serial)!.hits = 7;
    tick(100);
    // The scripts read again: still open, Ann still in it, its time running on.
    await s.scripts.load();
    const again = instancesOf(being(a).engine)!;
    const after = again.of(being(a)) as Instance<{ fights: number }>;
    assert.ok(after, 'still in it');
    assert.equal(after.id, vault.id);
    assert.equal(after.data.fights, 2);
    assert.ok(Math.abs(after.timeLeft()! - 500) <= 2, String(after.timeLeft()));
    assert.deepEqual(restored, [false]);
    // A restart: nobody is in the game, and Ann comes back still in it, with the time that was left.
    const r = s.restart();
    const back = r.enter(a.serial);
    const later = instancesOf(r.scripts.being(back).engine)!.of(r.scripts.being(back)) as Instance;
    assert.ok(later, 'still in it after a restart');
    assert.equal(later.id, vault.id);
    assert.ok(Math.abs(later.timeLeft()! - 500) <= 2, String(later.timeLeft()));
    assert.deepEqual(restored, [false, true]);
    assert.ok(later.contains(back));
    // Its creature is saved with it, as it stood, and still its own: taken away as it ends.
    const kept = r.world.mobiles.get(guard.serial);
    assert.ok(kept && kept.npc?.kind === 'nightmare', 'its nightmare is there still');
    assert.ok(kept.hits < kept.hitsMax, 'hurt as it was');
    later.end();
    assert.deepEqual([back.x, back.y], [40, 40]);
    assert.equal(r.world.mobiles.has(guard.serial), false, 'and gone as it ends');
  });
});

describe('encounters', () => {
  const setUp = () => {
    const s = scene();
    const log: string[] = [];
    let won: readonly Credit[] = [];
    declareEncounter<{ novas: number }>({
      name: 'test king',
      range: 12,
      leash: 6,
      data: () => ({ novas: 0 }),
      phases: [
        { name: 'calm', until: { health: 0.6 } },
        {
          name: 'angry',
          until: { health: 0.3 },
          onEnter: (ctx) => void log.push(`angry at ${Math.round(ctx.health * 100)}`),
        },
        { name: 'desperate', onEnter: (ctx) => void ctx.add('nightmare', 2) },
      ],
      abilities: [
        {
          name: 'nova',
          every: 3,
          first: 1,
          phases: ['angry', 'desperate'],
          range: 6,
          run(ctx) {
            ctx.data.novas++;
            ctx.telegraph(disc(2), pattern(disc(2), look(14089)), {
              seconds: 1,
              onTile: (spot) => {
                for (const who of ctx.foes(12))
                  if (who.x === spot.x && who.y === spot.y) ctx.harm(who, 10);
              },
            });
          },
        },
      ],
      enrage: { after: 40, onEnrage: () => void log.push('enraged') },
      onStart: () => void log.push('start'),
      onReset: () => void log.push('reset'),
      onDeath: (_ctx, credit) => {
        won = credit;
      },
    });
    const boss = s.npcs.spawn('nightmare', { map: 0, x: 60, y: 60, z: 0 }, 0)!;
    boss.hits = boss.hitsMax = 1000;
    const api = () => encountersOf(s.scripts.being(boss).engine)!;
    assert.equal(api().attach(s.scripts.being(boss) as Creature, 'test king'), undefined);
    const tick = (seconds: number) => {
      for (let i = 0; i < seconds * 4; i++) s.clock.advance(250);
    };
    const hurt = (by: Mobile, amount: number) =>
      s.scripts.being(boss).damage(amount, s.scripts.being(by));
    return { s, log, api, boss, tick, hurt, won: () => won };
  };

  test('harm begins its fight; its phases come as its health falls; its ability warns, then strikes', () => {
    const { s, log, api, boss, tick, hurt } = setUp();
    const hero = s.person(1, 'Hero', 61, 60);
    hurt(hero, 100);
    tick(1);
    assert.deepEqual(log, ['start']);
    assert.equal(api().fight(boss.serial)!.phase, 'calm');
    hurt(hero, 350);
    tick(1);
    assert.equal(api().fight(boss.serial)!.phase, 'angry');
    assert.ok(log.includes('angry at 55'));
    // The nova: a warning, then the strike, which harms whoever stands on its tiles.
    const hits = hero.hits;
    tick(4);
    assert.ok(s.packets(hero, 0xc0).length > 0, 'the warning was seen');
    assert.ok(hero.hits < hits, 'and the strike landed');
    // A great blow past the last two thresholds goes through each; the last calls two nightmares.
    hurt(hero, 400);
    tick(1);
    assert.equal(api().fight(boss.serial)!.phase, 'desperate');
    assert.equal(api().fight(boss.serial)!.adds, 2);
    assert.ok(
      s.events.some((e) => e.type === 'encounter.phase' && e.data['phase'] === 'desperate'),
    );
    removeEncounter('test king');
  });

  test('left, it is put back whole and its adds go; slain, its reward goes to who did the harm', () => {
    const { s, log, api, boss, tick, hurt, won } = setUp();
    const hero = s.person(1, 'Hero', 61, 60);
    const friend = s.person(2, 'Friend', 62, 60);
    hurt(hero, 800);
    tick(1);
    assert.equal(api().fight(boss.serial)!.adds, 2);
    // Both walk far off.
    s.world.relocate(hero, { map: 0, x: 5, y: 5, z: 0 });
    s.world.relocate(friend, { map: 0, x: 6, y: 5, z: 0 });
    tick(8);
    assert.ok(log.includes('reset'));
    assert.equal(boss.hits, boss.hitsMax, 'whole again');
    assert.equal(api().fight(boss.serial)!.phase, 'calm');
    assert.equal(api().fight(boss.serial)!.adds, 0);
    // Back, and slain by both: the reward by their harm.
    s.world.relocate(hero, { map: 0, x: 61, y: 60, z: 0 });
    s.world.relocate(friend, { map: 0, x: 62, y: 60, z: 0 });
    hurt(friend, 250);
    hurt(hero, 750);
    tick(1);
    assert.deepEqual(
      won().map((one) => [one.name, one.damage]),
      [
        ['Hero', 750],
        ['Friend', 250],
      ],
    );
    assert.equal(won()[0]!.share, 0.75);
    assert.ok(s.events.some((e) => e.type === 'encounter.won'));
    removeEncounter('test king');
  });

  test('a restart: the boss is there with its encounter, its fight begun afresh; its adds are not saved', async () => {
    const { s, api, boss, tick, hurt } = setUp();
    const hero = s.person(1, 'Hero', 61, 60);
    hurt(hero, 800);
    tick(1);
    assert.equal(api().fight(boss.serial)!.adds, 2);
    const again = s.restart();
    await again.scripts.load(null);
    const kept = again.world.mobiles.get(boss.serial)!;
    assert.ok(kept && !kept.dead, 'the boss is saved');
    assert.deepEqual(
      [...again.world.mobiles.values()].filter((m) => m.npc).map((m) => m.serial),
      [boss.serial],
      'and nothing else: its adds were of the fight',
    );
    const fight = encountersOf(again.scripts.being(kept).engine)!.fight(boss.serial)!;
    assert.ok(fight, 'its encounter still its own');
    assert.equal(fight.adds, 0);
    removeEncounter('test king');
  });

  test('staff move it to a phase, and have it use an ability, to try them', () => {
    const { s, api, boss, tick } = setUp();
    s.person(1, 'Hero', 61, 60);
    assert.equal(api().toPhase(boss.serial, 'desperate'), undefined);
    assert.equal(api().fight(boss.serial)!.phase, 'desperate');
    assert.match(String(api().toPhase(boss.serial, 'nowhere')), /no phase called nowhere/);
    assert.equal(api().use(boss.serial, 'nova'), undefined);
    tick(2);
    assert.match(String(api().use(boss.serial, 'fly')), /no ability called fly/);
    assert.equal(api().reset(boss.serial), true);
    assert.equal(api().fight(boss.serial)!.seconds, null);
    removeEncounter('test king');
  });
});

describe('the examples: the Sunken Crypt and the Hollow King', () => {
  test('a party goes in by the door, fights the king (an encounter), and comes out with his treasure', async () => {
    const s = scene();
    // The real maps' sizes, flat: the crypts lie far east.
    for (const def of DEFAULT_MAPS)
      if (def.id <= 1) s.world.maps.set(def.id, { ...def, tiles: undefined });
    await s.scripts.load(join(import.meta.dirname, '..', 'scripts', 'examples'));
    assert.deepEqual(
      s.scripts.errors.filter((e) => /crypt|hollow|instance|encounter/i.test(e.where)),
      [],
    );
    const gm = s.person(1, 'Gm', 40, 40);
    gm.accessLevel = 2;
    s.scripts.command(gm, '[crypt place');
    await new Promise((resolve) => setImmediate(resolve));
    s.pick(gm, { x: 42, y: 40 });
    const door = [...s.world.items.all()].find(
      (item) => item.place.kind === 'world' && item.itemId === 0x0675,
    );
    assert.ok(door, 'the door stands');
    const hero = s.person(2, 'Hero', 42, 41);
    s.scripts.use(hero, door);
    const instances = instancesOf(s.scripts.being(hero).engine)!;
    const crypt = instances.of(s.scripts.being(hero))!;
    assert.ok(crypt, 'in a crypt of their own');
    assert.equal(crypt.kind, 'sunken crypt');
    assert.ok(crypt.contains(hero));
    // The king is there, and fought as an encounter.
    const king = [...s.world.mobiles.values()].find((m) => m.name === 'the Hollow King')!;
    assert.ok(king && crypt.contains(king));
    const encounters = encountersOf(s.scripts.being(hero).engine)!;
    assert.equal(encounters.fight(king.serial)?.encounter, 'the hollow king');
    // Slain: a way out by his throne, and a chest for the hero.
    s.world.relocate(hero, { map: 0, x: king.x, y: king.y + 2, z: 0 });
    s.scripts.being(king).damage(king.hits + 10, s.scripts.being(hero));
    for (let i = 0; i < 8; i++) s.clock.advance(250);
    assert.ok(
      s.told(hero).some((line) => /Hollow King is no more/.test(line)),
      s.told(hero).join(' | '),
    );
    assert.ok(s.told(hero).some((line) => /% of the harm to the Hollow King/.test(line)));
    const ways = [...s.world.items.all()].filter(
      (item) => item.place.kind === 'world' && crypt.contains(item.place) && item.itemId === 0x0f6c,
    );
    assert.equal(ways.length, 2, 'the way back up, and the way out');
    // Out, and the crypt is taken away with all that was made for it.
    instances.leave(s.scripts.being(hero));
    assert.deepEqual([hero.x, hero.y], [42, 41]);
    assert.equal(crypt.open, false);
    // What was made for it is gone; the king's corpse is left to decay as any corpse does (a player's, with their things, is never swept away).
    assert.deepEqual(
      [...s.world.items.all()]
        .filter((item) => item.place.kind === 'world' && crypt.contains(item.place))
        .map((item) => item.itemId),
      [0x2006],
    );
  });
});

describe('the panel and the API: instances, encounters and definitions', () => {
  const setUp = () => {
    const s = scene();
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
        roles: testRoles({}, undefined, 'admin'),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const read = async (path: string, query: Record<string, string> = {}) =>
      (await api.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
        string,
        unknown
      >;
    const act = async (path: string, body: object) =>
      (await api.actions[path]!.run(body as never, 'boss')) as
        string | { message: string; data: Record<string, unknown> };
    return { s, read, act };
  };

  test('an encounter made as JSON: checked, saved, given to a creature, its phases and abilities tried', async () => {
    const { s, read, act } = setUp();
    const kinds = (await read('/api/definitions')) as {
      kinds: {
        kind: string;
        examples: Record<string, { numbers?: unknown; definition: unknown }>;
      }[];
    };
    assert.deepEqual(kinds.kinds.map((one) => one.kind).sort(), ['effect', 'encounter']);
    const example = kinds.kinds.find((one) => one.kind === 'encounter')!.examples[
      'A lich of three phases'
    ]!;
    // Checked as it is written: its summary, or what is wrong and where.
    const checked = (await read('/api/definitions/check', {
      kind: 'encounter',
      definition: JSON.stringify(example.definition),
      numbers: JSON.stringify(example.numbers),
    })) as { ok: boolean; summary: string[] };
    assert.equal(checked.ok, true);
    assert.ok(
      checked.summary.some((line) => /^Phase 2, angry: until 30% health/.test(line)),
      checked.summary.join(' | '),
    );
    const wrong = (await read('/api/definitions/check', {
      kind: 'encounter',
      definition: JSON.stringify({
        phases: [{ name: 'a' }],
        abilities: [{ name: 'x', every: 5, phases: ['b'], say: 'hi' }],
      }),
    })) as { ok: boolean; problem: string };
    assert.equal(wrong.ok, false);
    assert.match(wrong.problem, /\.abilities\[0\]\.phases\[0\]: there is no phase called b/);
    await act('/api/definitions/save', {
      kind: 'encounter',
      name: 'crypt lich',
      numbers: example.numbers,
      definition: example.definition,
    });
    assert.ok(
      s.events.some((e) => e.type === 'definition.saved' && e.data['kind'] === 'encounter'),
    );
    const listed = (await read('/api/encounters')) as {
      encounters: { name: string; made: boolean }[];
    };
    assert.equal(listed.encounters.find((one) => one.name === 'crypt lich')?.made, true);
    // Staged: a creature made with it.
    const hero = s.person(1, 'Hero', 30, 30);
    const made = (await act('/api/encounters/spawn', {
      kind: 'nightmare',
      encounter: 'crypt lich',
      at: { x: 31, y: 30 },
    })) as unknown as { data: { serial: number } };
    const serial = made.data.serial;
    await act('/api/encounters/phase', { serial, phase: 'angry' });
    const fight = (
      (await read('/api/encounters')) as {
        fights: { serial: number; phase: string; adds: number }[];
      }
    ).fights.find((one) => one.serial === serial)!;
    assert.equal(fight.phase, 'angry');
    assert.equal(fight.adds, 3, 'its guard raised as the phase began');
    // Its bone spear, aimed at the hero: a warning along the line, then the strike.
    const hits = hero.hits;
    await act('/api/encounters/use', { serial, ability: 'bone spear' });
    for (let i = 0; i < 8; i++) s.clock.advance(250);
    assert.ok(hero.hits < hits, 'struck');
    await assert.rejects(act('/api/encounters/use', { serial, ability: 'fly' }), { status: 404 });
    await act('/api/encounters/reset', { serial });
    await act('/api/encounters/detach', { serial });
    await assert.rejects(act('/api/encounters/reset', { serial }), { status: 404 });
    await act('/api/definitions/delete', { kind: 'encounter', name: 'crypt lich' });
    assert.ok(
      !((await read('/api/encounters')) as { encounters: { name: string }[] }).encounters.some(
        (one) => one.name === 'crypt lich',
      ),
    );
  });

  test('instances listed, one ended, and someone put out', async () => {
    const { s, read, act } = setUp();
    declareInstance({ name: 'api cellar', rooms: ROOM, entry: { dx: 7, dy: 7 } });
    const a = s.person(1, 'Ann', 50, 50);
    const b = s.person(2, 'Ben', 51, 50);
    const opened = instancesOf(s.scripts.being(a).engine)!.open('api cellar', [
      s.scripts.being(a),
      s.scripts.being(b),
    ]) as Instance;
    const listed = (await read('/api/instances')) as {
      kinds: { name: string; free: number }[];
      open: { id: number; members: { name: string }[] }[];
    };
    assert.equal(listed.kinds.find((one) => one.name === 'api cellar')!.free, 1);
    assert.deepEqual(
      listed.open[0]!.members.map((one) => one.name),
      ['Ann', 'Ben'],
    );
    await act('/api/instances/leave', { serial: b.serial });
    assert.deepEqual([b.x, b.y], [51, 50]);
    await act('/api/instances/end', { id: opened.id });
    assert.deepEqual([a.x, a.y], [50, 50]);
    await assert.rejects(act('/api/instances/end', { id: opened.id }), { status: 404 });
  });
});
