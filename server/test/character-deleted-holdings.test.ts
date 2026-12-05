import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { bestiary } from './support/game.ts';
import { scene, type Scene } from './support/scene.ts';
import { SIGN, TEST_HOUSE, buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * What a deleted character leaves (its houses, ships and pets), and the panel's demolish and Clear an area,
 * which go through the housing script's clean-up and leave alone what is players' and houses'.
 * The house is a stone-and-plaster house centred at 40, 40 (inside 39..41 by 39..41, its sign at 42, 43),
 * owned by the first person.
 */

const VASE = 0x0b46;
const DAGGER = 0x0f52;
const FORGE = 0x0fb1;
const DAY = 86_400_000;
const PACK_HORSE = (await bestiary()).filter((kind) => kind.key === 'packhorse');

interface HouseData {
  coOwners: number[];
  friends: number[];
  keyValue?: number;
  crate?: number;
  lockdowns: Record<string, number>;
  ownerGone?: number;
}

interface Houses {
  dropInCrate(house: number, thing: Thing): void;
  signTooltip(sign: Thing): { cliloc: number; args?: string }[];
}

/** A character kept by the world but not in the game, as one who has logged out is. */
function offline(s: Scene, serial: number, name: string): void {
  s.world.addCharacter({
    serial,
    name,
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x: 10,
    y: 10,
    z: 0,
    direction: 0,
    str: 50,
    dex: 50,
    int: 50,
    skills: {},
  });
}

/** Deletes a character as the game's character list does: out of the game, then deleted. */
function deleteCharacter(s: Scene, who: Mobile): void {
  if (s.world.mobiles.has(who.serial)) {
    s.world.remove(who);
    s.world.events.emit('player.leave', { serial: who.serial, name: who.name });
  }
  s.world.deleteCharacter(who.serial);
}

/** A town with the owner's house; `accounts` says which characters share an account (each alone where not said). */
async function town(era: EraKey, accounts: Record<string, number[]> = {}) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  const real = MultiData.parse(index, data);
  // Ships take the test building's shape, as the boats tests have them.
  s.world.multis = {
    get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
  } as unknown as MultiData;
  s.world.setEra(era, { by: 'a test', backup: null });
  const core = new HouseSystem(s.world, s.loop);
  s.scripts.attach({ houses: core });
  const accountOf = (serial: number): string =>
    Object.entries(accounts).find(([, serials]) => serials.includes(serial))?.[0] ??
    `account${serial}`;
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf,
      accounts: (name: string) =>
        (accounts[name] ?? [Number(name.replace('account', ''))]).filter((serial) =>
          s.world.characters.has(serial),
        ),
    },
  } as never);
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (who: Mobile): Being => s.scripts.being(who);
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()].find((one) => one.multiId === TEST_HOUSE)!;
  assert.ok(house, 'the house stands');
  const sign = [...s.world.items.all()].find(
    (item) => item.itemId === SIGN && item.place.kind === 'world',
  )!;
  const kept = (): HouseData =>
    s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as HouseData;
  const edit = (change: Partial<HouseData>): void =>
    s.world.setScriptData('houses', `house:${house.serial}`, { ...kept(), ...change });
  /** A vase locked down by the owner inside the house, at 41, 40. */
  const lockedVase = (): ItemRecord => {
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const vase = s.world.items.create(VASE, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, vase);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
    assert.equal(vase.fixed, true);
    return vase;
  };
  const houses = () => s.world.services.get('houses') as unknown as Houses;
  return { s, core, being, owner, house, sign, kept, edit, lockedVase, houses };
}

/** The panel's actions, over a scene's world. */
function panel(s: Scene, houses: HouseSystem) {
  return buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      houses,
      accounts: undefined,
      sessions: new Map(),
    } as never,
    store: undefined as never,
    settings: undefined as never,
    metrics: undefined as never,
    audit: undefined as never,
    access: undefined as never,
    webhooks: undefined as never,
    startedAt: Date.now(),
    endSessionsOf: () => undefined,
    shutdown: undefined,
  }).actions;
}

