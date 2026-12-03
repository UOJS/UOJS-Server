import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { bestiary } from './support/game.ts';
import { empowerJuka } from '../scripts/game/creatures/_tokuno-creatures.ts';
import { petrify } from '../scripts/game/creatures/named/_sa-bosses.ts';

/**
 * What is called up for a moment (a guard sent for, a creature's helpers) is not saved; and a
 * saved creature put into a state only a wait was to end (a disguise, a lifespan, a rage, power
 * given it) is not left so for ever by a restart, which keeps no wait.
 */

async function restarted(s: Scene): Promise<Scene> {
  const again = s.restart();
  await again.scripts.load(null);
  return again;
}

const KINDS = new Set([
  'orcbrute',
  'spawnedorcishlord',
  'vorpalbunny',
  'bakekitsune',
  'jukalord',
  'stoneelemental',
  'travesty',
  'velathesorceress',
  'medusa',
]);
const KIND_SCRIPTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

/** A world of Endless Journey with the kinds these tests ask for. */
async function started(): Promise<Scene> {
  const s = scene();
  for (const kind of KIND_SCRIPTS) s.scripts.builtin(kind);
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

const spot = { map: 0, x: 40, y: 40, z: 0 };
const kindOf = (s: Scene, serial: number) => s.world.mobiles.get(serial)?.npc?.kind;

describe('creatures of the moment, and timed states, over a restart', () => {
  test('a guard sent for is not saved; one posted is', async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Lawful', guarded: true, rects: [[0, 0, 30, 30]] }],
    };
    await s.scripts.load(null);
    const thug = s.person(1, 'Thug', 10, 10);
    const farmer = s.person(2, 'Farmer', 11, 10);
    const posted = s.npcs.spawn('guard', { map: 0, x: 14, y: 14, z: 0 }, 0)!;
    s.world.law.harmful(thug, farmer);
    s.scripts.heard(farmer, 'help, guards', []);
    const sent = [...s.npcs.npcs].filter((m) => m.npc?.kind === 'guard' && m !== posted);
    assert.equal(sent.length, 1, 'a guard came');

    const again = await restarted(s);
    assert.equal(again.world.mobiles.get(sent[0]!.serial), undefined, 'the guard sent is gone');
    assert.equal(kindOf(again, posted.serial), 'guard', 'the posted guard stays');
  });

  test("a creature's helpers are not saved", async () => {
    const s = await started();
    const brute = s.scripts.being(s.npcs.spawn('orcbrute', spot, 2)!);
    const [lord] = brute.spawn('spawned orcish lord', { passing: true });
    assert.ok(lord);
    const again = await restarted(s);
    assert.ok(again.world.mobiles.get(brute.serial), 'the brute is saved');
    assert.equal(again.world.mobiles.get(lord.serial), undefined, 'the lord it called is not');
  });

  test('a vorpal bunny digs its tunnel when it was to, over a restart; one caught digging is gone', async () => {
    const s = await started();
    const early = s.npcs.spawn('vorpalbunny', spot, 2)!;
    s.clock.advance(100_000);
    const digging = s.npcs.spawn('vorpalbunny', { ...spot, x: 50 }, 2)!;
    s.scripts.being(digging).data['digging'] = true;

    const again = await restarted(s);
    assert.equal(again.world.mobiles.get(digging.serial), undefined, 'caught digging, it is gone');
    assert.equal(kindOf(again, early.serial), 'vorpalbunny', 'the other is back');
    again.clock.advance(70_000);
    assert.ok(again.world.mobiles.get(early.serial), 'not yet: its three minutes are not up');
    again.clock.advance(20_000);
    assert.equal(again.world.mobiles.get(early.serial), undefined, 'dug its tunnel and gone');
  });

  test('a bake kitsune is a fox again when its disguise was to end, and at once if that is past', async () => {
    const s = await started();
    const fox = s.scripts.being(s.npcs.spawn('bakekitsune', spot, 2)!);
    const late = s.scripts.being(s.npcs.spawn('bakekitsune', { ...spot, x: 50 }, 2)!);
    for (const one of [fox, late]) {
      one.data['ownHue'] = one.hue;
      one.setBody(400);
    }
    fox.data['disguised'] = s.loop.now() / 1000 + 30;
    late.data['disguised'] = true;
    late.data['disguisePending'] = true;

    const again = await restarted(s);
    const foxBack = again.scripts.being(again.world.mobiles.get(fox.serial)!);
    const lateBack = again.scripts.being(again.world.mobiles.get(late.serial)!);
    assert.equal(lateBack.body, 246, 'a disguise of no known end is off at once');
    assert.equal(lateBack.data['disguisePending'], undefined);
    assert.equal(foxBack.body, 400, 'still disguised');
    again.clock.advance(31_000);
    assert.equal(foxBack.body, 246, 'a fox again');
    assert.equal(foxBack.data['disguised'], undefined);
  });

  test('power a juka mage gave a juka lord ends over a restart', async () => {
    const s = await started();
    const lord = s.scripts.being(withLuck(0.999, () => s.npcs.spawn('jukalord', spot, 2))!);
    const { hitsMax, str, dex } = { hitsMax: lord.hitsMax, ...lord.rawStats };
    assert.equal(hitsMax, 300);
    empowerJuka(lord, 20);
    const empoweredMax = lord.hitsMax;
    const empoweredStats = lord.rawStats;
    assert.equal(empoweredMax, 525);
    s.clock.advance(5_000);
    lord.setHits(350);

    const again = await restarted(s);
    const back = again.scripts.being(again.world.mobiles.get(lord.serial)!);
    assert.equal(back.hitsMax, empoweredMax, 'empowered maximum survives restart');
    assert.equal(back.hits, 350, 'current health survives restart');
    assert.deepEqual(back.rawStats, empoweredStats);
    again.clock.advance(14_000);
    assert.equal(back.hitsMax, empoweredMax, 'the original duration still has time left');
    again.clock.advance(2_000);
    assert.equal(back.hitsMax, hitsMax);
    assert.equal(back.rawStats.str, str);
    assert.equal(back.rawStats.dex, dex);
    assert.equal(back.data['jukaEmpowered'], undefined);
  });

  test('a stone elemental in a colossal rage has its own colour again', async () => {
    const s = await started();
    const stone = s.scripts.being(s.npcs.spawn('stoneelemental', spot, 2)!);
    const hue = stone.hue;
    stone.data['colossal rage until'] = s.loop.now() / 1000 + 5;
    stone.data['colossal rage hue'] = hue;
    stone.setHue(1157);

    const again = await restarted(s);
    const back = again.scripts.being(again.world.mobiles.get(stone.serial)!);
    again.clock.advance(6_000);
    assert.equal(back.hue, hue);
    assert.equal(back.data['colossal rage until'], undefined);
  });

  test('Travesty is himself again after a restart; Vela is held where she stands', async () => {
    const s = await started();
    const travesty = s.scripts.being(s.npcs.spawn('travesty', spot, 2)!);
    const body = travesty.body;
    travesty.setBody(400);
    travesty.rename('Someone (Travesty)');
    Object.assign(travesty.data, { disguised: true, cloned: [], healing: true });
    const vela = s.npcs.spawn('velathesorceress', { ...spot, x: 50 }, 0)!;

    const again = await restarted(s);
    const back = again.scripts.being(again.world.mobiles.get(travesty.serial)!);
    assert.equal(back.body, body);
    assert.equal(back.name, 'Travesty');
    assert.equal(back.data['disguised'], undefined);
    assert.equal(back.data['healing'], undefined);
    assert.equal(again.scripts.being(again.world.mobiles.get(vela.serial)!).frozen, true);
  });

  test("Medusa's statues are held again; one she turned to stone for a while is freed when it was to be", async () => {
    const s = await started();
    s.npcs.spawn('medusa', spot, 0);
    const statue = s.scripts.being(s.npcs.spawn('orc', { ...spot, x: 43 }, 0)!);
    const gazed = s.scripts.being(s.npcs.spawn('orc', { ...spot, x: 45 }, 0)!);
    const hue = gazed.hue;
    petrify(statue);
    petrify(gazed, true, 5);

    const again = await restarted(s);
    const statueBack = again.scripts.being(again.world.mobiles.get(statue.serial)!);
    const gazedBack = again.scripts.being(again.world.mobiles.get(gazed.serial)!);
    assert.equal(statueBack.frozen, true, 'a statue is held fast again');
    assert.equal(gazedBack.frozen, true, 'still stone');
    again.clock.advance(6_000);
    assert.equal(gazedBack.frozen, false);
    assert.equal(gazedBack.data['petrified'], undefined);
    assert.equal(gazedBack.hue, hue);
    assert.equal(statueBack.data['petrified'], true);
  });
});
