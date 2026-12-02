import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { readScripts } from '../src/scripting/runtime.ts';
import { graphicNamed } from '../src/world/item-names.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { GAME, GAME_DIR } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** The monsters whose files begin with a letter from m to z: what they carry, and what a few of them do. */

const SOUND = 0x54;
const ERAS = ['t2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'ej'];

interface Line {
  item?: string | number | readonly (string | number)[];
  since?: string;
}
interface Kind {
  made: string;
  key: string;
  script: {
    since?: string;
    aggroRange?: number;
    bleedImmune?: boolean;
    dispels?: boolean;
    poisonImmune?: number;
    treasureLevel?: number;
    ranged?: { range: number };
    name?: string;
    loot?: readonly Line[];
  };
}

describe('the monsters from m to z', () => {
  let kinds: Kind[];
  before(async () => {
    kinds = (
      (await readScripts(GAME_DIR, (file) =>
        /^creatures\/monsters\/[^/]+\/[m-z][^/]*\.ts$/.test(file),
      )) as unknown as Kind[]
    ).filter((kind) => kind.made === 'creature');
  });
  const kind = (key: string): Kind['script'] => {
    const found = kinds.find((one) => one.key === key);
    assert.ok(found, `no creature ${key}`);
    return found.script;
  };
  const withThem = (...keys: string[]): ReturnType<typeof scene> => {
    const s = scene();
    for (const one of kinds) if (keys.includes(one.key)) s.scripts.builtin(one as never);
    return s;
  };
  const sounds = (s: ReturnType<typeof scene>, to: Mobile): number[] =>
    s.packets(to, SOUND).map((p) => p.readUInt16BE(2));

  test('what each carries is a thing the server knows, and of no later era than its creature or its line', () => {
    assert.ok(kinds.length > 180, `${kinds.length} read`);
    const items = new Map(
      (GAME as unknown as { made: string; key: string; script: { since?: string } }[])
        .filter((one) => one.made === 'item')
        .map((one) => [one.key, one.script.since]),
    );
    for (const { key, script } of kinds) {
      for (const line of script.loot ?? []) {
        const names =
          line.item === undefined ? [] : typeof line.item === 'object' ? line.item : [line.item];
        for (const name of names) {
          if (typeof name === 'number') continue;
          const scripted = items.has(name.toLowerCase());
          assert.ok(
            scripted || graphicNamed(name) !== undefined,
            `${key} carries "${name}", which is nothing`,
          );
          const from = scripted ? items.get(name.toLowerCase()) : undefined;
          if (from === undefined) continue;
          const gate = Math.max(ERAS.indexOf(script.since ?? ''), ERAS.indexOf(line.since ?? ''));
          assert.ok(
            gate >= ERAS.indexOf(from),
            `${key} carries "${name}" before ${from}, the era it is of`,
          );
        }
      }
    }
  });

  test('what the game says of them that their numbers alone do not', () => {
    // Those no bleeding harms: the elementals of Shame, the vile ones of Shadowguard, the held vollem.
    for (const key of [
      'moltenearthelemental',
      'mudelemental',
      'shameearthelemental',
      'shamegreaterpoisonelemental',
      'stoneelemental',
      'vilewaterelemental',
      'viletreefellow',
      'vollemheld',
    ])
      assert.equal(kind(key).bleedImmune, true, `${key} bleeds`);
    // Those that send back what is summoned against them while they are wild.
    for (const key of [
      'serpentinedragon',
      'shadowwyrm',
      'shadowguardgreaterdragon',
      'stygiandrake',
      'skeletaldragon',
      'vollem',
      'vollemheld',
    ])
      assert.equal(kind(key).dispels, true, `${key} does not dispel`);
    // Those no poison harms.
    for (const key of ['minionofscelestus', 'parasiticeel', 'voidmanifestation'])
      assert.equal(kind(key).poisonImmune, 4, `${key} can be poisoned`);
    // The void's creatures go for people.
    for (const key of ['relanord', 'usagralemballem', 'vasanord'])
      assert.equal(kind(key).aggroRange, 10, key);
    assert.deepEqual([kind('relanord').since, kind('vasanord').since], ['sa', 'sa']);
    // A vampire mongbat only fights back.
    assert.equal(kind('vampiremongbat').aggroRange, 0);
    assert.deepEqual(
      [
        kind('toxicelemental').treasureLevel,
        kind('meereternal').treasureLevel,
        kind('wandererofthevoid').treasureLevel,
        kind('soulboundbattlemage').treasureLevel,
        kind('brigandcannibalmage').treasureLevel,
      ],
      [2, 5, 4, 2, 1],
    );
    assert.equal(kind('twistedholidaytree').name, 'a twisted holiday tree');
    assert.equal(kind('orcscout').ranged?.range, 10);
  });

  test('a sand vortex blasts whoever it fights with sand, and an orc bomber throws bombs from afar', async () => {
    const s = withThem('sandvortex', 'orcbomber');
    await s.scripts.load(null);
    const hunter = s.person(1, 'Hunter', 30, 30);
    const vortex = s.npcs.spawn('sandvortex', { map: 0, x: 36, y: 30, z: 0 }, 0);
    assert.ok(vortex);
    s.clock.advance(3000);
    assert.ok(sounds(s, hunter).includes(0x4cf), 'no sand was heard');
    assert.ok(hunter.hits < hunter.hitsMax, 'the sand did nothing');
    assert.deepEqual(s.scripts.errors, []);
    s.npcs.remove(vortex);

    s.combat.setHits(hunter, hunter.hitsMax);
    const bomber = s.npcs.spawn('orcbomber', { map: 0, x: 39, y: 30, z: 0 }, 0);
    assert.ok(bomber);
    let struckFrom = 0;
    for (let tick = 0; tick < 30 && struckFrom === 0; tick++) {
      s.clock.advance(100);
      if (hunter.hits < hunter.hitsMax)
        struckFrom = Math.max(Math.abs(bomber.x - hunter.x), Math.abs(bomber.y - hunter.y));
    }
    assert.ok(struckFrom > 1, `its bomb should land before it is within reach: ${struckFrom}`);
    assert.deepEqual(s.scripts.errors, []);
  });

  test("a scorpion's sting poisons: half its blows, and with greater poison most of the time", async () => {
    for (const [key, luck, level] of [
      ['scorpion', 0, 2],
      ['speckledscorpion', 0.45, 2],
    ] as const) {
      const s = withThem(key);
      await s.scripts.load(null);
      const hunter = s.person(1, 'Hunter', 30, 30);
      const scorpion = s.npcs.spawn(key, { map: 0, x: 31, y: 30, z: 0 }, 0);
      assert.ok(scorpion);
      withLuck(luck, () => {
        for (let second = 0; second < 12 && hunter.poison === undefined; second++) {
          s.combat.setHits(hunter, hunter.hitsMax);
          s.clock.advance(1000);
        }
      });
      assert.equal(hunter.poison?.level, level, `${key} did not poison`);
    }
  });

  test('slimes and sea serpents are each of one of their colours', async () => {
    const s = withThem('slime', 'seaserpent');
    await s.scripts.load(null);
    for (let i = 0; i < 12; i++) {
      const slime = s.npcs.spawn('slime', { map: 0, x: 30 + i, y: 30, z: 0 }, 0);
      const serpent = s.npcs.spawn('seaserpent', { map: 0, x: 30 + i, y: 34, z: 0 }, 0);
      assert.ok(slime && serpent);
      assert.ok(slime.hue >= 2201 && slime.hue <= 2224, `a slime of colour ${slime.hue}`);
      assert.ok(serpent.hue >= 0x530 && serpent.hue <= 0x538, `a serpent of colour ${serpent.hue}`);
    }
  });

  test('the white wyrm and the plague spawn, which the extracted data cannot make, are made from their scripts', async () => {
    const s = withThem('whitewyrm', 'plaguespawn');
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const wyrm = s.world.content.creatures['whitewyrm'];
    assert.deepEqual(
      [wyrm?.bodies, wyrm?.hits, wyrm?.taming, wyrm?.petSlots, wyrm?.fame, wyrm?.hideKind],
      [[180, 49], [433, 456], 96.3, 3, 18000, 'barbed'],
    );
    assert.ok(s.npcs.spawn('whitewyrm', { map: 0, x: 30, y: 30, z: 0 }, 0));
    const shapes = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const spawn = s.npcs.spawn('plaguespawn', { map: 0, x: 30 + (i % 10), y: 32, z: 0 }, 0);
      assert.ok(spawn);
      assert.ok(spawn.hue >= 0x11 && spawn.hue <= 0x1f, `a plague spawn of colour ${spawn.hue}`);
      shapes.add(spawn.body);
      s.npcs.remove(spawn);
    }
    for (const shape of shapes) assert.ok([51, 14, 31, 0x1d, 0x15].includes(shape), `${shape}`);
    assert.ok(shapes.has(51));
  });
});
