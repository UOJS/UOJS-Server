import { system, type EffectPlace, type Spot } from '@uojs/server/scripting';
import { declareDefinitionKind, type Definitions } from './definitions/_api.ts';
import {
  allPresets,
  checkDefinition,
  declareEffects,
  declareMoreEffects,
  effectCatalogue,
  effectPreset,
  fromDefinition,
  numbersFor,
  plan,
  play,
  playingNow,
  presetOf,
  removePreset,
  stopAllPlaying,
  stopPlaying,
  type EffectCatalogue,
  type PlayingEntry,
  type PresetNumber,
} from './_fx/index.ts';

/**
 * Effects by name: the game's own (`_fx/library.ts`, `_fx/more.ts`) and
 * those staff make on the panel from a definition (`_fx/definitions.ts`),
 * kept with the shard. Staff play them with `[fx` (`[fx fire explosion 8`),
 * the panel lists, draws and plays them, and staff place them in the world
 * to play over and over where they are put, while players are near: a
 * haunted crypt's mist, a shrine's sparkles, words of fire over a town's
 * gate.
 *
 * What is playing is listed, and may be stopped. Each player is sent so many
 * effects a second at most (`perPlayer`), what matters least left out first.
 */

const MADE_GROUP = 'made on the panel';

/** Effects to start one from on the panel, as definitions. */
const EFFECT_EXAMPLES = {
  'A burst of fire': {
    numbers: { range: { label: 'Range', least: 1, most: 10, default: 3 } },
    definition: {
      pattern: { burst: '$range' },
      looks: [
        { graphic: 14089, blend: 'half transparent', duration: 20 },
        { graphic: 13401, duration: 20, delay: 0.2 },
      ],
      every: 0.1,
      sound: 520,
    },
  },
  'A warning, then a blast': {
    numbers: { range: { label: 'Range', least: 1, most: 8, default: 3 } },
    definition: {
      telegraph: { disc: '$range' },
      seconds: 1.5,
      strike: { preset: 'fire explosion', numbers: { range: '$range' } },
    },
  },
  'Words in sparkles': {
    numbers: { hue: { label: 'Hue', least: 0, most: 3000, default: 1153 } },
    definition: {
      pattern: { words: 'HELLO' },
      looks: [{ graphic: 14186, hue: '$hue', blend: 'lighten more', duration: 40 }],
      every: 0.3,
      sound: 503,
    },
  },
  'A spinning star': {
    numbers: { range: { label: 'Range', least: 2, most: 8, default: 5 } },
    definition: {
      pattern: { star: '$range', points: 6, skip: 2, spin: 15 },
      looks: [{ graphic: 14186, hue: { byStep: [1153, 1281, 1289, 33] }, blend: 'lighten more' }],
      every: 0.12,
    },
  },
  'Rain, at random': {
    numbers: { range: { label: 'Range', least: 2, most: 10, default: 5 } },
    definition: {
      each: { scatter: 20, radius: '$range', steps: 10 },
      play: {
        choose: [
          { effect: { lightning: true, sound: 41 }, weight: 1 },
          { effect: { pattern: { point: true }, looks: [{ graphic: 14120 }] }, weight: 3 },
        ],
      },
      every: 0.2,
    },
  },
};

declareEffects(import.meta.url);
declareMoreEffects(import.meta.url);

/** Effects made on the panel, as definitions of the kind "effect" (`_fx/definitions.ts`), kept by the definitions system. */
declareDefinitionKind({
  kind: 'effect',
  title: 'Effect',
  description:
    'An effect: shapes and looks in time, played by name with [fx, on the panel and through the API, and placed in the world. Its parts are those of the effects library: https://uojs.dev/docs/scripting/effects#written-as-json-on-the-panel.',
  check: (draft, numbers) => checkDefinition(draft.definition, numbers),
  apply(saved) {
    effectPreset({
      name: saved.name,
      description: saved.description,
      group: saved.group || MADE_GROUP,
      numbers: saved.numbers,
      make: (n) => fromDefinition(saved.definition, n),
      definition: saved.definition,
      file: MADE_GROUP,
    });
  },
  remove: (name) => void removePreset(name),
  taken: (name) => {
    const one = presetOf(name);
    return one !== undefined && one.definition === undefined;
  },
  summary(draft, numbers) {
    const laid = plan(fromDefinition(draft.definition, numbers), { seed: 1 });
    return [
      `${laid.shots.length} effects over ${laid.lasts.toFixed(2)}s`,
      `${new Set(laid.touches.map((t) => `${t.at.dx},${t.at.dy}`)).size} tiles reached, ${laid.landings.length} landings, ${laid.sounds.length} sounds`,
    ];
  },
  examples: EFFECT_EXAMPLES,
  guide: 'https://uojs.dev/docs/scripting/effects#written-as-json-on-the-panel',
  file: import.meta.url,
});

