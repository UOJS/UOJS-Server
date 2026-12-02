import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ML_QUESTERS, ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { ingotKind } from '../scripts/game/crafting/_materials.ts';
import { NEEDS, type MadScientist } from '../scripts/game/features/mad-scientist/index.ts';
import type { NiporailemService } from '../scripts/game/creatures/niporailem.ts';
import type { Pets } from '../scripts/game/creatures/pets.ts';
import { bestiary } from './support/game.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * Stygian Abyss's clockwork pets and Niporailem's lair: Sutek's quest and its
 * timed recipe, the Mechanical Life Manual, the modified clockwork
 * assemblies made and built into pets, and Niporailem the Thief's gold, curse
 * and strangling.
 */

const TER_MUR = 5;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const TINKER = SKILL_NAMES.indexOf('Tinkering');
const [CLOCKWORK, POWER_CRYSTAL, VOID_ESSENCE] = [0x1ea8, 0x1f1c, 0x4007];

const assembly = (essences: number): Recipe =>
  ({
    label: 'modified clockwork assembly',
    graphic: CLOCKWORK,
    alsoGraphics: [0x1eac],
    group: 'Assemblies',
    skill: [65, 115],
    needs: [
      { label: 'clockwork assembly', graphics: [CLOCKWORK], amount: 1 },
      { label: 'power crystal', graphics: [POWER_CRYSTAL], amount: 1 },
      { label: 'void essence', graphics: [VOID_ESSENCE], amount: essences },
    ],
    plain: true,
    since: 'sa',
  }) as unknown as Recipe;
const CRAFTS: Record<string, CraftTrade> = {
  Tinkering: {
    skill: TINKER,
    chanceAtMin: 0,
    recipes: [assembly(1), assembly(2), assembly(3)],
  } as unknown as CraftTrade,
};

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

async function world(era: EraKey = 'sa', s: Scene = scene()) {
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, ...CRAFTS },
  } as typeof s.world.content;
  const wanted = new Set([
    'leatherwolf',
    'clockworkscorpion',
    'vollem',
    'spectralarmour',
    'niporailem',
    'horse',
  ]);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (serial: number, x: number, y: number, map = TER_MUR) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { map, x, y, z: 0 });
    return m;
  };
  const give = (m: Mobile, kind: string | number, amount = 1): Thing => {
    const made = being(m).give(kind, amount);
    assert.ok(made, String(kind));
    return made;
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const find = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((one) => one.kind === kind);
  /** Answers the last window someone has open, by its button. */
  const press = (m: Mobile, button: number, kind?: number): void => {
    const open = [...m.gumps].filter(([, g]) => kind === undefined || g.typeId === kind).at(-1);
    assert.ok(open, `${m.name} has no window open`);
    answerGump(m, open[0], open[1].typeId, { button, switches: [], text: new Map() });
  };
  const scientist = (): MadScientist => service<MadScientist>('mad-scientist');
  const crafting = (): Crafting => service<Crafting>('crafting');
  const ml = () =>
    service<{ offer(who: Being, key: string, giver?: Being | Thing): boolean }>('ml-quests');
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return {
    s,
    engine,
    being,
    service,
    person,
    give,
    pack,
    find,
    press,
    scientist,
    crafting,
    ml,
    settle,
  };
}

