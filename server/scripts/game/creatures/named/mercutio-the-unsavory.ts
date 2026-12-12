import { creature, lootPack, type Creature } from '@uojs/server/scripting';

/**
 * Mercutio the Unsavory, of Exploring the Deep (Publish 83): the gambler
 * Champ Huthwait owes, who comes to one seeking his cutlass in the ruins
 * southwest of Vesper and is gone an hour after
 * (game/features/exploring-the-deep/index.ts). Goes for people on sight; a fighter
 * of the blade, the mace and the point, and always reckoned a murderer.
 * When he strikes or is struck, one time in ten his gang comes to his aid:
 * three to six brigands, while fewer than sixteen are about him. A cutlass,
 * a chain tunic, a shield, short pants and boots, none of which he leaves.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
function gang(self: Creature): void {
  if (Math.random() >= 0.1) return;
  const near = self.engine.beingsNear(self, 10).filter((one) => one.kind === 'brigand').length;
  if (near >= 16) return;
  const count = 3 + Math.floor(Math.random() * 4);
  const made = self.spawn('brigand', { count, passing: true });
  const foe = self.fighting;
  if (foe) for (const one of made) one.attack(foe);
}

export default creature('mercutio the unsavory', {
  name: 'Mercutio',
  bodies: [0x190],
  hue: 0x83ea,
  hits: [1000, 1300],
  damage: [11, 24],
  str: 1150,
  dex: 113,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 71,
  tactics: 111,
  skills: {
    Fencing: 111.8,
    'Mace Fighting': 111.3,
    Swordsmanship: 111.3,
    Parrying: 111.3,
    'Resisting Spells': 70.3,
  },
  resists: { physical: [10, 15], fire: [10, 15], poison: [10, 15], energy: [10, 15] },
  fame: 3000,
  karma: -3000,
  notoriety: 'murderer',
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  wears: [
    [0x1441, 1, 0], // a cutlass
    [0x13bf, 13, 0], // a chain tunic
    [0x1b72, 2, 0], // a bronze shield
    [0x152e, 4, 0x3b2], // short pants
    [0x170b, 3, 0x3b2], // boots
    [0x203b, 11, 0x44e], // short hair
  ],
  onSpawn(self) {
    self.setTitle('The Unsavory');
  },
  loot: [...lootPack('average')],
  onHit(self) {
    gang(self);
  },
  onHurt(self, by) {
    if (by && by.distanceTo(self) <= 1) gang(self);
  },
  since: 'hs',
});
