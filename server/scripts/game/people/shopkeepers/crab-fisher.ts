import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * The crab fisher of the Sea Market, from High Seas (game/features/sea-market/index.ts
 * places two): sells empty lobster traps (game/skills/sea-fishing.ts) and
 * buys them back, and buys the crabs and lobsters of the traps, the rare
 * ones dearly (250 gold, the legendary 2,500) and the rare ones' meat.
 */
export default creature(
  'crab fisher',
  townsperson('the crab fisher', 0, {
    since: 'hs',
    skills: { Fishing: 75 },
    sells: [ware('lobster trap', 137, 10, 500)],
    alsoBuys: Object.fromEntries([
      ['apple crab', 10],
      ['blue crab', 10],
      ['dungeoness crab', 10],
      ['king crab', 10],
      ['rock crab', 10],
      ['snow crab', 10],
      ['stone crab', 250],
      ['spider crab', 250],
      ['tunnel crab', 2500],
      ['void crab', 2500],
      ['crusty lobster', 10],
      ['fred lobster', 10],
      ['hummer lobster', 10],
      ['rock lobster', 10],
      ['shovel nose lobster', 10],
      ['spiney lobster', 10],
      ['blue lobster', 250],
      ['blood lobster', 2500],
      ['dread lobster', 2500],
      ['void lobster', 2500],
      ['stone crab meat', 100],
      ['spider crab meat', 100],
      ['blue lobster meat', 100],
    ] as const),
  }),
);
