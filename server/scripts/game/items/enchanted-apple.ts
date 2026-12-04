import { item, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The enchanted apple, a cook's from Mondain's Legacy (an apple and a greater
 * heal potion, game/crafting/crafting.ts): eaten from the pack, it lifts the
 * curses on its eater (1074846), and no other is eaten for a while. It fills
 * no one, as every era here has it (Publish 46: "no longer affect hunger").
 *
 * - Mondain's Legacy and Stygian Abyss: what Remove Curse lifts (the stat
 *   curses, Evil Omen, Strangle, Corpse Skin, Mind Rot, Mortal Strike's
 *   wound, and from Stygian Abyss a mystic's Sleep and Spell Plague), the
 *   Blood Oath too (Publish 53, June 2008); then two minutes before another
 *   (Publish 46, August 2007: "only be edible once every 120 seconds"),
 *   1070772 if one is tried sooner.
 * - High Seas (Publish 71, July 2011): thirty seconds before another
 *   (1151180), and "a chance to fail depending on the level and number of
 *   curses": with more curses on than two, it fails when their number beats
 *   a roll of nought to nine. A failed apple is eaten all the same (1150174),
 *   and "Failure does not invoke the cool-down".
 * - Time of Legends (Publish 92, March 2016): it never fails, and lifts every
 *   curse as Cleansing Winds does; the wait is thirty seconds and one more
 *   for each point of their weight, to forty-five ("30 seconds to 45 seconds
 *   based on the number of curses being removed and their strength").
 *
 * The wait is kept in memory, as the game kept it: a restart forgets it.
 *
 * Offered as "enchanted-apple". Told: `enchanted-apple.eaten` (the eater, whether it `failed`).
 */

interface Afflictions {
  liftCurses(who: Being): boolean;
}
interface Necromancy {
  liftCurses(who: Being): void;
  breakOath(who: Being): boolean;
  curses(who: Being): number;
}
interface Mysticism {
  liftCurses(who: Being): number;
  cleanse(who: Being): number;
  curses(who: Being): number;
}
interface Specials {
  wounded(who: Being): boolean;
  heal(who: Being): void;
}

export interface EnchantedApple {
  /** Someone eats an apple they hold. */
  eat(apple: Thing, by: Being): void;
  /** The seconds before someone may eat another; 0 if they may now. */
  waitOf(who: Being): number;
  /** How many curses are on someone, as an apple's chance of failing counts them. */
  curses(who: Being): number;
}

const APPLE = 0x2fd8;

const apple = item('enchanted apple', {
  graphic: APPLE,
  everyOne: true,
  since: 'ml',
  onCreate(thing) {
    thing.set('weight', 1);
    if (thing.hue === 0) thing.setHue(0x488);
  },
  onUse(thing, by) {
    by.engine.service<EnchantedApple>('enchanted-apple')?.eat(thing, by);
  },
});

const apples = system(
  'enchanted-apple',
  ({ engine, provide, use }) => {
    /** Who may not eat another until when, on the game's clock (seconds). */
    const waits = new Map<number, number>();
    const waitOf = (who: Being): number =>
      Math.max(0, Math.ceil((waits.get(who.serial) ?? 0) - engine.now()));

    /** The stat curses (a Curse is one, else Weaken, Clumsy and Feeblemind each), a necromancer's and a mystic's. */
    function curses(who: Being): number {
      const stats = (['str', 'dex', 'int'] as const).filter(
        (stat) => who.statMod(stat, 'curse') !== 0,
      ).length;
      return (
        (stats === 3 ? 1 : stats) +
        (use<Necromancy>('necromancy')?.curses(who) ?? 0) +
        (use<Mysticism>('mysticism')?.curses(who) ?? 0)
      );
    }

    /** What the apple lifts before Time of Legends: Remove Curse's, and the Blood Oath. */
    function liftAll(who: Being): void {
      use<Afflictions>('afflictions')?.liftCurses(who);
      use<Necromancy>('necromancy')?.liftCurses(who);
      use<Necromancy>('necromancy')?.breakOath(who);
      use<Specials>('weapon-abilities')?.heal(who);
      use<Mysticism>('mysticism')?.liftCurses(who);
    }

    function eat(thing: Thing, by: Being): void {
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      const hs = engine.era.atLeast('hs');
      if (waitOf(by) > 0) return by.tellCliloc(hs ? 1151180 : 1070772); // You must wait a while before eating another enchanted apple. / You must wait a few seconds before you can use that item.
      by.sound(0xf6);
      by.sound(0x1f7);
      engine.glow(by, 0x3709, 1, 30, 0);
      let seconds: number;
      if (engine.era.atLeast('tol')) {
        // Every curse, by its weight, as Cleansing Winds lifts them; a Mortal Strike's wound weighs two.
        const specials = use<Specials>('weapon-abilities');
        const wounded = specials?.wounded(by) === true;
        if (wounded) specials?.heal(by);
        const power = (use<Mysticism>('mysticism')?.cleanse(by) ?? 0) + (wounded ? 2 : 0);
        seconds = 30 + Math.min(power, 15);
      } else {
        const total = hs ? curses(by) : 0;
        if (hs && total > 2 && total > Math.floor(Math.random() * 10)) {
          by.tellCliloc(1150174); // The apple was not strong enough to purify you.
          thing.consume(1);
          engine.announce('enchanted-apple.eaten', { ...engine.describe(by), failed: true });
          return;
        }
        liftAll(by);
        seconds = hs ? 30 : 120;
      }
      by.tellCliloc(1074846); // A tasty bite of the enchanted apple lifts all curses from your soul.
      waits.set(by.serial, engine.now() + seconds);
      thing.consume(1);
      engine.announce('enchanted-apple.eaten', { ...engine.describe(by), failed: false });
    }

    provide('enchanted-apple', { eat, waitOf, curses } satisfies EnchantedApple);
  },
  {
    since: 'ml',
    about:
      "The cook's enchanted apple, from Mondain's Legacy: eaten, it lifts its eater's curses, with each era's wait between apples and, in High Seas, its chance of failing.",
  },
);

export default [apple, apples];
