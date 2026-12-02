import {
  item,
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';
import { armourResists, materialNamed } from '../crafting/_materials.ts';
import type { Mounts } from './mounts.ts';
import type { Pets } from './pets.ts';

/**
 * Dragon barding, from Age of Shadows on.
 *
 * A smith makes a dragon barding deed of 750 ingots (game/crafting/crafting.ts: a recipe
 * from Age of Shadows on), of iron or a coloured metal, perhaps exceptional,
 * and then known by its maker. Used from the pack on a tamed swamp dragon of
 * one's own that has none, it is put on the dragon: the dragon is drawn
 * armoured (body 0x31F, ridden as 0x3EBE) in the metal's colour, and has
 * armour points, 10,000 (12,500 of dull copper or valorite, 15,000 of shadow
 * iron), 2,000 more if exceptional. Its resistances are raised by five
 * times the metal's armour resistance of each kind, at least 5, 3, 2, 3
 * and 2 (physical, fire, cold, poison, energy), one more of each if
 * exceptional. While it is ridden, a tenth of the harm anything but a
 * player does its rider is taken by the barding instead (a fifth if
 * exceptional) and off its points: any harm, however it comes, a blow, a
 * spell, poison, a field or a trap, and harm with nobody behind it too;
 * when they are gone
 * it is destroyed, and
 * the dragon is bare again (1053031). Its tooltip says its armour points and
 * who made it if exceptional; Arms Lore on it tells how worn it is; its
 * owner takes it off with a bladed item, and it is lost.
 *
 * What a dragon wears is kept by its number as a pet (pets.ts), so that it
 * stays through riding, stabling and restarts. A dragon released with its
 * barding keeps it while it is in the world.
 *
 * Offered as "dragon-barding".
 */

/** The client's words. */
const Says = {
  select: 1053024, // Select the swamp dragon you wish to place the barding on.
  inPack: 1042001, // That must be in your pack for you to use it.
  notBare: 1053025, // That is not an unarmored swamp dragon.
  notOwn: 1053026, // You can only put barding on a tamed swamp dragon that you own.
  stillInPack: 1060640, // The item must be in your backpack to use it.
  placed: 1053027, // You place the barding on your swamp dragon.  Use a bladed item on your dragon to remove the armor.
  destroyed: 1053031, // Your dragon's barding has been destroyed!
  notYours: 1053022, // You cannot remove barding from a swamp dragon you do not own.
  uncertain: 500353, // You are not certain...
  exceptionallyBy: 1060853, // armor exceptionally crafted by ~1_val~
  armourPoints: 1115719, // armor points: ~1_val~
} as const;

/** A swamp dragon's kind, as creatures' kinds are kept: without spaces. */
const DRAGON = 'swampdragon';
/** A swamp dragon's body and colour bare, and armoured. */
const BARE = { body: 0x31a, hue: 0x851, mounted: 0x3ebd };
const ARMOURED = { body: 0x31f, mounted: 0x3ebe };
/** What barding gives at least, of each kind, before it is multiplied by five. */
const LEAST: Readonly<Record<ResistKind, number>> = {
  physical: 5,
  fire: 3,
  cold: 2,
  poison: 3,
  energy: 2,
};

/** What a dragon's barding is: its metal (none for iron), whether exceptional and who made it, and its armour points. */
export interface Barding {
  material?: string;
  exceptional: boolean;
  crafter?: string;
  hp: number;
}

/** The most armour points a barding has, by its metal and whether it is exceptional. */
export function bardingMost(barding: Pick<Barding, 'material' | 'exceptional'>): number {
  const bonus = barding.exceptional ? 2000 : 0;
  switch (barding.material) {
    case 'dull copper':
    case 'valorite':
      return 12500 + bonus;
    case 'shadow iron':
      return 15000 + bonus;
    default:
      return 10000 + bonus;
  }
}

/** What a barded dragon resists, of every kind, by its metal's armour resistances in the era (armourResists). */
export function bardingResists(
  barding: Barding,
  era: { atLeast(era: 'hs'): boolean },
): Record<ResistKind, number> {
  const material = materialNamed(barding.material);
  const of = material ? armourResists(material, era) : {};
  const out = {} as Record<ResistKind, number>;
  for (const kind of Object.keys(LEAST) as ResistKind[])
    out[kind] = (Math.max(LEAST[kind], of[kind] ?? 0) + (barding.exceptional ? 1 : 0)) * 5;
  return out;
}

export interface DragonBarding {
  /** What a dragon wears, if it is barded. */
  of(dragon: Being): Barding | undefined;
  /** Puts a deed's barding on a dragon, if it may go on (DragonBardingDeed.OnTarget). */
  place(deed: Thing, by: Being, dragon: Being | undefined): void;
  /** Takes barding off with a bladed item: true if the being was a barded dragon, whether or not it came off. */
  strip(by: Being, dragon: Being): boolean;
  /** Arms Lore on a barded dragon: true if it was one. */
  lore(by: Being, dragon: Being): boolean;
  /** The lines a barded dragon's tooltip adds. */
  beingTooltip(who: Being): readonly TooltipLine[];
}

const dragonBarding = system(
  'dragon-barding',
  ({ engine, store, provide, use, onSpawn, onUseBeing, onDeath, adjust, every }) => {
    const pets = (): Pets | undefined => use<Pets>('pets');
    /** What every barded pet wears, by its number as a pet. */
    const kept = (): Record<string, Barding> => store.get<Record<string, Barding>>('barding') ?? {};
    const keep = (id: number | undefined, barding: Barding | undefined): void => {
      if (id === undefined) return;
      const all = { ...kept() };
      if (barding) all[id] = barding;
      else delete all[id];
      store.set('barding', all);
    };

    /** What a dragon in the world wears: on it, or kept by its number. */
    function of(dragon: Being): Barding | undefined {
      if (dragon.kind !== DRAGON) return undefined;
      const own = dragon.data['barding'] as Barding | undefined;
      if (own) return own;
      const id = pets()?.idOf(dragon);
      return id === undefined ? undefined : kept()[id];
    }

    /** Draws a dragon as it is: armoured in its metal's colour, with its resistances raised; or bare. */
    function dress(dragon: Being, barding: Barding | undefined): void {
      if (barding) {
        dragon.data['barding'] = barding;
        dragon.setBody(ARMOURED.body);
        dragon.setHue(materialNamed(barding.material)?.hue ?? 0);
        dragon.setResistMod('barding', bardingResists(barding, engine.era));
      } else {
        delete dragon.data['barding'];
        if (dragon.body === ARMOURED.body) dragon.setBody(BARE.body);
        dragon.setHue(BARE.hue);
        dragon.setResistMod('barding', undefined);
      }
      dragon.showAfresh();
    }

    /** A dragon brought into the world (back from being ridden or stabled, or after a restart) is dressed as it was kept. */
    const settle = (dragon: Being): void => {
      if (dragon.gone || dragon.kind !== DRAGON) return;
      const barding = of(dragon);
      if (barding) dress(dragon, barding);
      else if (dragon.body === ARMOURED.body) dress(dragon, undefined);
    };
    // Its number as a pet is given it after it is made: so it is looked at a moment later.
    onSpawn((creature: Creature) => {
      if (creature.kind === DRAGON) engine.later(0, () => settle(creature));
    });
    engine.later(0, () => {
      for (const creature of engine.creatures()) if (creature.kind === DRAGON) settle(creature);
    });
    /** What dragons in the world wear is written down by their number as pets, before they leave it: as they are got on, and now and then. */
    const note = (dragon: Being): void => {
      const own = dragon.data['barding'] as Barding | undefined;
      if (own) keep(pets()?.idOf(dragon), own);
    };
    onUseBeing((_by, target) => {
      if (target.kind === DRAGON) note(target);
      return false;
    });
    every(30, () => {
      for (const creature of engine.creaturesOfKind((kind) => kind === DRAGON))
        if (creature.data['barding']) note(creature);
    });
    // A dragon that dies and is not a bonded pet's ghost is gone, and so is what it wore.
    onDeath((victim) => {
      if (victim.kind !== DRAGON || !of(victim)) return;
      if (pets()?.isBonded(victim)) return;
      keep(pets()?.idOf(victim), undefined);
    });

    /** Puts a deed's barding on a dragon (DragonBardingDeed.OnTarget). */
    function place(deed: Thing, by: Being, dragon: Being | undefined): void {
      if (!deed.exists) return;
      if (!dragon || dragon.kind !== DRAGON || dragon.dead || of(dragon))
        return by.tellCliloc(Says.notBare);
      if (dragon.masterSerial !== by.serial || dragon.summoned) return by.tellCliloc(Says.notOwn);
      if (!deed.holder?.is(by)) return by.tellCliloc(Says.stillInPack);
      const exceptional = deed.data['quality'] === 'exceptional';
      const material = materialNamed(deed.data['material'] as string | undefined)?.name;
      const maker = deed.data['maker'];
      const barding: Barding = {
        ...(material ? { material } : {}),
        exceptional,
        ...(exceptional && typeof maker === 'string' && maker ? { crafter: maker } : {}),
        hp: bardingMost({ material, exceptional }),
      };
      dress(dragon, barding);
      keep(pets()?.idOf(dragon), barding);
      deed.remove();
      by.tellCliloc(Says.placed);
    }

    function strip(by: Being, dragon: Being): boolean {
      if (!of(dragon)) return false;
      if (dragon.masterSerial !== by.serial) {
        by.tellCliloc(Says.notYours);
        return true;
      }
      keep(pets()?.idOf(dragon), undefined);
      dress(dragon, undefined);
      return true;
    }

    function lore(by: Being, dragon: Being): boolean {
      const barding = of(dragon);
      if (!barding) return false;
      if (by.distanceTo(dragon) > 2) {
        by.tell('That is too far away.');
        return true;
      }
      if (!by.checkSkill('Arms Lore', by.skill('Arms Lore') / 100) && !by.isStaff) {
        by.tellCliloc(Says.uncertain);
        return true;
      }
      const share = Math.max(0, Math.min(4, Math.trunc((4 * barding.hp) / bardingMost(barding))));
      // 1053021 for barding nearly worn through, down to 1053017 for barding as good as new: over the dragon, to them alone.
      by.tellCliloc(1053021 - share, dragon, { hue: 0x3b2 });
      return true;
    }

    function beingTooltip(who: Being): readonly TooltipLine[] {
      const barding = of(who);
      if (!barding) return [];
      return [
        ...(barding.exceptional && barding.crafter
          ? [{ cliloc: Says.exceptionallyBy, args: barding.crafter }]
          : []),
        { cliloc: Says.armourPoints, args: String(barding.hp) },
      ];
    }

    /**
     * The barding takes its share of what anything but a player does a rider
     * for any harm: of blows, spells, poison, fields and traps alike, and of
     * harm with nobody behind it. The rider is spared what the barding takes.
     */
    function absorb(target: Being, from: Being | undefined, damage: number): number | void {
      if (from?.isPlayer || !target.isPlayer || damage <= 0) return;
      const mount = use<Mounts>('mounts')?.mountOf(target);
      const id = mount?.data['mount'];
      if (!mount || typeof id !== 'number') return;
      const barding = kept()[id];
      if (!barding) return;
      const absorbed = Math.trunc((damage * (barding.exceptional ? 20 : 10)) / 100);
      const hp = barding.hp - absorbed;
      if (hp < 0) {
        keep(id, undefined);
        engine.setGraphic(mount, BARE.mounted);
        mount.setHue(BARE.hue);
        target.tellCliloc(Says.destroyed);
      } else keep(id, { ...barding, hp });
      return damage - absorbed;
    }
    adjust('harm', absorb);

    provide('dragon-barding', { of, place, strip, lore, beingTooltip } satisfies DragonBarding);
  },
  {
    about:
      "Dragon barding: a smith's deed that armours a tamed swamp dragon, raising its resistances and taking a share of the harm its rider takes until it is worn through.",
    since: 'aos',
  },
);

const deed = item('dragon barding deed', {
  name: 'dragon barding deed',
  graphic: 0x14f0,
  since: 'aos',
  onCreate: (thing) => thing.set('weight', 1),
  onUse(thing, by) {
    if (!thing.holder?.is(by)) return by.tellCliloc(Says.inPack);
    by.tellCliloc(Says.select);
    by.pickThen((picked) =>
      by.engine.service<DragonBarding>('dragon-barding')?.place(thing, by, picked?.being),
    );
  },
  // An exceptional one is known by it, and by its maker (1053181, and who crafted it).
  onLook: (thing) =>
    thing.data['quality'] === 'exceptional' ? { cliloc: 1053181 } : { cliloc: 1053012 },
});

export default [dragonBarding, deed];
