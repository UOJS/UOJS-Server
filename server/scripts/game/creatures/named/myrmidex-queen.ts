import {
  creature,
  item,
  lootPack,
  poisonBite,
  type Being,
  type Creature,
  type Thing,
} from '@uojs/server/scripting';
import { foesNear, harm, huedEffect, isFoe } from '../../features/valley-of-eodon/_creatures.ts';
import { QUEEN_EGGSACS } from '../../features/myrmidex-threat/_data.ts';

/**
 * The Myrmidex Queen, in her lair north of the Myrmidex Pits (Time of
 * Legends, Publish 93), whom Insecticide and Regicide sends the Eodonians'
 * after. She cannot move. Goes for people on sight; her blows poison
 * (deadly, the parasitic's strength), and no poison up to it harms her; she
 * is not to be provoked, and is a murderer to all. In a fight, now and then:
 *
 * - Her noxious goo (every fifteen to thirty seconds, one time in ten as she
 *   thinks): on each foe within seven tiles, a patch of goo of nine tiles
 *   that lasts twenty to thirty seconds. Whoever is in it, or steps into
 *   it, is drenched (1156830) for 40 to 60 poison, and six times in ten
 *   poisoned with it (1156832).
 * - Her rocks (every thirty to forty seconds, the same): half the time rocks
 *   rain on one of the players within twelve tiles, *Crunch Crunch Crunch*
 *   (1156835), 80 to 100 physical, and slow them to a walk for five
 *   seconds; else rising columns of rock burst out in a band toward one of
 *   them (1156849), each player in it beyond three tiles of her held two
 *   seconds, bleeding, and struck for 100 to 110.
 * - Her eggs (every ninety to a hundred and twenty seconds): thrown out
 *   twenty-seven tiles each of the eight ways, each hatching a myrmidex
 *   warrior, drone or larva two or three seconds after it lands, a second
 *   apart; half a minute after she falls they fall too.
 *
 * Her body holds five to ten Myrmidex eggsacs ("Myrmidex Queen eggsacs are
 * an ingredient for the Barrab Hemolymph Concentrate"), and five super boss
 * packs. 60,000 hit points; 35,000 fame and -35,000 karma.
 *
 * Fixed from the reference server: the rising rocks strike each one caught,
 * not again and again whoever they were aimed at.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const PARASITIC = 3;
const GOO_HUE = 2966;
/** Her goo's nine pieces, by graphic and place about whoever is struck: one of two for the sides. */
const GOO: readonly (readonly [graphics: readonly number[], dx: number, dy: number])[] = [
  [[40222], 0, 0],
  [[40214, 40215], -1, 0],
  [[40216, 40217], 0, 1],
  [[40218, 40219], 0, -1],
  [[40220, 40221], 1, 0],
  [[40210], -1, 1],
  [[40211], 1, 1],
  [[40212], -1, -1],
  [[40213], 1, -1],
];
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
const EGG_KINDS = ['myrmidex warrior', 'myrmidex drone', 'myrmidex larvae'] as const;

/** Someone in her goo: drenched, and perhaps poisoned. */
function drench(queen: Being, who: Being): void {
  if (!isFoe(queen, who) || queen.engine.forbidden('harm', queen, who) !== undefined) return;
  if (Math.random() < 0.6) {
    who.tellCliloc(1156832, who, { hue: 0x21 }); // *The noxious goo has poisoned you!*
    who.poison(PARASITIC, queen);
  } else who.tellCliloc(1156830, who, { hue: 0x21 }); // *You are drenched in a noxious goo!*
  harm(queen, who, roll(40, 60), { poison: 100 });
}

function spitOoze(self: Creature): void {
  for (const who of foesNear(self, 7)) {
    if (self.engine.forbidden('harm', self, who) !== undefined) continue;
    const pieces: Thing[] = [];
    for (const [graphics, dx, dy] of GOO) {
      const at = { map: who.map, x: who.x + dx, y: who.y + dy, z: who.z };
      const made = makeGoo(self, at, graphics[roll(0, graphics.length - 1)]!);
      if (made) pieces.push(made);
    }
    // It dries in twenty to thirty seconds, whether or not she still stands.
    self.engine.later(roll(20, 30), () => {
      for (const piece of pieces) if (piece.exists) piece.remove();
    });
    drench(self, who);
  }
}

