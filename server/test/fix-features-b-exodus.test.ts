import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { wallSeconds } from '../scripts/game/features/exodus/_data.ts';
import type { ExodusEncounter } from '../scripts/game/features/exodus/index.ts';
import { creature } from '../src/scripting/index.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * High Seas' Exodus Encounter (Publish 79): Clockwork Exodus in Ver Lor Reg
 * and the join gate, the ritual at a shrine with each member's Keys, his
 * fight and fall, the Keys from the Exodus Dungeon and its supply caches,
 * his artifacts, and the Nexus's puzzle.
 *
 * On Felucca, Trammel and Ilshenar of the full size, without terrain.
 */

const ILSHENAR = 2;

// What the encounter keeps (Exodus's return, the tome, the caches, a Nexus mended) is by the real
// clock, so that it holds over a restart: here the real clock moves with the game's, a second at a time.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;
const timed = <S extends { clock: { advance(ms: number): void } }>(s: S): S => {
  const advance = s.clock.advance.bind(s.clock);
  s.clock.advance = (ms: number): void => {
    for (let gone = 0; gone < ms; gone += 1000) {
      ahead += Math.min(1000, ms - gone);
      advance(Math.min(1000, ms - gone));
    }
  };
  return s;
};

const MAPS = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
  { id: 2, name: 'Ilshenar', fileIndex: 2, width: 2304, height: 1600 },
] as const;

/** The encounter's world; with a scene begun again by a restart, as it was kept. */
async function world(era: EraKey = 'hs', s: Scene = timed(scene()), restarted = false) {
  for (const [id, name, width, height] of [
    [0, 'Felucca', 7168, 4096],
    [1, 'Trammel', 7168, 4096],
    [2, 'Ilshenar', 2304, 1600],
  ] as const)
    s.world.maps.set(id, {
      ...s.world.map(0),
      id,
      name,
      fileIndex: id,
      width,
      height,
      tiles: undefined,
    });
  const kinds = [
    'clockworkexodus',
    'exodusdrone',
    'exodussentinel',
    'exodusjuggernaut',
    'exodusminionlord',
    'exodusminion',
    'exoduszealot',
    'exodusarchzealot',
    'dupresknight',
    'dupressquire',
    'dupreschampion',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  if (!restarted) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const exodus = (): ExodusEncounter =>
    s.world.services.get('exodus-encounter') as unknown as ExodusEncounter;
  const packOf = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const kindIn = (m: Mobile, kind: string): Thing | undefined =>
    packOf(m).find((thing) => thing.kind === kind);
  /** Someone somewhere, on a map. */
  const at = (serial: number, name: string, map: number, x: number, y: number, skills = {}) => {
    const m = s.person(serial, name, x, y, skills);
    s.scripts.engine.teleport(being(m), { map, x, y, z: 0 });
    return m;
  };
  const boss = (): Mobile | undefined =>
    [...s.world.mobilesInRange(ILSHENAR, 854, 642, 6)].find((m) => m.npc);
  return { s, being, exodus, packOf, kindIn, at, boss };
}

describe('Exodus: fixes of the 3 December audit', () => {
  test('a Key runs out wherever it is: on the ground, as in a pack', async () => {
    const { s, being, at } = await world();
    const m = at(1, 'Holder', ILSHENAR, 1000, 1000);
    const key = being(m).give('exodus summoning rite', 1)!;
    assert.ok(key.place({ map: ILSHENAR, x: 1002, y: 1000, z: 0 }), 'laid on the ground');
    key.set('expires', wallSeconds() + 5);
    s.clock.advance(20_000);
    assert.equal(key.exists, false, 'gone from the ground');
  });

  test('one made before a restart runs out after it, though nobody carries it', async () => {
    const { s, being, at } = await world();
    const m = at(1, 'Holder', ILSHENAR, 1000, 1000);
    const key = being(m).give('exodus summoning rite', 1)!;
    assert.ok(key.place({ map: ILSHENAR, x: 1002, y: 1000, z: 0 }));
    key.set('expires', wallSeconds() + 30);
    const again = timed(s.restart());
    await world('hs', again, true);
    assert.ok(again.world.items.get(key.serial), 'still there after the restart');
    again.clock.advance(60_000);
    assert.equal(again.world.items.get(key.serial), undefined, 'and gone when its time is up');
  });

  test('the exotic toolkit and the mechanical component are blessed; a Key is not', async () => {
    const { being, at } = await world();
    const m = at(1, 'Holder', ILSHENAR, 1000, 1000);
    assert.equal(being(m).give('exotic toolkit', 1)!.data['blessed'], true);
    assert.equal(being(m).give('mechanical component', 1)!.data['blessed'], true);
    assert.notEqual(being(m).give('exodus summoning rite', 1)!.data['blessed'], true);
  });

  test("each who fought one of Dupre's men has a chance of a Key, not only the killer", async () => {
    const { s, being, exodus, at, packOf } = await world();
    const one = at(1, 'One', ILSHENAR, 1960, 110);
    const two = at(2, 'Two', ILSHENAR, 1962, 110);
    const knight = s.npcs.spawn('dupresknight', { map: ILSHENAR, x: 1961, y: 110, z: 0 }, 0)!;
    knight.hitsMax = 1000;
    knight.hits = 1000;
    being(knight).damage(50, being(one));
    being(knight).damage(50, being(two));
    withLuck(0.05, () => exodus().slain(being(knight), being(one), undefined));
    const keyed = (m: Mobile): boolean =>
      packOf(m).some((thing) => thing.kind?.startsWith('exodus') || thing.kind === 'robeof rite');
    assert.ok(keyed(one), 'the killer');
    assert.ok(keyed(two), 'and the other who fought it');
  });

  test("Dupre's Champion wears his dark purple cloak", async () => {
    const { s } = await world();
    const champion = s.npcs.spawn('dupreschampion', { map: ILSHENAR, x: 1961, y: 110, z: 0 }, 0)!;
    assert.ok(champion, 'the champion');
    const cloak = s.world.items.equippedOn(champion.serial, 20);
    assert.equal(cloak?.itemId, 0x1515);
    assert.equal(cloak?.hue, 0x486);
  });

  test('who fought Exodus before a restart may still have his artifact', async () => {
    const fresh = timed(scene(MAPS));
    fresh.scripts.builtin(
      creature('clockworkexodus', {
        name: 'Clockwork Exodus',
        bodies: [1248],
        hits: [1000, 1000],
        damage: [10, 12],
      }),
    );
    const { s, being, exodus, boss, at } = await world('hs', fresh);
    withLuck(0, () => exodus().generate());
    const fighter = at(1, 'Fighter', ILSHENAR, 852, 642);
    const exo = boss()!;
    being(exo).damage(5, being(fighter));

    const again = timed(s.restart());
    const after = await world('hs', again, true);
    const back = again.enter(fighter.serial);
    again.scripts.engine.teleport(after.being(back), { map: ILSHENAR, x: 852, y: 642, z: 0 });
    const him = after.boss()!;
    assert.equal(him.serial, exo.serial);
    withLuck(0.01, () => after.exodus().died(after.being(him), undefined, undefined));
    assert.ok(
      after.packOf(back).some((thing) => thing.data['hsArtifact'] !== undefined),
      'an artifact for who fought him before the restart',
    );
  });
});
