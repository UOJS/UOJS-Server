import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { moveMobile } from '../src/world/presence.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

const DAY = 86_400_000;
const SOUND = 0x54;

interface Rewards {
  rewardsOf(who: Being): { level: number; chosen: number; most: number };
}

/**
 * The test map with a stone-and-plaster house on it, centred at 40, 40 and
 * owned by Pat (inside are 39..41 by 39..41, its north wall at 38, its west at
 * 38, its door at 40, 42), and every character on an account of its own whose
 * age the test sets, in days.
 */
async function vets(era?: 'aos') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  const ages = new Map<string, number>();
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: (name) => (ages.has(name) ? Date.now() - ages.get(name)! * DAY : undefined),
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 40, 46);
  ages.set('account1', 400);
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  s.world.relocate(pat, {
    x: 40,
    y: 40,
    z: s.scripts.engine.standableZ({ map: 0, x: 40, y: 40 }) ?? 0,
  });
  const aged = (mobile: Mobile, days: number): void =>
    void ages.set(`account${mobile.serial}`, days);
  const enter = (mobile: Mobile): void =>
    s.world.events.emit('player.enter', { serial: mobile.serial, name: mobile.name });
  /** The last window someone was shown: its layout, and its buttons by number with the client's words beside each. */
  const shown = (
    mobile: Mobile,
  ): { layout: string; buttons: { id: number; cliloc: number | undefined }[] } => {
    const layout =
      s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ??
      '';
    const commands = layout.match(/\{[^}]*\}/g) ?? [];
    const buttons = commands.flatMap((command, i) => {
      const button = /^\{ button (?:\S+ ){4}1 0 (\d+) \}$/.exec(command);
      if (!button) return [];
      const words = commands
        .slice(i + 1)
        .find(
          (next) =>
            next.startsWith('{ xmfhtmlgump') ||
            next.startsWith('{ xmfhtmltok') ||
            next.startsWith('{ xmfhtmlgumpcolor'),
        );
      return [{ id: Number(button[1]), cliloc: words ? Number(words.split(' ')[6]) : undefined }];
    });
    return { layout, buttons };
  };
  const press = (mobile: Mobile, button: number): void => {
    const [serial, open] = [...mobile.gumps.entries()].at(-1)!;
    s.answer(mobile, serial, open.typeId, button);
  };
  /** Presses the button beside the client's words of a number. */
  const choose = (mobile: Mobile, cliloc: number): void => {
    const found = shown(mobile).buttons.find((button) => button.cliloc === cliloc);
    assert.ok(found, `a button for ${cliloc}`);
    press(mobile, found.id);
  };
  const carried = (mobile: Mobile, kind: string): ItemRecord | undefined => {
    const pack = s.world.items.equippedOn(mobile.serial, 21)!;
    return [...s.world.items.all()].find(
      (item) => item.data?.kind === kind && s.world.items.isWithin(item, pack),
    );
  };
  const rewards = (): Rewards => s.world.services.get('veteran-rewards') as unknown as Rewards;
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  return { s, pat, aged, enter, shown, press, choose, carried, rewards, floor };
}

