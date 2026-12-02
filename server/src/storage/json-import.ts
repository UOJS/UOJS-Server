import { existsSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { AccountRecord } from '../accounts/account-store.ts';
import type { Logger } from '../log.ts';
import type { ItemRecord } from '../world/item.ts';
import type { CharacterRecord } from '../world/mobile.ts';
import type { World } from '../world/world.ts';

/**
 * One-time import of the JSON saves used before the SQLite store:
 * accounts.json, and world.json if there is one. The oldest accounts files
 * carried their characters inside them; those are handled too.
 *
 * Everything imported is marked as changed, so the first flush writes it to
 * the database. The JSON files are then renamed, not deleted.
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

/** Returns the imported accounts, or undefined if there was nothing to import. */
export function importJsonSave(
  dataDir: string,
  world: World,
  log: Logger,
): AccountRecord[] | undefined {
  const accountsPath = join(dataDir, 'accounts.json');
  const worldPath = join(dataDir, 'world.json');
  const oldAccounts = readJson<{ accounts: Record<string, OldAccount> }>(accountsPath);
  const oldWorld = readJson<OldWorld>(worldPath);
  if (!oldAccounts && !oldWorld) return undefined;

  for (const character of oldWorld?.characters ?? []) world.addCharacter(character);
  for (const item of oldWorld?.items ?? []) {
    if (item.place.kind !== 'held') world.items.add(item);
  }
  world.nextMobileSerial = Math.max(world.nextMobileSerial, oldWorld?.nextMobileSerial ?? 1);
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

  for (const path of [accountsPath, worldPath]) {
    if (existsSync(path)) renameSync(path, `${path}.imported`);
  }
  log.info(
    `imported the JSON save: ${accounts.length} accounts, ${world.characters.size} characters, ${world.items.size} items; the old files were renamed to *.imported`,
  );
  return accounts;
}
