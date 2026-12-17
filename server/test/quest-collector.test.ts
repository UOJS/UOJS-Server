import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { QUEST_WINDOW, questHelpers, type QuestState } from './support/quests.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quest-collector');

/**
 * The Collector (game/features/collector/index.ts): Elwood McCarrin's quest,
 * from his offer through the pearls, the portrait, the autograph and the
 * toys to his reward, and the obsidian statue it begins.
 */

const KEY = 'the collector';
const TRAMMEL = 1;
const KINDS = [
  'elwoodmccarrin',
  'albertagiacco',
  'gabrielpiete',
  'tomasoneerlan',
  'impresario',
  'betrayer',
  'bogling',
  'bogthing',
  'gazer',
  'mongbat',
  'greatermongbat',
  'sheep',
];
const SHEET_MUSIC = 0x5000 + 0x0c01;

async function collector() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.maps.set(TRAMMEL, {
    id: TRAMMEL,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    tiles: undefined,
  });
  s.world.setEra('aos', { by: 'a test', backup: null });
  const regions = [
    { name: 'Britain', map: TRAMMEL, rects: [[1400, 1500, 200, 200]] },
    { name: "Nujel'm", map: TRAMMEL, rects: [[3700, 1100, 200, 200]] },
    { name: 'Jhelom', map: TRAMMEL, rects: [[1300, 3900, 300, 300]] },
  ];
  s.world.content = {
    ...s.world.content,
    regions: [
      ...s.world.content.regions,
      ...(regions as unknown as typeof s.world.content.regions),
    ],
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(KINDS.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const at = (x: number, y: number, z = 0) => ({ map: TRAMMEL, x, y, z });
  const elwood = s.npcs.spawn('elwoodmccarrin', at(3502, 2563, 20), 0)!;
  const alberta = s.npcs.spawn('albertagiacco', at(2899, 709), 0)!;
  const gabriel = s.npcs.spawn('gabrielpiete', at(1443, 1557, 51), 0)!;
  const tomas = s.npcs.spawn('tomasoneerlan', at(1839, 2674), 0)!;
  const impresario = s.npcs.spawn('impresario', at(1454, 1593, 20), 0)!;
  const farImpresario = s.npcs.spawn('impresario', at(3736, 1220, 2), 0)!;
  const hero = s.person(1, 'Hero', 30, 30);
  s.world.relocate(hero, at(3503, 2563, 20));
  const q = questHelpers(s);
  const to = (x: number, y: number, z = 0): void => s.world.relocate(hero, at(x, y, z));
  const objectives = (): string[] => q.state(hero)?.objectives.map((o) => o.key) ?? [];
  const last = (): QuestState['objectives'][number] | undefined => q.state(hero)?.objectives.at(-1);
  const pack = (): Thing => q.being(hero).pack!;
  /** Puts the hero straight onto an objective of the quest. */
  const on = (objective: string, data: Record<string, unknown> = {}): void => {
    q.being(hero).save('quest', {
      key: KEY,
      data: {},
      objectives: [{ key: objective, progress: 0, done: false, read: true, data }],
      conversations: [],
    } satisfies QuestState);
  };
  const conversation = (): string => q.layout(hero, QUEST_WINDOW.conversation);
  const talkable = (npc: typeof hero): boolean =>
    q
      .quests()
      .menu(q.being(hero), q.being(npc))
      .some((entry) => entry.cliloc === 6146);
  return {
    s,
    q,
    elwood,
    alberta,
    gabriel,
    tomas,
    impresario,
    farImpresario,
    hero,
    to,
    objectives,
    last,
    pack,
    on,
    conversation,
    talkable,
  };
}

describe('the Collector', () => {
  test('Elwood offers it; declined he is flustered; one on another quest is not his; accepted, he wants rainbow pearls', async () => {
    const { s, q, elwood, hero, objectives, conversation } = await collector();
    q.choose(hero, elwood, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1055081/);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1020549/, 'Fishing for Rainbow Pearls');
    q.decline(hero);
    assert.ok(s.clilocs(hero).includes(1049018));
    assert.match(conversation(), /1055082/, 'DeclineConversation');
    assert.equal(q.state(hero), undefined);
    q.being(hero).save('quest', {
      key: "the witch's apprentice",
      data: {},
      objectives: [],
      conversations: [],
    } satisfies QuestState);
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055080/, 'DontOfferConversation');
    q.being(hero).save('quest', undefined);
    q.choose(hero, elwood, 6146);
    q.accept(hero);
    assert.match(conversation(), /1055083/);
    q.read(hero);
    assert.deepEqual(objectives(), ['fish pearls']);
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055089/, 'still fishing');
  });

  test('while pearls are wanted, every catch is a shellfish, half of them with a pearl; six, and back to Elwood', async () => {
    const { s, q, hero, last, on } = await collector();
    on('fish pearls');
    s.world.relocate(hero, { map: 0, x: 18, y: 10, z: 0 });
    const pole = s.give(hero, 0x0dc0);
    const cast = (luck: number): void => {
      s.scripts.use(hero, s.world.items.get(pole.serial)!);
      withLuck(luck, () => {
        s.pick(hero, { x: 20, y: 10 });
        s.clock.advance(8_100);
      });
    };
    const fish = (): number =>
      q
        .being(hero)
        .pack!.contents()
        .filter((one) => one.graphic >= 0x09cc && one.graphic <= 0x09cf).length;
    cast(0.4);
    assert.ok(s.clilocs(hero).includes(1055086), 'a pearl');
    assert.equal(last()?.progress, 1);
    cast(0.6);
    assert.ok(s.clilocs(hero).includes(1055087), 'no pearl');
    assert.equal(last()?.progress, 1);
    assert.equal(fish(), 0, 'no fish meanwhile');
    q.quests().questButton(q.being(hero));
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1055085/, 'Rainbow pearls collected:');
    for (let i = 0; i < 5; i++) cast(0.4);
    assert.equal(q.state(hero)?.objectives[0]?.done, true);
    assert.equal(last()?.key, 'return pearls');
  });

  test('Alberta paints them on her stool: thirty seconds, and getting up starts her again', async () => {
    const { s, q, elwood, alberta, hero, to, last, on, conversation, talkable, objectives } =
      await collector();
    assert.equal(talkable(alberta), false, 'Alberta has nothing to say to one not on the errand');
    on('return pearls');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055090/);
    q.read(hero);
    assert.equal(last()?.key, 'find alberta');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055094/, 'not yet at Vesper');
    to(2899, 707);
    assert.equal(talkable(alberta), true);
    q.choose(hero, alberta, 6146);
    assert.match(conversation(), /1055092/);
    q.read(hero);
    assert.equal(last()?.key, 'sit on the stool');
    q.choose(hero, alberta, 6146);
    assert.match(conversation(), /1055096/, 'AlbertaStoolConversation');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055097/);
    to(2899, 706);
    s.clock.advance(20_000);
    to(2899, 707);
    s.clock.advance(600);
    assert.ok(s.clilocs(hero).includes(1055095), 'she must start again');
    to(2899, 706);
    s.clock.advance(20_000);
    assert.equal(last()?.done, false, 'not yet thirty seconds since sitting again');
    s.clock.advance(11_000);
    assert.equal(last()?.done, true);
    assert.match(conversation(), /1055098/);
    q.read(hero);
    assert.equal(last()?.key, 'return painting');
    q.choose(hero, alberta, 6146);
    assert.match(conversation(), /1055102/);
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055100/);
    q.read(hero);
    assert.deepEqual(objectives().slice(-1), ['find gabriel']);
  });

  test('Gabriel signs only sheet music, which an impresario at the right theater sells for ten gold, from the pack or the bank', async () => {
    const {
      s,
      q,
      elwood,
      gabriel,
      impresario,
      farImpresario,
      hero,
      to,
      last,
      on,
      conversation,
      talkable,
    } = await collector();
    on('find gabriel');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055105/);
    to(1443, 1558, 51);
    q.choose(hero, gabriel, 6146);
    assert.match(conversation(), /1055103/);
    withLuck(0.4, () => q.read(hero));
    assert.equal(last()?.key, 'find sheet music');
    assert.equal(last()?.data['theater'], 'Britain', "Britain's theater, by the dice");
    q.choose(hero, gabriel, 6146);
    assert.match(conversation(), /1055111/, 'no sheet music yet');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055112/);
    // Nujel'm's impresario has none; Britain's sells.
    to(3737, 1220, 2);
    q.choose(hero, farImpresario, 6146);
    assert.match(conversation(), /1055106/);
    to(1454, 1594, 20);
    assert.equal(talkable(impresario), true);
    q.choose(hero, impresario, 6146);
    assert.ok(q.has(hero, SHEET_MUSIC), 'his offer');
    assert.match(q.layout(hero, SHEET_MUSIC), /1055107/);
    q.press(hero, SHEET_MUSIC, 1, [1]);
    assert.equal(s.clilocs(hero).at(-1), 1055108, 'no gold');
    q.being(hero).bankBox.add(0x0eed, 10);
    q.choose(hero, impresario, 6146);
    q.press(hero, SHEET_MUSIC, 1, [2]);
    assert.equal(last()?.done, false, 'declined');
    q.choose(hero, impresario, 6146);
    q.press(hero, SHEET_MUSIC, 1, [1]);
    assert.equal(q.being(hero).bankBox.gold, 0, 'paid from the bank');
    assert.match(conversation(), /1055109/);
    q.read(hero);
    assert.equal(last()?.key, 'return sheet music');
    assert.equal(talkable(impresario), false, 'nothing more to say');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055115/);
    q.choose(hero, gabriel, 6146);
    assert.match(conversation(), /1055113/);
    q.read(hero);
    assert.equal(last()?.key, 'return autograph');
    q.choose(hero, gabriel, 6146);
    assert.match(conversation(), /1055118/, 'Gabriel ignores you.');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055116/);
    q.read(hero);
    assert.equal(last()?.key, 'find tomas');
  });

  test("Tomas's enchanted paints capture four creatures' images; he takes them back, and Elwood gives his reward", async () => {
    const { s, q, elwood, tomas, hero, to, last, on, conversation, pack } = await collector();
    on('find tomas');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055123/);
    to(1839, 2675);
    q.choose(hero, tomas, 6146);
    const paints = pack()
      .contents()
      .find((one) => one.kind === 'enchanted paints');
    assert.ok(paints, 'the enchanted paints');
    assert.equal(paints.data['blessed'], true);
    const engine = s.world.services.get('quests') as unknown as {
      keepsOnDeath(who: Being, thing: Thing): boolean;
      ignoresYoung(who: Being, creature: Being): boolean;
    };
    assert.equal(
      engine.keepsOnDeath(q.being(hero), paints),
      true,
      'a quest item, kept while it is needed',
    );
    assert.match(conversation(), /1055119/);
    withLuck(0, () => q.read(hero));
    assert.deepEqual(
      last()?.data['images'],
      [0, 1, 2, 3],
      'a betrayer, a bogling, a bog thing and a gazer, by the dice',
    );
    q.choose(hero, tomas, 6146);
    assert.match(conversation(), /1055129/);
    const near = (kind: string) =>
      s.npcs.spawn(kind, { map: TRAMMEL, x: hero.x + 2, y: hero.y, z: 0 }, 0)!;
    const [betrayer, bogling, bogthing, gazer, sheep] = [
      'betrayer',
      'bogling',
      'bogthing',
      'gazer',
      'sheep',
    ].map(near) as [typeof hero, typeof hero, typeof hero, typeof hero, typeof hero];
    assert.equal(
      engine.ignoresYoung(q.being(hero), q.being(gazer)),
      true,
      'those wanted may set upon the young',
    );
    assert.equal(engine.ignoresYoung(q.being(hero), q.being(sheep)), false);
    const paint = (at: typeof hero | { x: number; y: number }): void => {
      s.scripts.use(hero, s.world.items.get(paints.serial)!);
      s.pick(hero, at);
    };
    paint(gazer);
    assert.ok(s.clilocs(hero).includes(1055125), '*Click*');
    const image = pack()
      .contents()
      .find((one) => one.kind === 'painted image');
    assert.ok(image);
    assert.equal(image.name, 'a painted image of: Gazer');
    paint(gazer);
    assert.ok(s.told(hero).some((line) => line.includes('already captured')));
    paint(sheep);
    assert.equal(s.clilocs(hero).at(-1), 1055124);
    paint({ x: hero.x + 3, y: hero.y });
    assert.ok(s.told(hero).some((line) => line.includes('You have no interest in that.')));
    q.quests().questButton(q.being(hero));
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1029615/, "the gazer's name in the log");
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1055121/, 'Complete');
    paint(betrayer);
    paint(bogling);
    paint(bogthing);
    assert.equal(last()?.key, 'return images');
    // The image, looked at, shows the creature's figurine.
    s.scripts.use(hero, s.world.items.get(image.serial)!);
    assert.ok(s.packets(hero, 0xb0).at(-1)!.toString('latin1').includes('9615'), 'the figurine');
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055133/);
    q.choose(hero, tomas, 6146);
    assert.equal(s.world.items.get(paints.serial), undefined, 'Tomas takes the paints back');
    assert.match(conversation(), /1055131/);
    q.read(hero);
    assert.equal(last()?.key, 'return toys');
    // A full pack: Elwood waits, and says so again until there is room.
    pack().setHolds(0);
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055135/);
    q.read(hero);
    assert.equal(last()?.key, 'make room');
    const kept = q.state(hero)!.conversations.length;
    q.choose(hero, elwood, 6146);
    assert.match(conversation(), /1055135/);
    assert.equal(q.state(hero)!.conversations.length, kept, 'not kept the second time');
    pack().setHolds(400);
    q.choose(hero, elwood, 6146);
    const bag = pack()
      .contents()
      .find((one) => one.graphic === 0x0e76);
    assert.ok(bag, 'his bag');
    const gold = bag.contents().find((one) => one.graphic === 0x0eed)?.amount ?? 0;
    assert.ok(gold >= 500 && gold <= 1000, `${gold} gold`);
    assert.ok(
      bag.contents().some((one) => one.kind === 'obsidian'),
      'a section of an obsidian statue',
    );
    // Its magic may be properties, resistances, skill bonuses or a slayer, each kept under its own key.
    assert.ok(
      bag
        .contents()
        .some((one) =>
          ['properties', 'resists', 'skillBonuses', 'slayer'].some(
            (key) => one.data[key] !== undefined,
          ),
        ),
      'magic arms',
    );
    assert.match(conversation(), /1055134/);
    q.read(hero);
    assert.equal(q.state(hero), undefined, 'the quest is done');
    q.choose(hero, elwood, 6146);
    assert.ok(q.has(hero, QUEST_WINDOW.offer), 'and may be taken again at once');
  });

  test('a greater mongbat will do for a mongbat', async () => {
    const { s, hero, last, on, pack } = await collector();
    on('capture images', { images: [12, 0, 1, 2], done: [false, true, true, true] });
    const paints = (
      s.world.services.get('quests') as unknown as { mark(thing: Thing, key: string): Thing }
    ).mark(pack().add('enchanted paints', 1)!, KEY);
    const bat = s.npcs.spawn(
      'greatermongbat',
      { map: hero.map, x: hero.x + 1, y: hero.y, z: hero.z },
      0,
    )!;
    s.scripts.use(hero, s.world.items.get(paints.serial)!);
    s.pick(hero, bat);
    assert.ok(s.clilocs(hero).includes(1055125));
    assert.equal(last()?.key, 'return images');
  });

  test('obsidian sections go together into a statue, of someone; a partial one may be taken apart again', async () => {
    const { s, q, hero, pack } = await collector();
    const pieces = Array.from({ length: 10 }, () => pack().add('obsidian', 1)!);
    const service = s.world.services.get('quest-collector') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const join = (from: Thing, onto: Thing): void => {
      s.scripts.use(hero, s.world.items.get(from.serial)!);
      s.pick(hero, s.world.items.get(onto.serial)!);
    };
    assert.deepEqual(
      service.thingMenu(q.being(hero), pieces[0]!),
      [],
      'a single section has nothing to take apart',
    );
    join(pieces[1]!, pieces[0]!);
    const two = s.world.items.get(pieces[0]!.serial)!;
    assert.equal(two.itemId, 0x1f13);
    assert.equal(
      q
        .being(hero)
        .pack!.contents()
        .find((one) => one.serial === pieces[0]!.serial)?.name,
      'a partially reconstructed obsidian statue',
    );
    assert.equal(
      s.world.items.get(pieces[1]!.serial),
      undefined,
      'the piece put to it is part of it',
    );
    const menu = service.thingMenu(q.being(hero), pieces[0]!);
    assert.deepEqual(
      menu.map((entry) => entry.cliloc),
      [6142],
      'Disassemble',
    );
    menu[0]!.run();
    assert.equal(s.world.items.get(pieces[0]!.serial)!.itemId, 0x1ea7, 'one section again');
    assert.equal(
      pack()
        .contents()
        .filter((one) => one.kind === 'obsidian').length,
      10,
      'and the other given back',
    );
    const all = pack()
      .contents()
      .filter((one) => one.kind === 'obsidian');
    for (const piece of all.slice(1, -1)) join(piece, all[0]!);
    withLuck(0, () => join(all.at(-1)!, all[0]!));
    const statue = s.world.items.get(all[0]!.serial)!;
    assert.equal(statue.itemId, 0x12cb, 'a statue');
    assert.equal(
      pack()
        .contents()
        .find((one) => one.serial === statue.serial)?.name,
      'an obsidian statue of Hero',
      'of whoever finished it, by the dice',
    );
    assert.deepEqual(
      service.thingMenu(
        q.being(hero),
        pack()
          .contents()
          .find((one) => one.serial === statue.serial)!,
      ),
      [],
      'a whole statue is not taken apart',
    );
  });

  test('cancelled, it may be taken again at once', async () => {
    const { s, q, elwood, hero } = await collector();
    q.choose(hero, elwood, 6146);
    q.accept(hero);
    q.read(hero);
    q.choose(hero, hero, 6155);
    q.press(hero, QUEST_WINDOW.cancel, 1, [1]);
    assert.ok(s.clilocs(hero).includes(1049015));
    assert.equal(q.state(hero), undefined);
    q.choose(hero, elwood, 6146);
    assert.ok(q.has(hero, QUEST_WINDOW.offer));
  });
});

test("before Mondain's Legacy Elwood stands in Haven as it was, by its lake: a point of the world's spawns the spawn files lack", async () => {
  const { s } = await collector();
  const service = s.world.services.get('quest-collector') as unknown as {
    spawnPoints(): readonly {
      id: string;
      map: number;
      x: number;
      y: number;
      since?: string;
      until?: string;
      entries: readonly { kind: string }[];
    }[];
  };
  const [point] = service.spawnPoints();
  assert.deepEqual(
    [point?.map, point?.x, point?.y, point?.since, point?.until, point?.entries[0]?.kind],
    [TRAMMEL, 3666, 2652, 'aos', 'ml', 'elwoodmccarrin'],
  );
  const spawns = s.world.services.get('world-spawns') as unknown as {
    generate(): { spawners: number };
  };
  spawns.generate();
  const his = [...s.world.spawners.values()].find(
    (one) => one.spec?.uid === 'world:collector:elwood-old-haven',
  );
  assert.deepEqual(
    [his?.map, his?.x, his?.y],
    [TRAMMEL, 3666, 2652],
    'raised as a spawner in an AOS world',
  );
});
