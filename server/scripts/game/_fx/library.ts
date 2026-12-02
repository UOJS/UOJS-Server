import type { EffectBlend } from '@uojs/server/scripting';
import {
  atEach,
  lightning,
  look,
  missile,
  pattern,
  repeat,
  sequence,
  wait,
  type Fx,
  type Look,
  type TileInfo,
} from './fx.ts';
import { effectPreset, type PresetNumber } from './presets.ts';
import {
  burst,
  cone,
  funnel,
  point,
  reversed,
  ring,
  scatter,
  spiral,
  star,
  type Shape,
} from './shapes.ts';

/**
 * The effects that come with the game: the elements' explosions and waves,
 * a tornado and a fire pentagram (as Vita-Nex's Core has them, its art and
 * timing kept), a fire spiral (which it began and left unfinished), and
 * some of our own: a holy nova, a frost ring, a meteor shower, a lightning
 * storm, fireworks.
 *
 * Each is a function of its numbers, for scripts to use as they are
 * (`explosion('fire', { range: 3 })`), and named for staff and the panel.
 */

export type Element = 'smoke' | 'water' | 'fire' | 'earth' | 'air' | 'energy' | 'poison';
export const ELEMENTS: readonly Element[] = [
  'smoke',
  'water',
  'fire',
  'earth',
  'air',
  'energy',
  'poison',
];

/** Seconds between steps for a speed of 1 (slow) to 10 (quick): a second to a tenth. */
export const everyFor = (speed: number): number =>
  (1000 - (Math.max(1, Math.min(10, speed)) - 1) * 100) / 1000;

/** Ripples that run away from the centre: the art for each way the tile lies from it. */
const ripple = (tile: TileInfo): number => {
  switch (tile.direction) {
    case 1:
    case 2:
      return 8109;
    case 3:
    case 4:
      return 8114;
    case 5:
    case 6:
      return 8104;
    default:
      return 8099;
  }
};
const rocks = Array.from({ length: 11 }, (_, i) => 4963 + i);
const poisonHue = { range: [550, 580] } as const;

/**
 * Each element's looks for a tile of an explosion, as Vita-Nex has them.
 * Its blending is named here for what ClassicUO draws: what Vita-Nex calls
 * "darken" (4) the client draws lightening a little, and so it is named.
 */
export const EXPLOSION_LOOKS: Readonly<Record<Element, readonly Look[]>> = {
  smoke: [look(14120, { blend: 'half transparent' })],
  water: [look(ripple, { duration: 30 })],
  fire: [
    look(14089, { blend: 'half transparent', duration: 20 }),
    look(13401, { duration: 20, delay: 0.2 }),
  ],
  earth: [
    look(rocks, { duration: 20, dz: 5 }),
    look(14120, { blend: 'half transparent', duration: 20, delay: 0.2 }),
  ],
  air: [
    look(14217, { hue: 899, blend: 'lighten', duration: 20 }),
    look(14284, { hue: 899, blend: 'lighten more', duration: 30, delay: 0.2 }),
  ],
  energy: [
    look(14170, { blend: 'lighten more', duration: 20 }),
    look(14201, { duration: 30, delay: 0.2 }),
  ],
  poison: [
    look(14217, { hue: poisonHue, blend: 'lighten less', duration: 30 }),
    look(14120, { hue: poisonHue, duration: 30, delay: 0.2 }),
  ],
};

/** Each element's looks for a tile of a wave: a ground piece, then what rises from it. */
export const WAVE_LOOKS: Readonly<Record<Element, readonly Look[]>> = {
  smoke: [
    look(14120, { blend: 'half transparent', duration: 20 }),
    look(14120, { blend: 'half transparent', duration: 30, delay: 0.2 }),
  ],
  water: [
    look(8459, { duration: 20 }),
    look(14089, { hue: 85, blend: 'half transparent', duration: 30, delay: 0.2 }),
    look(ripple, { duration: 40, delay: 0.4 }),
  ],
  fire: [
    look(8435, { duration: 20 }),
    look(14089, { blend: 'half transparent', duration: 20, delay: 0.2 }),
    look(13401, { duration: 20, delay: 0.2 }),
  ],
  earth: [
    look(8407, { duration: 20 }),
    look(rocks, { duration: 20, dz: 5, delay: 0.2 }),
    look(14120, { blend: 'half transparent', duration: 20, delay: 0.4 }),
  ],
  air: [
    look(8429, { duration: 20 }),
    look(14217, { hue: 899, blend: 'lighten', duration: 30, delay: 0.2 }),
    look(14284, { hue: 899, blend: 'lighten more', duration: 40, delay: 0.4 }),
  ],
  energy: [
    look(8448, { duration: 20 }),
    look(14170, { blend: 'lighten more', duration: 30, delay: 0.2 }),
    look(14201, { duration: 40, delay: 0.4 }),
  ],
  poison: [
    look([11666, 11667, 11668], { duration: 20 }),
    look(14217, { hue: poisonHue, blend: 'lighten less', duration: 30, delay: 0.2 }),
    look(14120, { hue: poisonHue, duration: 40, delay: 0.4 }),
  ],
};

