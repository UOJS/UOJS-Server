import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Life Drain drains life, not mana: the succubus's from pre-AOS on, which
 * spares women, Semidar's, twice over on men, and the others' that have it;
 * and Life Leech is the leech of life it is.
 */

const FELUCCA = 0;
const KINDS = new Set([
  'succubus',
  'semidar',
  'szavetra',
  'sirpatrick',
  'osseinram',
  'shadowdweller',
]);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

async function world(era: EraKey) {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of BEASTS) s.scripts.builtin(kind);
  if (era !== 't2a') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const make = (kind: string): Creature =>
    withLuck(0.99, () =>
      s.scripts.engine.makeCreature(kind, { map: FELUCCA, x: 300, y: 80, z: 0 }, 0),
    )!;
  /** A man or a woman a pace from it, with mana to lose. */
  const someone = (serial: number, female: boolean) => {
    const p = s.person(serial, female ? 'She' : 'He', 10, 10);
    p.female = female;
    s.world.relocate(p, { map: FELUCCA, x: 301, y: 80, z: 0 });
    const who = s.scripts.being(p);
    who.setMana(50);
    return who;
  };
  /** Whole again, whatever its neighbours did meanwhile. */
  const whole = (who: ReturnType<typeof someone>) => {
    who.setHits(who.hitsMax);
    return who;
  };
  return { s, make, someone, whole };
}

const drainOf = (self: Creature) => {
  const drain = self.abilities.find((one) => one.name === 'life drain');
  assert.ok(drain, self.abilities.map((one) => one.name).join(', '));
  return drain;
};

describe('Life Drain', () => {
  test('a succubus drains a man of life, not mana, and is mended by it; women it spares (pre-AOS)', async () => {
    const { make, someone, whole } = await world('t2a');
    const succubus = make('succubus');
    const names = succubus.abilities.map((one) => one.name);
    assert.ok(!names.includes('mana drain'), names.join(', '));
    const man = someone(1, false);
    const woman = someone(2, true);
    succubus.damage(200);
    whole(man);
    whole(woman);
    const [hits, mana, its, hers] = [man.hits, man.mana, succubus.hits, woman.hits];
    succubus.data['life drain'] = 0;
    // A roll of nought: it drains, ten.
    withLuck(0, () => drainOf(succubus).hit?.(succubus, man, 10));
    assert.equal(man.hits, hits - 10);
    assert.equal(man.mana, mana, 'its drain takes no mana');
    assert.equal(succubus.hits, its + 10);
    assert.equal(woman.hits, hers, 'a woman is spared');
    // Not again within a second.
    withLuck(0, () => drainOf(succubus).hurt?.(succubus, man, 10));
    assert.equal(man.hits, hits - 10);
    // One time in ten only.
    succubus.data['life drain'] = 0;
    withLuck(0.5, () => drainOf(succubus).hurt?.(succubus, man, 10));
    assert.equal(man.hits, hits - 10);
    // Struck: a roll of 0.099 drains 10 + 3.
    succubus.data['life drain'] = 0;
    withLuck(0.099, () => drainOf(succubus).hurt?.(succubus, man, 10));
    assert.equal(man.hits, hits - 23);
    assert.equal(man.mana, mana);
    assert.equal(woman.hits, hers);
  });

  test('Semidar drains men twice over, women once; Szavetra and Sir Patrick drain life too', async () => {
    const { make, someone, whole } = await world('ml');
    const semidar = make('semidar');
    const man = someone(1, false);
    const woman = someone(2, true);
    semidar.damage(1000);
    whole(man);
    whole(woman);
    const [his, hers] = [man.hits, woman.hits];
    semidar.data['life drain'] = 0;
    withLuck(0, () => drainOf(semidar).hit?.(semidar, man, 10));
    assert.equal(man.hits, his - 20);
    assert.equal(woman.hits, hers - 10);
    for (const kind of ['szavetra', 'sirpatrick']) {
      const one = make(kind);
      assert.ok(!one.abilities.some((a) => a.name === 'mana drain'));
      drainOf(one);
    }
  });

  test('Life Leech is a leech of life: the ossein ram and the shadow dweller', async () => {
    const { make } = await world('tol');
    for (const kind of ['osseinram', 'shadowdweller']) {
      const names = make(kind).abilities.map((one) => one.name);
      assert.ok(names.includes('life leech'), `${kind}: ${names.join(', ')}`);
      assert.ok(!names.includes('mana drain'), `${kind}: ${names.join(', ')}`);
    }
  });
});
