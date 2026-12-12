import { castsSpells, creature, lootPack, type Creature } from '@uojs/server/scripting';
import { LAYER, clothesToCorpse, growHair, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * The soulbound of Corgul the Soulbinder, who wait on his island from High
 * Seas on (game/creatures/sea-bosses.ts): always reckoned murderers, they
 * go for anyone near.
 *
 * - The pirate captain, all in black: a tricorne hat, a fancy shirt and
 *   short pants, with leather sleeves, boots, gold earrings and a cutlass.
 * - The pirate raider, an archer, dressed as the captain is but uncoloured,
 *   with a bow, composite bow, crossbow or heavy crossbow and twenty-five
 *   arrows or bolts for it.
 * - The swashbuckler, in a bandana, with silver earrings and a cutlass.
 * - The apprentice mage, an evil mage by another master, who casts as one.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */
const EARRINGS = 18;
const ARROW = 0x0f3f;
const BOLT = 0x1bfb;
/** The raider's bows, each with what it looses: the graphic that flies, and what is left of its quiver. */
const BOWS = [
  { graphic: 0x26c2, flies: 0x0f42, ammo: ARROW },
  { graphic: 0x0f50, flies: 0x1bfe, ammo: BOLT },
  { graphic: 0x13b2, flies: 0x0f42, ammo: ARROW },
  { graphic: 0x13fd, flies: 0x1bfe, ammo: BOLT },
] as const;

const RESISTS = {
  physical: [45, 55],
  fire: [45, 55],
  cold: [45, 55],
  poison: [45, 55],
  energy: [45, 55],
} as const;

/** A pirate's looks: skin, hair, and the clothes all three wear, of a colour or none. */
function pirate(
  self: Creature,
  hat: 'tricorneHat' | 'bandana',
  colour: number,
  earrings: number,
): void {
  self.setHue(hue.skin());
  growHair(self);
  wear(self, hat, colour);
  wear(self, 'leatherArms');
  wear(self, 'fancyShirt', colour);
  wear(self, 'shortPants', colour);
  wear(self, 'cutlass');
  wear(self, 'boots', hue.neutral());
  self.dress(earrings, EARRINGS);
}

const captain = creature('soulbound pirate captain', {
  name: 'a soulbound pirate captain',
  bodies: [400],
  hits: [450, 600],
  damage: [20, 28],
  str: 175,
  dex: 150,
  int: 102,
  stepSeconds: 0.4,
  wrestling: 115,
  tactics: 115,
  anatomy: 115,
  skills: { Swordsmanship: 115, 'Resisting Spells': 110 },
  resists: RESISTS,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 8000,
  karma: -8000,
  loot: lootPack('ultra rich', 3),
  since: 'hs',
  onSpawn(self) {
    pirate(self, 'tricorneHat', 1, 0x1087);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

const raider = creature('soulbound pirate raider', {
  name: 'a soulbound pirate raider',
  bodies: [400],
  hits: [200, 250],
  damage: [15, 25],
  str: 175,
  dex: 137,
  int: 102,
  stepSeconds: 0.4,
  wrestling: 97.7,
  tactics: 97.7,
  anatomy: 97.7,
  skills: { Archery: 97.7, 'Resisting Spells': 62.7 },
  resists: RESISTS,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 2000,
  karma: -2000,
  ranged: { range: 10, effect: 0x0f42 },
  loot: lootPack('filthy rich', 2),
  since: 'hs',
  onSpawn(self) {
    pirate(self, 'tricorneHat', 0, 0x1087);
    const bow = oneOf(BOWS);
    self.dress(bow.graphic, LAYER.twoHanded);
    self.setRanged({ range: 10, effect: bow.flies });
    self.data['ammo'] = bow.ammo;
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    corpse?.add(self.data['ammo'] === BOLT ? BOLT : ARROW, 25);
  },
});

const swashbuckler = creature('soulbound swashbuckler', {
  name: 'a soulbound swashbuckler',
  bodies: [400],
  hits: [100, 125],
  damage: [12, 18],
  str: 125,
  dex: 110,
  int: 102,
  stepSeconds: 0.4,
  wrestling: 76,
  tactics: 76,
  anatomy: 76,
  skills: { Swordsmanship: 76, 'Resisting Spells': 36 },
  resists: {
    physical: [30, 40],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 2000,
  karma: -2000,
  loot: lootPack('filthy rich'),
  since: 'hs',
  onSpawn(self) {
    pirate(self, 'bandana', 0, 0x1f07);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

const apprentice = creature('soulbound apprentice mage', {
  name: 'the soulbound apprentice mage',
  givenNames: [
    'Ronlyn',
    'Merkul',
    'Zasfus',
    'Zain',
    'Doraghir',
    'Danaghir',
    'Staylin',
    'Kraylin',
    'Limnoch',
    'Kranor',
    'Kraenor',
    'Kranostil',
    'Kranostir',
    'Lilithack',
    'Terus',
    'Thaelin',
    'Thulack',
    'Jiltharis',
    'Garigor',
    'Banothil',
    'Quain',
    'Ilzinias',
  ],
  bodies: [124],
  hits: [128, 128],
  damage: [5, 10],
  str: 115,
  dex: 97,
  int: 106,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 76,
  skills: {
    'Evaluating Intelligence': 66.7,
    Magery: 66.3,
    Meditation: 45,
    'Resisting Spells': 45,
  },
  armor: 16,
  resists: { physical: 20, fire: 21, cold: 22, poison: 20, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  rummages: true,
  fame: 1000,
  karma: -1000,
  carves: { meat: 1 },
  sounds: { hurt: 0x436, death: 0x423 },
  abilities: [castsSpells()],
  loot: lootPack('rich', 3),
  since: 'hs',
});

export default [captain, raider, swashbuckler, apprentice];
