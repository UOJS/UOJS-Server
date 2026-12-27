import type { Being } from '@uojs/server/scripting';
import { buffIcons } from '../combat/_buff-icons.ts';
import { propertiesOf } from '../items/_properties.ts';

/**
 * Stealth: moving while hidden, by the pre-AOS rules.
 *
 * It takes 80 Hiding (learnt, not added by what they wear) to try at all (50 from Samurai Empire on, 30 from Mondain's Legacy), and cannot be done in heavy armour,
 * nor by a gargoyle on the wing.
 * Armour makes it harder in proportion: every point of rating is two of
 * skill. A success is a step unseen for every ten points of Stealth (five from Age of Shadows on); the
 * step after the last gives them away.
 *
 * From Samurai Empire on (the server counts the steps,
 * network/handlers/character.ts), a hider on foot with 25
 * Stealth may run, each running step costing two, and once the steps are
 * spent a step at a walk tries Stealth again rather than giving them away;
 * without 25 Stealth, or mounted, any step does.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it (stealth.ts, and Shadowjump's).
 */
const NEEDS_HIDING = 80;
const NEEDS_HIDING_SE = 50;
const NEEDS_HIDING_ML = 30;
const MAX_ARMOUR = 26;
/** From Age of Shadows on, armour is weighed by what it is and where it is worn, and much more of it may be worn. */
const AOS_MAX_ARMOUR = 42;
/** By material, the weight of a piece on the neck, the hands, the head, the arms, the legs and the chest; a shield weighs nothing. */
const AOS_ARMOUR: Readonly<Record<string, readonly number[]>> = {
  Studded: [2, 2, 0, 4, 6, 10],
  Bone: [0, 5, 10, 10, 15, 25],
  Ringmail: [0, 5, 0, 10, 15, 25],
  Chainmail: [0, 0, 10, 0, 15, 25],
  Plate: [5, 5, 10, 10, 15, 25],
  Dragon: [0, 5, 10, 10, 15, 25],
};
/** Where on the body a layer is, in the order of the table: the neck, the hands, the head, the arms, the legs, the chest. */
const POSITION: Readonly<Record<number, number>> = {
  10: 0,
  7: 1,
  6: 2,
  19: 3,
  24: 4,
  23: 4,
  4: 4,
  13: 5,
  17: 5,
  22: 5,
  5: 5,
};

/** What someone's armour weighs against moving quietly, from Age of Shadows on: a piece of mage armour weighs nothing. */
function aosArmour(by: Being): number {
  let total = 0;
  for (const { thing, layer } of by.worn()) {
    const at = POSITION[layer];
    if (at === undefined || (propertiesOf(thing)['mageArmour'] ?? 0) > 0) continue;
    const material = at === undefined ? undefined : by.engine.armourMaterial(thing.graphic);
    total += (material && at !== undefined ? AOS_ARMOUR[material]?.[at] : 0) ?? 0;
  }
  return total;
}

/**
 * One try at moving quietly, as using the skill is: after a Shadowjump too,
 * which tries it again where the ninja lands. On a success they are marked
 * as moving quietly by this hiding (`stealthing`), which a Shadowjump asks
 * after (`isStealthing`).
 */
export function tryStealth(by: Being): void {
  if (!by.hidden) return by.tellCliloc(502725); // You must hide first
  const later = by.engine.era.atLeast('aos');
  const armour = later ? aosArmour(by) : by.armour;
  // The skill is tried over a band eighty points wide from Age of Shadows on, a hundred before.
  const band = later ? 80 : 100;
  const problem = by.flying
    ? 1113415 // You cannot use this ability while flying.
    : // What they have learnt of Hiding, not what their things add to it.
      by.baseSkill('Hiding') <
        (by.engine.era.atLeast('ml')
          ? NEEDS_HIDING_ML
          : by.engine.era.atLeast('se')
            ? NEEDS_HIDING_SE
            : NEEDS_HIDING)
      ? 502726 // You are not hidden well enough.  Become better at hiding.
      : armour >= (later ? AOS_MAX_ARMOUR : MAX_ARMOUR)
        ? 502727 // You could not hope to move quietly wearing this much armor.
        : !by.checkSkill('Stealth', (by.skill('Stealth') - (-20 + armour * 2)) / band)
          ? 502731 // You fail in your attempt to move unnoticed.
          : undefined;
  if (problem) {
    by.reveal();
    by.tellCliloc(problem);
    return;
  }
  // A step for every ten points of Stealth; for every five from Age of Shadows on.
  by.sneak(Math.max(1, Math.floor(by.skill('Stealth') / (later ? 5 : 10))));
  by.data['stealthing'] = by.hidingMark;
  by.tellCliloc(502730); // You begin to move quietly.
  // From Mondain's Legacy on, the hiding icon says so: titled Stealth.
  buffIcons(by)?.show(by, 'hiding', { title: 1044107, secondary: 1075655 });
}

/** Whether someone is moving quietly by the hiding they are in now. */
export const isStealthing = (who: Being): boolean =>
  who.hidden && who.data['stealthing'] === who.hidingMark;
