import { creature } from '@uojs/server/scripting';
import type { Despise } from '../../features/despise/index.ts';

/**
 * A mysterious wisp, by the way into Despise on Trammel (High Seas,
 * Publish 78: "There is a mysterious wisp near the entrance to Despise").
 * It cannot be harmed and does not stir; double-clicked it begins to speak
 * of the war below and answers what is said to it in turn, and its menu's
 * Shop (1150143) sells what it holds for the Dungeon Crystal Points of
 * Despise that putrid hearts give (game/features/despise/index.ts).
 */
export default creature('mysterious wisp', {
  name: 'a mysterious wisp',
  bodies: [58],
  hits: [118, 135],
  damage: [17, 18],
  str: 211,
  dex: 211,
  int: 211,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Evaluating Intelligence': 80, Magery: 80, 'Resisting Spells': 80 },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 0,
  invulnerable: true,
  sound: 466,
  since: 'hs',
  onSpawn(self) {
    self.data['cantWalk'] = true;
  },
  onUse(self, by) {
    self.engine.service<Despise>('despise')?.wispTalk(self, by);
  },
  onSpeech(self, speaker, text) {
    self.engine.service<Despise>('despise')?.wispHeard(self, speaker, text);
  },
});