describe("veterans' rewards", () => {
  test('an account a month old is offered three rewards on entering, and may hold five more skill points; a new one neither', async () => {
    const { s, aged, enter, shown, rewards } = await vets();
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 10);
    enter(kim);
    assert.equal(s.packets(kim, 0xb0).length, 0, 'nothing is offered to a new account');
    assert.equal(s.scripts.being(kim).totalSkillCap, 700);
    aged(kim, 31);
    enter(kim);
    assert.ok(shown(kim).layout.includes('1006046'), 'You have reward items available.');
    assert.deepEqual(rewards().rewardsOf(s.scripts.being(kim)), { level: 1, chosen: 0, most: 3 });
    assert.equal(s.scripts.being(kim).totalSkillCap, 705);
    // Four levels and more hold the most: 720.
    aged(kim, 400);
    enter(kim);
    assert.equal(s.scripts.being(kim).totalSkillCap, 720);
    assert.deepEqual(rewards().rewardsOf(s.scripts.being(kim)), { level: 13, chosen: 0, most: 23 });
  });

  test("a reward is chosen from its kind's page and confirmed, into the pack, blessed and of its year; the account's count goes down", async () => {
    const { s, aged, enter, shown, press, choose, carried, rewards } = await vets();
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 45);
    enter(kim);
    choose(kim, 1006044); // Ok
    const list = shown(kim).buttons.map((button) => button.cliloc);
    assert.ok(list.includes(1006019), 'the ethereal horse is offered');
    assert.ok(list.includes(1006024), 'and the crocodile statuette');
    assert.ok(!list.includes(1006048), 'not yet the banner, of the second year');
    assert.ok(!list.includes(1062692), 'nor the mini house, of Age of Shadows');
    choose(kim, 1006019);
    assert.ok(shown(kim).layout.includes('1006002'), 'asked to be sure');
    choose(kim, 1006044); // Ok
    const horse = carried(kim, 'ethereal horse');
    assert.ok(horse, 'the ethereal horse is in the pack');
    assert.equal(horse.data?.props?.['rewardYear'], 1);
    assert.equal(horse.data?.props?.['blessed'], true);
    assert.equal(rewards().rewardsOf(s.scripts.being(kim)).chosen, 1);
    assert.ok(shown(kim).layout.includes('1006046'), 'asked again, there being more to choose');
    // A cloak is of its year's colour and name.
    choose(kim, 1006044);
    choose(kim, 1006009);
    choose(kim, 1006044);
    const cloak = carried(kim, 'reward cloak')!;
    assert.deepEqual([cloak.hue, cloak.data?.props?.['cliloc']], [0x972, 1041286]);
    choose(kim, 1006044);
    choose(kim, 1006047);
    choose(kim, 1006044);
    assert.ok(carried(kim, 'special dye tub'));
    // All three chosen: no more is asked.
    const before = s.packets(kim, 0xb0).length;
    enter(kim);
    assert.equal(s.packets(kim, 0xb0).length, before);
    // Cancelling the window chooses nothing.
    aged(kim, 70);
    enter(kim);
    choose(kim, 1006044);
    choose(kim, 1006013);
    press(kim, 0);
    assert.equal(carried(kim, 'furniture dye tub'), undefined);
  });

  test("the fourth and fifth years' rewards are of Age of Shadows; a reward of a later year is not to be used on a younger account", async () => {
    const lbr = await vets();
    const kim = lbr.s.person(2, 'Kim', 30, 30);
    lbr.aged(kim, 200);
    lbr.enter(kim);
    lbr.choose(kim, 1006044);
    const before = lbr.shown(kim).buttons.map((button) => button.cliloc);
    assert.ok(before.includes(1006051), 'the third year: the ethereal llama');
    assert.ok(!before.includes(1049745), 'not the ethereal unicorn before Age of Shadows');

    const { s, aged, enter, shown, choose, carried } = await vets('aos');
    const lee = s.person(3, 'Lee', 30, 30);
    aged(lee, 200);
    enter(lee);
    choose(lee, 1006044);
    const offered = shown(lee).buttons.map((button) => button.cliloc);
    assert.ok(
      offered.includes(1049745) && offered.includes(1049741) && offered.includes(1062692),
      'the unicorn, the statuette dye tub and the mini house',
    );
    choose(lee, 1049745);
    choose(lee, 1006044);
    const unicorn = carried(lee, 'ethereal unicorn')!;
    // Handed to a character on a younger account, it will not be ridden.
    const joe = s.person(4, 'Joe', 31, 30);
    aged(joe, 70);
    s.world.items.move(unicorn, {
      kind: 'container',
      parent: s.world.items.equippedOn(joe.serial, 21)!.serial,
      x: 1,
      y: 1,
    });
    assert.notEqual(
      s.scripts.engine.forbidden('use', s.scripts.being(joe), s.scripts.thing(unicorn)),
      undefined,
      'he may not use it',
    );
    const told = s.packets(joe, 0xcc).at(-1)!;
    assert.equal(
      told.readUInt32BE(14),
      1008126,
      'Your account is not old enough to use this item.',
    );
    assert.ok(told.toString('latin1').includes('2'), 'two months to wait');
    // Old enough, he may.
    aged(joe, 130);
    assert.equal(
      s.scripts.engine.forbidden('use', s.scripts.being(joe), s.scripts.thing(unicorn)),
      undefined,
    );
  });

  test('the interval between rewards is a setting', async () => {
    const { s, aged, rewards } = await vets();
    const kim = s.person(2, 'Kim', 30, 30);
    aged(kim, 45);
    assert.equal(rewards().rewardsOf(s.scripts.being(kim)).level, 1);
    s.scripts.setSetting('system:veteran-rewards', 'interval', 10);
    assert.equal(rewards().rewardsOf(s.scripts.being(kim)).level, 4);
  });
});

