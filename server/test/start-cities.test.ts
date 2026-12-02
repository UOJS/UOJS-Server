import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DEFAULT_START_CITIES, startCitiesNow } from '../src/world/definitions.ts';

describe('start cities', () => {
  test("the nine cities and Haven, on Trammel where it is open; Haven's inn by the era", () => {
    const lbr = startCitiesNow(DEFAULT_START_CITIES, { era: 'lbr', mapOpen: () => true });
    assert.equal(lbr.length, 10);
    assert.ok(lbr.every((city) => city.map === 1));
    assert.equal(lbr.at(-1)?.building, "Buckler's Hideaway");
    const aos = startCitiesNow(DEFAULT_START_CITIES, { era: 'aos', mapOpen: () => true });
    assert.equal(aos.at(-1)?.building, "Uzeraan's Mansion");
    // Mondain's Legacy's era has New Haven in place of the Haven of before.
    const ml = startCitiesNow(DEFAULT_START_CITIES, { era: 'ml', mapOpen: () => true });
    assert.equal(ml.length, 10);
    assert.deepEqual([ml.at(-1)?.city, ml.at(-1)?.building], ['New Haven', 'New Haven Bank']);
    assert.ok(!ml.some((city) => city.city === 'Haven'));
    // Where only Felucca is open, every city is on Felucca.
    assert.ok(
      startCitiesNow(DEFAULT_START_CITIES, { era: 'lbr', mapOpen: (id) => id === 0 }).every(
        (city) => city.map === 0,
      ),
    );
  });
});
