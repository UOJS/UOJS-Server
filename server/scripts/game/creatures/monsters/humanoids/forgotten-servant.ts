import { creature, lootPack } from '@uojs/server/scripting';
import { LAYER, bePerson, clothesToCorpse, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * A forgotten servant, from Stygian Abyss on: one of the Abyss's own
 * (Publish 60 names the Forgotten Servants among the mini-champions'
 * creatures), the third wave of the Stygian Dragon's lair's entrance
 * (features/champion-spawns/mini-champs.ts). A man or a woman of a grey skin (768), in boots,
 * a fancy shirt and a bandana, with one of seven weapons in hand, always
 * reckoned a murderer. Goes for people on sight.
 */

/** What it may hold: a longsword, cutlass, broadsword, dagger or club in one hand, or an axe or spear in two. */
const WEAPONS: readonly (readonly [graphic: number, layer: number])[] = [
  [0x0f61, LAYER.oneHanded],
  [0x1441, LAYER.oneHanded],
  [0x0f5e, LAYER.oneHanded],
  [0x0f49, LAYER.twoHanded],
  [0x13b4, LAYER.oneHanded],
  [0x0f52, LAYER.oneHanded],
  [0x0f62, LAYER.twoHanded],
];

export default creature('forgotten servant', {
  name: 'a forgotten servant',
  since: 'sa',
  bodies: [400, 401],
  hits: [95, 123],
  damage: [4, 14],
  str: 181,
  dex: 103,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 72,
  tactics: 82,
  skills: { 'Resisting Spells': 77, Swordsmanship: 72 },
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 2500,
  karma: -2500,
  loot: [...lootPack('average')],
  onSpawn(self) {
    bePerson(self, 'the Forgotten Servant', { skin: false });
    self.setHue(768);
    wear(self, 'boots', hue.neutral());
    wear(self, 'fancyShirt');
    wear(self, 'bandana');
    const [graphic, layer] = oneOf(WEAPONS);
    self.dress(graphic, layer);
    self.redraw();
  },
  onDeath: (self, _killer, corpse) => clothesToCorpse(self, corpse),
});
