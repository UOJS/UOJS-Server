import { system, type Being, type Thing } from '@uojs/server/scripting';
import { buffIcons } from '../combat/_buff-icons.ts';
import type { MlQuests } from '../quests/_ml-quests.ts';

/**
 * Scrolls of Alacrity, from Stygian Abyss on: read from the pack, its skill
 * is learnt quickly for fifteen minutes, each gain in it two to five tenths
 * of a point in place of one, with "You are infused with intense energy..."
 * (1077956) said at the reading and at each gain, and the arcane empowerment
 * icon (1078511) shown for the time. At the end: 1077957.
 *
 * Refused where the skill is at its cap or not set to rise (1094935), while
 * another scroll's time runs (1077951), and while an apprentice quest of New
 * Haven's is held, which quickens a skill already; a scroll's time running,
 * those quests are not offered (1077951, game/quests/ml-quests.ts). The time is the
 * world's clock's, and runs on while its reader is away; from High Seas'
 * Publish 75 (26 March 2012) it "will now pause when the character logs out"
 * and goes on from their return.
 *
 * Their words (1078604) were written in Mondain's Legacy's years, for a
 * Spring Cleaning of 2008 that came once and is not run here. The first
 * place the game gave them that this server has is the treasure chests of
 * Publish 67 (August 2010: "Chance for Alacrity Scrolls"), within Stygian
 * Abyss's years, and so they are of that expansion.
 *
 * Offered as "alacrity": `make(into, skill?)` makes one (of a skill of the
 * world's at random if none is said), `active(who)` says whose time runs.
 */

export interface Alacrity {
  /** A scroll made in a container, of a skill, or of one at random. */
  make(into: Thing, skill?: string): Thing | undefined;
  /** Gives a scroll its skill, and its name with it. */
  dress(scroll: Thing, skill: string): void;
  /** The skill someone is quickened in now, and until when (the world's clock, in ms). */
  active(who: Being): { skill: string; until: number } | undefined;
  /** A scroll read. */
  read(scroll: Thing, by: Being): void;
}

export const ALACRITY_MINUTES = 15;
const KEY = 'alacrity';

export default system(
  'alacrity',
  ({ engine, shard, provide, use, adjust, every, onLogin }) => {
    const sa = (): boolean => engine.era.atLeast('sa');

    function active(who: Being): { skill: string; until: number } | undefined {
      const kept = who.saved[KEY] as { skill?: unknown; until?: unknown } | undefined;
      if (!kept || typeof kept.skill !== 'string' || typeof kept.until !== 'number')
        return undefined;
      return kept.until > Date.now() ? { skill: kept.skill, until: kept.until } : undefined;
    }

    function dress(scroll: Thing, skill: string): void {
      scroll.set('skill', skill);
    }

    function make(into: Thing, skill?: string): Thing | undefined {
      const names = engine.skillNames();
      const chosen = skill ?? names[Math.floor(Math.random() * names.length)]!;
      const made = into.add('scroll of alacrity', 1, { apart: true });
      if (made) dress(made, chosen);
      return made;
    }

    const apprenticing = (who: Being): boolean =>
      (use<MlQuests>('ml-quests')?.held(who) ?? []).some(
        (q) => !q.completed && !q.failed && q.def.objectives.some((o) => o.kind === 'apprentice'),
      );

    function read(scroll: Thing, by: Being): void {
      if (!sa()) return;
      if (!by.pack || !scroll.isWithin(by.pack)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      const skill = scroll.data['skill'];
      if (typeof skill !== 'string' || !engine.skillNames().includes(skill)) return;
      if (apprenticing(by))
        return by.tell('You are already under the effect of an enhanced skillgain quest.');
      if (active(by)) return by.tellCliloc(1077951); // You are already under the effect of an accelerated skillgain scroll.
      if (by.baseSkill(skill) >= by.skillCap(skill) || by.skillLock(skill) !== 'up')
        return by.tellCliloc(1094935); // You cannot increase this skill at this time...
      const until = Date.now() + ALACRITY_MINUTES * 60_000;
      by.save(KEY, { skill, until, seen: Date.now() });
      by.tellCliloc(1077956); // You are infused with intense energy. You are under the effects of an accelerated skillgain scroll.
      by.sound(0x1e9);
      engine.glow(by, 0x373a, 35, 45, 0);
      showIcon(by);
      scroll.consume(1);
      shard.emit('read', { ...engine.describe(by), skill, until });
    }

    function showIcon(who: Being): void {
      const on = active(who);
      if (!on) return;
      buffIcons(who)?.show(who, 'arcane empowerment', {
        title: 1078511, // Accelerated Skillgain
        secondary: 1078512,
        seconds: Math.ceil((on.until - Date.now()) / 1000),
        args: [on.skill],
      });
    }

    function end(who: Being): void {
      who.save(KEY, undefined);
      who.sound(0x1f8);
      buffIcons(who)?.hide(who, 'arcane empowerment');
      who.tellCliloc(1077957); // The intense energy dissipates. You are no longer under the effects of an accelerated skillgain scroll.
    }

    // Each gain in the skill is two to five tenths.
    adjust('skillGainAmount', (who, skill, tenths) => {
      if (!sa() || !who.isPlayer || active(who)?.skill !== skill) return tenths;
      who.tellCliloc(1077956);
      return Math.max(tenths, 2 + Math.floor(Math.random() * 4));
    });

    // The time runs out, for those in the game; one who comes back after it is told.
    every(5, () => {
      for (const who of shard.players()) {
        const kept = who.saved[KEY] as { until?: number } | undefined;
        if (kept && typeof kept.until === 'number' && kept.until <= Date.now()) end(who);
      }
    });
    // From High Seas' Publish 75 the time stops while its reader is away: it is seen running while they are here
    // (every five seconds, `seen`), and on their return what was left when last seen runs again from then.
    every(5, () => {
      if (!engine.era.atLeast('hs')) return;
      for (const who of shard.players()) {
        const kept = who.saved[KEY] as { until?: number } | undefined;
        if (kept && typeof kept.until === 'number' && kept.until > Date.now())
          who.save(KEY, { ...kept, seen: Date.now() });
      }
    });
    onLogin((who) => {
      const kept = who.saved[KEY] as { skill?: string; until?: number; seen?: number } | undefined;
      if (!kept) return;
      if (
        engine.era.atLeast('hs') &&
        typeof kept.until === 'number' &&
        typeof kept.seen === 'number'
      ) {
        const left = kept.until - kept.seen;
        if (left > 0)
          who.save(KEY, { skill: kept.skill, until: Date.now() + left, seen: Date.now() });
      }
      const now = who.saved[KEY] as { until?: number };
      if (typeof now.until !== 'number' || now.until <= Date.now()) end(who);
      else showIcon(who);
    });

    provide('alacrity', { make, dress, active, read } satisfies Alacrity);
  },
  {
    about:
      'Scrolls of Alacrity, from Stygian Abyss on: fifteen minutes of quicker gains in one skill, as the treasure chests of Publish 67 give them.',
    since: 'sa',
  },
);
