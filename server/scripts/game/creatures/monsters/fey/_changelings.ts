import type { Being, Creature, CreatureHooks, Thing } from '@uojs/server/scripting';

/**
 * What a changeling, and a renegade changeling, does: fighting a player, one time in twenty as it
 * thinks it takes that player's shape, their body, colour and name, and a likeness of all they
 * wear (but their pack and their mount), which is no real thing and cannot be had. Thirty seconds
 * after it last changed, once it has nobody to fight, it is itself again; and so as it is put back
 * after a restart. What it was is kept in its data (`changeling`), and what it wears in another's
 * likeness is not saved.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the scripts
 * beside it.
 */

const KEPT = 'changeling';
/** Layers a likeness is not taken of: the pack, a mount and the bank. */
const NOT_COPIED = new Set([21, 25, 29]);
/** Seconds after it last changed before, idle, it is itself again. */
const REVERTS_AFTER = 30;

interface Kept {
  /** Whose shape it has. */
  into: number;
  at: number;
  body: number;
  hue: number;
  name: string;
}

const keptOf = (self: Creature): Kept | undefined => self.data[KEPT] as Kept | undefined;

/** The likenesses it wears, marked so that they are known again. */
const likenesses = (self: Creature): Thing[] =>
  self
    .worn()
    .map(({ thing }) => thing)
    .filter((thing) => thing.data['likeness'] === true);

function changed(self: Creature): void {
  self.sound(0x511);
  self.effect(0x376a, { speed: 1, duration: 14 });
}

function morph(self: Creature, into: Being): void {
  const was = keptOf(self);
  for (const thing of likenesses(self)) thing.remove();
  self.data[KEPT] = {
    into: into.serial,
    at: self.engine.now(),
    body: was?.body ?? self.body,
    hue: was?.hue ?? self.hue,
    name: was?.name ?? self.name,
  } satisfies Kept;
  self.setBody(into.body);
  self.setHue(into.hue);
  self.rename(into.name);
  for (const { thing, layer } of into.worn()) {
    if (NOT_COPIED.has(layer)) continue;
    const likeness = self.dress(thing.graphic, layer, { hue: thing.hue, passing: true });
    likeness.set('likeness', true);
  }
  changed(self);
}

function revert(self: Creature): void {
  const was = keptOf(self);
  for (const thing of likenesses(self)) thing.remove();
  if (!was) return;
  self.setBody(was.body);
  self.setHue(was.hue);
  self.rename(was.name);
  self.data[KEPT] = undefined;
  changed(self);
}

export const changeling: CreatureHooks = {
  onThink(self) {
    const foe = self.target;
    const was = keptOf(self);
    if (foe?.isPlayer && !foe.dead) {
      if (was?.into !== foe.serial && Math.random() < 0.05) morph(self, foe);
      return;
    }
    if (was && !self.fighting && self.engine.now() - was.at > REVERTS_AFTER) revert(self);
  },
  onRestore(self) {
    revert(self);
  },
  onDeath(self, _killer, corpse) {
    for (const thing of corpse?.contents() ?? [])
      if (thing.data['likeness'] === true) thing.remove();
    for (const thing of likenesses(self)) thing.remove();
  },
};
