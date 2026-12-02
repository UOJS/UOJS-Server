import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { acceptableName } from '../src/accounts/name-rules.ts';

describe("a character's name, by the game's rules", () => {
  test('plain names, and the four marks between letters, are allowed', () => {
    for (const name of ['Bob', "Ty'r", 'Mary-Ann', 'Sir Dave', 'Jo.', 'Glen', 'Lane', 'Classy'])
      assert.equal(acceptableName(name), true, name);
  });

  test('a title at the start is refused, whatever follows', () => {
    for (const name of ['Lord Bob', 'Lady Ann', 'GM Joe', 'Gmork', 'Seer', 'Admin', 'Lordan'])
      assert.equal(acceptableName(name), false, name);
  });

  test('an offensive word, or a word of rank or of the game, is refused as a word of its own', () => {
    for (const name of ['Bob Smith', 'Grandmaster', 'Ass', 'Dan the-Mage', 'Lord British', 'Shit'])
      assert.equal(acceptableName(name), false, name);
    // Inside a longer word it is no word of its own.
    for (const name of ['Smithers', 'Classic', 'Cumberland', 'Masterson'])
      assert.equal(acceptableName(name), true, name);
  });

  test('a mark at the start, two together, digits, and names too short or long are refused', () => {
    for (const name of ["'Bob", 'Bo--b', 'Bob2', 'B', 'Abcdefghijklmnopq'])
      assert.equal(acceptableName(name), false, name);
  });
});
