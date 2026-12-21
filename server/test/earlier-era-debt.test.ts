import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Ability, Being, Creature, Recipe, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { CREATURE_MOVES } from '../scripts/game/creatures/_creature-moves.ts';
import {
  aura,
  coldWind,
  colossalBlow,
  colossalRage,
  flurryForce,
  fromEra,
  library,
  poisonSpit,
  rage,
} from '../scripts/game/creatures/_monster-abilities.ts';
import { slayerMultiplier } from '../scripts/game/items/_slayers.ts';
import { MATURING_MS, type Distillery } from '../scripts/game/crafting/distillery.ts';
import { moonstoneHue } from '../scripts/game/features/wrong/items-moonstone-jewellery.ts';
import { moonPhase } from '../scripts/game/items/clocks.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The debts of the earlier eras gathered so far: the creatures' abilities
 * once left to Time of Legends, each from its own era; High Seas' distillery
 * and moonstone jewellery; Mondain's Legacy's Last Words; a home range of
 * nought; the Fey slayer; crafting's need of fire and water; Remove Trap's
 * requirements and the commission contract, Endless Journey's.
 */

const bare = (key: string): string => key.toLowerCase().replaceAll(' ', '');
const KINDS = [
  'oni',
  'rune beetle',
  'hiryu',
  'fan dancer',
  'ronin',
  'deathwatch beetle',
  'kaze kemono',
  'lady of the snow',
  'tsuki wolf',
  'viscera',
  'ice fiend',
  'phoenix',
  'stone elemental',
  'juggernaut',
  'golem',
  'fezzik',
];

