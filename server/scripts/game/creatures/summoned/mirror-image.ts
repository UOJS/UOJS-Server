import { creature } from '@uojs/server/scripting';

/**
 * A ninja's mirror image (Mirror Image, from Samurai Empire on): it takes its maker's body, colour, name, hair and the look of
 * what they wear and carry in hand, and their skills, as it is called up
 * (game/combat/moves.ts). It follows its maker and fights nobody, heeds no
 * orders, cannot be dispelled, and is gone the moment anything hurts it,
 * which is what it is for: a blow aimed at its maker may land on it instead.
 * It takes one of its maker's places for followers, and lasts thirty seconds
 * and a quarter of a second for each point of its maker's Ninjitsu.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mirror image', {
  name: 'a mirror image',
  bodies: [400],
  hits: [100, 100],
  damage: [1, 1],
  str: 100,
  dex: 100,
  int: 25,
  stepSeconds: 0.2,
  aggroRange: 0,
  since: 'se',
  // It never swings at anyone.
  onSwing(self) {
    self.stopFighting();
    return false;
  },
  // Gone at the first harm, in a puff.
  onHurt(self) {
    self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x3728, 0);
    self.remove();
  },
});
