import type { Being, Creature, Spot, Thing } from '@uojs/server/scripting';
import type { PeerlessBoss } from '../../features/peerless/index.ts';
import { buffIcons } from '../../combat/_buff-icons.ts';

/**
 * What the six peerless masters share (game/features/peerless/index.ts keeps their
 * altars): their helpers, their death, and the two ways a master's presence
 * weighs on those about it, the Aura of Nausea and the Howl of Cacophony.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const peerless = (self: Being): PeerlessBoss | undefined =>
  self.engine.service<PeerlessBoss>('peerless');
export const random = (n: number): number => Math.floor(Math.random() * n);
export const between = (low: number, high: number): number => low + random(high - low + 1);
export const spotOf = (who: Being): Required<Spot> => ({
  map: who.map,
  x: who.x,
  y: who.y,
  z: who.z,
});

/** A spot within so many tiles, where one may stand. */
export function near(self: Being, range: number, of: Being = self): Required<Spot> {
  return (
    peerless(self)?.near(spotOf(of), range) ?? {
      map: of.map,
      x: of.x + between(-range, range),
      y: of.y + between(-range, range),
      z: of.z,
    }
  );
}

/** A helper beside a spot, counted with its master's altar (or simply there, for a master no altar called). */
export function helper(
  self: Creature,
  kind: string,
  at: Spot,
  target?: Being,
): Creature | undefined {
  const service = peerless(self);
  if (service) return service.helper(self, kind, at, target);
  const [one] = self.spawn(kind, { at, passing: true });
  if (one && target) one.attack(target);
  return one;
}

/** Words of the client's own over it, to every player near. */
export function sayCliloc(self: Being, cliloc: number): void {
  for (const who of self.nearby(12)) if (who.isPlayer) who.tellCliloc(cliloc, self);
}

/** Whoever it may lay its weight on: players, and what serves them. */
export const isFoe = (self: Being, who: Being): boolean =>
  !who.is(self) && !who.dead && !who.isStaff && (who.isPlayer || who.master?.isPlayer === true);

/** Seconds by the game's clock. */
export const now = (self: Being): number => self.engine.now();

/** Its moment for a thing has come (and is put off so many seconds more), as its clocks are kept on it. */
export function due(self: Being, name: string): boolean {
  return now(self) >= Number(self.data[`next ${name}`] ?? 0);
}
export function putOff(self: Being, name: string, seconds: number): void {
  self.data[`next ${name}`] = now(self) + seconds;
}

/** Lays properties on someone for a while (as spells lay them), each time anew. */
export function lay(who: Being, name: string, laid: Record<string, number>, seconds: number): void {
  const until = who.engine.now() + seconds;
  // When it ends, kept with it as the creatures' own lays keep theirs (game/creatures/_creature-abilities.ts).
  who.data[`laid ${name}`] = { ...laid, ends: until };
  who.data[`${name} until`] = until;
  who.recomputeStats();
  who.engine.later(seconds, () => {
    if (who.gone || who.data[`${name} until`] !== until) return;
    delete who.data[`laid ${name}`];
    delete who.data[`${name} until`];
    who.recomputeStats();
    if (name === 'howl of cacophony') who.setSpeed('normal');
  });
}
export const under = (who: Being, name: string): boolean => {
  const laid = who.data[`laid ${name}`] as { ends?: number } | undefined;
  return laid !== undefined && (laid.ends === undefined || laid.ends > who.engine.now());
};

/**
 * The Aura of Nausea: now and then (forty seconds to a minute and ten
 * apart), with its foe within four tiles, every foe within four is
 * overwhelmed for half a minute: 5 slower to cast, 60 slower to swing, 60
 * worse to hit and to fend off a blow.
 */
export function auraOfNausea(self: Creature): void {
  const target = self.target;
  if (!target || target.dead || self.distanceTo(target) > 4 || !due(self, 'nausea')) return;
  putOff(self, 'nausea', 40 + Math.random() * 30);
  for (const who of self.nearby(4)) {
    if (!isFoe(self, who) || !self.lineTo(who)) continue;
    lay(
      who,
      'aura of nausea',
      { castSpeed: -5, swingSpeed: -60, hitChance: -60, defendChance: -60 },
      30,
    );
    who.animate(32, 5);
    who.tellCliloc(1072068); // Your enemy's putrid presence envelops you, overwhelming you with nausea.
    // From High Seas on, the client's icon for it, counting down: swings, hits and defence 60 worse, casting 5 slower.
    buffIcons(who)?.show(who, 'aura of nausea', { seconds: 30, args: [60, 60, 60, 5] });
  }
}

