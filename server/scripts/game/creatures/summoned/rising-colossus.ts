import { castsSpells, creature } from '@uojs/server/scripting';

/**
 * A rising colossus, called up by a mystic's Rising Colossus from Stygian
 * Abyss on: a giant of stone that serves the mystic who summoned it, takes
 * all five of their places, fights hand to hand and casts a mystic's spells
 * with its summoner's Mysticism and Focus. How strong it is grows with its
 * summoner's Mysticism and the better of Focus and Imbuing past 83 and 30:
 * its health, strength, dexterity and intelligence, its skills (half the
 * two together) and the harm of its blows (game/magic/). Ever a murderer to
 * look upon; no poison harms it, and it does not bleed. Hard to dispel, the
 * harder the greater its summoner's Mysticism. Like everything summoned it
 * leaves no body and is never saved.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rising colossus', {
  name: 'a rising colossus',
  since: 'sa',
  bodies: [829],
  hits: [315, 315],
  damage: [16, 20],
  str: 677,
  dex: 107,
  int: 127,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  anatomy: 100,
  armor: 58,
  skills: {
    'Detecting Hidden': 70,
    'Evaluating Intelligence': 100,
    'Resisting Spells': 100,
    Mysticism: 100,
  },
  resists: {
    physical: [65, 70],
    fire: [50, 55],
    cold: [50, 55],
    poison: [100, 100],
    energy: [65, 70],
  },
  damageTypes: { physical: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  notoriety: 'murderer',
  abilities: [castsSpells()],
  sounds: { attack: 0x627, hurt: 0x629 },
});
