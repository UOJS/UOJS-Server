import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing, TooltipLine } from '@uojs/server/scripting';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { scene } from './support/scene.ts';

/** A world in an era, with every script read. */
async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const tooltip = (thing: Thing): [number, string | undefined][] =>
    (s.world.services.get('tooltips') as unknown as { item(thing: Thing): TooltipLine[] })
      .item(thing)
      .map((line) => [line.cliloc, line.args]);
  const pour = (m: Mobile, kind: string, keg: ItemRecord): ItemRecord => {
    const potion = s.world.items.get(s.scripts.being(m).give(kind)!.serial)!;
    lift(s.world, m, potion.serial, potion.amount);
    drop(s.world, m, potion.serial, 0, 0, 0, keg.serial);
    return potion;
  };
  return { s, tooltip, pour };
}

describe('items, m to z', () => {
  test("a potion keg will not hold Mondain's Legacy's darkglow or parasitic poison, and holds its invisibility potion", async () => {
    const { s, pour } = await world('ml');
    const m = s.person(1, 'Alchemist', 30, 30);
    const keg = s.world.items.get(s.scripts.being(m).give('potion keg')!.serial)!;
    for (const kind of ['darkglow potion', 'parasitic potion']) {
      const potion = pour(m, kind, keg);
      assert.equal(
        s.clilocs(m).at(-1),
        502232,
        'The keg is not designed to hold that type of object.',
      );
      assert.ok(s.world.items.get(potion.serial), `${kind} is not poured`);
    }
    assert.equal(s.scripts.thing(keg).data['held'], undefined);
    const unseen = pour(m, 'invisibility potion', keg);
    assert.equal(
      s.world.items.get(unseen.serial),
      undefined,
      'the invisibility potion is poured in',
    );
    assert.deepEqual(
      [s.scripts.thing(keg).data['potion'], s.scripts.thing(keg).data['held']],
      ['invisibility potion', 1],
    );
  });

  test("from Mondain's Legacy on a weapon's tooltip says its swing in seconds, and a darkglow or parasitic poison by its name", async () => {
    const { s, tooltip } = await world('ej');
    const m = s.person(1, 'Reader', 30, 30);
    const whip = s.scripts.being(m).give('barbed whip')!;
    const lines = tooltip(whip);
    assert.deepEqual(
      lines.find(([cliloc]) => cliloc === 1061167),
      [1061167, '3.25s'],
      'weapon speed 3.25s',
    );
    assert.deepEqual(
      lines.find(([cliloc]) => cliloc === 1061168),
      [1061168, '13\t17'],
    );
    assert.deepEqual(
      lines.find(([cliloc]) => cliloc === 1061170),
      [1061170, '20'],
    );
    whip.set('poison', 2);
    whip.set('poisonCharges', 14);
    assert.ok(tooltip(whip).some(([cliloc, args]) => cliloc === 1062414 && args === '14'));
    whip.set('poisonSort', 'darkglow');
    assert.ok(tooltip(whip).some(([cliloc, args]) => cliloc === 1072853 && args === '14'));
    assert.ok(!tooltip(whip).some(([cliloc]) => cliloc === 1062414));
    whip.set('poison', 3);
    whip.set('poisonSort', 'parasitic');
    assert.ok(tooltip(whip).some(([cliloc, args]) => cliloc === 1072852 && args === '14'));
  });

  test('wind chimes chime for one put down beside them, and again for one who went off and came back', async () => {
    const { s } = await world('se');
    const walker = s.person(1, 'Walker', 40, 40);
    const chimes = s.world.items.create(0x2832, { kind: 'world', map: 0, x: 31, y: 31, z: 0 });
    s.world.items.setData(chimes, { props: { turnedOn: true, lockedDown: 1 } });
    const chimed = (): number =>
      s.packets(walker, 0x54).filter((p) => [0x505, 0x506, 0x507].includes(p.readUInt16BE(2)))
        .length;
    const to = (x: number, y: number): void => {
      s.world.relocate(walker, { map: 0, x, y, z: 0 });
      s.scripts.stepped(walker);
    };
    to(32, 31);
    assert.equal(chimed(), 1, 'put down beside them');
    to(33, 31);
    assert.equal(chimed(), 1, 'still near');
    to(34, 31);
    to(36, 31);
    to(40, 31);
    assert.equal(chimed(), 1, 'gone off');
    to(35, 31);
    to(33, 31);
    assert.equal(chimed(), 2, 'come back');
    // Sent off by magic, which no step tells of, and come back on foot.
    s.world.relocate(walker, { map: 0, x: 60, y: 60, z: 0 });
    s.world.relocate(walker, { map: 0, x: 35, y: 30, z: 0 });
    to(34, 30);
    to(33, 30);
    assert.equal(chimed(), 3, 'come back after magic took them away');
    // Turned off, they are silent.
    s.world.items.setData(chimes, { props: { lockedDown: 1 } });
    to(40, 31);
    to(32, 31);
    assert.equal(chimed(), 3);
  });
});
