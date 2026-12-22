import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { HERITAGE_ADDON } from '../scripts/game/features/heritage-items/_data.ts';
import { TURN_GROUPS, turnOf } from '../scripts/game/housing/_decorator-turns.ts';
import type { HeritageItems } from '../scripts/game/features/heritage-items/index.ts';
import type { InteriorDecorator } from '../scripts/game/housing/interior-decorator.ts';
import architect from '../scripts/game/people/shopkeepers/architect.ts';
import { scene } from './support/scene.ts';
import { DOOR_CLOSED, FLOOR, SIGN, TEST_HOUSE, WALL, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('interior-decorator');

/**
 * The interior decorator: its window and cursor, turning, raising and
 * lowering what is locked down or secure in one's own house, the heritage
 * decorations and the pirate chest turned, Get Hue from Endless Journey, and
 * the tool's era and its seller.
 */

/** The window, as the client is told its kind. */
const WINDOW = 0x5000 + 0x7e40;
/** A plain wooden chair's four ways, and a crate's two. */
const CHAIR = 0x0b56;
const CRATE = 0x0e3d;

/** A house of floor nine tiles each way, walled round, its door on the south. */
function wideHouse(radius = 9): { index: Buffer; data: Buffer } {
  const parts: [number, number, number, number, number][] = [[1, 0, 0, 0, 0]];
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++) {
      parts.push([FLOOR, x, y, 0, 1]);
      const edge = Math.abs(x) === radius || Math.abs(y) === radius;
      if (edge && !(x === 0 && y === radius)) parts.push([WALL, x, y, 0, 1]);
    }
  parts.push([DOOR_CLOSED, 0, radius, 0, 0], [SIGN, radius, radius + 1, 0, 0]);
  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([id, x, y, z, flags], i) => {
    data.writeUInt16LE(id, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  const index = Buffer.alloc((TEST_HOUSE + 1) * 12);
  for (let i = 0; i <= TEST_HOUSE; i++) index.writeInt32LE(-1, i * 12);
  index.writeInt32LE(0, TEST_HOUSE * 12);
  index.writeInt32LE(data.length, TEST_HOUSE * 12 + 4);
  return { index, data };
}

async function world(era: EraKey = 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = wideHouse();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now(),
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 48, 50);
  const lee = s.person(2, 'Lee', 48, 51);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const thing = (serial: number): Thing => s.scripts.thing(s.world.items.get(serial)!);
  const decorator = (): InteriorDecorator =>
    s.world.services.get('interior-decorator') as unknown as InteriorDecorator;
  // Pat's house: a deed placed, before Age of Shadows; a tool from it.
  const deed =
    era === 'lbr' || era === 'td' || era === 'uor' || era === 't2a'
      ? being(pat).give('stone-and-plaster house deed', 1)!
      : undefined;
  let centre = { x: 48, y: 50 };
  if (deed) {
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 48, y: 40 });
  } else {
    being(pat).give('house placement tool', 1);
    const placed = s.scripts.engine.raiseHouse(
      being(pat),
      TEST_HOUSE,
      { map: 0, x: 48, y: 40, z: 0 },
      'a house',
    );
    assert.ok(placed);
  }
  const house = [...s.world.houses.values()][0];
  assert.ok(house, `the house stands: ${s.clilocs(pat).join(',')}`);
  centre = { x: house.x, y: house.y };
  const stand = (mobile: Mobile, x: number, y: number): void =>
    s.world.relocate(mobile, { x, y, z: s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0 });
  stand(pat, centre.x, centre.y);
  /** A thing of a kind, or a plain one of a graphic, on the ground. */
  const make = (
    what: number | string,
    at: { map: number; x: number; y: number; z: number },
  ): Thing => {
    const made =
      typeof what === 'number'
        ? s.scripts.thing(s.world.items.create(what, { kind: 'world', ...at }))
        : being(pat).give(what, 1)!;
    made.place(at);
    return made;
  };
  /** Something on the floor of the house, locked down unless said. */
  const put = (graphic: number | string, dx = 1, dy = 0, locked = true): Thing => {
    const at = { map: 0, x: centre.x + dx, y: centre.y + dy, z: 0 };
    const made = make(graphic, at);
    if (locked) {
      made.setFixed(true);
      made.set('lockedDown', pat.serial);
    }
    return made;
  };
  const tool = (): Thing => being(pat).give('interior decorator', 1)!;
  const window = (who: Mobile) =>
    [...who.gumps.entries()].find(([, open]) => open.typeId === WINDOW);
  const press = (who: Mobile, button: number): void => {
    const open = window(who);
    assert.ok(
      open,
      `the window is open: ${JSON.stringify([...who.gumps.values()].map((g) => g.typeId))} ${s.clilocs(who).slice(-3)}`,
    );
    s.answer(who, open[0], WINDOW, button);
  };
  /** Uses the tool, chooses a command, and aims it at a thing. */
  const decorate = (who: Mobile, decorating: Thing, button: number, held = tool()): void => {
    s.scripts.use(who, s.world.items.get(held.serial)!);
    press(who, button);
    s.pick(who, s.world.items.get(decorating.serial)!);
  };
  const z = (one: Thing): number =>
    s.world.items.get(one.serial)!.place.kind === 'world'
      ? (s.world.items.get(one.serial)!.place as { z: number }).z
      : NaN;
  return {
    s,
    pat,
    lee,
    being,
    thing,
    decorator,
    centre,
    stand,
    put,
    make,
    tool,
    window,
    press,
    decorate,
    z,
    house,
  };
}

