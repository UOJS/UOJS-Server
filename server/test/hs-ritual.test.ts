import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import type { TheRitual } from '../scripts/game/quests/the-ritual.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('hs-ritual');

// Held to a golden: what is rolled is rolled alike on every run.
const realRandom = Math.random;
beforeEach(() => {
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
});
afterEach(() => void (Math.random = realRandom));

/**
 * The Ritual (High Seas): Prugyilonus's three components and Linzrom's two,
 * with Bexil's game, Grubbix's Lifestealers, the Crystal Lotus's tiles,
 * Queen Oakwhisper's questions and the Night Terror's heart. On Ter Mur at
 * its own size, without terrain.
 */

const TER_MUR = 5;
const at = (x: number, y: number, z = 0) => ({ map: TER_MUR, x, y, z });
const QUEST_WINDOW = 0x5000 + 0x6d51;
const COLOR_GUARD = 0x5000 + 0x7e2;
const BOOK = 0x5000 + 0x7e1;
const ACCEPT = 4;
const COMPLETE = 8;
const ACCEPT_REWARD = 5;

async function world(era: EraKey = 'hs', trammel = false) {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    ...(trammel ? [{ id: 1, name: 'Trammel', width: 7168, height: 4096 }] : []),
    {
      id: TER_MUR,
      name: 'Ter Mur',
      width: 1280,
      height: 4096,
      since: 'sa' as const,
      trammelRules: true,
    },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  for (const kind of await bestiary())
    if (kind.key === 'lifestealer' || kind.key === 'nightterror') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // Only this part's scripts are asked to load cleanly: others are being written beside it.
  assert.deepEqual(
    s.scripts.errors.filter((e) => /ritual|night terror|blade|ml-quests/i.test(e.where)),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const ritual = s.world.services.get('the-ritual') as unknown as TheRitual | undefined;
  const ml = () => s.world.services.get('ml-quests') as unknown as MlQuests;
  const hero = s.person(1, 'Hero', 10, 10);
  s.world.relocate(hero, at(750, 3346));
  const make = (kind: string, spot: ReturnType<typeof at>): Being => {
    const made = engine.makeCreature(kind, spot, 0);
    assert.ok(made, kind);
    return made;
  };
  const move = (m: Mobile, spot: ReturnType<typeof at>): void => {
    s.world.relocate(m, spot);
  };
  const press = (m: Mobile, button: number, kind = QUEST_WINDOW): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === kind).at(-1);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
  };
  const opened = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  const talk = (m: Mobile, npc: Being): void =>
    void s.scripts.usedBeing(m, s.world.mobiles.get(npc.serial)!);
  const held = (m: Mobile): string[] =>
    ((being(m).saved['mlQuests'] as { key: string }[] | undefined) ?? []).map((q) => q.key);
  const take = (m: Mobile, key: string, giver: Being): void => {
    assert.equal(ml().offer(being(m), key, giver), true, key);
    press(m, ACCEPT);
    assert.ok(held(m).includes(key), `${key} held`);
  };
  /**
   * Talks to a giver of a quest done and takes its rewards (a quest whose rewards are things
   * shows them first; one of thanks alone gives them at once), then accepts its chain's next
   * quest, offered at once.
   */
  const handIn = (m: Mobile, giver: Being, things = true): void => {
    talk(m, giver);
    if (opened(m, QUEST_WINDOW)) press(m, COMPLETE);
    if (things && opened(m, QUEST_WINDOW)) press(m, ACCEPT_REWARD);
    if (opened(m, QUEST_WINDOW)) press(m, ACCEPT);
  };
  const all = (m: Mobile): Thing[] => {
    const found: Thing[] = [];
    const look = (inside: Thing): void => {
      for (const thing of inside.contents()) {
        found.push(thing);
        look(thing);
      }
    };
    look(being(m).pack!);
    return found;
  };
  const carried = (m: Mobile, kind: string): Thing | undefined =>
    all(m).find((one) => one.kind === kind);
  return {
    s,
    engine,
    being,
    ritual,
    ml,
    hero,
    make,
    move,
    press,
    opened,
    talk,
    held,
    take,
    handIn,
    carried,
  };
}

