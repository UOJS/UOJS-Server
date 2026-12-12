import { creature, lootPack } from '@uojs/server/scripting';
import { sayCliloc, spawnPixies } from './_champions.ts';
import { takesSpellHarm } from '../../magic/_spell-wards.ts';

/**
 * Lord Oaks. Goes for people on sight, sends back what is summoned against it.
 * No poison up to deadly harms it.
 * Struck by a blow or harmed by a spell for the first time, he calls his
 * queen, Silvani, to his side ("Come forth my queen!"); while she lives he
 * takes a tenth of any spell's harm, and one time in ten that he is struck
 * so, three to six pixies come and go for whoever did it ("You shall never
 * defeat me as long as I have my queen!").
 * One blow in four of his that lands saps 20 to 30 of his foe's life,
 * stamina or mana, and he has it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lord oaks', {
  // A champion, of the champion spawns of Lord Blackthorn's Revenge (Publish 16, July 2002).
  since: 'lbr',
  name: 'Lord Oaks',
  bodies: [175],
  hits: [12000, 12000],
  damage: [21, 33],
  str: 627,
  dex: 126,
  int: 652,
  stepSeconds: 0.2,
  wrestling: 100,
  tactics: 100,
  anatomy: 88,
  skills: {
    'Evaluating Intelligence': 125.1,
    Magery: 120,
    Meditation: 125.1,
    'Resisting Spells': 125.3,
  },
  armor: 100,
  resists: {
    physical: [85, 90],
    fire: [60, 70],
    cold: [60, 70],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  // It goes only for those whose karma is below nothing, and fights back whoever strikes it.
  goesFor: 'evil',
  poisonImmune: 3,
  dispels: true,
  loot: [...lootPack('ultra rich', 5)],
  onOrder(self, what, about) {
    if (!about || (what !== 'got melee attack' && what !== 'damaged by spell')) return;
    if (!self.data['queen']) {
      sayCliloc(self, 1042153); // Come forth my queen!
      const [queen] = self.spawn('silvani');
      self.data['queen'] = queen?.serial ?? -1;
      if (queen) {
        queen.data['lord'] = self.serial;
        takesSpellHarm(self, 0.1);
      }
      return;
    }
    const queen = self.engine
      .creatures()
      .find((one) => one.serial === self.data['queen'] && one.kind === 'silvani');
    if (!queen || queen.dead) {
      takesSpellHarm(self, undefined);
      return;
    }
    if (Math.random() >= 0.1) return;
    sayCliloc(self, 1042154); // You shall never defeat me as long as I have my queen!
    spawnPixies(self, about);
  },
  onHit(self, target) {
    if (Math.random() >= 0.25) return;
    const sapped = 20 + Math.floor(Math.random() * 11);
    const which = Math.floor(Math.random() * 3);
    if (which === 0) {
      target.damage(sapped, self);
      self.heal(sapped);
    } else if (which === 1) {
      target.setStam(Math.max(0, target.stam - sapped));
      self.setStam(Math.min(self.stamMax, self.stam + sapped));
    } else {
      target.setMana(Math.max(0, target.mana - sapped));
      self.setMana(Math.min(self.manaMax, self.mana + sapped));
    }
  },
  sounds: { idle: 0x2f8, anger: 0x2f8, attack: 0x2f5, hurt: 0x2f9, death: 0x2f7 },
});
