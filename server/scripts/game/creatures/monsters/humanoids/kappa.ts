import { creature, lootPack, type Creature, type Being } from '@uojs/server/scripting';
import { spillAcid } from '../../../items/acid-slime.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * A kappa, of Tokuno's waters, from Samurai Empire on. Goes for people on
 * sight. It carries three raw fish steaks, and twice over a half chance of
 * gears, a hinge or an axle.
 *
 * Hurt by someone, it may spill acidic slime (items/acid-slime.ts), told
 * 1070820 ("The creature spills a pool of acidic slime!"), and spends
 * fifteen mana if it has it. It rolls 1 to 100: a blow that kills it spills three pools, or four one time in five;
 * and below a hundred hit points, a roll under 21 spills one pool more, on
 * the kappa or, by an odd roll, on whoever hurt it (a single pool lands on
 * its target; more lie about the kappa). The killing blow's pools are
 * spilled as it dies, where it fell, by the hit points it had before that
 * blow: what it had when last it was hurt or thought.
 *
 * Its Life Leech draws its foe's life to mend it (game/creatures/_monster-abilities.ts).
 *
 * From Mondain's Legacy it may carry a peculiar seed (game/features/plants/index.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

/** When it is hurt: how many pools, and on whom a single one lands. */
function onDamage(
  self: Creature,
  from: Being | undefined,
  hitsBefore: number,
  willKill: boolean,
): void {
  if (!from || from.gone) return;
  const rand = 1 + Math.floor(Math.random() * 100);
  let amount = willKill ? ((rand % 5) >> 2) + 3 : 0;
  let target: Being = self;
  if (hitsBefore < 100 && rand < 21) {
    target = rand % 2 < 1 ? self : from;
    amount++;
  }
  if (amount <= 0) return;
  spillAcid(self, target, amount);
  from.tellCliloc(1070820); // The creature spills a pool of acidic slime!
  if (self.mana > 14) self.setMana(self.mana - 15);
}

export default creature('kappa', {
  name: 'a kappa',
  bodies: [240],
  hits: [151, 180],
  damage: [6, 12],
  str: 208,
  dex: 63,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 84,
  skills: { 'Resisting Spells': 65.1 },
  resists: {
    physical: [35, 50],
    fire: [35, 50],
    cold: [25, 50],
    poison: [35, 50],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x50a, anger: 0x50b, attack: 0x509, hurt: 0x50c, death: 0x508 },
  since: 'se',
  abilities: [library('LifeLeech')],
  loot: [
    ...lootPack('meager'),
    ...lootPack('average'),
    { item: 0x097a, amount: 3 }, // raw fish steaks
    { item: [0x1053, 0x1055, 0x105b], chance: 0.5 }, // gears, a hinge or an axle
    { item: [0x1053, 0x1055, 0x105b], chance: 0.5 },
  ],
  // What it has now, for the blow that kills it: it may have mended since it was last hurt.
  onThink(self) {
    self.data['hitsBefore'] = self.hits;
  },
  onHurt(self, by, amount) {
    onDamage(self, by, self.hits + amount, false);
    self.data['hitsBefore'] = self.hits;
  },
  onDeath(self, killer) {
    const before =
      typeof self.data['hitsBefore'] === 'number' ? self.data['hitsBefore'] : self.hitsMax;
    onDamage(self, killer, before, true);
  },
});
