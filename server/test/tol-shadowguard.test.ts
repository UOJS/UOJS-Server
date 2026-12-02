import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  ARTIFACT_DROPS,
  BALL,
  CANALS,
  DEFS,
  INSTANCES,
  KICK,
  LOBBY,
  TOWERS,
  artifactChance,
  flowPath,
  opposes,
  type EncounterType,
  type Flow,
} from '../scripts/game/features/shadowguard/_data.ts';
import { ROOMS } from '../scripts/game/features/shadowguard/_rooms.ts';
import type { ShadowguardStatus } from '../scripts/game/features/shadowguard/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** Time of Legends' Shadowguard: the lobby, the queue, the six encounters, Minax's lieutenants and the artifacts. */

const KINDS = [
  'shadowguard pirate',
  'shanty the pirate',
  'ensorcelled armor',
  'lady minax',
  'anon',
  'ozymandias',
  'juonar',
  'virtuebane',
  'shadowguard greater dragon',
  'vile drake',
  'vile water elemental',
  'hurricane elemental',
  'vile treefellow',
  'elder gazer',
  'evil mage',
  'wisp',
  'minotaur captain',
  'daemon',
  'titan',
  'lesser hiryu',
  'elite ninja',
  'tsuki wolf',
  'skeletal dragon',
  'lich lord',
  'wailing banshee',
  'flesh golem',
].map((key) => key.replaceAll(' ', ''));

type Service = Record<string, (...args: never[]) => unknown> & {
  generate(): number;
  remove(): number;
  status(): ShadowguardStatus;
  reset(instance: number): boolean;
  progressOf(who: Being): EncounterType[];
  setProgress(who: Being, towers: readonly EncounterType[]): void;
  inUse(spot: { map?: number; x: number; y: number }): boolean;
};

const SMITH = SKILL_NAMES.indexOf('Blacksmithy');
const [ANVIL, FORGE, SOUL_FORGE, HAMMER] = [0x0faf, 0x0fb1, 0x4263, 0x13e3];

async function world(era: EraKey = 'tol') {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Blacksmithy: { skill: SMITH, chanceAtMin: 0, recipes: [] } as unknown as CraftTrade,
    },
  } as typeof s.world.content;
  const wanted = new Set(KINDS);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const sg = () => s.world.services.get('shadowguard') as unknown as Service;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  let serial = 1;
  const player = (name: string, x = LOBBY[0] + 5, y = LOBBY[1] + 30, z = 25): Mobile => {
    const m = s.person(serial++, name, 60, 60, { [SMITH]: 100 });
    s.world.relocate(m, { map: 5, x, y, z });
    // Hardy enough to see an encounter through without dying of it, and still so when the most
    // hit points are worked out again (a curse cast on them works them out from strength).
    m.vitalMods.hits = 100_000 - (50 + Math.floor(m.str / 2));
    m.hitsMax = 100_000;
    m.hits = 100_000;
    return m;
  };
  const press = (m: Mobile, button: number): void => {
    const [id, open] = [...m.gumps.entries()].at(-1)!;
    answerGump(m, id, open.typeId, { button, switches: [], text: new Map() });
  };
  const ball = (): Thing => {
    const built = s.world.scriptData.get('shadowguard')?.get('built') as { ball: number };
    return thing(s.world.items.get(built.ball)!);
  };
  /** Uses the crystal ball from beside it and picks an encounter, as the client would. */
  const choose = (m: Mobile, type: EncounterType): void => {
    const at = { x: m.x, y: m.y, z: m.z };
    s.world.relocate(m, { map: 5, x: BALL[0] + 1, y: BALL[1], z: 25 });
    (sg()['useBall'] as (b: Thing, by: Being) => void)(ball(), being(m));
    s.world.relocate(m, { map: 5, ...at });
    press(m, ['bar', 'orchard', 'armory', 'fountain', 'belfry', 'roof'].indexOf(type) + 1);
  };
  const instance = (index: number) => sg().status().instances[index]!;
  const mobiles = (kind: string): Mobile[] =>
    [...s.world.mobiles.values()].filter(
      (m) => s.scripts.being(m).kind === kind.replaceAll(' ', ''),
    );
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one): one is Thing => one?.kind === kind);
  const kill = (m: Mobile, by: Mobile): void => {
    s.combat.kill(m, by);
    s.clock.advance(100);
  };
  const call = <T>(name: string, ...args: unknown[]): T =>
    (sg()[name] as unknown as (...a: unknown[]) => T)(...args);
  return {
    s,
    sg,
    being,
    thing,
    player,
    press,
    ball,
    choose,
    instance,
    mobiles,
    things,
    kill,
    call,
  };
}

const centre = (index: number) => INSTANCES[index]!.centre;

