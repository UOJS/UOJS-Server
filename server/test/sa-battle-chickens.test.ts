import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Recipe, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { join } from 'node:path';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

const DAY = 24 * 60 * 60 * 1000;
const MEAT = 0x09f1;
const TAMING = SKILL_NAMES.indexOf('Animal Taming');

interface BattleChickens {
  tend(): void;
  hatch(egg: Thing, by: Being): Creature | undefined;
  cooped(coop: Thing): readonly { id: number; owner: number; name: string }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
  status(): { coops: { serial: number; chickens: unknown[] }[]; eggsGrowing: number };
}
interface Crafting {
  recipes(trade: string): readonly Recipe[];
}
interface Pets {
  adopt(pet: Creature, master: Being): void;
  stalled(master: Being): unknown[];
  petsOf(master: Being): Being[];
}

/** Runs with the wall clock moved on. */
function laterBy<T>(ms: number, run: () => T): T {
  const real = Date.now;
  Date.now = () => real() + ms;
  try {
    return run();
  } finally {
    Date.now = real;
  }
}

const CHICKENS = ['chicken', 'chickenlizard', 'battlechickenlizard'];
/** The content folder's recipes, as a whole server has them. */
const REAL = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));

/** A world in an era, with the chickens and the content folder's recipes; ready once its first tick is done. */
async function ready(s: ReturnType<typeof scene>, era: 'sa' | 'ml'): Promise<void> {
  for (const kind of await bestiary()) if (CHICKENS.includes(kind.key)) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, crafts: REAL.crafts };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(50);
}

async function farm(era: 'sa' | 'ml' = 'sa') {
  const s = scene();
  await ready(s, era);
  assert.deepEqual(s.scripts.errors, []);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const chickens = service<BattleChickens>('battle-chickens');
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const thing = (serial: number): Thing => s.scripts.thing(s.world.items.get(serial)!);
  /** Lifts something from the pack and drops it into a container, as a client would. */
  const putInto = (who: Mobile, what: Thing, into: Thing): void => {
    lift(s.world, who, what.serial, 1);
    drop(s.world, who, who.holding?.item.serial ?? 0, 0, 0, 0, into.serial);
  };
  /** An incubator secured on the floor by someone. */
  const incubator = (who: Mobile): Thing => {
    const made = being(who).give('incubator')!;
    made.place({ map: 0, x: who.x + 1, y: who.y, z: 0 });
    made.setFixed(true);
    made.set('lockedDown', who.serial);
    made.set('secure', 'owner');
    return made;
  };
  return { s, service, chickens, being, thing, putInto, incubator };
}

