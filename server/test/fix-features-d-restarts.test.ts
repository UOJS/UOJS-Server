import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { Region } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The 3 December audit's fixes to what a restart or a reading of the scripts
 * lost or left behind: an Eodon tribesman's resistances, Khal Ankur's
 * colour, Vice vs Virtue's skill loss, a Void Pool battle's points, and the
 * experimental gem's half hour; and void creatures that evolve only with a
 * player near.
 */

const TER_MUR = 5;
const [FEL, TRAM] = [0, 1];
const MAPS = [
  { id: FEL, name: 'Felucca', width: 7168, height: 4096 },
  { id: TRAM, name: 'Trammel', width: 7168, height: 4096, trammelRules: true },
  { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
].map((map) => ({ ...map, fileIndex: map.id }));

const BESTIARY = await bestiary();
const WANTED = new Set([
  'khalankur',
  'korpre',
  'anzuanord',
  'anlorzen',
  'betballem',
  'corathesorceress',
  'velathesorceress',
  'daemonmongbat',
  'gargoyleassassin',
  'covetousdoppleganger',
  'lesseroni',
  'covetousfiredaemon',
  'lizardmanwitchdoctor',
  'orcfootsoldier',
  'ratmanassassin',
  'ogrebonecrusher',
  'titanrockhunter',
  'angeredspirit',
  'boneswordslinger',
  'vilecadaver',
  'diseasedlich',
  'covetousrevenant',
  'waralligator',
  'magmalizard',
  'viciousdrake',
  'corruptedwyvern',
  'covetouswyrm',
  'covetousearthelemental',
  'covetouswaterelemental',
  'vortexelemental',
  'searingelemental',
  'venomelemental',
]);
const COVETOUS: Region[] = [FEL, TRAM].map((map) => ({
  name: 'Covetous',
  map,
  kind: 'dungeon',
  guarded: false,
  rects: [
    [5376, 1793, 201, 255],
    [5576, 1791, 57, 257],
  ],
}));

/** A scene of an era, read; or a scene restarted, read again. */
async function world(era: EraKey, s: Scene = scene(MAPS)) {
  for (const kind of BESTIARY) if (WANTED.has(kind.key)) s.scripts.builtin(kind);
  for (const map of MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = { ...s.world.content, regions: COVETOUS };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /eodon|tribe|khaldun|khal ankur|vvv|vice|void|underworld|korpre/i.test(String(one.where)),
    ),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (
    serial: number,
    at: { map: number; x: number; y: number; z?: number },
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { z: 0, ...at });
    return m;
  };
  const creature = (serial: number): Creature | undefined =>
    engine.creatures().find((one) => one.serial === serial);
  return { s, engine, being, service, person, creature };
}

