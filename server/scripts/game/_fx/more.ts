import {
  atEach,
  lightning,
  look,
  missile,
  pattern,
  repeat,
  sequence,
  together,
  wait,
  type Fx,
  type TileInfo,
} from './fx.ts';
import { everyFor, explosion } from './library.ts';
import { effectPreset, type PresetNumber } from './presets.ts';
import {
  burst,
  cone,
  line,
  pillar,
  point,
  reversed,
  ring,
  scatter,
  spiral,
  star,
  wall,
} from './shapes.ts';

/**
 * More of the game's effects, our own: the spell fields as walls, a flame
 * pillar, a dragon's breath, chain lightning, a rain of arrows, arcane
 * missiles, an earthquake, a summoning circle, a shockwave, a healing
 * circle, a teleport's flash, a spray of blood, confetti, a vortex and a
 * falling meteor.
 */

/** The fields a spell lays: each one's art running east to west, then north to south, and its sound (as the spells have them). */
export type FieldKind = 'fire' | 'poison' | 'energy' | 'paralyze';
export const FIELDS: Readonly<
  Record<FieldKind, { art: readonly [number, number]; sound: number }>
> = {
  fire: { art: [0x398c, 0x3996], sound: 0x20c },
  poison: { art: [0x3915, 0x3922], sound: 0x20b },
  energy: { art: [0x3946, 0x3956], sound: 0x20b },
  paralyze: { art: [0x3967, 0x3979], sound: 0x204 },
};

/** A wall facing north or south runs east to west; one facing east or west runs north to south. */
const across = (kind: FieldKind) => (tile: TileInfo) =>
  FIELDS[kind].art[
    tile.facing === 2 || tile.facing === 6 || tile.facing === 3 || tile.facing === 7 ? 1 : 0
  ];

const rocks = Array.from({ length: 11 }, (_, i) => 4963 + i);
const blood = [0x122a, 0x122b, 0x122c, 0x122d, 0x122e, 0x122f];
const BRIGHT = [0x0021, 0x0035, 0x0480, 0x0501, 0x0489, 0x0026, 0x0058, 0x0090];

interface Numbers {
  range?: number;
  speed?: number;
  repeat?: number;
  reverse?: boolean;
  /** How long it stands, in seconds, for what stands (a wall). */
  seconds?: number;
  count?: number;
}
const again = (fx: Fx, n: Numbers): Fx =>
  (n.repeat ?? 0) > 0 ? repeat(fx, (n.repeat ?? 0) + 1) : fx;

/** A spell's field as a wall a tile ahead, rising from the middle outward. */
export function fieldWall(kind: FieldKind, n: Numbers = {}): Fx {
  return again(
    pattern(
      wall(n.range ?? 2, { ahead: 1 }),
      look(across(kind), { duration: Math.min(255, Math.round((n.seconds ?? 5) * 20)) }),
      { every: everyFor(n.speed ?? 10) / 2, sound: FIELDS[kind].sound },
    ),
    n,
  );
}

/** Fire climbing into a column, bursting at its top. */
export function flamePillar(n: Numbers = {}): Fx {
  const height = Math.max(20, (n.range ?? 5) * 12);
  return again(
    sequence(
      pattern(pillar(height, { climb: 12 }), look(0x3709, { duration: 20 }), {
        every: everyFor(n.speed ?? 10) * 0.6,
        sound: 0x208,
      }),
      pattern(point, look(0x36bd, { dz: height, duration: 20, sound: 0x307 })),
    ),
    n,
  );
}

/** A dragon's breath: a narrow cone of fire roaring out the way it faces. */
export function dragonBreath(n: Numbers = {}): Fx {
  return again(
    pattern(
      cone(Math.max(1, n.range ?? 6), { spread: 22 }),
      [
        look(14089, { blend: 'half transparent', duration: 20 }),
        look(0x36d4, { duration: 12 }),
        look(13401, { duration: 20, delay: 0.2 }),
      ],
      { every: everyFor(n.speed ?? 10) * 0.6, sound: 0x16a },
    ),
    n,
  );
}

