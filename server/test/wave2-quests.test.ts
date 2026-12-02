import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  ML_QUESTS,
  ML_VARIANT_ODDS,
  escort,
  mlQuest,
  mlQuester,
  variants,
} from '../scripts/game/quests/_ml-quests.ts';
import { ML_BUTTON, ML_WINDOW, mlWorld } from './support/ml-quests.ts';

/**
 * The quest engine's later ways (a quest that says "not yet", a death that
 * gives no awards, an escort's rewards from the log, forms of unequal odds,
 * objectives over several pages), and the quests written for it by hand
 * since: Kane's, Derek's, Sadrah's, the battered bucket, Pepta's, the void
 * crystals, Neville Brightwhistle, New Haven's escorts and the Athenaeum
 * Isle.
 */

let allowed = false;
mlQuest({
  key: 'w2 not yet',
  title: 'Not Yet',
  description: 'Wait for it.',
  uncomplete: 'Not yet, friend.',
  objectives: [{ kind: 'simple', lines: ['Do it.'] }],
  rewards: [{ name: 'thanks' }],
  canComplete: () => allowed,
});
mlQuester('w2giver', { quests: ['w2 not yet'] });
mlQuest({
  key: 'w2 lead',
  title: 'Lead Me For Pay',
  description: 'Take me to Minoc.',
  objectives: [escort('Minoc')],
  rewards: [{ item: 0x0eed, amount: 5, name: 'five gold' }],
});
mlQuester('w2escort', { quests: ['w2 lead'], escort: true });
for (const form of ['a', 'b'])
  mlQuest({
    key: `w2 form ${form}`,
    title: `Form ${form.toUpperCase()}`,
    description: 'One of two.',
    recordAs: 'w2 forms',
    objectives: [{ kind: 'simple', lines: ['Do it.'] }],
    rewards: [{ name: 'thanks' }],
  });
variants('w2 forms', ['w2 form a', 'w2 form b'], [1, 3]);
mlQuester('w2formgiver', { quests: ['w2 forms'] });

type World = Awaited<ReturnType<typeof mlWorld>>;
const TER_MUR = 5;
const BOOK_WINDOW = 0x5000 + 0x7e1;

const realRandom = Math.random;
afterEach(() => void (Math.random = realRandom));

/** A world of an era, with Trammel and Ter Mur beside Felucca. */
async function world(era: 'ml' | 'sa' | 'hs' = 'ml'): Promise<World> {
  const w = await mlWorld(era as 'ml');
  w.s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  w.s.world.maps.set(TER_MUR, {
    id: TER_MUR,
    name: 'Ter Mur',
    fileIndex: TER_MUR,
    width: 1280,
    height: 4096,
    tiles: undefined,
  });
  return w;
}
const made = (w: World, kind: string, x: number, y: number, map = 0, z = 0): Mobile => {
  const one = w.s.scripts.engine.makeCreature(kind.replaceAll(' ', ''), { map, x, y, z }, 0);
  assert.ok(one, `no "${kind}"`);
  return w.s.world.mobiles.get(one.serial)!;
};
/** A creature of a kind the tests' world has no script of: a skeleton, called that. */
const called = (w: World, kind: string, x: number, y: number, map = 0): Mobile => {
  const one = w.s.npcs.spawn('skeleton', { map, x, y, z: 0 }, 0);
  assert.ok(one);
  one.npc!.kind = kind;
  return one;
};
const pack = (w: World, m: Mobile): Thing[] => w.being(m).pack?.contents() ?? [];
const carried = (w: World, m: Mobile, kind: string): Thing | undefined =>
  pack(w, m).find((one) => one.kind?.replaceAll(' ', '') === kind.replaceAll(' ', ''));
const give = (w: World, m: Mobile, kind: string, amount = 1): Thing => {
  const thing = w.being(m).pack?.add(kind, amount, { apart: true });
  assert.ok(thing, `no "${kind}"`);
  return thing;
};
const use = (w: World, m: Mobile, thing: Thing): void =>
  void w.s.scripts.use(m, w.s.world.items.get(thing.serial) as ItemRecord);
