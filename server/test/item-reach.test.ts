import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scene } from './support/scene.ts';

const TOO_FAR = 'That is too far away.';

/** What is used from further off than the two paces of anything, and from how far. */
const FROM: readonly (readonly [kind: string, tiles: number])[] = [
  ['runebook', 3],
  ['doom lamp box', 3],
  ['marble fireplace', 3],
  ['roasting pig on a spit', 3],
  ['bazaar stall sign', 3],
  ['card of semidar', 3],
  ['magincia plot stone', 4],
  ['potted coffee plant', 4],
  ['eodonian wall map', 5],
  ['vendor rental contract', 5],
];

test('what may be used from further than two paces hears of it there, and no further', async () => {
  const s = scene();
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  let x = 20;
  for (const [kind, tiles] of FROM) {
    // Each in a row of its own, so that none is in the way of another.
    const y = x++;
    const thing = s.scripts.createItem(kind, { kind: 'world', map: 0, x: 30, y, z: 0 });
    assert.ok(thing, kind);
    /** Whether the server itself turned the click away, before the thing's own script was asked. */
    const turnedAway = (serial: number, off: number): boolean => {
      const who = s.person(serial, 'Who', 30 + off, y);
      s.scripts.use(who, thing);
      return s.told(who).includes(TOO_FAR);
    };
    assert.equal(turnedAway(y * 2, tiles), false, `${kind} from ${tiles}`);
    assert.equal(turnedAway(y * 2 + 1, tiles + 1), true, `${kind} from ${tiles + 1}`);
  }
});