describe('the tool and its era', () => {
  test('from Third Dawn, blessed, of its words; none before; the architect sells it for 10,001 and buys it for 5,000', async () => {
    const { being, pat } = await world('td');
    const one = being(pat).give('interior decorator', 1)!;
    assert.equal(one.graphic, 0x0fc1);
    assert.equal(one.data['cliloc'], 1041280);
    assert.equal(one.data['blessed'], true);
    // A shop lists it by its own words, to buy and to sell, not by its picture's (paints and brush); so too the placement tool (a spyglass).
    const { being: aosBeing, pat: aosPat } = await world('aos');
    const house = aosBeing(aosPat).give('house placement tool', 1)!;
    assert.equal(one.clientName, 'an interior decorator');
    assert.equal(house.clientName, 'a house placement tool');
    for (const thing of [one, house])
      assert.equal(aosBeing(aosPat).engine.named(thing.kind!)?.label, thing.clientName);
    const before = await world('uor');
    assert.equal(before.being(before.pat).give('interior decorator', 1), undefined);
    const sells =
      (
        architect as unknown as {
          script: { sells: { item: string; price: number; buys?: number; since?: string }[] };
        }
      ).script?.sells ??
      (
        architect as unknown as {
          sells: { item: string; price: number; buys?: number; since?: string }[];
        }
      ).sells;
    const ware = sells.find((one) => one.item === 'interior decorator');
    assert.deepEqual(
      { price: ware?.price, buys: ware?.buys, since: ware?.since },
      { price: 10001, buys: 5000, since: 'td' },
    );
  });

  test('the turns: every graphic in one group only, and each turns round to where it began', () => {
    const seen = new Set<number>();
    for (const group of TURN_GROUPS) {
      assert.ok(group.length >= 2);
      for (const graphic of group) {
        assert.ok(!seen.has(graphic), `0x${graphic.toString(16)} is in one group`);
        seen.add(graphic);
      }
      let at = group[0]!;
      for (let i = 0; i < group.length; i++) at = turnOf(at)!;
      assert.equal(at, group[0]);
    }
    assert.equal(turnOf(0x2b71), 0x3168, 'the raven helm');
    assert.equal(turnOf(0x2b72), 0x3169, 'the vulture helm');
    assert.equal(turnOf(1), undefined);
  });
});

