import { item, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * An ankh, at a shrine: either half of any of
 * them (west or north, plain or bloodied), wherever one stands.
 *
 * A ghost who comes within a pace of one, or double-clicks it, or chooses
 * Resurrect from its menu, is offered life (the client's resurrection window,
 * "It is possible for you to be resurrected at this shrine", 1011024), in
 * every era; if they take it and there is room to stand there (502391), they
 * live again (sound 0x214).
 *
 * The living use one from its menu: Lock or Unlock Karma (locked, it rises
 * no more), from Third Dawn on, and from Age of Shadows on Tithe Gold for
 * Chivalry. Double-clicked by the living, it does nothing. Before context
 * menus (Publish 14) karma was locked by the word of power, as Publish 10
 * (December 2000, in Renaissance's years) brought it: "bal" spoken at the
 * Chaos Shrine locks it, and a virtue shrine's own word spoken there unlocks
 * it. The Second Age's years, before Publish 10, have no karma lock.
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
/** How near a shrine's ankh a word of power is heard. */
const WORD_REACH = 5;

/**
 * Each shrine's ankh, on Felucca and Trammel alike, and its word of power (Publish 10): Chaos's "bal"
 * locks karma, a virtue's own word unlocks it.
 */
const SHRINE_WORDS: readonly { x: number; y: number; word: string; locks?: true }[] = [
  { x: 1456, y: 843, word: 'bal', locks: true }, // Chaos
  { x: 1857, y: 877, word: 'mu' }, // Compassion
  { x: 4208, y: 563, word: 'ahm' }, // Honesty
  { x: 1723, y: 3527, word: 'summ' }, // Honor
  { x: 4272, y: 3696, word: 'lum' }, // Humility
  { x: 1300, y: 629, word: 'beh' }, // Justice
  { x: 3354, y: 287, word: 'cah' }, // Sacrifice
  { x: 1592, y: 2489, word: 'om' }, // Spirituality
  { x: 2489, y: 3930, word: 'ra' }, // Valor
];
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

/** Offers a ghost life at a shrine, in the client's resurrection window as a virtue shrine shows it (1011024). */
function offer(ghost: Being, ankh: Thing): void {
  if (!ghost.dead || !ghost.isPlayer) return;
  if (!within(ghost, ankh, RANGE)) return ghost.tellCliloc(500446); // That is too far away.
  if (ghost.engine.standableZ({ map: ghost.map, x: ghost.x, y: ghost.y }) === undefined)
    return ghost.tellCliloc(502391); // Thou can not be resurrected there!
  ghost.engine.offerResurrection(
    ghost,
    ghost,
    () => {
      if (!ghost.dead) return;
      if (ghost.engine.standableZ({ map: ghost.map, x: ghost.x, y: ghost.y }) === undefined)
        return ghost.tellCliloc(502391);
      ghost.sound(0x214);
      if (ghost.engine.resurrect(ghost)) ghost.effect(0x376a, { speed: 10, duration: 16 });
    },
    { message: 'virtue shrine' },
  );
}

function lockKarma(by: Being, locked?: boolean): void {
  const fame = by.engine.service<Fame>('fame');
  if (!fame) return;
  const now = locked ?? !fame.karmaLocked(by);
  if (locked !== undefined && fame.karmaLocked(by) === now) return;
  fame.setKarmaLocked(by, now); // it tells them: "Your karma has been locked." / "...unlocked."
}

const ankh = item('ankh', {
  graphic: 0x0003,
  alsoGraphics: ANKHS.filter((graphic) => graphic !== 0x0003),
  everyOne: true,
  ghosts: true,
  // Used, it offers a ghost life; for the living, what it offers is on its menu alone.
  onUse(ankh, by) {
    if (by.isPlayer && by.dead) offer(by, ankh);
  },
});

const shrines = system(
  'shrines',
  ({ engine, provide, onArrive, onSpeech }) => {
    // Before context menus, from Publish 10: the words of power at the shrines (see above).
    onSpeech((speaker, text) => {
      if (!engine.era.atLeast('uor') || engine.era.atLeast('td')) return;
      if (!speaker.isPlayer || speaker.dead || (speaker.map !== 0 && speaker.map !== 1)) return;
      const said = text.trim().toLowerCase();
      const shrine = SHRINE_WORDS.find(
        (one) =>
          one.word === said &&
          speaker.distanceTo({ map: speaker.map, x: one.x, y: one.y }) <= WORD_REACH,
      );
      if (shrine) lockKarma(speaker, shrine.locks === true);
    });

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
  "Shrines: a ghost near an ankh is offered life; its menu locks karma and, from Age of Shadows on, tithes gold; in Renaissance's years, before menus, the shrines' words of power lock and unlock karma.",
);

export default [ankh, shrines];
