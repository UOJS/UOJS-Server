import { CHARACTER_GROUPS } from './api.ts';
import type { ApiAction, ApiParam, ApiRead, ApiValues, CharacterGroup, SystemApi } from './api.ts';

/**
 * The reads and actions systems offer the panel and the API (`api`): kept
 * by system, checked as they are offered, and what is sent to them checked
 * against their parameters before a script is asked. The HTTP side is the
 * admin API's (`/api/scripts/apis`, `/read`, `/act`); this knows nothing of
 * requests.
 */

/** A name a read, an action or an event of a system's may have. */
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** What is wrong, with the status the API answers it with. */
export interface ApiFault {
  error: string;
  status: 400 | 403 | 404 | 409 | 500;
}

/** A parameter as the API lists it: everything but nothing that runs. */
export type ListedParam = ApiParam & { name: string };

export interface ListedApi {
  system: string;
  reads: { name: string; summary: string; character: boolean; params: ListedParam[] }[];
  actions: {
    name: string;
    summary: string;
    label: string;
    confirm: string | null;
    character: boolean;
    person: boolean;
    access: 'gm' | 'admin';
    params: ListedParam[];
  }[];
  /** Each event by its whole type (`<system>.<name>`). */
  events: Record<string, string>;
  /** How it stands on a character's page (its title, group and whether it has a page of its own), or null for nowhere of its own there. */
  character: { title: string; group: CharacterGroup; page: boolean; view: boolean } | null;
  /** The script it was offered by, from the scripts folder: what it defines elsewhere (its currencies, say) is known as its by this. */
  file: string | null;
}

/** A system's line on a character's page, as the API answers it. */
export interface CharacterStanding {
  system: string;
  title: string;
  group: CharacterGroup;
  page: boolean;
  /** Where they stand with it, in a line; null when they have nothing in it. */
  summary: string | null;
  /** Set where the script went wrong saying it: its error is listed with the scripts'. */
  failed?: true;
}

/** A system's page of a character as the API answers it: only words and numbers, in its shape. */
export interface CleanView {
  stats: { label: string; value: string; note: string | null }[];
  sections: {
    title: string;
    text: string | null;
    facts: { label: string; value: string }[];
    table: { columns: string[]; rows: string[][] } | null;
    actions: string[];
  }[];
}

const MOST = { stats: 8, sections: 20, facts: 60, columns: 12, rows: 500, words: 400 };

/** Words of a view: a string or a number as the panel shows it, cut short where long; null for neither. */
const viewWords = (value: unknown): string | null =>
  typeof value === 'string'
    ? value.slice(0, MOST.words)
    : typeof value === 'number' && Number.isFinite(value)
      ? value.toLocaleString('en-GB', { maximumFractionDigits: 2 })
      : null;

const listOf = (value: unknown, most: number): unknown[] =>
  Array.isArray(value) ? value.slice(0, most) : [];

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;

/**
 * What a system's `character.view` gave, made into what the panel may draw: anything that is not words
 * or a number where they belong is left out, as are actions it does not offer on a character, and the
 * lists are kept to sensible lengths. Null where it gave nothing to show.
 */
export function cleanView(given: unknown, actions: ReadonlySet<string>): CleanView | null {
  if (typeof given !== 'object' || given === null) return null;
  const stats = listOf(field(given, 'stats'), MOST.stats).flatMap((one) => {
    const label = viewWords(field(one, 'label'));
    const value = viewWords(field(one, 'value'));
    return label !== null && value !== null
      ? [{ label, value, note: viewWords(field(one, 'note')) }]
      : [];
  });
  const sections = listOf(field(given, 'sections'), MOST.sections).flatMap((one) => {
    const title = viewWords(field(one, 'title'));
    if (title === null) return [];
    const facts = listOf(field(one, 'facts'), MOST.facts).flatMap((fact) => {
      const label = viewWords(field(fact, 'label'));
      const value = viewWords(field(fact, 'value'));
      return label !== null && value !== null ? [{ label, value }] : [];
    });
    const given = field(one, 'table');
    const columns = listOf(field(given, 'columns'), MOST.columns).map((c) => viewWords(c) ?? '');
    const table =
      columns.length > 0
        ? {
            columns,
            rows: listOf(field(given, 'rows'), MOST.rows).map((row) =>
              columns.map((_, i) => viewWords(listOf(row, MOST.columns)[i]) ?? ''),
            ),
          }
        : null;
    return [
      {
        title,
        text: viewWords(field(one, 'text')),
        facts,
        table,
        actions: listOf(field(one, 'actions'), 20).filter(
          (name): name is string => typeof name === 'string' && actions.has(name),
        ),
      },
    ];
  });
  return stats.length === 0 && sections.length === 0 ? null : { stats, sections };
}