/** The sound each element's explosion and wave begins with. */
const SOUNDS: Readonly<Record<Element, number>> = {
  smoke: 0x231,
  water: 0x026,
  fire: 0x208,
  earth: 0x2f3,
  air: 0x14,
  energy: 0x20a,
  poison: 0x205,
};

interface Common {
  /** How far it reaches. */
  range?: number;
  /** 1 (slow) to 10 (quick). */
  speed?: number;
  /** How many more times it plays after the first. */
  repeat?: number;
  /** Played inward, from its edge to its centre. */
  reverse?: boolean;
}

const shaped = (shape: Shape, options: Common): Shape =>
  options.reverse ? reversed(shape) : shape;
const repeated = (fx: Fx, options: Common): Fx =>
  (options.repeat ?? 0) > 0 ? repeat(fx, (options.repeat ?? 0) + 1) : fx;

/** An element bursting outward from where it is played, ring by ring. */
export function explosion(element: Element, options: Common = {}): Fx {
  return repeated(
    pattern(shaped(burst(options.range ?? 5), options), EXPLOSION_LOOKS[element], {
      every: everyFor(options.speed ?? 10),
      sound: SOUNDS[element],
    }),
    options,
  );
}

/** An element rolling out the way it faces, as a wave a quarter of the round wide. */
export function wave(element: Element, options: Common = {}): Fx {
  return repeated(
    pattern(shaped(cone(Math.max(1, options.range ?? 5)), options), WAVE_LOOKS[element], {
      every: everyFor(options.speed ?? 10),
      sound: SOUNDS[element],
    }),
    options,
  );
}

/** A whirling funnel of wind travelling the way it faces. */
export function tornado(options: Common = {}): Fx {
  const every = everyFor(options.speed ?? 10);
  const blends: readonly EffectBlend[] = ['lighten less', 'half transparent', 'shadow'];
  return repeated(
    pattern(
      shaped(funnel({ travel: options.range ?? 10 }), options),
      look(14284, { hue: 899, blend: blends, duration: 7 + Math.round(every * 10) }),
      { every, sound: 0x15e },
    ),
    options,
  );
}

const FIRE = EXPLOSION_LOOKS.fire;

/** A pentagram of fire drawn stroke by stroke, as far out as its range. */
export function firePentagram(options: Common = {}): Fx {
  return repeated(
    pattern(shaped(star(options.range ?? 5), options), FIRE, {
      every: everyFor(options.speed ?? 10),
      sound: 0x208,
    }),
    options,
  );
}

/** Fire running out in a spiral, twice round. */
export function fireSpiral(options: Common = {}): Fx {
  return repeated(
    pattern(shaped(spiral(options.range ?? 5, { turns: 2 }), options), FIRE, {
      every: everyFor(options.speed ?? 10) / 3,
      sound: 0x208,
    }),
    options,
  );
}

/** A ring of golden light running outward. */
export function holyNova(options: Common = {}): Fx {
  return repeated(
    pattern(
      shaped(burst(options.range ?? 5), options),
      [
        look(0x376a, { hue: 0x0501, blend: 'lighten more', duration: 20 }),
        look(0x375a, { hue: 0x0501, blend: 'lighten', duration: 15, delay: 0.15 }),
      ],
      { every: everyFor(options.speed ?? 10), sound: 0x1f2 },
    ),
    options,
  );
}

/** Rings of frost closing in, one after another. */
export function frostRing(options: Common = {}): Fx {
  const range = Math.max(1, options.range ?? 5);
  const rings = Array.from({ length: range }, (_, i) =>
    pattern(ring(range - i), look(0x376a, { hue: 0x0480, blend: 'lighten more', duration: 25 }), {
      every: 0,
      ...(i === 0 ? { sound: 0x204 } : {}),
    }),
  );
  return repeated(
    sequence(
      ...rings.flatMap((one, i) => (i === 0 ? [one] : [wait(everyFor(options.speed ?? 10)), one])),
    ),
    options,
  );
}

