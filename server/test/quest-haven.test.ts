import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { DecorationList } from '../src/world/content.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { QUEST_WINDOW, questHelpers } from './support/quests.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quest-haven');

/** The quest's own things, as ServUO's decoration file for it lists them. */
const FILE = 'Trammel/uzeraan turmoil quest.cfg';
const LISTS: DecorationList[] = [
  {
    file: FILE,
    maps: [1],
    since: 'aos',
    type: 'UzeraanTurmoilTeleporter',
    graphic: 0x1822,
    spots: [[3597, 2582, 0]],
  },
  {
    file: FILE,
    maps: [1],
    since: 'aos',
    type: 'DaemonBloodChest',
    graphic: 0x9ab,
    spots: [[3456, 2558, 50]],
  },
  {
    file: FILE,
    maps: [1],
    since: 'aos',
    type: 'Static',
    graphic: 0x1822,
    spots: [[5260, 1841, 0]],
  },
];

interface Haven {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; people: number; things: number; spawners: number; on: number };
}

/** The objectives of a warrior's quest in order, for starting a test part way along. */
const CHAIN = [
  'find uzeraan begin',
  'kill horde minions',
  'find uzeraan about report',
  'find schmendrick',
  'find apprentice',
  'return scroll of power',
  'find dryad',
  'return fertile dirt',
  'get daemon blood',
  'return daemon blood',
  'get daemon bone',
  'return daemon bone',
  'cash bank check',
];

const UZERAAN = { x: 3594, y: 2585 };
const TELEPORTER = { x: 3597, y: 2582 };

