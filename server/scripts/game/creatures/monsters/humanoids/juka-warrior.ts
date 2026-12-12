import { creature, lootPack } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * A juka warrior. Goes for people on sight.
 * Its body yields 1 meat. One time in ten it carries an arcane gem.
 * It rummages through corpses. One blow in five that it lands does more: it
 * stuns for four seconds, or holds with a paralyzing blow for three, or
 * strikes critically for ten to fourteen more.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('juka warrior', {
  name: 'a juka warrior',
  bodies: [764],
  hits: [151, 210],
  damage: [7, 9],
  str: 301,
  dex: 71,
  int: 126,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 85,
  anatomy: 85,
  skills: { Fencing: 85.1, 'Mace Fighting': 85.1, 'Resisting Spells': 125.1, Swordsmanship: 85.1 },
  armor: 22,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [25, 35],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sounds: { idle: 0x1ac, anger: 0x1cd, hurt: 0x1d0, death: 0x28d },
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('gems'),
    { item: 'arcane gem', chance: 0.1 },
  ],
  onHit(self, target) {
    if (target.dead || Math.random() > 0.2) return;
    const hold = (seconds: number): void => {
      const until = self.engine.now() + seconds;
      target.data['jukaHeldUntil'] = until;
      target.setFrozen(true);
      self.engine.later(seconds, () => {
        // A later blow's hold is its own to end.
        if (target.gone || target.data['jukaHeldUntil'] !== until) return;
        delete target.data['jukaHeldUntil'];
        target.setFrozen(false);
      });
    };
    switch (roll(0, 2)) {
      case 0:
        target.tellCliloc(1004014); // You have been stunned!
        return hold(4);
      case 1:
        target.tell('You have been hit by a paralyzing blow!');
        return hold(3);
      default:
        harm(self, target, roll(10, 14), { physical: 100 });
        target.tell('You have been hit by a critical strike!');
    }
  },
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
