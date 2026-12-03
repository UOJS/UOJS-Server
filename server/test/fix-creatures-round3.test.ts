import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import plagueBeast from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast.ts';
import type { Pets } from '../scripts/game/creatures/pets.ts';
import { scene, type Scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

const GOLD = 0x0eed;

/** The whole pets service: the scene's own `pets()` is typed for what most tests ask of it. */
const pets = (s: Scene): Pets => s.world.services.get('pets') as unknown as Pets;

describe('renaming a creature: who may', () => {
  test("a creature's kind may let another rename it; others still may not, and staff are named so in the event", async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test perched bird', {
        name: 'a bird',
        bodies: [6],
        hits: [10, 10],
        damage: [1, 1],
        mayRename: (_self, by) => by.name === 'Kim',
      }),
    );
    await s.scripts.load(null);
    const bird = s.npcs.spawn('testperchedbird', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    assert.ok(bird);
    const kim = s.person(1, 'Kim', 30, 30);
    const pat = s.person(2, 'Pat', 30, 31);
    const being = (m: typeof kim): Being => s.scripts.being(m);
    pets(s).renameRequest(being(pat), { of: bird.serial, name: 'Stolen' });
    assert.equal(bird.name, 'a bird', 'one the kind does not let');
    pets(s).renameRequest(being(kim), { of: bird.serial, name: 'Polly' });
    assert.equal(bird.name, 'Polly', 'one the kind lets');
    const renamed = s.events.filter((e) => e.type === 'pet.renamed').at(-1);
    assert.equal(renamed?.data['staff'], false, 'not staff');
    const gm = s.person(3, 'GM', 31, 31);
    gm.accessLevel = 1;
    pets(s).renameRequest(being(gm), { of: bird.serial, name: 'Pretty' });
    assert.equal(bird.name, 'Pretty');
    assert.equal(s.events.filter((e) => e.type === 'pet.renamed').at(-1)?.data['staff'], true);
    // A master their own pet, as before.
    const horse = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    pets(s).adopt(s.scripts.being(horse) as Creature, being(pat));
    pets(s).renameRequest(being(pat), { of: horse.serial, name: 'Dobbin' });
    assert.equal(horse.name, 'Dobbin');
    pets(s).renameRequest(being(kim), { of: horse.serial, name: 'Mine' });
    assert.equal(horse.name, 'Dobbin', "not another's pet");
  });
});

describe('the stables', () => {
  test("what someone has in the stables says each pet's kind, over a restart", async () => {
    const s = scene();
    await s.scripts.load(null);
    const master = s.person(1, 'Master', 30, 30);
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    pets(s).adopt(s.scripts.being(horse) as Creature, s.scripts.being(master));
    pets(s).board(s.scripts.being(horse) as Creature, master);
    assert.deepEqual(
      pets(s)
        .stalled(s.scripts.being(master))
        .map((one) => one.kind),
      ['horse'],
    );
    const again = s.restart();
    await again.scripts.load(null);
    const back = again.world.mobiles.get(1) ?? again.person(1, 'Master', 30, 30);
    assert.deepEqual(
      pets(again)
        .stalled(again.scripts.being(back))
        .map((one) => one.kind),
      ['horse'],
    );
  });

  async function yard(maps: readonly MapDefinition[]) {
    const s = scene(maps);
    s.world.content = {
      ...s.world.content,
      regions: [
        ...(s.world.content.regions ?? []),
        { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[20, 20, 40, 40]] },
      ],
    } as typeof s.world.content;
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const trainer = s.npcs.spawn('animaltrainer', { map: 0, x: 30, y: 30, z: 0 }, 0)!;
    const red = s.person(1, 'Red', 31, 30);
    red.kills = 10;
    const blue = s.person(2, 'Blue', 31, 31);
    for (const who of [red, blue]) s.give(who, GOLD, 1000);
    const stables = s.world.services.get('stables') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; enabled?: boolean }[];
    };
    const menu = (who: typeof red) =>
      stables.menu(s.scripts.being(who), s.scripts.being(trainer)).map((one) => one.enabled);
    return { s, red, blue, menu };
  }

  test("off Felucca's rules a trainer turns a murderer away in a guarded town, as a banker does; an innocent is served", async () => {
    const { s, red, blue, menu } = await yard([{ ...TEST_MAPS[0]!, trammelRules: true }]);
    s.say(red, 'stable');
    assert.ok(!s.clilocs(red).includes(1042558), 'the murderer is not heard');
    assert.deepEqual(menu(red), [false], 'and Stable is greyed');
    s.say(blue, 'stable');
    assert.ok(s.clilocs(blue).includes(1042558), 'the innocent is asked which pet');
    assert.deepEqual(menu(blue), [true]);
  });

  test("on a map of Felucca's rules a trainer serves a murderer", async () => {
    const { s, red, menu } = await yard(TEST_MAPS);
    s.say(red, 'stable');
    assert.ok(s.clilocs(red).includes(1042558));
    assert.deepEqual(menu(red), [true]);
  });
});

describe("a plague beast's gland", () => {
  test("is carried from Lord Blackthorn's Revenge, as the item is made", () => {
    const line = (
      plagueBeast as unknown as { script: { loot: { item?: string; since?: string }[] } }
    ).script.loot.find((one) => one.item === 'plague beast gland');
    assert.equal(line?.since, 'lbr');
  });
});
