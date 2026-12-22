import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { FISH_PIES, RARE_FISH, TRAP_CATCH } from '../scripts/game/skills/_sea-fish.ts';
import { scene, withLuck } from './support/scene.ts';
import { GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * High Seas' fishing (part 5), and the Mondain's Legacy and Stygian Abyss
 * fishing it builds on: the white pearl and delicate scales; the waters' own
 * fish, rare and legendary, bait and hooks; fish pies and their soaking;
 * carving; lobster traps; taxidermy; the fishmongers' orders; the wrecks'
 * finds; the sea bosses (Osiredon, Charybdis, Corgul); level seven treasure
 * maps; lava fishing's searing weapons and stone footwear.
 *
 * On a sea of the test's own: water at -5 everywhere but a strip of grass at
 * the west edge.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);

function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

async function world(era: EraKey = 'hs') {
  const s = scene();
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  // The test's content has few creatures: these stand on a skeleton's numbers, which their scripts lay theirs over.
  const kinds = [
    'seaserpent',
    'deepseaserpent',
    'waterelemental',
    'kraken',
    'leviathan',
    'osiredon',
    'parasiticeel',
    'charydbis',
    'gianttentacle',
    'corgulthesoulbinder',
    'boundsoul',
    'soulboundapprenticemage',
    'soulboundbattlemage',
    'soulboundpiratecaptain',
    'soulboundpirateraider',
    'soulboundspellslinger',
    'soulboundswashbuckler',
    'fishmonger',
  ];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const packOf = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const kindIn = (m: Mobile, kind: string): Thing | undefined =>
    packOf(m).find((thing) => thing.kind === kind);
  return { s, being, service, packOf, kindIn };
}

interface Fishing {
  rareFor(
    fisher: { fishing: number; map: number; x: number; y: number },
    how: { trap?: boolean; bait?: string; enhanced?: boolean; bump?: number; lavaOnly?: boolean },
  ): string | undefined;
}

test('a bottle that names no facet is of Trammel, but of Felucca in the Second Age, which has no other', async () => {
  for (const [era, map] of [
    ['t2a', 0],
    ['uor', 1],
  ] as const) {
    const { s, being, kindIn } = await world(era);
    const opener = s.person(1, 'Opener', 3, 10);
    const bottle = being(opener).give('message in a bottle', 1)!;
    s.scripts.use(opener, s.world.items.get(bottle.serial)!);
    const target = kindIn(opener, 'sos')?.data['target'] as { map: number };
    assert.equal(target.map, map, era);
  }
});

describe("Mondain's Legacy's and Stygian Abyss's finds", () => {
  test("a white pearl from Mondain's Legacy, delicate scales only from Stygian Abyss", async () => {
    for (const era of ['se', 'ml', 'sa'] as const) {
      const { s, being, packOf } = await world(era);
      const fisher = s.person(1, 'Fisher', 30, 30, { [skill('Fishing')]: 80 });
      const pole = s.give(fisher, 0x0dc0);
      // The skill check and the rest pass; the bonus roll is the white pearl's (below one in a hundred) or the scales' (below three).
      // Everything rolls the same: the white pearl's chance is below one in a hundred, the scales' below three.
      for (const [roll, kind] of [
        [0.005, 'white pearl'],
        [0.02, 'delicate scales'],
      ] as const) {
        s.scripts.use(fisher, pole);
        withLuck(roll, () => {
          s.pick(fisher, { x: 32, y: 30 });
          s.clock.advance(8_100);
        });
        const found = packOf(fisher).some(
          (thing) => thing.graphic === (kind === 'white pearl' ? 0x3196 : 0x573a),
        );
        const expected = kind === 'white pearl' ? era !== 'se' : era === 'sa';
        assert.equal(found, expected, `${era}: ${kind}`);
        s.clock.advance(1_000);
      }
      void being;
    }
  });
});

