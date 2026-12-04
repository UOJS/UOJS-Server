import { creature } from '@uojs/server/scripting';
import { mlQuest, mlQuester, obtain } from '../../quests/_ml-quests.ts';
import { look } from '../../people/_giver.ts';

/**
 * Sutek the Mage and his quest, "Perfect Timing", from Stygian Abyss on (the
 * quest engine of Mondain's Legacy, quests/ml-quests.ts): "Correctly combine
 * the required ingredients to build one of my inventions in a timely manner
 * and I might share my secrets with you." Accepted, it gives a clockwork
 * mechanism, worked at his workshop's tables against the clock
 * (features/mad-scientist/index.ts); the completed clockwork assembly it becomes,
 * marked as the quest's and shown to him, earns his Mechanical Life Manual
 * and his dirty gear.
 * Resigned, the mechanism is taken away.
 *
 * He wanders a few paces about his workshop (Publish 61: "Suteks have a
 * reduced roaming range"), muttering to himself to those who come near. He
 * comes into the world with the workshop, which staff place
 * (features/mad-scientist/index.ts).
 */

const MUTTERINGS = Array.from({ length: 15 }, (_, i) => 1113224 + i);

mlQuest({
  key: 'perfect timing',
  title: 1112870, // Perfect Timing
  description: 1112873,
  refuse: 1112875,
  uncomplete: 1112877,
  complete: 1112878,
  objectives: [
    obtain('completed clockwork assembly', 'Completed Clockwork Assembly', 1, { image: 0x1eae }),
  ],
  rewards: [
    { item: 'mechanical life manual', name: 1112874 }, // Mechanical Life Manual
    { item: 'suteks dirty gear', name: 1115722 }, // Sutek's Dirty Gear
  ],
  onAccept(who) {
    who.give('clockwork mechanism', 1);
  },
  onResigned(who) {
    const search = (inside: NonNullable<typeof who.pack>): void => {
      for (const one of inside.contents()) {
        if (one.kind === 'clockwork mechanism') one.remove();
        else if (one.isContainer) search(one);
      }
    };
    if (who.pack) search(who.pack);
  },
  since: 'sa',
});

mlQuester('sutek', {
  quests: ['perfect timing'],
  callouts: MUTTERINGS,
  speakDelay: 15,
});

/** Sutek the Mage, as he is dressed. */
export const givers = [
  creature('sutek', {
    ...look({
      name: 'Sutek',
      title: 'the Mage',
      hue: 0x840d,
      hair: [0x203c, 0x835],
      beard: [0x2040, 0x835],
      stats: [100, 100, 25],
      wears: [
        [0x170d, 3, 0], // sandals
        [0x279b, 4, 0x528], // tattsuke hakama
        [0x1718, 6, 0x528], // wizard's hat
        [0x1fa1, 17, 0x528], // tunic
      ],
      since: 'sa',
    }),
  }),
];