/** A piece of goo on the ground, hers. */
function makeGoo(
  self: Creature,
  at: { map: number; x: number; y: number; z: number },
  graphic: number,
): Thing | undefined {
  const piece = self.drop('noxious goo', 1);
  if (!piece) return undefined;
  piece.place(at);
  piece.setFixed(true);
  piece.setHue(GOO_HUE);
  self.engine.setGraphic(piece, graphic);
  piece.set('queen', self.serial);
  return piece;
}

/** A player within twelve tiles, at random. */
function playerNear(self: Creature): Being | undefined {
  const near = foesNear(self, 12).filter(
    (who) => who.isPlayer && self.engine.forbidden('harm', self, who) === undefined,
  );
  return near[roll(0, near.length - 1)];
}

function dropRocks(self: Creature): void {
  const who = playerNear(self);
  if (!who) return;
  const at = { map: who.map, x: who.x, y: who.y, z: who.z + 40 };
  for (let i = 0; i < 5; i++)
    self.after(0.1 * i, () =>
      huedEffect(self, 40136, 0, at, { map: who.map, x: who.x, y: who.y, z: who.z }),
    );
  self.after(0.25, () => {
    if (who.gone) return;
    who.tellCliloc(1156835, who, { hue: 0x21 }); // *Crunch Crunch Crunch*
  });
  harm(self, who, roll(80, 100), { physical: 100 });
  who.setSpeed('walk');
  self.after(5, () => !who.gone && who.setSpeed('normal'));
}

function raiseRocks(self: Creature): void {
  const who = playerNear(self);
  if (!who) return;
  const dx = who.x - self.x,
    dy = who.y - self.y;
  // A band of rock toward them: west, north, east or south of her, or about them on the slant.
  const band: readonly [number, number, number, number] =
    Math.abs(dx) >= Math.abs(dy) * 2
      ? dx < 0
        ? [self.x - 24, self.y - 2, 20, 5]
        : [self.x + 4, self.y - 2, 20, 5]
      : Math.abs(dy) >= Math.abs(dx) * 2
        ? dy < 0
          ? [self.x - 2, self.y - 24, 5, 20]
          : [self.x - 4, self.y + 4, 20, 5]
        : [who.x - 8, who.y - 2, 17, 5];
  const near = (x: number, y: number): boolean =>
    x > self.x - 4 && x < self.x + 4 && y > self.y - 4 && y < self.y + 4;
  for (let x = band[0]; x <= band[0] + band[2]; x++)
    for (let y = band[1]; y <= band[1] + band[3]; y++) {
      if (near(x, y) || Math.random() >= 0.75) continue;
      const z = self.engine.standableZ({ map: self.map, x, y }) ?? self.z;
      self.engine.sparkle(
        { map: self.map, x, y, z },
        [2282, 2273, 2277, 40106, 40107, 40108][roll(0, 5)]!,
        0,
      );
    }
  const bleeding = self.engine.service<{ beginBleed(a: unknown, t: unknown): boolean }>(
    'weapon-abilities',
  );
  for (const one of foesNear(self, 26)) {
    if (!one.isPlayer || near(one.x, one.y)) continue;
    if (
      one.x < band[0] ||
      one.x > band[0] + band[2] ||
      one.y < band[1] ||
      one.y > band[1] + band[3]
    )
      continue;
    if (self.engine.forbidden('harm', self, one) !== undefined) continue;
    one.paralyze(2);
    bleeding?.beginBleed(self, one);
    harm(self, one, roll(100, 110), { physical: 100 });
    one.tellCliloc(1156849, one, { hue: 0x21 }); // *Rising columns of rock rip through your flesh and concuss you!*
  }
}