const gold = (w: World, m: Mobile): number =>
  pack(w, m)
    .filter((one) => one.graphic === 0x0eed)
    .reduce((n, one) => n + one.amount, 0);
/** Talks to a giver of a quest done: its words, then its rewards if they are things. */
const handIn = (w: World, m: Mobile, giver: Mobile): void => {
  w.talk(m, giver);
  if (w.has(m, ML_WINDOW.quest)) w.press(m, ML_BUTTON.complete);
};

describe('the quest engine, later ways', () => {
  test('a quest that says "not yet" keeps its giver to its words for a quest not done, and is kept', async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('w2giver', 121, 120);
    allowed = false;
    w.take(hero, giver);
    w.service().progress(w.being(hero), 'w2 not yet', 0, 1);
    w.talk(hero, giver);
    assert.match(w.layout(hero), /Not yet, friend\./);
    assert.deepEqual(w.keys(hero), ['w2 not yet'], 'kept as it stands');
    const service = w.service() as unknown as {
      reward(who: unknown, key: string): boolean;
    };
    assert.equal(service.reward(w.being(hero), 'w2 not yet'), false, 'nor given where they stand');
    allowed = true;
    w.talk(hero, giver);
    assert.deepEqual(w.keys(hero), [], 'ended once it may be');
  });

  test('a death that gives no awards is no kill for a quest', async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.take(hero, w.giver('testgiver', 121, 120));
    w.kill(w.creature('gnaw', 122, 120), hero);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 1);
    const form = w.creature('gnaw', 122, 121);
    w.s.scripts.engine
      .creatures()
      .find((one) => one.serial === form.serial)!
      .setNoKillAwards(true);
    w.kill(form, hero);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 1, 'not counted');
  });

  test("an escort's rewards, their window shut, are collected from its row of the log", async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const guide = w.giver('w2escort', 121, 120);
    w.take(hero, guide);
    w.being(hero).moveTo({ x: 210, y: 110 });
    w.escorted(guide).moveTo({ x: 211, y: 110 });
    w.s.clock.advance(1100);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    const had = gold(w, hero);
    w.press(hero, ML_BUTTON.close);
    w.s.clock.advance(8000);
    assert.equal(w.escorted(guide), undefined, 'the escort is gone');
    assert.deepEqual(w.keys(hero), ['w2 lead'], 'the quest is held, done');
    w.service().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    assert.equal(gold(w, hero), had + 5);
  });

  test('forms of a quest are as likely as the quest says: the Arisen three in ten, seven in twenty twice', async () => {
    const w = await world();
    assert.deepEqual(
      [
        'the arisen, gargoyle shades',
        'the arisen, effete putrid gargoyles',
        'the arisen, effete undead gargoyles',
      ].map((key) => ML_VARIANT_ODDS.get(key)),
      [30, 35, 35],
    );
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('w2formgiver', 121, 120);
    // The second roll falls at 0.3 of the way: beyond the first form's quarter.
    const rolls = [0, 0.3];
    Math.random = () => rolls.shift() ?? 0.99;
    w.talk(hero, giver);
    Math.random = realRandom;
    assert.match(w.layout(hero), /Form B/);
  });
});

