import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature as creatureKind, type Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * More of the 3 December audit's creature findings: paragons kept from taming and from the
 * bosses that never are one, the peoples at war with each other (both sides, each war from its
 * era), and a bonded pack animal's ghost shut to its master.
 */

const KINDS = new Set([
  'direwolf',
  'dreadhorn',
  'terathanwarrior',
  'ophidianwarrior',
  'pixie',
  'bogle',
  'greaterdragon',
]);

/** A dark wolf familiar's numbers, as necromancy calls it up. */
const DARK_WOLF = creatureKind('dark wolf familiar', {
  name: 'a dark wolf',
  bodies: [99],
  hits: [50, 50],
  damage: [5, 10],
  wrestling: 85,
});

async function ready(era: EraKey = 'ml'): Promise<Scene> {
  const s = scene();
  s.scripts.builtin(DARK_WOLF);
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of await bestiary()) if (KINDS.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  return s;
}
const make = (s: Scene, kind: string, x: number, y = 30, map = 0): Creature => {
  const made = s.scripts.engine.makeCreature(kind, { map, x, y, z: 0 }, 0);
  assert.ok(made, kind);
  return made;
};

describe('paragons', () => {
  interface Paragons {
    notBorn<T>(make: () => T): T;
  }
  test('one born a paragon cannot be tamed, and that holds over a restart', async () => {
    const s = await ready();
    const paragon = withLuck(0, () => make(s, 'direwolf', 30, 30, 2));
    assert.equal(paragon.data['paragon'], true);
    assert.equal(paragon.data['untamable'], true);
    const after = s.restart();
    await after.scripts.load(null);
    const back = after.scripts.engine.creatures().find((one) => one.serial === paragon.serial)!;
    assert.equal(back.data['untamable'], true);
  });

  test('a peerless master, or what a boss calls up through notBorn, is never born one', async () => {
    const s = await ready();
    assert.equal(withLuck(0, () => make(s, 'dreadhorn', 30, 30, 2)).data['paragon'], undefined);
    const paragons = s.world.services.get('paragons') as unknown as Paragons;
    const helper = withLuck(0, () => paragons.notBorn(() => make(s, 'direwolf', 32, 30, 2)));
    assert.equal(helper.data['paragon'], undefined);
    // And the next one made is as it was.
    assert.equal(withLuck(0, () => make(s, 'direwolf', 34, 30, 2)).data['paragon'], true);
  });
});

describe('peoples at war', () => {
  const near = async (era: EraKey, a: string, b: string) => {
    const s = await ready(era);
    // A player about keeps them awake; hidden, so that neither goes for them instead.
    s.scripts.being(s.person(1, 'Watcher', 30, 38)).hide();
    const one = make(s, a, 30, 30);
    const other = make(s, b, 33, 30);
    s.clock.advance(2_100);
    return { one, other };
  };

  test('terathans and ophidians go for each other: whichever side sees the other first', async () => {
    const { one, other } = await near('lbr', 'terathanwarrior', 'ophidianwarrior');
    assert.ok(one.target?.is(other) || other.target?.is(one), 'at war');
  });

  test('the fey and the undead are at war from Mondain’s Legacy, not before', async () => {
    const before = await near('aos', 'pixie', 'bogle');
    assert.equal(before.one.target, undefined);
    assert.equal(before.other.target, undefined);
    const from = await near('ml', 'pixie', 'bogle');
    assert.ok(from.one.target?.is(from.other) || from.other.target?.is(from.one));
  });
});

describe('pack animals', () => {
  test("a bonded pack animal's ghost cannot be opened by its master, though staff may look", async () => {
    const s = await ready();
    s.scripts.builtin(
      creatureKind('test pack horse', {
        name: 'a pack horse',
        bodies: [291],
        hits: [70, 70],
        damage: [1, 2],
        wrestling: 30,
        taming: 11.1,
        packAnimal: true,
      }),
    );
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('testpackhorse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const pets = s.pets() as unknown as {
      adopt(pet: unknown, master: unknown): void;
      bond(pet: unknown): boolean;
    };
    pets.adopt(s.scripts.being(horse), s.scripts.being(master));
    assert.ok(pets.bond(s.scripts.being(horse)));
    assert.ok(s.scripts.usedBeing(master, horse), 'alive, its master opens it');
    s.combat.kill(horse);
    assert.ok(s.world.mobiles.has(horse.serial), 'a bonded one stays, a ghost');
    assert.equal(s.scripts.usedBeing(master, horse), false, 'a ghost is shut');
  });
});

