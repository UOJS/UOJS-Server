import { creature, lootPack } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, wear } from '../../../people/_people.ts';

/**
 * An executioner, of Ilshenar and the brigand camps:
 * always reckoned a murderer, it goes for anyone near, all in red (a skirt or
 * short pants, thigh boots and a surcoat) with an executioner's axe, and
 * masterly with it: 125 in Swordsmanship, Tactics and Anatomy.
 *
 * It does not send the harm done to it back at whoever did it: the
 * executioner of these eras never did.
 */
export default creature('executioner', {
  name: 'an executioner',
  bodies: [400, 401],
  hits: [386, 400],
  damage: [8, 10],
  str: 393,
  dex: 158,
  int: 168,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 125,
  anatomy: 125,
  skills: {
    Fencing: 62,
    'Mace Fighting': 46,
    Poisoning: 71,
    'Resisting Spells': 88,
    Swordsmanship: 125,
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
  fame: 5000,
  karma: -5000,
  loot: [...lootPack('filthy rich'), ...lootPack('meager')],
  onSpawn(self) {
    bePerson(self, 'the executioner');
    wear(self, self.female ? 'skirt' : 'shortPants', hue.red());
    wear(self, 'thighBoots', hue.red());
    wear(self, 'surcoat', hue.red());
    wear(self, 'executionersAxe');
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
