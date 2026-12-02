import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('turn-in-windows');

/**
 * The windows of the artifact turn-ins, as a player is shown them and
 * answers them: the Sorcerer's Dungeon's Researcher, Carey of the Treasures
 * of Doom and the Treasures of Khaldun's Researcher (each one's turn-in, its
 * rewards and the claim asked), the rings' skill and its question, Doom's
 * stories, manuscript and sign, the Serpent's Jawbone, the Lead
 * Investigator, and the mysterious wisp's shop in Despise. Each is held to
 * the golden `goldens/windows/turn-in-windows.txt`.
 */

type Service = Record<string, (...args: never[]) => unknown>;

async function world() {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  for (const name of ['sorcerers-dungeon', 'treasures-of-doom', 'treasures-of-khaldun'])
    s.scripts.setSetting(`system:${name}`, 'running', 'on');
  s.clock.advance(4000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T = Service>(name: string): T => s.world.services.get(name) as unknown as T;
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    s.answer(m, serial, open.typeId, button);
  };
  /** Two people side by side on a facet: the player, and one standing in for the trader. */
  const pair = (map: number): [Mobile, Mobile] => {
    const p = s.person(1, 'Hero', 10, 10);
    const trader = s.person(2, 'Trader', 11, 10);
    s.world.relocate(p, { map, x: 100, y: 100, z: 0 });
    s.world.relocate(trader, { map, x: 101, y: 100, z: 0 });
    return [p, trader];
  };
  /** Things in the pack bearing a crest, as the turn-ins take them. */
  const crested = (m: Mobile, crest: string, count: number): Thing[] =>
    Array.from({ length: count }, (_, i) => {
      const made = being(m).give(i === 0 ? 'longsword' : 'gold ring', 1)!;
      made.set('crest', crest);
      return made;
    });
  const settle = (): Promise<void> => new Promise((done) => setImmediate(done));
  return { s, being, service, press, pair, crested, settle };
}

describe('the turn-ins: what is turned in, the rewards and the claim', () => {
  for (const [name, crest, map, title] of [
    ['sorcerers-dungeon', 'enchanted origin', 2, "the Sorcerer's Dungeon's Researcher"],
    ['treasures-of-doom', 'doom', 3, 'Carey'],
    ['treasures-of-khaldun', 'cult', 1, "Khaldun's Researcher"],
  ] as const)
    test(`${title}: two to turn in, one turned in, the other left; the rewards, one claimed`, async () => {
      const w = await world();
      const [p, trader] = w.pair(map);
      const [first, second] = w.crested(p, crest, 2);
      const service = w.service<{
        turnIn(by: Being, who: Being): void;
        showRewards(by: Being, who: Being): void;
        staff(action: string, body: Record<string, unknown>): unknown;
        describe(saved: Readonly<Record<string, unknown>>): { points: number };
      }>(name);
      service.turnIn(w.being(trader), w.being(p));
      w.press(p, 1);
      assert.equal(first!.exists, false);
      assert.equal(second!.exists, true);
      assert.equal(service.describe(w.being(p).saved).points, 1);
      // The window again with the other: closed, it is kept.
      w.press(p, 0);
      assert.equal(second!.exists, true);
      service.staff('points', { serial: p.serial, points: 60 });
      service.showRewards(w.being(trader), w.being(p));
      // The fourth reward, then yes.
      w.press(p, 4);
      await w.settle();
      w.press(p, 1);
      await w.settle();
      assert.ok(service.describe(w.being(p).saved).points < 60, 'a reward claimed');
    });

  test("Doom's ring: a skill chosen, and asked if they are sure", async () => {
    const w = await world();
    const [p] = w.pair(3);
    const doom = w.service<{
      staff(action: string, body: Record<string, unknown>): unknown;
      useRing(ring: Thing, by: Being): void;
    }>('treasures-of-doom');
    doom.staff('reward', { serial: p.serial, key: 'sterling silver ring' });
    const ring = w
      .being(p)
      .pack!.contents()
      .find((one) => one.kind === 'sterling silver ring')!;
    doom.useRing(ring, w.being(p));
    await w.settle();
    w.press(p, 4);
    await w.settle();
    w.press(p, 1);
    await w.settle();
    assert.equal(ring.data['ringSkill'], 'Swordsmanship');
  });
});

