import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * Bulk orders: a cook's large Barbeque order is never exceptional, so it can be filled; what a
 * large order owed would bank is kept over a restart; and an order is judged by the skill learnt,
 * not what a held or worn thing adds.
 */

const GOLD = 0x0eed;
const REWARD_WINDOW = 0x5000 + 0x2258;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));

interface Order {
  trade: string;
  amount: number;
  exceptional: boolean;
  material?: string;
  entries: { type: string; graphic: number; done: number }[];
  set?: string;
}
interface Service {
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run(): void }[];
  standing(who: Being): {
    mode: string;
    trades: Record<string, { banked: number; owed: number; share?: number }>;
  };
}

async function ready(s: Scene, era?: EraKey) {
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.world.content = { ...s.world.content, crafts: real.crafts, bulkOrders: real.bulkOrders };
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    [GOLD, 0x0f3f, 0x09d0].includes(graphic)
      ? { layer: 0, container: false, stackable: true }
      : traits(graphic);
  return s.world.services.get('bulk-orders') as unknown as Service;
}

function tools(s: Scene, crafter: Mobile) {
  const being = (m: Mobile): Being => s.scripts.being(m);
  const vendor = (kind: string) => s.npcs.spawn(kind, { map: 0, x: 31, y: 30, z: 0 }, 0)!;
  const deed = (order: Order): Thing => {
    const made = being(crafter).give(order.set ? 'large bulk order' : 'small bulk order', 1)!;
    made.set('order', structuredClone(order));
    return made;
  };
  const hand = (thing: Thing, to: Mobile): void => {
    lift(s.world, crafter, thing.serial, 1);
    drop(s.world, crafter, thing.serial, 0, 0, 0, to.serial);
  };
  /** The layout of the last window of a kind sent to the crafter. */
  const layout = (kind: number): string => {
    const packet = s
      .packets(crafter, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    return packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
  };
  /** Closes the last window open of a kind without a choice. */
  const close = (kind: number): void => {
    const [serial] = [...crafter.gumps].filter(([, g]) => g.typeId === kind).at(-1)!;
    s.answer(crafter, serial, kind, 0);
  };
  return { being, vendor, deed, hand, layout, close };
}

const scribes = (done: number): Order => ({
  trade: 'Inscription',
  amount: 10,
  exceptional: false,
  set: 'circle1',
  entries: [
    { type: 'ClumsyScroll', graphic: 0x1f2e, done },
    { type: 'FeeblemindScroll', graphic: 0x1f30, done },
    { type: 'WeakenScroll', graphic: 0x1f34, done },
  ],
});

describe('bulk orders: the audit fixes', () => {
  test("a cook's large Barbeque or magical fruits order is never made exceptional by a bribe; a large order of another set may be", async () => {
    const s = scene();
    await ready(s, 'tol');
    const crafter = s.person(1, 'Crafter', 30, 30, { [skill('Cooking')]: 100 });
    const { being, vendor, deed } = tools(s, crafter);
    const bods = s.world.services.get('bulk-orders') as unknown as Service;
    const cook = vendor('cook');
    being(crafter).bankBox.add(GOLD, 100000);
    const bribe = (order: Order): number | undefined => {
      const made = deed(order);
      const entry = bods.menu(being(crafter), being(cook)).find((one) => one.cliloc === 1152294);
      assert.ok(entry, 'Bribe is on the menu');
      withLuck(0, () => {
        entry.run();
        s.pick(crafter, s.world.items.get(made.serial)!);
      });
      return s.clilocs(crafter).at(-1);
    };
    const large = (set: string): Order => ({
      trade: 'Cooking',
      amount: 20,
      exceptional: false,
      set,
      entries: (real.bulkOrders!.Cooking!.large[set] ?? []).map((one) => ({ ...one, done: 0 })),
    });
    assert.ok(large('barbeque').entries.length > 0, 'the Barbeque set is known');
    // Twenty already and no material: only being made exceptional is left, and that never comes.
    assert.equal(bribe(large('barbeque')), 1152291, "I won't be able to replace that bulk order");
    assert.equal(bribe(large('fruits')), 1152291);
    const other = Object.keys(real.bulkOrders!.Cooking!.large).find(
      (one) => one !== 'barbeque' && one !== 'fruits',
    )!;
    assert.notEqual(bribe(large(other)), 1152291, `a ${other} order may yet be made exceptional`);
  });

  test('a large order owed banks a fifth of its worth when it is claimed after a restart', async () => {
    const s = scene();
    await ready(s, 'tol');
    const crafter = s.person(1, 'Crafter', 30, 30, { [skill('Inscription')]: 100 });
    const { being, vendor, deed, hand, layout, close } = tools(s, crafter);
    const bods = s.world.services.get('bulk-orders') as unknown as Service;
    hand(deed(scribes(10)), vendor('scribe'));
    s.clock.advance(100);
    assert.ok(layout(REWARD_WINDOW).includes('1157077 @42.000000\t210@'), 'a fifth of 210');
    // Not banked, not chosen: owed, with the share it would bank.
    close(REWARD_WINDOW);
    close(REWARD_WINDOW);
    assert.equal(bods.standing(being(crafter)).trades['Inscription']!.owed, 210);
    assert.equal(bods.standing(being(crafter)).trades['Inscription']!.share, 42);

    const again = s.restart();
    const after = await ready(again);
    const back = again.enter(crafter.serial);
    const { being: beingAgain, vendor: vendorAgain, layout: layoutAgain } = tools(again, back);
    assert.equal(after.standing(beingAgain(back)).trades['Inscription']!.share, 42);
    const scribe = vendorAgain('scribe');
    const claim = after
      .menu(beingAgain(back), beingAgain(scribe))
      .find((one) => one.cliloc === 1155593);
    assert.ok(claim, 'Claim Rewards');
    claim.run();
    assert.ok(
      layoutAgain(REWARD_WINDOW).includes('1157077 @42.000000\t210@'),
      "still a fifth, not a small order's fiftieth",
    );
  });

  test('an order is judged by the skill learnt: a held bonus does not make a smith of one who has none', async () => {
    const s = scene();
    await ready(s, 'aos');
    const novice = s.person(1, 'Novice', 30, 30, {});
    const smith = s.person(2, 'Smith', 30, 31, { [skill('Blacksmithy')]: 50 });
    const bods = s.world.services.get('bulk-orders') as unknown as Service;
    const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const being = (m: Mobile): Being => s.scripts.being(m);
    const info = (who: Mobile): boolean =>
      bods.menu(being(who), being(vendor)).some((one) => one.cliloc === 3006152);
    // Fifty points of Blacksmithy from a thing held: what a worn or held bonus adds.
    novice.skillMods.set('a test hammer', { skill: skill('Blacksmithy'), points: 500 });
    assert.ok(being(novice).skill('Blacksmithy') > 0, 'the bonus counts as skill while held');
    assert.equal(info(novice), false, 'no Bulk Order Info for a bonus alone');
    assert.equal(info(smith), true, 'Bulk Order Info for one who learnt it');
  });
});
