import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bestiary } from './support/game.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * Pets, hirelings, player vendors and shopkeepers through a restart, now that creatures are saved
 * with the world: each comes back once, as it was (a pet its master's, with what it was taught; a
 * hireling hired, with its pay; a player vendor with its goods and prices); a shopkeeper's shelves
 * are laid out afresh, full, and not twice over; what was summoned, and an escort, are gone.
 */

const TAMING = SKILL_NAMES.indexOf('Animal Taming');
const LORE = SKILL_NAMES.indexOf('Animal Lore');
const GOLD = 0x0eed;
const DAGGER = 0x0f52;
const SHOP_LAYER = 0x1a;
const RESALE_LAYER = 0x1b;

interface Pets {
  adopt(
    pet: Creature,
    master: Being,
    loyalty?: number,
    id?: number,
    terms?: { escort?: boolean },
  ): void;
  summon(caster: Being, kind: string, seconds: number): Creature | undefined;
  idOf(pet: Being): number | undefined;
  handsFull(master: Being): number;
  isPet(creature: Being): boolean;
}
interface Training {
  tamed(pet: Creature, by: Being): void;
  setProgress(pet: Creature, progress: number): boolean;
  train(pet: Creature, by: Being, id: string, value: number): string | undefined;
}

async function restarted(s: Scene): Promise<Scene> {
  const again = s.restart();
  await again.scripts.load(null);
  assert.deepEqual(again.scripts.errors, []);
  return again;
}
const pets = (s: Scene): Pets => s.world.services.get('pets') as unknown as Pets;
const ofMaster = (s: Scene, master: number): Creature[] =>
  s.scripts.engine.creatures().filter((one) => one.masterSerial === master);

