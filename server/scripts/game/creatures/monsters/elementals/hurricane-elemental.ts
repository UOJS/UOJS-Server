import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A hurricane elemental, the vile water elementals' nastier cousin in Shadowguard's Fountain,
 * from Time of Legends (game/features/shadowguard/index.ts): it comes of a canal with a hole in it, and
 * slain there leaves no body but a piece of canal. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hurricane elemental', {
  name: 'a hurricane elemental',
  bodies: [16],
  hue: 0x77c,
  hits: [550, 700],
  damage: [14, 16],
  str: 450,
  dex: 195,
  int: 140,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 103,
  skills: {
    'Evaluating Intelligence': 102.5,
    Magery: 102.5,
    'Resisting Spells': 107.6,
    Parrying: 102.5,
    'Detecting Hidden': 63,
  },
  armor: 40,
  resists: {
    physical: [50, 60],
    fire: [45, 55],
    cold: [60, 70],
    poison: [70, 80],
    energy: [40, 60],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  sound: 278,
  abilities: [castsSpells()],
  loot: [...lootPack('average'), ...lootPack('meager'), ...lootPack('potions')],
  since: 'tol',
  onDeath(self, _killer, corpse) {
    self.engine
      .service<{ died(self: unknown, corpse: unknown): void }>('shadowguard')
      ?.died(self, corpse);
  },
});
