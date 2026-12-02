import { creature, type Creature } from '@uojs/server/scripting';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of Dungeon Doom (game/features/doom/index.ts): Chyloth, the ferryman
 * of Lake Mortis, called by the Bell of the Dead and paid with a golden
 * skull; and the Gauntlet's healer, who raises the dead for 5,000 gold from
 * the bank.
 */
const chyloth = creature(
  'chyloth',
  townsperson('the Ferryman', 0x0001, {
    givenNames: ['Chyloth'],
    hue: 0x83f,
  }),
);

const gauntletHealer = creature(
  'gauntlet healer',
  townsperson('the healer', 0x35, {
    onThink: (self: Creature) =>
      self.engine.service<{ healerThinks(healer: Creature): void }>('doom')?.healerThinks(self),
  }),
);

export default [chyloth, gauntletHealer];
