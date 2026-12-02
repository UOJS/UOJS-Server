import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { TRACKS } from '../scripts/game/features/heritage-items/_data.ts';
import { mlWorld } from './support/ml-quests.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w5b-windows');

/**
 * The windows of the tokens, heritage and gifts, each shown and answered as
 * the client would: heritage's race change, the Heritage Token's pages and
 * its redeeming, a heritage decoration's facing, the Tapestry of Sosaria and
 * Dawn's Music Box; a holiday token, the candlelit sign and the Special
 * Edition, the power scroll book; the Myrmidex allegiance, the Atlas of
 * Eodon, the reward title token, the moonstone crystal, the wall map and the
 * Card of Semidar; the copper ship relief's facing, the anniversary tokens,
 * the crystal furniture's confirmation, the 16th's plant deed and the
 * special scroll books; and an aquarium's facing and what is in it. Their
 * golden was written before they moved onto the window library: the game's
 * own windows are sent as they were. In a stone-and-plaster house at 40, 40
 * of Pat's, in Endless Journey.
 */

async function town() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('ej', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const pat = s.person(1, 'Pat', 40, 46);
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  /** Something made in Pat's pack. */
  const carried = (kind: string): Thing => being(pat).give(kind, 1)!;
  /** Something made in the house, on its floor beside Pat. */
  const inHouse = (kind: string, x = 41, y = 40): Thing =>
    s.scripts.thing(s.scripts.createItem(kind, { kind: 'world', map: 0, x, y, z: floor(x, y) })!);
  const use = (thing: Thing, by = pat): void =>
    void s.scripts.use(by, s.world.items.get(thing.serial)!);
  /** Presses a button of the last window open, with round buttons on. */
  const press = (m: Mobile, button: number, switches: number[] = []): void => {
    const found = [...m.gumps.entries()].at(-1);
    assert.ok(found, `${m.name} has no window open`);
    answerGump(m, found[0], found[1].typeId, { button, switches, text: new Map() });
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  return { s, pat, being, service, carried, inHouse, use, press, settle };
}

describe("heritage's windows", () => {
  test('the race change asked, closed, then agreed', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const made = w.s.scripts.engine.makeCreature('darius', { map: 0, x: 121, y: 120, z: 0 }, 0)!;
    const darius = w.s.world.mobiles.get(made.serial)!;
    w.being(hero).save(
      'mlQuestsDone',
      Object.fromEntries(
        [
          'the joys of life',
          'defending the herd',
          'caretaker of the land',
          'seasons',
          'the balance of nature',
          'wisdom of the sphynx',
        ].map((key) => [key, { until: 0, forever: true }]),
      ),
    );
    w.talk(hero, darius);
    w.s.clock.advance(41_000);
    w.press(hero, 0, 0x5000 + 0x6d60);
    w.talk(hero, darius);
    w.s.clock.advance(41_000);
    w.press(hero, 1, 0x5000 + 0x6d60);
    assert.ok(
      w.s.packets(hero, 0xbf).some((p) => p.readUInt16BE(3) === 0x2a),
      'the race window',
    );
  });
});

describe("the heritage items' windows", () => {
  test("the Heritage Token's pages, a choice cancelled and then redeemed", async () => {
    const { pat, carried, use, press } = await town();
    const token = carried('heritage token');
    use(token);
    press(pat, 4); // the third choice
    press(pat, 2); // CANCEL: back to the pages
    press(pat, 4);
    press(pat, 1); // OKAY
    assert.equal(token.exists, false);
  });

  test("a decoration's deed asks which way it faces", async () => {
    const { pat, carried, use, press, settle } = await town();
    use(carried('stone statue deed'));
    press(pat, 2); // East
    await settle();
    assert.ok(pat.targetRequest, 'then where');
  });

  test('the Tapestry of Sosaria, and the music box with its songs over two pages', async () => {
    const { pat, carried, use, press, s } = await town();
    use(carried('tapestry of sosaria'));
    const box = carried('dawns music box');
    box.set(
      'tracks',
      TRACKS.slice(0, 12).map(([music]) => music),
    );
    use(box);
    press(pat, 2); // the first song
    assert.ok(s.packets(pat, 0x6d).length > 0, 'it plays');
    use(box);
    press(pat, 13); // Stop Song
  });
});

describe("the holiday gifts' windows", () => {
  test('a holiday token, the candlelit sign and the Special Edition', async () => {
    const { pat, carried, use, press, service, being } = await town();
    const gifts = service<{ give(who: Being, year: number): boolean }>('holiday-gifts');
    assert.ok(gifts.give(being(pat), 2018));
    const token = being(pat)
      .pack!.contents()
      .find((one) => one.kind === 'holiday gift token 2018')!;
    use(token);
    withLuck(0.5, () => press(pat, 1));
    assert.equal(token.exists, false);
    const sign = carried('candlelit holiday sign');
    sign.set('greeting', 1);
    use(sign);
    use(carried('town cryer special edition'));
  });

  test('the power scroll book: its scrolls by skill and level, one taken out, and empty', async () => {
    const { pat, inHouse, use, press } = await town();
    const book = inHouse('power scroll book');
    book.set('lockedDown', pat.serial);
    book.set('scrolls', [
      { skill: 'Magery', value: 120 },
      { skill: 'Magery', value: 115 },
      { skill: 'Archery', value: 110 },
      { skill: 'Magery', value: 120 },
    ]);
    use(book);
    press(pat, 3); // Magery 120
    assert.equal((book.data['scrolls'] as unknown[]).length, 3);
    press(pat, 0);
    book.set('scrolls', []);
    use(book);
  });
});

