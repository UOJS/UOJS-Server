import { castsSpells, creature, lootPack, type CreatureKind } from '@uojs/server/scripting';
import type { Despise } from '../../features/despise/index.ts';

/**
 * Despise's two overlords (High Seas, Publish 78): Adrian the Glorious Lord,
 * whom the evil army is called to fight, and Andros the Dread Lord, whom the
 * good army is. Each a mage of 60,000 hit points; only the creatures a wisp
 * orb holds can harm him; his lieutenant, a wisp summoned at his side, makes
 * his harm a third more and what he takes a third less while it lives
 * (game/features/despise/index.ts, which raises him in the depths and gives his
 * artifacts).
 */
export function despiseBoss(
  key: string,
  own: {
    name: string;
    title: string;
    notoriety: 'innocent' | 'murderer';
    wears: readonly (readonly [number, number, number])[];
  },
): CreatureKind {
  return creature(key, {
    name: own.name,
    bodies: [0x190],
    hits: [60000, 60000],
    damage: [18, 28],
    str: 1050,
    dex: 550,
    int: 550,
    stepSeconds: 0.2,
    swingSeconds: 2,
    wrestling: 120,
    tactics: 120,
    anatomy: 120,
    skills: {
      'Resisting Spells': 120,
      Magery: 120,
      'Evaluating Intelligence': 120,
      Mysticism: 120,
      Focus: 160,
    },
    resists: {
      physical: [40, 60],
      fire: [40, 60],
      cold: [40, 60],
      poison: [40, 60],
      energy: [40, 60],
    },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    notoriety: own.notoriety,
    // Great fame, and karma as his side is: the good overlord's above nothing, the dread lord's below.
    fame: 22000,
    karma: own.notoriety === 'innocent' ? 22000 : -22000,
    // The good overlord is blue, and yet fought by the evil army with no crime in it.
    ...(own.notoriety === 'innocent' ? { initialInnocent: true } : {}),
    wears: own.wears,
    abilities: [castsSpells()],
    loot: [...lootPack('super boss', 3)],
    since: 'hs',
    onSpawn(self) {
      self.setTitle(own.title);
    },
    onThink(self) {
      self.engine.service<Despise>('despise')?.bossThink(self);
    },
  });
}
