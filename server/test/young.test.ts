import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const DAGGER = 0x0f52;

async function haven() {
  const s = scene();
  // Trammel, where the young are looked after.
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    since: 'uor',
    tiles: undefined,
  });
  await s.scripts.load(null);
  const made = (serial: number, name: string, account: string, x = 30, y = 30): Mobile => {
    const who = s.person(serial, name, x, y);
    s.world.events.emit('character.created', { serial, name, account, profession: 0 });
    return who;
  };
  const young = s.world.services.get('young') as unknown as { isYoung(who: Being): boolean };
  return { s, made, young };
}

describe('young players', () => {
  test('a new character is young and called so; an old one is not', async () => {
    const { s, made, young } = await haven();
    const old = s.person(9, 'Elder', 30, 30);
    const fresh = made(1, 'Fresh', 'newcomer');
    assert.equal(young.isYoung(s.scripts.being(fresh)), true);
    assert.equal(young.isYoung(s.scripts.being(old)), false);
    assert.deepEqual(s.scripts.engine.nameParts(s.scripts.being(fresh)), {
      before: '',
      after: '(Young)',
      above: '',
    });
  });

  test('cannot be poisoned, keeps what they carry when they die, and cannot help their elders', async () => {
    const { s, made } = await haven();
    const fresh = made(1, 'Fresh', 'newcomer');
    const elder = s.person(2, 'Elder', 31, 30);
    assert.equal(s.scripts.being(fresh).poison(2), false);
    assert.equal(s.clilocs(fresh).at(-1), 502808);
    const dagger = s.give(fresh, DAGGER);
    s.combat.kill(fresh, elder);
    const pack = s.world.items.equippedOn(fresh.serial, 21);
    assert.ok(
      pack && s.world.items.isWithin(s.world.items.get(dagger.serial)!, pack),
      'the dagger is still in their pack',
    );
    // On Trammel's rules, a young player may not help an older one.
    s.world.relocate(fresh, { x: 30, y: 30, z: 0, map: 1 });
    s.world.relocate(elder, { x: 31, y: 30, z: 0, map: 1 });
    assert.notEqual(
      s.scripts.engine.forbidden('help', s.scripts.being(fresh), s.scripts.being(elder)),
      undefined,
    );
  });

  test('monsters do not attack them where Trammel rules hold; renounced, they are young no longer, nor is a new character on the account', async () => {
    const { s, made, young } = await haven();
    const fresh = made(1, 'Fresh', 'newcomer');
    s.world.relocate(fresh, { x: 30, y: 30, z: 0, map: 1 });
    const orc = s.npcs.spawn('skeleton', { map: 1, x: 31, y: 30, z: 0 }, 0)!;
    assert.notEqual(
      s.scripts.engine.forbidden('harm', s.scripts.being(orc), s.scripts.being(fresh)),
      undefined,
    );
    assert.ok(s.clilocs(fresh).includes(1019067));
    s.scripts.heard(fresh, 'I renounce my young player status');
    const [serial, open] = [...fresh.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    s.answer(fresh, serial, open.typeId, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(young.isYoung(s.scripts.being(fresh)), false);
    // Told why, then that they are no longer young.
    assert.deepEqual(s.clilocs(fresh).slice(-2), [502085, 1019039]);
    assert.equal(
      s.scripts.engine.forbidden('harm', s.scripts.being(orc), s.scripts.being(fresh)),
      undefined,
    );
    const another = made(2, 'Another', 'newcomer');
    assert.equal(young.isYoung(s.scripts.being(another)), false, 'the account is grown up');
  });

  test('renounced, their tooltip is told to have changed, and no longer says "(Young)"', async () => {
    const { s, made } = await haven();
    // Tooltips are from Age of Shadows on.
    s.world.setEra('ej', { by: 'a test', backup: null });
    const fresh = made(1, 'Fresh', 'newcomer');
    s.world.relocate(fresh, { x: 30, y: 30, z: 0, map: 1 });
    const revisions = (): number[] =>
      s
        .packets(fresh, 0xdc)
        .filter((p) => p.readUInt32BE(1) === fresh.serial)
        .map((p) => p.readUInt32BE(5));
    const before = revisions().length;
    s.scripts.heard(fresh, 'I renounce my young player status');
    const [serial, open] = [...fresh.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    s.answer(fresh, serial, open.typeId, 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(revisions().length > before, 'their client is told their tooltip changed');
    assert.equal(s.scripts.engine.nameParts(s.scripts.being(fresh)).after, '');
  });

  test('forty hours played grows the account up', async () => {
    const { s, made, young } = await haven();
    const fresh = made(1, 'Fresh', 'newcomer');
    for (let minute = 0; minute < 40 * 60; minute++) s.clock.advance(60_000);
    assert.equal(young.isYoung(s.scripts.being(fresh)), false);
    assert.ok(s.clilocs(fresh).includes(1019038));
  });
});
