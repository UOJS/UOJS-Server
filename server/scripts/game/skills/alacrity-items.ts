import { item } from '@uojs/server/scripting';
import { ALACRITY_MINUTES, type Alacrity } from './alacrity.ts';

/**
 * A Scroll of Alacrity (1078604), from Stygian Abyss on: what it does is
 * game/skills/alacrity.ts. Its skill is in its data (`skill`, the skill's
 * name); one made without one is of Alchemy, as the game's own default is.
 * Its tooltip says the skill and its fifteen minutes (1071345).
 */
export default item('scroll of alacrity', {
  graphic: 0x14ef,
  hue: 1195,
  since: 'sa',
  onCreate(thing) {
    thing.set('cliloc', 1078604); // Scroll of Alacrity
    if (typeof thing.data['skill'] !== 'string') thing.set('skill', 'Alchemy');
  },
  onUse: (thing, by) => by.engine.service<Alacrity>('alacrity')?.read(thing, by),
  tooltip: (thing) => [
    {
      cliloc: 1071345, // Skill: ~1_val~
      args: `${String(thing.data['skill'] ?? 'Alchemy')} ${ALACRITY_MINUTES} Minutes`,
    },
  ],
});
