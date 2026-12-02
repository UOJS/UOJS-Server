import {
  item,
  system,
  type Being,
  type Engine,
  type Shard,
  type Thing,
} from '@uojs/server/scripting';
import {
  currenciesOf,
  declareCurrency,
  declareShop,
  declareUnlocks,
  type Holder,
} from '@uojs/server/currencies';

/**
 * An example of currencies, unlocks and shops (`@uojs/server/currencies`):
 * the Pit, where players fight each other for tokens. A pit stone, placed by
 * staff ("[pit place"), marks it: whoever slays another player within ten
 * tiles of the stone wins a bout, and is paid in pit tokens. The stone is
 * the Pit Quartermaster's shop, where tokens buy bandages and a cloak, a
 * deeper purse (more tokens for every win, five ranks of it, each dearer), a
 * gilded name, and a herald's proclamation for a champion.
 *
 * What the library does for it, and what this file need not:
 * - the tokens are kept by account (shared by its characters), or by the
 *   character where it has none, each change written down with why; a
 *   player away keeps theirs, and staff change them on the panel;
 * - the honours open as they are earned (one win, ten, fifty), each only
 *   once the one before it is open; Champion may be bought instead, by a
 *   veteran; the gilded name is bought from the shop;
 * - the shop's window: what they have, a tab for each group, each ware with
 *   its price, Buy where they may, and why not where they may not; asked
 *   before anything of 500 tokens or more; the purse's ranks may be given
 *   back for what was paid, by staff;
 * - "You have earned …" after each win: what has opened since before it.
 *
 * Staff see the tokens, wins and honours on the panel (the World page's
 * Currencies, and each character's page); in the game, "[currency".
 */

const TOKENS = 'pit tokens';
const WINS = 'pit wins';
const HONOURS = 'pit honours';
const SHOP = 'pit quartermaster';
/** How near the stone a bout must be fought. */
const PIT = 10;

declareCurrency({
  name: TOKENS,
  title: 'Pit Tokens',
  scope: 'account-else-character',
  most: 5000,
  graphic: 0x0eed,
  hue: 0x0501,
  file: import.meta.url,
});

// Wins are counted as a currency too, never spent: kept with their history, and shown on the panel.
declareCurrency({
  name: WINS,
  title: 'Pit Wins',
  scope: 'character',
  history: 20,
  graphic: 0x1bfb,
  file: import.meta.url,
});

/** The shard, once the system has started: the honours are asked of holders who may be away, and the herald cries to all. */
let running: { engine: Engine; shard: Shard } | undefined;

/** How many bouts someone has won, in the game or not. */
const wins = (holder: Holder): number =>
  holder.serial !== undefined && running
    ? (currenciesOf(running.engine)?.balance(WINS, holder.serial) ?? 0)
    : 0;

declareUnlocks({
  name: HONOURS,
  title: 'Honours of the Pit',
  scope: 'character',
  entries: [
    {
      key: 'blooded',
      name: 'Blooded',
      needs: 'Win a bout in the pit.',
      earned: (who) => wins(who) >= 1,
      progress: (who) => [Math.min(1, wins(who)), 1],
    },
    {
      key: 'veteran',
      name: 'Veteran of the Pit',
      needs: 'Win ten bouts.',
      requires: ['blooded'],
      earned: (who) => wins(who) >= 10,
      progress: (who) => [Math.min(10, wins(who)), 10],
    },
    {
      key: 'champion',
      name: 'Champion of the Pit',
      needs: 'Win fifty bouts, or buy it once a veteran.',
      requires: ['veteran'],
      price: { currency: TOKENS, amount: 1500 },
      earned: (who) => wins(who) >= 50,
      progress: (who) => [Math.min(50, wins(who)), 50],
    },
    {
      key: 'gilded',
      name: 'A gilded name',
      needs: 'Bought from the Pit Quartermaster, once blooded.',
      requires: ['blooded'],
      hue: 0x0501,
    },
  ],
  file: import.meta.url,
});

