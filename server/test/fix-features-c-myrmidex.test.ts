import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import { QUESTS } from '../scripts/game/features/myrmidex-threat/_data.ts';
import type { MyrmidexThreat } from '../scripts/game/features/myrmidex-threat/index.ts';
import { bestiary } from './support/game.ts';
import { scene, type Scene } from './support/scene.ts';

/** The Myrmidex Pits' points go on through a restart; Pest Control counts no kill in the pits. */

const TER_MUR = 5;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const ACCEPT = 4;
const BESTIARY = new Set([
  'myrmidexdrone',
  'myrmidexlarvae',
  'myrmidexwarrior',
  'zipactriotl',
  'ignisfatalis',
]);

async function world(s: Scene = scene()) {
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: 1, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  for (const kind of await bestiary()) if (BESTIARY.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('tol', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const threat = (): MyrmidexThreat =>
    s.world.services.get('myrmidex-threat') as unknown as MyrmidexThreat;
  const ml = (): MlQuests => s.world.services.get('ml-quests') as unknown as MlQuests;
  const pledged = (
    serial: number,
    side: 'myrmidex' | 'eodonians',
    at: { x: number; y: number },
  ) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { map: TER_MUR, z: 0, ...at });
    being(m).save('young', undefined);
    assert.equal(threat().pledge(being(m), side, true), 'pledged');
    return m;
  };
  const make = (kind: string, at: { x: number; y: number }): Creature =>
    engine.makeCreature(kind.replaceAll(' ', ''), { map: TER_MUR, z: 0, ...at }, 0)!;
  const kill = (victim: Being, by: Mobile): void => {
    s.combat.kill(s.world.mobiles.get(victim.serial)!, by);
    s.clock.advance(100);
  };
  return { s, engine, being, threat, ml, pledged, make, kill };
}

test("a player's points in the pits go on through a restart", async () => {
  const w = await world();
  w.threat().setBattle(false);
  w.threat().setBattle(true);
  const m = w.pledged(1, 'myrmidex', { x: 900, y: 1830 });
  const lone = w.make('britannian infantry', { x: 902, y: 1830 });
  w.engine.reportHarm(w.being(m), lone);
  lone.damage(10, w.being(m));
  w.kill(lone, m);
  assert.equal(w.threat().creditOf(w.being(m)), 1);
  const after = await world(w.s.restart());
  const back = after.s.world.mobiles.get(m.serial) ?? after.s.person(1, 'P1', 10, 10);
  after.s.world.relocate(back, { map: TER_MUR, x: 900, y: 1830, z: 0 });
  assert.equal(after.threat().creditOf(after.being(back)), 1, 'kept');
});

test("Pest Control counts the Valley's myrmidex, not those slain in the pits", async () => {
  const w = await world();
  const m = w.pledged(1, 'eodonians', { x: 700, y: 1700 });
  w.threat().setMayQuest(w.being(m), true);
  assert.equal(w.ml().offer(w.being(m), QUESTS.pests), true);
  const open = [...m.gumps].filter(([, g]) => g.typeId === QUEST_WINDOW).at(-1)!;
  answerGump(m, open[0], QUEST_WINDOW, { button: ACCEPT, switches: [], text: new Map() });
  const progress = () =>
    w
      .ml()
      .held(w.being(m))
      .find((one) => one.key === QUESTS.pests)!.objectives[0]!.progress;
  // In the pits (828,1762 195 by 158).
  w.s.world.relocate(m, { map: TER_MUR, x: 900, y: 1830, z: 0 });
  const inPits = w.make('myrmidex larvae', { x: 901, y: 1830 });
  inPits.damage(1, w.being(m));
  w.kill(inPits, m);
  assert.equal(progress(), 0, 'not in the pits');
  // In the Valley, outside them.
  w.s.world.relocate(m, { map: TER_MUR, x: 700, y: 1700, z: 0 });
  const valley = w.make('myrmidex larvae', { x: 701, y: 1700 });
  valley.damage(1, w.being(m));
  w.kill(valley, m);
  assert.equal(progress(), 1, 'in the Valley');
});

test('a generator brings forth seven Ignis Fatalis in all while the chamber is awake; one slain is not replaced, over a restart either', async () => {
  const w = await world();
  assert.equal(w.threat().wake(), true);
  const boss = () => w.engine.creatures().find((one) => one.kind === 'zipactriotl' && !one.dead);
  boss()!.data['cantWalk'] = true;
  const seen = new Set<number>();
  // Each slain as it comes, so that the player near lives on.
  const slayAll = (engine: typeof w.engine): void => {
    for (const one of engine.creatures())
      if (one.kind === 'ignisfatalis' && !one.dead) {
        seen.add(one.serial);
        one.slay();
      }
  };
  const m = w.s.person(1, 'P1', 10, 10);
  w.s.world.relocate(m, { map: TER_MUR, x: 884, y: 2293, z: 0 });
  for (let i = 0; i < 12; i++) {
    w.s.clock.advance(30_000);
    slayAll(w.engine);
  }
  const made = seen.size;
  assert.ok(made >= 7 && made % 7 === 0, `seven to each generator near: ${made}`);
  for (let i = 0; i < 4; i++) {
    w.s.clock.advance(30_000);
    slayAll(w.engine);
  }
  assert.equal(seen.size, made, 'none more');
  // Nor after a restart while it is still awake.
  const after = await world(w.s.restart());
  const back = after.s.world.mobiles.get(m.serial) ?? after.s.person(1, 'P1', 10, 10);
  after.s.world.relocate(back, { map: TER_MUR, x: 884, y: 2293, z: 0 });
  for (let i = 0; i < 4; i++) {
    after.s.clock.advance(30_000);
    slayAll(after.engine);
  }
  assert.equal(seen.size, made, 'none more after the restart');
});

test('each allegiance idol is named for both sides: "Myrmidex vs Eodonian Allegiance Idol"', async () => {
  const w = await world();
  const idols = [...w.s.world.items.all()].filter((one) => one.data?.kind === 'allegiance idol');
  assert.ok(idols.length >= 2);
  for (const idol of idols)
    assert.deepEqual(w.s.scripts.looks(idol), { cliloc: 1156640, args: '#1156638' });
});
