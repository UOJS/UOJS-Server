import { system, type Being } from '@uojs/server/scripting';
import { propertyOf } from '../items/_properties.ts';

/**
 * Fame and karma: titles, what a kill earns and reporting a murderer.
 *
 * Every character has fame, from 0 to 32,000, and karma, from -32,000 to
 * 32,000 (15,000 before High Seas); a creature's are its kind's. Killing a creature earns a hundredth
 * of its fame, and costs a hundredth of its karma (so killing the evil is
 * good), three tenths more on Felucca; a pet's kill is its master's, and
 * everyone who earned a right to its loot by the harm they did it (as
 * game/combat/corpses.ts counts it, from Samurai Empire on) is awarded as
 * its killer is, each sharing with their party. Every
 * award is less the more one already has: a hundredth of what one has is
 * taken off a gain, and added to a loss. Killing a player earns a two
 * hundredth of their fame from each who fought them; killing an innocent
 * costs 850 karma (less for the already wicked), killing a criminal or a
 * murderer earns 50. Being brought back to life costs a tenth of one's fame.
 * From Mondain's Legacy on, Increased Karma Loss worn (the Ossian Grimoire's)
 * makes every loss of karma the greater by its share.
 *
 * Before Age of Shadows karma locks itself as it falls below nothing; from
 * it on, a player locks and unlocks it at an ankh, where they may also tithe
 * gold for Chivalry (game/magic/chivalry.ts). Locked, it rises no more.
 *
 * What one is called follows from both: the paperdoll's "The Glorious Lord
 * Bob", and from Age of Shadows on "Lord" or "Lady" before a famed player's
 * name in their tooltip. Snooping (game/skills/thievery.ts) and bulk orders
 * (game/features/bulk-orders/index.ts) award their own; what the other awards come from
 * (begging, poisoning, escorts) is not on this server yet.
 *
 * Offered to the rest of the game as "fame".
 */

/** The most fame, and karma either way, there is, in every era. */
const MOST = 32000;

/** The paperdoll titles, by fame (columns, at most) and karma (rows, at most); "{0}" is the name, "{1}" Lord or Lady. */
const FAME_COLUMNS = [1249, 2499, 4999, 9999, Infinity];
const KARMA_ROWS: readonly (readonly [number, readonly string[]])[] = [
  [-10000, ['The Outcast', 'The Wretched', 'The Nefarious', 'The Dread', 'The Dread {1}']],
  [-5000, ['The Despicable', 'The Dastardly', 'The Wicked', 'The Evil', 'The Evil {1}']],
  [-2500, ['The Scoundrel', 'The Malicious', 'The Vile', 'The Villainous', 'The Dark {1}']],
  [-1250, ['The Unsavory', 'The Dishonorable', 'The Ignoble', 'The Sinister', 'The Sinister {1}']],
  [-625, ['The Rude', 'The Disreputable', 'The Notorious', 'The Infamous', 'The Dishonored {1}']],
  [624, ['', 'The Notable', 'The Prominent', 'The Renowned', '{1}']],
  [
    1249,
    ['The Fair', 'The Upstanding', 'The Reputable', 'The Distinguished', 'The Distinguished {1}'],
  ],
  [2499, ['The Kind', 'The Respectable', 'The Proper', 'The Eminent', 'The Eminent {1}']],
  [4999, ['The Good', 'The Honorable', 'The Admirable', 'The Noble', 'The Noble {1}']],
  [9999, ['The Honest', 'The Commendable', 'The Famed', 'The Illustrious', 'The Illustrious {1}']],
  [Infinity, ['The Trustworthy', 'The Estimable', 'The Great', 'The Glorious', 'The Glorious {1}']],
];