/** Lightning striking tile after tile the way it faces. */
export function chainLightning(n: Numbers = {}): Fx {
  return again(
    together(
      pattern(point, [], { sound: 0x29 }),
      atEach(
        line(Math.max(1, n.range ?? 6)),
        sequence(
          lightning(),
          pattern(point, look(14120, { blend: 'half transparent', duration: 12 })),
        ),
        { every: everyFor(n.speed ?? 10) * 0.8 },
      ),
    ),
    n,
  );
}

/** Arrows falling from the sky over so far around. */
export function rainOfArrows(n: Numbers = {}): Fx {
  const range = Math.max(1, n.range ?? 5);
  const count = Math.max(1, n.count ?? range * 4);
  return again(
    together(
      pattern(point, [], { sound: 0x234 }),
      atEach(
        scatter(count, range, { steps: Math.ceil(count / 2) }),
        missile(look(0x0f42, { speed: 10 }), {
          from: { dx: -2, dy: -2, dz: 60 },
          to: { dx: 0, dy: 0 },
          then: pattern(point, look(14120, { blend: 'half transparent', duration: 8 })),
        }),
        { every: everyFor(n.speed ?? 10) * 0.5 },
      ),
    ),
    n,
  );
}

/** Bolts of arcane light thrown one after another at the target, sparkling where they strike. */
export function arcaneMissiles(n: Numbers = {}): Fx {
  const count = Math.max(1, Math.min(10, n.count ?? n.range ?? 5));
  const bolt = missile(look(0x36e4, { hue: 0x0480, speed: 8, sound: 0x1e5 }), {
    then: pattern(point, look(0x376a, { hue: 0x0480, blend: 'lighten more', duration: 15 })),
  });
  return again(
    sequence(
      ...Array.from({ length: count }, (_, i) =>
        i === 0 ? bolt : sequence(wait(everyFor(n.speed ?? 10) * 1.2), bolt),
      ),
    ),
    n,
  );
}

/** The ground shaking: rocks thrown up and dust here and there, in three rounds. */
export function earthquake(n: Numbers = {}): Fx {
  const range = Math.max(1, n.range ?? 5);
  const round = together(
    pattern(point, [], { sound: 0x2f3 }),
    atEach(
      scatter(range * 3, range, { steps: 6 }),
      pattern(point, [
        look(rocks, { dz: 3, duration: 20 }),
        look(14120, { blend: 'half transparent', duration: 15, delay: 0.1 }),
      ]),
      { every: everyFor(n.speed ?? 10) },
    ),
  );
  return repeat(round, 3 + (n.repeat ?? 0), 0.8);
}

/** A ring of light, a pentagram of smoke drawn within it, and fire at its heart. */
export function summoningCircle(n: Numbers = {}): Fx {
  const range = Math.max(2, n.range ?? 4);
  const every = everyFor(n.speed ?? 10);
  return again(
    sequence(
      pattern(ring(range), look(0x376a, { hue: 0x0501, blend: 'lighten more', duration: 60 }), {
        sound: 0x215,
      }),
      pattern(star(range), look(14120, { blend: 'half transparent', duration: 30 }), {
        every: every * 1.5,
      }),
      wait(0.1),
      pattern(point, [look(0x3709, { duration: 30 }), look(0x36b0, { duration: 20, delay: 0.3 })], {
        sound: 0x208,
      }),
    ),
    n,
  );
}

/** A quick ring of dust thrown outward from a blow, with a great burst at its heart. */
export function shockwave(n: Numbers = {}): Fx {
  return again(
    together(
      pattern(point, look(0x36b0, { duration: 20 }), { sound: 0x307 }),
      pattern(
        n.reverse ? reversed(burst(n.range ?? 5)) : burst(n.range ?? 5),
        look(14120, { blend: 'half transparent', duration: 12 }),
        { every: everyFor(n.speed ?? 10) * 0.5 },
      ),
    ),
    n,
  );
}

