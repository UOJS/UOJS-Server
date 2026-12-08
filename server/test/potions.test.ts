import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const ALCHEMY = SKILL_NAMES.indexOf('Alchemy');
const BOTTLE = 0x0f0e,
  GINSENG = 0x0f85,
  MORTAR = 0x0e9b,
  HALBERD = 0x143e;

interface Potions {
  enhancement(who: Being): number;
}
interface Crafting {
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

async function lab(era: 'lbr' | 'aos' = 'lbr') {
  const s = scene();
  // The alchemist's trade, as ServUO's DefAlchemy has it for the potions this test makes.
  const recipe = (
    label: string,
    graphic: number,
    skill: [number, number],
    reagent: number,
    amount: number,
  ): Recipe => ({
    label,
    graphic,
    group: 'Healing and curative',
    skill,
    needs: [
      { label: 'reagent', graphics: [reagent], amount },
      { label: 'bottle', graphics: [BOTTLE], amount: 1 },
    ],
    alsoSkills: [],
    all: false,
    plain: false,
  });
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Alchemy: {
        skill: ALCHEMY,
        chanceAtMin: 0,
        recipes: [recipe('lesser heal potion', 0xf0c, [-25, 25], GINSENG, 1) as never],
      },
    },
  };
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        HALBERD,
        {
          skill: SKILL_NAMES.indexOf('Swordsmanship'),
          damage: [5, 49],
          speed: 25,
          twoHanded: true,
        } as never,
      ],
    ]),
  };
  if (era === 'aos') s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const potion = (mobile: Mobile, kind: string, amount = 1): ItemRecord => {
    const made = s.scripts.being(mobile).give(kind, amount);
    assert.ok(made, `no ${kind}`);
    return s.world.items.get(made.serial) as ItemRecord;
  };
  const count = (mobile: Mobile, graphic: number): number =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0)
      .filter((item) => item.itemId === graphic)
      .reduce((sum, item) => sum + item.amount, 0);
  const drink = (mobile: Mobile, item: ItemRecord): void => {
    s.clock.advance(600);
    s.scripts.use(mobile, item);
  };
  return { s, potion, count, drink };
}