/** Skill titles by how much: Neophyte from 30 to Legendary from 120. */
const SKILL_LEVELS: readonly (readonly [number, string])[] = [
  [120, 'Legendary'],
  [110, 'Elder'],
  [100, 'Grandmaster'],
  [90, 'Master'],
  [80, 'Adept'],
  [70, 'Expert'],
  [60, 'Journeyman'],
  [50, 'Apprentice'],
  [40, 'Novice'],
  [30, 'Neophyte'],
];
/** What a master of each skill is called, as the client's skill titles have it. */
export const SKILL_TITLES: Readonly<Record<string, string>> = {
  Alchemy: 'Alchemist',
  Anatomy: 'Healer',
  'Animal Lore': 'Ranger',
  'Item Identification': 'Merchant',
  'Arms Lore': 'Warrior',
  Parrying: 'Duelist',
  Begging: 'Beggar',
  Blacksmithy: 'Blacksmith',
  'Bowcraft and Fletching': 'Bowyer',
  Peacemaking: 'Pacifier',
  Camping: 'Explorer',
  Carpentry: 'Carpenter',
  Cartography: 'Cartographer',
  Cooking: 'Chef',
  'Detecting Hidden': 'Scout',
  Discordance: 'Demoralizer',
  'Evaluating Intelligence': 'Scholar',
  Healing: 'Healer',
  Fishing: 'Fisherman',
  'Forensic Evaluation': 'Detective',
  Herding: 'Shepherd',
  Hiding: 'Shade',
  Provocation: 'Rouser',
  Inscription: 'Scribe',
  Lockpicking: 'Infiltrator',
  Magery: 'Mage',
  'Resisting Spells': 'Mage',
  Tactics: 'Tactician',
  Snooping: 'Spy',
  Musicianship: 'Bard',
  Poisoning: 'Assassin',
  Archery: 'Archer',
  'Spirit Speak': 'Medium',
  Stealing: 'Pickpocket',
  Tailoring: 'Tailor',
  'Animal Taming': 'Tamer',
  'Taste Identification': 'Praegustator',
  Tinkering: 'Tinker',
  Tracking: 'Ranger',
  Veterinary: 'Veterinarian',
  Swordsmanship: 'Swordsman',
  'Mace Fighting': 'Armsman',
  Fencing: 'Fencer',
  Wrestling: 'Wrestler',
  Lumberjacking: 'Lumberjack',
  Mining: 'Miner',
  Meditation: 'Stoic',
  Stealth: 'Rogue',
  'Remove Trap': 'Trap Specialist',
  Necromancy: 'Necromancer',
  Focus: 'Driven',
  Chivalry: 'Paladin',
  Bushido: 'Samurai',
  Ninjitsu: 'Ninja',
};
/** Samurai Empire's skills have words of their own for an elder and a legend. */
const OWN_LEVELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  Bushido: { Elder: 'Tatsujin', Legendary: 'Kengo' },
  Ninjitsu: { Elder: 'Shinobi', Legendary: 'Ka-ge' },
};

/** What the law system offers, as far as fame asks it. */
interface Law {
  notoriety(viewer: Being, target: Being): number;
}

