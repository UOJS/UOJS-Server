import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  EffectTooBigError,
  FIELDS,
  checkDefinition,
  disc,
  fromDefinition,
  look,
  pattern,
  plan,
  planDefinition,
  repeat,
  workOf,
} from '../scripts/game/_fx/index.ts';
import type { Definitions, Draft } from '../scripts/game/definitions/_api.ts';
import { scene } from './support/scene.ts';

/**
 * Audit fixes (crafting, housing and world; effects and windows): an effect
 * made on the panel can no longer run the shard out of memory, the paralyze
 * wall sounds as the spell is cast, and a definition renamed onto another's
 * name is refused.
 */

/** Repeats of `times`, three deep, over a disc of 30. */
const nested = (times: number) => ({
  repeat: {
    repeat: {
      repeat: { pattern: { disc: 30 }, looks: [{ graphic: 14089 }] },
      times,
    },
    times,
  },
  times,
});

describe('a staff-made effect cannot run the shard out of memory', () => {
  test('three repeats of 10 over a disc of 30 are refused at once, for the work they would be', () => {
    const began = performance.now();
    const planned = planDefinition(nested(10));
    assert.ok('error' in planned, 'refused');
    assert.match(planned.error, /more than the most, 100,000/);
    assert.match(planned.error, /repeat it fewer times, or make its shapes smaller/);
    assert.match(checkDefinition(nested(10)) ?? '', /more than the most, 100,000/);
    assert.ok(performance.now() - began < 1000, 'before anything is planned');
  });

  test('three repeats of 20 are refused for the repeats alone, naming the repeat', () => {
    const began = performance.now();
    const planned = planDefinition(nested(20));
    assert.ok('error' in planned);
    assert.match(planned.error, /\.times: .*8000 times over, more than the most, 1000/);
    assert.ok(performance.now() - began < 1000);
  });

  test('repeats in a list within repeats count too', () => {
    const said = checkDefinition({
      repeat: {
        sequence: [
          { wait: 0.1 },
          { repeat: { pattern: { burst: 2 }, looks: [{ graphic: 1 }] }, times: 50 },
        ],
      },
      times: 50,
    });
    assert.match(said ?? '', /2500 times over/);
  });

  test("a shape's own numbers are capped, each refusal saying what was asked and the most", () => {
    const shaped = (shape: Record<string, unknown>) =>
      checkDefinition({ pattern: shape, looks: [{ graphic: 1 }] });
    assert.match(
      shaped({ spiral: 5, turns: 500 }) ?? '',
      /\.pattern\.turns: is 500, more than the most, 20/,
    );
    assert.match(
      shaped({ star: 5, points: 9999 }) ?? '',
      /points: is 9999, more than the most, 36/,
    );
    assert.match(
      shaped({ scatter: 10, radius: 1e6 }) ?? '',
      /radius: is 1000000, more than the most, 30/,
    );
    assert.match(
      shaped({ funnel: { travel: 1000 } }) ?? '',
      /travel: is 1000, more than the most, 30/,
    );
    assert.match(
      shaped({ funnel: { height: 5000 } }) ?? '',
      /height: is 5000, more than the most, 120/,
    );
    assert.match(
      shaped({ funnel: { climb: 0.01 } }) ?? '',
      /climb: is 0.01, less than the least, 1/,
    );
    assert.match(
      shaped({ pillar: 100, climb: 0.5 }) ?? '',
      /climb: is 0.5, less than the least, 1/,
    );
    assert.match(shaped({ wall: 3, ahead: 400 }) ?? '', /ahead: is 400, more than the most, 30/);
    assert.match(
      shaped({ picture: ['x'.repeat(500)] }) ?? '',
      /500 letters long, more than the most, 80/,
    );
    assert.match(
      shaped({ tiles: [Array.from({ length: 4000 }, () => ({ dx: 0, dy: 0 }))] }) ?? '',
      /4000 tiles, more than the most, 3000/,
    );
    // Within them, as before.
    assert.equal(shaped({ spiral: 5, turns: 3 }), undefined);
    assert.equal(shaped({ funnel: { travel: 10, height: 80, climb: 8 } }), undefined);
  });

  test("a large effect within the limit still plans and is thinned to the player's share", () => {
    const definition = { repeat: { pattern: { disc: 10 }, looks: [{ graphic: 1 }] }, times: 20 };
    assert.equal(checkDefinition(definition), undefined);
    const planned = planDefinition(definition);
    assert.ok(!('error' in planned));
    assert.equal(planned.shots.length, 1500);
    assert.ok(planned.trimmed > 0);
  });

  test("a definition's numbers at their greatest are refused as they are read", () => {
    const definition = {
      repeat: { pattern: { disc: 30 }, looks: [{ graphic: 1 }] },
      times: '$times',
    };
    assert.equal(checkDefinition(definition, { times: 2 }), undefined);
    assert.throws(() => fromDefinition(definition, { times: 50 }), /more than the most, 100,000/);
  });

  test("a script's effect too big for `plan` is refused before it is worked out", () => {
    const huge = repeat(repeat(repeat(pattern(disc(30), look(1)), 50), 50), 50);
    assert.ok(workOf(huge, { most: 100_000 }) > 100_000);
    const began = performance.now();
    assert.throws(() => plan(huge), EffectTooBigError);
    assert.ok(performance.now() - began < 1000);
    // With a limit of its own, as asked.
    const small = pattern(disc(3), look(1));
    assert.throws(() => plan(small, { limit: 10 }), EffectTooBigError);
    assert.ok(plan(small).shots.length > 0);
  });

  test("the panel's check of a definition gets the refusal, not a crash", () => {
    const s = scene();
    const definitions = s.world.services.get('definitions') as unknown as Definitions;
    const said = definitions.check({
      kind: 'effect',
      name: 'too much',
      description: '',
      group: '',
      numbers: {},
      definition: nested(10),
    });
    assert.match(said ?? '', /more than the most, 100,000/);
    const saved = definitions.save(
      {
        kind: 'effect',
        name: 'too much',
        description: '',
        group: '',
        numbers: {},
        definition: nested(10),
      },
      'staff',
    );
    assert.ok('error' in saved);
  });
});