describe('potions', () => {
  test('a heal potion mends, gives the bottle back, and no other for ten seconds before Age of Shadows; not at full health, nor poisoned', async () => {
    const { s, potion, count, drink } = await lab();
    const m = s.person(1, 'M', 30, 30);
    const bottles = count(m, BOTTLE);
    drink(m, potion(m, 'lesser heal potion'));
    assert.equal(s.clilocs(m).at(-1), 1049547, 'at full health it is not drunk');
    m.hits = 10;
    const first = potion(m, 'heal potion');
    withLuck(0, () => drink(m, first));
    assert.equal(m.hits, 16);
    assert.equal(s.world.items.get(first.serial), undefined);
    assert.equal(count(m, BOTTLE), bottles + 1);
    drink(m, potion(m, 'heal potion'));
    assert.equal(s.clilocs(m).at(-1), 500235);
    s.clock.advance(10_000);
    m.poison = { level: 0, by: undefined } as never;
    s.scripts.being(m).poison(0);
    drink(m, potion(m, 'greater heal potion'));
    assert.equal(s.clilocs(m).at(-1), 1005000);
  });

  test('a cure by the strength of the poison; agility for two minutes, not twice; refresh; night sight; poison', async () => {
    const { s, potion, drink } = await lab();
    const m = s.person(1, 'M', 30, 30);
    s.scripts.being(m).poison(2);
    withLuck(0.99, () => drink(m, potion(m, 'lesser cure potion')));
    assert.equal(s.clilocs(m).at(-1), 500232);
    assert.ok(m.poison);
    withLuck(0, () => drink(m, potion(m, 'greater cure potion')));
    assert.equal(s.clilocs(m).includes(500231), true);
    assert.equal(m.poison, undefined);

    const dex = m.dex;
    drink(m, potion(m, 'greater agility potion'));
    assert.equal(m.dex, dex + 20);
    drink(m, potion(m, 'agility potion'));
    assert.equal(s.clilocs(m).at(-1), 502173);
    s.clock.advance(121_000);
    assert.equal(m.dex, dex);

    m.stam = 10;
    drink(m, potion(m, 'total refresh potion'));
    assert.equal(m.stam, m.stamMax);
    drink(m, potion(m, 'night sight potion'));
    assert.equal(m.lightLevel, 13, 'half a dungeon’s light');
    drink(m, potion(m, 'night sight potion'));
    assert.equal(s.clilocs(m).at(-1), 502178);
    s.clock.advance(40 * 60_000);
    assert.equal(m.lightLevel, 0, 'dark again once it wears off');
    drink(m, potion(m, 'poison potion'));
    assert.ok(m.poison);
    drink(m, potion(m, 'night sight potion'));
    assert.equal(m.lightLevel, 13);
    s.combat.kill(m);
    assert.equal(m.lightLevel, 0, 'dark again on dying');

    // A light set since (as a game gives one who watches it) is not Night Sight's to take away.
    const watcher = s.person(2, 'W', 31, 30);
    drink(watcher, potion(watcher, 'night sight potion'));
    s.scripts.being(watcher).setLight(22);
    s.combat.kill(watcher);
    assert.equal(watcher.lightLevel, 22, 'the later light is kept on dying');

    // The scripts read again end Night Sight, its light with it.
    const reader = s.person(3, 'R', 32, 30);
    drink(reader, potion(reader, 'night sight potion'));
    assert.equal(reader.lightLevel, 13);
    await s.scripts.load(null);
    assert.equal(s.scripts.being(reader).wards.nightSight, false, 'Night Sight ended');
    assert.equal(reader.lightLevel, 0, 'dark again once the scripts are read again');
  });

  test('no free hand, no drink: a two-handed weapon fills both', async () => {
    const { s, potion, drink } = await lab();
    const m = s.person(1, 'M', 30, 30);
    s.world.items.create(HALBERD, { kind: 'equipped', parent: m.serial, layer: 2 });
    m.hits = 10;
    drink(m, potion(m, 'lesser heal potion'));
    assert.equal(s.clilocs(m).at(-1), 502172);
  });

  test('an explosion potion is lit, thrown, and goes off when its count is done, harming those around where it lands', async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s, potion, drink } = await lab(era);
      const thrower = s.person(1, 'Thrower', 30, 30, { [ALCHEMY]: 100 });
      const near = s.person(2, 'Near', 36, 30);
      const far = s.person(3, 'Far', 40, 30);
      const bomb = potion(thrower, 'greater explosion potion');
      drink(thrower, bomb);
      assert.equal(s.clilocs(thrower).at(-1), 500236);
      assert.ok(thrower.targetRequest);
      s.pick(thrower, { x: 36, y: 31 });
      const [nearHits, farHits, own] = [near.hits, far.hits, thrower.hits];
      withLuck(0.99, () => s.clock.advance(4000));
      assert.equal(s.world.items.get(bomb.serial), undefined, 'it is used up');
      assert.ok(near.hits < nearHits, `${era}: the one beside it is hurt`);
      assert.equal(far.hits, farHits);
      assert.equal(thrower.hits, own);
      if (era === 'lbr')
        assert.equal(
          nearHits - near.hits,
          Math.min(40, 30 + 10),
          'before Age of Shadows: the most, and a tenth of Alchemy, at most 40',
        );
    }
  });

  test('an alchemist makes a potion into a bottle; a failure gives the bottle back; from Age of Shadows on, Alchemy makes potions stronger', async () => {
    const { s, count } = await lab('aos');
    const crafting = s.world.services.get('crafting') as unknown as Crafting;
    const alchemist = s.person(1, 'A', 30, 30, { [ALCHEMY]: 100 });
    const mortar = s.give(alchemist, MORTAR);
    s.give(alchemist, GINSENG, 5);
    s.give(alchemist, BOTTLE, 2);
    const heal = {
      label: 'lesser heal potion',
      graphic: 0xf0c,
      group: 'Healing and curative',
      skill: [-25, 25] as const,
      needs: [
        { label: 'ginseng', graphics: [GINSENG], amount: 1 },
        { label: 'bottle', graphics: [BOTTLE], amount: 1 },
      ],
      alsoSkills: [],
      all: false,
      plain: false,
    };
    withLuck(0, () => {
      crafting.make(s.scripts.being(alchemist), s.scripts.thing(mortar), 'Alchemy', heal);
      s.clock.advance(2600);
    });
    assert.equal(s.clilocs(alchemist).at(-1), 500279);
    const made = s.world.items
      .childrenOf(s.world.items.equippedOn(alchemist.serial, 21)?.serial ?? 0)
      .find((item) => item.data?.kind === 'lesser heal potion');
    assert.ok(made, 'a lesser heal potion of its own kind');
    // Ten ginseng each person here carries, and the five given.
    assert.deepEqual([count(alchemist, GINSENG), count(alchemist, BOTTLE)], [14, 1]);
    // A failure: the ginseng lost, the bottle back.
    alchemist.skills[ALCHEMY] = 0;
    withLuck(0.99, () => {
      crafting.make(s.scripts.being(alchemist), s.scripts.thing(mortar), 'Alchemy', heal);
      s.clock.advance(2600);
    });
    assert.equal(s.clilocs(alchemist).at(-1), 500287);
    assert.deepEqual([count(alchemist, GINSENG), count(alchemist, BOTTLE)], [13, 1]);
    alchemist.skills[ALCHEMY] = 1000;
    // Ten points of Enhance Potions for each 33 of Alchemy.
    assert.equal(
      (s.world.services.get('potions') as unknown as Potions).enhancement(
        s.scripts.being(alchemist),
      ),
      30,
    );
  });
});

