import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';

const GOLD = 0x0eed;

describe('tithing', () => {
  test("the shrine's window offers a hundred more at a time, and tithes it from the backpack", async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const paladin = s.person(1, 'Paladin', 30, 30);
    s.give(paladin, GOLD, 250);
    const chivalry = s.world.services.get('chivalry') as unknown as {
      tithe(who: Being): Promise<void>;
    };
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const press = async (button: number): Promise<void> => {
      await settle();
      const [serial, open] = [...paladin.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'the window is open');
      s.answer(paladin, serial, open.typeId, button);
      await settle();
    };
    const done = chivalry.tithe(s.scripts.being(paladin));
    // <<, <, >, >>, Tithe: two hundred more, then tithe.
    await press(3);
    await press(3);
    await press(5);
    await done;
    assert.equal(
      s.clilocs(paladin).at(-1),
      1060195,
      'You tithe gold to the shrine as a sign of devotion.',
    );
    assert.equal(s.scripts.being(paladin).saved['tithing'], 200);
    assert.equal(s.scripts.being(paladin).gold, 50);
  });
});
