import {
  castsSpells,
  creature,
  lootPack,
  type Being,
  type Creature,
  type Thing,
} from '@uojs/server/scripting';
import { wear } from '../../../people/_people.ts';
import boneKnight from '../undead/bone-knight.ts';
import boneMagi from '../undead/bone-magi.ts';

/**
 * The Zealots of Khaldun, the Knight and the Summoner, in the dungeon of
 * Khaldun: always reckoned murderers, they go for anyone near,
 * and no poison but the lethal harms the knight.
 *
 * - The Knight, in bone armour, with a viking sword and a metal shield, all
 *   of hue 0x835, and boots.
 * - The Summoner, who casts as a mage, in a bone helm of that hue, and
 *   leather gloves, a necklace, a cloak, a kilt and sandals of hue 0x66D.
 *
 * Neither leaves a body: struck down, each rises at once, in a burst of
 * flame, as a bone knight (the Knight) or a bone mage (the Summoner) that
 * carries four filthy rich hauls beside its own and goes on with the fight. Its killer gains
 * nothing for the zealot, which never died, nor for what rose from it: no
 * fame, karma or other award comes of either's fall (`noKillAwards`), though
 * each keeps its karma, and so fears what the evil fear.
 */

/** Rises in a zealot's place, carrying what it would have carried, and fights on. */
function rise(
  self: Creature,
  as: string,
  killer: Being | undefined,
  corpse: Thing | undefined,
): void {
  corpse?.remove();
  self.engine.soundAt(self, 0x288);
  self.engine.sparkle(self, 0x3709, 0);
  const risen = self.engine.makeCreature(
    as,
    { map: self.map, x: self.x, y: self.y, z: self.z },
    self.range,
  );
  if (risen && killer && !killer.dead) risen.attack(killer);
}

const zealot = creature('khaldun zealot', {
  name: 'Zealot of Khaldun the Knight',
  bodies: [400],
  hits: [448, 470],
  damage: [15, 25],
  str: 375,
  dex: 158,
  int: 88,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 95,
  anatomy: 125,
  skills: { Swordsmanship: 125, 'Resisting Spells': 95 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [25, 30],
    cold: [50, 60],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 75, cold: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  fame: 10000,
  karma: -10000,
  noKillAwards: true,
  sound: 0x184,
  sounds: { idle: 0x184, anger: 0x286, hurt: 0x19f, death: 0x288 },
  onSpawn(self) {
    for (const piece of [
      'vikingSword',
      'metalShield',
      'boneHelm',
      'boneArms',
      'boneGloves',
      'boneChest',
      'boneLegs',
    ] as const)
      wear(self, piece, 0x835);
    wear(self, 'boots');
  },
  onDeath(self, killer, corpse) {
    rise(self, 'khaldunboneknight', killer, corpse);
  },
});

const summoner = creature('khaldun summoner', {
  name: 'Zealot of Khaldun the Summoner',
  bodies: [400],
  hits: [421, 480],
  damage: [5, 15],
  str: 375,
  dex: 125,
  int: 601,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 95, Magery: 95, 'Evaluating Intelligence': 100, Meditation: 125 },
  armor: 36,
  resists: {
    physical: [35, 40],
    fire: [25, 30],
    cold: [50, 60],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 75, cold: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 10000,
  karma: -10000,
  noKillAwards: true,
  sound: 0x184,
  sounds: { idle: 0x184, anger: 0x286, hurt: 0x19f, death: 0x288 },
  abilities: [castsSpells()],
  onSpawn(self) {
    wear(self, 'leatherGloves', 0x66d);
    wear(self, 'boneHelm', 0x835);
    for (const piece of ['necklace', 'cloak', 'kilt', 'sandals'] as const) wear(self, piece, 0x66d);
  },
  onDeath(self, killer, corpse) {
    rise(self, 'khaldunbonemagi', killer, corpse);
  },
});

/** What rises from them: a bone knight and a bone mage as any other, with all such a one carries, but for the four hauls they carry besides and the nothing their fall is worth. */
const knight = creature('khaldun bone knight', {
  ...boneKnight.script,
  // A bone knight's standing, which the data gives only to a kind of that name.
  fame: 3000,
  karma: -3000,
  noKillAwards: true,
  gold: [0, 0],
  loot: [...(boneKnight.script.loot ?? []), ...lootPack('filthy rich', 4)],
});
const magi = creature('khaldun bone magi', {
  ...boneMagi.script,
  // A bone mage's standing, which the data gives only to a kind of that name.
  fame: 3000,
  karma: -3000,
  noKillAwards: true,
  gold: [0, 0],
  loot: [...(boneMagi.script.loot ?? []), ...lootPack('filthy rich', 4)],
});

export default [zealot, summoner, knight, magi];
