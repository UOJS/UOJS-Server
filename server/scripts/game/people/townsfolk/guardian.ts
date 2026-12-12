import { creature } from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, wear } from '../_people.ts';

/**
 * A guardian: one of Haven's mounted archers, five of whom ride its streets
 * in the Haven of before New Haven. Fights only those who attack it, with a
 * bow from its forest ostard.
 *
 * In plate the colour of old bronze (0x966), with a bow it cannot be parted
 * from (it is not left in its corpse), 250 arrows and 250 to 500 gold. Its
 * stats are 100, 125 and 25, its skills 120 but Detecting Hidden at 100. Its
 * plate goes into its corpse; its ostard dies with it.
 *
 * The bow is a plain one, not an exceptional one of the guardian's own
 * making: a creature's damage here is its own (a bow's in the pre-AOS
 * numbers).
 */
const BRONZE = 0x966;
/** The forest ostard, ridden: its graphic on the mount layer. */
const FOREST_OSTARD_RIDDEN = 0x3ea5;
const MOUNT_LAYER = 25;

export default creature('guardian', {
  name: 'a guardian',
  bodies: [400, 401],
  hits: [100, 100],
  damage: [9, 41],
  str: 100,
  dex: 125,
  int: 25,
  stepSeconds: 0.2,
  wrestling: 50,
  tactics: 120,
  anatomy: 120,
  skills: { Archery: 120, 'Resisting Spells': 120, 'Detecting Hidden': 100 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  ranged: { range: 10, effect: 0x0f42 },
  gold: [250, 500],
  loot: [{ item: 'arrow', amount: 250 }],
  onSpawn(self) {
    bePerson(self, 'the guardian');
    for (const piece of [
      'plateChest',
      'plateArms',
      'plateGloves',
      'plateGorget',
      'plateLegs',
      'plateHelm',
    ] as const)
      wear(self, piece, BRONZE);
    // Not to be parted from: it is not left in the corpse.
    wear(self, 'bow').set('keptOnDeath', true);
    self.dress(FOREST_OSTARD_RIDDEN, MOUNT_LAYER);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
