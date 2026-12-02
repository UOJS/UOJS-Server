import { creature } from '@uojs/server/scripting';

/**
 * A character statue, from Mondain's Legacy (Publish 42: "The statue will mimic your appearance,
 * including clothing, armor and weapons"): the likeness a statue maker makes of its user, standing
 * on its plinth in a house, in jade, marble or bronze. It never moves, cannot be hurt and fights
 * nobody; game/features/veteran-rewards/reward-items.ts raises and dresses it, sets its pose, and takes it
 * down.
 */
export default creature('character statue', {
  name: 'a statue',
  bodies: [400],
  hits: [100, 100],
  damage: [1, 1],
  aggroRange: 0,
  invulnerable: true,
  since: 'ml',
  onSpawn(self) {
    self.data['cantWalk'] = true;
    self.setFrozen(true);
  },
});
