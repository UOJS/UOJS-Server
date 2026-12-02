import assert from 'node:assert/strict';
import { item, type Being, type Creature, type Thing } from '../../src/scripting/index.ts';
import { answerGump } from '../../src/world/interaction.ts';
import type { Mobile } from '../../src/world/mobile.ts';
import {
  chain,
  deliver,
  escort,
  mlQuest,
  mlQuester,
  mlStarter,
  obtain,
  slay,
} from '../../scripts/game/quests/_ml-quests.ts';
import { scene } from './scene.ts';

/**
 * Hand-written quests, givers and a starting item for the tests of
 * Mondain's Legacy's quest engine (game/quests/ml-quests.ts), and helpers to drive its
 * windows as the client would.
 */

const BLACK_PEARL = 0x0f7a;
export const PARCEL = 0x1f1d;

// ---- the quests ----

mlQuest({
  key: 'gnaw hunt',
  title: 'Gnaw Hunt',
  description: 1073100,
  refuse: 1073101,
  uncomplete: 1073102,
  complete: 1073103,
  objectives: [slay('gnaws', 3, ['gnaw'])],
  rewards: [{ item: 0x0eed, amount: 100, name: 'a hundred gold' }],
});
mlQuest({
  key: 'more gnaws',
  title: 'More Gnaws',
  description: 'Kill more of them.',
  objectives: [slay('gnaws', 2, 'gnaw')],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'cellar rats',
  title: 'Cellar Rats',
  description: 'Rats in the cellar.',
  objectives: [slay('cellar rats', 1, 'rat', { region: 'Minoc' })],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'pearls',
  title: 'Pearls',
  description: 'Bring pearls.',
  objectives: [obtain(BLACK_PEARL, 'black pearls', 15, { image: BLACK_PEARL })],
  rewards: [{ item: 0x0eed, amount: 10, name: 'ten gold' }],
});
mlQuest({
  key: 'parcel',
  title: 'The Parcel',
  description: 'Take these to the receiver.',
  complete: 'Thank you.',
  objectives: [deliver(PARCEL, 'parcels', 2, 'testreceiver', 'The Receiver')],
  rewards: [{ item: 0x0eed, amount: 50, name: 'fifty gold' }],
});
mlQuest({
  key: 'lead me',
  title: 'Lead Me',
  description: 'Take me to Minoc.',
  objectives: [escort('Minoc')],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'hurry',
  title: 'Hurry',
  description: 'Quickly now.',
  objectives: [slay('wolves', 5, 'wolf', { seconds: 10 })],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'only once',
  title: 'Only Once',
  description: 'Once.',
  doneOnce: true,
  objectives: [{ kind: 'simple', lines: ['Do it.'] }],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'daily',
  title: 'Daily',
  description: 'Each day.',
  restartDelay: 86_400,
  objectives: [{ kind: 'simple', lines: ['Do it.'] }],
  rewards: [{ name: 'thanks' }],
});
mlQuest({
  key: 'remembered',
  title: 'Remembered',
  description: 'Kept.',
  forceRemember: true,
  objectives: [{ kind: 'simple', lines: ['Do it.'] }],
  rewards: [{ name: 'thanks' }],
});
export const rewarded: string[] = [];
mlQuest({
  key: 'chain one',
  title: 'Chain One',
  description: 'The first.',
  chain: 'test chain',
  next: 'chain two',
  objectives: [{ kind: 'simple', lines: ['First.'] }],
  rewards: [{ name: 'a step', give: () => void rewarded.push('chain one') }],
});
mlQuest({
  key: 'chain two',
  title: 'Chain Two',
  description: 'The second.',
  chain: 'test chain',
  doneOnce: true,
  objectives: [{ kind: 'simple', lines: ['Second.'] }],
  rewards: [{ name: 'the end' }],
});
chain('test chain', ['chain one', 'chain two']);
mlQuest({
  key: 'letter',
  title: 'The Letter',
  description: 'A letter to deliver.',
  objectives: [deliver('ml test letter', 'the letter', 1, 'testreceiver', 'The Receiver')],
  rewards: [{ name: 'thanks' }],
});
mlStarter('ml test letter', { quests: ['letter'], lifespan: 30 });
for (let i = 1; i <= 11; i++)
  mlQuest({
    key: `busy ${i}`,
    title: `Busy ${i}`,
    description: 'Busy work.',
    objectives: [{ kind: 'simple', lines: ['Work.'] }],
    rewards: [{ name: 'thanks' }],
  });

mlQuest({
  key: 'a ring',
  title: 'A Ring',
  description: 'Bring a ring.',
  objectives: [obtain(0x108a, 'gold ring', 1)],
  rewards: [{ name: 'thanks' }],
});

mlQuester('testgiver', { quests: ['gnaw hunt'] });
mlQuester('ringgiver', { quests: ['a ring'] });
mlQuester('othergiver', { quests: ['more gnaws'] });
mlQuester('ratgiver', { quests: ['cellar rats'] });
mlQuester('pearlgiver', { quests: ['pearls'] });
mlQuester('parcelgiver', { quests: ['parcel'] });
mlQuester('testreceiver', { quests: [] });
mlQuester('testescort', { quests: ['lead me'], escort: true });
mlQuester('hurrygiver', { quests: ['hurry'] });
mlQuester('oncegiver', { quests: ['only once'] });
mlQuester('dailygiver', { quests: ['daily'] });
mlQuester('remembergiver', { quests: ['remembered'] });
mlQuester('chaingiver', { quests: ['chain one'] });
mlQuester('busygiver', { quests: ['busy 11'] });

