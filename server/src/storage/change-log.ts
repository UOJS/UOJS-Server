import type { AccountRecord } from '../accounts/account-store.ts';
import type { CorpseRecord } from '../../scripts/game/engines/corpses.ts';
import type { HouseRecord } from '../world/houses.ts';
import type { ItemRecord } from '../world/item.ts';
import type { SpawnerRecord } from '../../scripts/game/engines/npcs.ts';

/**
 * What has changed in memory since the last write to disk.
 *
 * The world lives in memory and the database only makes it durable, so saving
 * means writing what changed, not everything. Each kind of record has one
 * place where it is changed (the item index, the world's character methods,
 * the account store), and that place records the change here.
 */
export class ChangeLog {
  readonly items = new Set<ItemRecord>();
  readonly deletedItems = new Set<number>();
  readonly characters = new Set<number>();
  readonly deletedCharacters = new Set<number>();
  /** Creatures in the world, by serial: what is written of each is asked of the world's creature keeper. */
  readonly creatures = new Set<number>();
  readonly deletedCreatures = new Set<number>();
  readonly accounts = new Set<AccountRecord>();
  /** Lower-cased names, which is how accounts are keyed on disk. */
  readonly deletedAccounts = new Set<string>();
  readonly spawners = new Set<SpawnerRecord>();
  readonly deletedSpawners = new Set<number>();
  readonly corpses = new Set<CorpseRecord>();
  readonly deletedCorpses = new Set<number>();
  readonly houses = new Set<HouseRecord>();
  readonly deletedHouses = new Set<number>();
  /** What scripted systems have changed in what they keep, each as its system and key. */
  readonly scriptData = new Map<string, { system: string; key: string }>();

  item(item: ItemRecord): void {
    this.items.add(item);
  }

  itemDeleted(item: ItemRecord): void {
    this.items.delete(item);
    this.deletedItems.add(item.serial);
  }

  character(serial: number): void {
    this.characters.add(serial);
  }

  characterDeleted(serial: number): void {
    this.characters.delete(serial);
    this.deletedCharacters.add(serial);
  }

  account(account: AccountRecord): void {
    this.deletedAccounts.delete(account.username.toLowerCase());
    this.accounts.add(account);
  }

  creature(serial: number): void {
    this.deletedCreatures.delete(serial);
    this.creatures.add(serial);
  }

  creatureDeleted(serial: number): void {
    this.creatures.delete(serial);
    this.deletedCreatures.add(serial);
  }

  accountDeleted(account: AccountRecord): void {
    this.accounts.delete(account);
    this.deletedAccounts.add(account.username.toLowerCase());
  }

  /**
   * Counted up at every spawner placed, changed or taken away, and never cleared: the world read
   * leaves the spawners out for a caller that has them as they were at this count.
   */
  spawnerEdits = 0;

  spawner(spawner: SpawnerRecord): void {
    this.spawnerEdits++;
    this.spawners.add(spawner);
  }

  spawnerDeleted(id: number): void {
    this.spawnerEdits++;
    for (const spawner of this.spawners) if (spawner.id === id) this.spawners.delete(spawner);
    this.deletedSpawners.add(id);
  }

  corpse(corpse: CorpseRecord): void {
    this.corpses.add(corpse);
  }

  corpseDeleted(serial: number): void {
    for (const corpse of this.corpses) if (corpse.serial === serial) this.corpses.delete(corpse);
    this.deletedCorpses.add(serial);
  }

  house(house: HouseRecord): void {
    this.houses.add(house);
  }

  houseDeleted(serial: number): void {
    for (const house of this.houses) if (house.serial === serial) this.houses.delete(house);
    this.deletedHouses.add(serial);
  }

  /** A scripted system has set or removed one of the things it keeps. */
  script(system: string, key: string): void {
    this.scriptData.set(`${system}\u0000${key}`, { system, key });
  }