describe('Shadowguard: raising it, the ball and the queue', () => {
  test('nothing of it before Time of Legends', async () => {
    const { sg } = await world('hs');
    assert.equal(sg()?.generate?.() ?? 0, 0);
  });

  test('raised: the ball, two pairs of red doors, the ankh and the four rooftops’ centrepieces; once', async () => {
    const { sg, ball } = await world();
    assert.equal(sg().generate(), 11);
    assert.equal(sg().generate(), 0, 'raised already');
    assert.equal(ball().spot?.x, BALL[0]);
    assert.equal(sg().status().raised, true);
    assert.equal(sg().status().instances.length, 17);
    assert.equal(
      sg()
        .status()
        .instances.filter((one) => one.roof).length,
      4,
    );
    assert.ok(sg().remove() >= 11);
    assert.equal(sg().status().raised, false);
  });

  test('the ball lists the six, green for what is bested; only from close by', async () => {
    const { s, sg, ball, being, player } = await world();
    sg().generate();
    const m = player('Viewer', BALL[0] + 1, BALL[1]);
    sg().setProgress(being(m), ['bar']);
    (sg()['useBall'] as (b: Thing, by: Being) => void)(ball(), being(m));
    assert.equal(m.gumps.size, 1);
    const far = player('Far', BALL[0] + 6, BALL[1]);
    (sg()['useBall'] as (b: Thing, by: Being) => void)(ball(), being(far));
    assert.equal(far.gumps.size, 0);
    assert.deepEqual(sg().progressOf(being(m)), ['bar']);
    void s;
  });

  test('chosen with a tower free: prepared, the room laid; thirty seconds later the party is carried in', async () => {
    const { s, sg, player, choose, instance, mobiles, things } = await world();
    sg().generate();
    const m = player('Solo');
    choose(m, 'bar');
    assert.ok(s.clilocs(m).includes(1156185), 'please wait while it is prepared');
    assert.equal(instance(0).encounter?.phase, 'preparing');
    assert.equal(instance(0).room, 'bar');
    const pieces = ROOMS.bar.reduce((sum, [, , , xy]) => sum + xy.length / 2, 0);
    assert.equal(pieces, 2596);
    assert.equal(mobiles('shadowguard pirate').length, 3, 'three pirates for one');
    assert.equal(things('shadowguard bottle of liquor').length, 10);
    s.clock.advance(31_000);
    assert.equal(instance(0).encounter?.phase, 'running');
    assert.deepEqual([m.x, m.y], [centre(0)[0], centre(0)[1]]);
    assert.ok(s.clilocs(m).includes(1156251), 'thirty minutes');
  });

  test('a leader who leaves the ball before it begins loses it', async () => {
    const { s, sg, player, choose, instance } = await world();
    sg().generate();
    const m = player('Wanderer');
    choose(m, 'orchard');
    s.world.relocate(m, { map: 5, x: 600, y: 2192, z: 0 });
    s.clock.advance(31_000);
    assert.equal(instance(0).encounter, null);
    assert.equal(sg().status().expired, 1);
  });

  test('the Roof only after the five towers', async () => {
    const { s, sg, player, choose, being, instance } = await world();
    sg().generate();
    const m = player('Climber');
    choose(m, 'roof');
    assert.ok(s.clilocs(m).includes(1156196));
    assert.equal(instance(13).encounter, null);
    sg().setProgress(being(m), TOWERS);
    choose(m, 'roof');
    assert.equal(instance(13).encounter?.type, 'roof');
  });

  test('in a party: only its leader, every member in the lobby, none busy elsewhere; for the Roof every member has bested the towers', async () => {
    const { s, sg, player, choose, being, instance } = await world();
    sg().generate();
    const leader = player('Leader');
    const member = player('Member');
    const members = [being(leader), being(member)];
    s.world.services.set('parties', {
      membersOf: (who: Being) => (members.some((one) => one.is(who)) ? members : [who]),
      together: () => true,
      mayLoot: () => false,
      leaderOf: (who: Being) => (members.some((one) => one.is(who)) ? leader.serial : undefined),
    } as never);
    choose(member, 'bar');
    assert.ok(s.clilocs(member).includes(1156184), 'only the leader');
    s.world.relocate(member, { map: 5, x: 600, y: 2192, z: 0 });
    choose(leader, 'bar');
    assert.ok(s.clilocs(leader).includes(1156186), 'all in the lobby');
    s.world.relocate(member, { map: 5, x: LOBBY[0] + 2, y: LOBBY[1] + 2, z: 25 });
    sg().setProgress(being(leader), TOWERS);
    choose(leader, 'roof');
    assert.ok(s.clilocs(leader).includes(1156249), 'every member');
    choose(leader, 'armory');
    assert.equal(instance(0).encounter?.type, 'armory');
    assert.equal(s.world.mobiles.size > 0, true);
    s.clock.advance(31_000);
    assert.deepEqual([member.x, member.y], [centre(0)[0], centre(0)[1]], 'both carried in');
    // Already at one, they may not choose another.
    choose(leader, 'bar');
    assert.equal(instance(1).encounter, null);
  });

  test('every tower taken: queued and told the place; a freed tower is held two minutes for the first, and begins for them in the lobby', async () => {
    const { s, sg, player, choose, press, ball, being, instance } = await world();
    sg().generate();
    for (let i = 0; i < 13; i++) choose(player(`P${i}`), 'bar');
    assert.ok(
      sg()
        .status()
        .instances.slice(0, 13)
        .every((one) => one.encounter !== null),
    );
    const first = player('First');
    const second = player('Second');
    choose(first, 'belfry');
    choose(second, 'fountain');
    assert.ok(s.clilocs(first).includes(1156182));
    assert.equal(sg().status().queue.length, 2);
    choose(first, 'orchard');
    assert.ok(s.clilocs(first).includes(1156246), 'queued already');
    // The second leaves the queue at the ball.
    s.world.relocate(second, { map: 5, x: BALL[0] + 1, y: BALL[1], z: 25 });
    (sg()['useBall'] as (b: Thing, by: Being) => void)(ball(), being(second));
    press(second, 123);
    assert.ok(s.clilocs(second).includes(1156248), 'removed from the queues');
    assert.equal(sg().status().queue.length, 1);
    assert.ok(sg().reset(1));
    assert.ok(s.clilocs(first).includes(1156190), 'an encounter has opened');
    assert.equal(sg().status().queue[0]!.held, 1);
    // Nobody else may have it meanwhile.
    const third = player('Third');
    choose(third, 'bar');
    assert.equal(sg().status().queue.length, 2);
    s.clock.advance(121_000);
    assert.equal(instance(0).encounter?.type, 'belfry');
    assert.equal(instance(0).encounter?.leader, 'First');
  });

  test('thirty minutes: a warning at five, then the time is up and all are put out', async () => {
    const { s, sg, player, choose, instance } = await world();
    sg().generate();
    const m = player('Slow');
    choose(m, 'orchard');
    s.clock.advance(31_000);
    s.clock.advance(25 * 60_000 + 1_000);
    assert.ok(s.clilocs(m).includes(1156252), 'five minutes left');
    s.clock.advance(5 * 60_000);
    assert.ok(s.clilocs(m).includes(1156253), 'expired');
    s.clock.advance(6_000);
    assert.equal(instance(0).encounter, null);
    assert.deepEqual([m.x, m.y], [KICK[0], KICK[1]]);
  });

  test('the whole party dead: failed and put out; the way out on one’s own menu; no magic out; whoever comes in to one not theirs is put out', async () => {
    const { s, sg, player, choose, being, call, instance } = await world();
    sg().generate();
    const m = player('Doomed');
    choose(m, 'armory');
    s.clock.advance(31_000);
    const spot = { map: 5, x: centre(0)[0], y: centre(0)[1] };
    assert.equal(sg().inUse(spot), true);
    assert.equal(
      call('travelForbidden', 'recallFrom', spot),
      'Thy spell doth not appear to work...',
    );
    assert.equal(call('travelForbidden', 'recallTo', spot), 'You are not allowed to travel there.');
    assert.equal(call('travelForbidden', 'teleportTo', spot), undefined);
    const entries = call<{ cliloc: number; run(): void }[]>('menu', being(m), being(m));
    assert.equal(entries[0]?.cliloc, 1156287);
    entries[0]!.run();
    assert.deepEqual([m.x, m.y], [KICK[0], KICK[1]]);
    s.clock.advance(2_000);
    assert.ok(s.clilocs(m).includes(1156267), 'all the party gone');
    s.clock.advance(6_000);
    assert.equal(instance(0).encounter, null);
    // A stranger who comes into the game in a tower is put out.
    const stranger = player('Stranger', centre(1)[0], centre(1)[1], centre(1)[2]);
    choose(player('Other'), 'bar');
    s.world.relocate(stranger, { map: 5, x: centre(0)[0], y: centre(0)[1], z: centre(0)[2] });
    s.world.events.emit('player.enter', { serial: stranger.serial, name: stranger.name });
    s.clock.advance(1_100);
    assert.deepEqual([stranger.x, stranger.y], [KICK[0], KICK[1]]);
  });
});

