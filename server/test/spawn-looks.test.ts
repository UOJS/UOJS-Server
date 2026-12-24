import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** How a mobile was last shown to someone: its body and hue in the packet that draws it (0x78). */
const SHOWN = 0x78;

test("what a creature's script makes of its looks is seen at once by those standing by", async () => {
  const s = scene();
  for (const kind of await bestiary()) if (kind.key === 'bird') s.scripts.builtin(kind);
  s.world.setEra('se', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const watcher = s.person(1, 'Watcher', 30, 30, {});
  const looks = (of: Mobile): number[] => {
    const last = s
      .packets(watcher, SHOWN)
      .filter((p) => p.readUInt32BE(3) === of.serial)
      .at(-1);
    return last ? [last.readUInt16BE(7), last.readUInt16BE(15)] : [];
  };
  const at = { map: 0, x: 32, y: 30, z: 0 };
  const llama = withLuck(0.001, () => s.npcs.spawn('energyvortex', at))!;
  assert.deepEqual([llama.body, llama.hue], [0xdc, 0x76]);
  assert.deepEqual(looks(llama), [0xdc, 0x76], 'the one in five hundred is seen as a llama');
  const plain = withLuck(0.5, () => s.npcs.spawn('energyvortex', at))!;
  assert.deepEqual(looks(plain), [plain.body, plain.hue]);
  const times = s.packets(watcher, SHOWN).filter((p) => p.readUInt32BE(3) === plain.serial).length;
  assert.equal(times, 1, 'one left as its kind has it is shown once');
  const bird = withLuck(0.5, () => s.npcs.spawn('bird', at))!;
  assert.notEqual(bird.hue, 0);
  assert.deepEqual(looks(bird), [bird.body, bird.hue]);
});
