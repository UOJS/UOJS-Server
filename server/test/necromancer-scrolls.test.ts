import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * A necromancer's scrolls: read from the pack, each casts its spell (at the
 * skill the spell takes, without reagents) and is used up; dropped on a
 * necromancer's book, it writes the spell in. From Age of Shadows on, and
 * Exorcism's from Samurai Empire on.
 */

const NECROMANCY = SKILL_NAMES.indexOf('Necromancy');
const SPIRIT_SPEAK = SKILL_NAMES.indexOf('Spirit Speak');
const NECRO_BOOK = 0x2253;
const PAIN_SPIKE_SCROLL = 0x2268;
const WRAITH_FORM_SCROLL = 0x226f;
const EXORCISM_SCROLL = 0x2270;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pack = (m: Mobile): ItemRecord => {
    const found = s.world.items.equippedOn(m.serial, 21);
    assert.ok(found);
    return found;
  };
  /** A necromancer with no book and no reagents. */
  const necromancer = (serial: number, x: number, skill = 100): Mobile => {
    const m = s.person(serial, `N${serial}`, x, 30, {
      [NECROMANCY]: skill * 10,
      [SPIRIT_SPEAK]: 1000,
    });
    m.mana = m.manaMax = 100;
    return m;
  };
  const give = (m: Mobile, graphic: number, amount = 1): ItemRecord =>
    s.world.items.create(
      graphic,
      { kind: 'container', parent: pack(m).serial, x: 2, y: 2 },
      amount,
    );
  return { s, pack, necromancer, give };
}

describe("a necromancer's scrolls", () => {
  test('Pain Spike read from the pack: cast without a book or reagents, and one scroll used', async () => {
    const { s, necromancer, give } = await world('aos');
    const n = necromancer(1, 30);
    const target = s.person(2, 'T', 31, 30);
    const scroll = give(n, PAIN_SPIKE_SCROLL, 2);
    const hits = target.hits;
    s.clock.advance(5000);
    withLuck(0.99, () => s.scripts.use(n, scroll));
    for (let waited = 0; waited < 3000 && !n.targetRequest; waited += 50) s.clock.advance(50);
    s.pick(n, target);
    assert.ok(target.hits < hits, 'the spike struck');
    assert.equal(n.mana, 100 - 5);
    assert.equal(s.world.items.get(scroll.serial)?.amount, 1, 'one of the two used');
  });

  test('read at the skill the spell takes, not forty above it', async () => {
    const { s, necromancer, give } = await world('aos');
    // Wraith Form takes twenty: at twenty, from a scroll, it always comes off.
    const n = necromancer(1, 30, 20);
    const scroll = give(n, WRAITH_FORM_SCROLL);
    s.clock.advance(5000);
    withLuck(0.99, () => {
      s.scripts.use(n, scroll);
      s.clock.advance(4000);
    });
    assert.ok(n.body === 747 || n.body === 748, 'a wraith');
    assert.equal(s.world.items.get(scroll.serial), undefined, 'the scroll used up');
  });

  test('a scroll on the ground is not read', async () => {
    const { s, necromancer } = await world('aos');
    const n = necromancer(1, 30);
    const scroll = s.world.items.create(WRAITH_FORM_SCROLL, {
      kind: 'world',
      x: 30,
      y: 30,
      z: 0,
      map: 0,
    });
    s.clock.advance(5000);
    withLuck(0, () => {
      s.scripts.use(n, scroll);
      s.clock.advance(4000);
    });
    assert.equal(n.body, 400);
    assert.ok(s.world.items.get(scroll.serial));
  });

  test("dropped on a necromancer's book, it writes the spell in; a mage's book refuses it", async () => {
    const { s, necromancer, give } = await world('aos');
    const n = necromancer(1, 30);
    const book = s.scripts.thing(give(n, NECRO_BOOK));
    const scroll = s.scripts.thing(give(n, PAIN_SPIKE_SCROLL));
    assert.equal(s.scripts.engine.inscribe(book, scroll), 'added');
    assert.deepEqual(s.scripts.engine.spellsIn(book), [109]);
    assert.equal(s.scripts.engine.inscribe(book, scroll), 'present');
    const mages = s.scripts.thing(give(n, 0x0efa));
    assert.equal(s.scripts.engine.inscribe(mages, scroll), 'not a scroll');
  });

  test("Exorcism's scroll is read from Samurai Empire on, not in Age of Shadows", async () => {
    for (const [era, reads] of [
      ['aos', false],
      ['se', true],
    ] as const) {
      const { s, necromancer, give } = await world(era);
      const n = necromancer(1, 30);
      const scroll = give(n, EXORCISM_SCROLL);
      s.clock.advance(5000);
      withLuck(0, () => {
        s.scripts.use(n, scroll);
        s.clock.advance(4000);
      });
      // Away from a champion's altar the spell says so: the scroll was read.
      assert.equal(s.told(n).includes('You are not in a valid exorcism region.'), reads, era);
    }
  });

  test('none of them is read before Age of Shadows', async () => {
    const { s, necromancer, give } = await world('lbr');
    const n = necromancer(1, 30, 20);
    const scroll = give(n, WRAITH_FORM_SCROLL);
    s.clock.advance(5000);
    withLuck(0, () => {
      s.scripts.use(n, scroll);
      s.clock.advance(4000);
    });
    assert.equal(n.body, 400);
    assert.ok(s.world.items.get(scroll.serial));
  });
});