describe('Shadowguard: its instances', () => {
  type Opened = {
    id: number;
    kind: string;
    roomNumber: number;
    open: boolean;
    members: readonly number[];
    data: { encounter: string };
    end(why?: string): void;
  };
  type Instances = {
    all(): Opened[];
    of(who: number): Opened | undefined;
    leave(who: number, why?: string): boolean;
    kinds(): { name: string }[];
  };
  const instancesOf = (s: { world: { services: Map<string, unknown> } }) =>
    s.world.services.get('instances') as Instances;

  test('each encounter is an instance of its kind, opened empty, its members those carried in; ended by staff, the encounter ends with it', async () => {
    const { s, sg, player, choose, being, instance } = await world();
    sg().generate();
    const instances = instancesOf(s);
    assert.ok(
      ['shadowguard tower', 'shadowguard roof'].every((name) =>
        instances.kinds().some((one) => one.name === name),
      ),
    );
    const m = player('Member');
    choose(m, 'fountain');
    const [opened] = instances.all();
    assert.equal(opened?.kind, 'shadowguard tower');
    assert.equal(opened?.roomNumber, 0);
    assert.equal(opened?.data.encounter, 'fountain');
    assert.deepEqual(opened?.members, [], 'nobody in it while the party waits');
    s.clock.advance(31_000);
    assert.deepEqual(opened?.members, [m.serial]);
    assert.equal(instances.of(m.serial)?.id, opened?.id);
    // Ended by staff (the panel, or "[instance end"): the encounter with it, and they at the ankh.
    opened!.end('staff');
    assert.equal(instance(0).encounter, null);
    assert.deepEqual([m.x, m.y], [KICK[0], KICK[1]]);
    assert.equal(instances.all().length, 0);
    assert.equal(sg().status().expired, 0, 'not counted as failed');
    // The Roof in a rooftop of its own kind; "[shadowguard reset" ends its instance.
    sg().setProgress(being(m), TOWERS);
    choose(m, 'roof');
    s.clock.advance(31_000);
    const roof = instances.of(m.serial);
    assert.equal(roof?.kind, 'shadowguard roof');
    assert.equal(roof?.roomNumber, 0);
    assert.ok(sg().reset(14));
    assert.equal(roof?.open, false);
    assert.equal(instances.of(m.serial), undefined);
    assert.deepEqual([m.x, m.y], [KICK[0], KICK[1]]);
  });

  test('put out by staff, or by Exit Shadowguard: no longer a member, the encounter going on until the party is gone', async () => {
    const { s, sg, player, choose, being, call, instance } = await world();
    sg().generate();
    const instances = instancesOf(s);
    const leader = player('Leader');
    const member = player('Member');
    const members = [being(leader), being(member)];
    s.world.services.set('parties', {
      membersOf: (who: Being) => (members.some((one) => one.is(who)) ? members : [who]),
      together: () => true,
      mayLoot: () => false,
      leaderOf: (who: Being) => (members.some((one) => one.is(who)) ? leader.serial : undefined),
    } as never);
    choose(leader, 'bar');
    s.clock.advance(31_000);
    const [opened] = instances.all();
    assert.deepEqual([...opened!.members].sort(), [leader.serial, member.serial].sort());
    assert.ok(instances.leave(member.serial, 'staff'));
    assert.deepEqual([member.x, member.y], [KICK[0], KICK[1]]);
    assert.deepEqual(opened!.members, [leader.serial]);
    assert.equal(instance(0).encounter?.phase, 'running');
    call<{ run(): void }[]>('menu', being(leader), being(leader))[0]!.run();
    assert.deepEqual([leader.x, leader.y], [KICK[0], KICK[1]]);
    assert.deepEqual(opened!.members, []);
    assert.equal(opened!.open, true, 'not ended by its emptying');
    s.clock.advance(7_000);
    assert.equal(instance(0).encounter, null, 'failed, as the whole party is gone');
    assert.equal(opened!.open, false);
    assert.equal(sg().status().expired, 1);
  });
});

