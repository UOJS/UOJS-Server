/**
 * Saves a world over and over on the store's own thread until it is killed, for store-thread.test.ts:
 * run with the database's path. Each save moves gold from one purse to the other, and says its number
 * once it is on disk.
 */
import { join } from 'node:path';
import { Journal } from '../../src/storage/journal.ts';
import { SqliteStore } from '../../src/storage/sqlite-store.ts';
import { World } from '../../src/world/world.ts';
import { TEST_MAPS } from './terrain.ts';

const dir = process.argv[2]!;
const store = SqliteStore.open(join(dir, 'world.db'));
const world = new World(TEST_MAPS);
store.load(world);
store.startJournal(Journal.open(dir));
store.writeApart(50);
const [one, other] =
  world.items.size > 0
    ? [...world.items.all()]
    : [1000, 0].map((amount, x) =>
        world.items.create(0x0eed, { kind: 'world', map: 0, x, y: 0, z: 0 }, amount),
      );
for (let at = other!.amount + 1; ; at++) {
  one!.amount = 1000 - at;
  other!.amount = at;
  world.changes.item(one!);
  world.changes.item(other!);
  // Enough besides that a save takes a while to write.
  for (let i = 0; i < 300; i++)
    world.setScriptData('filler', `${i}`, { at, text: 'x'.repeat(200) });
  await store.saveApart(world);
  process.stdout.write(`${at}\n`);
  if (at % 5 === 0) void store.closeBatchApart();
}
