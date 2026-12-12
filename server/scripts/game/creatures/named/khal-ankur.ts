import { castsSpells, creature, lootPack, type Creature } from '@uojs/server/scripting';
import type { TreasuresOfKhaldun } from '../../features/treasures-of-khaldun/index.ts';

/**
 * Khal Ankur, the champion of the Treasures of Khaldun (Endless Journey,
 * Publish 101): "a great warrior named Khal Ankur lead a cult devoted to
 * death and sacrifice", raised by the fallen star. Goes for people on
 * sight, wrestles as a master, casts necromancy, and sends back what is
 * summoned against it; always reckoned a murderer.
 * No poison up to lethal harms it, nor does bleeding.
 *
 * Come as his spawn's champion (game/features/treasures-of-khaldun/index.ts) he is
 * shielded while a General of his lives, calls another every two to three
 * minutes and speaks the while; below 60% of his hits his blows may call
 * down the star's fire about him.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const khaldun = (self: Creature): TreasuresOfKhaldun | undefined =>
  self.engine.service<TreasuresOfKhaldun>('treasures-of-khaldun');

export default creature('khal ankur', {
  name: 'Khal Ankur',
  bodies: [1479],
  hits: [30000, 30000],
  damage: [28, 35],
  str: 750,
  dex: 550,
  int: 850,
  stepSeconds: 0.2,
  wrestling: 120,
  tactics: 90,
  skills: {
    'Resisting Spells': 150,
    'Detecting Hidden': 100,
    Parrying: 90,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  armor: 80,
  resists: {
    physical: [90, 90],
    fire: [70, 80],
    cold: [70, 80],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { physical: 50, cold: 25, poison: 25 },
  fame: 28000,
  karma: -28000,
  notoriety: 'murderer',
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 769,
  dispels: true,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 3), ...lootPack('meager')],
  onThink: (self) => khaldun(self)?.khalAnkurThinks(self),
  onHit(self, target) {
    khaldun(self)?.khalAnkurHit(self, target);
  },
  onUse(self, by) {
    if (khaldun(self)?.shielded(self)) by.tellCliloc(1071372); // It's covered with treasure guardian's magical power. To touch it, you need to beat them!
  },
  since: 'ej',
});
