import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { spawnPixies } from './_champions.ts';
import { takesSpellHarm } from '../../magic/_spell-wards.ts';

/**
 * Silvani. Goes for people on sight, casts spells.
 * No poison up to regular harms it.
 * Each of her blows that lands takes 20 to 29 more of her foe's life, and as
 * much of their stamina and of their mana; struck by a blow or harmed by a
 * spell, one time in ten three to six pixies come and go for whoever did it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('silvani', {
  // Lord Oaks' queen, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'Silvani',
  bodies: [176],
  hits: [600, 600],
  damage: [27, 38],
  str: 327,
  dex: 504,
  int: 652,
  stepSeconds: 0.2,
  wrestling: 99,
  tactics: 99,
  skills: {
    'Evaluating Intelligence': 100,
    Magery: 102.6,
    Meditation: 100,
    'Resisting Spells': 125.3,
  },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [30, 40],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 75, cold: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  // It goes only for those whose karma is below nothing, and fights back whoever strikes it.
  goesFor: 'evil',
  poisonImmune: 1,
  sound: 1127,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  onHit(self, target) {
    const roll = (): number => 20 + Math.floor(Math.random() * 10);
    target.damage(roll(), self);
    target.setStam(Math.max(0, target.stam - roll()));
    target.setMana(Math.max(0, target.mana - roll()));
  },
  onOrder(self, what, about) {
    if (!about || (what !== 'got melee attack' && what !== 'damaged by spell')) return;
    if (Math.random() < 0.1) spawnPixies(self, about);
  },
  // Her lord, who called her, takes the whole of a spell's harm again once she is dead.
  onDeath(self) {
    const lord = self.engine
      .creatures()
      .find((one) => one.serial === self.data['lord'] && one.kind === 'lordoaks');
    if (lord) takesSpellHarm(lord, undefined);
  },
});
