import { client, system, type Being } from '@uojs/server/scripting';

/**
 * Stats grow with use. Whenever a player's use of a skill set to rise passes
 * its roll for a gain, the stats that skill trains may rise, whether or not
 * the skill itself could (a grandmaster's, or one with every point spent, is
 * exercised as any other is). Before Mondain's Legacy, by the old rule: the
 * skill's own weights are tried in turn: strength, if its lock is up, at its strength weight in 33.3; failing
 * that dexterity; then intelligence. A miner grows strong, a thief nimble, a
 * mage clever.
 *
 * From Mondain's Legacy on, each such time has a one in twenty chance of raising a
 * stat, and then it is the skill's own: its primary stat (a smith's
 * strength), or its secondary (a smith's dexterity) where only that is set to
 * rise. With both set to rise, the secondary rises one time in four.
 *
 * A stat rises by one, to a hundred at most before Mondain's Legacy (each
 * stat's classic cap) and to 125 from it on, and the three together to the
 * player's stat cap: 225, or more by the Harrower's scrolls. At that cap a
 * stat rises only if another, set to fall, gives a point for it. Each stat
 * waits a moment between gains, half a second by default (a shard may set
 * the fifteen minutes the original rule had).
 */

/** Each skill's strength, dexterity and intelligence weights, by the skill's number. */
const WEIGHTS: readonly (readonly [str: number, dex: number, int: number])[] = [
  [0, 0.5, 0.5],
  [0.15, 0.15, 0.7],
  [0, 0, 1],
  [0, 0, 1],
  [0.75, 0.15, 0.1],
  [0.75, 0.25, 0],
  [0, 0, 0],
  [1, 0, 0],
  [0.6, 1.6, 0],
  [0, 0, 0],
  [2, 1.5, 1.5],
  [2, 0.5, 0],
  [0, 0.75, 0.75],
  [0, 2, 3],
  [0, 0.4, 0.6],
  [0, 0.25, 0.25],
  [0, 0, 1],
  [0.6, 0.6, 0.8],
  [0.5, 0.5, 0],
  [0, 0.2, 0.8],
  [1.625, 0.625, 0.25],
  [0, 0.8, 0.2],
  [0, 0.45, 0.05],
  [0, 0.2, 0.8],
  [0, 2, 0],
  [0, 0, 1.5],
  [0.25, 0.25, 0.5],
  [0, 0, 0],
  [0, 2.5, 0],
  [0, 0.8, 0.2],
  [0, 0.4, 1.6],
  [0.25, 0.75, 0],
  [0, 0, 1],
  [0, 1, 0],
  [0.38, 1.63, 0.5],
  [1.4, 0.2, 0.4],
  [0.2, 0, 0.8],
  [0.5, 0.2, 0.3],
  [0, 1.25, 1.25],
  [0.8, 0.4, 0.8],
  [0.75, 0.25, 0],
  [0.9, 0.1, 0],
  [0.45, 0.55, 0],
  [0.9, 0.1, 0],
  [2, 0, 0],
  [2, 0, 0],
];
const STATS = ['str', 'dex', 'int'] as const;
type Stat = (typeof STATS)[number];

