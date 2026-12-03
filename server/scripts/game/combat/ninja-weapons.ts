import { system, type Being, type Thing } from '@uojs/server/scripting';
import { propertyOf } from '../items/_properties.ts';
import { poisonSortOf, poisonWith, type PoisonSort } from './_poison-sorts.ts';

/**
 * A ninja's throwing weapons, from Samurai Empire on: the leather ninja belt, which
 * throws shuriken, and the fukiya, a blowgun that shoots fukiya darts.
 *
 * - Each holds up to ten of its ammunition, kept with it as `uses`. Used
 *   (double-clicked) anywhere on its owner, it asks for a target: a
 *   creature or a player to shoot at, or a pile of its own ammunition to
 *   load from. Its menu also has Load (the same) and Unload, which puts what
 *   it holds back in the pack as one pile.
 * - Loading takes as much as it has room for. A weapon holding a stronger
 *   poison than the ammunition must be unloaded first (1070767); one holding
 *   a different poison, or poison where the ammunition has none, is unloaded
 *   into the pack before it is filled. A full one says so.
 * - Shooting needs ammunition, a free hand (not both hands full, nor a
 *   two-handed weapon), and two and a half seconds since the last shot. The
 *   belt cannot be thrown at anyone within two paces (1063303); the belt
 *   reaches ten, the fukiya six. The shot reveals the thrower, turns them to
 *   the target, plays the throw and uses one up, whether it hits or not.
 * - It hits by Ninjitsu against the target's defending weapon skill:
 *   (Ninjitsu + 20) × (100 + Hit Chance Increase, at
 *   most 45) against twice (skill + 20) × (100 + Defense Chance Increase, at
 *   most 45), never less than one in fifty, and Ninjitsu is learnt by it. A
 *   hit lands a second later: 3 to 5 harm for a shuriken, 4 to 6 for a dart,
 *   all physical, and a poisoned one poisons, using a charge (Evil Omen makes
 *   the poison a level stronger and is spent).
 * - Shuriken and darts take poison from Poisoning (poisoning.ts): as many
 *   charges as a blade would take, but no more than there are of them.
 *
 * The grey wolf's and the bake-kitsune's forms lend twenty to the chance to
 * hit, inside the cap (Animal Form is Ninjitsu's: the "moves" system, which
 * says what its forms give). A creature that fights as a ninja throws what it
 * carries at its foe now and then (`throwAt`). A later era's part is left
 * out: the Stygian Abyss throwing animation.
 *
 * Offered as "ninja-weapons".
 */

const MAX_USES = 10;

export interface NinjaWeapon {
  readonly ammo: string;
  readonly ammoGraphics: readonly number[];
  readonly minRange: number;
  readonly maxRange: number;
  readonly damage: readonly [number, number];
  readonly noFreeHand: number;
  readonly empty: number;
  readonly recentlyUsed: number;
  readonly full: number;
  readonly wrongAmmo: number;
  readonly menu: readonly [load: number, unload: number];
  readonly sound: number;
  readonly flies: number;
}

/** The two weapons, by the kind of item each is. */
export const NINJA_WEAPONS: Readonly<Record<string, NinjaWeapon>> = {
  'leather ninja belt': {
    ammo: 'shuriken',
    ammoGraphics: [0x27ac, 0x27f7],
    minRange: 2,
    maxRange: 10,
    damage: [3, 5],
    noFreeHand: 1063299, // You must have a free hand to throw shuriken.
    empty: 1063297, // You have no shuriken in your ninja belt!
    recentlyUsed: 1063298, // You cannot throw another shuriken yet.
    full: 1063302, // You cannot add any more shuriken.
    wrongAmmo: 1063301, // You can only place shuriken in a ninja belt.
    menu: [6222, 6223],
    sound: 0x23a,
    flies: 0x27ac,
  },
  fukiya: {
    ammo: 'fukiya darts',
    ammoGraphics: [0x2806],
    minRange: 0,
    maxRange: 6,
    damage: [4, 6],
    noFreeHand: 1063327, // You must have a free hand to use a fukiya.
    empty: 1063325, // You have no fukiya darts!
    recentlyUsed: 1063326, // You are already using that fukiya.
    full: 1063330, // You can only load fukiya darts
    wrongAmmo: 1063329, // You can only load fukiya darts
    menu: [6224, 6225],
    sound: 0x223,
    flies: 0x2804,
  },
};

/** How many a weapon or a piece of ammunition holds: what is kept with it, or one for ammunition never touched (a vendor's). */
export const usesOf = (thing: Thing): number => {
  const kept = thing.data['uses'];
  return typeof kept === 'number' ? kept : NINJA_WEAPONS[thing.kind ?? ''] ? 0 : 1;
};
const poisonOf = (thing: Thing): number | undefined => {
  const level = thing.data['poison'];
  return typeof level === 'number' && Number(thing.data['poisonCharges']) > 0 ? level : undefined;
};
const chargesOf = (thing: Thing): number => Number(thing.data['poisonCharges'] ?? 0) || 0;
/** Sets the poison on a weapon or a pile, its sort with it (_poison-sorts.ts): none where there are no charges. */
const setPoison = (
  thing: Thing,
  level: number | undefined,
  charges: number,
  sort?: PoisonSort,
): void => {
  const on = level !== undefined && charges > 0;
  thing.set('poison', on ? level : undefined);
  thing.set('poisonCharges', on ? charges : undefined);
  thing.set('poisonSort', on ? sort : undefined);
};