describe('Shadowguard: the Bar', () => {
  test('waves of pirates, then Shanty; bested, the tower is the party’s and they are put out a minute later', async () => {
    const { s, sg, player, choose, mobiles, kill, being, instance } = await world();
    sg().generate();
    const m = player('Drinker');
    choose(m, 'bar');
    s.clock.advance(31_000);
    for (let wave = 0; wave < 4; wave++) {
      const pirates = mobiles('shadowguard pirate');
      assert.equal(pirates.length, 3, `wave ${wave + 1}`);
      assert.ok(
        pirates.every((one) => s.scripts.being(one).passing),
        'of the encounter alone, and not saved',
      );
      for (const pirate of pirates) kill(pirate, m);
    }
    const [shanty] = mobiles('shanty the pirate');
    assert.ok(shanty, 'Shanty comes last');
    kill(shanty, m);
    assert.ok(s.clilocs(m).includes(1156244), 'bested');
    assert.deepEqual(sg().progressOf(being(m)), ['bar']);
    assert.equal(instance(0).encounter?.phase, 'bested');
    s.clock.advance(61_000);
    assert.equal(instance(0).encounter, null);
    assert.deepEqual([m.x, m.y], [KICK[0], KICK[1]]);
  });

  test('a bottle: drunk one time in ten; thrown at a pirate, three hundred; the drunk may hit themselves; a pirate gives back a share', async () => {
    const { s, sg, player, choose, things, mobiles, being, call } = await world();
    sg().generate();
    const m = player('Thrower');
    choose(m, 'bar');
    s.clock.advance(31_000);
    const pirate = mobiles('shadowguard pirate')[0]!;
    const bottles = things('shadowguard bottle of liquor');
    const near = (bottle: Thing) =>
      s.world.relocate(m, { map: 5, x: bottle.spot!.x, y: bottle.spot!.y + 1, z: centre(0)[2] });
    near(bottles[0]!);
    withLuck(0.05, () => call('useBottle', bottles[0], being(m)));
    assert.ok(s.clilocs(m).includes(1156270), 'persuaded to drink it');
    assert.equal(being(m).saved['bac'], 10);
    s.clock.advance(1_100);
    assert.equal(things('shadowguard bottle of liquor').length, 10, 'put back');
    // Thrown: sober for this one.
    being(m).save('bac', 0);
    const bottle = things('shadowguard bottle of liquor')[0]!;
    near(bottle);
    s.world.relocate(pirate, { map: 5, x: m.x + 2, y: m.y, z: m.z });
    withLuck(0.5, () => call('useBottle', bottle, being(m)));
    const before = pirate.hits;
    // Only the bottle lands: the blows the two may trade meanwhile are held to misses.
    withLuck(0.99, () => {
      s.pick(m, pirate);
      s.clock.advance(600);
    });
    assert.equal(before - pirate.hits, 300);
    // Struck by hand, a pirate gives back thirty-seven in a hundred.
    const hits = m.hits;
    being(pirate).damage(100, being(m));
    s.clock.advance(0);
    assert.equal(hits - m.hits, 37);
  });
});

