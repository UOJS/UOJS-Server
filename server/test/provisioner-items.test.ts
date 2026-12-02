import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, EraKey, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

/**
 * The provisioner's later wares and the baker's bowl of flour: the bag balls,
 * the salvage bag, the skin tingeing tincture, the bowl of flour, the shops
 * that sell them, and the carpenter buying back a carpenter's furniture.
 */

const SMALL_BAG_BALL = 0x2256,
  LARGE_BAG_BALL = 0x2257,
  BAG = 0x0e76,
  TUB = 0x0fab,
  APPLE = 0x09d0,
  TONGS = 0x0fbb,
  FORGE = 0x0fb1,
  INGOT = 0x1bf2,
  BUCKLER = 0x1b73,
  DAGGER = 0x0f52,
  SCISSORS = 0x0f9f,
  HIDES = 0x1079,
  LEATHER = 0x1081,
  BOLT = 0x0f95,
  CLOTH = 0x1766,
  GOLD = 0x0eed,
  WOODEN_CHAIR = 0x0b57,
  BOWL_OF_FLOUR = 0x0a1e;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);

type Trade = {
  priceOf(graphic: number, kind?: string): number | undefined;
  chooseMenu(viewer: Being, serial: number, index: number): void;
  sell(seller: Being, vendor: number, offered: readonly { serial: number; amount: number }[]): void;
};
type Menu = { cliloc: number; enabled?: boolean }[];

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  // Bags and bag balls hold things, and hides, leather, bolts and cloth pile up, as the client's own files have them.
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    [BAG, SMALL_BAG_BALL, LARGE_BAG_BALL].includes(graphic)
      ? { layer: 0, container: true, stackable: false }
      : [HIDES, LEATHER, BOLT, CLOTH, INGOT].includes(graphic)
        ? { layer: 0, container: false, stackable: true }
        : traits(graphic);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const packOf = (m: Mobile): ItemRecord => s.world.items.equippedOn(m.serial, 21)!;
  const record = (thing: Thing): ItemRecord => s.world.items.get(thing.serial)!;
  const count = (m: Mobile, graphic: number, kind?: string): number =>
    s.world.items
      .childrenOf(packOf(m).serial)
      .filter((one) => one.itemId === graphic && (kind === undefined || one.data?.kind === kind))
      .reduce((sum, one) => sum + one.amount, 0);
  const trade = s.world.services.get('trade') as unknown as Trade;
  /** Answers the last window someone has open: a button counted from 1. */
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${m.name} has no window open`);
    answerGump(m, serial, open.typeId, { button, switches: [], text: new Map() });
  };
  return { s, being, packOf, record, count, trade, press };
}

describe('the bag balls', () => {
  test('a bag ball opens as a bag does, holds things and takes a dye', async () => {
    const { s, being, record } = await world('aos');
    const pat = s.person(1, 'Pat', 30, 30);
    const ball = record(being(pat).give('small bag ball', 1)!);
    assert.equal(ball.itemId, SMALL_BAG_BALL);
    assert.equal(being(pat).give('large bag ball', 1)!.graphic, LARGE_BAG_BALL);
    // Nothing of a script's stands in the way of its double-click, which opens it, with a bag's window.
    assert.equal(s.scripts.use(pat, ball), false);
    being(pat).lookIn(s.scripts.thing(ball));
    const opened = s.packets(pat, 0x24).at(-1)!;
    assert.equal(opened.readUInt32BE(1), ball.serial);
    assert.equal(opened.readUInt16BE(5), 0x3d, "a bag's window");
    // It holds what is put in it.
    const apple = s.give(pat, APPLE);
    assert.equal(lift(s.world, pat, apple.serial, 1), undefined);
    drop(s.world, pat, apple.serial, 40, 40, 0, ball.serial);
    assert.deepEqual(
      s.world.items.childrenOf(ball.serial).map((one) => one.serial),
      [apple.serial],
    );
    assert.equal(s.scripts.thing(apple).container?.serial, ball.serial);
    // A dye tub colours it.
    const tub = s.give(pat, TUB);
    s.scripts.thing(tub).setHue(0x0021);
    s.scripts.use(pat, tub);
    s.pick(pat, ball);
    assert.equal(ball.hue, 0x0021);
  });
});

describe('the salvage bag', () => {
  test('its menu melts metal and cuts cloth into the pack, and gives back what it cannot', async () => {
    const { s, being, count, trade, packOf } = await world('ml');
    const pat = s.person(1, 'Pat', 30, 30, { [skill('Blacksmithy')]: 50 });
    const bag = being(pat).give('salvage bag', 1)!;
    assert.equal(bag.graphic, BAG);
    assert.ok(bag.hue >= 1301 && bag.hue <= 1354, 'one of the blues');
    // Arms and armour: a buckler a player made, a dagger bought, a valorite buckler, and an apple.
    const put = (graphic: number, amount = 1): Thing => bag.add(graphic, amount, { apart: true })!;
    const made = put(BUCKLER);
    made.set('crafted', true);
    const dagger = put(DAGGER);
    const valorite = put(BUCKLER);
    valorite.set('material', 'valorite');
    const apple = put(APPLE);
    const salvage = s.world.services.get('salvage-bag') as unknown as {
      thingMenu(viewer: Being, thing: Thing): Menu;
    };
    const menu = (): [number, boolean][] =>
      salvage.thingMenu(being(pat), bag).map((one) => [one.cliloc, one.enabled !== false]);
    // Salvage Ingots, Salvage Cloth, Salvage All: only the first, there being no cloth.
    assert.deepEqual(menu(), [
      [3006277, true],
      [3006278, false],
      [3006276, false],
    ]);
    // A smith's tool, and a forge.
    trade.chooseMenu(being(pat), bag.serial, 0);
    assert.equal(s.clilocs(pat).at(-1), 1079822, 'You need a blacksmithing tool...');
    s.give(pat, TONGS);
    trade.chooseMenu(being(pat), bag.serial, 0);
    assert.equal(s.clilocs(pat).at(-1), 1044265, 'You must be near a forge.');
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 31, y: 31, z: 0 });
    trade.chooseMenu(being(pat), bag.serial, 0);
    assert.equal(
      s.clilocs(pat).at(-1),
      1079975,
      'You failed to smelt some metal for lack of skill.',
    );
    assert.equal(made.exists, false);
    assert.equal(dagger.exists, false);
    assert.equal(count(pat, INGOT), 6 + 1, 'two thirds of the ten a buckler takes, and one');
    assert.ok(valorite.exists, 'a metal not known stays in the bag');
    assert.ok(apple.exists, 'and what is not of metal');
    assert.deepEqual(
      bag.contents().map((one) => one.serial),
      [valorite.serial, apple.serial],
    );
    s.world.mobiles.get(pat.serial)!.skills[skill('Mining')] = 1000;
    trade.chooseMenu(being(pat), bag.serial, 0);
    assert.equal(s.clilocs(pat).at(-1), 1079973, 'Salvaged: 1/1 blacksmithed items');
    assert.equal(count(pat, INGOT, 'valorite ingots'), 1);

    // Cloth: hides and a bolt.
    const hides = put(HIDES, 4);
    const bolt = put(BOLT, 1);
    assert.deepEqual(menu(), [
      [3006277, false],
      [3006278, true],
      [3006276, false],
    ]);
    trade.chooseMenu(being(pat), bag.serial, 1);
    assert.equal(s.clilocs(pat).at(-1), 1079823, 'You need scissors in order to salvage cloth.');
    s.give(pat, SCISSORS);
    trade.chooseMenu(being(pat), bag.serial, 1);
    assert.equal(s.clilocs(pat).at(-1), 1079974, 'Salvaged: 2/2 tailored items');
    assert.equal(hides.exists, false);
    assert.equal(bolt.exists, false);
    assert.equal(count(pat, LEATHER), 4);
    assert.equal(count(pat, CLOTH), 50);
    assert.deepEqual(
      bag.contents().map((one) => one.serial),
      [apple.serial],
      'what was cut has gone into the pack; the apple stays',
    );

    // Out of the pack it salvages nothing; the dead are offered nothing.
    put(DAGGER);
    put(HIDES, 2);
    assert.deepEqual(
      menu().map(([, on]) => on),
      [true, true, true],
    );
    bag.place({ map: 0, x: 31, y: 30, z: 0 });
    assert.deepEqual(
      menu().map(([, on]) => on),
      [false, false, false],
    );
    bag.putIn(s.scripts.thing(packOf(pat)));
    trade.chooseMenu(being(pat), bag.serial, 2);
    assert.equal(count(pat, LEATHER), 6, 'Salvage All cuts');
    assert.equal(
      count(pat, INGOT),
      9,
      "and melts: the buckler's six, the valorite and two daggers",
    );
  });
});

describe('the skin tingeing tincture', () => {
  test('it offers the skins of one’s people, and Okay gives the one chosen for good', async () => {
    const { s, being, record, press } = await world('sa');
    const pat = s.person(1, 'Pat', 30, 30);
    const tincture = being(pat).give('skin tingeing tincture', 1)!;
    assert.equal(tincture.hue, 90);
    // Cancel keeps it.
    s.scripts.use(pat, record(tincture));
    press(pat, 59); // Cancel, after the 57 skins and Okay
    assert.ok(tincture.exists);
    // A skin chosen, then Okay.
    s.scripts.use(pat, record(tincture));
    press(pat, 57); // the last skin, 1058
    press(pat, 58); // Okay
    assert.equal(pat.hue, 1058 | 0x8000);
    assert.equal(s.world.characters.get(pat.serial)!.hue, 1058 | 0x8000, 'kept with the character');
    assert.equal(tincture.exists, false, 'used up');
    // An elf is offered the elves' 32.
    const elf = s.person(2, 'Lin', 31, 31);
    being(elf).setRace('elf');
    const another = being(elf).give('skin tingeing tincture', 1)!;
    s.scripts.use(elf, record(another));
    press(elf, 2); // the second of the elves' skins, 0x76C
    press(elf, 33); // Okay
    assert.equal(elf.hue, 0x76c | 0x8000);
    assert.equal(another.exists, false);
  });
});

describe('the bowl of flour', () => {
  test('it is a bowl of flour of a stone, and does nothing', async () => {
    const { s, being, record } = await world('uor');
    const pat = s.person(1, 'Pat', 30, 30);
    const bowl = being(pat).give('bowl of flour', 1)!;
    assert.equal(bowl.graphic, BOWL_OF_FLOUR);
    assert.equal(bowl.weight, 1);
    s.scripts.use(pat, record(bowl));
    assert.ok(bowl.exists);
  });
});

describe('the shops', () => {
  /** What one shopkeeper of a kind, standing alone, asks for each ware in an era: nothing for one not sold. */
  async function asks(era: EraKey, shop: string, wares: readonly string[]) {
    const { s, trade } = await world(era);
    const keeper = s.scripts.engine.makeCreature(shop, { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(keeper, `a ${shop}`);
    return wares.map((ware) => {
      const named = s.scripts.named(ware);
      return named && trade.priceOf(named.itemId, named.kind);
    });
  }
  const PROVISIONS = [
    'small bag ball',
    'large bag ball',
    'mahjong game',
    'salvage bag',
    'skin tingeing tincture',
  ];

  test('the provisioner and the gypsy maiden sell each in its era, at the game’s prices', async () => {
    for (const shop of ['provisioner', 'gypsymaiden']) {
      assert.deepEqual(await asks('lbr', shop, PROVISIONS), [
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
      assert.deepEqual(await asks('aos', shop, PROVISIONS), [3, 3, 6, undefined, undefined]);
      assert.deepEqual(await asks('ml', shop, PROVISIONS), [3, 3, 6, 1255, undefined]);
      assert.deepEqual(await asks('sa', shop, PROVISIONS), [3, 3, 6, 1255, 1255]);
    }
  });

  test('the alchemist sells the tincture from Stygian Abyss, the baker the bowl of flour', async () => {
    assert.deepEqual(await asks('ml', 'alchemist', ['skin tingeing tincture']), [undefined]);
    assert.deepEqual(await asks('sa', 'alchemist', ['skin tingeing tincture']), [1255]);
    assert.deepEqual(await asks('uor', 'baker', ['bowl of flour']), [7]);
  });

  test('the carpenter buys a wooden chair for eight gold', async () => {
    const { s, being, count } = await world('uor');
    const keeper = s.scripts.engine.makeCreature('carpenter', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(keeper);
    const pat = s.person(1, 'Pat', 30, 30);
    const chair = s.give(pat, WOODEN_CHAIR);
    const trade = s.world.services.get('trade') as unknown as Trade;
    trade.sell(being(pat), keeper.serial, [{ serial: chair.serial, amount: 1 }]);
    assert.equal(s.world.items.get(chair.serial), undefined, 'sold');
    assert.equal(count(pat, GOLD), 8);
  });
});
