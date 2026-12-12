import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An enraged colossus, from Stygian Abyss on: a rising colossus that serves
 * no one, such as guards a buried treasure. Goes for people on sight. No
 * poison harms it, and it does not bleed.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enraged colossus', {
  name: 'Rising Colossus',
  bodies: [829],
  hits: [600, 600],
  damage: [18, 21],
  str: 600,
  dex: 70,
  int: 80,
  stepSeconds: 0.5,
  wrestling: 130,
  tactics: 125,
  skills: { 'Resisting Spells': 127.5 },
  armor: 58,
  resists: {
    physical: [56, 63],
    fire: [29, 30],
    cold: [53, 54],
    poison: [54, 58],
    energy: [26, 29],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sounds: { attack: 0x627, hurt: 0x629 },
  bleedImmune: true,
  loot: [...lootPack('filthy rich', 4), ...lootPack('gems', 8)],
  since: 'sa',
});
