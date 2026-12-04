import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { loadContent } from '../src/world/content.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import type { DishBestServedCold } from '../scripts/game/features/dish-best-served-cold/index.ts';
import { QUESTS } from '../scripts/game/features/town-cryer/quests.ts';
import avenger from '../scripts/game/creatures/monsters/spiders-and-insects/terathan-avenger.ts';
import { RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * The quests of the 4 December left-out audit: the profession quests ended
 * at Mondain's Legacy (Publish 44), the Town Cryer's quests accepted with
 * their own sound, and Salis's "A Dish Best Served Cold" of High Seas
 * (Publish 69).
 */

const FELUCCA = 0;
const TRAMMEL = 1;
const MALAS = 3;
const MAPS: readonly MapDefinition[] = [
  { id: FELUCCA, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: TRAMMEL, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096, since: 'uor' },
  DEFAULT_MAPS.find((one) => one.id === MALAS)!,
];
const QUEST_WINDOW = 0x5000 + 0x6d51;
const ACCEPT = 4;
const COMPLETE = 8;
const SOUND = 0x54;
/** The cooks' list, that a recipe scroll finds what it teaches. */
const CRAFTS = loadContent(
  join(import.meta.dirname, '..', 'content'),
  createLogger('silent'),
).crafts;

async function world(era: EraKey, again?: Scene) {
  const s = again ?? scene(MAPS);
  s.world.content = { ...s.world.content, crafts: CRAFTS };
  if (s.world.era !== era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) =>
      /dish-best|ml-quests|town-cryer|dark-tides|dojo|starting-kits|quests/i.test(e.where),
    ),
    [],
  );
  s.clock.advance(2000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const ml = () => s.world.services.get('ml-quests') as unknown as MlQuests;
  const press = (m: Mobile, button: number): void => {
    const open = [...m.gumps].filter(([, g]) => g.typeId === QUEST_WINDOW).at(-1);
    assert.ok(open, `${m.name} has no quest window open`);
    answerGump(m, open[0], QUEST_WINDOW, { button, switches: [], text: new Map() });
  };
  const sounds = (m: Mobile): number[] => s.packets(m, SOUND).map((p) => p.readUInt16BE(2));
  return { s, being, ml, press, sounds };
}

describe("the profession quests end at Mondain's Legacy (Publish 44)", () => {
  const offered = async (era: EraKey, profession: number, key: string): Promise<boolean> => {
    const { s, being } = await world(era);
    const who = s.person(1, 'New', 30, 30);
    being(who).save('profession', profession);
    const quests = s.world.services.get('quests') as unknown as {
      canOffer(who: Being, key: string): { ok: boolean };
    };
    return quests.canOffer(being(who), key).ok;
  };

  test("Dark Tides is offered a necromancer in Samurai Empire, and not from Mondain's Legacy", async () => {
    assert.equal(await offered('se', 4, 'dark tides'), true);
    assert.equal(await offered('ml', 4, 'dark tides'), false);
  });

  test("Haochi's Trials and Emino's Undertaking are offered in Samurai Empire, and not from Mondain's Legacy", async () => {
    assert.equal(await offered('se', 6, 'haochis trials'), true);
    assert.equal(await offered('ml', 6, 'haochis trials'), false);
    assert.equal(await offered('se', 7, 'eminos undertaking'), true);
    assert.equal(await offered('ml', 7, 'eminos undertaking'), false);
  });

  test("a new samurai starts at Haochi's grounds in Samurai Empire; from Mondain's Legacy not on Malas", async () => {
    for (const era of ['se', 'ml'] as const) {
      const { s } = await world(era);
      const m = s.person(1, 'New', 30, 30);
      s.world.events.emit('character.created', {
        serial: m.serial,
        name: m.name,
        account: 'new',
        profession: 6,
        race: 'human',
        skills: [],
        shirtHue: 0,
        pantsHue: 0,
      });
      s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
      if (era === 'se') assert.deepEqual([m.map, m.x, m.y], [MALAS, 368, 780], era);
      else assert.notEqual(m.map, MALAS, era);
      // The profession is kept either way: it is the character's.
      assert.equal(s.scripts.being(m).saved['profession'], 6);
    }
  });
});