declareShop({
  name: SHOP,
  title: 'The Pit Quartermaster',
  currency: TOKENS,
  confirm: 500,
  refunds: true,
  wares: [
    {
      key: 'bandages',
      name: 'Twenty bandages',
      group: 'Supplies',
      price: 40,
      gives: { item: 'bandage', amount: 20 },
    },
    {
      key: 'cloak',
      name: 'A cloak of the pit',
      group: 'Supplies',
      price: 600,
      describe: 'Worn by those who have bled there.',
      gives: { item: 0x1515, hue: 0x0485, name: 'a cloak of the pit' },
    },
    {
      key: 'purse',
      name: 'A deeper purse',
      group: 'Upgrades',
      price: 100,
      describe: 'Two tokens more for every win.',
      graphic: 0x0e76,
      gives: { rank: { most: 5, cost: (rank) => 100 * (rank + 1) } },
    },
    {
      key: 'gilded',
      name: 'A gilded name',
      group: 'Honours',
      price: 200,
      describe: 'Your name shown in gold above you.',
      requires: [`${HONOURS}:blooded`],
      gives: { unlock: [HONOURS, 'gilded'] },
    },
    {
      key: 'proclamation',
      name: "A herald's proclamation",
      group: 'Honours',
      price: 300,
      describe: 'Your championship cried to the whole shard.',
      requires: [`${HONOURS}:champion`],
      gives: {
        run: (who) => {
          if (!running) return 'There is no herald about.';
          running.shard.broadcast(`Hear ye! ${who.name} is Champion of the Pit!`);
          return undefined;
        },
      },
    },
  ],
  file: import.meta.url,
});

/** The pit stone: its keeper's shop, and the ground about it the pit. */
export const pitStone = item('pit stone', {
  name: 'a pit stone',
  graphic: 0x0ed4,
  hue: 0x0455,
  reach: 3,
  onUse(thing: Thing, by: Being) {
    const currencies = currenciesOf(thing.engine);
    if (!currencies) return by.tell('The quartermaster is not about.');
    const honours = currencies
      .standing(HONOURS, by)
      .filter((one) => one.open)
      .map((one) => one.name);
    by.tell(
      `You have won ${currencies.balance(WINS, by)} bouts${honours.length > 0 ? `, and are ${honours.join(', ')}` : ''}.`,
    );
    const problem = currencies.showShop(SHOP, by, { near: thing });
    if (problem) by.tell(problem);
  },
});

export default system(
  'pit-fighting',
  ({ engine, shard, store, command, onDeath, nameAs }) => {
    running = { engine, shard };
    const currencies = () => currenciesOf(engine);
    const stone = (): Thing | undefined => shard.thing(store.get<number>('stone') ?? 0);
    const inPit = (who: Being): boolean => {
      const at = stone()?.spot;
      return at !== undefined && who.map === (at.map ?? 0) && who.distanceTo(at) <= PIT;
    };

    // A win: a bout's tokens (more for a deeper purse), and whatever honour it opens.
    onDeath((victim, killer) => {
      const service = currencies();
      if (!service || !killer || !victim.isPlayer || !killer.isPlayer || killer.is(victim)) return;
      if (!inPit(victim) || !inPit(killer)) return;
      // Asked before the win is counted, so that only what the win opens is said (the first time, nothing is new).
      service.newlyOpen(HONOURS, killer);
      service.add(WINS, killer, 1, `beat ${victim.name}`);
      const tokens = 10 + 2 * service.rank(SHOP, 'purse', killer);
      const paid = service.add(TOKENS, killer, tokens, `a win over ${victim.name}`);
      killer.tell(
        'error' in paid
          ? `You win the bout. ${paid.error}`
          : `You win the bout, and ${paid.change} pit tokens: ${paid.now} in all.`,
      );
      for (const one of service.newlyOpen(HONOURS, killer))
        killer.tell(`You have earned an honour of the pit: ${one.name}.`);
    });

    // A champion is named so; a gilded name has its honour above it.
    nameAs((who) => {
      const service = currencies();
      if (!service || !who.isPlayer) return undefined;
      const open = service.openOf(HONOURS, who);
      if (open.length === 0) return undefined;
      return {
        ...(open.includes('champion') ? { after: '(Champion of the Pit)' } : {}),
        ...(open.includes('gilded') ? { above: '[Gilded]' } : {}),
      };
    });

    command('pit', {
      access: 'gm',
      usage: 'pit place | remove',
      help: 'places the pit stone where you click (the pit is the ground about it), or takes it away',
      run(by, args) {
        const what = args[0]?.toLowerCase();
        if (what === 'remove') {
          const had = stone();
          if (!had) return by.tell('There is no pit stone.');
          had.remove();
          store.delete('stone');
          return by.tell('The pit stone is taken away.');
        }
        if (what !== 'place') return by.tell('Say place or remove.');
        by.pickThen(
          (picked) => {
            const spot = picked?.spot;
            if (!spot) return;
            stone()?.remove();
            const made = shard.create('pit stone', { map: by.map, ...spot });
            if (!made) return by.tell('The stone could not be placed.');
            made.setFixed(true);
            store.set('stone', made.serial);
            by.tell(
              `The pit stone stands where you clicked: the pit is the ground within ${PIT} tiles of it.`,
            );
          },
          'Where should the pit stone stand?',
          { ground: true },
        );
      },
    });
  },
  'The Pit: an example of currencies, unlocks and shops, tokens won in bouts and spent at its quartermaster.',
);
