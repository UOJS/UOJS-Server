import { skill, type Being } from '@uojs/server/scripting';

/**
 * Hiding, by the pre-AOS rules.
 *
 * Nobody hides while casting a spell, nor from a fight that is close by
 * and in plain sight: the better the hider, the closer it may be (one who
 * fights them from behind a wall does not count). A house one owns or is a friend of is the best of hiding
 * places, and the wall of any house is a help. A failure is ten seconds before another
 * skill, as a success is; being unable to try costs nothing.
 */
export default skill('Hiding', {
  use(by) {
    // What forbids hiding says why (a Humility Hunt, from Time of Legends).
    const forbidden = by.engine.forbidden('hide', by, 'skill');
    if (forbidden) {
      by.tell(forbidden);
      return 0;
    }
    if (by.casting) {
      by.tellCliloc(501238); // You are busy doing something else and cannot hide.
      return 1;
    }
    const points = Math.min(100, Math.floor(by.skill('Hiding')));
    const range = Math.min(Math.floor((100 - points) / 2) + 8, 18);
    const foe = by.fighting;
    const fighting =
      (foe !== undefined && by.distanceTo(foe) <= range && by.lineTo(foe)) ||
      by.nearby(range).some((other) => other.fighting?.is(by) && other.lineTo(by));
    if (fighting) {
      by.reveal();
      by.tellCliloc(501237, by, { hue: 0x22 }); // You can't seem to hide right now.
      return 0;
    }
    // A house of one's own, or one they are a friend of, is the best place to hide; before Age of Shadows, the wall of any house beside one helps too.
    const friend =
      by.engine.service<{ isFriendIn(who: Being): boolean }>('houses')?.isFriendIn(by) === true;
    const bonus =
      by.house?.owner === by.serial || friend
        ? 100
        : by.besideHouse && !by.engine.era.atLeast('aos')
          ? 50
          : 0;
    if (!by.checkSkill('Hiding', (by.skill('Hiding') + bonus) / 100)) {
      by.reveal();
      by.tellCliloc(501241, by, { hue: 0x22 }); // You fail to hide.
      return 10;
    }
    by.hide();
    by.tellCliloc(501240, by, { hue: 0x1f4 }); // You have hidden yourself well.
    return 10;
  },
});
