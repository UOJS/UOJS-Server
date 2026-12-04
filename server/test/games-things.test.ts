import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import {
  allyCreature,
  earnedTooltip,
  foeCreature,
  gateItem,
  rewardItem,
} from '../scripts/game/games/_things.ts';

/**
 * A game's own things (games/_things.ts): the tooltip of a thing handed over, a reward's item, the
 * gate's item, and the creatures a game steers itself.
 */

const thingWith = (data: Record<string, unknown>) => {
  const set: Record<string, unknown> = {};
  return {
    data,
    set: (key: string, value: unknown) => void (set[key] = value),
    written: set,
  } as unknown as Thing & { written: Record<string, unknown> };
};

describe('the tooltip of a thing handed over', () => {
  test('a line each for who, when and what for, the client words 1060658 on', () => {
    const thing = thingWith({
      earnedBy: 'Dupre',
      earnedOn: '2026-12-04',
      feat: 'Holding the Ford',
    });
    assert.deepEqual(earnedTooltip(thing, { fallback: 'Earned holding a keep' }), [
      { cliloc: 1060658, args: 'Earned by\tDupre' },
      { cliloc: 1060659, args: 'On\t2026-12-04' },
      { cliloc: 1060660, args: 'For\tHolding the Ford' },
    ]);
  });

  test('only those written, in turn, and the first label as the game says', () => {
    assert.deepEqual(
      earnedTooltip(thingWith({ earnedBy: 'Iolo', feat: 'A ware' }), {
        by: 'Bought by',
        fallback: 'Bought with soul shards',
      }),
      [
        { cliloc: 1060658, args: 'Bought by\tIolo' },
        { cliloc: 1060659, args: 'For\tA ware' },
      ],
    );
    assert.deepEqual(earnedTooltip(thingWith({ earnedBy: 'Iolo' }), { fallback: 'x' }), [
      { cliloc: 1060658, args: 'Earned by\tIolo' },
    ]);
  });

  test('one with nothing written says only where it came from', () => {
    assert.deepEqual(
      earnedTooltip(thingWith({ feat: 'ignored' }), { fallback: 'Earned in the Gem Rush' }),
      [{ cliloc: 1042971, args: 'Earned in the Gem Rush' }],
    );
  });
});

describe("a reward's item", () => {
  const look = {
    kind: 'test cloak',
    name: "The Keep-Warden's Cloak",
    graphic: 0x1515,
    hue: 0x0497,
  };

  test('named with the article made small, worn as its look, blessed, with the tooltip', () => {
    const kind = rewardItem(look, { fallback: 'Earned holding a keep' });
    assert.equal(kind.key, 'test cloak');
    assert.equal(kind.script.name, "the Keep-Warden's Cloak");
    assert.equal(kind.script.graphic, 0x1515);
    assert.equal(kind.script.hue, 0x0497);
    assert.equal(kind.script.sameAs, 0x1515);
    const made = thingWith({});
    kind.script.onCreate!(made);
    assert.equal(made.written['blessed'], true);
    assert.deepEqual(kind.script.tooltip!(thingWith({})), [
      { cliloc: 1042971, args: 'Earned holding a keep' },
    ]);
    assert.equal(
      rewardItem({ ...look, name: "A Survivor's Cloak" }, { fallback: 'x' }).script.name,
      "a Survivor's Cloak",
    );
    assert.equal(
      rewardItem({ ...look, name: 'An Ankh' }, { fallback: 'x' }).script.name,
      'an Ankh',
    );
  });

  test('a ware: not blessed, not worn as its look, bought by', () => {
    const kind = rewardItem(look, {
      by: 'Bought by',
      fallback: 'Bought',
      worn: false,
      blessed: false,
    });
    assert.equal(kind.script.sameAs, undefined);
    assert.equal(kind.script.onCreate, undefined);
    assert.deepEqual(kind.script.tooltip!(thingWith({ earnedBy: 'Iolo' })), [
      { cliloc: 1060658, args: 'Bought by\tIolo' },
    ]);
  });

  test('more of its own: a use', () => {
    const used: string[] = [];
    const kind = rewardItem(look, {
      fallback: 'x',
      more: { onUse: (_thing: Thing, by: Being) => void used.push(by.name) },
    });
    kind.script.onUse!(thingWith({}), { name: 'Shamino' } as Being);
    assert.deepEqual(used, ['Shamino']);
  });
});

