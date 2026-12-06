import type { DatabaseSync } from 'node:sqlite';

/**
 * What the accounts tool's `rename` (accounts/cli.ts) changes besides the account itself: the
 * game's records that name the account, in a stopped shard's world.db. Only the places that hold
 * an account's name are changed, each in the form its script keeps it (as the account is written,
 * or in small letters), and a name is matched whatever its capitals. A character's name, or any
 * other text that happens to be the same word, is left alone.
 *
 * The places are those the scripts write (server/scripts/game); a script that keeps an account's
 * name somewhere new adds its place here.
 */

/** How a script keeps the name: as the account is written, or in small letters. */
type Form = 'typed' | 'lower';

/** A key that ends in the account's name, after `prefix`, in one system or (no system) any. */
interface KeyPlace {
  system?: string;
  prefix: string;
  form: Form;
}

const KEY_PLACES: readonly KeyPlace[] = [
  { system: 'factions', prefix: 'banned:', form: 'lower' },
  { system: 'schedule', prefix: 'cooldowns:', form: 'lower' },
  { system: 'young', prefix: 'account:', form: 'typed' },
  { system: 'veteran-rewards', prefix: 'chosen:', form: 'typed' },
  { system: 'account-vaults', prefix: 'tokens:', form: 'typed' },
  { system: 'bulk-orders', prefix: 'endlessDay:', form: 'typed' },
  // Britannian Survivors keeps the games library's account records in small letters.
  { system: 'britannian-survivors', prefix: 'account:', form: 'lower' },
  // Staff's own buttons and places (admin/staff-buttons.ts).
  { system: '~staff-prefs', prefix: 'account:', form: 'lower' },
  // The games library (scripts/game/games): each game's own system, as the account is written.
  { prefix: 'account:', form: 'typed' },
];

/** The currencies' records of an account's holdings: `<what>|<currency or set>|a:<account>`. */
const CURRENCY_KEY = /^([a-z])\|([^|]*)\|a:(.+)$/;

/** Where in a value the account's name is, for a record of one system. */
type ValuePlace = (value: unknown, rename: Renamer) => unknown;

