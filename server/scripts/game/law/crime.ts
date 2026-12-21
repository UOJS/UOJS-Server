import { client, system, type Being, type Quarrel } from '@uojs/server/scripting';
import { previews, sample, Sheet, windowKind } from '../_ui/index.ts';
import type { NpcGuilds } from '../people/npc-guilds.ts';
import { BUFF_ICONS, hideBuffs, type BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Crime and punishment, by the pre-AOS rules of Felucca: anything may be
 * done to anyone, and some of it has consequences.
 *
 * - Harming an innocent is a crime, whether a player or one of the townsfolk
 *   the law protects (a wandering healer, an escort); a creature that is blue
 *   only by its kind and is nobody's (\`initialInnocent\`) may be fought
 *   freely. So is helping a criminal or a murderer, and taking from an
 *   innocent's corpse. A criminal is grey to everyone for
 *   two minutes after their last crime, and may be attacked freely.
 * - Whoever attacks you may be attacked back without it being a crime, for
 *   two minutes after the last blow between you.
 * - A player killed by a criminal attack may report their killers. Each
 *   report is a murder count; at five the killer is a murderer, red to
 *   everyone. Counts fade with time spent in the game: the short count every
 *   eight hours, the long one every forty. From Samurai Empire on a killer
 *   one has reported is not offered again for ten minutes after the report.
 *   A member of the Thieves' Guild is offered no report: thieves do not go
 *   to the authorities.
 * - A player who steals, or tries to steal, from an innocent player not of
 *   the Thieves' Guild (game/skills/thievery.ts) is fair game to that player
 *   from then on, grey to them alone (permaFlag), kept over a restart, until
 *   the thief dies: then the flags go, and the thief is a criminal for the
 *   usual time, so that their corpse may be looted freely.
 *
 * Whether someone is in the heat of battle, for what bars travel and the
 * like, is asked here too (\`heatOfBattle\`): only a quarrel with a player, or
 * with a pet or summons of a player's, counts, never one with a monster.
 * From High Seas' Publish 80 the client shows both of it by the status bar:
 * a criminal the Criminal icon while they are one, and each side of such a
 * quarrel the Heat of Battle icon, counting down to its end.
 *
 * What the guards do about any of this is another script (guards.ts). The
 * server keeps none of the law but room on each character for what is
 * recorded here, and the place it asks: every sight of anyone carries the
 * colour of their name, which is this script's \`notoriety\`.
 *
 * Guildmates and allies are green, guilds at war orange (game/social/guilds.ts), and so
 * are members of different factions on Felucca (game/features/factions/index.ts); what a pet does
 * is its master's doing, and harming one's own pet is no crime.
 *
 * From Mondain's Legacy on a pet and its own master may quarrel: a pet that
 * has attacked someone may be attacked by them (its master too), and a master
 * who has attacked their own pet may go on doing so; otherwise a pet is seen
 * as its master is.
 *
 * From High Seas' Publish 73 (17 November 2011), in a duel being fought in an
 * arena the other side are orange and one's own green, and the other side may
 * be fought on Trammel too (game/features/arenas/index.ts).
 *
 * From High Seas' Publish 82 (24 June 2013), healing someone (with bandages
 * or a spell) is aggression against the creatures they are fighting: those
 * who attacked them and those they attacked, within sight. Not against
 * players nor their pets: it does not apply between players.
 */
const Noto = client.noto;
/** The client's colour for an enemy: orange. */
const ENEMY = 5;
/** A guildmate or an ally: green. */
const ALLY = 2;

type GuildRelations = {
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
  warring(who: Being): boolean;
};
const guildsOf = (anyone: Being): GuildRelations | undefined =>
  anyone.engine.service<GuildRelations>('guilds');
const arenaRelation = (viewer: Being, target: Being): 'ally' | 'enemy' | undefined =>
  viewer.engine
    .service<{ relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined }>('arenas')
    ?.relation(viewer, target);
/** Reported murders at which a character is known as a murderer. */
const MURDERER_KILLS = 5;
/** How long a quarrel lasts after its last blow, and how long a crime marks whoever did it, in seconds. */
/** Time in the game, in milliseconds, after which a murder count fades by one: the short count and the long. */
const SHORT_DECAY_MS = 8 * 3_600_000;
const LONG_DECAY_MS = 40 * 3_600_000;
const REPORT_DELAY = 4;
/** From Samurai Empire on: how long, in seconds, a reported killer is not offered to the same victim again. */
const RECENTLY_REPORTED = 10 * 60;

const isMurderer = (kills: number): boolean => kills >= MURDERER_KILLS;

/** The players a thief has stolen from, or tried to, who may attack them freely, by serial: saved with the thief. */
const permaFlagged = (thief: Being): number[] =>
  ((thief.saved['permaFlags'] as number[] | undefined) ?? []).filter(
    (serial) => typeof serial === 'number',
  );

/**
 * How `target` appears to \`viewer\`: the colour of its name, and whether
 * harming it is a crime. It is always worked out for a particular viewer,
 * because some of it is between two people: someone who attacked you is fair
 * game to you and innocent to everyone else. One's view of oneself follows
 * the same rules.
 */
/** Whether a map has Trammel's rules (no harming other players, no helping what is nobody's). */
function trammelRules(anyone: Being, map: number): boolean {
  return anyone.engine.maps().find((one) => one.id === map)?.trammelRules === true;
}

/**
 * Under Trammel's rules:
 * a player, or what serves one, may not harm another player, anyone's pet,
 * what another summoned, or anyone innocent. Staff, and creatures that are
 * nobody's, are held to nothing.
 */
/**
 * Whether a creature is blue only by what it is and may be fought freely, with
 * no crime in it and under Trammel's rules too: one whose kind says so
 * (\`initialInnocent\`), or whose standing is its own and not its kind's (a
 * creature of Despise's armies), as long as it is nobody's.
 */
const freelyFought = (target: Being): boolean =>
  !target.isPlayer &&
  target.masterSerial === undefined &&
  (target.natural?.initialInnocent === true || typeof target.data['notoriety'] === 'number');

function harmForbidden(by: Being, target: Being): boolean {
  if (!trammelRules(by, by.map) || by.isStaff || target.isStaff || by.is(target)) return false;
  const from = by.summoned && by.master ? by.master : by;
  const actor = from.isPlayer ? from : from.master?.isPlayer ? from.master : undefined;
  if (!actor) return false;
  const victim = target.summoned && target.master ? target.master : target;
  // Duellists of the other side, in a duel being fought, may be fought on either facet (game/features/arenas/index.ts, from High Seas).
  if (victim.isPlayer && arenaRelation(actor, victim) === 'enemy') return false;
  // Guildmates, allies and guilds at war may fight anywhere (game/social/guilds.ts).
  if (victim.isPlayer && guildsOf(actor)?.relation(actor, victim) !== undefined) return false;
  if (!target.summoned && target.masterSerial !== undefined) return true;
  if (target.summoned && target.master && !target.master.is(actor)) return true;
  if (victim.isPlayer) return !victim.is(actor);
  return !freelyFought(target) && notoriety(actor, target) === Noto.innocent;
}

/** Under Trammel's rules a player may not help a creature that is nobody's. */
function helpForbidden(by: Being, target: Being): boolean {
  if (!trammelRules(by, by.map) || !by.isPlayer || by.isStaff) return false;
  // A creature a player holds by a Despise wisp orb is theirs to help, as a pet is (game/features/despise/index.ts).
  if (!target.isPlayer && target.masterSerial === undefined && target.data['boundTo'] !== by.serial)
    return true;
  // Those at war are helped only by their own and their allies (game/social/guilds.ts).
  const guilds = guildsOf(by);
  if (
    target.isPlayer &&
    !by.is(target) &&
    guilds &&
    guilds.relation(by, target) !== 'ally' &&
    (guilds.warring(by) || guilds.warring(target))
  )
    return true;
  return false;
}

/**
 * How `viewer` sees `target`. `ownerOfPet` is set when `target` is asked about for a pet it owns: the pet is
 * not blessed with its owner, so it takes the owner's standing as it would be without the blessing.
 */
const notoriety = (viewer: Being, target: Being, ownerOfPet = false): number =>
  seenAs(target, ownerOfPet)(viewer);

/** How someone is seen by each who looks. */
type Seen = (viewer: Being) => number;
/** Seen so by everyone. */
const byAll =
  (standing: number): Seen =>
  () =>
    standing;

/**
 * How `target` is seen, to be asked of each who sees it at this moment: what is the same for all of
 * them (its kind, its crimes, its guild and the like) is worked out once, as everyone near is told of
 * every step, and a crowd is hundreds.
 */
function seenAs(target: Being, ownerOfPet = false): Seen {
  const standing = standingOf(target, ownerOfPet);
  // A paladin's chosen enemy is seen as one (Enemy of One, from Age of Shadows on).
  const chivalry = target.engine.service<{ isEnemy(viewer: Being, target: Being): boolean }>(
    'chivalry',
  );
  if (!chivalry) return standing;
  return (viewer) =>
    !viewer.is(target) && chivalry.isEnemy(viewer, target) ? ENEMY : standing(viewer);
}

/** As `seenAs`, but for a paladin's chosen enemy. */
function standingOf(target: Being, ownerOfPet: boolean): Seen {
  const { engine } = target;
  // What serves someone is seen as they are: a pet of the innocent is not to be struck, and one's own is no enemy.
  const master = target.master;
  if (master) {
    const quarrels = engine.era.atLeast('ml');
    let asMaster: Seen | undefined;
    return (viewer) => {
      // From Mondain's Legacy on: a pet that attacked the viewer, or that its master has attacked, is fair game to them.
      if (quarrels && viewer.isPlayer) {
        if (viewer.quarrels.aggressors.has(target.serial)) return Noto.attackable;
        if (viewer.is(master) && target.quarrels.aggressors.has(viewer.serial))
          return Noto.attackable;
      }
      if (viewer.is(master)) return Noto.innocent;
      return (asMaster ??= seenAs(master, true))(viewer);
    };
  }
  // One whose standing is its own, not its kind's: a creature of Despise's armies, by the side it is on now (game/features/despise/index.ts).
  const own = target.data['notoriety'];
  if (typeof own === 'number') return byAll(own);
  // A creature is what its kind is: an animal may be attacked, a monster is an enemy, townsfolk cannot be harmed.
  const kind = target.kindNotoriety;
  if (kind !== undefined) {
    if (kind !== Noto.innocent) return byAll(kind);
    // One blue by its kind has given cause to whoever it attacked, who may defend themselves (the paladin Dark Tides
    // sends after a necromancer), and stays fair game to one who attacked it with no crime in it.
    return (viewer) => (atOdds(viewer, target) ? Noto.attackable : kind);
  }
  // One blessed cannot be harmed, and is named so: in yellow, as the invulnerable are ([blessed). Not their pets.
  if (target.blessed && !ownerOfPet) return byAll(Noto.invulnerable);
  // Staff are nobody's victim: harming one is never a crime.
  if (target.isStaff) return byAll(Noto.attackable);
  const person = target.isPlayer;
  // In a duel being fought, the other side are enemies and one's own allies (game/features/arenas/index.ts, from High Seas).
  const duelling = person ? relationTo(target, 'arenas') : undefined;
  const standing = outsideDuels(target, person);
  if (!duelling) return standing;
  return (viewer) => {
    const side = duelling(viewer);
    return side === 'enemy' ? ENEMY : side === 'ally' ? ALLY : standing(viewer);
  };
}

type Relation = 'ally' | 'enemy' | undefined;
/**
 * A system that knows how two stand to each other. Those of the game are asked once about whoever is
 * seen (undefined where they stand no way to anyone), and then for each viewer; a shard's own that
 * knows only the question about two is asked that.
 */
type Standings = {
  relation(viewer: Being, target: Being): Relation;
  relationTo?(target: Being): ((viewer: Being) => Relation) | undefined;
};
type Enemies = {
  enemies(viewer: Being, target: Being): boolean;
  enemiesOf?(target: Being): ((viewer: Being) => boolean) | undefined;
};
/** Asks about each viewer; where that goes wrong, the system's own question about two, which says what is wrong with it and holds nothing else up. */
const orAsked =
  <T>(ask: (viewer: Being) => T, two: (viewer: Being) => T): ((viewer: Being) => T) =>
  (viewer) => {
    try {
      return ask(viewer);
    } catch {
      return two(viewer);
    }
  };
const relationTo = (target: Being, name: string): ((viewer: Being) => Relation) | undefined => {
  const system = target.engine.service<Standings>(name);
  if (!system) return undefined;
  const two = (viewer: Being): Relation => system.relation(viewer, target);
  if (!system.relationTo) return two;
  const ask = system.relationTo(target);
  return ask && orAsked(ask, two);
};
const enemiesOf = (target: Being, name: string): ((viewer: Being) => boolean) | undefined => {
  const system = target.engine.service<Enemies>(name);
  if (!system) return undefined;
  const two = (viewer: Being): boolean => system.enemies(viewer, target);
  if (!system.enemiesOf) return two;
  const ask = system.enemiesOf(target);
  return ask && orAsked(ask, two);
};

/** Whether a quarrel between the two makes `target` fair game to `viewer`. */
function atOdds(viewer: Being, target: Being): boolean {
  const mine = viewer.quarrels;
  // Whoever attacked the viewer has given cause, whatever kind of attack it was.
  if (mine.aggressors.has(target.serial)) return true;
  // Someone the viewer attacked stays fair game only if that attack was no crime; an innocent victim stays innocent.
  const attacked = mine.aggressed.get(target.serial);
  return attacked !== undefined && !attacked.criminal;
}

function outsideDuels(target: Being, person: boolean): Seen {
  if (isMurderer(target.murders.long)) return byAll(Noto.murderer);
  // Under Trammel's rules a criminal is not shown as one: there is nothing anyone may do about it there.
  if (target.criminal && !trammelRules(target, target.map)) return byAll(Noto.criminal);
  // Guildmates and allies are green, guilds at war orange (game/social/guilds.ts).
  const relation = person ? relationTo(target, 'guilds') : undefined;
  // Members of different factions are enemies on the factions' map (game/features/factions/index.ts).
  const faction = person ? enemiesOf(target, 'factions') : undefined;
  // From High Seas, Vice vs Virtue's members (and those who joined their fights) not of one guild or alliance are enemies on Felucca (game/features/vice-vs-virtue/index.ts).
  const vvv = person ? enemiesOf(target, 'vvv') : undefined;
  // A thief is fair game, from then on, to the players they stole from or tried to.
  const robbed = person ? permaFlagged(target) : [];
  return (viewer) => {
    if (viewer.is(target)) return Noto.innocent;
    const related = relation?.(viewer);
    if (related === 'ally') return ALLY;
    if (related === 'enemy') return ENEMY;
    if (faction?.(viewer)) return ENEMY;
    if (vvv?.(viewer)) return ENEMY;
    if (robbed.includes(viewer.serial)) return Noto.attackable;
    return atOdds(viewer, target) ? Noto.attackable : Noto.innocent;
  };
}

const REPORT_WINDOW = windowKind(0x7d43, import.meta.url, 'a murder to report');

/**
 * Whether to report a killer, as the game asks it: one window for each killer, one after another, that
 * cannot be closed but by an answer. The killer's name over "Would you like to report this character as
 * a murderer?", with Yes (button 1) and No (button 2), on the standard frame ringed with the old border.
 */
const reportWindow = (killer: string): Sheet<'report' | 'pass'> =>
  new Sheet<'report' | 'pass'>({
    width: 626,
    height: 532,
    at: [0, 0],
    frame: 0,
    closable: false,
    kind: REPORT_WINDOW,
  })
    .panel(265, 205, 320, 290, 5054)
    .tiled(225, 175, 50, 45, 0xce) // top left corner
    .tiled(267, 175, 315, 44, 0xc9) // top
    .tiled(582, 175, 43, 45, 0xcf) // top right corner
    .tiled(225, 219, 44, 270, 0xca) // left side
    .tiled(582, 219, 44, 270, 0xcb) // right side
    .tiled(225, 489, 44, 43, 0xcc) // lower left corner
    .tiled(267, 489, 315, 43, 0xe9) // bottom
    .tiled(582, 489, 43, 43, 0xcd) // lower right corner
    .page(1)
    .html(260, 234, 300, 140, killer)
    .cliloc(260, 254, 300, 140, 1049066) // Would you like to report this character as a murderer?
    .button(260, 300, 'report', [0xfa5, 0xfa7], { id: 1 })
    .cliloc(300, 300, 300, 50, 1046362) // Yes
    .button(360, 300, 'pass', [0xfa5, 0xfa7], { id: 2 })
    .cliloc(400, 300, 300, 50, 1046363); // No

previews(
  'murder report',
  {
    'a killer': () => reportWindow(sample.name(1)),
    'a long name': () => reportWindow('Bartholomew the Unforgiving of the Lost Lands'),
  },
  {
    description: 'A player killed by a crime, asked whether to report each of their killers.',
    file: import.meta.url,
  },
);

export default system(
  'law',
  ({ engine, shard, settings, provide, use, after, every, onLogout, onDeath, forbid }) => {
    // Trammel's rules, on the maps that have them.
    forbid(
      'harm',
      (by, target) =>
        harmForbidden(by, target) && 'You can not perform negative acts on your target.',
    );
    forbid(
      'help',
      (by, target) =>
        helpForbidden(by, target) && 'You can not perform beneficial acts on your target.',
    );

    const mine = settings({
      criminalSeconds: {
        label: 'How long a criminal act marks someone',
        type: 'number',
        default: 120,
        min: 5,
        max: 3600,
        unit: 'seconds',
      },
      aggressionSeconds: {
        label: 'How long a fight is remembered',
        help: 'For this long after the last blow, whoever was attacked may strike back without it being a crime.',
        type: 'number',
        default: 120,
        min: 5,
        max: 3600,
        unit: 'seconds',
      },
    });

    /** Those with someone on their lists, by serial, which are the only ones the sweep has to look at. */
    const embroiled = new Set<number>();
    /** How to call off the end of each criminal's two minutes. */
    const criminalTimers = new Map<number, () => void>();

    // ---- harm and help --------------------------------------------------------

    function aggression(attacker: Being, defender: Being, criminal: boolean): void {
      const now = engine.now();
      const describe = (other: Being): Quarrel => ({
        at: now,
        criminal,
        canReport: criminal,
        name: other.name,
        player: other.isPlayer,
        serves: servesAPlayer(other),
      });

      // If the defender struck first, this is the same quarrel carrying on: it is refreshed, not turned round.
      const reversed = attacker.quarrels.aggressors.get(defender.serial);
      if (reversed) {
        reversed.at = now;
        const mirror = defender.quarrels.aggressed.get(attacker.serial);
        if (mirror) mirror.at = now;
        heat(attacker);
        heat(defender);
        return;
      }
      const known = defender.quarrels.aggressors.has(attacker.serial);
      defender.quarrels.aggressors.set(attacker.serial, describe(attacker));
      attacker.quarrels.aggressed.set(defender.serial, describe(defender));
      embroiled.add(defender.serial).add(attacker.serial);
      if (!known) {
        // Each now sees the other differently: the attacker is fair game to the defender.
        attacker.showTo(defender);
        defender.showTo(attacker);
      }
      heat(attacker);
      heat(defender);
    }

    // ---- the heat of battle icon ----------------------------------------------

    /** For each player shown the heat of battle icon, the moment its count was shown to end at. */
    const heatShown = new Map<number, number>();
    /** Seconds the fight's end must move on, or the count shown come within, before it is shown afresh. */
    const HEAT_STEP = 5;

    /** When someone's heat of battle ends as things stand: the last blow of a quarrel that counts, and the time a fight is remembered. */
    function heatUntil(who: Being): number | undefined {
      let last: number | undefined;
      for (const list of [who.quarrels.aggressed, who.quarrels.aggressors])
        for (const [serial, quarrel] of list)
          if (
            (quarrel.player || quarrel.serves === true) &&
            shard.being(serial)?.dead !== true &&
            (last === undefined || quarrel.at > last)
          )
            last = quarrel.at;
      return last === undefined ? undefined : last + mine.aggressionSeconds;
    }

    /**
     * From High Seas on, a player at odds with another player (or a player's pet) is shown the
     * heat of battle icon, counting down to the quarrel's end, and it goes when the quarrel does or
     * they die. Every blow renews a quarrel, but the icon is shown afresh only as its end moves on
     * by some seconds, or as the count shown nears its end with the fight not over: not at every blow.
     */
    function heat(who: Being): void {
      if (!who.isPlayer || !engine.era.atLeast('hs')) return;
      const icons = use<BuffIcons>('buff-icons');
      if (!icons) return;
      const now = engine.now();
      const until = who.dead ? undefined : heatUntil(who);
      const shown = heatShown.get(who.serial);
      if (until === undefined || until <= now) {
        if (shown === undefined) return;
        heatShown.delete(who.serial);
        icons.hide(who, 'heat of battle');
        return;
      }
      if (
        shown !== undefined &&
        icons.shown(who, 'heat of battle') &&
        until >= shown &&
        until - shown < HEAT_STEP &&
        (shown - now > HEAT_STEP || until === shown)
      )
        return;
      heatShown.set(who.serial, until);
      icons.show(who, 'heat of battle', { seconds: Math.max(1, until - now) });
    }

    /**
     * \`attacker\` has done, or tried to do, harm to \`target\`. Asked for every
     * swing and every harmful spell: each one keeps the two of them at odds.
     */
    function harmful(by: Being, to: Being): void {
      // From Mondain's Legacy on a pet and its own master quarrel between themselves, and it is no crime.
      if (engine.era.atLeast('ml') && (by.master?.is(to) || to.master?.is(by))) {
        aggression(by, to, false);
        return;
      }
      // What a pet does is its master's doing, and what is done to a pet is done to its master.
      const [attacker, target] = [by.master ?? by, to.master ?? to];
      if (attacker.is(target)) return;
      // Judged before the attack is recorded, so hitting back at someone who attacked you is never a crime.
      // Harming anyone who shows innocent is a crime: a player, or one of the people the law protects. Not one that
      // cannot be harmed at all, nor a creature that is blue only by its kind.
      const criminal =
        attacker.isPlayer &&
        !attacker.isStaff &&
        (target.isPlayer || (!target.invulnerable && !freelyFought(target))) &&
        notoriety(attacker, target, !target.is(to)) === Noto.innocent;
      if (criminal) criminalAction(attacker, false);
      aggression(attacker, target, criminal);
      // The pet itself has been in the fight too, as the one that struck or was struck: a pet that has
      // lately fought may not be given away (game/creatures/pets.ts), and its quarrel ends as anyone's.
      if (!by.is(attacker) || !to.is(target)) aggression(by, to, false);
      engine.reportHarm(attacker, target);
    }

    /** \`helper\` has healed or raised \`target\`. Helping a criminal or a murderer is itself a crime. */
    function beneficial(helper: Being, target: Being): void {
      if (helper.is(target) || !helper.isPlayer || helper.isStaff) return;
      // Helping the one they honour costs an honourer their Perfection (game/social/virtues.ts).
      use<{ helped(helper: Being, whom: Being): void }>('honor')?.helped(helper, target);
      const seen = notoriety(helper, target);
      if (seen === Noto.criminal || seen === Noto.murderer) criminalAction(helper, false);
    }

    /** `healer` has mended `patient` by `amount`: from High Seas' Publish 82, aggression against the creatures the patient is fighting; from Time of Legends, Spirituality for the healer. */
    function healed(healer: Being, patient: Being, amount: number): void {
      // From Time of Legends, healing another player is Spirituality (game/social/virtues.ts).
      if (amount > 0)
        use<{ mended(healer: Being, patient: Being, amount: number): void }>('virtues')?.mended(
          healer,
          patient,
          amount,
        );
      if (amount <= 0 || healer.is(patient) || !engine.era.atLeast('hs')) return;
      const { aggressors, aggressed } = patient.quarrels;
      for (const serial of new Set([...aggressors.keys(), ...aggressed.keys()])) {
        const foe = shard.being(serial);
        if (!foe || foe.isPlayer || foe.dead || foe.gone || foe.is(healer)) continue;
        // Between players it does not apply: a player's pet is theirs.
        if (foe.master?.isPlayer) continue;
        if (foe.map !== healer.map || foe.distanceTo(healer) > 18) continue;
        harmful(healer, foe);
      }
    }

    /**
     * Whether someone is in the heat of battle: at odds with another player (a quarrel with a player's pet is one
     * with its master), who has not died since. A fight with a monster is none. With \`aggressedOnly\`, only
     * those they attacked count, not those who attacked them.
     */
    /** Whether a creature serves a player: tamed or summoned by one, whether or not they are in the game. */
    function servesAPlayer(other: Being): boolean {
      if (other.isPlayer || other.masterSerial === undefined) return false;
      const master = shard.being(other.masterSerial);
      return master === undefined || master.isPlayer;
    }

    function heatOfBattle(who: Being, aggressedOnly = false): boolean {
      const hot = (list: Map<number, Quarrel>): boolean => {
        for (const [serial, quarrel] of list)
          if ((quarrel.player || quarrel.serves === true) && shard.being(serial)?.dead !== true)
            return true;
        return false;
      };
      return hot(who.quarrels.aggressed) || (!aggressedOnly && hot(who.quarrels.aggressors));
    }

    // ---- the criminal flag ----------------------------------------------------

    /** Marks someone a criminal for the next two minutes. \`announce\` says so to them, as looting does and fighting does not. */
    // With report false, marked without its being a crime anyone could call the guards for (a thief's death).
    function criminalAction(who: Being, announce: boolean, report = true): void {
      if (!who.isPlayer || who.isStaff) return;
      criminalTimers.get(who.serial)?.();
      criminalTimers.set(
        who.serial,
        after(mine.criminalSeconds, () => clearCriminal(who)),
      );
      if (!who.criminal) {
        who.setCriminal(true);
        who.showAfresh();
        // From High Seas on, the client's Criminal icon, with no count, for as long as they are one.
        use<BuffIcons>('buff-icons')?.show(who, 'criminal');
        engine.announce('justice.criminal', engine.describe(who));
      }
      if (announce) who.tellCliloc(1005040); // You've committed a criminal act!!
      if (report) engine.reportCrime(who);
    }

    // ---- thieves --------------------------------------------------------------

    /** A thief has stolen, or tried to, from an innocent player: who may attack them freely from now on. */
    function permaFlag(thief: Being, victim: Being): void {
      if (!thief.isPlayer || !victim.isPlayer || thief.is(victim) || thief.isStaff) return;
      const flagged = permaFlagged(thief);
      if (flagged.includes(victim.serial)) return;
      thief.save('permaFlags', [...flagged, victim.serial]);
      thief.showTo(victim);
    }

    /** Takes away everyone's right to attack a thief freely: at their death, or by staff. Whether there was any. */
    function clearPermaFlags(thief: Being): boolean {
      const flagged = permaFlagged(thief);
      if (flagged.length === 0) return false;
      thief.save('permaFlags', undefined);
      for (const serial of flagged) {
        const victim = shard.being(serial);
        if (victim?.isPlayer) thief.showTo(victim);
      }
      return true;
    }

    function clearCriminal(who: Being): void {
      criminalTimers.get(who.serial)?.();
      criminalTimers.delete(who.serial);
      if (!who.criminal) return;
      who.setCriminal(false);
      who.showAfresh();
      const icons = use<BuffIcons>('buff-icons');
      if (icons) icons.hide(who, 'criminal');
      else hideBuffs(who, 'criminal');
    }

    /** A character entering the world: a crime committed just before logging out is not escaped by doing so. */
    function entered(who: Being): void {
      if (!engine.character(who.serial)?.criminal) return;
      who.setCriminal(false);
      criminalAction(who, false);
    }

    /** A character leaving the world. */
    function left(who: Being): void {
      criminalTimers.get(who.serial)?.();
      criminalTimers.delete(who.serial);
      embroiled.delete(who.serial);
    }

    // ---- once a second --------------------------------------------------------

    every(1, () => {
      const now = engine.now();
      for (const serial of embroiled) {
        const who = shard.being(serial);
        if (!who) {
          embroiled.delete(serial);
          continue;
        }
        for (const [list, other] of [
          [who.quarrels.aggressors, 'aggressors'],
          [who.quarrels.aggressed, 'aggressed'],
        ] as const) {
          for (const [theirs, entry] of list) {
            const them = shard.being(theirs);
            if (them && now - entry.at < mine.aggressionSeconds) continue;
            list.delete(theirs);
            // The quarrel is over: each goes back to being whatever they otherwise are to the other.
            if (them) {
              (other === 'aggressors' ? them.quarrels.aggressed : them.quarrels.aggressors).delete(
                serial,
              );
              them.showTo(who);
              who.showTo(them);
            }
          }
        }
        if (who.quarrels.aggressors.size + who.quarrels.aggressed.size === 0)
          embroiled.delete(serial);
      }
      // The heat of battle icons: gone with the quarrels that kept them, or shown afresh as their count runs out with the fight still on.
      for (const serial of [...heatShown.keys()]) {
        const who = shard.being(serial);
        if (who) heat(who);
        else heatShown.delete(serial);
      }
    });

    // ---- murder ---------------------------------------------------------------

    /** Takes one off each count whose time has come. Counts fade one at a time, however long it has been. */
    every(60, () => {
      for (const who of shard.players()) {
        const books = engine.character(who.serial);
        if (!books) continue;
        const played = who.playedMs;
        const wasMurderer = isMurderer(who.murders.long);
        let { short, long } = who.murders;
        if (played > (books.shortDecayAt ?? SHORT_DECAY_MS)) {
          books.shortDecayAt = (books.shortDecayAt ?? SHORT_DECAY_MS) + SHORT_DECAY_MS;
          if (short > 0) short--;
        }
        if (played > (books.longDecayAt ?? LONG_DECAY_MS)) {
          books.longDecayAt = (books.longDecayAt ?? LONG_DECAY_MS) + LONG_DECAY_MS;
          if (long > 0) long--;
        }
        if (short !== who.murders.short || long !== who.murders.long) who.setMurders(short, long);
        if (wasMurderer && !isMurderer(long)) who.showAfresh();
      }
    });

    /** From Samurai Empire on: whom each player has reported in the last ten minutes. Not kept over a restart. */
    const recentlyReported = new Map<number, Set<number>>();

    /** A player has died. Those who killed them by a crime may be reported, one after another. */
    function playerDied(victim: Being): void {
      // A thief who dies is no longer fair game to those they stole from; the body they leave is a criminal's.
      if (victim.isPlayer && clearPermaFlags(victim)) criminalAction(victim, false, false);
      const killers: { serial: number; name: string }[] = [];
      const recent = engine.era.atLeast('se') ? recentlyReported.get(victim.serial) : undefined;
      for (const [serial, entry] of victim.quarrels.aggressors) {
        if (!entry.player || !entry.canReport || recent?.has(serial)) continue;
        entry.canReport = false;
        killers.push({ serial, name: entry.name });
      }
      if (killers.length === 0 || !victim.isPlayer) return;
      // A thief's killers are not theirs to report.
      if (use<NpcGuilds>('npc-guilds')?.guildOf(victim) === 'thief guildmaster') return;
      after(REPORT_DELAY, () => askToReport(victim, killers));
    }

    /** Asks about each killer in turn; the count is made the moment the victim answers. */
    function askToReport(victim: Being, killers: { serial: number; name: string }[]): void {
      const killer = killers.shift();
      if (!killer || victim.gone) return;
      reportWindow(killer.name).showThen(victim, (answer) => {
        if (answer?.pressed === 'report') {
          report(killer.serial, victim);
          if (engine.era.atLeast('se')) {
            const recent = recentlyReported.get(victim.serial) ?? new Set<number>();
            recentlyReported.set(victim.serial, recent.add(killer.serial));
            after(RECENTLY_REPORTED, () => {
              recent.delete(killer.serial);
              if (recent.size === 0 && recentlyReported.get(victim.serial) === recent)
                recentlyReported.delete(victim.serial);
            });
          }
        }
        askToReport(victim, killers);
      });
    }

    /** Adds a murder to a character's counts, whether or not they are in the world to hear of it. */
    function report(serial: number, victim: Being): void {
      const books = engine.character(serial);
      if (!books) return;
      const found = shard.being(serial);
      const live = found?.isPlayer ? found : undefined;
      const played = live ? live.playedMs : books.playedMs;
      const kills = (live?.murders.long ?? books.kills) + 1;
      const short = (live?.murders.short ?? books.shortMurders) + 1;
      books.kills = kills;
      books.shortMurders = short;
      // A fresh murder sets both clocks back to the start.
      books.shortDecayAt = played + SHORT_DECAY_MS;
      books.longDecayAt = played + LONG_DECAY_MS;
      engine.announce('justice.murder', {
        killer: { serial, name: books.name },
        victim: engine.describe(victim),
        kills,
      });
      if (!live) return;
      live.setMurders(short, kills);
      live.tellCliloc(1049067); // You have been reported for a murder!
      if (kills === MURDERER_KILLS) {
        live.tellCliloc(502134); // You are now known as a murderer!
        live.showAfresh();
      }
    }

    /** Forgives a character everything: counts, flag and quarrels. For staff. */
    function pardon(serial: number): boolean {
      const books = engine.character(serial);
      if (!books) return false;
      books.kills = 0;
      books.shortMurders = 0;
      books.criminal = false;
      const who = shard.being(serial);
      if (who?.isPlayer) {
        clearPermaFlags(who);
        who.setMurders(0, 0);
        clearCriminal(who);
        who.showAfresh();
      }
      return true;
    }

    /**
     * What a murderer pays for coming back to life: with five or more recent
     * murders, between a twentieth and a seventh of every stat and skill.
     */
    function murdererPenalty(who: Being): boolean {
      // Before Age of Shadows a murderer brought back to life pays for it; from it on, nobody does.
      if (engine.era.atLeast('aos') || who.murders.short < MURDERER_KILLS) return false;
      const keep = Math.min(0.95, Math.max(0.85, (100 - (4 + who.murders.short / 5)) / 100));
      // Of what is their own: what a spell or a thing worn lends for now is neither lost nor made theirs.
      const raw = who.rawStats;
      for (const stat of ['str', 'dex', 'int'] as const)
        if (raw[stat] * keep > 10) who.setBaseStat(stat, Math.floor(raw[stat] * keep));
      for (const name of engine.skillNames()) {
        const tenths = Math.round(who.baseSkill(name) * 10);
        if (tenths * keep > 350) who.setSkill(name, Math.floor(tenths * keep) / 10);
      }
      who.recomputeStats();
      who.tell('Thy crimes have cost thee: thou art weaker than before.');
      return true;
    }

    // ---- corpses --------------------------------------------------------------

    type Corpse = { owner: number; criminal?: boolean; murderer?: boolean; fairGame?: number[] };

    /** How a player's corpse appears to someone thinking of looting it. */
    function corpseNotoriety(looter: Being, corpse: Corpse): number {
      if (corpse.murderer) return Noto.murderer;
      if (corpse.criminal) return Noto.criminal;
      if (corpse.fairGame?.includes(looter.serial)) return Noto.attackable;
      return Noto.innocent;
    }

    /** Whether taking from this corpse would be a crime for this person. Never for its owner or staff, nor for their party where they allowed it (game/social/parties.ts). */
    function lootingIsCrime(looter: Being, corpse: Corpse): boolean {
      if (looter.serial === corpse.owner || looter.isStaff) return false;
      if (
        use<{ mayLoot(looter: Being, owner: number): boolean }>('parties')?.mayLoot(
          looter,
          corpse.owner,
        ) === true
      )
        return false;
      return corpseNotoriety(looter, corpse) === Noto.innocent;
    }

    onLogout((who) => {
      criminalTimers.get(who.serial)?.();
      criminalTimers.delete(who.serial);
      embroiled.delete(who.serial);
      heatShown.delete(who.serial);
    });

    // A player killed is out of the heat of battle; those at odds with them are looked at again, for whom it was the last quarrel.
    onDeath((victim) => {
      if (heatShown.size === 0) return;
      if (heatShown.delete(victim.serial))
        use<BuffIcons>('buff-icons')?.hide(victim, 'heat of battle');
      for (const list of [victim.quarrels.aggressors, victim.quarrels.aggressed])
        for (const serial of list.keys()) {
          const other = heatShown.has(serial) ? shard.being(serial) : undefined;
          if (other) heat(other);
        }
    });

    // Whoever was in a quarrel, or marked a criminal, when the scripts were last read: the quarrels are looked over
    // again from here, and a criminal's two minutes start afresh.
    for (const who of shard.everyone()) {
      if (who.quarrels.aggressors.size + who.quarrels.aggressed.size > 0) embroiled.add(who.serial);
      if (who.isPlayer && who.criminal)
        criminalTimers.set(
          who.serial,
          after(mine.criminalSeconds, () => clearCriminal(who)),
        );
      // A heat of battle icon still counting down is looked after from here.
      const hot = who.isPlayer
        ? who.buffs.find((shown) => shown.icon === BUFF_ICONS['heat of battle'].icon)
        : undefined;
      if (hot?.seconds !== undefined && hot.seconds > 0)
        heatShown.set(who.serial, engine.now() + hot.seconds);
    }

    provide('law', {
      notoriety,
      seenAs: (target: Being) => seenAs(target),
      isMurderer,
      harmful,
      beneficial,
      healed,
      heatOfBattle,
      criminalAction,
      permaFlag,
      permaFlagged,
      entered,
      left,
      playerDied,
      pardon,
      murdererPenalty,
      corpseNotoriety,
      lootingIsCrime,
    });
  },
  'Crime and murder: the colour of every name, who may strike whom, criminal acts, murder counts and how they fade.',
);
