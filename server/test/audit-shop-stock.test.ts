import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';

/**
 * The shopkeepers' whole lists: what a tailor, smith, weaponsmith, carpenter,
 * tinker, provisioner, mage, bowyer, armourer, cook, baker and farmer have on
 * their shelves, at the game's prices, each ware in the eras it is sold.
 */

type Scene = ReturnType<typeof scene>;
type Trade = { priceOf(graphic: number, kind?: string): number | undefined };

const scenes = new Map<EraKey, Scene>();
async function world(era: EraKey): Promise<Scene> {
  const known = scenes.get(era);
  if (known) return known;
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  scenes.set(era, s);
  return s;
}

/** What one shopkeeper of a kind, standing alone away from Tokuno and Ter Mur, asks for each of these wares in an era. */
async function asks(era: EraKey, shop: string, wares: readonly (string | number)[]) {
  const s = await world(era);
  const keeper = s.scripts.engine.makeCreature(shop, { map: 0, x: 30, y: 30, z: 0 }, 0);
  assert.ok(keeper, `a ${shop}`);
  const trade = s.world.services.get('trade') as unknown as Trade;
  try {
    return wares.map((ware) => {
      if (typeof ware === 'number') return trade.priceOf(ware);
      // A thing of a later expansion is no thing at all before it, and so not for sale.
      const named = s.scripts.named(ware);
      return named && trade.priceOf(named.itemId, named.kind);
    });
  } finally {
    keeper.remove();
  }
}

/** What a shop's list says it pays for a ware, by name. */
const pays = async (shop: string, ware: string) => {
  const s = await world('ej');
  const listing = s.world.content.creatures[shop]!.vendor!;
  return listing.sells.find((one) => one.item === ware)?.buys ?? listing.alsoBuys?.[ware];
};