describe("Mondain's Legacy's quests written by hand", () => {
  test('Doughty Warriors: mongbats, imps and daemons for Kane, and the Sash of Might', async () => {
    const w = await world();
    assert.deepEqual(w.s.scripts.errors, []);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const kane = made(w, 'kane', 121, 120);
    assert.match(w.being(kane).name, /^Kane/);
    w.take(hero, kane);
    for (const [quest, kind] of [
      ['doughty warriors', 'mongbat'],
      ['doughty warriors 2', 'imp'],
      ['doughty warriors 3', 'daemon'],
    ] as const) {
      assert.deepEqual(w.keys(hero), [quest]);
      for (let i = 0; i < 10; i++) w.kill(called(w, kind, 122, 120), hero);
      handIn(w, hero, kane);
      if (quest !== 'doughty warriors 3') w.press(hero, ML_BUTTON.acceptQuest);
    }
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    const sash = carried(w, hero, 'sash of might');
    assert.equal(sash?.data['cliloc'], 1075412, 'Sash of Might');
    assert.equal(sash.hue, 0x481);
    // Done once.
    w.talk(hero, kane);
    assert.ok(!w.has(hero, ML_WINDOW.quest), 'not offered again');
  });

  test('The Honor of the De Boors: jewels to Derek, the bag to Jack, the shield back, and the goblet', async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const derek = made(w, 'derek merchant', 121, 120);
    const jack = made(w, 'jack loan shark', 121, 122);
    w.take(hero, derek);
    for (const gem of ['diamond', 'ruby', 'emerald'])
      for (let i = 0; i < 10; i++)
        assert.ok(w.service().toggle(w.being(hero), give(w, hero, gem)), gem);
    handIn(w, hero, derek);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['jack the villain']);
    assert.equal(carried(w, hero, 'diamond'), undefined, 'the jewels are taken');
    const bag = carried(w, hero, 'bag of jewels');
    assert.ok(bag?.questItem, 'a quest item');
    assert.equal(bag.shownHue, undefined, 'in its own colour');
    assert.equal(bag.hue, 155);
    handIn(w, hero, jack);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['saved honor']);
    assert.equal(carried(w, hero, 'bag of jewels'), undefined);
    assert.equal(carried(w, hero, 'de boor shield')?.data['cliloc'], 1075308, 'Ancestral Shield');
    handIn(w, hero, derek);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    const goblet = carried(w, hero, 'goblet of celebration');
    assert.ok(goblet);
    use(w, hero, goblet);
    assert.ok(w.s.clilocs(hero).includes(1075272), 'You drink from the goblet of celebration');
    assert.equal(w.being(hero).saved['bac'], 60);
    use(w, hero, goblet);
    assert.ok(w.s.clilocs(hero).includes(1075439), 'a day before it is full again');
  });

  test("Sadrah's refresh potions for an alchemist's satchel; the battered bucket back to Dallid", async () => {
    const w = await world();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const sadrah = made(w, 'sadrah', 121, 120);
    w.take(hero, sadrah);
    for (let i = 0; i < 10; i++)
      assert.ok(w.service().toggle(w.being(hero), give(w, hero, 'refresh potion')));
    handIn(w, hero, sadrah);
    w.press(hero, ML_BUTTON.acceptReward);
    const satchel = carried(w, hero, 'alchemists satchel');
    assert.ok(satchel);
    assert.deepEqual(
      satchel
        .contents()
        .map((one) => [one.graphic, one.amount])
        .sort(),
      [
        [0x0e9b, 1],
        [0x0f7b, 10],
      ],
    );
    assert.equal(ML_QUESTS.get('flee and fatigue')?.restartDelay, 180);

    const dallid = made(w, 'dallid', 121, 124);
    const bucket = give(w, hero, 'battered bucket');
    w.s.world.itemHandled?.(hero, w.s.world.items.get(bucket.serial)!, 'use', undefined);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['lost and found']);
    assert.equal(w.held(hero)[0]?.objectives[0]?.seconds, 600);
    handIn(w, hero, dallid);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    assert.ok(carried(w, hero, 'trinket bag'));
    assert.equal(carried(w, hero, 'battered bucket'), undefined);
  });

  test("Pepta's Satiety Cure leaves its taker hungry, ten times; her quest is of High Seas", async () => {
    const w = await world('hs');
    const hero = w.s.person(1, 'Hero', 120, 120);
    assert.equal(ML_QUESTS.get('i think i overate')?.since, 'hs');
    w.being(hero).save('hunger', 20);
    const cure = give(w, hero, 'satiety cure');
    assert.equal(cure.data['cliloc'], 1080542, "Pepta's Satiety Cure");
    use(w, hero, cure);
    assert.equal(w.being(hero).saved['hunger'], 0);
    assert.equal(cure.data['uses'], 9);
  });

  test("New Haven's escorts are led to one of its twelve doors, for 500 gold", async () => {
    const w = await world();
    const keys = [...ML_QUESTS.keys()].filter((key) => key.startsWith('new haven escort to '));
    assert.equal(keys.length, 12);
    assert.deepEqual(
      [ML_QUESTS.get(keys[0]!)?.title, ML_QUESTS.get(keys[11]!)?.title],
      [1072314, 1072325],
    );
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.s.world.relocate(hero, { map: 1, x: 3600, y: 2600, z: 0 });
    const peasant = made(w, 'new haven peasant', 3601, 2600, 1);
    assert.match(w.being(peasant).name, /the peasant$/);
    // Bound for the bank.
    w.being(peasant).data['escortTo'] = 'the New Haven Bank';
    w.take(hero, peasant);
    assert.deepEqual(w.keys(hero), ['new haven escort to the bank']);
    const had = gold(w, hero);
    w.s.world.relocate(hero, { map: 1, x: 3480, y: 2570, z: 0 });
    w.s.world.relocate(peasant, { map: 1, x: 3481, y: 2570, z: 0 });
    w.s.clock.advance(1100);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    w.press(hero, ML_BUTTON.acceptReward);
    assert.equal(gold(w, hero), had + 500);
  });
});

