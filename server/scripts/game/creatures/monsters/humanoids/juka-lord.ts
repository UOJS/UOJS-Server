import { creature, lootPack } from '@uojs/server/scripting';
import { restoreJuka, roll } from '../../_tokuno-creatures.ts';

/**
 * A juka lord. Goes for people on sight, fights from a distance.
 * Its body yields 1 meat. It always carries an arcane gem.
 * It rummages through corpses. It carries two piles of 25 to 35 arrows, two of
 * five to fifteen bandages and a gem. A player who hurts it by more than five
 * is, one time in twenty, answered by name with a taunt. Power a juka mage
 * gave it ends when it was to end, over a restart too.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('juka lord', {
  name: 'a juka lord',
  bodies: [766],
  hits: [241, 300],
  damage: [10, 12],
  str: 451,
  dex: 91,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 98,
  anatomy: 95,
  skills: { Archery: 97.6, Healing: 90.1, 'Resisting Spells': 125.1, Swordsmanship: 95.1 },
  armor: 28,
  resists: {
    physical: [40, 50],
    fire: [45, 50],
    cold: [40, 50],
    poison: [20, 25],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { meat: 1 },
  sounds: { idle: 0x262, anger: 0x263, hurt: 0x1d0, death: 0x28d },
  loot: [
    ...lootPack('rich'),
    ...lootPack('average'),
    ...lootPack('gems'),
    { item: 'arcane gem' },
    { item: 'arrow', amount: [25, 35] },
    { item: 'arrow', amount: [25, 35] },
    { item: 'bandage', amount: [5, 15] },
    { item: 'bandage', amount: [5, 15] },
  ],
  onRestore: restoreJuka,
  onHurt(self, by, amount) {
    if (!by?.isPlayer || self.dead || amount <= 5 || Math.random() >= 0.05) return;
    const taunts = [
      'You will have to do better than that!',
      'Prepare to meet your doom!',
      'My armies will crush you!',
      'You will pay for that!',
    ];
    self.say(`${by.name}!!  ${taunts[roll(0, taunts.length - 1)]}`);
  },
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
