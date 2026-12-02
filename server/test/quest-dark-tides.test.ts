import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { DecorationList } from '../src/world/content.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { QUEST_WINDOW, questHelpers } from './support/quests.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('quest-dark-tides');

/** The quest's own things, as ServUO's decoration file for it lists them. */
const FILE = 'Malas/dark tides quest.cfg';
const LISTS: DecorationList[] = [
  {
    file: FILE,
    maps: [3],
    type: 'DarkTidesTeleporter',
    graphic: 0x1822,
    spots: [
      [2105, 1307, -50],
      [2018, 1226, -90],
      [1068, 458, -90],
    ],
  },
  {
    file: FILE,
    maps: [3],
    type: 'MaabusCoffin',
    graphic: 0,
    params: { SpawnLocation: '(2024, 1224, -90)' },
    spots: [[2023, 1223, -83]],
  },
  {
    file: FILE,
    maps: [3],
    type: 'CrystalCaveBarrier',
    graphic: 0x3967,
    spots: [
      [1193, 512, -90],
      [1194, 512, -90],
      [1195, 512, -90],
      [1196, 512, -90],
      [1197, 512, -90],
    ],
  },
  { file: FILE, maps: [3], type: 'KronusScrollBox', graphic: 0xe80, spots: [[1185, 451, -90]] },
  {
    file: FILE,
    maps: [3],
    type: 'VaultOfSecretsBarrier',
    graphic: 0x49e,
    spots: [
      [1073, 450, -90],
      [1073, 451, -90],
      [1073, 452, -90],
      [1078, 450, -90],
      [1078, 451, -90],
      [1078, 452, -90],
    ],
  },
];

interface DarkTides {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; things: number; players: number; paladins: number };
  animateCoffin(caster: Being, piece: Thing): void;
}

/** The objectives of the quest in order, for starting a test part way along. */
const CHAIN = [
  'find maabus tomb',
  'find maabus corpse',
  'animate maabus corpse',
  'find crystal cave',
  'find mardoth about vault',
  'find city of light',
  'find vault of secrets',
  'fetch abraxus scroll',
  'retrieve abraxus scroll',
  'read abraxus scroll',
  'return to crystal cave',
  'speak cave password',
  'find calling scroll',
  'find mardoth about kronus',
  'find well of tears',
  'use calling scroll',
];

