import { checkSpawnerSpec, system, type SpawnEntry } from '@uojs/server/scripting';

/**
 * Spawn groups: named, weighted lists of what to make ("graveyard undead":
 * zombie 3, skeleton 3, ghoul 1), made once and used by any number of
 * spawners (a spawner's spec says `group`). Changing a group changes every
 * spawner that uses it: their creatures are made again from the group as it
 * now is.
 *
 * Offered as "spawn-groups": `entriesOf(name)` (what the spawners make of a
 * group), `list()`, `save(name, notes, entries)`, `remove(name)` and
 * `usedBy(name)`. Announces `spawn-groups.saved` and `spawn-groups.removed`.
 */

/** A spawn group as it is kept. */
export interface SpawnGroup {
  name: string;
  notes?: string;
  entries: SpawnEntry[];
}

export interface SpawnGroups {
  /** A group's entries, or nothing where there is no group of that name. */
  entriesOf(name: string): readonly SpawnEntry[] | undefined;
  /** Every group, by name, with how many spawners use it. */
  list(): (SpawnGroup & { usedBy: number })[];
  /**
   * Makes a group or changes one of that name: why not, or nothing where it
   * was saved. Its entries are checked as a spawner's are; `known` says what
   * kinds there are, where the caller knows better than a script can (the
   * plain items of the catalogue), and the creatures and items scripts
   * describe if not said.
   */
  save(
    name: string,
    notes: string | undefined,
    entries: unknown,
    known?: (kind: string, item: boolean) => boolean,
  ): string | undefined;
  /** Takes a group away: why not (there is none, or spawners use it), or nothing where it was taken. */
  remove(name: string): string | undefined;
  /** How many spawners use a group. */
  usedBy(name: string): number;
}

/** The most groups a shard keeps. */
const MOST_GROUPS = 500;

export default system(
  'spawn-groups',
  ({ engine, shard, store, provide, use }) => {
    /** The groups by name: read from the store once, and kept in step with it. */
    let groups: Record<string, SpawnGroup> = store.get<Record<string, SpawnGroup>>('groups') ?? {};
    const keep = (next: Record<string, SpawnGroup>): void => {
      groups = next;
      store.set('groups', next);
    };

    /** How many spawners use each group, in one look over them all. */
    const uses = (): Map<string, number> => {
      const counted = new Map<string, number>();
      for (const spawner of engine.spawners()) {
        const group = spawner.spec?.group;
        if (group) counted.set(group, (counted.get(group) ?? 0) + 1);
      }
      return counted;
    };
    const usedBy = (name: string): number =>
      engine.spawners().filter((spawner) => spawner.spec?.group === name).length;

    /** What a script knows of: the creature kinds, the item kinds scripts describe, the short item names, and graphics. */
    const knownToScripts = (kind: string, item: boolean): boolean => {
      if (!item) return engine.creatureKinds().includes(kind);
      if (/^0x[0-9a-f]{1,4}$/i.test(kind)) return Number(kind) > 0;
      return engine.itemKindNames().includes(kind) || Object.hasOwn(engine.shortItemNames(), kind);
    };

    function save(
      name: string,
      notes: string | undefined,
      entries: unknown,
      known: (kind: string, item: boolean) => boolean = knownToScripts,
    ): string | undefined {
      const named = typeof name === 'string' ? name.trim() : '';
      if (!named) return 'A spawn group needs a name.';
      if (named.length > 80) return "A spawn group's name may be at most 80 letters.";
      const said = typeof notes === 'string' ? notes.trim() : '';
      if (said.length > 2000) return 'Its notes may be at most 2000 letters.';
      if (!Array.isArray(entries) || entries.length === 0)
        return 'A spawn group needs at least one entry.';
      const checked = checkSpawnerSpec({ entries }, known);
      if ('problem' in checked) return checked.problem;
      const before = Object.hasOwn(groups, named) ? groups[named] : undefined;
      if (!before && Object.keys(groups).length >= MOST_GROUPS)
        return `A shard may keep at most ${MOST_GROUPS} spawn groups.`;
      const group: SpawnGroup = {
        name: named,
        ...(said ? { notes: said } : {}),
        entries: checked.spec.entries ?? [],
      };
      keep({ ...groups, [named]: group });
      // What uses it makes its creatures again from the group as it now is.
      let remade = 0;
      if (before && JSON.stringify(before.entries) !== JSON.stringify(group.entries)) {
        const creatures = use<{ respawn(id: number): boolean }>('creatures');
        for (const spawner of engine.spawners())
          if (spawner.spec?.group === named && creatures?.respawn(spawner.id)) remade++;
      }
      shard.emit('saved', {
        name: named,
        entries: group.entries.length,
        made: before === undefined,
        remade,
      });
      return undefined;
    }

    function remove(name: string): string | undefined {
      if (!Object.hasOwn(groups, name)) return `There is no spawn group "${name}".`;
      const using = usedBy(name);
      if (using > 0)
        return `${using} spawner${using === 1 ? ' uses' : 's use'} the spawn group "${name}": change ${using === 1 ? 'it' : 'them'} first.`;
      const rest = { ...groups };
      delete rest[name];
      keep(rest);
      shard.emit('removed', { name });
      return undefined;
    }

    provide('spawn-groups', {
      entriesOf: (name) => (Object.hasOwn(groups, name) ? groups[name]!.entries : undefined),
      list: () => {
        const counted = uses();
        return Object.values(groups)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((group) => ({ ...group, usedBy: counted.get(group.name) ?? 0 }));
      },
      save,
      remove,
      usedBy,
    } satisfies SpawnGroups);
  },
  'Spawn groups: named, weighted lists of creatures and items that any number of spawners make from, changed in one place.',
);
