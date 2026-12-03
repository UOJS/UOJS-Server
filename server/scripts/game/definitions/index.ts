import { system } from '@uojs/server/scripting';
import {
  definitionKind,
  definitionKinds,
  definitionKindsVersion,
  numbersAt,
  type DefinitionNumber,
  type Definitions,
  type Draft,
  type SavedDefinition,
} from './_api.ts';

/**
 * Keeps the definitions staff make on the panel (`_api.ts`), of every kind:
 * checks each as it is saved (its numbers at their least, default and most),
 * makes it live at once, and makes every one live again as the scripts
 * start or are read again (and as a kind is declared later than this system
 * starts). One whose kind is gone is kept, not lost, until its kind is back.
 */

/** A name: plain words, not too long. */
const NAME = /^[a-z0-9][a-z0-9 '-]{1,38}[a-z0-9]$/i;
const KEY = /^[a-z][a-z0-9]{0,15}$/i;
const MOST_NUMBERS = 8;

export default system(
  'definitions',
  ({ engine, store, every, provide }) => {
    const all = (): SavedDefinition[] => store.get<SavedDefinition[]>('saved') ?? [];
    const same = (a: { kind: string; name: string }, b: { kind: string; name: string }): boolean =>
      a.kind.toLowerCase() === b.kind.toLowerCase() &&
      a.name.toLowerCase() === b.name.toLowerCase();

    /** Makes the saved ones of each kind live, once for each declaring of the kinds. */
    let appliedAt = -1;
    const applyAll = (): void => {
      if (appliedAt === definitionKindsVersion()) return;
      appliedAt = definitionKindsVersion();
      for (const saved of all()) {
        const kind = definitionKind(saved.kind);
        if (!kind) continue;
        engine.attempt(`definitions: ${saved.kind} ${saved.name}`, () => {
          kind.apply(saved);
        });
      }
    };
    applyAll();
    every(2, applyAll);

    /** What is wrong with a draft's numbers; nothing if they are right. */
    function numbersWrong(numbers: Draft['numbers']): string | undefined {
      const entries = Object.entries(numbers ?? {});
      if (entries.length > MOST_NUMBERS) return `It has at most ${MOST_NUMBERS} numbers.`;
      for (const [key, spec] of entries) {
        if (!KEY.test(key)) return `A number's name, ${key}, is to be a word.`;
        const [least, most, def] = [Number(spec?.least), Number(spec?.most), Number(spec?.default)];
        if (![least, most, def].every(Number.isFinite) || least > most || def < least || def > most)
          return `The number ${key} is to have a least, a most and a default between them.`;
      }
      return undefined;
    }

    const check: Definitions['check'] = (draft) => {
      const kind = definitionKind(String(draft.kind ?? ''));
      if (!kind) return `There is no kind of definition called ${draft.kind}.`;
      const wrong = numbersWrong(draft.numbers);
      if (wrong) return wrong;
      for (const which of ['least', 'default', 'most'] as const) {
        let said: string | undefined;
        try {
          said = kind.check(draft, numbersAt(draft, which));
        } catch (error) {
          said = error instanceof Error ? error.message : String(error);
        }
        if (said)
          return Object.keys(draft.numbers ?? {}).length > 0
            ? `${said} (its numbers at their ${which})`
            : said;
      }
      return undefined;
    };

    const service: Definitions = {
      kinds: definitionKinds,
      list: (kind) =>
        all().filter((one) => kind === undefined || one.kind.toLowerCase() === kind.toLowerCase()),
      check,
      summary(draft) {
        const kind = definitionKind(String(draft.kind ?? ''));
        if (!kind?.summary) return [];
        try {
          return kind.summary(draft, numbersAt(draft, 'default'));
        } catch {
          return [];
        }
      },
      save(draft, by, options = {}) {
        const kind = definitionKind(String(draft.kind ?? ''));
        if (!kind) return { error: `There is no kind of definition called ${draft.kind}.` };
        const name = String(draft.name ?? '').trim();
        if (!NAME.test(name))
          return {
            error: 'Give it a name of 3 to 40 letters, numbers, spaces, hyphens or apostrophes.',
          };
        const before = all().find((one) => same(one, { kind: kind.kind, name }));
        // Renamed onto the name of another: refused, not put in its place.
        if (
          before &&
          options.renamedFrom &&
          options.renamedFrom.trim().toLowerCase() !== name.toLowerCase()
        )
          return {
            error: `There is already ${/^[aeiou]/i.test(kind.title) ? 'an' : 'a'} ${kind.title.toLowerCase()} called ${before.name}: choose another name, or delete that one first.`,
          };
        if (!before && kind.taken?.(name))
          return {
            error: `${name} is the game's own ${kind.title.toLowerCase()}: choose another name.`,
          };
        const numbers: Record<string, DefinitionNumber> = {};
        for (const [key, spec] of Object.entries(draft.numbers ?? {}))
          numbers[key] = {
            label: String(spec?.label || key),
            least: Number(spec?.least),
            most: Number(spec?.most),
            default: Number(spec?.default),
          };
        const clean: Draft = {
          kind: kind.kind,
          name,
          description: String(draft.description ?? '').slice(0, 200),
          group: String(draft.group ?? '')
            .trim()
            .slice(0, 30),
          numbers,
          definition: draft.definition,
        };
        const wrong = check(clean);
        if (wrong) return { error: wrong };
        const saved: SavedDefinition = {
          ...clean,
          by,
          at: new Date(engine.wallClock() * 1000).toISOString(),
        };
        const renamed =
          options.renamedFrom && options.renamedFrom.toLowerCase() !== name.toLowerCase()
            ? all().find((one) => same(one, { kind: kind.kind, name: options.renamedFrom! }))
            : undefined;
        store.set('saved', [
          ...all().filter((one) => !same(one, saved) && (!renamed || !same(one, renamed))),
          saved,
        ]);
        if (renamed) kind.remove(renamed.name);
        kind.apply(saved);
        engine.announce('definition.saved', { by, kind: kind.kind, name, new: !before });
        return { saved: name, new: !before };
      },
      remove(kindName, name, by) {
        const found = all().find((one) => same(one, { kind: kindName, name: name.trim() }));
        if (!found) return { error: `There is no ${kindName} made on the panel called ${name}.` };
        store.set(
          'saved',
          all().filter((one) => !same(one, found)),
        );
        definitionKind(found.kind)?.remove(found.name);
        engine.announce('definition.deleted', { by, kind: found.kind, name: found.name });
        return `${found.name} is deleted.`;
      },
    };
    provide<Definitions>('definitions', service);
  },
  'Definitions made on the panel (effects, encounters and more): checked, kept with the shard, and made live.',
);
