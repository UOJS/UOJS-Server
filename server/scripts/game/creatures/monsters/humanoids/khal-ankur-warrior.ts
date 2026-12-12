import { creature, lootPack, type Creature } from '@uojs/server/scripting';
import { WARRIOR_RANKS, type WarriorRank } from '../../../features/treasures-of-khaldun/_data.ts';
import { LAYER } from '../../../people/_people.ts';
import { dressCultist, keepBow } from './_khaldun-cultists.ts';

/**
 * Khal Ankur's cultist warriors, of the Treasures of Khaldun (Endless
 * Journey, Publish 101): "Cultists: Scout, Corporal, Lieutenant, Captain,
 * and General", the last rank of his champion spawn; men and women of
 * random names, their rank their title ("the Scout"). A Captain or a General
 * has 1,000 to 1,500 hits, the rest 600 to 800. The spawn's are Scouts to
 * Captains at random; Khal Ankur calls his Generals himself
 * (game/features/treasures-of-khaldun/index.ts), told so by the order "rank
 * general", and is shielded while one lives. Goes for whoever is nearest,
 * always reckoned a murderer. In chain or plate of 2697 or 2684, and armed
 * with a spear, quarter staff, black staff, tessen, cleaver or lajatang, or
 * half the time a bow or crossbow (_khaldun-cultists.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const OUTFITS = [
  [
    [0x13bf, LAYER.innerTorso, 2697], // chainmail tunic
    [0x13bb, LAYER.helm, 2697], // chainmail coif
    [0x1515, LAYER.cloak, 2697], // cloak
  ],
  [
    [0x1415, LAYER.innerTorso, 2697], // plate tunic
    [0x1411, LAYER.pants, 2697], // plate legs
    [0x1515, LAYER.cloak, 2697], // cloak
  ],
  [
    [0x1415, LAYER.innerTorso, 2684], // plate tunic
    [0x1411, LAYER.pants, 2684], // plate legs
    [0x1410, LAYER.arms, 2684], // plate arms
  ],
  [
    [0x13bf, LAYER.innerTorso, 2697], // chainmail tunic
    [0x13be, LAYER.pants, 2697], // chainmail leggings
    [0x170b, LAYER.shoes, 2697], // boots
  ],
] as const;
const WEAPONS = [0x0f62, 0x0e89, 0x0df0, 0x27a3, 0x0ec3, 0x27a7];
const TITLES: Readonly<Record<WarriorRank, string>> = {
  scout: 'the Scout',
  corporal: 'the Corporal',
  lieutenant: 'the Lieutenant',
  captain: 'the Captain',
  general: 'the General',
};

/** Makes a warrior of a rank: its title, and a Captain's or a General's hits. */
function makeRank(self: Creature, rank: WarriorRank): void {
  self.data['rank'] = rank;
  const given = String(self.data['given'] ?? self.name);
  self.data['given'] = given;
  self.rename(`${given} ${TITLES[rank]}`);
  if (rank === 'captain' || rank === 'general') {
    self.setHitsMax(1000 + Math.floor(Math.random() * 501));
    self.setHits(self.hitsMax);
  }
}

export default creature('khal ankur warrior', {
  name: 'Cultist',
  bodies: [0x190],
  hits: [600, 800],
  damage: [20, 30],
  str: 200,
  dex: 150,
  int: 125,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 117.5,
  skills: {
    Fencing: 117.5,
    'Mace Fighting': 117.5,
    Swordsmanship: 117.5,
    Archery: 117.5,
    'Resisting Spells': 117.5,
    Magery: 117.5,
    Meditation: 117.5,
  },
  resists: {
    physical: [20, 30],
    fire: [20, 30],
    cold: [20, 30],
    poison: [20, 30],
    energy: [20, 30],
  },
  fame: 5000,
  karma: -5000,
  notoriety: 'murderer',
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 0x45a,
  loot: [...lootPack('rich')],
  onSpawn(self) {
    dressCultist(self, { outfits: OUTFITS, weapons: WEAPONS, person: true });
    makeRank(self, WARRIOR_RANKS[Math.floor(Math.random() * 4)]!);
  },
  onThink: (self) => keepBow(self),
  onOrder(self, what) {
    if (what === 'rank general') makeRank(self, 'general');
  },
  since: 'ej',
});
