import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * The audit of 3 December, house design: a designer who leaves the game, or whom a restart finds designing, is put
 * out of doors as they come back; and the sign's sign types, signposts and foundation styles are those of the
 * shard's expansion, Mondain's Legacy, Stygian Abyss and Time of Legends adding their own.
 * A 7x7 foundation centred at 40, 40 (its sign at 44, 44), placed with the placement tool by the first person.
 */

const GOLD = 0x0eed;
const FOUNDATION = 0x13ec;

/** multi.idx and multi.mul with a 7x7 foundation, its border alone, as the client's are. */
function multiFiles(): MultiData {
  const parts: [number, number, number, number, number][] = [];
  for (let x = -3; x <= 3; x++)
    for (let y = -3; y <= 3; y++)
      if (Math.abs(x) === 3 || Math.abs(y) === 3) parts.push([0x63, x, y, 0, 1]);
  const index = Buffer.alloc((FOUNDATION + 1) * 12);
  for (let i = 0; i <= FOUNDATION; i++) index.writeInt32LE(-1, i * 12);
  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([itemId, x, y, z, flags], i) => {
    data.writeUInt16LE(itemId, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  index.writeInt32LE(0, FOUNDATION * 12);
  index.writeInt32LE(data.length, FOUNDATION * 12 + 4);
  return MultiData.parse(index, data);
}

interface Design {
  signButtons(
    by: Being,
    house: number,
  ): {
    label: string;
    run?: () => void;
    pick?: { which: string; pictures: readonly number[]; choose(index: number): boolean };
  }[];
  isDesigning(who: Being): boolean;
}

async function begin(s: Scene, era: EraKey): Promise<void> {
  s.world.multis = multiFiles();
  if (s.world.era !== era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
}

async function town(era: EraKey = 'aos') {
  const s = scene();
  await begin(s, era);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    answerGump(who, serial, open.typeId, { button, switches: [], text: new Map() });
  };
  const being = (who: Mobile): Being => s.scripts.being(who);
  const design = () => s.world.services.get('house-design') as unknown as Design;
  const owner = s.person(1, 'Owner', 40, 46);
  being(owner).bankBox.add(GOLD, 60000);
  const tool = being(owner).give('house placement tool', 1)!;
  s.scripts.use(owner, s.world.items.get(tool.serial)!);
  press(owner, 2); // 2-Story Customizable Houses
  press(owner, 1); // 7x7
  s.pick(owner, { x: 40, y: 44 });
  await settle();
  press(owner, 1); // Okay
  await settle();
  const house = [...s.world.houses.values()].find((one) => one.multiId === FOUNDATION);
  assert.ok(house, 'the foundation stands');
  const pick = (label: string) =>
    design()
      .signButtons(being(owner), house.serial)
      .find((one) => one.label === label)?.pick;
  return { s, owner, house, press, settle, being, design, pick };
}

/** Whether someone stands inside a house's walls (the foundation's 7x7). */
const within = (who: Mobile): boolean => Math.abs(who.x - 40) <= 3 && Math.abs(who.y - 40) <= 3;

describe('house design fixes of the 3 December audit', () => {
  test('a designer who leaves the game is put out of doors, and seen, as they come back', async () => {
    const { s, owner, house, being, design } = await town();
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 7 });
    design().signButtons(being(owner), house.serial)[0]!.run!();
    assert.equal(design().isDesigning(being(owner)), true);
    s.world.remove(owner);
    s.world.events.emit('player.leave', { serial: owner.serial, name: owner.name });
    assert.equal(
      s.world.scriptData.get('house-design')?.get(`evict:${owner.serial}`),
      house.serial,
      'owed being put out',
    );
    assert.ok(within(owner), 'where they stood as they left');
    s.world.add(owner);
    s.world.events.emit('player.enter', { serial: owner.serial, name: owner.name });
    assert.equal(within(owner), false, 'out of doors as they come back');
    assert.equal(owner.hidden, false);
    assert.equal(design().isDesigning(being(owner)), false);
    assert.equal(s.world.scriptData.get('house-design')?.get(`evict:${owner.serial}`), undefined);
  });

  test('a designer whom a restart finds designing is put out of doors as they come back', async () => {
    const { s, owner, house, being, design } = await town();
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 7 });
    design().signButtons(being(owner), house.serial)[0]!.run!();
    assert.equal(design().isDesigning(being(owner)), true);
    const again = s.restart();
    await begin(again, 'aos');
    const back = again.enter(owner.serial);
    assert.equal(within(back), false, 'out of doors');
    assert.equal(
      (again.world.services.get('house-design') as unknown as Design).isDesigning(
        again.scripts.being(back),
      ),
      false,
    );
  });

  test("the signposts and foundation styles are the expansion's: Mondain's Legacy, Stygian Abyss and Time of Legends add theirs", async () => {
    const counts: Record<string, [number, number]> = {};
    for (const era of ['aos', 'se', 'ml', 'sa', 'tol'] as const) {
      const { pick } = await town(era);
      counts[era] = [
        pick('Change Signpost')!.pictures.length,
        pick('Change Foundation Style')!.pictures.length,
      ];
    }
    assert.deepEqual(counts, {
      aos: [30, 5],
      se: [30, 5],
      ml: [35, 12],
      sa: [41, 15],
      tol: [43, 17],
    });
    // Chosen by their place on the page: a Time of Legends signpost and style, not to be had before it.
    const { s, house, pick } = await town('tol');
    assert.equal(pick('Change Signpost')!.choose(42), true);
    const record = s.world.scriptData.get('house-design')?.get(`foundation:${house.serial}`) as {
      postGraphic: number;
      style: string;
    };
    assert.equal(record.postGraphic, 39809);
    assert.equal(pick('Change Foundation Style')!.choose(16), true);
    assert.equal(
      (
        s.world.scriptData.get('house-design')?.get(`foundation:${house.serial}`) as {
          style: string;
        }
      ).style,
      'shadowguard',
    );
    const ml = await town('ml');
    assert.equal(
      ml.pick('Change Foundation Style')!.choose(12),
      false,
      'no gargish style before Stygian Abyss',
    );
  });

  test("from Mondain's Legacy the sign's Change House Sign page adds the library and beekeeper signs, 24 to a page", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s, owner, house, press } = await town(era);
      const key = `house:${house.serial}`;
      s.world.setScriptData('houses', key, {
        ...(s.world.scriptData.get('houses')?.get(key) as object),
        public: true,
      });
      const sign = [...s.world.items.all()].find(
        (item) => item.itemId === 0x0bd2 && item.place.kind === 'world',
      )!;
      assert.ok(sign, 'the sign');
      s.world.relocate(owner, {
        map: 0,
        x: sign.place.kind === 'world' ? sign.place.x : 0,
        y: sign.place.kind === 'world' ? sign.place.y + 1 : 0,
        z: 0,
      });
      s.scripts.use(owner, sign);
      press(owner, 47); // CUSTOMIZE
      press(owner, 51); // Change House Sign
      const packet = [...s.packets(owner, 0xb0), ...s.packets(owner, 0xdd)].at(-1)!;
      const { layout } = readGump(packet);
      const pictures = layout.match(/\{ tilepic \d+ \d+ \d+ \}/g) ?? [];
      const pages = layout.match(/\{ page [1-9] \}/g) ?? [];
      if (era === 'ml') {
        assert.ok(layout.includes('tilepic') && / 2966 \}/.test(layout) && / 3140 \}/.test(layout));
        assert.equal(pages.length, 3, '56 signs, 24 to a page');
      } else {
        assert.doesNotMatch(layout, / 2966 \}| 3140 \}/);
        assert.equal(pages.length, 3, '54 signs, 18 to a page');
      }
      assert.ok(pictures.length >= (era === 'ml' ? 56 : 54));
      // The library sign, the 55th: button 1 + 54 x 15 + 9.
      if (era === 'ml') {
        press(owner, 1 + 54 * 15 + 9);
        assert.equal(s.world.items.get(sign.serial)?.itemId, 2966);
      }
    }
  });
});
