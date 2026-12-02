import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, CARPENTRY, STEALING, FENCING, ARCHERY, TAILORING] = [
  skill('Blacksmithy'),
  skill('Carpentry'),
  skill('Stealing'),
  skill('Fencing'),
  skill('Archery'),
  skill('Tailoring'),
];
const TONGS = 0x0fbb,
  INGOT = 0x1bf2,
  HATCHET = 0x0f43,
  SAW = 0x1034,
  BOARD = 0x1bd7;
const FORGE = 0x0fb1,
  ANVIL = 0x0faf,
  ANVIL_SOUTH = 0x0fb0,
  DUMMY = 0x1074,
  DIP = 0x1ec0,
  BUTTE = 0x100a,
  DART_BOARD = 0x1e2e;
const BOW = 0x13b2,
  ARROW = 0x0f3f,
  DAGGER = 0x0f52,
  WHEAT = 0x1ebd;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

/**
 * The test map with a house on it: a stone-and-plaster house whose centre is
 * at 40, 40, owned by the first person. Inside are 39..41 by 39..41; its door
 * is at 40, 42, so the row at 41 is beside the door; its north wall is at 38.
 */
async function home(era?: 'aos' | 'ml' | 'hs') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const owner = s.person(1, 'Owner', 40, 46, {
    [SMITHING]: 100,
    [CARPENTRY]: 100,
    [TAILORING]: 100,
  });
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  /** Hands someone a deed and has them aim it at a spot: what they were told, and what stands there now. */
  const placeDeed = (
    who: Mobile,
    kind: string,
    at: { x: number; y: number },
  ): number | undefined => {
    const made = being(who).give(kind, 1)!;
    const before = s.clilocs(who).length;
    s.scripts.use(who, s.world.items.get(made.serial)!);
    s.pick(who, at);
    return s.clilocs(who).slice(before).at(-1);
  };
  const lying = (graphic: number): ItemRecord | undefined =>
    [...s.world.items.all()].find((item) => item.itemId === graphic && item.place.kind === 'world');
  const carried = (who: Mobile, kind: string): ItemRecord | undefined => {
    const pack = s.world.items.equippedOn(who.serial, 21)!;
    return [...s.world.items.all()].find(
      (item) => item.data?.kind === kind && s.world.items.isWithin(item, pack),
    );
  };
  const makeCoOwner = (who: Mobile): void => {
    const key = `house:${house.serial}`;
    const kept = s.world.scriptData.get('houses')?.get(key) as { coOwners: number[] };
    s.world.setScriptData('houses', key, { ...kept, coOwners: [...kept.coOwners, who.serial] });
  };
  return { s, owner, house, being, placeDeed, lying, carried, makeCoOwner };
}