/** Sparkles of healing spreading out, and rising where it is cast. */
export function healingCircle(n: Numbers = {}): Fx {
  return again(
    together(
      pattern(pillar(40, { climb: 10 }), look(0x373a, { blend: 'lighten', duration: 15 }), {
        every: 0.05,
        sound: 0x1f2,
      }),
      pattern(
        burst(n.range ?? 3),
        [
          look(0x376a, { blend: 'lighten more', duration: 15 }),
          look(0x373a, { blend: 'lighten', duration: 15, delay: 0.1 }),
        ],
        { every: everyFor(n.speed ?? 10) },
      ),
    ),
    n,
  );
}

/** A flash of smoke rising and sparkles about it, as one comes or goes by magic. */
export function teleportFlash(n: Numbers = {}): Fx {
  return again(
    together(
      pattern(pillar(40, { climb: 10 }), look(0x3728, { duration: 15 }), {
        every: 0.03,
        sound: 0x1fe,
      }),
      pattern(
        ring(Math.max(1, n.range ?? 1)),
        look(0x376a, { blend: 'lighten more', duration: 15 }),
      ),
    ),
    n,
  );
}

/** Blood spattered about, for a while. */
export function bloodSpray(n: Numbers = {}): Fx {
  const range = Math.max(1, n.range ?? 2);
  return again(
    pattern(scatter(range * 4, range, { steps: 4 }), look(blood, { duration: 60 }), {
      every: everyFor(n.speed ?? 10) * 0.5,
    }),
    n,
  );
}

/** Bright sparkles of every colour, here and there. */
export function confetti(n: Numbers = {}): Fx {
  const range = Math.max(1, n.range ?? 4);
  return again(
    pattern(
      scatter(range * 6, range, { steps: 12 }),
      look(0x376a, { hue: BRIGHT, blend: 'lighten more', dz: 8, duration: 15 }),
      { every: everyFor(n.speed ?? 10) * 0.8, sound: 0x1f7 },
    ),
    n,
  );
}

/** Energy drawn in by a spiral to its heart, where it bursts. */
export function vortex(n: Numbers = {}): Fx {
  return again(
    sequence(
      pattern(
        reversed(spiral(n.range ?? 5, { turns: 3 })),
        look(14201, { blend: 'lighten more', duration: 12 }),
        {
          every: everyFor(n.speed ?? 10) * 0.25,
          sound: 0x20a,
        },
      ),
      pattern(point, look(14170, { blend: 'lighten more', duration: 20, sound: 0x211 })),
    ),
    n,
  );
}

/** One great meteor falling from the sky, bursting into fire where it lands. */
export function meteor(n: Numbers = {}): Fx {
  return again(
    missile(look(0x36d4, { speed: 5, duration: 30, sound: 0x15e }), {
      from: { dx: -6, dy: -6, dz: 100 },
      to: { dx: 0, dy: 0 },
      then: together(
        pattern(point, look(0x36b0, { duration: 25, sound: 0x307 })),
        explosion('fire', { range: n.range ?? 3, speed: n.speed ?? 10 }),
      ),
    }),
    n,
  );
}

const NUMBER = (label: string, least: number, most: number, def: number): PresetNumber => ({
  label,
  least,
  most,
  default: def,
});
const SPEED = NUMBER('Speed', 1, 10, 10);
const REPEAT = NUMBER('Times again', 0, 10, 0);
const read = (n: Readonly<Record<string, number>>): Numbers => ({
  ...(n['range'] !== undefined ? { range: n['range'] } : {}),
  ...(n['speed'] !== undefined ? { speed: n['speed'] } : {}),
  ...(n['repeat'] !== undefined ? { repeat: n['repeat'] } : {}),
  ...(n['seconds'] !== undefined ? { seconds: n['seconds'] } : {}),
  ...(n['count'] !== undefined ? { count: n['count'] } : {}),
  reverse: (n['reverse'] ?? 0) > 0,
});

