import type { Being, ResistKind, Spot } from '@uojs/server/scripting';
import {
  DefinitionError,
  definitionReader,
  look,
  pattern,
  type DefinitionReader,
  type Fx,
} from '../_fx/index.ts';
import { declareDefinitionKind } from '../definitions/_api.ts';
import {
  declareEncounter,
  encounterOf,
  removeEncounter,
  type Ability,
  type Encounter,
  type EncounterContext,
  type Phase,
} from './_api.ts';

/**
 * Encounters made on the panel: a boss's fight written as JSON, a definition
 * of the kind "encounter", made live as an encounter any creature may be
 * given (`[encounter give`, the panel's World page, `POST /encounters/attach`
 * or `/encounters/spawn`).
 *
 *     { "range": 14, "leash": 15,
 *       "enrage": { "after": 300, "harm": 1.5, "say": "Enough!" },
 *       "start": { "say": "Who wakes me?" },
 *       "death": { "say": "...", "effect": { "preset": "holy nova" } },
 *       "phases": [
 *         { "name": "calm", "until": { "health": 0.6 } },
 *         { "name": "angry", "until": { "health": 0.3 }, "say": "You will regret this!",
 *           "adds": { "kind": "skeleton", "count": 3 } },
 *         { "name": "desperate", "effect": { "preset": "flame pillar" } }
 *       ],
 *       "abilities": [
 *         { "name": "grave nova", "every": [8, 12], "phases": ["angry", "desperate"], "range": 6,
 *           "telegraph": { "shape": { "disc": 3 }, "seconds": 1.5 },
 *           "effect": { "preset": "poison explosion", "numbers": { "range": 3 } },
 *           "harm": { "amount": "$damage", "kinds": { "poison": 100 } } },
 *         { "name": "bone spear", "every": 6, "at": "nearest", "aim": true, "range": 10,
 *           "telegraph": { "shape": { "line": 8 }, "seconds": 1 },
 *           "harm": { "amount": 25 } }
 *       ] }
 *
 * An ability strikes `at` itself, the `nearest` foe, a `random` one or the
 * `farthest` (itself if not said), within its `range`; `aim`ed, it plays from
 * the boss toward them (a line, a wave). With a `telegraph` it warns of its
 * `shape` there first, then plays its `effect` (fire if none) and harms
 * whoever stands on the shape's tiles as it lands; without, it plays its
 * effect and harms whoever is within its harm's `range` (the one struck
 * alone if 0, or not said). It may also `say` words, `heal` the boss, and
 * call `adds`. Effects and shapes are written as effects are
 * (https://uojs.dev/docs/scripting/effects#written-as-json-on-the-panel); numbers as `"$key"`.
 */

const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];
const AT = ['self', 'nearest', 'random', 'farthest'] as const;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What happens at a moment of the fight (its start, a phase, its death): words, an effect, adds. */
interface Moment {
  say?: string;
  effect?: Fx;
  adds?: { kind: string; count: number };
}

function momentOf(read: DefinitionReader, value: unknown, path: string): Moment | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value)) throw new DefinitionError(path, 'is to be { "say", "effect", "adds" }');
  return {
    ...(value['say'] !== undefined ? { say: words(value['say'], `${path}.say`) } : {}),
    ...(value['effect'] !== undefined
      ? { effect: read.effect(value['effect'], `${path}.effect`) }
      : {}),
    ...(value['adds'] !== undefined ? { adds: addsOf(read, value['adds'], `${path}.adds`) } : {}),
  };
}
const words = (value: unknown, path: string): string => {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 200)
    throw new DefinitionError(path, 'is to be words, at most 200 letters');
  return value;
};
function addsOf(
  read: DefinitionReader,
  value: unknown,
  path: string,
): { kind: string; count: number } {
  if (!isObject(value) || typeof value['kind'] !== 'string' || value['kind'].trim() === '')
    throw new DefinitionError(path, 'is to be { "kind": a creature, "count" }');
  return {
    kind: value['kind'],
    count: Math.max(1, Math.min(20, Math.round(read.num(value['count'], `${path}.count`, 1)))),
  };
}
const playMoment = (ctx: EncounterContext, moment: Moment | undefined): void => {
  if (!moment) return;
  if (moment.say) ctx.say(moment.say);
  if (moment.effect) ctx.play(moment.effect);
  if (moment.adds) ctx.add(moment.adds.kind, moment.adds.count);
};

