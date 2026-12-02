import { client, system, type Thing } from '@uojs/server/scripting';

/**
 * What a body remembers for Forensic Evaluation: who
 * disturbed it. Anyone who takes something from a body, or uses something in
 * it, the owner among them, is put down as having disturbed it, once
 * (`looters` on the body, by serial and name). Who killed its owner is noted
 * by the fight as they die (game/combat/combat.ts), and who picked a lock by the locks
 * (game/items/locks.ts). What is made of it all is the skill's (game/skills/forensic-evaluation.ts).
 */

/** The body something lies in, however deep, if it lies in one. */
export function bodyHolding(from: Thing | undefined): Thing | undefined {
  for (let at = from, depth = 0; at && depth < 64; at = at.container, depth++)
    if (at.graphic === client.corpse) return at;
  return undefined;
}

export default system(
  'forensics',
  ({ onHandle }) => {
    onHandle((by, thing, _how, from) => {
      const body = bodyHolding(from);
      if (!body || body.serial === thing.serial || !by.isPlayer) return;
      const looters = Array.isArray(body.data['looters'])
        ? (body.data['looters'] as { serial: number; name: string }[])
        : [];
      if (looters.some((one) => one.serial === by.serial)) return;
      body.set('looters', [...looters, { serial: by.serial, name: by.name }]);
    });
  },
  'Who disturbed a body, for Forensic Evaluation.',
);
