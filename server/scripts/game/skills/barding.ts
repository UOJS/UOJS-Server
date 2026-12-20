import { system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import {
  AREA_PEACE_IMMUNE,
  BARD_IMMUNE,
  BARD_IMMUNE_BEFORE_AOS,
  BARD_IMMUNE_BEFORE_SE,
  UNCALMABLE,
  UNPROVOKABLE,
} from './_barding.ts';
import { opposes, slays } from '../items/_slayers.ts';

/**
 * The bard's skills before Samurai Empire: instruments, Peacemaking,
 * Provocation and Discordance.
 *
 * An instrument (a lap harp, a standing harp, a lute, drums or a tambourine)
 * is played by using it: well or badly by Musicianship, which every use of a
 * bard's skill also needs. The instrument a bard last used is the one they
 * play; with none, they are asked which. Each has 350 to 450 uses, twice as
 * many when exceptional. One that replenishes (the Flute of Renewal, a
 * treasure of Tokuno) gets a use back every five minutes, up to its most;
 * the Dread Flute (the Dread Horn's, features/peerless/items-artifacts.ts), an
 * instrument of its own look and a harp's sounds, every fifteen, up to 700.
 *
 * A creature may play too, at whom it fights (`perform`): Travesty in the
 * shape of a bard (creatures/named/travesty.ts).
 *
 * A creature's difficulty is by its hit points, stamina, mana and skills, a
 * hundred more for casting, breathing fire or shrugging off poison, and more
 * for poisonous blows; a paragon's is greater. An exceptional instrument
 * makes it five easier, and one that slays its kind ten (ten harder against
 * its opposites); Musicianship above a hundred makes it easier still.
 *
 * - Peacemaking: played at oneself, everyone within reach (8 tiles, and one
 *   more for each fifteen points) stops fighting for a moment; at one
 *   creature, it is calmed for ten seconds to two minutes, by how easy it
 *   was, and does not fight unless hurt out of it.
 * - Provocation: one creature is set upon another within reach of each
 *   other, for half a minute; harming them is the bard's doing.
 * - Discordance: a creature is weakened while the bard stays within reach:
 *   before Age of Shadows its strength, dexterity, intelligence and skills
 *   by a fifth of the bard's Discordance in percent; from Age of Shadows on
 *   its resistances and skills by a quarter (at most 28 percent). From
 *   Endless Journey a bard may discord a player too, one at a time
 *   (Publish 103: "This rework only allows Bards to remove all item skill
 *   bonuses from a target player"): what the player wears adds nothing to
 *   their skills for five seconds, eight from a bard on the Discordance
 *   mastery (Publish 108's "5 seconds or 8 seconds if the Bard is Focused
 *   Spec", which were four and six at 103), ended sooner by either's death
 *   or hiding, or the bard out of reach (1072061, 1072064 to the player).
 *
 * From Samurai Empire on: no creature is harder than 160; Discordance does half as much to one that hard;
 * and some that were deaf to bards may be played to, but not provoked, nor
 * calmed with the rest about (_barding.ts).
 *
 * From Stygian Abyss (Publish 67, 4 August 2010) a bard's wait of ten
 * seconds after a skill is eight; and a bard on a mastery (masteries.ts) is
 * five in a hundred likelier to succeed at each of the three skills, ten at
 * the mastery's own (twice as much under the Virtuoso's bonus), and waits a
 * second less after each, two after the mastery's own. What a bard discords,
 * calms or sets upon another is told to the masteries' quests; the battle
 * rouser's (rabbits set upon a wandering healer) harms nobody's name.
 *
 * Some creatures are deaf to bards (_barding.ts). Offered as "barding".
 */

/** What the masteries system offers the bard's skills. */
interface MasteryShare {
  bardBonus(who: Being, skill: string): { chance: number; seconds: number };
  played(
    by: Being,
    skill: 'Discordance' | 'Peacemaking' | 'Provocation',
    target: Being,
    upon?: Being,
  ): void;
  questProvoke(by: Being, creature: Being, upon: Being): boolean;
}

/** The instruments, by graphic: the sounds each makes played well and badly. */
const INSTRUMENTS: ReadonlyMap<number, readonly [well: number, badly: number]> = new Map([
  [0x0eb2, [0x45, 0x46]], // lap harp
  [0x0eb1, [0x43, 0x44]], // standing harp
  [0x0eb3, [0x4c, 0x4d]], // lute
  [0x0eb4, [0x4c, 0x4d]], // lute, the other way
  [0x0e9c, [0x38, 0x39]], // drums
  [0x0e9d, [0x52, 0x53]], // tambourine
  [0x0e9e, [0x52, 0x53]], // tambourine with tassels
  [0x2805, [0x504, 0x503]], // bamboo flute, from Samurai Empire on
  [0x403b, [0x392, 0x44]], // aud-char, from Stygian Abyss on
]);
const random = (n: number): number => Math.floor(Math.random() * n);
/** How often an instrument that replenishes gets a use back (once in five minutes). */
const REPLENISH_MS = 5 * 60_000;
/** From Endless Journey, how long a player's discord lasts: five seconds, eight from a bard on the Discordance mastery (Publish 108). */
const PVP_DISCORD_SECONDS = { plain: 5, focused: 8 } as const;
const bare = (kind: string | undefined): string => (kind ?? '').replace(/ /g, '');

export interface Barding {
  isInstrument(thing: Thing): boolean;
  play(instrument: Thing, by: Being): void;
  /** The instrument a bard last played, if it is still in their pack. */
  instrumentOf(by: Being): Thing | undefined;
  /** The instrument a bard last played, or one they are asked to pick. */
  pickInstrument(by: Being, then: (instrument: Thing) => void): void;
  /** Its sound played well or badly, and a use of it worn away. */
  playWell(instrument: Thing, by: Being): void;
  playBadly(instrument: Thing, by: Being): void;
  consumeUse(instrument: Thing, by: Being): void;
  peacemaking(by: Being): void;
  provocation(by: Being): void;
  discordance(by: Being): void;
  /** A song of discord at someone with the instrument last played, as the skill's cursor answered would: false if no such instrument is in the pack. */
  discordAt(by: Being, target: Being): boolean;
  /** How hard a creature is for a bard, before the instrument's say. */
  difficulty(target: Being): number;
  /** Whether a creature is calmed now. */
  pacified(target: Being): boolean;
  /** Whether someone is in discord now. */
  inDiscord(target: Being): boolean;
  /** From Endless Journey: whether a player's things add nothing to their skills now, under a bard's Discordance. */
  silencesGear(who: Being): boolean;
  /**
   * A creature playing as a bard does, at whom it fights: discord, calm, or
   * (at a creature) set it upon another near it. Whether it tried at all.
   */
  perform(
    bard: Being,
    skill: 'discordance' | 'peacemaking' | 'provocation',
    target: Being,
  ): boolean;
}

/** Stats lowered under a name, beside the curse spells (combat/afflictions.ts). */
interface Lowerer {
  lower(
    who: Being,
    name: string,
    offsets: Readonly<Partial<Record<'str' | 'dex' | 'int', number>>> | undefined,
  ): void;
}

export default system(
  'barding',
  ({ engine, shard, provide, use, every, forbid, onHurt }) => {
    const mastery = (): MasteryShare | undefined => use<MasteryShare>('masteries');
    /** What lowers stats beside the curse spells (combat/afflictions.ts). */
    const lowerer = (): Lowerer | undefined => use<Lowerer>('afflictions');
    /** A bard's wait after a skill: from Stygian Abyss ten seconds are eight; a mastery takes its seconds off. */
    const wait = (by: Being, skill: string, seconds: number): void => {
      let left = seconds === 10 && engine.era.atLeast('sa') ? 8 : seconds;
      left -= mastery()?.bardBonus(by, skill).seconds ?? 0;
      by.waitBeforeSkill(Math.max(1, left));
    };
    /** The sounds an instrument makes played well and badly: its look's, or its own (the Dread Flute's). */
    const soundsOf = (thing: Thing): readonly [number, number] | undefined => {
      const own = thing.data['instrumentSounds'];
      if (Array.isArray(own) && typeof own[0] === 'number' && typeof own[1] === 'number')
        return [own[0], own[1]];
      return INSTRUMENTS.get(thing.graphic);
    };
    const isInstrument = (thing: Thing): boolean => soundsOf(thing) !== undefined;
    const usesOf = (instrument: Thing): number => {
      replenish(instrument);
      const left = instrument.data['uses'];
      if (typeof left === 'number') return left;
      const start = 350 + random(101);
      return instrument.data['quality'] === 'exceptional' ? start * 2 : start;
    };
    /** One that gets its uses back (the Flute of Renewal, game/features/treasures-of-tokuno/index.ts) has one more for every five minutes since it last did, up to its most. */
    function replenish(instrument: Thing): void {
      const since = instrument.data['replenishedAt'];
      const left = instrument.data['uses'];
      const most = Number(instrument.data['maxUses'] ?? 0);
      if (typeof since !== 'number' || typeof left !== 'number' || left >= most) return;
      const every = Number(instrument.data['replenishMinutes'] ?? 0) * 60_000 || REPLENISH_MS;
      const gained = Math.floor((Date.now() - since) / every);
      if (gained <= 0) return;
      instrument.set('uses', Math.min(most, left + gained));
      instrument.set('replenishedAt', Date.now());
    }
    function consumeUse(instrument: Thing, by: Being): void {
      const left = usesOf(instrument) - 1;
      if (left > 0) return instrument.set('uses', left);
      by.tellCliloc(502079); // The instrument played its last tune.
      instrument.remove();
    }
    const playWell = (instrument: Thing, by: Being): void =>
      by.sound(soundsOf(instrument)?.[0] ?? 0x45);
    const playBadly = (instrument: Thing, by: Being): void =>
      by.sound(soundsOf(instrument)?.[1] ?? 0x46);

    /** Musicianship: tried (and learned) on every play; played well as often as it is a hundred. */
    function musicianship(by: Being): boolean {
      by.checkSkill('Musicianship', by.skill('Musicianship') / 120);
      return by.skill('Musicianship') / 100 > Math.random();
    }

    function play(instrument: Thing, by: Being): void {
      const at = instrument.holder ?? instrument.spot;
      if (!at || by.distanceTo(at) > 1) return by.tellCliloc(500446); // That is too far away.
      if (engine.now() < Number(by.data['playedAt'] ?? 0) + 1) return by.tellCliloc(500119); // You must wait to perform another action
      by.data['playedAt'] = engine.now();
      by.data['instrument'] = instrument.serial;
      if (musicianship(by)) playWell(instrument, by);
      else playBadly(instrument, by);
    }

    /** The instrument a bard last played, if still in their pack. */
    function instrumentOf(by: Being): Thing | undefined {
      const last = shard.thing(Number(by.data['instrument'] ?? 0));
      return last && by.pack && last.isWithin(by.pack) && isInstrument(last) ? last : undefined;
    }
    /** The instrument a bard last played, if still in their pack, or one they are asked to pick. */
    function pickInstrument(by: Being, then: (instrument: Thing) => void): void {
      const last = instrumentOf(by);
      if (last) return then(last);
      by.tellCliloc(500617); // What instrument shall you play?
      by.pickThen(
        (picked) => {
          const thing = picked?.thing;
          if (!thing || !isInstrument(thing)) return by.tellCliloc(500619); // That is not a musical instrument.
          if (!by.pack || !thing.isWithin(by.pack)) return by.tellCliloc(1062488); // The instrument you are trying to play is no longer in your backpack!
          by.data['instrument'] = thing.serial;
          then(thing);
        },
        undefined,
        { ground: false },
      );
    }
    const inPack = (instrument: Thing, by: Being): boolean =>
      instrument.exists && by.pack !== undefined && instrument.isWithin(by.pack);

    // ---- difficulty -------------------------------------------------------------------

    function difficulty(target: Being): number {
      const nature = target.natural;
      let value = target.hitsMax * 1.6 + target.stamMax + target.manaMax;
      // Every point it has learnt of every skill counts for one.
      value += engine.skillNames().reduce((sum, name) => sum + target.baseSkill(name), 0);
      const abilities = nature?.abilities ?? [];
      if (abilities.includes('casts spells') && target.skill('Magery') > 5) value += 100;
      if (abilities.includes('fire breath')) value += 100;
      if (nature?.poisonImmune !== undefined) value += 100;
      if (bare(target.kind) === 'vampirebat') value += 100;
      // The poison its blows carry, told from 1 (lesser) to 5 (lethal): twenty for each step, lesser's too.
      if (nature?.poisonLevel !== undefined) value += nature.poisonLevel * 20;
      if (value > 700) value = 700 + Math.trunc((value - 700) * (3 / 11));
      value /= 10;
      // A paragon (game/creatures/paragons.ts) is harder.
      if (target.data['paragon'] === true) value += 40;
      // From Samurai Empire on, never harder than 160.
      if (engine.era.atLeast('se')) value = Math.min(160, value);
      return value;
    }

    /** As hard as the creature is with this instrument in these hands. */
    function difficultyWith(instrument: Thing, target: Being, by: Being): number {
      let value = difficulty(target);
      if (instrument.data['quality'] === 'exceptional') value -= 5;
      for (const key of ['slayer', 'slayer2']) {
        const name = instrument.data[key];
        if (typeof name !== 'string') continue;
        if (slays(name, bare(target.kind), (era) => engine.era.atLeast(era))) value -= 10;
        else if (opposes(name, bare(target.kind), (era) => engine.era.atLeast(era))) value += 10;
      }
      // From Endless Journey, Forsaken Foes' Tincture of Silver plays the Soulbound as a slayer does (game/features/forsaken-foes/index.ts).
      if (
        use<{ slays(thing: Thing | undefined, target: Being): boolean }>('forsaken-foes')?.slays(
          instrument,
          target,
        )
      )
        value -= 10;
      const music = by.skill('Musicianship');
      if (music > 100) value -= (music - 100) * 0.5;
      return value;
    }
    /** A skill check whose chance runs from nothing at `low` to certain at `high`, and a mastery's share added; on `about`, the one played to. */
    const between = (by: Being, skill: string, low: number, high: number, about?: Being): boolean =>
      by.checkSkill(
        skill,
        Math.min(
          1,
          Math.max(0, (by.skill(skill) - low) / (high - low)) +
            (by.isPlayer ? (mastery()?.bardBonus(by, skill).chance ?? 0) : 0),
        ),
        about,
      );

    /** Deaf to every bard's skill: by kind and era, the Kotl automatons of every metal, and a clockwork scorpion that is someone's pet. */
    const deaf = (who: Being): boolean =>
      !who.isPlayer &&
      (BARD_IMMUNE.has(bare(who.kind)) ||
        bare(who.kind).endsWith('kotlautomaton') ||
        (bare(who.kind) === 'clockworkscorpion' && who.masterSerial !== undefined) ||
        (!engine.era.atLeast('aos') && BARD_IMMUNE_BEFORE_AOS.has(bare(who.kind))) ||
        (!engine.era.atLeast('se') && BARD_IMMUNE_BEFORE_SE.has(bare(who.kind))));
    /** Those that were deaf to bards before Samurai Empire, from it on: neither provoked nor calmed with the rest about. */
    const onceDeaf = (who: Being): boolean =>
      engine.era.atLeast('se') && BARD_IMMUNE_BEFORE_SE.has(bare(who.kind));
    const mayHarm = (by: Being, target: Being): boolean =>
      engine.forbidden('harm', by, target) === undefined;
    const reach = (by: Being, skill: string): number => 8 + Math.trunc(by.skill(skill) / 15);
    /**
     * A bard's cursor reaches as far as their song, and not through walls:
     * true when the one picked may be played at, else the bard is told why
     * ("That is too far away." or "Target cannot be seen.").
     */
    const inReach = (by: Being, target: Being, skill: string): boolean => {
      if (target.is(by)) return true;
      if (target.map !== by.map || by.distanceTo(target) > reach(by, skill)) {
        by.tellCliloc(500446); // That is too far away.
        return false;
      }
      if (!by.lineTo(target)) {
        by.tellCliloc(500237); // Target cannot be seen.
        return false;
      }
      return true;
    };

    // ---- Peacemaking ------------------------------------------------------------------

    /** Who is calmed until when, by the game's clock. */
    const calmed = new Map<number, number>();
    const pacified = (who: Being): boolean => (calmed.get(who.serial) ?? 0) > engine.now();
    // A calmed creature does not fight.
    forbid('harm', (by) => (pacified(by) ? 'It is too calm to fight.' : undefined));
    // Hurt hard enough, a calmed creature comes out of it: one time in a thousand for each point lost from its whole.
    onHurt((who) => {
      if (pacified(who) && (who.hitsMax - who.hits) * 0.001 > Math.random())
        calmed.delete(who.serial);
    });

    function peacemaking(by: Being): void {
      by.reveal();
      pickInstrument(by, (instrument) => {
        by.tellCliloc(1049525); // Whom do you wish to calm?
        by.pickThen(
          (picked) => {
            by.reveal();
            const target = picked?.being;
            if (!target) return by.tellCliloc(1049528); // You cannot calm that!
            if (!inReach(by, target, 'Peacemaking')) return;
            if (!inPack(instrument, by)) return by.tellCliloc(1062488);
            if (target.is(by)) return calmAll(by, instrument);
            if (!mayHarm(by, target)) return by.tellCliloc(1049528);
            if (!target.isPlayer && (UNCALMABLE.has(bare(target.kind)) || deaf(target)))
              return by.tellCliloc(1049526); // You have no chance of calming that creature.
            if (pacified(target)) return by.tellCliloc(1049527); // That creature is already being calmed.
            if (by.isPlayer && !musicianship(by)) {
              by.tellCliloc(500612); // You play poorly, and there is no effect.
              playBadly(instrument, by);
              consumeUse(instrument, by);
              return wait(by, 'Peacemaking', 5);
            }
            const diff = difficultyWith(instrument, target, by) - 10;
            if (!between(by, 'Peacemaking', diff - 25, diff + 25, target)) {
              by.tellCliloc(1049531); // You attempt to calm your target, but fail.
              playBadly(instrument, by);
              consumeUse(instrument, by);
              return wait(by, 'Peacemaking', 10);
            }
            playWell(instrument, by);
            consumeUse(instrument, by);
            wait(by, 'Peacemaking', 5);
            by.tellCliloc(1049532); // You play hypnotic music, calming your target.
            (target as Creature).stopFighting?.();
            target.setWarMode(false);
            if (target.isPlayer) return target.tellCliloc(500616); // You hear lovely music, and forget to continue battling!
            calm(target, engine.now() + Math.min(120, Math.max(10, 100 - diff / 1.5)));
            mastery()?.played(by, 'Peacemaking', target);
          },
          undefined,
          { ground: false },
        );
      });
    }

    /** Played at oneself: everyone within reach stops fighting for a moment. */
    function calmAll(by: Being, instrument: Thing): void {
      if (by.isPlayer && !musicianship(by)) {
        by.tellCliloc(500612);
        playBadly(instrument, by);
        consumeUse(instrument, by);
        return wait(by, 'Peacemaking', 10);
      }
      if (!by.checkSkill('Peacemaking', by.skill('Peacemaking') / 120)) {
        by.tellCliloc(500613); // You attempt to calm everyone, but fail.
        playBadly(instrument, by);
        consumeUse(instrument, by);
        return wait(by, 'Peacemaking', 10);
      }
      wait(by, 'Peacemaking', 5);
      playWell(instrument, by);
      consumeUse(instrument, by);
      let any = false;
      for (const who of by.nearby(reach(by, 'Peacemaking'))) {
        if (
          who.is(by) ||
          !mayHarm(by, who) ||
          (!who.isPlayer &&
            (UNCALMABLE.has(bare(who.kind)) ||
              AREA_PEACE_IMMUNE.has(bare(who.kind)) ||
              onceDeaf(who) ||
              deaf(who)))
        )
          continue;
        any = true;
        if (who.isPlayer) who.tellCliloc(500616);
        (who as Creature).stopFighting?.();
        who.setWarMode(false);
        if (!who.isPlayer && !pacified(who)) calm(who, engine.now() + 1);
      }
      by.tellCliloc(any ? 500615 : 1049648); // You play your hypnotic music, stopping the battle. / …nothing in range for you to calm.
    }

    // ---- Provocation ------------------------------------------------------------------

    function provocation(by: Being): void {
      by.reveal();
      pickInstrument(by, (instrument) => {
        by.tellCliloc(501587); // Whom do you wish to incite?
        by.pickThen(
          (first) => {
            by.reveal();
            const creature = first?.being as Creature | undefined;
            if (!creature || creature.isPlayer || !mayHarm(by, creature))
              return by.tellCliloc(501589); // You can't incite that!
            if (!inReach(by, creature, 'Provocation')) return;
            if (!inPack(instrument, by)) return by.tellCliloc(1062488);
            if (creature.master) return by.tellCliloc(501590); // They are too loyal to their master to be provoked.
            // Nor a paragon as hard as a creature gets.
            if (
              deaf(creature) ||
              (creature.data['paragon'] === true && difficulty(creature) >= 160)
            )
              return by.tellCliloc(1049446); // You have no chance of provoking those creatures.
            playWell(instrument, by);
            by.tellCliloc(1008085); // You play your music and your target becomes angered.  Whom do you wish them to attack?
            by.pickThen(
              (second) => {
                by.reveal();
                const target = second?.being;
                if (!target || target.isPlayer) return by.tellCliloc(501589);
                if (!inReach(by, target, 'Provocation')) return;
                if (!inPack(instrument, by)) return by.tellCliloc(1062488);
                if (
                  UNPROVOKABLE.has(bare(creature.kind)) ||
                  onceDeaf(creature) ||
                  (UNPROVOKABLE.has(bare(target.kind)) && bare(target.kind) !== 'demonknight') ||
                  (onceDeaf(target) && bare(target.kind) !== 'demonknight') ||
                  deaf(target)
                )
                  return by.tellCliloc(1049446);
                if (
                  creature.map !== target.map ||
                  creature.distanceTo(target) > reach(by, 'Provocation')
                )
                  return by.tellCliloc(1049450); // The creatures you are trying to provoke are too far away from each other for your music to have an effect.
                if (target.is(creature)) return by.tellCliloc(501593); // You can't tell someone to attack themselves!
                wait(by, 'Provocation', 10);
                // The battle rouser's quest sets rabbits upon wandering healers, whom it is no crime to have them fight.
                const quest = mastery()?.questProvoke(by, creature, target) === true;
                if (!quest && (!mayHarm(by, creature) || !mayHarm(by, target))) return;
                if (by.isPlayer && !musicianship(by)) {
                  by.tellCliloc(500612);
                  playBadly(instrument, by);
                  return consumeUse(instrument, by);
                }
                const diff =
                  (difficultyWith(instrument, creature, by) +
                    difficultyWith(instrument, target, by)) *
                    0.5 -
                  5;
                if (!between(by, 'Provocation', diff - 25, diff + 25, target)) {
                  by.tellCliloc(501599); // Your music fails to incite enough anger.
                  playBadly(instrument, by);
                  return consumeUse(instrument, by);
                }
                by.tellCliloc(501602); // Your music succeeds, as you start a fight.
                playWell(instrument, by);
                consumeUse(instrument, by);
                provoke(by, creature, target, quest);
                // From Endless Journey, one provoked by a Caddellite instrument harms what the fallen star guards in Khaldun (game/features/treasures-of-khaldun/index.ts).
                creature.data['provokedWith'] = instrument.infused;
                mastery()?.played(by, 'Provocation', creature, target);
              },
              undefined,
              { ground: false },
            );
          },
          undefined,
          { ground: false },
        );
      });
    }

    /**
     * Each is set upon the other, and it is the bard's doing (but for a
     * quest's). Before Mondain's Legacy the first is seen to look furious.
     */
    function provoke(by: Being, creature: Creature, target: Being, quest = false): void {
      calmed.delete(creature.serial);
      calmed.delete(target.serial);
      if (!quest) {
        engine.harmed(by, creature);
        engine.harmed(by, target);
      }
      if (!engine.era.atLeast('ml')) creature.emote('looks furious');
      setUpon(creature, target, by);
      if (!target.isPlayer) setUpon(target as Creature, creature, by);
      if (creature.natural?.sound !== undefined) creature.sound(creature.natural.sound + 3);
    }

    /**
     * A provoked creature fights the one it was set upon and no other, for
     * half a minute at least; after that, until its bard is gone (another
     * map, or out of the creature's sight, sixteen tiles). It gives up
     * sooner only as the one it fights is lost the same way. Calmed, it
     * stands still, and its half minute is the calm's. Kept with the
     * creature, so a restart does not end it.
     */
    const PROVOKED = 'provoked';
    const PROVOKED_SIGHT = 16;
    interface Provoked {
      bard: number;
      target: number;
      until: number;
    }
    const provokedOf = (who: Being): Provoked | undefined => {
      const entry = who.data[PROVOKED] as Partial<Provoked> | undefined;
      return typeof entry?.bard === 'number' &&
        typeof entry.target === 'number' &&
        typeof entry.until === 'number'
        ? (entry as Provoked)
        : undefined;
    };
    /** Who is provoked now, by serial; what is so is kept with each creature. */
    const provoked = new Set<number>();
    function setUpon(creature: Creature, target: Being, by: Being): void {
      creature.data[PROVOKED] = {
        bard: by.serial,
        target: target.serial,
        until: engine.now() + 30,
      };
      provoked.add(creature.serial);
      creature.attack(target);
    }
    function unprovoke(creature: Being): void {
      provoked.delete(creature.serial);
      if (creature.data[PROVOKED] === undefined) return;
      delete creature.data[PROVOKED];
      if (creature.dead || creature.gone) return;
      (creature as Creature).stopFighting?.();
      creature.setWarMode(false);
    }
    /** Calms a creature until a time; one that was provoked waits out the calm before fighting on. */
    function calm(who: Being, until: number): void {
      calmed.set(who.serial, until);
      const entry = provokedOf(who);
      if (entry) who.data[PROVOKED] = { ...entry, until };
    }
    const apart = (one: Being, other: Being): number =>
      Math.hypot(one.x - other.x, one.y - other.y);
    const lost = (creature: Being, other: Being | undefined): boolean =>
      !other ||
      other.gone ||
      other.dead ||
      other.map !== creature.map ||
      apart(creature, other) > PROVOKED_SIGHT;
    every(1, () => {
      for (const serial of provoked) {
        const creature = shard.being(serial) as Creature | undefined;
        const entry = creature && provokedOf(creature);
        if (!creature || creature.dead || !entry) {
          provoked.delete(serial);
          continue;
        }
        const bard = shard.being(entry.bard);
        const target = shard.being(entry.target);
        if (engine.now() >= entry.until && lost(creature, bard)) unprovoke(creature);
        else if (lost(creature, target)) unprovoke(creature);
        else if (!pacified(creature) && !creature.target?.is(target!)) creature.attack(target!);
      }
    });
    // Those provoked before the scripts were read again, or before a restart, fight on.
    for (const creature of engine.creatures())
      if (provokedOf(creature)) provoked.add(creature.serial);

    // ---- Discordance ------------------------------------------------------------------

    /** Who is in discord, by serial: the bard, and what was taken from them. */
    interface Discord {
      bard: number;
      stats?: Record<string, number>;
      skills: string[];
      resists: boolean;
      ending?: number;
      /** From Endless Journey, a player discorded by a player: until when (the game's seconds). */
      pvpUntil?: number;
    }
    const discorded = new Map<number, Discord>();
    /** Puts on again what a player's things add to their skills, as Discordance takes it or gives it back. */
    const regear = (who: Being): void =>
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);
    /** From Endless Journey: whether a bard has a player in discord now (one at a time). */
    const discordsPlayer = (bard: Being): boolean =>
      [...discorded.values()].some(
        (entry) => entry.bard === bard.serial && entry.pvpUntil !== undefined,
      );
    /** From Endless Journey a bard may discord a player, one at a time: never before, nor a creature playing. */
    const mayDiscordPlayer = (by: Being, target: Being): boolean =>
      engine.era.atLeast('ej') && by.isPlayer && target.isPlayer && !discordsPlayer(by);

    function discordance(by: Being): void {
      by.reveal();
      pickInstrument(by, (instrument) => {
        by.tellCliloc(1049541); // Choose the target for your song of discordance.
        by.pickThen(
          (picked) => {
            by.reveal();
            discordWith(by, instrument, picked?.being);
          },
          undefined,
          { ground: false },
        );
      });
    }

    /** A song of discord played at someone, with an instrument: what the cursor's answer does, offered to a shard's own system as `discordAt`. */
    function discordWith(by: Being, instrument: Thing, target: Being | undefined): void {
      if (!inPack(instrument, by)) return void by.tellCliloc(1062488);
      if (
        !target ||
        target.is(by) ||
        !mayHarm(by, target) ||
        deaf(target) ||
        (target.isPlayer && !mayDiscordPlayer(by, target))
      )
        return void by.tellCliloc(1049535); // A song of discord would have no effect on that.
      if (!inReach(by, target, 'Discordance')) return;
      if (discorded.has(target.serial)) return void by.tellCliloc(1049537); // Your target is already in discord.
      const diff = difficultyWith(instrument, target, by) - 10;
      if (by.isPlayer && !musicianship(by)) {
        by.tellCliloc(500612);
        playBadly(instrument, by);
        consumeUse(instrument, by);
        return void wait(by, 'Discordance', 5);
      }
      if (!between(by, 'Discordance', diff - 25, diff + 25, target)) {
        by.tellCliloc(1049540); // You attempt to disrupt your target, but fail.
        if (target.isPlayer) target.tellCliloc(1072064); // You hear jarring music, but it fails to disrupt you.
        playBadly(instrument, by);
        consumeUse(instrument, by);
        return void wait(by, 'Discordance', 5);
      }
      by.tellCliloc(1049539); // You play the song surpressing your targets strength
      playWell(instrument, by);
      consumeUse(instrument, by);
      wait(by, 'Discordance', 8);
      if (target.isPlayer) discordPlayer(by, target);
      else discord(by, target);
      mastery()?.played(by, 'Discordance', target);
    }

    function discord(by: Being, target: Being): void {
      const skills = engine.skillNames().filter((name) => target.skill(name) > 0);
      if (engine.era.atLeast('aos')) {
        // A whole number: a quarter of the bard's Discordance, at most 28.
        let effect = Math.trunc(Math.max(-28, by.skill('Discordance') / -4));
        // From Samurai Empire on, half as much on a creature as hard as there is (160).
        if (engine.era.atLeast('se') && difficulty(target) >= 160)
          effect = Math.trunc(Math.trunc(effect) / 2);
        target.setResistMod('discordance', {
          physical: effect,
          fire: effect,
          cold: effect,
          poison: effect,
          energy: effect,
        });
        for (const name of skills)
          target.setSkillMod(`discordance: ${name}`, name, target.skill(name) * (effect / 100));
        setDiscord(target, { bard: by.serial, skills, resists: true });
        return;
      }
      const scalar = Math.trunc(by.skill('Discordance') / -5) / 100;
      const raw = target.rawStats;
      const stats = {
        str: Math.trunc(raw.str * scalar),
        dex: Math.trunc(raw.dex * scalar),
        int: Math.trunc(raw.int * scalar),
      };
      // Its own lowering, beside a curse spell's: neither replaces nor weakens the other.
      lowerer()?.lower(target, 'discordance', stats);
      for (const name of skills)
        target.setSkillMod(
          `discordance: ${name}`,
          name,
          Math.max(100, target.skill(name)) * scalar,
        );
      setDiscord(target, { bard: by.serial, stats, skills, resists: false });
    }

    /**
     * From Endless Journey (Publish 103, as Publish 108 left it): a player
     * discorded by a player has nothing from what they wear added to their
     * skills, for five seconds, or eight from a bard on the Discordance
     * mastery; it ends sooner as either dies or hides or the bard is out of
     * reach. Nothing else of the creatures' discord is laid on a player.
     */
    function discordPlayer(by: Being, target: Being): void {
      target.tellCliloc(1072061); // You hear jarring music, suppressing your strength.
      engine.harmed(by, target);
      const focused =
        use<{ current(who: Being): string | undefined }>('masteries')?.current(by) ===
        'Discordance';
      const seconds = focused ? PVP_DISCORD_SECONDS.focused : PVP_DISCORD_SECONDS.plain;
      const entry = {
        bard: by.serial,
        skills: [],
        resists: false,
        pvpUntil: engine.now() + seconds,
      };
      setDiscord(target, entry);
      regear(target);
      engine.later(seconds, () => {
        if (discorded.get(target.serial) === entry) undiscord(target.serial);
      });
    }

    /**
     * Who is in discord is noted on them too, with what was taken, so that
     * when the scripts are read again (which takes down the songs' timing)
     * what was taken is given back rather than left on them for good.
     */
    const DISCORDED = 'discorded';
    function setDiscord(target: Being, entry: Discord): void {
      discorded.set(target.serial, entry);
      target.data[DISCORDED] = {
        skills: entry.skills,
        resists: entry.resists,
        stats: entry.stats !== undefined,
        pvp: entry.pvpUntil !== undefined,
      };
    }
    /** Gives back what a discord took. */
    function lift(
      target: Being,
      entry: Pick<Discord, 'skills' | 'resists'> & { stats: boolean; pvp: boolean },
    ): void {
      delete target.data[DISCORDED];
      if (entry.pvp) return regear(target);
      if (entry.resists) target.setResistMod('discordance', undefined);
      for (const name of entry.skills) target.setSkillMod(`discordance: ${name}`, name, undefined);
      if (entry.stats) lowerer()?.lower(target, 'discordance', undefined);
    }

    function undiscord(serial: number): void {
      const entry = discorded.get(serial);
      discorded.delete(serial);
      const target = shard.being(serial);
      if (!entry || !target) return;
      lift(target, {
        skills: entry.skills,
        resists: entry.resists,
        stats: entry.stats !== undefined,
        pvp: entry.pvpUntil !== undefined,
      });
    }

    // A discord laid before the scripts were read again has lost its timing: it ends here.
    for (const who of shard.everyone()) {
      const noted = who.data[DISCORDED] as
        { skills?: unknown; resists?: unknown; stats?: unknown; pvp?: unknown } | undefined;
      if (!noted) continue;
      lift(who, {
        skills: Array.isArray(noted.skills)
          ? noted.skills.filter((name): name is string => typeof name === 'string')
          : [],
        resists: noted.resists === true,
        stats: noted.stats === true,
        pvp: noted.pvp === true,
      });
    }

    // Discord lasts while the bard stays within reach, and fifteen seconds after they leave it.
    every(1.25, () => {
      for (const [serial, entry] of discorded) {
        const target = shard.being(serial);
        const bard = shard.being(entry.bard);
        if (!target || target.dead || !bard || bard.dead) {
          undiscord(serial);
          continue;
        }
        // A bard or target who hides is as good as out of reach.
        const away =
          bard.map !== target.map ||
          bard.distanceTo(target) > reach(bard, 'Discordance') ||
          bard.hidden ||
          target.hidden;
        // A player's discord ends as its time is up, or at once as either hides or the bard is out of reach.
        if (entry.pvpUntil !== undefined) {
          if (away || engine.now() >= entry.pvpUntil) undiscord(serial);
          continue;
        }
        if (!away) {
          delete entry.ending;
          target.effect(0x376a, { speed: 1, duration: 32 });
        } else if (entry.ending === undefined) entry.ending = engine.now() + 15;
        else if (engine.now() >= entry.ending) undiscord(serial);
      }
    });

    // ---- a creature that plays ----------------------------------------------------------

    /**
     * A creature playing as a bard (Travesty in a bard's shape): on an
     * exceptional harp of its own (a harp's sounds), which it never wears
     * out, at whom it fights. Its Discordance is played as if its
     * Musicianship were 120; it may discord and calm a player too, who hears
     * it ("You hear jarring music, suppressing your strength.", "You hear
     * lovely music, and forget to continue battling!"); and it may set a
     * creature, a pet too, upon anyone near it.
     */
    function perform(
      bard: Being,
      skill: 'discordance' | 'peacemaking' | 'provocation',
      target: Being,
    ): boolean {
      const name =
        skill === 'discordance'
          ? 'Discordance'
          : skill === 'peacemaking'
            ? 'Peacemaking'
            : 'Provocation';
      if (bard.dead || target.dead || target.is(bard) || bard.map !== target.map) return false;
      if (bard.distanceTo(target) > reach(bard, name) || !bard.lineTo(target)) return false;
      if (!mayHarm(bard, target)) return false;
      const well = (): void => bard.sound(0x58b);
      const badly = (): void => bard.sound(0x58c);
      /** The harp's say: exceptional, and Musicianship over a hundred. */
      const eased = (who: Being, music: number): number =>
        difficulty(who) - 5 - (music > 100 ? (music - 100) * 0.5 : 0);
      const music = bard.skill('Musicianship');
      if (skill === 'discordance') {
        if (deaf(target) || discorded.has(target.serial)) return false;
        const diff = eased(target, 120) - 10;
        if (!musicianship(bard)) {
          badly();
          return true;
        }
        if (!between(bard, 'Discordance', diff - 25, diff + 25, target)) {
          if (target.isPlayer) target.tellCliloc(1072064); // You hear jarring music, but it fails to disrupt you.
          badly();
          return true;
        }
        if (target.isPlayer) target.tellCliloc(1072061); // You hear jarring music, suppressing your strength.
        well();
        discord(bard, target);
        return true;
      }
      if (skill === 'peacemaking') {
        if (pacified(target)) return false;
        if (!target.isPlayer && (UNCALMABLE.has(bare(target.kind)) || deaf(target))) return false;
        const diff = eased(target, music) - 10;
        if (!between(bard, 'Peacemaking', diff - 25, diff + 25, target)) {
          badly();
          return true;
        }
        well();
        (target as Creature).stopFighting?.();
        target.setWarMode(false);
        if (target.isPlayer)
          target.tellCliloc(500616); // You hear lovely music, and forget to continue battling!
        else calm(target, engine.now() + Math.min(120, Math.max(10, 100 - diff / 1.5)));
        return true;
      }
      // Provocation: a creature (a pet too) upon another within reach of it, a player or a creature.
      if (
        target.isPlayer ||
        deaf(target) ||
        UNPROVOKABLE.has(bare(target.kind)) ||
        onceDeaf(target)
      )
        return false;
      const range = reach(bard, 'Provocation');
      const others = bard
        .nearby(range)
        .filter(
          (other) =>
            !other.is(target) &&
            !other.is(bard) &&
            !other.dead &&
            target.distanceTo(other) <= range &&
            mayHarm(bard, other) &&
            mayHarm(target, other),
        );
      const second = others[random(others.length)];
      if (!second) return false;
      const diff = (eased(target, music) + eased(second, music)) * 0.5 - 5;
      if (!between(bard, 'Provocation', diff - 25, diff + 25, second)) {
        badly();
        return true;
      }
      well();
      provoke(bard, target as Creature, second);
      return true;
    }

    provide('barding', {
      isInstrument,
      play,
      instrumentOf,
      pickInstrument,
      playWell,
      playBadly,
      consumeUse,
      peacemaking,
      provocation,
      discordance,
      /** A song of discord played at someone with the instrument last played (as the skill's cursor answered would), for a shard's own system: false, with nothing done, if there is no such instrument in the pack. */
      discordAt(by: Being, target: Being): boolean {
        const instrument = instrumentOf(by);
        if (!instrument) return false;
        by.reveal();
        discordWith(by, instrument, target);
        return true;
      },
      difficulty,
      pacified,
      inDiscord: (target: Being) => discorded.has(target.serial),
      silencesGear: (who: Being) => discorded.get(who.serial)?.pvpUntil !== undefined,
      perform,
    } satisfies Barding);
  },
  "The bard's skills: playing instruments, and Peacemaking, Provocation and Discordance by each creature's difficulty.",
);