describe('poisoning and food', () => {
  const POISONING = SKILL_NAMES.indexOf('Poisoning');
  const DAGGER = 0x0f52,
    APPLE = 0x09d0;
  interface PoisoningService {
    blowLanded(attacker: Being, target: Being, weapon: unknown): void;
  }

  test('a poison potion on a dagger, before Age of Shadows: sixteen doses of it, each blow one, poisoning one time in two', async () => {
    const { s, potion } = await lab();
    const m = s.person(1, 'M', 30, 30, { [POISONING]: 100 });
    const dagger = s.give(m, DAGGER);
    const dose = potion(m, 'poison potion');
    s.skills.use(m, POISONING);
    s.pick(m, dose);
    s.pick(m, dagger);
    withLuck(0, () => s.clock.advance(2100));
    assert.ok(s.clilocs(m).includes(1010517));
    assert.deepEqual(
      [dagger.data?.props?.['poison'], dagger.data?.props?.['poisonCharges']],
      [1, 16],
    );
    assert.equal(s.world.items.get(dose.serial), undefined);

    const target = s.person(2, 'T', 31, 30);
    const held = s.scripts.being(m);
    s.world.items.move(dagger, { kind: 'equipped', parent: m.serial, layer: 1 });
    withLuck(0.9, () =>
      (s.world.services.get('poisoning') as unknown as PoisoningService).blowLanded(
        held,
        s.scripts.being(target),
        held.weapon,
      ),
    );
    assert.ok(target.poison, 'poisoned');
    assert.equal(dagger.data?.props?.['poisonCharges'], 15);
  });

  test('from Age of Shadows on only a weapon with Infectious Strike takes poison', async () => {
    const { s, potion } = await lab('aos');
    const m = s.person(1, 'M', 30, 30, { [POISONING]: 100 });
    // A katana's moves are Double Strike and Armor Ignore: it will not take poison.
    const katana = s.give(m, 0x13ff);
    s.skills.use(m, POISONING);
    s.pick(m, potion(m, 'poison potion'));
    s.pick(m, katana);
    assert.equal(s.clilocs(m).at(-1), 1060204);
    // A dagger's first is Infectious Strike, as its item script says: it does.
    const dagger = s.give(m, DAGGER);
    s.clock.advance(15_000);
    s.skills.use(m, POISONING);
    s.pick(m, potion(m, 'poison potion'));
    s.pick(m, dagger);
    assert.notEqual(s.clilocs(m).at(-1), 1060204);
  });

  test('food fills a hunger that falls every five minutes; poisoned food poisons; the full eat nothing', async () => {
    const { s } = await lab();
    const m = s.person(1, 'M', 30, 30);
    const food = s.world.services.get('food') as unknown as { hungerOf(who: Being): number };
    const apple = s.give(m, APPLE, 3);
    assert.equal(food.hungerOf(s.scripts.being(m)), 18);
    s.scripts.use(m, apple);
    assert.deepEqual([food.hungerOf(s.scripts.being(m)), apple.amount], [19, 2]);
    s.scripts.thing(apple).set('poison', 2);
    s.scripts.use(m, apple);
    assert.ok(m.poison);
    s.scripts.use(m, apple);
    assert.equal(s.clilocs(m).at(-1), 500867);
    s.clock.advance(300_000);
    assert.equal(food.hungerOf(s.scripts.being(m)), 19);
  });
});
