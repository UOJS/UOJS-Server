import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { harm } from './_sa-bosses.ts';
import { directionTo, lieutenantDied, lieutenantOrder, push } from './_shadowguard.ts';

/**
 * Virtuebane, one of Minax's lieutenants on Shadowguard's Roof, from Time of
 * Legends ("You didn't think that ridiculous pie trick would work twice in a
 * row?"; game/features/shadowguard/index.ts): "a demonic creature that dismounts
 * the adventurer", deaf to every bard. Goes for people on sight and casts
 * spells. While he fights within ten tiles:
 *
 * - Now and then (a minute or a minute and a half apart, the first a minute
 *   in) he cries "You will burn to a pile of ash!" and three seconds later
 *   bursts in flame: every player and pet within eight of him takes 100 to
 *   150, half of it physical and half fire, is thrown up to twelve tiles off
 *   and held fast three seconds.
 * - Between, as often, a bolt at whom he fights knocks them off what they
 *   ride (or out of the air), dazed ten seconds, with 15 to 25 physical.
 *
 * Hurt to three quarters he calls up minotaur captains, daemons and titans.
 * No poison up to lethal harms him; only the last lieutenant of a Roof keeps
 * his loot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

interface Mounts {
  unseatable(who: Being): boolean;
  dismount(rider: Being, options?: { dazedSeconds?: number }): unknown;
}

const now = (self: Being): number => self.engine.now();
const later = (self: Being, least: number, most: number): number =>
  now(self) + least + Math.random() * (most - least);

function nuke(self: Creature): void {
  if (self.dead || self.gone) return;
  for (let r = 0; r < 2; r++)
    self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x3709, 0x208);
  const caught = self
    .nearby(8)
    .filter(
      (one) =>
        !one.dead &&
        (one.isPlayer || one.master?.isPlayer) &&
        self.engine.forbidden('harm', self, one) === undefined,
    );
  self.after(1.75, () => {
    for (const one of caught) {
      if (one.dead || one.gone) continue;
      harm(self, one, 100 + Math.floor(Math.random() * 51), { physical: 50, fire: 50 });
      push(one, directionTo(self, one), 12);
      one.paralyze(3);
    }
  });
}

function dismount(self: Creature, target: Being): void {
  self.shoot(target, 0x36d4, { speed: 7 });
  self.sound(0x15e);
  self.after(0.25 * Math.max(1, self.distanceTo(target)), () => {
    if (target.dead || target.gone) return;
    const mounts = self.engine.service<Mounts>('mounts');
    if (mounts?.unseatable(target)) mounts.dismount(target, { dazedSeconds: 10 });
    harm(self, target, 15 + Math.floor(Math.random() * 11), { physical: 100 });
  });
}

export default creature('virtuebane', {
  name: 'Virtuebane',
  bodies: [1071],
  hits: [9500, 10000],
  damage: [24, 33],
  str: 513,
  dex: 575,
  int: 563,
  stepSeconds: 0.3,
  wrestling: 125,
  tactics: 123,
  skills: { 'Resisting Spells': 175, Magery: 142.5, 'Evaluating Intelligence': 140, Meditation: 0 },
  resists: {
    physical: [60, 85],
    fire: [70, 90],
    cold: [40, 50],
    poison: [90, 95],
    energy: [50, 75],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  notoriety: 'murderer',
  fame: 32000,
  karma: -32000,
  abilities: [castsSpells()],
  loot: lootPack('super boss', 7),
  since: 'tol',
  onSpawn(self) {
    self.data['nextNuke'] = now(self) + 60;
    self.data['nextDismount'] = now(self) + 60;
  },
  onThink(self) {
    const target = self.target;
    if (!target || target.dead || self.distanceTo(target) > 10) return;
    if (now(self) >= Number(self.data['nextNuke'] ?? 0) && Math.random() < 0.05) {
      self.data['nextNuke'] = later(self, 60, 90);
      for (const who of self.watchers()) who.tellCliloc(1112362, self, { hue: 0x35 }); // You will burn to a pile of ash!
      self.after(3, () => nuke(self));
      return;
    }
    if (now(self) >= Number(self.data['nextDismount'] ?? 0)) {
      self.data['nextDismount'] = later(self, 60, 90);
      dismount(self, target);
    }
  },
  onOrder: lieutenantOrder,
  onDeath: (self, _killer, corpse) => lieutenantDied(self, corpse),
  sounds: { idle: 0x598, anger: 0x599, attack: 0x597, hurt: 0x59a, death: 0x596 },
});
