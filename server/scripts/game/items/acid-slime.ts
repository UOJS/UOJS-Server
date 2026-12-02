import {
  item,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
} from '@uojs/server/scripting';

/**
 * A pool of acidic slime, as a kappa spills it when it is hurt, from Samurai
 * Empire on: green slime (hue 0x3F) on the ground for ten seconds, drying
 * (its graphic turning) once half its time is gone. Each second it burns
 * whoever stands in it, and whoever steps into it: 5 to 10 harm, all
 * poison, from nobody. It burns players, and creatures only if they are
 * someone's pets or summoned. It is never saved.
 *
 * `spillAcid` lays the pools: one pool lands on the target; more than one,
 * each about the creature itself, on a spot up to two tiles to its north
 * and west (the dice, Random(0, 3) - 2, fall no other way) where something
 * could stand (ten tries, else where it stands).
 */

const SLIME = 0x122a,
  DRYING = 0x122b,
  SECONDS = 10,
  HARM: readonly [number, number] = [5, 10];

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

/** Whom a pool burns: the living, players, and creatures that are someone's or summoned. */
const burns = (who: Being): boolean =>
  !who.dead && (who.isPlayer || who.masterSerial !== undefined || who.summoned);

function burn(who: Being): void {
  if (!burns(who) || who.isStaff) return;
  const amount = roll(HARM[0], HARM[1]);
  const combat = who.engine.service<Combat>('combat');
  if (combat) combat.harm(who, amount, { poison: 100 });
  else who.damage(amount);
}

const slime = item('acid slime', {
  name: 'slime',
  graphic: SLIME,
  alsoGraphics: [DRYING],
  hue: 0x3f,
  passing: true,
  since: 'se',
  onLook: () => ({ cliloc: 1018143 }), // slime
  onStep: (_thing, who) => burn(who),
});

/** Lays so many pools of slime by a creature: one on its target, if there is one and it is one pool; otherwise about the creature. */
export function spillAcid(self: Creature, target: Being | undefined, amount: number): void {
  const engine = self.engine;
  for (let i = 0; i < amount; i++) {
    let at: Required<Spot> = { map: self.map, x: self.x, y: self.y, z: self.z };
    if (target && amount === 1) at = { map: target.map, x: target.x, y: target.y, z: target.z };
    else {
      for (let tries = 0; tries < 10; tries++) {
        const spot = { map: at.map, x: at.x + roll(0, 2) - 2, y: at.y + roll(0, 2) - 2, z: at.z };
        const z = engine.standableZ(spot);
        if (z === undefined) continue;
        at = { ...spot, z };
        break;
      }
    }
    const pool = self.drop('acid slime');
    if (!pool) continue;
    pool.place(at);
    pool.setFixed(true);
    // Each second it burns whoever stands in it; half-way through it dries; at ten seconds it is gone.
    for (let second = 1; second <= SECONDS; second++) {
      engine.later(second, () => {
        if (!pool.exists) return;
        if (second >= SECONDS) return pool.remove();
        if (second === SECONDS / 2) engine.setGraphic(pool, DRYING);
        for (const who of engine.beingsNear(at, 0)) burn(who);
      });
    }
  }
}

export default slime;