/** A world with Prugyilonus, Bexil at his circle and at play, and Grubbix. */
async function ritualWorld(trammel = false) {
  const w = await world('hs', trammel);
  const prugyilonus = w.make('prugyilonus', at(750, 3344, 61));
  const bexil = w.make('bexil', at(662, 3819, -43));
  const playmate = w.make('bexilatplay', at(403, 3391, 38));
  const grubbix = w.make('grubbix', at(1106, 3138, -43));
  return { ...w, prugyilonus, bexil, playmate, grubbix };
}

/** Up to the lotus: the scales and the tears had and handed in. */
async function atTheLotus(trammel = false) {
  const w = await ritualWorld(trammel);
  const { hero, take, handIn, prugyilonus, ml, being } = w;
  take(hero, 'ritual scales of a dream serpent', prugyilonus);
  being(hero).give('dream serpent scales');
  ml().toggle(being(hero), w.carried(hero, 'dream serpent scales')!);
  handIn(hero, prugyilonus, false);
  assert.ok(w.held(hero).includes('ritual tears of a soulbinder'), 'the next is offered at once');
  being(hero).give('soulbinders tears');
  ml().toggle(being(hero), w.carried(hero, 'soulbinders tears')!);
  handIn(hero, prugyilonus, false);
  return w;
}

