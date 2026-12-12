import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, ResistKind, Thing, TooltipLine } from '../src/scripting/index.ts';
import type { Region } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileData } from '../src/world/tile-data.ts';
import { contentsOf } from '../src/world/weight.ts';
import type { MlArtifacts } from '../scripts/game/features/ml-dungeons/artifacts.ts';
import type { Quivers } from '../scripts/game/items/quivers.ts';
import type { Talismans } from '../scripts/game/items/talismans.ts';
import { artifactChance } from '../scripts/game/items/_artifacts.ts';
import { lootArms } from '../scripts/game/items/_loot-arms.ts';
import { ML_ARTIFACTS } from '../scripts/game/features/ml-dungeons/_artifacts.ts';
import { KILLERS, randomTalisman, type TalismanState } from '../scripts/game/items/_talismans.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Mondain's Legacy's minor artifacts, talismans, quivers and the loot of its
 * dungeons: who is given an artifact and how likely, each artifact as its
 * script makes it, the peerless bosses' share, what a talisman may be and
 * what it does, what a quiver does, and the elven arms of the dungeons'
 * loot. None of it before Mondain's Legacy.
 */

const ARROW = 0x0f3f,
  BOW = 0x13b2,
  QUIVER = 0x2fb7;
const TALISMAN_LAYER = 9,
  CLOAK = 20;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);

/** Sanctuary, one of the dungeons (a region of the sort 'mondain'), and Heartwood, which is not. */
const REGIONS: Region[] = [
  {
    name: 'Sanctuary',
    map: 0,
    kind: 'dungeon',
    guarded: false,
    rects: [[20, 20, 20, 20]],
    since: 'ml',
    type: 'mondain',
  },
  { name: 'Heartwood', map: 0, kind: 'town', guarded: true, rects: [[0, 0, 10, 10]], since: 'ml' },
];