/**
 * The Howl of Cacophony: one blow in ten that lands, no oftener than every
 * half a minute, leaves its foe able only to walk for half a minute, and 5
 * slower to cast and recover, 60 slower to swing.
 */
export function howlOfCacophony(self: Creature, target: Being): void {
  if (under(target, 'howl of cacophony') || !due(self, 'howl') || Math.random() >= 0.1) return;
  putOff(self, 'howl', 30);
  lay(target, 'howl of cacophony', { castSpeed: -5, castRecovery: -5, swingSpeed: -60 }, 30);
  target.setSpeed('walk');
  // From High Seas on, the client's icon for it, counting down: swings 60 slower, casting and recovery 5.
  buffIcons(target)?.show(target, 'howl of cacophony', { seconds: 30, args: [60, 5, 5] });
  target.tellCliloc(1072069); // A cacophonic sound lambastes you, suppressing your ability to move.
  target.sound(0x584);
}

/** Its drops shared with the rest, and its altar told. */
export function died(self: Being, corpse: Thing | undefined): void {
  peerless(self)?.slain(self, corpse);
}

/** Puts a thing of a kind in its body where the world has that kind (an artifact another script makes). */
export function dropIf(self: Being, corpse: Thing | undefined, kind: string): void {
  if (corpse && self.engine.itemKindNames().includes(kind)) corpse.add(kind);
}

/** Where the fire ring's flames rise about its master, and which way each lies: three on either side of it, north and south, and one east and one west. */
const FIRE_RING: readonly (readonly [dx: number, dy: number, graphic: number])[] = [
  [-1, -1, 0x398c],
  [1, -1, 0x398c],
  [-1, 2, 0x398c],
  [1, 2, 0x398c],
  [-1, 0, 0x3996],
  [2, 0, 0x3996],
];
const FIRE_RING_SECONDS = 5;

/**
 * The fire ring: now and then (one time in ten as it thinks, while it has a
 * foe and more than four fifths of its health, ten seconds apart at least,
 * and not in its first ten), flames rise about its master for five seconds,
 * which burn as a fire field burns: whoever steps into one, and whoever
 * stands in one each second, takes two of fire, less what they resist. They
 * spare their master. The Shimmering Effusion's.
 */
export function fireRing(self: Creature): void {
  if (!self.target || self.dead || self.hits <= self.hitsMax * 0.8) return;
  if (self.data['next fire ring'] === undefined) return putOff(self, 'fire ring', 10);
  if (!due(self, 'fire ring') || Math.random() >= 0.1) return;
  putOff(self, 'fire ring', 10);
  const engine = self.engine;
  const flames: Thing[] = [];
  for (const [dx, dy, graphic] of FIRE_RING) {
    const spot = { map: self.map, x: self.x + dx, y: self.y + dy, z: self.z };
    const flame = engine.conjure(
      graphic,
      spot,
      { kind: 'fire', by: self, magery: self.skill('Magery'), blocks: false },
      FIRE_RING_SECONDS,
    );
    if (flame) flames.push(flame);
  }
  if (flames.length === 0) return;
  engine.soundAt(spotOf(self), 0x208);
  const combat = ():
    | { harm(target: Being, amount: number, kinds: { fire: number }, from?: Being): void }
    | undefined => engine.service('combat');
  const burn = (): void => {
    for (const flame of flames) {
      const at = flame.exists ? flame.spot : undefined;
      if (!at) continue;
      for (const who of engine.beingsNear({ ...at, map: flame.map ?? self.map }, 0)) {
        if (who.is(self) || who.dead || who.x !== at.x || who.y !== at.y) continue;
        engine.soundAt({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x208);
        combat()?.harm(who, 2, { fire: 100 }, self);
      }
    }
  };
  // Whoever stands where a flame rises is in it.
  burn();
  for (let second = 1; second < FIRE_RING_SECONDS; second++) engine.later(second, burn);
}
