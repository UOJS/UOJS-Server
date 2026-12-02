import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
  ML_CHAINS,
  ML_QUESTERS,
  ML_QUESTS,
  ML_VARIANTS,
  kindKey,
} from '../scripts/game/quests/_ml-quests.ts';
import { ML_BUTTON, ML_WINDOW, mlWorld } from './support/ml-quests.ts';

/**
 * The quests of game/quests as a whole: that what each names is there (the
 * quest after it, its chain, whom it is delivered to, what it asks for and
 * gives), that a chain ends where its list ends, and that the quests' own
 * things are called by the client's words for them.
 */

const QUESTS_DIR = join(import.meta.dirname, '..', 'scripts', 'game', 'quests');
/** The keys written out in the folder's files (a quest whose key is put together as it is read is not among them). */
const written = new Set(
  readdirSync(QUESTS_DIR)
    .filter((file) => file.endsWith('.ts'))
    .flatMap((file) =>
      [...readFileSync(join(QUESTS_DIR, file), 'utf8').matchAll(/\bkey: '([^']+)'/g)].map(
        (m) => m[1]!,
      ),
    ),
);

describe('the quests of game/quests, each against the rest', () => {
  test('a chain’s quests are in its list, each leading to the next of it, the last to none', async () => {
    await mlWorld('sa');
    const wrong: string[] = [];
    for (const def of ML_QUESTS.values()) {
      if (!written.has(def.key)) continue;
      if (def.next && !ML_QUESTS.has(def.next)) wrong.push(`${def.key}: no quest "${def.next}"`);
      if (!def.chain) {
        if (def.next) wrong.push(`${def.key}: a next quest, and no chain`);
        continue;
      }
      const list = ML_CHAINS.get(def.chain);
      const at = list?.indexOf(def.key) ?? -1;
      if (!list || at < 0) wrong.push(`${def.key}: not in the list of "${def.chain}"`);
      else if (list[at + 1] !== def.next)
        wrong.push(`${def.key}: leads to ${def.next}, its chain to ${list[at + 1]}`);
    }
    assert.deepEqual(wrong, []);
    // The three the game's own data strings on to another chain, or to a chain they are no part of.
    assert.equal(ML_QUESTS.get('iron will')?.next, undefined);
    assert.equal(ML_QUESTS.get('tuition reimbursement')?.next, undefined);
    assert.equal(ML_QUESTS.get('bound to the land')?.chain, undefined);
  });

  test('whom a delivery goes to gives quests, a giver’s quests are quests, and every thing named is a thing', async () => {
    const w = await mlWorld('sa');
    const engine = w.s.scripts.engine;
    const wrong: string[] = [];
    const thing = (key: string, what: string | number | undefined): void => {
      if (typeof what === 'string' && !engine.named(what)) wrong.push(`${key}: no thing "${what}"`);
    };
    for (const def of ML_QUESTS.values()) {
      if (!written.has(def.key)) continue;
      // What a later expansion's quest names is not there in this one.
      if (def.since && def.since !== 'ml' && def.since !== 'se' && def.since !== 'sa') continue;
      for (const o of def.objectives) {
        if (o.kind === 'deliver') {
          if (!ML_QUESTERS.has(kindKey(o.to))) wrong.push(`${def.key}: "${o.to}" is no giver`);
          thing(def.key, o.item);
        }
        if (o.kind === 'obtain')
          for (const one of typeof o.items === 'object' ? o.items : [o.items]) thing(def.key, one);
        if (o.kind === 'slay' && o.creatures.length === 0)
          wrong.push(`${def.key}: nothing to slay`);
      }
      for (const reward of def.rewards) thing(def.key, reward.item);
    }
    for (const [kind, quester] of ML_QUESTERS)
      for (const key of [...quester.quests, ...(quester.takesIn ?? [])])
        if (!ML_QUESTS.has(key) && !ML_VARIANTS.has(key))
          wrong.push(`${kind}: offers "${key}", which is no quest`);
    assert.deepEqual(wrong, []);
  });

  test('the quests’ own things are called by the client’s words for them', async () => {
    const w = await mlWorld('sa');
    const hero = w.s.person(1, 'Hero', 120, 120);
    const named = (kind: string): string | undefined => w.being(hero).pack?.add(kind, 1)?.name;
    assert.equal(named('alchemists bandage'), "Alchemist's Bandage"); // 1075452
    assert.equal(named('stolen ring'), 'A ring engraved: "Beloved Ciala"'); // 1073124
    assert.equal(named('personal letter ahie'), 'A personal letter addressed to: Ahie'); // 1073128
    assert.equal(named('map fragment'), 'Fragment of a Map'); // 1074533
    assert.equal(named('undead garg horn'), 'Undamaged Undead Gargoyle Horns'); // 1112903
    assert.equal(named('letter of introduction'), "Laifem's Letter of Introduction"); // 1113243
  });
});

describe('a quiz left unanswered', () => {
  test('Gareth asks the question again of one who comes back to him without its window', async () => {
    const w = await mlWorld();
    const made = w.s.scripts.engine.makeCreature('gareth', { map: 0, x: 121, y: 120, z: 0 }, 0);
    assert.ok(made);
    const gareth = w.s.world.mobiles.get(made.serial)!;
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.talk(hero, gareth);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.ok(w.has(hero, ML_WINDOW.question), 'the first question');
    // Gone from the game and back: no window is open.
    hero.gumps.clear();
    assert.ok(!w.has(hero, ML_WINDOW.question));
    w.talk(hero, gareth);
    assert.ok(w.has(hero, ML_WINDOW.question), 'asked again');
    assert.deepEqual(w.keys(hero), ['know thy humility']);
  });
});

describe('a quest done, its window of rewards shut', () => {
  test('what it asked for is taken once: its giver shows the rewards again, and they are given', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const giver = w.giver('pearlgiver', 121, 120);
    w.take(hero, giver);
    assert.deepEqual(w.keys(hero), ['pearls']);
    const who = w.being(hero);
    const count = (graphic: number): number =>
      who
        .pack!.contents()
        .filter((one) => one.graphic === graphic)
        .reduce((sum, one) => sum + one.amount, 0);
    const pearls = who.pack!.add(0x0f7a, 15, { apart: true });
    assert.ok(pearls);
    assert.ok(w.service().toggle(who, pearls), 'marked for the quest');
    const pearlsHad = count(0x0f7a);
    const gold = (): number => count(0x0eed);
    const had = gold();
    // Its giver takes the pearls and shows the rewards; the window is shut without taking them.
    w.talk(hero, giver);
    assert.equal(count(0x0f7a), pearlsHad - 15, 'the pearls are taken');
    w.press(hero, ML_BUTTON.close);
    assert.deepEqual(w.keys(hero), ['pearls'], 'still held');
    assert.equal(gold(), had);
    // Coming into the game again changes nothing of it.
    w.s.world.events.emit('player.enter', { serial: hero.serial, name: hero.name });
    assert.equal(w.held(hero)[0]?.objectives[0]?.progress, 15);
    // Spoken to again, the giver asks for no pearls: the rewards are shown, and given.
    w.talk(hero, giver);
    assert.ok(!w.s.clilocs(hero).includes(1074861), 'not "You do not have everything you need!"');
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    assert.equal(gold(), had + 10);
    assert.equal(count(0x0f7a), pearlsHad - 15, 'and no more pearls');
  });
});
