import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import type { GoingGumshoe } from '../scripts/game/features/going-gumshoe/index.ts';
import {
  ALL_CLUES,
  CRYPTOLOGIST,
  HUMBOLT,
  JASPER,
  TRAILS,
} from '../scripts/game/features/going-gumshoe/_data.ts';
import type { TreasuresOfKhaldun } from '../scripts/game/features/treasures-of-khaldun/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Endless Journey's part 5: Going Gumshoe (Publish 101), the Treasures of
 * Khaldun's way in, from the first step to the RBG Detective Branch's
 * credential; and Inscription's copying of books, of every era. On Trammel
 * at its own size, without terrain, with the content's regions and the
 * Lycaeum's bookcases.
 */

const FELUCCA = 0;
const TRAMMEL = 1;
const QUEST_WINDOW = 0x5000 + 0x6d51;
const ACCEPT = 4;
const ACCEPT_REWARD = 5;
const COMPLETE = 8;
const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
const at = (x: number, y: number, z = 0, map = TRAMMEL) => ({ map, x, y, z });

async function world(era: EraKey = 'ej') {
  const s = scene();
  for (const map of [
    { id: FELUCCA, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAMMEL, name: 'Trammel', width: 7168, height: 4096, since: 'uor' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    regions: real.regions,
    decoration: real.decoration,
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /gumshoe|khaldun|ml-quests|inscription/i.test(e.where)),
    [],
  );
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const ml = () => s.world.services.get('ml-quests') as unknown as MlQuests;
  const gg = () => s.world.services.get('going-gumshoe') as unknown as GoingGumshoe;
  const hero = s.person(1, 'Hero', 10, 10, { 14: 100, 19: 100, 23: 100, 32: 100 });
  s.world.relocate(hero, at(1000, 1000));
  const step = (m: Mobile, spot: ReturnType<typeof at>): void => {
    s.world.relocate(m, spot);
    s.scripts.stepped(m);
  };
  const press = (m: Mobile, button: number): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === QUEST_WINDOW).at(-1);
    assert.ok(open, `${m.name} has no quest window open`);
    answerGump(m, open[0], QUEST_WINDOW, { button, switches: [], text: new Map() });
  };
  const talk = (m: Mobile, npc: Being): void =>
    void s.scripts.usedBeing(m, s.world.mobiles.get(npc.serial)!);
  const held = (m: Mobile): string[] =>
    ml()
      .held(being(m))
      .map((q) => q.key);
  const npc = (kind: string): Being => {
    const found = engine.creatures().find((one) => one.kind === kind);
    assert.ok(found, kind);
    return found;
  };
  const thingAt = (kind: string, spot: { x: number; y: number }): Thing => {
    const found = [...s.world.items.at(TRAMMEL, spot.x, spot.y)]
      .map((one) => s.scripts.thing(one))
      .find((one) => one.kind === kind);
    assert.ok(found, `${kind} at ${spot.x}, ${spot.y}`);
    return found;
  };
  const type = (m: Mobile, text: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, true, text);
  };
  return { s, engine, being, ml, gg, hero, step, press, talk, held, npc, thingAt, type };
}