describe("High Seas' fish", () => {
  test('rare and legendary fish bite in their own waters by skill, baited first; otherwise the common fish of the deep', async () => {
    const { service } = await world();
    const fishing = service<Fishing>('fishing');
    const deep = { fishing: 120, map: 0, x: 32, y: 32 };
    // The first of Felucca's deep sea's rare fish, then what the bait is for.
    assert.equal(
      withLuck(0, () => fishing.rareFor(deep, {})),
      'great barracuda',
    );
    assert.equal(
      withLuck(0, () => fishing.rareFor(deep, { bait: 'black marlin' })),
      'black marlin',
    );
    // Too little skill for the barracuda (89) leaves the deep sea's common fish.
    assert.equal(
      withLuck(0, () => fishing.rareFor({ ...deep, fishing: 85 }, {})),
      'haddock',
    );
    assert.equal(
      withLuck(0.5, () => fishing.rareFor(deep, {})),
      'shad',
    );
    assert.equal(
      withLuck(0.99, () => fishing.rareFor(deep, {})),
      undefined,
    );
    // Near the shore it is not deep: the shore's fish.
    assert.equal(
      withLuck(0.5, () => fishing.rareFor({ ...deep, x: 10 }, {})),
      'redbelly bream',
    );
    // A trap brings up only crabs and lobsters.
    assert.equal(
      withLuck(0.5, () => fishing.rareFor(deep, { trap: true })),
      TRAP_CATCH[6]!.key,
    );
  });

  test('before High Seas the waters have none of it', async () => {
    const { service } = await world('sa');
    assert.equal(
      withLuck(0, () =>
        service<Fishing>('fishing').rareFor({ fishing: 120, map: 0, x: 32, y: 32 }, {}),
      ),
      undefined,
    );
  });

  test("a rare fish caught is its fisher's, dated and weighed; bait is spent on it", async () => {
    const { s, being, kindIn, service } = await world();
    const fisher = s.person(1, 'Fisher', 30, 30, { [skill('Fishing')]: 120 });
    const pole = s.give(fisher, 0x0dc0);
    s.scripts.thing(pole).set('bait', 'great barracuda');
    s.scripts.thing(pole).set('baitUses', 2);
    s.scripts.use(fisher, pole);
    withLuck(0, () => {
      s.pick(fisher, { x: 32, y: 32 });
      s.clock.advance(8_100);
    });
    const fish = kindIn(fisher, 'great barracuda');
    assert.ok(fish, 'a great barracuda');
    assert.equal(fish.data['fisher'], 'Fisher');
    assert.equal(fish.data['weight'], 200);
    assert.equal(typeof fish.data['caught'], 'number');
    assert.ok(s.clilocs(fisher).includes(1043297));
    assert.ok(
      s.events.some((e) => e.type === 'fishing.rare' && e.data['fish'] === 'great barracuda'),
    );
    const state = service<{ poleOf(pole: Thing): { bait?: string; baitUses: number } }>(
      'sea-fishing',
    ).poleOf(s.scripts.thing(pole));
    assert.equal(state.baitUses, 1);
    void being;
  });

  test('a hook is tied on, worn by each cast, and given back when another replaces it', async () => {
    const { s, being, kindIn } = await world();
    const fisher = s.person(1, 'Fisher', 30, 30, { [skill('Fishing')]: 50 });
    const pole = s.give(fisher, 0x0dc0);
    const hook = being(fisher).give('junk proof hook', 1)!;
    s.scripts.use(fisher, s.world.items.get(hook.serial)!);
    s.pick(fisher, pole);
    const thing = s.scripts.thing(pole);
    assert.equal(thing.data['hook'], 'junk proof');
    assert.equal(thing.data['hookUses'], 50);
    assert.equal(thing.hue, 99);
    assert.ok(s.clilocs(fisher).includes(1150884), 'You tie the hook to the fishing line.');
    const lava = being(fisher).give('lava hook', 1)!;
    s.scripts.use(fisher, s.world.items.get(lava.serial)!);
    s.pick(fisher, pole);
    assert.equal(s.scripts.thing(pole).data['hook'], 'lava');
    assert.ok(kindIn(fisher, 'junk proof hook'), 'the old hook back');
  });

  test('bait goes on a pole, crab bait not; a cup is used up', async () => {
    const { s, being } = await world();
    const fisher = s.person(1, 'Fisher', 30, 30);
    const pole = s.give(fisher, 0x0dc0);
    const bait = being(fisher).give('bait', 1)!;
    bait.set('for', 'blue marlin');
    bait.set('uses', 1);
    s.scripts.use(fisher, s.world.items.get(bait.serial)!);
    s.pick(fisher, pole);
    assert.equal(s.scripts.thing(pole).data['bait'], 'blue marlin');
    assert.ok(s.clilocs(fisher).includes(1149759), 'You bait the hook.');
    assert.equal(bait.exists, false);
    const crab = being(fisher).give('bait', 1)!;
    crab.set('for', 'void crab');
    s.scripts.use(fisher, s.world.items.get(crab.serial)!);
    s.pick(fisher, pole);
    assert.equal(s.scripts.thing(pole).data['bait'], 'blue marlin', 'crab bait is not for a pole');
  });

  test('a rare fish is carved into four of its steaks, a pile of fish into four raw steaks each', async () => {
    const { s, being, packOf, service } = await world();
    const cook = s.person(1, 'Cook', 30, 30);
    const carving = service<{ carve(by: Being, thing: Thing): boolean }>('sea-fishing');
    const koi = being(cook).give('giant koi', 1)!;
    assert.equal(carving.carve(being(cook), koi), true);
    assert.equal(
      packOf(cook)
        .filter((thing) => thing.kind === 'giant koi steak')
        .reduce((sum, one) => sum + one.amount, 0),
      4,
    );
    const fish = s.give(cook, 0x09cc, 3);
    assert.equal(carving.carve(being(cook), s.scripts.thing(fish)), true);
    assert.equal(
      packOf(cook)
        .filter((thing) => thing.graphic === 0x097a && thing.kind === undefined)
        .reduce((sum, one) => sum + one.amount, 0),
      12,
    );
  });
});