/** The test client's tiledata, with a talisman's, a quiver's and a pile of arrows' traits laid over it. */
function withTraits(base: TileData): TileData {
  const flags = new Map<number, [number, number]>([
    [QUIVER, [0x600002, CLOAK]],
    ...[0x2f58, 0x2f59, 0x2f5a, 0x2f5b].map((id): [number, [number, number]] => [
      id,
      [0x400002, TALISMAN_LAYER],
    ]),
    [ARROW, [0x800, 0]],
  ]);
  return new Proxy(base, {
    get(target, key) {
      if (key === 'itemFlag') return (id: number) => flags.get(id)?.[0] ?? target.itemFlag(id);
      if (key === 'itemQuality')
        return (id: number) => flags.get(id)?.[1] ?? target.itemQuality(id);
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** The creatures the tests fight and summon, of the game's bestiary. */
const CREATURES = new Set([
  'swoop',
  'coil',
  'cow',
  'bull',
  'orc',
  'direwolf',
  'summonedsheep',
  'skeleton',
]);
const BESTIARY = (await bestiary()).filter((kind) => CREATURES.has(kind.key));

async function world(era: EraKey) {
  const s = scene();
  for (const kind of BESTIARY) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, regions: REGIONS };
  const terrain = testTerrain();
  s.world.tileData = withTraits(terrain.data);
  s.world.map(0).tiles = terrain.tiles;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (item: ItemRecord): Thing => s.scripts.thing(item);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const all = (m: Mobile): Thing[] => {
    const found: Thing[] = [];
    const look = (inside: Thing): void => {
      for (const one of inside.contents()) {
        found.push(one);
        look(one);
      }
    };
    look(being(m).pack!);
    return found;
  };
  const artifactsOf = (m: Mobile): Thing[] =>
    all(m).filter((one) => typeof one.data['mlArtifact'] === 'string');
  /** A creature of a kind, harmed by each of `by` in turn, then killed by the first, and the moment after. */
  const slay = (kind: string, by: Mobile[], roll: number, at = { x: 50, y: 50 }): Mobile => {
    const victim = s.npcs.spawn(kind, { map: 0, ...at, z: 0 }, 0)!;
    assert.ok(victim, kind);
    // A hundred hit points, and forty of harm from each: everyone named has a right to its loot.
    const handle = being(victim);
    handle.setHitsMax(100);
    handle.setHits(100);
    for (const one of by) handle.damage(40, being(one));
    withLuck(roll, () => {
      s.combat.kill(victim, by[0]);
      s.clock.advance(100);
    });
    return victim;
  };
  /** Something worn, as a scripted kind by name, on a layer. */
  const wear = (m: Mobile, kind: string, layer: number): Thing => {
    const made = being(m).give(kind, 1)!;
    assert.ok(made, kind);
    assert.ok(being(m).putOn(made, layer), `${kind} put on`);
    return made;
  };
  return { s, being, thing, service, all, artifactsOf, slay, wear };
}

const tooltipOf = (s: ReturnType<typeof scene>, thing: Thing): TooltipLine[] =>
  (s.world.services.get('tooltips') as unknown as { item(thing: Thing): TooltipLine[] }).item(
    thing,
  );

describe("Mondain's Legacy's minor artifacts", () => {
  test('the chance is the paragon formula, by fame (held at 32,000) and luck', () => {
    // 18,000 fame: log10(3.001) = 0.477, so one in 100 × (0.83 − 0.477) = 35.3.
    assert.ok(Math.abs(artifactChance(18000, 0) - 1 / 35.3) < 1e-9);
    // Fame is held at 32,000: log10(5.334) = 0.727, so one in max(10, 10.3).
    assert.equal(artifactChance(32000, 0), artifactChance(50000, 0));
    assert.ok(Math.abs(artifactChance(32000, 0) - 1 / 10.3) < 1e-9);
    // 400 luck: (100 − 20) / 100 of the odds against, a quarter likelier.
    assert.ok(Math.abs(artifactChance(18000, 400) - 1 / (35.3 * 0.8)) < 1e-9);
    // No fame at all: log10(0.001) = −3, one in 383.
    assert.ok(Math.abs(artifactChance(0, 0) - 1 / 383) < 1e-9);
  });

  test('a named creature: each living player with a right to its loot rolls for their own, by their luck', async () => {
    const { s, being, artifactsOf, slay, service } = await world('ml');
    const lucky = s.person(1, 'Lucky', 50, 51);
    const plain = s.person(2, 'Plain', 51, 50);
    const ring = s.world.items.create(0x108a, { kind: 'equipped', parent: lucky.serial, layer: 8 });
    s.world.items.setData(ring, { props: { properties: { luck: 900 } } });
    const probe = s.npcs.spawn('swoop', { map: 0, x: 60, y: 60, z: 0 }, 0)!;
    const fame = being(probe).natural?.fame ?? 0;
    // A roll between the plain player's chance and the lucky one's: only the lucky one wins.
    const [low, high] = [artifactChance(fame, 0), artifactChance(fame, 900)];
    assert.ok(high > low);
    slay('swoop', [lucky, plain], (low + high) / 2);
    assert.equal(artifactsOf(lucky).length, 1, 'the lucky player has one');
    assert.equal(artifactsOf(plain).length, 0, 'the other none');
    assert.ok(s.clilocs(lucky).includes(1072223), 'An item has been placed in your backpack.');
    assert.ok(s.clilocs(lucky).includes(1062317), 'For your valor...');
    const told = s.events.filter((e) => e.type === 'ml.artifact');
    assert.equal(told.length, 1);
    assert.equal(told[0]!.data['from'], 'swoop');
    assert.equal(told[0]!.data['where'], 'pack');
    // Both, when the dice favour everyone.
    slay('swoop', [lucky, plain], 0);
    assert.equal(artifactsOf(lucky).length, 2);
    assert.equal(artifactsOf(plain).length, 1);
    assert.equal(service<MlArtifacts>('ml-artifacts').givesArtifact('Sir Patrick'), true);
    assert.equal(service<MlArtifacts>('ml-artifacts').givesArtifact('orc'), false);
  });

  test('a full pack sends it to the bank, and both full to their feet; the dead are given none', async () => {
    const { s, being, thing, slay } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 51);
    thing(s.world.items.equippedOn(hero.serial, 21)!).setHolds(0);
    slay('coil', [hero], 0);
    assert.ok(s.clilocs(hero).includes(1072224), 'An item has been placed in your bank box.');
    assert.equal(
      being(hero)
        .bankBox.contents()
        .filter((one) => typeof one.data['mlArtifact'] === 'string').length,
      1,
    );
    const bank = being(hero).bankBox;
    for (let i = bank.contents().length; i < 125; i++) bank.add(0x0eed, 1, { apart: true });
    slay('coil', [hero], 0);
    assert.ok(s.clilocs(hero).includes(1072523), 'backpack and bank are too full');
    const ground = [...s.world.items.all()].filter(
      (item) => item.place.kind === 'world' && typeof item.data?.props?.['mlArtifact'] === 'string',
    );
    assert.equal(ground.length, 1, 'at their feet');
    // A ghost is given nothing.
    const ghost = s.person(2, 'Ghost', 52, 50);
    const before = s.events.filter((e) => e.type === 'ml.artifact').length;
    const victim = s.npcs.spawn('coil', { map: 0, x: 50, y: 50, z: 0 }, 0)!;
    being(victim).damage(10, being(ghost));
    s.combat.kill(ghost);
    withLuck(0, () => {
      s.combat.kill(victim);
      s.clock.advance(100);
    });
    assert.equal(s.events.filter((e) => e.type === 'ml.artifact').length, before);
  });

  test('a peerless boss: one time in two in its body (bossDrop), for anyone to wear', async () => {
    const { s, service } = await world('ml');
    const artifacts = service<MlArtifacts>('ml-artifacts');
    const body = s.scripts.thing(
      s.world.items.create(0x0e76, { kind: 'world', map: 0, x: 40, y: 40, z: 0 }),
    );
    assert.equal(
      withLuck(0.5, () => artifacts.bossDrop(body)),
      undefined,
      'not at 50 in 100',
    );
    // The roll that picks it is the same one: the seventh, the Fey Leggings, are for elves alone.
    const made = withLuck(0.3, () => artifacts.bossDrop(body))!;
    assert.ok(made);
    assert.equal(made.data['mlArtifact'], 'fey leggings');
    assert.equal(made.data['elfOnly'], undefined, 'anyone may wear it');
    assert.ok(body.contents().some((one) => one.serial === made.serial));
    assert.ok(s.events.some((e) => e.type === 'ml.artifact' && e.data['peerless'] === true));
  });

  test('each of the twenty-one is as its script makes it', async () => {
    const { s, being, service } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50);
    const artifacts = service<MlArtifacts>('ml-artifacts');
    const made = (key: string): Thing => {
      const one = withLuck(0.9, () => artifacts.give(being(hero), key))!;
      assert.ok(one, key);
      return one;
    };
    const expect: Record<
      string,
      {
        cliloc: number;
        graphic: number;
        hue: number;
        properties?: Record<string, number>;
        skills?: Record<string, number>;
        resists?: Record<ResistKind, number>;
        kinds?: Record<string, number>;
        slayer?: string;
        talismanSlayer?: string;
        elfOnly?: true;
        lasting?: true;
      }
    > = {
      'aegis of grace': {
        cliloc: 1075047,
        graphic: 0x2645,
        hue: 0,
        properties: { defendChance: 20, selfRepair: 2 },
        skills: { 'Resisting Spells': 10 },
        resists: { physical: 10, fire: 9, cold: 7, poison: 7, energy: 15 },
        lasting: true,
      },
      'blade dance': {
        cliloc: 1075033,
        graphic: 0x2d32,
        hue: 0x66c,
        properties: {
          manaBonus: 8,
          spellChanneling: 1,
          damageIncrease: 30,
          hitLeechMana: 20,
          useBestSkill: 1,
        },
        lasting: true,
      },
      'bloodwood spirit': {
        cliloc: 1075034,
        graphic: 0x2f5a,
        hue: 0x27,
        skills: { 'Spirit Speak': 10, Necromancy: 5 },
      },
      bonesmasher: {
        cliloc: 1075030,
        graphic: 0x2d24,
        hue: 0x482,
        properties: { hitLeechMana: 40, selfRepair: 2 },
        skills: { 'Mace Fighting': 10 },
        lasting: true,
      },
      boomstick: {
        cliloc: 1075032,
        graphic: 0x2d25,
        hue: 0x25,
        properties: { spellChanneling: 1, regenMana: 3, castSpeed: 1, lowerReagentCost: 20 },
        kinds: { chaos: 100 },
        lasting: true,
      },
      'brightsight lenses': {
        cliloc: 1075039,
        graphic: 0x2fb8,
        hue: 0x501,
        properties: { nightSight: 1, regenMana: 3, selfRepair: 3 },
        resists: { physical: 9, fire: 29, cold: 7, poison: 8, energy: 7 },
        lasting: true,
      },
      'fey leggings': {
        cliloc: 1075041,
        graphic: 0x13be,
        hue: 0,
        properties: { hitsBonus: 6, defendChance: 20, mageArmour: 1 },
        resists: { physical: 12, fire: 8, cold: 7, poison: 4, energy: 19 },
        elfOnly: true,
        lasting: true,
      },
      'flesh ripper': {
        cliloc: 1075045,
        graphic: 0x2d21,
        hue: 0x341,
        properties: { strBonus: 5, hitChance: 15, swingSpeed: 40, useBestSkill: 1 },
        skills: { Anatomy: 10 },
        talismanSlayer: 'mage',
        lasting: true,
      },
      'helm of swiftness': {
        cliloc: 1075037,
        graphic: 0x2689,
        hue: 0x592,
        properties: { intBonus: 5, castSpeed: 1, castRecovery: 2, mageArmour: 1 },
        resists: { physical: 6, fire: 5, cold: 6, poison: 6, energy: 8 },
        elfOnly: true,
        lasting: true,
      },
      'pads of the cu sidhe': { cliloc: 1075048, graphic: 0x2307, hue: 0x47e },
      'quiver of rage': { cliloc: 1075038, graphic: QUIVER, hue: 0x24c },
      'quiver of elements': { cliloc: 1075040, graphic: QUIVER, hue: 0xeb },
      "raed's glory": {
        cliloc: 1075036,
        graphic: 0x2d2f,
        hue: 0x1e6,
        properties: { manaBonus: 8, spellChanneling: 1, swingSpeed: 20, hitLeechHits: 40 },
        lasting: true,
      },
      'righteous anger': {
        cliloc: 1075049,
        graphic: 0x2d35,
        hue: 0x284,
        properties: { hitChance: 15, defendChance: 5, swingSpeed: 35, damageIncrease: 40 },
        lasting: true,
      },
      'robe of the eclipse': {
        cliloc: 1075082,
        graphic: 0x1f03,
        hue: 0x486,
        properties: { luck: 95 },
      },
      'robe of the equinox': {
        cliloc: 1075042,
        graphic: 0x1f04,
        hue: 0xd6,
        properties: { luck: 95 },
        elfOnly: true,
      },
      'soul seeker': {
        cliloc: 1075046,
        graphic: 0x2d33,
        hue: 0x38c,
        properties: { hitLeechStam: 40, hitLeechMana: 30, hitLeechHits: 30, swingSpeed: 60 },
        kinds: { cold: 100 },
        slayer: 'repond',
        lasting: true,
      },
      'talon bite': {
        cliloc: 1075029,
        graphic: 0x2d28,
        hue: 0x47e,
        properties: {
          dexBonus: 8,
          swingSpeed: 20,
          damageIncrease: 35,
          hitHarm: 33,
          useBestSkill: 1,
        },
        skills: { Tactics: 10 },
        lasting: true,
      },
      'totem of the void': {
        cliloc: 1075035,
        graphic: 0x2f5b,
        hue: 0x2d0,
        properties: { regenHits: 2, lowerManaCost: 10 },
      },
      'wildfire bow': {
        cliloc: 1075044,
        graphic: 0x2d1e,
        hue: 1161,
        properties: { velocity: 15 },
        skills: { Archery: 10 },
        kinds: { fire: 100 },
        lasting: true,
      },
      windsong: {
        cliloc: 1075031,
        graphic: 0x2d2b,
        hue: 172,
        properties: { damageIncrease: 35, selfRepair: 3, velocity: 25 },
        lasting: true,
      },
    };
    assert.equal(ML_ARTIFACTS.length, 21);
    assert.deepEqual(Object.keys(expect).sort(), ML_ARTIFACTS.map((one) => one.key).sort());
    for (const [key, want] of Object.entries(expect)) {
      const one = made(key);
      assert.equal(one.data['cliloc'], want.cliloc, `${key}: its name`);
      assert.equal(one.graphic, want.graphic, `${key}: its look`);
      assert.equal(one.hue, want.hue, `${key}: its colour`);
      assert.equal(one.data['artifact'], true, `${key}: an artifact`);
      assert.deepEqual(one.data['properties'], want.properties, `${key}: its properties`);
      assert.deepEqual(one.data['skillBonuses'], want.skills, `${key}: its skills`);
      if (want.resists)
        for (const [kind, value] of Object.entries(want.resists))
          assert.equal(one.arms?.resists?.[kind as ResistKind], value, `${key}: ${kind}`);
      assert.deepEqual(one.data['damageKinds'], want.kinds, `${key}: what its blows are`);
      assert.equal(one.data['slayer'], want.slayer, `${key}: its slayer`);
      assert.equal(one.data['talismanSlayer'], want.talismanSlayer, `${key}: a talisman's slayer`);
      assert.equal(one.data['elfOnly'], want.elfOnly, `${key}: for elves only`);
      assert.equal(one.data['maxHits'], want.lasting ? 255 : undefined, `${key}: its condition`);
    }
    // The Wildfire Bow resists a quarter more fire for its wielder.
    assert.deepEqual(made('wildfire bow').data['resists'], { fire: 25 });
    // The Aegis of Grace is a circlet one time in two: as light, and with the same resistances.
    const circlet = withLuck(0.1, () => artifacts.give(being(hero), 'aegis of grace'))!;
    assert.equal(circlet.graphic, 0x2b6e);
    assert.equal(circlet.data['mlArtifact'], 'aegis of grace');
    assert.equal(circlet.arms?.resists?.energy, 15);
    // The Helm of Swiftness is a winged helm in its own look: a winged helm's armour.
    assert.equal(made('helm of swiftness').arms?.armour, 40);
    // The pads are what lets a human ride a cu sidhe (game/creatures/mounts.ts asks for them by their kind).
    assert.equal(made('pads of the cu sidhe').kind, 'pads of the cu sidhe');
  });

  test('the elves’ own are for elves only; tooltips say so, and chaos and velocity', async () => {
    const { s, being, service } = await world('ml');
    const human = s.person(1, 'Human', 50, 50);
    const elf = s.person(2, 'Elf', 51, 50);
    being(elf).setRace('elf');
    const artifacts = service<MlArtifacts>('ml-artifacts');
    const robe = artifacts.give(being(human), 'robe of the equinox')!;
    const item = s.world.items.get(robe.serial)!;
    assert.equal(s.world.forbidden?.('equip', human, item), 'Only Elves may use this.');
    assert.equal(s.world.forbidden?.('equip', elf, item), undefined);
    assert.ok(
      tooltipOf(s, robe).some((line) => line.cliloc === 1075086),
      'Elves Only',
    );
    const boomstick = artifacts.give(being(human), 'boomstick')!;
    assert.ok(
      tooltipOf(s, boomstick).some((line) => line.cliloc === 1072846 && line.args === '100'),
      'chaos damage 100%',
    );
    const windsong = artifacts.give(being(human), 'windsong')!;
    assert.ok(tooltipOf(s, windsong).some((line) => line.cliloc === 1072793 && line.args === '25'));
    const ripper = artifacts.give(being(human), 'flesh ripper')!;
    assert.ok(
      tooltipOf(s, ripper).some((line) => line.cliloc === 1072507),
      'mage slayer',
    );
  });

  test("a bow's Velocity: three more harm for each tile flown; a weapon of the talismans' slayers", async () => {
    const { s, being, service } = await world('ml');
    const archer = s.person(1, 'Archer', 50, 50);
    const target = s.person(2, 'Target', 55, 50);
    const artifacts = service<MlArtifacts>('ml-artifacts');
    const windsong = artifacts.give(being(archer), 'windsong')!;
    assert.ok(being(archer).putOn(windsong, 2));
    const rules = service<{
      landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): void;
    }>('combat-rules');
    const before = being(target).hits;
    withLuck(0, () => rules.landed(being(archer), being(target), being(archer).weapon, 10));
    assert.equal(before - being(target).hits, 15, 'five tiles: fifteen');
    assert.ok(s.clilocs(archer).includes(1072794), 'Your arrow hits its mark with velocity!');
    assert.ok(s.clilocs(target).includes(1072795));
    // The Misericord, a dagger that slays wolves as a talisman's slayer does (the Gentle Blade's reward).
    const dagger = being(archer).give(0x0f52, 1)!;
    dagger.set('talismanSlayer', 'wolf');
    being(archer).stow(windsong);
    assert.ok(being(archer).putOn(dagger, 1));
    const wolf = s.npcs.spawn('direwolf', { map: 0, x: 51, y: 50, z: 0 }, 0)!;
    const talismans = service<Talismans>('talismans');
    assert.equal(talismans.slayerBonus(being(archer), being(wolf)), 100);
    assert.deepEqual(talismans.slayerLines(dagger), [{ cliloc: 1075462 }]);
  });

  test("the loot of Mondain's Legacy's dungeons has its elven arms, only there and only from it", async () => {
    const ml = await world('ml');
    const engine = ml.s.scripts.engine;
    const inside = lootArms(engine, 0, true, { map: 0, x: 25, y: 25, z: 0 });
    const outside = lootArms(engine, 0, true, { map: 0, x: 5, y: 5, z: 0 });
    for (const graphic of [0x2d32, 0x2d24, 0x2d22]) assert.ok(inside.weapon.includes(graphic));
    for (const graphic of [0x2d1e, 0x2d2b]) assert.ok(inside.ranged.includes(graphic));
    for (const graphic of [0x2b73, 0x2fc5, 0x2b74]) assert.ok(inside.armour.includes(graphic));
    assert.ok(inside.weapon.includes(0x0f61), 'the old weapons too');
    assert.ok(!outside.weapon.includes(0x2d32), 'not in Heartwood');
    assert.ok(!outside.armour.includes(0x2b73));
    assert.ok(
      !lootArms(engine, 0, false, { map: 0, x: 25, y: 25, z: 0 }).weapon.includes(0x2d32),
      "nor in a treasure chest's arms",
    );
    const se = await world('se');
    const before = lootArms(se.s.scripts.engine, 0, true, { map: 0, x: 25, y: 25, z: 0 });
    assert.ok(!before.weapon.includes(0x2d32), 'nothing elven before its era');
  });

  test("nothing of it in Samurai Empire, and a paragon's artifact goes to each who earned the chance", async () => {
    const { s, being, service, all } = await world('se');
    assert.equal(service('ml-artifacts'), undefined);
    assert.equal(service('talismans'), undefined);
    assert.equal(service('quivers'), undefined);
    const hero = s.person(1, 'Hero', 50, 50);
    assert.equal(being(hero).give('blade dance', 1), undefined);
    assert.equal(being(hero).give('talisman', 1), undefined);
    // A paragon killed by two: each has their own roll, as each has a right to its loot.
    const other = s.person(2, 'Other', 51, 51);
    const paragon = s.npcs.spawn('orc', { map: 0, x: 50, y: 51, z: 0 }, 0)!;
    being(paragon).data['paragon'] = true;
    being(paragon).setHitsMax(100);
    being(paragon).setHits(100);
    being(paragon).damage(40, being(hero));
    being(paragon).damage(40, being(other));
    withLuck(0, () => {
      s.combat.kill(paragon, hero);
      s.clock.advance(100);
    });
    const given = (m: Mobile): number => all(m).filter((one) => one.data['artifact']).length;
    assert.equal(given(hero), 1);
    assert.equal(given(other), 1);
    assert.equal(s.events.filter((e) => e.type === 'paragon.artifact').length, 2);
  });
});