export default system(
  'fame',
  ({ engine, shard, settings, provide, use, onDeath, on }) => {
    const mine = settings({
      feluccaMap: {
        label: 'The map where kills are worth three tenths more fame and karma',
        help: 'Felucca (map 0) by default.',
        type: 'number',
        default: 0,
        min: 0,
        max: 5,
      },
    });

    const FAME_MOST = MOST;
    const KARMA_MOST = FAME_MOST;
    const fameOf = (who: Being): number =>
      who.isPlayer ? Number(who.saved['fame'] ?? 0) : (who.natural?.fame ?? 0);
    const karmaOf = (who: Being): number =>
      who.isPlayer ? Number(who.saved['karma'] ?? 0) : (who.natural?.karma ?? 0);
    const karmaLocked = (who: Being): boolean => who.saved['karmaLocked'] === true;

    /** Fame up or down, less the more one has; and the client's words for how much. */
    function awardFame(who: Being, offset: number, tell = true): void {
      if (!who.isPlayer || offset === 0) return;
      const fame = fameOf(who);
      if (offset > 0) {
        if (fame >= FAME_MOST) return;
        offset = Math.max(0, offset - Math.trunc(fame / 100));
      } else {
        if (fame <= 0) return;
        offset = Math.min(0, offset - Math.trunc(fame / 100));
      }
      offset = Math.max(-fame, Math.min(FAME_MOST - fame, offset));
      if (offset === 0) return;
      who.save('fame', fame + offset);
      // "You have gained a little fame." up to "...a lot of fame."; and the same for losing it.
      if (tell)
        who.tellCliloc(
          offset > 0
            ? offset > 40
              ? 1019054
              : offset > 20
                ? 1019053
                : offset > 10
                  ? 1019052
                  : 1019051
            : offset < -40
              ? 1019058
              : offset < -20
                ? 1019057
                : offset < -10
                  ? 1019056
                  : 1019055,
        );
    }

    /** Karma up or down, less the more good one has done (and the worse, the more a loss costs); a locked karma rises no more. */
    function awardKarma(who: Being, offset: number, tell = true): void {
      if (!who.isPlayer || offset === 0) return;
      // From Mondain's Legacy on, Increased Karma Loss worn makes a loss the greater by its share.
      if (offset < 0 && engine.era.atLeast('ml')) {
        const more = propertyOf(who, 'increasedKarmaLoss');
        if (more > 0) offset += Math.trunc((offset * more) / 100);
      }
      const karma = karmaOf(who);
      if (offset > 0) {
        if (karmaLocked(who) || karma >= KARMA_MOST) return;
        offset = Math.max(0, offset - Math.trunc(karma / 100));
      } else {
        if (karma <= -KARMA_MOST) return;
        offset = Math.min(0, offset - Math.trunc(karma / 100));
      }
      offset = Math.max(-KARMA_MOST - karma, Math.min(KARMA_MOST - karma, offset));
      if (offset === 0) return;
      who.save('karma', karma + offset);
      if (tell)
        who.tellCliloc(
          offset > 0
            ? offset > 40
              ? 1019062
              : offset > 20
                ? 1019061
                : offset > 10
                  ? 1019060
                  : 1019059
            : offset < -40
              ? 1019066
              : offset < -20
                ? 1019065
                : offset < -10
                  ? 1019064
                  : 1019063,
        );
      // Before Age of Shadows, falling below nothing locks karma until a mantra at a shrine unlocks it.
      if (!engine.era.atLeast('aos') && karma >= 0 && karma + offset < 0) {
        who.save('karmaLocked', true);
        who.tellCliloc(1042511); // Karma is locked. A mantra spoken at a shrine will unlock it again.
      }
    }

    function setKarmaLocked(who: Being, locked: boolean): void {
      if (!who.isPlayer) return;
      who.save('karmaLocked', locked ? true : undefined);
      // "Your karma has been locked. Your karma can no longer be raised." / "...unlocked. Your karma can be raised again."
      who.tellCliloc(locked ? 1060192 : 1060191);
    }

    /** "Lord" or "Lady" for the famed, nothing for others. */
    const lordly = (who: Being): string =>
      fameOf(who) >= 10000 ? (who.female ? 'Lady' : 'Lord') : '';

    /** The fame and karma title's place in the table: its column by fame and its row by karma. */
    const placeOf = (who: Being): { column: number; row: number } => {
      const column = FAME_COLUMNS.findIndex((most) => fameOf(who) <= most);
      const row = KARMA_ROWS.findIndex(([most]) => karmaOf(who) <= most);
      return { column, row: row < 0 ? KARMA_ROWS.length - 1 : row };
    };
    /** A title of the table as words to be filled: "{0}" the name, "{1}" Lord or Lady. */
    const template = (column: number, row: number): string => {
      const cell = KARMA_ROWS[row]?.[1][column] ?? '';
      return cell ? `${cell} {0}` : '{0}';
    };
    const fill = (who: Being, words: string): string =>
      words.replace('{0}', who.name).replace('{1}', who.female ? 'Lady' : 'Lord');

    /**
     * The titles of fame and karma someone has come to, to choose among from
     * Stygian Abyss's titles menu (titles.ts): every column of fame up to
     * theirs, and every row of karma from the neutral one to theirs, on their
     * side of it.
     */
    function fameKarmaTitles(who: Being): string[] {
      const { column, row } = placeOf(who);
      const neutral = KARMA_ROWS.findIndex(([most]) => most === 624);
      const rows: number[] = [];
      if (row >= neutral) for (let r = neutral; r <= row; r++) rows.push(r);
      else for (let r = neutral - 1; r >= row; r--) rows.push(r);
      const found: string[] = [];
      for (let c = 0; c <= column; c++)
        for (const r of rows) {
          const one = template(c, r);
          if (!found.includes(one)) found.push(one);
        }
      return found;
    }

    /** The title a skill gives: "Grandmaster Mage"; nothing below thirty. */
    function skillTitle(who: Being, skill: string): string | undefined {
      const level = SKILL_LEVELS.find(([least]) => who.baseSkill(skill) >= least);
      const called = SKILL_TITLES[skill];
      const words = level && (OWN_LEVELS[skill]?.[level[1]] ?? level[1]);
      return words && called
        ? `${words} ${who.female ? called.replace(/man$/, 'woman') : called}`
        : undefined;
    }

    /** What the paperdoll calls someone: "The Glorious Lord Bob, Grandmaster Mage". */
    function title(who: Being, beholder?: Being): string {
      const fame = fameOf(who);
      const { column, row } = placeOf(who);
      const text = fill(who, template(column, row));
      // A player's best skill (as they have learnt it, whatever they wear), for themselves and the famed.
      let skill: string | undefined;
      if (who.isPlayer && (!beholder || beholder.is(who) || fame >= 5000)) {
        const best = engine
          .skillNames()
          .reduce<[string, number]>(
            (top, name) => (who.baseSkill(name) > top[1] ? [name, who.baseSkill(name)] : top),
            ['', 0],
          );
        const level = SKILL_LEVELS.find(([least]) => best[1] >= least);
        const called = SKILL_TITLES[best[0]];
        const words = level && (OWN_LEVELS[best[0]]?.[level[1]] ?? level[1]);
        if (words && called)
          skill = `${words} ${who.female ? called.replace(/man$/, 'woman') : called}`;
      }
      // The titles a player has chosen, and a champion's title, have their say (titles.ts).
      const chosen = use<{
        paperdoll(
          who: Being,
          beholder: Being | undefined,
          parts: { fame: string; skill?: string },
        ): string | undefined;
      }>('titles')?.paperdoll(who, beholder, { fame: text, ...(skill ? { skill } : {}) });
      if (chosen !== undefined) return chosen;
      return skill ? `${text}, ${skill}` : text;
    }

    // ---- what earns and costs them ------------------------------------------

    onDeath((victim, killer) => {
      // A creature's fame and karma go to everyone who earned a right to its loot, and its killer (a pet's kill is its master's).
      if (!victim.isPlayer) {
        // Nor one that gives none: one whose death is no death, or that awards nothing for it (Despise's armies, game/features/despise/index.ts).
        if (
          victim.summoned ||
          !killer ||
          victim.noKillAwards ||
          victim.data['noFameAward'] === true
        )
          return;
        const by =
          !killer.isPlayer && killer.masterSerial !== undefined
            ? shard.being(killer.masterSerial)
            : killer;
        let fame = Math.trunc(fameOf(victim) / 100);
        let karma = -Math.trunc(karmaOf(victim) / 100);
        if (victim.map === mine.feluccaMap) {
          fame += Math.trunc(fame / 10) * 3;
          karma += Math.trunc(karma / 10) * 3;
        }
        const earners = new Map<number, Being>();
        if (by?.isPlayer) earners.set(by.serial, by);
        for (const serial of use<{ lootingRights(victim: Being): number[] }>(
          'corpses',
        )?.lootingRights(victim) ?? []) {
          const one = shard.being(serial);
          if (one?.isPlayer) earners.set(serial, one);
        }
        // Each earner's whole award is theirs, or shared among their party, a part each; one in two earners' parties has both parts.
        const shares = new Map<number, { who: Being; fame: number; karma: number }>();
        const add = (who: Being, fameShare: number, karmaShare: number): void => {
          const share = shares.get(who.serial) ?? { who, fame: 0, karma: 0 };
          share.fame += fameShare;
          share.karma += karmaShare;
          shares.set(who.serial, share);
        };
        const parties = use<{ membersOf(who: Being): Being[] }>('parties');
        for (const earner of earners.values()) {
          const party = parties?.membersOf(earner) ?? [earner];
          if (party.length <= 1) add(earner, fame, karma);
          else
            for (const member of party)
              add(member, Math.trunc(fame / party.length), Math.trunc(karma / party.length));
        }
        for (const share of shares.values()) {
          awardFame(share.who, share.fame);
          awardKarma(share.who, share.karma);
        }
        return;
      }
      // A player: each who fought them earns a share of their fame (without a word), and loses karma for an innocent's death.
      const law = engine.service<Law>('law');
      const recent = engine.now() - 30;
      const quarrels = victim.quarrels;
      const fought = new Set<number>([...quarrels.aggressors.keys(), ...quarrels.aggressed.keys()]);
      for (const serial of fought) {
        const entry = quarrels.aggressors.get(serial) ?? quarrels.aggressed.get(serial);
        const other = shard.being(serial);
        if (!other?.isPlayer || other.is(victim) || (entry && entry.at < recent)) continue;
        awardFame(other, Math.trunc(fameOf(victim) / 200), false);
        const notoriety = law?.notoriety(other, victim);
        if (notoriety === 1)
          awardKarma(
            other,
            karmaOf(other) > -2500 ? -850 : -110 - Math.trunc(karmaOf(victim) / 100),
          );
        else if (notoriety === 4 || notoriety === 6) awardKarma(other, 50);
      }
    });

    // Brought back to life: a tenth of one's fame.
    on('player.resurrected', (data) => {
      const who = shard.being(Number(data['serial']));
      if (who) awardFame(who, -Math.trunc(fameOf(who) / 10));
    });

    provide('fame', {
      fameOf,
      karmaOf,
      awardFame,
      awardKarma,
      karmaLocked,
      setKarmaLocked,
      title,
      lordly,
      fameKarmaTitles,
      skillTitle,
      fill,
    });
  },
  'Fame and karma: what earns and costs them, and the titles they give.',
);
