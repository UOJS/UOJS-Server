import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { hiryuDismount, hiryuHue } from '../scripts/game/creatures/_tokuno-creatures.ts';
import { GAME, GAME_DIR, bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/** The creatures of Tokuno and of Samurai Empire's spawns this file is about, by their keys. */
const TOKUNO = [
  'bake kitsune',
  'kappa',
  'oni',
  'yomotsu warrior',
  'yomotsu priest',
  'yomotsu elder',
  'fan dancer',
  'yamandon',
  'lady of the snow',
  'tsuki wolf',
  'kaze kemono',
  'rai ju',
  'deathwatch beetle',
  'deathwatch beetle hatchling',
  'rune beetle',
  'fire beetle',
  'hiryu',
  'lesser hiryu',
  'gaman',
  'crane',
  'revenant lion',
  'ronin',
  'elite ninja',
];
const PEOPLE = ['samurai', 'ninja'];
const bare = (key: string): string => key.toLowerCase().replaceAll(' ', '');

const CORPSE = 0x2006,
  SLIME = 0x122a;

async function world() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const wanted = new Set(TOKUNO.map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('se', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const spawn = (kind: string, x: number, y = 30): Mobile => {
    const made = s.npcs.spawn(bare(kind), { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `a ${kind} is made`);
    return made;
  };
  const player = (serial: number, x: number, y = 30): Mobile => {
    const m = s.person(serial, `P${serial}`, x, y);
    s.scripts.being(m).setRawStat('str', 500);
    m.hits = m.hitsMax;
    return m;
  };
  /**
   * Lets a creature fight someone until its first blow lands, the dice held at `luck`. It is first given
   * `ready` milliseconds to be ready to swing: none where it was readied before its foe came near, so
   * that it has not been fighting them on its own meanwhile.
   */
  const blow = (attacker: Mobile, target: Mobile, luck = 0, ready = 5000): void =>
    withLuck(luck, () => {
      const combat = s.world.services.get('combat') as unknown as {
        attack(a: Being, b: Being): boolean;
        stop(who: Being): void;
      };
      s.clock.advance(ready);
      combat.attack(being(attacker), being(target));
      s.clock.advance(60);
      combat.stop(being(attacker));
      combat.stop(being(target));
    });
  const worn = (m: Mobile): ItemRecord[] =>
    s.world.items.childrenOf(m.serial).filter((item) => item.place.kind === 'equipped');
  const packOf = (m: Mobile): ItemRecord[] => {
    const pack = worn(m).find((item) => item.place.kind === 'equipped' && item.place.layer === 21);
    return pack ? [...s.world.items.childrenOf(pack.serial)] : [];
  };
  return { s, being, spawn, player, blow, worn, packOf };
}

describe("Tokuno's creatures, from Samurai Empire on", () => {
  test("they are Samurai Empire's, and the era's spawns name no kind this server lacks", async () => {
    const all = await bestiary();
    // A kind that changed later (the deathwatch beetles, from Mondain's Legacy) has a script for that era as well.
    for (const key of TOKUNO) {
      const eras = all
        .filter((one) => one.key === bare(key))
        .map((kind) => (kind as { script?: { since?: string } }).script?.since);
      assert.ok(eras.includes('se'), `${key} is of Samurai Empire`);
      assert.deepEqual(
        eras.filter((since) => since !== 'se' && since !== 'ml'),
        [],
        `${key} is of Samurai Empire`,
      );
    }
    for (const key of PEOPLE) {
      const kind = GAME.find((one) => one.key === bare(key));
      assert.equal((kind as { script?: { since?: string } } | undefined)?.script?.since, 'se');
    }
    // Every kind Tokuno's spawns and Samurai Empire's on Malas name has a script, but for later eras' and the quests' and Treasures of Tokuno's own.
    const spawns = JSON.parse(
      readFileSync(join(GAME_DIR, '..', '..', 'content', 'spawns.json'), 'utf8'),
    ) as { map: number; since?: string; entries: { kind: string }[] }[];
    const known = new Set(
      [...all, ...GAME].filter((k) => k.made === 'creature').map((k) => bare(k.key)),
    );
    const elsewhere = new Set([
      'citadeltele',
      'ansellagryen',
      'iharasoko',
      'haochi',
      'haochisguardsman',
    ]);
    const missing = new Set<string>();
    for (const point of spawns)
      if (point.since === 'se' || (point.map === 4 && point.since !== 'ml'))
        for (const { kind } of point.entries)
          if (!known.has(kind) && !elsewhere.has(kind)) missing.add(kind);
    assert.deepEqual([...missing], []);
  });

  test('a fan dancer throws its fan at one who struck it from afar, and fans fire on its foe', async () => {
    const { s, being, spawn, player, blow } = await world();
    const dancer = spawn('fan dancer', 30);
    const far = player(1, 34);
    const near = player(2, 31);
    withLuck(0, () => {
      being(far).engine.adjusted('damage', being(far), being(dancer), 10);
      being(near).engine.adjusted('spellDamage', being(near), being(dancer), 10);
      s.clock.advance(100);
    });
    // The fan's 50, and the dancer's Repel turns 5 of the 10 back on the one who struck it.
    assert.equal(far.hits, 245, 'the fan, 50 harm, and 5 repelled');
    assert.equal(near.hits, 300, 'none at one beside it');
    // One blow in twenty fans its foe with fire, for ten seconds.
    near.hits = 300;
    blow(dancer, near);
    assert.ok(s.clilocs(near).includes(1070833));
    assert.ok(being(near).resistMod('fanning fire'));
    // Its fire wanes on its own, the dancer gone.
    being(dancer).engine.remove(being(dancer));
    s.clock.advance(10_500);
    assert.ok(s.clilocs(near).includes(1070834));
    assert.equal(being(near).resistMod('fanning fire'), undefined);
  });

  test('a kappa hurt spills acidic slime, which burns who stands in it; dying, it spills more', async () => {
    const { s, being, spawn, player } = await world();
    const kappa = spawn('kappa', 30);
    const p = player(1, 31);
    kappa.hits = 90;
    kappa.mana = 40;
    // A roll of 1: under a hundred hit points, one pool, and on whoever hurt it.
    withLuck(0, () => being(kappa).damage(5, being(p)));
    assert.ok(s.clilocs(p).includes(1070820));
    assert.equal(kappa.mana, 25);
    const pools = (): ItemRecord[] =>
      s.world.items.inRange(0, 30, 30, 3).filter((item) => item.itemId === SLIME);
    assert.deepEqual(
      pools().map((pool) => [pool.place.kind === 'world' && pool.place.x, pool.hue]),
      [[31, 0x3f]],
    );
    // The pool goes on without the kappa, which would otherwise fight on.
    being(kappa).engine.remove(being(kappa));
    const before = p.hits;
    withLuck(0, () => s.clock.advance(1000));
    assert.equal(p.hits, before - 5, 'five harm a second, all poison');
    s.clock.advance(10_000);
    assert.equal(pools().length, 0, 'gone in ten seconds');

    // The killing blow: three pools, and one more below a hundred hit points.
    const second = spawn('kappa', 30);
    withLuck(0.99, () => being(second).damage(second.hits - 90, being(p)));
    assert.equal(pools().length, 0, 'a roll of a hundred, and nothing spilled');
    withLuck(0, () => {
      const combat = s.world.services.get('combat') as unknown as {
        kill(victim: Being, by?: Being): void;
      };
      combat.kill(being(second), being(p));
    });
    assert.equal(pools().length, 4);
  });

  test('a yomotsu laughs its foe still; a rai-ju holds it fast four seconds', async () => {
    const { s, being, spawn, player, blow } = await world();
    // Each is readied before its foe comes near: one that goes for people on sight would otherwise
    // have struck them already, its four seconds perhaps over before the blow looked at here. The
    // rai-ju stands beyond sight of the yomotsu's foe, or it would go for them.
    const yomotsu = spawn('yomotsu warrior', 30);
    const raiju = spawn('rai ju', 50);
    s.clock.advance(5000);
    const p = player(1, 31);
    blow(yomotsu, p, 0, 0);
    // The laugh takes hold once the blow has done its harm: a moment after it.
    s.clock.advance(50);
    assert.ok(s.clilocs(p).includes(1070840));
    assert.equal(being(p).paralyzed, true);

    // Beside it wherever it has wandered meanwhile.
    const q = player(2, raiju.x + 1, raiju.y);
    blow(raiju, q, 0, 0);
    s.clock.advance(50);
    assert.ok(s.clilocs(q).includes(1070839));
    assert.equal(being(q).frozen, true);
    being(raiju).engine.remove(being(raiju));
    s.clock.advance(4500);
    assert.equal(being(q).frozen, false);
    assert.ok(s.clilocs(q).includes(1005603));
  });

  test('a yamandon struck spits lethal poison about whoever struck it', async () => {
    const { s, being, spawn, player } = await world();
    const yamandon = spawn('yamandon', 30);
    const caster = player(1, 34);
    const beside = player(2, 37);
    const away = player(3, 46);
    withLuck(0, () => {
      being(caster).engine.adjusted('spellDamage', being(caster), being(yamandon), 10);
      s.clock.advance(100);
    });
    assert.deepEqual(
      [caster.hits, beside.hits, away.hits],
      [280, 280, 300],
      '20 harm that nothing resists, within eight tiles of the caster',
    );
    assert.deepEqual([being(caster).poisonLevel, being(beside).poisonLevel], [4, 4]);
  });

  test("a hiryu's colours and its dismounting blow", async () => {
    const { s, being, spawn, player } = await world();
    assert.deepEqual(
      [withLuck(0, hiryuHue), withLuck(70 / 1075, hiryuHue), withLuck(0.99, hiryuHue)],
      [0x855c, 0x847f, 0],
    );
    const hiryu = spawn('hiryu', 30);
    hiryu.mana = 60;
    const rider = player(1, 31);
    const steed = spawn('lesser hiryu', 32);
    const mounts = s.world.services.get('mounts') as unknown as {
      ride(rider: Being, creature: Creature): string | undefined;
      isMounted(who: Being): boolean;
    };
    (being(steed) as Creature).setMaster(being(rider));
    assert.equal(mounts.ride(being(rider), being(steed) as Creature), undefined);
    assert.equal(mounts.isMounted(being(rider)), true);
    withLuck(0, () => hiryuDismount(being(hiryu) as Creature, being(rider)));
    assert.equal(mounts.isMounted(being(rider)), false);
    assert.ok(s.clilocs(rider).includes(1060083));
    assert.equal(hiryu.mana, 40);
    assert.ok(rider.hits < 300, 'and hurt by the fall');
    // On foot, nothing.
    withLuck(0, () => hiryuDismount(being(hiryu) as Creature, being(rider)));
    assert.equal(hiryu.mana, 40);
  });

  test('a ronin: dressed as a samurai, its weapons in its pack, fighting as a samurai; its body holds its gear and a Book of Bushido', async () => {
    const { s, being, spawn, player, worn, packOf } = await world();
    const ronin = withLuck(0.9, () => spawn('ronin', 30));
    assert.ok([400, 401].includes(ronin.body));
    assert.equal(being(ronin).kindNotoriety, 6, 'always a murderer');
    const graphics = worn(ronin).map((item) => item.itemId);
    for (const piece of [0x2796, 0x277e, 0x27c6, 0x27a2]) assert.ok(graphics.includes(piece));
    assert.deepEqual(
      packOf(ronin)
        .map((item) => item.itemId)
        .sort((a, b) => a - b),
      [0x0f61, 0x27a4],
    );
    assert.ok(being(ronin).natural?.abilities.includes('fights as a samurai'));
    // In a fight it takes up another of its weapons.
    const p = player(1, 31);
    (being(ronin) as Creature).attack(being(p));
    withLuck(0, () => s.clock.advance(3000));
    assert.ok(!worn(ronin).some((item) => item.itemId === 0x27a2), 'the no-dachi put away');
    assert.ok(packOf(ronin).some((item) => item.itemId === 0x27a2));
    const combat = s.world.services.get('combat') as unknown as {
      kill(victim: Being, by?: Being): void;
    };
    combat.kill(being(ronin), being(p));
    const body = s.world.items.inRange(0, 30, 30, 0).find((item) => item.itemId === CORPSE);
    assert.ok(body);
    const inside = s.world.items.childrenOf(body.serial).map((item) => item.itemId);
    for (const piece of [0x2796, 0x27c6, 0x27a2, 0x0f61, 0x27a4, 0x238c])
      assert.ok(inside.includes(piece), `the body holds ${piece.toString(16)}`);
  });

  test('an elite ninja: its belt and fukiyas loaded and poisoned, by its Ninjitsu; neither falls with it', async () => {
    const { s, being, spawn, player, worn, packOf } = await world();
    const low = withLuck(0, () => spawn('elite ninja', 30));
    const belt = worn(low).find((item) => item.itemId === 0x2790);
    assert.ok(belt);
    assert.deepEqual(
      [
        belt.data?.props?.['uses'],
        belt.data?.props?.['poison'],
        belt.data?.props?.['poisonCharges'],
      ],
      [20, 2, 20],
    );
    const fukiyas = (m: Mobile): ItemRecord[] => packOf(m).filter((item) => item.itemId === 0x27aa);
    assert.equal(being(low).skill('Ninjitsu'), 95);
    assert.deepEqual(
      fukiyas(low).map((f) => [f.data?.props?.['uses'], f.data?.props?.['poison']]),
      [[10, 1]],
      'below a hundred, one fukiya of regular poison',
    );
    assert.ok(
      worn(low).some((item) => item.place.kind === 'equipped' && item.place.layer === 2),
      'a weapon from its pack in hand',
    );
    const high = withLuck(0.99, () => spawn('elite ninja', 40));
    assert.deepEqual(
      fukiyas(high).map((f) => [f.data?.props?.['uses'], f.data?.props?.['poison']]),
      [
        [10, 2],
        [10, 2],
      ],
    );
    assert.ok(being(high).natural?.abilities.includes('fights as a ninja'));
    const p = player(1, 31);
    const combat = s.world.services.get('combat') as unknown as {
      kill(victim: Being, by?: Being): void;
    };
    combat.kill(being(low), being(p));
    const body = s.world.items.inRange(0, 30, 30, 0).find((item) => item.itemId === CORPSE);
    assert.ok(body);
    const inside = s.world.items.childrenOf(body.serial).map((item) => item.itemId);
    assert.ok(inside.includes(0x23a0), 'a Book of Ninjitsu');
    assert.ok(inside.includes(0x2793), 'its jacket');
    assert.ok(!inside.includes(0x2790) && !inside.includes(0x27aa), 'not its belt nor fukiya');
  });

  test("Zento's samurai and ninja: townsfolk who fight only when attacked", async () => {
    const { being, spawn, worn } = await world();
    const samurai = spawn('samurai', 30);
    const ninja = spawn('ninja', 40);
    for (const one of [samurai, ninja]) {
      assert.equal(being(one).hostile, false);
      assert.equal(being(one).natural?.aggroRange, 0);
    }
    assert.match(being(samurai).name, / the samurai$/);
    assert.match(being(ninja).name, / the ninja$/);
    assert.ok(
      worn(samurai).some((item) => item.itemId === 0x27c6),
      'a leather do',
    );
    assert.ok(
      worn(ninja).some((item) => item.itemId === 0x2793),
      'a leather ninja jacket',
    );
    assert.equal(being(samurai).skill('Bushido'), 74.5);
    assert.equal(being(ninja).skill('Ninjitsu'), 70);
  });

  test('a bake kitsune, its fight over, takes a human shape a while, and is a fox again', async () => {
    const { s, being, spawn, player } = await world();
    const kitsune = withLuck(0, () => spawn('bake kitsune', 30));
    const p = player(1, 33);
    p.hits = p.hitsMax = 3000;
    const combat = s.world.services.get('combat') as unknown as {
      attack(a: Being, b: Being): boolean;
      stop(who: Being): void;
    };
    withLuck(0, () => {
      combat.attack(being(kitsune), being(p));
      s.clock.advance(3000);
      combat.stop(being(kitsune));
      combat.stop(being(p));
      // Out of its sight, so that it does not set upon them again (cured first: poison reveals).
      being(p).cure(being(p));
      being(p).hide();
      s.clock.advance(3000);
    });
    assert.equal(kitsune.body, 246, 'not at once');
    withLuck(0, () => s.clock.advance(20_000));
    assert.ok([400, 401].includes(kitsune.body), 'a man or a woman');
    assert.notEqual(being(kitsune).name, 'a bake kitsune');
    s.clock.advance(80_000);
    assert.deepEqual([kitsune.body, being(kitsune).name], [246, 'a bake kitsune']);
  });
});