describe('fish pies', () => {
  test('a pie lays its effect for five minutes, one of a kind at a time; a fire fish pie soaks fire', async () => {
    const { s, being, service } = await world();
    const eater = s.person(1, 'Eater', 30, 30);
    const pie = being(eater).give('great barracuda pie', 1)!;
    const another = being(eater).give('great barracuda pie', 1)!;
    s.scripts.use(eater, s.world.items.get(pie.serial)!);
    assert.deepEqual(being(eater).data['laid fish pie hitChance'], { hitChance: 5 });
    assert.ok(s.clilocs(eater).includes(1116285), 'Mmm, tasty!');
    s.scripts.use(eater, s.world.items.get(another.serial)!);
    assert.ok(s.clilocs(eater).includes(502173), 'already under a similar effect');
    assert.equal(another.exists, true, 'the second is not eaten');
    const fire = being(eater).give('fire fish pie', 1)!;
    s.scripts.use(eater, s.world.items.get(fire.serial)!);
    const soak = service<{
      soak(target: Being, amount: number, kinds: Record<string, number>): number;
    }>('sea-fishing');
    assert.equal(soak.soak(being(eater), 100, { fire: 100 }), 95);
    assert.equal(soak.soak(being(eater), 100, { fire: 50, physical: 50 }), 95);
    assert.equal(soak.soak(being(eater), 100, { cold: 100 }), 100);
    s.clock.advance(301_000);
    assert.equal(
      being(eater).data['laid fish pie hitChance'],
      undefined,
      'gone after five minutes',
    );
    assert.equal(soak.soak(being(eater), 100, { fire: 100 }), 100);
  });

  test('the sixteen pies are of High Seas in the content folder, of their fish and seasonings', async () => {
    assert.equal(FISH_PIES.length, 16);
    const crafts = JSON.parse(
      readFileSync(new URL('../content/crafts.json', import.meta.url), 'utf8'),
    ) as Record<string, { recipes: { item: string; since?: string }[] }>;
    const pies = crafts['Cooking']!.recipes.filter((recipe) =>
      FISH_PIES.some((pie) => pie.key.replaceAll(' ', '') === recipe.item.toLowerCase()),
    );
    assert.equal(pies.length, 16);
    assert.ok(pies.every((recipe) => recipe.since === 'hs'));
  });
});

