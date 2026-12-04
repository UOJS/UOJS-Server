import { item, type Being, type Thing } from '@uojs/server/scripting';
import { chain, mlQuest, mlQuester } from './_ml-quests.ts';

/**
 * Discovering Animal Training, from Time of Legends' Publish 97 (27 April
 * 2017): "Visit Animal Trainers to embark on the 'Discovering Animal Training
 * Quest' to learn more about animal training". Every animal trainer gives it,
 * from Time of Legends on, to one who double-clicks or talks to them (and
 * now and then calls out to those coming near: "Such an exciting time to be
 * an Animal Trainer! New taming techniques have been discovered!"). Four
 * steps, each given by the trainer as the last is done (game/creatures/pet-training.ts
 * counts them):
 *
 * - Taming a Pet: tame a creature of the wild.
 * - Using Animal Lore: use Animal Lore on the pet and "Begin Animal Training".
 * - Leading Into Battle: fight with it until its Pet Training Progress is full.
 * - Teaching Something New: train it in a property from Pet Training Options.
 *
 * Each gives "A step closer to mastering Animal Training"; the last, once
 * only, the Ethologist title deed, which grants the reward title
 * "Ethologist" as it is used from the pack (a reward title, shown from the
 * titles menu as the collections' are).
 */

const TITLE = 1157594; // Ethologist

const step = (
  key: string,
  description: number,
  uncomplete: number,
  complete: number,
  objective: number,
  next: string | undefined,
  more: { completeMessage?: number; doneOnce?: boolean; deed?: boolean; acceptSound?: number } = {},
): void =>
  void mlQuest({
    key,
    title: 1157527, // Discovering Animal Training
    description,
    refuse: 1157530, // The life of an animal trainer is not for everyone, return to an Animal Trainer if you wish to try again.
    uncomplete,
    complete,
    chain: 'discovering animal training',
    ...(next ? { next } : {}),
    since: 'tol',
    objectives: [{ kind: 'simple', description: objective, amount: 1 }],
    rewards: [
      { name: 1157538 }, // A step closer to mastering Animal Training.
      ...(more.deed ? [{ item: 'ethologist title deed', name: 1157594 }] : []),
    ],
    completeMessage: more.completeMessage ?? 1157539, // You've completed an Animal Training quest! Visit an Animal Trainer to continue!
    ...(more.doneOnce ? { doneOnce: true } : {}),
    ...(more.acceptSound !== undefined ? { acceptSound: more.acceptSound } : {}),
  });

// The first step alone is accepted with the Town Cryer's quests' sound.
step('taming a pet', 1157528, 1157531, 1157532, 1157529, 'using animal lore', {
  acceptSound: 0x2e8,
}); // Tame a Creature
step('using animal lore', 1157533, 1157535, 1157536, 1157534, 'leading into battle', {
  completeMessage: 1157536, // Well done! Now that your pet has begun the Animal Training process return to the Animal Trainer to learn more about the next steps.
});
step('leading into battle', 1157540, 1157542, 1157536, 1157541, 'teaching something new', {
  completeMessage: 1157536,
});
step('teaching something new', 1157545, 1157546, 1157547, 1157546, undefined, {
  doneOnce: true,
  deed: true,
});
chain('discovering animal training', [
  'taming a pet',
  'using animal lore',
  'leading into battle',
  'teaching something new',
]);

mlQuester('animal trainer', {
  quests: ['taming a pet'],
  // From Endless Journey the Town Cryer's Animal Training article offers the first step too: a trainer ends each step, whoever gave it.
  takesIn: ['taming a pet', 'using animal lore', 'leading into battle', 'teaching something new'],
  since: 'tol',
  autoSpeakRange: 8,
  speakDelay: 15,
  callouts: [1157526], // Such an exciting time to be an Animal Trainer! New taming techniques have been discovered!
});

const collections = (by: Being) =>
  by.engine.service<{ grantTitle(who: Being, title: number | string): boolean }>('collections');

/** The Ethologist title deed: used from the pack, the reward title is theirs (once). */
function useDeed(deed: Thing, by: Being): void {
  if (!by.pack || !deed.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  const held = Array.isArray(by.saved['rewardTitles'])
    ? (by.saved['rewardTitles'] as unknown[])
    : [];
  const titles = collections(by);
  const granted = titles
    ? titles.grantTitle(by, TITLE)
    : !held.includes(TITLE) && (by.save('rewardTitles', [...held, TITLE]), true);
  if (!granted) return by.tellCliloc(1073626); // You already have that title!
  by.tellCliloc(1155605, undefined, { args: '#1157594' }); // Thou hath been bestowed the title ~1_TITLE~!
  deed.remove();
}

export default [
  item('ethologist title deed', {
    graphic: 0x14f0,
    since: 'tol',
    onCreate: (deed) => deed.set('cliloc', 1155604), // A Deed for a Reward Title
    onLook: () => ({ cliloc: 1155604 }),
    onUse: (deed, by) => useDeed(deed, by),
    tooltip: () => [{ cliloc: 1114057, args: '#1157594' }], // ~1_val~: Ethologist
  }),
];