/** Why what a system offers will not do, if it will not: said as the system's fault when it sets itself up. */
export function offerProblem(offered: SystemApi): string | undefined {
  if (typeof offered !== 'object' || offered === null) return 'api() wants an object';
  const groups: [string, Readonly<Record<string, ApiRead | ApiAction>> | undefined][] = [
    ['read', offered.reads],
    ['action', offered.actions],
  ];
  for (const [what, group] of groups)
    for (const [name, one] of Object.entries(group ?? {})) {
      if (!NAME.test(name))
        return `the ${what} "${name}" wants a name of lowercase words and hyphens`;
      const call = what === 'read' ? (one as ApiRead).read : (one as ApiAction).run;
      if (typeof call !== 'function')
        return `the ${what} "${name}" has no ${what === 'read' ? 'read' : 'run'} function`;
      if (typeof one.summary !== 'string' || one.summary === '')
        return `the ${what} "${name}" has no summary`;
      for (const [param, spec] of Object.entries(one.params ?? {})) {
        if (!/^[a-z][a-zA-Z0-9]*$/.test(param))
          return `the ${what} "${name}" has a parameter named "${param}"`;
        if (!['number', 'text', 'boolean', 'choice', 'serial'].includes(spec.type))
          return `the ${what} "${name}"'s parameter "${param}" is of no kind known`;
        if (spec.type === 'choice' && !(spec.options && spec.options.length > 0))
          return `the ${what} "${name}"'s parameter "${param}" is a choice of nothing`;
      }
    }
  for (const name of Object.keys(offered.events ?? {}))
    if (!NAME.test(name)) return `the event "${name}" wants a name of lowercase words and hyphens`;
  const character = offered.character;
  if (character !== undefined) {
    if (typeof character !== 'object' || character === null)
      return 'character wants an object, with a summary function';
    if (typeof character.summary !== 'function') return 'character has no summary function';
    if (character.view !== undefined && typeof character.view !== 'function')
      return 'character.view wants a function';
    if (character.title !== undefined && (typeof character.title !== 'string' || !character.title))
      return 'character.title wants words';
    if (
      character.group !== undefined &&
      !(CHARACTER_GROUPS as readonly string[]).includes(character.group)
    )
      return `character.group must be one of ${CHARACTER_GROUPS.join(', ')}`;
  }
  return undefined;
}

const listed = (params: Readonly<Record<string, ApiParam>> | undefined): ListedParam[] =>
  Object.entries(params ?? {}).map(([name, spec]) => ({ ...spec, name }));

/** What a system offers, as the API lists it; `file` is the script that offered it. */
export function listApi(system: string, offered: SystemApi, file: string | null = null): ListedApi {
  return {
    system,
    file,
    character: offered.character
      ? {
          title: offered.character.title ?? system,
          group: offered.character.group ?? 'Game modes',
          page: offered.character.page === true,
          view: typeof offered.character.view === 'function',
        }
      : null,
    reads: Object.entries(offered.reads ?? {}).map(([name, one]) => ({
      name,
      summary: one.summary,
      character: one.character === true,
      params: listed(one.character ? { serial: SERIAL, ...one.params } : one.params),
    })),
    actions: Object.entries(offered.actions ?? {}).map(([name, one]) => ({
      name,
      summary: one.summary,
      label: one.label ?? name,
      confirm: one.confirm ?? null,
      character: one.character === true,
      person: one.person === true,
      access: one.access ?? 'gm',
      params: listed(one.character || one.person ? { serial: SERIAL, ...one.params } : one.params),
    })),
    events: Object.fromEntries(
      Object.entries(offered.events ?? {}).map(([name, about]) => [`${system}.${name}`, about]),
    ),
  };
}

const SERIAL: ApiParam = { label: 'Serial', type: 'serial' };

/**
 * What was sent, checked against the parameters and made into values: from a query string
 * (everything words) or a body (numbers and true or false as they are).
 */
export function readValues(
  params: Readonly<Record<string, ApiParam>>,
  sent: Readonly<Record<string, unknown>>,
): { values: ApiValues } | ApiFault {
  const values: Record<string, number | string | boolean | undefined> = {};
  for (const [name, spec] of Object.entries(params)) {
    let value = sent[name];
    if (value === undefined || value === null || value === '') {
      if (spec.optional) continue;
      return { error: `Say ${spec.label.toLowerCase()} (\`${name}\`).`, status: 400 };
    }
    switch (spec.type) {
      case 'number':
      case 'serial': {
        if (typeof value === 'string') value = Number(value);
        const whole = spec.type === 'serial' || spec.step === undefined;
        const least = spec.type === 'serial' ? 1 : (spec.min ?? -Infinity);
        const most = spec.type === 'serial' ? 0x7fffffff : (spec.max ?? Infinity);
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          (whole && !Number.isInteger(value)) ||
          value < least ||
          value > most
        )
          return {
            error: `${spec.label} must be ${whole ? 'a whole number' : 'a number'}${
              Number.isFinite(least) && Number.isFinite(most)
                ? ` from ${least} to ${most}`
                : Number.isFinite(least)
                  ? ` of ${least} or more`
                  : Number.isFinite(most)
                    ? ` of ${most} or less`
                    : ''
            }.`,
            status: 400,
          };
        values[name] = value;
        break;
      }
      case 'boolean':
        if (value === 'true') value = true;
        if (value === 'false') value = false;
        if (typeof value !== 'boolean')
          return { error: `${spec.label} must be true or false.`, status: 400 };
        values[name] = value;
        break;
      case 'text':
        if (typeof value !== 'string' || value.length > (spec.maxLength ?? 200))
          return {
            error: `${spec.label} must be words, ${spec.maxLength ?? 200} letters at the most.`,
            status: 400,
          };
        values[name] = value.trim();
        break;
      case 'choice':
        if (typeof value !== 'string' || !spec.options!.includes(value))
          return {
            error: `${spec.label} must be one of ${spec.options!.join(', ')}.`,
            status: 400,
          };
        values[name] = value;
        break;
    }
  }
  return { values };
}

/** The parameters a read or action is checked against: with `serial` first for one of a character or a person. */
export function paramsOf(one: ApiRead | ApiAction): Readonly<Record<string, ApiParam>> {
  const own = one.params ?? {};
  const serial = one.character === true || ('person' in one && one.person === true);
  return serial ? { serial: SERIAL, ...own } : own;
}