interface Renamer {
  /** The new name if `name` is the account's, in the same form; otherwise `name`. */
  name(name: unknown, form?: Form): unknown;
  /** An object with the account's name as one of its keys, that key renamed. */
  keyed(value: unknown, form?: Form): unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** `value[field]` changed by `change`, in a copy; the value as it was if it has no such field. */
const field = (value: unknown, name: string, change: (one: unknown) => unknown): unknown =>
  isObject(value) && name in value ? { ...value, [name]: change(value[name]) } : value;

const each = (value: unknown, change: (one: unknown) => unknown): unknown =>
  Array.isArray(value) ? value.map(change) : value;

/** Values that name accounts, by system and then by the record's key. */
const VALUE_PLACES: readonly {
  system?: string;
  key: (key: string) => boolean;
  place: ValuePlace;
}[] = [
  // A faction member's record, and the votes in a faction's election.
  {
    system: 'factions',
    key: (key) => key.startsWith('member:'),
    place: (value, r) => field(value, 'account', (one) => r.name(one)),
  },
  {
    system: 'factions',
    key: (key) => key.startsWith('faction:'),
    place: (value, r) =>
      field(value, 'election', (election) =>
        field(election, 'candidates', (candidates) =>
          each(candidates, (candidate) =>
            field(candidate, 'votes', (votes) => each(votes, (one) => r.name(one))),
          ),
        ),
      ),
  },
  // A city's election: who stands, who endorsed and who voted.
  {
    system: 'city-loyalty',
    key: (key) => key.startsWith('election:'),
    place: (value, r) =>
      field(value, 'candidates', (candidates) =>
        each(candidates, (candidate) => {
          const byAccount = (one: unknown) => field(one, 'account', (name) => r.name(name));
          let changed = byAccount(candidate);
          changed = field(changed, 'endorsements', (list) => each(list, byAccount));
          return field(changed, 'votes', (list) => each(list, byAccount));
        }),
      ),
  },
  // A young player's character: whose account it is.
  {
    system: 'young',
    key: (key) => key.startsWith('character:'),
    place: (value, r) => r.name(value),
  },
  // New Magincia's plots: who entered for each, and who won.
  {
    system: 'new-magincia',
    key: (key) => key.startsWith('plot:'),
    place: (value, r) =>
      field(
        field(value, 'accounts', (accounts) =>
          isObject(accounts)
            ? Object.fromEntries(Object.entries(accounts).map(([at, one]) => [at, r.name(one)]))
            : accounts,
        ),
        'winnerAccount',
        (one) => r.name(one),
      ),
  },
  // The Magincia bazaar: stall owners and their bids, the bids waiting, the gold held back.
  {
    system: 'magincia-bazaar',
    key: (key) => key.startsWith('stall:'),
    place: (value, r) =>
      field(
        field(value, 'ownerAccount', (one) => r.name(one)),
        'bids',
        (bids) => each(bids, (bid) => field(bid, 'account', (one) => r.name(one))),
      ),
  },
  {
    system: 'magincia-bazaar',
    key: (key) => key === 'next',
    place: (value, r) => each(value, (bid) => field(bid, 'account', (one) => r.name(one))),
  },
  {
    system: 'magincia-bazaar',
    key: (key) => key === 'reserves',
    place: (value, r) => r.keyed(value),
  },
  // Help pages: whose account sent each.
  {
    system: 'help',
    key: (key) => key === 'pages',
    place: (value, r) => each(value, (page) => field(page, 'account', (one) => r.name(one))),
  },
  // Points and purchases by account.
  {
    system: 'forsaken-foes',
    key: (key) => key === 'sandBought',
    place: (value, r) => r.keyed(value),
  },
  {
    system: 'cleanup-britannia',
    key: (key) => key === 'exchange',
    place: (value, r) => r.keyed(value),
  },
  // The currencies' list of who has been written through a currency's own store.
  {
    system: 'currencies',
    key: (key) => key.startsWith('w|'),
    place: (value, r) =>
      each(value, (held) =>
        typeof held === 'string' && held.startsWith('a:')
          ? `a:${String(r.name(held.slice(2), 'lower'))}`
          : held,
      ),
  },
  // The games library's seasons, in any game's system: standings by account, and champions.
  {
    key: (key) => key === 'season-champions',
    place: (value, r) =>
      each(value, (season) =>
        field(season, 'top', (top) =>
          each(top, (champion) => field(champion, 'owner', (one) => r.name(one))),
        ),
      ),
  },
  {
    key: (key) => /^season-\d/.test(key),
    place: (value, r) => r.keyed(value),
  },
];

/** What scripts keep on an item that is an account's name: whose vault, deed, soulstone or mannequin it is. */
const ITEM_PROPS: readonly string[] = ['account', 'mannequinAccount'];

export interface RenamedRecords {
  /** The game's records changed: "system: key" or "system: key is now key2". */
  records: string[];
  /** How many items were bound to the account. */
  items: number;
}

/**
 * Renames the account `old` to `to` in the game's records and items of a world database, inside
 * the caller's transaction. `old` is the account's name as the world has it.
 */
export function renameAccountRecords(db: DatabaseSync, old: string, to: string): RenamedRecords {
  const lowerOld = old.toLowerCase();
  const isOld = (name: unknown): name is string =>
    typeof name === 'string' && name.toLowerCase() === lowerOld;
  const renamer: Renamer = {
    name: (name, form = 'typed') =>
      isOld(name) ? (form === 'lower' ? to.toLowerCase() : to) : name,
    keyed: (value, form = 'typed') => {
      if (!isObject(value)) return value;
      const renamed: Record<string, unknown> = {};
      for (const [key, one] of Object.entries(value)) {
        const next = String(renamer.name(key, form));
        // Kept under both, its own entry is the one kept.
        if (next !== key && next in value) continue;
        renamed[next] = one;
      }
      return renamed;
    },
  };

  const keyFor = (system: string, key: string): string => {
    const currency = CURRENCY_KEY.exec(key);
    if (system === 'currencies' && currency && isOld(currency[3]))
      return `${currency[1]}|${currency[2]}|a:${to.toLowerCase()}`;
    for (const place of KEY_PLACES) {
      if (place.system !== undefined && place.system !== system) continue;
      if (!key.startsWith(place.prefix)) continue;
      const name = key.slice(place.prefix.length);
      // The first place that is this record's says how it is kept, whether or not it names the account.
      return isOld(name) ? `${place.prefix}${place.form === 'lower' ? to.toLowerCase() : to}` : key;
    }
    return key;
  };

  const records = db.prepare('SELECT system, key, value FROM script_data').all() as {
    system: string;
    key: string;
    value: string;
  }[];
  const changed: string[] = [];
  const drop = db.prepare('DELETE FROM script_data WHERE system = ? AND key = ?');
  const put = db.prepare(
    `INSERT INTO script_data (system, key, value) VALUES (?, ?, ?)
     ON CONFLICT (system, key) DO UPDATE SET value = excluded.value`,
  );
  for (const record of records) {
    const key = keyFor(record.system, record.key);
    let parsed: unknown;
    try {
      parsed = JSON.parse(record.value);
    } catch {
      continue;
    }
    for (const place of VALUE_PLACES)
      if ((place.system === undefined || place.system === record.system) && place.key(record.key))
        parsed = place.place(parsed, renamer);
    const value = JSON.stringify(parsed);
    if (key === record.key && value === record.value) continue;
    drop.run(record.system, record.key);
    put.run(record.system, key, value);
    changed.push(`${record.system}: ${record.key}${key !== record.key ? ` is now ${key}` : ''}`);
  }

  let items = 0;
  const bound = db
    .prepare(
      `SELECT serial, data FROM items WHERE data IS NOT NULL AND (${ITEM_PROPS.map(
        () => "lower(json_extract(data, '$.props.' || ?)) = ?",
      ).join(' OR ')})`,
    )
    .all(...ITEM_PROPS.flatMap((prop) => [prop, lowerOld])) as { serial: number; data: string }[];
  const putItem = db.prepare('UPDATE items SET data = ? WHERE serial = ?');
  for (const row of bound) {
    const data = JSON.parse(row.data) as { props?: Record<string, unknown> };
    const props = { ...data.props };
    for (const prop of ITEM_PROPS) if (isOld(props[prop])) props[prop] = to;
    putItem.run(JSON.stringify({ ...data, props }), row.serial);
    items++;
  }
  return { records: changed, items };
}
