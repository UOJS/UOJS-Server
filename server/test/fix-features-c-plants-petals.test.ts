import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scene } from './support/scene.ts';

/** An orange petal's icon is the buff icons' own: shown for five minutes from Stygian Abyss, and taken away at death. */

test("an orange petal eaten shows the buff icons' Orange Petals from Stygian Abyss, gone at death; none before", async () => {
  for (const era of ['ml', 'sa'] as const) {
    const s = scene();
    s.world.setEra(era, { by: 'a test', backup: null });
    await s.scripts.load(null);
    const icons = s.world.services.get('buff-icons') as unknown as {
      shown(who: unknown, kind: string): boolean;
    };
    const pat = s.person(1, 'Pat', 40, 40);
    const being = s.scripts.being(pat);
    const petal = being.give('orange petals', 2)!;
    s.scripts.use(pat, s.world.items.get(petal.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1061905, 'You eat the orange petal.');
    assert.equal(icons.shown(being, 'orange petals'), era === 'sa', era);
    if (era !== 'sa') continue;
    assert.equal(being.buffs.find((one) => one.icon === 0x44a)?.title, 1153785);
    s.combat.kill(pat);
    assert.equal(icons.shown(being, 'orange petals'), false, 'gone at death');
  }
});
