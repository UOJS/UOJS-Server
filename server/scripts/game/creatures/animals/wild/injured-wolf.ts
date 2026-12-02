import { creature } from '@uojs/server/scripting';
import { animalHue } from '../../_hues.ts';

/**
 * An injured wolf, of one hit point: the wolves of Haochi's third trial
 * (game/features/dojo-quests/haochi.ts). Fights only when it is attacked, runs when
 * badly hurt. Of an animal's colour (hue 2301 to 2318).
 * It came with Samurai Empire, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('injured wolf', {
  name: 'an injured wolf',
  since: 'se',
  bodies: [225],
  hits: [1, 1],
  damage: [1, 3],
  str: 15,
  dex: 55,
  int: 13,
  stepSeconds: 0.4,
  wrestling: 25,
  tactics: 3,
  skills: { 'Resisting Spells': 10 },
  resists: { physical: [15, 15], fire: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  sound: 229,
  sounds: { idle: 0xe9 },
  onSpawn: (self) => self.setHue(animalHue()),
});
