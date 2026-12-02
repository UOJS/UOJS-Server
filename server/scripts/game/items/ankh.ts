import { item, system, type Being, type Thing } from '@uojs/server/scripting';
import { button, previews, row, text, window, windowKind } from '../_ui/index.ts';

/**
 * An ankh, at a shrine: either half of any of
 * them (west or north, plain or bloodied), wherever one stands.
 *
 * A ghost who comes within a pace of one, or double-clicks it, or chooses
 * Resurrect from its menu, is offered life (the shrine's resurrection window,
 * 1011024), in every era; if they take it and there is room to stand there
 * (502391), they live again (sound 0x214).
 *
 * From Age of Shadows on, a living player who uses one may tithe gold for
 * Chivalry, or lock or unlock their karma (locked, it rises no more), as
 * the ankh offers in its menu; its menu also has Lock Karma (in every era)
 * and Tithe Gold.
 */
interface Chivalry {
  tithe(who: Being): Promise<void>;
}
interface Fame {
  karmaLocked(who: Being): boolean;
  setKarmaLocked(who: Being, locked: boolean): void;
}

export const ANKHS: readonly number[] = [
  0x0002, 0x0003, 0x0004, 0x0005, 0x1d97, 0x1d98, 0x1e5c, 0x1e5d,
];
const RANGE = 2;
const NEAR = 1;
const CLILOC = {
  resurrect: 3006195,
  lockKarma: 3006196,
  unlockKarma: 3006197,
  tithe: 3006198,
} as const;

/** A shrine's ankh: one of these looks, but not a veteran's ankh of sacrifice of the same look (game/features/veteran-rewards/items-addons.ts), which has rules of its own. */
const isShrineAnkh = (thing: Thing): boolean =>
  ANKHS.includes(thing.graphic) && thing.kind !== 'reward addon piece';

/** Whether someone is within so many tiles of where an ankh stands. */
const within = (who: Being, ankh: Thing, range: number): boolean =>
  ankh.spot !== undefined && ankh.map === who.map && who.distanceTo(ankh.spot) <= range;

const RESURRECTION_WINDOW = windowKind(0x7d40, import.meta.url, "a shrine's resurrection");
const SHRINE_WINDOW = windowKind(0x7d41, import.meta.url, "a shrine's menu");

/** The shrine's offer of life to a ghost: CONTINUE stands for true, CANCEL for false. */
const resurrectionWindow = () =>
  window<boolean>(
    { title: 'Resurrection', width: 320, kind: RESURRECTION_WINDOW, gap: 'm' },
    text('It is possible for you to be resurrected at this shrine. Do you wish to try?', {
      wrap: true,
    }),
    text('CONTINUE - You chose to try to come back to life now.', { wrap: true, tone: 'muted' }),
    text('CANCEL - You prefer to remain a ghost for now.', { wrap: true, tone: 'muted' }),
    row(
      { justify: 'between', width: 'grow' },
      button(true, { look: 'okay', label: 'Continue' }),
      button(false, { look: 'cancel', label: 'Cancel' }),
    ),
  );

/** What a living player may do at an ankh from Age of Shadows on: tithe gold, or lock or unlock their karma. */
const shrineMenu = (locked: boolean) =>
  window<'tithe' | 'karma'>(
    { title: 'The shrine', width: 220, kind: SHRINE_WINDOW, gap: 's' },
    button('tithe', { label: 'Tithe Gold' }),
    button('karma', { label: locked ? 'Unlock Karma' : 'Lock Karma' }),
  );

previews(
  'shrine resurrection',
  { offered: resurrectionWindow },
  { description: 'A ghost at an ankh of a shrine, offered life.', file: import.meta.url },
);
previews(
  'shrine menu',
  {
    'karma unlocked': () => shrineMenu(false),
    'karma locked': () => shrineMenu(true),
  },
  {
    description:
      'A living player at an ankh, from Age of Shadows on: tithe gold, or lock their karma.',
    file: import.meta.url,
  },
);

