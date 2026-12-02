import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Being } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Windows asked for on the way to placing something in a house, opened and
 * answered as the client would: the wall a Blackthorn shard shield hangs
 * on, where a corner has two (blackthorn/index.ts); which way a hunting
 * trophy faces (huntmaster/index.ts); and a Clean Up Britannia steward's
 * Customize Body (cleanup-britannia/index.ts). A stone-and-plaster house
 * centred at 40, 40, its owner's, public: inside are 39..41 by 39..41, its
 * north wall at 38 and its west at 38.
 */

async function town() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('tol', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const owner = s.person(1, 'Owner', 40, 46);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const key = `house:${house.serial}`;
  const kept = s.world.scriptData.get('houses')?.get(key) as Record<string, unknown>;
  s.world.setScriptData('houses', key, { ...kept, public: true });
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(owner, { x: 40, y: 40, z: floor(40, 40) });
  /** The window of a kind someone has open last, as the client reads it. */
  const shown = (m: Mobile, kind: number) => {
    const open = [...m.gumps.entries()].filter(([, one]) => one.typeId === 0x5000 + kind).at(-1);
    assert.ok(open, `${m.name} has no window of kind 0x${kind.toString(16)} open`);
    const packet = [...s.packets(m, 0xb0), ...s.packets(m, 0xdd)].at(-1)!;
    return { ...readGump(packet), serial: open[0], typeId: open[1].typeId };
  };
  /** Presses a button of the window of a kind someone has open, by the client's number. */
  const press = (m: Mobile, kind: number, button: number): void => {
    const { serial, typeId } = shown(m, kind);
    answerGump(m, serial, typeId, { button, switches: [], text: new Map() });
  };
  /** The client's numbers of a window's buttons, in the order drawn. */
  const buttons = (m: Mobile, kind: number): number[] =>
    [...shown(m, kind).layout.matchAll(/\{ button \d+ \d+ \d+ \d+ 1 0 (\d+) \}/g)].map((m) =>
      Number(m[1]),
    );
  return { s, owner, house, being, floor, shown, press, buttons };
}

describe('the windows on the way to placing something in a house', () => {
  test("Blackthorn's shard shield, in a corner of two walls: which wall it hangs on, asked, and it hangs there", async () => {
    const { s, owner, being, press, buttons, shown } = await town();
    const SHIELDS = 0x7f74,
      WALL = 0x7f75;
    const deed = being(owner).give('decorative shard shield deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    // The first shield, facing east: the picture picker's first button.
    press(owner, SHIELDS, buttons(owner, SHIELDS)[0]!);
    assert.equal(
      s.clilocs(owner).at(-1),
      1049780,
      'Where would you like to place this decoration?',
    );
    // Against the north wall and the west at once: which, asked.
    s.pick(owner, { x: 39, y: 39 });
    const asked = shown(owner, WALL);
    assert.ok(asked.lines.includes('Hang it on which wall?'));
    assert.ok(asked.lines.includes('The west wall') && asked.lines.includes('The north wall'));
    const [west, north] = buttons(owner, WALL);
    assert.ok(west !== undefined && north !== undefined);
    press(owner, WALL, north);
    const hung = [...s.world.items.all()].find(
      (one) => one.place.kind === 'world' && one.itemId === 0x6380 + 27,
    );
    assert.ok(hung, 'the first shield, facing south: on the north wall');
    assert.deepEqual(hung.place.kind === 'world' ? [hung.place.x, hung.place.y] : [], [39, 39]);
    assert.equal(s.world.items.get(deed.serial), undefined, 'the deed spent');
  });

  test('a hunting trophy of two pieces: which way it faces, asked first, then where, and it is made so', async () => {
    const { s, owner, being, press, buttons, shown } = await town();
    const TROPHY = 0x7f7f;
    const deed = being(owner).give('hunt trophy deed', 1)!;
    deed.set('kill', {
      species: 'myrmidexlarvae',
      measurement: 30,
      killed: Date.UTC(2016, 4, 1),
      location: 'Eodon',
    });
    deed.set('hunter', 'Owner');
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    const asked = shown(owner, TROPHY);
    assert.ok(asked.lines.includes('Which way shall it face?'));
    const [south] = buttons(owner, TROPHY);
    press(owner, TROPHY, south!);
    assert.equal(
      s.clilocs(owner).at(-1),
      1062838,
      'Where would you like to place this decoration?',
    );
    // Beside its owner, who stands at 40, 40 (none may stand where it goes), and away from the door at 40, 42.
    s.pick(owner, { x: 39, y: 40 });
    const pieces = [...s.world.items.all()]
      .filter((one) => one.place.kind === 'world' && one.itemId >= 0x9c00 && one.itemId <= 0x9c07)
      .map((one) => [
        one.itemId,
        ...(one.place.kind === 'world' ? [one.place.x, one.place.y] : []),
      ]);
    assert.deepEqual(
      pieces.sort((a, b) => (a[0] as number) - (b[0] as number)),
      [
        [0x9c00, 39, 40],
        [0x9c01, 39, 39],
      ],
      'facing south: its second piece north of the first',
    );
  });

  test("a Clean Up Britannia steward's Customize Body: the bodies to choose from, and the one chosen taken", async () => {
    const { s, owner, being, press, buttons, shown } = await town();
    const BODY = 0x7f7d;
    const deed = being(owner).give('steward deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 39, y: 39 });
    const steward = s.scripts.engine.creatures().find((one) => one.kind === 'cleanupsteward');
    assert.ok(steward, 'the steward stands');
    const cleanup = s.world.services.get('cleanup-britannia') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    };
    cleanup
      .menu(being(owner), steward)
      .find((one) => one.cliloc === 1151585)! // Customize Body
      .run();
    const asked = shown(owner, BODY);
    assert.ok(asked.lines.includes('What should the steward be?'));
    for (const body of ['A human man', 'A human woman', 'An elven man', 'A gargoyle woman'])
      assert.ok(asked.lines.includes(body), body);
    // The second body: a human woman.
    press(owner, BODY, buttons(owner, BODY)[1]!);
    assert.equal(steward.body, 401);
  });
});
