import { system, type Being, type ResistKind, type Thing } from '@uojs/server/scripting';
import type { CombatRules } from './_combat-rules.ts';
import { weaponKinds } from './combat.ts';

/**
 * Things that may be struck, as a creature is: a beacon, a barrel. A system
 * makes one of its things so (`make`, with its hit points and the service
 * it answers to); a player attacks it as they would a creature, from the
 * client's attack (the server hands such a request here) or by
 * double-clicking it in war mode where its own script says so. They swing at
 * it on their weapon's time, within its reach (and a bow's arrows spent),
 * and each blow's harm is a roll of their weapon's damage, which the thing's
 * system may change (its `struck(thing, by, amount, kinds)`, which returns
 * what it takes: none while it may not be harmed) before it is taken from its
 * hit points; at nothing, its system is told (`destroyed(thing, by)`). From
 * Age of Shadows on a blow comes with what it is made of (`kinds`, in per
 * cent: a weapon's fire, cold, poison and energy, the rest physical), so that
 * a thing with resistances of its own may take each kind's share off;
 * anything else that harms one (`strike`) may say its kinds too, and harm
 * that says none is to be taken as physical.
 *
 * Offered as "damageable".
 */

export interface DamageableOwner {
  /**
   * What a blow at it does: the harm it takes, or nothing for all of it. `kinds` is what the harm is made of, in per
   * cent of each kind, where whoever dealt it said (a weapon's blow from Age of Shadows on); physical where not said.
   */
  struck?(
    thing: Thing,
    by: Being | undefined,
    amount: number,
    kinds?: Partial<Record<ResistKind, number>>,
  ): number | void;
  /** It has been struck to nothing. */
  destroyed?(thing: Thing, by: Being | undefined): void;
}

interface Kept {
  hits: number;
  hitsMax: number;
  owner: string;
}

export interface Damageable {
  /** Makes a thing one that may be struck, of so many hit points, answering to a service by its name. */
  make(thing: Thing, options: { hits: number; owner: string }): void;
  /** Whether a thing may be struck, and its hit points. */
  hitsOf(thing: Thing): { hits: number; hitsMax: number } | undefined;
  /** Someone sets about striking a thing: false if it may not be struck. */
  attack(by: Being, thing: Thing): boolean;
  /** What someone is striking at now. */
  attacking(by: Being): Thing | undefined;
  stop(by: Being): void;
  /** Harm to a thing (a blow, or anything else), through its system's say: what it took. `kinds` is what the harm is made of, in per cent, handed on to the thing's system. */
  strike(
    thing: Thing,
    by: Being | undefined,
    amount: number,
    kinds?: Partial<Record<ResistKind, number>>,
  ): number;
}

export default system('damageable', ({ engine, shard, use, every, provide }) => {
  const kept = (thing: Thing): Kept | undefined =>
    thing.exists ? (thing.data['damageable'] as Kept | undefined) : undefined;
  /** Who strikes at what, and when they may swing next (the game's clock, in seconds). */
  const strikers = new Map<number, { thing: number; next: number }>();

  function make(thing: Thing, options: { hits: number; owner: string }): void {
    thing.set('damageable', { hits: options.hits, hitsMax: options.hits, owner: options.owner });
  }

  function hitsOf(thing: Thing): { hits: number; hitsMax: number } | undefined {
    const one = kept(thing);
    return one ? { hits: one.hits, hitsMax: one.hitsMax } : undefined;
  }

  function attack(by: Being, thing: Thing): boolean {
    if (by.dead || !kept(thing)) return false;
    if (by.fighting) by.setFighting(undefined);
    strikers.set(by.serial, { thing: thing.serial, next: engine.now() });
    if (!by.warMode) by.setWarMode(true);
    return true;
  }

  const attacking = (by: Being): Thing | undefined => {
    const one = strikers.get(by.serial);
    const thing = one ? shard.thing(one.thing) : undefined;
    return thing && kept(thing) ? thing : undefined;
  };

  function strike(
    thing: Thing,
    by: Being | undefined,
    amount: number,
    kinds?: Partial<Record<ResistKind, number>>,
  ): number {
    const one = kept(thing);
    if (!one || amount <= 0) return 0;
    const owner = use<DamageableOwner>(one.owner);
    const said = owner?.struck?.(thing, by, amount, kinds);
    const taken = Math.max(0, Math.round(typeof said === 'number' ? said : amount));
    if (taken === 0) return 0;
    const hits = Math.max(0, one.hits - taken);
    thing.set('damageable', { ...one, hits });
    if (hits === 0) {
      for (const [serial, striking] of strikers)
        if (striking.thing === thing.serial) strikers.delete(serial);
      owner?.destroyed?.(thing, by);
    }
    return taken;
  }

  /** Where a thing is to be struck from: where it lies. */
  const spotOf = (thing: Thing) =>
    thing.spot && thing.map !== undefined ? { map: thing.map, ...thing.spot } : undefined;

  every(0.25, () => {
    const now = engine.now();
    for (const [serial, striking] of [...strikers]) {
      const by = shard.being(serial);
      const thing = shard.thing(striking.thing);
      const at = thing ? spotOf(thing) : undefined;
      if (
        !by ||
        by.dead ||
        by.gone ||
        !by.warMode ||
        by.fighting ||
        !thing ||
        !kept(thing) ||
        !at
      ) {
        strikers.delete(serial);
        continue;
      }
      if (by.map !== at.map || by.distanceTo(at) > 18) {
        strikers.delete(serial);
        continue;
      }
      if (now < striking.next || by.casting) continue;
      const weapon = by.weapon;
      const reach = weapon.ranged?.range ?? 1;
      if (by.distanceTo(at) > reach || !by.lineTo(at)) continue;
      // A bow spends an arrow (or bolt) from the pack; a thrown weapon spends nothing.
      if (weapon.ranged && weapon.ranged.ammo !== 0) {
        const ammo = by.pack?.contents().find((one) => one.graphic === weapon.ranged!.ammo);
        if (!ammo) {
          // As the fight says it of a foe (combat.ts): the client has no words for it.
          by.tell(
            weapon.ranged.ammo === 0x1bfb
              ? 'You have no bolts to shoot.'
              : 'You have no arrows to shoot.',
          );
          strikers.delete(serial);
          continue;
        }
        ammo.consume(1);
      }
      const rules = use<CombatRules>('combat-rules');
      striking.next = now + (rules?.swingMs(by, weapon) ?? 2000) / 1000;
      by.animate(weapon.action ?? 9);
      if (weapon.hitSound !== undefined) engine.soundAt(at, weapon.hitSound);
      const [low, high] = engine.era.atLeast('aos')
        ? (weapon.aos?.damage ?? weapon.damage)
        : weapon.damage;
      strike(
        thing,
        by,
        low + Math.floor(Math.random() * (high - low + 1)),
        // What the weapon's blows are made of, from Age of Shadows on; before it harm is harm.
        engine.era.atLeast('aos') ? weaponKinds(weapon.thing) : undefined,
      );
    }
  });

  provide('damageable', {
    make,
    hitsOf,
    attack,
    attacking,
    stop: (by: Being) => void strikers.delete(by.serial),
    strike,
  } satisfies Damageable);
});
