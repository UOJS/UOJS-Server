import { system, type Being, type Stat } from '@uojs/server/scripting';
import { hideBuffs, type BuffIcons, type BuffKind } from './_buff-icons.ts';

/**
 * Things that are done to someone and last a while: raised and lowered
 * stats, poison, paralysis, and the protective spells. Magic causes most of
 * them today; they live apart from it because potions, weapons and creatures
 * cause them too.
 *
 * The numbers are the pre-AOS game's. None of this is saved: logging out
 * ends it, as it always has. Reading the scripts again ends it too, since
 * what was running then is taken down with the rest of this system.
 *
 * What the server keeps is only what is so and how the client is told: that
 * someone's Strength is lowered by five, that they are poisoned, that they
 * are held. When, by how much and for how long is all here, and it is
 * offered to the rest of the game under the name "afflictions": a Being's
 * poison, cure and paralyze are asked of this, and so are the spells.
 */
const STATS: readonly Stat[] = ['str', 'dex', 'int'];
/** From High Seas: the share of a player's Poisoning that is their chance, in per cent, to shrug off a poison. */
const NATURAL_POISON_RESISTANCE = 0.2;
/** Where a being's script data keeps the light Night Sight gave them. */
const NIGHT_SIGHT_LIGHT = 'nightSightLight';
/** The icons of what lowers stats, which lifting curses takes away, and with them those of what raises them, which death and leaving take too. */
const CURSE_ICONS: readonly BuffKind[] = ['clumsy', 'feeble mind', 'weaken', 'curse', 'mass curse'];
const STAT_ICONS: readonly BuffKind[] = [...CURSE_ICONS, 'agility', 'cunning', 'strength', 'bless'];

/**
 * From High Seas' Publish 71 (21 July 2011) Poisoning "grants a small
 * measure of resistance to being poisoned", which Publish 75 (26 March 2012)
 * made "20% of the player's poisoning skill": a player with 100 Poisoning
 * shrugs off one poison in five (1053092). Left out: the lesser resistance
 * a cure (not a potion) leaves for a while, whose numbers the notes do not
 * give.
 *
 * Poison by strength: damage is a share of current hit points within limits,
 * so many times, a few seconds apart, with the victim told every so many.
 * Before Age of Shadows it is ten times, and half the time a bite is as hard
 * as the last; from it on the shares are larger, the strongest go on longer,
 * and each bite is poison, which poison resistance reduces.
 */
interface PoisonStrength {
  min: number;
  max: number;
  share: number;
  first: number;
  every: number;
  ticks: number;
  tellEvery: number;
}
const POISONS: readonly PoisonStrength[] = [
  { min: 4, max: 26, share: 0.025, first: 3.5, every: 3, ticks: 10, tellEvery: 2 },
  { min: 5, max: 26, share: 0.03125, first: 3.5, every: 3, ticks: 10, tellEvery: 2 },
  { min: 6, max: 26, share: 0.0625, first: 3.5, every: 3, ticks: 10, tellEvery: 2 },
  { min: 7, max: 26, share: 0.125, first: 3.5, every: 4, ticks: 10, tellEvery: 2 },
  { min: 9, max: 26, share: 0.25, first: 3.5, every: 5, ticks: 10, tellEvery: 2 },
];
const AOS_POISONS: readonly PoisonStrength[] = [
  { min: 4, max: 16, share: 0.075, first: 3, every: 2.25, ticks: 10, tellEvery: 4 },
  { min: 8, max: 18, share: 0.1, first: 3, every: 3.25, ticks: 10, tellEvery: 3 },
  { min: 12, max: 20, share: 0.15, first: 3, every: 4.25, ticks: 10, tellEvery: 2 },
  { min: 16, max: 30, share: 0.3, first: 3, every: 5.25, ticks: 15, tellEvery: 2 },
  { min: 20, max: 50, share: 0.35, first: 3, every: 5.25, ticks: 20, tellEvery: 2 },
];
/** The client's words for each strength of poison, to the victim; the next number up is the same for onlookers. */
const CLILOC_POISONED = 1042857;
const CLILOC_POISON_GONE = 502136;
const CLILOC_PARALYZED = 502381;
const CLILOC_FREED = 502382;

