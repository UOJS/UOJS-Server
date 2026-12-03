import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { MYSTICISM_BOOK, withSpells } from '../src/world/spellbook.ts';
import { bareKind } from '../scripts/game/combat/_combat-rules.ts';
import { maxCharges } from '../scripts/game/magic/runebook.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The 3 December audit's fixes to the fight, magic, the masteries and stat
 * gain: what may be checked from outside without a whole fight.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const HEALING_STONE = 679;
const PURGE_MAGIC = 680;
const HEALING_STONE_ITEM = 0x4078;
const MYSTIC_REAGENTS = [0x0f7e, 0x0f81, 0x0f80, 0x4077];

async function world(era?: EraKey): Promise<Scene> {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  return s;
}

const packOf = (s: Scene, m: Mobile): ItemRecord => s.world.items.equippedOn(m.serial, 21)!;

/** A mystic of 120 Mysticism and Focus, with the book, reagents and health. */
function mystic(s: Scene, serial: number, x: number): Mobile {
  const m = s.person(serial, `M${serial}`, x, 30, {
    [skill('Mysticism')]: 120,
    [skill('Focus')]: 120,
  });
  const book = s.world.items.create(MYSTICISM_BOOK, {
    kind: 'container',
    parent: packOf(s, m).serial,
    x: 1,
    y: 1,
  });
  s.world.items.setData(book, withSpells(0xffffn));
  for (const reagent of MYSTIC_REAGENTS) s.give(m, reagent, 20);
  s.scripts.being(m).setHitsMax(200);
  s.scripts.being(m).setHits(200);
  return m;
}

function cast(s: Scene, m: Mobile, id: number, at?: Mobile, luck = 0.99): void {
  s.clock.advance(5000);
  m.mana = m.manaMax;
  withLuck(luck, () => {
    s.magic.cast(m, id);
    s.clock.advance(50);
    for (
      let waited = 0;
      waited < 6000 && (at ? !m.targetRequest : m.castTimer !== undefined);
      waited += 50
    )
      s.clock.advance(50);
    if (at && m.targetRequest) s.pick(m, at);
  });
}

