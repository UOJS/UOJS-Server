import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature } from '../src/scripting/index.ts';
import { attachMovement } from '../src/network/handlers/movement.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bodyTypeOf, parseMobTypes } from '../src/world/body-types.ts';
import { scene, withLuck } from './support/scene.ts';

const TRACKING = SKILL_NAMES.indexOf('Tracking');
const EAST = 2;

describe('tracking', () => {
  test('the client says what sort each body is; without its file, a body is guessed by its number', () => {
    const types = parseMobTypes(
      '# Animation types\n# ID\tTYPE\tFLAGS\n1\tMONSTER\t0\n23\tANIMAL\t20\n400\tHUMAN\t0\n150\tSEA_MONSTER\t0\n987\tEQUIPMENT\t0\n',
    );
    assert.deepEqual(
      [1, 23, 400, 150, 987].map((body) => bodyTypeOf(types, body)),
      ['monster', 'animal', 'human', 'sea monster', 'equipment'],
    );
    assert.deepEqual(
      [12, 200, 401].map((body) => bodyTypeOf(undefined, body)),
      ['monster', 'animal', 'human'],
    );
  });

  test('asked what to track, a tracker is shown the nearest of that sort, and the arrow follows the one chosen until it is lost', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test ettin', {
        name: 'an ettin',
        bodies: [18],
        hits: [50, 50],
        damage: [1, 2],
        wrestling: 30,
        stepSeconds: 10_000,
      }),
    );
    await s.scripts.load(null);
    const tracker = s.person(1, 'Tracker', 30, 30, { [TRACKING]: 100 });
    const near = s.npcs.spawn('testettin', { map: 0, x: 34, y: 30, z: 0 }, 0);
    const far = s.npcs.spawn('testettin', { map: 0, x: 38, y: 30, z: 0 }, 0);
    s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(near && far);
    // Held where they stand, so that the arrow is checked against where they are put, not a step taken meanwhile
    // (a creature's first step comes at once, however slow its pace).
    for (const ettin of [near, far]) s.scripts.being(ettin).setFrozen(true);
    const press = (button: number): void => {
      const [serial, open] = [...tracker.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'no window is open');
      s.answer(tracker, serial, open.typeId, button);
    };
    withLuck(0, () => s.skills.use(tracker, TRACKING));
    assert.equal(s.clilocs(tracker).at(-1), 1011350);
    press(2); // monsters
    assert.equal(s.clilocs(tracker).at(-1), 1018093);
    press(1); // the nearer ettin
    s.clock.advance(300);
    const arrows = s.packets(tracker, 0xba);
    assert.ok(arrows.length > 0, 'the arrow is shown');
    // Where it stood when chosen: an ettin may come on a step meanwhile.
    assert.deepEqual(
      [arrows[0]?.readUInt8(1), arrows[0]?.readUInt16BE(2), arrows[0]?.readUInt16BE(4)],
      [1, 34, 30],
    );
    // It follows its quarry, and loses it beyond twice the range.
    s.world.relocate(near, { x: 36, y: 31, z: 0 });
    near.npc && (near.npc.home = { x: 36, y: 31 });
    s.clock.advance(2600);
    assert.equal(s.packets(tracker, 0xba).at(-1)?.readUInt16BE(2), near.x);
    s.world.relocate(near, { x: 30 + 41, y: 30, z: 0 });
    s.clock.advance(2600);
    assert.equal(s.packets(tracker, 0xba).at(-1)?.readUInt8(1), 0);
    assert.equal(s.clilocs(tracker).at(-1), 503177);
  });

  test('without the skill, no evidence', async () => {
    const s = scene();
    await s.scripts.load(null);
    const tracker = s.person(1, 'Novice', 30, 30);
    s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0);
    withLuck(0.99, () => s.skills.use(tracker, TRACKING));
    const [serial, open] = [...tracker.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    s.answer(tracker, serial, open.typeId, 1);
    assert.equal(s.clilocs(tracker).at(-1), 1018092);
  });
});

describe('pushing past others', () => {
  test('a necromancer in Wraith Form walks through anyone, tired or not, and pushes nobody', () => {
    const s = scene();
    const { mobile, step } = walker(s, 1, 'Wraith');
    s.person(2, 'Other', 31, 30);
    mobile.stam = mobile.stamMax - 1;
    step();
    assert.deepEqual([mobile.x, mobile.y], [30, 30], 'stopped while in their own shape');
    s.world.handleOf = (who) => who as never;
    s.world.services.set('necromancy', {
      formOf: (who: unknown) => (who === mobile ? 'wraith form' : undefined),
    });
    step();
    assert.deepEqual([mobile.x, mobile.y], [31, 30]);
    assert.equal(mobile.stam, mobile.stamMax - 1, 'nothing is spent');
    assert.ok(!s.clilocs(mobile).includes(1019042));
  });

  /** A player facing east, who steps by the client's own requests. */
  function walker(
    s: ReturnType<typeof scene>,
    serial: number,
    name: string,
  ): { mobile: Mobile; step: () => void } {
    const mobile = s.person(serial, name, 30, 30);
    attachMovement(s.world, mobile, s.clock);
    // The number the server expects next: after a refusal, the client starts again at nothing.
    const send = (): void => {
      mobile.pacer?.submit({ direction: EAST, sequence: mobile.moveSequence });
      s.clock.advance(500);
    };
    send(); // turns to face east
    return { mobile, step: send };
  }

  test('at full stamina a player pushes past for ten of it; short of it, not at all; the dead are no obstacle', () => {
    const s = scene();
    const { mobile, step } = walker(s, 1, 'Pusher');
    const other = s.person(2, 'Other', 31, 30);
    mobile.stam = mobile.stamMax - 1;
    step();
    assert.deepEqual([mobile.x, mobile.y], [30, 30], 'short of full stamina, stopped');
    mobile.stam = mobile.stamMax;
    step();
    assert.deepEqual([mobile.x, mobile.y], [31, 30]);
    assert.equal(mobile.stam, mobile.stamMax - 10);
    assert.equal(s.clilocs(mobile).at(-1), 1019042);
    // A ghost stands in nobody's way.
    const ghost = s.person(3, 'Ghost', 32, 30);
    ghost.dead = true;
    const stam = mobile.stam;
    step();
    assert.deepEqual([mobile.x, mobile.y, mobile.stam], [32, 30, stam]);
    void other;
  });
});