describe('turning, raising and lowering', () => {
  test('a locked-down chair turns round its four ways', async () => {
    const { s, pat, put, decorate, thing, tool } = await world('lbr');
    const chair = put(CHAIR);
    const held = tool();
    const ways = [chair.graphic];
    for (let i = 0; i < 4; i++) {
      decorate(pat, chair, 1, held);
      ways.push(thing(chair.serial).graphic);
    }
    assert.equal(ways.at(-1), CHAIR, `round to where it began: ${ways.map((w) => w.toString(16))}`);
    assert.equal(new Set(ways).size, 4);
    assert.ok(s.clilocs(pat).includes(1073404), 'Select an object to turn.');
    const turned = s.events.filter((one) => one.type === 'house.decorated');
    assert.equal(turned.length, 4);
    assert.equal(turned[0]!.data['how'], 'turn');
  });

  test('the cursor comes again after each, and putting it away closes the window', async () => {
    const { s, pat, put, tool, press, window, thing } = await world('lbr');
    const crate = put(CRATE);
    const held = tool();
    s.scripts.use(pat, s.world.items.get(held.serial)!);
    press(pat, 1);
    s.pick(pat, s.world.items.get(crate.serial)!);
    assert.equal(thing(crate.serial).graphic, turnOf(CRATE));
    assert.ok(pat.targetRequest, 'the cursor again');
    s.pick(pat, s.world.items.get(crate.serial)!);
    assert.equal(thing(crate.serial).graphic, CRATE);
    assert.ok(window(pat), 'the window still open');
    // Put away: answered with nothing.
    const { answerTarget } = await import('../src/world/interaction.ts');
    answerTarget(pat, pat.targetRequest!.id, true, { serial: 0, x: 0, y: 0, z: 0 });
    assert.equal(window(pat), undefined, 'the window goes with the cursor');
    // Used again, the last command's cursor comes at once.
    s.scripts.use(pat, s.world.items.get(held.serial)!);
    s.pick(pat, s.world.items.get(crate.serial)!);
    assert.equal(thing(crate.serial).graphic, turnOf(CRATE));
  });

  test('up to fifteen above the floor and no higher; down to the floor and no lower', async () => {
    const { s, pat, put, decorate, z, tool } = await world('aos');
    const crate = put(CRATE);
    const held = tool();
    for (let i = 0; i < 15; i++) decorate(pat, crate, 2, held);
    assert.equal(z(crate), 15);
    decorate(pat, crate, 2, held);
    assert.equal(z(crate), 15);
    assert.equal(s.clilocs(pat).at(-1), 1042274, 'You cannot raise it up any higher.');
    for (let i = 0; i < 15; i++) decorate(pat, crate, 3, held);
    assert.equal(z(crate), 0);
    decorate(pat, crate, 3, held);
    assert.equal(z(crate), 0);
    assert.equal(s.clilocs(pat).at(-1), 1042275, 'You cannot lower it down any further.');
    assert.ok(s.clilocs(pat).includes(1073405) && s.clilocs(pat).includes(1073406));
  });

  test('a thing turns that the anniversary gifts turn through: the silver plated tome', async () => {
    const { pat, put, decorate, thing } = await world('ej');
    const tome = put('silver plated tome');
    const was = tome.graphic;
    decorate(pat, tome, 1);
    assert.notEqual(thing(tome.serial).graphic, was);
  });

  test('what is not locked down, not in the house, in a container, or not theirs; a rental contract', async () => {
    const { s, pat, lee, put, decorate, stand, centre, being, make, window } = await world('aos');
    const loose = put(CRATE, 1, 0, false);
    decorate(pat, loose, 1);
    assert.equal(s.clilocs(pat).at(-1), 1042271, 'That is not locked down.');
    const crate = put(CRATE, 2, 0);
    // In the pack.
    const carried = being(pat).give('interior decorator', 1)!;
    decorate(pat, carried, 1);
    assert.equal(s.clilocs(pat).at(-1), 1042270, 'That is not in your house.');
    // Outside the house.
    const outside = make(CRATE, { map: 0, x: centre.x + 12, y: centre.y, z: 0 });
    decorate(pat, outside, 1);
    assert.equal(s.clilocs(pat).at(-1), 1042270);
    // Somebody else's house: Lee, standing in it, is told so.
    stand(lee, centre.x, centre.y + 1);
    const leeTool = being(lee).give('interior decorator', 1)!;
    s.scripts.use(lee, s.world.items.get(leeTool.serial)!);
    assert.equal(window(lee), undefined);
    // From Endless Journey that would be Get Hue alone; in Age of Shadows the tool will not be used here.
    assert.equal(s.clilocs(lee).at(-1), 502092, 'You must be in your house to do this.');
    void crate;
    const contract = put('vendor rental contract', 3, 0);
    decorate(pat, contract, 2);
    assert.equal(s.clilocs(pat).at(-1), 1062491);
  });
});

