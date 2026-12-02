import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, SIZE, testTerrain } from './support/terrain.ts';

const MAGERY = 25;
const TACTICS = 27;
const BRACELET_LAYER = 14;

/**
 * The test map (and a wide Trammel beside it, for a crystal portal's banks) with Pat's
 * stone-and-plaster house at 40, 40 (inside 39..41 by 39..41), in an era. Characters are on
 * accounts of their own unless `accounts` says otherwise.
 */
async function home(era: EraKey, accounts: Record<number, string> = {}) {
  const s = scene([
    { id: 0, name: 'Felucca', fileIndex: 0, width: SIZE, height: SIZE },
    { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
  ]);
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => accounts[serial] ?? `account${serial}`,
      accountCreated: () => Date.now() - 400 * 86_400_000,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 40, 46);
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const thing = (serial: number): Thing => s.scripts.thing(s.world.items.get(serial)!);
  /** The reply buttons of the last window someone was shown, in the order they were laid out, and its text boxes. */
  const replies = (mobile: Mobile): number[] => {
    const layout =
      s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ??
      '';
    return [...layout.matchAll(/\{ button (?:\S+ ){4}1 0 (\d+) \}/g)].map((m) => Number(m[1]));
  };
  const layoutOf = (mobile: Mobile): string =>
    s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
  /** Presses the nth reply button (from 0) of the last window, typing into its first text box if text is said. */
  const press = (mobile: Mobile, nth: number, text?: string): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    const id = replies(mobile)[nth];
    assert.ok(id !== undefined, `a ${nth}th button`);
    answerGump(mobile, serial, open.typeId, {
      button: id,
      switches: [],
      text: new Map(text === undefined ? [] : [[1, text]]),
    });
  };
  const use = (mobile: Mobile, made: Thing): void =>
    void s.scripts.use(mobile, s.world.items.get(made.serial)!);
  return { s, pat, floor, being, thing, replies, layoutOf, press, use };
}

