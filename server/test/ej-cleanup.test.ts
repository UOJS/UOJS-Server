import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { inCommons } from '../scripts/game/features/britain-commons/_data.ts';
import type { CleanupBritannia } from '../scripts/game/features/cleanup-britannia/index.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * Clean Up Britannia in Endless Journey: Publish 100's points exchange at the
 * Britain Commons' stone, between an account's characters, and the Britain
 * officer standing in the Commons; and Publish 105's new values.
 */

const MAPS: readonly MapDefinition[] = [
  ...TEST_MAPS,
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
];
const EXCHANGE = 0x5000 + 0x6c23;

const press = (m: Mobile, kind: number, button: number): void => {
  const open = [...m.gumps].find(([, g]) => g.typeId === kind);
  assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
  answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
};

async function world(era: EraKey = 'ej') {
  const s = scene(MAPS);
  s.world.setEra(era, { by: 'a test', backup: null });
  const accounts = new Map<number, string>();
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial: number) => accounts.get(serial),
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /cleanup|commons/.test(e.where)),
    [],
  );
  s.clock.advance(1100);
  const cleanup = s.world.services.get('cleanup-britannia') as unknown as CleanupBritannia;
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** A character of an account, in the Commons. */
  const character = (serial: number, account: string, name: string): Mobile => {
    const m = s.person(serial, name, 1466, 1712);
    s.world.relocate(m, { map: 1, x: 1466, y: 1712, z: 0 });
    accounts.set(serial, account);
    return m;
  };
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()].map((one) => s.scripts.thing(one)).filter((one) => one.kind === kind);
  return { s, cleanup, being, character, things };
}