/** Names these. */
export function declareMoreEffects(file: string): void {
  for (const kind of ['fire', 'poison', 'energy', 'paralyze'] as const)
    effectPreset({
      name: `${kind} wall`,
      description: `A wall of the ${kind} field a tile ahead, across the way it faces, rising from the middle out.`,
      group: 'walls',
      aims: 'facing',
      numbers: {
        range: NUMBER('Tiles either side', 0, 6, 2),
        seconds: NUMBER('Seconds it stands', 1, 12, 5),
        speed: SPEED,
        repeat: REPEAT,
      },
      make: (n) => fieldWall(kind, read(n)),
      file,
    });
  const more: [
    string,
    string,
    string,
    (n: Numbers) => Fx,
    Record<string, PresetNumber>,
    ('facing' | 'target')?,
  ][] = [
    [
      'flame pillar',
      'special',
      'Fire climbing into a column, bursting at its top.',
      flamePillar,
      { range: NUMBER('Height', 2, 10, 5), speed: SPEED, repeat: REPEAT },
    ],
    [
      'dragon breath',
      'waves',
      'A narrow cone of fire roaring out the way it faces.',
      dragonBreath,
      { range: NUMBER('Range', 1, 12, 6), speed: SPEED, repeat: REPEAT },
      'facing',
    ],
    [
      'chain lightning',
      'waves',
      'Lightning striking tile after tile the way it faces.',
      chainLightning,
      { range: NUMBER('Range', 1, 12, 6), speed: SPEED, repeat: REPEAT },
      'facing',
    ],
    [
      'rain of arrows',
      'special',
      'Arrows falling from the sky over so far around.',
      rainOfArrows,
      {
        range: NUMBER('Range', 1, 10, 5),
        count: NUMBER('Arrows', 1, 60, 20),
        speed: SPEED,
        repeat: REPEAT,
      },
    ],
    [
      'arcane missiles',
      'missiles',
      'Bolts of arcane light thrown one after another at the target.',
      arcaneMissiles,
      { count: NUMBER('Bolts', 1, 10, 5), speed: SPEED, repeat: REPEAT },
      'target',
    ],
    [
      'earthquake',
      'special',
      'The ground shaking: rocks thrown up and dust, in rounds.',
      earthquake,
      { range: NUMBER('Range', 1, 12, 5), speed: SPEED, repeat: NUMBER('More rounds', 0, 10, 0) },
    ],
    [
      'summoning circle',
      'special',
      'A ring of light, a pentagram of smoke within it, fire at its heart.',
      summoningCircle,
      { range: NUMBER('Range', 2, 8, 4), speed: SPEED, repeat: REPEAT },
    ],
    [
      'shockwave',
      'explosions',
      'A quick ring of dust thrown outward from a great burst.',
      shockwave,
      {
        range: NUMBER('Range', 0, 15, 5),
        speed: SPEED,
        repeat: REPEAT,
        reverse: NUMBER('Inward (1) or outward (0)', 0, 1, 0),
      },
    ],
    [
      'healing circle',
      'special',
      'Sparkles of healing spreading out, and rising at its heart.',
      healingCircle,
      { range: NUMBER('Range', 0, 10, 3), speed: SPEED, repeat: REPEAT },
    ],
    [
      'teleport flash',
      'special',
      'A flash of smoke rising and sparkles about it.',
      teleportFlash,
      { range: NUMBER('Range', 1, 4, 1), repeat: REPEAT },
    ],
    [
      'blood spray',
      'special',
      'Blood spattered about, lying a while.',
      bloodSpray,
      { range: NUMBER('Range', 1, 6, 2), speed: SPEED, repeat: REPEAT },
    ],
    [
      'confetti',
      'special',
      'Bright sparkles of every colour, here and there.',
      confetti,
      { range: NUMBER('Range', 1, 10, 4), speed: SPEED, repeat: REPEAT },
    ],
    [
      'vortex',
      'special',
      'Energy drawn in by a spiral to its heart, where it bursts.',
      vortex,
      { range: NUMBER('Range', 1, 10, 5), speed: SPEED, repeat: REPEAT },
      'facing',
    ],
    [
      'meteor',
      'missiles',
      'One great meteor falling from the sky, bursting into fire.',
      meteor,
      { range: NUMBER('Range of the fire', 0, 8, 3), speed: SPEED, repeat: REPEAT },
    ],
  ];
  for (const [name, group, description, make, numbers, aims] of more)
    effectPreset({
      name,
      description,
      group,
      ...(aims ? { aims } : {}),
      numbers,
      make: (n) => make(read(n)),
      file,
    });
}
