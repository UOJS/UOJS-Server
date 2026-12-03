import type { Ability, Being, Creature, Thing } from '@uojs/server/scripting';

/**
 * High Seas' revamped Shame (Publish 73, 17 November 2011): its numbers, and
 * what its creatures' scripts share (game/features/shame/index.ts is the dungeon).
 */

export const FELUCCA = 0;
export const TRAMMEL = 1;

/**
 * "All the monsters within the dungeon have a chance to drop dungeon
 * crystals": each revamped kind's chance, and how many crystals, slain within
 * Shame. The three guardians give three to five always (index.ts).
 */
export const CRYSTAL_DROPS: Readonly<Record<string, readonly [chance: number, amount: number]>> = {
  mudpie: [0.05, 1],
  stoneelemental: [0.15, 1],
  cavetroll: [0.1, 1],
  claygolem: [0.2, 1],
  greaterearthelemental: [0.08, 1],
  mudelemental: [0.08, 1],
  greaterairelemental: [0.1, 1],
  moltenearthelemental: [0.1, 1],
  lesserflameelemental: [0.1, 1],
  lesserwindelemental: [0.1, 1],
  // The flame and wind elementals of the spawns (not called up at an altar): as their lesser kin.
  flameelemental: [0.1, 1],
  windelemental: [0.1, 1],
  eternalgazer: [0.15, 1],
  burningmage: [0.33, 4],
  crazedmage: [0.33, 5],
  corruptedmage: [0.33, 3],
  vilemage: [0.33, 3],
  chaosvortex: [0.33, 5],
  unboundenergyvortex: [0.33, 5],
  diseasedbloodelemental: [0.33, 5],
  greaterwaterelemental: [0.1, 1],
  shamegreaterpoisonelemental: [0.1, 5],
  greaterbloodelemental: [0.1, 5],
  shameearthelemental: [0.08, 1],
};

/**
 * "Shame Dungeon Points spent on altars in the first three levels of Shame.
 * These altars spawn new, tenacious Elite MOBs": each level's Guardian's
 * Altar, the guardian it calls, where the guardian comes, and what it costs.
 */
export interface Altar {
  readonly level: 1 | 2 | 3;
  readonly guardian: string;
  readonly at: { readonly x: number; readonly y: number; readonly z: number };
  readonly spawn: { readonly x: number; readonly y: number; readonly z: number };
  readonly cost: number;
  /** What the guardian leaves besides its crystals: always on Felucca, else half the time. */
  readonly part: string;
}
export const ALTARS: readonly Altar[] = [
  {
    level: 1,
    guardian: 'quartzelemental',
    at: { x: 5403, y: 43, z: 30 },
    spawn: { x: 5387, y: 11, z: 30 },
    cost: 10,
    part: 'quartz grit',
  },
  {
    level: 2,
    guardian: 'flameelemental',
    at: { x: 5577, y: 54, z: 2 },
    spawn: { x: 5571, y: 115, z: 3 },
    cost: 20,
    part: 'corrosive ash',
  },
  {
    level: 3,
    guardian: 'windelemental',
    at: { x: 5390, y: 145, z: 20 },
    spawn: { x: 5618, y: 223, z: 0 },
    cost: 30,
    part: 'cursed oilstone',
  },
];
export const GUARDIAN_KINDS: ReadonlySet<string> = new Set(ALTARS.map((one) => one.guardian));
/** An hour to find and slay the guardian; ten minutes before it may be called again once slain. */
export const DEADLINE = 60 * 60;
export const COOLDOWN = 10 * 60;
/** In the last ten minutes of the hour, anyone may fight it. */
export const OPEN_TO_ALL = 10 * 60;
export const ALTAR_REACH = 3;

/**
 * "Cave Troll Wall Guardians: You've got to pay the Troll Toll if you want to
 * get in the bowels of Shame." Three walls, each kept by a cave troll on its
 * far side: slain, the wall falls for two minutes. One who comes to a wall
 * from the dungeon's deeper side is let through it ("The wall becomes
 * transparent, and you push your way through it."); the way in is the troll's.
 */
export interface Wall {
  readonly graphic: number;
  readonly pieces: readonly (readonly [x: number, y: number, z: number])[];
  readonly troll: { readonly x: number; readonly y: number; readonly z: number };
  /** Each way through while it stands: from the tile before it to the one past it. */
  readonly through: readonly (readonly [
    from: readonly [number, number, number],
    to: readonly [number, number, number],
  ])[];
}
export const WALLS: readonly Wall[] = [
  {
    graphic: 2272,
    pieces: [
      [5402, 82, 10],
      [5403, 82, 10],
      [5404, 82, 10],
      [5405, 82, 10],
    ],
    troll: { x: 5405, y: 90, z: 10 },
    through: [5402, 5403, 5404, 5405].map(
      (x) => [[x, 81, 10] as const, [x, 83, 10] as const] as const,
    ),
  },
  {
    graphic: 2272,
    pieces: [
      [5465, 25, -10],
      [5465, 26, -10],
      [5465, 27, -10],
      [5465, 28, -10],
    ],
    troll: { x: 5472, y: 26, z: -30 },
    through: [25, 26, 27, 28].map(
      (y) => [[5464, y, -10] as const, [5466, y, -10] as const] as const,
    ),
  },
  {
    graphic: 1059,
    pieces: [
      [5618, 57, 0],
      [5619, 57, 0],
      [5620, 57, 0],
    ],
    troll: { x: 5621, y: 43, z: 0 },
    through: [5618, 5619, 5620].map((x) => [[x, 58, 0] as const, [x, 56, 0] as const] as const),
  },
];
export const WALL_DOWN = 2 * 60;

/** The mages whose mana is tainted into whoever casts on them, and how often (the burning and the crazed half the time, the corrupted and the vile one time in ten). */
export const MANA_TAINT: Readonly<Record<string, number>> = {
  burningmage: 0.5,
  crazedmage: 0.5,
  corruptedmage: 0.1,
  vilemage: 0.1,
};
/** Those that take half the harm of pets and what is summoned; the vortices also pull whoever strikes them from afar to their side, at most every thirty to sixty seconds. */
export const HALF_FROM_PETS: ReadonlySet<string> = new Set([
  'eternalgazer',
  'chaosvortex',
  'unboundenergyvortex',
]);
export const PULLS: ReadonlySet<string> = new Set(['chaosvortex', 'unboundenergyvortex']);

/** What a Shame creature leaves of the dungeon's crystals: its script's onDeath calls this. */
export function shameDrops(self: Creature, _killer: Being | undefined, corpse?: Thing): void {
  self.engine
    .service<{ died(self: Creature, corpse: Thing | undefined): void }>('shame')
    ?.died(self, corpse);
}

/**
 * The heat of a flame elemental (Shame's, from High Seas): every five seconds
 * all those it may harm within five tiles take seven of fire, "The intense
 * heat is damaging you!" (1008112).
 */
export function fireAura(range = 5, damage = 7): Ability {
  return {
    name: 'fire aura',
    think(self) {
      if (!self.ready('fire aura', 5)) return;
      for (const one of self.engine.beingsNear(self, range)) {
        if (one.is(self) || one.dead || one.isStaff) continue;
        if (!one.isPlayer && one.masterSerial === undefined && !one.summoned) continue;
        if (self.engine.forbidden('harm', self, one) !== undefined) continue;
        one.damage(
          Math.max(1, Math.round((damage * (100 - Math.min(70, one.resists.fire ?? 0))) / 100)),
          self,
        );
        if (one.isPlayer) one.tellCliloc(1008112); // The intense heat is damaging you!
      }
    },
  };
}
