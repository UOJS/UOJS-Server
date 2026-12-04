import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { STACKABLE_FROM_PUBLISH_80, itemTraits } from '../src/world/item-traits.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { stallsFor } from '../scripts/game/creatures/stables.ts';
import type { CleanupBritannia } from '../scripts/game/features/cleanup-britannia/index.ts';
import { NEWS } from '../scripts/game/features/town-cryer/_data.ts';
import { scene } from './support/scene.ts';

/**
 * Things of the 4 December left-out audit: what piles up from Publish 80,
 * Stygian Abyss's two stalls, Publish 110's head slot transmogrification,
 * Publish 105's Clean Up Britannia values, and Publish 103's special edition
 * of the Town Cryer.
 */

const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096, since: 'uor' },
];
const GENERIC = 0x800;
const PAPER = 0x5000 + 0x7c01;
const BARREL_LID = 0x1db8;
const BARREL_STAVES = 0x1eb1;
const FRUIT_BOWL = 0x2d4f;
const PLATE_HELM = 0x1412;
const BANDANA = 0x1540;

async function world(era: EraKey) {
  const s = scene(MAPS);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(2000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, being };
}

/** Client data in which every graphic piles up, as it says of these. */
const piling = { itemFlag: () => GENERIC, itemQuality: () => 0 } as unknown as TileData;

describe('barrel lids, barrel staves and fruit bowls pile up from Publish 80 (High Seas)', () => {
  test('one of each is a thing of its own before High Seas, and piles from it, as the client data says', async () => {
    for (const graphic of [BARREL_LID, BARREL_STAVES, FRUIT_BOWL]) {
      assert.ok(STACKABLE_FROM_PUBLISH_80.has(graphic));
      assert.equal(itemTraits(piling, graphic, 'sa').stackable, false, `${graphic} in sa`);
      assert.equal(itemTraits(piling, graphic, 'hs').stackable, true, `${graphic} in hs`);
    }
    // Others are as the client data says, whatever the era.
    assert.equal(itemTraits(piling, 0x0eed, 'sa').stackable, true, 'gold');
    // The world asks with its own era.
    for (const era of ['sa', 'hs'] as const) {
      const { s } = await world(era);
      s.world.tileData = piling;
      assert.equal(s.world.traits(BARREL_LID).stackable, era === 'hs', era);
    }
  });
});

describe("Stygian Abyss's two more stalls (Publish 60)", () => {
  test("a tamer of 100 has two stalls more in Stygian Abyss than in Mondain's Legacy", async () => {
    const stalls: Partial<Record<EraKey, number>> = {};
    for (const era of ['ml', 'sa'] as const) {
      const { s, being } = await world(era);
      const tamer = s.person(1, 'Tamer', 30, 30, {
        [SKILL_NAMES.indexOf('Animal Taming')]: 100,
      });
      stalls[era] = stallsFor(being(tamer));
    }
    assert.deepEqual(stalls, { ml: 3, sa: 5 });
  });
});

describe("Publish 110's head slot transmogrification", () => {
  async function potion() {
    const { s, being } = await world('ej');
    // Worn on the head, as the client data says of a plate helm and a bandana: the test world has none.
    const traits = s.world.traits.bind(s.world);
    s.world.traits = (graphic: number) =>
      graphic === PLATE_HELM || graphic === BANDANA
        ? { layer: 6, container: false, stackable: false }
        : traits(graphic);
    const pat = s.person(1, 'Pat', 30, 30);
    const potion = being(pat).give('head transmogrification potion', 1)!;
    assert.ok(potion);
    const props = (item: ItemRecord | Thing): Record<string, unknown> =>
      s.world.items.get(item.serial)?.data?.props ?? {};
    const buttons = (): number[] =>
      [
        ...(s.packets(pat, 0xb0).at(-1)?.toString('latin1') ?? '').matchAll(
          /\{ button (?:\S+ ){4}1 0 (\d+) \}/g,
        ),
      ].map((m) => Number(m[1]));
    const pressNth = (nth: number): void => {
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      answerGump(pat, serial, open.typeId, {
        button: buttons()[nth]!,
        switches: [],
        text: new Map(),
      });
    };
    const pressArt = (art: number): void => {
      const layout = s.packets(pat, 0xb0).at(-1)?.toString('latin1') ?? '';
      const found = new RegExp(`\\{ button \\d+ \\d+ ${art} \\d+ 1 0 (\\d+) \\}`).exec(layout);
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      answerGump(pat, serial, open.typeId, {
        button: found ? Number(found[1]) : -1,
        switches: [],
        text: new Map(),
      });
    };
    const use = (): void => void s.scripts.use(pat, s.world.items.get(potion.serial)!);
    /** Sets the source (0) or the destination (1) from the potion's window. */
    const set = (which: 0 | 1, thing: ItemRecord): void => {
      use();
      pressNth(which);
      s.pick(pat, thing);
    };
    return { s, pat, potion, props, set, use, pressArt };
  }

  test('a hat is no head slot item: only true armour', async () => {
    const { s, pat, set } = await potion();
    const bandana = s.give(pat, BANDANA);
    set(0, bandana);
    assert.equal(s.clilocs(pat).at(-1), 1159559, 'not a valid head-slot item');
  });

  test('a medable source and a non-medable destination are refused; both medable, the destination keeps its own Mage Armor', async () => {
    const { s, pat, potion: bottle, props, set, use, pressArt } = await potion();
    // A plate helm of luck that Mage Armor lets one meditate in.
    const source = s.give(pat, PLATE_HELM);
    s.scripts.thing(source).set('properties', { luck: 100, mageArmour: 1 });
    set(0, source);
    assert.equal(props(bottle)['source'], source.serial);
    // A plain plate helm hinders meditation: refused.
    const plain = s.give(pat, PLATE_HELM);
    set(1, plain);
    assert.equal(s.clilocs(pat).at(-1), 1159678, 'both medable or both not');
    assert.equal(props(bottle)['destination'], undefined);
    // A plate helm of Mage Armor alone is no magic for a destination, and medable.
    const mage = s.give(pat, PLATE_HELM);
    s.scripts.thing(mage).set('properties', { mageArmour: 1 });
    set(1, mage);
    assert.equal(props(bottle)['destination'], mage.serial);
    use();
    pressArt(0x47b); // Convert!
    pressArt(0x867); // Yes
    assert.equal(s.world.items.get(source.serial), undefined, 'the source is gone');
    assert.deepEqual(props(mage)['properties'], { luck: 100, mageArmour: 1 });
    assert.equal(props(mage)['transmogrified'], true);
  });

  test('a plain plate helm takes a plain plate helm of luck: neither is medable', async () => {
    const { s, pat, potion: bottle, props, set } = await potion();
    const source = s.give(pat, PLATE_HELM);
    s.scripts.thing(source).set('properties', { luck: 50 });
    set(0, source);
    const plain = s.give(pat, PLATE_HELM);
    set(1, plain);
    assert.equal(props(bottle)['destination'], plain.serial);
  });
});

