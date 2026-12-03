import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { offerSheet } from '../scripts/game/world/sphynx.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The Sphynx's offer as the game draws it (two round buttons, "No thanks"
 * on; the coins, the lines and the client's words; OKAY numbered 2), and its
 * menu's entry greyed, not gone, while a fortune is upon one.
 */

const GOLD = 0x0eed;

async function world() {
  const s = scene();
  s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
  for (const kind of await bestiary()) if (kind.key === 'sphynx') s.scripts.builtin(kind);
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const sphynx = s.scripts.engine.makeCreature('sphynx', { map: 0, x: 30, y: 30, z: 0 }, 0)!;
  const seeker = s.person(1, 'Seeker', 31, 30);
  const fortunes = s.world.services.get('sphynx') as unknown as {
    menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean; run(): void }[];
    fortuneOf(who: Being): unknown;
  };
  const press = (who: Mobile, button: number, switches: number[]): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'a window to answer');
    answerGump(who, serial, open.typeId, { button, switches, text: new Map() });
  };
  return { s, sphynx, seeker, fortunes, press };
}

describe("the Sphynx's offer", () => {
  test('laid out as the game lays it', () => {
    const canvas = offerSheet().canvas();
    assert.deepEqual(canvas.at, [150, 50]);
    assert.equal(canvas.closable, false);
    const { layout } = canvasLayout(canvas, undefined);
    const text = layout.toString();
    for (const part of [
      '{ gumppic 0 0 3600 }',
      '{ gumppictiled 15 15 365 190 2624 }',
      '{ radio 30 140 9727 9730 0 1 }',
      '{ radio 30 175 9727 9730 1 0 }',
      '{ gumppic 65 72 5605 }',
      '{ gumppictiled 80 90 200 1 9107 }',
      '{ gumppictiled 95 92 200 1 9157 }',
      '{ button 290 175 247 248 1 0 2 }',
    ])
      assert.ok(text.includes(part), `${part} in ${text}`);
    for (const cliloc of [1060863, 1060862, 1060864, 1023823, 1060865])
      assert.match(text, new RegExp(`xmfhtmlgumpcolor [0-9]+ [0-9]+ [0-9]+ [0-9]+ ${cliloc} `));
    assert.match(text, /xmfhtmlgumpcolor 30 105 340 40 1060865 0 0 121645 /);
    assert.deepEqual([...layout.lines], ['5000']);
  });

  test('OKAY with "No thanks" on declines; with "Pay" on, the fortune is read; then the entry is greyed', async () => {
    const { s, sphynx, seeker, fortunes, press } = await world();
    const [ask] = fortunes.menu(s.scripts.being(seeker), sphynx);
    assert.deepEqual([ask?.cliloc, ask?.enabled], [3006199, true]);
    ask!.run();
    press(seeker, 2, [0]);
    assert.equal(s.clilocs(seeker).at(-1), 1061007, 'You decide against having your fortune told.');
    s.give(seeker, GOLD, 5000);
    fortunes.menu(s.scripts.being(seeker), sphynx)[0]!.run();
    withLuck(0, () => press(seeker, 2, [1]));
    assert.ok(fortunes.fortuneOf(s.scripts.being(seeker)), 'read');
    const [again] = fortunes.menu(s.scripts.being(seeker), sphynx);
    assert.deepEqual([again?.cliloc, again?.enabled], [3006199, false], 'greyed, not gone');
  });
});
