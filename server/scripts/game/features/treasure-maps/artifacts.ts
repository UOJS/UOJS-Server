import { system, type Being, type Thing } from '@uojs/server/scripting';
import type { BuffIcons, BuffKind } from '../../combat/_buff-icons.ts';

/**
 * What the treasure chests' artifacts of Publish 67 (August 2010) do, from
 * Stygian Abyss on (the things themselves are game/features/treasure-maps/items-artifacts.ts).
 * The publish's own words are followed where an older reading differs.
 *
 * - The mana phasing orb, worn as a talisman and used (a charge, then half a
 *   minute to recharge): "Your next use of magical energy will draw its power
 *   from the void." (1116164). Its wearer's next two uses of mana, a spell or
 *   a move, cost none; it ends when they have been used, when the wearer does
 *   anyone harm, or when the orb is taken off (1116165).
 * - The surge shield, held and used: a charge, and for twenty seconds its
 *   bearer's regeneration of its one kind (hit points, stamina or mana) is 10
 *   more; not again of that kind while it lasts (1116174).
 * - The runed sash of warding, worn and used: a charge, and for ten seconds
 *   the harm its wearer takes of its kind (blows, or spells) is a tenth less
 *   (1116243, then 1116244); not again while it lasts (502173). Out of charges
 *   it does nothing (501259).
 * - The forged pardon, used from the pack: a murder off the user's count
 *   (1116208), and gone; one with none has no use for it, none in a fight
 *   (1116588), and only one a day (1116587).
 *
 * From High Seas' Publish 80 the orb's phase, the surge and the ward each
 * have a buff icon while they are on (the surge's named for its kind, the
 * ward's by the client's words for its kind).
 *
 * The orb's phase, the surge and the ward are not saved: a restart ends them.
 * A day's wait after a pardon is kept with the player.
 */

export interface TreasureArtifacts {
  /** The orb used: its wearer's phase begins. False if it is not begun (they are in one already). */
  beginPhase(who: Being): boolean;
  /** Whether someone's next use of mana is free now. */
  phased(who: Being): boolean;
  /** A use of mana drawn from the void: one of the phase's two spent, and the phase over with the last. */
  spendPhase(who: Being): void;
  /** The phase ended, said to them, if they are in one. */
  endPhase(who: Being): void;
  /** The surge shield used. */
  surge(shield: Thing, by: Being): void;
  /** The runed sash used. */
  ward(sash: Thing, by: Being): void;
  /** The forged pardon used. */
  pardon(pardon: Thing, by: Being): void;
  /** What of these is on someone now, for staff. */
  on(who: Being): { phase?: number; surge?: string; ward?: string };
}

/** How many uses of mana a phase makes free: the publish's "the next 2 mana checks". */
export const PHASE_USES = 2;
export const SURGE = { seconds: 20, regen: 10 } as const;
export const WARD = { seconds: 10, share: 10 } as const;
export const PARDON_WAIT_MS = 24 * 3600 * 1000;
/** In a fight: a blow struck, or one taken, within so many seconds. */
const FIGHT_SECONDS = 30;
const SURGE_KEYS: Readonly<Record<string, string>> = {
  hits: 'regenHits',
  stam: 'regenStam',
  mana: 'regenMana',
};

