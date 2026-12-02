import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  CART_GEMS,
  CART_GRANITE,
  CART_INGOTS,
  REWARD_ADDONS,
  SHEEP_GIVES,
  STUMP_LOGS,
  TOTEM_ESSENCES,
} from '../scripts/game/features/veteran-rewards/_addons.ts';
import { REWARDS } from '../scripts/game/features/veteran-rewards/index.ts';
import {
  ANNIVERSARY_FURNITURE,
  SIXTEENTH_PLANTS,
  TICKETS,
} from '../scripts/game/features/anniversary-gifts/_data.ts';
import { EJ_ANNIVERSARIES } from '../scripts/game/features/anniversary-gifts/_data-ej.ts';
import { HOLIDAY_YEARS, TILES } from '../scripts/game/features/holiday-gifts/_data.ts';
import { STORE_SETS } from '../scripts/game/features/store-items/_data.ts';
import type { VeteranRewards } from '../scripts/game/features/veteran-rewards/index.ts';
import type { HolidayGifts } from '../scripts/game/features/holiday-gifts/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const DAY = 86_400_000;

async function world(era: EraKey = 'ej') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      name: 'Testmoor',
      accountOf: (serial) => `account${serial}`,
      accountCreated: () => Date.now() - 9000 * DAY,
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 48, 50);
  return { s, pat, being: s.scripts.being(pat) };
}

describe('the rewards and gifts: what they make', () => {
  test('every kind a reward, a gift or a store set makes is a kind of the game', async () => {
    const { being } = await world();
    const kinds = new Set<string>([
      ...REWARDS.map((one) => one.what),
      ...REWARD_ADDONS.map((one) => one.deed),
      ...STUMP_LOGS,
      ...CART_INGOTS,
      ...CART_GEMS,
      ...CART_GRANITE,
      ...SHEEP_GIVES,
      ...TOTEM_ESSENCES,
      'seed',
      'message in a bottle',
      'glass mug',
      ...ANNIVERSARY_FURNITURE.map(([deed]) => deed),
      ...Object.keys(TICKETS),
      ...Object.values(TICKETS).flatMap((ticket) => ticket.choices.map((choice) => choice.kind)),
      ...SIXTEENTH_PLANTS.map((plant) => plant.key),
      ...EJ_ANNIVERSARIES.flatMap((year) => [
        year.token,
        ...year.choices.flatMap((choice) => choice.kinds),
      ]),
      'confetti cannon',
      'platinum dragon statue',
      'codex of virtue deed',
      'ultima banner',
      'scrolls of alacrity book',
      'scrolls of transcendence book',
      'power scroll book',
      'small display case south deed',
      'small display case east deed',
      'white leather dye tub',
      'harpsichord deed',
      'harpsichord roll',
      'crystal token',
      'shadow token',
      'brass orrery',
      'personal telescope',
      'primer on britannian astronomy',
      'heritage token',
      'fireworks wand',
      'recipe scroll',
      'anniversary plate',
      'enchanted timepiece',
      'anniversary card',
      'anniversary muffin',
      'fifteenth anniversary cake',
      'fifteenth anniversary cake slice',
      'twelfth anniversary cake',
      'thirteenth anniversary fruit basket',
      'sixteenth anniversary serving tray',
      'sixteenth anniversary plant deed',
      'marble bar countertop',
      'marble bar countertop cabinet',
      'marble bar sink',
      'bar sign',
      'broadsword',
      ...HOLIDAY_YEARS.flatMap((year) => [
        year.token,
        ...year.choices.map((choice) => choice.kind),
      ]),
      ...Object.keys(TILES),
      ...Object.values(TILES).map((tiles) => tiles.kind),
      'ginger bread cookie',
      'town cryer special edition',
      'card of semidar',
      'green marble fireplace deed',
      'blue marble fireplace deed',
      'gold marble fireplace deed',
      'grinder',
      'steam powered beverage maker',
      'coffee grounds',
      'jolly holiday tree',
      ...STORE_SETS.flatMap((set) => [
        set.key,
        ...set.contents.map(([kind]) => kind),
        ...(set.box?.contents.map(([kind]) => kind) ?? []),
      ]),
    ]);
    const missing = [...kinds].filter((kind) => {
      const made = being.give(kind, 1);
      made?.remove();
      return made === undefined;
    });
    assert.deepEqual(missing, []);
  });
});

describe("the veterans' rewards: the list's kinds by era", () => {
  const layoutOf = (s: ReturnType<typeof scene>, mobile: Mobile): string =>
    s.packets(mobile, 0xb0).at(-1)?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';

  test('Statuettes and Equippables from Endless Journey, Monster Statuettes and the cloaks before', async () => {
    for (const [era, has, hasNot] of [
      ['ej', [1159427, 1159428], [1049750, 1049752]],
      ['tol', [1049750, 1049752], [1159427, 1159428]],
    ] as const) {
      const { s, pat, being } = await world(era);
      const rewards = s.world.services.get('veteran-rewards') as unknown as VeteranRewards;
      rewards.openChoice(being);
      const layout = layoutOf(s, pat);
      for (const cliloc of has) assert.ok(layout.includes(` ${cliloc} `), `${era} has ${cliloc}`);
      for (const cliloc of hasNot)
        assert.ok(!layout.includes(` ${cliloc} `), `${era} has no ${cliloc}`);
    }
  });
});

describe('the holiday gifts: the nutcracker and the jewelry box', () => {
  test('a nutcracker being unwrapped keeps nothing of it with itself, and is unwrapped a second on', async () => {
    const { s, being } = await world();
    const gifts = s.world.services.get('holiday-gifts') as unknown as HolidayGifts;
    const nut = being.give('dark chocolate nutcracker', 1)!;
    gifts.useNutcracker(nut, being);
    assert.deepEqual(
      Object.keys(nut.data).filter((key) => key === 'unwrapping'),
      [],
      'nothing saved that a restart would leave behind',
    );
    assert.equal(nut.data['wrapped'], true, 'not yet');
    // Used again meanwhile, it is not unwrapped twice.
    gifts.useNutcracker(nut, being);
    s.clock.advance(1100);
    assert.equal(nut.data['wrapped'], false);
    assert.equal(nut.graphic, 0x9c12);
    assert.equal(nut.data['cliloc'], 1156390);
  });

  test('a jewelry box not locked down refuses what is put in it in the words of the game', async () => {
    const { s, pat, being } = await world();
    const box = being.give('jewelry box', 1)!;
    const ring = s.give(pat, 0x108a);
    lift(s.world, pat, ring.serial, 1);
    drop(s.world, pat, ring.serial, 0, 0, 0, box.serial);
    assert.ok(s.clilocs(pat).includes(1157727), 'The jewelry box must be secured...');
    assert.equal(box.contents().length, 0);
  });
});
