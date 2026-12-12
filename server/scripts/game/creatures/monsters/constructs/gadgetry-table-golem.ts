import { creature } from '@uojs/server/scripting';

/**
 * The golem a veteran's gadgetry table builds (High Seas, Publish 85: "Grants
 * an advanced tinkered golem", "Starts with capped skills no training
 * necessary"): its builder's pet from the first, three of their hands, and
 * not to be given away. Its strength, dexterity and intelligence are these at
 * Grandmaster Tinkering and less below it, as the table builds it
 * (game/features/veteran-rewards/); its skills are these whoever built it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gadgetry table golem', {
  name: 'a golem',
  bodies: [752],
  hue: 1110,
  hits: [325, 350],
  damage: [13, 24],
  flees: 0.2,
  fleesByChance: true,
  str: 575,
  dex: 138,
  int: 213,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 190, Parrying: 100, 'Detecting Hidden': 48.4 },
  resists: {
    physical: [40, 60],
    fire: [50, 65],
    cold: [20, 30],
    poison: [75, 85],
    energy: [30, 45],
  },
  bleedImmune: true,
  poisonImmune: 4,
  fame: 10,
  karma: 10,
  sound: 541,
  sounds: { anger: 0x21d, attack: 0x232 },
  petSlots: 3,
  since: 'hs',
  // A made thing: it takes no food from the hand.
  eats: [],
});
