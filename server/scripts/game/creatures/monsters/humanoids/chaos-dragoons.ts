import {
  castsSpells,
  creature,
  fireBreath,
  lootPack,
  type Being,
  type Creature,
  type Thing,
} from '@uojs/server/scripting';
import { LAYER, between, clothesToCorpse, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * The chaos dragoons of Ilshenar: riders in dragon scale armour of one
 * colour of scales, a chaos shield on the arm and a kryss, broadsword or
 * katana in hand, each astride a swamp dragon. Always reckoned murderers,
 * they go for anyone near, breathe fire as their mounts do, rummage through
 * corpses and send back what is summoned against them. Their blows land
 * three times as hard on a dragon, white wyrm, drake, swamp dragon,
 * nightmare, hiryu or daemon.
 *
 * - The dragoon: a quarter of each blow is physical, fire, cold and energy.
 * - The elite, who casts as a mage, on a swamp dragon in barding.
 *
 * Struck down, a dragoon leaves its shirt and boots and one to three scales
 * of its armour's colour (from Age of Shadows on); its armour, shield and
 * weapon go with it, and its swamp dragon is left standing, unbarded.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */
const SCALES = [
  ['black scales', 0x455],
  ['red scales', 0x66d],
  ['blue scales', 0x8b0],
  ['yellow scales', 0x8a8],
  ['green scales', 0x851],
  ['white scales', 0x8fd],
] as const;
/** Dragon scale armour: gloves, helm, leggings, sleeves and tunic, each with where it is worn. */
const ARMOUR = [
  [0x2643, LAYER.gloves],
  [0x2645, LAYER.helm],
  [0x2647, LAYER.pants],
  [0x2657, LAYER.arms],
  [0x2641, LAYER.innerTorso],
] as const;
const SWAMP_DRAGON = 0x3ebd;
const BARDED_SWAMP_DRAGON = 0x3ebe;
/** What a dragoon's blows land three times as hard on. */
const DRAGONKIND = new Set([
  'dragon',
  'whitewyrm',
  'swampdragon',
  'drake',
  'nightmare',
  'hiryu',
  'lesserhiryu',
  'daemon',
]);

function arm(self: Creature, mount: number, shirt: number, boots: number): void {
  self.setHue(hue.skin());
  const [scales, colour] = oneOf(SCALES);
  self.data['scales'] = scales;
  wear(self, oneOf(['kryss', 'broadsword', 'katana'] as const)).set('keptOnDeath', true);
  for (const [graphic, layer] of ARMOUR)
    self.dress(graphic, layer, { hue: colour }).set('keptOnDeath', true);
  wear(self, 'chaosShield').set('keptOnDeath', true);
  wear(self, 'shirt', shirt);
  wear(self, 'boots', boots);
  self.dress(mount, LAYER.mount);
}

function fall(self: Creature, _killer: Being | undefined, corpse: Thing | undefined): void {
  clothesToCorpse(self, corpse);
  const scales = self.data['scales'];
  if (typeof scales === 'string') corpse?.add(scales, between(1, 3));
  self.spawn('swamp dragon');
}

const harder = (target: Being, damage: number): number | void =>
  DRAGONKIND.has(target.kind.replaceAll(' ', '')) ? damage * 3 : undefined;

const dragoon = creature('chaos dragoon', {
  name: 'a chaos dragoon',
  bodies: [400],
  hits: [176, 225],
  damage: [24, 26],
  str: 200,
  dex: 88,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 82.6,
  anatomy: 82.6,
  skills: {
    Fencing: 85,
    Healing: 75.2,
    'Mace Fighting': 85,
    Swordsmanship: 85,
    'Resisting Spells': 87.6,
  },
  damageTypes: { physical: 25, fire: 25, cold: 25, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  dispels: true,
  rummages: true,
  sounds: { idle: 0x2ce, attack: 0x2c8, hurt: 0x2d1, death: 0x2cc },
  fame: 5000,
  karma: -5000,
  abilities: [fireBreath()],
  loot: lootPack('rich'),
  onSpawn(self) {
    arm(self, SWAMP_DRAGON, 0, 0);
  },
  onHit: (_self, target, damage) => harder(target, damage),
  onDeath: fall,
});

const elite = creature('chaos dragoon elite', {
  name: 'a chaos dragoon elite',
  bodies: [400],
  hits: [276, 350],
  damage: [29, 34],
  str: 313,
  dex: 78,
  int: 138,
  stepSeconds: 0.4,
  wrestling: 92.6,
  tactics: 90,
  anatomy: 90,
  skills: {
    'Evaluating Intelligence': 92.6,
    Magery: 92.6,
    Fencing: 92.6,
    'Mace Fighting': 92.6,
    Swordsmanship: 83.8,
    'Resisting Spells': 105,
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  dispels: true,
  rummages: true,
  sounds: { idle: 0x2ce, attack: 0x2c8, hurt: 0x2d1, death: 0x2cc },
  fame: 8000,
  karma: -8000,
  abilities: [castsSpells(), fireBreath()],
  loot: [...lootPack('rich'), ...lootPack('gems')],
  onSpawn(self) {
    arm(self, BARDED_SWAMP_DRAGON, between(2401, 2430), 0x455);
  },
  onHit: (_self, target, damage) => harder(target, damage),
  onDeath: fall,
});

export default [dragoon, elite];
