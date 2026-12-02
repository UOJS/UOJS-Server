import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { HuntStatus, Huntmaster } from '../scripts/game/features/huntmaster/index.ts';
import { SPECIES, speciesOfKind } from '../scripts/game/features/huntmaster/_data.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { SIZE, TEST_MAPS, buildMultiFiles, testTerrain } from './support/terrain.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';

/**
 * The Huntmaster's Challenge's Time of Legends beasts (Publishes 91, 95 and
 * 98), the kills that do not count from Publish 95, the tigers' coloured
 * trophies and the two-piece trophies, the Horn of Plenty's tables, and the
 * hall's later displays.
 */

const GOLD = 0x0eed;
const BEASTS = new Set([
  'najasaurus',
  'myrmidexlarvae',
  'myrmidexdrone',
  'wildtiger',
  'wildwhitetiger',
]);
const KINDS = (await bestiary()).filter((kind) => BEASTS.has(kind.key));
const BOARD = 0x1bd7;

async function world(era: EraKey = 'tol') {
  const s = scene([
    ...TEST_MAPS,
    { id: 5, name: 'Ter Mur', fileIndex: 5, width: SIZE, height: SIZE },
  ]);
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of KINDS) s.scripts.builtin(kind);
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /hunt|taxidermy|addons|dyes|staining/.test(e.where)),
    [],
  );
  const hunt = s.world.services.get('huntmaster') as unknown as Huntmaster;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const has = (m: Mobile, kind: string): Thing | undefined =>
    being(m)
      .pack?.contents()
      .find((one) => one.kind === kind);
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const pickThing = (m: Mobile, thing: Thing): void => s.pick(m, s.world.items.get(thing.serial)!);
  const trade = s.world.services.get('trade') as unknown as {
    chooseMenu(viewer: Being, serial: number, index: number): void;
  };
  const hero = s.person(1, 'Hero', 30, 30);
  const master = s.npcs.spawn('huntmaster', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
  const corpseOf = (kind: string): Thing | undefined =>
    [...s.world.items.all()]
      .map((record) => s.scripts.thing(record))
      .filter((one) => one.graphic === 0x2006 && one.data['creature'] === kind)
      .at(-1);
  /** A permit bought, a beast of a kind killed by the hero where it stands, and the corpse picked. */
  const hunted = (kind: string, roll = 0, at = { map: 0, x: 32, y: 30, z: 0 }): Thing => {
    being(hero).bankBox.add(GOLD, 5000);
    trade.chooseMenu(being(hero), master.serial, 0);
    const permit = has(hero, 'hunting permit')!;
    assert.ok(permit, 'a permit');
    const beast = s.npcs.spawn(kind, at, 0);
    assert.ok(beast, `a ${kind}`);
    if (at.map !== 0) s.world.relocate(hero, { map: at.map, x: at.x - 1, y: at.y, z: at.z });
    s.combat.kill(beast, hero);
    use(hero, permit);
    withLuck(roll, () => pickThing(hero, corpseOf(kind)!));
    return permit;
  };
  const status = (): HuntStatus => hunt.status();
  return { s, hunt, being, has, use, pickThing, hero, hunted, status };
}

const taxidermy = (w: Awaited<ReturnType<typeof world>>, permit: Thing): void => {
  w.s.give(w.hero, BOARD, 10);
  w.hero.skills[SKILL_NAMES.indexOf('Carpentry')] = 900;
  const kit = w.being(w.hero).give('taxidermy kit', 1)!;
  w.use(w.hero, kit);
  w.pickThing(w.hero, permit);
};

