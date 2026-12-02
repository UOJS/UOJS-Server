import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { moveMobile } from '../src/world/presence.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  REWARD_ADDONS,
  STORES,
  accrue,
  cannonAim,
  golemScalar,
  rewardAddonOf,
} from '../scripts/game/features/veteran-rewards/_addons.ts';
import type { RewardAddons } from '../scripts/game/features/veteran-rewards/addons.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import {
  DOOR_CLOSED,
  FLOOR,
  SIGN,
  TEST_HOUSE,
  WALL,
  buildMultiFiles,
  testTerrain,
} from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('veteran-reward-addons');

const DAY = 86_400_000;
const GOLEM = (await bestiary()).filter((kind) => kind.key === 'gadgetrytablegolem');
const TAILORING = SKILL_NAMES.indexOf('Tailoring');
const TINKERING = SKILL_NAMES.indexOf('Tinkering');
const SMITHING = SKILL_NAMES.indexOf('Blacksmithy');

/** The test house made wide: floor nine tiles each way from its centre, walled round, its door on the south. */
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

/**
 * The test map with a wide house on it, owned by Pat, and the era said.
 * The house's middle is `centre`; inside is nine tiles less one each way.
 */
async function home(era: 'ml' | 'hs' | 'tol' = 'tol') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = wideHouse();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of GOLEM) s.scripts.builtin(kind);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now() - 5000 * DAY,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 48, 50, { [TAILORING]: 100, [TINKERING]: 100, [SMITHING]: 100 });
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 48, y: 40 });
  const house = [...s.world.houses.values()][0];
  assert.ok(house, `the house stands: ${s.clilocs(pat).join(',')}`);
  const centre = { x: house.x, y: house.y };
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  const stand = (mobile: Mobile, x: number, y: number): void =>
    s.world.relocate(mobile, { x, y, z: floor(x, y) });
  stand(pat, centre.x, centre.y);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const rewards = (): RewardAddons =>
    s.world.services.get('reward-addons') as unknown as RewardAddons;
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
    assert.ok(found, `a button for ${cliloc}: ${JSON.stringify(shown(mobile).buttons)}`);
    press(mobile, found.id);
  };
  /** What someone carries of a kind (or, for a plain thing, of its look). */
  const carried = (mobile: Mobile, kind: string | number): ItemRecord | undefined => {
    const pack = s.world.items.equippedOn(mobile.serial, 21)!;
    return [...s.world.items.all()].find(
      (item) =>
        (typeof kind === 'number' ? item.itemId === kind : item.data?.kind === kind) &&
        s.world.items.isWithin(item, pack),
    );
  };
  const pieces = (deed: string): ItemRecord[] =>
    [...s.world.items.all()].filter((item) => {
      const head = s.world.items.get(Number(item.data?.props?.['addon'] ?? 0));
      return head?.data?.props?.['rewardAddon'] === deed;
    });
  const headOf = (deed: string): ItemRecord | undefined =>
    pieces(deed).find((item) => item.data?.props?.['rewardAddon'] === deed);
  /** Hands Pat a deed of a year and uses it: a look chosen by its words (if it asks), and aimed at a spot. */
  const place = (
    who: Mobile,
    deed: string,
    at: { x: number; y: number },
    look?: number | { index: number },
  ): ItemRecord => {
    const made = being(who).give(deed, 1)!;
    made.set('rewardYear', 7);
    s.scripts.use(who, s.world.items.get(made.serial)!);
    // A look by its words, or by its place in the list (after the window's Cancel).
    if (typeof look === 'number') choose(who, look);
    else if (look) press(who, shown(who).buttons[look.index + 1]!.id);
    s.pick(who, at);
    return s.world.items.get(made.serial)!;
  };
  const props = (item: ItemRecord | undefined): Record<string, unknown> => item?.data?.props ?? {};
  const menu = (who: Mobile, item: ItemRecord) =>
    rewards().thingMenu(being(who), s.scripts.thing(item));
  return {
    s,
    pat,
    house,
    centre,
    floor,
    stand,
    being,
    rewards,
    shown,
    press,
    choose,
    carried,
    pieces,
    headOf,
    place,
    props,
    menu,
  };
}

