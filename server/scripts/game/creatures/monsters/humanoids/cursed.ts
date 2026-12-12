import { creature, lootPack } from '@uojs/server/scripting';
import {
  between,
  clothesToCorpse,
  hue,
  MEN,
  oneOf,
  wear,
  type Wear,
} from '../../../people/_people.ts';

/**
 * One of the Cursed of Khaldun: a man of a pallid colour (hues 0x8596 to
 * 0x8599) in a shirt and short pants of neutral colours, always reckoned a
 * murderer, who goes for anyone near with a weapon chosen at random, which
 * is not to be had from his body: it cannot be moved.
 */
const WEAPONS: readonly Wear[] = [
  'longsword',
  'cutlass',
  'broadsword',
  'vikingSword',
  'katana',
  'scimitar',
  'axe',
  'club',
  'mace',
  'warHammer',
  'dagger',
  'kryss',
  'spear',
  'shortSpear',
  'quarterStaff',
];

export default creature('cursed', {
  name: 'a cursed one',
  bodies: [400],
  hits: [91, 120],
  damage: [5, 13],
  str: 95,
  dex: 90,
  int: 65,
  stepSeconds: 0.4,
  wrestling: 66,
  tactics: 71,
  skills: {
    Fencing: 62,
    'Mace Fighting': 46,
    'Resisting Spells': 58,
    Swordsmanship: 66,
    Poisoning: 71,
  },
  resists: { physical: [15, 25], fire: [5, 10], cold: [25, 35], poison: [5, 10], energy: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 1000,
  karma: -2000,
  sound: 471,
  sounds: { attack: 0 },
  loot: lootPack('meager'),
  onSpawn(self) {
    self.setHue(between(0x8596, 0x8599));
    self.rename(`${oneOf(MEN)} the Cursed`);
    wear(self, 'shortPants', hue.neutral());
    wear(self, 'shirt', hue.neutral());
    wear(self, oneOf(WEAPONS)).set('keptOnDeath', true);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
