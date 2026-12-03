import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, EraKey, Thing, TooltipLine } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { BOSS_BONUS, creatureBudget, reforgedValue } from '../scripts/game/items/_loot-revamp.ts';
import {
  lootSlayer,
  slayerMultiplier,
  slayerOfName,
  slays,
} from '../scripts/game/items/_slayers.ts';
import { HouseSystem } from './support/engines.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The 3 December audit's item fixes: tooltips (weight from Mondain's Legacy,
 * the game's line order), loot (Reforged Mage Weapon, the runic pools, the
 * bosses' budgets, the demon slayers of the days before Age of Shadows),
 * doors that shut after a restart, keys on doors, swords that carve,
 * talismans, Lower Ammo Cost, a thrown explosion potion, things used from a
 * chest at one's feet, smoke bombs, puzzle chests, books, shrines, skeleton
 * keys and the playable instruments.
 */

const [DOOR, ANKH, CORPSE, HIDES, ARROW, BOW, GOLD_RING] = [
  0x0675, 0x0003, 0x2006, 0x1079, 0x0f3f, 0x13b2, 0x108a,
];
const [PLATE, LEATHER, STUDDED, HEATER, BAG] = [0x1415, 0x13cc, 0x13db, 0x1b76, 0x0e75];

async function world(era: EraKey, s: Scene = scene()) {
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const tooltip = (one: Thing): TooltipLine[] =>
    service<{ item(t: Thing): TooltipLine[] }>('tooltips').item(one);
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  return { s, being, thing, service, ground, tooltip, press };
}

describe('tooltips', () => {
  test("from Mondain's Legacy a thing says its weight, after its name and its blessing; not before", async () => {
    const ml = await world('ml');
    const p = ml.s.person(1, 'P', 30, 30);
    const ring = ml.being(p).give(GOLD_RING)!;
    ring.set('blessed', true);
    const lines = ml.tooltip(ring).map((line) => line.cliloc);
    assert.equal(lines[1], 1038021, 'blessed, right after the name');
    assert.equal(lines[2], 1072788, 'Weight: 1 stone');
    const aos = await world('aos');
    const q = aos.s.person(1, 'Q', 30, 30);
    const other = aos.being(q).give(GOLD_RING)!;
    assert.ok(
      !aos.tooltip(other).some((line) => line.cliloc === 1072788 || line.cliloc === 1072789),
    );
  });

  test("a slayer's line comes before the weapon's properties", async () => {
    const { s, being, tooltip } = await world('aos');
    const p = s.person(1, 'P', 30, 30);
    const blade = being(p).give(0x0f52)!;
    blade.set('slayer', 'repond');
    blade.set('properties', { hitChance: 10 });
    const lines = tooltip(blade).map((line) => line.cliloc);
    assert.ok(lines.indexOf(1060472) < lines.indexOf(1060415), JSON.stringify(lines));
  });
});

describe('loot', () => {
  test('a reforged Mage Weapon is of fifteen to twenty-five off Magery, the better options the larger', () => {
    const named = { key: 'mageWeapon', table: 'mageWeapon' } as const;
    const values = [0, 6].flatMap((column) =>
      [
        [() => 0, () => true],
        [(least: number) => least, () => false],
      ].map(([roll, coin]) =>
        reforgedValue(
          named,
          'melee',
          0,
          column,
          1,
          1,
          roll as (least: number, most: number) => number,
          coin as () => boolean,
        ),
      ),
    );
    for (const value of values) assert.ok(value >= 5 && value <= 15, String(value));
  });

  test("the bosses' budgets: a renowned creature's most and a hundred; Zipactriotl's three hundred and fifty", () => {
    assert.equal(creatureBudget(100, 'devourer renowned'), 800);
    assert.equal(creatureBudget(30000, 'zipactriotl'), 1050);
    assert.equal(creatureBudget(30000, 'dragon turtle'), 850);
    assert.ok(BOSS_BONUS.some(([bonus, kinds]) => bonus === 250 && kinds.includes('shadowlord')));
  });

  test('before Age of Shadows: Daemon Dismissal and Balron Damnation, and a narrower Exorcism; from it, both are Exorcism', () => {
    const pre = (era: EraKey): boolean => era === 'lbr' || era === 't2a' || era === 'uor';
    const aos = (): boolean => true;
    assert.equal(slays('daemon dismissal', 'balron', pre), true);
    assert.equal(slays('balron damnation', 'balron', pre), true);
    assert.equal(slays('balron damnation', 'daemon', pre), false);
    assert.equal(slays('exorcism', 'succubus', pre), false, 'not of the days before');
    assert.equal(slays('exorcism', 'succubus', aos), true);
    assert.equal(slayerOfName('daemon dismissal', aos)?.slayer.name, 'exorcism');
    assert.equal(slays('daemon dismissal', 'succubus', aos), true, 'as Exorcism');
    assert.equal(slayerMultiplier('daemon dismissal', pre), 3);
    assert.equal(slayerMultiplier('daemon dismissal', aos), 2);
    // A blood elemental's loot may hold one.
    assert.equal(
      withLuck(0.99, () => lootSlayer('blood elemental')),
      'balron damnation',
    );
  });

  test("the runic pools: plate may Lower Requirements and be Mage Armor; leather neither; studded Mage Armor; jewels Enhance Potions; bows Balanced and Velocity from Mondain's Legacy", async () => {
    const enchanted = async (era: EraKey, graphic: number, kind: string): Promise<Thing> => {
      const { s, thing, service } = await world(era);
      const made = thing(
        s.world.items.create(graphic, { kind: 'world', map: 0, x: 40, y: 40, z: 0 }),
      );
      service<{ enchant(t: Thing, k: string, m: object, luck: number, crafted: boolean): void }>(
        'magic-items',
      ).enchant(made, kind, { properties: 60, intensity: [100, 100] }, 0, true);
      return made;
    };
    const props = (one: Thing): Record<string, number> =>
      (one.data['properties'] as Record<string, number> | undefined) ?? {};
    const plate = props(await enchanted('aos', PLATE, 'armour'));
    assert.ok(plate['lowerRequirements'] && plate['mageArmour'], JSON.stringify(plate));
    const leather = props(await enchanted('aos', LEATHER, 'armour'));
    assert.ok(!leather['lowerRequirements'] && !leather['mageArmour'], JSON.stringify(leather));
    const studded = props(await enchanted('aos', STUDDED, 'armour'));
    assert.ok(!studded['lowerRequirements'] && studded['mageArmour'], JSON.stringify(studded));
    assert.ok(props(await enchanted('aos', HEATER, 'shield'))['lowerRequirements']);
    const jewel = props(await enchanted('aos', GOLD_RING, 'jewel'));
    assert.ok(jewel['enhancePotions'] && jewel['enhancePotions'] % 5 === 0, JSON.stringify(jewel));
    const mlBow = props(await enchanted('ml', BOW, 'ranged'));
    assert.ok(mlBow['balanced'] && mlBow['velocity'], JSON.stringify(mlBow));
    const aosBow = props(await enchanted('aos', BOW, 'ranged'));
    assert.ok(!aosBow['balanced'] && !aosBow['velocity']);
  });

  test("a runic's elemental damage takes no more than the physical left beside the metal's own", async () => {
    const { s, thing, service } = await world('aos');
    for (let i = 0; i < 10; i++) {
      const blade = thing(
        s.world.items.create(0x0f52, { kind: 'world', map: 0, x: 40, y: 40, z: 0 }),
      );
      // A valorite blade's own: a fifth of each but physical's share.
      blade.set('damageKinds', { fire: 20, cold: 20, poison: 10, energy: 10 });
      service<{ enchant(t: Thing, k: string, m: object, luck: number, crafted: boolean): void }>(
        'magic-items',
      ).enchant(blade, 'weapon', { properties: 60, intensity: [100, 100] }, 0, true);
      const kinds = blade.data['damageKinds'] as Record<string, number>;
      const sum = Object.entries(kinds)
        .filter(([kind]) => kind !== 'physical')
        .reduce((all, [, share]) => all + share, 0);
      assert.ok(sum <= 100, JSON.stringify(kinds));
    }
  });
});

describe('doors', () => {
  test('a door left open at a restart shuts itself twenty seconds after the shard starts again', async () => {
    const first = scene();
    first.scripts.attach({ houses: new HouseSystem(first.world, first.loop) });
    const { s, ground } = await world('aos', first);
    const porter = s.person(1, 'Porter', 30, 30);
    const door = ground(DOOR, 31, 30);
    s.scripts.use(porter, door);
    assert.equal(s.scripts.engine.doorIsOpen(s.scripts.thing(door)), true);
    const restarted = s.restart();
    restarted.scripts.attach({ houses: new HouseSystem(restarted.world, restarted.loop) });
    const again = await world('aos', restarted);
    const after = again.thing(again.s.world.items.get(door.serial)!);
    assert.equal(again.s.scripts.engine.doorIsOpen(after), true, 'still open as it starts');
    again.s.clock.advance(21_000);
    assert.equal(again.s.scripts.engine.doorIsOpen(after), false, 'and shut twenty seconds on');
  });

  test("a door's own key locks and unlocks it; locked, it opens to whoever carries the key", async () => {
    const first = scene();
    first.scripts.attach({ houses: new HouseSystem(first.world, first.loop) });
    const { s, being, thing, ground } = await world('aos', first);
    const p = s.person(1, 'P', 30, 30);
    const stranger = s.person(2, 'Stranger', 30, 31);
    const door = thing(ground(DOOR, 31, 30));
    door.set('keyValue', 1234);
    const key = being(p).give('key')!;
    key.set('keyValue', 1234);
    s.scripts.use(p, s.world.items.get(key.serial)!);
    s.pick(p, s.world.items.get(door.serial)!);
    assert.equal(door.data['locked'], true);
    assert.equal(s.clilocs(p).at(-1), 1048000, 'You lock it.');
    s.scripts.use(stranger, s.world.items.get(door.serial)!);
    assert.equal(s.clilocs(stranger).at(-1), 502503, 'That is locked.');
    assert.equal(s.scripts.engine.doorIsOpen(door), false);
    s.scripts.use(p, s.world.items.get(door.serial)!);
    assert.equal(s.clilocs(p).at(-1), 501282, 'You quickly unlock, open, and relock the door.');
    assert.equal(s.scripts.engine.doorIsOpen(door), true);
  });
});

describe('carving', () => {
  test('a broadsword carves a body as a dagger does', async () => {
    const { s, thing, ground } = await world('aos');
    const hunter = s.person(1, 'Hunter', 30, 30);
    const body = ground(CORPSE, 31, 30);
    thing(body).set('carves', { hides: 10 });
    s.scripts.use(hunter, s.give(hunter, 0x0f5e));
    s.pick(hunter, body);
    const skinned = s.world.items
      .childrenOf(body.serial)
      .filter((item) => item.itemId === HIDES)
      .reduce((sum, item) => sum + item.amount, 0);
    assert.equal(skinned, 10);
  });
});

describe('talismans and archery', () => {
  test('the Birds of Britannia talisman summons one of the summons at random', async () => {
    const built = scene();
    // The first of the summons, which the dice at nothing call up.
    for (const kind of (await bestiary()).filter((one) => one.key === 'summonedantlion'))
      built.scripts.builtin(kind);
    const { s, being, service } = await world('ml', built);
    const hero = s.person(1, 'Hero', 50, 50);
    const talisman = being(hero).give('birds of britannia talisman')!;
    assert.ok(being(hero).putOn(talisman, 9));
    withLuck(0, () =>
      service<{ use(t: Thing, by: Being): void }>('talismans').use(talisman, being(hero)),
    );
    const pets = s.pets().petsOf(being(hero));
    assert.equal(pets.length, 1, JSON.stringify(s.clilocs(hero)));
    assert.equal(pets[0]!.kind, 'summonedantlion');
  });

  test("the minstrel's talisman has its own look", async () => {
    const { s } = await world('ml');
    assert.equal(s.scripts.named('life of a traveling minstrel talisman')?.itemId, 0x2f5b);
  });

  test("a worn Lower Ammo Cost spares an arrow from the pack: the Runed Driftwood Bow's fifteen", async () => {
    const { s, being, service } = await world('hs');
    const archer = s.person(1, 'Archer', 30, 30);
    const bow = being(archer).give(BOW)!;
    bow.set('properties', { lowerAmmoCost: 15 });
    assert.ok(being(archer).putOn(bow, 2));
    s.give(archer, ARROW, 10);
    const quivers = service<{ takeAmmo(archer: Being, ammo: number): boolean }>('quivers');
    const arrows = (): number =>
      being(archer)
        .pack!.contents()
        .filter((one) => one.graphic === ARROW)
        .reduce((sum, one) => sum + one.amount, 0);
    assert.equal(
      withLuck(0, () => quivers.takeAmmo(being(archer), ARROW)),
      true,
      'spared',
    );
    assert.equal(arrows(), 10);
    assert.equal(
      withLuck(0.5, () => quivers.takeAmmo(being(archer), ARROW)),
      false,
      'the fight takes one',
    );
  });

  test('the Virtue Armor Set asks strength: the Breastplate of Justice 65', async () => {
    const { s, thing, service } = await world('ml');
    const breastplate = thing(
      s.world.items.create(0x2b08, { kind: 'world', map: 0, x: 40, y: 40, z: 0 }),
    );
    assert.equal(
      service<{ of(t: Thing): number | undefined }>('armour-strength').of(breastplate),
      65,
    );
  });

  test("the ethereal hiryu and reptalon are Stygian Abyss's", async () => {
    const ml = await world('ml');
    assert.equal(ml.s.scripts.named('ethereal hiryu'), undefined);
    assert.equal(ml.s.scripts.named('ethereal reptalon'), undefined);
    const sa = await world('sa');
    assert.ok(sa.s.scripts.named('ethereal hiryu'));
  });
});

describe('potions and bombs', () => {
  test('an explosion potion thrown late leaves the hand at once and goes off where it lands, not in the pack', async () => {
    const { s, being } = await world('lbr');
    const p = s.person(1, 'P', 30, 30);
    const potion = being(p).give('explosion potion')!;
    const hits = p.hits;
    s.scripts.use(p, s.world.items.get(potion.serial)!);
    s.clock.advance(3_500); // three, two, one: it goes off at three and three quarters
    s.pick(p, { x: 33, y: 30 });
    assert.equal(potion.holder, undefined, 'out of the pack at once');
    s.clock.advance(500); // its count done in the air
    assert.ok(potion.exists, 'not yet');
    s.clock.advance(1_000); // landed
    assert.equal(potion.exists, false, 'gone off as it landed');
    assert.equal(p.hits, hits, 'the thrower three paces off is not caught');
  });

  test('a potion in a chest at one’s feet is drunk; ham in it is eaten', async () => {
    const { s, being, thing, ground } = await world('aos');
    const p = s.person(1, 'P', 30, 30);
    const chest = thing(ground(BAG, 31, 30));
    const potion = chest.add('refresh potion')!;
    s.scripts.use(p, s.world.items.get(potion.serial)!);
    assert.ok(!s.clilocs(p).includes(502138), JSON.stringify(s.clilocs(p)));
    being(p).save('hunger', 5);
    const ham = chest.add(0x09c9)!;
    s.scripts.use(p, s.world.items.get(ham.serial)!);
    assert.ok(!s.clilocs(p).includes(500446));
    assert.equal(ham.exists, false, 'eaten');
  });

  test("a smoke bomb hides in the skill's own words", async () => {
    const { s, being } = await world('se');
    const ninja = s.person(1, 'Ninja', 30, 30, { 53: 80, 21: 100 });
    s.clock.advance(20_000);
    const bomb = being(ninja).give('smoke bomb')!;
    withLuck(0, () => s.scripts.use(ninja, s.world.items.get(bomb.serial)!));
    assert.equal(s.clilocs(ninja).at(-1), 501240, 'You have hidden yourself well.');
  });
});

describe('locks and books', () => {
  test('a puzzle chest solved is opened through the locks: its opener known, its watchers told', async () => {
    const { s, being, thing, ground, service } = await world('aos');
    const p = s.person(1, 'P', 30, 30);
    const chest = thing(ground(BAG, 31, 30));
    const locks = service<{
      lock(chest: Thing, strength?: number): void;
      isLocked(t: Thing): boolean;
      solved(chest: Thing, by: Being): void;
      watch(hooks: { unlocked?(chest: Thing): void }): void;
    }>('locks');
    const told: number[] = [];
    locks.watch({ unlocked: (one) => void told.push(one.serial) });
    locks.lock(chest, 0);
    locks.solved(chest, being(p));
    assert.equal(locks.isLocked(chest), false);
    assert.deepEqual(chest.data['pickedBy'], { serial: p.serial, name: 'P' });
    assert.deepEqual(told, [chest.serial]);
  });

  test('a skeleton key spends a use only on a lock that gives way', async () => {
    const { s, being, service } = await world('sa');
    const m = s.person(1, 'P', 30, 30, { 24: 60 });
    const locks = service<{
      lock(chest: Thing, strength: number): void;
      pick(chest: Thing, by: Being, tool: Thing): boolean;
    }>('locks');
    const box = being(m).give(BAG)!;
    locks.lock(box, 55);
    const key = being(m).give('skeleton key')!;
    withLuck(0.99, () => locks.pick(box, being(m), key));
    assert.equal(key.data['uses'], 10, 'a failed try spends nothing');
    withLuck(0, () => assert.equal(locks.pick(box, being(m), key), true));
    assert.equal(key.data['uses'], 9);
  });

  test("a book's pages are not shown of one out of reach, nor of one in another's pack", async () => {
    const { s, being, thing, ground, service } = await world('aos');
    const reader = s.person(1, 'Reader', 30, 30);
    const owner = s.person(2, 'Owner', 31, 31);
    const books = service<{
      write(book: Thing, contents: object): void;
      request(by: Being, book: Thing, asked: { kind: 'pages'; pages: { page: number }[] }): void;
    }>('books');
    const far = thing(ground(0x0ff1, 80, 80));
    books.write(far, { title: 'Far', author: 'A', pages: [['one']] });
    const theirs = being(owner).give(0x0ff1)!;
    books.write(theirs, { title: 'Theirs', author: 'B', pages: [['two']] });
    const near = thing(ground(0x0ff1, 31, 30));
    books.write(near, { title: 'Near', author: 'C', pages: [['three']] });
    const pages = (): number => s.packets(reader, 0x66).length;
    books.request(being(reader), far, { kind: 'pages', pages: [{ page: 1 }] });
    books.request(being(reader), theirs, { kind: 'pages', pages: [{ page: 1 }] });
    assert.equal(pages(), 0);
    books.request(being(reader), near, { kind: 'pages', pages: [{ page: 1 }] });
    assert.equal(pages(), 1);
  });
});

describe('shrines and instruments', () => {
  test("a ghost at an ankh is offered life in the client's own window; the living get no window", async () => {
    const { s, ground, press } = await world('aos');
    const ankh = ground(ANKH, 31, 30);
    const ghost = s.person(1, 'Ghost', 30, 30);
    const pilgrim = s.person(2, 'Pilgrim', 30, 31);
    s.combat.kill(ghost);
    s.scripts.use(ghost, ankh);
    const [, open] = [...ghost.gumps.entries()].at(-1)!;
    assert.equal(open.typeId, 0x1003, "the client's resurrection window");
    press(ghost, 1); // CONTINUE
    assert.equal(s.scripts.being(ghost).dead, false);
    s.scripts.use(pilgrim, ankh);
    assert.equal(pilgrim.gumps.size, 0);
  });

  test('a cello sounds its note when used from within two paces', async () => {
    const { s, ground } = await world('hs');
    const player = s.person(1, 'Player', 30, 30);
    const cello = ground(0x4c3e, 31, 30);
    s.scripts.use(player, cello);
    const sounds = s.packets(player, 0x54).map((packet) => packet.readUInt16BE(2));
    assert.ok(sounds.includes(0x66d), JSON.stringify(sounds));
  });
});