describe("the veterans' house add-ons: their numbers", () => {
  test('every look has its pieces on tiles of their own, but the koi ponds, whose water lies over its floor', () => {
    for (const type of REWARD_ADDONS)
      for (const look of type.looks) {
        assert.ok(look.pieces.length > 0, `${type.deed} has pieces`);
        if (type.deed === 'koi pond deed') continue;
        const tiles = look.pieces.map((p) => `${p.dx},${p.dy},${p.dz ?? 0},${p.graphic}`);
        assert.equal(new Set(tiles).size, tiles.length, `${type.deed}: no piece twice`);
      }
    assert.equal(rewardAddonOf('wall banner deed')!.looks.length, 30, 'thirty wall banners');
    for (const rug of ['skull rug deed', 'rose rug deed', 'dolphin rug deed'])
      assert.deepEqual(
        rewardAddonOf(rug)!.looks.map((look) => look.pieces.length),
        [28, 28, 15, 15],
        `${rug}: 7x7 less its corners, and 3x5`,
      );
    assert.deepEqual(
      REWARD_ADDONS.filter((type) => type.behaviour === 'station').map((type) => [
        type.deed,
        type.since,
        type.trade,
      ]),
      [
        ['sewing machine deed', 'hs', 'Tailoring'],
        ['smithing press deed', 'hs', 'Blacksmithy'],
        ['spinning lathe deed', 'tol', 'Carpentry'],
        ['fletching station deed', 'tol', 'BowFletching'],
        ['bbq smoker deed', 'tol', 'Cooking'],
        ['alchemy station deed', 'tol', 'Alchemy'],
        ['writing desk deed', 'tol', 'Inscription'],
        ['tinker bench deed', 'ej', 'Tinkering'],
        ['glass kiln deed', 'ej', 'Glassblowing'],
        ['enchanted sculpting tool deed', 'ej', 'Masonry'],
      ],
    );
  });

  test('a store fills by every whole day (or week) it stands, to its most; a cannon fires ahead within its sweep; the golem by Tinkering', () => {
    assert.deepEqual(accrue('stump', 0, 0, DAY - 1), { held: 0, since: 0 });
    assert.deepEqual(accrue('stump', 0, 0, 3 * DAY + 5), { held: 30, since: 3 * DAY });
    assert.deepEqual(accrue('stump', 95, 0, 2 * DAY), { held: 100, since: 2 * DAY });
    assert.deepEqual(accrue('gems', 0, 0, 20 * DAY), { held: 50, since: 20 * DAY });
    assert.deepEqual(accrue('rug', 0, 0, 13 * DAY), { held: 1, since: 7 * DAY });
    assert.equal(STORES.ore.take, 10);
    assert.equal(cannonAim('south', 0, 5), 'ok');
    assert.equal(cannonAim('south', 1, 3), 'ok');
    assert.equal(cannonAim('south', 2, 3), 'off', 'too far to the side');
    assert.equal(cannonAim('south', 0, -5), 'off', 'behind it');
    assert.equal(cannonAim('south', 0, 2), 'near');
    assert.equal(cannonAim('east', 15, 0), 'off', 'beyond fourteen');
    assert.equal(cannonAim('west', -14, 2), 'ok');
    assert.deepEqual(
      [100, 95, 85, 72, 10].map((skill) => golemScalar(skill)),
      [1, 0.9, 0.8, 0.7, 0.6],
    );
  });
});