describe('Talismans', () => {
  test('a random one: the odds of each part, as loot and rewards make them', () => {
    const always = withLuck(0, randomTalisman);
    assert.deepEqual(always, {
      summoner: 0,
      maxCharges: 10,
      charges: 10,
      maxChargeTime: 1800,
      chargeTime: 0,
      blessed: true,
      slayer: 'bear',
      craft: 'alchemy',
      exceptional: 30,
      success: 30,
    });
    const half = withLuck(0.5, randomTalisman);
    assert.deepEqual(half, {
      removal: 'damage',
      maxCharges: 0,
      charges: 0,
      maxChargeTime: 1200,
      chargeTime: 0,
      protection: { kind: KILLERS[32]![0], cliloc: KILLERS[32]![1], amount: 33 },
      killer: { kind: KILLERS[32]![0], cliloc: KILLERS[32]![1], amount: 55 },
      craft: 'cooking',
      success: 13,
    });
    // Over many: one in forty a summoner, two in three of the rest a remover.
    const many = Array.from({ length: 40000 }, randomTalisman);
    const share = (test: (t: TalismanState) => boolean): number =>
      many.filter(test).length / many.length;
    assert.ok(Math.abs(share((t) => t.summoner !== undefined) - 0.025) < 0.004);
    assert.ok(Math.abs(share((t) => t.removal !== undefined) - 0.975 * 0.65) < 0.01);
    assert.ok(Math.abs(share((t) => t.blessed === true) - 0.02) < 0.003);
    assert.ok(Math.abs(share((t) => t.slayer !== undefined) - 0.01) < 0.003);
    assert.ok(Math.abs(share((t) => t.killer !== undefined) - 0.5) < 0.015);
    assert.ok(Math.abs(share((t) => t.exceptional !== undefined) - 0.3) < 0.015);
    assert.ok(Math.abs(share((t) => t.success !== undefined) - 0.75) < 0.015);
    // A remover has charges half the time, ten to fifty; every summoner has them.
    const removers = many.filter((t) => t.removal);
    assert.ok(
      removers.every((t) => t.maxCharges === 0 || (t.maxCharges >= 10 && t.maxCharges <= 50)),
    );
    assert.ok(many.every((t) => t.summoner === undefined || t.maxCharges >= 10));
    // A killer 10 to 100, a protection 5 to 60; each crafting bonus 40 − 5 ln(7 to 403), rounded: 10 to 30.
    assert.ok(many.every((t) => !t.killer || (t.killer.amount >= 10 && t.killer.amount <= 100)));
    assert.ok(
      many.every((t) => !t.protection || (t.protection.amount >= 5 && t.protection.amount <= 60)),
    );
    assert.ok(many.every((t) => !t.success || (t.success >= 10 && t.success <= 30)));
  });

  test('a summoner: a creature for ten minutes in a follower’s place, gone as it is taken off; recharging ten seconds at a time', async () => {
    const { s, being, wear, service } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50);
    const talisman = wear(hero, 'talisman', TALISMAN_LAYER);
    // A talisman of Sheep Summoning, with two charges.
    talisman.set('talisman', {
      summoner: 12,
      maxCharges: 2,
      charges: 2,
      maxChargeTime: 1800,
      chargeTime: 0,
    } satisfies TalismanState);
    const talismans = service<Talismans>('talismans');
    assert.deepEqual(talismans.nameLine(talisman), { cliloc: 1072400, args: '#1018285' });
    talismans.use(talisman, being(hero));
    const pets = s.pets().petsOf(being(hero));
    assert.equal(pets.length, 1);
    assert.equal(pets[0]!.kind, 'summonedsheep');
    assert.equal(pets[0]!.summoned, false, 'not to be sent back by a spell');
    assert.equal(s.pets().handsFull(being(hero)), 1);
    assert.equal(talismans.stateOf(talisman)!.charges, 1);
    assert.equal(talismans.stateOf(talisman)!.chargeTime, 1800);
    talismans.use(talisman, being(hero));
    assert.ok(s.clilocs(hero).includes(1074882), 'You must wait ~1_val~ seconds');
    s.clock.advance(10_050);
    assert.equal(talismans.stateOf(talisman)!.chargeTime, 1790);
    assert.ok(tooltipOf(s, talisman).some((l) => l.cliloc === 1074884 && l.args === '1790'));
    // Taken off: the sheep goes, and the recharging stops.
    being(hero).stow(talisman);
    s.clock.advance(100);
    assert.equal(s.pets().petsOf(being(hero)).length, 0);
    s.clock.advance(20_000);
    assert.equal(talismans.stateOf(talisman)!.chargeTime, 1790);
    // Put on again: its whole time afresh.
    being(hero).putOn(talisman, TALISMAN_LAYER);
    assert.equal(talismans.stateOf(talisman)!.chargeTime, 1800);
    // Used up: out of charges, once recharged.
    talisman.set('talisman', { ...talismans.stateOf(talisman)!, charges: 0, chargeTime: 0 });
    talismans.use(talisman, being(hero));
    assert.ok(s.clilocs(hero).includes(1042544), 'This item is out of charges.');
    // In the pack, not worn: it does nothing.
    being(hero).stow(talisman);
    talismans.use(talisman, being(hero));
    assert.ok(s.clilocs(hero).includes(502641), 'You must equip this item to use it.');
  });

  test('a thing summoner: ten boards, a minute to recharge', async () => {
    const { s, being, wear, service, all } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50);
    const talisman = wear(hero, 'talisman', TALISMAN_LAYER);
    talisman.set('talisman', {
      summoner: 17,
      maxCharges: 10,
      charges: 10,
      maxChargeTime: 60,
      chargeTime: 0,
    } satisfies TalismanState);
    const talismans = service<Talismans>('talismans');
    talismans.use(talisman, being(hero));
    assert.equal(
      all(hero)
        .filter((one) => one.graphic === 0x1bd7)
        .reduce((sum, one) => sum + one.amount, 0),
      10,
    );
    assert.ok(s.clilocs(hero).includes(1075000), 'You have been given some wooden boards.');
    s.clock.advance(60_100);
    assert.equal(talismans.stateOf(talisman)!.chargeTime, 0);
    assert.ok(
      tooltipOf(s, talisman).some((l) => l.cliloc === 1074883),
      'Fully Charged',
    );
  });

  test('a remover lifts curses, wards or lasting harm from whoever it is aimed at', async () => {
    const { s, being, wear, service } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50);
    const friend = s.person(2, 'Friend', 52, 50);
    const talisman = wear(hero, 'talisman', TALISMAN_LAYER);
    const talismans = service<Talismans>('talismans');
    const remover = (removal: 'ward' | 'damage' | 'curse'): void =>
      talisman.set('talisman', {
        removal,
        maxCharges: 0,
        charges: 0,
        maxChargeTime: 1200,
        chargeTime: 0,
      } satisfies TalismanState);
    remover('curse');
    assert.deepEqual(talismans.nameLine(talisman), { cliloc: 1072389, args: '#1072407' });
    being(friend).setStatMod('str', 'curse', -10);
    talismans.use(talisman, being(hero));
    s.pick(hero, friend);
    assert.equal(being(friend).statMod('str', 'curse'), 0);
    assert.ok(s.clilocs(friend).includes(1072408));
    assert.ok(s.clilocs(hero).includes(1072409));
    assert.equal(talismans.stateOf(talisman)!.chargeTime, 1200);
    remover('ward');
    being(friend).setWard('magicReflect', 20);
    talismans.use(talisman, being(hero));
    s.pick(hero, friend);
    assert.equal(being(friend).wards.magicReflect, 0);
    assert.ok(s.clilocs(friend).includes(1072402));
    // From Age of Shadows the wards are resistances the spells lend: those end too.
    remover('ward');
    being(friend).setResistMod('magic reflection', { physical: -25, fire: 10 });
    being(friend).setResistMod('reactive armour', { physical: 15, fire: -5 });
    being(friend).setResistMod('protection', { physical: -15 });
    talismans.use(talisman, being(hero));
    s.pick(hero, friend);
    for (const ward of ['magic reflection', 'reactive armour', 'protection'])
      assert.equal(being(friend).resistMod(ward), undefined, `${ward} ended`);
    remover('damage');
    talismans.use(talisman, being(hero));
    s.pick(hero, hero);
    assert.ok(s.clilocs(hero).includes(1072405));
    assert.ok(!s.clilocs(hero).includes(1072406), 'nobody else to tell');
  });

  test('a killer adds to a blow once, on its one kind; a protection takes off harm from it; a slayer doubles', async () => {
    const { s, being, wear, service } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50, { [skill('Wrestling')]: 100 });
    const cow = s.npcs.spawn('cow', { map: 0, x: 51, y: 50, z: 0 }, 0)!;
    const rules = service<{
      blow(attacker: Being, target: Being, weapon: Being['weapon']): number;
    }>('combat-rules');
    const blow = (): number =>
      withLuck(0.5, () => rules.blow(being(hero), being(cow), being(hero).weapon));
    const plain = blow();
    const talisman = wear(hero, 'talisman', TALISMAN_LAYER);
    talisman.set('talisman', {
      maxCharges: 0,
      charges: 0,
      maxChargeTime: 0,
      chargeTime: 0,
      killer: { kind: 'cow', cliloc: 1072494, amount: 50 },
      protection: { kind: 'cow', cliloc: 1072494, amount: 50 },
    } satisfies TalismanState);
    assert.equal(blow(), Math.floor((plain * 150) / 100), 'half again, and only once');
    assert.ok(
      tooltipOf(s, talisman).some((l) => l.cliloc === 1072388 && l.args === '#1072494\t50'),
    );
    // The cow's harm is halved; another's is not.
    const combat = service<{
      harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
    }>('combat');
    const hurt = (from: Mobile): number => {
      const before = being(hero).hits;
      combat.harm(being(hero), 20, { physical: 100 }, being(from));
      const lost = before - being(hero).hits;
      being(hero).setHits(being(hero).hitsMax);
      return lost;
    };
    assert.equal(hurt(cow), 10);
    const bull = s.npcs.spawn('bull', { map: 0, x: 49, y: 50, z: 0 }, 0)!;
    assert.equal(hurt(bull), 20);
    // A bovine slayer: twice as hard on a bull as without it.
    const onBull = (): number =>
      withLuck(0.5, () => rules.blow(being(hero), being(bull), being(hero).weapon));
    talisman.set('talisman', { maxCharges: 0, charges: 0, maxChargeTime: 0, chargeTime: 0 });
    const plainBull = onBull();
    talisman.set('talisman', {
      maxCharges: 0,
      charges: 0,
      maxChargeTime: 0,
      chargeTime: 0,
      slayer: 'bovine',
    } satisfies TalismanState);
    assert.equal(onBull(), Math.floor((plainBull * 200) / 100));
    assert.ok(
      tooltipOf(s, talisman).some((l) => l.cliloc === 1072512),
      'bovine slayer',
    );
  });

  test('a craft’s bonuses: to succeed, and to be exceptional, at its own trade only', async () => {
    const { s, being, wear, service } = await world('ml');
    const tinker = s.person(1, 'Tinker', 50, 50, { [skill('Tinkering')]: 50 });
    const crafting = service<{
      recipes(trade: string): readonly Recipe[];
      chance(by: Being, trade: string, recipe: Recipe): number;
    }>('crafting');
    // Something a tinker of fifty may or may not make.
    const recipe = crafting.recipes('Tinkering').find((one) => {
      const odds = crafting.chance(being(tinker), 'Tinkering', one);
      return odds > 0 && odds < 0.8;
    })!;
    assert.ok(recipe);
    const before = crafting.chance(being(tinker), 'Tinkering', recipe);
    const talisman = wear(tinker, 'talisman', TALISMAN_LAYER);
    talisman.set('talisman', {
      maxCharges: 0,
      charges: 0,
      maxChargeTime: 0,
      chargeTime: 0,
      craft: 'tinkering',
      success: 20,
      exceptional: 25,
    } satisfies TalismanState);
    assert.ok(
      Math.abs(crafting.chance(being(tinker), 'Tinkering', recipe) - Math.min(1, before + 0.2)) <
        1e-9,
    );
    const talismans = service<Talismans>('talismans');
    assert.deepEqual(talismans.craftBonus(being(tinker), 'Tinkering'), {
      success: 20,
      exceptional: 25,
    });
    assert.deepEqual(talismans.craftBonus(being(tinker), 'Blacksmithy'), {
      success: 0,
      exceptional: 0,
    });
    assert.ok(
      tooltipOf(s, talisman).some(
        (l) => l.cliloc === 1072394 && l.args === `#${1044060 + skill('Tinkering')}	20`,
      ),
    );
    assert.ok(
      tooltipOf(s, talisman).some(
        (l) => l.cliloc === 1072395 && l.args === `#${1044060 + skill('Tinkering')}	25`,
      ),
    );
  });

  test('bound to its first wearer, and none other may put it on; the artifacts and the token', async () => {
    const { s, being, wear, service } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50);
    const other = s.person(2, 'Other', 51, 50);
    const talisman = being(hero).give('talisman', 1)!;
    talisman.set('talisman', {
      maxCharges: 0,
      charges: 0,
      maxChargeTime: 0,
      chargeTime: 0,
      blessed: true,
    } satisfies TalismanState);
    assert.deepEqual(service<Talismans>('talismans').ownerLine(talisman), {
      cliloc: 1072304,
      args: 'Nobody',
    });
    being(hero).putOn(talisman, TALISMAN_LAYER);
    assert.equal(talisman.data['blessed'], true);
    assert.deepEqual(service<Talismans>('talismans').ownerLine(talisman), {
      cliloc: 1072304,
      args: 'Hero',
    });
    assert.equal(
      s.world.forbidden?.('equip', other, s.world.items.get(talisman.serial)!),
      'You are not the owner.',
    );
    // The Bloodwood Spirit lifts lasting harm without end; the Totem calls up a knight or a sheep.
    const bloodwood = wear(other, 'bloodwood spirit', TALISMAN_LAYER);
    const state = service<Talismans>('talismans').stateOf(bloodwood)!;
    assert.equal(state.removal, 'damage');
    assert.equal(state.maxChargeTime, 1200);
    assert.equal(state.maxCharges, 0);
    assert.ok(state.protection, 'always a protection');
    const token = being(hero).give('friend of the library token', 1)!;
    assert.equal(token.data['cliloc'], 1073136);
    assert.equal(token.hue, 0x28a);
    assert.equal(service<Talismans>('talismans').stateOf(token)!.maxChargeTime, 0);
    // A random one, as the reward bags and the peerless have them.
    const random = service<Talismans>('talismans').random(being(hero))!;
    assert.ok([0x2f58, 0x2f59, 0x2f5a, 0x2f5b].includes(random.graphic));
    assert.ok(service<Talismans>('talismans').stateOf(random));
  });

  test('the reward bags hold a talisman one time in twenty; a box one besides one time in four', async () => {
    const { s, being } = await world('ml');
    const hero = s.person(1, 'Hero', 50, 50);
    const bag = withLuck(0.01, () => being(hero).give('trinket bag', 1))!;
    assert.equal(bag.contents().filter((one) => one.data['talisman']).length, 2);
    const plain = withLuck(0.06, () => being(hero).give('trinket bag', 1))!;
    assert.equal(plain.contents().filter((one) => one.data['talisman']).length, 0);
    const box = withLuck(0.2, () => being(hero).give('reward box', 1))!;
    assert.equal(box.contents().filter((one) => one.data['talisman']).length, 1);
  });
});