describe('stat gain', () => {
  test("a stat rises by use to a hundred before Mondain's Legacy, and to 125 from it", async () => {
    for (const [era, most] of [
      ['se', 100],
      ['ml', 125],
    ] as const) {
      const s = await world(era);
      const m = s.person(1, 'Trainer', 30, 30, { [skill('Wrestling')]: 50 });
      const who = s.scripts.being(m);
      // Strength alone may rise.
      m.record.props = { ...m.record.props, statLocks: [0, 2, 2] };
      who.setRawStat('str', most - 1);
      who.setRawStat('dex', 10);
      who.setRawStat('int', 10);
      for (let i = 0; i < 10; i++) {
        s.clock.advance(1_000);
        withLuck(0, () => who.checkSkill('Wrestling', 0.5));
      }
      assert.equal(who.rawStats.str, most, `${era}: up to ${most} and no further`);
    }
  });

  test("a pet's stats grow by use; a wild creature's do not", async () => {
    const s = await world('se');
    const master = s.person(1, 'Tamer', 30, 30, {});
    const pet = s.scripts.being(s.npcs.spawn('skeleton', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    const wild = s.scripts.being(s.npcs.spawn('skeleton', { map: 0, x: 32, y: 30, z: 0 }, 0)!);
    (pet as Creature).setMaster(s.scripts.being(master));
    const total = (who: Being): number => who.rawStats.str + who.rawStats.dex + who.rawStats.int;
    const [petBefore, wildBefore] = [total(pet), total(wild)];
    s.clock.advance(1_000);
    withLuck(0, () => {
      pet.checkSkill('Wrestling', 0.5);
      wild.checkSkill('Wrestling', 0.5);
    });
    assert.equal(total(pet), petBefore + 1);
    assert.equal(total(wild), wildBefore);
  });
});

describe('the fight', () => {
  test('a summoned creature does not mend its hit points; one that was not does', async () => {
    const s = await world();
    const called = s.npcs.spawn('skeleton', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const born = s.npcs.spawn('skeleton', { map: 0, x: 35, y: 30, z: 0 }, 0)!;
    (s.scripts.being(called) as Creature).setSummoned(true);
    const combat = s.world.services.get('combat') as unknown as { recover(who: Being): void };
    for (const mobile of [called, born]) {
      s.scripts.being(mobile).setHits(1);
      combat.recover(s.scripts.being(mobile));
    }
    s.clock.advance(30_000);
    assert.equal(called.hits, 1);
    assert.ok(born.hits > 1);
  });

  test("a creature's kind is matched against slayers without its spaces", async () => {
    const s = await world();
    const dragoon = s.scripts.being(s.npcs.spawn('skeleton', { map: 0, x: 31, y: 30, z: 0 }, 0)!);
    assert.equal(
      bareKind({ ...dragoon, kind: 'chaos dragoon elite' } as Being),
      'chaosdragoonelite',
    );
  });
});

describe('corpses', () => {
  test("bones made as their owner gathers all lie their own seven minutes, not the flesh's", async () => {
    const s = await world('aos');
    const m = s.person(1, 'Fallen', 30, 30, {});
    s.give(m, 0x0f52);
    s.combat.kill(m);
    const corpse = s.scripts.engine.corpses()[0]!;
    assert.ok(corpse);
    s.clock.advance(60_000);
    s.combat.resurrect(m);
    const corpses = s.world.services.get('corpses') as unknown as {
      selfLoot(owner: Being, corpse: unknown): boolean;
    };
    assert.equal(corpses.selfLoot(s.scripts.being(m), corpse), true);
    assert.equal(s.scripts.engine.corpseOf(corpse)?.bones, true, 'bones at once');
    // Past the flesh's seven minutes from the death: the bones stay.
    s.clock.advance(6.5 * 60_000);
    assert.equal(corpse.exists, true, 'still there at seven and a half minutes');
    // Seven minutes from when they became bones: gone.
    s.clock.advance(60_000);
    assert.equal(corpse.exists, false);
  });
});

describe('books', () => {
  test('a runebook, a spellbook and a runic atlas are blessed as they are made, and a runebook holds twelve charges from Samurai Empire', async () => {
    for (const [era, charges] of [
      ['lbr', 6],
      ['se', 12],
    ] as const) {
      const s = await world(era);
      const at = { kind: 'world' as const, map: 0, x: 31, y: 30, z: 0 };
      for (const kind of ['runebook', 'spellbook']) {
        const made = s.scripts.createItem(kind, at);
        assert.ok(made, kind);
        assert.equal(s.scripts.thing(made).data['blessed'], true, `${kind} in ${era}`);
      }
      const book = s.scripts.createItem('runebook', at)!;
      assert.equal(maxCharges(s.scripts.thing(book)), charges, era);
    }
  });
});

describe('the runic atlas', () => {
  test('is blessed as it is made', async () => {
    const s = await world('tol');
    const made = s.scripts.createItem('runic atlas', { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    assert.ok(made);
    assert.equal(s.scripts.thing(made).data['blessed'], true);
  });
});

describe('Mysticism', () => {
  test('from High Seas Purge Magic on one with nothing to purge curses them: they may not purge, nor be purged, and their first harm ends it', async () => {
    for (const [era, cursed] of [
      ['sa', false],
      ['hs', true],
    ] as const) {
      const s = await world(era);
      const m = mystic(s, 1, 30);
      const t = mystic(s, 2, 32);
      cast(s, m, PURGE_MAGIC, t);
      assert.ok(s.clilocs(m).includes(1080120), 'nothing to purge');
      const art = s.world.services.get('mysticism') as unknown as {
        effects(who: Being): { name: string }[];
      };
      assert.equal(
        art.effects(s.scripts.being(t)).some((one) => one.name === 'Purge Magic curse'),
        cursed,
        era,
      );
      if (!cursed) continue;
      // The cursed may not purge.
      cast(s, t, PURGE_MAGIC, m);
      assert.ok(s.clilocs(t).includes(1154212));
    }
  });

  test("a healing stone's strength comes back after a restart, by the time since it was used", async () => {
    let s = await world('sa');
    const m = mystic(s, 1, 30);
    cast(s, m, HEALING_STONE);
    const stone = s.world.items
      .childrenOf(packOf(s, m).serial)
      .find((item) => item.itemId === HEALING_STONE_ITEM)!;
    m.hits = 20;
    s.scripts.use(m, stone);
    assert.equal(s.scripts.thing(stone).data['heal'], 1, 'spent');
    s = s.restart();
    const back = s.enter(1);
    s.clock.advance(20_000);
    back.hits = 20;
    s.scripts.use(back, s.world.items.get(stone.serial)!);
    // Fifteen seconds of mending, three each, on the one it was left with: 46 of its 48.
    assert.equal(back.hits, 66, 'its strength back');
  });

  test('a healing stone cures lesser poison for nothing', async () => {
    const s = await world('sa');
    const m = mystic(s, 1, 30);
    cast(s, m, HEALING_STONE);
    const stone = s.world.items
      .childrenOf(packOf(s, m).serial)
      .find((item) => item.itemId === HEALING_STONE_ITEM)!;
    const force = s.scripts.thing(stone).data['lifeForce'];
    s.scripts.being(m).poison(0);
    s.scripts.use(m, stone);
    assert.equal(s.scripts.being(m).poisoned, false);
    assert.equal(s.scripts.thing(stone).data['lifeForce'], force);
  });
});
