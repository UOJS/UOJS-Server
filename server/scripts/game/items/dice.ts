import { item } from '@uojs/server/scripting';

/**
 * Dice and their cup, in every era: used from the pack or from within two
 * paces, the two dice are rolled, and everyone who sees the one who rolled is
 * told over the dice who shook the cup (1042713), what each die shows
 * (1042714, 1042715) and what they come to (1042716).
 */
const die = (): number => 1 + Math.floor(Math.random() * 6);

export default item('dices', {
  graphic: 0x0fa7,
  everyOne: true,
  onUse(dice, by) {
    const [first, second] = [die(), die()];
    for (const watcher of by.watchers()) {
      // <name> shakes the cup and spills the dice
      watcher.tellCliloc(1042713, dice, { affix: { text: `${by.name} `, before: true } });
      // The first die rolls to a stop and shows: / The second die stops and shows: / Total for this roll:
      watcher.tellCliloc(1042714, dice, { affix: { text: ` ${first}` } });
      watcher.tellCliloc(1042715, dice, { affix: { text: ` ${second}` } });
      watcher.tellCliloc(1042716, dice, { affix: { text: ` ${first + second}` } });
    }
  },
});
