import { creature, lootPack } from '@uojs/server/scripting';
import { LAYER } from '../../../people/_people.ts';
import { dressCultist, isArcher, keepBow, spotNear } from './_khaldun-cultists.ts';

/**
 * A cultist ambusher, of the Treasures of Khaldun (Endless Journey, Publish
 * 101): of the third rank of Khal Ankur's champion spawn, with the shadow
 * fiends. Goes for whoever is nearest, always reckoned a murderer. Dressed
 * in ringmail and chain, in a robe and bear mask, or in a shirt and studded
 * leather, and armed with a kryss, spear, short spear, lance, pike, war
 * mace, mace, war hammer or war axe, or half the time a bow or crossbow
 * (_khaldun-cultists.ts). One that shoots, struck by a blow, an arrow or a
 * bolt (told it by the creature-reactions system), four times in ten steps
 * away in a flash to somewhere within ten tiles.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const OUTFITS = [
  [
    [0x13ec, LAYER.innerTorso, 1510], // ringmail tunic
    [0x13be, LAYER.pants, 1345], // chainmail leggings
    [0x170d, LAYER.shoes, 1345], // sandals
    [0x278e, LAYER.helm, 1345], // leather ninja hood
    [0x13c6, LAYER.gloves, 1345], // leather gloves
    [0x13cd, LAYER.arms, 1345], // leather sleeves
  ],
  [
    [0x1f03, LAYER.outerTorso, 2306], // robe
    [0x1545, LAYER.helm, 2683], // bear mask
  ],
  [
    [0x1517, LAYER.shirt, 676], // shirt
    [0x13f0, LAYER.pants, 0], // ringmail leggings
    [0x13dc, LAYER.arms, 0], // studded sleeves
    [0x13d5, LAYER.gloves, 0], // studded gloves
  ],
] as const;
const WEAPONS = [0x1401, 0x0f62, 0x1403, 0x26c0, 0x26be, 0x1407, 0x0f5c, 0x1439, 0x13b0];

export default creature('cultist ambusher', {
  name: 'Cultist Ambusher',
  bodies: [0x190],
  hue: 2500,
  hits: [500, 1000],
  damage: [8, 18],
  str: 175,
  dex: 150,
  int: 35,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 110,
  skills: {
    Fencing: 110,
    'Mace Fighting': 110,
    Swordsmanship: 110,
    Archery: 110,
    'Resisting Spells': 110,
    Parrying: 110,
  },
  resists: {
    physical: [10, 20],
    fire: [10, 20],
    cold: [10, 20],
    poison: [10, 20],
    energy: [10, 20],
  },
  fame: 8000,
  karma: -8000,
  notoriety: 'murderer',
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 0x45a,
  loot: [...lootPack('rich')],
  onSpawn: (self) => dressCultist(self, { outfits: OUTFITS, weapons: WEAPONS }),
  onThink: (self) => keepBow(self),
  onOrder(self, what) {
    if (what !== 'got melee attack' || !isArcher(self) || Math.random() >= 0.4) return;
    const to = spotNear(self, 10);
    if (!to) return;
    self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x3728, 0);
    self.engine.teleport(self, to);
    self.engine.sparkle(to, 0x3728, 0x1fe);
  },
  since: 'ej',
});
