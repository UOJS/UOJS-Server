import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { COLLECTION } from '../scripts/game/features/collections/_data.ts';
import type { MlQuests } from '../scripts/game/quests/_ml-quests.ts';
import { ML_BUTTON, ML_WINDOW, mlWorld } from './support/ml-quests.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ml-humility');

// Held to a golden: what is rolled is rolled alike on every run.
const realRandom = Math.random;
beforeEach(() => {
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
});
afterEach(() => void (Math.random = realRandom));

/**
 * The Cloak of Humility (game/quests/cloak-of-humility.ts): Gareth's
 * questions, the three community services, the humble citizens' chain, the
 * gold shield and the Shrine of Humility.
 */

const COLLECTION_WINDOW = 0x5000 + 0x6e10;
const CONFIRM_WINDOW = 0x5000 + 0x6e11;
const INFO_WINDOW = 0x5000 + 0x6e20;
const ASK_WINDOW = 0x5000 + 0x6e21;
const CLOAK_LAYER = 20;

interface Humility {
  chain: { citizen: string; needs: string; gives: string }[];
  given: string[];
}

async function world() {
  const w = await mlWorld();
  const { s } = w;
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  const quests = (): MlQuests => s.world.services.get('ml-quests') as unknown as MlQuests;
  const person = (kind: string, x: number, y: number): Mobile => {
    const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `no "${kind}"`);
    return s.world.mobiles.get(made.serial)!;
  };
  const carried = (m: Mobile): Thing[] => {
    const all: Thing[] = [];
    const look = (inside: Thing): void => {
      for (const one of inside.contents()) {
        all.push(one);
        if (one.isContainer) look(one);
      }
    };
    look(w.being(m).pack!);
    for (const { thing } of w.being(m).worn()) all.push(thing);
    return all;
  };
  const holding = (m: Mobile, kind: string): Thing | undefined =>
    carried(m).find((one) => one.kind === kind);
  return { ...w, quests, person, carried, holding };
}

/** Puts someone somewhere, arriving there as a step or a teleport does. */
function arrive(
  w: Awaited<ReturnType<typeof world>>,
  m: Mobile,
  at: { map: number; x: number; y: number },
): void {
  assert.ok(w.being(m).moveTo(at));
  w.s.scripts.stepped(m);
}

/** Answers Gareth's questions: right ones (the button numbered 1), or a wrong one. */
function answer(w: Awaited<ReturnType<typeof world>>, hero: Mobile, right: boolean): void {
  w.press(hero, right ? 1 : 2, ML_WINDOW.question);
}

describe('the Cloak of Humility: Know Thy Humility', () => {
  test("Gareth's four questions, then the museum offered at once; a wrong answer ends it, and he waits a day", async () => {
    const w = await world();
    const gareth = w.person('gareth', 121, 120);
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.talk(hero, gareth);
    const offer = w.layout(hero);
    assert.match(offer, /1075675/, 'his greeting');
    assert.doesNotMatch(offer, / 1 0 7 }/, 'no page of objectives');
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['know thy humility']);
    assert.ok(w.has(hero, ML_WINDOW.question), 'the first question at once');
    for (let i = 0; i < 4; i++) {
      assert.match(w.layout(hero, ML_WINDOW.question), /107(56|57)\d\d/);
      answer(w, hero, true);
    }
    assert.match(w.layout(hero), /1075714/, 'Very good!...');
    w.press(hero, ML_BUTTON.complete);
    assert.deepEqual(w.keys(hero), []);
    assert.match(w.layout(hero), /1075717/, "the museum's quest offered at once");
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['community service museum']);

    // Another, who answers wrongly.
    const other = w.s.person(2, 'Other', 122, 121);
    w.talk(other, gareth);
    w.press(other, ML_BUTTON.acceptQuest);
    answer(w, other, true);
    answer(w, other, false);
    assert.match(w.layout(other), /1075713/, 'Ah... no, that is not quite right.');
    assert.deepEqual(w.keys(other), []);
    const waits = w.being(other).saved['mlQuestsDone'] as Record<string, { until: number }>;
    const left = (waits['know thy humility']?.until ?? 0) - Date.now();
    assert.ok(left > 86_000_000 && left <= 86_400_000, 'a day');
    assert.equal(w.quests().offer(w.being(other), 'know thy humility', w.being(gareth)), false);
    // The day up, he asks again.
    w.being(other).save('mlQuestsDone', { 'know thy humility': { until: Date.now() - 1 } });
    assert.equal(w.quests().offer(w.being(other), 'know thy humility', w.being(gareth)), true);
  });
});

