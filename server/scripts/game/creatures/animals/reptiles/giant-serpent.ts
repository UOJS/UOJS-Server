import { creature, lootPack } from '@uojs/server/scripting';
import { snakeHue } from '../../_hues.ts';

/**
 * A giant serpent. Goes for people on sight; half its blows poison, greater four times
 * in five and deadly the fifth. Of a snake's colour (hue 2001 to 2018); it carries a bone.
 * No poison up to greater harms it. Its body yields 4 meat, 15 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant serpent', {
  name: 'a giant serpent',
  bodies: [21],
  hits: [112, 129],
  damage: [7, 17],
  str: 201,
  dex: 68,
  int: 76,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 68,
  skills: { Poisoning: 85.1, 'Resisting Spells': 32.6 },
  armor: 32,
  resists: {
    physical: [30, 35],
    fire: [5, 10],
    cold: [10, 20],
    poison: [70, 90],
    energy: [10, 20],
  },
  damageTypes: { physical: 40, poison: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 2,
  carves: { meat: 4, hides: 15 },
  sound: 219,
  loot: [...lootPack('average'), { item: 0x0f7e }],
  abilities: [
    {
      name: 'poison bite',
      poisonLevel: 3,
      hit(self, target) {
        if (Math.random() < 0.5) target.poison(Math.random() < 0.8 ? 2 : 3, self);
      },
    },
  ],
  onSpawn: (self) => self.setHue(snakeHue()),
});