/** From Mondain's Legacy on: each skill's primary and secondary stat, by the skill's number. */
const PRIMARY_SECONDARY: readonly (readonly [primary: Stat, secondary: Stat])[] = [
  ['int', 'dex'], // Alchemy
  ['int', 'str'], // Anatomy
  ['int', 'str'], // Animal Lore
  ['int', 'dex'], // Item Identification
  ['int', 'str'], // Arms Lore
  ['dex', 'str'], // Parrying
  ['dex', 'int'], // Begging
  ['str', 'dex'], // Blacksmithy
  ['dex', 'str'], // Bowcraft/Fletching
  ['int', 'dex'], // Peacemaking
  ['dex', 'int'], // Camping
  ['str', 'dex'], // Carpentry
  ['int', 'dex'], // Cartography
  ['int', 'dex'], // Cooking
  ['int', 'dex'], // Detecting Hidden
  ['dex', 'int'], // Discordance
  ['int', 'str'], // Evaluating Intelligence
  ['int', 'dex'], // Healing
  ['dex', 'str'], // Fishing
  ['int', 'dex'], // Forensic Evaluation
  ['int', 'dex'], // Herding
  ['dex', 'int'], // Hiding
  ['int', 'dex'], // Provocation
  ['int', 'dex'], // Inscription
  ['dex', 'int'], // Lockpicking
  ['int', 'str'], // Magery
  ['str', 'dex'], // Resisting Spells
  ['str', 'dex'], // Tactics
  ['dex', 'int'], // Snooping
  ['dex', 'int'], // Musicianship
  ['int', 'dex'], // Poisoning
  ['dex', 'str'], // Archery
  ['int', 'str'], // Spirit Speak
  ['dex', 'int'], // Stealing
  ['dex', 'int'], // Tailoring
  ['str', 'int'], // Animal Taming
  ['int', 'str'], // Taste Identification
  ['dex', 'int'], // Tinkering
  ['int', 'dex'], // Tracking
  ['int', 'dex'], // Veterinary
  ['str', 'dex'], // Swordsmanship
  ['str', 'dex'], // Mace Fighting
  ['dex', 'str'], // Fencing
  ['str', 'dex'], // Wrestling
  ['str', 'dex'], // Lumberjacking
  ['str', 'dex'], // Mining
  ['int', 'str'], // Meditation
  ['dex', 'int'], // Stealth
  ['dex', 'int'], // Remove Trap
  ['int', 'str'], // Necromancy
  ['dex', 'int'], // Focus
  ['str', 'int'], // Chivalry
  ['str', 'int'], // Bushido
  ['dex', 'int'], // Ninjitsu
  ['int', 'str'], // Spellweaving
  ['str', 'int'], // Mysticism
  ['int', 'str'], // Imbuing
  ['dex', 'str'], // Throwing
];
/** From Mondain's Legacy on, the chance a gain in a skill raises a stat at all. */
const ML_STAT_CHANCE = 0.05;

export default system(
  'stat-gain',
  ({ engine, settings, onSkillExercised, onLogout }) => {
    const mine = settings({
      statMost: {
        label: 'Highest a single stat may rise by use',
        type: 'number',
        help: '125 in every era, as the game has it.',
        default: 125,
        min: 10,
        max: 250,
      },
      waitSeconds: {
        label: 'Wait between gains in one stat',
        help: 'Half a second by default; the original rule was fifteen minutes.',
        type: 'number',
        default: 0.5,
        min: 0,
        max: 3600,
        step: 0.5,
        unit: 'seconds',
      },
    });
    /** When each player last rose in each stat, by the game clock in seconds. */
    const last = new Map<string, number>();

    const canLower = (who: Being, stat: Stat): boolean =>
      who.statLocks[stat] === 'down' && who.rawStats[stat] > 10;

    function raise(who: Being, stat: Stat): void {
      const key = `${who.serial}:${stat}`;
      const now = engine.now();
      if (now - (last.get(key) ?? -Infinity) < mine.waitSeconds) return;
      const raw = who.rawStats;
      if (raw[stat] >= mine.statMost) return;
      const atCap = raw.str + raw.dex + raw.int >= who.statCap;
      if (atCap) {
        // One of the others, set to fall, gives a point: the lower of them.
        const [a, b] = STATS.filter((one) => one !== stat) as [Stat, Stat];
        const give =
          canLower(who, a) && (raw[a] < raw[b] || !canLower(who, b))
            ? a
            : canLower(who, b)
              ? b
              : undefined;
        if (!give) return;
        who.setRawStat(give, raw[give] - 1);
      }
      last.set(key, now);
      who.setRawStat(stat, who.rawStats[stat] + 1);
    }

    onSkillExercised((who, name) => {
      if (!who.isPlayer) return;
      const skill = (client.skills as readonly string[]).indexOf(name);
      if (engine.era.atLeast('ml')) {
        const stats = PRIMARY_SECONDARY[skill];
        if (!stats || Math.random() >= ML_STAT_CHANCE) return;
        const [primary, secondary] = stats;
        const up = (stat: Stat): boolean => who.statLocks[stat] === 'up';
        if (up(primary) && up(secondary))
          return raise(who, Math.floor(Math.random() * 4) === 0 ? secondary : primary);
        if (up(primary)) return raise(who, primary);
        if (up(secondary)) return raise(who, secondary);
        return;
      }
      const weights = WEIGHTS[skill];
      if (!weights) return;
      for (const [i, stat] of STATS.entries()) {
        if (who.statLocks[stat] === 'up' && weights[i]! / 33.3 > Math.random())
          return raise(who, stat);
      }
    });
    // Nobody's waits are kept once they have left.
    onLogout(({ serial }) => {
      for (const stat of STATS) last.delete(`${serial}:${stat}`);
    });
  },
  "Stats grow with use: each use of a skill that passes its roll for a gain, even at the skill's cap, may raise strength, dexterity or intelligence (by the skill's weights before Mondain's Legacy, and from it on now and then the skill's own primary or secondary stat), within the caps and as the stat locks say.",
);
