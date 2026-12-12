import { creature } from '@uojs/server/scripting';
import { clothesToCorpse, growHair, MEN, oneOf, wear } from '../../people/_people.ts';

/**
 * The paladin who comes through a moongate at the Well of Tears when a
 * necromancer on Dark Tides performs the Calling of Kronus: a man with a name of his own, in chain, ringmail and
 * plate, with a thin longsword and a cloak, and 500 gold on him. He fights
 * the necromancer and nobody else, follows them wherever they go, and is
 * done when one of them is dead: what he does is the quest line's
 * (game/features/dark-tides/index.ts), which calls him up.
 */
export default creature('summoned paladin', {
  name: 'the Paladin',
  since: 'aos',
  bodies: [400],
  hue: 0x83f3,
  hits: [45, 45],
  damage: [15, 16],
  swingSeconds: 3.85,
  str: 45,
  dex: 30,
  int: 5,
  stepSeconds: 0.4,
  tactics: 50,
  skills: { Swordsmanship: 50 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  gold: [500, 500],
  notoriety: 'innocent',
  onSpawn(self) {
    // Named at random; his title is not shown on a click.
    self.rename(oneOf(MEN));
    growHair(self, { beard: true });
    wear(self, 'boots', 0x1);
    wear(self, 'chainChest');
    wear(self, 'chainLegs');
    wear(self, 'ringmailArms');
    wear(self, 'plateHelm');
    wear(self, 'plateGloves');
    wear(self, 'plateGorget');
    wear(self, 'cloak', 0xcf);
    self.dress(0x13b8, 1); // thin longsword
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