describe("Publish 105's Clean Up Britannia values", () => {
  test("the plague beast gland 10, the parrot perch deed 15, Melisande's wine 15, the Sun Dial 50, the mannequin deed 75, in Endless Journey", async () => {
    const values = async (era: EraKey): Promise<Record<string, number>> => {
      const { s, being } = await world(era);
      s.scripts.attach({
        server: {
          save: async () => undefined,
          saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
          cities: [],
          accountOf: () => 'one',
        },
      });
      const cleanup = s.world.services.get('cleanup-britannia') as unknown as CleanupBritannia;
      const me = being(s.person(9, 'Val', 30, 30));
      const out: Record<string, number> = {};
      for (const kind of [
        'plague beast gland',
        'parrot perch',
        'melisandes fermented wine',
        'enchanted timepiece',
        'mannequin deed',
      ]) {
        const thing = me.give(kind, 1);
        assert.ok(thing, `${kind} in ${era}`);
        out[kind] = cleanup.appraise(thing);
      }
      return out;
    };
    assert.deepEqual(await values('ej'), {
      'plague beast gland': 10,
      'parrot perch': 15,
      'melisandes fermented wine': 15,
      'enchanted timepiece': 50,
      'mannequin deed': 75,
    });
    // Before Endless Journey none of them was worth anything.
    assert.deepEqual(await values('tol'), {
      'plague beast gland': 0,
      'parrot perch': 0,
      'melisandes fermented wine': 0,
      'enchanted timepiece': 0,
      'mannequin deed': 0,
    });
  });
});

describe("Publish 103's special edition of the Town Cryer", () => {
  test('the paper lists it; opened, it has its words and no picture, no Learn More and no quest', async () => {
    const { s } = await world('ej');
    const reader = s.person(1, 'Reader', 30, 30);
    s.world.relocate(reader, { map: 1, x: 1000, y: 1000, z: 0 });
    const crier = s.scripts.engine.makeCreature(
      'towncrier',
      { map: 1, x: 1001, y: 1000, z: 0 },
      0,
    )!;
    void s.scripts.usedCreature(reader, s.world.mobiles.get(crier.serial)!);
    const layout = (): string => {
      const packet = s
        .packets(reader, 0xb0)
        .filter((p) => p.readUInt32BE(7) === PAPER)
        .at(-1)!;
      return packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
    };
    const index = NEWS.findIndex((one) => one.key === 'krampus special edition');
    assert.ok(index >= 0);
    assert.equal(NEWS[index]!.publish, 103);
    assert.ok(layout().includes(' 1158805 '), 'listed');
    const row = new RegExp(`\\{ button 50 ${170 + index * 23} \\d+ \\d+ 1 0 (\\d+) \\}`).exec(
      layout(),
    );
    assert.ok(row);
    const serial = [...reader.gumps.entries()].find(([, g]) => g.typeId === PAPER)![0];
    answerGump(reader, serial, PAPER, { button: Number(row[1]), switches: [], text: new Map() });
    const article = layout();
    assert.ok(article.includes(' 1158806 '), 'its words');
    assert.equal(article.includes('gumppic 468 213'), false, 'no picture');
    assert.equal(/\{ button 147 600 /.test(article), false, 'no Learn More');
    assert.equal(/\{ button 545 600 /.test(article), false, 'no quest');
  });
});