describe('Shadowguard: the Orchard', () => {
  test('an apple of a virtue destroys the tree of its opposite and its own; a wrong throw calls up a treefellow; no trees left, bested', async () => {
    const { s, sg, player, choose, things, mobiles, being, call } = await world();
    sg().generate();
    const m = player('Picker');
    choose(m, 'orchard');
    s.clock.advance(31_000);
    const trees = () => things('shadowguard cypress');
    assert.equal(trees().length, 16);
    // The withered bones hold his tattered book, which is read and not taken.
    const [book] = things('tattered book');
    assert.equal(book?.container?.kind, 'withered bones');
    assert.equal(book?.fixed, true);
    const gumps = m.gumps.size;
    call('readBook', being(m));
    assert.equal(m.gumps.size, gumps + 1);
    const pickFrom = (tree: Thing): Thing => {
      s.world.relocate(m, { map: 5, x: tree.spot!.x + 1, y: tree.spot!.y, z: centre(0)[2] });
      call('useTree', tree, being(m));
      return things('shadowguard apple')[0]!;
    };
    const throwAt = (apple: Thing, tree: Thing): void => {
      s.world.relocate(m, { map: 5, x: tree.spot!.x + 2, y: tree.spot!.y, z: centre(0)[2] });
      call('useApple', apple, being(m));
      s.pick(m, s.world.items.get(tree.serial)!);
      s.clock.advance(800);
    };
    // A wrong throw.
    const first = trees()[0]!;
    const apple = pickFrom(first);
    assert.equal(apple.engine.service('shadowguard') !== undefined, true);
    const wrong = trees().find(
      (one) =>
        one.serial !== first.serial &&
        !opposes(String(one.data['virtue']), String(first.data['virtue'])),
    )!;
    throwAt(apple, wrong);
    assert.ok(s.clilocs(m).includes(1156212), 'an ambush');
    assert.equal(mobiles('vile treefellow').length, 1);
    // The rest, in their pairs.
    while (trees().length > 0) {
      const tree = trees()[0]!;
      const fruit = pickFrom(tree);
      const opposite = trees().find((one) =>
        opposes(String(one.data['virtue']), String(tree.data['virtue'])),
      )!;
      throwAt(fruit, opposite);
    }
    assert.ok(s.clilocs(m).includes(1156213), 'destroys the tree');
    assert.ok(s.clilocs(m).includes(1156244), 'bested');
    assert.equal(mobiles('vile treefellow').length, 0, 'what it called up goes');
  });

  test('an apple let fall unthrown calls up the ambush', async () => {
    const { s, sg, player, choose, things, mobiles, being, call } = await world();
    sg().generate();
    const m = player('Dawdler');
    choose(m, 'orchard');
    s.clock.advance(31_000);
    const tree = things('shadowguard cypress')[0]!;
    s.world.relocate(m, { map: 5, x: tree.spot!.x + 1, y: tree.spot!.y, z: centre(0)[2] });
    call('useTree', tree, being(m));
    assert.equal(things('shadowguard apple').length, 1);
    call('useTree', tree, being(m));
    assert.equal(things('shadowguard apple').length, 1, 'one at a time');
    s.clock.advance(31_000);
    assert.equal(things('shadowguard apple').length, 0);
    assert.equal(mobiles('vile treefellow').length, 1);
  });
});

describe('Shadowguard: the Armory', () => {
  test('ensorcelled armour leaves a phylactery, purified in the flames and thrown at a suit; none left, bested', async () => {
    const { s, sg, player, choose, things, mobiles, being, call, kill } = await world();
    sg().generate();
    const m = player('Purifier');
    choose(m, 'armory');
    s.clock.advance(31_000);
    assert.equal(things('cursed suit of armor').length, 28);
    assert.equal(mobiles('ensorcelled armor').length, 3, 'one and two for each of the party');
    withLuck(0.1, () => kill(mobiles('ensorcelled armor')[0]!, m));
    const phylactery = things('phylactery')[0]!;
    assert.ok(phylactery, 'two times in three');
    s.clock.advance(16_000);
    assert.equal(mobiles('ensorcelled armor').length, 3, 'replaced');
    const flames = things('purifying flames')[0]!;
    for (const suit of things('cursed suit of armor')) {
      const p = being(m).give('phylactery')!;
      s.world.relocate(m, { map: 5, x: suit.spot!.x + 1, y: suit.spot!.y, z: centre(0)[2] });
      call('usePhylactery', p, being(m));
      s.pick(m, s.world.items.get(suit.serial)!);
      s.world.relocate(m, { map: 5, x: flames.spot!.x + 1, y: flames.spot!.y, z: centre(0)[2] });
      call('usePhylactery', p, being(m));
      s.pick(m, s.world.items.get(flames.serial)!);
      assert.equal(p.data['purified'], true);
      s.world.relocate(m, { map: 5, x: suit.spot!.x + 1, y: suit.spot!.y, z: centre(0)[2] });
      call('usePhylactery', p, being(m));
      s.pick(m, s.world.items.get(suit.serial)!);
    }
    assert.ok(s.clilocs(m).includes(1156224), 'a corrupt one is rejected');
    assert.ok(s.clilocs(m).includes(1156222), 'disintegrates');
    assert.equal(things('cursed suit of armor').length, 0);
    assert.ok(s.clilocs(m).includes(1156244), 'bested');
    assert.equal(mobiles('ensorcelled armor').length, 0);
  });
});

