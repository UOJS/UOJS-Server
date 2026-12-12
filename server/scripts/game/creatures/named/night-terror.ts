import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * Night Terror. Goes for people on sight, casts spells (as a necromage: Necromancy and Magery), poisons with its
 * blows (lethal).
 * No poison up to lethal harms it. From High Seas its body, cut open, gives one
 * at the Ritual the heart it asks for (quests/the-ritual.ts).
 * It came with Stygian Abyss, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('night terror', {
  name: 'Night Terror',
  since: 'sa',
  bodies: [780],
  hue: 0xb93,
  hits: [50000, 50000],
  damage: [10, 23],
  str: 426,
  dex: 55,
  int: 700,
  stepSeconds: 0.4,
  wrestling: 110,
  tactics: 120,
  skills: {
    'Resisting Spells': 95,
    Poisoning: 120,
    'Detecting Hidden': 120,
    Parrying: 65,
    Magery: 100,
    'Evaluating Intelligence': 110,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  armor: 54,
  resists: {
    physical: [60, 70],
    fire: [100, 100],
    cold: [80, 90],
    poison: [100, 100],
    energy: [70, 80],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.75 })],
  loot: [...lootPack('filthy rich', 3)],
  // From High Seas, its body holds the heart the Ritual asks for (quests/the-ritual.ts).
  onDeath(self, _killer, corpse) {
    if (self.engine.era.atLeast('hs')) corpse?.set('nightTerror', true);
  },
});
