import { creature } from '@uojs/server/scripting';

/**
 * An animated weapon, called up by a mystic's Animated Weapon from Stygian
 * Abyss on: it serves the mystic who summoned it and fights with its blade,
 * goes for the strongest foe nearest it, and takes four of its master's five
 * places. How strong it is is its summoner's (half their Mysticism and the
 * better of Focus and Imbuing): its strength, dexterity, health, wrestling,
 * Resisting Spells and the harm of its blows grow with it, and half its
 * master's Tactics and Anatomy are its own (game/magic/). Ever a murderer to
 * look upon; no poison harms it, and it does not bleed. Anyone may dispel
 * it, over twenty points of skill. Like everything summoned it leaves no
 * body and is never saved.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('animated weapon', {
  name: 'an animated weapon',
  since: 'sa',
  bodies: [692],
  hits: [20, 20],
  damage: [7, 8],
  str: 10,
  dex: 10,
  int: 10,
  stepSeconds: 0.3,
  wrestling: 0,
  tactics: 0,
  skills: { 'Detecting Hidden': 45 },
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [100, 100],
    energy: [20, 30],
  },
  damageTypes: { physical: 60, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  notoriety: 'murderer',
  onSpawn(self) {
    self.setMana(0);
  },
  sounds: { anger: 0x23a, attack: 0x3b8, hurt: 0x23a },
});