describe('Shadowguard: the Fountain', () => {
  test('the canals: a run from a spigot must open towards it and back along itself to a drain', () => {
    const lay = new Map<string, Flow | 'drain'>([
      ['0,1', 'ns'],
      ['0,2', 'sw'],
      ['1,2', 'ew'],
      ['2,2', 'drain'],
    ]);
    const at = (x: number, y: number) => lay.get(`${x},${y}`);
    const path = flowPath({ x: 0, y: 0, facing: 'south' }, at);
    assert.deepEqual(path?.pieces, [
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
    ]);
    assert.deepEqual(path?.drain, { x: 2, y: 2 });
    lay.set('1,2', 'ns');
    assert.equal(flowPath({ x: 0, y: 0, facing: 'south' }, at), undefined, 'a piece the wrong way');
    assert.equal(flowPath({ x: 0, y: 0, facing: 'east' }, at), undefined, 'not facing the run');
    assert.deepEqual(CANALS.se.open, ['north', 'west']);
  });

  test('elementals rise and leave canal where they fall; a spigot without a run calls a hurricane; with one it runs; all four, bested', async () => {
    const { s, sg, player, choose, things, mobiles, being, call, kill } = await world();
    sg().generate();
    const m = player('Plumber');
    choose(m, 'fountain');
    s.clock.advance(31_000);
    assert.equal(mobiles('vile water elemental').length, 0, 'not yet');
    s.clock.advance(31_000);
    assert.equal(mobiles('vile water elemental').length, 5, 'three and two for each of the party');
    const elemental = mobiles('vile water elemental')[0]!;
    const fell = { x: elemental.x, y: elemental.y };
    kill(elemental, m);
    const dropped = things('shadowguard canal');
    assert.equal(dropped.length, 1);
    assert.deepEqual([dropped[0]!.spot!.x, dropped[0]!.spot!.y], [fell.x, fell.y]);
    s.clock.advance(6_000);
    assert.ok(mobiles('vile water elemental').length >= 5, 'replaced');
    const spigots = things('shadowguard spigot');
    const drains = things('shadowguard drain');
    assert.equal(spigots.length, 4);
    assert.equal(drains.length, 2);
    // Opened with nothing laid: a hurricane.
    const first = spigots[0]!;
    s.world.relocate(m, { map: 5, x: first.spot!.x, y: first.spot!.y - 1, z: centre(0)[2] });
    call('useSpigot', first, being(m));
    assert.equal(mobiles('hurricane elemental').length, 1);
    // A straight run laid from each spigot to a drain set where it ends.
    const z = centre(0)[2];
    const place = (graphic: number, x: number, y: number, kind: string): Thing => {
      const made = being(m).drop(kind)!;
      made.place({ map: 5, x, y, z });
      made.engine.setGraphic(made, graphic);
      return made;
    };
    for (const spigot of spigots) {
      const south = spigot.graphic === 0x9bf2;
      const [sx, sy] = [spigot.spot!.x, spigot.spot!.y];
      for (let i = 1; i <= 2; i++)
        place(
          south ? CANALS.ns.graphic : CANALS.ew.graphic,
          south ? sx : sx + i,
          south ? sy + i : sy,
          'shadowguard canal',
        );
      const drain = drains[0]!;
      drain.place({ map: 5, x: south ? sx : sx + 3, y: south ? sy + 3 : sy, z });
      s.world.relocate(m, { map: 5, x: sx, y: sy - 1, z });
      call('useSpigot', spigot, being(m));
      assert.equal(spigot.graphic, south ? 17294 : 17278, 'it runs');
      s.clock.advance(1_000);
    }
    s.clock.advance(2_100);
    assert.ok(s.clilocs(m).includes(1156244), 'bested');
    // The canals the water ran in go with the encounter, as all it laid does.
    assert.ok(things('shadowguard canal').length >= 8);
    s.clock.advance(61_000);
    assert.equal(things('shadowguard canal').length, 0, 'none is left for the next to find');
    assert.equal(things('shadowguard spigot').length, 0);
    // A canal dropped outside a tower is destroyed.
    const outside = being(m).give('shadowguard canal')!;
    s.world.relocate(m, { map: 5, x: 600, y: 2192, z: 0 });
    outside.place({ map: 5, x: 600, y: 2192, z: 0 });
    call('canalDropped', outside);
    assert.equal(outside.exists, false);
  });

  test('at thirty elementals a wave may bring a hurricane in place of another', async () => {
    const { s, sg, player, choose, mobiles } = await world();
    sg().generate();
    const m = player('Crowded');
    choose(m, 'fountain');
    s.clock.advance(31_000);
    withLuck(0, () => s.clock.advance((60 * 60_000) / 2 - 2 * 60_000));
    const water = mobiles('vile water elemental').length;
    const hurricanes = mobiles('hurricane elemental').length;
    assert.ok(water + hurricanes <= 31, `capped at thirty (${water} and ${hurricanes})`);
    void m;
  });
});