export interface PlayAsked {
  /** The numbers it is made from: range, speed, repeat, reverse... */
  numbers?: Readonly<Record<string, number | undefined>>;
  facing?: number;
  /** For a missile: who or what it flies at. */
  target?: EffectPlace;
}

/** An effect made on the panel: what is kept of it. */
export interface MadeEffect {
  name: string;
  description: string;
  group: string;
  numbers: Record<string, PresetNumber>;
  definition: unknown;
  /** Who saved it last, and when (ISO). */
  by: string;
  at: string;
}

/** An effect placed in the world, to play there over and over. */
export interface PlacedEffect {
  id: number;
  effect: string;
  numbers: Record<string, number>;
  map: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  /** Seconds from one playing to the next. */
  every: number;
  by: string;
  at: string;
}

export interface Effects {
  catalogue(): EffectCatalogue;
  /** Plays a named effect at a spot, or on someone or something. */
  play(
    name: string,
    at: EffectPlace,
    asked?: PlayAsked,
  ): { name: string; lasts: number; shots: number; trimmed: number } | { error: string };
  /** What is playing now: effects with something still to send, auras, placed effects playing. */
  playing(): PlayingEntry[];
  /** Stops one playing by its id, or every one; how many were stopped. */
  stop(id: number | 'all', by: string): number;
  /** The effects made on the panel. */
  made(): MadeEffect[];
  /** Saves an effect made on the panel, new or changed; or what is wrong with it. */
  save(
    made: Omit<MadeEffect, 'by' | 'at'>,
    by: string,
  ): { saved: string; new: boolean } | { error: string };
  /** Deletes an effect made on the panel. */
  remove(name: string, by: string): string | { error: string };
  /** The effects placed in the world. */
  placed(): PlacedEffect[];
  /** Places one, to play where it is put over and over. */
  place(
    effect: string,
    at: Required<Spot>,
    options: { numbers?: Record<string, number | undefined>; every?: number; facing?: number },
    by: string,
  ): PlacedEffect | { error: string };
  /** Takes a placed one away. */
  unplace(id: number, by: string): string | { error: string };
  /** Effects sent to players and left out of their share since the server started, and the share. */
  counts(): { sent: number; dropped: number; perSecond: number };
}

