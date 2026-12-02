import { system, type Being, type Spot } from '@uojs/server/scripting';
import type { BuffIcons } from '../combat/_buff-icons.ts';

/**
 * A gargoyle's flight, from Stygian Abyss on.
 *
 * A gargoyle player takes to the air, and comes down again, by the client's
 * flying toggle (0xBF 0x32). Taking off is a casting of two seconds with no
 * words, mana or reagents, that leaves the hands as they are and the hidden
 * hidden: the gargoyle is in the air at once (its wings spread: the
 * client's take-off movement, and the Fly icon by the status bar), and may
 * not step, nor begin a spell, until the two seconds are up; a blow or any
 * harm in that time brings it down again ("You have been disrupted while
 * attempting to fly!"). Using or putting on a thing does not. A spell
 * being cast as it takes off is broken off.
 *
 * Not taken off (each in the client's words): while held fast; within three
 * seconds of the last take-off or landing; where a rule forbids it (`fly`)
 * or where no spell may be cast; dead; carrying a faction's sigil; in a
 * body not its own (Polymorph, a ninja's animal form, a form of the spells
 * other than Vampiric Embrace's); or while kept off a mount (dazed from a
 * fall, getting its breath back after knocking another down, or knocked out
 * of the air by a Riding Swipe and not yet whole again).
 *
 * In the air it is drawn flying to all who see it (flag 0x04, and its
 * movements are its flying ones), moves as fast as a rider, and may cross
 * the tiles made to be flown over (the map's "hover over", Ter Mur's flight
 * paths) where nobody could stand. It counts as mounted to whatever asks
 * (the moves that need a rider, or one on foot), may fight, use things and
 * cast as on the ground, but: no spell over a flight path; no form of the
 * spells but Vampiric Embrace's ("You are flying."), nor Polymorph or
 * Mirror Image; no Stealth (which gives it away); no digging and no
 * fishing; and no bola thrown (game/combat/bola.ts).
 *
 * It comes down by the toggle, where a person has room to stand at its
 * height ("You may not land here." over a flight path); is knocked down as
 * a rider is knocked off (a Dismount, a Riding Swipe, a bola: game/creatures/mounts.ts),
 * held a second and dazed as a rider, but never over a flight path; and
 * comes down as it dies, or stops being a gargoyle. Flight is not saved:
 * one who left the game in the air comes back on foot, unless where they
 * left cannot be stood on, when they come back in the air.
 *
 * Offered as "flying": `toggle`, `isFlying`, `takeOff`, `land`, `ground`
 * and `status`. Announces "flying.takeoff" and "flying.landed" (with why).
 */

/** The client's words. */
const Says = {
  frozen: 1060170, // You cannot use this ability while frozen.
  wait: 1075124, // You must wait before casting that spell again.
  dead: 1113082, // You may not fly while dead.
  sigil: 1061632, // You can't do that while carrying the sigil.
  form: 1112453, // You can't fly in your current form!
  noLanding: 1113081, // You may not land here.
  disrupted: 1113192, // You have been disrupted while attempting to fly!
  dazed: 1112457, // too dazed from being knocked out of the air to fly
  recovering: 1112456, // recovering from a dismount special maneuver
  swiped: 1112454, // must heal before flying again
} as const;

/** How long taking off takes, and how long after taking off or landing before either again. */
const TAKE_OFF_SECONDS = 2;
const LOCK_SECONDS = 3;
/** How long one knocked out of the air is held where they fell. */
const GROUNDED_SECONDS = 1;

/** A gargoyle's own living bodies: in another, it may not fly. */
const OWN_BODIES = new Set([666, 667]);

/** The forms of the spells a gargoyle in the air may not take: all but Vampiric Embrace's ("You are flying."). */
const FORM_SPELLS = new Set([
  'Horrific Beast',
  'Lich Form',
  'Wraith Form',
  'Reaper Form',
  'Ethereal Voyage',
  'Stone Form',
]);
/** Spells refused in the air as an ability is: "You cannot use this ability while flying." */
const NOT_IN_THE_AIR = new Set(['Polymorph', 'Mirror Image']);