describe('Shadowguard: the Belfry', () => {
  test('a bell rung calls drakes; a drake’s wing flies one to the perch; the dragon is harmed only from its height; slain, bested', async () => {
    const { s, sg, player, choose, things, mobiles, being, call, kill } = await world();
    sg().generate();
    const m = player('Ringer');
    choose(m, 'belfry');
    s.clock.advance(31_000);
    const [dragon] = mobiles('shadowguard greater dragon');
    assert.ok(dragon);
    assert.ok(
      Math.max(Math.abs(dragon.x - centre(0)[0]), Math.abs(dragon.y - centre(0)[1])) <= 2,
      'on its perch',
    );
    // The test map has no perch to stand on: held there.
    s.world.relocate(dragon, { map: 5, x: centre(0)[0], y: centre(0)[1], z: centre(0)[2] + 22 });
    const bell = things('feeding bell')[0]!;
    s.world.relocate(m, { map: 5, x: bell.spot!.x, y: bell.spot!.y + 1, z: centre(0)[2] });
    call('ringBell', bell, being(m));
    assert.equal(mobiles('vile drake').length, 5, 'two and three for each of the party');
    call('ringBell', bell, being(m));
    assert.equal(mobiles('vile drake').length, 5, 'not while drakes are about');
    const drake = mobiles('vile drake')[0]!;
    kill(drake, m);
    const wing = things('magic drake wing')[0];
    assert.ok(wing, 'a wing in its body');
    const mine = being(m).give('magic drake wing')!;
    // From below, the dragon is not harmed.
    const hits = dragon.hits;
    being(dragon).damage(50, being(m));
    assert.equal(dragon.hits, hits);
    call('useWing', mine, being(m));
    assert.equal(m.z, centre(0)[2] + 22, 'up on the perch');
    being(dragon).damage(50, being(m));
    assert.ok(dragon.hits < hits);
    kill(dragon, m);
    assert.ok(s.clilocs(m).includes(1156244));
    assert.deepEqual(sg().progressOf(being(m)), ['belfry']);
  });
});

describe('Shadowguard: the Roof', () => {
  test('Minax deflects all; her four lieutenants come one after another; the last falls: a title, an artifact by chance, and the towers to best again', async () => {
    const { s, sg, player, choose, mobiles, being, kill, instance } = await world();
    sg().generate();
    const m = player('Hero');
    sg().setProgress(being(m), TOWERS);
    choose(m, 'roof');
    s.clock.advance(31_000);
    const roof = instance(13);
    assert.equal(roof.encounter?.type, 'roof');
    assert.deepEqual([m.x, m.y], [centre(13)[0] - 8, centre(13)[1] - 8]);
    const [minax] = mobiles('lady minax');
    assert.ok(minax, 'Minax on her dais');
    const hits = minax.hits;
    being(minax).damage(100, being(m));
    assert.equal(minax.hits, hits);
    assert.ok(s.clilocs(m).includes(1156254), 'she laughs');
    s.clock.advance(5_000);
    assert.ok(s.clilocs(m).includes(1156255), 'Well Well!');
    s.clock.advance(5_000);
    const lieutenants = ['anon', 'virtuebane', 'ozymandias', 'juonar'];
    for (let i = 0; i < 4; i++) {
      const boss = lieutenants.flatMap((kind) => mobiles(kind))[0];
      assert.ok(boss, `lieutenant ${i + 1}`);
      being(boss).damage(10, being(m));
      if (i < 3) kill(boss, m);
      else {
        // On the test map the dais is the ground.
        s.world.relocate(boss, { map: 5, x: boss.x, y: boss.y, z: 0 });
        withLuck(0, () => kill(boss, m));
      }
    }
    assert.ok(s.clilocs(m).includes(1156250), 'bested Shadowguard');
    assert.ok((being(m).saved['rewardTitles'] as number[]).includes(1156318));
    assert.deepEqual(sg().progressOf(being(m)), [], 'the towers to best again');
    assert.ok(s.clilocs(m).includes(1062317), 'an artifact');
    assert.equal(sg().status().artifacts, 1);
    s.clock.advance(11_000);
    assert.ok(
      [...s.world.items.all()].some((one) => one.itemId === 0x0eed),
      'gold showered',
    );
    s.clock.advance(3 * 60_000);
    assert.equal(instance(13).encounter, null);
  });

  test('a lieutenant hurt to three quarters calls up its own help', async () => {
    const { s, sg, player, choose, mobiles, being, call } = await world();
    sg().generate();
    const m = player('Provoker');
    sg().setProgress(being(m), TOWERS);
    choose(m, 'roof');
    s.clock.advance(41_000);
    const boss = ['anon', 'virtuebane', 'ozymandias', 'juonar'].flatMap((kind) =>
      mobiles(kind),
    )[0]!;
    const creature = s.scripts.being(boss) as Creature;
    call('summonFor', creature, being(m));
    const before = s.world.mobiles.size;
    creature.setHits(Math.floor(creature.hitsMax / 2));
    withLuck(0.99, () => call('summonFor', creature, being(m)));
    assert.equal(s.world.mobiles.size - before, 5, 'five, by the dice');
    call('summonFor', creature, being(m));
    assert.equal(s.world.mobiles.size - before, 5, 'not again so soon');
  });

  test('the artifacts’ chance: one in five, a fifteenth of luck in five thousand more', () => {
    assert.equal(artifactChance(0), 0.2);
    assert.equal(artifactChance(1500), 0.22);
    assert.equal(ARTIFACT_DROPS.length, 18);
  });
});

