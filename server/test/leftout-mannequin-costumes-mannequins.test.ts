import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, equip, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mannequins } from '../scripts/game/features/mannequins/index.ts';
import { HOLIDAY_YEARS } from '../scripts/game/features/holiday-gifts/_data.ts';
import { scene, type Scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Mannequins (High Seas; the 2015 holiday gift's Mannequin Deed, Publish 91;
 * the description of Publish 107): placed in one's house, dressed on the
 * paperdoll, Customize Body, Switch Clothes, Rotate, Redeed, kept over a
 * restart, and what becomes of them with their house.
 */

const SHIRT = 0x1517,
  ROBE = 0x1f03,
  FEMALE_PLATE = 0x1c04,
  TALISMAN = 0x2f58;
const LAYERS: Readonly<Record<number, number>> = {
  [SHIRT]: 5,
  [ROBE]: 22,
  [FEMALE_PLATE]: 13,
  [TALISMAN]: 9,
};
const BODY_WINDOW = 0x5000 + 0x6e50,
  DESCRIPTION_WINDOW = 0x5000 + 0x6e51;
type Menu = { cliloc: number; range: number; run(): void }[];

async function world(era: EraKey = 'hs', s: Scene = scene()) {
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    LAYERS[graphic] !== undefined
      ? { ...traits(graphic), layer: LAYERS[graphic]!, container: false, stackable: false }
      : traits(graphic);
  s.clock.advance(1500);
  const mannequins = (): Mannequins & { menu(v: Being, t: Being): Menu } =>
    s.world.services.get('mannequins') as unknown as Mannequins & {
      menu(v: Being, t: Being): Menu;
    };
  const being = (m: Mobile): Being => s.scripts.being(m);
  const press = (m: Mobile, kind: number, button: number, text?: string): void => {
    const found = [...m.gumps.entries()].filter(([, open]) => open.typeId === kind).at(-1);
    assert.ok(found, `${m.name} has no such window open`);
    answerGump(m, found[0], found[1].typeId, {
      button,
      switches: [],
      text: new Map(text !== undefined ? [[1, text]] : []),
    });
  };
  /** Lifts something from the pack and drops it on someone's paperdoll. */
  const dress = (m: Mobile, thing: Thing, onto: Being): boolean => {
    assert.equal(lift(s.world, m, thing.serial, 1), undefined);
    equip(s.world, m, thing.serial, 0, onto.serial);
    const worn = s.world.items.get(thing.serial)!;
    if (worn.place.kind === 'equipped' && worn.place.parent === onto.serial) return true;
    // Refused: it went back to the pack.
    return false;
  };
  /** An owner standing in their own house, and its serial. */
  const housed = (): { owner: Mobile; house: number } => {
    const owner = s.person(1, 'Owner', 40, 46);
    const deed = being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    const house = [...s.world.houses.values()][0];
    assert.ok(house, 'the house stands');
    owner.x = 40;
    owner.y = 40;
    return { owner, house: house.serial };
  };
  const place = (owner: Mobile, at = { x: 39, y: 39 }): Creature => {
    const deed = being(owner).give('mannequin deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, at);
    const made = s.scripts.engine.creatures().find((one) => one.kind === 'mannequin');
    assert.ok(made, 'the mannequin stands');
    return made;
  };
  return { s, mannequins, being, press, dress, housed, place };
}

describe('mannequins: placing, dressing and the menu', () => {
  test('the deed places one in its owner house, facing south; not outside it, nor by a stranger', async () => {
    const w = await world('hs');
    const outsider = w.s.person(5, 'Outsider', 10, 10);
    const deed = w.being(outsider).give('mannequin deed', 1)!;
    assert.equal(deed.label, 1151602, 'Mannequin Deed');
    w.s.scripts.use(outsider, w.s.world.items.get(deed.serial)!);
    assert.equal(w.s.clilocs(outsider).at(-1), 502092, 'You must be in your house to do this.');
    const { owner, house } = w.housed();
    const guest = w.s.person(2, 'Guest', 41, 40);
    const theirs = w.being(guest).give('mannequin deed', 1)!;
    w.s.scripts.use(guest, w.s.world.items.get(theirs.serial)!);
    assert.equal(w.s.clilocs(guest).at(-1), 502096, 'You must own the house to do this.');
    const made = w.place(owner);
    assert.equal(made.facing, 4, 'facing south');
    assert.equal(made.body, 400);
    assert.equal(made.hue, 1828);
    assert.ok(made.invulnerable);
    assert.equal(w.mannequins().ownerOf(made), owner.serial);
    assert.deepEqual(
      w
        .mannequins()
        .inHouse(house)
        .map((one) => one.serial),
      [made.serial],
    );
    assert.ok(
      !w
        .being(owner)
        .pack!.contents()
        .some((one) => one.kind === 'mannequin deed'),
      'the deed is used up',
    );
    assert.ok(w.s.events.some((one) => one.type === 'mannequins.placed'));
  });

  test('its owner dresses it on the paperdoll and takes things off within two tiles; nobody else may', async () => {
    const w = await world('hs');
    const { owner } = w.housed();
    const made = w.place(owner);
    const shirt = w.being(owner).give(SHIRT, 1)!;
    assert.ok(w.dress(owner, shirt, made), 'the owner puts a shirt on it');
    assert.deepEqual(
      w
        .mannequins()
        .wornBy(made)
        .map((one) => [one.thing.serial, one.layer]),
      [[shirt.serial, 5]],
    );
    // A stranger near by may neither take it off nor put anything on it.
    const guest = w.s.person(2, 'Guest', 40, 39);
    assert.notEqual(lift(w.s.world, guest, shirt.serial, 1), undefined, 'not theirs to take');
    const robe = w.being(guest).give(ROBE, 1)!;
    assert.ok(!w.dress(guest, robe, made), 'not theirs to dress');
    // Its owner, from three tiles, may not either (Publish 75: within two).
    owner.x = 42;
    owner.y = 39;
    const ownRobe = w.being(owner).give(ROBE, 1)!;
    assert.ok(!w.dress(owner, ownRobe, made), 'too far to dress it');
    owner.x = 40;
    owner.y = 40;
    assert.equal(lift(w.s.world, owner, shirt.serial, 1), undefined, 'the owner takes it off');
  });

  test("what it wears is its people's and sex's: Customize Body, the game's window, sheds what no longer fits", async () => {
    const w = await world('hs');
    const { owner } = w.housed();
    const made = w.place(owner);
    const plate = w.being(owner).give(FEMALE_PLATE, 1)!;
    assert.ok(!w.dress(owner, plate, made), "a man's body does not take a woman's plate");
    const menu = w.mannequins().menu(w.being(owner), made);
    assert.deepEqual(
      menu.map((one) => [one.cliloc, one.range]),
      [
        [1151585, 4],
        [1151606, 2],
        [1151586, 2],
        [1151601, 2],
      ],
      'Customize Body, Switch Clothes, Rotate, Redeed: no description before Endless Journey',
    );
    menu.find((one) => one.cliloc === 1151585)!.run();
    w.press(owner, BODY_WINDOW, 5); // Female
    assert.equal(made.body, 401);
    assert.ok(w.dress(owner, plate, made), "a woman's body does");
    menu.find((one) => one.cliloc === 1151585)!.run();
    w.press(owner, BODY_WINDOW, 2); // Elf
    assert.equal(made.body, 606, 'an elven woman');
    menu.find((one) => one.cliloc === 1151585)!.run();
    w.press(owner, BODY_WINDOW, 4); // Male
    assert.equal(made.body, 605, 'an elven man');
    assert.ok(
      w
        .being(owner)
        .pack!.contents()
        .some((one) => one.serial === plate.serial),
      "the plate is back in the owner's pack",
    );
    assert.ok(w.s.clilocs(owner).includes(1151641), '~1_COUNT~ items could not be swapped...');
    // A gargoyle body: no human clothes swapped with a human.
    menu.find((one) => one.cliloc === 1151585)!.run();
    w.press(owner, BODY_WINDOW, 3);
    assert.equal(made.body, 666);
    assert.ok(
      !w
        .mannequins()
        .menu(w.being(owner), made)
        .some((one) => one.cliloc === 1151606),
      'a human does not switch clothes with a gargoyle mannequin',
    );
  });

  test('Switch Clothes, Rotate and Redeed', async () => {
    const w = await world('hs');
    const { owner } = w.housed();
    const made = w.place(owner);
    const robe = w.being(owner).give(ROBE, 1)!;
    assert.ok(w.dress(owner, robe, made));
    const shirt = w.being(owner).give(SHIRT, 1)!;
    assert.ok(w.being(owner).putOn(shirt, 5));
    const menu = w.mannequins().menu(w.being(owner), made);
    menu.find((one) => one.cliloc === 1151606)!.run();
    assert.ok(w.s.clilocs(owner).includes(1151607), 'You quickly swap clothes with the mannequin.');
    assert.equal(w.s.world.items.get(robe.serial)!.place.kind, 'equipped');
    assert.equal(
      (w.s.world.items.get(robe.serial)!.place as { parent: number }).parent,
      owner.serial,
    );
    assert.equal(
      (w.s.world.items.get(shirt.serial)!.place as { parent: number }).parent,
      made.serial,
    );
    menu.find((one) => one.cliloc === 1151586)!.run();
    assert.equal(made.facing, 5, 'turned an eighth');
    assert.ok(w.s.clilocs(owner).includes(1151587));
    menu.find((one) => one.cliloc === 1151601)!.run();
    assert.ok(made.gone, 'it is gone');
    const pack = w.being(owner).pack!.contents();
    assert.ok(
      pack.some((one) => one.kind === 'mannequin deed'),
      'its deed',
    );
    assert.ok(
      pack.some((one) => one.serial === shirt.serial),
      'and what it wore',
    );
  });

  test('a talisman only from Endless Journey, and then nothing Owned by anyone', async () => {
    for (const [era, takes] of [
      ['tol', false],
      ['ej', true],
    ] as const) {
      const w = await world(era);
      const { owner } = w.housed();
      const made = w.place(owner);
      const plain = w.being(owner).give(TALISMAN, 1)!;
      assert.equal(w.dress(owner, plain, made), takes, `a talisman in ${era}`);
      if (era === 'ej') {
        assert.equal(w.s.world.items.get(plain.serial)!.place.kind, 'equipped');
        assert.equal(lift(w.s.world, owner, plain.serial, 1), undefined);
        drop(w.s.world, owner, plain.serial, 0, 0, 0, w.being(owner).pack!.serial);
        const bound = w.being(owner).give('talisman', 1)!;
        const state = bound.data['talisman'] as Record<string, unknown>;
        bound.set('talisman', { ...state, blessed: true, owner: owner.serial, ownerName: 'Owner' });
        assert.ok(!w.dress(owner, bound, made), 'Publish 100: "Owned by" items no longer');
      }
    }
  });

  test("from Endless Journey its description, the game's window, shown in its tooltip", async () => {
    const w = await world('ej');
    const { owner } = w.housed();
    const made = w.place(owner);
    const menu = w.mannequins().menu(w.being(owner), made);
    assert.equal(menu[0]?.cliloc, 1159411, 'Add Description');
    menu[0]!.run();
    w.press(owner, DESCRIPTION_WINDOW, 1, 'Plate of the Ages');
    assert.ok(w.s.clilocs(owner).includes(1159412), 'Updated');
    assert.equal(w.mannequins().descriptionOf(made), 'Plate of the Ages');
    const lines = (
      w.s.world.services.get('mannequins') as unknown as {
        beingTooltip(who: Being): { cliloc: number; args?: string }[];
      }
    ).beingTooltip(made);
    assert.deepEqual(lines, [{ cliloc: 1159410, args: 'Plate of the Ages' }]);
    menu[0]!.run();
    w.press(owner, DESCRIPTION_WINDOW, 1, '');
    assert.equal(w.mannequins().descriptionOf(made), '', 'a blank one takes it away');
    menu[0]!.run();
    w.press(owner, DESCRIPTION_WINDOW, 1, 'x'.repeat(60));
    assert.equal(w.mannequins().descriptionOf(made).length, 44, 'forty-four letters at most');
  });
});

describe('mannequins: kept, and with their house', () => {
  test('a restart keeps it where it stood, its owner, its clothes, standing still', async () => {
    const w = await world('ej');
    const { owner, house } = w.housed();
    const made = w.place(owner);
    const robe = w.being(owner).give(ROBE, 1)!;
    assert.ok(w.dress(owner, robe, made));
    w.mannequins().setDescription(made, 'kept');
    const again = await world('ej', w.s.restart());
    const kept = again.mannequins().inHouse(house);
    assert.equal(kept.length, 1);
    const one = kept[0]!;
    assert.equal(one.serial, made.serial);
    assert.equal(again.mannequins().ownerOf(one), owner.serial);
    assert.equal(again.mannequins().descriptionOf(one), 'kept');
    assert.deepEqual(
      again
        .mannequins()
        .wornBy(one)
        .map((worn) => worn.thing.serial),
      [robe.serial],
    );
    const x = one.x;
    again.s.clock.advance(30_000);
    assert.equal(one.x, x, 'it does not wander');
  });

  test('its house pulled down, it is left as its deed with its clothes; a design begun, into the moving crate', async () => {
    const w = await world('hs');
    const { owner, house } = w.housed();
    const made = w.place(owner);
    const robe = w.being(owner).give(ROBE, 1)!;
    assert.ok(w.dress(owner, robe, made));
    w.mannequins().houseRedesigned(house);
    assert.ok(made.gone);
    const crated = w.s.scripts.engine.creatures().some((one) => one.kind === 'mannequin');
    assert.ok(!crated, 'no mannequin stands');
    const robeNow = w.s.world.items.get(robe.serial)!;
    assert.equal(robeNow.place.kind, 'container', 'the robe is packed in the crate');
    const second = w.place(owner);
    const shirt = w.being(owner).give(SHIRT, 1)!;
    assert.ok(w.dress(owner, shirt, second));
    const spot = { x: second.x, y: second.y };
    w.mannequins().houseFalling(house);
    assert.ok(second.gone);
    const left = [...w.s.world.items.at(0, spot.x, spot.y)].map((one) => w.s.scripts.thing(one));
    assert.ok(
      left.some((one) => one.kind === 'mannequin deed'),
      'its deed where it stood',
    );
    assert.ok(
      left.some((one) => one.serial === shirt.serial),
      'and its shirt',
    );
  });

  test('none before High Seas', async () => {
    const w = await world('sa');
    const m = w.s.person(5, 'Early', 10, 10);
    assert.equal(w.being(m).give('mannequin deed', 1), undefined, 'no such deed in Stygian Abyss');
  });

  test("2015's holiday token offers the Mannequin Deed", () => {
    const year = HOLIDAY_YEARS.find((one) => one.year === 2015)!;
    assert.deepEqual(
      year.choices.map((one) => one.key),
      ['nutcracker recipe', 'mannequin deed', 'runic atlas recipe'],
    );
  });
});
