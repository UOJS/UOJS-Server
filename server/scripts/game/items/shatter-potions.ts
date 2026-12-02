import { system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The shatter potion, from High Seas (one of the barrel sponge's rare
 * potions, the King's Collection of Publish 82; items/shatter-potion.ts).
 * It is thrown, not drunk: used, it asks for someone to throw it at, within
 * twelve tiles (500643 beyond), whom its thrower may harm. It flies a second
 * and breaks on them, harmlessly but as an act of aggression; then a fifth
 * of the potions they carry, however deep in their pack, are broken with it
 * (1115761 for one, 1115762 for more), so long as they carry twenty or more
 * (1115760, "hits you, but nothing happens", for fewer). Not while
 * paralysed or casting (1062725), and a thrower waits a minute before
 * throwing another (1072529), as the reference server has it: the publish
 * notes give the potion no rules of its own before Endless Journey.
 *
 * From Endless Journey (Publish 108): "Shatter Potions will now provide 60
 * seconds of PvP immunity once hit": a player hit by one is not shattered
 * again for a minute (the potion breaks on them, and nothing happens);
 * "Users of the shatter pots will be unable to hide for 6 seconds" after
 * throwing; and "Reduced throwing range to 8 tiles". Its "chance for the
 * number of potions shattered to be reduced" gives no chance, and is not
 * here.
 *
 * Offered as "shatter-potions".
 */
export interface ShatterPotions {
  /** Throws a shatter potion someone carries: asks at whom. */
  throwAt(by: Being, potion: Thing): void;
}

/** How long a thrower waits before throwing another, in seconds (the reference server's). */
const THROWER_WAIT = 60;
/** From Endless Journey (Publish 108): a player's immunity once hit, and a thrower's time unable to hide, in seconds. */
const IMMUNE_SECONDS = 60;
const NO_HIDING_SECONDS = 6;
/** The fewest potions that are broken into, and the share of them broken. */
const FEWEST = 20;
const SHARE = 0.2;

export default system(
  'shatter-potions',
  ({ engine, use, provide, forbid }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    /** Until when (the game's seconds) each thrower waits, each player is immune, and each thrower may not hide. */
    const waits = new Map<number, number>();
    const immune = new Map<number, number>();
    const noHiding = new Map<number, number>();

    /** Whether a thing is a potion, as one is broken: any of the potions, the shatter potion too. */
    const isPotion = (thing: Thing): boolean =>
      thing.kind === 'shatter potion' ||
      use<{ potionOf(thing: Thing): unknown }>('potions')?.potionOf(thing) !== undefined;
    /** The piles of potions in a container, however deep. */
    function potionsIn(container: Thing, depth = 0): Thing[] {
      if (depth > 16) return [];
      return container
        .contents()
        .flatMap((one) => [
          ...(isPotion(one) ? [one] : []),
          ...(one.isContainer ? potionsIn(one, depth + 1) : []),
        ]);
    }

    function throwAt(by: Being, potion: Thing): void {
      if (!potion.exists || by.dead) return;
      if (!potion.holder?.is(by)) return by.tellCliloc(1080058); // This must be in your backpack to use it.
      if (by.paralyzed || by.casting) return by.tellCliloc(1062725); // You can not use that potion while paralyzed.
      const left = Math.ceil((waits.get(by.serial) ?? 0) - engine.now());
      if (left > 0)
        return by.tellCliloc(1072529, undefined, {
          args: `${left}\t${left > 1 ? 'seconds.' : 'second.'}`,
        }); // You cannot use that for another ~1_NUM~ ~2_TIMEUNITS~
      by.reveal();
      by.pickThen(
        (picked) => {
          const target = picked?.being;
          if (!target || !potion.exists || !potion.holder?.is(by) || by.dead) return;
          if (target.map !== by.map || by.distanceTo(target) > (ej() ? 8 : 12))
            return by.tellCliloc(500643); // Target is too far away.
          if (target.is(by) || engine.forbidden('harm', by, target) !== undefined) return;
          waits.set(by.serial, engine.now() + THROWER_WAIT);
          if (ej()) noHiding.set(by.serial, engine.now() + NO_HIDING_SECONDS);
          by.reveal();
          engine.shoot(by, target, potion.graphic);
          engine.later(1, () => shatter(by, target, potion));
        },
        undefined,
        { mood: 'harmful' },
      );
    }

    function shatter(by: Being, target: Being, potion: Thing): void {
      if (!potion.exists || target.gone || by.gone) return;
      potion.consume(1);
      engine.soundAt(target, 285);
      engine.harmed(by, target);
      target.effect(0x373a, { speed: 10, duration: 10 });
      // From Endless Journey a player hit is immune for a minute.
      if (ej() && target.isPlayer) {
        if ((immune.get(target.serial) ?? 0) > engine.now())
          return target.tellCliloc(1115760, undefined, { args: by.name }); // ~1_NAME~'s shatter potion hits you, but nothing happens.
        immune.set(target.serial, engine.now() + IMMUNE_SECONDS);
      }
      const pack = target.pack;
      const piles = pack ? potionsIn(pack) : [];
      const carried = piles.reduce((sum, pile) => sum + pile.amount, 0);
      if (carried < FEWEST) return target.tellCliloc(1115760, undefined, { args: by.name }); // ~1_NAME~'s shatter potion hits you, but nothing happens.
      const broken = Math.trunc(carried * SHARE);
      if (broken > 1)
        target.tellCliloc(1115762, undefined, { args: `${by.name}\t${broken}` }); // ~1_NAME~'s shatter potion destroys ~2_NUM~ potions in your inventory.
      else target.tellCliloc(1115761, undefined, { args: by.name }); // ~1_NAME~'s shatter potion destroys a potion in your inventory.
      for (let i = 0; i < broken; i++) {
        const standing = piles.filter((pile) => pile.exists && pile.amount > 0);
        const pile = standing[Math.floor(Math.random() * standing.length)];
        if (!pile) break;
        pile.consume(1);
      }
      engine.announce('shatter-potion.thrown', {
        by: engine.describe(by),
        target: engine.describe(target),
        broken: carried < FEWEST ? 0 : broken,
      });
    }

    // From Endless Journey a thrower may not hide for six seconds after.
    forbid('hide', (who) =>
      ej() && (noHiding.get(who.serial) ?? 0) > engine.now()
        ? 'You cannot hide so soon after throwing a shatter potion.'
        : undefined,
    );

    provide('shatter-potions', { throwAt } satisfies ShatterPotions);
  },
  {
    about:
      "From High Seas, the shatter potion, thrown to break a fifth of the potions its target carries; from Endless Journey with Publish 108's minute of immunity for a player hit, six seconds without hiding for the thrower and eight tiles' reach.",
    since: 'hs',
  },
);