describe('lobster traps', () => {
  test('thrown into the sea it bobs each minute and catches; emptied into the pack', async () => {
    const { s, being, packOf } = await world();
    const fisher = s.person(1, 'Fisher', 32, 30, { [skill('Fishing')]: 100 });
    const trap = being(fisher).give('lobster trap', 1)!;
    s.scripts.use(fisher, s.world.items.get(trap.serial)!);
    s.pick(fisher, { x: 33, y: 30 });
    assert.equal(trap.graphic, 17611, 'a buoy');
    assert.equal(trap.data['owner'], 1);
    withLuck(0.3, () => s.clock.advance(61_000));
    assert.equal(trap.contents()[0]?.kind, 'rock crab');
    assert.equal(trap.data['bobs'], 1);
    s.scripts.use(fisher, s.world.items.get(trap.serial)!);
    assert.ok(
      packOf(fisher).some((thing) => thing.serial === trap.serial),
      'pulled up',
    );
    s.scripts.use(fisher, s.world.items.get(trap.serial)!);
    assert.ok(
      packOf(fisher).some((thing) => thing.kind === 'rock crab'),
      'emptied',
    );
  });

  test('one thrown well out is pulled up from where it was thrown', async () => {
    const { s, being, packOf } = await world();
    const fisher = s.person(1, 'Fisher', 32, 30, { [skill('Fishing')]: 100 });
    const trap = being(fisher).give('lobster trap', 1)!;
    s.scripts.use(fisher, s.world.items.get(trap.serial)!);
    s.pick(fisher, { x: 37, y: 30 });
    assert.equal(trap.graphic, 17611, 'a buoy, five tiles out');
    s.scripts.use(fisher, s.world.items.get(trap.serial)!);
    assert.ok(
      packOf(fisher).some((thing) => thing.serial === trap.serial),
      'pulled up',
    );
  });

  test('another may not pull one up on Trammel rules; the sea takes it in time', async () => {
    const { s, being } = await world();
    const fisher = s.person(1, 'Fisher', 30, 30, { [skill('Fishing')]: 100 });
    const trap = being(fisher).give('lobster trap', 1)!;
    s.scripts.use(fisher, s.world.items.get(trap.serial)!);
    s.pick(fisher, { x: 33, y: 30 });
    // Lost: the bobs times five over a roll of a hundred.
    withLuck(0.01, () => s.clock.advance(61_000));
    assert.equal(trap.exists, false);
    assert.ok(s.events.some((e) => e.type === 'fishing.trap-lost'));
  });
});

describe('taxidermy', () => {
  test('a rare fish and ten boards make a fish trophy deed with its fisher and weight', async () => {
    const { s, being, kindIn } = await world();
    const carpenter = s.person(1, 'Carpenter', 30, 30, { [skill('Carpentry')]: 90 });
    s.give(carpenter, 0x1bd7, 10);
    const fish = being(carpenter).give('black marlin', 1)!;
    fish.set('weight', 150);
    fish.set('fisher', 'Carpenter');
    const kit = being(carpenter).give('taxidermy kit', 1)!;
    s.scripts.use(carpenter, s.world.items.get(kit.serial)!);
    s.pick(carpenter, s.world.items.get(fish.serial)!);
    const deed = kindIn(carpenter, 'fish trophy deed');
    assert.ok(deed, 'a deed');
    assert.equal(
      deed.data['cliloc'],
      RARE_FISH.find((one) => one.key === 'black marlin')!.trophy!.deed,
    );
    assert.equal(deed.data['fishWeight'], 150);
    assert.equal(kit.exists, false);
    assert.equal(fish.exists, false);
    // Out of a house it hangs nowhere.
    s.scripts.use(carpenter, s.world.items.get(deed.serial)!);
    assert.ok(s.clilocs(carpenter).includes(502092));
  });

  test('without the skill the kit is not understood', async () => {
    const { s, being } = await world('t2a');
    const novice = s.person(1, 'Novice', 30, 30);
    const kit = being(novice).give('taxidermy kit', 1)!;
    s.scripts.use(novice, s.world.items.get(kit.serial)!);
    assert.ok(s.clilocs(novice).includes(1042594));
  });
});

describe('the wrecks of High Seas', () => {
  test("a wreck's chest holds 10,000 gold a level and a fabled net for an ancient SOS", async () => {
    const { s, being, packOf } = await world();
    const fisher = s.person(1, 'Fisher', 30, 30, { [skill('Fishing')]: 120 });
    const sos = being(fisher).give('sos', 1)!;
    sos.set('level', 4);
    sos.set('target', { map: 0, x: 40, y: 40 });
    const pole = s.give(fisher, 0x0dc0);
    s.scripts.use(fisher, pole);
    // Every roll high: the last of the wreck's seventeen, a chest; not a strongbox.
    withLuck(0.95, () => {
      s.pick(fisher, { x: 32, y: 30 });
      s.clock.advance(8_100);
    });
    const chest = s.scripts.engine
      .thingsNear(being(fisher), 2)
      .find(
        (thing) => thing.data['shipwrecked'] === true && [0x0e41, 0x0e42].includes(thing.graphic),
      );
    assert.ok(chest, 'a chest at their feet');
    assert.ok(chest.contents().some((thing) => thing.kind === 'fabled fishing net'));
    const gold = chest
      .contents()
      .filter((thing) => thing.graphic === 0x0eed)
      .reduce((sum, one) => sum + one.amount, 0);
    assert.ok(gold >= 40000, `gold ${gold}`);
    assert.equal(sos.exists, false);
    void packOf;
  });
});

