import { creature, lootPack, poisonBite, type Creature } from '@uojs/server/scripting';
import { poisonCounter } from './_champions.ts';
import { fromEra, library } from '../_monster-abilities.ts';

/**
 * Serado. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its body yields 30 feathers.
 * From Time of Legends its poison breath (game/creatures/_monster-abilities.ts).
 * Its counter: struck by a blow or harmed by a spell, one time in five it
 * rears and spits poison about whoever struck it, or about that one's master
 * if it is a pet whose master is within twenty-five tiles: everyone within
 * eight tiles of them takes 20 to 25 harm that nothing resists, and lethal
 * poison (_champions.ts).
 * Its resistances rise as it is hurt, to 95 of each kind at the last.
 * It came with Samurai Empire, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/**
 * The more it is hurt the harder it is to hurt: with every blow it gives or
 * takes its resistances are set by the share of its hit points it has lost,
 * from what it has whole (30 physical, 60 fire and cold, 90 poison, 50
 * energy) up to 95 of each with none left.
 */
function harden(self: Creature): void {
  if (self.dead || self.hitsMax <= 0) return;
  const lost = Math.max(0, Math.min(1, (self.hitsMax - self.hits) / self.hitsMax));
  self.setResistMod('serado', {
    physical: Math.floor(lost * 65),
    fire: Math.floor(lost * 35),
    cold: Math.floor(lost * 35),
    poison: Math.floor(lost * 5),
    energy: Math.floor(lost * 45),
  });
}

export default creature('serado', {
  name: 'Serado',
  since: 'se',
  bodies: [249],
  hue: 0x96c,
  hits: [9000, 9000],
  damage: [29, 35],
  str: 1000,
  dex: 150,
  int: 300,
  stepSeconds: 0.2,
  wrestling: 70,
  tactics: 120,
  skills: { 'Resisting Spells': 120, Poisoning: 150 },
  resists: {
    physical: [30, 30],
    fire: [60, 60],
    cold: [60, 60],
    poison: [90, 90],
    energy: [50, 50],
  },
  damageTypes: { physical: 70, poison: 20, energy: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { feathers: 30 },
  onSpawn(self) {
    self.setTitle('the awakened');
  },
  abilities: [poisonBite({ level: 4, chance: 0.8 }), fromEra('tol', library('PoisonBreath'))],
  loot: [...lootPack('ultra rich', 4), ...lootPack('filthy rich'), ...lootPack('gems', 6)],
  onHit(self) {
    harden(self);
  },
  onOrder(self, what, about) {
    if (what === 'got melee attack') harden(self);
    if (about && (what === 'got melee attack' || what === 'damaged by spell'))
      poisonCounter(self, about, 25);
  },
});
