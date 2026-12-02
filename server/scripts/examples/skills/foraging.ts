import { skill } from '@uojs/server/scripting';

/**
 * A skill the game never had. The client's skill list is in the client's own
 * files and cannot be added to, so a skill of the shard's own is kept by the
 * server with each character, and players see and use theirs with "[skills".
 *
 * In every other way it is a skill like any: scripts read it with
 * by.skill('Foraging'), try it with by.checkSkill('Foraging', chance), and
 * it improves with use by the same rule the game's skills do.
 */
const FINDS = ['ginseng', 'garlic', 'mandrake root', 'nightshade'] as const;

export default skill('Foraging', {
  delay: 8,
  use(by) {
    const points = by.skill('Foraging');
    if (!by.checkSkill('Foraging', 0.2 + points / 150))
      return by.tell('You search the ground and find nothing of use.');
    const found = FINDS[Math.floor(Math.random() * FINDS.length)] ?? 'ginseng';
    const amount = 1 + Math.floor(points / 40);
    by.give(found, amount);
    by.tell(`You find ${amount} ${found}.`);
  },
});