describe("the Queen's court and the Underworld, by hand", () => {
  test('before High Seas the security advisors have nothing; the Arisen and the rest go on', async () => {
    const w = await world('sa');
    assert.deepEqual(w.s.scripts.errors, []);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const xeninlor = made(w, 'xeninlor', 121, 120);
    w.talk(hero, xeninlor);
    assert.ok(!w.has(hero, ML_WINDOW.quest));
  });

  test('a void manifestation leaves its camp’s crystal; three of them buy the shield and the wind', async () => {
    const w = await world('hs');
    assert.deepEqual(w.s.scripts.errors, []);
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.s.world.relocate(hero, { map: TER_MUR, x: 1020, y: 224, z: 0 });
    const manifestation = called(w, 'voidmanifestation', 1021, 224, TER_MUR);
    w.kill(manifestation, hero);
    w.s.clock.advance(200);
    const crystals = (): string[] =>
      [...w.s.world.items.all()]
        .map((one) => String(one.data?.kind ?? '').replaceAll(' ', ''))
        .filter((kind) => kind.startsWith('voidcrystal'));
    assert.deepEqual(crystals(), ['voidcrystalofspiritualessence'], "the second camp's crystal");
    // Far from any camp, none.
    w.kill(called(w, 'voidmanifestation', 100, 3000, TER_MUR), hero);
    w.s.clock.advance(200);
    assert.equal(crystals().length, 1);

    w.s.world.relocate(hero, { map: 0, x: 120, y: 120, z: 0 });
    const prassel = made(w, 'prassel', 121, 120);
    w.take(hero, prassel);
    assert.deepEqual(w.keys(hero), ['gathering proof']);
    for (const kind of ['arcane', 'spiritual', 'mystical']) {
      const crystal = give(w, hero, `void crystal of ${kind} essence`);
      assert.ok(w.service().toggle(w.being(hero), crystal));
    }
    handIn(w, hero, prassel);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    const shield = carried(w, hero, 'resonant shield of vengeance human');
    const wind = carried(w, hero, 'wind of corruption human');
    assert.equal(shield?.graphic, 0x1b72);
    const properties = shield.data['properties'] as Record<string, number>;
    assert.equal(properties['reflectPhysical'], 20);
    assert.equal(properties['defendChance'], 8);
    assert.equal(
      Object.keys(properties).filter((key) => key.startsWith('resonance')).length,
      1,
      'one resonance',
    );
    assert.equal(wind?.graphic, 0x13b2);
    assert.deepEqual(wind.data['damageKinds'], { chaos: 100 });
    assert.equal(wind.data['slayer'], 'fey');
    // Done once.
    w.talk(hero, prassel);
    assert.ok(!w.has(hero, ML_WINDOW.quest));
  });

  test('Neville Brightwhistle is led to the settlers’ camp for a Talisman of Goblin Slaying', async () => {
    const w = await world('sa');
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.s.world.relocate(hero, { map: TER_MUR, x: 1150, y: 965, z: -42 });
    const neville = made(w, 'neville', 1150, 964, TER_MUR, -42);
    assert.match(w.being(neville).name, /^Neville Brightwhistle/);
    w.take(hero, neville);
    assert.deepEqual(w.keys(hero), ['the lost brightwhistle']);
    assert.equal(w.escorted(neville).masterSerial, hero.serial);
    w.s.world.relocate(hero, { map: TER_MUR, x: 1090, y: 1131, z: -42 });
    w.s.world.relocate(neville, { map: TER_MUR, x: 1090, y: 1130, z: -42 });
    w.s.clock.advance(1100);
    assert.ok(w.s.clilocs(hero).includes(1046258), 'Your quest is complete.');
    w.press(hero, ML_BUTTON.acceptReward);
    const talisman = carried(w, hero, 'talisman of goblin slaying');
    assert.equal(talisman?.data['cliloc'], 1095011, 'Talisman of Goblin Slaying');
    assert.equal((talisman.data['talisman'] as { slayer?: string }).slayer, 'goblin');
    const points = (
      w.s.world.services.get('sa-givers') as unknown as {
        spawnPoints(): { id: string; map: number; x: number; y: number }[];
      }
    ).spawnPoints();
    assert.deepEqual(
      points.filter((one) => one.id === 'sa-giver-neville').map((p) => [p.map, p.x, p.y]),
      [[TER_MUR, 1150, 964]],
    );
  });

  test('Journey to the Athenaeum Isle: its objectives over pages, a minion’s document, the Chronicle', async () => {
    const w = await world('hs');
    const hero = w.s.person(1, 'Hero', 120, 120);
    const zhah = made(w, 'queen zhah', 121, 120);
    w.take(hero, zhah);
    assert.deepEqual(w.keys(hero), ['journey to the athenaeum isle']);
    // Held, its eleven objectives do not fit one page.
    w.service().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    w.press(hero, ML_BUTTON.next);
    const layout = w.layout(hero);
    assert.match(layout, /\{ page 1 \}/);
    assert.match(layout, /\{ page 3 \}/);
    assert.doesNotMatch(layout, /\{ page 4 \}/);
    assert.match(layout, /Gargish Document - In Memory/);
    w.press(hero, ML_BUTTON.closeQuest);
    w.press(hero, ML_BUTTON.close);
    // One minion in two has a document.
    Math.random = () => 0;
    for (let i = 0; i < 10; i++) w.kill(called(w, 'minionofscelestus', 122, 120), hero);
    Math.random = realRandom;
    const rites = [...w.s.world.items.all()].filter(
      (one) => one.data?.kind?.replaceAll(' ', '') === 'gargishdocchallengerite',
    );
    assert.equal(rites.length, 10);
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 10);
    const documents = [...ML_QUESTS.get('journey to the athenaeum isle')!.objectives].slice(1);
    assert.equal(documents.length, 10);
    for (const o of documents) {
      assert.equal(o.kind, 'obtain');
      const doc = give(w, hero, (o as { items: string }).items);
      assert.ok(w.service().toggle(w.being(hero), doc), doc.name);
    }
    // A document is read in its own window before it is handed over.
    const letter = carried(w, hero, 'gargish doc letter from the king');
    assert.ok(letter);
    handIn(w, hero, zhah);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    const chronicle = carried(w, hero, 'chronicle of the gargoyle queen i');
    assert.ok(chronicle);
    use(w, hero, chronicle);
    assert.ok(w.has(hero, BOOK_WINDOW));
    // It may be taken again.
    w.talk(hero, zhah);
    assert.ok(w.has(hero, ML_WINDOW.quest));
  });
});
