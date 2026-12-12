import { castsSpells, creature, lootPack } from '@uojs/server/scripting';
import { clothesToCorpse } from '../../../people/_people.ts';
import { dressMage, leaderDrops } from './_black-order.ts';

/**
 * The Black Order's grand mage of the Dragon's Flame Sect, of the Citadel
 * on Malas, from Mondain's Legacy on: a Dragon's Flame mage of more wits and
 * hit points (game/creatures/monsters/humanoids/_black-order.ts), dressed as
 * they are, casting spells. Its body has what a mage's may, the Dragon Flame
 * key that is a third of the Citadel's offering, always, and one time in two
 * a sect badge of its own.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dragons flame grand mage', {
  name: "Black Order Grand Mage of the Dragon's Flame Sect",
  since: 'ml',
  bodies: [400, 401],
  hits: [800, 800],
  damage: [15, 20],
  str: 350,
  dex: 208,
  int: 508,
  stepSeconds: 0.4,
  wrestling: 70.1,
  tactics: 75.1,
  skills: { 'Evaluating Intelligence': 75.1, Magery: 95.1, 'Resisting Spells': 90.1 },
  armor: 60,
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
  fame: 25000,
  karma: -25000,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 6)],
  onSpawn: (self) => dressMage(self),
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    leaderDrops(corpse, 'dragon flame sect badge', 'dragon flame key');
  },
});
