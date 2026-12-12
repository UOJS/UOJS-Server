import { creature, lootPack } from '@uojs/server/scripting';
import { harm, roll } from '../../_tokuno-creatures.ts';

/**
 * A meer warrior. Fights only when it is attacked.
 * It rummages through corpses.
 * One who hurts it by more than three from more than seven tiles away has a
 * bolt of force thrown back: a second later, 30 to 40 of harm (20 to 30
 * before Age of Shadows).
 * It is named as the innocent are, and may be fought with no crime in it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('meer warrior', {
  name: 'a meer warrior',
  bodies: [771],
  hits: [52, 60],
  damage: [12, 19],
  str: 93,
  dex: 193,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 96,
  tactics: 96,
  skills: { 'Resisting Spells': 95.5 },
  armor: 22,
  resists: {
    physical: [35, 45],
    fire: [5, 15],
    cold: [30, 40],
    poison: [25, 35],
    energy: [25, 35],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'innocent',
  initialInnocent: true,
  rummages: true,
  sounds: { hurt: 0x156, death: 0x15c },
  loot: [...lootPack('meager')],
  onHurt(self, by, amount) {
    if (!by || by.is(self) || self.dead || amount <= 3 || self.distanceTo(by) <= 7) return;
    self.shoot(by, 0xf51, { speed: 10 });
    const less = self.engine.era.atLeast('aos') ? 0 : 10;
    self.engine.later(1, () => {
      if (self.gone || by.gone || by.dead) return;
      harm(self, by, roll(30, 40) - less, { physical: 100 });
    });
  },
  // The juka and meer came with Lord Blackthorn's Revenge (2002): the scenario that heralded it, then the expansion.
  since: 'lbr',
});