/** Trammel open in Age of Shadows, the quest raised in Haven, and a new warrior (or another profession) just inside the mansion's doors. */
async function haven(profession = 1) {
  const s = scene();
  s.world.maps.set(1, {
    id: 1,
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
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(
        ['zombie', 'hordeminion', 'restlesssoul'].map((kind) => [
          kind,
          s.world.content.creatures['skeleton']!,
        ]),
      ),
    },
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const service = s.world.services.get('haven') as unknown as Haven;
  const placed = service.generate();
  const npc = (kind: string): Mobile => {
    const found = [...s.world.mobiles.values()].find(
      (m) => m.npc && m.npc.kind.replaceAll(' ', '') === kind,
    );
    assert.ok(found, `${kind} is raised`);
    return found;
  };
  const uzeraan = npc('uzeraan');
  const hero = s.person(1, 'Hero', 30, 30);
  const q = questHelpers(s);
  q.being(hero).save('profession', profession);
  /** Puts someone on a tile, as a step there would: whatever lies there, and whoever stands near, is told. */
  const go = (m: Mobile, x: number, y: number, z = 0): void => {
    s.world.relocate(m, { map: 1, x, y, z });
    s.world.arrived?.(m);
  };
  go(hero, 3605, 2595);
  const inPack = (m: Mobile, kind: string): Thing | undefined => {
    const look = (inside: Thing): Thing | undefined => {
      for (const thing of inside.contents()) {
        if (thing.kind === kind) return thing;
        const deeper = thing.contents().length > 0 ? look(thing) : undefined;
        if (deeper) return deeper;
      }
      return undefined;
    };
    return look(q.being(m).pack!);
  };
  const record = (thing: Thing): ItemRecord => s.world.items.get(thing.serial)!;
  /** How many of a kind they carry, however deep. */
  const count = (m: Mobile, kind: string | number): number => {
    const sum = (inside: Thing): number =>
      inside
        .contents()
        .reduce(
          (n, thing) =>
            n + (thing.kind === kind || thing.graphic === kind ? thing.amount : 0) + sum(thing),
          0,
        );
    return sum(q.being(m).pack!);
  };
  /** Starts the quest part way along: every objective before the one named done, that one just given. */
  const jump = (
    m: Mobile,
    objective: string,
    data: Record<string, unknown> = {},
    chain = CHAIN,
  ): void => {
    const upTo = chain.indexOf(objective);
    assert.ok(upTo >= 0);
    q.being(m).save('quest', {
      key: 'uzeraan turmoil',
      data: { hasLeftTheMansion: true },
      objectives: chain.slice(0, upTo + 1).map((key, i) => ({
        key,
        progress: i < upTo ? 5 : 0,
        done: i < upTo,
        read: true,
        data: i === upTo ? data : {},
      })),
      conversations: [],
    });
  };
  const last = (m: Mobile) => q.state(m)?.objectives.at(-1);
  const give = (from: Mobile, thing: Thing, to: Mobile): void => {
    const item = record(thing);
    lift(s.world, from, item.serial, item.amount);
    drop(s.world, from, item.serial, 0, 0, 0, to.serial);
  };
  /** Talks to someone from their menu. */
  const talk = (m: Mobile, to: Mobile): void => q.choose(m, to, 6146);
  const engine = (): {
    ignoresYoung(who: Being, creature: Being): boolean;
    canOffer(who: Being, key: string): { ok: boolean; restarting: boolean };
    keepsOnDeath(who: Being, thing: Thing): boolean;
  } => s.world.services.get('quests') as never;
  return {
    s,
    q,
    service,
    placed,
    npc,
    uzeraan,
    hero,
    go,
    inPack,
    record,
    count,
    jump,
    last,
    give,
    talk,
    engine,
  };
}

describe("Uzeraan's Turmoil", () => {
  test('raised once with its people and things; a guard offers it to a warrior, magician or paladin who comes near, and to nobody else', async () => {
    const { s, q, service, placed, npc, hero, go } = await haven();
    assert.equal(
      placed,
      5 + 2 + 2 + 2,
      'five people, the apprentice and his lantern, the teleporter and the chest, two spawners',
    );
    assert.equal(service.generate(), 0, 'nothing is raised twice');
    assert.deepEqual(service.status(), { raised: true, people: 5, things: 4, spawners: 2, on: 0 });
    assert.ok(
      s.world.items
        .at(1, 3597, 2582)
        .some((item) => s.scripts.thing(item).kind === 'uzeraan turmoil teleporter'),
    );
    assert.ok(
      s.world.items
        .at(1, 3456, 2558)
        .some((item) => s.scripts.thing(item).kind === 'daemon blood chest'),
    );
    const guard = npc('mansionguard');

    for (const [serial, profession] of [
      [2, 0],
      [3, 4],
      [4, 3],
    ] as const) {
      const other = s.person(serial, `Other${serial}`, 30, 30);
      q.being(other).save('profession', profession);
      go(other, guard.x - 1, guard.y + 1);
      assert.ok(!q.has(other, QUEST_WINDOW.offer), `profession ${profession} is not offered it`);
      assert.deepEqual(
        q
          .quests()
          .menu(q.being(other), q.being(guard))
          .map((one) => one.cliloc),
        [],
      );
    }

    go(hero, guard.x - 2, guard.y);
    assert.ok(q.has(hero, QUEST_WINDOW.offer), 'a warrior who comes near is offered it');
    const offer = q.layout(hero, QUEST_WINDOW.offer);
    assert.match(offer, /1049008/, "the guard's words");
    assert.match(offer, /gumppic 379 60 5577/, "a warrior's picture (0x15C9)");
    q.decline(hero);
    assert.equal(q.state(hero), undefined);
    q.choose(hero, guard, 6146);
    q.accept(hero);
    assert.equal(q.state(hero)?.key, 'uzeraan turmoil');
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1049092/,
      'Important Quest Information',
    );
    q.read(hero);
    assert.deepEqual(
      q.state(hero)?.objectives.map((o) => o.key),
      ['find uzeraan begin'],
    );
    assert.equal(service.status().on, 1);
    // On a quest, the guard has nothing to say.
    assert.deepEqual(
      q
        .quests()
        .menu(q.being(hero), q.being(guard))
        .map((one) => one.cliloc),
      [],
    );

    assert.ok(service.remove() >= 11);
    assert.equal(service.status().raised, false);
    assert.ok(
      !s.world.items
        .at(1, 3597, 2582)
        .some((item) => s.scripts.thing(item).kind === 'uzeraan turmoil teleporter'),
    );
  });

  test('its people are saved: after a restart they stand, are counted and are taken away, none raised twice', async () => {
    const { s } = await haven();
    const people = [...s.world.mobiles.values()]
      .filter((m) => m.npc && ['uzeraan', 'schmendrick', 'dryad'].includes(m.npc.kind))
      .map((m) => m.serial)
      .sort();
    const again = s.restart();
    again.world.maps.set(1, s.world.maps.get(1)!);
    again.world.content = s.world.content;
    await again.scripts.load(null);
    again.clock.advance(100);
    const service = again.world.services.get('haven') as unknown as Haven;
    assert.equal(service.generate(), 0, 'nothing is raised again');
    assert.equal(service.status().people, 5, 'each is found by its serial');
    assert.deepEqual(
      [...again.world.mobiles.values()]
        .filter((m) => m.npc && ['uzeraan', 'schmendrick', 'dryad'].includes(m.npc.kind))
        .map((m) => m.serial)
        .sort(),
      people,
      'the same people, once each',
    );
    service.remove();
    assert.equal(
      [...again.world.mobiles.values()].filter((m) => m.npc?.kind === 'uzeraan').length,
      0,
      'and taken away with the rest',
    );
  });

  test('a warrior: Uzeraan sends them against the horde minions; five killed on the island, he hears the report and gives a bag', async () => {
    const { s, q, uzeraan, hero, go, inPack, jump, last } = await haven();
    jump(hero, 'find uzeraan begin');
    q.being(hero).save('quest', { ...q.state(hero)!, data: {} });
    go(hero, UZERAAN.x + 2, UZERAAN.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049088/, 'Good luck young warrior.');
    assert.match(q.layout(hero, QUEST_WINDOW.info), /1023676/, 'the glowing rune pictured');
    q.read(hero);
    assert.equal(last(hero)?.key, 'kill horde minions');

    // Leaving the mansion, the radar map is explained, once.
    go(hero, 3620, 2800);
    s.clock.advance(600);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049660/);
    assert.equal(q.state(hero)?.data['hasLeftTheMansion'], true);

    // A minion off the island does not count; on it, the first brings the help topic on healing.
    const away = s.npcs.spawn('hordeminion', { map: 1, x: 3200, y: 2800, z: 0 }, 0)!;
    s.combat.kill(away, hero);
    s.clock.advance(100);
    assert.equal(last(hero)?.progress, 0);
    for (let i = 0; i < 5; i++) {
      const minion = s.npcs.spawn('hordeminion', { map: 1, x: 3620 + i, y: 2801, z: 0 }, 0)!;
      s.combat.kill(minion, hero);
      s.clock.advance(100);
      if (i === 0) {
        const help = s.packets(hero, 0xbf).find((p) => p.readUInt16BE(3) === 0x17);
        assert.ok(help, 'DisplayHelpTopic');
        assert.equal(help.readInt32BE(6), 29, 'healing');
      }
    }
    assert.equal(last(hero)?.key, 'find uzeraan about report');
    // Back to Uzeraan with the report: a bag of gold and potions.
    go(hero, UZERAAN.x + 1, UZERAAN.y + 1);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049119/, 'Your report is grim');
    const bag = q
      .being(hero)
      .pack!.contents()
      .find((one) => one.graphic === 0x0e76)!;
    assert.equal(bag.contents().filter((one) => one.kind === 'night sight potion').length, 6);
    assert.equal(bag.contents().filter((one) => one.kind === 'lesser heal potion').length, 6);
    assert.equal(bag.gold, 300);
    assert.ok(inPack(hero, 'night sight potion'));
    q.read(hero);
    assert.equal(last(hero)?.key, 'find schmendrick');
    // Talked to again: nothing more.
    q.choose(hero, uzeraan, 6146);
    assert.ok(s.clilocs(hero).includes(1049357), 'I have nothing more for you at this time.');
  });

  test('the teleporter leads to the mines; Schmendrick sends them to his apprentice, whose body holds the scroll; Uzeraan takes it', async () => {
    const { s, q, npc, uzeraan, hero, go, inPack, count, jump, last, give, engine } = await haven();
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.ok(s.clilocs(hero).includes(500309), 'Nothing Happens, off the quest');
    go(hero, 3605, 2595);
    jump(hero, 'find schmendrick');
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual([hero.map, hero.x, hero.y], [1, 5222, 1858], 'to the mines');
    // The restless souls leave alone whoever is still looking for Schmendrick.
    const soul = s.npcs.spawn('restlesssoul', { map: 1, x: 5222, y: 1856, z: 0 }, 0)!;
    assert.ok(s.world.forbidden?.('harm', soul, hero), 'the souls leave them be');
    assert.equal(engine().ignoresYoung(q.being(hero), q.being(soul)), false);

    const schmendrick = npc('schmendrick');
    go(hero, schmendrick.x, schmendrick.y + 6);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1049322/,
      'Schmendrick barely pays you any attention',
    );
    q.read(hero);
    assert.equal(last(hero)?.key, 'find apprentice');
    assert.equal(s.world.forbidden?.('harm', soul, hero), undefined, 'once he is found, they may');
    assert.equal(engine().ignoresYoung(q.being(hero), q.being(soul)), true, 'even upon the young');

    const corpse = s.world.items
      .at(1, 5255, 1817)
      .map((item) => s.scripts.thing(item))
      .find((thing) => thing.kind === 'schmendrick apprentice corpse')!;
    assert.ok(corpse, "the apprentice's body");
    assert.ok(
      s.world.items.at(1, 5255, 1818).some((item) => item.itemId === 0x0a22),
      'a lantern burns beside it',
    );
    go(hero, 5256, 1817);
    s.scripts.use(hero, s.world.items.get(corpse.serial)!);
    assert.ok(s.clilocs(hero).includes(1049147), 'You find the scroll and put it in your pack.');
    const scroll = inPack(hero, 'schmendrick scroll of power')!;
    assert.equal(scroll.hue, 0x34d);
    assert.equal(last(hero)?.key, 'return scroll of power');
    // Searched again: nothing to find.
    s.scripts.use(hero, s.world.items.get(corpse.serial)!);
    assert.ok(s.clilocs(hero).includes(1049143));

    // Uzeraan asks for it, and takes it: a treasure map, a shovel and the Horn of Retreat.
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    assert.ok(s.clilocs(hero).includes(1049378), 'Hand me the scroll, if you have it.');
    give(hero, scroll, uzeraan);
    assert.ok(!inPack(hero, 'schmendrick scroll of power'), 'taken');
    assert.equal(count(hero, 0x0f39), 1, 'a shovel');
    const horn = inPack(hero, 'uzeraan turmoil horn');
    assert.equal(horn?.data['charges'], 10);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1049325/,
      'Uzeraan carefully unravels the scroll',
    );
    q.read(hero);
    assert.equal(last(hero)?.key, 'find dryad');
  });

  test('the Dryad hands over fertile dirt; the chest by the hut gives a vial, after an ambush; Uzeraan pays a silver sword for it', async () => {
    const { s, q, npc, uzeraan, hero, go, inPack, jump, last, give } = await haven();
    jump(hero, 'find dryad');
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual([hero.x, hero.y], [3557, 2690], "to the Dryad's grove");
    const dryad = npc('dryad');
    go(hero, dryad.x + 3, dryad.y);
    const dirt = inPack(hero, 'quest fertile dirt');
    assert.ok(dirt, 'the dirt');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049326/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'return fertile dirt');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    give(hero, dirt, uzeraan);
    assert.ok(!inPack(hero, 'quest fertile dirt'));
    assert.ok(inPack(hero, 'bandage'), 'bandages, potions and gold');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049329/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'get daemon blood');

    // Near the hut, once, a horde minion springs out.
    go(hero, 3460, 2565, 50);
    s.clock.advance(600);
    assert.ok(s.clilocs(hero).includes(1049330), 'You have been ambushed!');
    const ambusher = s.world
      .mobilesInRange(1, hero.x, hero.y, 3)
      .filter((m) => m.npc?.kind.replaceAll(' ', '') === 'hordeminion');
    assert.equal(ambusher.length, 1);
    assert.equal(s.scripts.being(ambusher[0]!).passing, true, 'of the moment, and not saved');
    s.clock.advance(1200);
    assert.equal(
      s.world
        .mobilesInRange(1, hero.x, hero.y, 5)
        .filter((m) => m.npc?.kind.replaceAll(' ', '') === 'hordeminion').length,
      1,
      'once only',
    );

    const chest = s.world.items
      .at(1, 3456, 2558)
      .find((item) => s.scripts.thing(item).kind === 'daemon blood chest')!;
    go(hero, 3457, 2559, 50);
    s.scripts.use(hero, chest);
    assert.ok(s.clilocs(hero).includes(1049331), 'You take a vial of blood from the chest');
    assert.equal(last(hero)?.key, 'return daemon blood');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    withLuck(0, () => give(hero, inPack(hero, 'quest daemon blood')!, uzeraan));
    const sword = q
      .being(hero)
      .pack!.contents()
      .find((one) => one.graphic === 0x0f5e);
    assert.ok(sword, 'a sword');
    assert.equal(sword.data['slayer'], 'silver');
    assert.ok(
      Object.keys((sword.data['properties'] as Record<string, number> | undefined) ?? {}).length >
        0 || sword.data['damageKinds'] !== undefined,
      'of magic properties',
    );
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1049333/,
      'Take this magical silver sword',
    );
    q.read(hero);
    assert.equal(last(hero)?.key, 'get daemon bone');
  });

  test('the graveyard: one body in four holds a daemon bone; Uzeraan pays a check, which cashed in the bank ends the quest for good', async () => {
    const { s, q, npc, uzeraan, hero, go, inPack, record, jump, last, give, engine } =
      await haven();
    jump(hero, 'get daemon bone');
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual([hero.x, hero.y, hero.z], [3422, 2653, 48], 'to the graveyard');
    const zombie = s.npcs.spawn('zombie', { map: 1, x: 3410, y: 2650, z: 48 }, 0)!;
    const skeleton = s.npcs.spawn('skeleton', { map: 1, x: 3411, y: 2650, z: 48 }, 0)!;
    assert.equal(
      engine().ignoresYoung(q.being(hero), q.being(zombie)),
      true,
      'the undead of the graveyard may set upon the young',
    );
    withLuck(0.9, () => s.combat.kill(skeleton, hero));
    s.clock.advance(100);
    withLuck(0.1, () => s.combat.kill(zombie, hero));
    s.clock.advance(100);
    const corpses = s.world.items.at(1, 3410, 2650).filter((item) => item.itemId === 0x2006);
    assert.equal(corpses.length, 1);
    go(hero, 3410, 2651, 48);
    const unlucky = s.world.items.at(1, 3411, 2650).find((item) => item.itemId === 0x2006)!;
    s.world.itemHandled?.(hero, unlucky, 'use', undefined);
    assert.ok(!inPack(hero, 'quest daemon bone'), 'not every body holds one');
    s.world.itemHandled?.(hero, corpses[0]!, 'use', undefined);
    assert.ok(
      s.clilocs(hero).includes(1049341),
      'You rummage through the bones and find a Daemon Bone!',
    );
    assert.equal(last(hero)?.key, 'return daemon bone');

    go(hero, UZERAAN.x + 1, UZERAAN.y);
    give(hero, inPack(hero, 'quest daemon bone')!, uzeraan);
    const check = inPack(hero, 'bank check')!;
    assert.equal(check.data['worth'], 2000);
    assert.ok(inPack(hero, 'enchanted sextant'));
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049335/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'cash bank check');
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual([hero.x, hero.y], [3624, 2610], "to Haven's bank");

    // Cashed in the bank box: the banker's talk, and the quest is done, never to be offered again.
    const bank = q.being(hero).bankBox;
    assert.ok(s.scripts.thing(record(check)).putIn(bank));
    s.world.itemHandled?.(hero, record(check), 'use', undefined);
    s.scripts.use(hero, record(check));
    s.clock.advance(100);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1060137/, 'The banker smiles at you');
    q.read(hero);
    assert.equal(q.state(hero), undefined, 'done');
    assert.equal(engine().canOffer(q.being(hero), 'uzeraan turmoil').ok, false, 'never again');
    const guard = npc('mansionguard');
    go(hero, guard.x + 1, guard.y);
    assert.ok(!q.has(hero, QUEST_WINDOW.offer));
  });

  test('a paladin first tithes 500 gold; their minions go one, then karma, then five; the teleporter does not take them to the graveyard', async () => {
    const { s, q, uzeraan, hero, go, jump, last } = await haven(5);
    jump(hero, 'find uzeraan begin');
    go(hero, UZERAAN.x + 2, UZERAAN.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1060209/, 'the way of the Paladin');
    q.read(hero);
    assert.equal(last(hero)?.key, 'tithe gold');
    s.clock.advance(600);
    q.being(hero).save('tithing', 200);
    s.clock.advance(600);
    assert.ok(s.clilocs(hero).includes(1060240), 'You must have at least 500 tithing points');
    q.being(hero).save('tithing', 500);
    s.clock.advance(600);
    assert.equal(last(hero)?.key, 'find uzeraan first task');
    q.choose(hero, uzeraan, 6146);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1060388/, 'Good luck young Paladin!');
    q.read(hero);
    assert.equal(last(hero)?.key, 'kill horde minions');
    assert.equal(last(hero)?.data['step'], 'first');

    go(hero, 3620, 2800);
    s.clock.advance(600);
    const kill = (): void => {
      const minion = s.npcs.spawn('hordeminion', { map: 1, x: 3621, y: 2801, z: 0 }, 0)!;
      s.combat.kill(minion, hero);
      s.clock.advance(100);
    };
    kill();
    assert.equal(last(hero)?.data['step'], 'learn karma', 'one, and karma is to be learnt');
    assert.equal(last(hero)?.progress, 1);
    q.press(hero, QUEST_WINDOW.updated);
    assert.match(q.layout(hero, QUEST_WINDOW.log), /1060389/);
    q.readLog(hero);
    assert.equal(last(hero)?.data['step'], 'others', 'read, it is learnt');
    assert.equal(last(hero)?.progress, 1, 'the count goes on');
    for (let i = 0; i < 4; i++) kill();
    assert.equal(last(hero)?.key, 'find uzeraan about report');

    jump(hero, 'get daemon bone');
    go(hero, UZERAAN.x, UZERAAN.y + 3);
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual(
      [hero.x, hero.y],
      [TELEPORTER.x, TELEPORTER.y],
      'a paladin goes by Sacred Journey',
    );
    assert.ok(s.clilocs(hero).includes(500309));
  });

  test('a magician is told of too few reagents, and paid in scrolls, runes, reagents and a magical hat', async () => {
    const { s, q, uzeraan, hero, go, inPack, count, jump, give } = await haven(2);
    jump(hero, 'find uzeraan about report');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1049387/,
      'the report, in the words for a mage',
    );
    assert.ok(
      s.packets(hero, 0xb0).some((p) => p.subarray(21).toString('latin1').includes('1049390')),
      'and told of their reagents first',
    );
    assert.equal(count(hero, 0x1f59), 5, 'mark scrolls');
    assert.equal(count(hero, 0x1f4c), 5, 'recall scrolls');
    assert.equal(count(hero, 'recall rune'), 5);
    q.read(hero);

    jump(hero, 'return fertile dirt');
    for (const graphic of [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d])
      q.being(hero).give(graphic, 30);
    q.being(hero).give('quest fertile dirt', 1);
    const before = s.packets(hero, 0xb0).length;
    q.choose(hero, uzeraan, 6146);
    assert.ok(
      !s
        .packets(hero, 0xb0)
        .slice(before)
        .some((p) => p.subarray(21).toString('latin1').includes('1049390')),
      'with thirty of each, nothing is said of them',
    );
    assert.ok(s.clilocs(hero).includes(1049381), 'Hand me the Fertile Dirt, if you have it.');

    jump(hero, 'return daemon blood');
    q.being(hero).give('quest daemon blood', 1);
    give(hero, inPack(hero, 'quest daemon blood')!, uzeraan);
    const hat = inPack(hero, 'magic wizards hat')!;
    assert.ok(hat, "a magical wizard's hat");
    assert.deepEqual(hat.data['properties'], { strBonus: -5, dexBonus: -5, intBonus: 5 });
    assert.equal(count(hero, 0x1f57), 4, 'explosion scrolls');
    assert.equal(q.state(hero)?.conversations.at(-1)?.key, 'daemon blood');
    const words = Buffer.from('explosion spell scrolls', 'utf16le').swap16();
    assert.ok(
      s.packets(hero, 0xb0).some((p) => p.includes(words)),
      "ServUO's own words for a mage",
    );
  });

  test('lost things: Uzeraan says so; Schmendrick writes another scroll, the Dryad makes dirt of an apple, the chest and graveyard give again', async () => {
    const { s, q, npc, uzeraan, hero, go, inPack, jump, give } = await haven();
    // The scroll.
    jump(hero, 'return scroll of power');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1049377/,
      'You return without the scroll???',
    );
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual([hero.x, hero.y], [5222, 1858], 'the teleporter leads back to the mines');
    const schmendrick = npc('schmendrick');
    go(hero, schmendrick.x + 1, schmendrick.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049345/, 'Bring me a blank scroll');
    const blank = q.being(hero).give('blank scroll', 1)!;
    give(hero, blank, schmendrick);
    assert.ok(s.clilocs(hero).includes(1049346), 'Schmendrick scribbles on the scroll');
    assert.ok(inPack(hero, 'schmendrick scroll of power'));
    assert.ok(!inPack(hero, 'blank scroll'));

    // The dirt.
    jump(hero, 'return fertile dirt');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049374/);
    const dryad = npc('dryad');
    go(hero, dryad.x + 1, dryad.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049359/, 'Bring me an apple');
    give(hero, q.being(hero).give('apple', 1)!, dryad);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049360/);
    assert.ok(inPack(hero, 'quest fertile dirt'));

    // The vial.
    jump(hero, 'return daemon blood');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049375/);
    const chest = s.world.items
      .at(1, 3456, 2558)
      .find((item) => s.scripts.thing(item).kind === 'daemon blood chest')!;
    go(hero, 3457, 2559, 50);
    s.scripts.use(hero, chest);
    assert.ok(inPack(hero, 'quest daemon blood'), 'another vial');

    // The bone.
    jump(hero, 'return daemon bone');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1049376/);
    go(hero, TELEPORTER.x, TELEPORTER.y);
    assert.deepEqual([hero.x, hero.y], [3422, 2653], 'the teleporter leads back to the graveyard');
    const zombie = s.npcs.spawn('zombie', { map: 1, x: 3410, y: 2650, z: 48 }, 0)!;
    withLuck(0.1, () => s.combat.kill(zombie, hero));
    s.clock.advance(100);
    go(hero, 3410, 2651, 48);
    s.world.itemHandled?.(
      hero,
      s.world.items.at(1, 3410, 2650).find((item) => item.itemId === 0x2006)!,
      'use',
      undefined,
    );
    assert.ok(inPack(hero, 'quest daemon bone'), 'another bone');
    go(hero, UZERAAN.x + 1, UZERAAN.y);
    give(hero, inPack(hero, 'quest daemon bone')!, uzeraan);
    assert.ok(inPack(hero, 'bank check'));
  });

  test("the quest's things stay in the top of the pack and with their owner; the horn opens a gate home, and Uzeraan recharges it for the young", async () => {
    const { s, q, uzeraan, hero, go, inPack, record, jump, give } = await haven();
    jump(hero, 'return fertile dirt');
    const dirt = q.being(hero).give('quest fertile dirt', 1)!;
    assert.ok(s.world.forbidden?.('drop', hero, record(dirt)), 'not on the ground');
    const pouch = q.being(hero).give('bag', 1)!;
    assert.ok(
      s.world.forbidden?.('put', hero, { item: record(dirt), into: record(pouch) }),
      'not in a bag within the pack',
    );
    const other = s.person(2, 'Other', 30, 30);
    assert.match(
      String(s.world.forbidden?.('put', hero, { item: record(dirt), into: other })),
      /You still need it for your quest/,
      'not to another player',
    );
    assert.equal(
      (
        s.world.services.get('quests') as unknown as {
          keepsOnDeath(who: unknown, thing: unknown): boolean;
        }
      ).keepsOnDeath(q.being(hero), dirt),
      true,
      'kept at death',
    );

    // The horn: five seconds of playing, then a gate for them alone back to the mansion.
    const horn = q.being(hero).give('uzeraan turmoil horn', 1)!;
    go(hero, 3500, 2700);
    s.scripts.use(hero, record(horn));
    assert.ok(s.clilocs(hero).includes(1049115), 'You play the horn');
    assert.equal(horn.data['charges'], 9);
    s.scripts.use(hero, record(horn));
    assert.ok(s.clilocs(hero).includes(1042144), 'This is currently in use.');
    s.clock.advance(5100);
    const gate = s.world.items
      .at(1, 3500, 2700)
      .find((item) => s.scripts.thing(item).kind === 'uzeraan turmoil horn gate');
    assert.ok(gate, 'the Sanctuary Gate');
    s.world.relocate(other, { map: 1, x: 3501, y: 2700, z: 0 });
    s.scripts.use(other, gate);
    assert.equal(other.x, 3501, 'nobody else may use it');
    s.scripts.use(hero, gate);
    assert.deepEqual([hero.x, hero.y], [3597, 2582], 'home to the mansion');

    // Recharged for the young only; it comes back either way.
    go(hero, UZERAAN.x + 1, UZERAAN.y + 1);
    give(hero, horn, uzeraan);
    assert.ok(s.clilocs(hero).includes(1114333), 'You must be young');
    assert.equal(horn.data['charges'], 9);
    q.being(hero).save('young', true);
    give(hero, horn, uzeraan);
    assert.ok(s.clilocs(hero).includes(1049384), 'I have recharged the item for you.');
    assert.equal(horn.data['charges'], 10);
    assert.ok(inPack(hero, 'uzeraan turmoil horn'), 'handed back');
  });

  test('cancelling asks in the words of a tutorial, and the quest is never offered again', async () => {
    const { q, npc, hero, go, engine } = await haven();
    const guard = npc('mansionguard');
    go(hero, guard.x + 1, guard.y);
    q.accept(hero);
    q.read(hero);
    q.choose(hero, hero, 6155);
    assert.match(
      q.layout(hero, QUEST_WINDOW.cancel),
      /1060836/,
      'This quest will give you valuable information, skills and equipment',
    );
    q.press(hero, QUEST_WINDOW.cancel, 1, [1]);
    assert.equal(q.state(hero), undefined);
    go(hero, 3605, 2600);
    go(hero, guard.x + 1, guard.y);
    assert.ok(!q.has(hero, QUEST_WINDOW.offer), 'not again');
    assert.equal(engine().canOffer(q.being(hero), 'uzeraan turmoil').restarting, true);
  });

  test('Uzeraan offers to raise a ghost who comes within four tiles', async () => {
    const { s, hero, go } = await haven();
    s.combat.kill(hero, hero);
    s.clock.advance(100);
    assert.ok(hero.dead);
    const before = hero.gumps.size;
    go(hero, UZERAAN.x + 6, UZERAAN.y);
    assert.equal(hero.gumps.size, before, 'not from further off');
    go(hero, UZERAAN.x + 3, UZERAAN.y);
    assert.equal(hero.gumps.size, before + 1, 'the resurrection window');
  });

  test("a militia fighter's body cannot be looted", async () => {
    const { s, hero, go } = await haven();
    const fighter = s.npcs.spawn('militiafighter', { map: 1, x: 3530, y: 2542, z: 0 }, 0)!;
    s.combat.kill(fighter, fighter);
    s.clock.advance(100);
    const corpse = s.world.items.at(1, 3530, 2542).find((item) => item.itemId === 0x2006)!;
    assert.ok(corpse);
    go(hero, 3531, 2542);
    assert.match(
      String(s.world.forbidden?.('use', s.world.mobiles.get(1)!, corpse)),
      /Thinking about his sacrifice/,
    );
  });
});
