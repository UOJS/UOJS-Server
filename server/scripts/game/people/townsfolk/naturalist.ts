import { creature } from '@uojs/server/scripting';
import { bePerson, wear } from '../_people.ts';

/**
 * The Naturalist, who sends players to study the Solen Hive's egg nests
 * (game/features/solen-hives/index.ts), from Age of Shadows on: a man in a tunic
 * and long pants of his own colours and boots, with hair and a beard. He
 * cannot be hurt and never fights. There is one in each of several towns.
 */
export default creature('naturalist', {
  name: 'the Naturalist',
  bodies: [400],
  hits: [100, 100],
  damage: [1, 1],
  str: 100,
  dex: 100,
  int: 25,
  stepSeconds: 0.8,
  wrestling: 100,
  aggroRange: 0,
  invulnerable: true,
  since: 'aos',
  onSpawn(self) {
    bePerson(self, 'the Naturalist', { beard: true });
    wear(self, 'tunic', 0x598);
    wear(self, 'longPants', 0x59b);
    wear(self, 'boots');
  },
});