  get size(): number {
    return (
      this.scriptData.size +
      this.corpses.size +
      this.deletedCorpses.size +
      this.houses.size +
      this.deletedHouses.size +
      this.spawners.size +
      this.deletedSpawners.size +
      this.items.size +
      this.deletedItems.size +
      this.characters.size +
      this.deletedCharacters.size +
      this.creatures.size +
      this.deletedCreatures.size +
      this.accounts.size +
      this.deletedAccounts.size
    );
  }

  /** Everything marked as changed, taken out of this log: what is marked from now on is a later save's. */
  take(): ChangeLog {
    const taken = new ChangeLog();
    for (const item of this.items) taken.items.add(item);
    for (const serial of this.deletedItems) taken.deletedItems.add(serial);
    for (const serial of this.characters) taken.characters.add(serial);
    for (const serial of this.deletedCharacters) taken.deletedCharacters.add(serial);
    for (const serial of this.creatures) taken.creatures.add(serial);
    for (const serial of this.deletedCreatures) taken.deletedCreatures.add(serial);
    for (const account of this.accounts) taken.accounts.add(account);
    for (const key of this.deletedAccounts) taken.deletedAccounts.add(key);
    for (const spawner of this.spawners) taken.spawners.add(spawner);
    for (const id of this.deletedSpawners) taken.deletedSpawners.add(id);
    for (const corpse of this.corpses) taken.corpses.add(corpse);
    for (const serial of this.deletedCorpses) taken.deletedCorpses.add(serial);
    for (const house of this.houses) taken.houses.add(house);
    for (const serial of this.deletedHouses) taken.deletedHouses.add(serial);
    for (const [id, one] of this.scriptData) taken.scriptData.set(id, one);
    this.clear();
    return taken;
  }

  /**
   * Marks again what was taken and could not be saved. What has been marked since is newer and
   * stands: a record deleted meanwhile stays deleted, and one made anew is not laid under its old self.
   */
  putBack(taken: ChangeLog): void {
    // Things and characters are written as the world then has them, so marking one twice does no harm.
    for (const item of taken.items) this.items.add(item);
    for (const serial of taken.deletedItems) this.deletedItems.add(serial);
    for (const serial of taken.characters) this.characters.add(serial);
    for (const serial of taken.deletedCharacters) this.deletedCharacters.add(serial);
    for (const [id, one] of taken.scriptData) this.scriptData.set(id, one);
    // Of the rest, one marked since, as changed or as deleted, is left as it was marked.
    const back = <T, K>(
      of: ReadonlySet<T>,
      gone: ReadonlySet<K>,
      into: Set<T>,
      intoGone: Set<K>,
      keyOf: (one: T) => K,
    ): void => {
      const newer = new Set([...[...into].map(keyOf), ...intoGone]);
      for (const one of of) if (!newer.has(keyOf(one))) into.add(one);
      for (const key of gone) if (!newer.has(key)) intoGone.add(key);
    };
    back(
      taken.creatures,
      taken.deletedCreatures,
      this.creatures,
      this.deletedCreatures,
      (one) => one,
    );
    back(taken.accounts, taken.deletedAccounts, this.accounts, this.deletedAccounts, (one) =>
      one.username.toLowerCase(),
    );
    back(
      taken.spawners,
      taken.deletedSpawners,
      this.spawners,
      this.deletedSpawners,
      (one) => one.id,
    );
    back(
      taken.corpses,
      taken.deletedCorpses,
      this.corpses,
      this.deletedCorpses,
      (one) => one.serial,
    );
    back(taken.houses, taken.deletedHouses, this.houses, this.deletedHouses, (one) => one.serial);
  }

  clear(): void {
    this.items.clear();
    this.deletedItems.clear();
    this.characters.clear();
    this.deletedCharacters.clear();
    this.creatures.clear();
    this.deletedCreatures.clear();
    this.accounts.clear();
    this.deletedAccounts.clear();
    this.spawners.clear();
    this.deletedSpawners.clear();
    this.corpses.clear();
    this.deletedCorpses.clear();
    this.houses.clear();
    this.deletedHouses.clear();
    this.scriptData.clear();
  }
}