describe('monster statuettes', () => {
  test("the house's owner turns one on; locked down, it cries out as someone comes within two paces, and the dye tub colours it", async () => {
    const { s, pat, choose, press, floor } = await vets('aos');
    const statuette = s.scripts.createItem('crocodile statuette', {
      kind: 'world',
      map: 0,
      x: 39,
      y: 39,
      z: floor(39, 39),
    })!;
    assert.equal(statuette.data?.props?.['blessed'], true);
    // Not in their house: they may not.
    const kim = s.person(2, 'Kim', 39, 40);
    s.scripts.use(kim, statuette);
    assert.equal(s.clilocs(kim).at(-1), 502691, 'You must be the owner to use this.');
    s.scripts.use(pat, statuette);
    assert.ok(
      s.packets(pat, 0xb0).at(-1)!.toString('latin1').includes('1011034'),
      'Activate this item',
    );
    choose(pat, 1011036); // OKAY
    assert.equal(s.clilocs(pat).at(-1), 502693, 'Remember, this only works when locked down.');
    // The dye tub colours it while it is loose.
    const tub = s.scripts.createItem('statuette dye tub', {
      kind: 'container',
      parent: s.world.items.equippedOn(pat.serial, 21)!.serial,
      x: 1,
      y: 1,
    })!;
    s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
    s.scripts.use(pat, tub);
    assert.equal(s.clilocs(pat).at(-1), 1049777, 'Target the statuette to dye');
    s.pick(pat, statuette);
    s.scripts.use(pat, tub);
    s.pick(pat, s.give(pat, 0x1515));
    assert.equal(
      s.clilocs(pat).at(-1),
      1049778,
      'You can only dye veteran reward statuettes with this tub.',
    );
    s.scripts.heard(pat, 'I wish to lock this down');
    s.pick(pat, statuette);
    assert.equal(s.world.items.get(statuette.serial)?.fixed, true, 'locked down');
    s.scripts.use(pat, tub);
    s.pick(pat, statuette);
    assert.equal(s.clilocs(pat).at(-1), 1049779, 'You cannot dye statuettes that are locked down.');
    // Kim walks off, and back: heard each time she comes near, not while she stays.
    const sounds = (): number[] =>
      s
        .packets(kim, SOUND)
        .map((p) => p.readUInt16BE(2))
        .filter((id) => id >= 660 && id <= 664);
    moveMobile(s.world, kim, { x: 45, y: 45, z: 0 }, 0);
    moveMobile(s.world, kim, { x: 41, y: 40, z: floor(41, 40) }, 0);
    assert.equal(sounds().length, 1);
    assert.ok([660, 661, 662, 663, 664].includes(sounds()[0]!), `a crocodile's: ${sounds()}`);
    moveMobile(s.world, kim, { x: 40, y: 40, z: floor(40, 40) }, 0);
    assert.equal(sounds().length, 1, 'not again while she stays near');
    // Turned off, it is silent.
    s.scripts.use(pat, statuette);
    assert.ok(
      s.packets(pat, 0xb0).at(-1)!.toString('latin1').includes('1011035'),
      'Deactivate this item',
    );
    press(pat, 1);
    moveMobile(s.world, kim, { x: 45, y: 45, z: 0 }, 0);
    moveMobile(s.world, kim, { x: 41, y: 40, z: floor(41, 40) }, 0);
    assert.equal(sounds().length, 1);
  });

  test("a champion's statuette is a statuette: Mephitis's spider", async () => {
    const { s, floor } = await vets('aos');
    const spider = s.scripts.createItem('spider statuette', {
      kind: 'world',
      map: 0,
      x: 39,
      y: 39,
      z: floor(39, 39),
    })!;
    assert.deepEqual(
      [spider.itemId, spider.data?.props?.['statuette'], spider.data?.props?.['cliloc']],
      [0x25c4, 'spider statuette', 1029668],
    );
  });
});

