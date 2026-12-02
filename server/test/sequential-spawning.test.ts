import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scene } from './support/scene.ts';

interface WorldSpawns {
  generate(): { points: number; spawners: number; skipped: number };
}

/** Old Haven's Drelgor point as ServUO's trammel.xml has it, made small: the dead of subgroup 1, then the lich of subgroup 2. */
const POINT = {
  id: 'drelgor',
  name: 'Old Haven [Drelgor]',
  map: 0,
  x: 50,
  y: 50,
  z: 0,
  range: 3,
  max: 10,
  minDelay: 0,
  maxDelay: 0,
  sequential: 1,
  entries: [
    { kind: 'horse', max: 3, subgroup: 1, killsNeeded: 2, resetMinutes: 30 },
    { kind: 'cow', max: 1, subgroup: 2, killsNeeded: 1, resetMinutes: 1 },
  ],
};

async function setUp(point = POINT) {
  const s = scene();
  Object.assign(s.world.maps.get(0)!, { width: 7168, height: 4096 });
  s.world.content = { ...s.world.content, spawns: [point] };
  await s.scripts.load(null);
  const spawns = s.world.services.get('world-spawns') as unknown as WorldSpawns;
  const out = (kind: string) =>
    [...s.world.mobiles.values()].filter((m) => m.npc?.kind === kind && !m.dead);
  /** Lets the point spawn all it will: one every five seconds. */
  const fill = () => {
    for (let i = 0; i < 6; i++) s.clock.advance(5_000);
  };
  return { s, spawns, out, fill };
}

describe("XmlSpawner's sequential spawning", () => {
  test('a point in sequence is a spawner of stages, one for each subgroup in number', async () => {
    const { s, spawns } = await setUp();
    spawns.generate();
    const spawner = [...s.world.spawners.values()].find((one) => one.spec?.uid === 'world:drelgor');
    assert.deepEqual(spawner?.spec, {
      uid: 'world:drelgor',
      name: 'Old Haven [Drelgor]',
      source: 'world',
      entries: [
        { kind: 'horse', max: 3, stage: 0 },
        { kind: 'cow', max: 1, stage: 1 },
      ],
      minDelay: 0,
      maxDelay: 0,
      mode: 'stages',
      stages: [
        { kills: 2, resetMinutes: 30, clear: true },
        { kills: 1, resetMinutes: 1, clear: true },
      ],
    });
  });

  test('only the current subgroup spawns; enough kills of it move the point on to the next, and after the last back to the first', async () => {
    const { s, spawns, out, fill } = await setUp();
    // Its point, beside the farmers' fields the regions grow on a map of full size (game/world/region-spawns.ts).
    assert.ok(spawns.generate().points >= 1);
    fill();
    assert.equal(out('horse').length, 3, 'subgroup 1');
    assert.equal(out('cow').length, 0);
    s.combat.kill(out('horse')[0]!, undefined);
    fill();
    assert.equal(out('cow').length, 0, 'one kill of the two it needs');
    s.combat.kill(out('horse')[0]!, undefined);
    fill();
    // What was left of subgroup 1 is taken away as subgroup 2 begins.
    assert.equal(out('horse').length, 0);
    assert.equal(out('cow').length, 1, 'and subgroup 2 begins');
    s.combat.kill(out('cow')[0]!, undefined);
    fill();
    assert.equal(out('cow').length, 0);
    assert.equal(out('horse').length, 3, 'after the last, the first again');
  });

  test('a subgroup that is not killed in its time goes back to the one it says', async () => {
    const { s, spawns, out, fill } = await setUp();
    spawns.generate();
    fill();
    s.combat.kill(out('horse')[0]!, undefined);
    s.combat.kill(out('horse')[0]!, undefined);
    fill();
    assert.equal(out('cow').length, 1);
    // A minute passes without the cow killed: back to the first.
    s.clock.advance(65_000);
    fill();
    assert.equal(out('cow').length, 0);
    assert.equal(out('horse').length, 3);
  });
});
