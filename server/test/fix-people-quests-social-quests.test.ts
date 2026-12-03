import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QUEST, type SacredQuest } from '../scripts/game/quests/sacred-quest.ts';
import { creature } from '../src/scripting/index.ts';
import { quest } from '../scripts/game/quests/_quests.ts';
import { questHelpers } from './support/quests.ts';
import { scene } from './support/scene.ts';
import { ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { QUEST_POINTS } from '../scripts/game/people/queens-loyalty.ts';

/** The Sacred Quest finished by a player is told as done by the quest, not as a staff grant. */

describe('the Sacred Quest: its completion', () => {
  test('answered, it is told as the quest’s; given by staff, as staff’s', async () => {
    const s = scene();
    s.world.setEra('sa', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const who = s.person(1, 'Seeker', 30, 30);
    const other = s.person(2, 'Granted', 31, 30);
    ML_QUESTS.get(QUEST)!.onRewarded!(s.scripts.being(who));
    (s.world.services.get('sacred-quest') as unknown as SacredQuest).setEntry(
      s.scripts.being(other),
      true,
    );
    const done = s.events.filter((e) => e.type === 'sacred-quest.completed');
    assert.deepEqual(
      done.map((e) => [(e.data as { serial: number }).serial, (e.data as { why: string }).why]),
      [
        [who.serial, 'quest'],
        [other.serial, 'staff'],
      ],
    );
  });
});

describe('the Queen’s loyalty: its quests', () => {
  test('seven of Ter Mur’s quests give it, A Little Something among them', () => {
    assert.deepEqual(QUEST_POINTS, {
      'a broken vase': 5,
      'putting the pieces together': 15,
      'a little something': 25,
      'the exchange': 35,
      'ye olde gargish': 50,
      'a worthy proposition': 50,
      'unusual goods': 75,
    });
    for (const key of Object.keys(QUEST_POINTS)) assert.ok(ML_QUESTS.get(key), key);
  });
});

/** A quest of the older engine's, to slay boars, for the kills below. */
quest({
  key: 'fix test boar hunt',
  name: 'A boar hunt',
  offer: 'Slay boars.',
  picture: 0x15c9,
  restartDelay: 0,
  conversations: {},
  objectives: {
    slay: {
      message: 'Slay boars.',
      max: 10,
      onKill(o) {
        o.setProgress(o.progress + 1);
      },
    },
  },
  onAccept(q) {
    q.addObjective('slay');
  },
});

describe('the older quest engine: kills', () => {
  test('from Samurai Empire every player with a right to its loot is credited, not only the killer; nothing summoned counts', async () => {
    const s = scene();
    s.world.setEra('se', { by: 'a test', backup: null });
    s.scripts.builtin(
      creature('fix test boar', {
        name: 'a boar',
        bodies: [0x122],
        hits: [100, 100],
        damage: [1, 1],
        wrestling: 0,
      }),
    );
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const hunter = s.person(1, 'Hunter', 30, 30);
    const killer = s.person(2, 'Killer', 31, 30);
    const quests = s.world.services.get('quests') as unknown as {
      offer(who: unknown, key: string): boolean;
      of(who: unknown): { objectives: { key: string; progress: number }[] } | undefined;
    };
    const being = (m: Parameters<typeof s.scripts.being>[0]) => s.scripts.being(m);
    const q = questHelpers(s);
    assert.ok(quests.offer(being(hunter), 'fix test boar hunt'));
    q.accept(hunter);
    const slain = (): number => quests.of(being(hunter))?.objectives[0]?.progress ?? -1;
    assert.equal(slain(), 0, 'on the hunt');
    // The hunter hurts it much; another strikes the last blow.
    const spawn = () => being(s.npcs.spawn('fixtestboar', { map: 0, x: 32, y: 30, z: 0 }, 0)!);
    const boar = spawn();
    boar.damage(60, being(hunter));
    boar.damage(10, being(killer));
    s.combat.kill(s.world.mobiles.get(boar.serial)!, killer);
    s.clock.advance(100);
    assert.equal(slain(), 1, 'the hunter is credited, though another killed it');
    // A summoned one is not counted.
    const summoned = spawn() as unknown as ReturnType<typeof spawn> & {
      setSummoned(on: boolean): void;
    };
    summoned.setSummoned(true);
    assert.ok(summoned.summoned);
    summoned.damage(60, being(hunter));
    s.combat.kill(s.world.mobiles.get(summoned.serial)!, hunter);
    s.clock.advance(100);
    assert.equal(slain(), 1, 'nothing summoned counts');
  });
});
