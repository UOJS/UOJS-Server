import { creature } from '@uojs/server/scripting';
import trainer from '../shopkeepers/animal-trainer.ts';
import { LAYER } from '../_people.ts';
import { brighten, nameBySex } from '../_townsperson.ts';

/**
 * The gypsy animal trainer of Ilshenar's gypsy camps: an animal trainer by
 * another name, selling the same beasts and keeping a stable (game/creatures/stables.ts), called the gypsy animal
 * trainer or herder, dressed as an animal trainer is with shirt and legs
 * each of a bright colour.
 */
export default creature('gypsy animal trainer', {
  ...trainer.script,
  name: 'the gypsy animal trainer',
  skills: { Begging: 82 },
  onSpawn(self) {
    trainer.script.onSpawn?.(self);
    nameBySex(self, Math.random() < 0.5 ? 'the gypsy animal herder' : 'the gypsy animal trainer');
    brighten(self, [LAYER.pants, LAYER.outerLegs, LAYER.outerTorso, LAYER.shirt]);
  },
});
