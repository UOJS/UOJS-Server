/**
 * Looking back: what a character wore and carried, had in their bank and kept in their houses at a
 * moment the journal has, read from the backup made before it with the journal's batches laid over
 * it, without touching the world.
 *
 * Reading goes through the batches in between, which can be many, so it is done on a worker thread
 * (`lookBack`), and the game does not pause for it. `readAt` is the reading itself.
 */

import { Worker } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { Journal, baseFor } from './journal.ts';

/** A thing as it was: what it was, how many, where on its holder, and what was in it. */
export interface LookedItem {
  serial: number;
  itemId: number;
  hue: number;
  amount: number;
  /** Worn (on its layer), or in its container (at x, y). */
  worn: boolean;
  layer?: number;
  x: number;
  y: number;
  fixed: boolean;
  /** What it knew, as JSON; null for most. */
  data: string | null;
  contents: LookedItem[];
}

export interface LookedCharacter {
  /** The moment looked at: its batch, and when it closed. */
  moment: { seq: number; at: number };
  character: { serial: number; name: string; map: number; x: number; y: number; z: number };
  /** What they wore and carried, with what was in each (the pack and all in it). */
  items: LookedItem[];
  /** Their bank box, with what was in it; null if they had none. */
  bank: LookedItem | null;
  /** The houses they owned, each with what was locked down or secure in it and its trash barrel. */
  houses: LookedHouse[];
}

/** A house a character owned at a moment, and what was kept in it. */
export interface LookedHouse {
  serial: number;
  name: string;
  map: number;
  x: number;
  y: number;
  items: LookedItem[];
}

/** The layer a bank box is worn on. */
const BANK_LAYER = 0x1d;

type Row = Record<string, string | number | null>;

