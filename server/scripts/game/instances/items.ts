import { item } from '@uojs/server/scripting';
import { instancesOf } from './_api.ts';

/** The way out of an instance: a gate that puts whoever uses it out, back where they came from. */
export const exit = item('instance exit', {
  name: 'a way out',
  graphic: 0x0f6c,
  hue: 0x0480,
  reach: 2,
  onUse(thing, by) {
    const instances = instancesOf(thing.engine);
    if (!instances?.leave(by, 'left')) by.tell('It leads nowhere for you.');
  },
});
