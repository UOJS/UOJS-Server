import { creature, lootPack } from '@uojs/server/scripting';
import { samuraiFighting } from '../../_eastern-fighters.ts';
import { growHair, hue, LAYER, oneOf } from '../../../people/_people.ts';
import { changeWeapon, gearToCorpse } from '../../_tokuno-creatures.ts';

/**
 * A ronin, a masterless samurai of Tokuno, from Samurai Empire on: a man or
 * a woman who goes for people on sight and is always reckoned a murderer,
 * whom no bard can touch (game/skills/_barding.ts). It fights as a samurai
 * (game/creatures/_eastern-fighters.ts),
 * readying Bushido's moves and taking its stances with its Bushido of 107.5.
 *
 * It wears samurai tabi, a leather hiro sode and a leather do; a light plate
 * jingasa, a chain hatsuburi, a decorative plate kabuto or a leather
 * jingasa; studded haidate, leather suneate or plate suneate; and holds a
 * no-dachi four times in five, else a halberd. In its pack are a wakizashi
 * and a longsword, and in a fight it takes up another of its weapons every
 * thirty seconds to a minute. All of it falls with its body, with a Book of
 * Bushido.
 *
 * It makes Riding Swipes of its own, eight swings in ten at one who rides
 * (game/creatures/_creature-moves.ts). It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const HELMS = [0x2781, 0x2774, 0x2778, 0x2776] as const; // light plate jingasa, chain hatsuburi, decorative plate kabuto, leather jingasa
const LEGS = [0x278b, 0x2786, 0x2788] as const; // studded haidate, leather suneate, plate suneate

export default creature('ronin', {
  name: 'a ronin',
  bodies: [400, 401],
  hits: [301, 400],
  damage: [17, 25],
  str: 351,
  dex: 38,
  int: 106,
  stepSeconds: 0.6,
  wrestling: 100.1,
  tactics: 122.6,
  anatomy: 117.6,
  skills: {
    'Resisting Spells': 50.1,
    Fencing: 100.1,
    'Mace Fighting': 100.1,
    Swordsmanship: 100.1,
    Bushido: 107.5,
  },
  resists: {
    physical: [55, 75],
    fire: [40, 60],
    cold: [35, 55],
    poison: [50, 70],
    energy: [55, 75],
  },
  damageTypes: { physical: 90, poison: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  notoriety: 'murderer',
  fame: 8500,
  karma: -8500,
  since: 'se',
  abilities: [samuraiFighting()],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('gems', 2),
    { item: 'book of bushido' },
  ],
  onSpawn(self) {
    self.setHue(hue.skin());
    growHair(self);
    self.dress(0x2796, LAYER.shoes); // samurai tabi
    self.dress(0x277e, LAYER.arms); // leather hiro sode
    self.dress(0x27c6, LAYER.innerTorso); // leather do
    self.dress(oneOf(HELMS), LAYER.helm);
    self.dress(oneOf(LEGS), LAYER.pants);
    self.dress(Math.random() > 0.2 ? 0x27a2 : 0x143e, LAYER.twoHanded); // a no-dachi, or a halberd
    self.dress(0x0e75, LAYER.backpack);
    self.give(0x27a4); // wakizashi
    self.give(0x0f61); // longsword
  },
  onThink: (self) => changeWeapon(self),
  onDeath: (self, _killer, corpse) => gearToCorpse(self, corpse),
});
