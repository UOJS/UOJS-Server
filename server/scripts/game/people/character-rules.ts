import { system } from '@uojs/server/scripting';

/**
 * Rules for players' characters that a shard may want otherwise.
 *
 * A character must be seven days old before its player may delete it, as the
 * game has it (staff may delete theirs at any age). And a player carries 40
 * stones and three and a half for each point of strength (from Mondain's
 * Legacy a human 100 and not 40) before being overloaded; staff may add to
 * that for everyone. A script of the shard's own adds to it for some, with
 * `adjust('carry', ...)`.
 *
 * Offered as "character-rules": `deleteAfterDays()`, which the server asks.
 */
export default system(
  'character-rules',
  ({ adjust, provide, settings }) => {
    const mine = settings({
      deleteAfterDays: {
        label: 'Days before a character can be deleted',
        help: "How old a character must be before its player may delete it. 0 lets them delete it at once. Staff may delete theirs at any age. One too young is refused in the client's own words, which always say 7 days.",
        type: 'number',
        default: 7,
        min: 0,
        max: 365,
        unit: 'days',
      },
      extraCarry: {
        label: 'Extra weight a player can carry',
        help: "Added to what each player carries before being overloaded, which is otherwise 40 stones and 3.5 for each point of strength (from Mondain's Legacy, 100 and not 40 for a human).",
        type: 'number',
        default: 0,
        min: 0,
        max: 10000,
        unit: 'stones',
      },
    });

    adjust('carry', (who, _nobody, stones) =>
      mine.extraCarry > 0 && who.isPlayer ? stones + mine.extraCarry : undefined,
    );

    provide('character-rules', { deleteAfterDays: (): number => mine.deleteAfterDays });
  },
  'How old a character must be before it can be deleted, and extra weight for players to carry.',
);
