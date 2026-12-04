import { creature, castsSpells, lootPack, type Creature } from '@uojs/server/scripting';

/**
 * A shadow knight. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 * It came with Age of Shadows, and is in no era before it. From Time of Legends
 * (Publish 96, the Doom update: "updated AIs, stats, and skills") it knows
 * Necromancy and Spirit Speak, 110 of each, and casts as a necromage does
 * (castsSpells); before, a mage's spells alone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** From Time of Legends, its Necromancy: one made then, or one of before brought back in a world come to it. */
function necromage(self: Creature): void {
  if (!self.engine.era.atLeast('tol') || self.skill('Necromancy') > 0) return;
  self.setSkill('Necromancy', 110);
  self.setSkill('Spirit Speak', 110);
}

export default creature('shadow knight', {
  name: 'a shadow knight',
  since: 'aos',
  bodies: [311],
  hits: [5000, 5000],
  damage: [20, 30],
  str: 250,
  dex: 100,
  int: 110,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: {
    'Resisting Spells': 120,
    Poisoning: 80,
    'Detecting Hidden': 100,
    Hiding: 100,
    Magery: 100,
    'Evaluating Intelligence': 100,
    Meditation: 100,
  },
  armor: 54,
  resists: {
    physical: [90, 90],
    fire: [65, 65],
    cold: [75, 75],
    poison: [75, 75],
    energy: [55, 55],
  },
  damageTypes: { physical: 60, cold: 40 },
  aggroRange: 10,
  poisonImmune: 4,
  ignoresYoungProtection: true,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  sounds: { idle: 0x2ce, attack: 0x2c8, hurt: 0x2d1, death: 0x2c1 },
  onSpawn: necromage,
  onRestore: necromage,
});
