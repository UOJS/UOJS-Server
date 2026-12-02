import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { DecorationList, SpawnPoint } from '../src/world/content.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { QUEST_WINDOW, questHelpers } from './support/quests.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('se-quest-emino');

const FILE = "Malas/emino's undertaking quest.cfg";
const list = (
  type: string,
  graphic: number,
  spots: [number, number, number][],
): DecorationList => ({
  file: FILE,
  maps: [3],
  since: 'se',
  type,
  graphic,
  spots,
});
const LISTS: DecorationList[] = [
  list('GuardianBarrier', 0x3967, [
    [405, 1140, 0],
    [406, 1140, 0],
  ]),
  list('GreenNinjaQuestTeleporter', 0x51c, [[418, 804, -1]]),
  list('BlueNinjaQuestTeleporter', 0x51c, [[423, 805, -1]]),
  list('WhiteNinjaQuestTeleporter', 0x51c, [[392, 802, -1]]),
  list('EminosKatanaChest', 0xe42, [[393, 989, -15]]),
];
const point = (kind: string, x: number, y: number, z: number): SpawnPoint =>
  ({
    id: `${kind}:${x}:${y}`,
    name: 'Emino Quest',
    file: 'malas.xml',
    map: 3,
    x,
    y,
    z,
    range: 0,
    max: 1,
    minDelay: 300,
    maxDelay: 600,
    entries: [{ kind, max: 1 }],
    since: 'aos',
  }) as SpawnPoint;
const SPAWNS: SpawnPoint[] = [
  point('emino', 411, 810, -1),
  point('zoel', 388, 817, -1),
  point('hiddenfigure', 403, 1103, 0),
  point('enshroudedfigure', 403, 1094, 0),
];

interface Emino {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; people: number; things: number; spawners: number; on: number };
}

