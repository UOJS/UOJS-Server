import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerGump, answerTarget } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

function target(by: Mobile, x: number, y: number, z: number, serial = 0): void {
  assert.ok(by.targetRequest);
  answerTarget(by, by.targetRequest.id, false, { serial, x, y, z });
}

function reply(by: Mobile, button: number): void {
  const window = [...by.gumps].at(-1);
  assert.ok(window);
  answerGump(by, window[0], window[1].typeId, { button, switches: [], text: new Map() });
}

test('exports, persists and places a user-selected multi with exact offsets', async () => {
  const s = scene();
  await s.scripts.load();
  assert.deepEqual(s.scripts.errors, []);
  const by = s.person(1, 'Builder', 20, 20);
  assert.equal(s.scripts.command(by, '[exportmulti yard'), false);
  assert.equal(by.targetRequest, undefined);
  by.accessLevel = 2;

  const item = (id: number, x: number, z: number, hue: number, fixed: boolean) =>
    s.world.items.create(id, { kind: 'world', map: 0, x, y: 20, z }, 1, hue, fixed);
  const floor = item(0x0516, 20, 3, 0, true);
  item(0x0b2c, 20, 9, 0x0482, true);
  item(0x0f39, 21, 6, 0, false);
  item(0x0e7e, 21, 30, 0, true);
  const capture = () => {
    assert.equal(s.scripts.command(by, '[exportmulti Yard loose 0 20'), true);
    target(by, 21, 21, 0);
    target(by, 20, 20, 0);
    target(by, 0, 0, 0, floor.serial);
  };
  const saved = () =>
    s.scripts.callApi('read', 'multi-exporter', 'export', { name: 'yard' }, () => true);
  capture();
  reply(by, 0);
  assert.deepEqual(saved(), { value: null });
  capture();
  reply(by, 1);
  const expected = {
    value: {
      format: 'uojs-multi',
      version: 1,
      name: 'yard',
      bounds: { x: 0, y: 0, width: 2, height: 2 },
      components: [
        { graphic: 0x0516, x: 0, y: 0, z: 0, amount: 1, hue: 0 },
        { graphic: 0x0f39, x: 1, y: 0, z: 3, amount: 1, hue: 0 },
        { graphic: 0x0b2c, x: 0, y: 0, z: 6, amount: 1, hue: 0x0482 },
      ],
    },
  };
  assert.deepEqual(saved(), expected);
  assert.equal(s.scripts.command(by, '[exportmulti yard'), true);
  assert.equal(by.targetRequest, undefined);

  const again = s.restart();
  await again.scripts.load();
  assert.deepEqual(
    again.scripts.callApi('read', 'multi-exporter', 'export', { name: 'yard' }, () => true),
    expected,
  );
  const builder = again.enter(by.serial);
  builder.accessLevel = 2;
  assert.equal(again.scripts.command(builder, '[placemulti yard'), true);
  target(builder, 30, 30, 11);
  reply(builder, 1);
  for (const { graphic, x, y, z, hue } of expected.value.components) {
    const placed = again.world.items
      .at(0, 30 + x, 30 + y)
      .find((piece) => piece.itemId === graphic);
    assert.ok(placed?.fixed);
    assert.equal(placed.hue, hue);
    assert.deepEqual(placed.place, { kind: 'world', map: 0, x: 30 + x, y: 30 + y, z: 11 + z });
  }
  assert.deepEqual(again.scripts.errors, []);
});