describe('the Cloak of Humility: the community services', () => {
  test('a replica shown only on its step, counted once the collection gives it, and taken by Gareth', async () => {
    const w = await world();
    const gareth = w.person('gareth', 121, 120);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const who = w.being(hero);
    const box = w.s.scripts.createItem('vesper donation box', {
      kind: 'world',
      map: 0,
      x: 120,
      y: 122,
      z: 0,
    })!;
    const collections = w.s.world.services.get('collections') as unknown as {
      addPlayerPoints(who: Being, key: string, points: number): void;
      playerPoints(who: Being, key: string): number;
    };
    collections.addPlayerPoints(who, 'vesper museum', 5000);
    const crookAt = COLLECTION.get('vesper museum')!.rewards.findIndex(
      (one) => one.item === 'shepherds crook of humility',
    );
    // Not on the quest: not shown.
    w.s.scripts.use(hero, box);
    w.press(hero, 1, COLLECTION_WINDOW);
    assert.doesNotMatch(w.layout(hero, COLLECTION_WINDOW), /tooltip 1075791/);
    // On it, from Gareth.
    assert.ok(w.quests().offer(who, 'community service museum', w.being(gareth)));
    w.press(hero, ML_BUTTON.acceptQuest);
    w.s.scripts.use(hero, box);
    w.press(hero, 1, COLLECTION_WINDOW);
    assert.match(w.layout(hero, COLLECTION_WINDOW), /tooltip 1075791/, 'the replica, for 5,000');
    w.press(hero, 200 + crookAt, COLLECTION_WINDOW);
    w.press(hero, 2, CONFIRM_WINDOW, [1]);
    const crook = w.holding(hero, 'shepherds crook of humility');
    assert.ok(crook);
    assert.equal(crook.questItem, true, 'counted for the quest');
    assert.equal(collections.playerPoints(who, 'vesper museum'), 0);
    assert.ok(w.s.clilocs(hero).includes(1072273), "You've completed a quest!");
    // Shown no more once had.
    w.s.scripts.use(hero, box);
    w.press(hero, 1, COLLECTION_WINDOW);
    assert.doesNotMatch(w.layout(hero, COLLECTION_WINDOW), /tooltip 1075791/);
    // Gareth takes it, and offers the zoo's.
    w.talk(hero, gareth);
    assert.match(w.layout(hero), /1075721/);
    w.press(hero, ML_BUTTON.complete);
    assert.equal(crook.exists, false, 'taken');
    assert.match(w.layout(hero), /1075723/, "the zoo's quest offered at once");
    w.press(hero, ML_BUTTON.acceptQuest);
    // The zoo's sash and the library's book, likewise.
    const zoo = w.s.scripts.createItem('moonglow donation box', {
      kind: 'world',
      map: 0,
      x: 121,
      y: 122,
      z: 0,
    })!;
    collections.addPlayerPoints(who, 'moonglow zoo', 5000);
    const sashAt = COLLECTION.get('moonglow zoo')!.rewards.findIndex(
      (one) => one.quest !== undefined,
    );
    w.s.scripts.use(hero, zoo);
    w.press(hero, 1, COLLECTION_WINDOW);
    w.press(hero, 200 + sashAt, COLLECTION_WINDOW);
    w.press(hero, 2, CONFIRM_WINDOW, [1]);
    assert.equal(w.holding(hero, 'for the life of britannia sash')?.questItem, true);
    w.talk(hero, gareth);
    w.press(hero, ML_BUTTON.complete);
    w.press(hero, ML_BUTTON.acceptQuest);
    assert.deepEqual(w.keys(hero), ['community service library']);
    who.save('libraryFriend', true);
    const zorda = w.person('artssection', 119, 121);
    collections.addPlayerPoints(who, 'arts', 5000);
    w.talk(hero, zorda);
    w.press(hero, 1, COLLECTION_WINDOW);
    w.press(hero, 200, COLLECTION_WINDOW);
    w.press(hero, 2, CONFIRM_WINDOW, [1]);
    assert.equal(w.holding(hero, 'special printing of virtue')?.questItem, true);
    w.talk(hero, gareth);
    w.press(hero, ML_BUTTON.complete);
    assert.match(w.layout(hero), /1075735/, "Who's Most Humble, offered at once");
  });
});

