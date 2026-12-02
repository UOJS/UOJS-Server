import { creature, type Being, type Creature } from '@uojs/server/scripting';
import type { CleanupBritannia } from '../../features/cleanup-britannia/index.ts';

/**
 * The Cleanup Officer, from High Seas (Publish 72: "Speak to a Cleanup
 * Officer in New Magincia, Britain, New Haven, Ter Mur, or Buccaneer's Den
 * to check your point total and to spend your points";
 * game/features/cleanup-britannia/index.ts places them by the towns' banks). A man
 * in a dark cloak, doublet and thigh boots who cannot be hurt and stands
 * where he is put; "Clean Up Britannia Reward Trader" below his name.
 * Double-clicked within five tiles, he shows the rewards and one's points.
 */
export default creature('cleanup officer', {
  name: 'the Cleanup Officer',
  bodies: [400],
  hue: 0x83ea,
  hits: [100, 100],
  damage: [1, 1],
  wrestling: 100,
  aggroRange: 0,
  invulnerable: true,
  since: 'hs',
  givenNames: ['Abbot', 'Bertram', 'Cedric', 'Darius', 'Edwin', 'Fergus', 'Garrick', 'Horace'],
  wears: [
    [0x2044, 11, 1644], // his hair
    [0x203f, 16, 1644], // and beard
    [0x1515, 20, 337], // a cloak
    [0x1711, 3, 0], // thigh boots
    [0x1539, 4, 1409], // long pants
    [0x1f7b, 17, 50], // a doublet
    [0x1efd, 5, 1644], // a fancy shirt
    [0x1085, 10, 0], // a necklace
  ],
  onUse(self: Creature, by: Being) {
    by.engine.service<CleanupBritannia>('cleanup-britannia')?.showRewards(by, self);
  },
});
