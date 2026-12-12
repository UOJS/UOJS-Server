import { castsSpells, creature, lootPack } from '@uojs/server/scripting';
import type { Being, Creature } from '@uojs/server/scripting';
import { LAYER, wear } from '../../people/_people.ts';

/**
 * Neira the necromancer, champion of the Unholy Terror: a pale woman in a
 * hooded shroud, a red scimitar in her hand, astride a skeletal steed that
 * is hers alone and goes with her. Always reckoned a murderer, she goes for
 * anyone near and casts as a mage. No poison up to deadly harms her.
 *
 * One blow in ten that she lands or takes, she leaves an unholy bone: one
 * time in four she throws it at her foe, who takes 10 to 20 a second later
 * with the bone at their feet; otherwise it falls where she stands. The
 * bones are gone after a minute. Hurt to below a quarter of her health, she
 * steps and swings a fifth quicker until she is above it again.
 *
 * From Mondain's Legacy on her body holds a necromancer's spellbook with
 * every spell in it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const BONE = 0x0f7e;

export default creature('neira', {
  // A champion, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'Neira',
  bodies: [401],
  hue: 0x83ec,
  hits: [4800, 4800],
  damage: [25, 35],
  str: 365,
  dex: 111,
  int: 628,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 99,
  skills: {
    'Evaluating Intelligence': 120,
    Magery: 120,
    Meditation: 120,
    'Resisting Spells': 150,
  },
  armor: 30,
  resists: {
    physical: [25, 30],
    fire: [35, 45],
    cold: [50, 60],
    poison: [30, 40],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 3,
  fame: 22500,
  karma: -22500,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('ultra rich', 3),
    ...lootPack('meager'),
    { item: 'complete necromancer spellbook', since: 'ml' },
  ],
  onSpawn(self) {
    self.setTitle('the necromancer');
    // A hooded shroud of shadows, her scimitar and her steed: none of them is left on her body.
    self.dress(0x2684, LAYER.outerTorso, { hue: 0x455 }).set('keptOnDeath', true);
    wear(self, 'scimitar', 38).set('keptOnDeath', true);
    self.dress(0x3ebb, LAYER.mount);
  },
  onHit(self, target) {
    if (Math.random() < 0.1) unholyBone(self, target);
    quicken(self);
  },
  onHurt(self, by) {
    if (by && !by.dead && Math.random() < 0.1) unholyBone(self, by);
    quicken(self);
  },
});

/** Below a quarter of her health she steps and swings a fifth quicker; as she was, once above it again. */
function quicken(self: Creature): void {
  const low = self.hits < self.hitsMax / 4;
  if (low === (self.boost?.speed !== undefined)) return;
  self.setBoost(low ? { speed: 1.2 } : undefined);
}

/** An unholy bone: thrown at her foe one time in four, dropped at her own feet otherwise. */
function unholyBone(self: Creature, target: Being): void {
  if (Math.random() >= 0.25) return void self.drop('unholy bone');
  self.shoot(target, BONE, { speed: 10 });
  self.after(1, () => {
    if (self.dead || target.dead || target.map !== self.map) return;
    target.damage(10 + Math.floor(Math.random() * 11), self);
    target.drop('unholy bone');
  });
}