describe('what a restart lost, kept', () => {
  test("an Eodon tribesman keeps his tribe's resistances, as rolled, over a restart", async () => {
    const w = await world('tol');
    const made = w.engine.makeCreature('tribewarrior', { map: TER_MUR, x: 100, y: 1500, z: 0 }, 0);
    assert.ok(made);
    made.data['spawnArgs'] = ['Jukari'];
    w.s.clock.advance(100);
    assert.equal(made.data['built'], true);
    const resists = { ...made.resists };
    assert.equal(resists.fire, 100, "the Jukari's fire");
    const again = await world('tol', w.s.restart());
    const back = again.creature(made.serial);
    assert.ok(back, 'saved');
    assert.deepEqual({ ...back.resists }, resists, 'the same resistances');
  });

  test('Khal Ankur, caught by a restart while his meteors come, is himself again and may call them anew', async () => {
    const w = await world('ej');
    const ankur = w.engine.makeCreature('khalankur', { map: FEL, x: 100, y: 100, z: 0 }, 0);
    assert.ok(ankur);
    ankur.setHue(2745);
    const again = await world('ej', w.s.restart());
    const back = again.creature(ankur.serial);
    assert.ok(back, 'saved');
    assert.equal(back.hue, 0);
  });

  test("Vice vs Virtue's skill loss holds over a restart, and ends on its time though no timer is left", async () => {
    const w = await world('hs');
    const bob = w.person(1, { map: FEL, x: 100, y: 100 });
    w.being(bob).setSkill('Magery', 90);
    const vvv = w.service<{ skillLoss(who: Being): void; inSkillLoss(serial: number): boolean }>(
      'vvv',
    );
    vvv.skillLoss(w.being(bob));
    assert.equal(Math.round(w.being(bob).skill('Magery')), 60);
    const again = await world('hs', w.s.restart());
    const back = again.s.enter(bob.serial);
    const vvv2 = again.service<{ inSkillLoss(serial: number): boolean }>('vvv');
    assert.ok(vvv2.inSkillLoss(bob.serial), 'still under it');
    assert.equal(Math.round(again.being(back).skill('Magery')), 60, 'laid again on coming back');
    for (let i = 0; i < 21 * 6; i++) again.s.clock.advance(10_000);
    assert.equal(vvv2.inSkillLoss(bob.serial), false);
    assert.equal(Math.round(again.being(back).skill('Magery')), 90, 'its time up');
  });

  test("a Void Pool battle the shard stopped in pays its defenders' points as the scripts are read again", async () => {
    const w = await world('hs');
    const pool = w.service<{
      place(): number;
      staff(what: string, values: Record<string, unknown>): unknown;
      points(who: Being): number;
    }>('void-pool');
    pool.place();
    const m = w.person(1, { map: FEL, x: 5510, y: 2010 });
    assert.equal(pool.staff('start', { map: FEL }), 'Began 1 battle.');
    const killAll = (): void => {
      for (const one of w.engine
        .creatures()
        .filter((c) => c.data['voidSpawn'] === true && !c.dead)) {
        one.damage(1, w.being(m));
        one.slay(w.being(m));
      }
    };
    w.s.clock.advance(7000);
    killAll();
    w.s.clock.advance(11_000);
    killAll();
    const before = pool.points(w.being(m));
    const again = await world('hs', w.s.restart());
    const back = again.s.enter(m.serial);
    const pool2 = again.service<{ points(who: Being): number }>('void-pool');
    // Felucca doubles: wave one's stage 0 and wave two's 1.
    assert.equal(pool2.points(again.being(back)) - before, 2, 'paid though not in the game');
    const stats = again.s.world.scriptData.get('void-pool')?.get(`stats:${FEL}`) as {
      overall: Record<string, number>;
    };
    assert.ok((stats.overall[String(m.serial)] ?? 0) > 0, 'and the scores kept');
    assert.equal(again.s.world.scriptData.get('void-pool')?.get(`battle:${FEL}`), undefined);
  });

  test('the experimental gem lasts until it is used; its half hour begins then, and is not begun again', async () => {
    const w = await world('sa');
    const u = w.service<{ generate(): number; useGem(gem: Thing, by: Being): void }>('underworld');
    u.generate();
    const m = w.person(1, { map: TER_MUR, x: 985, y: 1118, z: -42 });
    const gem = w.being(m).give('experimental gem', 1)!;
    assert.equal(gem.data['expires'], undefined, 'no lifespan when won');
    assert.equal(gem.data['blessed'], true);
    const press = (): void => {
      const open = [...m.gumps].filter(([, g]) => g.typeId === 0x5000 + 0x7a42).at(-1);
      assert.ok(open, 'the confirmation');
      answerGump(m, open[0], open[1].typeId, { button: 2, switches: [], text: new Map() });
    };
    u.useGem(gem, w.being(m));
    press();
    const expires = gem.data['expires'];
    assert.equal(typeof expires, 'number', 'its half hour begun');
    // Expelled, and used again later: the same count runs on.
    gem.set('active', undefined);
    const realNow = Date.now;
    try {
      const later = realNow() + 60_000;
      Date.now = () => later;
      u.useGem(gem, w.being(m));
      press();
    } finally {
      Date.now = realNow;
    }
    assert.equal(gem.data['active'], true);
    assert.equal(gem.data['expires'], expires, 'not begun again');
  });

  test('a korpre with no player near does not evolve; one comes, and it does', async () => {
    const w = await world('sa');
    const korpre = w.engine.makeCreature('korpre', { map: TER_MUR, x: 600, y: 600, z: 0 }, 0);
    assert.ok(korpre);
    const serial = korpre.serial;
    for (let i = 0; i < 2 * 360 + 60; i++) w.s.clock.advance(10_000);
    assert.ok(w.creature(serial) && !w.creature(serial)!.dead, 'still a korpre: nobody near');
    w.person(1, { map: TER_MUR, x: 610, y: 600 });
    withLuck(0.5, () => {
      for (let i = 0; i < 2; i++) w.s.clock.advance(10_000);
    });
    assert.equal(w.creature(serial), undefined, 'it has evolved into another');
  });
});
