import { skill, type Being } from '@uojs/server/scripting';

/**
 * Begging, in every era.
 *
 * "To whom do you wish to grovel?" (500397): a person who is no player, not
 * a beast, within two paces, and (before Mondain's Legacy) not from
 * horseback. The beggar bows, and
 * two seconds later the one begged from judges them: a beggar of bad karma
 * may be turned away out of hand ("Thou dost not look trustworthy...",
 * 500406), as likely the worse their karma; otherwise Begging is checked,
 * from nothing to a hundred. Pitied, the beggar is given a tenth of what is
 * in the purse, at most ten gold (up to fourteen for the famous, a gold more
 * for each 2500 fame), and it costs them karma: as much as they have above
 * -3000, and never more than forty. The skill waits ten seconds after a
 * plea, and none after one that came to nothing before it was made.
 *
 * What a person has in their purse: a shopkeeper carries a
 * hundred to two hundred gold, any other the gold its kind carries; it is
 * decided the first time anyone begs and kept (`purse`), so that what is
 * given is not there when the body is searched (combat.ts reads it). One who
 * carries none is unwilling to give (500404).
 *
 * When the skill fails the beggar is told "They seem unwilling to give you
 * any money.", not the one begged from. The elves' gifts of
 * food (Mondain's Legacy) are not here.
 */
const MOUNT = 25;

/** Which way leads from one to another: 0 is north, and round by the east to 7. */
function facingTo(from: Being, to: Being): number {
  const [dx, dy] = [Math.sign(to.x - from.x), Math.sign(to.y - from.y)];
  return (
    (
      {
        '0,-1': 0,
        '1,-1': 1,
        '1,0': 2,
        '1,1': 3,
        '0,1': 4,
        '-1,1': 5,
        '-1,0': 6,
        '-1,-1': 7,
      } as Record<string, number>
    )[`${dx},${dy}`] ?? from.facing
  );
}

/** Words of the client's said over someone, for everyone who can see them. */
function sayOver(who: Being, cliloc: number): void {
  for (const watcher of who.watchers()) watcher.tellCliloc(cliloc, who);
}

/** What someone has to give: decided the first time, and kept with them. */
export function purseOf(them: Being): number {
  const kept = them.data['purse'];
  if (typeof kept === 'number') return kept;
  const between = (low: number, high: number): number =>
    low + Math.floor(Math.random() * (high - low + 1));
  const gold = them.natural?.gold;
  const purse = them.shop || them.banker ? between(100, 200) : gold ? between(gold[0], gold[1]) : 0;
  them.data['purse'] = purse;
  return purse;
}

interface Fame {
  fameOf(who: Being): number;
  karmaOf(who: Being): number;
  awardKarma(who: Being, offset: number, tell?: boolean): void;
}

export default skill('Begging', {
  use(by) {
    by.reveal();
    by.tellCliloc(500397); // To whom do you wish to grovel?
    by.pickThen(
      (picked) => {
        by.reveal();
        const them = picked?.being;
        if (!picked) return by.waitBeforeSkill(0);
        const refusal = !them
          ? 500399 // There is little chance of getting money from that!
          : them.isPlayer
            ? 500398 // Perhaps just asking would work better.
            : them.bodyType !== 'human'
              ? 500399
              : by.map !== them.map || by.distanceTo(them) > 2
                ? them.female
                  ? 500402 // You are too far away to beg from her.
                  : 500401 // You are too far away to beg from him.
                : // Nobody gives to a beggar on horseback, before Mondain's Legacy; from it on they do.
                  !by.engine.era.atLeast('ml') && by.worn().some(({ layer }) => layer === MOUNT)
                  ? 500404 // They seem unwilling to give you any money.
                  : undefined;
        if (refusal !== undefined || !them) {
          by.waitBeforeSkill(0);
          return by.tellCliloc(refusal ?? 500399);
        }
        by.face(facingTo(by, them));
        them.face(facingTo(them, by));
        by.animate(32, 5); // a bow
        by.engine.later(2, () => judge(by, them));
      },
      undefined,
      { ground: false },
    );
    // Until the plea is answered no other skill is used; how long after that is the plea's to say.
    return 3600;
  },
});

function judge(by: Being, them: Being): void {
  by.waitBeforeSkill(10);
  if (by.gone || them.gone) return;
  const fame = by.engine.service<Fame>('fame');
  const karma = fame?.karmaOf(by) ?? 0;
  // One who carries nothing at all has no purse to open.
  if (!them.shop && !them.banker && !them.natural?.gold) return by.tellCliloc(500404); // They seem unwilling to give you any money.
  const purse = purseOf(them);
  if (karma < 0 && 0.5 - karma / 8570 > Math.random()) return sayOver(them, 500406); // Thou dost not look trustworthy... no gold for thee today!
  if (!by.checkSkill('Begging', by.skill('Begging') / 100, them)) return by.tellCliloc(500404); // They seem unwilling to give you any money.
  const most = Math.max(10, Math.min(14, 10 + Math.trunc((fame?.fameOf(by) ?? 0) / 2500)));
  const given = Math.min(most, Math.trunc(purse / 10));
  if (given <= 0) return sayOver(them, 500407); // I have not enough money to give thee any!
  them.data['purse'] = purse - given;
  sayOver(them, 500405); // I feel sorry for thee...
  by.give('gold', given);
  by.sound(given <= 1 ? 0x2e4 : given <= 5 ? 0x2e5 : 0x2e6);
  if (karma > -3000) fame?.awardKarma(by, -Math.min(40, karma + 3000), true);
}
