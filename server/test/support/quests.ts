import assert from 'node:assert/strict';
import type { Being } from '../../src/scripting/index.ts';
import { answerGump } from '../../src/world/interaction.ts';
import type { Mobile } from '../../src/world/mobile.ts';
import type { scene } from './scene.ts';

/**
 * Helpers for the quests' tests (game/quests/quests.ts): the engine's windows by kind,
 * pressed as the client would, and what the engine keeps of a player's quest.
 */

/** The engine's windows, by kind, as the client numbers them (a script's canvas kind is 0x5000 more). */
export const QUEST_WINDOW = {
  offer: 0x5051,
  cancel: 0x5052,
  updated: 0x5053,
  log: 0x5054,
  conversation: 0x5055,
  info: 0x5056,
} as const;

export interface QuestState {
  key: string;
  data: Record<string, unknown>;
  objectives: {
    key: string;
    progress: number;
    done: boolean;
    read: boolean;
    data: Record<string, unknown>;
  }[];
  conversations: { key: string; read: boolean }[];
}

export function questHelpers(s: ReturnType<typeof scene>) {
  const being = (m: Mobile): Being => s.scripts.being(m);
  const has = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((g) => g.typeId === kind);
  /** Presses a window's button: the first, if not said; with radio buttons or ticks on by their order, from 1. */
  const press = (m: Mobile, kind: number, button = 1, switches: number[] = []): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, open[0], kind, { button, switches, text: new Map() });
  };
  const state = (m: Mobile): QuestState | undefined =>
    being(m).saved['quest'] as QuestState | undefined;
  const quests = () =>
    s.world.services.get('quests') as unknown as {
      offer(who: Being, key: string, data?: Record<string, unknown>): boolean;
      menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
      questButton(who: Being): void;
      of(who: Being): unknown;
    };
  return {
    being,
    has,
    press,
    state,
    quests,
    /** Accepts the offer window. */
    accept: (m: Mobile): void => press(m, QUEST_WINDOW.offer, 1, [1]),
    decline: (m: Mobile): void => press(m, QUEST_WINDOW.offer, 1, [2]),
    /** Reads (closes) the conversation window, and with it every conversation not yet read. */
    read: (m: Mobile): void => press(m, QUEST_WINDOW.conversation),
    /** Closes the quest log, reading every objective not yet read. */
    readLog: (m: Mobile): void => press(m, QUEST_WINDOW.log),
    /** Chooses an entry, by its cliloc, from the menu a viewer would be shown for someone. */
    choose: (viewer: Mobile, target: Mobile, cliloc: number): void => {
      const entry = quests()
        .menu(being(viewer), being(target))
        .find((one) => one.cliloc === cliloc);
      assert.ok(entry, `no ${cliloc} on the menu`);
      entry.run();
    },
    /** The layout text of the last window of a kind sent to someone. */
    layout: (m: Mobile, kind: number): string => {
      const packet = s
        .packets(m, 0xb0)
        .filter((p) => p.readUInt32BE(7) === kind)
        .at(-1);
      assert.ok(packet, `no window of kind ${kind.toString(16)} was sent`);
      const length = packet.readUInt16BE(19);
      return packet.subarray(21, 21 + length).toString('latin1');
    },
  };
}
