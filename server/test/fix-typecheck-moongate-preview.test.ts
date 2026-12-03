import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GATES, gatesIn } from '../scripts/game/world/public-moongates.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';

/**
 * The public moongate window's previews list only the facets of their era: Mondain's Legacy's has
 * no Ter Mur, which opens with Stygian Abyss. (The game asks the world whether a map is open;
 * sa-foundations.test.ts proves that side of the boundary.)
 */

const TER_MUR = 5;

test("each facet's era in the gates' list is its map's era in the world", () => {
  for (const gates of GATES) {
    const map = DEFAULT_MAPS.find((one) => one.id === gates.map);
    assert.ok(map, `map ${gates.map}`);
    assert.equal(gates.since, map.since, `${gates.facet}'s era`);
  }
});

test("the previews' gates have no Ter Mur before Stygian Abyss, and have it from then", () => {
  assert.deepEqual(
    gatesIn('ml').map((one) => one.map),
    [1, 0, 2, 3, 4],
    "Mondain's Legacy",
  );
  assert.equal(
    gatesIn('ml').some((one) => one.map === TER_MUR),
    false,
  );
  assert.deepEqual(
    gatesIn('sa').map((one) => one.map),
    [1, 0, 2, 3, 4, TER_MUR],
    'Stygian Abyss',
  );
  // Each further back has fewer: Britannia alone before Third Dawn, Felucca alone before Renaissance.
  assert.deepEqual(
    gatesIn('uor').map((one) => one.map),
    [1, 0],
  );
  assert.deepEqual(
    gatesIn('t2a').map((one) => one.map),
    [0],
  );
});
