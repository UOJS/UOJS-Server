import { creature, castsSpells, lootPack, manaDrain } from '@uojs/server/scripting';
import {
  angryFire,
  daemonicTargeting,
  fallen,
  immortalDeath,
  leapAtCaster,
  noteHarm,
  spellChain,
  trueFear,
} from './_sa-bosses.ts';

/**
 * The Slasher of Veils, from Stygian Abyss on, in the Abyss's Chamber of Virtue "where the Slasher of Veils waits
 * for victims of his incomprehensible power". Goes for people on sight, casts spells, drains mana with its blows,
 * and makes Paralyzing Blows (game/creatures/_creature-moves.ts). As the expansion's publish tells it
 * (game/creatures/named/_sa-bosses.ts):
 *
 * - Daemonic Targeting: it turns on whoever has done it the most harm of late, and half the time leaps beside a
 *   caster who hurts it from afar.
 * - Immortal Death: a statue, or one otherwise held unharmed, is no longer so before its blows.
 * - Spell Chain: now and then three harmful spells at its foe, one after another.
 * - True Fear: whoever comes within eight is held by fear, the less the better their Resisting Spells.
 * - Angry Fire: one blow in ten, 30 to 40 more.
 *
 * Its artifacts are given by game/creatures/sa-bosses.ts.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('slasher of veils', {
  name: 'The Slasher of Veils',
  since: 'sa',
  bodies: [741],
  hits: [50000, 65000],
  damage: [10, 15],
  str: 956,
  dex: 140,
  int: 1171,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 118,
  anatomy: 120,
  skills: {
    'Evaluating Intelligence': 121.7,
    Magery: 120.9,
    Meditation: 121.7,
    'Resisting Spells': 119.9,
    'Detecting Hidden': 127.1,
  },
  resists: {
    physical: [65, 80],
    fire: [70, 80],
    cold: [70, 80],
    poison: [70, 80],
    energy: [70, 80],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 35000,
  karma: -35000,
  abilities: [castsSpells(), manaDrain()],
  loot: [...lootPack('super boss', 4), ...lootPack('gems', 8)],
  onNotice: (self, who) => trueFear(self, who),
  onThink(self) {
    const target = self.target;
    if (!target || target.dead) return;
    daemonicTargeting(self);
    spellChain(self, target);
  },
  onSwing(self, target) {
    immortalDeath(self, target);
  },
  onHit(self, target) {
    angryFire(self, target);
  },
  onHurt(self, by, amount) {
    noteHarm(self, by, amount);
    // Hurt from afar by one with no bow in hand: a spell.
    if (by && self.distanceTo(by) > 1 && !by.weapon.ranged) leapAtCaster(self, by);
  },
  onDeath(self, _killer, corpse) {
    fallen(self, corpse);
  },
  sounds: { idle: 0x635, anger: 0x632, hurt: 0x634, death: 0x633 },
});
