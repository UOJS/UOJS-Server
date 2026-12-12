import { creature, castsSpells, fireBreath, lootPack, poisonBite } from '@uojs/server/scripting';
import type { Mounts } from '../../mounts.ts';

/**
 * A minion of scelestus, from Stygian Abyss on. Goes for people on sight, casts spells, breathes fire, poisons with its blows (lethal).
 * No poison harms it. One blow in five that it lands on a rider knocks them
 * from their mount (or, from Mondain's Legacy, out of a ninja's animal form),
 * and they cannot ride again for ten seconds. Strayed more than forty-five
 * tiles from home with nobody to fight (or, fighting, one thought in a
 * hundred), it goes back there at once.
 * One in two carries one of the Athenaeum Isle's documents (game/quests/the-ritual.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('minion of scelestus', {
  name: 'a minion of scelestus',
  since: 'sa',
  bodies: [9],
  hue: 0x487,
  hits: [30000, 30000],
  damage: [19, 21],
  str: 390,
  dex: 188,
  int: 213,
  stepSeconds: 0.4,
  wrestling: 115,
  tactics: 115,
  skills: {
    'Resisting Spells': 135.4,
    Poisoning: 120,
    Magery: 120,
    'Evaluating Intelligence': 110,
  },
  resists: {
    physical: [55, 65],
    fire: [50, 50],
    cold: [100, 100],
    poison: [100, 100],
    energy: [50, 50],
  },
  damageTypes: { physical: 20, cold: 20, poison: 50, energy: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 357,
  abilities: [castsSpells(), fireBreath(), poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('super boss'), ...lootPack('ultra rich')],
  onHit(self, target) {
    const mounts = self.engine.service<Mounts>('mounts');
    if (!mounts || Math.random() >= 0.2 || !mounts.unseatable(target)) return;
    if (target.isPlayer) {
      if (mounts.inAnimalForm(target))
        target.tellCliloc(1114066, undefined, { args: self.name }); // ~1_NAME~ knocked you out of animal form!
      else target.tellCliloc(1040023); // You have been knocked off of your mount!
    }
    mounts.dismount(target, { dazedSeconds: 10 });
    target.sound(0x140);
    self.engine.glow(target, 0x3728, 10, 15, 0);
  },
  onThink(self) {
    // One placed by hand has no home to be taken back to.
    if (self.dead || self.roams || self.masterSerial !== undefined) return;
    if ((self.home.map ?? 0) !== self.map) return;
    if (self.distanceTo(self.home) <= 45) return;
    if (self.fighting && Math.random() >= 0.01) return;
    for (const one of self.nearby(10))
      if (one.isPlayer) one.tell('The minion has returned to its home.');
    self.effect(0x376a, { speed: 9, duration: 32 });
    self.moveTo(self.home);
  },
});
