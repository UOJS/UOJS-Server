import { existsSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { AccountRecord } from '../accounts/account-store.ts';
import type { SqliteStore } from './sqlite-store.ts';
import type { Logger } from '../log.ts';
import type { ItemRecord } from '../world/item.ts';
import type { CharacterRecord } from '../world/mobile.ts';
import type { World } from '../world/world.ts';

/**
 * One-time import of the JSON saves used before the SQLite store:
 * accounts.json, and world.json if there is one. The oldest accounts files
 * carried their characters inside them; those are handled too.
 *
 * Commit every imported record before archiving either input. A schema-only
 * database may be the result of an interrupted import by an older server.
 */

interface OldAccount extends Omit<AccountRecord, 'characters'> {
  characters: (number | CharacterRecord | null)[];
}

interface OldWorld {
  nextMobileSerial: number;
  nextItemSerial: number;
  characters: CharacterRecord[];
  items: ItemRecord[];
}

function readJson<T>(path: string): T | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : undefined;
}

export function importJsonSave(
  dataDir: string,
  world: World,
  store: SqliteStore,
  log: Logger,
): AccountRecord[] | undefined {
  const paths = ['accounts.json', 'world.json'].map((name) => join(dataDir, name));
  // Each bit marks a live source whose rename still needs to finish.
  const archive = (mask: number): void => {
    for (const [i, path] of paths.entries()) {
      if (mask & (1 << i) && existsSync(path)) {
        if (existsSync(`${path}.imported`)) throw new Error(`Archive already exists for ${path}`);
        renameSync(path, `${path}.imported`);
      }
    }
    if (mask) store.finishJsonArchive();
  };
  const pending = store.jsonArchiveMask();
  if (pending !== undefined) {
    archive(pending);
    return undefined;
  }
  if (!store.emptyForJsonImport()) return undefined;

  let mask = 0;
  const sources = paths.map((path, i) => {
    if (!existsSync(path)) return `${path}.imported`;
    if (existsSync(`${path}.imported`)) throw new Error(`Ambiguous legacy saves for ${path}`);
    mask |= 1 << i;
    return path;
  });
  const oldAccounts = readJson<{ accounts: Record<string, OldAccount>; nextMobileSerial?: number }>(
    sources[0]!,
  );
  const oldWorld = readJson<OldWorld>(sources[1]!);
  if (!oldAccounts && !oldWorld) return undefined;

  for (const character of oldWorld?.characters ?? []) world.addCharacter(character);
  for (const item of oldWorld?.items ?? []) {
    if (item.place.kind !== 'held') world.items.add(item);
  }
  world.nextMobileSerial = Math.max(
    world.nextMobileSerial,
    oldWorld?.nextMobileSerial ?? 1,
    oldAccounts?.nextMobileSerial ?? 1,
  );
  world.items.nextSerial = Math.max(world.items.nextSerial, oldWorld?.nextItemSerial ?? 0);

  const accounts: AccountRecord[] = [];
  for (const old of Object.values(oldAccounts?.accounts ?? {})) {
    const characters = old.characters.map((entry) => {
      if (entry === null || typeof entry === 'number') return entry;
      world.addCharacter(entry);
      world.nextMobileSerial = Math.max(world.nextMobileSerial, entry.serial + 1);
      return entry.serial;
    });
    accounts.push({ ...old, characters });
  }

  for (const account of accounts) world.changes.account(account);
  store.flush(world, mask);
  archive(mask);
  log.info(
    `imported the JSON save: ${accounts.length} accounts, ${world.characters.size} characters, ${world.items.size} items; the old files were renamed to *.imported`,
  );
  return accounts;
}
