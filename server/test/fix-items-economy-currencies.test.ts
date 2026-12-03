import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { declareCurrency, declareShop, type Currencies } from '../scripts/game/currencies/_api.ts';
import { scene } from './support/scene.ts';

/**
 * The 3 December audit's currency fix: what a ware that could not be given
 * cost is paid back whole, even past the currency's cap.
 */
describe('a failed delivery', () => {
  test('is paid back whole, though the holder earned to the cap meanwhile', () => {
    const s = scene();
    declareCurrency({ name: 'fix capped tokens', scope: 'character', most: 100 });
    const api = () => s.world.services.get('currencies') as unknown as Currencies;
    const being = (m: Mobile): Being => s.scripts.being(m);
    declareShop({
      name: 'fix refund shop',
      title: 'The Refund Shop',
      currency: 'fix capped tokens',
      wares: [
        {
          key: 'wish',
          name: 'A wish',
          price: 30,
          // Earned to the cap while it is being given, and then it cannot be.
          gives: {
            run: (who) => {
              api().add('fix capped tokens', who, 30, 'a win meanwhile');
              return 'Not today.';
            },
          },
        },
      ],
    });
    const c = s.person(3, 'Cid', 32, 30);
    api().add('fix capped tokens', being(c), 100, 'x');
    assert.equal(api().buyWare('fix refund shop', 'wish', being(c)), 'Not today.');
    assert.equal(
      api().balance('fix capped tokens', being(c)),
      130,
      'the thirty paid all given back',
    );
    assert.match(api().history('fix capped tokens', being(c)).at(-1)!.why, /^returned: /);
  });
});
