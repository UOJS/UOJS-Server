import { system } from '@uojs/server/scripting';

/**
 * The anti-macro rule. Before Mondain's Legacy a player gains in a skill no
 * more than three times running from the same target (the creature looked
 * over, the lock picked, the book copied) or, for a use on nothing in
 * particular, from the same spot, until five minutes pass without a use
 * there. Below 10.0 a skill rises whatever the rule. Mondain's Legacy took it
 * away.
 *
 * The server keeps the count and asks this system whether the rule is on
 * (skills.ts); without it the era decides as here. The system is the staff's
 * switch: on by default before Mondain's Legacy, off from it.
 */
export default system(
  'anti-macro',
  ({ settings, provide }) => {
    const mine = settings({
      on: {
        label: 'Anti-macro rule',
        help: "Before Mondain's Legacy a player gains in a skill no more than three times running from the same target or spot, until five minutes pass without a use there.",
        type: 'boolean',
        default: true,
        byEra: { ml: false },
      },
    });
    provide('anti-macro', { on: (): boolean => mine.on });
  },
  "A player gains in a skill no more than three times running from the same target or spot, until five minutes pass without a use there: on before Mondain's Legacy.",
);
