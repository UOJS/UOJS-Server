import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { SIGN, buildMultiFiles, testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * The windows of player housing (housing/houses.ts, addons.ts and
 * addons-items.ts), shown and answered as the client would: the house's
 * sign as the game draws it, before Age of Shadows (three pages the client
 * turns, and its lists as windows of their own) and from it (five pages and
 * the lists the server draws, what may not be done greyed); the sign types;
 * Set Access in the house look; the placement tool, its houses and the
 * confirmations; a ballot box; and an add-on's facing. Each is held to its
 * golden (goldens/windows/house-windows.txt).
 */

recordWindows('house-windows');

const CHEST = 0x0e42;
const GOLD = 0x0eed;

/** The test map with a stone-and-plaster house centred at 40, 40, placed from a deed by its owner, in an era. */
async function town(era?: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const multis = buildMultiFiles();
  s.world.multis = MultiData.parse(multis.index, multis.data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.world.traits = ((traits) => (graphic: number) =>
    graphic === CHEST ? { layer: 0, container: true, stackable: false } : traits(graphic))(
    s.world.traits.bind(s.world),
  );
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const sign = [...s.world.items.all()].find(
    (item) => item.itemId === SIGN && item.place.kind === 'world',
  )!;
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  /** The last window someone was sent, as the client reads it. */
  const sent = (who: Mobile) => {
    const packet = [...s.packets(who, 0xb0), ...s.packets(who, 0xdd)].at(-1);
    assert.ok(packet, `${who.name} has been sent no window`);
    return readGump(packet);
  };
  /** Presses a button of the window someone has open last, with boxes ticked (by the client's numbers). */
  const press = (who: Mobile, button: number, switches: number[] = []): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    answerGump(who, serial, open.typeId, { button, switches, text: new Map() });
  };
  /** Types a line into the speech bar someone has been asked to type into; nothing for Escape. */
  const type = (who: Mobile, text?: string): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} has not been asked to type anything`);
    answerPrompt(who, who.serial, asked.id, text !== undefined, text ?? '');
  };
  /** Uses the sign, from the step below it (it is two north of the door's row, at 42, 43). */
  const useSign = (who: Mobile): void => {
    s.world.relocate(who, { map: 0, x: 42, y: 44, z: 0 });
    s.scripts.use(who, sign);
  };
  const data = () =>
    s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as {
      coOwners: number[];
      friends: number[];
      bans: number[];
      access: number[];
      public: boolean;
    };
  const store = (change: Record<string, unknown>): void =>
    s.world.setScriptData('houses', `house:${house.serial}`, { ...data(), ...change });
  return { s, owner, house, sign, settle, sent, press, type, useSign, data, store };
}

describe('the house sign before Age of Shadows', () => {
  test('a stranger sees the sign and its name alone; to a friend its three pages, as the game numbers them', async () => {
    const { s, owner, sent, useSign, press } = await town();
    const stranger = s.person(3, 'Stranger', 42, 47);
    useSign(stranger);
    assert.match(sent(stranger).layout, /\{ gumppic 130 0 100 \}/, "the sign's picture");
    assert.ok(sent(stranger).lines.includes('An Unnamed'), "the house's name across it");
    assert.match(s.told(stranger).at(-1) ?? '', /An Unnamed House, owned by Owner/);
    useSign(owner);
    assert.equal(s.clilocs(owner).at(-1), 501293, 'Welcome back to the house, friend!');
    const { layout, lines } = sent(owner);
    for (const page of [1, 2, 3]) assert.match(layout, new RegExp(`\\{ page ${page} \\}`));
    assert.match(layout, /\{ button 260 390 4005 4007 1 0 0 \}/, 'EXIT, the client’s close');
    assert.match(layout, /\{ button 20 180 2714 2715 1 0 15 \}/, 'Demolish, 15');
    assert.ok(lines.includes('Owner') && !lines.some((line) => line.startsWith('This house is')));
    press(owner, 0);
    assert.equal(owner.gumps.size, 0, 'EXIT closes it');
  });

  test('a friend added, read, ticked and removed; the co-owners only the owner may change, and the game says so', async () => {
    const { s, owner, sent, useSign, press, data } = await town();
    const friend = s.person(2, 'Friend', 41, 47);
    useSign(owner);
    press(owner, 7); // Add a Friend
    assert.equal(s.clilocs(owner).at(-1), 501317);
    s.pick(owner, friend);
    assert.equal(s.clilocs(owner).at(-1), 501337, 'You have been made a friend of this house');
    assert.deepEqual(data().friends, [friend.serial]);
    // The friends of the house shown after; Return to the previous menu (the client's close) goes back to the sign.
    assert.ok(sent(owner).lines.includes('Friend'));
    assert.match(sent(owner).layout, / 1011273 /, 'Friends of the house');
    press(owner, 0);
    assert.match(sent(owner).layout, /\{ gumppic 130 0 100 \}/, 'the sign again');
    // A friend may not add a co-owner, nor clear the friends.
    useSign(friend);
    press(friend, 3); // Add a Co-Owner
    assert.equal(s.clilocs(friend).at(-1), 501327, 'Only the house owner may add Co-owners.');
    useSign(friend);
    press(friend, 9); // Clear Friend List
    assert.equal(s.clilocs(friend).at(-1), 501319);
    assert.deepEqual(data().friends, [friend.serial]);
    // Ticked and removed: none left, so back to the sign.
    useSign(owner);
    press(owner, 8); // Remove a Friend
    // Each box is numbered by its name's place in the list, from 0, as the game numbers them.
    assert.match(sent(owner).layout, /\{ checkbox 34 52 210 211 0 0 \}/);
    press(owner, 1); // Remove now!, nothing ticked: back to the sign, nobody removed
    assert.deepEqual(data().friends, [friend.serial]);
    press(owner, 8);
    press(owner, 1, [0]); // the first ticked
    assert.equal(s.clilocs(owner).at(-1), 501298);
    assert.deepEqual(data().friends, []);
    assert.match(sent(owner).layout, /\{ gumppic 130 0 100 \}/, 'back at the sign');
    // The co-owners cleared, and the bans read.
    press(owner, 5); // Clear Co-Owner List
    assert.equal(s.clilocs(owner).at(-1), 501333);
    press(owner, 12); // View Ban List
    assert.match(sent(owner).layout, / 1011271 /, 'Enemies of the house');
  });

  test('the locks changed, made public, a sign type chosen, renamed, and pulled down', async () => {
    const { s, owner, sign, sent, useSign, press, type, data, settle } = await town();
    useSign(owner);
    press(owner, 16); // Change the house locks
    assert.equal(s.clilocs(owner).at(-1), 501306);
    press(owner, 17); // Declare this building to be public
    assert.equal(s.clilocs(owner).at(-1), 501886);
    assert.equal(data().public, true);
    useSign(owner);
    const { layout } = sent(owner);
    assert.match(layout, /\{ button 20 210 2714 2715 0 4 0 \}/, 'Change the sign type: page 4');
    // Pages 4 and 5: 24 shop signs and 29 guild signs, each a round button numbered from 1, and Okay that is fine. (18).
    assert.match(layout, /\{ radio 53 137 210 211 0 1 \}\{ tilepic 60 130 2980 \}/);
    assert.match(
      layout,
      /\{ page 5 \}\{ radio 53 137 210 211 0 25 \}\{ tilepic 60 130 3028 \}/,
      'the first guild sign, 25',
    );
    assert.match(
      layout,
      /\{ radio 303 242 210 211 0 53 \}\{ tilepic 310 235 3084 \}/,
      'the last, 53',
    );
    assert.equal(layout.match(/ 1011277 /g)?.length, 2, 'Okay that is fine. on each');
    assert.equal(layout.match(/\{ button 350 340 4005 4007 1 0 18 \}/g)?.length, 2);
    assert.doesNotMatch(layout, /This house is/);
    press(owner, 18, [2]); // the second sign type
    assert.equal(s.world.items.get(sign.serial)?.itemId, 0x0ba6);
    useSign(owner);
    press(owner, 1); // Change this house's name!
    assert.equal(s.clilocs(owner).at(-1), 501302, 'What dost thou wish the sign to say?');
    type(owner, 'Rose Cottage');
    assert.equal(s.told(owner).at(-1), 'Sign changed.');
    assert.equal([...s.world.houses.values()][0]?.name, 'Rose Cottage');
    press(owner, 15); // Demolish the house and get a deed back
    await settle();
    press(owner, 1); // OKAY
    await settle();
    assert.equal(s.world.houses.size, 0);
  });
});

describe('the house sign from Age of Shadows', () => {
  test('its five pages, each drawn by the server; what a friend may not do is greyed, with no button', async () => {
    const { s, owner, sent, useSign, press, store } = await town('aos');
    const friend = s.person(2, 'Friend', 41, 47);
    store({ friends: [friend.serial] });
    useSign(owner);
    assert.ok(
      !sent(owner).lines.some((line) => line.startsWith('This house is')),
      'no line of its condition, as the game has none',
    );
    for (const tab of [17, 32, 47, 62]) press(owner, tab);
    assert.match(sent(owner).layout, /\{ button 10 130 4005 4007 1 0 7 \}/, 'Demolish House, 7');
    useSign(friend);
    press(friend, 17); // SECURITY
    const { layout } = sent(friend);
    assert.doesNotMatch(layout, / 1 0 19 \}/, 'no Add a Co-Owner');
    assert.match(layout, /\{ xmfhtmlgumpcolor 45 150 240 20 1011267 0 0 16912 \}/, 'greyed');
    assert.match(layout, / 1 0 64 \}/, 'View Friends List');
    press(friend, 47); // CUSTOMIZE
    assert.doesNotMatch(sent(friend).layout, / 1 0 111 \}/, 'no Rename House: for co-owners');
  });

  test("its storage page: what the moving crate holds, and the house's vendors of the most it may have", async () => {
    const { s, owner, house, sent, useSign, press } = await town('aos');
    const houses = s.world.services.get('houses') as unknown as {
      dropInCrate(house: number, thing: Thing): void;
      storageLeft(house: number): number;
    };
    /** What the storage page says beside one of its lines, by the client's words for it. */
    const said = (cliloc: number): string | undefined => {
      useSign(owner);
      press(owner, 32); // STORAGE
      const { layout, lines } = sent(owner);
      const at = new RegExp(String.raw`${cliloc} 0 0 32767 \}\{ text 310 \d+ 1153 (\d+) \}`).exec(
        layout,
      );
      return at ? lines[Number(at[1])] : undefined;
    };
    assert.equal(said(1060685), '0', 'Used by Moving Crate: nothing');
    assert.equal(
      said(1062391),
      '0 / 10',
      'Vendor Count: none of the ten a house of its kind may have',
    );
    const left = houses.storageLeft(house.serial);
    // Two things packed: in a packing box, which is not counted.
    for (const graphic of [0x170b, 0x1f03])
      houses.dropInCrate(house.serial, s.scripts.thing(s.give(owner, graphic)));
    assert.equal(said(1060685), '2', 'Used by Moving Crate');
    assert.equal(houses.storageLeft(house.serial), left - 2, 'counted against its storage');
    assert.equal(said(1060689), String(left - 2), 'Available Storage');
  });

  test('a friend added from the Security page, read, removed by name; access granted and revoked; made public, and a sign type', async () => {
    const { s, owner, sign, sent, useSign, press, type, data } = await town('aos');
    const friend = s.person(2, 'Friend', 41, 47);
    const guest = s.person(3, 'Guest', 42, 47);
    useSign(owner);
    press(owner, 17); // SECURITY
    press(owner, 79); // Add a Friend
    s.pick(owner, friend);
    assert.deepEqual(data().friends, [friend.serial]);
    assert.match(sent(owner).layout, / 1060731 /, 'FRIENDS LIST');
    assert.ok(sent(owner).lines.includes('* Friend'));
    press(owner, 17); // SECURITY
    press(owner, 94); // Remove a Friend
    press(owner, 12); // the first
    assert.equal(s.clilocs(owner).at(-1), 501298);
    assert.deepEqual(data().friends, []);
    assert.match(
      sent(owner).layout,
      / 1 0 199 \}/,
      'none left: the Security page, Change to Public',
    );
    press(owner, 31); // Grant Access
    assert.equal(s.clilocs(owner).at(-1), 1060711);
    s.pick(owner, guest);
    assert.deepEqual(data().access, [guest.serial]);
    press(owner, 46); // Revoke Access
    press(owner, 14); // the first
    assert.equal(s.clilocs(owner).at(-1), 1050051);
    assert.deepEqual(data().access, []);
    press(owner, 199); // Change to Public
    assert.equal(data().public, true);
    assert.match(sent(owner).layout, / 1 0 1 \}/, 'Banish, now it is public');
    press(owner, 139); // Clear Ban List
    assert.equal(s.clilocs(owner).at(-1), 1060754);
    press(owner, 47); // CUSTOMIZE
    press(owner, 51); // Change House Sign: a page of the sign's own, 18 to a page before Mondain's Legacy
    assert.match(
      sent(owner).layout,
      /\{ button 150 130 4005 4007 1 0 40 \}\{ tilepic 170 130 2984 \}/,
    );
    assert.match(sent(owner).layout, /\{ button 10 360 4005 4007 0 2 0 \}/, 'to the next page');
    press(owner, 40); // the third sign type, 1 + 15 x 2 + 9
    assert.equal(s.world.items.get(sign.serial)?.itemId, 0x0ba8);
    assert.match(sent(owner).layout, / 1060765 /, 'the Customize page again');
    press(owner, 111); // Rename House
    assert.equal(s.clilocs(owner).at(-1), 501302);
    type(owner);
    press(owner, 62); // OWNERSHIP
  });

  test("a secure container's Set Access, and a runebook's, in the house look", async () => {
    const { s, owner, sent, press } = await town('aos');
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const chest = s.world.items.create(CHEST, { kind: 'world', map: 0, x: 39, y: 39, z: 0 });
    s.say(owner, 'I wish to secure this');
    s.pick(owner, chest);
    assert.match(sent(owner).layout, / 1061276 /, 'SET ACCESS');
    assert.ok(sent(owner).lines.includes('Owner'), "the house's owner");
    press(owner, 1); // Owner Only, as it is
    assert.equal(s.clilocs(owner).at(-1), 1061281, 'Access level unchanged.');
    s.say(owner, 'I wish to secure this');
    s.pick(owner, chest);
    assert.equal(s.clilocs(owner).at(-1), 1010550, 'already secure');
    // A runebook locked down: its Set Access from its menu, Co-Owners in force at first.
    const book = s.scripts.createItem('runebook', { kind: 'world', map: 0, x: 41, y: 39, z: 0 })!;
    s.say(owner, 'I wish to lock this down');
    s.pick(owner, book);
    const houses = s.world.services.get('houses') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const [entry] = houses.thingMenu(s.scripts.being(owner), s.scripts.thing(book));
    assert.equal(entry?.cliloc, 6203, 'Set Access');
    entry!.run();
    assert.match(sent(owner).layout, /\{ button 10 90 4006 4007 1 0 2 \}/, 'Co-Owners lit');
    press(owner, 3); // Friends
    assert.equal(s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    assert.equal(s.scripts.thing(book).data['access'], 'friend');
  });

  test('the placement tool: its kinds, its houses at their prices, the confirmation; then pulled down from the sign for the price back', async () => {
    const { s, settle, sent, press } = await town('aos');
    const builder = s.person(5, 'Builder', 60, 46);
    s.scripts.engine.showBankBox(s.scripts.being(builder)).add(GOLD, 60000);
    const tool = s.scripts.being(builder).give('house placement tool', 1)!;
    s.scripts.use(builder, s.world.items.get(tool.serial)!);
    press(builder, 1); // Classic Houses
    assert.ok(sent(builder).lines.includes('Bank Balance: 60,000'));
    assert.ok(sent(builder).lines.includes('stone-and-plaster house'));
    press(builder, 1); // the first: stone-and-plaster
    s.pick(builder, { x: 60, y: 44 });
    await settle();
    assert.equal(s.clilocs(builder).at(-1), 1011576, 'This is a valid location.');
    press(builder, 1); // OKAY
    await settle();
    const built = [...s.world.houses.values()].find((one) => one.owner === builder.serial);
    assert.ok(built, 'placed');
    s.world.relocate(builder, { map: 0, x: 62, y: 44, z: 0 });
    const sign = s.scripts.engine.fittingsOf(built.serial).find((one) => one.graphic === SIGN)!;
    s.scripts.use(builder, s.world.items.get(sign.serial)!);
    press(builder, 62); // OWNERSHIP
    press(builder, 7); // Demolish House
    await settle();
    press(builder, 1); // OKAY
    await settle();
    assert.equal(s.world.houses.has(built.serial), false);
    assert.equal(s.clilocs(builder).at(-1), 1060397, 'its price into the bank');
  });
});

describe('add-ons', () => {
  test('a ballot box: its owner changes its topic line by line in the speech bar; a vote cast', async () => {
    const { s, owner, sent, press, type } = await town();
    const deed = s.scripts.being(owner).give('ballot box deed', 1)!;
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 41, y: 39 });
    const box = [...s.world.items.all()].find((one) => one.data?.kind === 'ballot box')!;
    assert.ok(box?.fixed);
    s.world.relocate(owner, { map: 0, x: 41, y: 40, z: 0 });
    s.scripts.use(owner, box);
    assert.ok(sent(owner).lines.includes('There is no topic.'));
    press(owner, 4); // Change topic
    assert.equal(s.clilocs(owner).at(-1), 500370);
    type(owner, 'Shall the well be dug deeper?');
    assert.equal(s.clilocs(owner).at(-1), 500377, 'Next line or ESC to finish:');
    type(owner);
    assert.equal(s.clilocs(owner).at(-1), 500376, 'Ballot entry complete.');
    assert.ok(sent(owner).lines.includes('Shall the well be dug deeper?'));
    press(owner, 1); // Aye
    assert.equal(s.clilocs(owner).at(-1), 500373);
  });

  test('a deed that may face more than one way asks which, in the facing picker, before it is aimed', async () => {
    const { s, owner, sent, press } = await town('hs');
    s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const deed = s.scripts.being(owner).give('honesty virtue tile deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    assert.ok(sent(owner).lines.includes('Which way should it face?'));
    assert.ok(sent(owner).lines.includes('West') && sent(owner).lines.includes('North'));
    press(owner, 2); // North
    assert.ok(owner.targetRequest, 'then aimed');
  });
});
