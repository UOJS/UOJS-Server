import { client, item, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import {
  button,
  previews,
  row,
  sample,
  text,
  window,
  windowKind,
  type Laid,
} from '../_ui/index.ts';
import { ADDONS, MILL_PARTS, type Addons } from './addons.ts';

/**
 * The deeds of the add-ons placed in houses, and the add-ons that do
 * something when used: training dummies, pickpocket dips, archery buttes,
 * dart boards, a ballot box and the flour mill, with the sheaf of wheat it
 * grinds (game/housing/addons.ts says whose rules these are). The dummies,
 * dips, buttes and boards work by their look, wherever they stand.
 */
const addons = (by: Being): Addons | undefined => by.engine.service<Addons>('addons');

const deeds: ItemKind[] = ADDONS.map((type) =>
  item(type.deed, {
    // A deed named by the client's words (a collection's reward) is blessed, unless its type says not (one a trade makes).
    ...(type.cliloc === undefined
      ? { name: type.name }
      : {
          onCreate: (deed: Thing) => {
            deed.set('cliloc', type.cliloc);
            if (type.blessed !== false) deed.set('blessed', true);
            if (type.hue ?? type.deedHue) deed.setHue((type.hue ?? type.deedHue)!);
          },
        }),
    graphic: 0x14f0,
    ...(type.since ? { since: type.since } : {}),
    onUse: (deed, by) => addons(by)?.useDeed(deed, by),
    // A harpsichord's deed says how many songs it keeps (game/items/harpsichords-items.ts).
    tooltip: (deed: Thing) =>
      Array.isArray(deed.data['songs'])
        ? [{ cliloc: 1153057, args: String((deed.data['songs'] as unknown[]).length) }] // Has ~1_count~ Songs
        : [],
  }),
);

const mounted = (by: Being): boolean =>
  by.worn().some(({ layer }) => layer === client.layers.mount);
/** The direction from one spot to another: 0 is north, and round by the east to 7. */
const directionTo = (from: { x: number; y: number }, to: { x: number; y: number }): number =>
  ((Math.round(Math.atan2(to.x - from.x, from.y - to.y) / (Math.PI / 4)) % 8) + 8) % 8;
/** A skill check from -25 to 25: a point of skill against fifty. */
const practice = (by: Being, skill: string): boolean =>
  by.checkSkill(skill, (by.skill(skill) + 25) / 50);
const PRACTICE_CAP = 25;

/** What is swinging, by serial, until when (by the game's clock): a dummy or a dip just struck. */
const swinging = new Map<number, number>();
const isSwinging = (thing: Thing): boolean =>
  (swinging.get(thing.serial) ?? 0) > thing.engine.now();
/** Sets a dummy or dip swinging for so many seconds: shown as its swinging look until it stops. */
function swing(thing: Thing, still: number, seconds: number, struck?: () => void): void {
  const engine = thing.engine;
  swinging.set(thing.serial, engine.now() + seconds);
  if (!struck) engine.setGraphic(thing, still + 1);
  engine.later(0.25, () => {
    if (!thing.exists) return;
    struck?.();
    if (struck) engine.setGraphic(thing, still + 1);
  });
  engine.later(seconds, () => {
    swinging.delete(thing.serial);
    if (thing.exists) engine.setGraphic(thing, still);
  });
}

/** A training dummy: struck with the weapon in hand (or the fists), it trains that weapon's skill up to 25. */
const trainingDummy = item('training dummy', {
  graphic: 0x1074,
  alsoGraphics: [0x1075, 0x1070, 0x1071],
  everyOne: true,
  onUse(dummy, by) {
    const still = dummy.graphic & ~1;
    const weapon = by.weapon;
    const reach = weapon.thing?.arms?.weapon?.range ?? 1;
    if (weapon.ranged) return by.tellCliloc(501822); // You can't practice ranged weapons on this.
    if (!dummy.spot || by.distanceTo(dummy.spot) > reach) return by.tellCliloc(501816); // You are too far away to do that.
    if (isSwinging(dummy)) return by.tellCliloc(501815); // You have to wait until it stops swinging.
    if (by.skill(weapon.skill) >= PRACTICE_CAP) return by.tellCliloc(501828); // Your skill cannot improve any further by simply practicing with a dummy.
    if (mounted(by)) return by.tellCliloc(501829); // You can't practice on this while on a mount.
    // It swings a moment after the blow, with the sound of it, and stops three seconds on.
    swing(dummy, still, 3, () =>
      dummy.engine.soundAt(
        { map: dummy.map ?? by.map, ...dummy.spot! },
        [0x3a4, 0x3a6, 0x3a9, 0x3ae, 0x3b4, 0x3b6][Math.floor(Math.random() * 6)] ?? 0x3a4,
      ),
    );
    by.face(directionTo(by, dummy.spot));
    by.animate(weapon.action ?? 9);
    practice(by, weapon.skill);
  },
});

/** A pickpocket dip: searched without disturbing it, it trains Stealing up to 25. */
const pickpocketDip = item('pickpocket dip', {
  graphic: 0x1ec3,
  alsoGraphics: [0x1ec4, 0x1ec5, 0x1ec0, 0x1ec1, 0x1ec2],
  everyOne: true,
  onUse(dip, by) {
    const still = 0x1ec0 + Math.floor((dip.graphic - 0x1ec0) / 3) * 3;
    if (!dip.spot || by.distanceTo(dip.spot) > 1) return by.tellCliloc(501816); // You are too far away to do that.
    if (isSwinging(dip)) return by.tellCliloc(501815); // You have to wait until it stops swinging.
    if (by.skill('Stealing') >= PRACTICE_CAP) return by.tellCliloc(501830); // Your ability to steal cannot improve any further by simply practicing on a dummy.
    if (mounted(by)) return by.tellCliloc(501829); // You can't practice on this while on a mount.
    by.face(directionTo(by, dip.spot));
    const at = { map: dip.map ?? by.map, ...dip.spot };
    dip.engine.soundAt(at, 0x4f);
    if (practice(by, 'Stealing')) return by.tellCliloc(501834); // You successfully avoid disturbing the dip while searching it.
    dip.engine.soundAt(at, 0x390);
    swing(dip, still, 3);
    by.tellCliloc(501831); // You carelessly bump the dip and start it swinging.
  },
});

const ARROW = 0x0f3f,
  BOLT = 0x1bfb;
/** Each archer's score at each butte, kept until its arrows are gathered: by butte, then by archer. */
const scores = new Map<number, Map<number, { total: number; count: number }>>();
const lastShot = new Map<number, number>();

/** An archery butte: shot at from five or six paces straight in front, it trains a bow or crossbow up to 25. */
const archeryButte = item('archery butte', {
  graphic: 0x100a,
  reach: 6,
  alsoGraphics: [0x100b],
  everyOne: true,
  onUse(butte, by) {
    const spot = butte.spot;
    if (!spot) return;
    const [arrows, bolts] = [Number(butte.data['arrows'] ?? 0), Number(butte.data['bolts'] ?? 0)];
    if (arrows + bolts > 0 && by.distanceTo(spot) <= 1) {
      by.tellCliloc(500592); // You gather the arrows and bolts.
      if (arrows > 0) by.give(ARROW, arrows);
      if (bolts > 0) by.give(BOLT, bolts);
      butte.set('arrows', undefined);
      butte.set('bolts', undefined);
      scores.delete(butte.serial);
      return;
    }
    const weapon = by.weapon;
    const ranged = weapon.ranged;
    if (!ranged) return butte.sayCliloc(500593); // You must practice with ranged weapons on this.
    const engine = butte.engine;
    if (engine.now() < (lastShot.get(butte.serial) ?? -Infinity) + 2) return;
    const east = butte.graphic === 0x100a;
    if (east ? by.x <= spot.x : by.y <= spot.y) return by.tellCliloc(500596); // You would do better to stand in front of the archery butte.
    if (east ? by.y !== spot.y : by.x !== spot.x) return by.tellCliloc(500597); // You aren't properly lined up with the archery butte to get an accurate shot.
    if (by.distanceTo(spot) > 6) return by.tellCliloc(500598); // You are too far away from the archery butte to get an accurate shot.
    if (by.distanceTo(spot) <= 4) return by.tellCliloc(500599); // You are too close to the target.
    const isArrow = ranged.ammo === ARROW;
    const ammo = by.pack ? findIn(by.pack, ranged.ammo) : undefined;
    if (!ammo) return isArrow ? by.tellCliloc(500594) : by.tellCliloc(500595); // You do not have any arrows / crossbow bolts with which to practice.
    ammo.consume(1);
    lastShot.set(butte.serial, engine.now());
    engine.shoot(by, { map: butte.map ?? by.map, ...spot }, ranged.effect);
    by.face(directionTo(by, spot));
    by.animate(weapon.action ?? 18);
    const theirs = scores.get(butte.serial) ?? new Map<number, { total: number; count: number }>();
    scores.set(butte.serial, theirs);
    const score = theirs.get(by.serial) ?? { total: 0, count: 0 };
    theirs.set(by.serial, score);
    const tally = (points: number): void => {
      score.total += points;
      score.count += 1;
      if (score.count === 1)
        butte.sayCliloc(1062719, String(score.total)); // Score: ~1_SCORE~
      else butte.sayCliloc(1042683, `${score.total}\t${score.count}`); // ~1_SCORE~ points in ~2_COUNT~ shots
    };
    if (!practice(by, weapon.skill)) {
      if (weapon.missSound) by.sound(weapon.missSound);
      butte.sayCliloc(500604, by.name); // You miss the target altogether.
      return tally(0);
    }
    engine.soundAt({ map: butte.map ?? by.map, ...spot }, 0x2b1);
    // A tenth of the time the bullseye, then the inner, middle and outer rings.
    const roll = Math.random();
    const [area, points, split] =
      roll < 0.1 ? [0, 50, 100] : roll < 0.25 ? [1, 10, 20] : roll < 0.5 ? [2, 5, 15] : [3, 2, 5];
    // The more that are in it already, the likelier one is split.
    const splits = (arrows + bolts) * 0.02 > Math.random();
    if (splits) butte.sayCliloc(1010027 + area, `${by.name}\t${isArrow ? 'arrow' : 'bolt'}`);
    else {
      butte.sayCliloc(1010035 + area, by.name);
      butte.set(isArrow ? 'arrows' : 'bolts', (isArrow ? arrows : bolts) + 1);
    }
    tally(splits ? split : points);
  },
});

/** The first pile of a graphic in a container, however deep. */
function findIn(container: Thing, graphic: number): Thing | undefined {
  for (const thing of container.contents()) {
    if (thing.graphic === graphic) return thing;
    const deeper = thing.isContainer ? findIn(thing, graphic) : undefined;
    if (deeper) return deeper;
  }
  return undefined;
}

const KNIVES = [0x0f51, 0x0f52, 0x13f6, 0x13f7, 0x0ec2, 0x0ec3, 0x0ec4, 0x0ec5];
/** The board's sayings. */
const DARTS: readonly [below: number, cliloc: number][] = [
  [0.05, 500752],
  [0.2, 500753],
  [0.45, 500754],
  [0.7, 500755],
  [0.85, 500756],
  [1, 500757],
];

/** A dart board: a knife thrown at it from within four paces, facing the wall it hangs on. */
const dartBoard = item('dart board', {
  graphic: 0x1e2f,
  reach: 4,
  alsoGraphics: [0x1e2e],
  everyOne: true,
  onUse(board, by) {
    const spot = board.spot;
    if (!spot) return;
    const east = board.graphic === 0x1e2f;
    const facing = by.x === spot.x && by.y === spot.y ? (east ? 6 : 0) : directionTo(by, spot);
    by.face(facing);
    const ahead = east ? [5, 6, 7] : [7, 0, 1];
    if (by.distanceTo(spot) > 4 || !by.lineTo(board) || !ahead.includes(facing))
      return by.tellCliloc(1019045); // I can't reach that.
    const knife = by.inHands.find((thing) => KNIVES.includes(thing.graphic));
    if (!knife) return by.tellCliloc(500751); // Try holding a knife...
    by.animate(mounted(by) ? 26 : 9);
    board.engine.shoot(by, { map: board.map ?? by.map, ...spot }, knife.graphic);
    by.sound(0x238);
    const roll = Math.random();
    board.sayCliloc(DARTS.find(([below]) => roll < below)?.[1] ?? 500757); // BULLSEYE! 50 Points! ... Missed.
  },
});

const TOPIC_LINES = 6;

/** A ballot box: a question of up to six lines, and a vote of aye or nay from each who comes by. */
const ballotBox = item('ballot box', {
  name: 'a ballot box',
  graphic: 0x09a8,
  onReceive(box) {
    box.sayCliloc(500369); // I'm a ballot box, not a container!
    return false;
  },
  onUse(box, by) {
    openBallot(box, by);
  },
});

const BALLOT_WINDOW = windowKind(0x6f09, import.meta.url, 'a ballot box');

/** What a ballot box's window shows: whose menu it is, the topic, and the votes so far. */
export interface BallotView {
  owner: boolean;
  topic: readonly string[];
  yes: number;
  no: number;
}
export type BallotPress = 'yes' | 'no' | 'done' | 'topic' | 'reset';

/** A ballot box's window: the topic and the votes, Aye, Nay and Done, and for its owner Change topic and Reset votes. */
export function ballotSheet(view: BallotView): Laid<BallotPress> {
  return window<BallotPress>(
    { title: 'Ballot box', width: 320, kind: BALLOT_WINDOW, gap: 'm' },
    text(view.owner ? "Ballot Box Owner's Menu" : 'Ballot Box -- Vote Here!', { tone: 'heading' }),
    text('Topic', { tone: 'muted' }),
    view.topic.length > 0
      ? view.topic.map((line) => text(line, { wrap: true }))
      : text('There is no topic.', { tone: 'muted' }),
    text(`Votes: aye ${view.yes}, nay ${view.no}`),
    row<BallotPress>(
      { gap: 'l' },
      button('yes', { label: 'Aye' }),
      button('no', { label: 'Nay' }),
      button('done', { look: 'okay', label: 'Done' }),
    ),
    view.owner &&
      row<BallotPress>(
        { gap: 'l' },
        button('topic', { label: 'Change topic' }),
        button('reset', { label: 'Reset votes' }),
      ),
  );
}

previews(
  'ballot box',
  {
    'to vote': () => ballotSheet({ owner: false, topic: [sample.words(1)], yes: 3, no: 1 }),
    "its owner's": () =>
      ballotSheet({
        owner: true,
        topic: Array.from({ length: TOPIC_LINES }, (_, i) =>
          sample.words(1 + (i % 2)).slice(0, 60),
        ),
        yes: 12,
        no: 40,
      }),
    'no topic': () => ballotSheet({ owner: true, topic: [], yes: 0, no: 0 }),
  },
  {
    description: 'A ballot box, double-clicked: its topic, and a vote of aye or nay.',
    file: import.meta.url,
  },
);

function openBallot(box: Thing, by: Being): void {
  if (!box.spot || by.distanceTo(box.spot) > 2) return by.tellCliloc(1019045); // I can't reach that.
  const votes = (which: 'yes' | 'no'): number[] => (box.data[which] as number[] | undefined) ?? [];
  const view: BallotView = {
    owner: isBallotOwner(box, by),
    topic: (box.data['topic'] as string[] | undefined) ?? [],
    yes: votes('yes').length,
    no: votes('no').length,
  };
  ballotSheet(view).showThen(by, (answer) => {
    const pressed = answer?.pressed;
    if (!pressed || pressed === 'done' || !box.exists) return;
    if (!box.spot || by.distanceTo(box.spot) > 2) return by.tellCliloc(1019045);
    if (pressed === 'yes' || pressed === 'no') {
      if (votes('yes').includes(by.serial) || votes('no').includes(by.serial))
        return by.tellCliloc(500374); // You have already voted on this ballot.
      box.set(pressed, [...votes(pressed), by.serial]);
      return by.tellCliloc(500373); // Your vote has been registered.
    }
    if (!isBallotOwner(box, by)) return;
    if (pressed === 'reset') {
      box.set('yes', undefined);
      box.set('no', undefined);
      by.tellCliloc(500371); // Votes zeroed out.
      return openBallot(box, by);
    }
    // A new topic clears the votes; each line is typed into the speech bar in turn, until Escape or six.
    box.set('topic', undefined);
    box.set('yes', undefined);
    box.set('no', undefined);
    by.tellCliloc(500370); // Enter a line of text for your ballot, and hit ENTER. Hit ESC after the last line is entered.
    const lines: string[] = [];
    const next = (): void =>
      by.promptThen((typed) => {
        if (!box.exists) return;
        const line = typed?.trim();
        if (line) {
          lines.push(line.slice(0, 60));
          if (lines.length < TOPIC_LINES) {
            by.tellCliloc(500377); // Next line or ESC to finish:
            return next();
          }
        }
        box.set('topic', lines);
        by.tellCliloc(500376); // Ballot entry complete.
        openBallot(box, by);
      });
    next();
  });
}

/** Staff, whoever placed it, and the owner of the house it stands in. */
function isBallotOwner(box: Thing, by: Being): boolean {
  if (by.isStaff || addons(by)?.placedBy(box) === by.serial) return true;
  // A loyalty city's, its governor's (game/features/city-loyalty/items.ts).
  if (
    by.engine
      .service<{ ownsBallotBox(box: Thing, by: Being): boolean }>('city-loyalty')
      ?.ownsBallotBox(box, by)
  )
    return true;
  const house = box.spot ? by.engine.houseAt({ map: box.map ?? by.map, ...box.spot }) : undefined;
  return house !== undefined && house.owner === by.serial;
}

/** A flour mill: used, it grinds the wheat in it into flour. */
const flourMill = item('flour mill', {
  graphic: MILL_PARTS[0]!,
  reach: 4,
  alsoGraphics: MILL_PARTS.slice(1),
  everyOne: true,
  onUse: (piece, by) => addons(by)?.useMill(piece, by),
});

/** A sheaf of wheat: used on a flour mill, it goes in, two to a sack of flour. */
const wheatSheaf = item('wheat sheaf', {
  name: 'sheaf of wheat',
  graphic: 0x1ebd,
  everyOne: true,
  onUse(sheaf, by) {
    if (!sheaf.movable) return;
    by.pickThen(
      (picked) => {
        const mill = picked?.thing;
        if (!mill || !sheaf.exists || !MILL_PARTS.includes(mill.graphic)) return;
        if (!mill.spot || by.distanceTo(mill.spot) > 4) return by.tellCliloc(500446); // That is too far away.
        addons(by)?.fillMill(mill, sheaf, by);
      },
      undefined,
      { ground: false },
    );
  },
});

export default [
  ...deeds,
  trainingDummy,
  pickpocketDip,
  archeryButte,
  dartBoard,
  ballotBox,
  flourMill,
  wheatSheaf,
];