describe('creatures that serve, and vendors, through a restart', () => {
  test('a trained pet comes back once, its master’s, with what it was taught; what was summoned and an escort are gone', async () => {
    const s = scene();
    for (const kind of await bestiary())
      if (['giantspider', 'horse'].includes(kind.key.replaceAll(' ', ''))) s.scripts.builtin(kind);
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(100);
    const master = s.person(1, 'Tamer', 30, 30, { [TAMING]: 120, [LORE]: 120 });
    const me = s.scripts.being(master);
    const spider = s.scripts.engine.makeCreature('giantspider', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(spider);
    pets(s).adopt(spider, me);
    const training = s.world.services.get('pet-training') as unknown as Training;
    training.tamed(spider, me);
    training.setProgress(spider, 100);
    assert.equal(training.train(spider, me, 'special:ViciousBite', 100), undefined);
    assert.ok(spider.abilities.some((one) => one.name === 'vicious bite'));
    const id = pets(s).idOf(spider);
    // Something in its pack keeps it out of the stable as its master is away (from Samurai Empire on), so it stays in
    // the world; a horse with nothing is stabled as the server starts, and given back as its master comes in.
    const pack = spider.dress(0x0e75, 0x15);
    pack.add('gold', 10);
    const horse = s.scripts.engine.makeCreature('horse', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(horse);
    pets(s).adopt(horse, me);
    const horseId = pets(s).idOf(horse);
    const hands = pets(s).handsFull(me);
    // Called up for a moment: a daemon summoned, and an escort.
    const daemon = pets(s).summon(me, 'summoned daemon', 600);
    assert.ok(daemon && daemon.passing);
    const escort = s.scripts.engine.makeCreature('horse', { map: 0, x: 29, y: 30, z: 0 }, 0);
    assert.ok(escort);
    pets(s).adopt(escort, me, 100, undefined, { escort: true });
    assert.equal(escort.passing, true, 'an escort is not saved');

    const again = await restarted(s);
    const back = ofMaster(again, 1);
    assert.deepEqual(
      back.map((one) => [one.serial, one.kind]),
      [[spider.serial, 'giantspider']],
      'the spider alone, once: the horse is stabled, neither the daemon nor the escort is there',
    );
    const pet = back[0]!;
    assert.equal(pets(again).idOf(pet), id);
    assert.equal(pets(again).isPet(pet), true);
    // What it was taught is given again as the systems start.
    again.clock.advance(100);
    assert.ok(pet.abilities.some((one) => one.name === 'vicious bite'));
    const tamer: Mobile = again.enter(1);
    const horses = ofMaster(again, 1).filter((one) => one.kind === 'horse');
    assert.equal(horses.length, 1, 'the horse is given back, once');
    assert.equal(pets(again).idOf(horses[0]!), horseId);
    assert.equal(pets(again).handsFull(again.scripts.being(tamer)), hands);
    // What was called up is not there again (its serial, never saved, may be another's now).
    assert.deepEqual(
      ofMaster(again, 1)
        .map((one) => one.kind)
        .sort(),
      ['giantspider', 'horse'],
    );
    assert.equal(
      again.scripts.engine.creatures().filter((one) => one.kind === daemon.kind).length,
      0,
      'no daemon',
    );
  });

  test('a hireling comes back once, hired, with its pay', async () => {
    const s = scene();
    await s.scripts.load(null);
    const boss = s.person(1, 'Boss', 30, 30);
    const fighter = s.scripts.engine.makeCreature('hirefighter', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(fighter);
    const hirelings = (scene_: Scene) =>
      scene_.world.services.get('hirelings') as unknown as {
        pay(h: Being): number;
        held(h: Being): number | undefined;
      };
    const pay = hirelings(s).pay(fighter);
    const purse = s.give(boss, GOLD, pay * 2);
    assert.equal(s.world.mobileReceives?.(boss, s.world.mobiles.get(fighter.serial)!, purse), true);
    assert.equal(fighter.masterSerial, 1);

    const again = await restarted(s);
    const back = again.scripts.engine.creatures().filter((one) => one.kind === 'hirefighter');
    assert.deepEqual(
      back.map((one) => [one.serial, one.masterSerial]),
      [[fighter.serial, 1]],
    );
    assert.equal(hirelings(again).held(back[0]!), pay * 2);
    assert.equal(pets(again).handsFull(again.scripts.being(again.enter(1))), 2);
  });

  test('a player vendor comes back once, with its goods and their prices', async () => {
    const s = scene();
    await s.scripts.load(null);
    const staff = s.person(4, 'Staff', 70, 70);
    staff.accessLevel = 2;
    const contract = s.scripts.being(staff).give('contract of employment')!;
    s.scripts.use(staff, s.world.items.get(contract.serial)!);
    const vendors = (scene_: Scene): Creature[] =>
      scene_.scripts.engine.creatures().filter((one) => one.kind === 'playervendor');
    assert.equal(vendors(s).length, 1);
    const vendor = vendors(s)[0]!;
    const dagger = s.world.items.create(DAGGER, {
      kind: 'container',
      parent: vendor.pack!.serial,
      x: 50,
      y: 50,
    });
    const kept = s.world.scriptData.get('player-vendors')?.get('vendors') as Record<
      string,
      { prices: Record<string, unknown> }
    >;
    const [id, record] = Object.entries(kept)[0]!;
    s.world.setScriptData('player-vendors', 'vendors', {
      [id]: { ...record, prices: { [dagger.serial]: { price: 250, description: 'sharp' } } },
    });

    const again = await restarted(s);
    assert.deepEqual(
      vendors(again).map((one) => one.serial),
      [vendor.serial],
      'once, under its own serial',
    );
    const back = vendors(again)[0]!;
    assert.equal(back.name, vendor.name);
    assert.ok(
      again.world.items.isWithin(
        again.world.items.get(dagger.serial)!,
        again.world.items.get(back.pack!.serial)!,
      ),
      'its goods are in its pack',
    );
    const prices = (
      again.world.scriptData.get('player-vendors')?.get('vendors') as Record<
        string,
        { prices: Record<string, { price: number }> }
      >
    )[id]!.prices;
    assert.equal(prices[dagger.serial]?.price, 250);
    // Reading the scripts again makes no second one either.
    await again.scripts.load(null);
    assert.equal(vendors(again).length, 1);
  });

  test("a shopkeeper's shelves are laid out afresh and full after a restart, and not twice over", async () => {
    const s = scene();
    await s.scripts.load(null);
    const keeper = s.scripts.engine.makeCreature('frazer', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(keeper);
    const buyer = s.person(1, 'Buyer', 30, 30);
    const shelvesOf = (scene_: Scene, layer: number) =>
      [...scene_.world.items.childrenOf(keeper.serial)].filter(
        (item) => item.place.kind === 'equipped' && item.place.layer === layer,
      );
    s.say(buyer, 'vendor buy');
    const [wares] = shelvesOf(s, SHOP_LAYER);
    assert.ok(wares, 'its shelves are laid out as it is asked');
    const shown = [...s.world.items.childrenOf(wares.serial)];
    assert.ok(shown.length > 0);
    const full = shown.map((item) => item.amount);
    // Bought down, as a day's trade leaves it.
    for (const item of shown) item.amount = 1;

    const again = await restarted(s);
    const back = again.scripts.engine.creatures().filter((one) => one.kind === 'frazer');
    assert.deepEqual(
      back.map((one) => one.serial),
      [keeper.serial],
      'the shopkeeper, once',
    );
    again.enter(1);
    again.say(again.world.mobiles.get(1)!, 'vendor buy');
    const shelves = shelvesOf(again, SHOP_LAYER);
    assert.equal(shelves.length, 1, 'one shelf of wares');
    assert.equal(shelvesOf(again, RESALE_LAYER).length, 1, 'one resale shelf');
    const now = [...again.world.items.childrenOf(shelves[0]!.serial)];
    assert.deepEqual(
      now.map((item) => item.amount),
      full,
      'every ware there once, and full',
    );
  });
});