/** The reading itself: a character at a moment, or why it cannot be read. */
export function readAt(
  dataDir: string,
  backupsDir: string,
  serial: number,
  seq: number,
  schema: number,
): LookedCharacter | string {
  const journal = Journal.open(dataDir);
  try {
    const moment = journal.batches().find((one) => one.seq === seq);
    if (!moment) return 'The journal does not have that moment.';
    const base = baseFor(journal, backupsDir, seq, schema);
    if (typeof base === 'string') return `${base[0]!.toUpperCase()}${base.slice(1)}.`;
    // The rows that changed between the backup and the moment, newest winning.
    const overlay = new Map<string, Row | null>();
    for (let at = base.open; at <= seq; at++)
      for (const { t, k, r } of journal.rows(at))
        if (t === 'items' || t === 'characters' || t === 'houses' || t === 'script_data')
          overlay.set(`${t}:${k.map(String).join('/')}`, r);
    const inside = new Map<number, Row[]>();
    for (const [key, row] of overlay) {
      if (!key.startsWith('items:') || row === null || row['parent'] === null) continue;
      const parent = Number(row['parent']);
      inside.set(parent, [...(inside.get(parent) ?? []), row]);
    }
    const db = new DatabaseSync(base.file, { readOnly: true });
    try {
      const characterRow =
        overlay.get(`characters:${serial}`) ??
        (overlay.has(`characters:${serial}`)
          ? null
          : (db.prepare('SELECT * FROM characters WHERE serial = ?').get(serial) as
              Row | undefined));
      if (!characterRow) return 'That character did not exist at that moment.';
      const byParent = db.prepare('SELECT * FROM items WHERE parent = ?');
      const bySerial = db.prepare('SELECT * FROM items WHERE serial = ?');
      const seen = new Set<number>();
      const looked = (row: Row): LookedItem => {
        const item = Number(row['serial']);
        const worn = Number(row['kind']) === 2;
        return {
          serial: item,
          itemId: Number(row['item_id']),
          hue: Number(row['hue']),
          amount: Number(row['amount']),
          worn,
          ...(worn ? { layer: Number(row['extra']) } : {}),
          x: Number(row['x']),
          y: Number(row['y']),
          fixed: (Number(row['flags'] ?? 0) & 1) === 1,
          data: typeof row['data'] === 'string' ? row['data'] : null,
          contents: childrenOf(item),
        };
      };
      const childrenOf = (parent: number): LookedItem[] => {
        const rows = [
          // As the backup had them, but for those the batches changed...
          ...(byParent.all(parent) as Row[]).filter(
            (row) => !overlay.has(`items:${String(row['serial'])}`),
          ),
          // ...which are where the batches put them.
          ...(inside.get(parent) ?? []),
        ];
        const items: LookedItem[] = [];
        for (const row of rows) {
          const item = Number(row['serial']);
          if (seen.has(item)) continue;
          seen.add(item);
          items.push(looked(row));
        }
        return items.sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.serial - b.serial);
      };
      /** A row as it was at the moment, from the batches or else the backup; null if there was none. */
      const rowOf = (table: string, key: string, read: () => Row | undefined): Row | null =>
        overlay.has(`${table}:${key}`) ? overlay.get(`${table}:${key}`)! : (read() ?? null);
      const worn = childrenOf(serial);
      const bank = worn.find((item) => item.worn && item.layer === BANK_LAYER) ?? null;
      // The houses they owned: as the backup had them but for those the batches changed, and those.
      const houseRows = [
        ...(db.prepare('SELECT * FROM houses WHERE owner = ?').all(serial) as Row[]).filter(
          (row) => !overlay.has(`houses:${String(row['serial'])}`),
        ),
        ...[...overlay]
          .filter(
            ([key, row]) =>
              key.startsWith('houses:') && row !== null && Number(row['owner']) === serial,
          )
          .map(([, row]) => row!),
      ];
      const kept = db.prepare("SELECT * FROM script_data WHERE system = 'houses' AND key = ?");
      const houses = houseRows
        .map((row): LookedHouse => {
          const house = Number(row['serial']);
          const record = rowOf(
            'script_data',
            `houses/house:${house}`,
            () => kept.get(`house:${house}`) as Row | undefined,
          );
          let serials: number[] = [];
          try {
            const data = record
              ? (JSON.parse(String(record['value'])) as {
                  lockdowns?: Record<string, unknown>;
                  secures?: Record<string, unknown>;
                  trash?: number;
                })
              : {};
            serials = [
              ...Object.keys(data.lockdowns ?? {}),
              ...Object.keys(data.secures ?? {}),
            ].map(Number);
            if (typeof data.trash === 'number') serials.push(data.trash);
          } catch {
            serials = [];
          }
          const items: LookedItem[] = [];
          for (const one of new Set(serials)) {
            if (seen.has(one)) continue;
            const item = rowOf('items', String(one), () => bySerial.get(one) as Row | undefined);
            if (!item) continue;
            seen.add(one);
            items.push(looked(item));
          }
          return {
            serial: house,
            name: String(row['name']),
            map: Number(row['map']),
            x: Number(row['x']),
            y: Number(row['y']),
            items: items.sort((a, b) => a.serial - b.serial),
          };
        })
        .sort((a, b) => a.serial - b.serial);
      return {
        moment: { seq: moment.seq, at: moment.at },
        character: {
          serial,
          name: String(characterRow['name']),
          map: Number(characterRow['map']),
          x: Number(characterRow['x']),
          y: Number(characterRow['y']),
          z: Number(characterRow['z']),
        },
        items: worn.filter((item) => item !== bank),
        bank,
        houses,
      };
    } finally {
      db.close();
    }
  } finally {
    journal.close();
  }
}

/** The same, on a worker thread. */
export function lookBack(
  dataDir: string,
  backupsDir: string,
  serial: number,
  seq: number,
  schema: number,
): Promise<LookedCharacter | string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./look-back-worker.ts', import.meta.url), {
      workerData: { dataDir, backupsDir, serial, seq, schema },
    });
    worker.once('message', (answer: LookedCharacter | string) => {
      resolve(answer);
      void worker.terminate();
    });
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`looking back stopped with code ${code}`));
    });
  });
}