describe('a deleted character’s houses', () => {
  test('pass to another character of the same account, the lists and things as they were', async () => {
    const t = await town('aos', { pair: [1, 2] });
    offline(t.s, 2, 'Heir');
    const vase = t.lockedVase();
    deleteCharacter(t.s, t.owner);
    assert.equal(t.house.owner, 2, "the heir's now");
    assert.equal(t.kept().ownerGone, undefined, 'not condemned');
    assert.equal(vase.fixed, true, 'what was locked down stays so');
  });

  test('before Age of Shadows the heir away from the game finds new keys in their bank', async () => {
    const t = await town('lbr', { pair: [1, 2] });
    offline(t.s, 2, 'Heir');
    const before = t.kept().keyValue;
    assert.ok(before !== undefined, 'a locked house');
    deleteCharacter(t.s, t.owner);
    assert.equal(t.house.owner, 2);
    const value = t.kept().keyValue;
    assert.ok(value !== undefined && value !== before, 'new locks');
    const bank = t.s.scripts.engine.bankBoxOf(2)!;
    const keys = bank
      .contents()
      .filter((thing) => thing.kind === 'house key' && thing.data['keyValue'] === value);
    assert.equal(keys.length, 2, 'both keys in the bank');
  });

  test('with no heir but co-owners, it stands condemned, nothing refreshes it, and it falls in its time', async () => {
    const t = await town('aos');
    const co = t.s.person(3, 'Co', 40, 47);
    t.edit({ coOwners: [co.serial], friends: [] });
    const vase = t.lockedVase();
    deleteCharacter(t.s, t.owner);
    assert.ok(t.s.world.houses.has(t.house.serial), 'it still stands');
    assert.ok(t.kept().ownerGone !== undefined, 'condemned');
    assert.deepEqual(t.kept().coOwners, [co.serial], 'its co-owners keep their place');
    // The sign says it is decaying (its condition), as an ageless house's would not.
    t.s.clock.advance(61_000);
    const lines = t.houses().signTooltip(t.s.scripts.thing(t.sign));
    assert.equal(lines.at(-1)?.cliloc, 1062028, 'its condition is shown: it decays');
    // A co-owner using its door does not refresh it.
    const kept = t.kept().ownerGone!;
    t.s.world.relocate(co, { x: 40, y: 43, z: 0 });
    t.s.scripts.use(co, t.sign);
    assert.equal(t.kept().ownerGone, kept);
    // Five days on (its time moved back, as these tests do), it falls, what was locked down left loose.
    t.edit({ ownerGone: Date.now() - 6 * DAY });
    t.s.clock.advance(61_000);
    assert.equal(t.s.world.houses.has(t.house.serial), false, 'it fell');
    assert.ok(!vase.fixed, 'the vase is loose');
  });

  test('with nobody to take it, it is pulled down at once; and whoever is deleted leaves the lists of other houses', async () => {
    const t = await town('ml');
    const vase = t.lockedVase();
    const friend = t.s.person(4, 'Friend', 40, 47);
    t.edit({ friends: [friend.serial] });
    deleteCharacter(t.s, friend);
    assert.deepEqual(t.kept().friends, [], 'off the friends list');
    assert.ok(t.s.world.houses.has(t.house.serial), 'the house stands for its owner');
    deleteCharacter(t.s, t.owner);
    assert.equal(t.s.world.houses.has(t.house.serial), false, 'pulled down');
    assert.ok(!vase.fixed, 'the vase is loose');
    assert.equal(t.s.world.scriptData.get('houses')?.get(`house:${t.house.serial}`), undefined);
  });
});

describe('a deleted character’s ships', () => {
  test('are abandoned and go down five minutes later; staff deleting the owner leaves none adrift', async () => {
    const s = scene();
    const { index, data: files } = buildMultiFiles();
    const real = MultiData.parse(index, files);
    s.world.multis = {
      get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
    } as unknown as MultiData;
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const captain = s.person(5, 'Captain', 40, 50);
    const deed = s.scripts.being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 40, y: 40 });
    const ship = [...s.world.houses.values()][0]!;
    assert.ok(ship, 'the ship is on the water');
    const data = () =>
      s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as
        { abandoned?: number } | undefined;
    deleteCharacter(s, captain);
    assert.ok(data()?.abandoned !== undefined, 'abandoned');
    assert.ok(s.world.houses.has(ship.serial), 'still afloat for now');
    s.clock.advance(5 * 60_000 + 1000);
    assert.equal(s.world.houses.has(ship.serial), false, 'gone down');
    assert.equal(data(), undefined);
  });
});

