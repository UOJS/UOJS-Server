import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { between, died, dropIf, howlOfCacophony, peerless, random } from './_peerless.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * The Monstrous Interred Grizzle, the peerless master of Bedlam, from
 * Mondain's Legacy on (its altar is game/features/peerless/index.ts). Goes for
 * people on sight and casts spells.
 *
 * One blow in ten that lands, every half a minute at most, is its Howl of
 * Cacophony: its foe can only walk for half a minute. Hurt, six times in
 * a hundred it spills one to three pools of infernal ooze about it: each burns
 * those who stand in it, players and their pets, forty points of poison a
 * second, or, one in two, eats at what they wear (ten points of a piece's
 * condition, one piece in four, each second); a pool dries at thirty
 * seconds and is gone at thirty-five.
 *
 * Its body holds its grizzled bones, one of a tombstone of the damned, a glob
 * of it, its maggots or a grizzled skull collection, a pet parrot six times in
 * ten, a grizzled mare statuette one time in twenty, and one time in twenty a
 * piece of the Grizzle's armour; with the peerless' shared drops.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('monstrous interred grizzle', {
  name: 'a monstrous interred grizzle',
  since: 'ml',
  bodies: [259],
  hits: [50000, 50000],
  damage: [27, 31],
  str: 1203,
  dex: 131,
  int: 621,
  stepSeconds: 0.4,
  wrestling: 115,
  tactics: 119,
  anatomy: 111,
  skills: {
    'Resisting Spells': 120,
    Magery: 100,
    'Evaluating Intelligence': 100,
    Meditation: 100,
    Spellweaving: 100,
  },
  armor: 80,
  resists: {
    physical: [48, 52],
    fire: [77, 82],
    cold: [56, 61],
    poison: [32, 40],
    energy: [69, 71],
  },
  damageTypes: { physical: 60, fire: 20, energy: 20 },
  aggroRange: 10,
  fame: 24000,
  karma: -24000,
  treasureLevel: 5,
  sound: 589,
  sounds: { idle: 0x581, anger: 0x582, attack: 0x580, hurt: 0x583, death: 0x57f },
  abilities: [castsSpells()],
  loot: [arcanistScrolls(1, 6), ...lootPack('super boss', 8)],
  onHit(self, target) {
    howlOfCacophony(self, target);
  },
  onHurt(self) {
    if (Math.random() < 0.06) peerless(self)?.spillAcid(self, between(1, 3));
  },
  onDeath(self, _killer, corpse) {
    if (corpse) {
      corpse.add('grizzled bones');
      corpse.add(
        [
          'tombstone of the damned',
          'glob of monsterous interred grizzle',
          'monsterous interred grizzle maggots',
          'grizzled skull collection',
        ][random(4)]!,
      );
      if (Math.random() < 0.6) corpse.add('pet parrot');
      if (Math.random() < 0.05) corpse.add('grizzled mare statuette');
      if (Math.random() < 0.05)
        dropIf(
          self,
          corpse,
          [
            'grizzle gauntlets',
            'grizzle greaves',
            'grizzle helm',
            'grizzle tunic',
            'grizzle vambraces',
          ][random(5)]!,
        );
    }
    died(self, corpse);
  },
});
