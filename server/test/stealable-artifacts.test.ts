import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { STEALABLE_REGIONS, kindOf } from '../scripts/game/features/stealable-artifacts/_data.ts';
import type { StealableArtifacts } from '../scripts/game/features/stealable-artifacts/index.ts';
import { pointsOf } from '../scripts/game/features/cleanup-britannia/_data.ts';
import { scene } from './support/scene.ts';

/**
 * The dungeons' stealable artifacts beyond Doom's (tol-doom-rework.test.ts
 * has Doom's): the Yomotsu Mines' and the Fan Dancer's Dojo's (Samurai
 * Empire), Bedlam's (Mondain's Legacy), the Abyss's and the Underworld's
 * (Stygian Abyss), the BMV Ararat's and Castle Blackthorn's (High Seas), the
 * Valley of Eodon's (Time of Legends), each placed by staff in its own era
 * and kept up, stolen by a thief and back after its while; and their things.
 *
 * On bare maps the size of the real ones, with no terrain.
 */

const STEALING = SKILL_NAMES.indexOf('Stealing');
const MAPS = [
  [0, 'Felucca', 7168, 4096, 't2a'],
  [1, 'Trammel', 7168, 4096, 'uor'],
  [3, 'Malas', 2560, 2048, 'aos'],
  [5, 'TerMur', 1280, 4096, 'sa'],
] as const;

async function world(era: EraKey) {
  const s = scene();
  for (const [id, name, width, height, since] of MAPS)
    s.world.maps.set(id, {
      ...s.world.map(0),
      id,
      name,
      fileIndex: id,
      width,
      height,
      trammelRules: id !== 0,
      since,
      tiles: undefined,
    });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /stealable/i.test(String(one.where))),
    [],
  );
  const steal = s.world.services.get('stealable-artifacts') as unknown as StealableArtifacts;
  const things = (): Thing[] => [...s.world.items.all()].map((item) => s.scripts.thing(item));
  return { s, steal, things };
}

const counted = (era: EraKey, key: string): number => {
  const order = ['aos', 'se', 'ml', 'sa', 'hs', 'tol'];
  return (
    STEALABLE_REGIONS.find((one) => one.key === key)?.entries.filter(
      (one) => order.indexOf(one.since) <= order.indexOf(era),
    ).length ?? 0
  );
};

