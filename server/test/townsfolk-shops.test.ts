import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import type { EraKey } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';

/**
 * The townspeople whose shops the game fills with lists added beside their
 * own, in loops or behind conditions: Frazer, the golem crafter, the
 * vagabond, Amelia and Aliabeth with the tinker's list; the smiths, the stone
 * crafter and the weaver with High Seas' refinement materials; the holy mage
 * and variety dealer with their hats and scrolls; the gypsy maiden and
 * Maribel with drink; the scribe with the Tokuno books; the glassblower with
 * the alchemist's; and Ortlem the Mystic, with a mystic's shop. Each a sample
 * of its wares, at the game's prices, in the eras and on the maps they are
 * sold.
 */

type Scene = ReturnType<typeof scene>;
type Trade = { priceOf(graphic: number, kind?: string): number | undefined };

const TOKUNO = 4;
const TER_MUR = 5;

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
after(() => scenes.clear());

/** What one of a kind, standing alone on a map, asks for each of these wares in an era: by name, or by graphic. */
async function asks(
  era: EraKey,
  kind: string,
  wares: readonly (string | number)[],
  map = 0,
): Promise<(number | undefined)[]> {
  const s = await world(era);
  const keeper = s.scripts.engine.makeCreature(kind, { map, x: 30, y: 30, z: 0 }, 0);
  assert.ok(keeper, `a ${kind}`);
  const trade = s.world.services.get('trade') as unknown as Trade;
  try {
    return wares.map((ware) => {
      if (typeof ware === 'number') return trade.priceOf(ware);
      const named = s.scripts.named(ware);
      return named && trade.priceOf(named.itemId, named.kind);
    });
  } finally {
    keeper.remove();
  }
}

/** What a list says is paid for a ware, by name. */
async function pays(era: EraKey, kind: string, ware: string): Promise<number | undefined> {
  const s = await world(era);
  const listing = s.world.content.creatures[kind]!.vendor!;
  return listing.sells.find((one) => one.item === ware)?.buys ?? listing.alsoBuys?.[ware];
}

const TINKER_SAMPLE = ['clock', 'sextant', 'key ring', 'dovetail saw', "smith's hammer", 'lute'];
const TINKER_PRICES = [22, 13, 8, 12, 23, 21];