describe('Quivers', () => {
  test('worn, a quiver holds the arrows shot first, lightens them, and every shot hits harder', async () => {
    const { s, being, thing, wear, service } = await world('ml');
    const archer = s.person(1, 'Archer', 50, 50, { [skill('Archery')]: 100 });
    const target = s.person(2, 'Target', 55, 50);
    s.world.items.create(BOW, { kind: 'equipped', parent: archer.serial, layer: 2 });
    const quiver = wear(archer, 'elven quiver', CLOAK);
    const quivers = service<Quivers>('quivers');
    assert.equal(quivers.quiverOf(being(archer))?.serial, quiver.serial);
    quiver.add(ARROW, 100);
    // A hundred arrows, ten stones, weigh seven in it.
    assert.equal(contentsOf(s.world, { serial: quiver.serial }).weight, 7);
    assert.equal(quivers.takeAmmo(being(archer), ARROW), true);
    assert.equal(quiver.contents()[0]!.amount, 99);
    assert.equal(quivers.takeAmmo(being(archer), 0x1bfb), false, 'no bolts in it');
    // Ten in a hundred harder, after resistances.
    assert.equal(s.scripts.engine.adjusted('damage', being(archer), being(target), 50), 55);
    assert.ok(
      tooltipOf(s, quiver).some((l) => l.cliloc === 1075265 && l.args === '99\t500'),
      'Ammo: 99/500 arrows',
    );
    assert.ok(tooltipOf(s, quiver).some((l) => l.cliloc === 1072210 && l.args === '30'));
    // Only arrows or bolts, one sort, five hundred at most.
    const dagger = s.world.items.create(0x0f52, {
      kind: 'container',
      parent: s.world.items.equippedOn(archer.serial, 21)!.serial,
      x: 1,
      y: 1,
    });
    const quiverItem = s.world.items.get(quiver.serial)!;
    assert.equal(
      s.world.forbidden?.('put', archer, { item: dagger, into: quiverItem }),
      'The container can not hold that type of object.',
    );
    const bolts = s.world.items.create(
      0x1bfb,
      {
        kind: 'container',
        parent: s.world.items.equippedOn(archer.serial, 21)!.serial,
        x: 1,
        y: 1,
      },
      5,
    );
    assert.ok(s.world.forbidden?.('put', archer, { item: bolts, into: quiverItem }));
    const lots = s.world.items.create(
      ARROW,
      {
        kind: 'container',
        parent: s.world.items.equippedOn(archer.serial, 21)!.serial,
        x: 1,
        y: 1,
      },
      402,
    );
    assert.ok(s.world.forbidden?.('put', archer, { item: lots, into: quiverItem }), 'over 500');
    s.world.items.setAmount(lots, 401);
    assert.equal(s.world.forbidden?.('put', archer, { item: lots, into: quiverItem }), undefined);
    void thing;
  });

  test('the Quiver of Rage: a fifth of each kind of harm; the Elements: chaos', async () => {
    const { s, being, wear, service } = await world('ml');
    const archer = s.person(1, 'Archer', 50, 50);
    s.world.items.create(BOW, { kind: 'equipped', parent: archer.serial, layer: 2 });
    const rage = wear(archer, 'quiver of rage', CLOAK);
    const quivers = service<Quivers>('quivers');
    assert.deepEqual(quivers.blowKinds(being(archer)), {
      physical: 20,
      fire: 20,
      cold: 20,
      poison: 20,
      energy: 20,
    });
    assert.equal(rage.data['weightReduction'], 25);
    being(archer).stow(rage);
    const elements = wear(archer, 'quiver of elements', CLOAK);
    assert.deepEqual(quivers.blowKinds(being(archer)), { chaos: 100 });
    assert.equal(elements.data['weightReduction'], 50);
    assert.ok(tooltipOf(s, elements).some((l) => l.cliloc === 1072846 && l.args === '100'));
    // No bow in hand: a quiver changes nothing.
    const bare = s.person(2, 'Bare', 52, 50);
    wear(bare, 'quiver of rage', CLOAK);
    assert.equal(quivers.blowKinds(being(bare)), undefined);
  });
});