/** Builds an encounter from its definition and numbers; a DefinitionError for what is wrong. */
export function encounterFromDefinition(
  name: string,
  definition: unknown,
  numbers: Readonly<Record<string, number>> = {},
): Encounter {
  const read = definitionReader(numbers);
  if (!isObject(definition)) throw new DefinitionError('', 'is to be { "phases", "abilities" }');
  const d = definition;

  // Its phases: each a name, and when it ends.
  if (!Array.isArray(d['phases']) || d['phases'].length === 0)
    throw new DefinitionError('.phases', 'is to be a list of phases, at least one');
  const names = new Set<string>();
  const phases: Phase[] = d['phases'].map((value, i) => {
    const path = `.phases[${i}]`;
    if (!isObject(value)) throw new DefinitionError(path, 'is to be { "name", "until" }');
    const phaseName = words(value['name'], `${path}.name`);
    if (names.has(phaseName.toLowerCase()))
      throw new DefinitionError(`${path}.name`, `${phaseName} is named twice`);
    names.add(phaseName.toLowerCase());
    const u = value['until'];
    if (u !== undefined && !isObject(u))
      throw new DefinitionError(`${path}.until`, 'is to be { "health", "seconds" }');
    const until =
      u === undefined
        ? undefined
        : {
            ...(u['health'] !== undefined
              ? { health: Math.max(0, Math.min(1, read.num(u['health'], `${path}.until.health`))) }
              : {}),
            ...(u['seconds'] !== undefined
              ? { seconds: Math.max(0, read.num(u['seconds'], `${path}.until.seconds`)) }
              : {}),
          };
    // What happens as it begins: words, an effect, adds (read from the phase's own say, effect and adds).
    const moment = ['say', 'effect', 'adds'].some((key) => value[key] !== undefined)
      ? momentOf(read, value, path)
      : undefined;
    return {
      name: phaseName,
      ...(until ? { until } : {}),
      ...(moment ? { onEnter: (ctx: EncounterContext) => playMoment(ctx, moment) } : {}),
    };
  });

  // Its abilities.
  const list = d['abilities'] ?? [];
  if (!Array.isArray(list)) throw new DefinitionError('.abilities', 'is to be a list of abilities');
  const abilities: Ability[] = list.map((value, i) => {
    const path = `.abilities[${i}]`;
    if (!isObject(value)) throw new DefinitionError(path, 'is to be { "name", "every", ... }');
    const abilityName = words(value['name'], `${path}.name`);
    const e = value['every'];
    const every: number | [number, number] = Array.isArray(e)
      ? [
          Math.max(0.5, read.num(e[0], `${path}.every[0]`)),
          Math.max(0.5, read.num(e[1], `${path}.every[1]`)),
        ]
      : Math.max(0.5, read.num(e, `${path}.every`));
    const inPhases = value['phases'];
    if (inPhases !== undefined) {
      if (!Array.isArray(inPhases))
        throw new DefinitionError(`${path}.phases`, 'is to be a list of phases by name');
      for (const [j, one] of inPhases.entries())
        if (typeof one !== 'string' || !names.has(one.toLowerCase()))
          throw new DefinitionError(
            `${path}.phases[${j}]`,
            `there is no phase called ${String(one)}`,
          );
    }
    const at = value['at'] ?? 'self';
    if (!AT.includes(at as (typeof AT)[number]))
      throw new DefinitionError(`${path}.at`, `is to be one of ${AT.join(', ')}`);
    const range =
      value['range'] !== undefined
        ? Math.max(0, read.num(value['range'], `${path}.range`))
        : undefined;
    const t = value['telegraph'];
    if (t !== undefined && !isObject(t))
      throw new DefinitionError(`${path}.telegraph`, 'is to be { "shape", "seconds" }');
    const shape = t ? read.shape(t['shape'], `${path}.telegraph.shape`) : undefined;
    const seconds = t
      ? Math.max(0, Math.min(10, read.num(t['seconds'], `${path}.telegraph.seconds`, 1.5)))
      : 0;
    const effect =
      value['effect'] !== undefined ? read.effect(value['effect'], `${path}.effect`) : undefined;
    const h = value['harm'];
    if (h !== undefined && !isObject(h))
      throw new DefinitionError(`${path}.harm`, 'is to be { "amount", "kinds", "range" }');
    const harm = h
      ? {
          amount: Math.max(0, read.num(h['amount'], `${path}.harm.amount`)),
          range: Math.max(0, read.num(h['range'], `${path}.harm.range`, 0)),
          kinds: (() => {
            const k = h['kinds'];
            if (k === undefined) return { physical: 100 } as Partial<Record<ResistKind, number>>;
            if (!isObject(k))
              throw new DefinitionError(`${path}.harm.kinds`, 'is to be { "fire": 100, ... }');
            const out: Partial<Record<ResistKind, number>> = {};
            for (const [kind, share] of Object.entries(k)) {
              if (!KINDS.includes(kind as ResistKind))
                throw new DefinitionError(
                  `${path}.harm.kinds.${kind}`,
                  `is to be one of ${KINDS.join(', ')}`,
                );
              out[kind as ResistKind] = read.num(share, `${path}.harm.kinds.${kind}`);
            }
            return out;
          })(),
        }
      : undefined;
    const say = value['say'] !== undefined ? words(value['say'], `${path}.say`) : undefined;
    const heal =
      value['heal'] !== undefined
        ? Math.max(0, read.num(value['heal'], `${path}.heal`))
        : undefined;
    const adds =
      value['adds'] !== undefined ? addsOf(read, value['adds'], `${path}.adds`) : undefined;
    const aim = value['aim'] === true;
    const first =
      value['first'] !== undefined
        ? Math.max(0, read.num(value['first'], `${path}.first`))
        : undefined;
    if (!shape && !effect && !harm && !say && heal === undefined && !adds)
      throw new DefinitionError(
        path,
        'does nothing: give it a telegraph, an effect, harm, words, healing or adds',
      );

    return {
      name: abilityName,
      every,
      ...(first !== undefined ? { first } : {}),
      ...(inPhases ? { phases: inPhases as string[] } : {}),
      ...(range !== undefined ? { range } : {}),
      run(ctx) {
        const foes = ctx.foes(range);
        const target: Being | undefined =
          at === 'self'
            ? ctx.self
            : at === 'nearest'
              ? ctx.nearestFoe(range)
              : at === 'random'
                ? ctx.randomFoe(range)
                : foes.sort((a, b) => ctx.self.distanceTo(b) - ctx.self.distanceTo(a))[0];
        if (!target) return;
        if (say) ctx.say(say);
        if (heal !== undefined) ctx.heal(heal);
        if (adds) ctx.add(adds.kind, adds.count);
        // Where it plays: the target's spot, or from the boss toward them when aimed.
        const from: Being | Spot = aim
          ? ctx.self
          : { map: target.map, x: target.x, y: target.y, z: target.z };
        const facing = aim ? ctx.facingTo(target) : undefined;
        const strike = (spot: Required<Spot>): void => {
          if (!harm) return;
          for (const who of ctx.foes(Math.max(range ?? 0, 30)))
            if (who.x === spot.x && who.y === spot.y) ctx.harm(who, harm.amount, harm.kinds);
        };
        if (shape) {
          ctx.telegraph(
            shape,
            effect ?? pattern(shape, look(14089, { blend: 'half transparent', duration: 15 })),
            {
              at: from,
              seconds,
              ...(facing !== undefined ? { facing } : {}),
              onTile: strike,
            },
          );
          return;
        }
        if (effect) ctx.play(effect, from, facing !== undefined ? { facing } : {});
        if (harm) {
          if (harm.range === 0) {
            if (target !== ctx.self) ctx.harm(target, harm.amount, harm.kinds);
          } else
            for (const who of foes)
              if (Math.max(Math.abs(who.x - target.x), Math.abs(who.y - target.y)) <= harm.range)
                ctx.harm(who, harm.amount, harm.kinds);
        }
      },
    };
  });

  const start = momentOf(read, d['start'], '.start');
  const death = momentOf(read, d['death'], '.death');
  const en = d['enrage'];
  if (en !== undefined && !isObject(en))
    throw new DefinitionError('.enrage', 'is to be { "after", "harm", "say" }');
  const enrageSay = en && en['say'] !== undefined ? words(en['say'], '.enrage.say') : undefined;

  return {
    name,
    phases,
    abilities,
    ...(d['range'] !== undefined ? { range: Math.max(1, read.num(d['range'], '.range')) } : {}),
    ...(d['leash'] !== undefined ? { leash: Math.max(1, read.num(d['leash'], '.leash')) } : {}),
    ...(en
      ? {
          enrage: {
            after: Math.max(1, read.num(en['after'], '.enrage.after')),
            harm: Math.max(1, read.num(en['harm'], '.enrage.harm', 1.5)),
            ...(enrageSay ? { onEnrage: (ctx: EncounterContext) => ctx.say(enrageSay) } : {}),
          },
        }
      : {}),
    ...(start ? { onStart: (ctx: EncounterContext) => playMoment(ctx, start) } : {}),
    ...(death ? { onDeath: (ctx: EncounterContext) => playMoment(ctx, death) } : {}),
    definition,
  };
}