describe("veterans' reward items", () => {
  test('a red soulstone takes a skill set to lower, refuses another account, and gives it back to a character of its own, room made from skills set to lower', async () => {
    const { s, being, press, use, layoutOf } = await home('ml', { 2: 'kin', 4: 'kin' });
    // Leaving the game lingers nowhere here, so anywhere is a safe place to use a soulstone.
    s.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    const kim = s.person(2, 'Kim', 30, 30, { [MAGERY]: 80 });
    kim.skillLocks[MAGERY] = 1;
    const stone = being(kim).give('red soulstone', 1)!;
    assert.equal(stone.data['blessed'], true);
    use(kim, stone);
    assert.ok(layoutOf(kim).includes('1061087'), 'Which skill do you wish to transfer?');
    press(kim, 1); // Magery, after Cancel
    assert.ok(layoutOf(kim).includes('1070720'), 'asked to be sure');
    press(kim, 0);
    assert.equal(being(kim).baseSkill('Magery'), 0);
    assert.deepEqual(
      [stone.data['skill'], stone.data['skillValue'], stone.graphic, stone.data['account']],
      ['Magery', 80, 0x32f4, 'kin'],
    );
    assert.ok(s.clilocs(kim).includes(1070712));
    // Another account's character may not use it.
    const lee = s.person(3, 'Lee', 31, 30);
    stone.place({ map: 0, x: 31, y: 31, z: 0 });
    use(lee, stone);
    assert.equal(s.clilocs(lee).at(-1), 1070714);
    // Sam, of Kim's account, at his cap, with Magery set to lower: it will not go in.
    const sam = s.person(4, 'Sam', 31, 30, {
      [TACTICS]: 100,
      40: 100,
      43: 100,
      1: 100,
      17: 100,
      26: 100,
      5: 100,
    });
    sam.skillLocks[MAGERY] = 1;
    use(sam, stone);
    press(sam, 0); // retrieve
    assert.ok(layoutOf(sam).includes('1070716'), 'unable: its lock or the cap');
    // Magery set to raise and Tactics to lower: Tactics gives the eighty points.
    sam.skillLocks[MAGERY] = 0;
    sam.skillLocks[TACTICS] = 1;
    use(sam, stone);
    press(sam, 0);
    assert.equal(being(sam).baseSkill('Magery'), 80);
    assert.equal(being(sam).baseSkill('Tactics'), 20);
    assert.equal(stone.data['skillValue'], 0);
    assert.equal(stone.graphic, 0x32f3);
    assert.ok(s.clilocs(sam).includes(1070713));
    // Not within two minutes of a fight.
    being(sam).quarrels.aggressed.set(lee.serial, {
      at: s.scripts.engine.now(),
    } as never);
    use(sam, stone);
    assert.equal(s.clilocs(sam).at(-1), 1070727);
  });

  test('a commodity deed is filled and redeemed in a commodity deed box only once the box is secured', async () => {
    const { s, pat, being, thing, use } = await home('ml');
    const box = being(pat).give('commodity deed box', 1)!;
    box.place({ map: 0, x: 39, y: 39, z: 0 });
    const deed = box.add('commodity deed', 1)!;
    const ingots = box.add(0x1bf2, 1)!;
    const ingotsIn = (): number =>
      box
        .contents()
        .filter((one) => one.graphic === 0x1bf2)
        .reduce((sum, one) => sum + one.amount, 0);
    use(pat, deed);
    assert.equal(s.clilocs(pat).at(-1), 1080525, 'must be secured');
    box.set('secure', 'owner');
    use(pat, deed);
    assert.equal(s.clilocs(pat).at(-1), 1047029);
    s.pick(pat, s.world.items.get(ingots.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1047030, 'filled');
    assert.equal(ingots.exists, false);
    assert.equal(ingotsIn(), 0);
    use(pat, thing(deed.serial));
    assert.equal(s.clilocs(pat).at(-1), 1047031, 'redeemed into the box');
    assert.equal(ingotsIn(), 1);
    // Outside the box and the bank, from Mondain's Legacy: 1080526.
    const loose = being(pat).give('commodity deed', 1)!;
    use(pat, loose);
    assert.equal(s.clilocs(pat).at(-1), 1080526);
  });

  test("a crystal portal, locked down, takes whoever says a bank's or a moongate's name there, by its era and the rules of travel; the corrupted one to dungeons", async () => {
    const { s, pat, being, floor, use, layoutOf } = await home('sa');
    const portal = being(pat).give('crystal portal', 1)!;
    portal.place({ map: 0, x: 41, y: 41, z: floor(41, 41) });
    s.say(pat, 'britain mint');
    assert.equal(pat.map, 0, 'not locked down: nothing');
    assert.ok(s.told(pat).includes('This must be locked down in a house to use!'));
    portal.set('lockedDown', pat.serial);
    use(pat, portal);
    assert.ok(layoutOf(pat).includes('1113946'), 'its instructions');
    const service = s.world.services.get('veteran-reward-items') as unknown as {
      destination(kind: string, words: string): unknown;
    };
    assert.deepEqual(service.destination('crystal portal', 'fel moonglow moongate'), {
      map: 0,
      x: 4467,
      y: 1283,
      z: 5,
    });
    assert.equal(
      service.destination('crystal portal', 'eodon moongate'),
      undefined,
      'not before Time of Legends',
    );
    assert.equal(
      service.destination('crystal portal', 'luna mint'),
      undefined,
      'Malas is not open here',
    );
    assert.equal(service.destination('crystal portal', 'hello there'), undefined);
    // A criminal may not.
    being(pat).setCriminal(true);
    s.say(pat, 'britain mint');
    assert.equal(pat.map, 0);
    assert.equal(s.clilocs(pat).at(-1), 1005561);
    being(pat).setCriminal(false);
    s.say(pat, 'britain mint');
    assert.deepEqual([pat.map, pat.x, pat.y], [1, 1434, 1699], "Britain's bank on Trammel");
    // Another may not use it at the owner's level.
    s.world.relocate(pat, { map: 0, x: 40, y: 40, z: floor(40, 40) });
    const kim = s.person(2, 'Kim', 41, 40);
    s.say(kim, 'britain mint');
    assert.equal(kim.map, 0);
    assert.equal(s.clilocs(kim).at(-1), 503301);
    // The corrupted portal, of High Seas: a dungeon's name.
    assert.equal(
      service.destination('corrupted crystal portal', 'fel dungeon blackthorn'),
      undefined,
      "Blackthorn's dungeon is High Seas'",
    );
    s.world.setEra('hs', { by: 'a test', backup: null });
    assert.deepEqual(service.destination('corrupted crystal portal', 'fel dungeon blackthorn'), {
      map: 0,
      x: 1520,
      y: 1418,
      z: 15,
    });
    assert.deepEqual(service.destination('corrupted crystal portal', 'dungeon shame'), {
      map: 1,
      x: 511,
      y: 1565,
      z: 0,
    });
    assert.equal(service.destination('corrupted crystal portal', 'fel dungeon doom'), undefined);
  });

  test('a greater bracelet binds with another wearer who agrees, and carries its wearer to them for a charge of powder', async () => {
    const { s, being, press, layoutOf } = await home('hs');
    const kim = s.person(2, 'Kim', 20, 20);
    const lee = s.person(3, 'Lee', 50, 50);
    const mine = being(kim).give('greater bracelet of binding', 1)!;
    const theirs = being(lee).give('greater bracelet of binding', 1)!;
    assert.equal(mine.hue, 2575);
    s.scripts.use(kim, s.world.items.get(mine.serial)!);
    assert.equal(s.clilocs(kim).at(-1), 1151772, 'must be worn');
    being(kim).putOn(mine, BRACELET_LAYER);
    being(lee).putOn(theirs, BRACELET_LAYER);
    s.scripts.use(kim, s.world.items.get(mine.serial)!);
    assert.ok(layoutOf(kim).includes('1151769'));
    press(kim, 0); // the first empty place
    s.pick(kim, lee);
    assert.ok(layoutOf(lee).includes('1151773'), 'Lee is asked');
    press(lee, 0); // Yes
    assert.ok(layoutOf(lee).includes('1151796'), 'and chooses where Kim goes on his');
    press(lee, 0);
    assert.equal((mine.data['friends'] as { serial: number }[])[0]!.serial, lee.serial);
    assert.equal((theirs.data['friends'] as { serial: number }[])[0]!.serial, kim.serial);
    // No charges: it glows black.
    s.scripts.use(kim, s.world.items.get(mine.serial)!);
    press(kim, 0); // go to Lee
    s.clock.advance(2100);
    assert.equal(s.clilocs(kim).at(-1), 1054005);
    // Powder charges it.
    const powder = being(kim).give('powder of translocation', 1)!;
    s.scripts.use(kim, s.world.items.get(powder.serial)!);
    s.pick(kim, s.world.items.get(mine.serial)!);
    assert.equal(mine.data['charges'], 1);
    assert.equal(powder.exists, false, 'the powder is spent');
    mine.set('charges', 5);
    s.scripts.use(kim, s.world.items.get(mine.serial)!);
    press(kim, 0);
    s.clock.advance(2100);
    assert.deepEqual([kim.x, kim.y], [50, 50], 'carried to Lee');
    assert.equal(mine.data['charges'], 4);
  });

  test('a plain bracelet of binding is bound to its twin in the same pack and, worn, carries its wearer to whoever wears the twin', async () => {
    const { s, being, use } = await home('aos');
    const kim = s.person(2, 'Kim', 20, 20);
    const lee = s.person(3, 'Lee', 50, 50);
    const one = being(kim).give('bracelet of binding', 1)!;
    const two = being(kim).give('bracelet of binding', 1)!;
    use(kim, one);
    assert.equal(s.clilocs(kim).at(-1), 1054001);
    s.pick(kim, s.world.items.get(two.serial)!);
    assert.equal(s.clilocs(kim).at(-1), 1054003);
    assert.equal(one.data['bound'], two.serial);
    two.putIn(being(lee).pack!);
    being(lee).putOn(two, BRACELET_LAYER);
    being(kim).putOn(one, BRACELET_LAYER);
    one.set('charges', 3);
    use(kim, one);
    s.clock.advance(2100);
    assert.deepEqual([kim.x, kim.y], [50, 50]);
    assert.equal(one.data['charges'], 2);
  });

  test('a statue stands through a restart once, dressed and frozen as it was', async () => {
    const { s, pat, being, press, use } = await home('ml');
    const maker = being(pat).give('jade statue maker', 1)!;
    being(pat).dress(0x1f03, 22, { hue: 0x21 }); // a robe
    use(pat, maker);
    s.pick(pat, { x: 41, y: 40 });
    press(pat, 7); // Sculpt
    const statues = (from: typeof s) =>
      from.scripts.engine.creatures().filter((one) => one.kind === 'characterstatue');
    assert.equal(statues(s).length, 1);
    assert.ok(statues(s)[0]!.passing, 'raised from its record, it is not saved');
    const again = s.restart();
    await again.scripts.load(null);
    again.clock.advance(100);
    const raised = statues(again);
    assert.equal(raised.length, 1, 'one statue, not two');
    const statue = raised[0]!;
    assert.deepEqual([statue.name, statue.x, statue.y], ['Pat', 41, 40]);
    assert.ok(
      statue.worn().some(({ thing }) => thing.graphic === 0x1f03),
      'in its robe',
    );
    assert.ok(again.world.mobiles.get(statue.serial)!.frozen, 'and frozen');
  });

  test("a statue maker leaves its user's likeness on a plinth in their house, posed and sculpted; demolished it is a deed that may restore it", async () => {
    const { s, pat, being, press, layoutOf, use } = await home('ml');
    const maker = being(pat).give('jade statue maker', 1)!;
    assert.equal(maker.hue, 0xb8f + 4);
    being(pat).dress(0x1f03, 22, { hue: 0x21 }); // a robe
    use(pat, maker);
    assert.equal(s.clilocs(pat).at(-1), 1076194);
    s.pick(pat, { x: 41, y: 40 });
    const statue = s.scripts.engine.creatures().find((one) => one.kind === 'characterstatue');

    assert.ok(statue, 'the statue stands');
    assert.deepEqual([statue.name, statue.x, statue.y, statue.hue], ['Pat', 41, 40, 0xb8f + 4]);
    assert.ok(
      statue.worn().some(({ thing }) => thing.graphic === 0x1f03 && thing.hue === 0xb8f + 4),
    );
    assert.equal(maker.exists, false);
    assert.ok(layoutOf(pat).includes('1076156'), 'the statue maker window');
    press(pat, 0); // pose, next
    assert.ok(layoutOf(pat).includes('1076209'), 'casting');
    press(pat, 4); // material, next
    assert.equal(statue.hue, 0xb8f + 4 + 1);
    press(pat, 7); // Sculpt
    const tips = s.scripts.engine.service<{
      being(who: Being): { cliloc: number; args?: string }[];
    }>('tooltips');
    assert.ok(
      tips?.being(statue).some((line) => line.cliloc === 1076202 && line.args === 'Pat'),
      'Sculpted by Pat',
    );
    // Demolished from its menu: a deed, the statue kept to restore.
    const service = s.world.services.get('veteran-reward-items') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    };
    const entry = service.menu(being(pat), statue).find((one) => one.cliloc === 6275)!;
    entry.run();
    assert.equal(statue.gone, true);
    const deed = being(pat)
      .pack!.contents()
      .find((one) => one.kind === 'character statue deed')!;
    assert.ok(deed);
    assert.deepEqual([deed.data['statueType'], deed.data['statueName']], ['jade', 'Pat']);
    // Placed again: Restore brings back the casting pose.
    use(pat, deed);
    s.pick(pat, { x: 39, y: 40 });
    assert.ok(layoutOf(pat).includes('1076193'), 'Restore');
    press(pat, 8); // Restore
    assert.ok(layoutOf(pat).includes('1076209'));
    press(pat, 7); // Sculpt
    const again = s.scripts.engine.creatures().filter((one) => one.kind === 'characterstatue');
    assert.equal(again.length, 1);
    // Gone from the world (as when it starts again), it is raised again within a minute.
    again[0]!.remove();
    s.clock.advance(61_000);
    const raised = s.scripts.engine.creatures().filter((one) => one.kind === 'characterstatue');
    assert.equal(raised.length, 1);
    assert.deepEqual([raised[0]!.x, raised[0]!.y], [39, 40]);
    // The house coming down leaves its deed, which keeps the statue.
    const house = [...s.world.houses.values()][0]!;
    s.scripts.engine
      .service<{ houseFalling(house: number): void }>('addons')
      ?.houseFalling(house.serial);
    assert.equal(raised[0]!.gone, true);
    const left = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'character statue deed',
    );
    assert.ok(left, 'its deed lies where it stood');
    assert.equal(typeof left.data?.props?.['statue'], 'number');
    // Not of another shape.
    const other = being(pat).give('marble statue maker', 1)!;
    being(pat).setBody(0xd9);
    use(pat, other);
    assert.equal(s.clilocs(pat).at(-1), 1073648);
  });

  test('a weapon engraving tool engraves a weapon ten times, and a tinker of 75 with a blue diamond replaces its tip', async () => {
    const { s, pat, being, press, use } = await home('ml');
    const tool = being(pat).give('weapon engraving tool', 1)!;
    assert.equal(tool.data['uses'], 10);
    const dagger = being(pat).give('dagger', 1)!;
    use(pat, tool);
    s.pick(pat, s.world.items.get(dagger.serial)!);
    press(pat, 0, 'For Britannia');
    assert.equal(dagger.data['engraved'], 'For Britannia');
    assert.equal(tool.data['uses'], 9);
    const tips = s.scripts.engine.service<{
      item(thing: Thing): { cliloc: number; args?: string }[];
    }>('tooltips');
    assert.ok(
      tips?.item(dagger).some((line) => line.cliloc === 1062613 && line.args === 'For Britannia'),
    );
    // Not a shirt.
    const shirt = being(pat).give(0x1517, 1)!;
    use(pat, tool);
    s.pick(pat, s.world.items.get(shirt.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1072309);
    // Spent: a tinker of 75 with a blue diamond may mend it.
    tool.set('uses', 0);
    use(pat, tool);
    assert.equal(s.clilocs(pat).at(-1), 1076163);
    being(pat).setSkill('Tinkering', 80);
    being(pat).give('blue diamond', 1);
    use(pat, tool);
    withLuck(0.1, () => press(pat, 0));
    assert.equal(tool.data['uses'], 10);
    assert.ok(s.clilocs(pat).includes(1076165));
  });

  test('the retouching tool makes an ethereal solid, and the rideable polar bear is solid until it does otherwise', async () => {
    const { s, pat, being, use } = await home('sa');
    const horse = being(pat).give('ethereal horse', 1)!;
    const tool = being(pat).give('ethereal retouching tool', 1)!;
    use(pat, tool);
    assert.equal(s.clilocs(pat).at(-1), 1113815);
    s.pick(pat, s.world.items.get(horse.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1113816);
    assert.equal(horse.data['solid'], true);
    use(pat, horse);
    s.clock.advance(3100);
    const mount = being(pat)
      .worn()
      .find(({ layer }) => layer === 25)?.thing;
    assert.equal(mount?.graphic, 0x3ea0, 'a solid horse');
    const bear = being(pat).give('rideable polar bear', 1)!;
    assert.equal(bear.data['solid'], true);
    use(pat, tool);
    s.pick(pat, s.world.items.get(bear.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1113817);
    assert.equal(bear.data['solid'], undefined);
  });

  test('Coral the Owl, locked down, cries the news to whoever asks for it; the allegiance pouch holds its banners', async () => {
    const { s, pat, being, floor } = await home('tol');
    const owl = being(pat).give('coral the owl', 1)!;
    owl.place({ map: 0, x: 41, y: 41, z: floor(41, 41) });
    s.say(pat, 'news');
    assert.ok(!s.clilocs(pat).includes(502978), 'not locked down');
    owl.set('lockedDown', pat.serial);
    s.say(pat, 'news');
    assert.ok(s.clilocs(pat).includes(1005643), 'I have no news at this time.');
    s.scripts.engine
      .service<{ add(lines: string[], seconds: number): unknown }>('town-criers')
      ?.add(['The fair is on.', 'Come one, come all.'], 3600);
    s.say(pat, 'what news?');
    assert.ok(s.clilocs(pat).includes(502978), 'Some of the latest news!');
    s.clock.advance(5000);
    assert.ok(
      [...s.packets(pat, 0x1c), ...s.packets(pat, 0xae)].some((p) =>
        p.toString('latin1').replaceAll(String.fromCharCode(0), '').includes('Come one, come all.'),
      ),
      'its lines',
    );
    const pouch = being(pat).give('allegiance pouch', 1)!;
    assert.deepEqual(
      pouch
        .contents()
        .map((one) => one.kind)
        .sort(),
      ['chaos banner', 'order banner'],
    );
    assert.equal(pouch.hue, 2958);
  });
});
