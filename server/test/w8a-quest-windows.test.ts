import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The quest windows no other test's golden holds: Hawkwind's A Time For
 * Legends (game/features/time-for-legends/index.ts), its window of paths and
 * the foe of the day in the quest log, as the quest engine draws them. Held
 * to the golden recorded before the windows were moved onto the library.
 */

recordWindows('w8a-quest-windows');

// Held to a golden: what is rolled (the foe of the day) is rolled alike on every run.
const realRandom = Math.random;
beforeEach(() => {
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
});
afterEach(() => void (Math.random = realRandom));

const TER_MUR = 5;
const PATH_WINDOW = 0x5000 + 0x7a52;
const LOG_WINDOW = 0x5000 + 0x54;

async function world() {
  const s = scene();
  s.world.maps.set(TER_MUR, {
    id: TER_MUR,
    name: 'Ter Mur',
    fileIndex: TER_MUR,
    width: 1280,
    height: 4096,
    since: 'sa',
    tiles: undefined,
  });
  s.world.setEra('tol', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const quests = () =>
    s.world.services.get('quests') as unknown as {
      questButton(who: Being): void;
      of(who: Being): { set(key: string, value: unknown): void } | undefined;
    };
  const hawkwind = engine.makeCreature('hawkwind', { map: TER_MUR, x: 684, y: 1867, z: 0 }, 0)!;
  const m = s.person(1, 'Hero', 10, 10);
  s.world.relocate(m, { map: TER_MUR, x: 685, y: 1867, z: 0 });
  const press = (kind: number, button: number, switches: number[] = []): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === kind).at(-1);
    assert.ok(open, `no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches, text: new Map() });
  };
  const talk = (): void => void s.scripts.usedBeing(m, s.world.mobiles.get(hawkwind.serial)!);
  return { s, m, being, quests, press, talk };
}

describe("Hawkwind's A Time For Legends: its windows", () => {
  test('the offer, the window of paths, and the foe of the day in the quest log', async () => {
    const w = await world();
    w.talk();
    const offer = [...w.m.gumps].at(-1)!;
    answerGump(w.m, offer[0], offer[1].typeId, { button: 1, switches: [1], text: new Map() });
    assert.ok(
      [...w.m.gumps.values()].some((g) => g.typeId === PATH_WINDOW),
      'Choose Your Path',
    );
    w.press(PATH_WINDOW, 1);
    const q = w.quests().of(w.being(w.m));
    assert.ok(q, 'on the quest');
    w.quests().questButton(w.being(w.m));
    assert.ok(
      [...w.m.gumps.values()].some((g) => g.typeId === LOG_WINDOW),
      'the log',
    );
    // With no foe kept, the log says only "in progress".
    q.set('foe', undefined);
    w.quests().questButton(w.being(w.m));
  });

  test('the window of paths closed unchosen gives the quest up', async () => {
    const w = await world();
    w.talk();
    const offer = [...w.m.gumps].at(-1)!;
    answerGump(w.m, offer[0], offer[1].typeId, { button: 1, switches: [1], text: new Map() });
    w.press(PATH_WINDOW, 0);
    assert.equal(w.quests().of(w.being(w.m)), undefined);
  });
});
