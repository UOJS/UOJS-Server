import { creature, lootPack } from '@uojs/server/scripting';
import {
  between,
  crimsonMeteor,
  due,
  fireColumn,
  flightAndFury,
  fallen,
  putOff,
  random,
  stygianFireball,
} from './_sa-bosses.ts';

/**
 * The Stygian Dragon, from Stygian Abyss on: the master of its instanced lair (game/features/peerless/sa.ts).
 * Goes for people on sight, sends back what is summoned against it, and makes Bladeweaves and Talon Strikes
 * (game/creatures/_creature-moves.ts). Every thirty seconds to a minute of a fight, one of its powers, as the
 * expansion's publish tells them (game/creatures/named/_sa-bosses.ts): Crimson Meteor (fireballs raining about its
 * foe, fields of fire and 70 to 125 fire), the Stygian Fireball (120 to 150 chaos), a column of fire toward its
 * foe, or Flight and Fury (it takes wing and comes down beside another of its foes).
 * Its body yields 19 meat and 30 barbed hides, and holds its head; dead, its lair is told. Its artifacts are given
 * by game/creatures/sa-bosses.ts.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stygian dragon', {
  name: 'Stygian Dragon',
  since: 'sa',
  bodies: [826],
  hits: [30000, 30000],
  damage: [33, 55],
  str: 702,
  dex: 250,
  int: 180,
  stepSeconds: 0.5,
  wrestling: 116,
  tactics: 123,
  anatomy: 100,
  skills: { 'Resisting Spells': 152.5, Ninjitsu: 50 },
  armor: 60,
  resists: {
    physical: [80, 90],
    fire: [80, 90],
    cold: [60, 70],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { physical: 25, fire: 50, energy: 25 },
  aggroRange: 10,
  dispels: true,
  notoriety: 'murderer',
  fame: 15000,
  karma: -15000,
  carves: {
    meat: 19,
    hides: 30,
    scales: { amount: 7, colour: 'red', byBody: { 12: 'yellow' } },
    dragonBlood: 48,
  },
  hideKind: 'barbed',
  sound: 362,
  loot: [...lootPack('super boss', 4), ...lootPack('gems', 8), { item: 'stygian dragon head' }],
  onThink(self) {
    const target = self.target;
    if (!target || target.dead) return;
    if (!due(self, 'power')) return;
    putOff(self, 'power', between(30, 60));
    switch (random(4)) {
      case 0:
        return crimsonMeteor(self, target);
      case 1:
        return stygianFireball(self, target);
      case 2:
        return fireColumn(self, target);
      default:
        return flightAndFury(self);
    }
  },
  onDeath(self, _killer, corpse) {
    fallen(self, corpse);
  },
});
