import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clientVersion } from '@uojs/protocol';
import { mobileStatus } from '../src/network/outgoing/world.ts';
import type { EraKey } from '../src/world/eras.ts';
import { sendStatus } from '../src/world/status.ts';
import { scene } from './support/scene.ts';

/**
 * A player's own status bar (0x11) from Mondain's Legacy on: layout 5, with
 * the weight limit and the player's race, so that an elf is shown as one.
 */

const LAYOUT = 42,
  MAX_WEIGHT = 66,
  RACE = 68;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

describe('the status bar', () => {
  test("from Mondain's Legacy on it is layout 5 for any client, with the player's race", async () => {
    const s = await world('ml');
    const human = s.person(1, 'Human', 30, 30);
    const elf = s.person(2, 'Elf', 31, 30);
    assert.ok(s.scripts.being(elf).setRace('elf'));
    for (const m of [human, elf]) sendStatus(s.world, m);
    const human0x11 = s.packets(human, 0x11).at(-1)!;
    const elf0x11 = s.packets(elf, 0x11).at(-1)!;
    assert.equal(human0x11[LAYOUT], 5);
    assert.equal(human0x11[RACE], 1, 'human');
    assert.equal(elf0x11[LAYOUT], 5);
    assert.equal(elf0x11[RACE], 2, 'elf');
    assert.ok(elf0x11.readUInt16BE(MAX_WEIGHT) > 0, 'the weight limit');
    // A gargoyle, as the client numbers races.
    const gargoyle = s.person(3, 'Gargoyle', 32, 30);
    gargoyle.race = 'gargoyle';
    assert.equal(
      mobileStatus(gargoyle, { gold: 0, armour: 0, weight: 0, maxWeight: 400 }, undefined, true)[
        RACE
      ],
      3,
    );
  });

  test('before it, layout 4 for an older client, and 5 (a human) for one from 6.0.1.7', async () => {
    const s = await world('se');
    const old = s.person(1, 'Old', 30, 30);
    sendStatus(s.world, old);
    assert.equal(s.packets(old, 0x11).at(-1)![LAYOUT], 4);
    const fresh = s.person(2, 'Fresh', 31, 30);
    fresh.client = { ...fresh.client!, version: clientVersion(7, 0, 15, 1) };
    sendStatus(s.world, fresh);
    const sent = s.packets(fresh, 0x11).at(-1)!;
    assert.deepEqual([sent[LAYOUT], sent[RACE]], [5, 1]);
    // Its length: what layout 5 carries and no more (no layout 6 figures).
    assert.equal(sent.readUInt16BE(1), sent.length);
    assert.equal(sent.length, 91);
  });

  test('before Age of Shadows, layout 3 for an older client: no resistances, luck, damage or tithing', async () => {
    const s = await world('lbr');
    const old = s.person(1, 'Old', 30, 30);
    sendStatus(s.world, old);
    const sent = s.packets(old, 0x11).at(-1)!;
    assert.equal(sent[LAYOUT], 3);
    // It ends with the stat cap and the two follower counts.
    assert.equal(sent.readUInt16BE(1), sent.length);
    assert.equal(sent.length, 70);
    // From Age of Shadows the same client gets layout 4, with those figures.
    const aos = await world('aos');
    const later = aos.person(1, 'Later', 30, 30);
    sendStatus(aos.world, later);
    const four = aos.packets(later, 0x11).at(-1)!;
    assert.deepEqual([four[LAYOUT], four.length], [4, 88]);
    // A client from 6.0.1.7 still gets the weight limit, so layout 5, whatever the era.
    const fresh = s.person(2, 'Fresh', 31, 30);
    fresh.client = { ...fresh.client!, version: clientVersion(7, 0, 15, 1) };
    sendStatus(s.world, fresh);
    assert.equal(s.packets(fresh, 0x11).at(-1)![LAYOUT], 5);
  });
});
