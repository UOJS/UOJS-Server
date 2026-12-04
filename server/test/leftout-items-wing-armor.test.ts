import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

/** The Treasures of Doom's Cloak of Light, altered by a tailor at a soul forge into the Wing Armor of Light (High Seas). */

const TAILORING = SKILL_NAMES.indexOf('Tailoring');
const [SOUL_FORGE, SEWING_KIT] = [0x4263, 0x0f9d];

test('a grandmaster tailor at a soul forge alters the Cloak of Light into the Wing Armor of Light', async () => {
  const s = scene();
  // The test world's trades are a few; the tailor's is wanted here.
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Tailoring: { skill: TAILORING, chanceAtMin: 0.5, recipes: [] },
    },
  };
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const tailor = s.person(1, 'Tay', 30, 30, { [TAILORING]: 100 });
  const me = s.scripts.being(tailor);
  s.world.items.create(SOUL_FORGE, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  const kit = s.scripts.thing(s.give(tailor, SEWING_KIT));
  const cloak = me.give('cloak of light')!;
  assert.equal(cloak.data['cliloc'], 1155608);
  const crafting = s.world.services.get('crafting') as unknown as {
    alter(by: Being, means: { tool: Thing }, thing: Thing): void;
  };
  crafting.alter(me, { tool: kit }, cloak);
  assert.deepEqual(s.clilocs(tailor), [1094727], 'You have altered the item.');
  assert.equal(cloak.exists, false);
  const wings = me.pack!.contents().find((one) => one.kind === 'wing armor of light');
  assert.ok(wings);
  assert.equal(wings.data['cliloc'], 1155683, 'Wing Armor of Light');
  assert.deepEqual(wings.data['properties'], { nightSight: 1, regenHits: 2, hitChance: 5 });
  assert.equal(wings.data['altered'], true);
  assert.equal(wings.data['alterTo'], undefined);
  assert.equal(wings.wearers.race, 'gargoyle');
});

test('the Wing Armor of Light is not of the eras before High Seas', async () => {
  const s = scene();
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.equal(s.scripts.being(s.person(1, 'Tay', 30, 30)).give('wing armor of light'), undefined);
});
