import { creature } from '@uojs/server/scripting';
import { bePerson, LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Endless Journey's Vault Manager (July 2018, between Publishes 100 and
 * 101), at the banks that rent account vaults (game/features/account-vaults/index.ts
 * places them and does what they do). A banker who sells nothing: asked,
 * he opens the bank box and says its balance as any banker does, and his
 * menu has Open Vault, Rent Vault, Claim Vault, Vault Actions and Vault
 * Locations. In an elven shirt, a gilded kilt of 1436, sandals and a gold
 * necklace; he cannot be hurt, and stands where he is put.
 */

export default creature('vault manager', {
  ...townsperson('the Vault Manager', 0, {
    banker: true,
    since: 'ej',
    wears: [
      [0x3175, LAYER.shirt, 0], // an elven shirt
      [0x781b, LAYER.outerLegs, 1436], // a gilded kilt
      [0x170d, LAYER.shoes, 0], // sandals
      [0x1088, LAYER.neck, 0], // a gold necklace
    ],
  }),
  onSpawn(self) {
    bePerson(self, 'the Vault Manager', { beard: 0.5 });
    // He stands where he is put, and never takes a step.
    self.data['cantWalk'] = true;
  },
});
