import { creature } from '@uojs/server/scripting';
import { bePerson, hue, oneOf, wear } from '../_people.ts';
import type { TownCriers } from '../town-criers.ts';
import type { TownCryer } from '../../features/town-cryer/_data.ts';

/**
 * A town crier: cries the news staff set, every five
 * minutes and to whoever asks for the "news" (game/people/town-criers.ts).
 * It cannot be hurt. In a fancy shirt of a blue colour, a skirt or kilt and a
 * feathered hat of a green one, and boots or thigh boots. Staff who
 * double-click it are shown the news of its town, to set.
 *
 * From Endless Journey it hands out the Town Cryer (game/features/town-cryer/index.ts):
 * double-clicked, it opens the paper; and it stands where it was put, at a
 * bank, a starting inn or the Eodon moongate, without a step.
 */
export default creature('town crier', {
  name: 'the town crier',
  bodies: [400, 401],
  hits: [100, 100],
  damage: [1, 1],
  str: 100,
  dex: 100,
  int: 25,
  stepSeconds: 0.8,
  wrestling: 50,
  aggroRange: 0,
  invulnerable: true,
  onSpawn(self) {
    bePerson(self, 'the town crier');
    if (self.engine.era.atLeast('ej')) self.data['cantWalk'] = true;
    wear(self, 'fancyShirt', hue.blue());
    wear(self, oneOf(['skirt', 'kilt'] as const), hue.green());
    wear(self, 'featheredHat', hue.green());
    wear(self, oneOf(['boots', 'thighBoots'] as const));
  },
  // Put back after a restart, or standing as the era moves on to Endless Journey: it stands still from then on.
  onRestore(self) {
    if (self.engine.era.atLeast('ej')) self.data['cantWalk'] = true;
  },
  onThink(self) {
    if (self.data['cantWalk'] !== true && self.engine.era.atLeast('ej'))
      self.data['cantWalk'] = true;
    self.engine.service<TownCriers>('town-criers')?.think(self);
  },
  onUse(self, by) {
    self.engine.service<TownCryer>('town-cryer')?.open(by, self);
    if (by.staffRank < 1) return;
    self.engine.service<TownCriers>('town-criers')?.manage(by, self.engine.placeAt(self)?.name);
  },
});
