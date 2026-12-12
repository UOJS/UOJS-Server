import { creature, lootPack, type Ability } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * A sand vortex. Goes for people on sight.
 * In a fight, every ten to twenty seconds, it blasts whoever it fights with
 * sand, within twelve tiles and in its sight: a second later, 1 to 40 of
 * harm, nine tenths of it physical and a tenth fire. It carries a bone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
function sandAttack(): Ability {
  return {
    name: 'sand attack',
    think(self, target) {
      const now = self.engine.now();
      if (now < Number(self.data['nextSand'] ?? 0)) return;
      if (target.dead || target.map !== self.map || self.distanceTo(target) > 12) return;
      if (!self.lineTo(target)) return;
      self.data['nextSand'] = now + 10 + Math.random() * 10;
      self.engine.harmed(self, target);
      target.effect(0x36b0, { speed: 10, duration: 25 });
      self.engine.later(1, () => {
        if (self.gone || target.gone || target.dead) return;
        target.sound(0x4cf);
        harm(self, target, roll(1, 40), { physical: 90, fire: 10 });
      });
    },
  };
}

export default creature('sand vortex', {
  name: 'a sand vortex',
  bodies: [790],
  hits: [51, 62],
  damage: [3, 16],
  str: 108,
  dex: 183,
  int: 88,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 70,
  skills: { 'Resisting Spells': 150 },
  armor: 28,
  resists: {
    physical: [80, 90],
    fire: [60, 70],
    cold: [60, 70],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 90, fire: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 263,
  abilities: [sandAttack()],
  loot: [...lootPack('meager', 2), { item: 'bone' }],
});