describe("the shopkeepers' whole lists", () => {
  test("a tailor sells the game's clothes, hats, cloth and thread; cut cloth at 2", async () => {
    assert.deepEqual(
      await asks('uor', 'tailor', [
        'scissors',
        'dye tub',
        'fancy shirt',
        'robe',
        'jester suit',
        'tricorne hat',
        'bolt of cloth',
        'cut cloth',
        'cotton',
        'spool of thread',
        'cut leather',
      ]),
      [11, 8, 21, 18, 26, 8, 100, 2, 102, 18, 6],
    );
    assert.deepEqual(
      [await pays('tailor', 'fancy dress'), await pays('tailor', 'bonnet')],
      [12, 4],
    );
  });

  test('a blacksmith sells armour, shields and weapons, the newer from Age of Shadows; iron at 5, a pickaxe at 22', async () => {
    const wares = [
      'iron ingot',
      'pickaxe',
      'plate chest',
      'heater shield',
      'close helm',
      'halberd',
    ];
    assert.deepEqual(await asks('uor', 'blacksmith', [...wares, 'scythe']), [
      5,
      22,
      243,
      231,
      18,
      42,
      undefined,
    ]);
    assert.deepEqual(await asks('aos', 'blacksmith', ['scythe', 'bladed staff']), [39, 40]);
    assert.deepEqual(
      [await pays('blacksmith', 'tongs'), await pays('blacksmith', 'female plate chest')],
      [7, 113],
    );
  });

  test('a weaponsmith sells axes, knives, polearms and bows too, the newer from Age of Shadows', async () => {
    assert.deepEqual(
      await asks('uor', 'weaponsmith', [
        'black staff',
        'hatchet',
        'executioners axe',
        'bardiche',
        'butcher knife',
        'bow',
        'pitchfork',
        'composite bow',
      ]),
      [22, 25, 30, 60, 14, 35, 19, undefined],
    );
    assert.deepEqual(await asks('aos', 'weaponsmith', ['composite bow', 'scepter']), [50, 39]);
  });

  test("a carpenter sells a carpenter's tools, nails, instruments, staves and the wooden shield", async () => {
    assert.deepEqual(
      await asks('uor', 'carpenter', [
        'nails',
        'dovetail saw',
        'jointing plane',
        'lute',
        'gnarled staff',
        'wooden shield',
      ]),
      [3, 12, 11, 21, 16, 30],
    );
    assert.deepEqual(
      [
        await pays('carpenter', 'saw'),
        await pays('carpenter', 'board'),
        await pays('carpenter', 'club'),
      ],
      [9, 2, 13],
    );
  });

  test("a tinker sells clocks, sextants, parts, keys and every trade's tools; clippers from Stygian Abyss", async () => {
    assert.deepEqual(
      await asks('uor', 'tinker', [
        'clock',
        'sextant',
        'springs',
        'key',
        'key ring',
        'scissors',
        'froe',
        "smith's hammer",
        'clippers',
      ]),
      [22, 13, 3, 8, 8, 11, 10, 23, undefined],
    );
    assert.deepEqual(await asks('sa', 'tinker', ['clippers']), [12]);
    assert.deepEqual([await pays('tinker', 'pickaxe'), await pays('tinker', 'tongs')], [16, 7]);
  });

  test('a provisioner sells hats, books, games, oil, hair dye and a small ship; the guild deed before Samurai Empire', async () => {
    const wares = [
      'oil flask',
      'tricorne hat',
      'cooked bird',
      'red book',
      'key',
      'small ship deed',
      'hair dye',
      'backgammon',
      'guild deed',
    ];
    assert.deepEqual(
      await asks('uor', 'provisioner', wares),
      [10, 8, 17, 15, 2, 10177, 60, 2, 12450],
    );
    assert.equal((await asks('se', 'provisioner', ['guild deed']))[0], undefined);
    assert.deepEqual(
      [await pays('provisioner', 'tourmaline'), await pays('provisioner', 'gold ring')],
      [47, 13],
    );
  });

  test('a mage sells the lesser potions, a scribe’s pen, a magical hat and all the scrolls of the first three circles', async () => {
    assert.deepEqual(
      await asks('uor', 'mage', [
        'lesser heal potion',
        'lesser explosion potion',
        "scribe's pen",
        'magic wizards hat',
        'magic trap scroll',
        'wall of stone scroll',
        'necromancer spellbook',
      ]),
      [15, 21, 8, 11, 22, 32, undefined],
    );
    assert.deepEqual(
      [
        await pays('mage', 'spellbook'),
        await pays('mage', 'telekinesis scroll'),
        await pays('mage', 'flamestrike scroll'),
      ],
      [9, 8, 16],
    );
  });

  test("a bowyer sells Age of Shadows' composite bow and repeating crossbow from then on", async () => {
    assert.deepEqual(await asks('uor', 'bowyer', ['composite bow', 'repeating crossbow']), [
      undefined,
      undefined,
    ]);
    assert.deepEqual(
      await asks('aos', 'bowyer', ['composite bow', 'repeating crossbow']),
      [45, 46],
    );
  });

  test('an armourer sells leather, studded, plate, chain and ring armour and helms besides shields', async () => {
    assert.deepEqual(
      await asks('uor', 'armourer', [
        'leather gloves',
        'female studded chest',
        'plate gorget',
        'norse helm',
        'chain coif',
        'ringmail gloves',
        'heater shield',
      ]),
      [60, 142, 104, 18, 17, 93, 231],
    );
  });

  test('a cook sells the bowls of vegetables, stew and soup', async () => {
    assert.deepEqual(
      await asks('uor', 'cook', [0x15f9, 0x15ff, 0x1602, 0x1606, 'roast pig']),
      [3, 3, 3, 3, 106],
    );
  });

  test('a baker and a farmer sell fresh ginger from High Seas', async () => {
    assert.deepEqual(await asks('hs', 'baker', ['fresh ginger', 'cheese pizza']), [505, 8]);
    assert.deepEqual(await asks('hs', 'farmer', ['fresh ginger', 'watermelon']), [505, 7]);
    const s = await world('ml');
    assert.equal(s.scripts.named('fresh ginger'), undefined, 'no fresh ginger before High Seas');
    assert.ok(
      s.world.content.creatures['baker']!.vendor!.sells.some(
        (ware) => ware.item === 'fresh ginger' && ware.since === 'hs',
      ),
    );
  });
});
