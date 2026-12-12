import {
  castsSpells,
  creature,
  fireBreath,
  lootPack,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';
import { shameDrops } from '../../../features/shame/_data.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import {
  EVIL_MAGE_NAMES,
  bePerson,
  clothesToCorpse,
  oneOf,
  wear,
} from '../../../people/_people.ts';

/**
 * The mages of High Seas' revamped Shame (Publish 73): the burning mage and
 * the crazed mage, men in robes, and the corrupted and vile mages, of the
 * evil mages' kind. Every one is always reckoned a murderer, goes for anyone
 * near, casts, and rummages through corpses; the burning mage breathes fire.
 *
 * Whoever harms one of them with a spell may have their mana tainted
 * (game/features/shame/index.ts): the burning and the crazed half the time, the
 * corrupted and the vile one time in ten. Slain in Shame, a third of them
 * leave crystals of Shame: the burning four, the crazed five, the others three.
 * The burning mage carries 31 of a reagent, the corrupted and the vile six.
 */

const mage = (
  title: string,
  numbers: Omit<CreatureScript, 'onSpawn' | 'onDeath'>,
  dress: (self: Creature) => void,
): CreatureScript => ({
  stepSeconds: 0.2,
  aggroRange: 10,
  notoriety: 'murderer',
  rummages: true,
  since: 'hs',
  ...numbers,
  onSpawn(self) {
    dress(self);
    if (!self.name.includes(title)) self.rename(`${self.name} ${title}`);
  },
  onDeath(self, killer, corpse) {
    clothesToCorpse(self, corpse);
    shameDrops(self, killer, corpse);
  },
});

export default [
  creature(
    'burning mage',
    mage(
      'the burning',
      {
        name: 'a burning mage',
        bodies: [400],
        hits: [3000, 3000],
        damage: [10, 15],
        flees: 0.2,
        fleesByChance: true,
        str: 112,
        dex: 100,
        int: 700,
        wrestling: 120,
        tactics: 110,
        skills: {
          'Resisting Spells': 132.5,
          Magery: 125,
          'Evaluating Intelligence': 125,
        },
        resists: {
          physical: [50, 60],
          fire: [50, 60],
          cold: [50, 60],
          poison: [50, 60],
          energy: [50, 60],
        },
        damageTypes: { physical: 50, fire: 50 },
        fame: 22000,
        karma: -22000,
        abilities: [castsSpells(), fireBreath()],
        loot: [
          ...lootPack('ultra rich', 2),
          ...lootPack('high scrolls', [5, 20]),
          { item: REAGENTS, amount: 31 },
        ],
      },
      (self) => {
        bePerson(self, undefined, { skin: false });
        self.setHue(1281);
        wear(self, 'robe', 1156);
        wear(self, 'sandals');
      },
    ),
  ),
  creature(
    'crazed mage',
    mage(
      'the crazed',
      {
        name: 'a crazed mage',
        bodies: [400],
        hits: [3500, 3500],
        damage: [15, 21],
        flees: 0.2,
        fleesByChance: true,
        str: 312,
        dex: 100,
        int: 700,
        wrestling: 140,
        tactics: 110,
        anatomy: 110,
        skills: {
          'Resisting Spells': 132.5,
          Magery: 105,
          'Evaluating Intelligence': 105,
        },
        resists: {
          physical: [60, 80],
          fire: [50, 60],
          cold: [50, 60],
          poison: [50, 60],
          energy: [50, 60],
        },
        fame: 15000,
        karma: -15000,
        abilities: [castsSpells()],
        loot: [...lootPack('filthy rich', 2)],
      },
      (self) => {
        bePerson(self, undefined);
        wear(self, 'robe', 1157);
        wear(self, 'sandals');
      },
    ),
  ),
  creature(
    'corrupted mage',
    mage(
      'the corrupted mage',
      {
        name: 'a corrupted mage',
        bodies: [124],
        hits: [1200, 1250],
        damage: [14, 17],
        flees: 0.2,
        fleesByChance: true,
        str: 160,
        dex: 115,
        int: 110,
        wrestling: 105,
        tactics: 115,
        skills: {
          'Evaluating Intelligence': 125,
          Magery: 125,
          'Resisting Spells': 117.5,
          Meditation: 105,
        },
        armor: 16,
        resists: {
          physical: [55, 70],
          fire: [70, 80],
          cold: [60, 70],
          poison: [60, 70],
          energy: [65, 75],
        },
        fame: 2500,
        karma: -2500,
        treasureLevel: 2,
        carves: { meat: 1 },
        sounds: { hurt: 0x436, death: 0x423 },
        abilities: [castsSpells()],
        loot: [...lootPack('rich', 2), { item: REAGENTS, amount: 6 }],
      },
      (self) => self.rename(oneOf(EVIL_MAGE_NAMES)),
    ),
  ),
  creature(
    'vile mage',
    mage(
      'the vile mage',
      {
        name: 'a vile mage',
        bodies: [124],
        hits: [500, 900],
        damage: [11, 13],
        flees: 0.2,
        fleesByChance: true,
        str: 160,
        dex: 105,
        int: 160,
        wrestling: 105,
        tactics: 112.5,
        skills: {
          'Evaluating Intelligence': 120,
          Magery: 112.5,
          'Resisting Spells': 112.5,
          Meditation: 105,
        },
        armor: 16,
        resists: {
          physical: [55, 70],
          fire: [55, 65],
          cold: [60, 70],
          poison: [55, 65],
          energy: [65, 75],
        },
        fame: 2500,
        karma: -2500,
        treasureLevel: 2,
        carves: { meat: 1 },
        sounds: { hurt: 0x436, death: 0x423 },
        abilities: [castsSpells()],
        loot: [...lootPack('rich', 2), { item: REAGENTS, amount: 6 }],
      },
      (self) => self.rename(oneOf(EVIL_MAGE_NAMES)),
    ),
  ),
];
