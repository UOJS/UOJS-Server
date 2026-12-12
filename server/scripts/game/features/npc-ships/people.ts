import { castsSpells, creature, lootPack, type Creature, type Thing } from '@uojs/server/scripting';
import { between, harm } from '../../creatures/named/_sa-bosses.ts';
import { LAYER, bePerson, clothesToCorpse, hue, oneOf, wear } from '../../people/_people.ts';

/**
 * High Seas' pirates and merchants (Publish 68: "NPC Pirate and Merchant
 * Ships", "Unique Crews and loot"), who sail their own galleons
 * (game/features/npc-ships/index.ts, which puts them out, steers them and fires
 * their guns).
 *
 * - **A pirate captain**, "the dread pirate": a man or a woman, always
 *   reckoned a murderer, who goes for the weakest within twenty-five tiles,
 *   at sea; in a fancy shirt with a shirt over it, boots, a cloak, a bandana
 *   or a tricorne hat, and most often a longsword, cutlass, broadsword or
 *   dagger. Named in the client's words as the bounty board names him
 *   ("~1_val~ ~2_val~ ~3_val~", game/features/npc-ships/). A super boss's loot twice.
 * - **His orcish crew**: a third of them mages, the rest archers or
 *   bombers in like number. A bomber throws a bomb at whoever it fights
 *   within twelve tiles every five to fifteen seconds (three, one time in
 *   two of its throws, three times in four), ten to twenty of fire a second
 *   after; an archer shoots with a composite bow, a crossbow, a bow or a
 *   heavy crossbow, and packs twenty-five arrows or bolts to match. The mages
 *   resist poison and energy better (30 to 40) than the others (15 to 25,
 *   20 to 30). Their bodies are "a glowing orc corpse".
 * - **A merchant captain**, "the merchant captain", and **his crew**, "the
 *   merchant": of good standing (innocent) though setting on them is no
 *   crime, fighting only those who set on them; the captain with a dagger, the crew with the same four bows and
 *   twenty-five arrows or bolts to match, a third of them mages.
 *
 * None of them is put anywhere by the world's spawns.
 */

const ARROW = 0x0f42;
const BOMB = 0x1c19;
/** What a crewman shoots with: a composite bow, a crossbow, a bow or a heavy crossbow, as likely as each other. */
const BOWS = [0x26c2, 0x0f50, 0x13b2, 0x13fd] as const;
/** The crossbows among them, which shoot bolts. */
const CROSSBOWS = new Set<number>([0x0f50, 0x13fd]);
const BOLT = 0x1bfe;
/**
 * A crewman takes up one of the four bows, and packs twenty-five of what it shoots: arrows for a bow or composite
 * bow, bolts for a crossbow or heavy crossbow. One who shoots, shoots what it takes.
 */
/** The twenty-five arrows or bolts a crewman with a bow leaves on its corpse. */
function leaveAmmunition(self: Creature, corpse: Thing | undefined): void {
  const ammunition = self.data['ammunition'];
  if (ammunition === 'arrow' || ammunition === 'bolt') corpse?.add(ammunition, 25);
}
function takeBow(self: Creature, shoots: boolean): void {
  const bow = oneOf(BOWS);
  self.dress(bow, LAYER.twoHanded);
  const crossbow = CROSSBOWS.has(bow);
  self.data['ammunition'] = crossbow ? 'bolt' : 'arrow';
  if (shoots) self.setRanged({ range: 10, effect: crossbow ? BOLT : ARROW });
}

/** A pirate's shirt: one of the dark reds and browns the game gives (2498 to 2644). */
const pirateShirt = (): number => between(2498, 2644);

