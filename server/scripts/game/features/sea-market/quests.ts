import { creature, type Being } from '@uojs/server/scripting';
import { mlQuest, mlQuester } from '../../quests/_ml-quests.ts';
import { bePerson, hue, wear } from '../../people/_people.ts';

/**
 * High Seas' professional bounty quest (Publish 68: "Bounty Board can be
 * found at the Sea Market for the Pirates"), given by the Sea Market's
 * officers: capture or kill a pirate listed on the bulletin board, and come
 * back with him or a death certificate for the gold on the board, and, for
 * one caught alive, something from the officer besides. The hunt itself
 * (the rope, the pole, the captive and the rewards) is
 * game/features/npc-ships/index.ts's.
 *
 * The officer, "the officer", stands at the Sea Market on Felucca and on
 * Trammel (placed with its people: game/features/sea-market/), never walks and cannot
 * be hurt; in a chain tunic and leather gloves of a steel grey, a
 * necklace, a bandana and thigh boots, with a scimitar. He gives the quest
 * only to one who owns a galleon on the water, and not while it is
 * scuttled.
 */

interface Hunting {
  noQuest(who: Being): number | undefined;
  canTurnIn(who: Being): boolean;
  accept(who: Being): void;
  reward(who: Being): void;
  resigned(who: Being): void;
}
const hunting = (who: Being): Hunting | undefined => who.engine.service<Hunting>('npc-ships');

mlQuest({
  key: 'professional bounty',
  title: 1116708, // Professional Bounty Quest
  description: 1116709,
  refuse: 1116713,
  uncomplete: 1116714,
  complete: 1116715,
  since: 'hs',
  objectives: [
    {
      kind: 'simple',
      lines: [
        'Capture or kill a pirate listed on the bulletin board.',
        'Return to the officer with the pirate or a death certificate for your reward.',
      ],
    },
  ],
  rewards: [
    {
      name: 1116712, // The gold listed on the bulletin board and a special reward from the officer if captured alive.
      give: (who) => hunting(who)?.reward(who),
    },
  ],
  canOffer: (who) => hunting(who)?.noQuest(who) === undefined,
  // Asked as the quest is turned in: without the pirate at hand or a certificate, the officer says "not yet" and the quest is kept.
  canComplete: (who) => hunting(who)?.canTurnIn(who) ?? true,
  onAccept: (who) => hunting(who)?.accept(who),
  onResigned: (who) => hunting(who)?.resigned(who),
});

mlQuester('sea market officer', {
  quests: ['professional bounty'],
  autoSpeakRange: -1,
  nothing: (who) => hunting(who)?.noQuest(who) ?? 1080107,
});

export const officer = creature('sea market officer', {
  name: 'an officer',
  bodies: [400],
  hits: [100, 100],
  damage: [1, 1],
  str: 100,
  dex: 100,
  int: 25,
  stepSeconds: 2,
  wrestling: 0,
  aggroRange: 0,
  invulnerable: true,
  notoriety: 'innocent',
  since: 'hs',
  onSpawn(self) {
    bePerson(self, 'the officer');
    self.setFrozen(true);
    self.dress(0x13bf, 13, { hue: 1346 }); // a chain tunic
    self.dress(0x13c6, 7, { hue: 1346 }); // leather gloves
    self.dress(0x1085, 10, { hue: 1153 }); // a necklace
    wear(self, 'bandana', hue.neutral());
    wear(self, 'scimitar');
    wear(self, 'thighBoots');
  },
});