/** Offers a ghost life at a shrine, in the resurrection window a virtue shrine shows. */
function offer(ghost: Being, ankh: Thing): void {
  if (!ghost.dead || !ghost.isPlayer) return;
  if (!within(ghost, ankh, RANGE)) return ghost.tellCliloc(500446); // That is too far away.
  if (ghost.engine.standableZ({ map: ghost.map, x: ghost.x, y: ghost.y }) === undefined)
    return ghost.tellCliloc(502391); // Thou can not be resurrected there!
  resurrectionWindow().showThen(ghost, (answer) => {
    if (answer?.pressed !== true || !ghost.dead) return;
    if (ghost.engine.standableZ({ map: ghost.map, x: ghost.x, y: ghost.y }) === undefined)
      return ghost.tellCliloc(502391);
    ghost.sound(0x214);
    if (ghost.engine.resurrect(ghost)) ghost.effect(0x376a, { speed: 10, duration: 16 });
  });
}

function lockKarma(by: Being): void {
  const fame = by.engine.service<Fame>('fame');
  if (!fame) return;
  const locked = !fame.karmaLocked(by);
  fame.setKarmaLocked(by, locked);
  by.tellCliloc(locked ? 1060192 : 1060191); // Your karma has been locked. / unlocked.
}

const ankh = item('ankh', {
  graphic: 0x0003,
  alsoGraphics: ANKHS.filter((graphic) => graphic !== 0x0003),
  everyOne: true,
  ghosts: true,
  onUse(ankh, by) {
    if (!by.isPlayer) return;
    if (by.dead) return offer(by, ankh);
    if (!by.engine.era.atLeast('aos')) return;
    if (!within(by, ankh, RANGE)) return by.tellCliloc(500446); // That is too far away.
    const locked = by.engine.service<Fame>('fame')?.karmaLocked(by) ?? false;
    shrineMenu(locked).showThen(by, (answer) => {
      // Whoever has died or walked off since the menu opened gets nothing from it.
      if (!answer || by.dead || !within(by, ankh, RANGE)) return;
      if (answer.pressed === 'tithe') void by.engine.service<Chivalry>('chivalry')?.tithe(by);
      else if (answer.pressed === 'karma') lockKarma(by);
    });
  },
});

const shrines = system(
  'shrines',
  ({ engine, provide, onArrive }) => {
    /** The ghosts who stood within a pace of an ankh when they last arrived anywhere, to be offered life only on coming near. */
    const near = new Set<number>();
    onArrive((who) => {
      if (!who.isPlayer || !who.dead) return void near.delete(who.serial);
      const found = engine
        .thingsNear(who, NEAR)
        .find((thing) => isShrineAnkh(thing) && within(who, thing, NEAR));
      const was = near.has(who.serial);
      if (found) near.add(who.serial);
      else near.delete(who.serial);
      if (found && !was) offer(who, found);
    });

    provide('shrines', {
      offer,
      /** An ankh's menu: Lock or Unlock Karma, Resurrect (for a ghost), and from Age of Shadows on Tithe Gold. */
      thingMenu(
        viewer: Being,
        thing: Thing,
      ): { cliloc: number; range: number; enabled?: boolean; ghosts?: boolean; run: () => void }[] {
        if (!isShrineAnkh(thing) || !viewer.isPlayer || !thing.spot) return [];
        const locked = engine.service<Fame>('fame')?.karmaLocked(viewer) ?? false;
        return [
          {
            cliloc: locked ? CLILOC.unlockKarma : CLILOC.lockKarma,
            range: RANGE,
            enabled: !viewer.dead,
            run: () => lockKarma(viewer),
          },
          {
            cliloc: CLILOC.resurrect,
            range: RANGE,
            enabled: viewer.dead,
            ghosts: true,
            run: () => offer(viewer, thing),
          },
          ...(engine.era.atLeast('aos')
            ? [
                {
                  cliloc: CLILOC.tithe,
                  range: RANGE,
                  enabled: !viewer.dead,
                  run: () => void engine.service<Chivalry>('chivalry')?.tithe(viewer),
                },
              ]
            : []),
        ];
      },
    });
  },
  'Shrines: a ghost near an ankh is offered life; its menu locks karma and, from Age of Shadows on, tithes gold.',
);

export default [ankh, shrines];
