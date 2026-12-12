import { creature, type Being, type Creature } from '@uojs/server/scripting';

/**
 * The statue Medusa's gaze leaves of one it turned to stone, from Stygian
 * Abyss on (game/creatures/named/_sa-bosses.ts): told to copy someone, it
 * takes their body, colour, name, stats, fighting skills and the look of what
 * they wear (none of it to be had), and when it wakes it is their evil twin,
 * a murderer, fighting with its fists. Slain, it leaves no body.
 */
const SKILLS = [
  'Wrestling',
  'Tactics',
  'Anatomy',
  'Parrying',
  'Resisting Spells',
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Magery',
  'Evaluating Intelligence',
];
const OWN_LAYERS = new Set([21, 25, 29]); // the pack, a mount, the bank

function copy(self: Creature, of: Being): void {
  self.setBody(of.body);
  self.setHue(of.hue);
  self.rename(of.name);
  for (const stat of ['str', 'dex', 'int'] as const)
    self.setBaseStat(stat, of.rawStats[stat] ?? of[stat]);
  self.setHitsMax(of.hitsMax);
  self.setHits(of.hitsMax);
  for (const skill of SKILLS) self.setSkill(skill, of.skill(skill));
  for (const { thing, layer } of of.worn())
    if (!OWN_LAYERS.has(layer)) self.dress(thing.graphic, layer, { hue: thing.hue });
  self.redraw();
}

export default creature('medusa clone', {
  name: 'a statue',
  since: 'sa',
  bodies: [400],
  hits: [100, 100],
  damage: [1, 4],
  str: 100,
  dex: 100,
  int: 100,
  wrestling: 80,
  tactics: 80,
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  onOrder(self, what, about) {
    if (what === 'copy' && about) copy(self, about);
  },
  onDeath(_self, _killer, corpse) {
    corpse?.remove();
  },
});
