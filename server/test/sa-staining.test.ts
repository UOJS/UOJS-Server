import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { createLogger } from '../src/log.ts';
import { loadContent, type CraftRecipe } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Staining } from '../scripts/game/crafting/staining.ts';
import { mix } from '../scripts/game/crafting/_staining.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [TINKER_TOOLS, SKILLET, MORTAR, SCRIBES_PEN] = [0x1eb8, 0x097f, 0x0e9b, 0x0fbf];
const BOTTLE = 0x0f0e;
const ROBE = 0x1f03,
  SHIRT = 0x1517,
  BAG = 0x0e76;
const INGOT = 0x1bf2;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}
type Menu = { cliloc: number; run: () => void }[];

/** The content folder's own recipes, as the extractor wrote them. */
const real = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);

async function world(era: EraKey = 'sa') {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: real.crafts } as typeof s.world.content;
  // The snakes, which the test world does not have of itself.
  const snakes = new Set(['silverserpent', 'giantserpent']);
  for (const kind of await bestiary()) if (snakes.has(kind.key)) s.scripts.builtin(kind);
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const staining = (): Staining & { thingMenu(viewer: Being, thing: Thing): Menu } =>
    s.world.services.get('staining') as unknown as Staining & {
      thingMenu(viewer: Being, thing: Thing): Menu;
    };
  const tool = (m: Mobile, graphic: number): Thing => s.scripts.thing(s.give(m, graphic));
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting()
      .recipes(trade)
      .find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  /** Makes something, and says what was told and what came of it. */
  const make = (m: Mobile, with_: Thing, trade: string, label: string, pick?: Thing) => {
    const [told, clilocs] = [s.told(m).length, s.clilocs(m).length];
    const before = new Set(
      being(m)
        .pack!.contents()
        .map((one) => one.serial),
    );
    withLuck(0, () => {
      crafting().make(being(m), with_, trade, recipe(trade, label));
      if (pick) s.pick(m, s.world.items.get(pick.serial)!);
      s.clock.advance(2600);
    });
    return {
      told: s.told(m).slice(told),
      clilocs: s.clilocs(m).slice(clilocs),
      made: being(m)
        .pack!.contents()
        .find((one) => !before.has(one.serial)),
    };
  };
  /** A plant in the pack, grown and set to decorative, of a colour. */
  const decorativePlant = (m: Mobile, hue: string, status = 10): Thing => {
    const plant = being(m).pack!.add('plant')!;
    plant.set('plant', { status, type: 'campion flowers', hue, showType: false, level: 'owner' });
    return plant;
  };
  /** Something of plants given a colour. */
  const coloured = (m: Mobile, kind: string, colour: string, amount = 1): Thing => {
    const made = being(m).pack!.add(kind, amount, { apart: true })!;
    staining().colour(made, colour);
    return made;
  };
  const inPack = (m: Mobile, kind: string): Thing[] =>
    being(m)
      .pack!.contents()
      .filter((one) => (one.kind ?? (one.graphic === 0x4022 ? 'plant clippings' : '')) === kind);
  return { s, being, crafting, staining, tool, recipe, make, decorativePlant, coloured, inPack };
}