describe('Going Gumshoe', () => {
  test('its people stand on Trammel from Endless Journey, and not before', async () => {
    const w = await world();
    const status = w.gg().status();
    assert.equal(status.placed, true);
    assert.equal(status.map, TRAMMEL);
    assert.deepEqual(status.people, {
      jasper: true,
      graveDigger: true,
      cryptologist: true,
      humbolt: true,
    });
    const jasper = w.npc('inspectorjasper');
    assert.equal(jasper.map, TRAMMEL);
    assert.deepEqual([jasper.x, jasper.y], [JASPER.x, JASPER.y]);
    assert.equal(status.doors.length, 4);
    const tol = await world('tol');
    assert.equal(tol.s.world.services.get('going-gumshoe'), undefined);
  });

  test('from the Town Cryer to the credential: Jasper, the clues, the cipher text and Sage Humbolt', async () => {
    const w = await world();
    const { hero } = w;
    const me = w.being(hero);
    // Step 1, as the Town Cryer's article offers it: find Jasper.
    assert.equal(w.ml().offer(me, 'going gumshoe'), true);
    w.press(hero, ACCEPT);
    assert.deepEqual(w.held(hero), ['going gumshoe']);
    const jasper = w.npc('inspectorjasper');
    w.step(hero, at(JASPER.x + 2, JASPER.y));
    assert.ok(w.ml().held(me)[0]!.completed, 'Jasper found');
    w.talk(hero, jasper);
    // Rewarded, the next step is offered: accepted, the Gumshoe's Guide.
    w.press(hero, ACCEPT);
    assert.ok(w.held(hero).includes('going gumshoe 2'), w.held(hero).join(', '));
    assert.ok(
      me.pack!.contents().some((one) => one.kind === 'gumshoes guide'),
      "A Gumshoe's Guide",
    );

    // Step 2: each town's headstone, trap door, book and dust.
    const gg = w.gg();
    for (const trail of TRAILS) {
      w.s.world.relocate(hero, at(trail.headstone.x + 1, trail.headstone.y));
      const door = w.thingAt('gumshoe trap door', trail.door);
      // Before its headstone is read, its door tells nothing.
      gg.reveal(me, at(trail.door.x, trail.door.y), 3);
      assert.equal(door.hidden, false, 'found by Detecting Hidden');
      gg.forensics(me, door);
      assert.equal(door.graphic, 0xa1cd, 'its lock unknown until its headstone is read');
      assert.equal(gg.forensics(me, w.thingAt('damaged headstone', trail.headstone)), true);
      gg.forensics(me, door);
      assert.equal(door.graphic, 0xa1cc, 'its combination lock shown');
      // The wrong word does nothing; the right one takes them down.
      w.s.world.relocate(hero, at(trail.door.x + 1, trail.door.y));
      gg.useDoor(door, me);
      w.type(hero, 'open sesame');
      assert.equal(hero.x, trail.door.x + 1);
      gg.useDoor(door, me);
      w.type(hero, trail.keyword.toUpperCase());
      assert.deepEqual([hero.x, hero.y], [trail.cache.x, trail.cache.y]);
      const book = w.thingAt('mysterious book', trail.book);
      assert.equal(gg.forensics(me, book), true);
      assert.equal(gg.inscribe(me, book), true);
      assert.equal(gg.forensics(me, w.thingAt('gumshoe dust pile', trail.dust)), true);
      // Each again: already documented.
      gg.forensics(me, book);
      assert.ok(w.s.clilocs(hero).includes(1158613));
      // Up again by the way back, for one who did not just come down.
      w.s.clock.advance(3000);
      w.step(hero, at(trail.cache.x, trail.cache.y, trail.cache.z));
      assert.deepEqual([hero.x, hero.y], [trail.door.x, trail.door.y]);
    }
    const papers = me.pack!.contents().filter((one) => one.kind === 'rolled parchment');
    assert.deepEqual(
      papers.map((one) => one.data['page']).sort(),
      TRAILS.map((one) => one.page).sort(),
    );
    assert.equal(
      w
        .ml()
        .held(me)
        .find((q) => q.key === 'going gumshoe 2')?.completed,
      true,
    );
    assert.equal(w.gg().status().players[0]!.clues, ALL_CLUES.length);
    w.s.world.relocate(hero, at(JASPER.x + 1, JASPER.y));
    w.talk(hero, jasper);
    w.press(hero, ACCEPT);
    assert.ok(w.held(hero).includes('going gumshoe 3'), w.held(hero).join(', '));

    // Step 3: the Cryptologist, and the cipher text among the Lycaeum's books.
    const crypto = w.npc('lycaeumcryptologist');
    w.s.world.relocate(hero, at(CRYPTOLOGIST.x + 1, CRYPTOLOGIST.y));
    // (Double-clicked, a creature's own script answers: its system's, here.)
    w.gg().cryptologist(crypto, me);
    assert.ok(w.s.clilocs(hero).includes(1158620));
    const kept = me.saved['goingGumshoe'] as { bookcase?: [number, number] };
    assert.ok(kept.bookcase, 'a bookcase chosen');
    const [bx, by] = kept.bookcase;
    // Searched far from it, nothing; at it, found.
    assert.equal(w.gg().reveal(me, at(bx + 30, by), 2), 0);
    assert.equal(w.gg().reveal(me, at(bx, by), 2), 1);
    assert.ok(w.s.clilocs(hero).includes(1158713));
    w.gg().cryptologist(crypto, me);
    assert.ok(w.s.clilocs(hero).includes(1158621));
    assert.equal(
      w
        .ml()
        .held(me)
        .find((q) => q.key === 'going gumshoe 3')?.completed,
      true,
    );
    w.s.world.relocate(hero, at(JASPER.x + 1, JASPER.y));
    w.talk(hero, jasper);
    w.press(hero, ACCEPT);
    assert.ok(w.held(hero).includes('going gumshoe 4'), w.held(hero).join(', '));

    // Step 4: Sage Humbolt's ghost, understood by Spirit Speak.
    w.s.world.relocate(hero, at(HUMBOLT.x + 1, HUMBOLT.y));
    assert.equal(w.gg().spiritSpeak(me), true);
    assert.ok(w.s.clilocs(hero).includes(1158636));
    assert.equal(
      w
        .ml()
        .held(me)
        .find((q) => q.key === 'going gumshoe 4')?.completed,
      true,
    );
    w.s.world.relocate(hero, at(JASPER.x + 1, JASPER.y));
    w.talk(hero, jasper);
    // Its end: "It all comes together...", then the rewards, accepted.
    w.press(hero, COMPLETE);
    w.press(hero, ACCEPT_REWARD);
    assert.ok(!w.held(hero).includes('going gumshoe 4'), 'done');
    const credential = me.pack!.contents().find((one) => one.kind === 'rbg detective credential');
    assert.ok(credential, 'the credential');
    assert.equal(credential.hue, 1176);
    assert.equal(credential.data['blessed'], true);
    const deed = me.pack!.contents().find((one) => one.kind === 'gumshoe title deed')!;
    assert.equal(deed.data['title'], 1158638);
    // Worn, it lets them past the camp's guards.
    assert.ok(me.putOn(credential, 10));
    const tk = w.s.world.services.get('treasures-of-khaldun') as unknown as TreasuresOfKhaldun;
    assert.equal(tk.isDetective(me), true);
    // Never offered again.
    assert.equal(w.ml().offer(me, 'going gumshoe'), false);
  });

  test('a trap door found is hidden again twenty minutes on; one passing near may sense one', async () => {
    const w = await world();
    const trail = TRAILS[0]!;
    const door = w.thingAt('gumshoe trap door', trail.door);
    assert.equal(door.hidden, true);
    // Passing near, the hero senses something hidden, but the door stays hidden.
    withLuck(0, () => w.step(w.hero, at(trail.door.x + 2, trail.door.y)));
    assert.equal(door.hidden, true, 'only sensed');
    assert.ok(w.s.clilocs(w.hero).includes(1153493), 'Your keen senses detect something hidden...');
    // Detecting Hidden finds it.
    assert.equal(w.gg().reveal(w.being(w.hero), trail.door, 2), 1);
    assert.equal(door.hidden, false, 'found');
    assert.ok(w.s.clilocs(w.hero).includes(1158556));
    w.s.clock.advance(20 * 60_000 + 6000);
    assert.equal(door.hidden, true);
  });
});

