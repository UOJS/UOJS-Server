import { skill, type Being } from '@uojs/server/scripting';
import { conditionOf } from '../combat/combat.ts';

/**
 * Arms Lore: looking over a weapon or a piece of armour, tried from nothing
 * to a hundred. It tells what state the thing is in, and roughly what it is
 * worth in a fight, in the client's own words: a weapon by how hard it hits
 * and how (stabbing, slashing or bashing, in one hand or two, or shot), with
 * whether poison is smeared on it; armour by its rating. On a barded swamp
 * dragon, from Age of Shadows on, how worn its barding is.
 */
/** "It looks like it is about to fall apart." and the nine after it, to "It looks unused.". */
const CONDITION = 1038285;
/** "This armor offers no defense against attackers." and the seven after it. */
const PROTECTION = 1038295;
/** A weapon's words, seven grades of nine: used in one hand or two, to hit, stab, slash or bash, or shot. */
const HARM = 1038216;
const HOW: Readonly<Record<string, number>> = { Fencing: 2, Swordsmanship: 4, 'Mace Fighting': 6 };

export default skill('Arms Lore', {
  delay: 1,
  use(by) {
    by.tellCliloc(500349); // What item do you wish to get information about?
    by.pickThen(
      (picked) => {
        if (!picked) return;
        // A barded swamp dragon: how worn its barding is (game/creatures/dragon-barding.ts).
        if (
          picked.being &&
          by.engine
            .service<{ lore(by: Being, dragon: Being): boolean }>('dragon-barding')
            ?.lore(by, picked.being)
        )
          return;
        const thing = picked.thing;
        const arms = thing?.arms;
        if (!thing || !arms) return by.tellCliloc(500352); // This is neither weapon nor armor.
        // Their own, or what lies or is worn within a couple of paces.
        const wearer = thing.holder;
        if (
          wearer && !wearer.is(by)
            ? wearer.map !== by.map || by.distanceTo(wearer) > 2
            : !by.canReach(thing)
        )
          return by.tell('That is too far away.');
        if (!by.checkSkill('Arms Lore', by.skill('Arms Lore') / 100, thing) && !by.isStaff)
          return by.tellCliloc(500353); // You are not certain...
        const state = conditionOf(thing);
        const worn = state ? Math.floor((state.hits / Math.max(1, state.most)) * 10) : 9;
        by.tellCliloc(CONDITION + Math.max(0, Math.min(9, worn)));
        if (arms.weapon) {
          const weapon = arms.weapon;
          const [least, most] =
            by.engine.era.atLeast('aos') && weapon.aos ? weapon.aos.damage : weapon.damage;
          const mean = Math.trunc((least + most) / 2);
          const grade = mean < 3 ? 0 : Math.ceil(Math.min(mean, 30) / 5);
          by.tellCliloc(
            HARM +
              grade * 9 +
              (weapon.ranged ? 8 : (HOW[weapon.skill] ?? 0) + (weapon.twoHanded ? 1 : 0)),
          );
          if (typeof thing.data['poison'] === 'number' && Number(thing.data['poisonCharges']) > 0)
            by.tellCliloc(1038284); // It appears to have poison smeared on it.
        } else if (arms.armour !== undefined)
          by.tellCliloc(PROTECTION + Math.ceil(Math.min(Math.max(0, arms.armour), 35) / 5));
      },
      undefined,
      { ground: false },
    );
    return 1;
  },
});