describe("a game's gate", () => {
  /** A gate on its tile, the game's service, and the clock of `later`. */
  function scene(serviceUp = true) {
    const later: (() => void)[] = [];
    const opened: string[] = [];
    const service = { useGate: (_gate: Thing, by: Being) => void opened.push(by.name) };
    let up = serviceUp;
    const engine = {
      service: (name: string) => (up && name === 'test-game' ? service : undefined),
      later: (_seconds: number, run: () => void) => void later.push(run),
    };
    const gate = {
      engine,
      exists: true,
      map: 1,
      spot: { x: 10, y: 20, z: 0 },
    } as unknown as Thing;
    const player = (name: string, at: { x: number; y: number; z: number }) => {
      const told: string[] = [];
      return {
        name,
        ...at,
        map: 1,
        isPlayer: true,
        dead: false,
        gone: false,
        connected: true,
        engine,
        told,
        tell: (words: string) => void told.push(words),
      } as unknown as Being & { told: string[]; x: number; y: number; z: number };
    };
    const tick = () => {
      for (const run of later.splice(0)) run();
    };
    return { gate, opened, player, tick, down: () => void (up = false) };
  }

  test('double-clicked, it opens the game; stood on for a second, too', () => {
    const kind = gateItem('test gate', {
      name: 'the Test Gate',
      graphic: 0x0dda,
      hue: 5,
      system: 'test-game',
    });
    assert.equal(kind.script.reach, 3);
    assert.equal(kind.script.onLook!({} as Thing, {} as Being), 'the Test Gate');
    const s = scene();
    const ada = s.player('Ada', { x: 10, y: 20, z: 0 });
    kind.script.onUse!(s.gate, ada);
    assert.deepEqual(s.opened, ['Ada']);
    kind.script.onStep!(s.gate, ada);
    assert.deepEqual(s.opened, ['Ada'], 'not before the second');
    s.tick();
    assert.deepEqual(s.opened, ['Ada', 'Ada']);
  });

  test('stepping off before the second, or a double-click meanwhile, opens nothing more', () => {
    const kind = gateItem('test gate', {
      name: 'the Test Gate',
      graphic: 0x0dda,
      system: 'test-game',
    });
    const s = scene();
    const ada = s.player('Ada', { x: 10, y: 20, z: 0 });
    kind.script.onStep!(s.gate, ada);
    ada.x = 11;
    s.tick();
    assert.deepEqual(s.opened, []);
    ada.x = 10;
    kind.script.onStep!(s.gate, ada);
    kind.script.onUse!(s.gate, ada);
    s.tick();
    assert.deepEqual(s.opened, ['Ada'], 'the double-click only');
  });

  test('far above it, only where the game says any height will do', () => {
    const s = scene();
    const high = s.player('Iolo', { x: 10, y: 20, z: 20 });
    const checked = gateItem('a', { name: 'a', graphic: 1, system: 'test-game' });
    checked.script.onStep!(s.gate, high);
    s.tick();
    assert.deepEqual(s.opened, []);
    const any = gateItem('b', { name: 'b', graphic: 1, system: 'test-game', height: false });
    any.script.onStep!(s.gate, high);
    s.tick();
    assert.deepEqual(s.opened, ['Iolo']);
  });

  test('with the game not running, it is dark; creatures open nothing', () => {
    const kind = gateItem('test gate', { name: 'the Test Gate', graphic: 1, system: 'test-game' });
    const s = scene(false);
    const ada = s.player('Ada', { x: 10, y: 20, z: 0 });
    kind.script.onUse!(s.gate, ada);
    assert.deepEqual(ada.told, ['The gate is dark.']);
    const beast = { ...ada, isPlayer: false } as unknown as Being;
    kind.script.onUse!(s.gate, beast);
    assert.deepEqual(s.opened, []);
  });
});

describe("a game's own creatures", () => {
  test('a foe: stripped to a body, a voice and hits, steered by the game', () => {
    const kind = foeCreature(
      'horde rat',
      { name: 'a rat', body: 238, sound: 204, hits: 12 },
      'test-game',
    );
    assert.equal(kind.key, 'horderat');
    assert.deepEqual(kind.script.bodies, [238]);
    assert.equal('hue' in kind.script, false);
    assert.deepEqual(kind.script.hits, [12, 12]);
    assert.equal(kind.script.notoriety, 'murderer');
    assert.equal(kind.script.aggroRange, 0);
    assert.deepEqual(kind.script.loot, []);
    const self = { data: {} as Record<string, unknown> };
    kind.script.onSpawn!(self as never);
    assert.equal(self.data['steeredBy'], 'test-game');
    assert.equal(
      foeCreature('x', { name: 'x', body: 1, hue: 7, sound: 1, hits: 1 }, 's').script.hue,
      7,
    );
  });

  test("one on the party's side: blue, never harmed, dressed as said", () => {
    const wolf = allyCreature(
      'test wolf',
      { name: 'a familiar', body: 23, hue: 0x455, sound: 229 },
      'test-game',
    );
    assert.equal(wolf.script.notoriety, 'innocent');
    assert.equal(wolf.script.invulnerable, true);
    assert.deepEqual(wolf.script.hits, [100, 100]);
    assert.equal(wolf.script.int, 10);
    assert.equal('wears' in wolf.script, false);
    const archer = allyCreature(
      'test archer',
      { name: 'an archer', body: 400, hue: 0x83ea, sound: 0, int: 50, wears: [[0x13b2, 2, 0]] },
      'test-game',
    );
    assert.equal(archer.script.int, 50);
    assert.deepEqual(archer.script.wears, [[0x13b2, 2, 0]]);
    const self = { data: {} as Record<string, unknown> };
    archer.script.onSpawn!(self as never);
    assert.equal(self.data['steeredBy'], 'test-game');
  });
});
