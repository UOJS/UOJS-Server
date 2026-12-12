import {
  castsSpells,
  creature,
  lootPack,
  type Creature,
  type CreatureScript,
  type ResistKind,
} from '@uojs/server/scripting';
import { NAMES, SHAMAN_NAMES } from '../../creatures/monsters/humanoids/savages.ts';
import {
  FISTS,
  MASTERY_WAIT,
  TRIBES,
  TRIBE_RESISTS,
  dressAs,
  masteryAbilitiesFor,
  tribeOf,
  type Rank,
  type Tribe,
} from './_tribes.ts';

/**
 * The people of the Valley of Eodon's six tribes (Time of Legends, Publish
 * 90): their warriors, shamans and chieftains, each of the tribe its spawn
 * point names ("Kurak"; one made without, of a tribe at random), dressed and
 * armed as its tribe and rank are (_tribes.ts), and named so ("Ghrom
 * the Kurak warrior", "Jexa the Urali shaman", "Kahl the Sakkhra chieftess").
 *
 * - They are of good standing: to attack one is a crime. They go for nobody,
 *   but whoever does them harm, their kin near by join in (tribes.ts).
 * - Each fights with what it holds: its weapon's skill and its two special
 *   moves (four times in ten as its swings begin), a Sakkhra archer from
 *   seven tiles off; an Urali warrior with her shield and her fists. Every
 *   ten to sixty seconds of a fight it uses one of the abilities of that
 *   skill's mastery (game/skills/mastery-abilities.ts), as a master of the third volume.
 * - A warrior: 2,500 hit points, 150 strength and dexterity, 100 to 120 in
 *   the fighting skills, Tactics, Anatomy and Resisting Spells, 120 Parrying;
 *   12,000 fame and 8,000 karma; two rich loot packs. A shaman: 2,500 hit
 *   points, 200 to 250 intelligence, 120 Magery and Evaluating Intelligence,
 *   casting spells from seven tiles off; 60 to 70 gold, a reagent or three
 *   and three to five bandages. A chieftain: 4,500 hit points, 200 strength
 *   and dexterity, 120 in all its fighting skills; 18,000 fame; two filthy
 *   rich loot packs. Their resistances are their tribe's; the Barrab shrug
 *   off poison to deadly. Each would guard a treasure of the second level.
 * - Their weapons are blessed, and what they wear stays on them.
 *
 * (The reference server gives a chieftain two thousand dexterity, which is
 * taken for a slip of a zero; and names every one a "chieftan", as its
 * spawn files spell the kind.)
 *
 * From the Myrmidex Threat (Publish 93: features/myrmidex-threat/index.ts) the
 * Barrab are of the Myrmidex's side and the other five of the Eodonians':
 * each goes for anyone of the other side in sight, and in the Myrmidex Pits
 * anyone may attack them.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */

const random = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

/** Makes one what its tribe and rank make it. */
function become(self: Creature, rank: Rank, tribe: Tribe): void {
  self.data['tribe'] = tribe;
  const { female, arm } = dressAs(self, rank, tribe);
  const names = rank === 'shaman' ? [...NAMES, ...SHAMAN_NAMES] : NAMES;
  const title = rank === 'chieftain' ? (female ? 'chieftess' : 'chieftain') : rank;
  self.rename(`${names[random(0, names.length - 1)]} the ${tribe} ${title}`);
  // Its tribe's resistances, each rolled within its range, and kept to be laid on again after a restart.
  self.data['tribeResists'] = Object.fromEntries(
    Object.entries(TRIBE_RESISTS[tribe]).map(([kind, [low, high]]) => [kind, random(low, high)]),
  );
  layResists(self);
  const fights = arm ?? FISTS;
  self.data['weaponSkill'] = fights.skill;
  self.data['weaponMoves'] = [...fights.moves];
  // A shaman keeps seven tiles off to cast; an archer shoots from as far.
  self.setRanged(arm?.ranged ? { ...arm.ranged } : undefined);
  self.data['built'] = true;
}

/** Its tribe's resistances, as rolled (one from before they were kept rolls them again), laid on it: a laid change is not saved. */
function layResists(self: Creature): void {
  let rolled = self.data['tribeResists'];
  const tribe = tribeOf(self.data['tribe']);
  if ((typeof rolled !== 'object' || rolled === null) && tribe) {
    rolled = Object.fromEntries(
      Object.entries(TRIBE_RESISTS[tribe]).map(([kind, [low, high]]) => [kind, random(low, high)]),
    );
    self.data['tribeResists'] = rolled;
  }
  if (typeof rolled === 'object' && rolled !== null)
    self.setResistMod('eodon tribe', { ...(rolled as Partial<Record<ResistKind, number>>) });
}

/** The tribe its spawn point named, or one at random. */
const spawnTribe = (self: Creature): Tribe => {
  const args = self.data['spawnArgs'];
  return (
    (Array.isArray(args) ? tribeOf(args[0]) : undefined) ?? TRIBES[random(0, TRIBES.length - 1)]!
  );
};

