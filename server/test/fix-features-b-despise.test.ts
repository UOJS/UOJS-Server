import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Despise } from '../scripts/game/features/despise/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Despise's revamp (High Seas, Publish 78, Trammel): its armies' powers and
 * growth, the wisp orbs, the levels' rules, the Call to Arms and the Final
 * Battle, putrid hearts and the mysterious wisp's shop, the artifacts, and
 * nothing of it before High Seas. On Trammel at its own size, without
 * terrain.
 */

// The times Despise keeps (the next Call to Arms, a battle's phases, the shop's restock) are by the
// real clock, so that they hold over a restart: here the real clock moves with the game's.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;

const TRAMMEL = 1;
const GOOD = { x: 5450, y: 560 };
const EVIL = { x: 5450, y: 700 };
const LOWER = { x: 5450, y: 850 };

const KINDS = new Set([
  'phantom',
  'naba',
  'darkmane',
  'hellion',
  'silenii',
  'fairy',
  'despiseunicorn',
  'ursadane',
  'adrianthegloriouslord',
  'androsthedreadlord',
  'ensorcledwisp',
  'corruptedwisp',
  'mysteriouswisp',
  'horse',
]);

async function world(era: EraKey = 'hs', s: Scene = scene()) {
  s.world.maps.set(TRAMMEL, {
    id: TRAMMEL,
    name: 'Trammel',
    width: 7168,
    height: 4096,
    fileIndex: TRAMMEL,
    tiles: undefined,
  });
  for (const kind of await bestiary()) if (KINDS.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Despise's own scripts load (what other systems in the making say is theirs).
  assert.deepEqual(
    s.scripts.errors.filter((e) => /despise|wisp|adrian|andros|phantom|silenii/i.test(e.where)),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const despise = (): Despise => s.world.services.get('despise') as unknown as Despise;
  const step = (m: Mobile, spot: { x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { map: TRAMMEL, z: 0, ...spot });
    s.scripts.stepped(m);
  };
  const person = (serial: number, spot: { x: number; y: number }, karma = 0) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { map: TRAMMEL, z: 0, ...spot });
    being(m).save('young', undefined);
    being(m).save('karma', karma);
    return m;
  };
  const make = (kind: string, spot: { x: number; y: number }): Creature => {
    const made = engine.makeCreature(kind, { map: TRAMMEL, z: 0, ...spot }, 0);
    assert.ok(made, kind);
    return made;
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const has = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const pickBeing = (m: Mobile, who: Being): void => s.pick(m, s.world.mobiles.get(who.serial)!);
  const pickThing = (m: Mobile, thing: Thing): void => s.pick(m, s.world.items.get(thing.serial)!);
  /** Time passes, a second at a time, as the game's clocks see it. */
  const pass = (ms: number): void => {
    for (let gone = 0; gone < ms; gone += 1000) {
      ahead += Math.min(1000, ms - gone);
      s.clock.advance(Math.min(1000, ms - gone));
    }
  };
  return {
    s,
    engine,
    pass,
    being,
    despise,
    step,
    person,
    make,
    pack,
    has,
    use,
    pickBeing,
    pickThing,
  };
}

type World = Awaited<ReturnType<typeof world>>;

/** An ankh of a side placed by the system, and a player given its orb. */
function ankhOrb(w: World, m: Mobile, side: 'good' | 'evil'): Thing {
  w.despise().generate();
  const ankh = w.s.scripts.engine
    .thingsNear(w.being(m), 9999)
    .find((one) => one.kind === 'despise ankh' && one.data['side'] === side);
  assert.ok(ankh, `the ${side} ankh`);
  const spot = ankh.spot!;
  w.s.world.relocate(w.s.world.mobiles.get(w.being(m).serial)!, {
    map: TRAMMEL,
    x: spot.x + 1,
    y: spot.y + 1,
    z: 0,
  });
  w.use(m, ankh);
  const orb = w.has(m, 'wisp orb');
  assert.ok(orb, 'an orb');
  return orb;
}

describe("Despise's Final Battle over a restart", () => {
  test('who fought the overlord, by their creature, still has the artifact roll after a restart', async () => {
    const w = await world();
    const m = w.person(1, GOOD, -500);
    const orb = ankhOrb(w, m, 'evil');
    w.s.world.relocate(m, { map: TRAMMEL, ...EVIL, z: 0 });
    const pet = withLuck(0.99, () => w.make('phantom', LOWER));
    w.s.world.relocate(w.s.world.mobiles.get(pet.serial)!, {
      map: TRAMMEL,
      x: EVIL.x + 1,
      y: EVIL.y,
      z: 0,
    });
    w.despise().bind(orb, pet);
    w.despise().conscript(orb, w.being(m));
    w.despise().callToArms();
    w.pass(66_000);
    const status = w.despise().status() as { battle: { boss: { serial: number } } };
    const bossSerial = status.battle.boss.serial;
    const boss = w.s.scripts.being(w.s.world.mobiles.get(bossSerial)!);
    boss.damage(500, pet);
    const kept = w.s.world.scriptData.get('despise')?.get('battle') as { fighters?: number[] };
    assert.deepEqual(kept.fighters, [m.serial], 'the owner is kept with the battle');

    const after = await world('hs', w.s.restart());
    const master = after.s.enter(m.serial);
    const again = after.s.world.mobiles.get(bossSerial);
    assert.ok(again, 'the overlord is back');
    // Slain by nobody's creature after the restart: the fighter from before still rolls.
    withLuck(0, () => after.s.scripts.being(again).slay());
    const artifact = after.pack(master).find((one) => one.data['despiseArtifact'] !== undefined);
    assert.ok(artifact, 'an artifact for who fought him before the restart');
  });
});
