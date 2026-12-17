import type { Being, Creature, CreatureHooks } from '@uojs/server/scripting';

/**
 * What the renowned creatures of Stygian Abyss share: each is called by its
 * kind's name with "[Renowned]" after it, and as one dies an artifact may go
 * to one of those who fought it.
 *
 * One time in twenty it is one of the kind's own artifacts (none, for a kind
 * that has none of its own), else one time in ten one of those it shares
 * with others (game/creatures/named/renowned-artifacts.ts, game/items/sa-artifacts.ts). It goes to one of the
 * players who harmed it, drawn by the harm each did (a pet's counted as its
 * master's): of those alive, on its map within thirty-two tiles of where it
 * fell, with room in their pack. Nobody who qualifies, and none is made. It
 * goes into their pack: "For your valor in combating the fallen beast, a
 * special artifact has been bestowed on you."
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const OWN_CHANCE = 0.05;
export const SHARED_CHANCE = 0.1;
const REACH = 32;
const HARM = 'renownedHarm';
/** Its hit points when last hurt: what the blow that kills it takes. */
const LAST_HITS = 'renownedLastHits';

/** The harm each player has done this one, by the player's serial. */
const harmDone = (self: Creature): Record<number, number> =>
  (self.data[HARM] as Record<number, number> | undefined) ?? {};

/** Harm done it, counted to the player who did it (a pet's to its master). */
function noteHarm(self: Creature, by: Being | undefined, amount: number): void {
  const player = by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
  if (!player || amount <= 0) return;
  const done = harmDone(self);
  done[player.serial] = (done[player.serial] ?? 0) + amount;
  self.data[HARM] = done;
}

/** Gives one of those who fought it the artifact, by the harm each did. Says who had it, if anyone. */
export function award(self: Creature, kind: string): Being | undefined {
  const graphic = self.engine.named(kind)?.graphic;
  if (graphic === undefined) return undefined;
  const done = harmDone(self);
  const pool = self.nearby(REACH).flatMap((who) => {
    const harm = done[who.serial] ?? 0;
    if (!who.isPlayer || who.dead || harm <= 0 || !who.pack?.fits(graphic, 1)) return [];
    return [{ who, harm }];
  });
  const total = pool.reduce((sum, one) => sum + one.harm, 0);
  if (total <= 0) return undefined;
  let roll = Math.random() * total;
  const to = pool.find((one) => (roll -= one.harm) < 0)?.who ?? pool[pool.length - 1]!.who;
  if (!to.pack?.add(kind, 1)) return undefined;
  to.sound(0x5b4);
  to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
  return to;
}

/** A renowned creature's title, its count of who harmed it, and its artifact as it dies. */
export function renowned(own: readonly string[], shared: readonly string[]): CreatureHooks {
  return {
    onSpawn(self) {
      self.setTitle('[Renowned]');
    },
    onHurt(self, by, amount) {
      noteHarm(self, by, amount);
      self.data[LAST_HITS] = self.hits;
    },
    onDeath(self, killer) {
      // The blow that kills it is harm done too: what it had left when last hurt.
      const left = self.data[LAST_HITS];
      noteHarm(
        self,
        killer,
        self.engine
          .service<{ killingBlow(victim: Being): number | undefined }>('combat')
          ?.killingBlow(self) ?? (typeof left === 'number' ? left : self.hitsMax),
      );
      if (self.summoned || self.noKillAwards) return;
      const roll = Math.random();
      const list = roll < OWN_CHANCE ? own : roll < OWN_CHANCE + SHARED_CHANCE ? shared : [];
      const kind = list[Math.floor(Math.random() * list.length)];
      if (kind) award(self, kind);
    },
  };
}