describe('add-ons, heritage decorations and the pirate chest', () => {
  test('a heritage decoration turns its next way, its pieces the same, its facing kept', async () => {
    const { s, pat, being, centre, decorate, thing } = await world('ml');
    const heritage = s.world.services.get('heritage-items') as unknown as HeritageItems;
    const deed = being(pat).give('bone couch deed', 1)!;
    const pieces = heritage.placeAt(deed, being(pat), 0, { x: centre.x + 2, y: centre.y, z: 0 })!;
    assert.ok(pieces);
    const type = HERITAGE_ADDON.get('bone couch deed')!;
    decorate(pat, pieces[1]!, 1);
    const head = thing(pieces[0]!.serial);
    assert.equal(head.data['facing'], 1);
    assert.deepEqual(
      pieces.map((one) => thing(one.serial).graphic),
      type.facings[1]!.parts.map((part) => part.look),
    );
    const second = thing(pieces[1]!.serial);
    assert.deepEqual(
      [second.spot?.x, second.spot?.y],
      [centre.x + 2 + type.facings[1]!.parts[1]!.dx, centre.y + type.facings[1]!.parts[1]!.dy],
    );
    decorate(pat, pieces[0]!, 1);
    assert.equal(thing(pieces[0]!.serial).data['facing'], 0, 'round again');
    // One that cannot turn where it stands is told why, and stays.
    const chair = being(pat).give('standing broken chair deed', 1)!;
    const one = heritage.placeAt(chair, being(pat), 0, { x: centre.x - 3, y: centre.y, z: 0 })!;
    decorate(pat, one[0]!, 1);
    assert.equal(thing(one[0]!.serial).data['facing'], 1);
  });

  test('a heritage decoration that will not fit its next way stays as it was', async () => {
    const { s, pat, being, centre, decorate, thing, put } = await world('ml');
    const heritage = s.world.services.get('heritage-items') as unknown as HeritageItems;
    const deed = being(pat).give('bone couch deed', 1)!;
    const pieces = heritage.placeAt(deed, being(pat), 0, { x: centre.x + 2, y: centre.y, z: 0 })!;
    const type = HERITAGE_ADDON.get('bone couch deed')!;
    const blocker = type.facings[1]!.parts[1]!;
    put(CRATE, 2 + blocker.dx, blocker.dy);
    decorate(pat, pieces[0]!, 1);
    assert.equal(thing(pieces[0]!.serial).data['facing'], 0);
    assert.notEqual(s.clilocs(pat).at(-1), undefined);
    assert.equal(thing(pieces[0]!.serial).graphic, type.facings[0]!.parts[0]!.look);
  });

  test('a one-piece add-on rises and falls but does not turn; a bigger one does neither', async () => {
    const { s, pat, being, centre, decorate, z, make } = await world('aos');
    const addons = s.world.services.get('addons') as unknown as {
      adopt(pieces: Thing[], deed: string, house: number, by: Being, o: { answers: string }): void;
    };
    const at = (dx: number) => ({ map: 0, x: centre.x + dx, y: centre.y, z: 0 });
    const single = make(CRATE, at(1));
    const house = [...s.world.houses.values()][0]!.serial;
    addons.adopt([single], 'small crate deed', house, being(pat), { answers: 'test' });
    decorate(pat, single, 2);
    assert.equal(z(single), 1);
    decorate(pat, single, 1);
    assert.equal(s.clilocs(pat).at(-1), 1042273, 'You cannot turn that.');
    const a = make(CRATE, at(3));
    const b = make(CRATE, at(4));
    addons.adopt([a, b], 'large crate deed', house, being(pat), { answers: 'test' });
    decorate(pat, a, 2);
    assert.equal(z(a), 0);
    assert.equal(s.clilocs(pat).at(-1), 1042274);
  });

  test('the pirate chest turns only shut, and its treasure rises with it', async () => {
    const { s, pat, put, decorate, thing, z } = await world('ej');
    const chest = put('pirate chest');
    decorate(pat, chest, 1);
    assert.equal(thing(chest.serial).graphic, 0xa63a);
    s.world.relocate(pat, { x: chest.spot!.x - 1, y: chest.spot!.y, z: 0 });
    s.scripts.use(pat, s.world.items.get(chest.serial)!); // opened: its treasure shows
    assert.equal(thing(chest.serial).graphic, 0xa63c);
    const treasure = thing(Number(thing(chest.serial).data['treasure']));
    assert.ok(treasure.exists);
    decorate(pat, chest, 1);
    assert.equal(thing(chest.serial).graphic, 0xa63c, 'open, it does not turn');
    assert.equal(s.clilocs(pat).at(-1), 1042273);
    const before = z(treasure);
    decorate(pat, chest, 2);
    assert.equal(z(chest), 1);
    assert.equal(z(treasure), before + 1);
  });
});

