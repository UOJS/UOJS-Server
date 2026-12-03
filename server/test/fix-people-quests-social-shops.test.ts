import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scene } from './support/scene.ts';

/**
 * Shopkeepers: the innkeeper buys back contracts of employment, and the
 * tanner on Ter Mur sells the taxidermy kit beside the gargoyles' wares.
 */

async function world() {
  const s = scene();
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  return s;
}

describe('shopkeepers’ lists', () => {
  test('the innkeeper pays 626 for a contract of employment', async () => {
    const s = await world();
    assert.equal(
      s.world.content.creatures['innkeeper']!.vendor!.alsoBuys?.['contract of employment'],
      626,
    );
  });

  test('the tanner sells the taxidermy kit for 100,000 on Ter Mur as off it', async () => {
    const s = await world();
    const kits = s.world.content.creatures['tanner']!.vendor!.sells.filter(
      (one) => one.item === 'taxidermy kit',
    );
    assert.equal(kits.length, 2, 'one for off Ter Mur, one for on it');
    assert.ok(kits.every((one) => one.price === 100000));
    assert.ok(
      kits.some((one) => (one as { map?: number }).map === 5),
      'one of them on Ter Mur',
    );
    assert.ok(
      kits.some((one) => (one as { notOn?: number }).notOn === 5),
      'one off it',
    );
  });
});