describe('Shadowguard: the artifacts', () => {
  test('each is made with its name, properties and make', async () => {
    const { player, being } = await world();
    const m = being(player('Collector'));
    for (const kind of ARTIFACT_DROPS) assert.ok(m.give(kind), kind);
    const bow = m.give('halawas hunting bow')!;
    assert.equal(bow.data['cliloc'], 1156127);
    assert.equal(bow.data['slayer'], 'eodon');
    assert.deepEqual(bow.data['properties'], {
      hitLeechMana: 20,
      velocity: 60,
      hitChance: 20,
      swingSpeed: 45,
      damageIncrease: 60,
    });
    const earrings = withLuck(0, () => m.give('wamaps bone earrings')!);
    assert.deepEqual(earrings.data['protection'], {
      kinds: ['tribewarrior', 'tribeshaman', 'tribechieftan'],
      cliloc: 1156291,
      amount: 40,
    });
    assert.deepEqual(earrings.ownTooltip.slice(0, 1), [{ cliloc: 1072387, args: '#1156291\t40' }]);
    const sandals = withLuck(0, () => m.give('minaxs sandals')!);
    assert.deepEqual(sandals.data['resists'], { physical: -3 });
    const cameo = withLuck(0, () => m.give('enchantress cameo')!);
    assert.equal((cameo.data['talisman'] as { slayer?: string }).slayer, 'arachnid doom');
    const book = m.give('juonars grimoire')!;
    assert.equal(book.data['blessed'], true);
    assert.equal(book.hue, 2500);
  });

  test('the Enchantress’ Cameo is a super slayer worn', async () => {
    const { s, player, being } = await world();
    const m = player('Slayer');
    const cameo = withLuck(0, () => being(m).give('enchantress cameo')!);
    cameo.set('talisman', { ...(cameo.data['talisman'] as object), slayer: 'reptilian death' });
    assert.ok(being(m).putOn(cameo, 9), 'worn');
    const dragon = s.npcs.spawn('skeletaldragon', { map: 5, x: m.x + 1, y: m.y, z: m.z }, 0)!;
    const talismans = s.world.services.get('talismans') as unknown as {
      slayerBonus(a: Being, t: Being): number;
      slayerLines(thing: Thing): { cliloc: number }[];
    };
    assert.equal(talismans.slayerBonus(being(m), being(dragon)), 100);
    assert.deepEqual(talismans.slayerLines(cameo), [{ cliloc: 1060473 }]);
  });

  test('Anon takes the form of what strikes him, and in it drinks that share of a blow', async () => {
    const { s, player, being, call } = await world();
    const m = player('Striker');
    const anon = s.npcs.spawn('anon', { map: 5, x: m.x + 1, y: m.y, z: m.z }, 0)!;
    s.clock.advance(91_000);
    call('anonStruck', being(anon), being(m));
    assert.equal(anon.body, 14, 'an earth elemental, for bare hands');
    const resists = being(anon).resists;
    assert.ok(resists.physical >= 80 && resists.fire <= 60);
    assert.equal(
      s.scripts.engine.adjusted('damage', being(m), being(anon), 40),
      0,
      'all of it drunk',
    );
    s.clock.advance(61_000);
    call('anonThinks', being(anon));
    assert.equal(anon.body, 400, 'himself again');
  });

  test('a protection takes its share off what its creature does to the wearer', async () => {
    const { s, player, being } = await world();
    const m = player('Warded');
    const shield = withLuck(0, () => being(m).give('grugors shield')!);
    being(m).putOn(shield, 2);
    const tribesman = s.npcs.spawn('viledrake', { map: 5, x: m.x + 1, y: m.y, z: m.z }, 0)!;
    shield.set('protection', { kinds: ['viledrake'], cliloc: 1156291, amount: 60 });
    const hits = m.hits;
    being(m).damage(50, being(tribesman));
    assert.equal(hits - m.hits, 20);
  });

  test('altered at a soul forge by its trade, a gargoyle’s make that keeps what it was', async () => {
    const { s, player, being, thing } = await world();
    const smith = player('Smith', 30, 30, 0);
    s.world.relocate(smith, { map: 0, x: 30, y: 30, z: 0 });
    const me = being(smith);
    const hammer = thing(s.give(smith, HAMMER));
    for (const [graphic, x, y] of [
      [ANVIL, 31, 31],
      [FORGE, 29, 29],
      [SOUL_FORGE, 32, 30],
    ] as const)
      s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
    const shield = withLuck(0.5, () => me.give('grugors shield')!);
    const protection = shield.data['protection'];
    const crafting = s.world.services.get('crafting') as unknown as {
      alter(by: Being, means: { tool: Thing }, thing: Thing): void;
    };
    crafting.alter(me, { tool: hammer }, shield);
    assert.ok(s.clilocs(smith).includes(1094727));
    const gargish = me.pack!.contents().find((one) => one.kind === 'grugors shield gargoyle');
    assert.ok(gargish);
    assert.deepEqual(gargish.data['protection'], protection);
    assert.equal(gargish.data['alterTo'], undefined);
    const boots = me.give('anons boots')!;
    crafting.alter(me, { tool: hammer }, boots);
    assert.ok(s.clilocs(smith).includes(1094728), 'a tailor’s, not a smith’s');
  });
});

describe('Shadowguard: what lies where', () => {
  test('the encounters’ places are within their instances', () => {
    for (const inst of INSTANCES)
      for (const [type, def] of Object.entries(DEFS)) {
        if ((type === 'roof') !== inst.roof) continue;
        for (const p of [def.start, ...def.points]) {
          const [x, y] = [inst.centre[0] + p[0], inst.centre[1] + p[1]];
          assert.ok(
            x >= inst.bounds[0] &&
              y >= inst.bounds[1] &&
              x < inst.bounds[0] + inst.bounds[2] &&
              y < inst.bounds[1] + inst.bounds[3],
            `${type} in ${inst.index}`,
          );
        }
      }
  });
});
