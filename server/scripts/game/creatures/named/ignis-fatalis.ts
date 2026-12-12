import { creature, castsSpells } from '@uojs/server/scripting';
import { foesNear, harm } from '../../features/valley-of-eodon/_creatures.ts';

/**
 * Ignis Fatalis, brought forth by the moonstone power generators of the Kotl
 * antechamber while Zipactriotl is awake (Time of Legends, Publish 93:
 * features/myrmidex-threat/index.ts). Goes for people on sight, a murderer to all;
 * casts as a mage and weaves as an arcanist (100 Magery, Spellweaving and
 * Focus). Its aura of energy: every thirty seconds, while whoever it fights
 * is within three tiles, each player and player's pet within five takes 20
 * to 30 energy ("The creature's aura of energy is damaging you!").
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

export default creature('ignis fatalis', {
  name: 'Ignis Fatalis',
  bodies: [261],
  hits: [500, 500],
  damage: [15, 22],
  str: 355,
  dex: 125,
  int: 600,
  stepSeconds: 0.3,
  wrestling: 100,
  tactics: 100,
  skills: {
    'Resisting Spells': 100,
    'Detecting Hidden': 100,
    Magery: 100,
    'Evaluating Intelligence': 100,
    Meditation: 100,
    Focus: 100,
    Spellweaving: 100,
  },
  resists: {
    physical: [40, 50],
    fire: [40, 50],
    cold: [60, 70],
    poison: [70, 80],
    energy: [100, 100],
  },
  damageTypes: { physical: 0, energy: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  sound: 1387,
  abilities: [castsSpells()],
  since: 'tol',
  onThink(self) {
    const foe = self.target;
    if (!foe || foe.dead || self.distanceTo(foe) > 3 || !self.lineTo(foe)) return;
    if (!self.ready('aura of energy', 30)) return;
    for (const who of foesNear(self, 5)) {
      if (self.engine.forbidden('harm', self, who) !== undefined) continue;
      harm(self, who, roll(20, 30), { energy: 100 });
      who.tellCliloc(1072073, undefined, { affix: { text: self.name, before: true } }); // <name> : The creature's aura of energy is damaging you!
      who.effect(0x374a, { speed: 10, duration: 30 });
      who.sound(0x51d);
    }
  },
});
