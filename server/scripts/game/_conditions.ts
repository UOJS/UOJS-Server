import { int } from './_props.ts';

/**
 * The conditions that may follow a command done to many ([area, [range,
 * [world and the rest of staff.ts): "where", then which sort of object, then
 * tests of their properties joined by "and" and "or", then "limit" and how
 * many at most. Read as the game's staff have long typed them:
 *
 *   [area delete where item hue == 0x21
 *   [world count where creature kind is orc
 *   [range 10 kill where not frozen == true and hits < 20 limit 5
 *   [everyone tell where name starts pat or name ends kim
 *
 * Words are compared without regard to case, numbers as numbers (decimal or
 * 0x hex) where both sides are numbers. A value of several words is put in
 * quotes: name == "Lord British". "And" holds tighter than "or", as it does
 * in the game's own. Not a system: a helper for staff.ts.
 */

/** Which sort of object a condition keeps: as typed after "where" ("item", "mobile", "creature", "player"). */
export type Sort = 'item' | 'mobile' | 'creature' | 'player';

const SORTS: Readonly<Record<string, Sort>> = {
  item: 'item',
  items: 'item',
  thing: 'item',
  things: 'item',
  mobile: 'mobile',
  mobiles: 'mobile',
  being: 'mobile',
  creature: 'creature',
  creatures: 'creature',
  npc: 'creature',
  npcs: 'creature',
  player: 'player',
  players: 'player',
};

export type Op = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'starts' | 'ends' | 'contains';

const OPS: Readonly<Record<string, Op>> = {
  '=': '==',
  '==': '==',
  is: '==',
  '!=': '!=',
  '<': '<',
  '<=': '<=',
  '>': '>',
  '>=': '>=',
  starts: 'starts',
  ends: 'ends',
  contains: 'contains',
};

/** One test of a property: "hue == 0x21", "not frozen == true". */
export interface Test {
  prop: string;
  op: Op;
  value: string;
  not: boolean;
}

/** What follows a command done to many, read: which sort, the tests (any of these groups, each all of its tests), how many at most. */
export interface Condition {
  sort?: Sort;
  /** Ors of ands: an object passes when every test of one group passes. Empty: no tests. */
  tests: Test[][];
  limit?: number;
}

/** An object as a condition sees it: its sort, and its properties read by name (nothing where it has none of that name). */
export interface Tested {
  sorts: readonly Sort[];
  read(prop: string): string | number | boolean | undefined;
}

/** The ways of asking, for staff told how. */
export const CONDITION_USAGE =
  'where [item | mobile | creature | player] [not] <property> <== != < <= > >= starts ends contains> <value> [and | or ...] [limit <count>]';

/** The words of a value in quotes, joined: from `at`, the index after the value. */
function valueAt(
  words: readonly string[],
  at: number,
): { value: string; next: number } | undefined {
  const first = words[at];
  if (first === undefined) return undefined;
  if (!first.startsWith('"')) return { value: first, next: at + 1 };
  const taken: string[] = [];
  for (let i = at; i < words.length; i++) {
    const word = words[i]!;
    taken.push(word);
    if ((i > at || word.length > 1) && word.endsWith('"'))
      return { value: taken.join(' ').slice(1, -1), next: i + 1 };
  }
  return undefined;
}

/** What follows "where": nothing where it is not a condition. */
function readWhere(words: readonly string[]): Condition | undefined {
  let at = 0;
  const sort = SORTS[(words[0] ?? '').toLowerCase()];
  if (sort) at++;
  const tests: Test[][] = [];
  let group: Test[] = [];
  while (at < words.length) {
    let not = false;
    const lead = words[at]!.toLowerCase();
    if (lead === 'not' || lead === '!') {
      not = true;
      at++;
    }
    const prop = words[at]?.toLowerCase();
    const op = OPS[(words[at + 1] ?? '').toLowerCase().replaceAll('~', '')];
    const value = valueAt(words, at + 2);
    if (!prop || !op || !value) return undefined;
    group.push({ prop, op, value: value.value, not });
    at = value.next;
    const join = words[at]?.toLowerCase();
    if (join === undefined) break;
    if (join === 'or' || join === '||') {
      tests.push(group);
      group = [];
    } else if (join !== 'and' && join !== '&&') return undefined;
    at++;
    if (at === words.length) return undefined;
  }
  if (group.length > 0) tests.push(group);
  if (!sort && tests.length === 0) return undefined;
  return { ...(sort ? { sort } : {}), tests };
}

/**
 * Takes the condition off the end of what was typed after a command: what is left for the command, and the
 * condition. Where words after "where" are not a condition they are the command's own, if it takes words
 * (`[everyone tell meet where the bank is`), and so is a "limit" with no condition before it; for a command
 * that takes no words they are a mistake to be told of, so that a condition mistyped is never a command
 * done to all.
 */
export function splitCondition(
  args: readonly string[],
  takesWords: boolean,
): { rest: string[]; condition?: Condition; problem?: string } {
  const all = [...args];
  let words = all;
  let limit: number | undefined;
  const lastTwo = words.slice(-2);
  if (lastTwo.length === 2 && lastTwo[0]!.toLowerCase() === 'limit') {
    const most = int(lastTwo[1]);
    if (most !== undefined && most >= 1) {
      limit = most;
      words = words.slice(0, -2);
    } else if (!takesWords) return { rest: all, problem: 'A limit is a whole number from 1 up.' };
  }
  let where = -1;
  words.forEach((word, i) => {
    if (word.toLowerCase() === 'where') where = i;
  });
  const read = where < 0 ? undefined : readWhere(words.slice(where + 1));
  if (!read) {
    if (takesWords) return { rest: all };
    if (where >= 0)
      return { rest: all, problem: `That is not a condition. Usage: ${CONDITION_USAGE}` };
    return limit === undefined ? { rest: words } : { rest: words, condition: { tests: [], limit } };
  }
  return {
    rest: words.slice(0, where),
    condition: { ...read, ...(limit === undefined ? {} : { limit }) },
  };
}

/** Whether one value compares with another as a test says. */
function compares(had: string | number | boolean, op: Op, wanted: string): boolean {
  const text = String(had).toLowerCase();
  const want = wanted.toLowerCase();
  const a = typeof had === 'number' ? had : int(String(had));
  const b = int(wanted);
  const numbers = a !== undefined && b !== undefined;
  switch (op) {
    case '==':
      return numbers ? a === b : text === want;
    case '!=':
      return numbers ? a !== b : text !== want;
    case '<':
      return numbers ? a < b : text < want;
    case '<=':
      return numbers ? a <= b : text <= want;
    case '>':
      return numbers ? a > b : text > want;
    case '>=':
      return numbers ? a >= b : text >= want;
    case 'starts':
      return text.startsWith(want);
    case 'ends':
      return text.endsWith(want);
    case 'contains':
      return text.includes(want);
  }
}

/** Whether an object passes a condition's sort and tests (not its limit, which is of the many). One without a property tested fails that test. */
export function passes(condition: Condition, one: Tested): boolean {
  if (condition.sort && !one.sorts.includes(condition.sort)) return false;
  if (condition.tests.length === 0) return true;
  return condition.tests.some((group) =>
    group.every((test) => {
      const had = one.read(test.prop);
      if (had === undefined) return false;
      return compares(had, test.op, test.value) !== test.not;
    }),
  );
}