describe('a deleted master’s pets', () => {
  test('before Samurai Empire a pet in the world is let go, its pack left on the ground; a bonded ghost is gone', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    for (const kind of PACK_HORSE) s.scripts.builtin(kind);
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('packhorse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const dog = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    s.pets().adopt(s.scripts.being(dog), s.scripts.being(master));
    const pack = s.world.items.equippedOn(horse.serial, 21)!;
    const dagger = s.world.items.create(DAGGER, {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    });
    // The dog a bonded ghost.
    const service = s.scripts.being(dog).data['service'] as { bonded?: boolean };
    service.bonded = true;
    s.scripts.being(dog).data['service'] = service;
    (
      s.scripts.being(dog) as unknown as { setHits(n: number): void; setDead(d: boolean): void }
    ).setHits(0);
    (s.scripts.being(dog) as unknown as { setDead(d: boolean): void }).setDead(true);
    deleteCharacter(s, master);
    assert.equal(horse.npc?.master, undefined, 'the horse is its own');
    assert.equal(s.scripts.being(horse).data['service'], undefined);
    assert.equal(dagger.place.kind, 'world', 'what it carried is on the ground');
    assert.equal(s.world.mobiles.has(dog.serial), false, 'the ghost is gone');
    assert.ok(
      s.events.some((e) => e.type === 'pet.released' && e.data['why'] === 'master deleted'),
    );
  });

  test('from Samurai Empire the pets stabled as their master left are gone with their packs', async () => {
    const s = scene();
    s.world.setEra('se', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    const stalls = () =>
      (s.world.scriptData.get('pets')?.get('stalls') ?? {}) as Record<string, { owner: number }>;
    s.world.remove(master);
    s.world.events.emit('player.leave', { serial: master.serial, name: master.name });
    assert.equal(Object.values(stalls()).filter((one) => one.owner === 1).length, 1, 'stabled');
    s.world.deleteCharacter(master.serial);
    assert.deepEqual(stalls(), {}, 'nothing left in the stalls for nobody');
  });

  test('as the server starts, the pets of a master deleted while it was down are let go', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    // Deleted as the scripts did not hear of it: the record taken away by hand.
    s.world.remove(master);
    const records = s.world.characters as Map<number, unknown>;
    records.delete(master.serial);
    s.world.changes.characterDeleted(master.serial);
    const after = s.restart();
    await after.scripts.load(null);
    const again = after.world.mobiles.get(horse.serial);
    assert.ok(again, 'the horse is kept');
    assert.equal(again.npc?.master, undefined, 'and its own');
  });

  test('as the server starts, the pets of a master whose record could not be read stay theirs', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    s.world.remove(master);
    const after = s.restart();
    // Left out as the world loaded, as an unreadable row is (storage/sqlite-store.ts): not deleted.
    (after.world.characters as Map<number, unknown>).delete(master.serial);
    after.world.charactersLeftOut.add(master.serial);
    await after.scripts.load(null);
    assert.equal(after.world.mobiles.get(horse.serial)?.npc?.master, master.serial);
  });
});

describe("the panel's demolish", () => {
  test("goes through the housing script's clean-up: lockdowns loose, add-ons deeds, the crate's goods reachable, its record gone", async () => {
    const t = await town('aos');
    const vase = t.lockedVase();
    t.s.world.relocate(t.owner, { x: 40, y: 40, z: 0 });
    const forgeDeed = t.being(t.owner).give('small forge deed', 1)!;
    t.s.scripts.use(t.owner, t.s.world.items.get(forgeDeed.serial)!);
    t.s.pick(t.owner, { x: 40, y: 39 });
    assert.ok(
      [...t.s.world.items.all()].some((item) => item.itemId === FORGE),
      'the forge stands',
    );
    const crated = t.s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 20, y: 20, z: 0 });
    t.houses().dropInCrate(t.house.serial, t.s.scripts.thing(crated));
    const crate = t.s.world.items.get(t.kept().crate!)!;
    assert.equal(t.s.scripts.thing(crate).hidden, true, 'the crate is out of sight');
    const stranger = t.s.person(9, 'Stranger', 20, 20);
    assert.ok(
      t.s.world.forbidden?.('lift', stranger, crated),
      'only the owner takes from the crate',
    );
    const said = await panel(t.s, t.core)['/api/houses/demolish']!.run(
      { serial: t.house.serial },
      'boss',
    );
    assert.match(String(said), /was demolished.*moving crate/);
    assert.equal(t.s.world.houses.has(t.house.serial), false);
    assert.ok(!vase.fixed, 'the vase is loose');
    assert.equal(t.s.scripts.thing(vase).data['lockedDown'], undefined);
    assert.ok(
      [...t.s.world.items.all()].some(
        (item) => item.data?.kind === 'small forge deed' && item.place.kind === 'world',
      ),
      'the forge is its deed again',
    );
    assert.ok(!crate.fixed, 'the crate is loose');
    assert.equal(t.s.scripts.thing(crate).hidden, false, 'and seen');
    const box =
      crated.place.kind === 'container' ? t.s.world.items.get(crated.place.parent) : undefined;
    assert.ok(box, 'the dagger is in its packing box');
    assert.ok(!box.fixed, 'which is loose');
    assert.equal(t.s.scripts.thing(box).data['movingCrate'], undefined, 'and nobody’s house’s');
    assert.equal(
      t.s.world.forbidden?.('lift', stranger, crated),
      undefined,
      'anyone may take the dagger',
    );
    assert.equal(t.s.world.scriptData.get('houses')?.get(`house:${t.house.serial}`), undefined);
  });

  test('is refused, with why, as the owner would be: contract vendors rented out in it', async () => {
    const t = await town('aos');
    t.s.world.services.set('player-vendors', {
      rentedIn: () => true,
      inventoriesIn: () => 0,
    } as never);
    await assert.rejects(
      async () =>
        panel(t.s, t.core)['/api/houses/demolish']!.run({ serial: t.house.serial }, 'boss'),
      (error: { status?: number; message?: string }) =>
        error.status === 409 && /contract vendors/.test(error.message ?? ''),
    );
    assert.ok(t.s.world.houses.has(t.house.serial), 'it stands');
  });
});