describe("the veterans' house add-ons of Mondain's Legacy", () => {
  test("a tree stump is chosen, gives ten logs a day to the house's friends, and keeps its logs and year as its deed", async () => {
    const { s, pat, centre, place, headOf, pieces, being, carried, props, choose } =
      await home('ml');
    const deed = place(pat, 'tree stump deed', { x: centre.x + 1, y: centre.y - 2 }, 1080401);
    assert.equal(deed, undefined, 'the deed is used up');
    const stump = headOf('tree stump deed')!;
    assert.equal(stump.itemId, 0xe57, 'Tree Stump East');
    assert.equal(props(stump)['stationTrade'], undefined);
    s.scripts.use(pat, stump);
    assert.equal(s.clilocs(pat).at(-1), 1094720, 'There are no more logs available.');
    // Three days on: thirty logs.
    s.world.items.setData(stump, {
      ...stump.data,
      props: { ...props(stump), since: Date.now() - 3 * DAY - 1000 },
    });
    assert.deepEqual(
      being(pat)
        .engine.service<RewardAddons>('reward-addons')!
        .pieceTooltip(s.scripts.thing(stump)),
      [{ cliloc: 1094719, args: '30' }],
    );
    withLuck(0, () => s.scripts.use(pat, stump));
    const logs = carried(pat, 0x1bdd);
    assert.ok(logs, 'logs in the pack');
    // Ten taken (the test's client data does not pile logs, so they come as one).
    assert.equal(
      s.events.filter((e) => e.type === 'reward-addons.harvested').at(-1)?.data['amount'],
      10,
    );
    assert.equal(props(stump)['held'], 20);
    // A stranger may not.
    const kim = s.person(2, 'Kim', centre.x + 2, centre.y - 2);
    s.scripts.use(kim, stump);
    assert.equal(s.clilocs(kim).at(-1), 1061637, 'You are not allowed to access this.');
    // Chopped by its owner: the deed, with its logs and its year.
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
    };
    assert.equal(addons.chop(being(pat), s.scripts.thing(stump)), true);
    assert.equal(pieces('tree stump deed').length, 0, 'taken away');
    const back = carried(pat, 'tree stump deed')!;
    assert.deepEqual([props(back)['held'], props(back)['rewardYear']], [20, 7]);
    // Placed again, it has them still.
    s.scripts.use(pat, back);
    choose(pat, 1080402);
    s.pick(pat, { x: centre.x - 2, y: centre.y - 2 });
    assert.equal(props(headOf('tree stump deed'))['held'], 20);
    assert.equal(headOf('tree stump deed')!.itemId, 0xe59, 'Tree Stump South');
  });

  test('a mining cart of gems gives five at a time; one of ore ten ingots; the house falling leaves its deed with its store', async () => {
    const { s, pat, centre, place, headOf, carried, props, being } = await home('ml');
    place(pat, 'mining cart deed', { x: centre.x, y: centre.y - 3 }, 1080500);
    const cart = headOf('mining cart deed')!;
    s.world.items.setData(cart, { ...cart.data, props: { ...props(cart), held: 12 } });
    s.world.relocate(pat, { x: centre.x, y: centre.y - 1, z: 0 });
    withLuck(0, () => s.scripts.use(pat, cart));
    assert.ok(carried(pat, 0xf25), 'amber');
    assert.equal(
      s.events.filter((e) => e.type === 'reward-addons.harvested').at(-1)?.data['amount'],
      5,
    );
    assert.equal(props(cart)['held'], 7);
    // The house comes down: the deed lies there, holding its gems.
    const houses = s.world.services.get('houses') as unknown as {
      demolishNear(by: Being): string | undefined;
    };
    houses.demolishNear(being(pat));
    const left = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'mining cart deed' && item.place.kind === 'world',
    );
    assert.ok(left, 'its deed lies where it stood');
    assert.deepEqual([props(left)['held'], props(left)['rewardYear']], [7, 7]);
  });

  test('a decorative cannon is charged from a full keg of explosion potions and fires ahead, a charge a shot', async () => {
    const { s, pat, centre, place, headOf, props, being, shown, choose, stand } = await home('ml');
    place(pat, 'decorative cannon deed', { x: centre.x, y: centre.y - 6 }, 1075386);
    const cannon = headOf('decorative cannon deed')!;
    assert.equal(cannon.itemId, 0xe91, 'facing south');
    stand(pat, centre.x + 1, centre.y - 6);
    s.scripts.use(pat, cannon);
    assert.equal(s.clilocs(pat).at(-1), 1076198, 'no full keg');
    const keg = being(pat).give('potion keg', 1)!;
    keg.set('held', 100);
    keg.set('potion', 'explosion potion');
    s.scripts.use(pat, cannon);
    assert.ok(shown(pat).layout.includes('1076196'), 'your keg will provide ten charges');
    choose(pat, 1076197); // Recharge
    assert.equal(props(cannon)['charges'], 10);
    assert.equal(keg.exists, false, 'the keg is spent');
    s.scripts.use(pat, cannon);
    s.pick(pat, { x: centre.x, y: centre.y - 5 });
    assert.equal(s.clilocs(pat).at(-1), 1076215, 'Cannon must be aimed farther away.');
    s.scripts.use(pat, cannon);
    s.pick(pat, { x: centre.x, y: centre.y + 2 });
    assert.equal(props(cannon)['charges'], 9, 'fired');
    assert.ok(s.events.some((e) => e.type === 'reward-addons.fired'));
  });

  test('a wall banner is chosen by its picture, hangs on its wall, and a dye tub colours the whole of it for a co-owner', async () => {
    const { s, pat, centre, being, headOf, pieces, shown, press } = await home('ml');
    const deed = being(pat).give('wall banner deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    // The second banner hangs on a north wall.
    press(pat, shown(pat).buttons[1]!.id);
    s.pick(pat, { x: centre.x + 3, y: centre.y });
    assert.equal(s.clilocs(pat).at(-1), 500268, 'This object needs to be mounted on something.');
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    press(pat, shown(pat).buttons[1]!.id);
    s.pick(pat, { x: centre.x - 2, y: centre.y - 8 });
    assert.deepEqual(
      pieces('wall banner deed')
        .map((one) => one.itemId)
        .sort(),
      [0x1586, 0x1587, 0x1588],
    );
    const tub = being(pat).give('dye tub', 1)!;
    tub.setHue(0x21);
    s.world.relocate(pat, { x: centre.x - 2, y: centre.y - 7, z: 0 });
    s.scripts.use(pat, s.world.items.get(tub.serial)!);
    s.pick(pat, headOf('wall banner deed')!);
    assert.deepEqual(
      pieces('wall banner deed').map((one) => one.hue),
      [0x21, 0x21, 0x21],
    );
  });

  test('a ghost near the ankh of sacrifice is offered life, once an hour; a shrine ankh of its look does not offer it as well', async () => {
    const { s, pat, centre, place, headOf, being, press, menu, floor } = await home('ml');
    place(pat, 'ankh of sacrifice deed', { x: centre.x, y: centre.y - 4 }, 1080398);
    const ankh = headOf('ankh of sacrifice deed')!;
    assert.equal(ankh.itemId, 0x1e5d);
    const kim = s.person(2, 'Kim', centre.x + 4, centre.y + 4);
    being(kim).slay();
    assert.equal(being(kim).dead, true);
    const before = s.packets(kim, 0xb0).length;
    moveMobile(
      s.world,
      kim,
      { x: centre.x - 1, y: centre.y - 4, z: floor(centre.x - 1, centre.y - 4) },
      0,
    );
    assert.equal(s.packets(kim, 0xb0).length, before + 1, 'offered life once');
    press(kim, 1); // CONTINUE
    assert.equal(being(kim).dead, false, 'alive again');
    being(kim).slay();
    s.scripts.use(kim, ankh);
    assert.equal(s.clilocs(kim).at(-1), 1079265, 'an hour to wait');
    assert.deepEqual(
      menu(kim, ankh).map((one) => one.cliloc),
      [3006196, 3006195],
      'Lock Karma and Resurrect',
    );
  });

  test('the potted cactus and the brazier are things in the pack; the brazier, locked down, burns for a co-owner', async () => {
    const { s, pat, being, carried, props, centre } = await home('ml');
    const cactus = being(pat).give('potted cactus deed', 1)!;
    cactus.set('rewardYear', 3);
    withLuck(0.99, () => s.scripts.use(pat, s.world.items.get(cactus.serial)!));
    const pot = carried(pat, 'reward potted cactus')!;
    assert.equal(pot.itemId, 0x1e14);
    assert.equal(props(pot)['rewardYear'], 3);
    withLuck(0.1, () =>
      s.scripts.use(pat, s.world.items.get(being(pat).give('brazier deed', 1)!.serial)!),
    );
    const brazier = carried(pat, 'reward brazier')!;
    assert.equal(brazier.itemId, 0x19bb);
    s.scripts.use(pat, brazier);
    assert.equal(s.clilocs(pat).at(-1), 502692, 'locked down to work');
    s.world.items.move(brazier, { kind: 'world', map: 0, x: centre.x + 1, y: centre.y, z: 0 });
    s.scripts.heard(pat, 'I wish to lock this down');
    s.pick(pat, brazier);
    s.scripts.use(pat, brazier);
    const flame = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'reward brazier flame',
    );
    assert.ok(flame, 'it burns');
    s.scripts.use(pat, brazier);
    assert.equal(
      flame.place.kind === 'world' && s.world.items.get(flame.serial) !== undefined,
      false,
      'put out',
    );
  });

  test("before Mondain's Legacy there are no such deeds, and before High Seas no sheep statue", async () => {
    const ml = await home('ml');
    assert.equal(ml.being(ml.pat).give('sheep statue deed', 1), undefined);
    assert.ok(ml.being(ml.pat).give('minotaur statue deed', 1), 'the minotaur statue is');
    assert.ok(ml.being(ml.pat).give('church at night mini house deed', 1));
    assert.ok(ml.being(ml.pat).give('bloody pentagram deed', 1));
    const hs = await home('hs');
    assert.ok(hs.being(hs.pat).give('sheep statue deed', 1));
    assert.equal(
      hs.being(hs.pat).give('koi pond deed', 1),
      undefined,
      'the koi pond is of Time of Legends',
    );
  });
});