describe('Get Hue, from Endless Journey', () => {
  test('a fourth button in the house; outside it Get Hue alone; a thing or a being told its colour', async () => {
    const { s, pat, lee, put, tool, press, window, stand, centre } = await world('ej');
    const crate = put(CRATE);
    s.world.items.setHue(s.world.items.get(crate.serial)!, 1153);
    const held = tool();
    s.scripts.use(pat, s.world.items.get(held.serial)!);
    press(pat, 4);
    assert.ok(s.clilocs(pat).includes(1158864), 'Select an object to get the hue.');
    s.pick(pat, s.world.items.get(crate.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1158862);
    lee.hue = 0x83ea;
    s.pick(pat, lee);
    assert.equal(s.clilocs(pat).at(-1), 1158862);
    // Outside: Get Hue only, at once.
    const { answerTarget } = await import('../src/world/interaction.ts');
    answerTarget(pat, pat.targetRequest!.id, true, { serial: 0, x: 0, y: 0, z: 0 });
    stand(pat, centre.x + 14, centre.y);
    s.scripts.use(pat, s.world.items.get(held.serial)!);
    assert.ok(window(pat));
    assert.ok(pat.targetRequest, 'a cursor at once');
    s.pick(pat, s.world.items.get(crate.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1158862);
  });

  test('before Endless Journey, no Get Hue in the window: its fourth button does nothing', async () => {
    const { s, pat, tool, window, press } = await world('tol');
    s.scripts.use(pat, s.world.items.get(tool().serial)!);
    assert.ok(window(pat));
    press(pat, 4);
    assert.ok(!s.clilocs(pat).includes(1158864));
    assert.equal(pat.targetRequest, undefined, 'no cursor handed');
  });

  test("in another's house, from Endless Journey: Get Hue alone", async () => {
    const { s, lee, stand, centre, being, make } = await world('ej');
    stand(lee, centre.x, centre.y + 1);
    const held = being(lee).give('interior decorator', 1)!;
    s.scripts.use(lee, s.world.items.get(held.serial)!);
    assert.ok(lee.targetRequest, 'the Get Hue cursor');
    const crate = make(CRATE, { map: 0, x: centre.x + 1, y: centre.y, z: 0 });
    s.pick(lee, s.world.items.get(crate.serial)!);
    assert.equal(s.clilocs(lee).at(-1), 1158862);
    assert.equal(crate.graphic, CRATE, 'not turned');
  });
});

describe('for staff', () => {
  test('decorate turns, raises and lowers a thing on the ground anywhere', async () => {
    const { decorator, centre, z, make } = await world('aos');
    const crate = make(CRATE, { map: 0, x: centre.x + 1, y: centre.y, z: 0 });
    assert.equal(decorator().decorate(crate, 'turn').ok, true);
    assert.equal(crate.graphic, turnOf(CRATE));
    assert.equal(decorator().decorate(crate, 'up').ok, true);
    assert.equal(z(crate), 1);
    assert.equal(decorator().decorate(crate, 'down').ok, true);
    assert.equal(decorator().decorate(crate, 'down').ok, false);
    const plain = make(1, { map: 0, x: centre.x + 2, y: centre.y, z: 0 });
    assert.equal(decorator().decorate(plain, 'turn').ok, false);
  });
});