describe("the panel's Clear an area", () => {
  test("leaves players' pets and what is a house's, and says so; takes wild creatures and loose things", async () => {
    const t = await town('aos');
    const vase = t.lockedVase();
    const crated = t.s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 40, y: 50, z: 0 });
    t.houses().dropInCrate(t.house.serial, t.s.scripts.thing(crated));
    const crate = t.s.world.items.get(t.kept().crate!)!;
    t.s.world.relocate(t.owner, { x: 40, y: 50, z: 0 });
    const pet = t.s.npcs.spawn('horse', { map: 0, x: 41, y: 50, z: 0 }, 0)!;
    t.s.pets().adopt(t.s.scripts.being(pet), t.s.scripts.being(t.owner));
    const wild = t.s.npcs.spawn('rabbit', { map: 0, x: 42, y: 50, z: 0 }, 0)!;
    const litter = t.s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 43, y: 50, z: 0 });
    const said = await panel(t.s, t.core)['/api/world/clear']!.run(
      { x: 40, y: 45, range: 10 },
      'boss',
    );
    assert.match(String(said), /^Removed 1 creatures and 1 items/);
    assert.match(String(said), /Left 1 creature of players .* and \d+ things of houses/);
    assert.ok(t.s.world.mobiles.has(pet.serial), 'the pet stays');
    assert.equal(t.s.world.mobiles.has(wild.serial), false, 'the rabbit is gone');
    assert.equal(t.s.world.items.get(litter.serial), undefined, 'the litter is gone');
    assert.ok(t.s.world.items.get(vase.serial), 'the locked-down vase stays');
    assert.ok(t.s.world.items.get(crate.serial), 'the moving crate stays');
    assert.ok(t.s.world.items.get(t.sign.serial), 'the sign stays');
  });
});

describe('the [clear command', () => {
  test("leaves players' pets and what is a house's, as the panel's Clear an area does", async () => {
    const t = await town('aos');
    const vase = t.lockedVase();
    const crated = t.s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 40, y: 50, z: 0 });
    t.houses().dropInCrate(t.house.serial, t.s.scripts.thing(crated));
    const crate = t.s.world.items.get(t.kept().crate!)!;
    t.s.world.relocate(t.owner, { x: 40, y: 50, z: 0 });
    const pet = t.s.npcs.spawn('horse', { map: 0, x: 41, y: 50, z: 0 }, 0)!;
    t.s.pets().adopt(t.s.scripts.being(pet), t.s.scripts.being(t.owner));
    const wild = t.s.npcs.spawn('rabbit', { map: 0, x: 42, y: 50, z: 0 }, 0)!;
    const litter = t.s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 43, y: 50, z: 0 });
    const gm = t.s.person(900, 'Staff', 40, 45);
    gm.accessLevel = 2;
    t.s.scripts.command(gm, '[clear 10');
    assert.ok(t.s.world.mobiles.has(pet.serial), 'the pet stays');
    assert.equal(t.s.world.mobiles.has(wild.serial), false, 'the rabbit is gone');
    assert.equal(t.s.world.items.get(litter.serial), undefined, 'the litter is gone');
    assert.ok(t.s.world.items.get(vase.serial), 'the locked-down vase stays');
    assert.ok(t.s.world.items.get(crate.serial), 'the moving crate stays');
  });
});

describe("a deleted character's vendors", () => {
  test('leave as unpaid ones do: their goods left in a pack where they stood', async () => {
    const s = scene();
    await s.scripts.load(null);
    const owner = s.person(4, 'Merchant', 70, 70);
    owner.accessLevel = 2;
    const contract = s.scripts.being(owner).give('contract of employment')!;
    s.scripts.use(owner, s.world.items.get(contract.serial)!);
    const vendor = s.scripts.engine.creatures().find((one) => one.kind === 'playervendor');
    assert.ok(vendor);
    const dagger = s.world.items.create(DAGGER, {
      kind: 'container',
      parent: vendor.pack!.serial,
      x: 50,
      y: 50,
    });
    s.world.deleteCharacter(owner.serial);
    assert.equal(s.world.mobiles.has(vendor.serial), false, 'the vendor is gone');
    const left = s.world.items.get(dagger.serial);
    assert.ok(left, 'its goods are not lost');
    const pack = left.place.kind === 'container' ? s.world.items.get(left.place.parent) : undefined;
    assert.equal(pack?.place.kind, 'world', 'they lie in a pack where it stood');
  });
});