async function world(era: EraKey = 'hs', setup?: (s: ReturnType<typeof scene>) => void) {
  const s = scene();
  const wanted = new Set(KINDS.map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  setup?.(s);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const make = (kind: string, x = 30, y = 30, range = 0): Creature => {
    const made = engine.makeCreature(bare(kind), { map: 0, x, y, z: 0 }, range);
    assert.ok(made, kind);
    return made;
  };
  const person = (serial: number, x = 31, y = 30, skills: Record<number, number> = {}): Mobile => {
    const m = s.person(serial, `P${serial}`, x, y, skills);
    s.scripts.being(m).setRawStat('str', 300);
    m.hits = m.hitsMax;
    return m;
  };
  return { s, engine, being, make, person };
}

const fill = (who: Creature): void => {
  who.setMana(who.manaMax);
  who.setHits(who.hitsMax);
};

describe("the creatures' abilities of the earlier eras", () => {
  test('each creature has its own, by name', async () => {
    const { make } = await world('hs');
    const has = (kind: string, name: string): void =>
      assert.ok(make(kind).natural?.abilities.includes(name), `${kind}: ${name}`);
    has('oni', 'angry fire');
    has('rune beetle', 'rune corruption');
    has('hiryu', 'grasping claw');
    has('fan dancer', 'repel');
    has('deathwatch beetle', 'poison spit');
    has('kaze kemono', 'conductive blast');
    has('kaze kemono', 'flurry force');
    has('lady of the snow', 'cold wind');
    has('tsuki wolf', 'rage');
    has('viscera', 'aura of nausea');
    has('viscera', 'sticky skin');
    has('ice fiend', 'cold aura');
    has('phoenix', 'heat aura');
    has('stone elemental', 'colossal rage');
    has('juggernaut', 'colossal blow');
    has('golem', 'colossal blow');
    // The ronin's Riding Swipe is a weapon move of its own, likelier at a rider.
    assert.deepEqual(CREATURE_MOVES['ronin'], {
      moves: ['RidingSwipe'],
      since: 'se',
      riderChance: 0.8,
    });
  });

  test('Rage bleeds two a second for five seconds, and subsides', async () => {
    const { s, make, person, being } = await world('se');
    const wolf = make('tsuki wolf');
    fill(wolf);
    const victim = person(1, 40, 40);
    const v = being(victim);
    const whole = v.hits;
    withLuck(0, () => rage().hit!(wolf, v, 0));
    assert.ok(s.clilocs(victim).includes(1070826));
    s.clock.advance(5_100);
    assert.ok(v.hits <= whole - 8, `${v.hits} of ${whole}`);
    assert.ok(s.clilocs(victim).includes(1070824));
  });

  test('Flurry Force takes fifteen in a hundred of physical resistance for ten seconds', async () => {
    const { s, make, person, being } = await world('se');
    const kemono = make('kaze kemono');
    const v = being(person(1, 40, 40));
    v.setResistMod('test', { physical: 60 });
    const before = v.resists.physical;
    withLuck(0, () => flurryForce().hit!(kemono, v, 0));
    assert.equal(v.resists.physical, before - Math.trunc((before * 15) / 100));
    s.clock.advance(10_100);
    assert.equal(v.resists.physical, before);
    assert.ok(s.clilocs(s.world.mobiles.get(v.serial)!).includes(1070838));
  });

  test('Poison Spit poisons whoever strikes it, a second later', async () => {
    const { s, make, person, being } = await world('se');
    const beetle = make('deathwatch beetle');
    const attacker = person(1, 34, 30);
    const a = being(attacker);
    withLuck(0, () => poisonSpit().hurt!(beetle, a, 5));
    assert.equal(a.poisoned, false);
    s.clock.advance(1_100);
    assert.equal(a.poisoned, true);
    assert.ok(s.clilocs(attacker).includes(1070821));
  });

  test('Cold Wind: the blow half as hard again, then fourteen cold a second', async () => {
    const { s, make, person, being } = await world('se');
    const lady = make('lady of the snow');
    fill(lady);
    // Beyond her sight, so that only the wind harms them.
    const victim = person(1, 60, 60);
    const v = being(victim);
    const blow = withLuck(0, () => coldWind().hit!(lady, v, 20));
    assert.equal(blow, 30);
    assert.ok(s.clilocs(victim).includes(1070832));
    const before = v.hits;
    s.clock.advance(5_200);
    assert.ok(v.hits <= before - 50, `${v.hits} of ${before}`);
    assert.ok(s.clilocs(victim).includes(1070830));
  });

  test('a colossal blow stuns five seconds; a colossal rage makes a third of the blows colossal', async () => {
    const { s, make, person, being } = await world('hs');
    const juggernaut = make('juggernaut');
    const victim = person(1, 31, 30);
    const v = being(victim);
    withLuck(0, () => colossalBlow().hit!(juggernaut, v, 5));
    assert.equal(v.frozen, true);
    assert.ok(s.clilocs(victim).includes(1070696));
    s.clock.advance(5_100);
    assert.equal(v.frozen, false);
    assert.ok(s.clilocs(victim).includes(1070695));

    juggernaut.remove();
    const elemental = make('stone elemental', 40, 41);
    const fighter = person(2, 41, 40);
    const f = being(fighter);
    const raging = colossalRage();
    // Its rage is roused only by one with a third of their health or more.
    fighter.hits = Math.floor(fighter.hitsMax / 4);
    withLuck(0, () => raging.hurt!(elemental, f, 10));
    assert.notEqual(elemental.hue, 1157);
    fighter.hits = fighter.hitsMax;
    withLuck(0, () => raging.hurt!(elemental, f, 10));
    assert.equal(elemental.hue, 1157);
    s.clock.advance(300);
    assert.ok(s.clilocs(fighter).includes(1113587));
    withLuck(0, () => raging.hit!(elemental, f, 5));
    assert.equal(f.frozen, true);
    s.clock.advance(10_100);
    assert.notEqual(elemental.hue, 1157);
  });

  test("the cold aura burns those within two tiles, from Lord Blackthorn's Revenge", async () => {
    for (const [era, hurts] of [
      ['lbr', true],
      ['td', false],
    ] as const) {
      const { s, make, person, being } = await world(era);
      const fiend = make('ice fiend');
      const near = person(1, 31, 30);
      const far = person(2, 35, 30);
      const [n, f] = [being(near), being(far)];
      const [nh, fh] = [n.hits, f.hits];
      withLuck(0, () => aura('cold').think(fiend));
      assert.equal(n.hits < nh, hurts, era);
      assert.equal(f.hits, fh);
      // Told with the fiend's name before it (0xCC, its cliloc at 14).
      const told = s.packets(near, 0xcc).map((p) => p.readUInt32BE(14));
      assert.equal(told.includes(1008111), hurts);
    }
  });

  test("an ability of a later era than its creature does nothing before it: Viscera's Sticky Skin", async () => {
    for (const [era, slows] of [
      ['ml', false],
      ['hs', true],
    ] as const) {
      const { make, person, being } = await world(era);
      const viscera = make('viscera');
      fill(viscera);
      const v = being(person(1));
      withLuck(0, () => fromEra('hs', library('StickySkin')).hit!(viscera, v, 0));
      assert.equal(v.data['laid sticky skin'] !== undefined, slows, era);
    }
  });

  test("the fan dancer repels a blow, though it has no mana to pay a pet's thirty", async () => {
    const { s, make, person, being } = await world('se');
    const dancer = make('fan dancer');
    dancer.setMana(0);
    const attacker = person(1, 31, 30);
    const a = being(attacker);
    const before = { dancer: dancer.hits, attacker: a.hits };
    // A blow (not direct harm, which Repel does not turn): none of it left for the dancer; half of what it
    // would have taken, after its resistance, to the attacker.
    const left = withLuck(0, () => a.engine.adjusted('damage', a, dancer, 40));
    assert.equal(left, 0);
    assert.equal(dancer.hits, before.dancer);
    assert.ok(a.hits < before.attacker && a.hits >= before.attacker - 20, `${a.hits}`);
    assert.ok(s.clilocs(attacker).includes(1070844));
  });

  test('the creatures of Tokuno have their abilities in Samurai Empire', async () => {
    const { s, make, person, being } = await world('se');
    const beetle = make('rune beetle');
    fill(beetle);
    const v = being(person(1, 40, 40));
    v.setResistMod('test', { physical: 40, fire: 40 });
    const ability: Ability = beetle.natural?.abilities.includes('rune corruption')
      ? library('RuneCorruption')
      : { name: 'none' };
    withLuck(0, () => ability.hit!(beetle, v, 0));
    // Before Mondain's Legacy, all of each resistance up to seventy.
    assert.equal(v.resists.physical, 0);
    assert.ok(s.clilocs(s.world.mobiles.get(v.serial)!).includes(1070846));
  });
});

describe('a home range of nought', () => {
  test('a creature with no range to wander stays on its spot, and walks back to it when moved', async () => {
    const { s, make, person } = await world('lbr');
    person(1, 20, 20);
    const still = make('nightmare', 25, 25, 0);
    const roams = make('nightmare', 25, 28, 3);
    // Peaceful, so that they wander.
    for (const one of [still, roams])
      (one as unknown as { setFighting(x: undefined): void }).setFighting(undefined);
    const seen = new Set<string>();
    withLuck(0.5, () => {
      for (let i = 0; i < 40; i++) {
        s.clock.advance(1_000);
        seen.add(`${roams.x},${roams.y}`);
        assert.deepEqual([still.x, still.y], [25, 25]);
      }
    });
    assert.ok(seen.size > 1, 'one with a range wanders');
    // Moved a tile off its home, it goes back to it.
    s.world.relocate(s.world.mobiles.get(still.serial)!, { map: 0, x: 26, y: 25, z: 0 });
    withLuck(0.5, () => {
      for (let i = 0; i < 10; i++) s.clock.advance(1_000);
    });
    assert.deepEqual([still.x, still.y], [25, 25]);
  });
});

describe('the slayers', () => {
  test('the Fey slayer triples from Time of Legends, as a lesser slayer does', () => {
    const at = (era: EraKey) => (want: EraKey) =>
      ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'].indexOf(era) >=
      ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'].indexOf(want);
    assert.equal(slayerMultiplier('fey', at('hs')), 2);
    assert.equal(slayerMultiplier('fey', at('tol')), 3);
    assert.equal(slayerMultiplier('repond', at('tol')), 2);
    assert.equal(slayerMultiplier('orc slaying', at('tol')), 3);
  });
});

describe('Remove Trap and the commission contract, by era', () => {
  test("Remove Trap's fifty Lockpicking and Detecting Hidden are asked until Endless Journey", async () => {
    const REMOVE_TRAP = SKILL_NAMES.indexOf('Remove Trap');
    for (const [era, asked] of [
      ['hs', true],
      ['ej', false],
    ] as const) {
      const { s, person } = await world(era);
      const thief = person(1, 31, 30, { [REMOVE_TRAP]: 80 });
      s.skills.use(thief, REMOVE_TRAP);
      assert.equal(s.clilocs(thief).includes(502366), asked, era);
      assert.equal(s.clilocs(thief).includes(502368), !asked, era);
    }
  });

  test('the commission contract is of Endless Journey', async () => {
    for (const [era, there] of [
      ['hs', false],
      ['ej', true],
    ] as const) {
      const { being, person } = await world(era);
      const made = being(person(1)).give('commission contract of employment');
      assert.equal(made?.kind === 'commission contract of employment', there, era);
    }
  });
});

describe("crafting's need of fire and water", () => {
  test('a recipe that needs heat is made only by a fire; one that needs water, from Endless Journey, only by water', async () => {
    const COOKING = SKILL_NAMES.indexOf('Cooking');
    const recipe = (label: string, needs: Partial<Recipe>): Recipe =>
      ({
        label,
        graphic: 0x1eb5,
        group: 'Ingredients',
        skill: [0, 100],
        needs: [{ label: 'log', graphics: [0x1bdd], amount: 1 }],
        alsoSkills: [],
        all: false,
        plain: true,
        ...needs,
      }) as Recipe;
    for (const era of ['hs', 'ej'] as const) {
      const { s, person, being } = await world(era, (s) => {
        s.world.content = {
          ...s.world.content,
          crafts: {
            ...s.world.content.crafts,
            Cooking: {
              skill: COOKING,
              chanceAtMin: 0,
              recipes: [
                recipe('charcoal', { needsHeat: true }),
                recipe('potash', { needsWater: true }),
              ] as never,
            },
          },
        };
      });
      const crafting = s.world.services.get('crafting') as unknown as {
        recipes(trade: string): readonly Recipe[];
        make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
      };
      const cook = person(1, 30, 30, { [COOKING]: 100 });
      const skillet = s.scripts.thing(s.give(cook, 0x097f));
      const make = (label: string): void => {
        const found = crafting.recipes('Cooking').find((r) => r.label === label)!;
        s.give(cook, 0x1bdd, 1);
        withLuck(0, () => {
          crafting.make(being(cook), skillet, 'Cooking', found);
          s.clock.advance(3000);
        });
      };
      make('charcoal');
      assert.equal(s.clilocs(cook).at(-1), 1044487, 'You must be near a fire source to cook.');
      make('potash');
      assert.equal(s.clilocs(cook).includes(1158882), era === 'ej', era);
      // Beside a campfire and a water trough, both are made.
      s.world.items.create(0x0de3, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
      s.world.items.create(0x0b41, { kind: 'world', map: 0, x: 29, y: 30, z: 0 });
      const before = s.clilocs(cook).length;
      make('charcoal');
      make('potash');
      assert.ok(
        !s
          .clilocs(cook)
          .slice(before)
          .some((n) => n === 1044487 || n === 1158882),
      );
    }
  });
});

describe("High Seas' distillery", () => {
  async function distillery() {
    const w = await world('hs');
    const COOKING = SKILL_NAMES.indexOf('Cooking');
    const distiller = w.person(1, 30, 30, { [COOKING]: 100 });
    const d = w.being(distiller);
    const service = w.s.world.services.get('distillery') as unknown as Distillery;
    const yeast = (resistance: number): Thing => {
      const one = d.pack!.add('yeast', 1, { apart: true })!;
      one.set('resistance', resistance);
      return one;
    };
    return { ...w, distiller, d, service, yeast };
  }

  test('whiskey: three yeast and three wheat wort into a barrel, which matures two days and pours ten bottles', async () => {
    const { s, distiller, d, service, yeast } = await distillery();
    const barrel = d.pack!.add('liquor barrel', 1)!;
    const yeasts = [yeast(5), yeast(5), yeast(5)];
    d.pack!.add('wheat wort', 3);
    service.choose(d, { liquor: 'whiskey', yeast: yeasts, mark: true, label: 'Old Smoky' });
    withLuck(0, () => service.distill(d, barrel));
    assert.ok(s.clilocs(distiller).includes(1150772), 'You succeed at your distillation attempt.');
    assert.equal(
      d.pack!.contents().filter((t) => t.kind === 'yeast' || t.kind === 'wheat wort').length,
      0,
    );
    const held = barrel.data['liquor'] as {
      liquor: string;
      bottles: number;
      matured: number;
      began: number;
    };
    assert.equal(held.liquor, 'whiskey');
    assert.equal(held.bottles, 10);
    assert.equal(held.matured - held.began, MATURING_MS);
    // Before it has matured, it says how long.
    service.useBarrel(barrel, d);
    assert.ok(s.clilocs(distiller).includes(1150806));
    assert.ok(s.clilocs(distiller).includes(1150814));
    const real = Date.now;
    Date.now = () => held.matured + 1;
    try {
      service.useBarrel(barrel, d);
    } finally {
      Date.now = real;
    }
    const bottle = d.pack!.contents().find((t) => t.kind === 'bottle of distilled liquor')!;
    assert.ok(bottle, 'a bottle is poured');
    assert.equal(bottle.data['liquor'], 'whiskey');
    assert.equal(bottle.data['label'], 'Old Smoky');
    assert.equal(bottle.data['distiller'], 'P1');
    assert.ok(s.clilocs(distiller).includes(1150815));
    assert.equal((barrel.data['liquor'] as { bottles: number }).bottles, 9);
  });

  test('akvavit matures at once, from half a pitcher of water; a failed attempt loses the yeast and half the rest', async () => {
    const { s, distiller, d, service, yeast } = await distillery();
    const barrel = d.pack!.add('liquor barrel', 1)!;
    const pitcher = d.pack!.add(0x1f9d, 1, { apart: true })!; // a pitcher of water, five uses
    d.pack!.add(0x1602, 3); // bowls of potatoes
    // Cooking, half of Alchemy and twelve for a resistance of one, over two and a half, in a hundred.
    service.choose(d, { liquor: 'akvavit', yeast: [yeast(1)] });
    assert.equal(
      service.chance(d, [1]),
      (d.skill('Cooking') + d.skill('Alchemy') / 2 + 12) / 2.5 / 100,
    );
    withLuck(0.99, () => service.distill(d, barrel));
    assert.ok(s.clilocs(distiller).includes(1150745));
    assert.equal(d.pack!.contents().filter((t) => t.kind === 'yeast').length, 0);
    assert.equal(pitcher.data['quantity'], 4);
    assert.equal(
      d
        .pack!.contents()
        .filter((t) => t.graphic === 0x1602)
        .reduce((sum, t) => sum + t.amount, 0),
      2,
    );
    d.pack!.add(0x1602, 1);
    service.choose(d, { yeast: [yeast(1)] });
    withLuck(0, () => service.distill(d, barrel));
    assert.equal(pitcher.data['quantity'], 1);
    service.useBarrel(barrel, d);
    assert.ok(d.pack!.contents().some((t) => t.kind === 'bottle of distilled liquor'));
  });

  test('brandy is four pitchers of wine, eight doubled, and makes the strong; the distillery opens its menu beside it', async () => {
    const { s, distiller, d, service, engine } = await distillery();
    const barrel = d.pack!.add('liquor barrel', 1)!;
    for (let i = 0; i < 8; i++) d.pack!.add(0x1f9b, 1, { apart: true }); // pitchers of wine
    service.choose(d, { liquor: 'brandy', strong: true });
    withLuck(0, () => service.distill(d, barrel));
    assert.ok(s.clilocs(distiller).includes(1150772));
    assert.equal((barrel.data['liquor'] as { strong: boolean }).strong, true);
    // A second distillation into a barrel that is maturing is refused.
    withLuck(0, () => service.distill(d, barrel));
    assert.ok(s.clilocs(distiller).includes(1150802));
    // The distillery's piece, used within two paces, opens the menu.
    const piece =
      s.scripts.engine &&
      s.world.items.create(15800, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    const before = s.packets(distiller, 0xdd).length + s.packets(distiller, 0xb0).length;
    service.useDistillery(s.scripts.thing(piece), d);
    assert.ok(s.packets(distiller, 0xdd).length + s.packets(distiller, 0xb0).length > before);
    void engine;
  });
});

describe('moonstone jewellery and Last Words', () => {
  test("a moonstone's colour follows its facet's moon, pale elsewhere", async () => {
    const { being, person } = await world('hs');
    assert.equal(moonstoneHue(2, 100), 934);
    // At the new moon (the clock's phase 7) the deepest of each moon.
    for (let x = 0; x < 5000; x += 7) {
      if (moonPhase(0, x) === 7) assert.equal(moonstoneHue(0, x), 34);
      if (moonPhase(1, x) === 7) assert.equal(moonstoneHue(1, x), 99);
      if (moonPhase(0, x) === 3) assert.equal(moonstoneHue(0, x), 934);
    }
    const p = being(person(1));
    const ring = p.give('moonstone ring')!;
    assert.equal(ring.data['artifact'], true);
    assert.equal(ring.hue, moonstoneHue(0, p.x));
  });

  test("Lord Denthe's journal is laid in the Prism, and starts Last Words", async () => {
    const { s, engine } = await world('ml', (s) => {
      s.world.content = {
        ...s.world.content,
        spawns: [
          {
            id: 'denthe',
            name: 'Spawner',
            file: 'felucca.xml',
            map: 0,
            x: 40,
            y: 40,
            z: 0,
            range: 2,
            max: 1,
            minDelay: 60,
            maxDelay: 60,
            entries: [{ kind: 'denthesjournal', max: 1 }],
          },
        ] as never,
      };
    });
    s.clock.advance(61_000);
    s.clock.advance(61_000);
    const lying = [];
    for (let x = 38; x <= 42; x++)
      for (let y = 38; y <= 42; y++)
        lying.push(
          ...s.world.items.at(0, x, y).filter((one) => one.data?.kind === 'denthes journal'),
        );
    assert.equal(lying.length, 1, 'the journal lies there');
    // Picked up and used, it offers Last Words.
    const finder = s.person(9, 'Finder', 40, 41);
    const journal = s.scripts.thing(lying[0]!);
    assert.ok(s.scripts.being(finder).pack!.contents().length >= 0);
    journal.putIn(s.scripts.being(finder).pack!);
    s.world.itemHandled?.(finder, lying[0]!, 'use', undefined);
    assert.ok(s.packets(finder, 0xdd).length + s.packets(finder, 0xb0).length > 0);
    void engine;
  });
});
