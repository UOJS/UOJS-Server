import { creature, lootPack } from '@uojs/server/scripting';
import {
  METAL_AUTOMATONS,
  automatonDamage,
  automatonResists,
} from '../../../features/kotl-city/_automatons.ts';

/**
 * The Kotl automaton of each coloured metal, from Time of Legends (Publish
 * 94): what a Kotl automaton head of dull copper, shadow iron, copper,
 * bronze, golden, agapite, verite or valorite ingots comes to life as
 * (game/features/kotl-city/). As the iron one (kotl-automaton.ts) in all else, of the metal's colour,
 * resisting an iron one's and twice what armour of the metal adds, its
 * blows of the metal's kinds (game/features/kotl-city/_automatons.ts). A pet of four hands.
 */
export default METAL_AUTOMATONS.map(({ kind, metal }) =>
  creature(kind, {
    name: 'kotl automaton',
    bodies: [1406],
    hue: metal.hue,
    hits: [774, 876],
    damage: [15, 20],
    str: 834,
    dex: 71,
    int: 259,
    stepSeconds: 0.4,
    wrestling: 101,
    tactics: 88,
    anatomy: 95,
    skills: { 'Resisting Spells': 123.9, 'Detecting Hidden': 40, Parrying: 75 },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    sound: 541,
    fame: 14000,
    karma: -14000,
    resists: automatonResists(metal),
    damageTypes: automatonDamage(metal),
    bleedImmune: true,
    poisonImmune: 4,
    petSlots: 4,
    // A made thing: it takes no food from the hand.
    eats: [],
    loot: [...lootPack('rich', 4)],
    since: 'tol',
  }),
);
