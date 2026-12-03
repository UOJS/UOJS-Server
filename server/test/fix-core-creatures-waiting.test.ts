import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature } from '../src/scripting/index.ts';
import { Layer } from '../src/world/item.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * A saved creature whose kind is not loaded as the shard starts (its script failed, is switched
 * off, or is of another era) is not deleted: it waits, kept in the save with what it wore and
 * carried, and comes back once its kind loads again.
 */

const kind = creature('fixcorewaiter', {
  name: 'a waiting beast',
  bodies: [5],
  hits: [20, 20],
  damage: [1, 2],
  wrestling: 20,
});

/** Takes the test's kind out of those a scene builds in, as a script that will not load would be. */
function withoutKind(s: Scene): void {
  const list = (s.scripts as unknown as { builtIn: { kind: { key: string } }[] }).builtIn;
  const at = list.findIndex((entry) => entry.kind.key === kind.key);
  if (at >= 0) list.splice(at, 1);
}

describe('fix core: saved creatures whose kind is not loaded wait for it', () => {
  test('kept out of the world over restarts, and put back with its pack when its kind loads', async () => {
    const s = scene();
    s.scripts.builtin(kind);
    await s.scripts.load(null);
    const beast = s.npcs.spawn(kind.key, { map: 0, x: 40, y: 40, z: 0 }, 2)!;
    const pack =
      s.world.items.equippedOn(beast.serial, Layer.backpack) ??
      s.world.items.create(0x0e75, {
        kind: 'equipped',
        parent: beast.serial,
        layer: Layer.backpack,
      });
    const gold = s.world.items.create(
      0x0eed,
      { kind: 'container', parent: pack.serial, x: 1, y: 1 },
      77,
    );
    s.scripts.being(beast).data['note'] = 'kept';

    // The kind's script is gone at the next start.
    withoutKind(s);
    const first = s.restart();
    await first.scripts.load(null);
    assert.equal(
      first.world.mobiles.get(beast.serial),
      undefined,
      'not in the world without its kind',
    );
    assert.equal(first.world.items.get(pack.serial), undefined, 'its pack is out of the world');
    assert.equal(first.world.items.get(gold.serial), undefined);
    assert.ok(
      first.world.savedCreatures?.some((one) => one.serial === beast.serial),
      'it waits',
    );

    // Another restart while it waits: still kept.
    const second = first.restart();
    await second.scripts.load(null);
    assert.ok(second.world.savedCreatures?.some((one) => one.serial === beast.serial));

    // A new creature takes none of the waiting one's serials.
    const other = second.npcs.spawn('orc', { map: 0, x: 44, y: 40, z: 0 }, 2)!;
    assert.ok(other.serial !== beast.serial);

    // Its kind loads again (a script fixed and the scripts read again): it is back as it was.
    second.scripts.builtin(kind);
    await second.scripts.load(null);
    const back = second.world.mobiles.get(beast.serial);
    assert.ok(back?.npc, 'back under its own serial');
    assert.equal(second.scripts.being(back).data['note'], 'kept');
    assert.equal(second.world.items.get(pack.serial)?.place.kind, 'equipped');
    assert.equal(second.world.items.get(gold.serial)?.amount, 77);
    assert.equal(second.world.savedCreatures, undefined, 'nothing waits any more');

    // And it is saved as any other again.
    const third = second.restart();
    await third.scripts.load(null);
    assert.ok(third.world.mobiles.get(beast.serial)?.npc);
    assert.equal(third.world.items.get(gold.serial)?.amount, 77);
  });
});