export default system(
  'treasure-artifacts',
  ({ engine, shard, provide, use, adjust, after, onLogin, onLogout, onDeath, onGearChange }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    /** From High Seas' Publish 80, an icon for each while it is on (buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    /** Free uses of mana left, by person. */
    const phases = new Map<number, number>();
    /** Surges on, by person: their kind, and the call that ends it. */
    const surges = new Map<number, { kind: string; end: () => void }>();
    /** Wards on, by person: their kind, and until when by the game's clock. */
    const wards = new Map<number, { kind: string; until: number }>();

    const charges = (thing: Thing): number => Number(thing.data['charges'] ?? 0);

    function beginPhase(who: Being): boolean {
      if (!sa() || phases.has(who.serial)) return false;
      phases.set(who.serial, PHASE_USES);
      who.tellCliloc(1116164); // Your next use of magical energy will draw its power from the void.
      engine.glow(who, 0x375a, 1, 17, 0x1ea);
      icons()?.show(who, 'mana phase');
      return true;
    }
    const phased = (who: Being): boolean => sa() && (phases.get(who.serial) ?? 0) > 0;
    function endPhase(who: Being): void {
      if (!phases.delete(who.serial)) return;
      icons()?.hide(who, 'mana phase');
      if (!who.gone) who.tellCliloc(1116165); // You will no longer attempt to draw magical energy from the void.
    }
    function spendPhase(who: Being): void {
      const left = (phases.get(who.serial) ?? 0) - 1;
      if (left > 0) phases.set(who.serial, left);
      else endPhase(who);
    }
    // Doing anyone harm ends it.
    adjust('harm', (target, from) => {
      if (from && !from.is(target) && phases.has(from.serial)) endPhase(from);
    });
    // The orb taken off, or gone, ends it.
    onGearChange((who) => {
      if (!phases.has(who.serial)) return;
      const wearing = who
        .worn()
        .some(({ thing }) => (thing.data['talisman'] as { phasing?: true } | undefined)?.phasing);
      if (!wearing) endPhase(who);
    });

    function surge(shield: Thing, by: Being): void {
      if (!sa()) return;
      const kind = String(shield.data['surge'] ?? '');
      const key = SURGE_KEYS[kind];
      if (!key) return;
      if (by.shield?.serial !== shield.serial) return by.tellCliloc(1116250); // That must be equipped before you can use it.
      if (charges(shield) <= 0) return by.tellCliloc(501259); // This magic item is out of charges.
      if (surges.get(by.serial)?.kind === kind) return by.tellCliloc(1116174); // You must wait for the energy to recharge before using the surge effect again.
      surges.get(by.serial)?.end();
      shield.set('charges', charges(shield) - 1);
      by.data['laid surge'] = { [key]: SURGE.regen };
      const serial = by.serial;
      const end = after(SURGE.seconds, () => {
        surges.delete(serial);
        const who = shard.being(serial);
        if (who) {
          delete who.data['laid surge'];
          icons()?.hide(who, 'surge');
        }
      });
      surges.set(serial, {
        kind,
        end: () => {
          end();
          surges.delete(serial);
          delete by.data['laid surge'];
          icons()?.hide(by, 'surge');
        },
      });
      by.sound(0x0f5);
      by.sound(0x1ed);
      engine.glow(by, 0x375a, 1, 30, 0);
      by.tell('You feel a surge of energy through your body.');
      // Its icon, named for the kind: Hits, Stam or Mana.
      icons()?.show(by, 'surge', { args: [kind.charAt(0).toUpperCase() + kind.slice(1)] });
    }

    const wardOn = (who: Being, kind: string): boolean => {
      const ward = wards.get(who.serial);
      return sa() && ward !== undefined && ward.kind === kind && ward.until > engine.now();
    };
    function ward(sash: Thing, by: Being): void {
      if (!sa()) return;
      const kind = sash.data['ward'] === 'spell' ? 'spell' : 'weapon';
      if (charges(sash) <= 0) return by.tellCliloc(501259); // This magic item is out of charges.
      if (wardOn(by, kind)) return by.tellCliloc(502173); // You are already under a similar effect.
      if (!by.worn().some(({ thing }) => thing.serial === sash.serial))
        return by.tellCliloc(1112886); // You must be wearing this item in order to use it.
      sash.set('charges', charges(sash) - 1);
      const until = engine.now() + WARD.seconds;
      wards.set(by.serial, { kind, until });
      const serial = by.serial;
      engine.later(WARD.seconds, () => {
        if (wards.get(serial)?.until !== until) return;
        wards.delete(serial);
        const who = shard.being(serial);
        if (who) icons()?.hide(who, 'warding');
        who?.tellCliloc(1116244); // The magical ward around you dissipates.
      });
      engine.glow(by, 0x374a, 1, 30, 0x5c1);
      by.tellCliloc(1116243); // The runes glow and a magical warding forms around your body.
      // Its icon, by the client's words for the kind: "Weapon Damage Reduction: 10%" or "Spell Damage Reduction: 10%".
      icons()?.show(by, 'warding', { args: [kind === 'spell' ? '#1116173' : '#1116172'] });
    }
    const lessened = (damage: number): number => damage * (1 - WARD.share / 100);
    adjust('damage', (_attacker, target, damage) =>
      wardOn(target, 'weapon') ? lessened(damage) : undefined,
    );
    adjust('spellDamage', (_caster, target, damage) =>
      wardOn(target, 'spell') ? lessened(damage) : undefined,
    );

    const fighting = (who: Being): boolean =>
      [...who.quarrels.aggressed.values(), ...who.quarrels.aggressors.values()].some(
        (q) => engine.now() - q.at < FIGHT_SECONDS,
      );
    function pardon(thing: Thing, by: Being): void {
      if (!sa()) return;
      if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1042004); // That must be in your pack for you to use it.
      const { short, long } = by.murders;
      if (long <= 0) return by.tell('You have no use for this item.');
      if (Number(by.saved['pardonedUntil'] ?? 0) > Date.now()) return by.tellCliloc(1116587); // You must wait 24 hours before using another forged pardon.
      if (fighting(by)) return by.tellCliloc(1116588); // You cannot use a forged pardon while in combat.
      by.setMurders(short, long - 1);
      by.save('pardonedUntil', Date.now() + PARDON_WAIT_MS);
      thing.consume(1);
      by.tellCliloc(1116208); // Your murder count has been successfully updated.
      shard.emit('pardon', { ...engine.describe(by), murders: long - 1 });
    }

    function forget(serial: number): void {
      phases.delete(serial);
      surges.get(serial)?.end();
      wards.delete(serial);
      const who = shard.being(serial);
      if (who) icons()?.hide(who, 'mana phase', 'surge', 'warding');
    }
    onLogout(({ serial }) => forget(serial));
    // Back in the game, whichever of these is no longer on them loses its icon (back in a character that stayed in the world, it may be).
    onLogin((who) => {
      const gone: BuffKind[] = [];
      if (!phases.has(who.serial)) gone.push('mana phase');
      if (!surges.has(who.serial)) gone.push('surge');
      if (!wards.has(who.serial)) gone.push('warding');
      icons()?.hide(who, ...gone);
    });
    onDeath((victim) => forget(victim.serial));

    provide('treasure-artifacts', {
      beginPhase,
      phased,
      spendPhase,
      endPhase,
      surge,
      ward,
      pardon,
      on(who) {
        const ward = wards.get(who.serial);
        return {
          ...(phases.has(who.serial) ? { phase: phases.get(who.serial) } : {}),
          ...(surges.has(who.serial) ? { surge: surges.get(who.serial)!.kind } : {}),
          ...(ward && ward.until > engine.now() ? { ward: ward.kind } : {}),
        };
      },
    } satisfies TreasureArtifacts);
  },
  {
    about:
      "The treasure chests' charged artifacts of Publish 67, from Stygian Abyss on: the mana phasing orb, the surge shield, the runed sash of warding, and the forged pardon.",
    since: 'sa',
  },
);
