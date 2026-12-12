import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import type { ExodusEncounter } from '../../features/exodus/index.ts';
import { between, harm, isFoe } from './_sa-bosses.ts';

/**
 * Clockwork Exodus, of High Seas' Exodus Encounter (Publish 79, November
 * 2012), summoned by a party's ritual to what used to be Ver Lor Reg
 * (game/features/exodus/index.ts, which keeps him there, gates who may
 * join, and gives his artifacts and the gold that rains where he falls).
 * Goes for people on sight; no poison up to greater harms it.
 *
 * - **The death vortex**: whenever he lands a blow, or is struck or harmed
 *   by a spell, at whoever it was, if they have moved since his last ("~1_CREATURE~
 *   casts a deadly vortex at you!"): three vortices about them for fifteen
 *   seconds, each taking from whoever stands beside it three fifths of their
 *   mana or seven tenths of their stamina.
 * - **His aura of energy**: every thirty seconds of a fight, while whoever he
 *   fights is within three tiles and he has twenty mana for it, twenty to
 *   thirty energy to everyone of his foes within five (1072073).
 * - **Bleeding blows**: his weapon move, Bleed Attack (game/creatures/_creature-moves.ts).
 *
 * His blows are half physical, a sixth fire and a third energy: the share
 * of 75, 25 and 50 he is given elsewhere, which adds to more than the whole.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const encounter = (self: Being): ExodusEncounter | undefined =>
  self.engine.service<ExodusEncounter>('exodus-encounter');

function aura(self: Creature): void {
  const target = self.fighting;
  if (!target || self.distanceTo(target) > 3 || self.mana < 20) return;
  if (!self.ready('aura of energy', 30)) return;
  self.setMana(self.mana - 20);
  for (const who of self.nearby(5)) {
    if (!isFoe(self, who)) continue;
    harm(self, who, between(20, 30), { energy: 100 });
    who.tellCliloc(1072073, undefined, { affix: { text: self.name, before: true } }); // <name> : The creature's aura of energy is damaging you!
    who.effect(0x374a, { speed: 10, duration: 30 });
    who.sound(0x51d);
  }
}

export default creature('clockwork exodus', {
  name: 'Clockwork Exodus',
  bodies: [1248],
  hue: 0x9c4,
  hits: [50000, 50000],
  damage: [20, 30],
  str: 901,
  dex: 632,
  int: 676,
  stepSeconds: 0.4,
  wrestling: 98,
  tactics: 98,
  anatomy: 120,
  skills: {
    'Evaluating Intelligence': 130,
    'Resisting Spells': 140,
    Mysticism: 120,
    Necromancy: 120,
    'Spirit Speak': 120,
    Poisoning: 120,
    Meditation: 120,
    Healing: 120,
  },
  armor: 20,
  resists: {
    physical: [75, 90],
    fire: [50, 65],
    cold: [45, 60],
    poison: [45, 60],
    energy: [45, 60],
  },
  damageTypes: { physical: 50, fire: 17, energy: 33 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 2,
  notoriety: 'murderer',
  fame: 24000,
  karma: -24000,
  treasureLevel: 5,
  sound: 639,
  loot: [...lootPack('super boss', 2)],
  since: 'hs',
  onThink: aura,
  onHit(self, target) {
    encounter(self)?.spawnVortices(self, target);
  },
  onHurt(self, by) {
    if (by && !by.is(self)) encounter(self)?.spawnVortices(self, by);
  },
  onDeath(self, killer, corpse) {
    encounter(self)?.died(self, corpse, killer);
  },
});
