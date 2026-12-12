import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { MEDUSA_STATUE_CHANCE } from '../../items/sa-artifacts.ts';
import {
  clearMedusa,
  gaze,
  harvestScales,
  fallen,
  lethalArrow,
  raiseStatue,
  restoreStone,
  releaseStatue,
  venomousBite,
} from './_sa-bosses.ts';

/**
 * Medusa, from Stygian Abyss on: the master of her instanced lair (game/features/peerless/sa.ts).
 * Goes for people on sight, shoots her ironwood bow (Lethal Arrow: deadly or lethal poison on half that land), casts
 * spells, sends back what is summoned against it, and makes Mortal Strikes (game/creatures/_creature-moves.ts).
 * As the expansion's publish tells it (game/creatures/named/_sa-bosses.ts):
 *
 * - Petrifying Gaze: now and then one of her foes in sight is turned to stone, unless a gorgon lens turns it; a
 *   statue of them is left that wakes an evil twin.
 * - Venomous Bite: her hair poisons her target and every foe within three.
 * - The creatures turned to stone about her (ophidians, a banshee, an ogre lord, a dragon, an undead gargoyle), up
 *   to five, one woken now and then as she is struck or hurt by a spell.
 * - Her living scales: carved with a blade while she lives, two or three at a time, a minute apart, seven to nine
 *   in all ("medusa light scales"); her body gives her dark scales and, one time in five, her blood.
 *
 * Dead, the lair is told, and her body holds her statue one time in forty; her artifacts are given by
 * game/creatures/sa-bosses.ts. No poison up to lethal harms her.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('medusa', {
  name: 'Medusa',
  since: 'sa',
  bodies: [728],
  hits: [60000, 60000],
  damage: [21, 28],
  str: 1313,
  dex: 134,
  int: 601,
  stepSeconds: 0.2,
  wrestling: 124,
  tactics: 123,
  anatomy: 113,
  skills: {
    'Evaluating Intelligence': 107.2,
    Magery: 100,
    Meditation: 123,
    'Resisting Spells': 120,
    Archery: 124,
  },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [55, 65],
    cold: [55, 65],
    poison: [80, 90],
    energy: [60, 75],
  },
  damageTypes: { physical: 60, fire: 20, energy: 20 },
  ranged: { range: 10, effect: 0x0f42 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  dispels: true,
  ignoresYoungProtection: true,
  fame: 22000,
  karma: -22000,
  // Nothing of meat or hide: her body's scales and blood are what a blade has of it (game/items/blade.ts).
  carves: {},
  sounds: { idle: 0x615, anger: 0x612, hurt: 0x614, death: 0x613 },
  abilities: [castsSpells()],
  loot: [...lootPack('super boss', 8)],
  onRestore: restoreStone,
  onThink(self) {
    if (!self.target || self.target.dead) return;
    raiseStatue(self);
    gaze(self);
  },
  onHit(self, target) {
    lethalArrow(self, target);
    venomousBite(self, target);
  },
  onHurt(self, by) {
    // Struck, or hurt by a spell, she may wake one of her statues.
    if (by && Math.random() < 0.05) releaseStatue(self);
  },
  onOrder(self, what, about) {
    if (what === 'carve' && about) harvestScales(self, about);
  },
  onDeath(self, _killer, corpse) {
    clearMedusa(self);
    fallen(self, corpse);
    if (corpse && Math.random() < MEDUSA_STATUE_CHANCE) corpse.add('medusa statue');
  },
});