describe('battle chicken breeding, from Stygian Abyss on', () => {
  test('a carpenter makes the incubator and the chicken coop and a tinker the scale collar, from Stygian Abyss only', async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { service } = await farm(era);
      const crafting = service<Crafting>('crafting');
      const carpentry = crafting.recipes('Carpentry').map((r) => r.label);
      const tinkering = crafting.recipes('Tinkering').map((r) => r.label);
      const tailoring = crafting.recipes('Tailoring').map((r) => r.label);
      const sa = era === 'sa';
      assert.equal(carpentry.includes('incubator'), sa, `${era}: incubator`);
      assert.equal(carpentry.includes('chicken coop'), sa, `${era}: chicken coop`);
      assert.equal(tinkering.includes('scale collar'), sa, `${era}: scale collar`);
      assert.equal(tailoring.includes('scale collar'), false, 'not a tailor’s');
    }
  });

  test('an egg grows only in a secured incubator, which takes eggs alone and six at most', async () => {
    const { s, being, putInto, incubator } = await farm();
    const who = s.person(1, 'Breeder', 30, 30);
    const loose = being(who).give('incubator')!;
    loose.place({ map: 0, x: 31, y: 31, z: 0 });
    const egg = being(who).give('chicken lizard egg')!;
    putInto(who, egg, loose);
    assert.equal(s.clilocs(who).at(-1), 1113711, 'not secured: refused');
    assert.notEqual(egg.container?.serial, loose.serial);

    const box = incubator(who);
    const bread = being(who).give('pitcher of water')!;
    putInto(who, bread, box);
    assert.ok(s.told(who).at(-1)?.includes('only accept chicken eggs'));
    for (let i = 0; i < 6; i++) putInto(who, being(who).give('chicken lizard egg')!, box);
    assert.equal(box.contents().length, 6);
    putInto(who, egg, box);
    assert.ok(s.told(who).at(-1)?.includes('6 chicken eggs'), 'a seventh is refused');
    assert.equal(box.contents().length, 6);
  });

  test('watered daily it matures in three days, a battle chicken one time in ten; a mature egg left a day more burns', async () => {
    for (const luck of [0.05, 0.5]) {
      const { s, chickens, being, putInto, incubator } = await farm();
      const who = s.person(1, 'Breeder', 30, 30);
      const box = incubator(who);
      const egg = being(who).give('chicken lizard egg')!;
      assert.equal(egg.data['cliloc'], 1112462, 'a moist chicken lizard egg');
      const pitcher = being(who).give('pitcher of water')!;
      const water = (): void => {
        s.scripts.use(who, s.world.items.get(pitcher.serial)!);
        s.pick(who, s.world.items.get(egg.serial)!);
      };
      water();
      assert.equal(egg.data['water'], 1, 'its first day’s water');
      water();
      assert.ok(s.told(who).at(-1)?.includes("doesn't need it"), 'not watered ahead of its days');
      putInto(who, egg, box);
      const start = Date.now();
      const at = (ms: number, run: () => void): void =>
        laterBy(start + ms - Date.now(), () => withLuck(luck, run));
      at(DAY + 1000, () => chickens.tend());
      assert.equal(egg.data['stage'], 1);
      assert.equal(egg.graphic, 0x41be, 'it darkens');
      at(DAY + 2000, () => water());
      at(2 * DAY + 2000, () => chickens.tend());
      assert.equal(egg.data['stage'], 2);
      at(2 * DAY + 3000, () => water());
      at(3 * DAY + 3000, () => chickens.tend());
      assert.equal(egg.data['stage'], 3, 'mature');
      if (luck < 0.1) {
        assert.equal(egg.data['battle'], true, 'a battle chicken’s egg');
        assert.equal(egg.data['cliloc'], 1112468);
        assert.notEqual(egg.hue, 651, 'in its own colour');
      } else {
        assert.equal(egg.data['battle'], undefined);
        assert.equal(egg.data['cliloc'], 1112467);
        assert.equal(egg.hue, 651);
      }
      at(4 * DAY + 4000, () => chickens.tend());
      assert.equal(
        egg.data['stage'],
        -1,
        'left in the incubator a day past its ripening, it burns',
      );
      assert.equal(egg.data['cliloc'], 1112466);
      assert.equal(egg.hue, 1109);
    }
  });

  test('time out of the incubator does not count; days without water may burn it, three for certain', async () => {
    const { s, chickens, being, putInto, incubator } = await farm();
    const who = s.person(1, 'Breeder', 30, 30);
    const box = incubator(who);
    const egg = being(who).give('chicken lizard egg')!;
    putInto(who, egg, box);
    const start = Date.now();
    // Taken out after half a day and kept out for a week: only the half day counts.
    laterBy(DAY / 2, () => {
      const item = s.world.items.get(egg.serial)!;
      lift(s.world, who, egg.serial, 1);
      // As the client's lift is told to the scripts.
      s.world.itemHandled?.(who, item, 'lift', s.world.items.get(box.serial));
    });
    laterBy(DAY / 2, () =>
      drop(s.world, who, egg.serial, 0, 0, 0, s.world.items.equippedOn(who.serial, 21)!.serial),
    );
    laterBy(8 * DAY, () => chickens.tend());
    assert.equal(egg.data['stage'] ?? 0, 0, 'out of the incubator it stops');
    assert.ok(Math.abs(Number(egg.data['incubated']) - DAY / 2) < 5000);
    // Back in and never watered: the third day's end burns it.
    laterBy(8 * DAY, () => putInto(who, egg, box));
    const back = 8 * DAY;
    laterBy(back + DAY / 2 + 1000, () => withLuck(0.99, () => chickens.tend()));
    assert.equal(egg.data['stage'], 1, 'one watering missed: it went on, this time');
    assert.equal(egg.data['cliloc'], 1112463, 'a dry egg');
    laterBy(back + 1.5 * DAY + 1000, () => withLuck(0.99, () => chickens.tend()));
    assert.equal(egg.data['stage'], 2);
    assert.equal(egg.data['cliloc'], 1112464, 'parched');
    laterBy(back + 2.5 * DAY + 1000, () => withLuck(0.99, () => chickens.tend()));
    assert.equal(egg.data['stage'], -1, 'three missed: burnt');
    void start;
  });

  test('a mature egg hatches at its finder’s feet, untamed; any other crumbles; a battle chicken runs until a collar holds it', async () => {
    const { s, chickens, being } = await farm();
    const who = s.person(1, 'Breeder', 30, 30, { [TAMING]: 50 });
    const young = being(who).give('chicken lizard egg')!;
    assert.equal(chickens.hatch(young, being(who)), undefined);
    assert.equal(s.clilocs(who).at(-1), 1112447, 'it crumbles');
    assert.equal(young.exists, false);

    const plain = being(who).give('chicken lizard egg')!;
    plain.set('stage', 3);
    const hen = chickens.hatch(plain, being(who))!;
    assert.equal(hen.kind, 'chickenlizard');
    assert.equal(hen.masterSerial, undefined, 'untamed');
    assert.equal(s.clilocs(who).at(-1), 1112477);

    const fighter = being(who).give('chicken lizard egg')!;
    fighter.set('stage', 3);
    fighter.set('battle', true);
    fighter.setHue(1173);
    const bird = chickens.hatch(fighter, being(who))!;
    assert.equal(bird.kind, 'battlechickenlizard');
    assert.equal(bird.hue, 1173, 'the colour of its egg');
    assert.equal(s.clilocs(who).at(-1), 1112478);
    const from = { x: bird.x, y: bird.y };
    s.clock.advance(1100);
    assert.ok(Math.max(Math.abs(bird.x - from.x), Math.abs(bird.y - from.y)) >= 1, 'it runs');

    // The collar, beside it: half the time it holds.
    s.world.relocate(who, { x: bird.x + 1, y: bird.y, z: bird.z });
    const collar = being(who).give('scale collar')!;
    s.scripts.use(who, s.world.items.get(collar.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1112481);
    withLuck(0.9, () => s.pick(who, s.world.mobiles.get(bird.serial)!));
    assert.equal(s.clilocs(who).at(-1), 1112483, 'it ducks the collar');
    s.scripts.use(who, s.world.items.get(collar.serial)!);
    withLuck(0.1, () => s.pick(who, s.world.mobiles.get(bird.serial)!));
    assert.equal(s.clilocs(who).at(-1), 1112484, 'ensnared');
    assert.equal(bird.frozen, true);
    s.scripts.use(who, s.world.items.get(collar.serial)!);
    assert.equal(s.clilocs(who).at(-1), 501789, 'not again while it holds');
    const held = { x: bird.x, y: bird.y };
    s.clock.advance(5000);
    assert.deepEqual({ x: bird.x, y: bird.y }, held, 'held fast');
    s.clock.advance(26_000);
    assert.equal(bird.frozen, false, 'thirty seconds and it is free');
    assert.equal(s.clilocs(who).at(-1), 1112482);
    // Held again and tamed: free at once, and it runs no more.
    s.world.relocate(who, { x: bird.x + 1, y: bird.y, z: bird.z });
    s.scripts.use(who, s.world.items.get(collar.serial)!);
    withLuck(0.1, () => s.pick(who, s.world.mobiles.get(bird.serial)!));
    s.world.services.get('pets');
    (s.world.services.get('pets') as unknown as Pets).adopt(bird, being(who));
    s.clock.advance(1100);
    assert.equal(bird.frozen, false, 'tamed, the collar lets it go');
  });

  test('a hatched battle chicken is saved: after a restart it is there, free of any collar, and runs still', async () => {
    const { s, chickens, being } = await farm();
    const who = s.person(1, 'Breeder', 30, 30, { [TAMING]: 50 });
    const egg = being(who).give('chicken lizard egg')!;
    egg.set('stage', 3);
    egg.set('battle', true);
    const bird = chickens.hatch(egg, being(who))!;
    // Held by a collar as the server stops.
    s.world.relocate(who, { x: bird.x + 1, y: bird.y, z: bird.z });
    const collar = being(who).give('scale collar')!;
    s.scripts.use(who, s.world.items.get(collar.serial)!);
    withLuck(0.1, () => s.pick(who, s.world.mobiles.get(bird.serial)!));
    assert.equal(bird.frozen, true);

    const again = s.restart();
    await ready(again, 'sa');
    const back = again.scripts.engine.creatures().find((one) => one.serial === bird.serial);
    assert.equal(back?.kind, 'battlechickenlizard', 'it is back');
    assert.equal(back.frozen, false, 'being held is not saved');
    const near = again.person(2, 'Walker', back.x + 2, back.y);
    void near;
    const from = { x: back.x, y: back.y };
    again.clock.advance(1100);
    assert.ok(Math.max(Math.abs(back.x - from.x), Math.abs(back.y - from.y)) >= 1, 'it runs');
  });

  test('a bonded chicken lizard fed by its master lays: from the day after bonding, once a day, two in a week at most', async () => {
    const { s, being } = await farm();
    const who = s.person(1, 'Breeder', 30, 30, { [TAMING]: 100 });
    const hen = s.npcs.spawn('chickenlizard', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    (s.world.services.get('pets') as unknown as Pets).adopt(s.scripts.being(hen), being(who));
    const service = (): { bonded?: boolean; bondingBegin?: number } =>
      s.scripts.being(hen).data['service'] as { bonded?: boolean; bondingBegin?: number };
    const eggs = (): number =>
      (being(who).pack?.contents() ?? []).filter((one) => one.kind === 'chicken lizard egg').length;
    const feed = (ms: number, roll = 0): void =>
      laterBy(ms, () => {
        const meat = s.give(who, MEAT, 1);
        lift(s.world, who, meat.serial, 1);
        withLuck(roll, () =>
          drop(s.world, who, who.holding?.item.serial ?? 0, 0, 0, 0, hen.serial),
        );
      });
    feed(0);
    assert.equal(eggs(), 0, 'not bonded: no egg');
    service().bondingBegin = Date.now() - 8 * DAY;
    feed(0);
    assert.equal(service().bonded, true);
    assert.equal(eggs(), 0, 'not on the day it bonds');
    feed(DAY / 2);
    assert.equal(eggs(), 0, 'nor the same day');
    feed(DAY + 1000);
    assert.equal(eggs(), 1, 'the day after');
    feed(DAY + 2000);
    assert.equal(eggs(), 1, 'once a day');
    feed(2 * DAY + 2000, 0.9);
    assert.equal(eggs(), 1, 'an even chance, missed');
    feed(3 * DAY + 3000);
    assert.equal(eggs(), 2);
    feed(4 * DAY + 4000);
    assert.equal(eggs(), 2, 'two in a week at most');
    feed(8 * DAY + 5000);
    assert.equal(eggs(), 3, 'a week on, another');
  });

  test('a wild chicken lizard has an egg on it one time in twenty; a tame one none', async () => {
    const { s } = await farm();
    const hunter = s.person(1, 'Hunter', 30, 30);
    const eggOn = (roll: number): boolean => {
      const hen = s.npcs.spawn('chickenlizard', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      withLuck(roll, () => s.combat.kill(hen, hunter));
      return s.world.items
        .at(0, 31, 30)
        .some((item) =>
          s.world.items
            .childrenOf(item.serial)
            .some((inside) => s.scripts.thing(inside).kind === 'chicken lizard egg'),
        );
    };
    assert.equal(eggOn(0.9), false);
    assert.equal(eggOn(0.01), true);
  });

  test('a chicken coop locked down in a house keeps three chickens apart from the stables; destroyed, they go with it', async () => {
    const s = scene();
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await ready(s, 'sa');
    const chickens = s.world.services.get('battle-chickens') as unknown as BattleChickens;
    const pets = s.world.services.get('pets') as unknown as Pets;
    const owner = s.person(1, 'Owner', 40, 46);
    const being = s.scripts.being(owner);
    const deed = being.give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const coop = being.give('chicken coop')!;
    coop.place({ map: 0, x: 41, y: 40, z: 0 });
    assert.deepEqual(chickens.thingMenu(being, coop), [], 'not locked down: nothing');
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, s.world.items.get(coop.serial)!);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');

    const hens = ['chickenlizard', 'battlechickenlizard', 'chicken', 'chicken'].map((kind, i) => {
      const hen = s.npcs.spawn(kind, { map: 0, x: 39, y: 40 + (i % 2), z: 0 }, 0)!;
      pets.adopt(s.scripts.being(hen), being);
      return hen;
    });
    const horse = s.npcs.spawn('horse', { map: 0, x: 39, y: 41, z: 0 }, 0)!;
    pets.adopt(s.scripts.being(horse), being);
    s.say(owner, 'stable');
    assert.equal(s.clilocs(owner).at(-1), 1112559);
    s.pick(owner, horse);
    assert.equal(s.clilocs(owner).at(-1), 1112558, 'only chickens');
    for (const hen of hens.slice(0, 3)) {
      const menu = chickens.thingMenu(being, coop);
      assert.equal(menu[0]?.cliloc, 3006126, 'Stable');
      menu[0]!.run();
      s.pick(owner, hen);
    }
    assert.equal(chickens.cooped(coop).length, 3);
    assert.equal(pets.stalled(being).length, 0, 'none of the stable’s stalls');
    assert.equal(s.world.mobiles.get(hens[0]!.serial), undefined, 'out of the world');
    s.say(owner, 'stable');
    assert.equal(s.clilocs(owner).at(-1), 1114325, 'no more room');

    // A visitor may not use it.
    const visitor = s.person(2, 'Visitor', 40, 39);
    assert.deepEqual(chickens.thingMenu(s.scripts.being(visitor), coop), []);

    s.say(owner, 'claim');
    assert.equal(s.clilocs(owner).at(-1), 1042559, 'Here you go');
    assert.equal(chickens.cooped(coop).length, 0);
    const back = pets.petsOf(being).filter((one) => one.kind.includes('chicken'));
    assert.equal(back.length, 4, 'all three back, beside the fourth never kept');

    // Kept again, then the coop destroyed: they are gone with it.
    const menu = chickens.thingMenu(being, coop);
    menu[0]!.run();
    s.pick(owner, s.world.mobiles.get(back[0]!.serial)!);
    assert.equal(chickens.cooped(coop).length, 1);
    assert.equal(chickens.status().coops.length, 1);
    coop.remove();
    s.clock.advance(61_000);
    assert.equal(chickens.status().coops.length, 0);
  });

  test("a coop's chickens of a master whose character is deleted are let go with them", async () => {
    const s = scene();
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await ready(s, 'sa');
    const chickens = s.world.services.get('battle-chickens') as unknown as BattleChickens;
    const pets = s.world.services.get('pets') as unknown as Pets;
    const owner = s.person(1, 'Owner', 40, 46);
    const being = s.scripts.being(owner);
    const deed = being.give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const coop = being.give('chicken coop')!;
    coop.place({ map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, s.world.items.get(coop.serial)!);
    const hen = s.npcs.spawn('chickenlizard', { map: 0, x: 39, y: 40, z: 0 }, 0)!;
    pets.adopt(s.scripts.being(hen), being);
    chickens.thingMenu(being, coop)[0]!.run();
    s.pick(owner, hen);
    assert.equal(chickens.cooped(coop).length, 1);

    s.world.remove(owner);
    s.world.deleteCharacter(owner.serial);
    assert.equal(chickens.cooped(coop).length, 0, "out of the coop's list");
    const told = s.world.events.since(0).filter((event) => event.type === 'pet.released');
    assert.equal(told.length, 1);
    assert.equal(told[0]!.data['why'], 'master deleted');
  });
});