describe('Clean Up Britannia in Endless Journey', () => {
  test('the Britain officer stands in the Commons on Trammel, the exchange stone beside it; not before', async () => {
    const w = await world();
    w.cleanup.placeOfficers();
    const status = w.cleanup.status() as {
      officers: { town: string; map: number; x: number; y: number }[];
      exchange: {
        era: boolean;
        stone: { serial: number; map: number; x: number; y: number } | null;
      };
    };
    const britain = status.officers.find((one) => one.town === 'Britain' && one.map === 1);
    assert.ok(britain, 'a Britain officer on Trammel');
    assert.ok(inCommons(britain));
    assert.ok(status.exchange.stone, 'the stone stands');
    assert.ok(inCommons(status.exchange.stone));
    assert.equal(w.things('cleanup point exchange').length, 1);
    // Placing again leaves one stone; taking the officers away takes it too.
    w.cleanup.placeOfficers();
    assert.equal(w.things('cleanup point exchange').length, 1);
    w.cleanup.removeOfficers();
    assert.equal(w.things('cleanup point exchange').length, 0);

    const hs = await world('hs');
    hs.cleanup.placeOfficers();
    assert.equal(hs.things('cleanup point exchange').length, 0);
  });

  test("points pass between an account's characters through the stone, the exchange empty to deposit", async () => {
    const w = await world();
    w.cleanup.placeOfficers();
    const stone = w.things('cleanup point exchange')[0]!;
    const ann = w.character(1, 'acct', 'Ann');
    const bob = w.character(2, 'acct', 'Bob');
    w.cleanup.setPoints(w.being(ann), 1234.5);
    // Nothing to deposit, for one with no points.
    w.cleanup.useExchange(stone, w.being(bob));
    press(bob, EXCHANGE, 1);
    assert.ok(w.s.clilocs(bob).includes(1158451));
    // Ann deposits all of hers.
    w.cleanup.useExchange(stone, w.being(ann));
    press(ann, EXCHANGE, 1);
    assert.ok(w.s.clilocs(ann).includes(1158452));
    assert.equal(w.cleanup.pointsOf(w.being(ann)), 0);
    assert.equal(w.cleanup.exchangeOf('acct'), 1234.5);
    // More may not go in while it holds some.
    w.cleanup.setPoints(w.being(ann), 10);
    press(ann, EXCHANGE, 1);
    assert.ok(w.s.clilocs(ann).includes(1158450));
    assert.equal(w.cleanup.pointsOf(w.being(ann)), 10);
    // Bob withdraws it all: the second button.
    w.cleanup.useExchange(stone, w.being(bob));
    press(bob, EXCHANGE, 2);
    assert.ok(w.s.clilocs(bob).includes(1158453));
    assert.equal(w.cleanup.pointsOf(w.being(bob)), 1234.5);
    assert.equal(w.cleanup.exchangeOf('acct'), 0);
    press(bob, EXCHANGE, 2);
    assert.ok(w.s.clilocs(bob).includes(1158457));
    assert.ok(w.s.events.some((e) => e.type === 'cleanup.exchanged'));
    // Another account's character sees none of it.
    const cat = w.character(3, 'other', 'Cat');
    w.cleanup.setExchange('acct', 50);
    w.cleanup.useExchange(stone, w.being(cat));
    press(cat, EXCHANGE, 2);
    assert.ok(w.s.clilocs(cat).includes(1158457));
    assert.equal(w.cleanup.exchangeOf('acct'), 50);
    // Out of reach, the stone does nothing.
    w.s.world.relocate(cat, { map: 1, x: stone.spot!.x + 6, y: stone.spot!.y, z: 0 });
    w.cleanup.useExchange(stone, w.being(cat));
    assert.ok(w.s.clilocs(cat).includes(1019045));
  });

  test("Publish 105's values, in place of the earlier ones, from Endless Journey", async () => {
    const value = async (era: EraKey, make: (me: Being) => Thing | undefined) => {
      const w = await world(era);
      const me = w.being(w.s.person(9, 'Val', 30, 30));
      const thing = make(me);
      assert.ok(thing);
      return w.cleanup.appraise(thing);
    };
    assert.equal(await value('ej', (me) => me.give('hunting permit', 1)), 40);
    assert.equal(await value('ej', (me) => me.give('death certificate', 1)), 30);
    assert.equal(await value('ej', (me) => me.give('counterfeit platinum', 1)), 150);
    assert.equal(await value('ej', (me) => me.give('power scroll book', 1)), 20);
    assert.equal(await value('ej', (me) => me.give('mastery primer', 1)), 10);
    const artisan = await value('ej', (me) => {
      const made = me.give(0x0e76, 1);
      made?.set('artisanFestivalReward', true);
      return made;
    });
    assert.equal(artisan, 100);
    const shadowguard = await value('ej', (me) => {
      const made = me.give(0x170b, 1);
      made?.set('cliloc', 1156295); // Anon's Boots
      return made;
    });
    assert.equal(shadowguard, 5000);
    const reagents = await value('ej', (me) => me.give(0x0f7a, 100));
    assert.equal(reagents, 3);
    const parts = await value('ej', (me) => me.give(0x1da0, 1));
    assert.equal(parts, 0.1);
    const card = await value('ej', (me) => {
      const made = me.give('anniversary card', 1);
      made?.set('line', 1156146);
      return made;
    });
    assert.equal(card, 30);
    // A map of Publish 105's levels: Stash 50, Supply 100, Cache 250, Hoard 750, Trove 1,000.
    const map = (level: number) => (me: Being) => {
      const made = me.give('treasure map', 1);
      made?.set('level', level);
      made?.set('ej', true);
      return made;
    };
    const maps: number[] = [];
    for (const level of [1, 2, 3, 4, 5]) maps.push(await value('ej', map(level)));
    assert.deepEqual(maps, [50, 100, 250, 750, 1000]);
    // Before Endless Journey none of these was worth so: a permit nothing, the reagents nothing.
    assert.equal(await value('tol', (me) => me.give('hunting permit', 1)), 0);
    assert.equal(await value('tol', (me) => me.give(0x0f7a, 100)), 0);
  });
});