describe("the townspeople's whole lists", () => {
  test("Frazer sells a jeweller's wares and the tinker's list", async () => {
    assert.deepEqual(await asks('uor', 'frazer', [0x108a, ...TINKER_SAMPLE]), [
      27,
      ...TINKER_PRICES,
    ]);
    assert.equal(await pays('uor', 'frazer', 'clock'), 11);
  });

  for (const kind of ['golemcrafter', 'vagabond'])
    test(`the ${kind === 'vagabond' ? 'vagabond' : 'golem crafter'} sells the tinker's list besides its own, its board and iron once`, async () => {
      assert.deepEqual(await asks('uor', kind, [0x1bd7, 0x1bf2, ...TINKER_SAMPLE]), [
        3,
        6,
        ...TINKER_PRICES,
      ]);
      const s = await world('uor');
      const sells = s.world.content.creatures[kind]!.vendor!.sells;
      assert.ok(!sells.some((one) => one.item === 'board' || one.item === 'iron ingot'));
    });

  test("Amelia sells the tinker's whole list, the clippers from Stygian Abyss", async () => {
    assert.deepEqual(
      await asks('ml', 'amelia', [...TINKER_SAMPLE, "fletcher's tools", 'clippers']),
      [...TINKER_PRICES, 2, undefined],
    );
    assert.deepEqual(await asks('sa', 'amelia', ['clippers', 'tongs']), [12, 13]);
    assert.equal(await pays('ml', 'amelia', 'pickaxe'), 16);
  });

  test("Aliabeth sells the tinker's list on Ter Mur, but not the gargoyle tinker's aud-char", async () => {
    assert.deepEqual(await asks('sa', 'aliabeth', [...TINKER_SAMPLE, 'aud char'], TER_MUR), [
      ...TINKER_PRICES,
      undefined,
    ]);
  });

  test("the tinker still sells the list, and on Ter Mur the gargoyles' wares", async () => {
    assert.deepEqual(await asks('uor', 'tinker', TINKER_SAMPLE), TINKER_PRICES);
    assert.deepEqual(await asks('sa', 'tinker', ['aud char', 'clock'], TER_MUR), [33, 22]);
  });

  for (const kind of ['blacksmithguildmaster', 'neil', 'sean', 'georgehephaestus'])
    test(`${kind} sells malleable alloy from High Seas`, async () => {
      assert.deepEqual(await asks('ml', kind, ['malleable alloy', 0x1bf2]), [undefined, 5]);
      assert.deepEqual(await asks('hs', kind, ['malleable alloy']), [50]);
    });

  test('the stone crafter sells the solvent flask, and the weaver the leather braid, from High Seas', async () => {
    assert.deepEqual(await asks('sa', 'stonecrafter', ['solvent flask']), [undefined]);
    assert.deepEqual(await asks('hs', 'stonecrafter', ['solvent flask', 0x1bd7]), [50, 3]);
    assert.deepEqual(await asks('sa', 'weaver', ['leather braid']), [undefined]);
    assert.deepEqual(await asks('hs', 'weaver', ['leather braid', 0x0f9f]), [50, 11]);
  });

  test("the holy mage sells the magical wizard's hat and the first circle's scrolls, and buys every circle's", async () => {
    assert.deepEqual(
      await asks('uor', 'holymage', [
        'magic wizards hat',
        'clumsy scroll',
        'weaken scroll',
        'agility scroll',
      ]),
      [11, 12, 12, undefined],
    );
    assert.equal(await pays('uor', 'holymage', 'clumsy scroll'), 4);
    assert.equal(await pays('uor', 'holymage', 'flamestrike scroll'), 16);
  });

  test("the variety dealer sells arrows, bolts, three circles' scrolls and the hat, and buys every circle's", async () => {
    assert.deepEqual(
      await asks('uor', 'varietydealer', [
        'arrow',
        'crossbow bolt',
        'magic arrow scroll',
        'cure scroll',
        'fireball scroll',
        'recall scroll',
        'magic wizards hat',
      ]),
      [3, 6, 12, 22, 32, undefined, 11],
    );
    assert.equal(await pays('uor', 'varietydealer', 'arrow'), 2);
    assert.equal(await pays('uor', 'varietydealer', 'fireball scroll'), 20);
    assert.equal(await pays('uor', 'varietydealer', 'earthquake scroll'), 45);
  });

  test("the gypsy maiden sells a provisioner's drink, boards, deeds and dye; the guild deed before Samurai Empire", async () => {
    const wares = [
      'bottle of ale',
      'jug of cider',
      'chessboard',
      'checkerboard',
      'plant bowl',
      'small ship deed',
      'hair dye',
      'guild deed',
    ];
    assert.deepEqual(await asks('uor', 'gypsymaiden', wares), [7, 13, 2, 2, 2, 10177, 60, 12450]);
    assert.deepEqual(await asks('se', 'gypsymaiden', ['guild deed', 'bottle of wine']), [
      undefined,
      7,
    ]);
    assert.equal(await pays('uor', 'gypsymaiden', 'hair dye'), 30);
  });

  test('Maribel sells a waiter’s drink', async () => {
    assert.deepEqual(
      await asks('ml', 'maribel', [0x099f, 0x09c8, 0x09f0, 0x1f9d, 0x1041]),
      [7, 13, 7, 11, 7],
    );
  });

  test('the scribe sells the Books of Ninjitsu and Bushido on Tokuno from Samurai Empire, on Ter Mur from Stygian Abyss', async () => {
    const books = ['book of ninjitsu', 'book of bushido'];
    assert.deepEqual(await asks('se', 'scribe', books), [undefined, undefined]);
    assert.deepEqual(await asks('se', 'scribe', books, TOKUNO), [335, 280]);
    assert.deepEqual(await asks('se', 'scribe', books, TER_MUR), [undefined, undefined]);
    assert.deepEqual(await asks('sa', 'scribe', books, TER_MUR), [335, 280]);
  });

  test("the glassblower keeps an alchemist's shop: hair dye off Ter Mur, the tincture from Stygian Abyss", async () => {
    assert.deepEqual(await asks('ml', 'glassblower', [0x0eff, 'skin tingeing tincture']), [
      37,
      undefined,
    ]);
    assert.deepEqual(
      await asks('sa', 'glassblower', [0x0eff, 'skin tingeing tincture']),
      [37, 1255],
    );
    assert.deepEqual(await asks('sa', 'glassblower', [0x0eff, 'blowpipe'], TER_MUR), [
      undefined,
      21,
    ]);
    const s = await world('sa');
    const dye = s.world.content.creatures.glassblower!.vendor!.sells.find(
      (one) => one.item === 0x0eff,
    );
    assert.equal(dye?.buys, 19);
    assert.equal(await pays('sa', 'glassblower', 'greater heal potion'), 15);
  });

  test("Ortlem the Mystic keeps a mystic's shop from Stygian Abyss on", async () => {
    assert.deepEqual(
      await asks('sa', 'ortlem', ['mysticism book', 0x2da0, 0x2d9e], TER_MUR),
      [18, 18, 8],
    );
    assert.equal(await pays('sa', 'ortlem', 'mysticism book'), 9);
    const s = await world('sa');
    const ortlem = s.scripts.engine.makeCreature('ortlem', { map: TER_MUR, x: 30, y: 30, z: 0 }, 0);
    assert.ok(ortlem);
    assert.equal(ortlem.name, 'Ortlem the Mystic');
    assert.equal(ortlem.body, 666);
    ortlem.remove();
    const before = await world('ml');
    assert.equal(
      before.scripts.engine.makeCreature('ortlem', { map: 0, x: 30, y: 30, z: 0 }, 0),
      undefined,
    );
  });
});
