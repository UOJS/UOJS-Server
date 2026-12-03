import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Creature } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

/**
 * Khaldun's revenant: a player who murders another in Khaldun has a revenant
 * rise at the body and hunt them; one for each murderer; none for a killing
 * that was no crime, or outside Khaldun; gone when the murderer dies, after
 * ten minutes, and at a restart.
 */

const FELUCCA = 0;
const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
const IN = { map: FELUCCA, x: 5500, y: 1400, z: 0 };
const KINDS = (await bestiary()).filter((kind) =>
  ['mongbat', 'khaldunrevenant'].includes(kind.key),
);
const OUT = { map: FELUCCA, x: 1400, y: 1600, z: 0 };

/** Each scene's people have their own serials: the revenants' hunts are kept in the script file, read once for the whole test file. */
let nextBase = 0x7100;

async function world(era: EraKey = 'lbr') {
  const s = scene();
  s.world.maps.set(FELUCCA, {
    id: FELUCCA,
    name: 'Felucca',
    width: 7168,
    height: 4096,
    fileIndex: 0,
    tiles: undefined,
  });
  for (const kind of KINDS) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, regions: real.regions };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /revenant/i.test(String(one.where))),
    [],
  );
  const engine = s.scripts.engine;
  const base = (nextBase += 0x10);
  const person = (serial: number, spot: typeof IN, dx = 0): Mobile => {
    const m = s.person(base + serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { ...spot, x: spot.x + dx });
    return m;
  };
  const revenants = (): Creature[] =>
    engine.creatures().filter((one) => one.kind === 'khaldunrevenant' && !one.dead);
  return { s, engine, person, revenants };
}

describe("Khaldun's revenant", () => {
  test('rises at the body of one murdered in Khaldun and goes for the murderer; one at a time', async () => {
    for (const era of ['lbr', 'ej'] as const) {
      const w = await world(era);
      const murderer = w.person(1, IN);
      const victim = w.person(2, IN, 2);
      w.s.world.law.harmful(murderer, victim);
      w.s.combat.kill(victim, murderer);
      const raised = w.revenants();
      assert.equal(raised.length, 1, `${era}: one revenant`);
      assert.deepEqual([raised[0]!.x, raised[0]!.y], [victim.x, victim.y], 'at the body');
      assert.equal(raised[0]!.target?.serial, murderer.serial, 'goes for the murderer');
      // A second murder while it hunts raises no other.
      const another = w.person(3, IN, 3);
      w.s.world.law.harmful(murderer, another);
      w.s.combat.kill(another, murderer);
      assert.equal(w.revenants().length, 1, `${era}: still one`);
    }
  });

  test("a pet's murder is its master's", async () => {
    const w = await world();
    const murderer = w.person(1, IN);
    const victim = w.person(2, IN, 2);
    const pet = w.engine.makeCreature('mongbat', { ...IN, x: IN.x + 1 }, 0);
    assert.ok(pet);
    pet.setMaster(w.s.scripts.being(murderer));
    const petMobile = w.s.world.mobiles.get(pet.serial)!;
    w.s.world.law.harmful(murderer, victim);
    w.s.combat.kill(victim, petMobile);
    assert.equal(w.revenants()[0]?.target?.serial, murderer.serial);
  });

  test('none for a killing that was no crime, nor outside Khaldun', async () => {
    const w = await world();
    // The one slain had struck first: the killer's blows were no crime.
    const killer = w.person(1, IN);
    const attacker = w.person(2, IN, 2);
    w.s.world.law.harmful(attacker, killer);
    w.s.world.law.harmful(killer, attacker);
    w.s.combat.kill(attacker, killer);
    assert.equal(w.revenants().length, 0, 'no crime');
    // A murder outside Khaldun.
    const murderer = w.person(3, OUT);
    const victim = w.person(4, OUT, 2);
    w.s.world.law.harmful(murderer, victim);
    w.s.combat.kill(victim, murderer);
    assert.equal(w.revenants().length, 0, 'outside');
    // The victim inside, the murderer outside (at the edge of the dungeon).
    const edge = { map: FELUCCA, x: 5381, y: 1400, z: 0 };
    const out = w.person(5, edge, -1);
    const inside = w.person(6, edge, 0);
    w.s.world.law.harmful(out, inside);
    w.s.combat.kill(inside, out);
    assert.equal(w.revenants().length, 0, 'the murderer outside');
  });

  test('gone when the murderer dies, after ten minutes, and at a restart; then another may rise', async () => {
    const w = await world();
    const murderer = w.person(1, IN);
    const victim = w.person(2, IN, 2);
    w.s.world.law.harmful(murderer, victim);
    w.s.combat.kill(victim, murderer);
    assert.equal(w.revenants().length, 1);
    // The murderer dies: it goes at its next thought.
    w.s.combat.kill(murderer);
    w.s.clock.advance(5_000);
    assert.equal(w.revenants().length, 0, 'gone with the murderer');

    // Ten minutes.
    const second = w.person(3, IN, 4);
    const victim2 = w.person(4, IN, 5);
    w.s.world.law.harmful(second, victim2);
    w.s.combat.kill(victim2, second);
    assert.equal(w.revenants().length, 1);
    // The murderer away, someone else beside it, so that it goes on thinking.
    w.s.world.relocate(second, OUT);
    w.person(6, IN, 7);
    for (let step = 0; step < 9; step++) w.s.clock.advance(60_000);
    assert.equal(w.revenants().length, 1, 'still hunting at nine minutes');
    for (let step = 0; step < 2; step++) w.s.clock.advance(60_000);
    assert.equal(w.revenants().length, 0, 'gone after ten minutes');

    // A restart.
    w.s.world.relocate(second, IN);
    const victim3 = w.person(5, IN, 6);
    w.s.world.law.harmful(second, victim3);
    w.s.combat.kill(victim3, second);
    assert.equal(w.revenants().length, 1, 'another may rise once the first is gone');
    const after = w.s.restart();
    await after.scripts.load(null);
    after.clock.advance(5_000);
    assert.equal(
      after.scripts.engine.creatures().filter((one) => one.kind === 'khaldunrevenant').length,
      0,
      'not kept over a restart',
    );
  });
});
