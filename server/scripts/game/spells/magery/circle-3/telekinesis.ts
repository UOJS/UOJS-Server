import { spell } from '@uojs/server/scripting';
import { locks } from '../_chests.ts';

const die = (): number => 1 + Math.floor(Math.random() * 6);

/**
 * Opens a container from where the caster stands, as if they had walked up
 * to it: which is the safe way to find out whether a chest is trapped. A
 * body is a container too, opened to whoever may open it by hand. Dice and
 * their cup are rolled from afar. From
 * Endless Journey it no longer sets off a treasure chest's trap, which only
 * the Remove Trap skill takes apart (game/features/treasure-maps/forgotten-treasures.ts). A spell of the
 * third circle.
 */
export default spell('Telekinesis', {
  book: 21,
  circle: 3,
  words: 'Ort Por Ylem',
  reagents: ['bloodmoss', 'mandrake root'],
  gesture: 203,
  target: 'item',
  canTarget(caster, { thing }) {
    // What lies about, or is the caster's own: not what someone else carries.
    if (
      !thing ||
      !(thing.kind === 'dices' || thing.isContainer || locks(caster)?.isChest(thing)) ||
      (thing.holder && !thing.holder.is(caster))
    )
      return "This spell won't work on that!";
    return undefined;
  },
  cast(caster, { thing }, magic) {
    if (!thing) return;
    if (thing.kind === 'dices') {
      magic.sparkleAt(thing.spot ?? caster, 0x376a, 0x1f5);
      // The cup is shaken for them: who rolled, what each die shows and what they come to, said over the dice.
      const [first, second] = [die(), die()];
      for (const watcher of caster.watchers()) {
        watcher.tellCliloc(1042713, thing, { affix: { text: `${caster.name} `, before: true } });
        watcher.tellCliloc(1042714, thing, { affix: { text: ` ${first}` } });
        watcher.tellCliloc(1042715, thing, { affix: { text: ` ${second}` } });
        watcher.tellCliloc(1042716, thing, { affix: { text: ` ${first + second}` } });
      }
      return;
    }
    // Whatever keeps them from opening it by hand keeps the spell from it (a body whose spoils are another's).
    const forbidden = caster.engine.forbidden('use', caster, thing);
    if (forbidden !== undefined) return caster.tell(forbidden);
    magic.sparkleAt(thing.spot ?? caster, 0x376a, 0x1f5);
    const chests = locks(caster);
    if (chests) chests.open(thing, caster);
    else caster.lookIn(thing);
  },
});