/** Malas open in Age of Shadows, the quest's things placed, Mardoth in his tower and Horus at the cave, and a necromancer. */
async function darkTides() {
  const s = scene();
  s.world.maps.set(3, {
    id: 3,
    name: 'Malas',
    fileIndex: 3,
    width: 2560,
    height: 2048,
    trammelRules: true,
    since: 'aos',
    tiles: undefined,
  });
  s.world.setEra('aos', { by: 'a test', backup: null });
  // The quest's people are their scripts'; the creatures of the bestiary, which a test's world leaves out, stand in as skeletons.
  const kinds = ['summonedpaladin', 'skitteringhopper', 'hordeminionfamiliar'];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const service = s.world.services.get('dark-tides') as unknown as DarkTides;
  const placed = service.generate();
  const mardoth = s.npcs.spawn('mardoth', { map: 3, x: 2110, y: 1306, z: -50 }, 0)!;
  const horus = s.npcs.spawn('horus', { map: 3, x: 1192, y: 513, z: -90 }, 0)!;
  const necro = s.person(1, 'Necro', 30, 30, { 49: 100, 32: 100 });
  const q = questHelpers(s);
  // They stand where the tests look for them.
  q.being(mardoth).setFrozen(true);
  q.being(horus).setFrozen(true);
  q.being(necro).save('profession', 4);
  /** Puts someone on a tile, as a step there would: whatever lies there, and whoever stands near, is told. */
  const go = (m: Mobile, x: number, y: number, z = -90): void => {
    s.world.relocate(m, { map: 3, x, y, z });
    s.world.arrived?.(m);
  };
  go(necro, 2120, 1306, -50);
  const things = (x: number, y: number, kind?: string): Thing[] =>
    s.world.items
      .at(3, x, y)
      .map((item) => s.scripts.thing(item))
      .filter((thing) => !kind || thing.kind === kind);
  const inPack = (m: Mobile, kind: string): Thing | undefined => {
    const look = (inside: Thing): Thing | undefined => {
      for (const thing of inside.contents()) {
        if (thing.kind === kind) return thing;
        const deeper = thing.isContainer ? look(thing) : undefined;
        if (deeper) return deeper;
      }
      return undefined;
    };
    return look(q.being(m).pack!);
  };
  /** Starts the quest part way along: every objective before the one named done, that one just given. */
  const jump = (m: Mobile, objective: string, data: Record<string, unknown> = {}): void => {
    const upTo = CHAIN.indexOf(objective);
    assert.ok(upTo >= 0);
    q.being(m).save('quest', {
      key: 'dark tides',
      data: {},
      objectives: CHAIN.slice(0, upTo + 1).map((key, i) => ({
        key,
        progress: i < upTo ? 1 : 0,
        done: i < upTo,
        read: true,
        data: i === upTo ? data : {},
      })),
      conversations: [],
    });
  };
  const objectives = (m: Mobile): string[] => q.state(m)?.objectives.map((o) => o.key) ?? [];
  const last = (m: Mobile) => q.state(m)?.objectives.at(-1);
  const put = (from: Mobile, item: ItemRecord, into: number): void => {
    lift(s.world, from, item.serial, item.amount);
    drop(s.world, from, item.serial, 40, 40, 0, into);
  };
  return {
    s,
    q,
    service,
    placed,
    mardoth,
    horus,
    necro,
    go,
    things,
    inPack,
    jump,
    objectives,
    last,
    put,
  };
}