describe("Sutek's quest and the Mechanical Life Manual", () => {
  test('Sutek gives Perfect Timing, and a clockwork mechanism with it', async () => {
    const w = await world();
    assert.equal(ML_QUESTS.get('perfect timing')?.since, 'sa');
    assert.equal(ML_QUESTS.get('perfect timing')?.title, 1112870);
    assert.deepEqual(
      ML_QUESTS.get('perfect timing')?.rewards.map((one) => one.item),
      ['mechanical life manual'],
      "the dirty gear of Dawn's music box is left out",
    );
    assert.deepEqual(ML_QUESTERS.get('sutek')?.quests, ['perfect timing']);
    assert.ok(w.scientist().generate() > 50);
    const sutek = w.engine.creatures().find((one) => one.kind === 'sutek');
    assert.ok(sutek, 'Sutek stands in his workshop');
    assert.equal(w.scientist().generate(), 0, 'placed once');
    const m = w.person(1, 917, 595);
    assert.equal(w.ml().offer(w.being(m), 'perfect timing', sutek), true);
    w.press(m, 4, QUEST_WINDOW);
    const mech = w.find(m, 'clockwork mechanism');
    assert.ok(mech, 'the mechanism is handed over');
    assert.equal(typeof mech.data['expires'], 'number', 'it lasts an hour');
  });

  test('the recipe: the right ingredients in time make a completed assembly; time running out crumbles the mechanism', async () => {
    const w = await world();
    w.scientist().generate();
    const m = w.person(1, 920, 595);
    const mech = w.give(m, 'clockwork mechanism');
    w.scientist().useMechanism(mech, w.being(m));
    w.press(m, 1);
    await w.settle();
    const first = w.scientist().workingOn(w.being(m));
    assert.ok(first, 'begun');
    assert.ok(first.left >= 9 && first.left <= 19, `ten to twenty in all: ${first.left + 1}`);
    assert.ok(NEEDS.includes(first.need));
    assert.ok(w.s.clilocs(m).includes(1112821), 'the need is said');
    const ingredients = w.s.world.items
      .inRange(TER_MUR, 920, 595, 20)
      .map((record) => w.s.scripts.thing(record))
      .filter((one) => one.kind === 'sutek ingredient');
    assert.equal(ingredients.length, 57);
    // The wrong one says so; the time runs on.
    const wrong = ingredients.find((one) => Number(one.data['need']) !== first.need)!;
    w.s.world.relocate(w.s.world.mobiles.get(m.serial)!, {
      map: TER_MUR,
      x: wrong.spot!.x,
      y: wrong.spot!.y,
      z: 0,
    });
    w.scientist().useIngredient(wrong, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1112820), 'That is not the right ingredient.');
    // Every right one in turn.
    for (let i = 0; i < 30; i++) {
      const now = w.scientist().workingOn(w.being(m));
      if (!now) break;
      const right = ingredients.find((one) => Number(one.data['need']) === now.need)!;
      w.s.world.relocate(w.s.world.mobiles.get(m.serial)!, {
        map: TER_MUR,
        x: right.spot!.x,
        y: right.spot!.y,
        z: 0,
      });
      w.scientist().useIngredient(right, w.being(m));
    }
    assert.equal(w.scientist().workingOn(w.being(m)), undefined, 'done');
    assert.ok(w.s.clilocs(m).includes(1112819));
    assert.equal(mech.exists, false, 'the mechanism is gone');
    assert.ok(w.find(m, 'completed clockwork assembly'), 'a completed clockwork assembly');
    const shown = w.engine.creatures().find((one) => one.kind === 'trainingclockwork');
    assert.ok(shown, 'the clockwork creature stands a moment');
    assert.equal(shown.passing, true, 'and is not saved');
    w.s.clock.advance(6500);
    assert.ok(w.s.clilocs(m).includes(1112987), 'it fails and vanishes');
    assert.equal(shown.gone, true);

    // Another begun and left: fifteen seconds and it crumbles.
    const again = w.give(m, 'clockwork mechanism');
    w.scientist().useMechanism(again, w.being(m));
    w.press(m, 1);
    await w.settle();
    assert.ok(w.scientist().workingOn(w.being(m)));
    w.s.clock.advance(16_000);
    assert.ok(w.s.clilocs(m).includes(1112822), 'You fail to find the next ingredient in time.');
    assert.equal(again.exists, false);
    assert.equal(w.scientist().workingOn(w.being(m)), undefined);
  });

  test('the manual is read by a grandmaster tinker alone, and known for good', async () => {
    const w = await world();
    const m = w.person(1, 920, 595);
    const book = w.give(m, 'mechanical life manual');
    w.s.scripts.use(m, w.s.world.items.get(book.serial)!);
    assert.ok(w.s.told(m).includes('Only a Grandmaster Tinker can learn from this book.'));
    assert.equal(w.scientist().knowsMechanicalLife(w.being(m)), false);
    m.skills[TINKER] = 1000;
    w.s.scripts.use(m, w.s.world.items.get(book.serial)!);
    assert.ok(w.s.told(m).includes('You have learned how to build mechanical companions.'));
    assert.equal(book.exists, false, 'used up');
    m.skills[TINKER] = 700;
    assert.equal(
      w.scientist().knowsMechanicalLife(w.being(m)),
      true,
      'known though no longer a grandmaster',
    );
  });
});

