import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * What a restart must not undo or leave stuck among the people, quests and
 * social systems: Lord Denthe's journal laid again only when it is due, a
 * town crier cut off mid-cry crying again, and a Humility embrace on a pet
 * lifted rather than kept for good.
 */

const JOURNAL_POINT = {
  id: 'denthe',
  name: 'Spawner',
  file: 'felucca.xml',
  map: 0,
  x: 40,
  y: 40,
  z: 0,
  range: 0,
  max: 1,
  // Twenty minutes here (thirty days in the spawn files), so the test need not run a month of ticks.
  minDelay: 1200,
  maxDelay: 1200,
  entries: [{ kind: 'denthesjournal', max: 1 }],
};

const withJournalPoint = (s: Scene): void => {
  s.world.content = { ...s.world.content, spawns: [JOURNAL_POINT] as never };
};
const journals = (s: Scene) =>
  [...s.world.items.all()].filter((one) => one.data?.kind === 'denthes journal');
/** The journals lying on the spawn point's tile. */
const lyingThere = (s: Scene) =>
  s.world.items.at(0, 40, 40).filter((one) => one.data?.kind === 'denthes journal');

describe("Lord Denthe's journal over a restart", () => {
  test('taken, the next is laid when its delay is up, not at the first tick after a restart', async () => {
    const s = scene();
    withJournalPoint(s);
    s.world.setEra('ml', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(61_000);
    assert.equal(lyingThere(s).length, 1, 'laid');
    // Picked up: in a pack it is no longer lying where it was laid.
    const finder = s.person(9, 'Finder', 40, 41);
    s.scripts.thing(journals(s)[0]!).putIn(s.scripts.being(finder).pack!);
    s.clock.advance(61_000);
    // Restarted: what is kept says when the next is due.
    const after = s.restart();
    withJournalPoint(after);
    await after.scripts.load(null);
    after.clock.advance(61_000);
    after.clock.advance(61_000);
    assert.equal(lyingThere(after).length, 0, 'no journal laid at once after the restart');
    // Its time come, it is.
    after.clock.advance(1_200_000);
    assert.equal(lyingThere(after).length, 1, 'laid again once due');
  });
});

describe('a town crier over a restart', () => {
  test('cut off mid-cry by a restart, it cries again afterwards', async () => {
    const s = scene();
    await s.scripts.load(null);
    const crier = s.scripts.engine.makeCreature('towncrier', { map: 0, x: 120, y: 120, z: 0 }, 0);
    assert.ok(crier);
    const criers = s.world.services.get('town-criers') as unknown as {
      add(lines: string[], seconds: number): { id: number };
    };
    criers.add(['One.', 'Two.', 'Three.', 'Four.', 'Five.'], 3600);
    const listener = s.person(1, 'Listener', 122, 120);
    s.say(listener, 'news');
    assert.ok(s.clilocs(listener).includes(502978), 'Some of the latest news!');
    // A restart two seconds into the cry: its timers are gone.
    s.clock.advance(2000);
    const after = s.restart();
    await after.scripts.load(null);
    const ear = after.person(2, 'Ear', 122, 121);
    after.say(ear, 'news');
    assert.ok(after.clilocs(ear).includes(502978), 'it cries again');
    assert.ok(!after.clilocs(ear).includes(1005643), 'not "I have no news at this time."');
  });
});

describe('a Humility embrace over a restart', () => {
  test('the embrace carries its end, and a restart lifts it as its master leaving would', async () => {
    const make = (s: Scene): void =>
      s.scripts.builtin(
        creature('test lamb', {
          name: 'a lamb',
          bodies: [207],
          hits: [100, 100],
          damage: [1, 2],
          fame: 100,
          karma: 500,
        }),
      );
    const s = scene();
    make(s);
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const being = (m: Mobile): Being => s.scripts.being(m);
    const virtues = s.world.services.get('virtues') as unknown as {
      award(who: Being, virtue: string, amount: number): boolean;
      humilityOf(pet: Being): number;
    };
    const owner = s.person(1, 'Owner', 30, 30);
    const made = s.scripts.engine.makeCreature('testlamb', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const pet = s.world.mobiles.get(made.serial)!;
    s.pets().adopt(made, being(owner));
    virtues.award(being(owner), 'humility', 10_000);
    s.world.virtueRequest?.(owner, owner.serial, 108, []);
    s.pick(owner, pet);
    assert.equal(virtues.humilityOf(being(pet)), 20);
    const laid = being(pet).data['laid humility'] as { ends?: number };
    assert.equal(laid.ends, s.scripts.engine.now() + 20 * 60, 'its end goes with it');
    const after = s.restart();
    await after.scripts.load(null);
    after.clock.advance(100);
    // The pet was stabled with its master away; it comes back as they log in.
    after.enter(owner.serial);
    after.clock.advance(100);
    const kept = after
      .pets()
      .petsOf(after.scripts.being(after.world.mobiles.get(owner.serial)!))[0];
    assert.ok(kept, 'the pet is back with its master');
    assert.equal(kept.data['laid humility'], undefined, 'lifted: its master is not in the game');
    const again = after.world.services.get('virtues') as unknown as {
      humilityOf(pet: Being): number;
    };
    assert.equal(again.humilityOf(kept), 0);
  });

  test('the scripts read again while its master is in the game, the embrace is taken up and still ends on time', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test lamb', {
        name: 'a lamb',
        bodies: [207],
        hits: [100, 100],
        damage: [1, 2],
        fame: 100,
        karma: 500,
      }),
    );
    s.world.setEra('tol', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const owner = s.person(1, 'Owner', 30, 30);
    const made = s.scripts.engine.makeCreature('testlamb', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    s.pets().adopt(made, s.scripts.being(owner));
    const virtues = () =>
      s.world.services.get('virtues') as unknown as {
        award(who: Being, virtue: string, amount: number): boolean;
        humilityOf(pet: Being): number;
      };
    virtues().award(s.scripts.being(owner), 'humility', 10_000);
    s.world.virtueRequest?.(owner, owner.serial, 108, []);
    s.pick(owner, s.world.mobiles.get(made.serial)!);
    s.clock.advance(60_000);
    await s.scripts.load(null);
    s.clock.advance(100);
    const pet = () => s.scripts.being(s.world.mobiles.get(made.serial)!);
    assert.equal(virtues().humilityOf(pet()), 20, 'taken up again');
    s.clock.advance(19 * 60_000 + 1000);
    assert.equal(pet().data['laid humility'], undefined, 'ended on time');
    assert.equal(virtues().humilityOf(pet()), 0);
  });
});