describe('Inscription: copying a book, in every era', () => {
  test('a written book onto a blank one that may be written in, from 0 to 50 points', async () => {
    const w = await world('t2a');
    const me = w.being(w.hero);
    const books = w.engine.service<{
      write(book: Thing, contents: { title?: string; author?: string; pages?: string[][] }): void;
      read(book: Thing): { title: string | undefined; pages: string[][] } | undefined;
    }>('books')!;
    const from = me.give(0x0ff1, 1)!;
    const into = me.give(0x0fef, 1)!;
    books.write(from, { title: 'Of Khaldun', author: 'A Scribe', pages: [['The first line.']] });
    // Driven as the skill is (Inscription is skill 23): the source, then the book to copy into.
    withLuck(0, () => w.s.skills.use(w.hero, 23));
    w.s.clock.advance(100);
    w.s.pick(w.hero, w.s.world.items.get(from.serial)!);
    w.s.clock.advance(100);
    withLuck(0, () => w.s.pick(w.hero, w.s.world.items.get(into.serial)!));
    w.s.clock.advance(100);
    assert.equal(books.read(into)?.title, 'Of Khaldun');
    assert.deepEqual(books.read(into)?.pages[0], ['The first line.']);
    assert.ok(w.s.clilocs(w.hero).includes(501618));
  });
});
