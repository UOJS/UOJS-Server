import {
  castsSpells,
  creature,
  lootPack,
  type Being,
  type CreatureScript,
  type Creature,
} from '@uojs/server/scripting';

/**
 * The Harrower, called up in the
 * star room by the six champions' skulls (game/features/champion-spawns/harrower.ts). It
 * casts as a necromancer-mage, draws players to it, and its first death is
 * no death: it rises again in its true form, with its tentacles about it,
 * and nobody is given fame, karma or credit for the first form's fall.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
interface HarrowerMind {
  think(self: Creature): void;
}
const mind = (self: Being): HarrowerMind | undefined =>
  self.engine.service<HarrowerMind>('harrower');

const common: CreatureScript = {
  hits: [30000, 30000],
  damage: [32, 35],
  str: 950,
  dex: 130,
  int: 1100,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 100,
  skills: { 'Resisting Spells': 140, Magery: 120, 'Evaluating Intelligence': 120, Meditation: 120 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [60, 80],
    cold: [60, 80],
    poison: [60, 80],
    energy: [60, 80],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 18,
  poisonImmune: 4,
  dispels: true,
  fame: 22500,
  karma: -22500,
  abilities: [castsSpells()],
  loot: [...lootPack('super boss', 2), ...lootPack('meager')],
  onThink: (self) => mind(self)?.think(self),
};

const harrower = creature('harrower', {
  ...common,
  // Of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'the harrower',
  flees: 0.2,
  fleesByChance: true,
  bodies: [146],
  noKillAwards: true,
});
const trueHarrower = creature('true harrower', {
  ...common,
  // Of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'the true harrower',
  flees: 0.2,
  fleesByChance: true,
  bodies: [780],
  hue: 0x497,
  hits: [65000, 65000],
});

export default [harrower, trueHarrower];
