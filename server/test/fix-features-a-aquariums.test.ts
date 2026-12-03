import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creatureWords, heldView } from '../scripts/game/features/aquariums/index.ts';

/**
 * An aquarium creature is described by one rule in its tank's window and in
 * its tooltip: any hue at all, its kind's own included, is "of unusual color".
 */

const CRAB = 0x3afc; // a long claw crab, of its own colour 0x527
const OWN_HUE = 0x527;

describe('aquarium creatures described alike in the tank and in the pack', () => {
  test("a long claw crab of its kind's own colour reads as of unusual colour in both", () => {
    const inTank = heldView({ kind: 'long claw crab', graphic: CRAB, hue: OWN_HUE });
    assert.equal(inTank.words, 1074423); // A live aquarium creature of unusual color
    assert.equal(creatureWords(false, CRAB, OWN_HUE), inTank.words);
    const deadInTank = heldView({
      kind: 'long claw crab',
      graphic: CRAB,
      hue: OWN_HUE,
      dead: true,
    });
    assert.equal(deadInTank.words, 1074425);
    assert.equal(creatureWords(true, CRAB, OWN_HUE), deadInTank.words);
  });

  test('without a hue, plain; of a look beyond the first twenty, very unusual', () => {
    assert.equal(creatureWords(false, CRAB, 0), 1073622);
    assert.equal(creatureWords(true, CRAB, undefined), 1073623);
    assert.equal(creatureWords(false, 0x3b10, 0), 1074422);
    assert.equal(creatureWords(true, 0x3b10, OWN_HUE), 1074424);
  });
});