export interface NinjaWeapons {
  /** Someone has used a belt or a fukiya: what to shoot at, or load from. */
  use(weapon: Thing, by: Being): void;
  /** A belt's or a fukiya's menu: Load and Unload, for its owner. */
  thingMenu(
    viewer: Being,
    thing: Thing,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  /**
   * A creature throws one of the loaded belts or fukiyas it wears or carries
   * that reaches its target, chosen at random. False if it has none that does.
   */
  throwAt(by: Being, target: Being): boolean;
}

export default system(
  'ninja-weapons',
  ({ engine, provide, use }) => {
    const random = (min: number, max: number): number =>
      min + Math.floor(Math.random() * (max - min + 1));
    const kindOf = (thing: Thing): NinjaWeapon | undefined => NINJA_WEAPONS[thing.kind ?? ''];
    /** Whether a weapon is on its owner, anywhere: worn, in hand or in the pack. */
    const onOwner = (weapon: Thing, by: Being): boolean =>
      weapon.exists && (weapon.holder?.is(by) ?? false);
    const mounted = (by: Being): boolean =>
      use<{ isMounted(who: Being): boolean }>('mounts')?.isMounted(by) ?? false;
    /** A free hand, as for drinking a potion: not both hands taken, nor a two-handed weapon. */
    const freeHand = (by: Being): boolean =>
      by.inHands.length < 2 && !by.inHands.some((held) => held.arms?.weapon?.twoHanded === true);

    function canShoot(by: Being, weapon: Thing, kind: NinjaWeapon): boolean {
      if (!onOwner(weapon, by)) return false;
      if (usesOf(weapon) <= 0) return (by.tellCliloc(kind.empty), false);
      if (Number(by.data['ninjaWeaponReadyAt'] ?? 0) > engine.now())
        return (by.tellCliloc(kind.recentlyUsed), false);
      if (!freeHand(by)) return (by.tellCliloc(kind.noFreeHand), false);
      return true;
    }

    /** Puts what a weapon holds back in the pack, as one pile with its poison. */
    function unload(by: Being, weapon: Thing, kind: NinjaWeapon): void {
      const held = usesOf(weapon);
      if (held <= 0) return;
      const pile = by.give(kind.ammo, 1);
      if (pile) {
        pile.set('uses', held);
        setPoison(pile, poisonOf(weapon), chargesOf(weapon), poisonSortOf(weapon));
      }
      weapon.set('uses', 0);
      setPoison(weapon, undefined, 0);
    }

    function reload(by: Being, weapon: Thing, ammo: Thing, kind: NinjaWeapon): void {
      if (usesOf(weapon) >= MAX_USES) return by.tellCliloc(kind.full);
      let need = Math.min(MAX_USES - usesOf(weapon), usesOf(ammo));
      if (need <= 0) return;
      const loaded = poisonOf(weapon);
      const theirs = poisonOf(ammo);
      if (loaded !== undefined && (theirs === undefined || loaded > theirs))
        return by.tellCliloc(1070767); // Loaded projectile is stronger, unload it first
      if (
        usesOf(weapon) > 0 &&
        theirs !== undefined &&
        (loaded !== theirs || poisonSortOf(weapon) !== poisonSortOf(ammo))
      ) {
        unload(by, weapon, kind);
        need = Math.min(MAX_USES, usesOf(ammo));
      }
      const charges = Math.min(MAX_USES - chargesOf(weapon), chargesOf(ammo));
      weapon.set('uses', usesOf(weapon) + need);
      if (chargesOf(weapon) + charges > 0)
        setPoison(
          weapon,
          theirs ?? poisonOf(weapon),
          chargesOf(weapon) + charges,
          theirs !== undefined ? poisonSortOf(ammo) : poisonSortOf(weapon),
        );
      const ammoLeft = usesOf(ammo) - need;
      const chargesLeft = chargesOf(ammo) - charges;
      if (ammoLeft < 1) return ammo.remove();
      ammo.set('uses', ammoLeft);
      setPoison(ammo, chargesLeft > 0 ? theirs : undefined, chargesLeft, poisonSortOf(ammo));
    }

    /** Whether a shot hits: Ninjitsu against the target's defending skill. */
    function hits(by: Being, target: Being): boolean {
      const form = use<{ formAccuracy?(who: Being): number }>('moves')?.formAccuracy?.(by) ?? 0;
      const attack = Math.min(45, propertyOf(by, 'hitChance') + form);
      const defence = Math.min(45, propertyOf(target, 'defendChance'));
      const defending = Math.max(-19.9, target.skill(target.weapon.skill));
      const chance =
        ((by.skill('Ninjitsu') + 20) * (100 + attack)) / ((defending + 20) * (100 + defence) * 2);
      return by.checkSkill('Ninjitsu', Math.max(0.02, chance));
    }

    function shoot(by: Being, target: Being, weapon: Thing, kind: NinjaWeapon): void {
      if (target.is(by) || target.dead || !canShoot(by, weapon, kind)) return;
      if (engine.forbidden('harm', by, target) !== undefined) return;
      // As far as the weapon reaches and no farther, and only at what can be seen.
      if (target.map !== by.map || by.distanceTo(target) > kind.maxRange)
        return by.tellCliloc(500446); // That is too far away.
      if (!by.lineTo(target)) return by.tellCliloc(500237); // Target cannot be seen.
      // Within its least reach (two tiles for a belt) is too close.
      if (kind.minRange > 0 && by.distanceTo(target) <= kind.minRange)
        return by.tellCliloc(1063303); // Your target is too close!
      by.data['ninjaWeaponReadyAt'] = engine.now() + 2.5;
      by.face(directionTo(by, target));
      by.reveal();
      // The throw: a fukiya is raised to the lips (not from a mount), a shuriken thrown.
      if (by.bodyType === 'human') {
        if (kind.ammo === 'fukiya darts') {
          if (!mounted(by)) by.animate(33, 2);
        } else by.animate(mounted(by) ? 26 : 9, 7);
      }
      by.sound(kind.sound);
      engine.shoot(by, target, kind.flies);
      const left = usesOf(weapon) - 1;
      weapon.set('uses', Math.max(0, left));
      if (left < 1) setPoison(weapon, undefined, 0);
      if (!hits(by, target)) return;
      engine.later(1, () => {
        if (by.gone || target.gone || target.dead || target.map !== by.map) return;
        if (engine.forbidden('harm', by, target) !== undefined) return;
        engine.harmed(by, target);
        // All physical: the target's physical resistance, held at its cap, takes its share.
        use<{
          harm(target: Being, amount: number, kinds: { physical: number }, from?: Being): void;
        }>('combat')?.harm(target, random(kind.damage[0], kind.damage[1]), { physical: 100 }, by);
        const level = poisonOf(weapon);
        if (level !== undefined && !target.dead) {
          const necromancy = use<{ poisonLevel(target: Being, level: number): number }>(
            'necromancy',
          );
          const sort = poisonSortOf(weapon);
          poisonWith(target, necromancy ? necromancy.poisonLevel(target, level) : level, by, sort);
          const charges = chargesOf(weapon) - 1;
          setPoison(weapon, charges > 0 ? level : undefined, charges, sort);
        }
      });
    }

    function aim(by: Being, weapon: Thing, kind: NinjaWeapon, loadingOnly: boolean): void {
      by.pickThen(
        (picked) => {
          if (!picked || !onOwner(weapon, by)) return;
          if (picked.being && !loadingOnly) return shoot(by, picked.being, weapon, kind);
          const ammo = picked.thing;
          if (ammo && ammo.kind === kind.ammo && ammo.serial !== weapon.serial)
            return reload(by, weapon, ammo, kind);
          by.tellCliloc(kind.wrongAmmo);
        },
        undefined,
        loadingOnly ? {} : { mood: 'harmful' },
      );
    }

    provide('ninja-weapons', {
      throwAt(by: Being, target: Being): boolean {
        if (!engine.era.atLeast('se')) return false;
        const apart = Math.trunc(Math.hypot(by.x - target.x, by.y - target.y));
        const carried = [
          ...by.worn().map(({ thing }) => thing),
          ...(by.pack?.contents() ?? []),
        ].filter((thing) => {
          const kind = kindOf(thing);
          return (
            kind !== undefined &&
            usesOf(thing) > 0 &&
            (kind.minRange === 0 || apart > kind.minRange) &&
            apart <= kind.maxRange
          );
        });
        const weapon = carried[Math.floor(Math.random() * carried.length)];
        const kind = weapon && kindOf(weapon);
        if (!weapon || !kind) return false;
        shoot(by, target, weapon, kind);
        return true;
      },
      use(weapon: Thing, by: Being): void {
        const kind = kindOf(weapon);
        if (!kind || !by.isPlayer || !engine.era.atLeast('se')) return;
        if (canShoot(by, weapon, kind)) aim(by, weapon, kind, false);
      },
      thingMenu(viewer: Being, thing: Thing) {
        const kind = kindOf(thing);
        if (!kind || !onOwner(thing, viewer) || !engine.era.atLeast('se')) return [];
        return [
          { cliloc: kind.menu[0], range: 18, run: () => aim(viewer, thing, kind, true) },
          {
            cliloc: kind.menu[1],
            range: 18,
            enabled: usesOf(thing) > 0,
            run: () => onOwner(thing, viewer) && unload(viewer, thing, kind),
          },
        ];
      },
    } satisfies NinjaWeapons);
  },
  "A ninja's throwing weapons from Samurai Empire on: the leather ninja belt and its shuriken, the fukiya and its darts; loading, unloading, shooting by Ninjitsu, and poison.",
);

function directionTo(from: Being, to: Being): number {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  return (
    [
      [7, 0, 1],
      [6, 0, 2],
      [5, 4, 3],
    ] as const
  )[dy + 1]![dx + 1]!;
}
