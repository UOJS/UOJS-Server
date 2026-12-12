import { creature, type Being, type Creature, type Spot } from '@uojs/server/scripting';

/**
 * A revenant of Khaldun. Goes for people on sight.
 * No poison up to lethal harms it.
 *
 * It is raised by a murder in Khaldun (`raiseRevenant`, called by what watches the dungeon): where
 * a player murders another there, a revenant rises at the body and goes for the murderer, one for
 * each murderer at a time. It is gone when the murderer dies, after ten minutes, or at a restart
 * (it is not saved); one made by staff, with nobody to hunt, is gone as soon as it thinks.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

/** Each revenant's murderer, and when it is gone (the game's clock, in seconds). */
const hunting = new Map<number, { murderer: Being; until: number }>();

/** How long a revenant hunts, in seconds. */
const HUNTS = 600;

/**
 * Whether a murderer has a revenant after them already. One whose ten minutes are up no longer
 * counts, though it has not thought since to go (left with nobody near, it does not think), and
 * is let go of here.
 */
export function hunted(murderer: Being): boolean {
  const now = murderer.engine.now();
  for (const [serial, one] of hunting) {
    if (now > one.until || one.murderer.gone) {
      hunting.delete(serial);
      continue;
    }
    if (one.murderer.is(murderer)) return true;
  }
  return false;
}

/**
 * Raises a revenant where a murder's victim fell, to hunt the murderer: nothing if one already
 * hunts them. It is made `passing`, so that a restart does not keep it.
 */
export function raiseRevenant(at: Required<Spot>, murderer: Being): Creature | undefined {
  if (hunted(murderer) || murderer.dead || murderer.gone) return undefined;
  const engine = murderer.engine;
  const made = engine.makeCreature('khaldunrevenant', at, 10, undefined, { passing: true });
  if (!made) return undefined;
  hunting.set(made.serial, { murderer, until: engine.now() + HUNTS });
  made.effect(0x13a7, { speed: 10, duration: 15 });
  made.sound(0x29);
  made.attack(murderer);
  return made;
}

function hunt(self: Creature): void {
  const one = hunting.get(self.serial);
  if (!one || one.murderer.dead || one.murderer.gone || self.engine.now() > one.until) {
    hunting.delete(self.serial);
    self.remove();
    return;
  }
  if (!self.target && one.murderer.distanceTo(self) <= 18) self.attack(one.murderer);
}

export default creature('khaldun revenant', {
  name: 'a revenant',
  bodies: [970],
  hue: 0x41ce,
  hits: [241, 300],
  damage: [20, 30],
  str: 451,
  dex: 306,
  int: 151,
  stepSeconds: 0.36,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 125.1, Swordsmanship: 145.1 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [30, 40],
    cold: [60, 70],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { idle: 0x1bf, anger: 0x107, death: 0xfd },
  onThink: hunt,
  // One saved before revenants passed is not kept over a restart.
  onRestore(self) {
    self.remove();
  },
  onDeath(self) {
    self.effect(0x376a, { speed: 10, duration: 1 });
    hunting.delete(self.serial);
  },
});
