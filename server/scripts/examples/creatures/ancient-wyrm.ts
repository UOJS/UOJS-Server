import { creature, enrage, fireBreath, summon } from '@uojs/server/scripting';

/**
 * A boss. Everything about it is here: its numbers, what it can do, what it
 * leaves behind, and the few moments it has something of its own to say.
 */
export default creature('ancient wyrm', {
  name: 'an ancient wyrm',
  bodies: [46],
  hits: [1100, 1300],
  damage: [29, 35],
  swingSeconds: 2,
  wrestling: 100,
  tactics: 100,
  armor: 70,
  aggroRange: 10,
  gold: [1500, 2000],
  loot: [
    { item: 'longsword of fire', chance: 0.1 },
    { item: 'healing potion', amount: [2, 4] },
  ],
  abilities: [
    fireBreath({ every: 12, damage: [35, 50] }),
    summon('wyrmling', { below: 0.5, count: 2, says: 'To me, my children!' }),
    enrage({ below: 0.2, bonus: 0.5, emote: 'roars, and the ground shakes' }),
  ],
  onNotice(self, who) {
    self.emote(`turns its great head towards ${who.name}`);
  },
  onDeath(self, killer) {
    if (killer) self.say(`${killer.name}... you will be remembered...`);
  },
});