export default system(
  'effects',
  ({ engine, command, provide, settings, store, every, use }) => {
    const mine = settings({
      most: {
        label: 'Most effects at once',
        help: 'The most the client is sent for one effect played by name: more are thinned evenly, so that a great blast keeps its shape.',
        type: 'number',
        default: 1500,
        min: 100,
        max: 5000,
      },
      perPlayer: {
        label: 'Most effects a player is sent a second',
        help: 'However many effects play near them, no player is sent more than this in a second: sparkles and dust are left out first, warnings and missiles never.',
        type: 'number',
        default: 400,
        min: 50,
        max: 5000,
      },
      placedRange: {
        label: 'Placed effects play for players within',
        help: 'A placed effect plays only while a player is this near it: nobody near, nothing is sent.',
        type: 'number',
        default: 20,
        min: 5,
        max: 40,
        unit: 'tiles',
      },
    });
    engine.setEffectBudget(Number(mine.perPlayer));
    every(5, () => engine.setEffectBudget(Number(mine.perPlayer)));

    // ---- effects made on the panel ---------------------------------------------------------------

    const definitions = () => use<Definitions>('definitions');
    /** The effects made on the panel: definitions of the kind "effect". */
    const madeList = (): MadeEffect[] =>
      (definitions()?.list('effect') ?? []).map((one) => ({
        name: one.name,
        description: one.description,
        group: one.group || MADE_GROUP,
        numbers: one.numbers,
        definition: one.definition,
        by: one.by,
        at: one.at,
      }));

    // Effects saved the old way (before definitions kept them), moved over once the definitions system is there.
    const moveOld = (): void => {
      const old = store.get<MadeEffect[]>('made');
      if (!old || old.length === 0) return;
      const keeper = definitions();
      if (!keeper) return;
      for (const one of old)
        keeper.save(
          {
            kind: 'effect',
            name: one.name,
            description: one.description,
            group: one.group === MADE_GROUP ? '' : one.group,
            numbers: one.numbers,
            definition: one.definition,
          },
          one.by,
        );
      store.delete('made');
    };
    moveOld();
    every(5, moveOld);

    const save: Effects['save'] = (made, by) => {
      const keeper = definitions();
      if (!keeper) return { error: 'The definitions system is switched off.' };
      return keeper.save(
        {
          kind: 'effect',
          name: made.name,
          description: made.description,
          group: made.group === MADE_GROUP ? '' : made.group,
          numbers: made.numbers,
          definition: made.definition,
        },
        by,
      );
    };

    const remove: Effects['remove'] = (name, by) => {
      const keeper = definitions();
      if (!keeper) return { error: 'The definitions system is switched off.' };
      return keeper.remove('effect', name, by);
    };

    // ---- playing -------------------------------------------------------------------------------

    const playNamed: Effects['play'] = (name, at, asked = {}) => {
      const preset = presetOf(name);
      if (!preset) return { error: `There is no effect called ${name}.` };
      const numbers = numbersFor(preset, asked.numbers);
      let fx;
      try {
        fx = preset.make(numbers);
      } catch (error) {
        return {
          error: `${preset.name} could not be made: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
      let playing;
      try {
        playing = play(engine, fx, at, {
          most: Number(mine.most),
          seed: Math.floor(Math.random() * 0x7fffffff),
          label: preset.name,
          ...(asked.facing !== undefined ? { facing: asked.facing } : {}),
          ...(asked.target !== undefined ? { target: asked.target } : {}),
        });
      } catch (error) {
        // One too big at these numbers (`EffectTooBigError`) is refused, not planned.
        return {
          error: `${preset.name} could not be played: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
      return {
        name: preset.name,
        lasts: playing.lasts,
        shots: playing.plan.shots.length,
        trimmed: playing.plan.trimmed,
      };
    };

    const stop: Effects['stop'] = (id, by) => {
      const count = id === 'all' ? stopAllPlaying() : stopPlaying(id) ? 1 : 0;
      if (count > 0)
        engine.announce(
          'effects.stopped',
          id === 'all' ? { by, all: true, count } : { by, id, count },
        );
      return count;
    };

    // ---- placed in the world ---------------------------------------------------------------------

    const placedList = (): PlacedEffect[] => store.get<PlacedEffect[]>('placed') ?? [];
    /** When each placed one plays next, by the game's clock: spread out, so that they do not all play at once. */
    const nextAt = new Map<number, number>();

    const place: Effects['place'] = (effect, at, options, by) => {
      const preset = presetOf(effect);
      if (!preset) return { error: `There is no effect called ${effect}.` };
      if (placedList().length >= 500)
        return { error: 'There are 500 placed already: take some away first.' };
      const one: PlacedEffect = {
        id: store.get<number>('nextPlaced') ?? 1,
        effect: preset.name,
        numbers: numbersFor(preset, options.numbers),
        map: at.map,
        x: at.x,
        y: at.y,
        z: at.z,
        facing: (options.facing ?? 0) & 7,
        every: Math.max(1, Math.min(3600, Math.round(options.every ?? 10))),
        by,
        at: new Date(engine.wallClock() * 1000).toISOString(),
      };
      store.set('nextPlaced', one.id + 1);
      store.set('placed', [...placedList(), one]);
      nextAt.set(one.id, engine.now());
      engine.announce('effects.placed', {
        by,
        id: one.id,
        effect: one.effect,
        map: one.map,
        x: one.x,
        y: one.y,
        z: one.z,
        every: one.every,
      });
      return one;
    };

    const unplace: Effects['unplace'] = (id, by) => {
      const found = placedList().find((one) => one.id === id);
      if (!found) return { error: `There is no placed effect ${id}.` };
      store.set(
        'placed',
        placedList().filter((one) => one.id !== id),
      );
      nextAt.delete(id);
      engine.announce('effects.unplaced', { by, id, effect: found.effect });
      return `The ${found.effect} at ${found.x}, ${found.y} is taken away.`;
    };

    // Each placed one, when it is due and a player is near enough to see it.
    every(1, () => {
      const time = engine.now();
      const range = Number(mine.placedRange);
      for (const one of placedList()) {
        if (!nextAt.has(one.id)) nextAt.set(one.id, time + Math.random() * one.every);
        if (time < nextAt.get(one.id)!) continue;
        nextAt.set(one.id, time + one.every);
        const spot = { map: one.map, x: one.x, y: one.y, z: one.z };
        if (!engine.playerNear(spot, range)) continue;
        const preset = presetOf(one.effect);
        if (!preset) continue;
        try {
          play(engine, preset.make(numbersFor(preset, one.numbers)), spot, {
            facing: one.facing,
            most: Number(mine.most),
            seed: Math.floor(Math.random() * 0x7fffffff),
            label: `${preset.name} (placed ${one.id})`,
          });
        } catch {
          // One that cannot be made now (its definition changed for the worse) waits for the next time.
        }
      }
    });

    provide<Effects>('effects', {
      catalogue: effectCatalogue,
      play: playNamed,
      playing: playingNow,
      stop,
      made: madeList,
      save,
      remove,
      placed: placedList,
      place,
      unplace,
      counts: () => engine.effectCounts(),
    });

    command('fx', {
      access: 'gm',
      usage:
        'fx <effect> [range] [speed] [repeat] [inward]  |  fx list  |  fx place <effect> [every]  |  fx stop',
      help: 'plays an effect where you stand, facing the way you face (a missile at what you target); place puts one where you click, playing every so many seconds; stop stops every effect playing',
      run(by, args) {
        const first = args[0]?.toLowerCase();
        if (args.length === 0 || first === 'list') {
          const groups = new Map<string, string[]>();
          for (const one of allPresets())
            groups.set(one.group, [...(groups.get(one.group) ?? []), one.name]);
          for (const [group, names] of groups) by.tell(`${group}: ${names.join(', ')}`);
          return;
        }
        if (first === 'stop') {
          const count = stop('all', by.name);
          return by.tell(`${count} stopped.`);
        }
        if (first === 'place') {
          const rest = args.slice(1);
          const seconds = /^\d+$/.test(rest.at(-1) ?? '') ? Number(rest.pop()) : 10;
          const preset = presetOf(rest.join(' '));
          if (!preset)
            return by.tell(
              `There is no effect called ${rest.join(' ')}. Say [fx list to see them.`,
            );
          by.pickThen(
            (picked) => {
              const spot = picked?.spot ?? picked?.being ?? picked?.thing?.spot;
              if (!spot) return;
              const z =
                (spot as Spot).z ??
                engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ??
                by.z;
              const said = place(
                preset.name,
                { map: by.map, x: spot.x, y: spot.y, z },
                { every: seconds, facing: by.facing },
                by.name,
              );
              by.tell(
                'error' in said
                  ? said.error
                  : `Placed ${said.effect} (${said.id}), every ${said.every}s.`,
              );
            },
            `Where should the ${preset.name} play?`,
            { ground: true },
          );
          return;
        }
        // The words before the first number name it; the numbers after are its range, speed, times again and inward.
        const at = args.findIndex((word) => /^-?\d+$/.test(word));
        const name = (at < 0 ? args : args.slice(0, at)).join(' ');
        const given = at < 0 ? [] : args.slice(at).map(Number);
        const preset = presetOf(name);
        if (!preset) return by.tell(`There is no effect called ${name}. Say [fx list to see them.`);
        const keys = Object.keys(preset.numbers);
        const numbers = Object.fromEntries(keys.map((key, i) => [key, given[i]]));
        const go = (target?: EffectPlace): void => {
          const said = playNamed(preset.name, by, { numbers, ...(target ? { target } : {}) });
          if ('error' in said) by.tell(said.error);
          else
            by.tell(
              `${said.name}: ${said.shots} effects over ${said.lasts.toFixed(1)}s${said.trimmed > 0 ? ` (${said.trimmed} left out)` : ''}.`,
            );
        };
        if (preset.aims !== 'target') return go();
        by.pickThen(
          (picked) => {
            const target = picked?.being ?? picked?.thing ?? picked?.spot;
            if (target) go(target);
          },
          `Where should the ${preset.name} fly?`,
          { ground: true },
        );
      },
    });
  },
  'Effects by name, for staff to play with [fx and the panel to list, draw and play; effects made on the panel; effects placed in the world.',
);
