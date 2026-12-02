import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

const DAGGER = 0x0f52;
const BLACKSMITHY = SKILL_NAMES.indexOf('Blacksmithy');

describe('bulk orders', () => {
  test('a small order is filled with what it asks for, and handed to a smith for a reward, gold in the bank and fame', async () => {
    const s = scene();
    await s.scripts.load(null);
    const smith = s.person(1, 'Smith', 30, 30, { [BLACKSMITHY]: 80 });
    const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const deed = s.scripts.being(smith).give('small bulk order', 1)!;
    deed.set('order', {
      trade: 'Blacksmith',
      amount: 10,
      exceptional: false,
      entries: [{ type: 'Dagger', graphic: DAGGER, done: 0 }],
    });
    // A deed is blessed, and a stone in weight; its tooltip says how many to make and how many are made.
    assert.equal(deed.data['blessed'], true);
    assert.equal(deed.data['weight'], 1);
    const service = s.world.services.get('bulk-orders') as unknown as {
      deedTooltip(deed: unknown): { cliloc: number; args?: string }[];
    };
    assert.deepEqual(service.deedTooltip(deed), [
      { cliloc: 1060656, args: '10' },
      { cliloc: 1060658, args: `#${1020000 + DAGGER}\t0` },
    ]);
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const press = (button: number): void => {
      const [serial, open] = [...smith.gumps.entries()].at(-1)!;
      s.answer(smith, serial, open.typeId, button);
    };
    // Handed in before it is full, it is refused.
    const give = (): void => {
      const record = s.world.items.get(deed.serial)!;
      lift(s.world, smith, record.serial, 1);
      drop(s.world, smith, record.serial, 0, 0, 0, vendor.serial);
    };
    give();
    assert.equal(s.clilocs(smith).at(-1), 1045131, 'You have not completed the order yet.');
    // A wrong thing is refused, the daggers taken.
    s.scripts.use(smith, s.world.items.get(deed.serial)!);
    press(1);
    s.pick(smith, s.give(smith, 0x13b9));
    assert.equal(s.clilocs(smith).at(-1), 1045169, 'The item is not in the request.');
    for (let i = 0; i < 10; i++) {
      s.scripts.use(smith, s.world.items.get(deed.serial)!);
      press(1);
      s.pick(smith, s.give(smith, DAGGER));
    }
    assert.equal(
      (s.world.items.get(deed.serial)?.data?.props?.['order'] as { entries: { done: number }[] })
        .entries[0]!.done,
      10,
    );
    await settle();
    give();
    assert.equal(
      s.clilocs(smith).at(-1),
      1045132,
      'Thank you so much! Here is a reward for your effort.',
    );
    assert.equal(s.world.items.get(deed.serial), undefined, 'the deed is taken');
    const bank = s.world.items.equippedOn(smith.serial, 0x1d)!;
    const gold = s.world.items
      .childrenOf(bank.serial)
      .filter((item) => item.itemId === 0x0eed)
      .reduce((sum, item) => sum + item.amount, 0);
    assert.ok(gold >= 135 && gold <= 166, `ServUO's 150 gold, give or take a tenth: ${gold}`);
  });

  test("the vendor's menu says how long until an offer", async () => {
    const s = scene();
    await s.scripts.load(null);
    const smith = s.person(1, 'Smith', 30, 30, { [BLACKSMITHY]: 80 });
    const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.scripts.being(smith).save('bodNextBlacksmith', Date.now() + 3 * 3_600_000);
    const service = s.world.services.get('bulk-orders') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    };
    const entry = service.menu(s.scripts.being(smith), s.scripts.being(vendor))[0]!;
    assert.equal(entry.cliloc, 3006152);
    entry.run();
    assert.equal(
      s.clilocs(smith).at(-1),
      1049039,
      'An offer may be available in about ~1_hours~ hours.',
    );
  });
});