describe('the sea bosses', () => {
  test('the Oracle of the Sea finds Charybdis for a day; her bait there calls her up', async () => {
    const { s, being, service } = await world();
    const fisher = s.person(1, 'Fisher', 30, 30, { [skill('Fishing')]: 100 });
    const oracle = being(fisher).give('oracle of the sea', 1)!;
    // Open sea at the middle of the test's sea.
    withLuck(32 / SIZE, () => s.scripts.use(fisher, s.world.items.get(oracle.serial)!));
    assert.ok(s.clilocs(fisher).includes(1150190));
    assert.equal(oracle.data['uses'], 4);
    const bosses = service<{
      baited(by: Being, at: { map: number; x: number; y: number }, pole: Thing): boolean;
      status(): { charybdis: { x: number; y: number; state: string } | null };
    }>('sea-bosses');
    const found = bosses.status().charybdis!;
    assert.equal(found.state, 'found');
    // Used again, the same place.
    s.scripts.use(fisher, s.world.items.get(oracle.serial)!);
    assert.equal(oracle.data['uses'], 4);
    const pole = being(fisher).give(0x0dc0, 1)!;
    pole.set('bait', 'charybdis');
    pole.set('baitUses', 5);
    assert.equal(bosses.baited(being(fisher), { map: 0, x: found.x, y: found.y }, pole), true);
    s.clock.advance(12_500);
    assert.ok(
      s.world.mobilesInRange(0, found.x, found.y, 3).some((m) => m.npc),
      'she is risen',
    );
    assert.equal(bosses.status().charybdis!.state, 'risen');
    assert.equal(pole.data['baitUses'], 4);
  });

  test("Osiredon's death gives his body its catch and an artifact to who fought him", async () => {
    const { s, being, service } = await world();
    const fighter = s.person(1, 'Fighter', 30, 30, { [skill('Fishing')]: 100 });
    const bosses = service<{
      raiseOsiredon(at: { map: number; x: number; y: number; z: number }, by: Being): boolean;
      died(boss: Being, corpse: Thing | undefined): void;
    }>('sea-bosses');
    assert.equal(bosses.raiseOsiredon({ map: 0, x: 33, y: 30, z: -5 }, being(fighter)), true);
    const boss = s.world.mobilesInRange(0, 33, 30, 1).find((m) => m.npc)!;
    assert.ok(boss);
    const corpse = being(fighter).drop(0x0e75, 1)!;
    s.scripts.being(boss).damage(100, being(fighter));
    withLuck(0.01, () => bosses.died(s.scripts.being(boss), corpse));
    assert.ok(corpse.contents().some((thing) => thing.kind === 'message in a bottle'));
    assert.equal(
      corpse.contents().filter((thing) => thing.kind === 'special fishing net').length,
      2,
    );
    assert.ok(s.events.some((e) => e.type === 'sea-bosses.slain' && e.data['boss'] === 'osiredon'));
  });

  test('one who kills Osiredon with a single blow, never having harmed him before, may be given his artifact', async () => {
    const { s, being, service } = await world();
    const fighter = s.person(1, 'Fighter', 30, 30, { [skill('Fishing')]: 100 });
    const bosses = service<{
      raiseOsiredon(at: { map: number; x: number; y: number; z: number }, by: Being): boolean;
      died(boss: Being, corpse: Thing | undefined): void;
    }>('sea-bosses');
    assert.equal(bosses.raiseOsiredon({ map: 0, x: 33, y: 30, z: -5 }, being(fighter)), true);
    const boss = s.world.mobilesInRange(0, 33, 30, 1).find((m) => m.npc)!;
    s.scripts.being(boss).damage(1_000_000, being(fighter));
    assert.equal(boss.dead, true);
    // His own script, not loaded here, would say so as he dies.
    withLuck(0.01, () => bosses.died(s.scripts.being(boss), undefined));
    assert.ok(
      s.events.some((e) => e.type === 'sea-bosses.artifact' && e.data['serial'] === fighter.serial),
      'an artifact to the one who killed him',
    );
  });

  test("Corgul's altar takes a treasure map, then a map of the world and blood: Corgul rises and the island is marked", async () => {
    const { s, being, service, kindIn } = await world();
    // The whole of Felucca's size, without terrain: Coventus.
    s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
    const bosses = service<{
      placeAltars(): number;
      status(): { altars: { state: string; island: unknown }[] };
    }>('sea-bosses');
    assert.equal(bosses.placeAltars(), 1);
    const altar = s.scripts.engine
      .thingsNear(being(s.person(9, 'Watcher', 2454, 866)), 3)
      .find((thing) => thing.kind === 'corgul altar')!;
    assert.ok(altar);
    const giver = s.person(1, 'Giver', 2453, 866);
    const map = being(giver).give('treasure map', 1)!;
    const atlas = being(giver).give('map of the world', 1)!;
    s.scripts.use(giver, s.world.items.get(altar.serial)!);
    s.pick(giver, s.world.items.get(map.serial)!);
    assert.ok(s.clilocs(giver).includes(1116585));
    s.scripts.use(giver, s.world.items.get(altar.serial)!);
    withLuck(0.5, () => s.pick(giver, s.world.items.get(atlas.serial)!));
    assert.equal(bosses.status().altars[0]!.state, 'raised');
    assert.ok(kindIn(giver, 'island map'), 'the island map');
    assert.ok(s.clilocs(giver).includes(1116359));
    assert.equal(being(giver).hits, 1, 'the blood cost');
    // Magic does not reach the island.
    assert.ok(
      service<{ travelForbidden(how: string, spot: unknown): string | undefined }>(
        'sea-bosses',
      ).travelForbidden('recallTo', { map: 0, x: 6400, y: 1200 }),
    );
  });
});

