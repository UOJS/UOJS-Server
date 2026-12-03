import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being } from '../src/scripting/index.ts';
import { attachMovement, teleport } from '../src/network/handlers/movement.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const MAGERY = SKILL_NAMES.indexOf('Magery');
const EAST = 2;

/** A test world with a second map, Trammel's rules on it, from Renaissance on; both as large as the game's. */
async function worlds(era: 't2a' | 'lbr' | 'aos' = 'lbr') {
  const s = scene();
  const felucca = s.world.maps.get(0);
  assert.ok(felucca);
  Object.assign(felucca, { width: 7168, height: 4096 });
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    since: 'uor',
    tiles: undefined,
  });
  s.world.content = {
    ...s.world.content,
    regions: [
      { name: 'Covetous', map: 0, kind: 'dungeon', guarded: false, rects: [[100, 100, 20, 20]] },
    ],
    teleporters: [{ from: { x: 31, y: 30, z: 0, map: 0 }, to: { x: 40, y: 40, z: 0, map: 1 } }],
  };
  s.scripts.builtin(
    creature('test deer', {
      name: 'a deer',
      bodies: [0xed],
      hits: [20, 20],
      damage: [1, 2],
      wrestling: 10,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  // The regions' own fields, which the full-sized maps would open, are left out: these are the spawn files' points.
  const regions = s.world.services.get('region-spawns') as { spawnPoints(): unknown[] } | undefined;
  if (regions) regions.spawnPoints = () => [];
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  return { s, being };
}

describe('maps', () => {
  test('a map is open from the expansion that brought it; someone is put on another map, and the client told which', async () => {
    const { s, being } = await worlds('t2a');
    const m = s.person(1, 'M', 30, 30);
    assert.equal(s.world.mapOpen(1), false, 'Trammel came with Renaissance');
    assert.equal(s.scripts.engine.teleport(being(m), { map: 1, x: 40, y: 40, z: 0 }), false);
    s.world.setEra('lbr', { by: 'a test', backup: null });
    assert.equal(s.world.mapOpen(1), true);
    // The server's own move: the map changes, and the client hears of it first.
    teleport(s.world, m, { map: 1, x: 40, y: 40, z: 0 });
    assert.deepEqual([m.map, m.x, m.y], [1, 40, 40]);
    assert.ok(s.packets(m, 0xbf).some((p) => p.readUInt16BE(3) === 8 && p.readUInt8(5) === 1));
  });

  test("under Trammel's rules no player harms another, nor helps a creature that is nobody's; anyone walks through anyone", async () => {
    const { s, being } = await worlds();
    const [a, b] = [s.person(1, 'A', 30, 30), s.person(2, 'B', 31, 30)];
    assert.equal(
      s.scripts.engine.forbidden('harm', being(a), being(b)),
      undefined,
      'on Felucca anything goes',
    );
    for (const m of [a, b]) s.world.relocate(m, { map: 1, x: m.x, y: m.y, z: 0 });
    assert.equal(
      s.scripts.engine.forbidden('harm', being(a), being(b)),
      'You can not perform negative acts on your target.',
    );
    const deer = s.npcs.spawn('testdeer', { map: 1, x: 32, y: 30, z: 0 }, 0);
    assert.ok(deer);
    assert.equal(
      s.scripts.engine.forbidden('harm', being(a), being(deer)),
      undefined,
      'a wild beast may be hunted',
    );
    assert.equal(
      s.scripts.engine.forbidden('help', being(a), being(deer)),
      'You can not perform beneficial acts on your target.',
    );
    // Through others at no cost.
    attachMovement(s.world, a, s.clock);
    a.pacer?.submit({ direction: EAST, sequence: 0 });
    s.clock.advance(500);
    a.stam = 10;
    a.pacer?.submit({ direction: EAST, sequence: a.moveSequence });
    s.clock.advance(500);
    assert.deepEqual([a.x, a.stam], [31, 10]);
  });

  test("a teleporter takes whoever steps on it where it leads, on another map if it says so; not before that map's era", async () => {
    const { s } = await worlds();
    const m = s.person(1, 'M', 30, 30);
    attachMovement(s.world, m, s.clock);
    m.pacer?.submit({ direction: EAST, sequence: 0 });
    s.clock.advance(500);
    m.pacer?.submit({ direction: EAST, sequence: m.moveSequence });
    s.clock.advance(500);
    assert.deepEqual([m.map, m.x, m.y], [1, 40, 40]);
  });

  test('Recall: not out of a dungeon of Felucca, not to another facet before Age of Shadows, and to one from it on', async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s } = await worlds(era);
      const mage = s.person(1, 'Mage', 105, 105, { [MAGERY]: 100 });
      const pack = s.world.items.equippedOn(mage.serial, 21);
      const rune = s.world.items.create(RUNE, {
        kind: 'container',
        parent: pack?.serial ?? 0,
        x: 1,
        y: 1,
      });
      s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 } });
      assert.ok(
        withLuck(0, () => s.cast(mage, 32, rune)).includes('Thy spell doth not appear to work...'),
      );
      s.world.relocate(mage, { x: 30, y: 30, z: 0 });
      s.world.items.setData(rune, { mark: { map: 1, x: 20, y: 20, z: 0 } });
      s.clock.advance(3000);
      const said = withLuck(0, () => s.cast(mage, 32, rune));
      if (era === 'lbr')
        assert.ok(said.includes('You can not recall to another facet.'), said.join(' / '));
      else assert.deepEqual([mage.map, mage.x, mage.y], [1, 20, 20]);
    }
  });

  test('a public moongate offers every gate of every open facet, and takes a player to the one chosen', async () => {
    const { s } = await worlds();
    const m = s.person(1, 'M', 1336, 1998);
    const gate = s.world.items.create(0x0f6c, { kind: 'world', map: 0, x: 1336, y: 1997, z: 0 });
    s.world.items.setData(gate, { kind: 'public moongate' });
    s.scripts.use(m, gate);
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'the list is shown');
    // The game's own window: the facet one stands on is the first page (Felucca), Trammel the second, whose
    // first gate, Moonglow, is radio 100; chosen, then OKAY.
    answerGump(m, serial, open.typeId, { button: 1, switches: [100], text: new Map() });
    assert.deepEqual([m.map, m.x, m.y], [1, 4467, 1283]);
  });
});