async function dojo(profession = 7) {
  const s = scene();
  s.world.maps.set(3, {
    id: 3,
    name: 'Malas',
    fileIndex: 3,
    width: 2560,
    height: 2048,
    trammelRules: true,
    tiles: undefined,
  });
  s.world.setEra('se', { by: 'a test', backup: null });
  s.world.content = {
    ...s.world.content,
    spawns: SPAWNS,
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  await s.scripts.load(null);
  s.clock.advance(100);
  const service = s.world.services.get('emino') as unknown as Emino;
  const placed = service.generate();
  s.clock.advance(2000);
  const hero = s.person(1, 'Hero', 30, 30);
  const q = questHelpers(s);
  q.being(hero).save('profession', profession);
  const go = (m: Mobile, x: number, y: number, z = 0): void => {
    s.world.relocate(m, { map: 3, x, y, z });
    s.world.arrived?.(m);
  };
  go(hero, 414, 823, -1);
  const npc = (kind: string): Mobile => {
    const found = [...s.world.mobiles.values()].find(
      (m) => m.npc && m.npc.kind.replaceAll(' ', '') === kind,
    );
    assert.ok(found, `${kind} stands`);
    return found;
  };
  const inPack = (m: Mobile, kind: string | number): Thing | undefined => {
    const look = (inside: Thing): Thing | undefined => {
      for (const thing of inside.contents()) {
        if (thing.kind === kind || thing.graphic === kind) return thing;
        const deeper = thing.contents().length > 0 ? look(thing) : undefined;
        if (deeper) return deeper;
      }
      return undefined;
    };
    return look(q.being(m).pack!);
  };
  const last = (m: Mobile) => q.state(m)?.objectives.at(-1);
  const jump = (m: Mobile, objective: string, data: Record<string, unknown> = {}) =>
    q.being(m).save('quest', {
      key: 'eminos undertaking',
      data: { sentRadar: true },
      objectives: [{ key: objective, progress: 0, done: false, read: true, data }],
      conversations: [],
    });
  /** Comes up to someone from out of their reach, as a quester's talk waits for. */
  const approach = (m: Mobile, to: Mobile): void => {
    go(m, to.x + 4, to.y, to.z);
    go(m, to.x + 1, to.y, to.z);
  };
  return { s, q, service, placed, hero, go, npc, inPack, last, jump, approach };
}

describe("Emino's Undertaking", () => {
  test('raised once; offered to a ninja entering the grounds; Emino sends them to Zoel, and Zoel into the cave', async () => {
    const { s, q, service, placed, hero, go, npc, last, approach } = await dojo();
    assert.equal(placed, 6 + 4 + 1, 'six things, four people, the henchmen');
    assert.equal(service.generate(), 0);
    assert.equal(service.status().people, 4);
    const barrier = s.world.items
      .at(3, 406, 1140)
      .find((item) => s.scripts.thing(item).kind === 'guardian barrier');
    assert.ok(barrier && s.scripts.thing(barrier).hidden, 'the barrier is unseen');

    const other = s.person(2, 'Other', 30, 30);
    q.being(other).save('profession', 6);
    go(other, 415, 815, -1);
    assert.ok(!q.has(other, QUEST_WINDOW.offer), 'a samurai is not offered it');

    go(hero, 425, 815, -1);
    assert.match(q.layout(hero, QUEST_WINDOW.offer), /1063174/);
    q.accept(hero);
    q.read(hero);
    assert.equal(last(hero)?.key, 'find emino begin');
    approach(hero, npc('emino'));
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063175/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'find zoel');
    approach(hero, npc('zoel'));
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063177/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'enter cave');
    go(hero, 406, 1142);
    s.clock.advance(600);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063180/, 'a glowing archway');
    q.read(hero);
    assert.equal(last(hero)?.key, 'sneak past guardians');

    // The barrier: not northward unless hidden; the first try says so.
    const north = () => s.world.forbidden?.('step', hero, { map: 3, x: 406, y: 1140, z: 0 });
    assert.equal(north(), '#');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063181/, "You'll need to hide");
    hero.hidden = true;
    assert.equal(north(), undefined, 'hidden, they pass');
    hero.hidden = false;
    go(hero, 406, 1139);
    assert.equal(
      s.world.forbidden?.('step', hero, { map: 3, x: 406, y: 1140, z: 0 }),
      undefined,
      'southward, anyone',
    );
    go(hero, 412, 1124);
    s.clock.advance(600);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063182/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'use teleporter');
    // On the quest, the dojo's shrine asks whether to cancel it, and does not let them on.
    assert.equal(s.world.forbidden?.('step', hero, { map: 3, x: 375, y: 802, z: 1 }), '#');
    assert.ok(q.has(hero, QUEST_WINDOW.cancel));
  });

  test('the note to Zoel, the inn, the white tile and the katana: henchmen, and a kama from Emino', async () => {
    const { s, q, hero, go, npc, inPack, last, jump, approach } = await dojo();
    jump(hero, 'use teleporter');
    const emino = npc('emino');
    approach(hero, emino);
    const note = inPack(hero, 'note for zoel');
    assert.ok(note, 'a note for Zoel');
    assert.ok(inPack(hero, 0x2791) && inPack(hero, 0x2792), 'leather ninja pants and mitts');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063184/);
    q.read(hero);
    // Lost, Emino writes another.
    note!.remove();
    approach(hero, emino);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063187/);
    const again = inPack(hero, 'note for zoel')!;
    const zoel = npc('zoel');
    approach(hero, zoel);
    lift(s.world, hero, again.serial, 1);
    drop(s.world, hero, again.serial, 0, 0, 0, zoel.serial);
    assert.equal(inPack(hero, 'note for zoel'), undefined, 'Zoel takes it');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063189/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'gain inn information');

    go(hero, 423, 805, -1);
    assert.deepEqual([hero.x, hero.y], [411, 1116], 'the blue tile leads to the inn');
    // A hidden figure speaks to whoever comes near.
    const figure = npc('hiddenfigure');
    go(hero, figure.x + 5, figure.y);
    go(hero, figure.x + 2, figure.y);
    assert.ok(s.clilocs(hero).some((n) => n === 1063191 || n === 1063192));
    go(hero, 404, 1095);
    s.clock.advance(600);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063196/);
    q.read(hero);
    approach(hero, emino);
    const bag = q
      .being(hero)
      .pack!.contents()
      .find((one) => one.graphic === 0x0e76)!;
    assert.equal(bag.contents().filter((one) => one.kind === 'lesser heal potion').length, 10);
    q.read(hero);
    assert.equal(last(hero)?.key, 'search for sword');

    go(hero, 392, 802, -1);
    assert.deepEqual([hero.x, hero.y], [411, 1085], 'the white tile leads to the hallway');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063201/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'hallway walk');
    const chest = s.world.items
      .at(3, 393, 989)
      .map((item) => s.scripts.thing(item))
      .find((thing) => thing.kind === 'eminos katana chest')!;
    go(hero, 394, 990, -15);
    // A treasure taken first: Emino will know.
    const gem = chest.contents()[0]!;
    assert.equal(lift(s.world, hero, gem.serial, 1), undefined);
    s.world.itemHandled?.(
      hero,
      s.world.items.get(gem.serial)!,
      'lift',
      s.world.items.get(chest.serial)!,
    );
    drop(s.world, hero, gem.serial, 0, 0, 0, q.being(hero).pack!.serial);
    s.scripts.use(hero, s.world.items.get(chest.serial)!);
    assert.ok(inPack(hero, 'eminos katana'), 'the katana');
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063203/);
    q.read(hero);
    go(hero, 400, 1000);
    s.clock.advance(600);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063205/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'slay henchmen');
    approach(hero, emino);
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063208/, 'Continue killing');
    for (let i = 0; i < 3; i++) {
      const one = s.npcs.spawn('henchman', { map: 3, x: hero.x + 1, y: hero.y, z: hero.z }, 0)!;
      s.combat.kill(one, hero);
      s.clock.advance(100);
    }
    assert.match(q.layout(hero, QUEST_WINDOW.conversation), /1063211/);
    q.read(hero);
    assert.equal(last(hero)?.key, 'give emino sword');
    approach(hero, emino);
    assert.equal(inPack(hero, 'eminos katana'), undefined, 'he takes the katana');
    const kama = inPack(hero, 0x27ad);
    assert.ok(kama, 'a kama');
    assert.match(
      q.layout(hero, QUEST_WINDOW.conversation),
      /1063217/,
      'lesser gifts, for the theft',
    );
    q.read(hero);
    assert.equal(q.state(hero), undefined, 'done');
  });

  test('a tile does nothing for one not on that step', async () => {
    const { s, hero, go } = await dojo();
    go(hero, 418, 804, -1);
    assert.deepEqual([hero.x, hero.y], [418, 804]);
    assert.ok(s.clilocs(hero).includes(1063198));
  });

  test("the guardians' barrier lets a creature north only with its master north of it and near; never a wild one", async () => {
    const { s, q, hero, go } = await dojo();
    const north = { map: 3, x: 406, y: 1140, z: 0 };
    const pet = s.npcs.spawn('horse', { map: 3, x: 406, y: 1141, z: 0 }, 0)!;
    const pets = s.world.services.get('pets') as unknown as {
      adopt(pet: unknown, master: unknown): void;
    };
    // Wild: it does not cross.
    assert.equal(s.world.forbidden?.('creatureStep', pet, north), 'It may not go that way.');
    pets.adopt(q.being(pet), q.being(hero));
    // Its master still south of the barrier: held.
    go(hero, 406, 1143);
    assert.equal(s.world.forbidden?.('creatureStep', pet, north), 'It may not go that way.');
    // North of it and within four tiles: through.
    go(hero, 406, 1137);
    assert.equal(s.world.forbidden?.('creatureStep', pet, north), undefined);
    // North of it but too far off: held.
    go(hero, 406, 1130);
    assert.equal(s.world.forbidden?.('creatureStep', pet, north), 'It may not go that way.');
    // Southward, always.
    s.world.relocate(pet, { map: 3, x: 406, y: 1139, z: 0 });
    assert.equal(s.world.forbidden?.('creatureStep', pet, north), undefined);
  });
});
