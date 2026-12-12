import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * Blood, of the Treasures of Khaldun (Endless Journey, Publish 101): of the
 * first rank of Khal Ankur's champion spawn, with the skelemental knights.
 * Red or blue at random. Goes for people on sight, poisons with its blows
 * (lesser), and its move is Bleed Attack (game/creatures/_creature-moves.ts). No poison up
 * to lesser harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('khaldun blood', {
  name: 'Blood',
  bodies: [51],
  hits: [130, 130],
  damage: [8, 18],
  str: 253,
  dex: 128,
  int: 101,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 93,
  skills: { 'Resisting Spells': 70, 'Detecting Hidden': 40 },
  armor: 8,
  resists: {
    physical: [30, 50],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  fame: 300,
  karma: -300,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 0,
  sound: 456,
  abilities: [poisonBite({ level: 0, chance: 0.5 })],
  loot: [...lootPack('poor'), ...lootPack('gems')],
  onSpawn(self) {
    self.setHue(Math.random() < 0.5 ? 33 : 1157);
  },
  since: 'ej',
});
