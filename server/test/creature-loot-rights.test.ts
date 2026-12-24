import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, EraKey } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * A creature's corpse before Samurai Empire: for two minutes it is that of those who earned it
 * (Publish 5), and to take from it is refused to anyone else under Trammel's rules and a crime
 * elsewhere. game/combat/corpses.ts.
 */
const CORPSE = 0x2006;
const [INNOCENT, ORANGE] = [1, 5];

async function killed(era: EraKey, trammelRules: boolean, harm: Record<string, number>) {
  const s = scene([{ ...TEST_MAPS[0]!, trammelRules }]);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const people: Record<string, Mobile> = {};
  let n = 0;
  for (const name of [...Object.keys(harm), 'Stranger'])
    people[name] = s.person(++n, name, 30 + n, 30);
  const orc = s.npcs.spawn('orc', { map: 0, x: 32, y: 31, z: 0 }, 0)!;
  s.scripts.being(orc).setHitsMax(500);
  // One more than they do it between them: the last blow is worth what it had left, next to nothing.
  s.scripts.being(orc).setHits(Object.values(harm).reduce((sum, one) => sum + one, 1));
  for (const [name, amount] of Object.entries(harm)) s.combat.damage(orc, amount, people[name]!);
  s.combat.kill(orc, people[Object.keys(harm)[0]!]);
  s.clock.advance(100);
  const corpse = s.world.items.at(0, 32, 31).find((item) => item.itemId === CORPSE)!;
  assert.ok(corpse, 'a body is laid out');
  const coin = s.scripts.thing(corpse).add('gold', 50)!;
  const gold = s.world.items.get(coin.serial)!;
  const seen = (who: Mobile): number | undefined =>
    (
      s.world.services.get('corpses') as unknown as {
        carcassSeen(corpse: unknown, viewer: Being): number | undefined;
      }
    ).carcassSeen(s.scripts.thing(corpse), s.scripts.being(who));
  const refused = (who: Mobile): boolean => s.world.forbidden!('lift', who, gold) !== undefined;
  const take = (who: Mobile): boolean => {
    s.world.itemHandled!(who, gold, 'lift', corpse);
    return s.scripts.being(who).criminal;
  };
  return { s, people, corpse, seen, refused, take };
}

describe("a creature's corpse before Samurai Empire", () => {
  test("under Trammel's rules it opens to and is looted by none but those who did three tenths of the most", async () => {
    for (const era of ['uor', 'aos'] as const) {
      // The first to strike has 125 of the hundred they did: three tenths of it is 37.5.
      const w = await killed(era, true, { First: 100, Second: 40, Third: 30 });
      assert.equal(w.refused(w.people['First']!), false, era);
      assert.equal(w.refused(w.people['Second']!), false, era);
      assert.equal(w.refused(w.people['Third']!), true, era);
      assert.equal(w.refused(w.people['Stranger']!), true, era);
      const opens = (who: Mobile): boolean =>
        w.s.world.forbidden!('use', who, w.corpse) === undefined;
      assert.equal(opens(w.people['Second']!), true, era);
      assert.equal(opens(w.people['Stranger']!), false, era);
    }
  });

  test('elsewhere taking from it is a crime for others, and its name is blue to them; orange to its earners from Lord Blackthorn’s Revenge', async () => {
    for (const [era, earner] of [
      ['uor', undefined],
      ['lbr', ORANGE],
    ] as const) {
      const w = await killed(era, false, { First: 100 });
      const [first, stranger] = [w.people['First']!, w.people['Stranger']!];
      assert.equal(w.refused(stranger), false, era);
      assert.equal(w.seen(stranger), INNOCENT, era);
      assert.equal(w.seen(first), earner, era);
      assert.equal(w.take(first), false, era);
      assert.equal(w.take(stranger), true, era);
    }
  });

  test('in the Second Age it is that of all who harmed it', async () => {
    const w = await killed('t2a', false, { First: 100, Second: 5 });
    assert.equal(w.take(w.people['Second']!), false);
    assert.equal(w.take(w.people['Stranger']!), true);
  });

  test("after two minutes it is anyone's, as from Samurai Empire, which shares it out instead", async () => {
    const w = await killed('lbr', true, { First: 100 });
    const body = w.s.scripts.thing(w.corpse);
    const kept = body.data['earned by'] as { by: number[]; until: number };
    assert.ok(Math.abs(kept.until - Date.now() - 120_000) < 10_000, 'kept two minutes');
    body.set('earned by', { ...kept, until: Date.now() - 1 });
    assert.equal(w.refused(w.people['Stranger']!), false);
    assert.equal(w.seen(w.people['Stranger']!), undefined);
    const se = await killed('se', true, { First: 100 });
    assert.equal(se.s.scripts.thing(se.corpse).data['earned by'], undefined);
  });
});
