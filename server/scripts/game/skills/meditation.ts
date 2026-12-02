import { client, skill, type Thing } from '@uojs/server/scripting';
import { propertiesOf } from '../items/_properties.ts';

/**
 * Meditation: a trance in which mana mends faster, by the pre-AOS rules.
 *
 * It needs empty hands (a spellbook or a runebook may be held), a body not
 * near death, and mana to recover. It is easier the more skill there is and
 * harder the more mana there is to get back. Moving, fighting or casting
 * breaks the trance, which is the server's doing.
 *
 * From Age of Shadows on a body near death may settle, armour that hinders
 * meditation forbids it, and what is in the hands is put away in the pack,
 * all but a weapon or shield with Spell Channeling, which stays.
 */
const BOOKS: ReadonlySet<string> = new Set(['runebook', 'runic atlas']);
/** Whether a thing may stay in the hand of one who meditates: a spellbook or a runebook, and from Age of Shadows what has Spell Channeling. */
const mayHold = (thing: Thing, later: boolean): boolean =>
  thing.graphic === client.spellbook ||
  BOOKS.has(thing.kind ?? '') ||
  (later && (propertiesOf(thing)['spellChanneling'] ?? 0) > 0);

export default skill('Meditation', {
  use(by) {
    // Sitting down to meditate is not a way of staying hidden.
    by.reveal();
    if (by.busy) {
      by.tellCliloc(501845); // You are busy doing something else and cannot focus.
      return 5;
    }
    const later = by.engine.era.atLeast('aos');
    // Before Age of Shadows a body near death cannot settle; from it on, it can.
    if (!later && by.hits < Math.floor(by.hitsMax / 10)) {
      by.tellCliloc(501849); // The mind is strong, but the body is weak.
      return 5;
    }
    if (by.mana >= by.manaMax) {
      by.tellCliloc(501846); // You are at peace.
      return later ? 10 : 5;
    }
    // From Age of Shadows on, any armour that hinders meditation forbids it.
    if (later && by.meditationHindered) {
      by.tellCliloc(500135); // Regenerative forces cannot penetrate your armor.
      return 10;
    }
    const held = by.inHands.filter((thing) => !mayHold(thing, later));
    if (held.length > 0) {
      // Before Age of Shadows the hands must be free; from it on, what is in them is put away.
      if (!later || !by.isPlayer || !by.pack) {
        by.tellCliloc(502626); // Your hands must be free to cast spells or meditate.
        return 2.5;
      }
      for (const thing of held) by.stow(thing);
      by.refreshStatus();
    }
    const points = by.skill('Meditation');
    const chance = (50 + (points - (by.manaMax - by.mana)) * 2) / 100;
    if (chance <= Math.random()) {
      by.tellCliloc(501850); // You cannot focus your concentration.
      return 10;
    }
    by.checkSkill('Meditation', points / 100);
    by.meditate();
    by.tellCliloc(501851); // You enter a meditative trance.
    by.sound(0xf9);
    return 10;
  },
});