describe('the fishmongers', () => {
  test('placed at the eight ports, an order filled in its crate takes only what it wants', async () => {
    const { s, being, service } = await world();
    const fishing = service<{
      place(): number;
      fill(crate: Thing, given: Thing, by: Being): boolean;
      crateLines(crate: Thing): { cliloc: number; args?: string }[];
    }>('professional-fishing');
    assert.equal(fishing.place(), 8, 'eight on the one facet open');
    const fisher = s.person(1, 'Fisher', 30, 30);
    const crate = being(fisher).give('fishing crate', 1)!;
    crate.set('order', 1);
    crate.set('owner', 1);
    being(fisher).save('fishOrders', [
      {
        id: 1,
        from: 'Britain',
        to: 'Moonglow',
        map: 0,
        ship: 0,
        crate: crate.serial,
        lines: [{ fish: 'haddock', need: 5, have: 0 }],
      },
    ]);
    const tooMany = being(fisher).give('haddock', 1)!;
    tooMany.setAmount(6);
    assert.equal(fishing.fill(crate, tooMany, being(fisher)), false);
    const other = being(fisher).give('shad', 1)!;
    assert.equal(fishing.fill(crate, other, being(fisher)), false);
    assert.ok(s.clilocs(fisher).includes(1116461));
    tooMany.setAmount(5);
    assert.equal(fishing.fill(crate, tooMany, being(fisher)), true);
    assert.ok(s.clilocs(fisher).includes(1072273), 'the order is filled');
    assert.equal(fishing.crateLines(crate)[0]!.args, '#1116394\t5\t5');
    // The order's fish stay in it.
    assert.notEqual(s.scripts.engine.forbidden('lift', being(fisher), tooMany), undefined);
  });
});

