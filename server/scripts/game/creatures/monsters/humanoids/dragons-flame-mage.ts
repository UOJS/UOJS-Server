import { castsSpells, creature, lootPack } from '@uojs/server/scripting';
import { clothesToCorpse } from '../../../people/_people.ts';
import { dressMage, followerDrops } from './_black-order.ts';

/**
 * A Black Order mage of the Dragon's Flame Sect, of the Citadel on Malas,
 * from Mondain's Legacy on (game/creatures/monsters/humanoids/_black-order.ts):
 * a man or a woman who goes for people on sight, casts spells, and is
 * always reckoned a murderer, in ninja tabi and a black fancy shirt, hakama
 * and kasa. What it wears falls with its body, and three times in ten a
 * Dragon's Flame sect badge.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dragons flame mage', {
  name: "Black Order Mage of the Dragon's Flame Sect",
  since: 'ml',
  bodies: [400, 401],
  hits: [600, 615],
  damage: [13, 15],
  str: 350,
  dex: 208,
  int: 408,
  stepSeconds: 0.4,
  wrestling: 70.1,
  tactics: 75.1,
  skills: { 'Evaluating Intelligence': 75.1, Magery: 95.1, 'Resisting Spells': 90.1 },
  armor: 58,
  resists: {
    physical: [40, 50],
    fire: [30, 50],
    cold: [55, 60],
    poison: [50, 60],
    energy: [60, 70],
  },
  damageTypes: { physical: 10, fire: 20, cold: 20, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 13000,
  karma: -13000,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 4)],
  onSpawn: (self) => dressMage(self),
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    followerDrops(corpse, 'dragon flame sect badge');
  },
});