describe('Dark Tides', () => {
  test('placed from its decoration file, once; offered by Mardoth to necromancers only', async () => {
    const { s, q, service, placed, mardoth, necro, go } = await darkTides();
    assert.equal(
      placed,
      3 + 7 + 5 + 1 + 6,
      'three teleporters, the seven pieces of the coffin, five barriers, the box, six unseen barriers',
    );
    assert.equal(service.generate(), 0, 'nothing is placed twice');
    assert.equal(service.status().things, placed);

    // A warrior is not offered it: no Talk on Mardoth's menu, nothing on coming near.
    const warrior = s.person(2, 'Warrior', 30, 30);
    q.being(warrior).save('profession', 1);
    go(warrior, 2112, 1306, -50);
    assert.ok(!q.has(warrior, QUEST_WINDOW.offer));
    assert.deepEqual(
      q
        .quests()
        .menu(q.being(warrior), q.being(mardoth))
        .map((one) => one.cliloc),
      [],
    );

    // A necromancer who comes within three tiles is offered it.
    go(necro, 2112, 1306, -50);
    assert.ok(q.has(necro, QUEST_WINDOW.offer));
    assert.match(q.layout(necro, QUEST_WINDOW.offer), /1060094/);
    q.decline(necro);
    assert.equal(q.state(necro), undefined);
    q.choose(necro, mardoth, 6146);
    q.accept(necro);
    assert.equal(q.state(necro)?.key, 'dark tides');
    assert.match(
      q.layout(necro, QUEST_WINDOW.conversation),
      /1049092/,
      'Important Quest Information',
    );
    q.read(necro);
    const horn = q
      .being(necro)
      .pack!.contents()
      .find((one) => one.graphic === 0x0e76)
      ?.contents()
      .find((one) => one.kind === 'dark tides horn');
    assert.ok(horn, 'a bag with the Horn of Retreat');
    assert.equal(horn.data['charges'], 10);
    assert.match(
      q.layout(necro, QUEST_WINDOW.conversation),
      /1060099/,
      'Excellent choice, young apprentice of evil!',
    );
    assert.match(
      q.layout(necro, QUEST_WINDOW.info),
      /xmfhtmlgumpcolor 25 65 110 20 1026153/,
      'the teleporter, the horn and the bag pictured',
    );
    q.read(necro);
    assert.deepEqual(
      q.state(necro)?.objectives.map((o) => o.key),
      ['find maabus tomb'],
    );
    // No talk until he is wanted.
    assert.deepEqual(
      q
        .quests()
        .menu(q.being(necro), q.being(mardoth))
        .map((one) => one.cliloc),
      [],
    );
  });

  test('the teleporter leads to the tomb; the coffin, raised with Animate Dead, wakes Maabus, who lies down again', async () => {
    const { s, q, necro, go, things, jump, objectives, last } = await darkTides();
    go(necro, 2105, 1307, -50);
    assert.ok(s.clilocs(necro).includes(500309), 'Nothing Happens, off the quest');
    go(necro, 2106, 1307, -50);
    jump(necro, 'find maabus tomb');
    go(necro, 2105, 1307, -50);
    assert.deepEqual([necro.map, necro.x, necro.y], [3, 2038, 1263]);
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1061692/, 'the radar map explained');
    go(necro, 2024, 1241);
    s.clock.advance(600);
    assert.equal(last(necro)?.key, 'find maabus corpse');
    go(necro, 2024, 1225);
    s.clock.advance(600);
    assert.equal(last(necro)?.key, 'animate maabus corpse');

    const piece = things(2023, 1223, 'maabus coffin component')[0]!;
    assert.equal(piece.graphic, 0x1d4e, 'full');
    assert.ok(q.being(necro).cast('Animate Dead', { at: piece, free: true }));
    s.clock.advance(2500);
    assert.equal(piece.graphic, 0x1c2a, 'empty: Maabus has risen');
    const maabus = s.world.mobilesInRange(3, 2024, 1224, 2).find((m) => m.npc?.kind === 'maabus');
    assert.ok(maabus, 'Maabus stands by his coffin');
    assert.equal(s.scripts.being(maabus).passing, true, 'awake a moment, and not saved');
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060103/, 'YOU INFIDEL!');
    q.read(necro);
    assert.equal(last(necro)?.key, 'find crystal cave');
    s.clock.advance(10_500);
    assert.equal(piece.graphic, 0x1d4e, 'full again');
    assert.ok(
      !s.world.mobilesInRange(3, 2024, 1224, 4).some((m) => m.npc?.kind === 'maabus'),
      'he is gone',
    );
    assert.deepEqual(objectives(necro).slice(0, 4), CHAIN.slice(0, 4));
  });

  test("Horus at the cave sends them to Mardoth, who sends them to the City of Light; the vault's barrier keeps necromancers out", async () => {
    const { s, q, mardoth, necro, go, jump, last } = await darkTides();
    jump(necro, 'find crystal cave');
    go(necro, 2018, 1226);
    assert.deepEqual([necro.x, necro.y], [1194, 521], "the tomb's teleporter leads to the cave");
    go(necro, 1192, 516);
    assert.match(
      q.layout(necro, QUEST_WINDOW.conversation),
      /1060105/,
      'Horus, blind, asks for the password',
    );
    q.read(necro);
    assert.equal(last(necro)?.key, 'find mardoth about vault');
    go(necro, 2112, 1306, -50);
    assert.match(
      q.layout(necro, QUEST_WINDOW.conversation),
      /1060107/,
      'Mardoth tells of the familiar',
    );
    q.read(necro);
    assert.equal(last(necro)?.key, 'find city of light');
    go(necro, 2105, 1307, -50);
    assert.deepEqual([necro.x, necro.y], [1091, 519], 'to the City of Light');
    go(necro, 1080, 519);
    s.clock.advance(600);
    assert.equal(last(necro)?.key, 'find vault of secrets');
    assert.match(
      String(s.world.forbidden?.('step', necro, { map: 3, x: 1073, y: 451, z: -90 })),
      /The wicked may not enter!/,
    );
    const paladin = s.person(3, 'Paladin', 30, 30);
    q.being(paladin).save('profession', 5);
    s.world.relocate(paladin, { map: 3, x: 1072, y: 451, z: -90 });
    assert.equal(
      s.world.forbidden?.('step', paladin, { map: 3, x: 1073, y: 451, z: -90 }),
      undefined,
      'anyone else may pass',
    );
    go(necro, 1072, 455);
    s.clock.advance(600);
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060110/, 'the Vault of Secrets');
    q.read(necro);
    assert.equal(last(necro)?.key, 'fetch abraxus scroll');
    // Mardoth has nothing more to say for now, asked from his menu.
    q.choose(necro, mardoth, 6146);
    assert.ok(s.clilocs(necro).includes(1061821));
  });

  test('the horde minion fetches the Scroll of Abraxus; taken from its pack and read, it gives the password', async () => {
    const { s, q, necro, go, inPack, jump, last, put } = await darkTides();
    jump(necro, 'fetch abraxus scroll');
    go(necro, 1074, 453);
    const minion = s.npcs.spawn('hordeminionfamiliar', { map: 3, x: 1074, y: 454, z: -90 }, 0)!;
    s.pets().adopt(s.scripts.being(minion) as Creature, q.being(necro));
    s.clock.advance(600);
    assert.ok(
      s.clilocs(necro).includes(1060113),
      'You instinctively will your familiar to fetch the scroll for you.',
    );
    // Wherever its steps take it, it comes to where the scroll lies.
    s.world.relocate(minion, { map: 3, x: 1076, y: 450, z: -89 });
    s.clock.advance(400);
    assert.equal(last(necro)?.key, 'retrieve abraxus scroll');
    const minionPack = q.being(minion).pack!;
    const scroll = minionPack.contents().find((one) => one.kind === 'scroll of abraxus');
    assert.ok(scroll, 'in its pack');
    // It comes back to its master, who opens its pack.
    go(necro, 1076, 451);
    put(necro, s.world.items.get(scroll.serial)!, q.being(necro).pack!.serial);
    s.clock.advance(600);
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060114/);
    q.read(necro);
    assert.equal(last(necro)?.key, 'read abraxus scroll');
    // A quest item: not to be put down while it is needed.
    assert.ok(s.world.forbidden?.('drop', necro, s.world.items.get(scroll.serial)!));
    s.scripts.use(necro, s.world.items.get(inPack(necro, 'scroll of abraxus')!.serial)!);
    assert.match(q.layout(necro, 0x505a), /1060116/, "the paladins' note, with the word");
    assert.equal(last(necro)?.key, 'return to crystal cave');
  });

  test('Horus lets them through the barrier for the password; the box gives the Calling of Kronus; five vermin earn his reward', async () => {
    const { s, q, horus, necro, go, inPack, jump, last, objectives } = await darkTides();
    jump(necro, 'return to crystal cave');
    go(necro, 1192, 520);
    go(necro, 1192, 515);
    assert.equal(last(necro)?.key, 'speak cave password');
    const barrier = { map: 3, x: 1194, y: 512, z: -90 };
    assert.match(
      String(s.world.forbidden?.('step', necro, barrier)),
      /Without the permission of the guardian Horus/,
    );
    q.choose(necro, horus, 6193);
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060118/, 'Very well Paladin');
    q.read(necro);
    assert.equal(last(necro)?.key, 'find calling scroll');
    assert.equal(s.world.forbidden?.('step', necro, barrier), undefined);
    assert.ok(s.clilocs(necro).includes(1060648), "With Horus' permission");
    // Spoken again, it can no longer be chosen.
    const entry = q
      .quests()
      .menu(q.being(necro), q.being(horus))
      .find((one) => one.cliloc === 6193);
    assert.ok(entry && entry.range < 0);

    // The vermin: the first dead brings the lesson on healing, the fifth Horus's errand done.
    for (let i = 0; i < 5; i++) {
      const hopper = s.npcs.spawn('skitteringhopper', { map: 3, x: 1190, y: 470, z: -90 }, 0)!;
      s.combat.kill(hopper, necro);
      if (i === 0) assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1061610/);
    }
    assert.equal(last(necro)?.key, 'find horus about reward');

    go(necro, 1185, 452);
    const box = s.world.items
      .at(3, 1185, 451)
      .find((item) => s.scripts.thing(item).kind === 'kronus scroll box')!;
    assert.equal(
      s.scripts
        .thing(box)
        .contents()
        .reduce((n, one) => n + one.amount, 0),
      40,
      'forty scrolls of necromancy',
    );
    s.scripts.use(necro, box);
    assert.ok(s.clilocs(necro).includes(1060120), 'You rummage through the scrolls...');
    const kronus = inPack(necro, 'kronus scroll');
    assert.ok(kronus);
    assert.ok(objectives(necro).includes('find mardoth about kronus'));
    assert.ok(
      s.world.forbidden?.('drop', necro, s.world.items.get(kronus.serial)!),
      'the Calling of Kronus stays in the pack',
    );

    // On the way out, Horus rewards the vermin's killing.
    go(necro, 1192, 518);
    go(necro, 1192, 515);
    const bag = q
      .being(necro)
      .pack!.contents()
      .filter((one) => one.graphic === 0x0e76)
      .at(-1)!;
    assert.equal(bag.contents().find((one) => one.graphic === 0x0eed)?.amount, 500);
    const bracelet = bag.contents().find((one) => one.graphic === 0x1086);
    assert.ok(bracelet, 'a gold bracelet');
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060717/);
  });

  test('without the Calling of Kronus Mardoth sends them back, and the box gives another', async () => {
    const { s, q, necro, go, inPack, jump, last } = await darkTides();
    jump(necro, 'find mardoth about kronus');
    go(necro, 2112, 1306, -50);
    assert.match(
      q.layout(necro, QUEST_WINDOW.conversation),
      /1062058/,
      'You return without the scroll of Calling?',
    );
    assert.equal(last(necro)?.key, 'find mardoth about kronus');
    go(necro, 2105, 1307, -50);
    assert.deepEqual([necro.x, necro.y], [1194, 521], 'the teleporter leads back to the cave');
    go(necro, 1185, 452);
    s.scripts.use(
      necro,
      s.world.items
        .at(3, 1185, 451)
        .find((item) => s.scripts.thing(item).kind === 'kronus scroll box')!,
    );
    assert.ok(inPack(necro, 'kronus scroll'));
    go(necro, 2112, 1306, -50);
    assert.match(
      q.layout(necro, QUEST_WINDOW.conversation),
      /1060121/,
      'You have returned with the scroll!',
    );
    q.read(necro);
    assert.equal(last(necro)?.key, 'find well of tears');
  });

  test('the Calling at the Well of Tears brings the paladin; his death sends them to Mardoth, whose reward is cashed at the bank', async () => {
    const { s, q, necro, go, inPack, jump, last } = await darkTides();
    jump(necro, 'find well of tears');
    const scroll = q.being(necro).give('kronus scroll', 1)!;
    s.scripts.use(necro, s.world.items.get(scroll.serial)!);
    assert.ok(s.clilocs(necro).includes(1060152), 'not at the well yet');
    go(necro, 2085, 1350);
    s.clock.advance(600);
    assert.equal(last(necro)?.key, 'use calling scroll');
    s.scripts.use(necro, s.world.items.get(scroll.serial)!);
    assert.equal(inPack(necro, 'kronus scroll'), undefined, 'the scroll is spent');
    s.clock.advance(100);
    assert.ok(q.being(necro).frozen, 'held for the rite');
    s.clock.advance(5500);
    assert.ok(!q.being(necro).frozen);
    s.clock.advance(4100);
    const paladin = s.world
      .mobilesInRange(3, 2091, 1348, 0)
      .find((m) => m.npc?.kind === 'summonedpaladin');
    assert.ok(paladin, 'the paladin comes through the gate');
    assert.equal(
      s.scripts.being(paladin).passing,
      true,
      'called for the rite alone, and not saved',
    );
    assert.ok(
      s.world.items.at(3, 2091, 1348).some((item) => item.itemId === 0x0f6c),
      'a moongate',
    );
    s.clock.advance(2100);
    assert.ok(s.clilocs(necro).includes(1060122), 'STOP WICKED ONE!');
    s.clock.advance(3100);
    assert.ok(s.clilocs(necro).includes(1060123));
    // He follows them wherever they go.
    go(necro, 2110, 1306, -50);
    s.clock.advance(600);
    assert.ok(s.clilocs(necro).includes(1060140), 'You cannot escape me, knave of evil!');
    assert.ok(Math.abs(paladin.x - necro.x) <= 1 && Math.abs(paladin.y - necro.y) <= 1);
    s.combat.kill(paladin, necro);
    assert.equal(last(necro)?.key, 'find mardoth end');
    assert.equal(last(necro)?.data['victory'], true);
    q.quests().questButton(q.being(necro));
    assert.match(q.layout(necro, QUEST_WINDOW.log), /1060131/, 'Victory!');

    go(necro, 2120, 1306, -50);
    go(necro, 2112, 1306, -50);
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060133/);
    const bag = q
      .being(necro)
      .pack!.contents()
      .filter((one) => one.graphic === 0x0e76)
      .at(-1)!;
    const weapon = bag.contents().find((one) => one.graphic === 0x26bb);
    assert.ok(weapon, 'a bone harvester');
    assert.ok(weapon.data['slayer'], 'a slayer');
    assert.ok(
      // Whatever it was given: properties, skill bonuses, resistances, harm of another kind, or a slayer beside the orcs'.
      ['properties', 'skillBonuses', 'resists', 'damageKinds']
        .map(
          (key) =>
            Object.keys((weapon.data[key] as Record<string, unknown> | undefined) ?? {}).length,
        )
        .reduce((sum, n) => sum + n, 0) +
        (weapon.data['slayer'] !== 'orc slaying' ? 1 : 0) >=
        1,
      'with magic of its own',
    );
    assert.deepEqual(
      [0x0f8a, 0x0f8e, 0x0f78, 0x0f7d, 0x0f8f].map(
        (g) => bag.contents().find((one) => one.graphic === g)?.amount,
      ),
      [20, 20, 25, 20, 20],
    );
    assert.ok(bag.contents().some((one) => one.kind === 'enchanted sextant'));
    const check = bag.contents().find((one) => one.kind === 'bank check')!;
    assert.equal(check.data['worth'], 2000);
    q.read(necro);
    assert.equal(last(necro)?.key, 'find bank');
    go(necro, 2048, 1347, -84);
    s.clock.advance(600);
    assert.equal(last(necro)?.key, 'cash bank check');
    const bank = q.being(necro).bankBox;
    // Put in the bank box, opened at the bank.
    bank.engine.openBank(q.being(necro));
    check.putIn(bank);
    s.scripts.use(necro, s.world.items.get(check.serial)!);
    assert.match(q.layout(necro, QUEST_WINDOW.conversation), /1060137/, 'the banker welcomes them');
    q.read(necro);
    assert.equal(q.state(necro), undefined, 'the quest is done');
    assert.equal(
      q.quests().offer(q.being(necro), 'dark tides'),
      false,
      'and is never offered again',
    );
  });

  test('slain by the paladin, the rite is still done; he leaves', async () => {
    const { s, necro, go, jump, last } = await darkTides();
    jump(necro, 'use calling scroll');
    go(necro, 2085, 1350);
    const scroll = s.scripts.being(necro).give('kronus scroll', 1)!;
    s.scripts.use(necro, s.world.items.get(scroll.serial)!);
    s.clock.advance(15_500);
    const paladin = s.world
      .mobilesInRange(3, 2091, 1348, 12)
      .find((m) => m.npc?.kind === 'summonedpaladin')!;
    assert.ok(paladin);
    s.combat.kill(necro, paladin);
    s.clock.advance(600);
    assert.equal(last(necro)?.key, 'find mardoth end');
    assert.equal(last(necro)?.data['victory'], false);
    assert.ok(s.clilocs(necro).includes(1060139), 'You have made my work easy for me');
    s.clock.advance(5500);
    assert.ok(!s.world.mobiles.has(paladin.serial), 'he is gone');
  });

  test('the Horn of Retreat opens a gate to the tower for whoever played it; Mardoth recharges it', async () => {
    const { s, q, mardoth, necro, go, jump } = await darkTides();
    jump(necro, 'find crystal cave');
    go(necro, 1194, 521);
    const horn = q.being(necro).give('dark tides horn', 1)!;
    s.scripts.use(necro, s.world.items.get(horn.serial)!);
    assert.ok(s.clilocs(necro).includes(1049115), 'a sense of peace');
    assert.equal(horn.data['charges'], 9);
    s.scripts.use(necro, s.world.items.get(horn.serial)!);
    assert.ok(s.clilocs(necro).includes(1042144), 'in use');
    s.clock.advance(5100);
    const gate = s.world.items.at(3, 1194, 521).find((item) => item.itemId === 0x0f6c);
    assert.ok(gate, 'the Sanctuary Gate');
    assert.ok(s.clilocs(necro).includes(1049102));
    go(necro, 1194, 521);
    assert.deepEqual([necro.x, necro.y], [2103, 1319], "through it to Mardoth's tower");
    go(necro, 2108, 1306, -50);
    const record = s.world.items.get(horn.serial)!;
    lift(s.world, necro, record.serial, 1);
    drop(s.world, necro, record.serial, 0, 0, 0, mardoth.serial);
    assert.ok(s.clilocs(necro).includes(1049384), 'I have recharged the item for you.');
    assert.equal(horn.data['charges'], 10);
    assert.ok(horn.isWithin(q.being(necro).pack!), 'handed back');
    // From Stygian Abyss only the young have it recharged; it is handed back all the same.
    s.world.setEra('sa', { by: 'a test', backup: null });
    lift(s.world, necro, record.serial, 1);
    drop(s.world, necro, record.serial, 0, 0, 0, mardoth.serial);
    assert.ok(s.clilocs(necro).includes(1114333), 'You must be young to have this item recharged.');
    assert.ok(horn.isWithin(q.being(necro).pack!));
    s.world.setEra('aos', { by: 'a test', backup: null });
    // Off the quest the horn does nothing.
    q.being(necro).save('quest', undefined);
    s.scripts.use(necro, record);
    assert.ok(s.clilocs(necro).includes(500309));
  });

  test('Mardoth offers life to a ghost who comes near', async () => {
    const { s, necro, go } = await darkTides();
    s.combat.kill(necro, necro);
    assert.ok(necro.dead);
    go(necro, 2112, 1306, -50);
    assert.ok([...necro.gumps.values()].length > 0, 'the resurrection window');
  });

  test('cancelled, it may never be taken again; staff take the things away', async () => {
    const { s, q, service, mardoth, necro, go, placed } = await darkTides();
    q.choose(necro, mardoth, 6146);
    q.accept(necro);
    q.choose(necro, necro, 6155);
    assert.match(q.layout(necro, QUEST_WINDOW.cancel), /1060836/, 'a quest that teaches the game');
    q.press(necro, QUEST_WINDOW.cancel, 1, [1]);
    assert.equal(q.state(necro), undefined);
    go(necro, 2120, 1306, -50);
    go(necro, 2112, 1306, -50);
    assert.ok(!q.has(necro, QUEST_WINDOW.offer), 'not offered again');
    assert.equal(service.remove(), placed);
    assert.equal(service.status().raised, false);
    assert.equal(s.world.items.at(3, 1185, 451).length, 0);
  });
});