describe('modified clockwork assemblies and mechanical pets', () => {
  test('three assemblies by their void essences, made only once the manual is read', async () => {
    const w = await world();
    const labels = w
      .crafting()
      .recipes('Tinkering')
      .map((one) => one.label);
    for (const label of ['leather wolf assembly', 'clockwork scorpion assembly', 'vollem assembly'])
      assert.ok(labels.includes(label), label);
    assert.ok(!labels.includes('modified clockwork assembly'));
    const m = w.person(1, 920, 595);
    m.skills[TINKER] = 1200; // past the recipe's 115, so that it never fails
    const tool = w.give(m, 0x1eb8);
    w.give(m, CLOCKWORK);
    w.give(m, POWER_CRYSTAL);
    w.give(m, VOID_ESSENCE, 3);
    const vollem = w
      .crafting()
      .recipes('Tinkering')
      .find((one) => one.label === 'vollem assembly')!;
    w.crafting().make(w.being(m), tool, 'Tinkering', vollem);
    assert.ok(w.s.clilocs(m).includes(1113034), "You haven't read the Mechanical Life Manual.");
    w.being(m).save('mechanicalLife', true);
    w.crafting().make(w.being(m), tool, 'Tinkering', vollem);
    w.s.clock.advance(3000);
    const made = w.find(m, 'vollem assembly');
    assert.ok(made, 'a vollem assembly');
    assert.equal(made.data['cliloc'], 1113033);
  });

  test('built into a pet of its user: the skill, the manual, the hands and the materials asked', async () => {
    const w = await world();
    const m = w.person(1, 920, 595);
    const wolf = w.give(m, 'leather wolf assembly');
    w.scientist().build(wolf, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1113034), 'the manual first');
    w.being(m).save('mechanicalLife', true);
    m.skills[TINKER] = 500;
    w.scientist().build(wolf, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1113054), 'a journeyman tinker at least');
    m.skills[TINKER] = 600;
    w.scientist().build(wolf, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1113058), 'a hundred leather');
    w.give(m, 'leather', 100);
    w.scientist().build(wolf, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1113059), 'a flask of oil');
    w.give(m, 'oil flask');
    w.scientist().build(wolf, w.being(m));
    assert.equal(wolf.exists, false, 'the assembly is used');
    const pet = w.engine.creatures().find((one) => one.kind === 'leatherwolf');
    assert.ok(pet, 'a leather wolf');
    assert.equal(pet.masterSerial, m.serial, "its builder's");
    assert.equal(w.find(m, 'leather'), undefined, 'the leather is used');

    // A vollem takes two hands; three more pets of one hand each leave no room for it.
    const vollem = w.give(m, 'vollem assembly');
    w.give(m, ingotKind('bronze'), 50);
    // (The test world has no client data, so nothing piles: a scale at a time.)
    // A dragon's red scales are not the white a vollem asks.
    for (let i = 0; i < 25; i++) w.give(m, 'red scales');
    const reds = (): number => w.pack(m).filter((one) => one.hue === 0x66d).length;
    assert.equal(reds(), 25, 'red scales given');
    w.scientist().build(vollem, w.being(m));
    assert.equal(
      w.engine.creatures().some((one) => one.kind === 'vollem'),
      false,
      'no vollem of red scales',
    );
    for (let i = 0; i < 25; i++) w.give(m, 'white scales');
    for (let i = 0; i < 3; i++) {
      const other = w.engine.makeCreature(
        'leatherwolf',
        { map: TER_MUR, x: 921, y: 595, z: 0 },
        0,
      )!;
      w.service<Pets>('pets').adopt(other, w.being(m));
    }
    w.scientist().build(vollem, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1049607), 'too many followers');
    for (const one of w.engine.creatures().filter((c) => c.kind === 'leatherwolf'))
      w.service<Pets>('pets').release(one, 'released');
    w.scientist().build(vollem, w.being(m));
    const built = w.engine.creatures().find((one) => one.kind === 'vollem');
    assert.ok(built, 'a vollem');
    assert.equal(w.service<Pets>('pets').slotsOf(built), 2, 'two hands');
    assert.equal(w.service<Pets>('pets').bond(built), false, 'a vollem never bonds');
    assert.equal(reds(), 25, 'the red scales are left');
  });

  test('none of it before Stygian Abyss', async () => {
    const w = await world('ml');
    assert.equal(w.s.world.services.get('mad-scientist'), undefined);
    assert.ok(
      !w
        .crafting()
        .recipes('Tinkering')
        .some((one) => one.label.endsWith('assembly')),
    );
  });
});

