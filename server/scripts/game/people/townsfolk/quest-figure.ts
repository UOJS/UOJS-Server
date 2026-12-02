import { creature } from '@uojs/server/scripting';

/**
 * A figure the world's spawn points place and name themselves, who stands
 * where it is put, cannot be hurt and does nothing: the kind is
 * `xmlquestnpc`, and the one the world has is "lord blackthorne", beside
 * Hawkwind in the east wing of Castle Blackthorn from Time of Legends on,
 * in Lord Blackthorn's own suit and nothing else (the suit is the whole of
 * him to look at). He has no words in the Valley of One's quests
 * (game/features/valley-of-one/index.ts).
 */
const BLACKTHORNS_SUIT = 0x2043;

export default creature('xml quest npc', {
  name: 'a figure',
  bodies: [400],
  hue: 0x83ea,
  hits: [100, 100],
  damage: [1, 1],
  str: 20,
  dex: 20,
  int: 20,
  swingSeconds: 2,
  stepSeconds: 0.8,
  wrestling: 20,
  aggroRange: 0,
  invulnerable: true,
  fame: 50,
  karma: 50,
  since: 'tol',
  wears: [[BLACKTHORNS_SUIT, 22, 0]],
  onSpawn(self) {
    self.data['cantWalk'] = true;
    self.setHome(undefined, 0);
  },
});
