import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { TURN_GROUPS, turnOf } from '../scripts/game/housing/_decorator-turns.ts';
import { scene, type Scene } from './support/scene.ts';
import { SIGN, TEST_HOUSE, buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The audit of 3 December, housing: a house traded clears its access list too; neither traded nor pulled down while
 * an auction runs in it, nor traded while it waits to be pulled down; before Age of Shadows a co-owner's strongbox
 * takes one lockdown and no secure; the second piece of elven furniture keeps the first's secure access and storage;
 * from Mondain's Legacy a house decays by stages kept over a restart; the sign's tooltip; placement on flat ground
 * with a clear border, loose things moved off; the moving crate packed on an Endless Journey collapse; and the
 * gargish war hammer's turn.
 * A stone-and-plaster house centred at 40, 40 (its walls 38..42 by 38..42, its sign at 42, 43), owned by the first
 * person.
 */

const CHEST = 0x0e42;
const DAGGER = 0x0f52;
const VASE = 0x0b46;
const DAY = 86_400_000;

interface HouseData {
  coOwners: number[];
  friends: number[];
  bans: number[];
  access: number[];
  public: boolean;
  secures: Record<string, unknown>;
  strongboxes: Record<string, number>;
  builtOn: number;
  lastRefreshed: number;
  stage?: number;
  nextStageAt?: number;
}

interface Houses {
  build(by: Being, multi: number, name: string): { ok: boolean; text: string } | undefined;
  signTooltip(sign: Thing): { cliloc: number; args?: string }[];
  dropInCrate(house: number, thing: Thing): void;
}

async function town(era?: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const multis = buildMultiFiles();
  s.world.multis = MultiData.parse(multis.index, multis.data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.world.traits = ((traits) => (graphic: number) =>
    graphic === CHEST ? { layer: 0, container: true, stackable: false } : traits(graphic))(
    s.world.traits.bind(s.world),
  );
  const being = (who: Mobile): Being => s.scripts.being(who);
  const owner = s.person(1, 'Owner', 40, 46);
  /** Has someone place a deed's house, aimed at a spot: what they were last told. */
  const placeDeed = (who: Mobile, at: { x: number; y: number }): number | undefined => {
    const deed = being(who).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(who, s.world.items.get(deed.serial)!);
    s.pick(who, at);
    return s.clilocs(who).at(-1);
  };
  placeDeed(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const sign = [...s.world.items.all()].find(
    (item) => item.itemId === SIGN && item.place.kind === 'world',
  )!;
  const key = `house:${house.serial}`;
  const kept = (serial = house.serial): HouseData =>
    s.world.scriptData.get('houses')?.get(`house:${serial}`) as HouseData;
  const edit = (change: Partial<HouseData>, serial = house.serial): void =>
    s.world.setScriptData('houses', `house:${serial}`, { ...kept(serial), ...change });
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const sent = (who: Mobile) => {
    const packet = [...s.packets(who, 0xb0), ...s.packets(who, 0xdd)].at(-1);
    assert.ok(packet, `${who.name} has been sent no window`);
    return readGump(packet);
  };
  const press = (who: Mobile, button: number, switches: number[] = []): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    answerGump(who, serial, open.typeId, { button, switches, text: new Map() });
  };
  const useSign = (who: Mobile): void => {
    s.world.relocate(who, { map: 0, x: 42, y: 44, z: 0 });
    s.scripts.use(who, sign);
  };
  const houses = () => s.world.services.get('houses') as unknown as Houses;
  return {
    s,
    owner,
    house,
    sign,
    key,
    kept,
    edit,
    settle,
    sent,
    press,
    useSign,
    being,
    placeDeed,
    houses,
  };
}

/** A second house for the owner, built after the first: from Age of Shadows the first, no longer their newest, decays. */
function secondHouse(t: Awaited<ReturnType<typeof town>>): number {
  const { s, owner, being, houses, edit } = t;
  const at = { x: owner.x, y: owner.y };
  s.world.relocate(owner, { map: 0, x: 20, y: 56, z: 0 });
  assert.equal(houses().build(being(owner), TEST_HOUSE, 'New')?.ok, true);
  s.world.relocate(owner, { map: 0, ...at, z: 0 });
  edit({ builtOn: Date.now() - 10 * DAY });
  return [...s.world.houses.values()].find((one) => one.name === 'New')!.serial;
}

/** Stands in for the auction safes: whether a house has an auction running, by the test's say. */
function auctions(s: Scene, running: boolean): void {
  s.world.services.set('auction-safe', { activeIn: () => running } as never);
}

describe('housing fixes of the 3 December audit', () => {
  test('a house traded clears its access list with its other lists', async () => {
    const { s, owner, kept, edit, settle, press, useSign } = await town();
    const taker = s.person(2, 'Taker', 43, 44);
    edit({ access: [77], friends: [78] });
    useSign(owner);
    press(owner, 14); // Transfer ownership of the house
    s.pick(owner, taker);
    await settle();
    press(taker, 1); // Okay
    await settle();
    assert.equal(s.clilocs(owner).at(-1), 501338, 'You have transferred ownership of the house.');
    assert.deepEqual([kept().access, kept().friends], [[], []]);
  });

  test('a house with an auction running is neither traded nor pulled down; one waiting to be pulled down is not traded', async () => {
    const { s, owner, house, edit, settle, press, useSign } = await town();
    const taker = s.person(2, 'Taker', 43, 44);
    auctions(s, true);
    useSign(owner);
    press(owner, 14); // Transfer ownership of the house
    assert.equal(s.clilocs(owner).at(-1), 1156453, 'auction safes locked down');
    assert.equal(owner.targetRequest, undefined, 'not asked whom to');
    useSign(owner);
    press(owner, 15); // Demolish house
    await settle();
    assert.equal(s.clilocs(owner).at(-1), 1156453);
    assert.ok(s.world.houses.has(house.serial));
    // An auction begun while the offer stood: the trade does not take place.
    auctions(s, false);
    useSign(owner);
    press(owner, 14);
    s.pick(owner, taker);
    await settle();
    auctions(s, true);
    press(taker, 1);
    await settle();
    assert.equal(s.clilocs(owner).at(-1), 1156453);
    assert.equal(house.owner, owner.serial);
    // Worn away while the offer stood, standing only for a vendor rented out in it: marked for demolition, and not
    // traded. (Its owner at the sign refreshes it, so only a house its owner has not come to is seen so.)
    auctions(s, false);
    useSign(owner);
    press(owner, 14);
    s.pick(owner, taker);
    await settle();
    edit({ lastRefreshed: Date.now() - 6 * DAY });
    s.world.services.set('player-vendors', {
      rentedIn: () => true,
      inventoriesIn: () => 0,
    } as never);
    press(taker, 1);
    await settle();
    assert.equal(s.clilocs(owner).at(-1), 1005321, 'marked for demolition');
    assert.equal(house.owner, owner.serial);
  });

  test("before Age of Shadows a co-owner's strongbox takes one lockdown and no secure; a secure chest 125 and one", async () => {
    const { s, owner, edit, sent, useSign } = await town();
    const partner = s.person(2, 'Partner', 39, 39);
    edit({ coOwners: [partner.serial] });
    s.say(partner, 'I wish to place a strongbox');
    assert.equal(s.clilocs(partner).at(-1), 502111, 'You place a strongbox.');
    const counts = (): string[] => {
      useSign(owner);
      // Lockdowns, the most, secures, the most.
      return sent(owner).lines.slice(3, 7);
    };
    assert.deepEqual(counts(), ['1', '425', '0', '3']);
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 41, y: 41, z: 0 });
    s.say(owner, 'I wish to secure this');
    s.pick(owner, chest);
    assert.deepEqual(counts(), ['126', '425', '1', '3']);
  });

  test('the second piece of elven furniture opens and fills the first only as far as the first may be', async () => {
    const { s, owner, house, edit, settle, press, being } = await town('ml');
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const deed = being(owner).give('elven dresser deed south', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 39 });
    const lying = (graphic: number): ItemRecord =>
      [...s.world.items.all()].find(
        (item) => item.itemId === graphic && item.place.kind === 'world',
      )!;
    const holder = lying(0x30e6);
    const other = lying(0x30e5);
    assert.ok(holder && other, 'both pieces stand');
    s.say(owner, 'I wish to secure this');
    s.pick(owner, holder);
    await settle();
    press(owner, 1); // Owner Only
    const friend = s.person(2, 'Friend', 40, 41);
    edit({ friends: [friend.serial] });
    const opened = (who: Mobile): number => s.packets(who, 0x24).length;
    s.scripts.use(friend, other);
    s.scripts.use(friend, holder);
    assert.equal(opened(friend), 0, 'a friend opens neither piece of what is secure to its owner');
    assert.ok(s.clilocs(friend).length > 0, 'and is told why');
    s.scripts.use(owner, other);
    assert.equal(opened(owner), 1, 'its owner opens it from its other piece');
    // Storage: a secure chest filled to the house's last place (the dresser holds no more than 125 of its own).
    const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 41, y: 41, z: 0 });
    s.say(owner, 'I wish to secure this');
    s.pick(owner, chest);
    await settle();
    press(owner, 1); // Owner Only
    const left = (
      s.world.services.get('houses') as unknown as { storageLeft(house: number): number }
    ).storageLeft(house.serial);
    assert.ok(left > 0);
    for (let i = 0; i < left; i++)
      s.world.items.create(DAGGER, { kind: 'container', parent: chest.serial, x: 1, y: 1 });
    const dagger = s.give(owner, DAGGER);
    lift(s.world, owner, dagger.serial, 1);
    drop(s.world, owner, dagger.serial, 0, 0, 0, other.serial);
    assert.notEqual(
      s.world.items.get(dagger.serial)?.place.kind === 'container' &&
        (s.world.items.get(dagger.serial)!.place as { parent: number }).parent,
      holder.serial,
      'not into the dresser by its other piece',
    );
    assert.equal(s.clilocs(owner).at(-1), 1061839, 'past the secure storage limit');
  });

  test("from Mondain's Legacy a house decays by stages of random length, kept over a restart; before, by its time", async () => {
    const t = await town('ml');
    secondHouse(t);
    t.edit({ lastRefreshed: Date.now() - 1 * DAY });
    t.s.clock.advance(61_000);
    const now = (): number => t.s.loop.now() / 1000;
    let data = t.kept();
    assert.equal(data.stage, 1, 'slightly worn, as its time would have it');
    const left = data.nextStageAt! - now();
    assert.ok(
      left >= 24 * 3600 - 61 && left <= 48 * 3600,
      `a day to two left (${left / 3600} hours)`,
    );
    // Not yet due: no further.
    t.s.clock.advance(61_000);
    assert.equal(t.kept().stage, 1);
    // Due: on to the next, whatever the time since it was refreshed says.
    t.edit({ nextStageAt: now() - 1 });
    t.s.clock.advance(61_000);
    data = t.kept();
    assert.equal(data.stage, 2, 'somewhat worn');
    assert.ok(data.nextStageAt! > now());
    assert.deepEqual(
      t.houses().signTooltip(t.s.scripts.thing(t.sign)).at(-1),
      { cliloc: 1062028, args: '#1043012' },
      'This structure is somewhat worn.',
    );
    // Over a restart its stage and when the next comes are as they were.
    const at = data.nextStageAt;
    const s2 = t.s.restart();
    s2.world.tileData = t.s.world.tileData;
    s2.world.map(0).tiles = t.s.world.map(0).tiles;
    s2.world.multis = t.s.world.multis;
    s2.scripts.attach({ houses: new HouseSystem(s2.world, s2.loop) });
    await s2.scripts.load(null);
    assert.deepEqual(s2.scripts.errors, []);
    s2.clock.advance(61_000);
    const again = s2.world.scriptData.get('houses')?.get(t.key) as HouseData;
    assert.deepEqual([again.stage, again.nextStageAt], [2, at]);
    // Refreshed by its owner, it starts again like new.
    const owner = s2.enter(t.owner.serial);
    s2.world.relocate(owner, { map: 0, x: 42, y: 44, z: 0 });
    const sign = s2.world.items.get(t.sign.serial)!;
    s2.scripts.use(owner, sign);
    const refreshed = s2.world.scriptData.get('houses')?.get(t.key) as HouseData;
    assert.deepEqual([refreshed.stage, refreshed.nextStageAt], [undefined, undefined]);

    // Before Mondain's Legacy: no stages, the wear its time.
    const aos = await town('se');
    secondHouse(aos);
    aos.edit({ lastRefreshed: Date.now() - 2 * DAY });
    aos.s.clock.advance(61_000);
    assert.deepEqual([aos.kept().stage, aos.kept().nextStageAt], [undefined, undefined]);
    assert.deepEqual(
      aos.houses().signTooltip(aos.s.scripts.thing(aos.sign)).at(-1),
      { cliloc: 1062028, args: '#1043012' },
      'two days of five: somewhat worn',
    );
  });

  test("from Age of Shadows the sign's tooltip tells the house's name, owner, publicity and condition", async () => {
    const { s, sign, edit, houses } = await town('aos');
    const lines = () => houses().signTooltip(s.scripts.thing(sign));
    // Its owner's only house is refreshed of itself: no condition.
    assert.deepEqual(lines(), [
      { cliloc: 1061639, args: 'An Unnamed House' },
      { cliloc: 1061640, args: 'Owner' },
      { cliloc: 1061642 },
    ]);
    edit({ public: true });
    assert.equal(lines()[2]?.cliloc, 1061641, 'This House is Open to the Public');
  });

  test('a house is placed on flat ground with a clear border, and what lies loose where it goes is put outside', async () => {
    // Ground four high under one corner (41, 10): refused.
    const { s, placeDeed } = await town();
    const builder = s.person(2, 'Builder', 40, 16);
    assert.equal(placeDeed(builder, { x: 40, y: 15 }), 1043287, 'not on a slope');
    // A wall of the map's (x 20, y 30..38) just beside its west wall: refused; a tile further east, built.
    s.world.relocate(builder, { map: 0, x: 23, y: 40, z: 0 });
    const before = s.world.houses.size;
    assert.equal(placeDeed(builder, { x: 23, y: 38 }), 1043287, 'the wall borders it');
    assert.equal(s.world.houses.size, before);
    // A vase lying where the next house goes is put outside it.
    const vase = s.world.items.create(VASE, { kind: 'world', map: 0, x: 24, y: 34, z: 0 });
    s.world.relocate(builder, { map: 0, x: 24, y: 40, z: 0 });
    placeDeed(builder, { x: 24, y: 38 });
    assert.equal(s.world.houses.size, before + 1, 'built a tile further east');
    const moved = s.world.items.get(vase.serial)!;
    assert.ok(moved.place.kind === 'world');
    assert.deepEqual([moved.place.x, moved.place.y], [26, 38], 'below its sign');
  });

  test('a moving crate is packed with what else the house held when it collapses in Endless Journey', async () => {
    const t = await town('ej');
    secondHouse(t);
    const vase = t.s.world.items.create(VASE, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    t.houses().dropInCrate(t.house.serial, t.s.scripts.thing(vase));
    t.edit({ lastRefreshed: Date.now() - 6 * DAY });
    t.s.clock.advance(61_000);
    assert.equal(t.s.world.houses.has(t.house.serial), false, 'it fell');
    let top = t.s.world.items.get(vase.serial);
    assert.ok(top, 'the vase is kept');
    while (top && top.place.kind === 'container') top = t.s.world.items.get(top.place.parent);
    assert.ok(
      top?.data?.props?.['collapseBarrel'] !== undefined,
      'in a barrel of the fallen house, not left outside its fence',
    );
  });

  test("the gargish war hammer's two facings turn to each other", () => {
    assert.ok(TURN_GROUPS.some((group) => group.join() === [0x48c0, 0x48c1].join()));
    assert.equal(turnOf(0x48c0), 0x48c1);
    assert.equal(turnOf(0x48c1), 0x48c0);
  });
});
