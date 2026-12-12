import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { fromEra, library } from '../_monster-abilities.ts';

/**
 * Viscera. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. It leaves one to three lots of gems.
 * From Mondain's Legacy its Aura of Nausea sickens those about it, and from
 * High Seas its Sticky Skin slows their swings (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('viscera', {
  name: 'Viscera',
  bodies: [775],
  hue: 0xa9e,
  hits: [200, 230],
  damage: [8, 18],
  str: 272,
  dex: 125,
  int: 100,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 93,
  skills: { 'Resisting Spells': 70, Poisoning: 25, 'Detecting Hidden': 50 },
  armor: 50,
  resists: {
    physical: [30, 50],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 679,
  sounds: { idle: 0x1bf, attack: 0x1c0, hurt: 0x1c1, death: 0x1c2 },
  abilities: [
    poisonBite({ level: 4, chance: 0.5 }),
    fromEra('ml', library('AuraOfNausea')),
    fromEra('hs', library('StickySkin')),
  ],
  loot: [...lootPack('filthy rich'), ...lootPack('gems', [1, 3])],
});
