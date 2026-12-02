import { creature, type Being } from '@uojs/server/scripting';
import { look, type Colour } from '../people/_giver.ts';
import { mlQuest, mlQuester, type MlQuests } from './_ml-quests.ts';
import { MASTERY_SKILL, masteries } from '../skills/_masteries.ts';

/**
 * The bard masteries' quests, from Stygian Abyss's Publish 66 (27 May 2010):
 * three knights at Britain's Conservatory of Music, on both facets, each
 * with the one quest that wins a bard the mastery of a skill. "This quest is
 * the single quest required for a player to unlock the ... mastery abilities
 * for bards", and it may be done again and again to win it back.
 *
 * - Sir Berran the Song Weilder: Wielding the Sonic Blade, to discord five
 *   goats. Discordance.
 * - Sir Felean the Spirit Soother: The Beacon of Harmony, to calm five
 *   mongbats. Peacemaking.
 * - Sir Hareus the Battle Rouser: Indoctrination of a Battle Rouser, to set
 *   rabbits upon five wandering healers, good or evil (it is no crime to,
 *   for this quest: game/skills/barding.ts). Provocation.
 *
 * Each is offered only to a master of the skill and of Musicianship, ninety
 * points of each learnt (1115703), and not to one who holds either of the
 * others (1115702). Each one done (1115749, 1115747 and 1115748 count down
 * what is left) gives the mastery whole, which is then the bard's, and a
 * Book of Masteries. Mastering one forgets another: there is one mastery to
 * a bard (game/skills/). The knights are placed by the world's spawns, at
 * the Conservatory's upper floor (1449, 1553, 51).
 */

const KEYS = {
  Discordance: 'wielding the sonic blade',
  Peacemaking: 'the beacon of harmony',
  Provocation: 'indoctrination of a battle rouser',
} as const;
type BardSkill = keyof typeof KEYS;
const quests = (who: Being): MlQuests | undefined => who.engine.service<MlQuests>('ml-quests');

/** When each bard was last told why a knight has nothing for them, and what: a knight asked once says it once. */
const told = new Map<number, { cliloc: number; at: number }>();
function refuse(who: Being, cliloc: number): false {
  const last = told.get(who.serial);
  const now = Date.now();
  if (!last || last.cliloc !== cliloc || now - last.at > 500) who.tellCliloc(cliloc);
  // Only the last half second matters: what is older is forgotten, whoever it was told.
  for (const [serial, one] of told) if (now - one.at > 500) told.delete(serial);
  told.set(who.serial, { cliloc, at: now });
  return false;
}

/** A master of the skill and of Musicianship, holding none of the other two. */
function mayBeOffered(who: Being, skill: BardSkill): boolean {
  if (who.baseSkill('Musicianship') < MASTERY_SKILL || who.baseSkill(skill) < MASTERY_SKILL)
    return refuse(who, 1115703); // Your skills in this focus area are less than the required master level. (90 minimum)
  const held = quests(who);
  if (
    (Object.keys(KEYS) as BardSkill[]).some(
      (other) => other !== skill && held?.holds(who, KEYS[other]),
    )
  )
    return refuse(who, 1115702); // You must quit your other mastery quests before engaging on a new one.
  return true;
}

function bardQuest(
  skill: BardSkill,
  words: {
    title: number;
    description: number;
    refuse: number;
    complete: number;
    recognition: number;
    line: string;
  },
): void {
  mlQuest({
    key: KEYS[skill],
    title: words.title,
    description: words.description,
    refuse: words.refuse,
    uncomplete: words.refuse,
    complete: words.complete,
    since: 'sa',
    objectives: [{ kind: 'simple', lines: [words.line], amount: 5 }],
    rewards: [
      // Recognition for mastery of ...: the mastery itself, whole.
      { name: words.recognition, give: (who) => void masteries(who)?.learn(who, skill, 3) },
      { item: 'book of masteries', name: 1028794 }, // Book of Masteries
    ],
    canOffer: (who) => mayBeOffered(who, skill),
  });
}

bardQuest('Discordance', {
  title: 1115696, // Wielding the Sonic Blade
  description: 1115697,
  refuse: 1115700, // You must strive to spread discord.
  complete: 1115701,
  recognition: 1115699, // Recognition for mastery of song wielding.
  line: 'Discord five goats.',
});
bardQuest('Peacemaking', {
  title: 1115677, // The Beacon of Harmony
  description: 1115676,
  refuse: 1115680, // To deliver peace you must persevere.
  complete: 1115681,
  recognition: 1115679, // Recognition for mastery of spirit soothing.
  line: 'Calm five mongbats.',
});
bardQuest('Provocation', {
  title: 1115657, // Indoctrination of a Battle Rouser
  description: 1115656,
  refuse: 1115660, // To inspire you must persevere.
  complete: 1115661,
  recognition: 1115659, // Recognition for mastery of battle rousing.
  line: 'Incite rabbits into battle with 5 wandering healers.',
});

mlQuester('sir berran', { quests: [KEYS.Discordance] });
mlQuester('sir felean', { quests: [KEYS.Peacemaking] });
mlQuester('sir hareus', { quests: [KEYS.Provocation] });

/** A knight of the Conservatory: a chain tunic of his colour, a body sash, pants, shoes and a halberd. */
const knight = (
  name: string,
  title: string,
  tunic: number,
  sash: number,
  pants: Colour,
  legs: 'long' | 'short',
  shoes: Colour,
) =>
  look({
    name,
    title,
    female: false,
    hair: ['random', 'hair'],
    stats: [125, 100, 25],
    stands: true,
    since: 'sa',
    wears: [
      [0x13bf, 13, tunic], // a chain tunic
      [0x1541, 17, sash], // a body sash
      [legs === 'long' ? 0x1539 : 0x152e, 4, pants],
      [0x170f, 3, shoes], // shoes
      [0x143e, 2, 0], // a halberd
    ],
  });

export default [
  creature('sir berran', knight('Sir Berran', 'the Song Weilder', 0x2bf, 0x355, 0, 'short', 0)),
  creature(
    'sir felean',
    knight('Sir Felean', 'the Spirit Soother', 0x35, 0x498, 0, 'long', 'neutral'),
  ),
  creature(
    'sir hareus',
    knight('Sir Hareus', 'the Battle Rouser', 0x30a, 0x355, 'dyed', 'long', 'neutral'),
  ),
];
