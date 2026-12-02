import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { CreatureScript } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { CREATURE_MOVES } from '../scripts/game/creatures/_creature-moves.ts';
import { library } from '../scripts/game/creatures/_monster-abilities.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

const FELUCCA = 0;

async function monsters(): Promise<Map<string, CreatureScript>> {
  const found = new Map<string, CreatureScript>();
  for (const kind of await bestiary())
    if (kind.made === 'creature') found.set(kind.key, kind.script);
  return found;
}

describe('creatures given the moves, abilities and drops the game gives them', () => {
  test('weapon moves of their own, each from its era', () => {
    const expected: Record<string, { moves: string[]; since: string }> = {
      grim: { moves: ['CrushingBlow'], since: 'ml' },
      orcchopper: { moves: ['WhirlwindAttack', 'CrushingBlow'], since: 'tol' },
      wight: { moves: ['MortalStrike', 'ColdWind'], since: 'tol' },
      voidmanifestation: { moves: ['WhirlwindAttack'], since: 'sa' },
      gargishrouser: { moves: ['WhirlwindAttack'], since: 'sa' },
      thebutcher: { moves: ['MortalStrike', 'BleedAttack'], since: 'aos' },
      risingcolossus: { moves: ['ArmorIgnore', 'CrushingBlow'], since: 'sa' },
      unicorn: { moves: ['ArmorIgnore'], since: 'tol' },
      bloodfox: { moves: ['BleedAttack'], since: 'tol' },
      leatherwolf: { moves: ['BleedAttack'], since: 'tol' },
      giantturkey: { moves: ['ParalyzingBlow', 'BleedAttack', 'Dismount'], since: 'hs' },
      paralithode: { moves: ['DualWield', 'ForceOfNature'], since: 'hs' },
    };
    for (const [kind, want] of Object.entries(expected))
      assert.deepEqual(CREATURE_MOVES[kind], want, kind);
  });

  test('a Gargish Outcast makes the two moves of the weapon it throws', async () => {
    const s = scene();
    for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
    for (const kind of await bestiary()) if (kind.key === 'gargishoutcast') s.scripts.builtin(kind);
    s.world.setEra('sa', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const byWeapon: Record<number, string[]> = {
      0x901: ['MovingShot', 'InfusedThrow'],
      0x90a: ['ArmorIgnore', 'MortalStrike'],
      0x8ff: ['MysticArc', 'ConcussionBlow'],
    };
    for (let i = 0; i < 6; i++) {
      const outcast = s.scripts.engine.makeCreature(
        'gargishoutcast',
        { map: FELUCCA, x: 300, y: 80 + i, z: 0 },
        0,
      );
      assert.ok(outcast);
      const held = outcast.worn().find(({ layer }) => layer === 1)?.thing;
      assert.ok(held, 'it holds its weapon');
      assert.deepEqual(outcast.data['weaponMoves'], byWeapon[held.graphic]);
    }
  });

  test("the lesser oni's Angry Fire and the brigand cannibal mage's Life Leech", async () => {
    const all = await monsters();
    const names = (key: string): string[] => (all.get(key)?.abilities ?? []).map((one) => one.name);
    assert.ok(names('lesseroni').includes(library('AngryFire').name), names('lesseroni').join());
    assert.ok(
      names('brigandcannibalmage').includes(library('LifeLeech').name),
      names('brigandcannibalmage').join(),
    );
    // The rest of the void's armies are as they were.
    assert.ok(!names('covetousfiredaemon').includes(library('AngryFire').name));
  });

  test("the Abyssal Infernal's horn or Nether Cyclone scroll, and Viscera's gems", async () => {
    const all = await monsters();
    const infernal = all.get('abyssalinfernal')?.loot ?? [];
    const drop = infernal.find(
      (one) => Array.isArray(one.item) && one.item.includes(0x2db7) && one.item.includes(0x2dac),
    );
    assert.ok(drop, 'the horn or the scroll');
    assert.equal(drop.chance, 0.5);
    const viscera = all.get('viscera')?.loot ?? [];
    assert.ok(
      viscera.some(
        (one) =>
          'times' in one && Array.isArray(one.times) && one.times[0] === 1 && one.times[1] === 3,
      ),
      'one to three lots of gems',
    );
  });
});
