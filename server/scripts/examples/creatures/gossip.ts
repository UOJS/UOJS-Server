import { creature } from '@uojs/server/scripting';

/**
 * A townsperson who talks. Nothing here is about fighting: it greets people
 * who come near, answers when spoken to, and says its piece when used. (The
 * game's own town criers, who cry the news staff set, are
 * game/people/townsfolk/town-crier.ts.)
 */
const NEWS = [
  'The roads north of town are thick with brigands, they say.',
  'A wyrm has been seen over the eastern hills.',
  'The healer is asking after bandages again.',
];

export default creature('gossip', {
  name: 'the gossip',
  bodies: [400, 401],
  hue: 0x83ea,
  hits: [100, 100],
  damage: [1, 1],
  invulnerable: true,
  stepSeconds: 0.8,
  givenNames: ['Aldous', 'Brenna', 'Corwin', 'Delia'],
  // A robe and a pair of sandals.
  wears: [
    [0x1f03, 22, 0x21],
    [0x170d, 3, 0],
  ],
  onNotice(self, who) {
    self.say(`Hear ye, ${who.name}! Ask me for the news.`);
  },
  onSpeech(self, speaker, text) {
    if (!/\bnews\b/i.test(text) || self.distanceTo(speaker) > 6) return;
    // A different piece each time, in turn.
    const told = Number(self.data['told'] ?? 0);
    self.data['told'] = told + 1;
    self.say(NEWS[told % NEWS.length] ?? '');
  },
  onUse(self, by) {
    self.say(`Good day to you, ${by.name}.`);
  },
});