describe("a veteran's house decorations", () => {
  test("a banner is chosen, hung on a wall of its owner's house facing away from it, and re-deeded by the owner", async () => {
    const { s, pat, shown, press, carried, floor } = await vets();
    const deed = s.scripts.being(pat).give('banner deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    // The first look's button.
    const looks = shown(pat).buttons;
    assert.equal(looks.length, 36, 'thirty-six banners');
    press(pat, looks[0]!.id);
    assert.equal(s.clilocs(pat).at(-1), 1042037, 'Where would you like to place this banner?');
    s.pick(pat, { x: 41, y: 40 });
    assert.equal(s.clilocs(pat).at(-1), 1042039, 'The banner must be placed next to a wall.');
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    press(pat, shown(pat).buttons[0]!.id);
    s.pick(pat, { x: 40, y: 39 });
    const banner = [...s.world.items.all()].find((item) => item.data?.kind === 'reward banner')!;
    assert.ok(banner, 'it hangs');
    assert.deepEqual(
      [banner.itemId, banner.fixed],
      [0x15ae, true],
      'facing south, from the north wall',
    );
    assert.equal(s.world.items.get(deed.serial), undefined, 'the deed is gone');
    // Someone else may not re-deed it.
    const kim = s.person(2, 'Kim', 40, 40);
    s.scripts.use(kim, banner);
    assert.equal(s.clilocs(kim).at(-1), 1018330);
    s.scripts.use(pat, banner);
    assert.ok(shown(pat).layout.includes('1018318'), 'Do you wish to re-deed this banner?');
    press(pat, 1); // CONTINUE
    assert.equal(s.world.items.get(banner.serial), undefined, 'taken down');
    assert.ok(carried(pat, 'banner deed'), 'its deed is back');
    void floor;
  });

  test('a flaming head is set in a wall and breathes as someone comes near; the house falling leaves its deed', async () => {
    const { s, pat, carried, floor } = await vets();
    const deed = s.scripts.being(pat).give('flaming head deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1042264, 'Where would you like to place this head?');
    s.pick(pat, { x: 39, y: 39 });
    const head = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'reward flaming head',
    )!;
    assert.ok(head, `it is set: ${s.clilocs(pat).join(',')}`);
    assert.equal(head.itemId, 0x10f5, 'in the corner of the north and west walls');
    const kim = s.person(2, 'Kim', 45, 45);
    moveMobile(s.world, kim, { x: 40, y: 40, z: floor(40, 40) }, 0);
    assert.equal(
      floor(40, 40),
      head.place.kind === 'world' ? head.place.z : -1,
      `at the floor's height: ${JSON.stringify(head.place)}`,
    );
    assert.ok(
      s.packets(kim, SOUND).some((p) => p.readUInt16BE(2) === 0x359),
      'it breathes',
    );
    assert.equal(s.world.items.get(head.serial)?.itemId, 0x10f7, 'fire');
    s.clock.advance(2100);
    assert.equal(s.world.items.get(head.serial)?.itemId, 0x10f5, 'and is still again');
    // The house comes down: the head is left as its deed.
    const houses = s.world.services.get('houses') as unknown as {
      demolishNear(by: Being): string | undefined;
    };
    houses.demolishNear(s.scripts.being(pat));
    assert.equal(s.world.items.get(head.serial), undefined);
    assert.ok(
      [...s.world.items.all()].some(
        (item) => item.data?.kind === 'flaming head deed' && item.place.kind === 'world',
      ),
      'its deed lies where it was',
    );
    void carried;
  });

  test('a stone ankh faces south or east and stands as an add-on; an axe will not take it', async () => {
    const { s, pat, press, floor } = await vets('aos');
    const deed = s.scripts.being(pat).give('stone ankh deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    s.answer(pat, serial, open.typeId, 2); // east
    s.world.relocate(pat, { x: 41, y: 41, z: floor(41, 41) });
    s.pick(pat, { x: 40, y: 40 });
    const pieces = [...s.world.items.all()].filter(
      (item) => item.data?.kind === 'reward stone ankh',
    );
    assert.deepEqual(pieces.map((piece) => piece.itemId).sort(), [0x2, 0x3]);
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
    };
    const piece = s.scripts.thing(pieces[0]!);
    assert.equal(addons.chop(s.scripts.being(pat), piece), true);
    assert.equal(s.clilocs(pat).at(-1), 500489, "You can't use an axe on that.");
    s.scripts.use(pat, pieces[0]!);
    press(pat, 1); // CONTINUE
    assert.equal(
      [...s.world.items.all()].filter((item) => item.data?.kind === 'reward stone ankh').length,
      0,
      'both pieces are taken',
    );
    void floor;
  });
});