/** Uses one of its weapon's mastery's abilities now and then in a fight. */
function useMastery(self: Creature): void {
  if (!self.target || self.target.dead || self.casting) return;
  const now = self.engine.now();
  if (now < Number(self.data['nextMastery'] ?? 0)) return;
  self.data['nextMastery'] = now + random(MASTERY_WAIT[0], MASTERY_WAIT[1]);
  const abilities = masteryAbilitiesFor(String(self.data['weaponSkill'] ?? 'Wrestling'));
  const spell = abilities[random(0, abilities.length - 1)];
  if (spell === undefined) return;
  self.engine
    .service<{ creatureUse(creature: unknown, spell: number): boolean }>('mastery-abilities')
    ?.creatureUse(self, spell);
}

const tribesman = (
  rank: Rank,
  script: CreatureScript,
  roll: (self: Creature) => void,
): CreatureScript => ({
  ...script,
  bodies: [0x190, 0x191],
  aggroRange: 0,
  notoriety: 'innocent',
  // Blue, yet no crime to fight: the tribes are fought freely.
  initialInnocent: true,
  karma: 8000,
  treasureLevel: 2,
  since: 'tol',
  onSpawn(self) {
    // Its numbers are rolled within their ranges as it is made.
    roll(self);
    // Its spawn point says its tribe as it is made; one made otherwise is of one at random.
    self.after(0, () => {
      if (self.data['built'] !== true) become(self, rank, spawnTribe(self));
    });
  },
  onRestore(self) {
    if (self.data['built'] === true) layResists(self);
  },
  onOrder(self, what) {
    if (what === 'spawn args') become(self, rank, spawnTribe(self));
  },
  onThink(self) {
    useMastery(self);
  },
  onDeath(self, killer, corpse) {
    // In the Myrmidex Pits its body is the battle's (features/myrmidex-threat/index.ts).
    self.engine
      .service<{ fallen(self: unknown, killer: unknown, corpse: unknown): void }>('myrmidex-threat')
      ?.fallen(self, killer, corpse);
  },
});

const FIGHTING = ['Swordsmanship', 'Fencing', 'Mace Fighting', 'Archery'] as const;
/** Its fighting skills, each from one number to another, as it is made. */
const rollSkills = (self: Creature, skills: readonly string[], low: number, high: number): void => {
  for (const skill of skills) self.setSkill(skill, random(low, high));
};

const warrior = creature(
  'tribe warrior',
  tribesman(
    'warrior',
    {
      name: 'a tribal warrior',
      hits: [2500, 2500],
      damage: [10, 23],
      flees: 0.2,
      fleesByChance: true,
      str: 150,
      dex: 150,
      int: 75,
      stepSeconds: 0.2,
      wrestling: 110,
      tactics: 110,
      anatomy: 110,
      skills: {
        Swordsmanship: 110,
        Fencing: 110,
        'Mace Fighting': 110,
        Archery: 110,
        'Resisting Spells': 110,
        Parrying: 120,
      },
      fame: 12000,
      loot: [...lootPack('rich', 2)],
    },
    (self) =>
      rollSkills(
        self,
        [...FIGHTING, 'Wrestling', 'Tactics', 'Anatomy', 'Resisting Spells'],
        100,
        120,
      ),
  ),
);

const shaman = creature(
  'tribe shaman',
  tribesman(
    'shaman',
    {
      name: 'a tribal shaman',
      hits: [2500, 2500],
      damage: [10, 15],
      flees: 0.2,
      fleesByChance: true,
      str: 125,
      dex: 88,
      int: 225,
      stepSeconds: 0.2,
      wrestling: 100,
      tactics: 100,
      anatomy: 100,
      skills: {
        Swordsmanship: 100,
        Fencing: 100,
        'Mace Fighting': 100,
        Archery: 100,
        'Resisting Spells': 100,
        Magery: 120,
        'Evaluating Intelligence': 120,
      },
      fame: 12000,
      gold: [60, 70],
      abilities: [castsSpells({ range: 7 })],
      loot: [
        { item: 'bandage', amount: [3, 5] },
        {
          item: [
            'black pearl',
            'bloodmoss',
            'garlic',
            'ginseng',
            'mandrake root',
            'nightshade',
            "spiders' silk",
            'sulfurous ash',
          ],
          amount: [1, 3],
        },
      ],
    },
    (self) => {
      self.setBaseStat('dex', random(75, 100));
      self.setBaseStat('int', random(200, 250));
    },
  ),
);

const chieftain = creature(
  'tribe chieftan',
  tribesman(
    'chieftain',
    {
      name: 'a tribal chieftain',
      hits: [4500, 4500],
      damage: [15, 28],
      flees: 0.2,
      fleesByChance: true,
      str: 200,
      dex: 200,
      int: 225,
      stepSeconds: 0.2,
      wrestling: 120,
      tactics: 120,
      anatomy: 120,
      skills: {
        Swordsmanship: 120,
        Fencing: 120,
        'Mace Fighting': 120,
        Archery: 120,
        'Resisting Spells': 120,
        Parrying: 120,
      },
      fame: 18000,
      loot: [...lootPack('filthy rich', 2)],
    },
    (self) => self.setBaseStat('int', random(200, 250)),
  ),
);

export default [warrior, shaman, chieftain];