describe('the classic windows of the turn-ins', () => {
  test("Doom: Elizabeth's and Owain's stories, a prophetic manuscript, and the sign as it is and revealed", async () => {
    const w = await world();
    const [p] = w.pair(3);
    const doom = w.service<{
      story(who: Being, name: 'elizabeth' | 'owain'): void;
      readManuscript(manuscript: Thing, by: Being): void;
      useSign(sign: Thing, by: Being): void;
      reveal(by: Being, at: { x: number; y: number }, range: number): number;
    }>('treasures-of-doom');
    doom.story(w.being(p), 'elizabeth');
    doom.story(w.being(p), 'owain');
    const manuscript = w.being(p).give('prophetic manuscript', 1)!;
    manuscript.set('index', 2);
    doom.readManuscript(manuscript, w.being(p));
    const sign = [...w.s.world.items.all()]
      .map((item) => w.s.scripts.thing(item))
      .find((one) => one.kind === 'doom sign')!;
    assert.ok(sign, 'the sign is placed');
    w.s.world.relocate(p, { map: 3, x: sign.spot!.x + 1, y: sign.spot!.y, z: 0 });
    doom.useSign(sign, w.being(p));
    withLuck(0, () => doom.reveal(w.being(p), sign.spot!, 3));
    doom.useSign(sign, w.being(p));
  });

  test('Khaldun: the Lead Investigator tells a detective what is known', async () => {
    const w = await world();
    const [p, investigator] = w.pair(1);
    const credential = w.being(p).give('rbg detective credential', 1)!;
    assert.ok(w.being(p).putOn(credential, 10));
    w.service<{ investigate(investigator: Being, by: Being): void }>(
      'treasures-of-khaldun',
    ).investigate(w.being(investigator), w.being(p));
    assert.ok(p.gumps.size > 0, 'the investigator speaks');
  });

  test("the Serpent's Jawbone, locked down in a house: where it carries its user", async () => {
    const s = scene();
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const ilshenar = DEFAULT_MAPS.find((map) => map.id === 2)!;
    s.world.maps.set(2, { ...ilshenar, tiles: undefined });
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra('tol', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const owner = s.person(1, 'Owner', 40, 46);
    const being = (mobile: Mobile): Being => s.scripts.being(mobile);
    const deed = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, { map: 0, x: 40, y: 41, z: owner.z });
    const jawbone = being(owner).give('serpents jawbone', 1)!;
    jawbone.place({ map: 0, x: 40, y: 40, z: owner.z });
    jawbone.set('lockedDown', owner.serial);
    (
      s.world.services.get('sorcerers-dungeon') as unknown as {
        useJawbone(jawbone: Thing, by: Being): void;
      }
    ).useJawbone(jawbone, being(owner));
    const [serial, open] = [...owner.gumps.entries()].at(-1)!;
    s.answer(owner, serial, open.typeId, 1);
    assert.equal(owner.map, 2);
  });
});

describe("Despise: the mysterious wisp's shop", () => {
  test('its wares, each with its price and properties; one bought', async () => {
    const s = scene();
    const trammel = DEFAULT_MAPS.find((map) => map.id === 1)!;
    s.world.maps.set(1, { ...trammel, tiles: undefined });
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(100);
    const p = s.person(1, 'Hero', 10, 10);
    const wisp = s.person(2, 'Wisp', 11, 10);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const despise = s.world.services.get('despise') as unknown as {
      generate(): void;
      stock(): Thing[];
      showShop(wisp: Being, by: Being): void;
    };
    withLuck(0.5, () => despise.generate());
    assert.ok(despise.stock().length > 0, 'wares');
    being(p).save('despiseCrystals', 100_000);
    withLuck(0.5, () => despise.showShop(being(wisp), being(p)));
    const ware = despise.stock()[0]!;
    const [serial, open] = [...p.gumps.entries()].at(-1)!;
    s.answer(p, serial, open.typeId, 1);
    assert.ok(ware.isWithin(being(p).pack!), 'the first ware bought');
  });
});
