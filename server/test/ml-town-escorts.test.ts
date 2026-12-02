import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { ML_QUESTERS, ML_QUESTS, type MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import { ML_BUTTON, mlWorld } from './support/ml-quests.ts';

/**
 * Mondain's Legacy's town escorts and their twelve quests
 * (game/quests/town-escorts.ts), beside the townsfolk escorts of every
 * era (game/quests/escorts.ts); and the two artifacts two of its quests give
 * (game/quests/ml-quest-artifacts.ts).
 */

type World = Awaited<ReturnType<typeof mlWorld>>;

function made(w: World, kind: string, x: number, y: number): Mobile {
  const one = w.s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
  assert.ok(one, `no "${kind}"`);
  return w.s.world.mobiles.get(one.serial)!;
}
/** The six town escorts the world's spawns raise, as the server keys their kinds; the healer has its own point. */
const TOWN_KINDS = [
  'escortablemerchant',
  'escortabletownmage',
  'escortablemessenger',
  'escortableseekerofadventure',
  'escortablenoble',
  'escortablebridegroom',
];
const quests = (w: World): MlQuests => w.s.world.services.get('ml-quests') as unknown as MlQuests;
const gold = (w: World, m: Mobile): number =>
  (w.being(m).pack?.contents() ?? [])
    .filter((one) => one.graphic === 0x0eed)
    .reduce((n, one) => n + one.amount, 0);

describe("Mondain's Legacy's town escorts", () => {
  test('twelve quests, one a town; seven kinds of escort, each calling out for an escort', async () => {
    const w = await mlWorld();
    assert.deepEqual(w.s.scripts.errors, []);
    const keys = [...ML_QUESTS.keys()].filter((key) => key.startsWith('escort to '));
    assert.equal(keys.length, 12);
    const yew = ML_QUESTS.get('escort to yew')!;
    assert.deepEqual(
      [yew.title, yew.description, yew.refuse, yew.uncomplete],
      [1072275, 1072287, 1072288, 1072289],
    );
    assert.deepEqual(ML_QUESTS.get('escort to britain')?.objectives, [
      { kind: 'escort', region: 'Britain' },
    ]);
    assert.deepEqual(ML_QUESTS.get('escort to serpents hold')?.rewards, [
      { item: 0x0eed, amount: 500, name: 1062577 },
    ]);
    for (const kind of [
      'escortablemerchant',
      'escortabletownmage',
      'escortablemessenger',
      'escortableseekerofadventure',
      'escortablenoble',
      'escortablebridegroom',
      'escortablehealer',
    ]) {
      const def = ML_QUESTERS.get(kind);
      assert.ok(def?.escort, kind);
      assert.deepEqual(def.callouts, [1072301, 1072302, 1072303]);
    }
  });

  test('bound for a town not its own, it is led there and pays 500 gold; the townsfolk escorts go on as they were', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const noble = made(w, 'escortablenoble', 121, 120);
    const who = w.being(noble);
    assert.match(who.name, /the noble$/);
    assert.equal(who.data['escortable'], undefined, 'not one of the townsfolk escorts');
    // Standing in Britain it is never bound for it.
    const def = ML_QUESTERS.get('escortablenoble')!;
    for (let i = 0; i < 40; i++) {
      delete who.data['escortTo'];
      assert.notDeepEqual(def.offers!(who), ['escort to britain']);
    }
    who.data['escortTo'] = 'Minoc';
    assert.deepEqual(def.offers!(who), ['escort to minoc'], 'kept');

    w.talk(hero, noble);
    assert.match(w.layout(hero), /1072282/, 'An escort to Minoc');
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['escort to minoc']);
    assert.equal(w.escorted(noble).masterSerial, hero.serial, 'it follows');
    // Not one the townsfolk's escorting knows as its own: asked its destination, or told "I will take thee", it takes no part.
    const escorts = w.s.world.services.get('escorts') as unknown as {
      isEscort(who: unknown): boolean;
      take(escort: unknown, by: unknown): boolean;
    };
    assert.equal(escorts.isEscort(who), false);
    // Talked to on the way, it says it is not there yet.
    w.talk(hero, noble);
    assert.match(w.layout(hero), /1072296/, 'We have not yet arrived in Minoc.');

    // A townsfolk escort will not go with one who has a quest's escort already.
    const peasant = made(w, 'noble', 119, 120);
    assert.equal(w.being(peasant).data['escortable'], true);
    assert.equal(escorts.take(w.escorted(peasant), w.being(hero)), false);

    w.being(hero).moveTo({ x: 210, y: 110 });
    w.escorted(noble).moveTo({ x: 211, y: 110 });
    w.s.clock.advance(1100);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    const had = gold(w, hero);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.equal(gold(w, hero) - had, 500);
    assert.deepEqual(w.keys(hero), []);
    w.s.clock.advance(6000);
    assert.equal(w.escorted(noble), undefined, 'gone once it has arrived');
    assert.deepEqual(w.s.scripts.errors, []);
  });

  test('the escortable healer raises the virtuous and mends the young', async () => {
    const w = await mlWorld();
    const healer = made(w, 'escortablehealer', 121, 120);
    const who = w.being(healer);
    assert.match(who.name, /the wandering healer$/);
    assert.equal(who.data['healsYoung'], true);
    const young = w.s.person(1, 'Kid', 122, 120);
    w.being(young).save('young', true);
    young.hits = 5;
    w.s.clock.advance(2100);
    assert.equal(young.hits, w.being(young).hitsMax, 'mended');
    assert.ok(w.s.clilocs(young).includes(501229));
  });

  test('the world spawns them beside the townsfolk escorts in their towns, on Felucca and Trammel, from Mondain’s Legacy', async () => {
    for (const era of ['ml', 'se'] as const) {
      const w = await mlWorld(era);
      w.s.world.maps.set(1, {
        id: 1,
        name: 'Trammel',
        fileIndex: 1,
        width: 7168,
        height: 4096,
        trammelRules: true,
        tiles: undefined,
      } as never);
      const spawns = w.s.world.services.get('world-spawns') as unknown as {
        generate(): { spawners: number };
        remove(): number;
      };
      spawns.generate();
      const ours = [...w.s.world.spawners.values()].filter((one) => TOWN_KINDS.includes(one.kind));
      if (era === 'se') {
        assert.deepEqual(ours, [], 'none before Mondain’s Legacy');
        continue;
      }
      // Thirteen spots on Felucca, twelve on Trammel (its Haven is another place), a spawner at each of two of the six.
      const spots = new Set(ours.map((one) => `${one.map}:${one.x},${one.y}`));
      assert.equal(spots.size, 25);
      assert.equal(ours.length, 25);
      for (const map of [0, 1]) {
        const britain = ours.filter((one) => one.map === map && one.x === 1483 && one.y === 1760);
        assert.equal(britain.length, 1, 'beside Britain’s own town escorts');
        assert.equal(britain[0]!.count, 2);
        assert.deepEqual(
          (britain[0]!.spec?.entries ?? []).map((one) => one.kind).sort(),
          [...TOWN_KINDS].sort(),
        );
      }
      assert.ok(!ours.some((one) => one.map === 1 && one.x === 3645), 'no Ocllo on Trammel');
      assert.ok(spawns.remove() >= ours.length);
    }
  });

  test('before Mondain’s Legacy there are none', async () => {
    const w = await mlWorld('se');
    assert.equal(
      w.s.scripts.engine.makeCreature('escortablenoble', { map: 0, x: 1, y: 1, z: 0 }, 0),
      undefined,
    );
  });
});

