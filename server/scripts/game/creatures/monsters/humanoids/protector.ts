import { creature, lootPack } from '@uojs/server/scripting';
import { LAYER, growHair, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * A Protector, the Mystic Llamaherder: one of the women in shrouds who keep
 * the Prism of Light, from Mondain's Legacy on. Always reckoned a murderer,
 * she goes for anyone near and fights with her hands. Her shroud and thigh
 * boots, each black or uncoloured, are not left on her body; four in ten
 * leave a protector's essence.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('protector', {
  name: 'A Protector The Mystic Llamaherder',
  bodies: [401],
  hits: [350, 450],
  damage: [6, 12],
  str: 750,
  dex: 125,
  int: 62,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 90,
  anatomy: 85,
  skills: { 'Resisting Spells': 60 },
  resists: {
    physical: [30, 40],
    fire: [20, 30],
    cold: [35, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 10000,
  karma: -10000,
  loot: [...lootPack('filthy rich'), { item: 'protectors essence', chance: 0.4 }],
  since: 'ml',
  onSpawn(self) {
    self.setHue(hue.skin());
    growHair(self);
    wear(self, 'thighBoots', oneOf([0, 1])).set('keptOnDeath', true);
    self.dress(0x204e, LAYER.outerTorso, { hue: oneOf([0, 1]) }).set('keptOnDeath', true);
  },
});
