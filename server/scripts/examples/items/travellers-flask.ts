import { item } from '@uojs/server/scripting';

/**
 * Something that remembers. Each flask keeps its own count of what is left
 * in it, which is saved with the flask like anything else about it.
 */
const FULL = 5;

export default item("traveller's flask", {
  name: "a traveller's flask",
  graphic: 0x0f0b,
  hue: 0x59,
  onUse(thing, by) {
    const left = Number(thing.data['draughts'] ?? FULL);
    if (left <= 0) return by.tell('The flask is empty.');
    by.refresh(20);
    by.sound(0x031);
    thing.set('draughts', left - 1);
    thing.rename(
      left - 1 === 0 ? "an empty traveller's flask" : `a traveller's flask (${left - 1} left)`,
    );
    by.tell(
      left - 1 === 0
        ? 'You drain the last of the flask.'
        : 'You take a draught and feel less weary.',
    );
  },
});
