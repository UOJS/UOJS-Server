import { item, type Being } from '@uojs/server/scripting';

/**
 * A smoke bomb, from Samurai Empire on: a
 * ninja's way out of a fight, and what a new ninja starts with.
 *
 * Used from the pack (1060640), by someone of at least fifty in Ninjitsu
 * (1063013) whose last skill has had its time (1070772) and who has ten mana
 * (1049456), it is Hiding used as the skill is (hiding.ts), but with no
 * fight to keep them from it: a house of one's own, or one they are a friend
 * of, the best of places (and before Age of Shadows any house's wall a
 * help), the roll made against Hiding, ten seconds before another skill, and
 * the skill's own words ("You have hidden yourself well", "You fail to
 * hide"). Whether they hide or not, the bomb is spent and the mana
 * with it, with a puff of smoke, both spent once the skill is used. Not while casting (501238). They
 * pile, as the client's data says things of their look do, and one of a
 * pile is spent at a time; in the game they began to pile with Mondain's
 * Legacy.
 */

const SMOKE_BOMB = 0x2808;
const MANA = 10;
const SKILL_SECONDS = 10;

export default item('smoke bomb', {
  name: 'a smoke bomb',
  graphic: SMOKE_BOMB,
  everyOne: true,
  since: 'se',
  onUse(bomb, by) {
    if (!by.pack || !bomb.isWithin(by.pack)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
    if (by.skill('Ninjitsu') < 50)
      return by.tellCliloc(1063013, undefined, { args: '50\tNinjitsu' }); // You need at least ~1_SKILL_REQUIREMENT~ ~2_SKILL_NAME~ skill to use that ability.
    if (by.engine.now() < by.skillReadyAt) return by.tellCliloc(1070772); // You must wait a few seconds before you can use that item.
    if (by.mana < MANA) return by.tellCliloc(1049456); // You don't have enough mana to do that.
    if (by.casting) {
      by.waitBeforeSkill(1);
      return by.tellCliloc(501238); // You are busy doing something else and cannot hide.
    }
    const forbidden = by.engine.forbidden('hide', by, 'item');
    if (forbidden) return by.tell(forbidden);
    // Hiding, as the skill has it, with no fight to stop it.
    const friend =
      by.engine.service<{ isFriendIn(who: Being): boolean }>('houses')?.isFriendIn(by) === true;
    const bonus =
      by.house?.owner === by.serial || friend
        ? 100
        : by.besideHouse && !by.engine.era.atLeast('aos')
          ? 50
          : 0;
    by.waitBeforeSkill(SKILL_SECONDS);
    by.drainMana(MANA);
    by.engine.glow(by, 0x3709, 1, 30, 0x22f);
    bomb.consume(1);
    if (!by.checkSkill('Hiding', (by.skill('Hiding') + bonus) / 100)) {
      by.reveal();
      return by.tellCliloc(501241, by, { hue: 0x22 }); // You fail to hide.
    }
    by.hide();
    by.tellCliloc(501240, by, { hue: 0x1f4 }); // You have hidden yourself well.
  },
});
