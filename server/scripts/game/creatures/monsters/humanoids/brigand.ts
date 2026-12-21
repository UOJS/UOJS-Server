import { creature, lootPack } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * A brigand: a man or woman of the roads, always reckoned a murderer, who goes for anyone near. In a bandana,
 * a fancy shirt, boots and short pants (a skirt, for a woman) of neutral
 * colours, with one of a longsword, cutlass, broadsword, axe, club, dagger or
 * spear. Brigands keep the brigand camps (game/world/camps.ts).
 *
 * From Mondain's Legacy, three in four leave a pair of severed human ears,
 * which its quests ask for (game/quests/sanctuary.ts, ml-by-hand.ts).
 */
export default creature('brigand', {
  name: 'a brigand',
  bodies: [400, 401],
  hits: [86, 100],
  damage: [10, 23],
  str: 93,
  dex: 88,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 76,
  tactics: 76,
  skills: { Fencing: 82, 'Mace Fighting': 76, Swordsmanship: 76, 'Resisting Spells': 36 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 1000,
  karma: -1000,
  loot: [...lootPack('average'), { item: 'severed human ears', chance: 0.75, since: 'ml' }],
  onSpawn(self) {
    bePerson(self, 'the brigand');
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
});
