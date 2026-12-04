import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import type { HolidayGifts } from '../scripts/game/features/holiday-gifts/index.ts';
import { scene, sentPackets } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The jewelry box's window and filter (Time of Legends, Publish 98.2's gift
 * of 2017): laid out as the client draws it, its pieces by the filter kept
 * with the box, fifty to a page, each given back when clicked, ADD JEWELRY,
 * and its use kept to those its Set Access lets in.
 */

/** The last window each mobile was sent, as the client reads it. */
const lastWindow = new Map<number, ReturnType<typeof readGump>>();
sentPackets.add((packet, to) => {
  if (packet[0] === 0xb0 || packet[0] === 0xdd) lastWindow.set(to.serial, readGump(packet));
});

async function world(era: EraKey = 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /holiday|houses/i.test(String(one.where))),
    [],
  );
  const being = (m: Mobile) => s.scripts.being(m);
  const gifts = () => s.world.services.get('holiday-gifts') as unknown as HolidayGifts;
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  owner.x = 40;
  owner.y = 41;
  // The test's client data knows no jewellery: rings, necklaces and bracelets are worn where the game's are.
  const traits = s.world.traits.bind(s.world);
  const worn: Record<number, number> = { 0x108a: 8, 0x1088: 10, 0x1086: 14 };
  s.world.traits = (id) => (worn[id] ? { ...traits(id), layer: worn[id] } : traits(id));
  const box = being(owner).give('jewelry box', 1)!;
  box.place({ map: 0, x: 41, y: 40, z: 0 });
  // Locked down as the house's own command does it.
  s.say(owner, 'I wish to lock this down');
  s.pick(owner, s.world.items.get(box.serial)!);
  assert.notEqual(box.data['lockedDown'], undefined, 'locked down');
  /** Presses a button, by the client's number, of the window last sent. */
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, button);
  };
  const fill = (graphic: number, count: number): Thing[] =>
    Array.from({ length: count }, () => box.add(graphic, 1, { apart: true })!);
  return { s, being, gifts, owner, box, press, fill };
}