describe("Mondain's Legacy's quest artifacts", () => {
  test('Natalie gives the Amulet of Righteousness: lightning on whom it is pointed at, a hundred times', async () => {
    const w = await mlWorld();
    assert.deepEqual(ML_QUESTS.get('guilty')?.rewards, [
      { item: 'amulet of righteousness', name: 1075313 },
    ]);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const other = w.s.person(2, 'Other', 125, 120);
    const amulet = w.being(hero).pack!.add('amulet of righteousness', 1)!;
    assert.deepEqual(
      [amulet.graphic, amulet.data['uses'], amulet.data['blessed'], amulet.label],
      [0x1f08, 100, true, 1075313],
    );
    w.s.scripts.use(hero, w.s.world.items.get(amulet.serial) as ItemRecord);
    w.s.pick(hero, other);
    assert.equal(amulet.data['uses'], 99);
    amulet.set('uses', 0);
    w.s.scripts.use(hero, w.s.world.items.get(amulet.serial) as ItemRecord);
    w.s.pick(hero, other);
    assert.ok(w.s.clilocs(hero).includes(1042544), 'This item is out of charges.');
    // Not in the pack, not used.
    const away = w.being(hero).drop('amulet of righteousness', 1)!;
    w.s.scripts.use(hero, w.s.world.items.get(away.serial) as ItemRecord);
    assert.ok(w.s.clilocs(hero).includes(1062334));
  });

  test('Unfading Memories ends with Bleach, which takes the colour from an artifact, ten times', async () => {
    const w = await mlWorld();
    assert.deepEqual(ML_QUESTS.get('unfading memories three')?.rewards, [
      { item: 'bleach', name: 1075375 },
    ]);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const pack = w.being(hero).pack!;
    const bleach = pack.add('bleach', 1)!;
    assert.deepEqual([bleach.data['uses'], bleach.label, bleach.hue], [10, 1075375, 0]);
    const dyed: Thing = pack.add('amulet of righteousness', 1)!;
    dyed.setHue(0x501);
    w.s.scripts.use(hero, w.s.world.items.get(bleach.serial) as ItemRecord);
    w.s.pick(hero, w.s.world.items.get(dyed.serial) as ItemRecord);
    assert.equal(dyed.hue, 0);
    assert.equal(bleach.data['uses'], 9);
    // Pigments are never dyed.
    const pigments = pack.add('bleach', 1)!;
    w.s.scripts.use(hero, w.s.world.items.get(bleach.serial) as ItemRecord);
    w.s.pick(hero, w.s.world.items.get(pigments.serial) as ItemRecord);
    assert.ok(w.s.clilocs(hero).includes(1042417), 'You cannot dye that.');
    void quests;
  });
});