describe("Stygian Abyss's staining", () => {
  test("the recipes are the content folder's, of Stygian Abyss: clippers, pigments, dyes, the scroll binder, the flute", async () => {
    const recipes = (trade: string): CraftRecipe[] => [...(real.crafts[trade]?.recipes ?? [])];
    const of = (trade: string, label: string): CraftRecipe | undefined =>
      recipes(trade).find((one) => one.label === label);
    assert.equal(of('Tinkering', 'clippers')?.needs[0]?.amount, 4);
    for (const trade of ['Cooking', 'Alchemy']) {
      assert.deepEqual(
        of(trade, 'plant pigment')?.needs.map((need) => need.label),
        ['plant clippings', 'bottle'],
      );
      assert.deepEqual(
        of(trade, 'natural dye')?.needs.map((need) => need.label),
        ['plant pigment', 'color fixative'],
      );
      assert.equal(of(trade, 'natural dye')?.since, 'sa');
    }
    assert.deepEqual(of('Cooking', 'plant pigment')?.skill, [75, 100]);
    assert.deepEqual(of('Alchemy', 'natural dye')?.skill, [75, 100]);
    assert.equal(of('Inscription', 'scroll binder deed')?.needs[0]?.label, 'wood pulp');
    // The flute: fifteen boards and three luminescent fungi (Publish 61), and Musicianship.
    const flute = of('Carpentry', 'snake charmer flute');
    assert.deepEqual(
      flute?.needs.map((need) => [need.label, need.amount]),
      [
        ['board', 15],
        ['luminescent fungi', 3],
      ],
    );
    assert.equal(flute?.alsoSkills?.[0]?.skill, skill('Musicianship'));

    const w = await world();
    const crafted = (trade: string): string[] =>
      w
        .crafting()
        .recipes(trade)
        .map((one) => one.label);
    assert.ok(crafted('Tinkering').includes('clippers'));
    assert.ok(crafted('Cooking').includes('plant pigment'));
    assert.ok(crafted('Alchemy').includes('natural dye'));
    assert.ok(crafted('Inscription').includes('scroll binder'));
    assert.ok(crafted('Carpentry').includes('snake charmer flute'));
    // Before Stygian Abyss there is none of it.
    const early = await world('ml');
    const before = (trade: string): string[] =>
      early
        .crafting()
        .recipes(trade)
        .map((one) => one.label);
    assert.equal(before('Tinkering').includes('clippers'), false);
    assert.equal(before('Cooking').includes('plant pigment'), false);
    assert.equal(before('Inscription').includes('scroll binder'), false);
    assert.equal(early.s.world.services.get('staining'), undefined);
    assert.equal(early.s.scripts.engine.named('natural dye')?.kind, undefined);
  });

  test('clippers cut a decorative plant into clippings or reeds of its colour, as set from their menu', async () => {
    const w = await world();
    const m = w.s.person(1, 'Gardener', 30, 30);
    const me = w.being(m);
    const clippers = me.give('clippers')!;
    assert.equal(clippers.hue, 1168);
    const uses = Number(clippers.data['uses']);
    assert.ok(uses >= 25 && uses <= 75);
    // A plant still growing will not do.
    const growing = w.decorativePlant(m, 'red', 9);
    w.staining().useClippers(clippers, me);
    w.s.pick(m, w.s.world.items.get(growing.serial)!);
    assert.equal(w.s.clilocs(m).at(-1), 1112119);
    assert.equal(growing.exists, true);
    // Decorative: clippings of its colour, the plant gone, a use spent.
    const plant = w.decorativePlant(m, 'bright red');
    w.staining().useClippers(clippers, me);
    assert.equal(w.s.clilocs(m).at(-1), 1112118);
    w.s.pick(m, w.s.world.items.get(plant.serial)!);
    assert.equal(plant.exists, false);
    const [clippings] = w.inPack(m, 'plant clippings');
    assert.equal(clippings?.name, 'bright red plant clippings');
    assert.equal(clippings?.hue, 0x21);
    assert.equal(w.staining().colourOf(clippings!), 'bright red');
    assert.equal(Number(clippers.data['uses']), uses - 1);
    // A second of the colour goes on the same pile.
    const again = w.decorativePlant(m, 'bright red');
    w.staining().useClippers(clippers, me);
    w.s.pick(m, w.s.world.items.get(again.serial)!);
    assert.equal(w.inPack(m, 'plant clippings').length, 1);
    assert.equal(clippings?.amount, 2);
    // Set to cut reeds, from the menu: dry reeds.
    const menu = w.staining().thingMenu(me, clippers);
    assert.deepEqual(
      menu.map((entry) => entry.cliloc),
      [1112282, 1112283],
    );
    menu[1]!.run();
    assert.equal(w.s.clilocs(m).at(-1), 1112286);
    menu[1]!.run();
    assert.equal(w.s.clilocs(m).at(-1), 1112287);
    const reedy = w.decorativePlant(m, 'green');
    w.staining().useClippers(clippers, me);
    w.s.pick(m, w.s.world.items.get(reedy.serial)!);
    const [reeds] = w.inPack(m, 'dry reeds');
    assert.equal(reeds?.name, 'green dry reeds');
    // The last use breaks them.
    clippers.set('uses', 1);
    const last = w.decorativePlant(m, 'plain');
    w.staining().useClippers(clippers, me);
    w.s.pick(m, w.s.world.items.get(last.serial)!);
    assert.equal(w.s.clilocs(m).at(-1), 1112126);
    assert.equal(clippers.exists, false);
  });

  test('a pigment of clippings keeps their colour, and with two colours the maker picks which', async () => {
    const w = await world();
    const m = w.s.person(1, 'Cook', 30, 30, { [skill('Cooking')]: 100 });
    const me = w.being(m);
    const skillet = w.tool(m, SKILLET);
    const red = w.coloured(m, 'plant clippings', 'red');
    me.pack!.add(BOTTLE, 2);
    const first = w.make(m, skillet, 'Cooking', 'plant pigment');
    assert.equal(first.made?.kind, 'plant pigment');
    assert.equal(first.made?.name, 'red plant pigment');
    assert.equal(first.made?.hue, 1652);
    assert.equal(red.exists, false);
    // Blue and yellow clippings both in the pack: pointed at the yellow, only it is spent.
    const blue = w.coloured(m, 'plant clippings', 'blue');
    const yellow = w.coloured(m, 'plant clippings', 'yellow');
    const second = w.make(m, skillet, 'Cooking', 'plant pigment', yellow);
    assert.equal(w.staining().colourOf(second.made!), 'yellow');
    assert.equal(yellow.exists, false);
    assert.equal(blue.exists, true);
    // A pigment is put up in a bottle, but is no potion: the maker is not told one was poured.
    const mortar = w.tool(m, MORTAR);
    me.setSkill('Alchemy', 100);
    me.pack!.add(BOTTLE, 1);
    const third = w.make(m, mortar, 'Alchemy', 'plant pigment');
    assert.equal(third.made?.name, 'blue plant pigment');
    assert.equal(third.clilocs.includes(500279), false);
  });

  test('pigments mix by the chart; it takes skill, more for black and white; saturated ones do not', async () => {
    const w = await world();
    const m = w.s.person(1, 'Mixer', 30, 30, { [skill('Alchemy')]: 80 });
    const me = w.being(m);
    const mixing = (used: Thing, on: Thing): number | undefined => {
      w.staining().usePigment(used, me);
      if (w.s.clilocs(m).at(-1) === 1112123) w.s.pick(m, w.s.world.items.get(on.serial)!);
      return w.s.clilocs(m).at(-1);
    };
    const red = w.coloured(m, 'plant pigment', 'red');
    const blue = w.coloured(m, 'plant pigment', 'blue');
    const bottles = (): number =>
      me
        .pack!.contents()
        .filter((one) => one.graphic === BOTTLE)
        .reduce((sum, one) => sum + one.amount, 0);
    const had = bottles();
    mixing(red, blue);
    assert.equal(red.exists, false, 'the pigment used is spent');
    assert.equal(w.staining().colourOf(blue), 'purple');
    assert.equal(blue.name, 'purple plant pigment');
    assert.equal(bottles(), had + 1, 'its bottle is left');
    // The chart is not the same both ways: orange on red is orange, red on orange is red.
    assert.equal(mix('orange', 'red'), 'orange');
    assert.equal(mix('red', 'orange'), 'red');
    assert.equal(mix('plain', 'black'), 'metal');
    assert.equal(mix('white', 'green'), 'ice green');
    // Purple is still a colour of two: plain on it makes it bright, and bright is saturated.
    const plain = w.coloured(m, 'plant pigment', 'plain');
    mixing(plain, blue);
    assert.equal(w.staining().colourOf(blue), 'bright purple');
    const yellow = w.coloured(m, 'plant pigment', 'yellow');
    assert.equal(mixing(yellow, blue), 1112125);
    assert.equal(mixing(blue, yellow), 1112125);
    // Two of a colour are not mixed.
    const yellow2 = w.coloured(m, 'plant pigment', 'yellow');
    assert.equal(mixing(yellow, yellow2), 1112242);
    // Black is unstable: a grandmaster's.
    const black = w.coloured(m, 'plant pigment', 'black');
    assert.equal(mixing(black, yellow), 1112213);
    me.setSkill('Alchemy', 100);
    mixing(black, yellow);
    assert.equal(w.staining().colourOf(yellow), 'dark yellow');
    // Too little skill for any of it.
    me.setSkill('Alchemy', 50);
    const green = w.coloured(m, 'plant pigment', 'green');
    assert.equal(mixing(green, yellow2), 1112214);
  });

  test('a natural dye of a pigment and fixative keeps its colour and dyes what Publish 60 names, five times', async () => {
    const w = await world();
    // The test world has no client data: a robe and a shirt are worn, a bag holds things, as the client's data says.
    const traits = w.s.world.traits.bind(w.s.world);
    w.s.world.traits = (id: number) =>
      id === ROBE
        ? { layer: 22, container: false, stackable: false }
        : id === SHIRT
          ? { layer: 5, container: false, stackable: false }
          : id === BAG
            ? { layer: 0, container: true, stackable: false }
            : traits(id);
    const m = w.s.person(1, 'Dyer', 30, 30, { [skill('Alchemy')]: 100 });
    const me = w.being(m);
    w.coloured(m, 'plant pigment', 'dark green');
    me.give('color fixative');
    const dye = w.make(m, w.tool(m, MORTAR), 'Alchemy', 'natural dye').made!;
    assert.equal(dye.kind, 'natural dye');
    assert.equal(dye.name, 'dark green natural dye');
    assert.equal(Number(dye.data['uses']), 5);
    const dyeing = (thing: Thing): number | undefined => {
      w.staining().useDye(dye, me);
      w.s.pick(m, w.s.world.items.get(thing.serial)!);
      return w.s.clilocs(m).at(-1);
    };
    const robe = me.pack!.add(ROBE)!;
    dyeing(robe);
    assert.equal(robe.hue, 1425);
    assert.equal(Number(dye.data['uses']), 4);
    // A bag, and a spellbook.
    const bag = me.pack!.add(BAG)!;
    dyeing(bag);
    assert.equal(bag.hue, 1425);
    const book = me.pack!.contents().find((one) => one.graphic === 0x0efa)!;
    dyeing(book);
    assert.equal(book.hue, 1425);
    // Not ingots; not what is worn.
    const ingots = me.pack!.add(INGOT, 5)!;
    assert.equal(dyeing(ingots), 1042083);
    assert.equal(ingots.hue, 0);
    const worn = me.dress(ROBE, 22);
    assert.equal(dyeing(worn), 1060640);
    // The fifth use is its last.
    const shirt = me.pack!.add(SHIRT)!;
    dyeing(shirt);
    dyeing(me.pack!.add(SHIRT)!);
    assert.equal(dye.exists, false);
  });

  test('reeds keep their colour into softened reeds, and a basket that of its reeds', async () => {
    const w = await world();
    const m = w.s.person(1, 'Weaver', 30, 30, { [skill('Tinkering')]: 100 });
    const me = w.being(m);
    me.save('basketWeaving', true);
    const tools = w.tool(m, TINKER_TOOLS);
    w.coloured(m, 'dry reeds', 'red');
    me.pack!.add('scouring toxin', 2);
    const softened = w.make(m, tools, 'Tinkering', 'softened reeds').made!;
    assert.equal(softened.name, 'red softened reeds');
    assert.equal(w.staining().colourOf(softened), 'red');
    w.coloured(m, 'softened reeds', 'red');
    me.pack!.add('shaft', 3);
    const basket = w.make(m, tools, 'Tinkering', 'round basket').made!;
    assert.equal(basket.hue, 0x66d);
  });

  test('a silver serpent: its venom one time in five on its body, and milked while charmed', async () => {
    const w = await world();
    const m = w.s.person(1, 'Milker', 30, 30);
    const me = w.being(m);
    const serpent = w.s.npcs.spawn('silverserpent', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const vial = me.give('empty venom vial')!;
    const milk = (target: Mobile): number | undefined => {
      w.staining().useVial(vial, me);
      assert.equal(w.s.clilocs(m).at(-1), 1112222);
      withLuck(0, () => w.s.pick(m, target));
      return w.s.clilocs(m).at(-1);
    };
    // Not charmed: nothing.
    assert.equal(milk(serpent), 1112218);
    // Held by a snake charmer's charm: its venom.
    (
      w.s.world.services.get('sa-peerless') as unknown as { useFlute(f: Thing, by: Being): void }
    ).useFlute(me.give('snake charmer flute')!, me);
    w.s.pick(m, serpent);
    w.s.pick(m, { x: 32, y: 30 });
    assert.equal(milk(serpent), 1112219);
    assert.equal(vial.exists, false);
    assert.equal(w.inPack(m, 'silver serpent venom').length, 1);
    const another = me.give('empty venom vial')!;
    w.staining().useVial(another, me);
    w.s.pick(m, serpent);
    assert.equal(w.s.clilocs(m).at(-1), 1112223);
    // On anything else: the vial says so.
    const other = w.s.npcs.spawn('giantserpent', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
    w.staining().useVial(another, me);
    w.s.pick(m, other);
    assert.equal(w.s.clilocs(m).at(-1), 1112221);
    // Slain, one time in five its body holds its venom.
    const slain = w.s.npcs.spawn('silverserpent', { map: 0, x: 33, y: 30, z: 0 }, 0)!;
    withLuck(0.1, () => w.s.combat.kill(slain, m));
    const body = [...w.s.world.items.all()].find(
      (one) => one.itemId === 0x2006 && one.place.kind === 'world' && one.place.x === 33,
    );
    assert.ok(body, 'a body');
    assert.ok(
      w.s.world.items
        .childrenOf(body.serial)
        .some((one) => w.s.scripts.thing(one)?.kind === 'silver serpent venom'),
    );
  });
});

describe("Stygian Abyss's scroll binder", () => {
  test('a scribe makes it of wood pulp; it is cursed, and binds eight scrolls of 105 into one of 110', async () => {
    const w = await world();
    const m = w.s.person(1, 'Scribe', 30, 30, { [skill('Inscription')]: 125 });
    const me = w.being(m);
    me.give('wood pulp');
    const binder = w.make(m, w.tool(m, SCRIBES_PEN), 'Inscription', 'scroll binder').made!;
    assert.equal(binder.kind, 'scroll binder');
    assert.equal(binder.data['cursed'], true);
    assert.equal(binder.hue, 1636);
    const power = (skillName: string, value: number): Thing => {
      const scroll = me.give('power scroll')!;
      scroll.set('skill', skillName);
      scroll.set('value', value);
      return scroll;
    };
    const bind = (target: Thing, using = binder): number | undefined => {
      w.s.scripts.use(m, w.s.world.items.get(using.serial)!);
      w.s.pick(m, w.s.world.items.get(target.serial)!);
      return w.s.clilocs(m).at(-1);
    };
    // The highest is never bound.
    assert.equal(bind(power('Magery', 120)), 1113144);
    bind(power('Magery', 105));
    assert.equal(binder.data['binds'], 'power');
    assert.equal(Number(binder.data['needed']), 8);
    // Another skill or value does not match.
    assert.equal(bind(power('Archery', 105)), 1113143);
    assert.equal(bind(power('Magery', 110)), 1113143);
    for (let i = 0; i < 6; i++) bind(power('Magery', 105));
    assert.equal(Number(binder.data['has']), 7);
    assert.equal(bind(power('Magery', 105)), 1113145);
    assert.equal(binder.exists, false);
    const made = w
      .inPack(m, 'power scroll')
      .find((one) => Number(one.data['value']) === 110 && one.data['skill'] === 'Magery');
    assert.ok(made, 'a scroll of 110');
  });

  test('stat scrolls, scrolls of transcendence to 2.0 or 5.0, and one binder poured into another', async () => {
    const w = await world();
    const m = w.s.person(1, 'Binder', 30, 30);
    const me = w.being(m);
    const use = (binder: Thing, target: Thing): number | undefined => {
      w.s.scripts.use(m, w.s.world.items.get(binder.serial)!);
      w.s.pick(m, w.s.world.items.get(target.serial)!);
      return w.s.clilocs(m).at(-1);
    };
    const stat = (value: number): Thing => {
      const scroll = me.give('stat cap scroll')!;
      scroll.set('value', value);
      return scroll;
    };
    const statBinder = me.give('scroll binder')!;
    for (let i = 0; i < 5; i++) use(statBinder, stat(230));
    assert.equal(use(statBinder, stat(230)), 1113145);
    assert.ok(w.inPack(m, 'stat cap scroll').some((one) => Number(one.data['value']) === 235));

    const sot = (value: number, skillName = 'Magery'): Thing => {
      const scroll = me.give('scroll of transcendence')!;
      scroll.set('skill', skillName);
      scroll.set('value', value);
      return scroll;
    };
    const sotBinder = me.give('scroll binder')!;
    use(sotBinder, sot(1.2));
    assert.equal(Number(sotBinder.data['needed']), 2);
    assert.equal(use(sotBinder, sot(0.5, 'Archery')), 1113143);
    assert.equal(use(sotBinder, sot(0.8)), 1113145);
    assert.ok(
      w.inPack(m, 'scroll of transcendence').some((one) => Number(one.data['value']) === 2),
    );
    // Past 2.0 it binds on to 5.0.
    const toFive = me.give('scroll binder')!;
    use(toFive, sot(1.5));
    use(toFive, sot(1.5));
    assert.equal(Number(toFive.data['needed']), 5);
    assert.equal(Number(toFive.data['has']), 3);
    // Two binders of the same sort: one poured into the other.
    const other = me.give('scroll binder')!;
    use(other, sot(1));
    use(toFive, other);
    assert.equal(other.exists, false);
    assert.equal(Number(toFive.data['has']), 4);
  });

  test('cursed: it goes to the body even from the young, who keep the rest', async () => {
    const w = await world();
    const m = w.s.person(1, 'Fresh', 30, 30);
    const me = w.being(m);
    me.save('young', true);
    const binder = me.give('scroll binder')!;
    const dagger = w.s.give(m, 0x0f52);
    const killer = w.s.person(2, 'Elder', 31, 30);
    w.s.combat.kill(m, killer);
    const pack = w.s.world.items.equippedOn(m.serial, 21)!;
    assert.ok(w.s.world.items.isWithin(w.s.world.items.get(dagger.serial)!, pack));
    assert.equal(w.s.world.items.isWithin(w.s.world.items.get(binder.serial)!, pack), false);
  });
});
