import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { died, dropIf, fireRing, helper, near, peerless, random } from './_peerless.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * The Shimmering Effusion, the peerless master of the Prism of Light, from
 * Mondain's Legacy on (its altar is game/features/peerless/index.ts). Goes for
 * people on sight, casts spells, and sends back whatever is summoned against
 * it.
 *
 * Four times, as its health falls below four fifths, three fifths, two
 * fifths and a fifth (one time in ten as it thinks), it calls up as many of
 * a mantra effervescence, a corporeal brume or a fetid essence (each by
 * chance) as there are fighters in its room, five at most, within two tiles
 * of it.
 *
 * While it has more than four fifths of its health, now and then a ring of
 * fire rises about it for five seconds, burning as a fire field does
 * (`fireRing`, _peerless.ts).
 *
 * Its body holds a captured essence and shimmering crystals, one time in
 * twenty one of the statuettes of it and its three kinds, a ferret
 * imprisoned in crystal one time in twenty, and a crystalline ring one time
 * in forty; with the peerless' shared drops, but no minor artifact.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const HELPERS = ['mantra effervescence', 'corporeal brume', 'fetid essence'];

export default creature('shimmering effusion', {
  name: 'a shimmering effusion',
  since: 'ml',
  bodies: [261],
  hits: [20000, 20000],
  damage: [27, 31],
  str: 525,
  dex: 375,
  int: 1550,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 103,
  skills: {
    'Resisting Spells': 150,
    Magery: 150,
    'Evaluating Intelligence': 150,
    Meditation: 120,
    Spellweaving: 120,
  },
  resists: {
    physical: [60, 80],
    fire: [60, 80],
    cold: [60, 80],
    poison: [60, 80],
    energy: [60, 80],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  dispels: true,
  fame: 30000,
  karma: -30000,
  treasureLevel: 5,
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(1, 6),
    ...lootPack('super boss', 8),
    { item: 'pet parrot', chance: 0.1 },
    { item: 'pet parrot', chance: 0.1 },
    ...lootPack('high scrolls', 3),
    ...lootPack('medium scrolls', 3),
  ],
  onThink(self) {
    fireRing(self);
    if (!self.target || peerless(self)?.waveDue(self, 4, 0.1) !== true) return;
    const altar = peerless(self)?.altarOf(self);
    const count = Math.min(5, altar ? (peerless(self)?.fighters(self).length ?? 0) : 1);
    for (let i = 0; i < count; i++) helper(self, HELPERS[random(3)]!, near(self, 2));
  },
  onDeath(self, _killer, corpse) {
    if (corpse) {
      corpse.add('captured essence');
      corpse.add('shimmering crystals');
      if (Math.random() < 0.05)
        corpse.add(
          [
            'shimmering effusion statuette',
            'corporeal brume statuette',
            'mantra effervescence statuette',
            'fetid essence statuette',
          ][random(4)]!,
        );
      if (Math.random() < 0.05) corpse.add('ferret imprisoned in crystal');
      if (Math.random() < 0.025) dropIf(self, corpse, 'crystalline ring');
    }
    died(self, corpse);
  },
  sounds: { idle: 0x1bf, attack: 0x1c0, hurt: 0x1c1, death: 0x1c2 },
});
