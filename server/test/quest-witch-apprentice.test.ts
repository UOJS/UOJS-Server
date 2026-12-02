import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { QUEST_WINDOW, questHelpers, type QuestState } from './support/quests.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quest-witch-apprentice');

/**
 * The Witch's Apprentice (game/features/witch-apprentice/index.ts): Grizelda's
 * quest, from the offer to her reward, with the imp, the flute, Blackheart
 * and each way an ingredient is had.
 */

const KEY = "the witch's apprentice";
const TRAMMEL = 1;
const KINDS = ['grizelda', 'blackheart', 'zeefzorpul', 'imp', 'sheep', 'greatermongbat', 'chicken'];
const SWAMP = { x: 25, y: 25 },
  MUSHROOM = { x: 27, y: 25 },
  GRAVE = { x: 29, y: 25 };
const WORLD_START = Date.UTC(1997, 8, 1);

/** The test map with a patch of swamp, a red mushroom and a grave beside one another. */
function swampland(): TileMatrix {
  const SIZE = 64;
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  const cell = (x: number, y: number): number =>
    ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
  for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) land.writeUInt16LE(3, cell(x, y));
  land.writeUInt16LE(0x09c4, cell(SWAMP.x, SWAMP.y));
  const placed = [
    { ...MUSHROOM, id: 0x0d15 },
    { ...GRAVE, id: 0x0ed3 },
  ];
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  const block = (MUSHROOM.x >> 3) * blocks + (MUSHROOM.y >> 3);
  staticIndex.writeInt32LE(0, block * 12);
  staticIndex.writeInt32LE(placed.length * 7, block * 12 + 4);
  const statics = Buffer.concat(
    placed.map((one) => {
      const entry = Buffer.alloc(7);
      entry.writeUInt16LE(one.id, 0);
      entry.writeUInt8(one.x & 7, 2);
      entry.writeUInt8(one.y & 7, 3);
      return entry;
    }),
  );
  return new TileMatrix(SIZE, land, staticIndex, statics);
}