/** What is running for one being: a way to call each thing off, by what it is. */
type Running = Map<string, () => void>;

export default system(
  'afflictions',
  ({ engine, shard, settings, provide, after, use, onHurt, onDeath, onWardSpent }) => {
    /** The strengths of poison in the shard's era. */
    const strengths = (): readonly PoisonStrength[] =>
      engine.era.atLeast('aos') ? AOS_POISONS : POISONS;
    const mine = settings({
      wardLockSeconds: {
        label: 'Wait before another protective spell will take',
        help: 'After Reactive Armor, Protection or Magic Reflection ends.',
        type: 'number',
        default: 60,
        min: 0,
        max: 3600,
        unit: 'seconds',
      },
    });

    /** The icons by the status bar, from Mondain's Legacy on (buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const running = new Map<number, Running>();
    /** How far each poisoning has got: how many times it has bitten, and how hard the last time; and its sort, if it has one. */
    const poisonings = new Map<
      number,
      { ticks: number; last: number; sort?: 'darkglow' | 'parasitic' }
    >();

    /** Starts something that ends later, in place of whatever was running under the same name for them. */
    const later = (who: Being, what: string, seconds: number, then: () => void): void => {
      let mine = running.get(who.serial);
      if (!mine) running.set(who.serial, (mine = new Map()));
      mine.get(what)?.();
      mine.set(what, after(seconds, then));
    };
    const callOff = (who: Being, what: string): void => {
      running.get(who.serial)?.get(what)?.();
      running.get(who.serial)?.delete(what);
    };

    // ---- stats ----------------------------------------------------------------

    /**
     * What lowers stats apart from the curse spells, by its name (a bard's
     * discord before Age of Shadows): it stands beside a curse rather than
     * in its place, so a curse neither replaces it nor is weakened by it, and
     * lifting curses leaves it. It is held in the same lowered slot, which is
     * the curses' share plus these.
     */
    const lowerings = new Map<number, Map<string, Partial<Record<Stat, number>>>>();
    const loweredBy = (who: Being, stat: Stat): number => {
      let sum = 0;
      for (const offsets of lowerings.get(who.serial)?.values() ?? []) sum += offsets[stat] ?? 0;
      return sum;
    };
    /** The curse spells' own share of how far a stat is lowered (a negative number). */
    const cursedBy = (who: Being, stat: Stat): number =>
      who.statMod(stat, 'curse') - loweredBy(who, stat);

    /** Lowers someone's stats under a name, beside any curse, or with no offsets lifts what that name lowered. */
    function lower(
      who: Being,
      name: string,
      offsets: Readonly<Partial<Record<Stat, number>>> | undefined,
    ): void {
      const spells = Object.fromEntries(STATS.map((stat) => [stat, cursedBy(who, stat)]));
      let mine = lowerings.get(who.serial);
      if (offsets) {
        if (!mine) lowerings.set(who.serial, (mine = new Map()));
        mine.set(name, { ...offsets });
      } else {
        mine?.delete(name);
        if (mine?.size === 0) lowerings.delete(who.serial);
      }
      for (const stat of STATS) who.setStatMod(stat, 'curse', spells[stat]! + loweredBy(who, stat));
      if (!who.gone) who.recomputeStats();
    }

    function setMod(
      who: Being,
      stat: Stat,
      kind: 'buff' | 'curse',
      offset: number,
      seconds: number,
    ): void {
      const beside = (): number => (kind === 'curse' ? loweredBy(who, stat) : 0);
      who.setStatMod(stat, kind, offset + beside());
      later(who, `${stat}:${kind}`, seconds, () => {
        who.setStatMod(stat, kind, beside());
        if (!who.gone) who.recomputeStats();
      });
    }

    /**
     * Raises stats for a while. A weaker blessing does not replace a stronger
     * one: it returns false and nothing changes. An equal or stronger one takes
     * its place and starts its time again.
     */
    function bless(
      who: Being,
      stats: readonly Stat[],
      offsets: number | Readonly<Partial<Record<Stat, number>>>,
      seconds: number,
    ): boolean {
      const by = (stat: Stat): number =>
        typeof offsets === 'number' ? offsets : (offsets[stat] ?? 0);
      if (stats.every((stat) => by(stat) <= 0 || who.statMod(stat, 'buff') > by(stat)))
        return false;
      for (const stat of stats)
        if (by(stat) > 0 && by(stat) >= who.statMod(stat, 'buff'))
          setMod(who, stat, 'buff', by(stat), seconds);
      who.recomputeStats();
      return true;
    }

    /** Lowers stats for a while, by the same rule: a weaker curse does nothing to one already cursed worse. */
    function curse(
      who: Being,
      stats: readonly Stat[],
      offsets: number | Readonly<Partial<Record<Stat, number>>>,
      seconds: number,
    ): boolean {
      const by = (stat: Stat): number =>
        typeof offsets === 'number' ? offsets : (offsets[stat] ?? 0);
      if (stats.every((stat) => by(stat) <= 0 || -cursedBy(who, stat) > by(stat))) return false;
      for (const stat of stats)
        if (by(stat) > 0 && by(stat) >= -cursedBy(who, stat))
          setMod(who, stat, 'curse', -by(stat), seconds);
      who.recomputeStats();
      return true;
    }

    /** Takes off whatever has lowered someone's stats, leaving what has raised them. False if nothing had. */
    function liftCurses(who: Being): boolean {
      let cursed = false;
      for (const stat of STATS) {
        if (cursedBy(who, stat) === 0) continue;
        callOff(who, `${stat}:curse`);
        who.setStatMod(stat, 'curse', loweredBy(who, stat));
        cursed = true;
      }
      if (cursed) who.recomputeStats();
      icons()?.hide(who, ...CURSE_ICONS);
      return cursed;
    }

    // ---- paralysis ------------------------------------------------------------

    /** Holds someone where they stand. Someone already held is not held longer. */
    function paralyze(who: Being, seconds: number): void {
      if (who.paralyzed || who.dead) return;
      who.tellCliloc(CLILOC_PARALYZED);
      who.setParalyzed(true);
      icons()?.show(who, 'paralyze', { seconds });
      later(who, 'paralysis', seconds, () => free(who));
    }

    function free(who: Being): void {
      if (!who.paralyzed) return;
      // Stunned, or held where they stand by staff or a script, is not paralysed: that is not ended here.
      if (who.frozen && !running.get(who.serial)?.has('paralysis')) return;
      callOff(who, 'paralysis');
      icons()?.hide(who, 'paralyze');
      who.tellCliloc(CLILOC_FREED);
      who.setParalyzed(false);
    }

    // ---- poison ---------------------------------------------------------------

    function sayPoisoned(who: Being): void {
      const level = who.poisonLevel;
      if (level === undefined) return;
      who.tellCliloc(CLILOC_POISONED + level * 2, who, { hue: 0x21 });
      for (const onlooker of who.watchers())
        if (!onlooker.is(who))
          onlooker.tellCliloc(CLILOC_POISONED + 1 + level * 2, who, { hue: 0x21, args: who.name });
    }

    /**
     * Poisons someone at a strength from 0 (lesser) to 4 (lethal). A weaker
     * poison does nothing to one poisoned as badly or worse. Of Mondain's
     * Legacy's two sorts (`sort`), each bite of darkglow is a tenth harder
     * while its poisoner is more than a pace from them, and each of parasitic
     * heals its poisoner within a pace by as much.
     */
    function poison(
      who: Being,
      level: number,
      by: Being | undefined,
      sort?: 'darkglow' | 'parasitic',
    ): boolean {
      if (who.dead || who.invulnerable) return false;
      // The young cannot be poisoned (game/social/young.ts).
      if (use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who)) {
        who.tellCliloc(502808); // You would have been poisoned, were you not new to the land of Britannia. Be careful in the future.
        return false;
      }
      // A mystic in Stone Form is not poisoned at all, from Stygian Abyss on (game/magic/mysticism.ts).
      if (use<{ poisonImmune(who: Being): boolean }>('mysticism')?.poisonImmune(who)) return false;
      // Under a bard's Resilience, from Stygian Abyss, a poison may not take hold (game/skills/masteries.ts).
      if (use<{ shrugsPoison(who: Being): boolean }>('masteries')?.shrugsPoison(who)) return false;
      // A necromancer's Evil Omen makes a poison a level stronger.
      level =
        use<{ poisonLevel(who: Being, level: number): number }>('necromancy')?.poisonLevel(
          who,
          level,
        ) ?? level;
      // From Time of Legends a poisoner's Tolerance weakens a poison as it takes hold, for stamina (game/skills/mastery-abilities.ts).
      const tolerated =
        use<{ tolerate(who: Being, level: number): number }>('masteries')?.tolerate(who, level) ??
        level;
      if (tolerated < 0) return false;
      level = tolerated;
      // Some creatures have poison of their own in them, and nothing weaker than it does them any harm.
      const immune = who.natural?.poisonImmune;
      if (immune !== undefined && level <= immune) return false;
      // And some of a kind by what they are, where others of it are not: the Barrab of Eodon's tribes, to deadly (game/features/valley-of-eodon/tribes.ts).
      const own = use<{ poisonImmune(who: Being): number | undefined }>(
        'eodon-tribes',
      )?.poisonImmune(who);
      if (own !== undefined && level <= own) return false;
      if (who.poisonLevel !== undefined && who.poisonLevel >= level) return false;
      // From High Seas (Publishes 71 and 75) a player's Poisoning is a resistance of its own: a fifth of it, as a chance in a hundred.
      if (
        engine.era.atLeast('hs') &&
        who.isPlayer &&
        Math.random() * 100 < who.skill('Poisoning') * NATURAL_POISON_RESISTANCE
      ) {
        who.tellCliloc(1053092); // * You feel yourself resisting the effects of the poison *
        return false;
      }
      const strength = Math.min(POISONS.length - 1, Math.max(0, level));
      poisonings.set(who.serial, {
        ticks: 0,
        last: 0,
        ...(sort && engine.era.atLeast('ml') ? { sort } : {}),
      });
      const poisoner = by?.serial;
      who.setPoison(strength, by);
      if (who.isPlayer)
        engine.announce('player.poisoned', {
          ...engine.describe(who),
          level: strength,
          by: by ? engine.describe(by) : null,
        });
      sayPoisoned(who);
      // Its icon says how hard it bites now, how often, and how long it has to run.
      const kind = strengths()[strength];
      if (kind)
        icons()?.show(who, 'poison', {
          seconds: Math.trunc((kind.ticks + 1) * kind.every),
          args: [
            Math.min(kind.max, Math.max(kind.min, 1 + Math.floor(who.hits * kind.share))),
            Math.trunc(kind.every),
          ],
        });
      later(who, 'poison', kind?.first ?? 3.5, () => bite(who, poisoner));
      return true;
    }

    /** Ends a poisoning. `by` is who cured it, when someone did: a poison that merely runs its course is not a cure. */
    function cure(who: Being, by?: Being | 'staff'): boolean {
      if (who.poisonLevel === undefined) return false;
      if (by && who.isPlayer)
        engine.announce('player.cured', {
          ...engine.describe(who),
          by: by === 'staff' ? null : engine.describe(by),
        });
      callOff(who, 'poison');
      poisonings.delete(who.serial);
      who.setPoison(undefined);
      icons()?.hide(who, 'poison');
      return true;
    }

    function bite(who: Being, poisoner: number | undefined): void {
      const state = poisonings.get(who.serial);
      const level = who.poisonLevel;
      if (!state || level === undefined || who.dead) return void cure(who);
      const kind = strengths()[level] ?? strengths()[0];
      if (!kind) return;
      // A vampire shrugs off any poison short of lethal.
      if (
        use<{ shrugsPoison(who: Being, level: number): boolean }>('necromancy')?.shrugsPoison(
          who,
          level,
        )
      )
        return void cure(who);
      // So does a ninja in the unicorn's form, whatever the poison (moves.ts).
      if (use<{ shrugsPoison?(who: Being): boolean }>('moves')?.shrugsPoison?.(who))
        return void cure(who);
      // So does one who has eaten an orange petal (game/features/plants/index.ts).
      if (
        use<{ resistsPoison(who: Being, level: number): boolean }>('plants')?.resistsPoison(
          who,
          level,
        )
      )
        return void cure(who);
      if (state.ticks++ >= kind.ticks) {
        who.tellCliloc(CLILOC_POISON_GONE);
        return void cure(who);
      }
      const ofAos = engine.era.atLeast('aos');
      // It takes its share of what life is left; before Age of Shadows, half the time it bites as hard as last time instead.
      const fresh = Math.min(kind.max, Math.max(kind.min, 1 + Math.floor(who.hits * kind.share)));
      state.last = !ofAos && state.last !== 0 && Math.random() < 0.5 ? state.last : fresh;
      const by = poisoner === undefined ? undefined : shard.being(poisoner);
      // Darkglow bites harder at a distance; parasitic feeds its poisoner close by.
      const near =
        by !== undefined && !by.is(who) && !by.gone && by.map === who.map
          ? by.distanceTo(who) <= 1
          : undefined;
      if (state.sort === 'darkglow' && near === false) {
        by?.tellCliloc(1072850); // Darkglow poison increases your damage!
        state.last = Math.floor(state.last * 1.1);
      }
      if (state.sort === 'parasitic' && near === true && by && !by.dead) {
        const healed = Math.min(by.hitsMax - by.hits, state.last);
        if (healed > 0) {
          by.tellCliloc(1060203, undefined, { args: String(healed) }); // You have had ~1_HEALED_AMOUNT~ hit points of damage healed.
          by.heal(healed);
        }
      }
      const fight = ofAos
        ? use<{
            harm(target: Being, amount: number, kinds: { poison: number }, from?: Being): void;
          }>('combat')
        : undefined;
      // An honoured target's harm from poison counts as such for its honourer (game/social/virtues.ts).
      use<{ targetPoisoned(target: Being): void }>('honor')?.targetPoisoned(who);
      if (fight) fight.harm(who, state.last, { poison: 100 }, by);
      else who.damage(state.last, by);
      who.reveal();
      if (who.dead || who.poisonLevel === undefined) return;
      if (state.ticks % kind.tellEvery === 0) sayPoisoned(who);
      later(who, 'poison', kind.every, () => bite(who, poisoner));
    }

    // ---- protective spells ----------------------------------------------------

    /** Why a protective spell cannot be put on someone now, if it cannot: one is on them, or one has only just ended. */
    function wardProblem(who: Being): string | undefined {
      const wards = who.wards;
      if (wards.reactiveArmour > 0 || wards.magicReflect > 0 || wards.protection > 0)
        return 'This spell is already in effect.';
      if (engine.now() < wards.lockedUntil) return 'The spell will not adhere to you at this time.';
      return undefined;
    }

    /** A protective spell has run out or been used up. */
    function wardEnded(who: Being): void {
      who.setWard('reactiveArmour', 0);
      who.setWard('magicReflect', 0);
      who.setWard('protection', 0);
      callOff(who, 'protection');
      who.setWard('lockedUntil', engine.now() + mine.wardLockSeconds);
    }

    /** Protection: a chance not to lose a spell to a blow, for a while. */
    function protect(who: Being, chance: number, seconds: number): void {
      who.setWard('protection', chance);
      later(who, 'protection', seconds, () => wardEnded(who));
    }

    /** Arch Protection: a bonus to armour for a while. False if they already have one. */
    function armour(who: Being, bonus: number, seconds: number): boolean {
      if (who.wards.armourBonus > 0) return false;
      who.setWard('armourBonus', bonus);
      later(who, 'armour', seconds, () => who.setWard('armourBonus', 0));
      return true;
    }

    /**
     * Night Sight: they see in the dark at `light` for a while; false if they already do. The light
     * it gave is kept with them (their script data, which outlasts the scripts being read again) so
     * that whichever way it ends, it takes back only its own light, never one set since.
     */
    function nightSight(who: Being, seconds: number, light: number): boolean {
      if (who.wards.nightSight) return false;
      who.setNightSight(true);
      who.data[NIGHT_SIGHT_LIGHT] = light;
      who.setLight(light);
      icons()?.show(who, 'night sight', { seconds });
      later(who, 'light', seconds, () => {
        who.setNightSight(false);
        icons()?.hide(who, 'night sight');
        endNightSightLight(who);
      });
      return true;
    }

    /** Dark again as Night Sight ends, unless something else has set their light since. */
    function endNightSightLight(who: Being): void {
      const gave = who.data[NIGHT_SIGHT_LIGHT];
      delete who.data[NIGHT_SIGHT_LIGHT];
      if (gave !== undefined && !who.gone && who.lightLevel === gave) who.setLight(0);
    }

    /** Everything ends when someone dies or leaves. */
    function clear(who: Being): void {
      for (const stop of running.get(who.serial)?.values() ?? []) stop();
      running.delete(who.serial);
      poisonings.delete(who.serial);
      lowerings.delete(who.serial);
      const wasPoisoned = who.poisonLevel !== undefined;
      const wasHeld = who.paralyzed;
      for (const stat of STATS) {
        who.setStatMod(stat, 'buff', 0);
        who.setStatMod(stat, 'curse', 0);
      }
      for (const ward of ['reactiveArmour', 'magicReflect', 'protection'] as const)
        who.setWard(ward, 0);
      who.setNightSight(false);
      // The light Night Sight gave them goes with it, as when it wears off.
      endNightSightLight(who);
      // Their icons go with it: through the icons themselves, since this is also done as the scripts are read again.
      hideBuffs(who, ...STAT_ICONS, 'poison', 'paralyze', 'night sight');
      if (who.gone) {
        // Nobody is left to tell: what is so is put right, and that is all.
        if (wasPoisoned) who.setPoison(undefined);
        if (wasHeld) who.setParalyzed(false);
        who.setWard('armourBonus', 0);
        return;
      }
      who.setWard('armourBonus', 0);
      who.recomputeStats();
      if (wasPoisoned) who.setPoison(undefined);
      if (wasHeld) who.setParalyzed(false);
    }

    // Being hurt wakes the paralysed; death ends everything; a ward used up is a ward ended.
    onHurt((who) => free(who));
    onDeath((victim) => clear(victim));
    onWardSpent((who) => wardEnded(who));

    // Whatever was on anyone when the scripts were last read was being timed by what has been taken down: it ends here.
    for (const who of shard.everyone()) {
      const wards = who.wards;
      const marked =
        who.poisonLevel !== undefined ||
        who.paralyzed ||
        wards.reactiveArmour + wards.magicReflect + wards.protection + wards.armourBonus > 0 ||
        wards.nightSight ||
        STATS.some((stat) => who.statMod(stat, 'buff') !== 0 || who.statMod(stat, 'curse') !== 0);
      if (marked) clear(who);
    }

    provide('afflictions', {
      recompute: (who: Being) => who.recomputeStats(),
      bless,
      curse,
      liftCurses,
      lower,
      paralyze,
      free,
      poison,
      cure,
      wardProblem,
      wardEnded,
      protect,
      armour,
      nightSight,
      clear,
    });
  },
  'What is done to someone and lasts a while: poison, paralysis, raised and lowered stats, and the protective spells.',
);