describe('The Ritual (High Seas)', () => {
  test('is not offered before High Seas', async () => {
    const w = await world('sa');
    assert.equal(w.ritual, undefined);
  });

  test("Bexil's game: six blows in thirty seconds at his playground give a scale", async () => {
    const w = await ritualWorld();
    const { s, hero, being, take, prugyilonus, bexil, playmate, move, ritual, ml } = w;
    take(hero, 'ritual scales of a dream serpent', prugyilonus);
    take(hero, 'catch me if you can', bexil);
    const charm = w.carried(hero, 'dream serpent charm');
    assert.ok(charm, 'the charm is given');
    // Away from his circle the charm does nothing.
    move(hero, at(700, 3700));
    ritual!.useCharm(charm, being(hero));
    assert.equal(hero.map === TER_MUR && hero.x === 403, false);
    // On it: to the playground; the time runs out, and back they come with nothing.
    move(hero, at(661, 3818));
    ritual!.useCharm(charm, being(hero));
    assert.deepEqual([hero.x, hero.y], [403, 3391]);
    withLuck(0.99, () => ritual!.struck(playmate as never, being(hero)));
    s.clock.advance(31_000);
    assert.deepEqual([hero.x, hero.y], [662, 3819]);
    assert.equal(
      ml()
        .held(being(hero))
        .find((q) => q.key === 'catch me if you can')?.objectives[0]?.progress,
      0,
    );
    // The charm rests a minute.
    ritual!.useCharm(charm, being(hero));
    assert.equal(s.clilocs(hero).at(-1), 1072529);
    s.clock.advance(61_000);
    move(hero, at(661, 3818));
    ritual!.useCharm(charm, being(hero));
    assert.deepEqual([hero.x, hero.y], [403, 3391]);
    assert.equal(
      s.scripts.engine.forbidden('harm', being(hero), playmate as never),
      undefined,
      'he may be struck there',
    );
    // Six blows (each told by his onHurt): back they come with the game won.
    for (let i = 0; i < 6; i++)
      withLuck(0.99, () => ritual!.struck(playmate as never, being(hero)));
    assert.deepEqual([hero.x, hero.y], [662, 3819]);
    const game = ml()
      .held(being(hero))
      .find((q) => q.key === 'catch me if you can');
    assert.equal(game?.completed, true);
    w.handIn(hero, bexil);
    const scales = w.carried(hero, 'dream serpent scales');
    assert.ok(scales, 'a scale');
    assert.equal(w.carried(hero, 'dream serpent charm'), undefined, 'the charm is gone');
    assert.ok(s.clilocs(hero).includes(1151326));
    // One at a time.
    assert.equal(ml().offer(being(hero), 'catch me if you can', bexil), false);
    // The scale is the Advisor's quest's; handed in, the tears are asked for next.
    w.handIn(hero, prugyilonus, false);
    assert.ok(w.held(hero).includes('ritual tears of a soulbinder'));
  });

  test("nobody is left in Bexil's playground, and the game won is not played away", async () => {
    const w = await ritualWorld();
    const { s, hero, being, playmate, move, ritual, ml } = w;
    // Begun as staff begin a quest, with no window shown.
    const start = (key: string): void => {
      const staff = s.world.services.get('ml-quests') as unknown as {
        staffQuest(
          serial: number,
          name: string,
          saved: Readonly<Record<string, unknown>>,
          save: (props: Record<string, unknown>) => void,
          change: { quest: string; action: string },
        ): string | { error: string };
      };
      const said = staff.staffQuest(hero.serial, hero.name, being(hero).saved, () => undefined, {
        quest: key,
        action: 'start',
      });
      assert.equal(typeof said, 'string', JSON.stringify(said));
    };
    start('ritual scales of a dream serpent');
    start('catch me if you can');
    const charm = w.carried(hero, 'dream serpent charm')!;
    assert.ok(charm, 'the charm is given');
    const progress = (): number | undefined =>
      ml()
        .held(being(hero))
        .find((q) => q.key === 'catch me if you can')?.objectives[0]?.progress;
    // Found in the playground on coming into the game, at no game: back to Bexil's circle.
    move(hero, at(403, 3391, 38));
    s.world.events.emit('player.enter', { serial: hero.serial, name: hero.name });
    assert.deepEqual([hero.x, hero.y], [662, 3819]);
    // One who comes back while their game still runs plays on.
    move(hero, at(661, 3818));
    ritual!.useCharm(charm, being(hero));
    assert.deepEqual([hero.x, hero.y], [403, 3391]);
    s.world.events.emit('player.enter', { serial: hero.serial, name: hero.name });
    assert.deepEqual([hero.x, hero.y], [403, 3391]);
    // The game won, the charm takes them nowhere, and what was won is kept.
    for (let i = 0; i < 6; i++)
      withLuck(0.99, () => ritual!.struck(playmate as never, being(hero)));
    assert.deepEqual([hero.x, hero.y], [662, 3819]);
    assert.equal(progress(), 6);
    s.clock.advance(61_000);
    move(hero, at(661, 3818));
    ritual!.useCharm(charm, being(hero));
    assert.deepEqual([hero.x, hero.y], [661, 3818]);
    assert.equal(progress(), 6);
  });

  test("Grubbix's Lifestealers: ten slain for his tears", async () => {
    const w = await ritualWorld();
    const { hero, being, take, prugyilonus, grubbix, ml, handIn } = w;
    // Not to one without the Advisor's quest.
    assert.equal(ml().offer(being(hero), 'filthy lifestealers', grubbix), false);
    take(hero, 'ritual scales of a dream serpent', prugyilonus);
    being(hero).give('dream serpent scales');
    ml().toggle(being(hero), w.carried(hero, 'dream serpent scales')!);
    handIn(hero, prugyilonus, false);
    take(hero, 'filthy lifestealers', grubbix);
    w.move(hero, at(484, 3117, 38));
    for (let i = 0; i < 10; i++) {
      const stealer = w.make('lifestealer', at(483, 3117, 38));
      w.s.combat.kill(w.s.world.mobiles.get(stealer.serial)!, hero);
    }
    // Each kill is counted once its looting rights are known, a moment after.
    w.s.clock.advance(100);
    w.move(hero, at(1107, 3138, -43));
    handIn(hero, grubbix);
    assert.ok(w.carried(hero, 'soulbinders tears'));
    w.move(hero, at(750, 3346, 61));
    handIn(hero, prugyilonus, false);
    assert.ok(w.held(hero).includes('ritual pristine crystal lotus'));
  });

  test('the Crystal Lotus: five patterns matched, and the lotus asked for', async () => {
    const w = await atTheLotus();
    const { s, hero, being, ritual, press, prugyilonus, handIn } = w;
    assert.ok(w.held(hero).includes('ritual pristine crystal lotus'));
    assert.equal(ritual!.place() > 24, true);
    assert.equal(ritual!.status().tiles, 24);
    w.move(hero, at(978, 2880, 37));
    // Asked for too soon.
    s.say(hero, 'give me the lotus');
    assert.equal(s.clilocs(hero).at(-1), 1151303);
    const tiles = s.world.items
      .inRange(TER_MUR, 978, 2876, 12)
      .map((record) => s.scripts.thing(record))
      .filter((one) => one.kind === 'lotus puzzle tile');
    // A round: four flashes, never one tile twice running; stepping too soon, then wrongly.
    s.say(hero, 'I seek the lotus');
    withLuck(0, () => press(hero, 1, COLOR_GUARD));
    const order = [...tiles].sort((a, b) => a.serial - b.serial);
    const shown = order[0]!;
    const white: number[] = [];
    ritual!.tile(shown, being(hero));
    assert.equal(s.clilocs(hero).at(-1), 1151327);
    for (let flash = 0; flash < 4; flash++) {
      s.clock.advance(600);
      white.push(...tiles.filter((one) => one.hue === 1150).map((one) => order.indexOf(one)));
      s.clock.advance(600);
    }
    assert.deepEqual(white, [0, 1, 0, 1], 'one tile white at a time, each flash to be seen');
    s.clock.advance(200);
    assert.ok(s.clilocs(hero).includes(1151328));
    ritual!.tile(order[1]!, being(hero));
    assert.equal(s.clilocs(hero).at(-1), 1151162);
    // Five rounds matched.
    const progress = [1151409, 1151410, 1151411, 1151412, 1151306];
    for (const said of progress) {
      s.say(hero, 'I seek the lotus');
      withLuck(0, () => press(hero, 1, COLOR_GUARD));
      s.clock.advance(5000);
      for (let i = 0; i < 4; i++) ritual!.tile(order[i % 2]!, being(hero));
      assert.equal(s.clilocs(hero).at(-1), said);
    }
    s.say(hero, 'give me the lotus');
    assert.ok(s.clilocs(hero).includes(1151302));
    const lotus = w.carried(hero, 'pristine crystal lotus');
    assert.ok(lotus?.questItem, 'the lotus, marked for the quest');
    // One at a time: asked again while carrying it, nothing more.
    s.say(hero, 'give me the lotus');
    assert.equal(s.clilocs(hero).filter((n) => n === 1151302).length, 1);
    // Lost, another is to be had, as the pedestal says.
    lotus!.remove();
    s.say(hero, 'I seek the lotus');
    assert.equal(s.clilocs(hero).at(-1), 1151306, 'You may now retrieve a Pristine Crystal Lotus.');
    s.say(hero, 'give me the lotus');
    assert.equal(s.clilocs(hero).filter((n) => n === 1151302).length, 2, 'given again');
    assert.ok(w.carried(hero, 'pristine crystal lotus')?.questItem);
    handIn(hero, prugyilonus);
    assert.ok(w.carried(hero, 'chronicle of the gargoyle queen ii'));
    assert.ok(w.carried(hero, 'ter mur snowglobe'));
    assert.equal(w.ml().done(being(hero), 'ritual scales of a dream serpent'), true);
    // The chronicle reads as its pages.
    const book = w.carried(hero, 'chronicle of the gargoyle queen ii')!;
    s.scripts.use(hero, s.world.items.get(book.serial)!);
    assert.ok(w.opened(hero, BOOK));
    assert.equal(ritual!.remove() > 24, true);
  });

  test("Linzrom's two: the Dryad Queen's questions and the Night Terror's heart", async () => {
    const w = await atTheLotus();
    const { s, hero, being, ritual, prugyilonus, handIn, take, ml } = w;
    const linzrom = w.make('linzrom', at(747, 3344, 61));
    // Not before the Advisor's three are done.
    assert.equal(ml().offer(being(hero), 'ritual hair of the dryad queen', linzrom), false);
    being(hero).give('pristine crystal lotus');
    ml().toggle(being(hero), w.carried(hero, 'pristine crystal lotus')!);
    handIn(hero, prugyilonus);
    take(hero, 'ritual hair of the dryad queen', linzrom);
    // Queen Oakwhisper, where staff put her: her questions open at once.
    assert.equal(ritual!.placeOakwhisper(at(700, 3700)), true);
    const oak = s.world.mobilesInRange(TER_MUR, 700, 3700, 0).find((one) => one.npc)!;
    take(hero, 'knowledge of nature', s.scripts.being(oak));
    const quiz = ml()
      .held(being(hero))
      .find((q) => q.key === 'knowledge of nature')!;
    assert.equal(quiz.objectives[0]?.max, 5);
    ml().progress(being(hero), 'knowledge of nature', 0, 5);
    handIn(hero, s.scripts.being(oak));
    assert.ok(w.carried(hero, 'hair of a dryad queen'));
    assert.ok(s.clilocs(hero).includes(1151414));
    handIn(hero, linzrom, false);
    assert.ok(w.held(hero).includes('ritual heart of the night terror'));
    // A Night Terror slain at Atoll Bend, cut open: its heart, once.
    const terror = w.make('nightterror', at(1125, 3412));
    w.move(hero, at(1126, 3412));
    s.combat.kill(s.world.mobiles.get(terror.serial)!, hero);
    const corpse = s.world.items
      .inRange(TER_MUR, 1125, 3412, 1)
      .map((record) => s.scripts.thing(record))
      .find((one) => one.data['nightTerror'] === true);
    assert.ok(corpse, 'its body holds a heart');
    assert.equal(ritual!.carve(being(hero), corpse), true);
    assert.ok(w.carried(hero, 'night terror heart')?.questItem);
    assert.equal(ritual!.carve(being(hero), corpse), false, 'once');
    handIn(hero, linzrom);
    assert.ok(w.carried(hero, 'chronicle of the gargoyle queen iii'));
  });

  test('a component is destroyed when dropped, and lasts a day', async () => {
    const w = await ritualWorld();
    const { s, hero, being } = w;
    const scale = being(hero).give('dream serpent scales')!;
    assert.deepEqual(
      scale.ownTooltip.map((line) => line.cliloc),
      [1075269, 1072517],
    );
    const heart = being(hero).give('night terror heart')!;
    const realNow = Date.now;
    Date.now = () => realNow() + 86_400_000 + 60_000;
    try {
      s.clock.advance(61_000);
    } finally {
      Date.now = realNow;
    }
    assert.equal(scale.exists, false);
    assert.equal(heart.exists, false);
    // Put down on the ground, it is destroyed.
    const tear = being(hero).give('soulbinders tears')!;
    assert.equal(lift(s.world, hero, tear.serial, 1), undefined);
    drop(s.world, hero, tear.serial, hero.x, hero.y, hero.z, 0xffffffff);
    assert.equal(tear.exists, false);
    assert.ok(s.clilocs(hero).includes(500461));
  });

  test('the givers and the Night Terrors come with the world spawns', async () => {
    const w = await world();
    const points = w.ritual!.spawnPoints() as { entries: { kind: string }[]; map: number }[];
    assert.deepEqual(
      points.map((one) => one.entries[0]!.kind),
      ['prugyilonus', 'linzrom', 'bexil', 'bexil at play', 'grubbix', 'oakwhisper', 'night terror'],
    );
    assert.ok(points.every((one) => one.map === TER_MUR));
  });

  test("Queen Oakwhisper has her bower in the world's spawns, reached by the standard on Fire Island by one after her hair", async () => {
    const w = await atTheLotus(true);
    const { s, hero, being, ritual, prugyilonus, handIn, take, ml } = w;
    const points = ritual!.spawnPoints() as { id: string; x: number; y: number; map: number }[];
    const oak = points.find((one) => one.id === 'the-ritual-oakwhisper');
    assert.deepEqual([oak?.map, oak?.x, oak?.y], [TER_MUR, 846, 2773]);
    assert.ok(ritual!.place() > 0);
    assert.equal(ritual!.place(), 0, 'all placed already');
    const standard = [...s.world.items.inRange(1, 4444, 3694, 0)].find(
      (item) => item.data?.kind === 'mysterious standard',
    );
    assert.ok(standard, 'the standard stands on Fire Island');
    const linzrom = w.make('linzrom', at(747, 3344, 61));
    being(hero).give('pristine crystal lotus');
    ml().toggle(being(hero), w.carried(hero, 'pristine crystal lotus')!);
    s.world.relocate(hero, { map: 1, x: 4444, y: 3695, z: 5 });
    s.scripts.use(hero, standard);
    assert.equal(hero.map, 1, 'nowhere without the quest');
    w.move(hero, at(750, 3346));
    handIn(hero, prugyilonus);
    take(hero, 'ritual hair of the dryad queen', linzrom);
    s.world.relocate(hero, { map: 1, x: 4444, y: 3700, z: 5 });
    s.scripts.use(hero, standard);
    assert.equal(hero.map, 1, 'not from afar');
    s.world.relocate(hero, { map: 1, x: 4444, y: 3695, z: 5 });
    s.scripts.use(hero, standard);
    assert.deepEqual([hero.map, hero.x, hero.y], [TER_MUR, 856, 2783]);
    const out = [...s.world.items.inRange(TER_MUR, 856, 2783, 0)]
      .map((record) => s.scripts.thing(record))
      .find((thing) => thing.kind === 'ritual teleporter');
    assert.deepEqual(out?.data['to'], { map: 1, x: 4446, y: 3692, z: 0 });
    ritual!.remove();
    assert.equal(s.world.items.get(standard.serial), undefined, 'taken away with it');
  });
});