describe("the Myrmidex Threat's windows", () => {
  test('a change of allegiance asked, and agreed', async () => {
    const { pat, inHouse, press, service, being } = await town();
    const idol = inHouse('allegiance idol');
    idol.set('side', 'myrmidex');
    being(pat).save('myrmidexAllegiance', {
      side: 'eodonians',
      at: Date.now() - 3 * 3600 * 1000,
      mayQuest: false,
    });
    const threat = service<{
      useIdol(idol: Thing, by: Being): void;
      sideOf(who: Being): string | undefined;
    }>('myrmidex-threat');
    threat.useIdol(idol, being(pat));
    press(pat, 1);
    assert.equal(threat.sideOf(being(pat)), 'myrmidex');
  });

  test('the Atlas of Eodon, the reward title token, the moonstone crystal, the wall map and the Card of Semidar', async () => {
    const { pat, carried, inHouse, use, press } = await town();
    use(carried('unabridged atlas of eodon'));
    const token = carried('reward title token');
    use(token);
    press(pat, 3);
    assert.equal(token.exists, false);
    const crystal = inHouse('moonstone crystal');
    crystal.set('lockedDown', pat.serial);
    use(crystal);
    press(pat, 0);
    use(inHouse('eodonian wall map'));
    const card = carried('card of semidar');
    card.set('card', 2);
    use(card);
  });
});

describe("the anniversary gifts' windows", () => {
  test("the copper ship relief's facing", async () => {
    const { pat, carried, use, press, settle } = await town();
    use(carried('copper ship relief deed'));
    press(pat, 1); // South
    await settle();
    assert.ok(pat.targetRequest, 'then where');
  });

  test('the 19th and 20th tokens, and the crystal furniture asked first', async () => {
    const { pat, carried, use, press } = await town();
    use(carried('nineteenth anniversary gift token'));
    press(pat, 0);
    const twentieth = carried('twentieth anniversary gift token');
    use(twentieth);
    press(pat, 7); // the power scroll book
    assert.equal(twentieth.exists, false);
    const crystal = carried('crystal token');
    use(crystal);
    press(pat, 2); // CANCEL
    use(crystal);
    press(pat, 1); // OK
    assert.equal(crystal.exists, false);
  });

  test("the 16th's plant deed", async () => {
    const { pat, carried, use, press, settle, being } = await town();
    const deed = carried('sixteenth anniversary plant deed');
    use(deed);
    press(pat, 4); // the japanese maple, east
    await settle();
    assert.equal(deed.exists, false);
    assert.ok(
      being(pat)
        .pack!.contents()
        .some((one) => one.kind === 'japanese maple'),
    );
  });

  test('the scrolls of alacrity and of transcendence books, one taken out of each', async () => {
    const { pat, inHouse, use, press } = await town();
    const alacrity = inHouse('scrolls of alacrity book');
    alacrity.set('lockedDown', pat.serial);
    alacrity.set('scrolls', [{ skill: 'Magery' }, { skill: 'Archery' }, { skill: 'Magery' }]);
    use(alacrity);
    press(pat, 1);
    assert.equal((alacrity.data['scrolls'] as unknown[]).length, 2);
    press(pat, 0);
    const transcendence = inHouse('scrolls of transcendence book', 40, 41);
    transcendence.set('lockedDown', pat.serial);
    transcendence.set('scrolls', [
      { skill: 'Magery', value: 0.5 },
      { skill: 'Magery', value: 1 },
    ]);
    use(transcendence);
    press(pat, 2);
  });
});

describe("the aquariums' windows", () => {
  test('a wall mounted aquarium faces south or east; what is in it, taken out by its owner and seen by another', async () => {
    const { s, pat, carried, press, settle, service, being } = await town();
    const tanks = service<{
      useDeed(deed: Thing, by: Being): void;
      examine(piece: Thing, by: Being): void;
      receive(piece: Thing, given: Thing, by: Being): boolean;
    }>('aquariums');
    tanks.useDeed(carried('wall mounted aquarium deed'), being(pat));
    press(pat, 1); // South
    await settle();
    s.pick(pat, { x: 40, y: 39 });
    const head = [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .find((one) => one.data['aquarium'] !== undefined);
    assert.ok(head, 'the tank stands');
    tanks.examine(head, being(pat));
    press(pat, 0);
    const bowl = carried('fish bowl');
    bowl.set('fish', { kind: 'minoc blue fish', graphic: 0x3afe, hue: 0 });
    tanks.receive(head, bowl, being(pat));
    tanks.receive(head, carried('fish bones'), being(pat));
    tanks.examine(head, being(pat));
    press(pat, 1); // Remove the fish
    const stranger = s.person(2, 'Stranger', 41, 40);
    s.world.relocate(stranger, { x: 41, y: 40, z: pat.z });
    tanks.examine(head, being(stranger));
  });
});