/** The engine's windows, by kind, as the client numbers them (a script's canvas kind is 0x5000 more). */
export const ML_WINDOW = {
  quest: 0x5000 + 0x6d51,
  resign: 0x5000 + 0x6d52,
  question: 0x5000 + 0x6d53,
};
/** The quest window's buttons, as the client numbers them. */
export const ML_BUTTON = {
  close: 0,
  closeQuest: 1,
  refuseQuest: 2,
  resignQuest: 3,
  acceptQuest: 4,
  acceptReward: 5,
  previous: 6,
  next: 7,
  complete: 8,
  completeQuest: 9,
  refuseReward: 10,
  firstRow: 11,
};

export interface HeldState {
  key: string;
  giver?: string;
  giverSerial?: number;
  objectives: { progress: number; seconds?: number }[];
}

export async function mlWorld(era: 'ml' | 'se' | 'sa' = 'ml') {
  const s = scene();
  s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });
  s.world.content = {
    ...s.world.content,
    regions: [
      { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[100, 100, 40, 40]] },
      { name: 'Minoc', map: 0, kind: 'town', guarded: true, rects: [[200, 100, 40, 40]] },
    ],
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.builtin(item('ml test letter', { graphic: 0x14ed, name: 'a letter' }));
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** A creature of a kind of the tests' own: a skeleton made, then called that. */
  const creature = (kind: string, x: number, y: number): Mobile => {
    const made = s.npcs.spawn('skeleton', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made);
    made.npc!.kind = kind;
    return made;
  };
  /** A giver: a townsperson of a kind of the tests' own, who neither fights nor is an escort of the townsfolk's. */
  const giver = (kind: string, x: number, y: number): Mobile => {
    const made = s.scripts.engine.makeCreature('peasant', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made);
    delete made.data['escortable'];
    const mobile = s.world.mobiles.get(made.serial)!;
    mobile.npc!.kind = kind;
    return mobile;
  };
  const has = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  /** Presses a button of a window of a kind, by the client's number for it; with radio buttons by their order, from 1. */
  const press = (
    m: Mobile,
    button: number,
    kind = ML_WINDOW.quest,
    switches: number[] = [],
  ): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches, text: new Map() });
  };
  /** The layout of the last window of a kind sent to someone, and after it the words it was sent, a line each. */
  const layout = (m: Mobile, kind = ML_WINDOW.quest): string => {
    const packet = s
      .packets(m, 0xb0)
      .filter((p) => p.readUInt32BE(7) === kind)
      .at(-1);
    assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
    const length = packet.readUInt16BE(19);
    const lines: string[] = [];
    let at = 21 + length;
    const count = packet.readUInt16BE(at);
    at += 2;
    for (let i = 0; i < count; i++) {
      const chars = packet.readUInt16BE(at);
      at += 2;
      lines.push(
        Buffer.from(packet.subarray(at, at + chars * 2))
          .swap16()
          .toString('utf16le'),
      );
      at += chars * 2;
    }
    return [packet.subarray(21, 21 + length).toString('latin1'), ...lines].join(' | ');
  };
  const held = (m: Mobile): HeldState[] =>
    (being(m).saved['mlQuests'] as HeldState[] | undefined) ?? [];
  const keys = (m: Mobile): string[] => held(m).map((q) => q.key);
  const service = () =>
    s.world.services.get('ml-quests') as unknown as {
      offer(who: Being, key: string, giver?: Being | Thing): boolean;
      progress(who: Being, key: string, objective: number, progress: number): void;
      toggle(who: Being, thing: Thing): boolean;
      questButton(who: Being): void;
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      describe(saved: Readonly<Record<string, unknown>>): unknown;
      staffQuest(
        serial: number,
        name: string,
        saved: Readonly<Record<string, unknown>>,
        save: (props: Record<string, unknown>) => void,
        change: { quest: string; action: string; objective?: number; progress?: number },
      ): string | { error: string };
    };
  /** Double-clicks someone. */
  const talk = (m: Mobile, npc: Mobile): void => void s.scripts.usedBeing(m, npc);
  /** Talks to a giver and accepts what it offers. */
  const take = (m: Mobile, npc: Mobile): void => {
    talk(m, npc);
    press(m, ML_BUTTON.acceptQuest);
  };
  /** Gives someone a quest at once, as staff may. */
  const start = (m: Mobile, key: string): void => {
    const said = service().staffQuest(m.serial, m.name, being(m).saved, () => undefined, {
      quest: key,
      action: 'start',
    });
    assert.equal(typeof said, 'string', JSON.stringify(said));
  };
  /** Kills a creature, the blows by those named, as much each, the last by the first. */
  const kill = (victim: Mobile, ...by: Mobile[]): void => {
    const v = being(victim);
    for (const one of by) v.damage(Math.floor((v.hitsMax * 0.9) / by.length), being(one));
    v.slay(by[0] && being(by[0]));
    s.clock.advance(100);
  };
  const escorted = (npc: Mobile): Creature =>
    s.scripts.engine.creatures().find((c) => c.serial === npc.serial)!;
  return {
    s,
    being,
    creature,
    giver,
    has,
    press,
    layout,
    held,
    keys,
    service,
    talk,
    take,
    start,
    kill,
    escorted,
  };
}