/** Encounters made on the panel, as definitions of the kind "encounter". */
declareDefinitionKind({
  kind: 'encounter',
  title: 'Encounter',
  description:
    "A boss's fight: its phases, abilities that warn before they strike, adds, words and enraging; given to any creature from the panel's World page, the In game page or [encounter give. Its language is told in https://uojs.dev/docs/scripting/instances#encounters.",
  check(draft, numbers) {
    try {
      encounterFromDefinition(draft.name || 'it', draft.definition, numbers);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  },
  apply(saved) {
    const made = encounterFromDefinition(
      saved.name,
      saved.definition,
      Object.fromEntries(Object.entries(saved.numbers).map(([key, one]) => [key, one.default])),
    );
    declareEncounter({ ...made, file: 'made on the panel' });
  },
  remove: (name) => void removeEncounter(name),
  taken: (name) => {
    const one = encounterOf(name);
    return one !== undefined && one.definition === undefined;
  },
  summary(draft, numbers) {
    const made = encounterFromDefinition(draft.name || 'it', draft.definition, numbers);
    return [
      ...made.phases.map(
        (phase, i) =>
          `Phase ${i + 1}, ${phase.name}${phase.until ? `: until ${[phase.until.health !== undefined ? `${Math.round(phase.until.health * 100)}% health` : '', phase.until.seconds !== undefined ? `${phase.until.seconds}s` : ''].filter(Boolean).join(' or ')}` : ''}`,
      ),
      ...made.abilities.map(
        (ability) =>
          `${ability.name}: every ${typeof ability.every === 'number' ? ability.every : ability.every.join(' to ')}s${ability.phases ? `, in ${ability.phases.join(', ')}` : ''}${ability.range !== undefined ? `, within ${ability.range} tiles` : ''}`,
      ),
      ...(made.enrage ? [`Enrages after ${made.enrage.after}s`] : []),
    ];
  },
  examples: {
    'A lich of three phases': {
      numbers: { damage: { label: 'Harm of its nova', least: 5, most: 200, default: 30 } },
      definition: {
        range: 14,
        leash: 15,
        enrage: { after: 300, harm: 1.5, say: 'Enough! Die!' },
        start: { say: 'Who disturbs my rest?' },
        death: {
          say: 'I... will... return...',
          effect: { preset: 'holy nova', numbers: { range: 3 } },
        },
        phases: [
          { name: 'calm', until: { health: 0.6 } },
          {
            name: 'angry',
            until: { health: 0.3 },
            say: 'Rise, my servants!',
            adds: { kind: 'skeleton', count: 3 },
          },
          { name: 'desperate', effect: { preset: 'flame pillar' } },
        ],
        abilities: [
          {
            name: 'grave nova',
            every: [8, 12],
            phases: ['angry', 'desperate'],
            range: 6,
            telegraph: { shape: { disc: 3 }, seconds: 1.5 },
            effect: { preset: 'poison explosion', numbers: { range: 3 } },
            harm: { amount: '$damage', kinds: { poison: 100 } },
          },
          {
            name: 'bone spear',
            every: 6,
            first: 3,
            at: 'nearest',
            aim: true,
            range: 10,
            telegraph: { shape: { line: 8 }, seconds: 1 },
            harm: { amount: 25 },
          },
        ],
      },
    },
    'A brute that stomps': {
      definition: {
        phases: [
          { name: 'fighting', until: { health: 0.4 } },
          { name: 'enraged', say: 'RAAARGH!' },
        ],
        abilities: [
          {
            name: 'stomp',
            every: 7,
            range: 3,
            telegraph: { shape: { burst: 2 }, seconds: 1.2 },
            effect: { preset: 'shockwave', numbers: { range: 2 } },
            harm: { amount: 20 },
          },
          { name: 'roar', every: 20, phases: ['enraged'], say: 'You cannot hide!', heal: 150 },
        ],
      },
    },
  },
  guide: 'https://uojs.dev/docs/scripting/instances#encounters',
  file: import.meta.url,
});
