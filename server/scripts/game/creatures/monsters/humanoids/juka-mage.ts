import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { empowerJuka, JUKA_EMPOWERED, REAGENTS, roll } from '../../_tokuno-creatures.ts';

/**
 * A juka mage. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It always carries an arcane gem.
 * It rummages through corpses. It carries ten to twenty reagents.
 * Every two to five seconds it looks for a juka lord within eight tiles and in
 * its sight that is fighting, and gives it power for twenty seconds: three
 * quarters more hit points, and half as much strength and dexterity again.
 * Then it waits thirty to sixty seconds. One lord is given power by one mage at a time.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** Gives a juka lord its power, and takes it away twenty seconds on. */
function empower(self: Creature, lord: Being): void {
  empowerJuka(lord, 20);
  lord.say('Give me the power to destroy my enemies!');
  self.say('Fight well my lord!');
  lord.effect(0x375a, { speed: 10, duration: 15 });
  lord.sound(0x1ee);
}

function jukaMageThink(self: Creature): void {
  if (self.dead || self.masterSerial !== undefined) return;
  const now = self.engine.now();
  if (now < Number(self.data['nextEmpowering'] ?? 0)) return;
  const lord = self
    .nearby(8)
    .find(
      (one) =>
        one.kind === 'jukalord' &&
        !one.dead &&
        one.masterSerial === undefined &&
        one.fighting !== undefined &&
        one.data[JUKA_EMPOWERED] === undefined &&
        self.lineTo(one),
    );
  self.data['nextEmpowering'] = now + (lord ? roll(30, 60) : roll(2, 5));
  if (lord) empower(self, lord);
}

export default creature('juka mage', {
  name: 'a juka mage',
  bodies: [765],
  hits: [121, 180],
  damage: [4, 10],
  str: 251,
  dex: 81,
  int: 476,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 85,
  anatomy: 85,
  skills: {
    'Evaluating Intelligence': 90.1,
    Magery: 99.6,
    Meditation: 90.1,
    'Resisting Spells': 145.1,
  },
  armor: 16,
  resists: {
    physical: [20, 30],
    fire: [35, 45],
    cold: [30, 40],
    poison: [10, 20],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sounds: { idle: 0x1ac, anger: 0x1cd, hurt: 0x1d0, death: 0x28d },
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average', 2),
    ...lootPack('medium scrolls', 2),
    { item: 'arcane gem' },
    { of: [{ item: REAGENTS }], times: [10, 20] },
  ],
  onThink: jukaMageThink,
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