describe("the veterans' house add-ons of High Seas and Time of Legends", () => {
  test("a sewing machine takes sewing kits for charges, is turned on from its menu, and is a tailor's tool where it stands", async () => {
    const { s, pat, centre, place, headOf, pieces, props, menu, being } = await home('hs');
    place(pat, 'sewing machine deed', { x: centre.x, y: centre.y - 3 }, 1075386);
    const machine = headOf('sewing machine deed')!;
    assert.equal(machine.itemId, 39496);
    const stool = pieces('sewing machine deed').find((one) => one.itemId === 39498)!;
    s.world.relocate(pat, { x: centre.x, y: centre.y - 2, z: 0 });
    // A sewing kit dropped on the stool gives its uses.
    const kit = s.give(pat, 0x0f9d);
    lift(s.world, pat, kit.serial, 1);
    drop(s.world, pat, kit.serial, 0, 0, 0, stool.serial);
    assert.equal(s.clilocs(pat).at(-1), 1155741, 'Charges have been added to the power tool.');
    assert.equal(props(machine)['uses'], 50);
    assert.equal(s.world.items.get(kit.serial), undefined, 'the kit is spent');
    // A smith's hammer is not of its trade.
    const hammer = s.give(pat, 0x13e3);
    lift(s.world, pat, hammer.serial, 1);
    drop(s.world, pat, hammer.serial, 0, 0, 0, stool.serial);
    assert.equal(s.clilocs(pat).at(-1), 1074836);
    const rewards = s.world.services.get('reward-addons') as unknown as RewardAddons;
    assert.equal(rewards.stationProblem(s.scripts.thing(machine), being(pat)), 1061637, 'off');
    menu(pat, machine)
      .find((one) => one.cliloc === 1155742)!
      .run();
    assert.equal(s.world.items.get(machine.serial)!.itemId, 39480, 'lit');
    s.world.relocate(pat, { x: centre.x, y: centre.y - 1, z: 0 });
    assert.equal(rewards.stationProblem(s.scripts.thing(machine), being(pat)), undefined);
    const crafting = s.world.services.get('crafting') as unknown as {
      tradeOf(tool: Thing): string | undefined;
      recipes(trade: string): readonly Recipe[];
      make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
    };
    assert.equal(crafting.tradeOf(s.scripts.thing(machine)), 'Tailoring');
    // Someone the house does not let in may not.
    const kim = s.person(2, 'Kim', centre.x + 1, centre.y - 1);
    assert.equal(rewards.stationProblem(s.scripts.thing(machine), being(kim)), 1061637);
  });

  test("a smithing press, turned on and charged, is a smith's hammer and an anvil and forge where it stands, a charge a try", async () => {
    const { s, pat, centre, place, headOf, props, menu, being, rewards } = await home('hs');
    place(pat, 'smithing press deed', { x: centre.x, y: centre.y - 3 }, 1075386);
    const press = headOf('smithing press deed')!;
    s.world.relocate(pat, { x: centre.x, y: centre.y - 2, z: 0 });
    menu(pat, press)
      .find((one) => one.cliloc === 1155742)!
      .run();
    assert.equal(
      rewards().stationProblem(s.scripts.thing(press), being(pat)),
      1044038,
      'no charges',
    );
    assert.equal(rewards().staff('fill', { serial: press.serial }), 'Charged it: 5000.');
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
      make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
    };
    s.give(pat, 0x1bf2, 20);
    const dagger = crafting.recipes('Blacksmithy').find((one) => one.label === 'dagger')!;
    withLuck(0, () => crafting.make(being(pat), s.scripts.thing(press), 'Blacksmithy', dagger));
    s.clock.advance(5000);
    assert.equal(props(press)['uses'], 4999, 'a charge spent, with no anvil or forge near');
    // From three tiles off, it is out of reach.
    s.world.relocate(pat, { x: centre.x, y: centre.y, z: 0 });
    assert.equal(rewards().stationProblem(s.scripts.thing(press), being(pat)), 500325);
  });

  test("Davies' Locker keeps the treasure maps dropped on it and gives them back from its window", async () => {
    const { s, pat, centre, place, headOf, props, shown, press, carried } = await home('hs');
    place(pat, 'davies locker deed', { x: centre.x, y: centre.y - 4 }, 1116332);
    const locker = headOf('davies locker deed')!;
    const map = s.scripts.being(pat).give('treasure map', 1)!;
    map.set('level', 3);
    map.set('chest', [100, 200]);
    s.world.relocate(pat, { x: centre.x, y: centre.y - 2, z: 0 });
    lift(s.world, pat, map.serial, 1);
    drop(s.world, pat, map.serial, 0, 0, 0, locker.serial);
    assert.equal((props(locker)['maps'] as unknown[]).length, 1, 'kept');
    assert.equal(carried(pat, 'treasure map'), undefined);
    s.scripts.use(pat, locker);
    assert.ok(shown(pat).layout.includes('1153575'), 'a third-level map');
    assert.ok(shown(pat).layout.includes('1153580'), 'not decoded');
    const get = shown(pat).buttons.find(
      (one) => one.cliloc === 1153575 || one.cliloc === undefined,
    );
    void get;
    // Get is the button of the first row: the fifth of the window.
    press(pat, shown(pat).buttons[3]!.id);
    const back = carried(pat, 'treasure map')!;
    assert.deepEqual([props(back)['level'], props(back)['chest']], [3, [100, 200]]);
    assert.equal((props(locker)['maps'] as unknown[]).length, 0);
  });

  test('a gadgetry table builds its user a golem of three hands, one at a time and one a day', async () => {
    const { s, pat, centre, place, headOf, being, props } = await home('hs');
    place(pat, 'gadgetry table deed', { x: centre.x, y: centre.y - 4 }, 1075386);
    const table = headOf('gadgetry table deed')!;
    s.world.relocate(pat, { x: centre.x, y: centre.y - 3, z: 0 });
    withLuck(0, () => s.scripts.use(pat, table));
    const pets = s.pets().petsOf(being(pat));
    assert.equal(pets.length, 1, 'a golem');
    assert.equal(s.pets().handsFull(being(pat)), 3, 'three hands');
    assert.equal(pets[0]!.str, 550, 'a grandmaster tinker builds it whole');
    s.scripts.use(pat, table);
    assert.equal(s.clilocs(pat).at(-1), 1049607, 'not hands enough for another');
    s.scripts.setSetting('system:pets', 'hands', 10);
    s.scripts.use(pat, table);
    assert.equal(s.clilocs(pat).at(-1), 1154576, 'one at a time');
    // Not to be given away.
    const pets2 = s.world.services.get('pets') as unknown as {
      transfer(pet: Thing, from: Being, to: Being): void;
    };
    const kim = s.person(2, 'Kim', centre.x + 1, centre.y - 3);
    pets2.transfer(pets[0] as unknown as Thing, being(pat), being(kim));
    assert.equal(s.clilocs(pat).at(-1), 502036, 'I cannot be transferred');
    assert.ok(Number(props(table)['nextGolem']) > Date.now(), 'and a day to wait');
  });

  test('a rose rug gives a seed a week to its owner or whoever placed it, ten at the most', async () => {
    const { s, pat, centre, place, headOf, pieces, props, carried } = await home('hs');
    place(pat, 'rose rug deed', { x: centre.x, y: centre.y - 3 }, { index: 2 });
    assert.equal(pieces('rose rug deed').length, 15, 'the small rug, facing east');
    const rug = headOf('rose rug deed')!;
    s.world.relocate(pat, { x: centre.x, y: centre.y - 2, z: 0 });
    s.scripts.use(pat, rug);
    assert.equal(s.clilocs(pat).at(-1), 1094725, 'nothing yet');
    s.world.items.setData(rug, {
      ...rug.data,
      props: { ...props(rug), since: Date.now() - 8 * DAY },
    });
    s.scripts.use(pat, rug);
    assert.equal(s.clilocs(pat).at(-1), 1072223, 'An item has been placed in your backpack.');
    assert.ok(carried(pat, 'seed'), 'a seed');
    assert.equal(props(rug)['held'], 0);
    const kim = s.person(2, 'Kim', centre.x + 2, centre.y - 3);
    s.scripts.use(kim, rug);
    assert.equal(s.clilocs(kim).at(-1), 502092, 'not theirs');
  });

  test('a garden shed holds things for whom its house lets in', async () => {
    const { s, pat, centre, place, pieces, being } = await home('hs');
    place(pat, 'garden shed deed', { x: centre.x, y: centre.y - 3 }, 1153490);
    const shed = pieces('garden shed deed').find((one) => one.data?.kind === 'garden shed')!;
    const barrel = pieces('garden shed deed').find(
      (one) => one.data?.kind === 'garden shed barrel',
    )!;
    assert.ok(shed && barrel, 'both containers');
    assert.equal(s.scripts.thing(shed).isContainer, true);
    const kim = s.person(2, 'Kim', centre.x + 1, centre.y - 2);
    s.scripts.use(kim, shed);
    assert.equal(s.clilocs(kim).at(-1), 1061637);
    s.world.relocate(pat, { x: centre.x, y: centre.y - 2, z: 0 });
    const gem = s.give(pat, 0xf10);
    lift(s.world, pat, gem.serial, 1);
    drop(s.world, pat, gem.serial, 0, 0, 0, barrel.serial);
    assert.equal(
      s.world.items.get(gem.serial)?.place.kind === 'container' &&
        (s.world.items.get(gem.serial)!.place as { parent: number }).parent,
      barrel.serial,
    );
    void being;
  });

  test("a lighthouse is its claimer's account's, stands under open sky, and is found for that account's ships", async () => {
    const { s, pat, centre, being, rewards, headOf } = await home('hs');
    const deed = being(pat).give('lighthouse deed', 1)!;
    const kim = s.person(2, 'Kim', centre.x + 1, centre.y);
    s.world.items.move(s.world.items.get(deed.serial)!, {
      kind: 'container',
      parent: s.world.items.equippedOn(kim.serial, 21)!.serial,
      x: 1,
      y: 1,
    });
    // Kim uses it first: it is Kim's account's from then.
    s.scripts.use(kim, s.world.items.get(deed.serial)!);
    s.world.items.move(s.world.items.get(deed.serial)!, {
      kind: 'container',
      parent: s.world.items.equippedOn(pat.serial, 21)!.serial,
      x: 1,
      y: 1,
    });
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1154595, 'Your account is not linked to this lighthouse.');
    const mine = being(pat).give('lighthouse deed', 1)!;
    s.scripts.use(pat, s.world.items.get(mine.serial)!);
    s.pick(pat, { x: centre.x + 3, y: centre.y });
    assert.equal(s.clilocs(pat).at(-1), 1154596, 'linked');
    assert.ok(headOf('lighthouse deed'));
    assert.equal(rewards().lighthouseHouse('account1'), [...s.world.houses.values()][0]!.serial);
    assert.equal(rewards().lighthouseHouse('account2'), undefined);
    rewards().shipPlaced(being(pat), false);
    assert.equal(s.clilocs(pat).at(-1), 1154592);
    rewards().shipPlaced(being(pat), true);
    assert.equal(s.clilocs(pat).at(-1), 1154597, 'a rowboat is not linked');
  });

  test('a koi pond of Time of Legends is chosen in three sizes, its water over its floor', async () => {
    const { s, pat, centre, place, pieces } = await home('tol');
    place(pat, 'koi pond deed', { x: centre.x, y: centre.y - 3 }, 1158000);
    const small = pieces('koi pond deed');
    assert.equal(small.length, 11);
    assert.ok(
      small.some((one) => one.itemId === 40985 && one.place.kind === 'world' && one.place.z === 1),
      'its water a step up',
    );
    void s;
  });

  test('a sheep statue looks shorn while it has nothing, and gives wool or leather ten at a time', async () => {
    const { s, pat, centre, place, headOf, props, carried } = await home('hs');
    place(pat, 'sheep statue deed', { x: centre.x, y: centre.y - 2 });
    const sheep = headOf('sheep statue deed')!;
    assert.equal(sheep.itemId, 0x4a95, 'shorn');
    s.world.items.setData(sheep, {
      ...sheep.data,
      props: { ...props(sheep), since: Date.now() - DAY - 1000 },
    });
    s.clock.advance(601_000);
    assert.equal(s.world.items.get(sheep.serial)!.itemId, 0x4a94, 'woolly, a day on');
    withLuck(0, () => s.scripts.use(pat, sheep));
    assert.ok(carried(pat, 0xdf8), 'wool');
    assert.equal(s.world.items.get(sheep.serial)!.itemId, 0x4a95, 'shorn again');
  });

  test('a minotaur statue faces as chosen; chopped, its deed comes back with its veteran year', async () => {
    const { s, pat, centre, being, carried, props, press } = await home('ml');
    const deed = being(pat).give('minotaur statue deed', 1)!;
    deed.set('rewardYear', 2);
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    await new Promise((resolve) => setImmediate(resolve));
    press(pat, 3); // Minotaur Defend South
    await new Promise((resolve) => setImmediate(resolve));
    s.pick(pat, { x: centre.x + 3, y: centre.y + 3 });
    const statue = [...s.world.items.all()].find((one) => one.itemId === 0x3072);
    assert.ok(statue, 'it stands');
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
    };
    addons.chop(being(pat), s.scripts.thing(statue));
    assert.equal(props(carried(pat, 'minotaur statue deed'))['rewardYear'], 2);
  });
});

