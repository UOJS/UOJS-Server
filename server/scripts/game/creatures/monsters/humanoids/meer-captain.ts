import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS, roll } from '../../_tokuno-creatures.ts';

/**
 * A meer captain. Goes on sight only for those whose karma is below nothing.
 * It rummages through corpses. It fights with a crossbow, from eight tiles.
 * While it fights it keeps a ward about it that drinks five to seven circles
 * of magic, made again when it is spent. Every ten to fifteen seconds it mends
 * each wounded meer warrior within eight tiles that is not poisoned, by 20 to 30.
 * It carries two piles of ten to twenty bolts, a sword and ten to twenty reagents.
 * It is named as the innocent are, and may be fought with no crime in it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('meer captain', {
  name: 'a meer captain',
  bodies: [773],
  hits: [58, 66],
  damage: [5, 15],
  str: 103,
  dex: 193,
  int: 103,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 96,
  skills: { Archery: 95.1, 'Resisting Spells': 95.5, Swordsmanship: 95.1 },
  armor: 28,
  resists: {
    physical: [45, 55],
    fire: [10, 20],
    cold: [40, 50],
    poison: [35, 45],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  notoriety: 'innocent',
  initialInnocent: true,
  rummages: true,
  ranged: { range: 8, effect: 0x1bfe },
  sounds: { attack: 0x75, hurt: 0x14d, death: 0x314 },
  loot: [
    ...lootPack('meager'),
    { item: 'bolt', amount: [10, 20] },
    { item: 'bolt', amount: [10, 20] },
    { item: ['broadsword', 'cutlass', 'katana', 'longsword', 'scimitar', 'viking sword'] },
    { of: [{ item: REAGENTS }], times: [10, 20] },
  ],
  onSpawn(self) {
    self.data['nextMending'] = self.engine.now() + roll(2, 5);
  },
  onThink(self) {
    if (self.dead) return;
    if (self.fighting && self.wards.magicReflect < 1) {
      self.setWard('magicReflect', roll(5, 7));
      self.effect(0x375a, { speed: 10, duration: 15 });
      self.sound(0x1e9);
    }
    const now = self.engine.now();
    if (now < Number(self.data['nextMending'] ?? 0)) return;
    self.data['nextMending'] = now + roll(10, 15);
    for (const one of self.nearby(8)) {
      if (one.kind !== 'meerwarrior' || one.dead || one.masterSerial !== undefined) continue;
      if (one.hits >= one.hitsMax || one.poisoned) continue;
      one.heal(roll(20, 30), self);
      one.effect(0x376a, { speed: 9, duration: 32 });
      one.sound(0x202);
    }
  },
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