async function hag() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = swampland();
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
  s.world.content = {
    ...s.world.content,
    treasure: [{ x: 1000, y: 1000 }],
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(KINDS.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const grizelda = s.npcs.spawn('grizelda', { map: TRAMMEL, x: 850, y: 1544, z: 0 }, 0)!;
  const blackheart = s.npcs.spawn('blackheart', { map: TRAMMEL, x: 2679, y: 2234, z: 2 }, 0)!;
  const hero = s.person(1, 'Hero', 30, 30);
  s.world.relocate(hero, { map: TRAMMEL, x: 851, y: 1545, z: 0 });
  const q = questHelpers(s);
  const to = (x: number, y: number, map = TRAMMEL): void => {
    s.world.relocate(hero, { map, x, y, z: 0 });
    s.clock.advance(600);
  };
  const objectives = (): string[] => q.state(hero)?.objectives.map((o) => o.key) ?? [];
  const last = (): QuestState['objectives'][number] | undefined => q.state(hero)?.objectives.at(-1);
  const pack = () => q.being(hero).pack!;
  const kill = (kind: string): void => {
    const victim = s.npcs.spawn(kind, { map: hero.map, x: hero.x + 1, y: hero.y, z: 0 }, 0)!;
    s.combat.kill(victim, hero);
    s.clock.advance(100);
  };
  /** Puts the hero straight onto the ingredient step, wanting one ingredient (by its place in the recipe's table). */
  const wanting = (ingredient: number, list: number[] = [ingredient], met = false): void => {
    q.being(hero).save('quest', {
      key: KEY,
      data: {},
      objectives: [
        {
          key: 'find ingredient',
          progress: 0,
          done: false,
          read: true,
          data: { ingredients: list, met },
        },
      ],
      conversations: [],
    } satisfies QuestState);
  };
  return { s, q, grizelda, blackheart, hero, to, objectives, last, pack, kill, wanting };
}

/** Takes the quest from Grizelda and reads its first conversation, the corpse to be found at the first of the five spots. */
function begin(h: Awaited<ReturnType<typeof hag>>): void {
  h.q.choose(h.hero, h.grizelda, 6146);
  h.q.accept(h.hero);
  withLuck(0, () => h.q.read(h.hero));
}

describe("the Witch's Apprentice", () => {
  test('Grizelda offers it from her Talk; declined, nothing is kept; accepted, she sends them after her apprentice', async () => {
    const { s, q, grizelda, hero, objectives, last } = await hag();
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1055001/, 'her offer');
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1055042/, "The Witch's Apprentice");
    q.decline(hero);
    assert.ok(s.clilocs(hero).includes(1049018));
    assert.equal(q.state(hero), undefined);
    q.choose(hero, grizelda, 6146);
    q.accept(hero);
    assert.equal(q.state(hero)?.key, KEY);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055002/);
    withLuck(0, () => q.read(hero));
    assert.deepEqual(objectives(), ['find apprentice']);
    assert.deepEqual(
      last()?.data['spot'],
      [778, 1158, 0],
      'the first of the five spots, by the dice',
    );
    // Back to her too soon: she grumbles, and it is not kept.
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055003/);
    assert.equal(q.state(hero)?.conversations.length, 1);
  });

  test('one on another quest is told to go away; one who finished lately is told she is in no mood, and may take it again after five minutes', async () => {
    const h = await hag();
    const { q, grizelda, hero } = h;
    q.being(hero).save('quest', {
      key: 'the collector',
      data: {},
      objectives: [],
      conversations: [],
    } satisfies QuestState);
    q.choose(hero, grizelda, 6146);
    assert.ok(!q.has(hero, QUEST_WINDOW.offer));
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055000/, 'DontOfferConversation');
    q.being(hero).save('quest', undefined);
    q.being(hero).save('questsDone', { [KEY]: Date.now() + 5 * 60_000 });
    q.choose(hero, grizelda, 6146);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1055064/,
      'RecentlyFinishedConversation',
    );
    assert.ok(!q.has(hero, QUEST_WINDOW.offer));
    const now = Date.now();
    const later = mock.method(Date, 'now', () => now + 5 * 60_000 + 1000);
    try {
      q.choose(hero, grizelda, 6146);
      assert.ok(q.has(hero, QUEST_WINDOW.offer), 'offered again once the five minutes are up');
    } finally {
      later.mock.restore();
    }
  });

  test('near the spot, the charred corpse is found and the imp seen; examined, it is gone and she must be told; she wants imps killed', async () => {
    const h = await hag();
    const { s, q, grizelda, hero, to, objectives, last } = h;
    begin(h);
    to(700, 1158);
    assert.equal(last()?.data['corpse'], undefined, 'nothing far off');
    to(772, 1160);
    const corpseSerial = last()?.data['corpse'] as number;
    const corpse = s.world.items.get(corpseSerial)!;
    assert.ok(corpse, 'the corpse is found');
    assert.equal(
      s.world.items.at(TRAMMEL, 778, 1158).filter((one) => one.itemId === 0x2006).length,
      1,
      'one corpse',
    );
    assert.equal(corpse.itemId, 0x2006);
    assert.equal(corpse.amount, 0x190, "a man's body");
    assert.ok(s.clilocs(hero).includes(1055049), 'the imp stealing the scrap of paper');
    const imp = s.world
      .mobilesInRange(TRAMMEL, 778, 1158, 0)
      .find((m) => m.npc?.kind === 'zeefzorpul');
    assert.ok(imp, 'Zeefzorpul is seen');
    assert.equal(s.scripts.being(imp).passing, true, 'seen a moment, and not saved');
    s.clock.advance(3100);
    assert.ok(
      !s.world.mobilesInRange(TRAMMEL, 778, 1158, 0).some((m) => m.npc?.kind === 'zeefzorpul'),
      'and gone three seconds later',
    );
    // Too far to examine; then near enough.
    s.scripts.use(hero, corpse);
    assert.ok(s.world.items.get(corpseSerial), 'not from six tiles');
    to(777, 1158);
    s.scripts.use(hero, corpse);
    assert.equal(s.world.items.get(corpseSerial), undefined, 'the corpse is gone once examined');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055004/);
    q.read(hero);
    assert.deepEqual(objectives(), ['find apprentice', 'find grizelda about murder']);
    s.world.relocate(hero, { map: TRAMMEL, x: 851, y: 1545, z: 0 });
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055005/, 'MurderConversation');
    withLuck(0.99, () => q.read(hero));
    assert.equal(last()?.key, 'kill imps');
    assert.equal(last()?.data['max'], 4, 'one to four imps, by the dice');
  });

  test("another apprentice's corpse is not the one sought; the corpse is gone after seven minutes, and found again", async () => {
    const h = await hag();
    const { s, hero, to, last } = h;
    begin(h);
    to(772, 1160);
    const first = last()?.data['corpse'] as number;
    const other = s.scripts.createItem('hag apprentice corpse', {
      kind: 'world',
      map: TRAMMEL,
      x: 773,
      y: 1160,
      z: 0,
    })!;
    s.scripts.use(hero, other);
    assert.equal(s.clilocs(hero).at(-1), 1055047, 'it does not fit the description');
    assert.ok(s.world.items.get(other.serial));
    const now = Date.now();
    const later = mock.method(Date, 'now', () => now + 7 * 60_000 + 1000);
    try {
      s.clock.advance(31_000);
    } finally {
      later.mock.restore();
    }
    assert.equal(s.world.items.get(first), undefined, 'gone after seven minutes');
    s.clock.advance(600);
    const again = last()?.data['corpse'] as number;
    assert.ok(again && again !== first, 'found again while it is still sought');
  });

  test('imps killed give up a pinned map and a magic flute; imps may set upon the young meanwhile', async () => {
    const h = await hag();
    const { s, q, hero, kill, last, pack, objectives } = h;
    q.being(hero).save('quest', {
      key: KEY,
      data: {},
      objectives: [{ key: 'kill imps', progress: 0, done: false, read: true, data: { max: 2 } }],
      conversations: [],
    } satisfies QuestState);
    const imp = s.npcs.spawn('imp', { map: TRAMMEL, x: hero.x + 2, y: hero.y, z: 0 }, 0)!;
    const service = s.world.services.get('quests') as unknown as {
      ignoresYoung(who: unknown, creature: unknown): boolean;
    };
    assert.equal(service.ignoresYoung(q.being(hero), q.being(imp)), true);
    kill('sheep');
    assert.equal(last()?.progress, 0, 'a sheep is no imp');
    kill('imp');
    assert.equal(last()?.progress, 1);
    withLuck(0, () => kill('imp'));
    assert.ok(s.clilocs(hero).includes(1055061), 'You have received a map and a magic flute.');
    const map = pack()
      .contents()
      .find((one) => one.kind === 'map item');
    const flute = pack()
      .contents()
      .find((one) => one.kind === 'magic flute');
    assert.ok(map && flute);
    assert.deepEqual(
      map.data['pins'],
      [{ x: 100, y: 100 }],
      'pinned at its middle: the hiding place',
    );
    assert.deepEqual(
      map.data['bounds'],
      [1026, 1373, 1426, 1773],
      'two hundred tiles about the first of the twenty spots',
    );
    assert.equal(
      service.ignoresYoung(q.being(hero), q.being(imp)),
      false,
      'not once they are done',
    );
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055007/);
    q.read(hero);
    assert.deepEqual(objectives(), ['kill imps', 'find zeefzorpul']);
    assert.deepEqual(last()?.data['imp'], [1226, 1573, 0]);
  });

  test('the flute calls Zeefzorpul out only close by; he hands over the recipe, and the Hag sets the ingredients', async () => {
    const h = await hag();
    const { s, q, grizelda, hero, to, last, objectives } = h;
    q.being(hero).save('quest', {
      key: KEY,
      data: {},
      objectives: [
        {
          key: 'find zeefzorpul',
          progress: 0,
          done: false,
          read: true,
          data: { imp: [1226, 1573, 0] },
        },
      ],
      conversations: [],
    } satisfies QuestState);
    const flute = q.being(hero).give('magic flute', 1)!;
    const fluteItem = () => s.world.items.get(flute.serial)!;
    // Named in the client's own words.
    assert.equal(flute.data['cliloc'], 1055051);
    assert.equal(q.being(hero).give('moonfire brew', 1)!.data['cliloc'], 1055065);
    assert.equal(q.being(hero).give('hangover cure', 1)!.data['cliloc'], 1055060);
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055006/, 'still after the imp');
    s.scripts.use(hero, fluteItem());
    assert.equal(s.clilocs(hero).at(-1), 1055053, 'Nothing happens.');
    to(1232, 1573);
    s.scripts.use(hero, fluteItem());
    assert.equal(s.clilocs(hero).at(-1), 1055052, 'The flute sparkles.');
    to(1229, 1573);
    s.scripts.use(hero, fluteItem());
    assert.equal(s.world.items.get(flute.serial), undefined, 'the flute is spent');
    assert.ok(
      s.world.mobilesInRange(TRAMMEL, 1226, 1573, 0).some((m) => m.npc?.kind === 'zeefzorpul'),
    );
    s.clock.advance(3100);
    assert.ok(s.clilocs(hero).includes(1055062), 'You have received the Magic Brew Recipe.');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055008/);
    q.read(hero);
    assert.equal(last()?.key, 'return recipe');
    s.world.relocate(hero, { map: TRAMMEL, x: 851, y: 1545, z: 0 });
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055009/, 'RecipeConversation');
    withLuck(0, () => q.read(hero));
    assert.deepEqual(objectives().slice(-1), ['find ingredient']);
    assert.deepEqual(last()?.data['ingredients'], [0], 'sheep liver first, by the dice');
    q.quests().questButton(q.being(hero));
    const log = q.layout(hero, QUEST_WINDOW.log);
    assert.match(log, /1055019/, 'The first ingredient is :');
    assert.match(log, /1055020/, 'sheep liver');
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055012/, 'still gathering');
  });

  test('Zeefzorpul drawn out but never seen to hand the recipe over: the Hag is told of it all the same', async () => {
    const h = await hag();
    const { s, q, grizelda, hero, last } = h;
    q.being(hero).save('quest', {
      key: KEY,
      data: {},
      objectives: [
        {
          key: 'find zeefzorpul',
          progress: 1,
          done: true,
          read: true,
          data: { imp: [1226, 1573, 0] },
        },
      ],
      conversations: [],
    } satisfies QuestState);
    q.choose(hero, grizelda, 6146);
    assert.ok(s.clilocs(hero).includes(1055062), 'You have received the Magic Brew Recipe.');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055008/);
    q.read(hero);
    assert.equal(last()?.key, 'return recipe');
    q.choose(hero, grizelda, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055009/, 'RecipeConversation');
  });

  test('five sheep give their livers; the next ingredient is another, never one already had', async () => {
    const h = await hag();
    const { s, hero, kill, last, wanting } = h;
    wanting(0);
    for (let i = 0; i < 4; i++) kill('sheep');
    assert.equal(last()?.progress, 4);
    assert.equal(
      s.clilocs(hero).filter((n) => n === 1055043).length,
      4,
      'You gather a sheep liver from the corpse.',
    );
    withLuck(0, () => kill('sheep'));
    assert.ok(s.clilocs(hero).includes(1055046), 'the task on the list is done');
    assert.deepEqual(
      last()?.data['ingredients'],
      [0, 1],
      "the second is a rabbit's foot: not the liver again",
    );
    kill('greatermongbat');
    assert.equal(last()?.progress, 0, 'a mongbat is no rabbit');
  });

  test('swamp water, red mushrooms, bones and a star chart are had as ServUO has them', async () => {
    const h = await hag();
    const { s, q, hero, last, wanting } = h;
    s.world.relocate(hero, { map: 0, x: 26, y: 26, z: 0 });
    // Swamp water: an empty pitcher dipped into the swamp.
    wanting(10, [3, 4, 10]);
    const pitcher = s.give(hero, 0x0ff6);
    s.scripts.use(hero, pitcher);
    s.pick(hero, { x: 24, y: 24 });
    assert.equal(last()?.done, false, 'dry ground will not do');
    s.scripts.use(hero, s.world.items.get(pitcher.serial)!);
    s.pick(hero, SWAMP);
    assert.ok(s.clilocs(hero).includes(1055035));
    assert.equal(s.world.items.get(pitcher.serial), undefined, 'the vessel goes with the water');
    assert.equal(last()?.key, 'return ingredients', 'the third and last: back to the Hag');
    // Red mushrooms: cut with a blade.
    wanting(11);
    const dagger = s.give(hero, 0x0f52);
    s.scripts.use(hero, dagger);
    s.pick(hero, MUSHROOM);
    assert.ok(s.clilocs(hero).includes(1055036));
    assert.equal(
      last()?.data['ingredients'] instanceof Array &&
        (last()!.data['ingredients'] as number[]).length,
      2,
      'on to the second',
    );
    // Bones: a grave dug, from within two paces.
    wanting(12);
    s.world.relocate(hero, { map: 0, x: 28, y: 26, z: 0 });
    const shovel = s.give(hero, 0x0f39);
    s.scripts.use(hero, shovel);
    s.pick(hero, GRAVE);
    assert.ok(s.clilocs(hero).includes(1055037));
    // A star chart: the night sky through a spyglass, and not by day.
    wanting(13);
    const glass = s.give(hero, 0x14f5);
    const noon = mock.method(Date, 'now', () => WORLD_START + 12 * 60 * 5000);
    try {
      s.scripts.use(hero, glass);
    } finally {
      noon.mock.restore();
    }
    assert.equal(s.clilocs(hero).at(-1), 1055039, 'not dark enough');
    assert.equal(last()?.done, false);
    const night = mock.method(Date, 'now', () => WORLD_START + 22 * 60 * 5000);
    try {
      s.scripts.use(hero, s.world.items.get(glass.serial)!);
    } finally {
      night.mock.restore();
    }
    assert.ok(s.clilocs(hero).includes(1055040));
    assert.equal(q.state(hero)?.objectives[0]?.done, true);
  });

  test('Blackheart shares his whiskey only with a drunk in a tricorne hat; the first time, he says so', async () => {
    const h = await hag();
    const { s, q, blackheart, hero, last, wanting, objectives } = h;
    s.world.relocate(hero, { map: TRAMMEL, x: 2680, y: 2234, z: 2 });
    q.choose(hero, blackheart, 6146);
    assert.equal(s.clilocs(hero).at(-1), 1055041, 'shakes his fist at one not after his whiskey');
    wanting(14, [2, 14]);
    q.choose(hero, blackheart, 6146);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1055010/,
      'BlackheartFirstConversation',
    );
    q.read(hero);
    assert.deepEqual(objectives(), ['find ingredient', 'find ingredient']);
    assert.equal(last()?.data['met'], true);
    q.quests().questButton(q.being(hero));
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1055055/, 'still after the whiskey');
    // Neither drunk nor in the hat; drunk alone; the hat alone; the hat, but not drunk enough.
    q.choose(hero, blackheart, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055058/);
    q.being(hero).save('bac', 5);
    q.choose(hero, blackheart, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055056/);
    q.being(hero).dress(0x171b, 6);
    q.choose(hero, blackheart, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055059/);
    q.being(hero).save('bac', 0);
    q.choose(hero, blackheart, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055057/);
    assert.equal(q.state(hero)?.conversations.length, 1, 'none of those kept');
    q.being(hero).save('bac', 25);
    q.choose(hero, blackheart, 6146);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1055011/,
      'BlackheartPirateConversation',
    );
    withLuck(0, () => q.read(hero));
    assert.ok(s.clilocs(hero).includes(1055046));
    assert.equal(last()?.key, 'find ingredient');
    assert.deepEqual(last()?.data['ingredients'], [2, 14, 0], 'the final ingredient');
  });

  test('met first already a pirate, he hands it over at once', async () => {
    const h = await hag();
    const { q, blackheart, hero, last, wanting } = h;
    wanting(14, [14]);
    q.being(hero).dress(0x171b, 6);
    q.being(hero).save('bac', 20);
    q.choose(hero, blackheart, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055054/);
    withLuck(0, () => q.read(hero));
    assert.deepEqual(last()?.data['ingredients'], [14, 0]);
  });

  test("Grizelda's reward: reagents, a cauldron, her brew, a treasure map, gold, magic arms, the hangover cure for a drunk, and Sacrifice", async () => {
    const h = await hag();
    const { s, q, grizelda, hero, pack } = h;
    q.being(hero).save('quest', {
      key: KEY,
      data: {},
      objectives: [{ key: 'return ingredients', progress: 0, done: false, read: true, data: {} }],
      conversations: [],
    } satisfies QuestState);
    q.being(hero).save('bac', 10);
    // No room: she waits.
    pack().setHolds(0);
    q.choose(hero, grizelda, 6146);
    assert.equal(
      s.clilocs(hero).at(-1),
      1046260,
      'You need to clear some space in your inventory...',
    );
    assert.equal(q.state(hero)?.objectives[0]?.done, false, 'nothing until there is room');
    pack().setHolds(400);
    q.choose(hero, grizelda, 6146);
    const bag = pack()
      .contents()
      .find((one) => one.graphic === 0x0e76);
    assert.ok(bag, 'a bag');
    const inBag = bag.contents();
    for (const reagent of [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d])
      assert.equal(inBag.find((one) => one.graphic === reagent)?.amount, 30);
    assert.ok(
      inBag.some((one) => one.graphic === 0x0974),
      'a cauldron',
    );
    assert.ok(inBag.some((one) => one.kind === 'moonfire brew'));
    assert.ok(
      inBag.some((one) => one.kind === 'treasure map'),
      'a treasure map',
    );
    assert.ok(
      inBag.some((one) => one.kind === 'hangover cure'),
      'the cure, for one who is drunk',
    );
    const gold = inBag.find((one) => one.graphic === 0x0eed)?.amount ?? 0;
    assert.ok(gold >= 2000 && gold <= 2200, `${gold} gold`);
    // Its magic may be properties, resistances, skill bonuses or a slayer, each kept under its own key.
    assert.ok(
      inBag.some((one) =>
        ['properties', 'resists', 'skillBonuses', 'slayer'].some(
          (key) => one.data[key] !== undefined,
        ),
      ),
      'magic arms',
    );
    assert.ok(
      (q.being(hero).saved['virtues'] as Record<string, number> | undefined)?.['sacrifice'] === 250,
      'Sacrifice',
    );
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1055013/);
    q.read(hero);
    assert.equal(q.state(hero), undefined, 'the quest is done');
    assert.ok(
      (q.being(hero).saved['questsDone'] as Record<string, number>)[KEY]! > Date.now(),
      'not again for five minutes',
    );
  });

  test('the hangover cure sobers whoever drinks it, twenty times, and is then thrown away', async () => {
    const h = await hag();
    const { s, q, hero } = h;
    const cure = q.being(hero).give('hangover cure', 1)!;
    q.being(hero).save('bac', 30);
    s.scripts.use(hero, s.world.items.get(cure.serial)!);
    assert.ok(s.clilocs(hero).includes(501204), 'You are now sober!');
    assert.equal(q.being(hero).saved['bac'], 0);
    for (let i = 1; i < 20; i++) s.scripts.use(hero, s.world.items.get(cure.serial)!);
    assert.ok(s.world.items.get(cure.serial), 'twenty mouthfuls');
    s.scripts.use(hero, s.world.items.get(cure.serial)!);
    assert.equal(s.world.items.get(cure.serial), undefined);
    assert.equal(s.clilocs(hero).at(-1), 501201);
  });

  test('cancelled, it may be taken again at once', async () => {
    const h = await hag();
    const { s, q, grizelda, hero } = h;
    begin(h);
    q.choose(hero, hero, 6155);
    q.press(hero, QUEST_WINDOW.cancel, 1, [1]);
    assert.ok(s.clilocs(hero).includes(1049015));
    assert.equal(q.state(hero), undefined);
    q.choose(hero, grizelda, 6146);
    assert.ok(q.has(hero, QUEST_WINDOW.offer));
  });
});