describe("the dungeons' stealable artifacts", () => {
  test('each dungeon of its own era: placed by staff, Doom left to Doom', async () => {
    const se = await world('se');
    assert.deepEqual(
      se.steal.status().map((one) => one.key),
      ['doom', 'yomotsu', 'fan dancer'],
    );
    assert.equal(se.steal.place(), 13 + 40);
    assert.equal(counted('se', 'yomotsu'), 13);
    const regions = se.steal.status();
    assert.equal(regions.find((one) => one.key === 'yomotsu')?.standing, 13);
    assert.equal(regions.find((one) => one.key === 'doom')?.placed, false, 'Doom is not raised');
    const basket = se.things().find((one) => one.kind === kindOf('Basket1Artifact'))!;
    assert.deepEqual([basket.map, basket.spot?.x, basket.spot?.y], [3, 18, 110]);
    assert.equal(basket.fixed, true);
    assert.deepEqual(basket.ownTooltip, [{ cliloc: 1061078, args: '1' }]);

    const aos = await world('aos');
    assert.deepEqual(
      aos.steal.status().map((one) => one.key),
      ['doom'],
    );
    assert.equal(aos.steal.place(), 0);

    const tol = await world('tol');
    assert.equal(
      tol.steal.place(),
      13 + 40 + 3 + 16 + 27 + 3 + 6 + 6,
      'every dungeon of the era but Doom',
    );
    const status = Object.fromEntries(tol.steal.status().map((one) => [one.key, one.standing]));
    assert.deepEqual(status, {
      doom: 0,
      yomotsu: 13,
      'fan dancer': 40,
      bedlam: 3,
      abyss: 16,
      underworld: 27,
      ararat: 3,
      blackthorn: 6,
      eodon: 6,
    });
    // Castle Blackthorn's on both facets; neither it nor the Valley says its rarity.
    const statues = tol.things().filter((one) => one.kind === kindOf('KingsGildedStatue'));
    assert.deepEqual(statues.map((one) => one.map).sort(), [0, 1]);
    assert.deepEqual(statues[0]!.ownTooltip, []);
    assert.equal(statues[0]!.hue, 2721);
    const net = tol.things().find((one) => one.kind === kindOf('DragonTurtleHatchlingNet'))!;
    assert.equal(net.map, 5);
    assert.deepEqual(net.ownTooltip, []);
    // The Underworld's words are the client's.
    const webs = tol.things().find((one) => one.kind === kindOf('NaverysWeb1Artifact'))!;
    assert.equal(webs.data['cliloc'], 1113671);
  });

  test("the Abyss's arms and armour are artifacts, the Staff of Resonance of one resonance in five", async () => {
    const w = await world('sa');
    w.steal.place('abyss');
    const props = (kind: string) =>
      (w.things().find((one) => one.kind === kind)?.data['properties'] ?? {}) as Record<
        string,
        number
      >;
    assert.deepEqual(props('crown of arcane temperament'), {
      manaBonus: 8,
      regenMana: 3,
      spellDamage: 8,
      lowerManaCost: 6,
      castingFocus: 2,
    });
    const staff = props('staff of resonance');
    assert.equal(Object.keys(staff).filter((key) => key.startsWith('resonance')).length, 1);
    assert.equal(Object.entries(staff).find(([key]) => key.startsWith('resonance'))?.[1], 20);
    assert.equal(
      w.things().find((one) => one.kind === 'light in the void')?.data['slayer'],
      'silver',
    );
    // Only the Abyss's were placed.
    assert.equal(w.steal.status().find((one) => one.key === 'underworld')?.placed, false);
  });

  test('a thief takes one; it is back after its while, kept up meanwhile; taken away by staff', async () => {
    const w = await world('hs');
    w.steal.place('ararat');
    const anchor = w.things().find((one) => one.kind === kindOf('SternAnchorOfBmvArarat'))!;
    assert.equal(anchor.givenName, 'Stern Anchor of the BMV Ararat');
    const thief = w.s.person(1, 'Thief', 30, 30, { [STEALING]: 100 });
    w.s.world.relocate(thief, { map: 1, x: 6304, y: 1664, z: 11 });
    assert.equal(w.steal.stolen(anchor, w.s.scripts.being(thief)), true);
    assert.equal(anchor.fixed, false);
    const item = w.steal
      .status()
      .find((one) => one.key === 'ararat')!
      .items.find((one) => one.kind === kindOf('SternAnchorOfBmvArarat'))!;
    assert.equal(item.standing, false);
    // Rarity 8: 9,216 to 13,824 minutes.
    assert.ok(item.backInHours! >= 153 && item.backInHours! <= 231);
    assert.equal(w.steal.lay(), 0);
    const told = w.s.events.find((one) => one.type === 'stealables.stolen');
    assert.equal(told?.data['region'], 'ararat');
    assert.equal(
      w.s.events.some((one) => one.type === 'doom.stolen'),
      false,
    );
    // One taken by other means is laid again in its while; staff lay it now.
    const bell = w.things().find((one) => one.kind === kindOf('ShipsBellOfBmvArarat'))!;
    bell.remove();
    assert.equal(w.steal.lay(true, 'ararat'), 2, 'the bell, and the anchor now');
    assert.equal(w.steal.remove('ararat'), 3);
    assert.equal(w.steal.status().find((one) => one.key === 'ararat')?.placed, false);
  });

  test('Clean Up Britannia takes them by their rarity, those on its list', async () => {
    const w = await world('tol');
    w.steal.place();
    const appraiser = { firstResource: () => undefined, weightOf: () => 0, isVvVItem: () => false };
    const worth = (kind: string): number =>
      pointsOf(
        w.things().find((one) => one.kind === kind)!,
        appraiser,
      );
    assert.equal(worth(kindOf('Basket1Artifact')), 5);
    assert.equal(worth(kindOf('ManStatuetteEastArtifact')), 1400);
    assert.equal(worth(kindOf('PushmePullyuArtifact')), 750);
    assert.equal(worth(kindOf('KingsGildedStatue')), 0, 'not on its list');
  });

  test('the API places and takes them away, and says how they stand', async () => {
    const w = await world('tol');
    const api = buildApi({
      ctx: {
        world: w.s.world,
        scripts: w.s.scripts,
        npcs: w.s.npcs,
        combat: w.s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (body: object): Promise<string> => {
      const said = await api.actions['/api/world/stealables']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    assert.match(await act({ action: 'place', region: 'eodon' }), /Placed 6/);
    await assert.rejects(act({ action: 'place', region: 'nowhere' }), /no region/);
    await assert.rejects(act({ action: 'place', region: 'doom' }), /raise Doom/);
    await assert.rejects(act({ action: 'steal' }), /place, remove or lay/);
    const read = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as Record<
      string,
      unknown
    >;
    const regions = read['stealableArtifacts'] as {
      key: string;
      placed: boolean;
      standing: number;
    }[];
    assert.deepEqual(
      regions.filter((one) => one.placed).map((one) => [one.key, one.standing]),
      [['eodon', 6]],
    );
    assert.match(await act({ action: 'remove' }), /Took away 6/);
  });
});