describe('the paralyze wall', () => {
  test('sounds as the spell is cast (0x20B), not as one is paralysed (0x204)', () => {
    assert.equal(FIELDS.paralyze.sound, 0x20b);
  });
});

describe('renaming a definition made on the panel', () => {
  const draft = (name: string, graphic: number): Draft => ({
    kind: 'effect',
    name,
    description: '',
    group: '',
    numbers: {},
    definition: { pattern: { point: true }, looks: [{ graphic }] },
  });

  test('onto the name of another is refused, and both are kept', () => {
    const s = scene();
    const definitions = s.world.services.get('definitions') as unknown as Definitions;
    assert.ok(!('error' in definitions.save(draft('first glow', 1), 'staff')));
    assert.ok(!('error' in definitions.save(draft('second glow', 2), 'staff')));
    const said = definitions.save(draft('second glow', 3), 'staff', { renamedFrom: 'first glow' });
    assert.ok('error' in said);
    assert.match(said.error, /already an effect called second glow/);
    const kept = definitions.list('effect');
    assert.deepEqual(kept.map((one) => one.name).sort(), ['first glow', 'second glow']);
    const second = kept.find((one) => one.name === 'second glow')!;
    assert.deepEqual(second.definition, draft('second glow', 2).definition, 'untouched');
  });

  test('onto a free name, or its own, it is renamed or saved as before', () => {
    const s = scene();
    const definitions = s.world.services.get('definitions') as unknown as Definitions;
    definitions.save(draft('first glow', 1), 'staff');
    assert.deepEqual(
      definitions.save(draft('First Glow', 4), 'staff', { renamedFrom: 'first glow' }),
      { saved: 'First Glow', new: false },
    );
    assert.deepEqual(
      definitions.save(draft('third glow', 5), 'staff', { renamedFrom: 'First Glow' }),
      {
        saved: 'third glow',
        new: true,
      },
    );
    assert.deepEqual(
      definitions.list('effect').map((one) => one.name),
      ['third glow'],
    );
  });
});