describe('firebombs', () => {
  const wipe = async (era: EraKey) => {
    const s = await ready(era);
    const m = s.person(1, 'Bomber', 30, 30);
    const bottle = s.give(m, 0x099b);
    const cloth = s.scripts.being(m).give('oil cloth', 1)!;
    s.scripts.use(m, s.world.items.get(cloth.serial)!);
    s.pick(m, bottle);
    return { s, m, bottle };
  };

  test('before Samurai Empire, an oil cloth does nothing to a bottle of liquor', async () => {
    const { s, m, bottle } = await wipe('aos');
    assert.notEqual(s.scripts.thing(s.world.items.get(bottle.serial)!).kind, 'firebomb');
    assert.ok(s.clilocs(m).includes(1005426), 'The cloth will not work on that.');
  });

  test('from Samurai Empire it makes the liquor a firebomb, which keeps its look; lit, it counts three and bursts', async () => {
    const { s, m, bottle } = await wipe('se');
    const bomb = s.scripts.thing(s.world.items.get(bottle.serial)!);
    assert.equal(bomb.kind, 'firebomb');
    assert.equal(bomb.graphic, 0x099b);
    assert.ok(s.clilocs(m).includes(1060580), 'You prepare a firebomb.');
    const hits = m.hits;
    s.scripts.use(m, s.world.items.get(bottle.serial)!);
    withLuck(0, () => {
      for (let i = 0; i < 5; i++) s.clock.advance(1_000);
    });
    assert.ok(s.clilocs(m).includes(1060583), 'The firebomb explodes in your hand!');
    assert.ok(m.hits < hits);
    assert.equal(bomb.exists, false);
  });
});

describe("a dark wolf familiar's command over wolves", () => {
  test('with one out, a wolf heeds a master who could never tame it; without, it does not', async () => {
    for (const withFamiliar of [false, true]) {
      const s = await ready('lbr');
      const master = s.person(1, 'Necromancer', 30, 30);
      const me = s.scripts.being(master);
      const pets = s.pets() as unknown as {
        adopt(pet: Creature, master: unknown): void;
        loyalty(pet: Creature): number | undefined;
      };
      const wolf = make(s, 'direwolf', 31);
      pets.adopt(wolf, me);
      if (withFamiliar) {
        const familiar = make(s, 'darkwolffamiliar', 32);
        familiar.data['familiar'] = true;
        pets.adopt(familiar, me);
      }
      const before = pets.loyalty(wolf)!;
      withLuck(0.5, () => s.say(master, 'all stay'));
      assert.equal(pets.loyalty(wolf)! >= before, withFamiliar, `with a familiar: ${withFamiliar}`);
    }
  });
});

describe("Endless Journey's sweep of impossible numbers", () => {
  test("a greater dragon's hit points of its own kind's range are left be; only past both that and training are they rolled anew", async () => {
    const s = await ready('ej');
    const me = s.scripts.being(s.person(1, 'Tamer', 30, 30));
    const pets = s.pets() as unknown as { adopt(pet: Creature, master: unknown): void };
    const dragon = make(s, 'greaterdragon', 31);
    const [least, most] = dragon.natural!.hits;
    pets.adopt(dragon, me);
    dragon.setHitsMax(most - 10);
    for (let i = 0; i < 3; i++) s.clock.advance(31_000);
    assert.equal(dragon.hitsMax, most - 10, 'kept, sweep after sweep');
    dragon.setHitsMax(most + 5000);
    s.clock.advance(31_000);
    assert.ok(dragon.hitsMax >= least && dragon.hitsMax <= most, `${dragon.hitsMax}`);
  });
});
