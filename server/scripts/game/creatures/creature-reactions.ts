import { system, type Being, type Creature } from '@uojs/server/scripting';

/**
 * Tells a creature when it has been struck, so that its script may answer
 * as it is struck by a blow or a spell: a fan
 * dancer throws its fan at one who struck it from afar, a yamandon spits
 * poison at all about. A creature's script hears it as an order (see
 * `Creature.order`, and the script's onOrder):
 *
 * - "got melee attack", about the attacker: a blow (hand to hand, or an
 *   arrow or bolt) has landed on it;
 * - "damaged by spell", about the caster: a spell's harm has reached it.
 *
 * Each is told a moment after, once the harm is done, and only to a
 * creature still alive. What a creature does when it lands a blow itself
 * is its own script's onHit, and being hurt by anything its onHurt.
 */
export default system(
  'creature-reactions',
  ({ engine, adjust }) => {
    function tell(target: Being, what: string, about: Being): void {
      if (target.isPlayer || target.is(about)) return;
      engine.later(0, () => {
        if (target.dead || target.gone || about.gone) return;
        (target as Creature).order(what, about);
      });
    }
    adjust('damage', (attacker, target) => void tell(target, 'got melee attack', attacker));
    adjust('spellDamage', (caster, target) => void tell(target, 'damaged by spell', caster));
  },
  'Tells creatures when a blow or a spell has struck them, for those that answer it.',
);