/** Fireballs falling from the sky over so far around, bursting where they land. */
export function meteorShower(options: Common & { count?: number } = {}): Fx {
  const range = options.range ?? 5;
  const count = Math.max(1, options.count ?? range * 3);
  const fall = missile(look(0x36d4, { speed: 6, duration: 20, sound: 0x15e }), {
    from: { dx: -3, dy: -3, dz: 80 },
    to: { dx: 0, dy: 0 },
    explodes: false,
    then: pattern(point, [
      look(0x36bd, { duration: 20, sound: 0x307 }),
      look(14120, { blend: 'half transparent', duration: 20, delay: 0.2 }),
    ]),
  });
  return repeated(
    atEach(scatter(count, range, { steps: count }), fall, {
      every: everyFor(options.speed ?? 10) * 2,
    }),
    options,
  );
}

/** Bolts of lightning striking at random over so far around. */
export function lightningStorm(options: Common & { count?: number } = {}): Fx {
  const range = options.range ?? 5;
  const count = Math.max(1, options.count ?? range * 2);
  return repeated(
    atEach(scatter(count, range, { steps: count }), lightning({ sound: 0x29 }), {
      every: everyFor(options.speed ?? 10) * 2,
    }),
    options,
  );
}

/** A rocket up into the sky, bursting in a ring of coloured stars. */
export function firework(options: Common & { hue?: number } = {}): Fx {
  const range = Math.min(options.range ?? 3, 6);
  const hues =
    options.hue !== undefined ? [options.hue] : [0x0021, 0x0035, 0x0480, 0x0501, 0x0489, 0x0026];
  const height = 70;
  return repeated(
    missile(look(0x36e4, { speed: 4, sound: 0x11c }), {
      to: { dx: 0, dy: 0, dz: height },
      then: pattern(
        burst(range),
        look(0x373a, { hue: hues, blend: 'lighten more', duration: 20, dz: 0 }),
        { every: 0.08, sound: 0x11b },
      ),
    }),
    options,
  );
}

const NUMBERS = {
  range: { label: 'Range', least: 0, most: 15, default: 5 },
  speed: { label: 'Speed', least: 1, most: 10, default: 10 },
  repeat: { label: 'Times again', least: 0, most: 10, default: 0 },
  reverse: { label: 'Inward (1) or outward (0)', least: 0, most: 1, default: 0 },
} as const satisfies Record<string, PresetNumber>;
const common = (n: Readonly<Record<string, number>>): Common => ({
  range: n['range'] ?? 5,
  speed: n['speed'] ?? 10,
  repeat: n['repeat'] ?? 0,
  reverse: (n['reverse'] ?? 0) > 0,
});

/** Names the game's own effects. */
export function declareEffects(file: string): void {
  for (const element of ELEMENTS) {
    effectPreset({
      name: `${element} explosion`,
      description: `${element[0]!.toUpperCase()}${element.slice(1)} bursting outward ring by ring.`,
      group: 'explosions',
      numbers: NUMBERS,
      make: (n) => explosion(element, common(n)),
      file,
    });
    effectPreset({
      name: `${element} wave`,
      description: `${element[0]!.toUpperCase()}${element.slice(1)} rolling out the way it faces.`,
      group: 'waves',
      aims: 'facing',
      numbers: NUMBERS,
      make: (n) => wave(element, common(n)),
      file,
    });
  }
  const special: [string, string, (c: Common) => Fx, string?][] = [
    ['tornado', 'A whirling funnel of wind travelling the way it faces.', tornado, 'facing'],
    ['fire pentagram', 'A pentagram of fire drawn stroke by stroke.', firePentagram],
    ['fire spiral', 'Fire running out in a spiral, twice round.', fireSpiral, 'facing'],
    ['holy nova', 'A ring of golden light running outward.', holyNova],
    ['frost ring', 'Rings of frost closing in, one after another.', frostRing],
    ['meteor shower', 'Fireballs falling from the sky, bursting where they land.', meteorShower],
    ['lightning storm', 'Bolts of lightning striking at random about it.', lightningStorm],
    ['firework', 'A rocket into the sky, bursting in coloured stars.', firework],
  ];
  for (const [name, description, make, aims] of special)
    effectPreset({
      name,
      description,
      group: 'special',
      ...(aims ? { aims: aims as 'facing' } : {}),
      numbers:
        name === 'tornado' ? { ...NUMBERS, range: { ...NUMBERS.range, default: 10 } } : NUMBERS,
      make: (n) => make(common(n)),
      file,
    });
  effectPreset({
    name: 'fireball',
    description: 'A fireball flying at its target, bursting into flame where it lands.',
    group: 'missiles',
    aims: 'target',
    numbers: { range: { ...NUMBERS.range, default: 1, most: 5 }, speed: NUMBERS.speed },
    make: (n) =>
      missile(look(0x36d4, { speed: n['speed'] ?? 10, sound: 0x15e }), {
        explodes: true,
        then: explosion('fire', { range: n['range'] ?? 1 }),
      }),
    file,
  });
}