describe('the jewelry box window', () => {
  test('it is laid out as the client draws it: its picture, filters, counts, pages and ADD JEWELRY', async () => {
    const w = await world();
    w.fill(0x108a, 2);
    w.fill(0x1088, 1);
    w.gifts().useJewelryBox(w.box, w.being(w.owner));
    const sent = lastWindow.get(w.owner.serial)!;
    assert.ok(sent.layout.includes('{ gumppic 0 0 40138 }'), 'its own picture, 0x9CCA');
    assert.match(sent.layout, /xmfhtmltok 40 2 500 20 0 0 32752 1114513 @#1157694@/);
    assert.match(sent.layout, /xmfhtmltok 41 350 123 20 0 0 32752 1157698 @3\t500@/);
    assert.match(sent.layout, /xmfhtmltok 212 350 123 20 0 0 32752 1153561 @1\t1@/);
    // The filters' buttons and the pages' keep the client's numbers; All is lit.
    for (const id of [101, 102, 104, 108, 116, 132, 1, 2, 3, 11, 12])
      assert.match(sent.layout, new RegExp(`\\{ button \\d+ \\d+ \\d+ \\d+ 1 0 ${id} \\}`));
    assert.match(sent.layout, /xmfhtmlgumpcolor 450 55 90 20 1062229 0 0 16927/);
    assert.match(sent.layout, /xmfhtmlgumpcolor 200 30 90 20 1154607 0 0 32767/);
    // Each piece on its square, the first five down the first column.
    assert.match(sent.layout, /\{ button 50 90 2351 2351 1 0 \d+ \}/);
    assert.match(sent.layout, /\{ tilepic 57 108 4234 \}|\{ tilepichue 57 108 4234 0 \}/);
    assert.match(sent.layout, /\{ button 50 190 2351 2351 1 0 \d+ \}/);
  });

  test('the filter is kept with the box, and over a restart', async () => {
    const w = await world();
    w.fill(0x108a, 2);
    w.fill(0x1086, 1);
    w.gifts().useJewelryBox(w.box, w.being(w.owner));
    w.press(w.owner, 102); // Bracelet
    assert.equal(w.box.data['filter'], 'bracelet');
    let sent = lastWindow.get(w.owner.serial)!;
    assert.match(sent.layout, /1157698 @1\t500@/, 'one bracelet');
    assert.match(sent.layout, /xmfhtmlgumpcolor 325 30 90 20 1079905 0 0 16927/, 'Bracelet lit');
    w.press(w.owner, 101); // Ring
    sent = lastWindow.get(w.owner.serial)!;
    assert.match(sent.layout, /1157698 @2\t500@/, 'two rings');
    w.press(w.owner, 132); // All
    assert.equal(w.box.data['filter'], undefined, 'all is the default, kept as nothing');
    w.press(w.owner, 116); // Talisman
    const again = w.s.restart();
    const kept = again.scripts.thing(again.world.items.get(w.box.serial)!);
    assert.equal(kept.data['filter'], 'talisman', 'kept over a restart');
    again.loop.stop();
  });

  test('a piece clicked goes back to the pack, let go of the house; fifty to a page', async () => {
    const w = await world();
    const rings = w.fill(0x108a, 60);
    w.gifts().useJewelryBox(w.box, w.being(w.owner));
    let sent = lastWindow.get(w.owner.serial)!;
    assert.match(sent.layout, /1153561 @1\t2@/);
    assert.equal(sent.layout.match(/2351 2351/g)?.length, 50, 'fifty on the first page');
    w.press(w.owner, 2); // Next
    sent = lastWindow.get(w.owner.serial)!;
    assert.match(sent.layout, /1153561 @2\t2@/);
    assert.equal(sent.layout.match(/2351 2351/g)?.length, 10, 'ten on the second');
    w.press(w.owner, 2); // Next, past the last: the last again
    assert.match(lastWindow.get(w.owner.serial)!.layout, /1153561 @2\t2@/);
    w.press(w.owner, 11); // First
    assert.match(lastWindow.get(w.owner.serial)!.layout, /1153561 @1\t2@/);
    w.press(w.owner, 12); // Last
    assert.match(lastWindow.get(w.owner.serial)!.layout, /1153561 @2\t2@/);
    const ring = rings[0]!;
    // What is put into a locked-down box is locked down with it, as the game has it.
    ring.set('lockedDown', w.owner.serial);
    ring.setFixed(true);
    // Not on the page shown, it is not on the window's buttons; opened again, the first page has it.
    w.press(w.owner, ring.serial);
    assert.equal(ring.isWithin(w.being(w.owner).pack!), false);
    w.gifts().useJewelryBox(w.box, w.being(w.owner));
    w.press(w.owner, ring.serial);
    assert.ok(ring.isWithin(w.being(w.owner).pack!), 'in the pack');
    assert.equal(ring.data['lockedDown'], undefined, 'let go');
    assert.equal(ring.movable, true);
    assert.equal(w.box.contents().length, 59);
    assert.match(lastWindow.get(w.owner.serial)!.layout, /1157698 @59\t500@/);
  });

  test('ADD JEWELRY from the window, and the window again when the cursor is put away', async () => {
    const w = await world();
    w.gifts().useJewelryBox(w.box, w.being(w.owner));
    w.press(w.owner, 3);
    assert.ok(w.s.clilocs(w.owner).includes(1157725));
    const ring = w.s.give(w.owner, 0x108a);
    w.s.pick(w.owner, ring);
    assert.equal(w.box.contents().length, 1);
    assert.ok(w.owner.targetRequest, 'the cursor comes back');
    const before = w.owner.gumps.size;
    // Put away: the window again, and 1157726.
    const request = w.owner.targetRequest!;
    const { answerTarget } = await import('../src/world/interaction.ts');
    answerTarget(w.owner, request.id, true, { serial: 0, x: 0, y: 0, z: 0 });
    assert.ok(w.s.clilocs(w.owner).includes(1157726));
    assert.ok(w.owner.gumps.size >= Math.min(before, 1), 'the window is open');
    assert.match(lastWindow.get(w.owner.serial)!.layout, /1157698 @1\t500@/);
  });

  test('only those its Set Access lets in may use it; not secured, it says so', async () => {
    const w = await world();
    w.fill(0x108a, 1);
    const stranger = w.s.person(2, 'Stranger', 40, 41);
    w.gifts().useJewelryBox(w.box, w.being(stranger));
    w.press(stranger, 2);
    assert.ok(w.s.clilocs(stranger).includes(1061637), 'You are not allowed to access this.');
    // Dropped onto it by one who may not use it: This container is secure.
    const ring = w.being(stranger).pack!.add(0x108a, 1, { apart: true })!;
    assert.equal(w.gifts().receiveJewel(w.box, ring, w.being(stranger)), false);
    assert.ok(w.s.clilocs(stranger).includes(1010563));
    // The owner may, and has the window a second later.
    const own = w.being(w.owner).pack!.add(0x108a, 1, { apart: true })!;
    assert.equal(w.gifts().receiveJewel(w.box, own, w.being(w.owner)), true);
    assert.equal(w.box.contents().length, 2);
    // Not locked down, it says so.
    const loose = w.being(w.owner).give('jewelry box', 1)!;
    loose.place({ map: 0, x: 40, y: 40, z: 0 });
    w.gifts().useJewelryBox(loose, w.being(w.owner));
    assert.ok(w.s.clilocs(w.owner).includes(1157727));
  });
});