describe('house add-ons', () => {
  test('an add-on with a piece that stands above the floor is placed, that piece raised', async () => {
    const { s, owner, placeDeed, lying } = await home('hs');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    assert.equal(placeDeed(owner, 'small display case south deed', { x: 39, y: 40 }), undefined);
    const [stand, glass] = [lying(0x0b0a), lying(0x0b0c)];
    assert.ok(stand?.fixed && glass?.fixed, 'both pieces stand');
    assert.equal(
      glass.place.kind === 'world' && stand.place.kind === 'world'
        ? glass.place.z - stand.place.z
        : undefined,
      3,
      'the glass three above its stand',
    );
  });

  test('a deed places its add-on only inside a house its user owns or co-owns, on clear floor, away from the door and, for a dart board, on a wall', async () => {
    const { s, owner, house, placeDeed, lying, carried, makeCoOwner } = await home();
    // Outside the house, and beside its door: the deed is kept.
    assert.equal(
      placeDeed(owner, 'small forge deed', { x: 44, y: 44 }),
      500274,
      'You can only place this in a house that you own!',
    );
    assert.equal(
      placeDeed(owner, 'small forge deed', { x: 40, y: 41 }),
      500271,
      'You cannot build near the door.',
    );
    assert.equal(
      [...s.world.items.all()].filter((item) => item.data?.kind === 'small forge deed').length,
      2,
      'both deeds are kept',
    );
    // On clear floor it stands, part of the house: fixed, and its deed used up.
    placeDeed(owner, 'small forge deed', { x: 40, y: 39 });
    const forge = lying(FORGE);
    assert.ok(forge && forge.fixed, 'the forge stands, and is fixed');
    assert.deepEqual(
      [
        forge.place.kind === 'world' && forge.place.x,
        forge.place.kind === 'world' && forge.place.y,
      ],
      [40, 39],
    );
    assert.equal(
      [...s.world.items.all()].filter((item) => item.data?.kind === 'small forge deed').length,
      2,
      'the third is used up',
    );
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'house.addon.placed')
        .map((e) => [e.data['addon'], e.data['house']]),
      [['small forge', house.serial]],
    );
    // Nothing else may stand where it does.
    assert.equal(
      placeDeed(owner, 'anvil east deed', { x: 40, y: 39 }),
      500269,
      'You cannot build that there.',
    );
    // A stranger may not place one; a co-owner may.
    const stranger = s.person(2, 'Stranger', 40, 45);
    assert.equal(placeDeed(stranger, 'anvil east deed', { x: 41, y: 39 }), 500274);
    const friend = s.person(3, 'Friend', 40, 45);
    makeCoOwner(friend);
    placeDeed(friend, 'anvil east deed', { x: 41, y: 39 });
    assert.ok(lying(ANVIL)?.fixed, 'the co-owner placed an anvil');
    assert.equal(carried(friend, 'anvil east deed'), undefined);
    // A dart board hangs on a wall: the south-facing one against the north wall, not in the middle of the floor.
    assert.equal(
      placeDeed(owner, 'dart board east deed', { x: 40, y: 40 }),
      500268,
      'This object needs to be mounted on something.',
    );
    placeDeed(owner, 'dart board south deed', { x: 39, y: 39 });
    assert.ok(lying(DART_BOARD)?.fixed, 'the dart board hangs on the north wall');
    // Every piece must have room: a large forge four tiles long runs into the east wall.
    assert.equal(placeDeed(owner, 'large forge south deed', { x: 39, y: 40 }), 500269);
  });

  test("Mondain's Legacy's elven dresser holds things: dropped on either piece, they go in; taken apart, it leaves them on the floor", async () => {
    const { s, owner, placeDeed, lying, carried } = await home('ml');
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    placeDeed(owner, 'elven dresser deed south', { x: 40, y: 39 });
    const holder = lying(0x30e6);
    const other = lying(0x30e5);
    assert.ok(holder && other, 'both pieces stand');
    assert.deepEqual(
      [other.place.kind === 'world' && other.place.x, other.data?.kind],
      [39, 'elven dresser south piece'],
    );
    const xyOf = (item: ItemRecord) =>
      item.place.kind === 'container' ? { x: item.place.x, y: item.place.y } : {};
    const put = (onto: ItemRecord): ItemRecord => {
      const dagger = s.give(owner, DAGGER);
      lift(s.world, owner, dagger.serial, 1);
      drop(s.world, owner, dagger.serial, 0, 0, 0, onto.serial);
      return dagger;
    };
    // Dropped on its other piece, a thing goes into the dresser, whole: not used up.
    const first = put(other);
    assert.equal(owner.holding, undefined);
    assert.deepEqual(s.world.items.get(first.serial)?.place, {
      kind: 'container',
      parent: holder.serial,
      ...xyOf(s.world.items.get(first.serial)!),
    });
    const second = put(holder);
    assert.deepEqual(s.world.items.get(second.serial)?.place, {
      kind: 'container',
      parent: holder.serial,
      ...xyOf(s.world.items.get(second.serial)!),
    });
    // Its other piece opens it too.
    const opened = s.packets(owner, 0x24).length;
    s.scripts.use(owner, other);
    assert.equal(s.packets(owner, 0x24).length, opened + 1);
    // Taken apart, what it held is left on the floor where it stood.
    const axe = s.give(owner, HATCHET);
    s.scripts.use(owner, axe);
    s.pick(owner, other);
    assert.ok(carried(owner, 'elven dresser deed south'), 'the deed is back');
    for (const serial of [first.serial, second.serial]) {
      const left = s.world.items.get(serial);
      assert.equal(left?.place.kind, 'world');
    }
  });

  test('a forge and an anvil from deeds are a smithy; an axe takes an add-on apart for its deed, for whoever placed it or owns the house; a fallen house leaves the deeds', async () => {
    const { s, owner, being, placeDeed, lying, carried, makeCoOwner } = await home();
    const crafting = s.world.services.get('crafting') as unknown as Crafting;
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const tongs = s.give(owner, TONGS);
    s.give(owner, INGOT, 20);
    const dagger = crafting.recipes('Blacksmithy').find((recipe) => recipe.label === 'dagger')!;
    const make = (): string | undefined => {
      crafting.make(being(owner), s.scripts.thing(tongs), 'Blacksmithy', dagger);
      s.clock.advance(2600);
      return s.told(owner).at(-1);
    };
    assert.equal(make(), 'You must be near an anvil and a forge to smith items.');
    placeDeed(owner, 'small forge deed', { x: 39, y: 39 });
    const friend = s.person(3, 'Friend', 40, 45);
    makeCoOwner(friend);
    placeDeed(friend, 'anvil south deed', { x: 41, y: 39 });
    assert.match(withLuck(0.5, make) ?? '', /^You create/);

    // An axe: a stranger may not take them apart; whoever placed the anvil may, and the owner may take the forge.
    const chop = (who: Mobile, graphic: number): number | undefined => {
      const axe = s.give(who, HATCHET);
      s.scripts.use(who, axe);
      s.pick(who, lying(graphic)!);
      s.world.items.delete(axe);
      return s.clilocs(who).at(-1);
    };
    const stranger = s.person(2, 'Stranger', 40, 40);
    assert.equal(
      chop(stranger, ANVIL_SOUTH),
      1113134,
      'You can only redeed items in your own house!',
    );
    s.world.relocate(friend, { x: 41, y: 40, z: 0 });
    assert.equal(chop(friend, ANVIL_SOUTH), 500461, 'You destroy the item.');
    assert.equal(lying(ANVIL_SOUTH), undefined);
    const anvilDeed = carried(friend, 'anvil south deed');
    assert.ok(anvilDeed, 'the anvil is its deed again, in the pack of whoever placed it');
    // Before Age of Shadows a deed is blessed: it stays with whoever dies carrying it.
    assert.equal(anvilDeed.data?.props?.['blessed'], true);
    assert.equal(chop(owner, FORGE), 500461);
    assert.ok(carried(owner, 'small forge deed'));
    assert.deepEqual(
      s.events.filter((e) => e.type === 'house.addon.redeeded').map((e) => e.data['addon']),
      ['anvil south', 'small forge'],
    );

    // A house that comes down leaves its add-ons as their deeds, on the floor where they stood.
    placeDeed(owner, 'small forge deed', { x: 40, y: 39 });
    const houses = s.world.services.get('houses') as unknown as {
      demolishNear(by: Being): string | undefined;
    };
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    assert.ok(houses.demolishNear(being(owner)));
    assert.equal(lying(FORGE), undefined, 'the forge is gone with the house');
    const left = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'small forge deed' && item.place.kind === 'world',
    );
    assert.ok(
      left && left.place.kind === 'world' && left.place.x === 40 && left.place.y === 39,
      'its deed lies where it stood',
    );
  });

  test('a carpenter makes the deeds, as ServUO has them for these eras; before Age of Shadows they are blessed', async () => {
    // The content folder's recipes: the deeds are there, and nothing later.
    const real = loadContent(
      join(import.meta.dirname, '..', 'content', 'generated'),
      createLogger('silent'),
    );
    const carpentry = real.crafts['Carpentry']!;
    const labels = carpentry.recipes.map((recipe) => recipe.label);
    for (const deed of [
      'small forge deed',
      'anvil east deed',
      'training dummy south deed',
      'pickpocket dip east deed',
      'loom south deed',
      'spinningwheel east deed',
      'stone oven east deed',
      'flour mill south deed',
      'water trough east deed',
      'large bed east deed',
    ])
      assert.ok(labels.includes(deed), deed);
    assert.ok(
      real.crafts['Tinkering']!.recipes.some((recipe) => recipe.label === 'potion keg'),
      'a tinker makes potion kegs',
    );
    const { s, owner, being, carried } = await home();
    s.world.content = {
      ...s.world.content,
      crafts: { ...s.world.content.crafts, Carpentry: carpentry },
    };
    const crafting = s.world.services.get('crafting') as unknown as Crafting;
    const offered = crafting.recipes('Carpentry').map((recipe) => recipe.label);
    assert.ok(offered.includes('small forge deed'));
    // What ServUO lists in every era but is of later ones is left out.
    for (const later of ['small display case south deed', 'academic book case'])
      assert.ok(!offered.includes(later), later);
    const saw = s.give(owner, SAW);
    s.give(owner, BOARD, 10);
    s.give(owner, INGOT, 80);
    owner.skills[SMITHING] = 1000;
    crafting.make(
      being(owner),
      s.scripts.thing(saw),
      'Carpentry',
      crafting.recipes('Carpentry').find((recipe) => recipe.label === 'small forge deed')!,
    );
    withLuck(0.1, () => s.clock.advance(2600));
    const deed = carried(owner, 'small forge deed');
    assert.ok(deed, 'the deed is made');
    assert.equal(deed.data?.props?.['blessed'], true);
  });

  test('a training dummy trains the weapon in hand up to 25, and swings for three seconds; a pickpocket dip trains Stealing', async () => {
    const { s, owner, being, placeDeed, lying } = await home();
    placeDeed(owner, 'training dummy east deed', { x: 40, y: 39 });
    placeDeed(owner, 'pickpocket dip south deed', { x: 39, y: 40 });
    const dummy = lying(DUMMY)!;
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    owner.skills[FENCING] = 100;
    // A dagger, which is used with Fencing.
    const blade = s.give(owner, DAGGER);
    assert.ok(being(owner).putOn(s.scripts.thing(blade), 1));
    const said = (): number | undefined => s.clilocs(owner).at(-1);
    const before = owner.skills[FENCING] ?? 0;
    withLuck(0, () => s.scripts.use(owner, dummy));
    s.clock.advance(300);
    assert.equal(s.world.items.get(dummy.serial)?.itemId, DUMMY + 1, 'it swings');
    s.scripts.use(owner, dummy);
    assert.equal(said(), 501815, 'You have to wait until it stops swinging.');
    s.clock.advance(3000);
    assert.equal(s.world.items.get(dummy.serial)?.itemId, DUMMY, 'and is still again');
    assert.ok((owner.skills[FENCING] ?? 0) >= before, 'trying is how skill rises');
    // Not past 25, nor from too far.
    owner.skills[FENCING] = 250;
    s.scripts.use(owner, dummy);
    assert.equal(
      said(),
      501828,
      'Your skill cannot improve any further by simply practicing with a dummy.',
    );
    s.world.relocate(owner, { x: 41, y: 41, z: 0 });
    owner.skills[FENCING] = 100;
    s.scripts.use(owner, dummy);
    assert.equal(said(), 501816, 'You are too far away to do that.');

    // The dip: one in a hundred and an untrained hand bumps it.
    const dip = lying(DIP)!;
    s.world.relocate(owner, { x: 39, y: 41, z: 0 });
    owner.skills[STEALING] = 0;
    withLuck(0.99, () => s.scripts.use(owner, dip));
    assert.equal(said(), 501831, 'You carelessly bump the dip and start it swinging.');
    assert.equal(s.world.items.get(dip.serial)?.itemId, DIP + 1);
    s.clock.advance(3100);
    withLuck(0, () => s.scripts.use(owner, dip));
    assert.equal(said(), 501834, 'You successfully avoid disturbing the dip while searching it.');
    owner.skills[STEALING] = 300;
    s.scripts.use(owner, dip);
    assert.equal(said(), 501830);
  });

  test('an archery butte trains a bow from five or six paces straight in front of it, keeps the score, and gives back what stuck in it', async () => {
    const s = scene();
    await s.scripts.load(null);
    const archer = s.person(1, 'Archer', 25, 30, { [ARCHERY]: 10 });
    const butte = s.world.items.create(BUTTE, { kind: 'world', map: 0, x: 20, y: 30, z: 0 });
    s.scripts.thing(butte).setFixed(true);
    const said = (): number | undefined => s.clilocs(archer).at(-1);
    s.scripts.use(archer, butte);
    assert.equal(said(), 500593, 'You must practice with ranged weapons on this.');
    const bow = s.give(archer, BOW);
    assert.ok(s.scripts.being(archer).putOn(s.scripts.thing(bow), 2));
    s.scripts.use(archer, butte);
    assert.equal(said(), 500594, 'You do not have any arrows with which to practice.');
    s.give(archer, ARROW, 3);
    s.world.relocate(archer, { x: 22, y: 30, z: 0 });
    s.scripts.use(archer, butte);
    assert.equal(said(), 500599, 'You are too close to the target.');
    s.world.relocate(archer, { x: 25, y: 31, z: 0 });
    s.scripts.use(archer, butte);
    assert.equal(
      said(),
      500597,
      "You aren't properly lined up with the archery butte to get an accurate shot.",
    );
    s.world.relocate(archer, { x: 25, y: 30, z: 0 });
    // A hit in the bullseye, and the arrow stays in it; the score is told.
    withLuck(0, () => s.scripts.use(archer, butte));
    assert.deepEqual(s.clilocs(archer).slice(-2), [1010035, 1062719], 'a bullseye, and the score');
    assert.equal(s.world.items.get(butte.serial)?.data?.props?.['arrows'], 1);
    // Every two seconds at most.
    s.scripts.use(archer, butte);
    assert.equal(s.clilocs(archer).at(-1), 1062719, 'no second shot so soon');
    s.clock.advance(2100);
    withLuck(0.99, () => s.scripts.use(archer, butte));
    assert.deepEqual(
      s.clilocs(archer).slice(-2),
      [500604, 1042683],
      'a miss, and the score of two shots',
    );
    // From beside it, what stuck is gathered.
    s.world.relocate(archer, { x: 21, y: 30, z: 0 });
    s.scripts.use(archer, butte);
    assert.equal(said(), 500592, 'You gather the arrows and bolts.');
    const pack = s.world.items.equippedOn(archer.serial, 21)!;
    assert.equal(
      s.world.items
        .childrenOf(pack.serial)
        .filter((item) => item.itemId === ARROW)
        .reduce((sum, item) => sum + item.amount, 0),
      2,
    );
  });

  test('a flour mill grinds two sheaves of wheat into a sack of flour; a dart board is thrown at with a knife; a ballot box takes a vote from each', async () => {
    const { s, owner, being, placeDeed, lying } = await home();
    // A cook makes a sack of flour of two sheaves only beside a mill, as ServUO's SetNeedMill has it.
    const cook = skill('Cooking');
    s.world.content = {
      ...s.world.content,
      crafts: {
        ...s.world.content.crafts,
        Cooking: {
          skill: cook,
          chanceAtMin: 0,
          recipes: [
            {
              label: 'sack flour',
              graphic: 0x1039,
              group: 'Ingredients',
              skill: [0, 100],
              needs: [{ label: 'wheat sheaf', graphics: [WHEAT], amount: 2 }],
            },
          ],
        },
      },
    };
    const crafting = s.world.services.get('crafting') as unknown as Crafting;
    s.world.relocate(owner, { x: 40, y: 41, z: 0 });
    const pan = s.give(owner, 0x097f);
    s.give(owner, WHEAT, 2);
    const flour = crafting.recipes('Cooking').find((recipe) => recipe.label === 'sack flour')!;
    crafting.make(being(owner), s.scripts.thing(pan), 'Cooking', flour);
    assert.equal(s.clilocs(owner).at(-1), 1044491, 'You must be near a flour mill to do that.');
    placeDeed(owner, 'flour mill east deed', { x: 40, y: 40 });
    owner.skills[cook] = 1000;
    crafting.make(being(owner), s.scripts.thing(pan), 'Cooking', flour);
    s.clock.advance(2600);
    assert.equal(s.told(owner).at(-1), 'You create the item.', 'beside the mill it is made');
    const mill = lying(0x1922)!;
    s.world.relocate(owner, { x: 40, y: 41, z: 0 });
    s.scripts.use(owner, mill);
    assert.equal(s.clilocs(owner).at(-1), 500997, 'You need more wheat to make a sack of flour.');
    const wheat = s.give(owner, WHEAT, 3);
    s.scripts.use(owner, wheat);
    s.pick(owner, mill);
    assert.equal(s.world.items.get(wheat.serial)?.amount, 1, 'two go in');
    assert.equal(s.world.items.get(mill.serial)?.itemId, 0x1923, 'and it shows as filled');
    const pack = s.world.items.equippedOn(owner.serial, 21)!;
    const sacks = (): number =>
      s.world.items
        .childrenOf(pack.serial)
        .filter((item) => item.itemId === 0x1039 || item.itemId === 0x1045).length;
    const before = sacks();
    s.scripts.use(owner, mill);
    assert.equal(s.world.items.get(mill.serial)?.itemId, 0x1926, 'grinding');
    s.clock.advance(5100);
    assert.equal(sacks(), before + 1, 'a sack of flour');
    assert.equal(s.world.items.get(mill.serial)?.itemId, 0x1922, 'and it is empty again');

    // The dart board: a knife in hand, facing the wall it hangs on.
    placeDeed(owner, 'dart board south deed', { x: 39, y: 39 });
    const board = lying(DART_BOARD)!;
    s.world.relocate(owner, { x: 39, y: 41, z: 0 });
    s.scripts.use(owner, board);
    assert.equal(s.clilocs(owner).at(-1), 500751, 'Try holding a knife...');
    const dagger = s.give(owner, DAGGER);
    assert.ok(s.scripts.being(owner).putOn(s.scripts.thing(dagger), 1));
    withLuck(0, () => s.scripts.use(owner, board));
    assert.equal(s.clilocs(owner).at(-1), 500752, 'BULLSEYE! 50 Points!');

    // The ballot box: its owner sets the question; each votes once.
    placeDeed(owner, 'ballot box deed', { x: 41, y: 39 });
    const box = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'ballot box' && item.place.kind === 'world',
    )!;
    assert.ok(box?.fixed);
    const press = (who: Mobile, button: number): void => {
      const [serial, open] = [...who.gumps.entries()].at(-1)!;
      s.answer(who, serial, open.typeId, button);
    };
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    s.world.relocate(owner, { x: 41, y: 41, z: 0 });
    s.scripts.use(owner, box);
    press(owner, 1); // Aye
    assert.equal(s.clilocs(owner).at(-1), 500373, 'Your vote has been registered.');
    s.scripts.use(owner, box);
    press(owner, 2); // Nay
    assert.equal(s.clilocs(owner).at(-1), 500374, 'You have already voted on this ballot.');
    s.scripts.use(owner, box);
    press(owner, 5); // Reset votes
    assert.equal(s.clilocs(owner).at(-1), 500371, 'Votes zeroed out.');
    const visitor = s.person(2, 'Visitor', 40, 41);
    s.scripts.use(visitor, box);
    assert.equal([...visitor.gumps.values()].length, 1);
    press(visitor, 2); // Nay
    await settle();
    assert.deepEqual(s.world.items.get(box.serial)?.data?.props?.['no'], [visitor.serial]);
  });
});
