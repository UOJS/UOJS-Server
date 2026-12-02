import { creature, lootPack, type Being } from '@uojs/server/scripting';
import { died, dropIf, due, helper, isFoe, near, putOff, random } from './_peerless.ts';

/**
 * Chief Paroxysmus, the peerless master of the Palace of Paroxysmus, from
 * Mondain's Legacy on (his altar is game/features/peerless/index.ts). Goes for
 * people on sight and fights hand to hand; no poison harms him.
 *
 * A second after he comes, three bulbous putrifications rise within four
 * tiles of him. Hurt by a pet or something summoned, he eats it, healing as
 * many hit points as it had; hurt by a player not beside him, he pulls them
 * to him. His Poison Breath, every half a minute at most, four times in ten
 * as he thinks with his foe within three tiles, poisons everyone within ten
 * in his sight by his Poisoning (lethally) and burns them fifty points of
 * poison.
 *
 * His body holds the lard of Paroxysmus, one of his dinner, his corroded stein
 * or a string of parts of his victims, a pet parrot six times in ten, his
 * sweat one time in two, a swamp dragon statuette and the Scepter of the
 * Chief one time in twenty each; with the peerless' shared drops.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
interface Combat {
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
}

/** A poison by Poisoning, as a breath of it carries: lesser above 20, greater above 60, lethal from 100. */
const breathPoison = (self: Being): number => {
  const skill = self.skill('Poisoning');
  return skill >= 100 ? 4 : skill > 60 ? 3 : skill > 40 ? 2 : skill > 20 ? 1 : 0;
};

export default creature('chief paroxysmus', {
  name: 'a chief paroxysmus',
  since: 'ml',
  bodies: [256],
  hits: [50000, 50000],
  damage: [27, 31],
  str: 1316,
  dex: 79,
  int: 81,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 120,
  anatomy: 120,
  skills: { 'Resisting Spells': 120, Poisoning: 120 },
  resists: {
    physical: [75, 85],
    fire: [40, 50],
    cold: [50, 60],
    poison: [55, 65],
    energy: [50, 60],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  poisonImmune: 4,
  fame: 25000,
  karma: -25000,
  loot: [...lootPack('super boss', 8)],
  onSpawn(self) {
    self.after(1, () => {
      for (let i = 0; i < 3; i++) helper(self, 'bulbous putrification', near(self, 4));
    });
  },
  onHurt(self, by) {
    if (!by || by.is(self)) return;
    // A pet or something summoned is eaten whole.
    if (!by.isPlayer && (by.masterSerial !== undefined || by.summoned)) {
      self.heal(by.hits);
      by.slay(self);
      self.engine.soundAt({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x574);
      return;
    }
    if (by.isPlayer && !by.dead && self.distanceTo(by) > 1) {
      self.attack(by);
      self.engine.teleport(by, near(self, 1));
      by.effect(0x376a, { speed: 9, duration: 32 });
      by.sound(0x1fe);
    }
  },
  onThink(self) {
    const target = self.target;
    if (!target || target.dead || self.distanceTo(target) > 3 || !due(self, 'breath')) return;
    if (Math.random() >= 0.4) return;
    putOff(self, 'breath', 30);
    const combat = self.engine.service<Combat>('combat');
    for (const who of self.nearby(10)) {
      if (!isFoe(self, who) || !self.lineTo(who)) continue;
      who.poison(breathPoison(self), self);
      self.engine.sparkle({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x36b0, 0x229);
      combat?.harm(who, 50, { poison: 100 }, self);
    }
  },
  onDeath(self, _killer, corpse) {
    if (corpse) {
      corpse.add('lard of paroxysmus');
      corpse.add(
        ['paroxysmus dinner', 'paroxysmus corroded stein', 'string of parts of paroxysmus victims'][
          random(3)
        ]!,
      );
      if (Math.random() < 0.6) corpse.add('pet parrot');
      if (Math.random() < 0.5) corpse.add('sweat of paroxysmus');
      if (Math.random() < 0.05) corpse.add('paroxysmus swamp dragon statuette');
      if (Math.random() < 0.05) dropIf(self, corpse, 'scepter of the chief');
    }
    died(self, corpse);
  },
  sounds: { idle: 0x571, anger: 0x572, attack: 0x570, hurt: 0x573, death: 0x56f },
});
