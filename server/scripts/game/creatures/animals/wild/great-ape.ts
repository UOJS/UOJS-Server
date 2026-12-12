import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { APE_PITS, APE_SPOTS, BARRELS, TER_MUR } from '../../../features/valley-of-one/_data.ts';

/**
 * The Great Ape of the banana cave, from Time of Legends: the Barako's
 * quest (Publish 92, features/valley-of-one/index.ts). Goes for people on sight,
 * sends back what is summoned against it; no poison up to lethal harms it.
 *
 * Every forty-five to sixty seconds of a fight, one of:
 * - ground tremors: each player within ten tiles, three times in four, is
 *   struck by the shaking ground ("*The shaking ground damages and
 *   disorients you!*", 1156495) for 15 to 25, thrown from their mount (or
 *   out of the air) and dazed ten seconds;
 * - one of the players about him thrown into one of the cave's two pits;
 * - and, for the one in the cave (its spawn point says so), a leap to
 *   another part of his cave.
 * Between them, now and then (a time in four as he thinks, five to ten
 * seconds apart), he throws one of the barrels within two tiles of him at
 * one of the players within ten, for 70 to 120.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));
const playersNear = (self: Being, range: number): Being[] =>
  self.nearby(range).filter((who) => who.isPlayer && !who.dead && who.staffRank === 0);

interface Combat {
  harm(target: Being, amount: number, kinds: { physical: number }, from?: Being): void;
}
const harm = (self: Being, target: Being, amount: number): void => {
  self.engine.harmed(self, target);
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(target, amount, { physical: 100 }, self);
  else target.damage(amount, self);
};

/** The ground shakes under those about him. */
function tremor(self: Creature): void {
  self.sound(0x15e);
  for (const who of playersNear(self, 10)) {
    if (Math.random() >= 0.75) continue;
    self.shoot(who, 0x36d4, { speed: 7 });
    self.engine.later(0.25 * self.distanceTo(who), () => {
      if (who.dead || who.gone || self.dead) return;
      self.engine
        .service<{ dismount(rider: Being, options?: { dazedSeconds?: number }): unknown }>('mounts')
        ?.dismount(who, { dazedSeconds: 10 });
      self.sound(0x220);
      harm(self, who, random(15, 25));
      who.tellCliloc(1156495); // *The shaking ground damages and disorients you!*
    });
  }
}

/** One of those about him thrown into a pit. */
function throwIntoPit(self: Creature): void {
  const near = playersNear(self, 10);
  const who = near[random(0, near.length - 1)];
  if (!who) return;
  const [x, y, z] = APE_PITS[random(0, APE_PITS.length - 1)]!;
  const from = { map: who.map, x: who.x, y: who.y, z: who.z };
  if (!who.moveTo({ map: TER_MUR, x, y, z })) return;
  self.engine.sparkle(from, 0x3728, 0);
  self.engine.sparkle({ map: TER_MUR, x, y, z }, 0x3728, 0);
}

/** A leap to another part of his cave. */
function leap(self: Creature): void {
  const last = Number(self.data['lastLeap'] ?? -1);
  let pick = random(0, APE_SPOTS.length - 1);
  if (pick === last) pick = (pick + 1) % APE_SPOTS.length;
  self.data['lastLeap'] = pick;
  const [x, y, z] = APE_SPOTS[pick]!;
  const from = { map: self.map, x: self.x, y: self.y, z: self.z };
  if (!self.moveTo({ map: self.map, x, y, z })) return;
  self.engine.sparkle(from, 0x3728, 0);
  self.engine.sparkle({ map: self.map, x, y, z }, 0x3728, 0);
}

/** A barrel within two tiles of him, at one of those about him. */
function throwBarrel(self: Creature): void {
  const barrels = self.engine
    .thingsNear(self, 2)
    .filter((thing) => thing.fixed && BARRELS.includes(thing.graphic));
  const barrel = barrels[random(0, barrels.length - 1)];
  const near = playersNear(self, 10);
  const who = near[random(0, near.length - 1)];
  if (!barrel || !who) return;
  self.engine.harmed(self, who);
  self.shoot(who, barrel.graphic, { speed: 10 });
  self.engine.later(1, () => {
    if (who.dead || who.gone || self.dead) return;
    who.sound(0x11d);
    harm(self, who, random(70, 120));
  });
}

export default creature('great ape', {
  name: 'a great ape',
  bodies: [1308],
  hits: [12500, 12500],
  damage: [20, 33],
  str: 1086,
  dex: 216,
  int: 201,
  stepSeconds: 0.2,
  wrestling: 100,
  tactics: 100,
  anatomy: 38,
  skills: { 'Resisting Spells': 150 },
  resists: {
    physical: [65, 80],
    fire: [60, 80],
    cold: [50, 60],
    poison: [100, 100],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  fame: 35000,
  karma: -35000,
  treasureLevel: 6,
  sound: 158,
  dispels: true,
  loot: [...lootPack('super boss', 2)],
  since: 'tol',
  // The one in the cave moves about it: its spawn point says so.
  onOrder(self, what) {
    if (what !== 'spawn args') return;
    const args = self.data['spawnArgs'];
    self.data['leaps'] = Array.isArray(args) && String(args[0]).toLowerCase() === 'true';
  },
  onThink(self) {
    if (!self.target || self.target.dead) return;
    const now = self.engine.now();
    if (now >= Number(self.data['nextSpecial'] ?? 0)) {
      self.data['nextSpecial'] = now + random(45, 60);
      const choice = random(0, self.data['leaps'] === true ? 2 : 1);
      if (choice === 0) tremor(self);
      else if (choice === 1) throwIntoPit(self);
      else leap(self);
      return;
    }
    if (now >= Number(self.data['nextBarrel'] ?? 0) && Math.random() < 0.25) {
      self.data['nextBarrel'] = now + random(5, 10);
      throwBarrel(self);
    }
  },
});
