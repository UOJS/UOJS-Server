import { creature } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, oneOf, wear } from '../_people.ts';

/**
 * The paladins of Trinsic: men in plate with a viking sword and a kite
 * shield of hue 1158, a helm of five sorts, and a
 * tunic, doublet or sash of a blue, green, red, yellow or neutral colour.
 * They fight only whoever attacks them, with 120 in Swordsmanship, Tactics,
 * Anatomy and Resisting Spells, and are of good standing.
 */
export default creature('paladin', {
  name: 'a paladin',
  bodies: [400],
  hits: [100, 100],
  damage: [15, 19],
  str: 100,
  dex: 150,
  int: 40,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 120,
  anatomy: 120,
  skills: { Swordsmanship: 120, 'Resisting Spells': 120 },
  armor: 40,
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  onSpawn(self) {
    bePerson(self, 'the Paladin', { beard: 0.5 });
    wear(self, oneOf(['helmet', 'norseHelm', 'plateHelm', 'bascinet', 'chainCoif'] as const));
    for (const piece of [
      'plateLegs',
      'plateArms',
      'plateGloves',
      'plateChest',
      'studdedGorget',
      'vikingSword',
    ] as const)
      wear(self, piece);
    wear(self, 'metalKiteShield', 1158);
    wear(
      self,
      oneOf(['tunic', 'doublet', 'bodySash'] as const),
      oneOf([hue.blue, hue.green, hue.red, hue.yellow, hue.neutral])(),
    );
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