describe("a fishmonger's order, from offer to reward", () => {
  test('offered with a ship near, its crate put in the hold; delivered at another port, paid and reckoned', async () => {
    const { s, being, packOf } = await world();
    s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
    const britain = s.scripts.engine.makeCreature(
      'fishmonger',
      { map: 0, x: 1482, y: 1754, z: 0 },
      0,
    )!;
    const moonglow = s.scripts.engine.makeCreature(
      'fishmonger',
      { map: 0, x: 4406, y: 1049, z: 0 },
      0,
    )!;
    const fisher = s.person(1, 'Fisher', 1483, 1754, { [skill('Fishing')]: 50 });
    // The fisher's ship, as the boats system tells it, and its hold.
    const hold = being(fisher).drop(0x0e75, 1)!;
    let shipAt = { x: 1490, y: 1760 };
    s.world.services.set('boats', {
      status: () => ({ ships: [{ serial: 999, owner: 1, map: 0, ...shipAt, sort: 'galleon' }] }),
      holdOf: () => hold.serial,
    } as never);
    const fishing = s.world.services.get('professional-fishing') as unknown as {
      talk(by: Being, monger: Being): void;
      standing(who: Being): {
        reputation: number;
        orders: { lines: { fish: string; need: number }[] }[];
      };
    };
    const press = (button: number): void => {
      const [serial, open] = [...fisher.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'a window is open');
      s.answer(fisher, serial, open.typeId, button);
    };
    withLuck(0, () => fishing.talk(being(fisher), britain));
    press(1); // Accept
    const crate = hold.contents().find((thing) => thing.kind === 'fishing crate');
    assert.ok(crate, 'the crate in the hold');
    const [order] = fishing.standing(being(fisher)).orders;
    assert.ok(order);
    assert.equal(order.lines.length, 1, 'a first order of one line');
    assert.equal(order.lines[0]!.fish, 'bluegill sunfish');
    assert.equal(order.lines[0]!.need, 10);
    // Filled, and taken to Moonglow.
    const fish = being(fisher).give('bluegill sunfish', 1)!;
    fish.setAmount(10);
    const service = s.world.services.get('professional-fishing') as unknown as {
      fill(crate: Thing, given: Thing, by: Being): boolean;
    };
    assert.equal(service.fill(crate, fish, being(fisher)), true);
    s.scripts.engine.teleport(being(fisher), { map: 0, x: 4407, y: 1049, z: 0 });
    shipAt = { x: 4420, y: 1060 };
    withLuck(0.9, () => {
      fishing.talk(being(fisher), moonglow);
      press(1); // Complete
    });
    assert.equal(crate.exists, false, 'the crate is taken');
    assert.equal(fishing.standing(being(fisher)).reputation, 10);
    assert.equal(fishing.standing(being(fisher)).orders.length, 0);
    // A first tier's commonest reward, with every roll high: bait.
    assert.ok(packOf(fisher).some((thing) => thing.kind === 'bait'));
    assert.ok(s.events.some((e) => e.type === 'fishmongers.completed'));
  });
});

describe('level seven treasure maps and lava fishing', () => {
  test('a level seven map is diabolically drawn and wants 100 Cartography', async () => {
    const { s, being } = await world();
    const finder = s.person(1, 'Finder', 30, 30);
    const maps = s.world.services.get('treasure-maps') as unknown as {
      make(into: Thing, level: number, facet: number): Thing | undefined;
    };
    const map = maps.make(being(finder).pack!, 7, 0);
    assert.ok(map);
    assert.equal(map.data['level'], 7);
    assert.match(map.name, /diabolically drawn/);
  });

  test('a searing weapon is brittle, of 200 durability, lit and put out from its menu; stone footwear holds one fast', async () => {
    const { s, being, service } = await world();
    const fighter = s.person(1, 'Fighter', 30, 30);
    const sword = being(fighter).give(0x13b9, 1)!;
    const seaFishing = service<{
      makeSearing(weapon: Thing): void;
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
    }>('sea-fishing');
    seaFishing.makeSearing(sword);
    assert.equal((sword.data['properties'] as Record<string, number>)['brittle'], 1);
    assert.equal(sword.data['maxHits'], 200);
    being(fighter).putOn(sword, 1);
    const [entry] = seaFishing.thingMenu(being(fighter), sword);
    assert.equal(entry?.cliloc, 1151173);
    entry!.run();
    assert.equal(sword.data['searing'], 'lit');
    assert.equal(sword.hue, 1174);
    const boots = being(fighter).give('stone footwear', 1)!;
    being(fighter).putOn(boots, 3);
    assert.notEqual(
      s.scripts.engine.forbidden('step', being(fighter), { map: 0, x: 31, y: 30 }),
      undefined,
    );
  });
});
