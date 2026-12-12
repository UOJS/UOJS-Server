import { creature, lootPack, type Ability } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * An orc bomber. Goes for people on sight.
 * In a fight it throws a bomb at whoever it fights, within twelve tiles and
 * in its sight, every five to fifteen seconds, and three times in four a
 * second one three seconds after every other: a second later, 10 to 20 of
 * fire. It carries six to ten each of sulfurous ash, mandrake root and black
 * pearl, a mortar and pestle and a lesser explosion potion.
 * It rummages through corpses.
 * From Age of Shadows one in five carries a bola ball, and from High Seas one in two yeast.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
function bombs(): Ability {
  return {
    name: 'throws bombs',
    think(self, target) {
      const now = self.engine.now();
      if (now < Number(self.data['nextBomb'] ?? 0)) return;
      if (target.dead || target.map !== self.map || self.distanceTo(target) > 12) return;
      if (!self.lineTo(target)) return;
      const thrown = Number(self.data['bombs'] ?? 0) + 1;
      self.data['bombs'] = thrown;
      self.data['nextBomb'] =
        now + (thrown % 2 === 1 && Math.random() < 0.75 ? 3 : 5 + Math.random() * 10);
      self.engine.harmed(self, target);
      self.shoot(target, 0x1c19, { explodes: true });
      self.engine.later(1, () => {
        if (self.gone || target.gone || target.dead) return;
        harm(self, target, roll(10, 20), { fire: 100 });
      });
    },
  };
}

export default creature('orc bomber', {
  name: 'an orc bomber',
  bodies: [182],
  hits: [95, 123],
  damage: [1, 8],
  str: 181,
  dex: 103,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 83,
  skills: { 'Resisting Spells': 77.6, Swordsmanship: 72.6 },
  armor: 30,
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [15, 25],
    poison: [15, 20],
    energy: [25, 30],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  sound: 1114,
  abilities: [bombs()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    { item: 'sulfurous ash', amount: [6, 10] },
    { item: 'mandrake root', amount: [6, 10] },
    { item: 'black pearl', amount: [6, 10] },
    { item: 0x0e9b }, // mortar and pestle
    { item: 'lesser explosion potion' },
    { item: 'bola ball', chance: 0.2, since: 'aos' },
    { item: 'yeast', chance: 0.5, since: 'hs' },
  ],
});