describe("Niporailem's lair", () => {
  const near = async () => {
    const w = await world();
    const m = w.person(1, 145, 158);
    const nip = w.engine.makeCreature('niporailem', { map: TER_MUR, x: 146, y: 158, z: 0 }, 0)!;
    assert.ok(nip);
    return { ...w, m, nip };
  };

  test("Fool's Gold: a pile of a hundred stones in the pack, sand when put down or in time", async () => {
    const w = await near();
    w.nip.attack(w.being(w.m));
    w.engine.creatureThinks(w.nip);
    w.s.clock.advance(1100);
    const pile = w.find(w.m, "niporailem's treasure");
    assert.ok(pile, 'a pile thrown into the pack');
    assert.equal(pile.data['weight'], 100);
    assert.ok(w.s.clilocs(w.m).includes(1112111), 'To steal my gold? To give it freely!');
    assert.equal(
      (w.service<NiporailemService>('niporailem').status() as { goldPiles: number }).goldPiles,
      1,
    );
    // Put down, it is sand.
    w.s.world.itemDropped?.(w.m, w.s.world.items.get(pile.serial)!);
    assert.equal(pile.graphic, 0x11ea);
    assert.equal(pile.data['weight'], 25);
    assert.equal(pile.data['cliloc'], 1112113);
    assert.ok(w.s.clilocs(w.m).includes(1112112), 'To carry the burden of greed!');
  });

  test('Vengeful Curse: spectral armour against one who strikes him from beside him, gone with him', async () => {
    const w = await near();
    const real = Math.random;
    Math.random = () => 0;
    try {
      w.nip.damage(10, w.being(w.m));
    } finally {
      Math.random = real;
    }
    const armour = w.engine.creatures().filter((one) => one.kind === 'spectralarmour');
    assert.equal(armour.length, 1, 'called up');
    w.nip.slay();
    w.s.clock.advance(100);
    assert.equal(
      w.engine.creatures().filter((one) => one.kind === 'spectralarmour' && !one.gone).length,
      0,
      'gone with him',
    );
  });

  test('Strangle: he casts it at whoever he fights', async () => {
    const w = await near();
    assert.equal(w.nip.skill('Necromancy'), 120);
    w.nip.attack(w.being(w.m));
    w.nip.data['nextTreasure'] = w.engine.now() + 1000;
    w.engine.creatureThinks(w.nip);
    assert.equal(w.nip.casting, true, 'casting');
    w.s.clock.advance(3000);
    const sounds = w.s.packets(w.m, 0x54).map((p) => p.readUInt16BE(2));
    assert.ok(sounds.includes(0x22f), "Strangle's sound on its target");
  });
});

describe("Sutek's workshop over a restart, and the mechanism's keeping", () => {
  test('Sutek is there still after a restart, under his own serial, and is not made twice', async () => {
    const w = await world();
    w.scientist().generate();
    const sutek = w.engine.creatures().find((one) => one.kind === 'sutek');
    assert.ok(sutek);

    const after = await world('sa', w.s.restart());
    const back = () => after.engine.creatures().filter((one) => one.kind === 'sutek');
    assert.deepEqual(
      back().map((one) => one.serial),
      [sutek.serial],
      'he is put back as he was',
    );
    // No other creature takes his serial.
    for (let i = 0; i < 50; i++)
      assert.notEqual(
        after.engine.makeCreature('horse', { map: 0, x: 30, y: 30, z: 0 }, 0)?.serial,
        sutek.serial,
      );
    after.s.clock.advance(61_000);
    assert.deepEqual(
      back().map((one) => one.serial),
      [sutek.serial],
      'and he is not made again beside himself',
    );
    // Slain, he is back in his workshop a minute later.
    after.engine.remove(back()[0]!);
    after.s.clock.advance(61_000);
    assert.equal(back().length, 1, 'Sutek is back in his workshop');
  });

  test("a clockwork mechanism is not put down, traded, nor put into anything but its holder's own pack", async () => {
    const w = await world();
    const m = w.person(1, 920, 595);
    const friend = w.person(2, 921, 595);
    const mech = w.give(m, 'clockwork mechanism');
    const bag = w.give(m, 0x0e76);
    const by = w.being(m);
    assert.ok(w.engine.forbidden('drop', by, mech), 'not onto the ground');
    assert.ok(
      w.engine.forbidden('trade', by, { to: w.being(friend), thing: mech }),
      'not to another',
    );
    assert.ok(w.engine.forbidden('put', by, { thing: mech, into: bag }), 'not into a bag');
    assert.ok(w.engine.forbidden('put', by, { thing: mech, into: w.being(friend) }));
    assert.equal(w.engine.forbidden('put', by, { thing: mech, into: by.pack! }), undefined);
    // Anything else of theirs goes where they like.
    const other = w.give(m, 'completed clockwork assembly');
    assert.equal(w.engine.forbidden('drop', by, other), undefined);
  });
});