describe("a veteran's lighthouse keeps an account's ships", () => {
  test("a ship of an account with a lighthouse that decays lies dry docked in its house's moving crate, with the weapons of its hold", async () => {
    const s = scene();
    const { index, data } = buildMultiFiles();
    const real = MultiData.parse(index, data);
    s.world.multis = {
      get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
    } as unknown as MultiData;
    s.world.setEra('hs', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: (serial) => `account${serial}`,
        accountCreated: () => Date.now() - 5000 * DAY,
      },
    });
    await s.scripts.load(null);
    const pat = s.person(1, 'Pat', 40, 46);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const house = being(pat).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(pat, s.world.items.get(house.serial)!);
    s.pick(pat, { x: 40, y: 44 });
    const home = [...s.world.houses.values()][0]!;
    s.world.relocate(pat, { x: home.x, y: home.y, z: home.z });
    const deed = being(pat).give('lighthouse deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: home.x + 1, y: home.y - 1 });
    assert.equal(s.clilocs(pat).at(-1), 1154596, `linked: ${s.clilocs(pat).slice(-3).join(',')}`);
    // A ship put out at sea, as High Seas has it: facing chosen, and told of the lighthouse.
    s.world.relocate(pat, { x: 20, y: 50, z: 0 });
    const shipDeed = being(pat).give('small ship deed', 1)!;
    s.scripts.use(pat, s.world.items.get(shipDeed.serial)!);
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    s.answer(pat, serial, open.typeId, 2);
    s.pick(pat, { x: 20, y: 20 });
    const ship = [...s.world.houses.values()].find((one) => one.serial !== home.serial)!;
    assert.ok(ship, 'the ship is out');
    assert.equal(s.clilocs(pat).at(-1), 1154592, 'You have linked your boat lighthouse.');
    const kept = s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as {
      hold: number;
      lastUsed: number;
    };
    s.scripts.thing(s.world.items.get(kept.hold)!).add(0x0f52, 1); // a dagger
    s.scripts.thing(s.world.items.get(kept.hold)!).add(0x0eed, 50); // gold
    s.world.setScriptData('boats', `boat:${ship.serial}`, {
      ...kept,
      lastUsed: Date.now() - 14 * DAY,
    });
    // Its time is up at the next minute's look; it goes down half a minute after, its tillerman crying out.
    s.clock.advance(61_000 + 30_000);
    assert.equal(s.world.houses.has(ship.serial), false, 'gone from the water');
    const docked = [...s.world.items.all()].find((one) => one.data?.kind === 'dry docked ship');
    assert.ok(docked, 'dry docked');
    const crate = [...s.world.items.all()].find(
      (one) => one.data?.props?.['movingCrate'] !== undefined,
    );
    assert.ok(crate && s.world.items.isWithin(docked, crate), 'in the moving crate');
    assert.ok(
      [...s.world.items.all()].some(
        (one) => one.itemId === 0x0f52 && s.world.items.isWithin(one, crate),
      ),
      'the dagger saved',
    );
    assert.ok(
      ![...s.world.items.all()].some((one) => one.itemId === 0x0eed && one.amount === 50),
      'the gold is not',
    );
    assert.ok(s.events.some((e) => e.type === 'reward-addons.recovered'));
  });
});
