import { skill } from '@uojs/server/scripting';
import { HOLD_SECONDS, tameAt } from './_taming.ts';

/**
 * Animal Taming, by the pre-AOS rules.
 *
 * The tamer picks an animal and talks to it, three or four times, a few
 * seconds apart, each time showing themselves if they were hidden. They
 * must stay within reach and in its sight, and the animal may not be hurt
 * meanwhile (the tamer may: a dragon bites while it is talked to). Nobody tries an animal that takes more
 * skill than they have, nor one somebody else is taming. Then comes the one
 * roll: next to nothing at just what the animal takes, even at twenty-five
 * points over, certain at fifty. An animal that has had masters before is
 * harder by six points for each, and one that has had five will have no
 * sixth; but a master it has had before tames it again without a roll.
 * Each time the tamer speaks to an animal that was never theirs, their
 * Animal Lore is exercised. What a master may then ask of it is the pets
 * system's (game/creatures/pets.ts).
 *
 * Some creatures take the attempt badly (dragons and wyrms, the nightmare,
 * the hiryus, the cu sidhe and the like: ANGERED): nineteen times in twenty
 * such a one is angered instead and turns on the tamer, and no taming is
 * begun. A ki-rin is tamed only by men, a unicorn only by women.
 *
 * In every era a creature tamed keeps nine
 * tenths of each of its skills (86 in a hundred if it was held fast while it
 * was being tamed, and a greater dragon 72 with its Magery at nine tenths,
 * the first time), each time it is tamed. One that must be beaten into
 * submission first (its kind's `subdueBeforeTame`: a fire beetle, a giant
 * beetle, a giant ice worm) cannot be tamed above a tenth of its health
 * unless it has had a master before (1054025), and one whose
 * kind says so (`statLossAfterTame`: those, and the hiryu and lesser hiryu)
 * loses half its strength, dexterity, intelligence and most hit points each
 * time it is tamed (Time of Legends' pet training
 * spares one tamed before, which is not Samurai Empire's). Only an elf may
 * tame a cu sidhe (a creature of Mondain's Legacy).
 *
 * Publish 97's new tameables (the shadow wyrm, the phoenix, the frost and
 * stygian drakes and the rest: game/creatures/_pet-training.ts) may be tamed only from Time
 * of Legends; and from it a creature tamed takes the slots and the taming its
 * power gives it (game/creatures/pet-training.ts).
 */
export default skill('Animal Taming', {
  use(by) {
    by.tellCliloc(502789); // Tame which animal?
    by.pickThen(
      (picked) => {
        // Other skills wait while the cursor is up; a cursor cancelled or refused frees them at once.
        if (!by.data['taming']) by.waitBeforeSkill(0);
        if (!picked) return;
        tameAt(by, picked.being);
      },
      undefined,
      { ground: false },
    );
    return HOLD_SECONDS;
  },
});
