import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { readGump } from '@uojs/protocol';
import { FELLOWSHIP_REWARDS } from '../scripts/game/features/forsaken-foes/_data.ts';
import { bestiary } from './support/game.ts';
import type { ForsakenFoes } from '../scripts/game/features/forsaken-foes/index.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('w5c-forsaken-foes');

/**
 * Forsaken Foes' windows, each shown and answered as the client would: the
 * Mining Cooperative's ethereal sand (the game's own window, held to the
 * golden written before it moved onto the window library, its kind its own
 * since); the Fellowship Shop over pages and a reward bought, and the
 * hungry coconut crab claimed (laid out anew).
 */

const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
];
const at = (x: number, y: number) => ({ map: 1, x, y, z: 0 });

async function world() {
  const s = scene(MAPS);
  for (const kind of await bestiary())
    if (kind.key === 'hungrycoconutcrab') s.scripts.builtin(kind);
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.scripts.setSetting('system:forsaken-foes', 'running', 'on');
  s.clock.advance(1100);
  const ff = s.world.services.get('forsaken-foes') as unknown as ForsakenFoes;
  const who = s.person(1, 'Buyer', 10, 10);
  s.world.relocate(who, at(1000, 1000));
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** One who stands in for the Fellowship's adept or the Cooperative's merchant, beside the buyer. */
  let serial = 2;
  const npc = (): Being => {
    const m = s.person(serial++, 'Merchant', 10, 10);
    s.world.relocate(m, at(1001, 1000));
    return being(m);
  };
  const press = (button: number): void => {
    const found = [...who.gumps.entries()].at(-1);
    assert.ok(found, 'a window is open');
    answerGump(who, found[0], found[1].typeId, { button, switches: [], text: new Map() });
  };
  /** The highest button number of the last window sent: its pager's next page, where it has one. */
  const lastButton = (): number => {
    const sent = [...s.packets(who, 0xdd), ...s.packets(who, 0xb0)].at(-1);
    assert.ok(sent, 'a window was sent');
    const ids = [...readGump(sent).layout.matchAll(/\{ button \d+ \d+ \d+ \d+ 1 0 (\d+) \}/g)];
    return Math.max(...ids.map((one) => Number(one[1])));
  };
  return { s, ff, who, being, npc, press, lastButton };
}

describe("Forsaken Foes' windows", () => {
  test('the Mining Cooperative: its sand, what is left to buy, and the button that buys a deed', async () => {
    const { ff, who, being, npc, press } = await world();
    const merchant = npc();
    being(who).give(0x0eed, 60_000);
    ff.showCooperative(merchant, being(who));
    press(1); // buys a deed, and shows it again
    assert.ok(who.gumps.size > 0);
  });

  test('the Fellowship Shop: its rewards over pages; one chosen, asked, not bought, then bought', async () => {
    const { ff, who, being, npc, press, lastButton } = await world();
    const adept = npc();
    const first = FELLOWSHIP_REWARDS[0]!;
    being(who).save('fellowshipSilver', first.cost + 10);
    ff.showShop(adept, being(who));
    press(lastButton()); // the next page
    press(lastButton()); // and on to the last
    press(1); // its one reward
    press(2); // Not now
    assert.equal(ff.silverOf(being(who)), first.cost + 10);
    ff.showShop(adept, being(who));
    press(1);
    press(1); // Buy it
    assert.equal(ff.silverOf(being(who)), 10, 'bought');
  });

  test('the hungry coconut crab statuette: not now, then claimed', async () => {
    const { s, who, being, press } = await world();
    const statue = being(who).give('hungry coconut crab statuette')!;
    s.scripts.use(who, s.world.items.get(statue.serial)!);
    press(2); // Not now
    assert.ok(statue.exists);
    s.scripts.use(who, s.world.items.get(statue.serial)!);
    press(1); // Claim it
    assert.equal(statue.exists, false, 'a pet now');
  });
});
