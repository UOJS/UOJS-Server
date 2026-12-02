import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * The economy and the social systems, second pass: fame and karma for
 * everyone who earned a right to a creature's loot and none for a death that
 * is none, a young ghost carried from a dungeon's way in, a shop's repeated
 * wares, a trade with one who keeps no shop, and whose vendors work in a
 * house.
 */

interface Fame {
  fameOf(who: Being): number;
  karmaOf(who: Being): number;
  awardFame(who: Being, offset: number, tell?: boolean): void;
}
interface Combat {
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
}

describe('fame and karma for a kill', () => {
  async function field(era: 'se' | 'aos' | 'hs' = 'se') {
    const s = scene();
    s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        skeleton: {
          ...s.world.content.creatures['skeleton']!,
          fame: 4000,
          karma: -4000,
          hits: [200, 200],
        },
      },
    };
    const fame = s.world.services.get('fame') as unknown as Fame;
    const combat = s.world.services.get('combat') as unknown as Combat;
    const being = (m: Mobile): Being => s.scripts.being(m);
    return { s, fame, combat, being };
  }

  test('everyone who earned a right to its loot is awarded as the killer is, in a party or not', async () => {
    const { s, fame, combat, being } = await field();
    const killer = s.person(1, 'Killer', 30, 30);
    const second = s.person(2, 'Second', 31, 30);
    const idle = s.person(3, 'Idle', 32, 30);
    const victim = s.npcs.spawn('skeleton', { map: 0, x: 31, y: 31, z: 0 }, 0)!;
    // Both do it real harm; the third only looks on.
    combat.harm(being(victim), 80, { physical: 100 }, being(second));
    combat.harm(being(victim), 80, { physical: 100 }, being(killer));
    s.combat.kill(victim, killer);
    const gained = [killer, second, idle].map((one) => fame.fameOf(being(one)));
    assert.ok(gained[0]! > 0, 'the killer');
    assert.equal(gained[1], gained[0], 'the second, who is in no party with them, as much');
    assert.equal(gained[2], 0, 'not one who did nothing');
    assert.ok(fame.karmaOf(being(second)) > 0, 'and karma for an evil thing slain');
  });

  test('a death that is none gives nothing', async () => {
    const { s, fame, being } = await field();
    const killer = s.person(1, 'Killer', 30, 30);
    const victim = s.npcs.spawn('skeleton', { map: 0, x: 31, y: 31, z: 0 }, 0)!;
    (being(victim) as Creature).setNoKillAwards(true);
    s.combat.kill(victim, killer);
    assert.deepEqual([fame.fameOf(being(killer)), fame.karmaOf(being(killer))], [0, 0]);
  });

  test('the most there is of either is 32,000, in every era', async () => {
    const older = await field('aos');
    const hero = older.s.person(1, 'Hero', 30, 30);
    older.being(hero).save('fame', 31_990);
    older.fame.awardFame(older.being(hero), 5000, false);
    assert.equal(older.fame.fameOf(older.being(hero)), 32_000);
    const newer = await field('hs');
    const famed = newer.s.person(1, 'Famed', 30, 30);
    newer.being(famed).save('fame', 14_990);
    newer.fame.awardFame(newer.being(famed), 5000, false);
    assert.ok(newer.fame.fameOf(newer.being(famed)) > 15_000);
    newer.being(famed).save('fame', 31_990);
    newer.fame.awardFame(newer.being(famed), 5000, false);
    assert.equal(newer.fame.fameOf(newer.being(famed)), 32_000);
  });
});

describe('a young ghost', () => {
  test('who died in a dungeon is carried to the healer nearest its way in, not nearest the dungeon on the map', async () => {
    const s = scene();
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
    s.world.content = {
      ...s.world.content,
      regions: [
        {
          name: 'Despise',
          map: 1,
          kind: 'dungeon',
          guarded: false,
          rects: [[5376, 512, 256, 512]],
        },
      ],
    } as typeof s.world.content;
    await s.scripts.load(null);
    const fresh = s.person(1, 'Fresh', 30, 30);
    s.world.events.emit('character.created', {
      serial: 1,
      name: 'Fresh',
      account: 'newcomer',
      profession: 0,
    });
    const elder = s.person(2, 'Elder', 31, 30);
    s.world.relocate(fresh, { map: 1, x: 5500, y: 600, z: 0 });
    s.world.relocate(elder, { map: 1, x: 5501, y: 600, z: 0 });
    s.combat.kill(fresh, elder);
    // Despise is entered north of Britain: its healer, not the Lost Lands' beside the dungeon's own place on the map.
    assert.deepEqual([fresh.map, fresh.x, fresh.y], [1, 1481, 1612]);
    // One who dies in the open is measured from where they fell.
    s.scripts.engine.resurrect(s.scripts.being(fresh));
    s.world.relocate(fresh, { map: 1, x: 2700, y: 2150, z: 0 });
    s.world.relocate(elder, { map: 1, x: 2701, y: 2150, z: 0 });
    s.combat.kill(fresh, elder);
    assert.deepEqual([fresh.x, fresh.y], [2708, 2153]);
  });
});

describe('a shopkeeper', () => {
  async function shop() {
    const s = scene();
    s.scripts.builtin(
      creature('doubling grocer', {
        name: 'a grocer',
        bodies: [400],
        hits: [100, 100],
        damage: [1, 1],
        wrestling: 0,
        aggroRange: 0,
        invulnerable: true,
        sells: [
          { item: 'dagger', price: 100, buys: 10 },
          { item: 0x09c9, price: 5 },
          { item: 'dagger', price: 120 },
          { item: 0x09c9, price: 5 },
          { item: 0x09c9, price: 5, hue: 0x21 },
        ],
      }),
    );
    await s.scripts.load(null);
    const hero = s.person(1, 'Hero', 11, 10);
    const grocer = s.npcs.spawn('doublinggrocer', { map: 0, x: 10, y: 10, z: 0 }, 0)!;
    const trade = s.world.services.get('trade') as unknown as {
      heard(who: Being, text: string, keywords: readonly number[]): void;
      buy(buyer: Being, vendor: number, wanted: { serial: number; amount: number }[]): void;
      sell(seller: Being, vendor: number, offered: { serial: number; amount: number }[]): void;
    };
    return { s, hero, grocer, trade };
  }

  test('a ware listed twice is on the shelves once; the same thing in another colour is another ware', async () => {
    const { s, hero, grocer, trade } = await shop();
    trade.heard(s.scripts.being(hero), 'vendor buy', []);
    const shelf = s.world.items.equippedOn(grocer.serial, 0x1a);
    assert.ok(shelf, 'the wares are laid out');
    const wares = [...s.world.items.childrenOf(shelf.serial)];
    assert.deepEqual(
      wares.map((one) => [one.itemId, one.hue]).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!),
      [
        [0x09c9, 0],
        [0x09c9, 0x21],
        [0x0f52, 0],
      ].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!),
    );
  });

  test('a trade with one who keeps no shop is ended like any other refused', async () => {
    const { s, hero, trade } = await shop();
    const cow = s.npcs.spawn('cow', { map: 0, x: 12, y: 10, z: 0 }, 0)!;
    const ended = (): number => s.packets(hero, 0x3b).length;
    const before = ended();
    trade.buy(s.scripts.being(hero), cow.serial, [{ serial: 1, amount: 1 }]);
    assert.equal(ended(), before + 1, 'buying');
    trade.sell(s.scripts.being(hero), cow.serial, [{ serial: 1, amount: 1 }]);
    assert.equal(ended(), before + 2, 'selling');
  });
});