describe("The Huntmaster's Challenge in Time of Legends", () => {
  test("the beasts by publish, each of its creatures' kinds", () => {
    const tol = SPECIES.filter((one) => one.since === 'tol');
    assert.deepEqual(
      tol.map((one) => `${one.key}:${one.publish}`),
      [
        'myrmidexlarvae:Publish 91',
        'najasaurus:Publish 91',
        'anchisaur:Publish 91',
        'allosaurus:Publish 91',
        'dimetrosaur:Publish 91',
        'saurosaurus:Publish 91',
        'myrmidexdrone:Publish 95',
        'tiger:Publish 95',
        'triceratops:Publish 98',
        'lion:Publish 98',
      ],
    );
    assert.equal(speciesOfKind('grizzlybear')?.key, 'grizzlybear');
    assert.equal(speciesOfKind('wildblacktiger')?.key, 'tiger');
  });

  test('High Seas has the first nine; a najasaurus in Time of Legends is measured by its bounds', async () => {
    const hs = await world('hs');
    assert.equal(hs.status().leaders.length, 9, 'the first nine alone in High Seas');

    const w = await world();
    const permit = w.hunted('najasaurus', 0);
    const kill = permit.data['kill'] as Record<string, unknown>;
    assert.equal(kill['species'], 'najasaurus');
    assert.equal(kill['measurement'], 400, 'a roll of nothing is the most');
    assert.equal(w.status().leaders.length, 19);
  });

  test("from Publish 95, a kill in the Myrmidex Pits or the Queen's lair does not count", async () => {
    const w = await world();
    w.hunted('myrmidexdrone', 0, { map: 5, x: 900, y: 1800, z: 0 });
    assert.equal(w.has(w.hero, 'hunting permit')!.data['kill'], undefined, 'not in the pits');
    assert.ok(w.s.clilocs(w.hero).includes(1155706));
    const other = await world();
    other.hunted('myrmidexdrone', 0, { map: 5, x: 760, y: 2300, z: 0 });
    assert.equal(other.has(other.hero, 'hunting permit')!.data['kill'], undefined, 'nor the lair');
    const free = await world();
    const permit = free.hunted('myrmidexdrone', 0, { map: 5, x: 300, y: 1500, z: 0 });
    assert.equal((permit.data['kill'] as Record<string, unknown>)['species'], 'myrmidexdrone');
  });

  test("Publish 98: a white or black tiger's trophy is of its own colour", async () => {
    const w = await world();
    const permit = w.hunted('wildwhitetiger', 0);
    const kill = permit.data['kill'] as Record<string, unknown>;
    assert.deepEqual([kill['species'], kill['kind']], ['tiger', 'wildwhitetiger']);
    taxidermy(w, permit);
    const trophy = w.has(w.hero, 'hunt trophy')!;
    assert.deepEqual([trophy.graphic, trophy.data['cliloc']], [0x9f30, 1124775]);
    const plain = await world();
    const tiger = plain.hunted('wildtiger', 0);
    taxidermy(plain, tiger);
    assert.equal(plain.has(plain.hero, 'hunt trophy')!.graphic, 0x9da4);
  });

  test("a two-piece trophy is a deed, with the permit's lines", async () => {
    const w = await world();
    const permit = w.hunted('myrmidexlarvae', 0);
    taxidermy(w, permit);
    assert.equal(w.has(w.hero, 'hunt trophy'), undefined);
    const deed = w.has(w.hero, 'hunt trophy deed')!;
    assert.ok(deed, 'a trophy deed');
    assert.equal((deed.data['kill'] as Record<string, unknown>)['species'], 'myrmidexlarvae');
    assert.equal(w.hunt.lines(deed, 'trophy')[0]!.args, 'Hero');
  });

  test("the Horn of Plenty's tables from Time of Legends (Publish 95); nothing of them before", async () => {
    for (const [era, gives] of [
      ['hs', false],
      ['tol', true],
    ] as const) {
      const w = await world(era);
      const horn = w.being(w.hero).give('horn of plenty', 1)!;
      horn.set('nextRecharge', Number.MAX_SAFE_INTEGER);
      withLuck(0.85, () => w.use(w.hero, horn));
      withLuck(0.95, () => w.use(w.hero, horn));
      assert.equal(Boolean(w.has(w.hero, 'formal dining table deed')), gives, era);
      assert.equal(Boolean(w.has(w.hero, 'buffet table deed')), gives, era);
      assert.equal(horn.data['uses'], gives ? 8 : 10);
    }
  });

  test("staff place the hall with this era's displays and the west tables", async () => {
    const hs = await world('hs');
    hs.hunt.staff('place');
    const hsThings = hs.status().placed.things;
    const w = await world();
    w.hunt.staff('place');
    const displays = [...w.s.world.items.all()]
      .map((one) => w.s.scripts.thing(one))
      .filter((one) => one.kind === 'hunting display trophy');
    assert.equal(displays.length, 19);
    // Ten more displays, six west tables and the two two-piece trophies' second pieces.
    assert.equal(w.status().placed.things - hsThings, 10 + 6 + 2);
    const larvae = displays.find((one) => one.data['species'] === 'myrmidexlarvae')!;
    assert.equal(larvae.graphic, 0x9c00);
  });
});

