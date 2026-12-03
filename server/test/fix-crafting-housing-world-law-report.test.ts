import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * The murder report as the game asks it: the official window, one for each
 * killer, that cannot be closed but by an answer; and a member of the
 * Thieves' Guild is offered none.
 */

const windowsOf = (s: ReturnType<typeof scene>, who: Mobile) =>
  [...s.packets(who, 0xb0), ...s.packets(who, 0xdd)].map((packet) => readGump(packet));

const press = (s: ReturnType<typeof scene>, who: Mobile, button: number): void => {
  const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
  assert.ok(serial !== undefined && open, `${who.name} has no window open`);
  s.answer(who, serial, open.typeId, button);
};

describe('the murder report', () => {
  test('is the official window: the killer named, Yes (1) and No (2), not closable; one for each killer', async () => {
    const s = scene();
    await s.scripts.load(null);
    const first = s.person(1, 'Bram', 100, 100);
    const second = s.person(2, 'Corin', 102, 100);
    const victim = s.person(3, 'Victim', 101, 100);
    s.world.law.harmful(first, victim);
    s.world.law.harmful(second, victim);
    s.combat.kill(victim, first);
    s.clock.advance(4_100);
    const shown = windowsOf(s, victim);
    assert.equal(shown.length, 1, 'one window, for the first killer');
    const { layout, lines, x, y } = shown[0]!;
    assert.deepEqual([x, y], [0, 0]);
    for (const part of [
      '{ noclose }',
      '{ resizepic 265 205 5054 320 290 }',
      '{ gumppictiled 225 175 50 45 206 }',
      '{ gumppictiled 267 175 315 44 201 }',
      '{ gumppictiled 582 175 43 45 207 }',
      '{ gumppictiled 225 219 44 270 202 }',
      '{ gumppictiled 582 219 44 270 203 }',
      '{ gumppictiled 225 489 44 43 204 }',
      '{ gumppictiled 267 489 315 43 233 }',
      '{ gumppictiled 582 489 43 43 205 }',
      '{ page 1 }',
      '{ xmfhtmlgump 260 254 300 140 1049066 0 0 }',
      '{ button 260 300 4005 4007 1 0 1 }',
      '{ xmfhtmlgump 300 300 300 50 1046362 0 0 }',
      '{ button 360 300 4005 4007 1 0 2 }',
      '{ xmfhtmlgump 400 300 300 50 1046363 0 0 }',
    ])
      assert.ok(layout.includes(part), `${part} in ${layout}`);
    assert.match(layout, /\{ htmlgump 260 234 300 140 \d+ 0 0 \}/);
    assert.ok(lines.includes('Bram'), "the killer's name");
    // Yes: reported; the next killer's window follows.
    press(s, victim, 1);
    assert.equal(first.kills, 1);
    const next = windowsOf(s, victim);
    assert.equal(next.length, 2);
    assert.ok(next[1]!.lines.includes('Corin'));
    press(s, victim, 2);
    assert.equal(second.kills, 0, 'No: let pass');
    assert.equal(victim.gumps.size, 0, 'no more to ask');
  });

  test("a member of the Thieves' Guild is offered no report", async () => {
    const s = scene();
    await s.scripts.load(null);
    const killer = s.person(1, 'Killer', 100, 100);
    const thief = s.person(2, 'Thief', 101, 100);
    s.scripts.being(thief).save('npcGuild', 'thief guildmaster');
    s.world.law.harmful(killer, thief);
    s.combat.kill(thief, killer);
    s.clock.advance(4_100);
    assert.equal(thief.gumps.size, 0, 'no report offered');
    assert.equal(killer.kills, 0);
    // Out of the guild, a thief may report again.
    s.combat.resurrect(thief);
    s.scripts.being(thief).save('npcGuild', undefined);
    s.world.law.harmful(killer, thief);
    s.combat.kill(thief, killer);
    s.clock.advance(4_100);
    assert.equal(thief.gumps.size, 1, 'offered once out of the guild');
  });
});
