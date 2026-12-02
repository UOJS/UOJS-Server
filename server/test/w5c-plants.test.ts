import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w5c-plants');

/**
 * The plant windows and the seed box's, as the game sends them, each shown
 * and answered as the client would: a plant's main window at each stage
 * and with its ills, its reproduction window, the questions to empty the
 * bowl and to set it to decorative; the seed box's seeds over two pages and
 * one seed's window. Their golden, written before the windows moved onto
 * the window library, proves each is sent as it was. The plant help and a
 * locked-down plant's Set Access Level, laid out anew, are shown after.
 */

interface Plants {
  stateOf(thing: Thing): { growth?: Record<string, unknown> } | undefined;
}

async function world() {
  const s = scene();
  s.world.setEra('hs', { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  const plants = s.world.services.get('plants') as unknown as Plants;
  const who = s.person(1, 'Gardener', 12, 12);
  const being = s.scripts.being(who);
  const use = (it: Thing): void => void s.scripts.use(who, s.world.items.get(it.serial)!);
  const press = (button: number): void => {
    const found = [...who.gumps.entries()].at(-1);
    assert.ok(found, 'a window is open');
    answerGump(who, found[0], found[1].typeId, { button, switches: [], text: new Map() });
  };
  /** A plant set up as wanted, in the pack. */
  const planted = (
    status: number,
    type: string,
    hue: string,
    growth: Record<string, unknown> = {},
  ): Thing => {
    const plant = being.give('plant')!;
    const base = plants.stateOf(plant)!;
    plant.set('plant', {
      status,
      type,
      hue,
      showType: false,
      level: 'owner',
      growth: { ...base.growth, water: 2, hits: 10 + status * 2, next: 0, ...growth },
    });
    return plant;
  };
  return { s, who, being, use, press, planted };
}

describe('the plant windows', () => {
  test('the main window: dirt, a seed, a sapling with its ills and potions, a grown plant', async () => {
    const { s, who, use, planted } = await world();
    const opened = (): number => who.gumps.size;
    use(planted(0, 'fern', 'plain', { water: 0 }));
    use(planted(1, 'fern', 'red', { water: 1, indicator: 'delay' }));
    use(
      planted(3, 'poppies', 'bright red', {
        water: 4,
        infestation: 1,
        fungus: 2,
        poison: 1,
        disease: 2,
        poisonPotion: 1,
        curePotion: 2,
        healPotion: 1,
        strengthPotion: 2,
        indicator: 'not healthy',
        hits: 5,
      }),
    );
    use(planted(5, 'cactus', 'orange', { water: 3, indicator: 'grown', hits: 10 }));
    use(planted(6, 'lilies', 'plain', { indicator: 'invalid' }));
    use(planted(8, 'snowdrops', 'yellow', { indicator: 'double grown' }));
    assert.ok(opened() > 0);
    assert.equal(s.scripts.errors.length, 0);
  });

  test('the reproduction window: a grown plant, and one at the ninth stage with seeds and resources', async () => {
    const { use, press, planted } = await world();
    use(planted(7, 'snowdrops', 'yellow'));
    press(1); // Reproduction
    press(1); // back to the main window
    use(
      planted(9, 'campion flowers', 'red', {
        pollinated: true,
        seedHue: 'blue',
        availableSeeds: 3,
        leftSeeds: 5,
        availableResources: 2,
        leftResources: 6,
      }),
    );
    press(1); // Reproduction
    press(2); // Set to decorative
    press(1); // CANCEL: back to reproduction
    press(2);
    press(3); // OK
  });

  test('emptying the bowl: of a seed (it comes back), and of a grown plant; CANCEL goes back', async () => {
    const { use, press, planted } = await world();
    use(planted(2, 'poppies', 'red'));
    press(12); // Empty the bowl
    press(1); // CANCEL
    press(12);
    press(3); // OK
    use(planted(7, 'fern', 'plain'));
    press(12);
    press(3);
  });
});

describe("the seed box's windows", () => {
  test('its seeds twenty to a page, turned on and back; a seed chosen, its window, and each of its buttons', async () => {
    const { s, who, being, press } = await world();
    const box = being.give('seed box')!;
    const seeds = Array.from({ length: 25 }, (_, i) =>
      i === 3
        ? null
        : {
            type: ['fern', 'lilies', 'poppies', 'snowdrops'][i % 4]!,
            hue: ['plain', 'red', 'blue', 'yellow', 'orange'][i % 5]!,
            amount: 1 + i,
            image: 2183 + (i % 3),
          },
    );
    box.set('seeds', seeds);
    s.scripts.use(who, s.world.items.get(box.serial)!);
    press(1); // on, to the second page
    press(1); // back
    press(5); // the fifth seed, the gap before it
    press(6); // Shift Left
    press(5); // the fourth seed now
    press(5); // Shift Right
    press(2); // the first seed
    press(1); // Remove: 1
    assert.equal((box.data['seeds'] as unknown[]).length, 24);
  });
});

describe('the plant windows laid out anew', () => {
  test("the help: from the main window's help and an ill's button, Back (or a close) to the main window again", async () => {
    const { who, use, press, planted } = await world();
    use(planted(4, 'fern', 'red', { infestation: 1 }));
    press(11); // help
    press(1); // Back
    press(2); // Infestation
    const before = who.gumps.size;
    press(0); // closed
    assert.equal(who.gumps.size, before, 'the main window again, in its place');
  });

  test("a locked-down plant's Set Access Level, the level in force lit: unchanged, then Friends", async () => {
    const s = scene();
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra('aos', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const plants = s.world.services.get('plants') as unknown as Plants & {
      thingMenu(viewer: unknown, thing: Thing): { run(): void }[];
    };
    const owner = s.person(1, 'Owner', 40, 46);
    const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const plant = s.scripts.being(owner).give('plant')!;
    plant.place({ map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, s.world.items.get(plant.serial)!);
    const press = (button: number): void => {
      const found = [...owner.gumps.entries()].at(-1)!;
      answerGump(owner, found[0], found[1].typeId, { button, switches: [], text: new Map() });
    };
    plants.thingMenu(s.scripts.being(owner), plant)[0]!.run();
    press(1); // Owner Only, as it is
    assert.equal(s.clilocs(owner).at(-1), 1061281, 'Access level unchanged.');
    plants.thingMenu(s.scripts.being(owner), plant)[0]!.run();
    press(3); // Friends
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    plants.thingMenu(s.scripts.being(owner), plant)[0]!.run();
    press(0);
  });
});