/** A Time of Legends world with a stone-and-plaster house at 40, 40 owned by Pat, who stands in it. */
async function housed() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('tol', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const pat = s.person(1, 'Pat', 40, 46);
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
  const hunt = s.world.services.get('huntmaster') as unknown as Huntmaster;
  const things = (kind: string): Thing[] =>
    [...s.world.items.all()].map((one) => s.scripts.thing(one)).filter((one) => one.kind === kind);
  return { s, pat, floor, hunt, things };
}

describe('two-piece trophies and the formal dining table in a house', () => {
  test("the trophy deed is placed facing south in one's house, and chopped back with its lines", async () => {
    const { s, pat, floor, hunt, things } = await housed();
    const being = s.scripts.being(pat);
    const deed = being.give('hunt trophy deed', 1)!;
    const kill = { species: 'najasaurus', measurement: 350, killed: 0, location: 'somewhere' };
    deed.set('kill', kill);
    deed.set('hunter', 'Pat');
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    const choice = [...pat.gumps].at(-1)!;
    s.answer(pat, choice[0], choice[1].typeId, 1); // South
    await new Promise((resolve) => setImmediate(resolve));
    s.pick(pat, { x: 39, y: 40, z: floor(39, 40) });
    const pieces = things('hunt trophy piece');
    assert.equal(pieces.length, 2, 'two pieces stand');
    assert.deepEqual(
      pieces.map((one) => [one.graphic, one.spot?.y]).sort(),
      [
        [0x9c02, 40],
        [0x9c03, 39],
      ].sort(),
    );
    assert.equal(deed.exists, false);
    hunt.chopped(being, pieces[0]!);
    assert.equal(things('hunt trophy piece').length, 0);
    const back = being.pack?.contents().find((one) => one.kind === 'hunt trophy deed');
    assert.ok(back, 'the deed is back');
    assert.deepEqual(back.data['kill'], kill);
  });

  test('a formal dining table is dyed whole by a co-owner with a furniture dye tub', async () => {
    const { s, pat, floor, hunt } = await housed();
    const being = s.scripts.being(pat);
    const addons = s.world.services.get('addons') as unknown as {
      adopt(pieces: Thing[], deed: string, house: number, by: Being, o: { answers: string }): void;
    };
    const house = [...s.world.houses.values()][0]!;
    const pieces = [40311, 40312].map((graphic, i) => {
      const piece = s.scripts.createItem(graphic, {
        kind: 'world',
        map: 0,
        x: 40,
        y: 40 + i,
        z: floor(40, 40 + i),
      })!;
      return s.scripts.thing(piece);
    });
    addons.adopt(pieces, 'formal dining table deed', house.serial, being, { answers: 'addons' });
    const tub = being.give('furniture dye tub', 1)!;
    tub.setHue(1150);
    s.scripts.use(pat, s.world.items.get(tub.serial)!);
    s.pick(pat, s.world.items.get(pieces[0]!.serial)!);
    assert.deepEqual(
      pieces.map((one) => s.scripts.thing(s.world.items.get(one.serial)!).hue),
      [1150, 1150],
    );
    // Someone else may not.
    const kim = s.person(2, 'Kim', 41, 40);
    assert.equal(hunt.dyeTable(pieces[0]!, s.scripts.being(kim), 5), false);
    assert.ok(s.clilocs(kim).includes(501023));
    assert.equal(hunt.dyeTable(being.give('hunting permit', 1)!, being, 5), undefined, 'no table');
  });
});