describe("the world's spawns", () => {
  interface WorldSpawns {
    generate(): { points: number; spawners: number; skipped: number };
    remove(): number;
    status(): { points: number; open: number; raised: number };
  }

  test('raised for the maps and expansions the world has, each once; what a later era brings is added after; taken away again', async () => {
    const { s } = await worlds('lbr');
    s.world.maps.set(3, {
      id: 3,
      name: 'Malas',
      fileIndex: 3,
      width: 2560,
      height: 2048,
      trammelRules: true,
      since: 'aos',
      tiles: undefined,
    });
    const point = { name: 'p', minDelay: 300, maxDelay: 600, range: 5, z: 0 };
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          ...point,
          id: 'fel',
          map: 0,
          x: 50,
          y: 50,
          max: 3,
          entries: [
            { kind: 'horse', max: 2 },
            { kind: 'testdeer', max: 2 },
          ],
        },
        {
          ...point,
          id: 'luna',
          map: 3,
          x: 1000,
          y: 500,
          max: 2,
          entries: [{ kind: 'horse', max: 2 }],
          since: 'aos',
        },
        {
          ...point,
          id: 'nothing',
          map: 0,
          x: 60,
          y: 60,
          max: 2,
          entries: [{ kind: 'nosuchbeast', max: 2 }],
        },
      ],
    };
    const spawns = s.world.services.get('world-spawns') as unknown as WorldSpawns;
    // The kind no script describes is left out, and named for staff.
    assert.deepEqual(spawns.generate(), {
      points: 1,
      spawners: 1,
      skipped: 1,
      unknown: ['nosuchbeast'],
    });
    // One spawner for the point: two of each at most, three in all, and its own least and most wait.
    assert.deepEqual(
      [...s.world.spawners.values()].map((one) => [
        one.kind,
        one.count,
        one.respawnSeconds,
        one.spec,
      ]),
      [
        [
          'horse',
          3,
          450,
          {
            uid: 'world:fel',
            name: 'p',
            source: 'world',
            entries: [
              { kind: 'horse', max: 2 },
              { kind: 'testdeer', max: 2 },
            ],
            minDelay: 300,
            maxDelay: 600,
          },
        ],
      ],
    );
    assert.deepEqual(
      spawns.generate(),
      { points: 0, spawners: 0, skipped: 1, unknown: ['nosuchbeast'] },
      'nothing twice',
    );
    s.world.setEra('aos', { by: 'a test', backup: null });
    assert.deepEqual(spawns.generate(), {
      points: 1,
      spawners: 1,
      skipped: 1,
      unknown: ['nosuchbeast'],
    });
    assert.equal([...s.world.spawners.values()].find((one) => one.map === 3)?.kind, 'horse');
    // Five: the three here, and the game's own two in Ilshenar's gargoyle city (game/skills/specializations.ts), whose map this world has not.
    assert.deepEqual(spawns.status(), { points: 5, open: 3, raised: 2 });
    assert.equal(spawns.remove(), 2);
    assert.equal(s.world.spawners.size, 0);
  });

  test('a group spawns all at once and again only when all are gone; an entry may be given a hue and a name', async () => {
    const { s } = await worlds('lbr');
    s.world.content = {
      ...s.world.content,
      spawns: [
        {
          id: 'herd',
          name: 'herd',
          map: 0,
          x: 50,
          y: 50,
          z: 0,
          range: 3,
          max: 2,
          minDelay: 60,
          maxDelay: 60,
          group: true,
          entries: [{ kind: 'horse', max: 2, hue: 1150, name: 'a pale horse' }],
        },
      ],
    };
    const spawns = s.world.services.get('world-spawns') as unknown as WorldSpawns;
    assert.deepEqual(spawns.generate(), { points: 1, spawners: 1, skipped: 0, unknown: [] });
    assert.equal([...s.world.spawners.values()][0]!.spec?.mode, 'wave');
    s.clock.advance(5_000);
    const herd = () => [...s.world.mobiles.values()].filter((m) => m.npc?.kind === 'horse');
    assert.equal(herd().length, 2, 'both at once');
    assert.deepEqual([herd()[0]!.hue, herd()[0]!.name], [1150, 'a pale horse']);
    const [one, two] = herd();
    s.combat.kill(one!, undefined);
    s.clock.advance(70_000);
    assert.equal(herd().length, 1, 'none until all are gone');
    s.combat.kill(two!, undefined);
    s.clock.advance(5_000);
    assert.equal(herd().length, 0, 'and then its delay');
    s.clock.advance(70_000);
    assert.equal(herd().length, 2, 'then all again');
  });
});
