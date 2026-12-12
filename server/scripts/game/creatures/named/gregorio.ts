import { creature, system, type Being } from '@uojs/server/scripting';
import { BEARDS, HAIR, LAYER, clothesToCorpse, wear } from '../../people/_people.ts';

/**
 * Gregorio the brigand, whom the quest Guilty sends its taker after, from
 * Mondain's Legacy on: a man with long pale hair and a beard, in a skull
 * cap, a shirt, short pants and sandals, a pitchfork in his hands. Always
 * reckoned a murderer, though he fights only when attacked. He carries 50
 * to 150 gold.
 *
 * Only one who holds the quest Guilty may harm him, or their pet: anyone
 * else is told "You are not allowed to damage this NPC unless your on the
 * Guilty Quest", and does him nothing.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const gregorio = creature('gregorio', {
  name: 'Gregorio',
  bodies: [400],
  hue: 0x8412,
  hits: [86, 100],
  damage: [15, 27],
  str: 93,
  dex: 88,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 37.5 },
  resists: { physical: [10, 15], fire: [10, 15], poison: [10, 15], energy: [10, 15] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  gold: [50, 150],
  since: 'ml',
  onSpawn(self) {
    self.setTitle('the brigand');
    self.dress(HAIR.long, LAYER.hair, { hue: 0x47a });
    self.dress(BEARDS.vandyke, LAYER.facialHair, { hue: 0x47a });
    wear(self, 'sandals', 0x75e);
    wear(self, 'shirt');
    wear(self, 'shortPants', 0x66c);
    wear(self, 'skullCap', 0x649);
    self.dress(0x0e87, LAYER.twoHanded); // a pitchfork
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});

/** Who may harm Gregorio: one who holds the quest that sends them after him, and their pets. */
const guilty = system(
  'gregorio-guilty',
  ({ engine, forbid }) => {
    forbid('harm', (by, target) => {
      if (target.isPlayer || target.kind !== 'gregorio' || by.is(target)) return undefined;
      const player = by.isPlayer ? by : by.master?.isPlayer ? by.master : undefined;
      const quests = engine.service<{ holds(who: Being, key: string): boolean }>('ml-quests');
      if (player && quests?.holds(player, 'guilty')) return undefined;
      return { cliloc: 1075456 }; // You are not allowed to damage this NPC unless your on the Guilty Quest
    });
  },
  {
    about: 'Gregorio the brigand may be harmed only by one who holds the quest Guilty.',
    since: 'ml',
  },
);

export default [gregorio, guilty];
