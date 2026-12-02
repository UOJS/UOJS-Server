import { skill } from '@uojs/server/scripting';

/**
 * What using Begging from the skill list does, in a shard's own way. The game
 * has a Begging of its own (game/skills/begging.ts: karma, a
 * purse, a bow); a shard's script of the same name takes its place, as this
 * simpler one does wherever the examples are used.
 *
 * A script can say what any skill in the client's list does, including ones
 * the game already has (a script for "Hiding" would replace the game's).
 * It cannot add a skill to the list: that is in the client's own files.
 */
export default skill('Begging', {
  delay: 10,
  async use(by) {
    const picked = await by.pick('Whom do you wish to beg from?');
    const them = picked?.being;
    if (!them) return;
    if (them.isPlayer) return by.tell('Perhaps just asking would work better.');
    if (by.distanceTo(them) > 2) return by.tell('You are too far away to beg from them.');
    if (!by.canSee(them)) return by.tell('You cannot see them.');

    // Even a beggar of no skill is pitied now and then; a master seldom goes without.
    const points = by.skill('Begging');
    if (!by.checkSkill('Begging', 0.1 + points / 125))
      return by.tell('They seem unwilling to give you any money.');
    const coins = 1 + Math.floor(Math.random() * (2 + points / 10));
    by.give('gold', coins);
    by.tell(`They take pity on you and give you ${coins} gold.`);
  },
});