export type LandedWhy = 'landed' | 'disrupted' | 'knocked down' | 'died' | 'staff';

export interface Flying {
  /** The client's flying toggle: takes off, or comes down, if they may. */
  toggle(who: Being): void;
  /** Whether someone is in the air. */
  isFlying(who: Being): boolean;
  /** Takes a gargoyle up, if it may: why not, in the client's words by number, if not. */
  takeOff(who: Being): number | string | undefined;
  /** Brings someone down where they are, if there is room to stand: false, and nothing done, if not (or they were not flying). */
  land(who: Being, why?: LandedWhy): boolean;
  /** Knocks someone out of the air as a rider is knocked off: held a second where they fall. False, and nothing done, over a flight path, or for one not flying. */
  ground(who: Being): boolean;
  /** Who is in the air now, and who is taking off. */
  status(): { flying: { serial: number; name: string; takingOff: boolean }[] };
}

export default system(
  'flying',
  ({
    engine,
    shard,
    provide,
    use,
    forbid,
    onPacket,
    onHurt,
    onDeath,
    onLogin,
    onLogout,
    every,
    after,
  }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    /** Who may not take off or land again until when (the game's clock, seconds). */
    const lockedUntil = new Map<number, number>();
    /** Who is taking off, with what calls the take-off's end off. */
    const takingOff = new Map<number, () => void>();
    /** Who this system has put in the air, to see their icon goes when they come down by other means (a change of race). */
    const fliers = new Set<number>();

    const lock = (who: Being): void =>
      void lockedUntil.set(who.serial, engine.now() + LOCK_SECONDS);
    const locked = (who: Being): boolean => (lockedUntil.get(who.serial) ?? 0) > engine.now();

    /** Why a gargoyle may not take off now: the client's words by number, or the rules' own; nothing if it may. */
    function refusal(who: Being): number | string | undefined {
      const spot: Spot = { map: who.map, x: who.x, y: who.y, z: who.z };
      const forbidden =
        engine.forbidden('fly', who, spot) ?? engine.forbidden('cast', who, 'Gargoyle Flight');
      if (forbidden !== undefined) return forbidden;
      if (who.dead) return Says.dead;
      if (
        use<{ carriesSigil(who: Being): boolean }>('factions')?.carriesSigil(who) ||
        use<{ carriesSigil(who: Being): boolean }>('vvv')?.carriesSigil(who)
      )
        return Says.sigil;
      const form = use<{ formOf(who: Being): string | undefined }>('transformations')?.formOf(who);
      const animal = use<{ formOf?(who: Being): string | undefined }>('moves')?.formOf?.(who);
      if (
        !OWN_BODIES.has(who.body) ||
        animal !== undefined ||
        (form !== undefined && form !== 'vampiric embrace')
      )
        return Says.form;
      const kept = use<{ keptOff(who: Being): 'dazed' | 'recovering' | 'swiped' | undefined }>(
        'mounts',
      )?.keptOff(who);
      if (kept) return Says[kept];
      return undefined;
    }

    const tellOver = (who: Being, said: number | string): void =>
      typeof said === 'number' ? who.tellCliloc(said, who) : who.tell(said);

    function takeOff(who: Being): number | string | undefined {
      if (!sa() || !who.isPlayer || who.race !== 'gargoyle' || who.flying) return undefined;
      const no = refusal(who);
      if (no !== undefined) return no;
      // A spell being cast is broken off.
      if (who.casting || who.aiming) use<{ disturb(who: Being): void }>('magic')?.disturb(who);
      if (who.casting || who.aiming) who.stopCasting();
      lock(who);
      who.setFlying(true);
      fliers.add(who.serial);
      icons()?.show(who, 'fly');
      who.animateAs('take off');
      const stop = after(TAKE_OFF_SECONDS, () => void takingOff.delete(who.serial));
      takingOff.set(who.serial, stop);
      shard.emit('takeoff', engine.describe(who));
      return undefined;
    }

    /** Down, as it comes down: the icon gone, and the change told. */
    function down(who: Being, why: LandedWhy, animate: boolean): void {
      takingOff.get(who.serial)?.();
      takingOff.delete(who.serial);
      fliers.delete(who.serial);
      if (animate) who.animateAs('land');
      who.setFlying(false);
      icons()?.hide(who, 'fly');
      shard.emit('landed', { ...engine.describe(who), why });
    }

    function land(who: Being, why: LandedWhy = 'landed'): boolean {
      if (!who.flying || !who.canLand) return false;
      if (why === 'landed') lock(who);
      down(who, why, true);
      return true;
    }

    function ground(who: Being): boolean {
      if (!who.flying || who.overFlightPath) return false;
      down(who, 'knocked down', true);
      use<{ paralyze(who: Being, seconds: number): void }>('afflictions')?.paralyze(
        who,
        GROUNDED_SECONDS,
      );
      return true;
    }

    function toggle(who: Being): void {
      if (!sa() || !who.isPlayer || who.race !== 'gargoyle') return;
      if (who.paralyzed) return who.tellCliloc(Says.frozen);
      if (locked(who)) return who.tellCliloc(Says.wait, who);
      if (!who.flying) {
        const no = takeOff(who);
        if (no !== undefined) tellOver(who, no);
        return;
      }
      if (!land(who)) who.tellCliloc(Says.noLanding, who);
    }

    // The client's flying toggle: 0xBF, sub-command 0x32.
    onPacket(0xbf, (who, packet) => {
      const bytes = Buffer.from(packet);
      if (bytes.length < 5 || bytes.readUInt16BE(3) !== 0x32) return false;
      toggle(who);
      return true;
    });

    // Harm while taking off brings them down.
    onHurt((who) => {
      if (!takingOff.has(who.serial) || !who.flying) return;
      down(who, 'disrupted', false);
      who.tellCliloc(Says.disrupted);
    });

    onDeath((victim) => {
      if (victim.flying) down(victim, 'died', false);
    });

    // Left in the air where nobody could stand, they come back in the air; anywhere else, on foot.
    onLogin((who) => {
      if (!sa() || who.race !== 'gargoyle' || who.dead || who.flying) return;
      if (who.canLand || !who.overFlightPath) return;
      who.setFlying(true);
      fliers.add(who.serial);
      icons()?.show(who, 'fly');
    });

    // Who has left the game is no longer kept from taking off or landing.
    onLogout((who) => void lockedUntil.delete(who.serial));

    // One brought down by other means (no longer a gargoyle, or an era before flight) loses the icon with the wings.
    every(1, () => {
      for (const serial of [...fliers]) {
        const who = shard.being(serial);
        if (!who || who.gone) {
          fliers.delete(serial);
          continue;
        }
        if (who.flying && (who.race !== 'gargoyle' || !sa())) who.setFlying(false);
        if (!who.flying) down(who, 'landed', false);
      }
    });

    // Taking off is a casting: no step, and no other spell, until it is done.
    forbid('step', (who) => (takingOff.has(who.serial) ? { cliloc: 500111 } : undefined)); // You are frozen and cannot move.
    forbid('cast', (caster, spell) => {
      if (!caster.flying) return undefined;
      if (takingOff.has(caster.serial)) return 'You are already casting a spell.'; // 502642
      if (caster.isPlayer && caster.overFlightPath)
        return 'You may not cast spells while flying over such precarious terrain.'; // 1113750
      if (FORM_SPELLS.has(spell)) return 'You are flying.'; // 1112567
      if (NOT_IN_THE_AIR.has(spell)) return 'You cannot use this ability while flying.'; // 1113415
      return undefined;
    });
    // No creeping on the wing: trying gives a flier away.
    forbid('skill', (by, skill) => {
      if (skill !== 'Stealth' || !by.flying) return undefined;
      by.reveal();
      return 'You cannot use this ability while flying.'; // 1113415
    });

    provide('flying', {
      toggle,
      isFlying: (who: Being) => who.flying,
      takeOff,
      land,
      ground,
      status: () => ({
        flying: shard
          .players()
          .filter((who) => who.flying)
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            takingOff: takingOff.has(who.serial),
          })),
      }),
    } satisfies Flying);
  },
  {
    about:
      "A gargoyle's flight: taking off and landing, what it may cross and what it may not do in the air, and being knocked down.",
    since: 'sa',
  },
);
