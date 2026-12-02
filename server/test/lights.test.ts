import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

/**
 * Lights lit and put out (game/items/lights.ts): candles, torches and
 * lanterns taken in hand, the standing lights, the world's own lamps, those
 * locked down in a house, and burning out where the setting has it.
 */

const PACK = 21;
const [CANDLE, LIT_CANDLE, TORCH, LIT_TORCH, HEATING_STAND, LIT_HEATING_STAND] = [
  0xa28, 0xa0f, 0xf6b, 0xa12, 0x1849, 0x184a,
];
const [LAMP_POST, UNLIT_LAMP_POST, CANDELABRA, LIT_CANDELABRA] = [0xb20, 0xb21, 0xa27, 0xb1d];
const SHIELD = 0x1b73;

async function world(era: EraKey = 't2a', houses = false) {
  const s = scene();
  if (houses) {
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  s.world.setEra(era, { by: 'a test', backup: null });
  if (houses) s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const look = (item: ItemRecord): number | undefined => s.world.items.get(item.serial)?.itemId;
  const use = (who: Mobile, item: ItemRecord): void => {
    s.scripts.use(who, s.world.items.get(item.serial)!);
  };
  const onFloor = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const sounds = (who: Mobile): number[] => s.packets(who, 0x54).map((p) => p.readUInt16BE(2));
  return { s, look, use, onFloor, sounds };
}

describe('lights', () => {
  test('a candle lit from the pack is taken in the left hand, and goes out when put back lit', async () => {
    const { s, look, use, sounds } = await world();
    const me = s.person(1, 'Me', 30, 30);
    const candle = s.give(me, CANDLE);
    use(me, candle);
    assert.equal(look(candle), LIT_CANDLE);
    assert.equal(s.world.items.equippedOn(me.serial, 2)?.serial, candle.serial, 'in hand');
    assert.equal(s.clilocs(me).at(-1), 502969); // You put the candle in your left hand.
    assert.equal(sounds(me).at(-1), 0x47);
    // Put out in hand, it stays there; lit again in hand.
    use(me, candle);
    assert.equal(look(candle), CANDLE);
    assert.equal(sounds(me).at(-1), 0x3be);
    assert.equal(s.world.items.equippedOn(me.serial, 2)?.serial, candle.serial);
    use(me, candle);
    assert.equal(look(candle), LIT_CANDLE);
    // Into the pack lit, it goes out.
    const pack = s.world.items.equippedOn(me.serial, PACK)!;
    s.world.items.move(s.world.items.get(candle.serial)!, {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    });
    s.world.itemStored?.(me, s.world.items.get(candle.serial)!, pack);
    assert.equal(look(candle), CANDLE);
  });

  test('a torch held lit goes out in its bearer’s corpse', async () => {
    const { s, look, use } = await world();
    const me = s.person(1, 'Me', 30, 30);
    const torch = s.give(me, TORCH);
    use(me, torch);
    assert.equal(look(torch), LIT_TORCH);
    s.scripts.being(me).slay();
    s.clock.advance(100);
    const now = s.world.items.get(torch.serial)!;
    assert.equal(now.place.kind, 'container', 'in the corpse');
    assert.equal(now.itemId, TORCH);
  });

  test('a pile of torches gives one to the hand; a full hand takes none', async () => {
    const { s, look, use, sounds } = await world();
    const me = s.person(1, 'Me', 30, 30);
    const torches = s.give(me, TORCH, 3);
    use(me, torches);
    const held = s.world.items.equippedOn(me.serial, 2);
    assert.equal(held?.serial, torches.serial);
    assert.equal(held?.amount, 1);
    assert.equal(look(torches), LIT_TORCH);
    assert.deepEqual(s.clilocs(me).slice(-2), [502971, 502970]);
    assert.equal(sounds(me).at(-1), 0x54);
    const pack = s.world.items.equippedOn(me.serial, PACK)!;
    const rest = [...s.world.items.all()].find(
      (one) =>
        one.itemId === TORCH && one.place.kind === 'container' && one.place.parent === pack.serial,
    );
    assert.equal(rest?.amount, 2, 'the rest stay in the pack, unlit');
    use(me, torches);
    assert.equal(sounds(me).at(-1), 0x4bb);

    const other = s.person(2, 'Other', 32, 30);
    s.world.items.create(SHIELD, { kind: 'equipped', parent: other.serial, layer: 2 });
    const candle = s.give(other, CANDLE);
    use(other, candle);
    assert.equal(s.clilocs(other).at(-1), 502449); // You cannot hold this item.
    assert.equal(look(candle), CANDLE);
  });

  test('a heating stand on the floor is lit and put out by anyone near; the world’s own lamps by staff alone', async () => {
    const { s, look, use, onFloor } = await world();
    const me = s.person(1, 'Me', 30, 30);
    const stand = onFloor(HEATING_STAND, 31, 30);
    use(me, stand);
    assert.equal(look(stand), LIT_HEATING_STAND);
    use(me, stand);
    assert.equal(look(stand), HEATING_STAND);
    const candelabra = onFloor(CANDELABRA, 31, 31);
    use(me, candelabra);
    assert.equal(look(candelabra), LIT_CANDELABRA);

    // A lamp post the decoration placed: fixed, out of any house.
    const post = onFloor(LAMP_POST, 30, 31);
    s.scripts.thing(post).setFixed(true);
    use(me, post);
    assert.equal(look(post), LAMP_POST, 'a player cannot put it out');
    me.accessLevel = 2;
    use(me, post);
    assert.equal(look(post), UNLIT_LAMP_POST, 'staff can');
  });

  test("Samurai Empire's lanterns are lights too, from that era", async () => {
    const { s, look, use, onFloor } = await world('se');
    const me = s.person(1, 'Me', 30, 30);
    const lantern = onFloor(0x24be, 31, 30);
    use(me, lantern);
    assert.equal(look(lantern), 0x24bd);
    use(me, lantern);
    assert.equal(look(lantern), 0x24be);
    const red = onFloor(0x24c4, 31, 31);
    use(me, red);
    assert.equal(look(red), 0x24c3, 'a hanging lantern keeps the way it faces');
  });

  test('a light locked down in a house is for its friends', async () => {
    for (const era of ['t2a', 'aos'] as const) {
      const { s, look, use, onFloor } = await world(era, true);
      const owner = s.person(1, 'Owner', 40, 46);
      const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
      s.scripts.use(owner, s.world.items.get(deed.serial)!);
      s.pick(owner, { x: 40, y: 44 });
      assert.ok([...s.world.houses.values()][0], 'the house stands');
      s.world.relocate(owner, { x: 40, y: 40, z: 0 });
      const candelabra = onFloor(CANDELABRA, 39, 39);
      s.say(owner, 'I wish to lock this down');
      s.pick(owner, candelabra);
      assert.ok(s.world.items.get(candelabra.serial)?.fixed, `${era}: locked down`);
      use(owner, candelabra);
      assert.equal(look(candelabra), LIT_CANDELABRA, `${era}: the owner lights it`);
      const stranger = s.person(2, 'Stranger', 40, 39);
      if (era === 'aos') {
        const house = [...s.world.houses.values()][0]!;
        const key = `house:${house.serial}`;
        s.world.setScriptData('houses', key, {
          ...(s.world.scriptData.get('houses')?.get(key) as object),
          public: true,
        });
      }
      use(stranger, candelabra);
      assert.equal(look(candelabra), LIT_CANDELABRA, `${era}: a stranger may not`);
      assert.equal(s.clilocs(stranger).at(-1), 1061637);
    }
  });

  test('where the setting has it, a lit candle burns out in twenty minutes, across a restart, and is never lit again', async (t) => {
    const { s } = await world();
    s.scripts.setSetting('system:lights', 'burnOut', true);
    const me = s.person(1, 'Me', 30, 30);
    const candle = s.give(me, CANDLE);
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    s.scripts.use(me, candle);
    assert.equal(s.world.items.get(candle.serial)?.itemId, LIT_CANDLE);
    // Ten minutes alight, then put out: ten left.
    now += 600_000;
    s.scripts.use(me, s.world.items.get(candle.serial)!);
    assert.equal(s.world.items.get(candle.serial)?.itemId, CANDLE);
    s.scripts.use(me, s.world.items.get(candle.serial)!);
    const again = s.restart();
    again.scripts.setSetting('system:lights', 'burnOut', true);
    now += 590_000;
    again.clock.advance(5000);
    assert.equal(again.world.items.get(candle.serial)?.itemId, LIT_CANDLE, 'not yet');
    now += 20_000;
    again.clock.advance(5000);
    assert.equal(again.world.items.get(candle.serial)?.itemId, CANDLE, 'burnt out');
    const back = again.enter(me.serial);
    again.scripts.use(back, again.world.items.get(candle.serial)!);
    assert.equal(again.world.items.get(candle.serial)?.itemId, CANDLE, 'never lit again');
  });
});
