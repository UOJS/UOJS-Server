import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EraKey } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import { scene } from './support/scene.ts';

/** Publish 53 (June 2008, Mondain's Legacy): tinkers sell the statuette engraving tool, which engraves a monster statuette. */

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

async function tinkerAsks(era: EraKey): Promise<number | undefined> {
  const s = await world(era);
  s.scripts.engine.makeCreature('tinker', { map: 0, x: 30, y: 30, z: 0 }, 0);
  const trade = s.world.services.get('trade') as unknown as {
    priceOf(graphic: number, kind?: string): number | undefined;
  };
  const named = s.scripts.named('statuette engraving tool');
  return named && trade.priceOf(named.itemId, named.kind);
}

test("a tinker sells the statuette engraving tool from Mondain's Legacy for 1253, not before", async () => {
  assert.equal(await tinkerAsks('ml'), 1253);
  assert.equal(await tinkerAsks('se'), undefined);
});

test('the tool engraves a monster statuette, not a weapon, and wears out after ten', async () => {
  const s = await world('ml');
  const pat = s.person(1, 'Pat', 40, 40);
  const being = s.scripts.being(pat);
  const tool = being.give('statuette engraving tool')!;
  assert.equal(tool.data['uses'], 10);
  assert.equal(tool.data['cliloc'], 1080201);
  const statuette = being.give('dragon statuette')!;
  const sword = being.give('longsword')!;

  s.scripts.use(pat, s.world.items.get(tool.serial)!);
  assert.equal(s.clilocs(pat).at(-1), 1072357, 'Select an object to engrave.');
  s.pick(pat, s.world.items.get(sword.serial)!);
  assert.equal(s.clilocs(pat).at(-1), 1072309, 'not a weapon');

  const engrave = (text: string) => {
    s.scripts.use(pat, s.world.items.get(tool.serial)!);
    s.pick(pat, s.world.items.get(statuette.serial)!);
    const packet = s.packets(pat, 0xb0).at(-1) ?? s.packets(pat, 0xdd).at(-1);
    const layout = packet?.toString('latin1').replaceAll(String.fromCharCode(0), '') ?? '';
    const okay = /\{ button \d+ \d+ 2074 \d+ 1 0 (\d+) \}/.exec(layout);
    assert.ok(okay, 'the engraving window');
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    answerGump(pat, serial, open.typeId, {
      button: Number(okay[1]),
      switches: [],
      text: new Map([[1, text]]),
    });
  };
  tool.set('uses', 1);
  engrave('Fluffy');
  assert.equal(statuette.data['engraved'], 'Fluffy');
  assert.equal(tool.exists, false, 'worn out at its last use');
  assert.equal(s.clilocs(pat).at(-1), 1044038, 'You have worn out your tool!');
});