const captain = creature('pirate captain', {
  name: 'a pirate captain',
  bodies: [400, 401],
  hits: [4500, 5000],
  damage: [23, 35],
  str: 625,
  dex: 150,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 117,
  tactics: 117,
  anatomy: 117,
  skills: {
    Fencing: 117.5,
    'Mace Fighting': 117.5,
    Swordsmanship: 117.5,
    'Resisting Spells': 117.5,
  },
  resists: {
    physical: [45, 55],
    fire: [45, 55],
    cold: [45, 55],
    poison: [45, 55],
    energy: [45, 55],
  },
  aggroRange: 25,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 22000,
  karma: -22000,
  loot: lootPack('super boss', 2),
  since: 'hs',
  onSpawn(self) {
    bePerson(self, 'the dread pirate');
    wear(self, 'boots');
    self.dress(0x1517, LAYER.outerTorso, { hue: pirateShirt() }); // a shirt, worn over
    wear(self, 'fancyShirt');
    wear(self, oneOf(['bandana', 'tricorneHat'] as const), hue.neutral());
    wear(self, 'cloak', hue.neutral());
    const arm = oneOf([
      'longsword',
      'cutlass',
      'broadsword',
      undefined,
      undefined,
      'dagger',
      undefined,
    ] as const);
    if (arm) wear(self, arm);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

/** An orc of a pirate's crew: so strong, so armoured, and so skilled, by what it does aboard. */
function orcishCrew(
  key: string,
  body: number,
  numbers: {
    str: number;
    dex: number;
    int: number;
    damage: readonly [number, number];
    wrestling: number;
    tactics: number;
    skills: Record<string, number>;
    resists: {
      physical: [number, number];
      fire: [number, number];
      cold: [number, number];
      /** The mage's own; the others' are 15-25 and 20-30. */
      poison?: [number, number];
      energy?: [number, number];
    };
    damageTypes?: { physical: number; fire: number };
  },
  extra: Partial<Parameters<typeof creature>[1]> = {},
) {
  return creature(key, {
    name: 'an orcish crew',
    bodies: [body],
    hits: [2000, 2000],
    damage: numbers.damage,
    str: numbers.str,
    dex: numbers.dex,
    int: numbers.int,
    stepSeconds: 0.4,
    wrestling: numbers.wrestling,
    tactics: numbers.tactics,
    skills: { ...numbers.skills, 'Detecting Hidden': 42.5 },
    resists: {
      ...numbers.resists,
      poison: numbers.resists.poison ?? [15, 25],
      energy: numbers.resists.energy ?? [20, 30],
    },
    ...(numbers.damageTypes ? { damageTypes: numbers.damageTypes } : {}),
    aggroRange: 10,
    notoriety: 'murderer',
    fame: 8000,
    karma: -8000,
    sound: 1114,
    loot: lootPack('ultra rich', 2),
    since: 'hs',
    onDeath(self, _killer, corpse) {
      corpse?.rename('a glowing orc corpse');
      leaveAmmunition(self, corpse);
    },
    ...extra,
  });
}

const crewMage = orcishCrew(
  'orcish crew mage',
  0x8c,
  {
    str: 150,
    dex: 140,
    int: 180,
    damage: [4, 14],
    wrestling: 50,
    tactics: 55,
    skills: {
      Magery: 65,
      'Evaluating Intelligence': 67.5,
      Meditation: 80,
      Focus: 90,
      'Resisting Spells': 70,
    },
    resists: {
      physical: [30, 40],
      fire: [30, 40],
      cold: [20, 30],
      poison: [30, 40],
      energy: [30, 40],
    },
  },
  { abilities: [castsSpells()] },
);

const crewBomber = orcishCrew(
  'orcish crew bomber',
  0xb6,
  {
    str: 175,
    dex: 100,
    int: 85,
    damage: [1, 8],
    wrestling: 75,
    tactics: 77.5,
    skills: { 'Resisting Spells': 77.5 },
    resists: { physical: [20, 30], fire: [30, 40], cold: [15, 25] },
    damageTypes: { physical: 75, fire: 25 },
  },
  {
    onThink(self: Creature) {
      const target = self.target;
      if (!target || target.dead || target.map !== self.map || self.distanceTo(target) > 12) return;
      if (!self.lineTo(target)) return;
      const next = Number(self.data['nextBomb'] ?? 0);
      if (self.engine.now() < next) return;
      const thrown = Number(self.data['bombs'] ?? 0) + 1;
      self.data['bombs'] = thrown;
      self.shoot(target, BOMB);
      self.after(1, () => {
        if (target.dead || target.gone) return;
        target.sound(0x11d);
        harm(self, target, between(10, 20), { fire: 100 });
      });
      // Three times in four, every second throw follows the first quickly.
      const quick = thrown % 2 === 1 && Math.random() <= 0.75;
      self.data['nextBomb'] = self.engine.now() + (quick ? 3 : 5 + Math.random() * 10);
    },
  },
);

const crewArcher = orcishCrew(
  'orcish crew archer',
  0xb5,
  {
    str: 115,
    dex: 115,
    int: 50,
    damage: [5, 7],
    wrestling: 0,
    tactics: 62.5,
    skills: { Archery: 110, Anatomy: 72.5, Healing: 70, 'Resisting Spells': 60 },
    resists: { physical: [20, 35], fire: [30, 40], cold: [15, 25] },
  },
  {
    ranged: { range: 10, effect: ARROW },
    onSpawn(self: Creature) {
      takeBow(self, true);
    },
  },
);

const merchantCaptain = creature('merchant captain', {
  name: 'a merchant captain',
  bodies: [400, 401],
  hits: [4500, 5000],
  damage: [23, 35],
  str: 625,
  dex: 150,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 117,
  tactics: 117,
  anatomy: 117,
  skills: {
    Fencing: 117.5,
    'Mace Fighting': 117.5,
    Swordsmanship: 117.5,
    'Resisting Spells': 117.5,
  },
  resists: {
    physical: [45, 55],
    fire: [45, 55],
    cold: [45, 55],
    poison: [45, 55],
    energy: [45, 55],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  // Innocent to look at, but fair game: setting on him is no crime.
  initialInnocent: true,
  fame: 22000,
  karma: -22000,
  loot: lootPack('super boss', 2),
  since: 'hs',
  onSpawn(self) {
    bePerson(self, 'the merchant captain');
    wear(self, self.female ? 'skirt' : 'shortPants', hue.neutral());
    wear(self, 'sandals');
    wear(self, 'fancyShirt', hue.neutral());
    wear(self, oneOf(['wideBrimHat', 'tricorneHat'] as const), hue.neutral());
    wear(self, 'cloak', hue.neutral());
    wear(self, 'dagger');
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

/** A merchant's crewman, an archer, or a mage one time in three. */
function merchantCrew(key: string, mage: boolean) {
  return creature(key, {
    name: 'a merchant',
    bodies: [400, 401],
    hits: [250, 400],
    damage: [15, 25],
    str: 112,
    dex: 137,
    int: 325,
    stepSeconds: 0.4,
    wrestling: 110,
    tactics: 110,
    anatomy: 110,
    skills: {
      Archery: 110,
      Chivalry: 110,
      Focus: 110,
      ...(mage
        ? {
            Magery: 110,
            'Evaluating Intelligence': 110,
            Meditation: 110,
            'Resisting Spells': 110,
          }
        : {}),
    },
    resists: {
      physical: [45, 55],
      fire: [45, 55],
      cold: [45, 55],
      poison: [45, 55],
      energy: [45, 55],
    },
    damageTypes: { physical: 70 },
    aggroRange: 0,
    notoriety: 'innocent',
    initialInnocent: true,
    fame: 8000,
    karma: 8000,
    loot: lootPack('ultra rich', 2),
    since: 'hs',
    ...(mage ? { abilities: [castsSpells()] } : { ranged: { range: 10, effect: ARROW } }),
    onSpawn(self) {
      bePerson(self, 'the merchant');
      wear(self, self.female ? 'skirt' : 'shortPants', hue.neutral());
      takeBow(self, !mage);
      wear(self, 'tricorneHat');
      wear(self, 'fancyShirt');
      wear(self, 'boots', hue.neutral());
      self.dress(0x1087, 18, {}); // gold earrings
    },
    onDeath(self, _killer, corpse) {
      clothesToCorpse(self, corpse);
      leaveAmmunition(self, corpse);
    },
  });
}

export default [
  captain,
  crewMage,
  crewBomber,
  crewArcher,
  merchantCaptain,
  merchantCrew('merchant crew', false),
  merchantCrew('merchant crew mage', true),
];