function throwEggs(self: Creature): void {
  // Only those of her brood still living are kept: what is gone (or was gone at a restart, being passing) is let go.
  const kinds = new Set(EGG_KINDS.map((kind) => kind.replaceAll(' ', '')));
  const living = new Set(
    self.engine
      .creaturesOfKind((kind) => kinds.has(kind.replaceAll(' ', '')))
      .filter((one) => !one.dead)
      .map((one) => one.serial),
  );
  const spawned = ((self.data['eggSpawn'] as number[] | undefined) ?? []).filter((serial) =>
    living.has(serial),
  );
  self.data['eggSpawn'] = spawned;
  let delay = 0;
  for (const [ox, oy] of DIRECTIONS) {
    const x = self.x + 27 * ox,
      y = self.y + 27 * oy;
    const z = self.engine.standableZ({ map: self.map, x, y });
    if (z === undefined) continue;
    const at = { map: self.map, x, y, z };
    self.after(delay++, () => {
      huedEffect(self, 4313, 1371, { map: self.map, x: self.x, y: self.y, z: self.z + 10 }, at);
      self.after(roll(2, 3), () => {
        const one = self.engine.makeCreature(
          EGG_KINDS[roll(0, 2)]!.replaceAll(' ', ''),
          at,
          4,
          undefined,
          { passing: true },
        );
        if (one) spawned.push(one.serial);
        self.data['eggSpawn'] = spawned;
      });
    });
  }
}

const noxiousGoo = item('noxious goo', {
  graphic: 40222,
  alsoGraphics: [
    40210, 40211, 40212, 40213, 40214, 40215, 40216, 40217, 40218, 40219, 40220, 40221,
  ],
  since: 'tol',
  passing: true,
  onLook: () => ({ cliloc: 1156831 }), // Noxious Goo
  onStep(goo, who) {
    const queen = goo.engine.creatures().find((one) => one.serial === goo.data['queen']);
    if (queen && !queen.dead) drench(queen, who);
  },
});

const queen = creature('myrmidex queen', {
  name: 'Myrmidex Queen',
  bodies: [1404],
  hits: [60000, 60000],
  damage: [18, 24],
  str: 950,
  dex: 535,
  int: 1100,
  stepSeconds: 0.3,
  wrestling: 115,
  tactics: 125,
  anatomy: 5,
  skills: { 'Resisting Spells': 125 },
  resists: {
    physical: [80, 90],
    fire: [60, 70],
    cold: [60, 70],
    poison: [80, 90],
    energy: [60, 70],
  },
  damageTypes: { physical: 40, poison: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: PARASITIC,
  fame: 35000,
  karma: -35000,
  sound: 959,
  abilities: [poisonBite({ level: PARASITIC, chance: 1 })],
  loot: [...lootPack('super boss', 5)],
  since: 'tol',
  onSpawn(self) {
    // She does not move from her chamber.
    self.data['cantWalk'] = true;
  },
  onThink(self) {
    const foe = self.target;
    if (!foe || foe.dead) return;
    const now = self.engine.now();
    if (now >= Number(self.data['nextOoze'] ?? 0) && Math.random() < 0.1) {
      spitOoze(self);
      self.data['nextOoze'] = now + roll(15, 30);
    }
    if (now >= Number(self.data['nextRocks'] ?? 0) && Math.random() < 0.1) {
      if (Math.random() < 0.5) dropRocks(self);
      else raiseRocks(self);
      self.data['nextRocks'] = now + roll(30, 40);
    }
    if (now >= Number(self.data['nextEggs'] ?? 0) && Math.random() < 0.1) {
      throwEggs(self);
      self.data['nextEggs'] = now + roll(90, 120);
    }
  },
  onDeath(self, _killer, corpse) {
    corpse?.add('myrmidex eggsac', roll(QUEEN_EGGSACS[0], QUEEN_EGGSACS[1]));
    // What hatched of her eggs falls half a minute after her.
    const spawned = (self.data['eggSpawn'] as number[] | undefined) ?? [];
    const engine = self.engine;
    engine.later(30, () => {
      const kinds = new Set(EGG_KINDS.map((kind) => kind.replaceAll(' ', '')));
      for (const one of engine.creaturesOfKind((kind) => kinds.has(kind.replaceAll(' ', ''))))
        if (spawned.includes(one.serial) && !one.dead) one.slay();
    });
  },
});

export default [noxiousGoo, queen];