describe("a quest's own accept sound", () => {
  test("a Town Cryer quest and the paper's Animal Training play 0x2E8; another quest the usual 0x5B4", async () => {
    const { s, being, ml, press, sounds } = await world('ej');
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: TRAMMEL, x: 1000, y: 1000, z: 0 });
    assert.equal(ml().offer(being(hero), QUESTS.deep), true);
    press(hero, ACCEPT);
    assert.equal(sounds(hero).at(-1), 0x2e8, 'Exploring the Deep');
    assert.equal(ml().offer(being(hero), 'taming a pet'), true);
    press(hero, ACCEPT);
    assert.equal(sounds(hero).at(-1), 0x2e8, 'taming a pet');
    assert.equal(ml().offer(being(hero), 'a dish best served cold'), true);
    press(hero, ACCEPT);
    assert.equal(sounds(hero).at(-1), 0x5b4, "Salis's quest");
  });
});

describe('A Dish Best Served Cold (High Seas, Publish 69)', () => {
  const things = (s: Scene, kind: string): Thing[] =>
    [...s.world.items.all()].map((one) => s.scripts.thing(one)).filter((one) => one.kind === kind);

  test("Salis's spawners are placed on Felucca and Trammel in High Seas, kept over a restart, and none before; taken away by staff they stay away, over a restart too, until placed again", async () => {
    const sa = await world('sa');
    assert.equal(
      sa.s.world.services.get('dish-best-served-cold'),
      undefined,
      'none in Stygian Abyss',
    );
    assert.equal([...sa.s.world.spawners.values()].filter((one) => one.kind === 'salis').length, 0);
    assert.equal(
      sa.ml().offer(sa.being(sa.s.person(1, 'Early', 30, 30)), 'a dish best served cold'),
      false,
    );

    const { s } = await world('hs');
    const service = (one: Scene) =>
      one.world.services.get('dish-best-served-cold') as unknown as DishBestServedCold;
    assert.equal(service(s).placed(), true);
    const placed = [...s.world.spawners.values()].filter((one) => one.kind === 'salis');
    assert.deepEqual(placed.map((one) => one.map).sort(), [FELUCCA, TRAMMEL]);
    assert.ok(placed.every((one) => one.x === 5768 && one.y === 2610));
    assert.ok(s.events.some((e) => e.type === 'dish-best-served-cold.placed'));
    // Over a restart: the same two, no more.
    const again = await world('hs', s.restart());
    s.clock.advance(61_000);
    again.s.clock.advance(61_000);
    assert.equal(service(again.s).placed(), true);
    assert.equal(
      [...again.s.world.spawners.values()].filter((one) => one.kind === 'salis').length,
      2,
    );
    // Taken away by staff: the world does not put her back, a minute on or over a restart.
    assert.equal(service(again.s).remove(), 2);
    assert.equal(service(again.s).placed(), false);
    assert.equal(service(again.s).removed(), true);
    again.s.clock.advance(61_000);
    again.s.clock.advance(61_000);
    assert.equal(service(again.s).placed(), false, 'not put back by the minute');
    const third = await world('hs', again.s.restart());
    third.s.clock.advance(61_000);
    assert.equal(service(third.s).removed(), true, 'kept over a restart');
    assert.equal(service(third.s).placed(), false);
    assert.equal(
      [...third.s.world.spawners.values()].filter((one) => one.kind === 'salis').length,
      0,
    );
    // Placed again by staff: back, and the world keeps her again.
    assert.equal(service(third.s).place(), 2);
    assert.equal(service(third.s).removed(), false);
    third.s.clock.advance(61_000);
    assert.equal(
      [...third.s.world.spawners.values()].filter((one) => one.kind === 'salis').length,
      2,
    );
  });

  test('her quest wants the arms, the rotworm stew and five pieces of blackrock, and gives the blackrock stew recipe', async () => {
    const { s, being, ml, press } = await world('hs');
    const engine = s.scripts.engine;
    const salis = engine.makeCreature('salis', { map: TRAMMEL, x: 1001, y: 1000, z: 0 }, 0);
    assert.ok(salis, 'Salis');
    assert.match(salis.name, /^Salis/);
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: TRAMMEL, x: 1000, y: 1000, z: 0 });
    const talk = (): void => void s.scripts.usedBeing(hero, s.world.mobiles.get(salis.serial)!);
    talk();
    press(hero, ACCEPT);
    assert.ok(ml().holds(being(hero), 'a dish best served cold'));
    // Each marked for the quest, as picking it up or Toggle Quest Item does.
    for (const kind of [
      'terathan avenger arms',
      'bowl of rotworm stew',
      ...Array<string>(5).fill('small pieceof blackrock'),
    ]) {
      const got = being(hero).give(kind, 1);
      assert.ok(got, kind);
      assert.equal(ml().toggle(being(hero), got), true, `${kind} is wanted`);
    }
    talk();
    press(hero, COMPLETE);
    assert.equal(ml().holds(being(hero), 'a dish best served cold'), false, 'done');
    assert.ok(s.clilocs(hero).includes(1074360), 'You receive a reward');
    const scroll = things(s, 'recipe scroll').find((one) => one.data['recipe'] === 604);
    assert.ok(scroll, 'the recipe scroll of the blackrock stew');
    assert.equal(things(s, 'terathan avenger arms').length, 0, 'the arms taken');
    // Done once: she offers it no more.
    assert.equal(ml().offer(being(hero), 'a dish best served cold'), false);
    // Read by a cook, the scroll teaches the stew.
    being(hero).setSkill('Cooking', 100);
    s.scripts.use(hero, s.world.items.get(scroll.serial)!);
    assert.equal(s.clilocs(hero).at(-1), 1073451, 'You have learned a new recipe');
    assert.equal(RECIPE_SCROLLS.get(604)?.since, 'hs');
    assert.equal(RECIPE_SCROLLS.get(604)?.cliloc, 1115752);
  });

  test('the blackrock stew is not to be eaten; one avenger in four carries its arms, from High Seas', async () => {
    const { s, being } = await world('hs');
    const who = s.person(1, 'Cook', 30, 30);
    const stew = being(who).give('bowl of blackrock stew', 1)!;
    assert.equal(stew.hue, 1954);
    s.scripts.use(who, s.world.items.get(stew.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1115751, 'smells horrible');
    assert.ok(s.world.items.get(stew.serial), 'not eaten');
    const arms = avenger.script.loot?.find(
      (one) => typeof one === 'object' && 'item' in one && one.item === 'terathan avenger arms',
    ) as { chance?: number; since?: EraKey } | undefined;
    assert.deepEqual([arms?.chance, arms?.since], [0.25, 'hs']);
    // A cook's to make once the recipe is learnt, from High Seas; before it there is no such thing.
    const cooking = (one: Scene): (number | undefined)[] =>
      (
        one.world.services.get('crafting') as unknown as {
          recipes(trade: string): readonly { recipe?: number }[];
        }
      )
        .recipes('Cooking')
        .map((r) => r.recipe);
    assert.ok(cooking(s).includes(604), 'High Seas');
    const sa = await world('sa');
    assert.equal(cooking(sa.s).includes(604), false, 'Stygian Abyss');
    assert.ok(cooking(sa.s).includes(500), "Stygian Abyss's rotworm stew");
    assert.equal(
      sa.being(sa.s.person(1, 'Cook', 30, 30)).give('bowl of blackrock stew', 1),
      undefined,
    );
  });
});