describe("the Cloak of Humility: Who's Most Humble", () => {
  /** On the last step, from Gareth, with the seven citizens about. */
  async function onLastStep() {
    const w = await world();
    const gareth = w.person('gareth', 121, 120);
    const hero = w.s.person(1, 'Hero', 120, 120);
    const who = w.being(hero);
    const citizens = new Map<string, Mobile>();
    ['maribel', 'dierdre', 'kevin', 'jason', 'walton', 'nelson', 'sean'].forEach((kind, i) =>
      citizens.set(kind, w.person(kind, 118 + i, 118)),
    );
    assert.ok(w.quests().offer(who, 'whos most humble', w.being(gareth)));
    w.press(hero, ML_BUTTON.acceptQuest);
    const state = (): Humility => who.saved['humility'] as Humility;
    return { w, gareth, hero, who, citizens, state };
  }

  test('the cloak and the ring; the citizens, known by the cloak worn, trade along a chain of their own; Gareth takes the iron chain; the shield refused, the shrine makes the Cloak of Humility', async () => {
    const { w, gareth, hero, who, citizens, state } = await onLastStep();
    assert.match(w.layout(hero, INFO_WINDOW), /1075736/, 'a brass ring to start ye on the way');
    const cloak = w.holding(hero, 'plain grey cloak');
    assert.ok(cloak);
    assert.ok(w.holding(hero, 'brass ring'));
    // The chain: Maribel first wanting the ring, Sean last giving the iron chain.
    const chain = state().chain;
    assert.equal(chain.length, 7);
    assert.deepEqual(chain[0], { ...chain[0], citizen: 'maribel', needs: 'brass ring' });
    assert.equal(chain.at(-1)?.citizen, 'sean');
    assert.equal(chain.at(-1)?.gives, 'iron chain');
    for (let i = 1; i < chain.length; i++) assert.equal(chain[i]!.needs, chain[i - 1]!.gives);
    // Without the cloak on, Maribel knows them not.
    w.talk(hero, citizens.get('maribel')!);
    assert.ok(w.holding(hero, 'brass ring'), 'no trade');
    assert.ok(who.putOn(cloak, CLOAK_LAYER));
    // Coming near, she greets them.
    arrive(w, hero, { map: 0, x: 140, y: 140 });
    arrive(w, hero, { map: 0, x: 118, y: 119 });
    assert.ok(w.s.clilocs(hero).includes(1075754), "Maribel's greeting");
    // Asked by one whose wish they cannot meet: words, and then what they want or would give.
    const second = citizens.get(chain[1]!.citizen)!;
    arrive(w, hero, { map: 0, x: second.x, y: second.y + 1 });
    w.talk(hero, second);
    assert.ok(w.has(hero, ASK_WINDOW));
    w.press(hero, 0, ASK_WINDOW);
    const greeting = {
      maribel: 1075754,
      dierdre: 1075744,
      kevin: 1075759,
      jason: 1075764,
      walton: 1075739,
      nelson: 1075749,
      sean: 1075769,
    } as Record<string, number>;
    const g = greeting[chain[1]!.citizen]!;
    assert.ok(
      w.s.clilocs(hero).includes(g + 2) || w.s.clilocs(hero).includes(g + 3),
      'what they want, or what they would give',
    );
    // Along the chain.
    for (const step of chain) {
      const npc = citizens.get(step.citizen)!;
      arrive(w, hero, { map: 0, x: npc.x, y: npc.y + 1 });
      w.talk(hero, npc);
      assert.equal(
        w.holding(hero, step.needs),
        undefined,
        `${step.citizen} took the ${step.needs}`,
      );
      assert.ok(w.holding(hero, step.gives), `${step.citizen} gave the ${step.gives}`);
      assert.ok(
        w.s.clilocs(hero).includes(greeting[step.citizen]! + (step.citizen === 'sean' ? 3 : 4)),
      );
    }
    assert.deepEqual(
      state().given,
      chain.map((one) => one.citizen),
    );
    const ironChain = w.holding(hero, 'iron chain')!;
    assert.equal(ironChain.questItem, true);
    assert.ok(w.s.clilocs(hero).includes(1072273), "You've completed a quest!");
    // Asked again, a citizen already dealt with trades no more.
    w.talk(hero, citizens.get('sean')!);
    assert.equal(carried(w, hero).filter((one) => one.kind === 'iron chain').length, 1);
    // Gareth, coming near, asks for it.
    arrive(w, hero, { map: 0, x: 150, y: 150 });
    arrive(w, hero, { map: 0, x: 120, y: 120 });
    assert.ok(w.s.clilocs(hero).includes(1075773));
    w.talk(hero, gareth);
    assert.match(w.layout(hero), /1075782/, 'Noble friend, thou hast performed tremendously!');
    w.press(hero, ML_BUTTON.complete);
    assert.match(w.layout(hero), /A Gold Shield/);
    assert.match(w.layout(hero), / 1 0 10 }/, 'it may be refused');
    w.press(hero, ML_BUTTON.refuseReward);
    assert.deepEqual(w.keys(hero), []);
    assert.equal(w.holding(hero, 'gold shield'), undefined);
    assert.equal(ironChain.exists, false);
    assert.match(w.layout(hero, INFO_WINDOW), /1075784/);
    assert.equal(cloak.exists, true, 'the cloak is theirs');
    assert.equal(cloak.data['humilityOwner'], who.serial);
    assert.equal(who.saved['humility'], undefined);
    // The Shrine of Humility, on Trammel as on Felucca.
    arrive(w, hero, { map: 1, x: 4270, y: 3690 });
    arrive(w, hero, { map: 1, x: 4273, y: 3696 });
    assert.ok(
      w.s.clilocs(hero).includes(1075897),
      'your cloak is transformed into the Cloak of Humility!',
    );
    assert.equal(cloak.exists, false);
    const humility = w.holding(hero, 'cloak of humility');
    assert.ok(humility);
    assert.equal(humility.hue, 0x226);
    assert.equal(humility.data['blessed'], true);
    assert.equal(humility.label, 1075195);
    assert.ok(w.s.events.some((e) => e.type === 'humility.cloak'));
  });

  test("the shield taken, the cloak goes with the rest; resigned, the quest's things go", async () => {
    const first = await onLastStep();
    {
      const { w, hero, who, citizens, state, gareth } = first;
      who.putOn(w.holding(hero, 'plain grey cloak')!, CLOAK_LAYER);
      for (const step of state().chain) {
        const npc = citizens.get(step.citizen)!;
        arrive(w, hero, { map: 0, x: npc.x, y: npc.y + 1 });
        w.talk(hero, npc);
      }
      assert.ok(w.holding(hero, 'iron chain'));
      arrive(w, hero, { map: 0, x: gareth.x - 1, y: gareth.y });
      w.talk(hero, gareth);
      w.press(hero, ML_BUTTON.complete);
      w.press(hero, ML_BUTTON.acceptReward);
      assert.ok(w.holding(hero, 'gold shield'), 'the gold shield');
      assert.equal(w.holding(hero, 'plain grey cloak'), undefined, 'the cloak goes');
      assert.match(w.layout(hero, INFO_WINDOW), /1075783/);
      w.press(hero, 0, INFO_WINDOW);
      assert.ok(w.s.clilocs(hero).includes(1075787), "visit me again on the 'morrow");
    }
    const { w, hero } = await onLastStep();
    assert.ok(w.holding(hero, 'plain grey cloak'));
    w.quests().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    w.press(hero, ML_BUTTON.resignQuest);
    w.press(hero, 1, ML_WINDOW.resign, [2]);
    assert.deepEqual(w.keys(hero), []);
    assert.equal(w.holding(hero, 'plain grey cloak'), undefined);
    assert.equal(w.holding(hero, 'brass ring'), undefined);
    assert.equal(w.being(hero).saved['humility'], undefined);
  });

  test('Gareth and the citizens are placed on Felucca and Trammel, once', async () => {
    const w = await world();
    const humility = w.s.world.services.get('humility') as unknown as {
      generate(): number;
      remove(): number;
      status(): { raised: boolean };
    };
    assert.equal(humility.generate(), 16);
    assert.equal(humility.generate(), 0);
    assert.equal(humility.status().raised, true);
    const spawners = w.s.scripts.engine.spawners();
    assert.equal(spawners.filter((one) => one.kind === 'gareth').length, 2);
    assert.deepEqual([...new Set(spawners.map((one) => one.map))].sort(), [0, 1]);
    assert.equal(humility.remove(), 16);
  });
});

function carried(w: Awaited<ReturnType<typeof world>>, m: Mobile): Thing[] {
  return w.carried(m);
}
