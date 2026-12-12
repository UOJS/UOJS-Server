import { creature } from '@uojs/server/scripting';

/**
 * A sea horse: a mount of the sea that is not found in the wild, made only
 * by staff. Fights only when it is attacked. It goes over water as over
 * ground, and may be ridden. It leaves nothing.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sea horse', {
  name: 'a sea horse',
  bodies: [0x90],
  hits: [50, 79],
  damage: [1, 4],
  str: 65,
  dex: 65,
  int: 10,
  stepSeconds: 0.2,
  wrestling: 40,
  tactics: 37.5,
  skills: { 'Resisting Spells': 27.5 },
  aggroRange: 0,
  flees: 0.1,
  swims: true,
  ridable: true,
});
