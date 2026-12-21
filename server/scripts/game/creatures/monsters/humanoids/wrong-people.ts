import { castsSpells, creature, lootPack } from '@uojs/server/scripting';
import type { Wrong } from '../../../features/wrong/index.ts';
import { REAGENTS } from '../../_tokuno-creatures.ts';
import { library } from '../../_monster-abilities.ts';
import { bePerson, clothesToCorpse, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * The people of High Seas' revamped Wrong (Publish 74; game/features/wrong/index.ts):
 *
 * - The demonic jailor: a man in red, a skinning knife in hand, always
 *   reckoned a murderer. "Watch out for the Jailor – he will put you back in
 *   your cell!": each of his blows that lands takes its target back to the
 *   prison's cell. One who harms him with a spell may only walk for a while;
 *   one who comes near him is frozen in terror, once a minute; he finds the
 *   hidden. No poison harms him.
 * - The brigand cannibals, the brigands of the prison, and their mages, of
 *   the evil mages' kind; three in four of either leave a pair of severed
 *   human ears, as the brigands of the roads do. A mage carries six of a
 *   reagent, and has Life Leech (game/creatures/_creature-abilities.ts).
 *
 * The prisoners are game/features/wrong/quests.ts's.
 */

const wrong = (self: { engine: { service<T extends object>(name: string): T | undefined } }) =>
  self.engine.service<Wrong>('wrong');

export default [
  creature('demonic jailor', {
    name: 'a demonic jailor',
    bodies: [400],
    hits: [386, 400],
    damage: [8, 10],
    str: 393,
    dex: 158,
    int: 168,
    stepSeconds: 0.3,
    wrestling: 50,
    tactics: 125,
    anatomy: 125,
    skills: {
      Fencing: 61.8,
      'Mace Fighting': 46.3,
      Swordsmanship: 125,
      Poisoning: 71.3,
      'Detecting Hidden': 100,
      'Resisting Spells': 88,
      Lumberjacking: 125,
    },
    armor: 40,
    resists: {
      physical: [35, 45],
      fire: [25, 30],
      cold: [25, 30],
      poison: [10, 20],
      energy: [10, 20],
    },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    notoriety: 'murderer',
    poisonImmune: 4,
    fame: 5000,
    karma: -5000,
    since: 'hs',
    loot: [...lootPack('filthy rich'), ...lootPack('meager')],
    onSpawn(self) {
      bePerson(self, 'the demonic jailor', { skin: false });
      self.setHue(34531);
      wear(self, 'shortPants', hue.red());
      wear(self, 'sandals', hue.red());
      wear(self, 'shirt', hue.red());
      self.dress(0x0ec4, 1); // a skinning knife
    },
    onHit(self, target) {
      wrong(self)?.capture(target, self);
    },
    onThink(self) {
      wrong(self)?.jailorThinks(self);
    },
    onDeath(self, _killer, corpse) {
      clothesToCorpse(self, corpse);
    },
  }),
  creature('brigand cannibal', {
    name: 'a brigand cannibal',
    bodies: [400, 401],
    hits: [2058, 2126],
    damage: [10, 23],
    str: 82,
    dex: 88,
    int: 113,
    stepSeconds: 0.4,
    wrestling: 26,
    tactics: 94,
    skills: {
      Fencing: 82,
      'Mace Fighting': 76,
      Swordsmanship: 54.3,
      'Resisting Spells': 96.9,
    },
    armor: 16,
    resists: {
      physical: [65, 68],
      fire: [65, 66],
      cold: [62, 69],
      poison: [62, 67],
      energy: [64, 68],
    },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    notoriety: 'murderer',
    fame: 14500,
    karma: -14500,
    since: 'hs',
    loot: [
      ...lootPack('average'),
      ...lootPack('meager'),
      { item: 'severed human ears', chance: 0.75 },
    ],
    onSpawn(self) {
      bePerson(self, 'the brigand cannibal', { skin: false });
      self.setHue(33782);
      wear(self, self.female ? 'skirt' : 'shortPants', hue.neutral());
      wear(self, 'boots', hue.neutral());
      wear(self, 'fancyShirt');
      wear(self, 'bandana');
      wear(
        self,
        oneOf(['longsword', 'cutlass', 'broadsword', 'axe', 'club', 'dagger', 'spear'] as const),
      );
    },
    onDeath(self, _killer, corpse) {
      clothesToCorpse(self, corpse);
    },
  }),
  creature('brigand cannibal mage', {
    name: 'a brigand cannibal mage',
    bodies: [124],
    hits: [2058, 2126],
    damage: [10, 23],
    str: 82,
    dex: 88,
    int: 113,
    stepSeconds: 0.4,
    wrestling: 54.3,
    tactics: 94,
    skills: {
      'Evaluating Intelligence': 87.5,
      Magery: 87.5,
      'Resisting Spells': 96.9,
      Necromancy: 94,
      'Spirit Speak': 54.3,
    },
    armor: 16,
    resists: {
      physical: [50, 60],
      fire: [50, 60],
      cold: [50, 60],
      poison: [50, 60],
      energy: [50, 60],
    },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    notoriety: 'murderer',
    rummages: true,
    fame: 14500,
    karma: -14500,
    carves: { meat: 1 },
    sounds: { hurt: 0x436, death: 0x423 },
    since: 'hs',
    abilities: [castsSpells(), library('LifeLeech')],
    treasureLevel: 1,
    loot: [
      ...lootPack('average'),
      ...lootPack('medium scrolls'),
      { item: REAGENTS, amount: 6 },
      { item: 'severed human ears', chance: 0.75 },
    ],
    onSpawn(self) {
      self.rename(
        `${oneOf(['Zain', 'Kranor', 'Terus', 'Quain', 'Thulack', 'Garigor'])} the brigand cannibal mage`,
      );
    },
  }),
];
