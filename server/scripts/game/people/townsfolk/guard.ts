import { creature } from '@uojs/server/scripting';
import { LAYER, hue, oneOf, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * A town guard, with a halberd in both hands. A man is in a plate tunic,
 * arms and legs, with a doublet, a tunic or a body sash over them; a woman in
 * a leather skirt or shorts and one of the five women's chests (leather,
 * studded, the leather and studded bustiers, plate). Hair as a townsperson's,
 * and a man bearded half the time.
 *
 * When a guard is sent, and for whom, is the law's to decide (the server's
 * justice). What a guard then does is here: it arrives in a flash, says its
 * piece, strikes the offender dead, stands about for a while, and goes. One
 * sent is never saved, so a restart meanwhile ends it too. A guard a shard has
 * posted somewhere is sent for nobody, stays where it is, and is saved.
 */
const LINGERS_SECONDS = 42;

export default creature(
  'guard',
  townsperson('the guard', 0, {
    stepSeconds: 0.5,
    outfit: {
      only: true,
      then: (self) => {
        if (self.female) {
          wear(self, oneOf(['leatherSkirt', 'leatherShorts'] as const));
          wear(
            self,
            oneOf([
              'femaleLeatherChest',
              'femaleStuddedChest',
              'leatherBustier',
              'studdedBustier',
              'femalePlateChest',
            ] as const),
          );
        } else {
          wear(self, 'plateChest');
          wear(self, 'plateArms');
          wear(self, 'plateLegs');
          wear(self, oneOf(['doublet', 'tunic', 'bodySash'] as const), hue.nondyed());
          if (Math.random() < 0.5)
            for (const { thing, layer } of self.worn())
              if (layer === LAYER.facialHair) thing.remove();
        }
        wear(self, 'halberd');
      },
    },
    onOrder(self, what, offender) {
      if (what !== 'arrest') return;
      self.effect(0x3728, { speed: 10, duration: 10 });
      self.sound(0x1fe);
      self.after(LINGERS_SECONDS, () => self.remove());
      if (!offender || offender.dead) return;
      offender.lightning();
      offender.sound(0x29);
      self.say('Thou wilt regret thine actions, swine!');
      offender.slay(self);
    },
  }),
);
