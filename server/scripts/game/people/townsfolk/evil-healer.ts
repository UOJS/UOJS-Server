import { creature } from '@uojs/server/scripting';
import { bePerson, hue, wear } from '../_people.ts';
import { healTheYoung } from './_heal-young.ts';
import { offer, roadHealer } from './wandering-healer.ts';

/**
 * The evil healer, who keeps the healers' huts of Felucca's wilds and of
 * Malas: called "the healer" as a town's healer is, in a robe of one of the
 * yellows and sandals, but always reckoned a murderer, and able to be hurt,
 * fighting whoever attacks it with magic as the healers of the roads do
 * (wandering-healer.ts, whose stats, skills and pack it has).
 *
 * It offers to raise any ghost who comes near, murderers too; from Age of
 * Shadows on, not criminals ("Thou art a criminal. I shall not resurrect
 * thee."). And it sells and buys a healer's wares: bandages, lesser heal and
 * refresh potions, ginseng and garlic. It mends the young as a town's healer
 * does (_heal-young.ts).
 */
export default creature('evil healer', {
  ...roadHealer(true),
  name: 'an evil healer',
  notoriety: 'murderer',
  sells: [
    { item: 0x0e21, price: 5, stock: 20, buys: 1 }, // bandage
    { item: 'lesser heal potion', price: 15, stock: 20, buys: 7 },
    { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
    { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
    { item: 'refresh potion', price: 15, stock: 20, buys: 7 },
  ],
  onSpawn(self) {
    bePerson(self, 'the healer');
    wear(self, 'robe', hue.yellow());
    wear(self, 'sandals');
  },
  onThink(self) {
    healTheYoung(self);
    offer(self, (ghost) =>
      self.engine.era.atLeast('aos') && ghost.criminal
        ? { refuse: 'Thou art a criminal.  I shall not resurrect thee.' } // 501222
        : undefined,
    );
  },
});
