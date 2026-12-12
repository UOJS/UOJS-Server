import { creature, lootPack } from '@uojs/server/scripting';
import { earthquake } from './_champions.ts';

/**
 * Rikktor. Goes for people on sight. One blow in five that lands is an earthquake:
 * everyone within eight tiles takes six tenths of the hit points they have left,
 * ten at least and seventy-five at most (_champions.ts).
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rikktor', {
  // A champion, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'Rikktor',
  bodies: [172],
  hits: [15000, 15000],
  damage: [28, 55],
  str: 801,
  dex: 276,
  int: 76,
  stepSeconds: 0.2,
  wrestling: 121,
  tactics: 100,
  anatomy: 100,
  skills: { 'Resisting Spells': 150.1 },
  armor: 130,
  resists: {
    physical: [80, 90],
    fire: [80, 90],
    cold: [30, 40],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { physical: 25, fire: 50, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  loot: [...lootPack('ultra rich', 4)],
  onHit: (self) => earthquake(self),
  sounds: { idle: 0x2d2, anger: 0x2ce, attack: 0x2c7, hurt: 0x2d1, death: 0x2cc },
  carves: { scales: { amount: 20, colour: 'all' } },
});
