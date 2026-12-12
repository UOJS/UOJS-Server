import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { roll } from '../../_tokuno-creatures.ts';

/**
 * A tangling root, from Stygian Abyss on. Goes for people on sight.
 * No poison up to lesser harms it.
 * It carries three mandrake root, and ten logs or, one time in four, ten boards.
 * One in fifty leaves a lucky coin.
 *
 * A player who moves within six tiles of it is, one time in five, caught in
 * its roots (1111641): drawn onto its spot and held there for three to six
 * seconds (1111642), and not caught again for fifteen. One who stands beside
 * it is burnt by the acid on its roots, four a second (1111643). As it thinks,
 * a player seen to have moved since it last thought counts as moving.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

/** Where each player near it stood when it last thought, and when each may next be caught or burnt. */
interface Watch {
  at: Record<number, string>;
  caughtAgain: Record<number, number>;
  burntNext: Record<number, number>;
}

const watchOf = (self: Creature): Watch => {
  const kept = self.data['roots'] as Watch | undefined;
  if (kept) return kept;
  const fresh: Watch = { at: {}, caughtAgain: {}, burntNext: {} };
  self.data['roots'] = fresh;
  return fresh;
};

const mayBeCaught = (self: Creature, who: Being): boolean =>
  who.isPlayer && !who.isStaff && !who.dead && !who.hidden && who.map === self.map;

function entangle(self: Creature, who: Being): void {
  const until = self.engine.now() + roll(3, 6);
  who.data['tangledUntil'] = until;
  who.setFrozen(true);
  who.moveTo({ x: self.x, y: self.y, z: self.z, map: self.map });
  who.sound(0x1fe);
  who.tellCliloc(1111641); // You become entangled in the acid drenched roots.
  self.engine.later(until - self.engine.now(), () => {
    // A later tangling's hold is its own to end.
    if (who.gone || who.data['tangledUntil'] !== until) return;
    delete who.data['tangledUntil'];
    who.setFrozen(false);
    who.tellCliloc(1111642); // You manage to untangle yourself.
  });
}

function rootsThink(self: Creature): void {
  if (self.dead || self.masterSerial !== undefined) return;
  const watch = watchOf(self);
  const now = self.engine.now();
  const seen: Record<number, string> = {};
  for (const who of self.nearby(6)) {
    if (!mayBeCaught(self, who)) continue;
    const spot = `${who.x},${who.y},${who.z}`;
    seen[who.serial] = spot;
    const moved = watch.at[who.serial] !== undefined && watch.at[who.serial] !== spot;
    if (moved && now >= (watch.caughtAgain[who.serial] ?? 0) && Math.random() < 0.2) {
      watch.caughtAgain[who.serial] = now + 15;
      entangle(self, who);
    }
    if (self.distanceTo(who) <= 1 && now >= (watch.burntNext[who.serial] ?? 0)) {
      watch.burntNext[who.serial] = now + 1;
      who.damage(4, self);
      who.tellCliloc(1111643); // The acid is damaging you!
    }
  }
  // Those gone from about it are forgotten, once they may be caught again.
  watch.at = seen;
  for (const serial of Object.keys(watch.caughtAgain).map(Number))
    if (seen[serial] === undefined && now >= watch.caughtAgain[serial]!) {
      delete watch.caughtAgain[serial];
      delete watch.burntNext[serial];
    }
}

export default creature('tangling roots', {
  name: 'a tangling root',
  since: 'sa',
  bodies: [8],
  hits: [231, 246],
  damage: [10, 23],
  str: 173,
  dex: 58,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 53,
  skills: { 'Resisting Spells': 17.6 },
  armor: 18,
  resists: { physical: [35, 40], cold: [10, 20], poison: [100, 100], energy: [10, 20] },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 0,
  sound: 684,
  loot: [
    ...lootPack('filthy rich'),
    { item: 'mandrake root', amount: 3 },
    { item: 'lucky coin', chance: 0.02 },
  ],
  onThink: rootsThink,
  // Ten boards one time in four, else ten logs: never both, never neither.
  onDeath(_self, _killer, corpse) {
    corpse?.add(Math.random() < 0.25 ? 'board' : 'log', 10);
  },
});
