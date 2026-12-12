import { creature, castsSpells, lootPack, type Ability, type Being } from '@uojs/server/scripting';
import { masteryOf } from '../../../skills/_masteries.ts';

/** Wrestling Mastery's abilities used at its foe, one at random every ten to sixty seconds, as a creature of that mastery fights. */
const wrestlingMastery = (): Ability => ({
  name: 'fights with Wrestling mastery',
  think(self) {
    if (self.casting || self.paralyzed || !self.fighting) return;
    const now = self.engine.now();
    if (now < Number(self.data['next mastery'] ?? 0)) return;
    self.data['next mastery'] = now + 10 + Math.floor(Math.random() * 51);
    const abilities = masteryOf('Wrestling')?.abilities ?? [];
    const spell = abilities[Math.floor(Math.random() * abilities.length)];
    if (spell === undefined) return;
    self.engine
      .service<{ creatureUse(creature: Being, spell: number): boolean }>('mastery-abilities')
      ?.creatureUse(self, spell);
  },
});

/**
 * A headless elf, the third leader of the Treasures of the Sorcerer's
 * Dungeon's rooms. Goes for people on sight, casts spells, and fights with
 * Wrestling Mastery's abilities (game/skills/mastery-abilities.ts).
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('headless elf', {
  name: 'a headless elf',
  bodies: [31],
  hits: [8000, 8000],
  damage: [21, 27],
  str: 750,
  dex: 95,
  int: 475,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 135,
  anatomy: 135,
  skills: {
    Poisoning: 120,
    'Resisting Spells': 135,
    Parrying: 25,
    Magery: 115,
    'Evaluating Intelligence': 115,
    Meditation: 115,
  },
  resists: {
    physical: [70, 80],
    fire: [70, 80],
    cold: [60, 70],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 60, fire: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 925,
  abilities: [castsSpells(), wrestlingMastery()],
  loot: [...lootPack('ultra rich', 2)],
  since: 'tol',
});
