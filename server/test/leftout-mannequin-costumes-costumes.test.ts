import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, equip, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import type { EraKey } from '../src/world/eras.ts';
import { COSTUMES } from '../scripts/game/items/halloween-costumes.ts';
import type { PolymorphTotem } from '../scripts/game/features/store-items/polymorph-totem.ts';
import { scene, type Scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The Halloween costumes (Stygian Abyss; Publish 63) and the Mystical
 * Polymorph Totem (Endless Journey; Publish 103).
 */

const MASK = 0x19bc;

async function world(era: EraKey, s: Scene = scene()) {
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === MASK
      ? { ...traits(graphic), layer: 1, container: false, stackable: false }
      : traits(graphic);
  s.clock.advance(1500);
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** Puts something from the pack on, by the paperdoll. */
  const wear = (m: Mobile, thing: Thing): boolean => {
    assert.equal(lift(s.world, m, thing.serial, 1), undefined);
    equip(s.world, m, thing.serial, 0, m.serial);
    const now = s.world.items.get(thing.serial)!;
    return now.place.kind === 'equipped';
  };
  const totem = (): PolymorphTotem =>
    s.world.services.get('polymorph-totem') as unknown as PolymorphTotem;
  return { s, being, wear, totem };
}

describe('the Halloween costumes', () => {
  test("none before Stygian Abyss; from it, thirty-one in the client's words, Spell Channeling, four stones", async () => {
    const early = await world('ml');
    const m = early.s.person(1, 'Early', 10, 10);
    assert.equal(early.being(m).give('zombie costume', 1), undefined);
    const w = await world('sa');
    const p = w.s.person(1, 'Pat', 10, 10);
    assert.equal(COSTUMES.length, 31);
    const zombie = w.being(p).give('zombie costume', 1)!;
    assert.equal(zombie.label, 1114222, 'zombie costume');
    assert.equal(zombie.graphic, MASK);
    assert.equal(zombie.weight, 4);
    assert.deepEqual(zombie.data['properties'], { spellChanneling: 1 });
  });

  test('put on, its wearer is its creature; taken off, themselves; hurt, it drops into the pack', async () => {
    const w = await world('sa');
    const m = w.s.person(1, 'Pat', 10, 10);
    const pat = w.being(m);
    const wyrm = pat.give('shadow wyrm costume', 1)!;
    m.record.hue = m.hue = 0x83ea; // a skin of their own
    const own = pat.hue;
    assert.ok(w.wear(m, wyrm));
    assert.equal(m.body, 106, "a shadow wyrm's shape");
    assert.equal(pat.hue, 0, 'in its own colour');
    assert.notEqual(own, 0, 'a skin of their own to come back to');
    assert.equal(lift(w.s.world, m, wyrm.serial, 1), undefined);
    drop(w.s.world, m, wyrm.serial, 0, 0, 0, pat.pack!.serial);
    assert.equal(m.body, 400, 'themselves again');
    assert.equal(pat.hue, own, 'their own skin again');
    const zombie = pat.give('zombie costume', 1)!;
    assert.ok(w.wear(m, zombie));
    assert.equal(m.body, 3);
    pat.damage(5);
    assert.equal(m.body, 400, 'hurt, it comes off');
    assert.ok(zombie.isWithin(pat.pack!), 'into the pack');
  });

  test('not in another shape; a shape over it ended, its wearer is the costume again', async () => {
    const w = await world('sa');
    const m = w.s.person(1, 'Pat', 10, 10);
    const pat = w.being(m);
    const zombie = pat.give('zombie costume', 1)!;
    pat.setBody(50);
    assert.ok(!w.wear(m, zombie), 'not in another shape');
    pat.putBack();
    pat.setBody();
    assert.ok(w.wear(m, zombie));
    pat.setBody(0xd0); // a stronger shape over it
    w.s.clock.advance(2000);
    assert.equal(m.body, 0xd0, 'it holds while it lasts');
    pat.setBody();
    w.s.clock.advance(2000);
    assert.equal(m.body, 3, 'and the costume comes back after');
  });

  test('a mannequin holds one without taking its shape', async () => {
    const w = await world('hs');
    const zombie = w.s.scripts.engine.makeCreature('mannequin', { map: 0, x: 12, y: 12, z: 0 }, 0)!;
    const holder = w.s.person(2, 'Holder', 12, 13);
    const mask = w.being(holder).give('zombie costume', 1)!;
    assert.ok(zombie.putOn(mask, 1));
    assert.equal(zombie.body, 400);
  });

  test("the renowned Acid Elemental's own artifacts take in the terathan warrior's", async () => {
    const w = await world('sa');
    const made = w.being(w.s.person(2, 'Holder', 12, 13)).give('terathan warrior costume', 1);
    assert.equal(made?.label, 1114228);
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(
      new URL('../scripts/game/creatures/named/acid-elemental-renowned.ts', import.meta.url),
      'utf8',
    );
    assert.match(
      source,
      /renowned\(\['breastplate of the berserker', 'terathan warrior costume'\]/,
    );
  });
});

describe('the Mystical Polymorph Totem', () => {
  test('none before Endless Journey', async () => {
    const w = await world('tol');
    const m = w.s.person(1, 'Pat', 10, 10);
    assert.equal(w.being(m).give('mystical polymorph totem', 1), undefined);
  });

  test('takes in a costume for good, then gives its shape for eight hours, used again to end it; kept over a restart', async () => {
    const w = await world('ej');
    const m = w.s.person(1, 'Pat', 10, 10);
    const pat = w.being(m);
    const totem = pat.give('mystical polymorph totem', 1)!;
    assert.equal(totem.label, 1158780);
    const costume = pat.give('wisp costume', 1)!;
    w.s.scripts.use(m, w.s.world.items.get(totem.serial)!);
    assert.equal(w.s.clilocs(m).at(-1), 1158781);
    w.s.pick(m, w.s.world.items.get(costume.serial)!);
    assert.ok(!costume.exists, 'the costume is used up');
    assert.equal(totem.data['costumeName'], 'wisp');
    assert.deepEqual(
      totem.ownTooltip.map((one) => [one.cliloc, one.args]),
      [[1158707, 'wisp']],
    );
    w.s.scripts.use(m, w.s.world.items.get(totem.serial)!);
    assert.equal(m.body, 58, "a wisp's shape");
    assert.equal(totem.graphic, 0xa20b, 'the totem dark');
    w.s.clock.advance(1000);
    w.s.scripts.use(m, w.s.world.items.get(totem.serial)!);
    assert.equal(m.body, 400, 'themselves again');
    assert.equal(totem.graphic, 0xa276);
    // Taken again, over a restart.
    w.s.clock.advance(1000);
    w.s.scripts.use(m, w.s.world.items.get(totem.serial)!);
    assert.equal(m.body, 58);
    const again = await world('ej', w.s.restart());
    const back = again.s.enter(m.serial);
    assert.equal(back.body, 58, 'in its shape again as they come in');
    assert.ok(again.totem().shapeOf(again.being(back)));
    // The hours up, it ends.
    const real = Date.now;
    const later = real() + 8 * 3600 * 1000 + 5000;
    Date.now = () => later;
    try {
      again.s.clock.advance(2000);
    } finally {
      Date.now = real;
    }
    assert.equal(back.body, 400, 'eight hours, and it ends');
    assert.equal(again.totem().shapeOf(again.being(back)), undefined);
  });
});
