import {
  castsSpells,
  creature,
  type Creature,
  type CreatureKind,
  type CreatureScript,
} from '@uojs/server/scripting';
import { DESPISE_KIND, DESPISE_SKILLS } from '../../../features/despise/_data.ts';
import type { Despise } from '../../../features/despise/index.ts';

/**
 * One of Despise's armies (High Seas, Publish 78), by its kind in
 * features/despise/_data.ts: its look and its mind here, its power and what it
 * grows to the despise system's (game/features/despise/index.ts), which makes it
 * as it comes into the world (its power by where it stands), steers it once
 * a wisp orb holds it, and has it go for its enemies, heal its own and play
 * discord on its foes as it thinks.
 *
 * Its stats, hit points, skills and resistances are its own, made afresh
 * for each by its power; what is said here is the least of them. Those of
 * the good army may be fought with no crime in it. `more` is
 * what one kind has besides (the ursadane hunts with the bears).
 */
export function despiseCreature(
  key: string,
  more: Pick<CreatureScript, 'pack'> = {},
): CreatureKind {
  const kind = DESPISE_KIND.get(key);
  if (!kind) throw new Error(`No Despise creature ${key}`);
  const service = (self: Creature): Despise | undefined => self.engine.service<Despise>('despise');
  return creature(key, {
    name: kind.name,
    bodies: [kind.body],
    ...(kind.hue !== undefined ? { hue: kind.hue } : {}),
    hits: [kind.str[0], kind.str[1]],
    damage: [8, 13],
    str: kind.str[0],
    dex: kind.dex[0],
    int: kind.int[0],
    stepSeconds: 0.4,
    wrestling: 80,
    tactics: 80,
    anatomy: 80,
    skills: Object.fromEntries(
      DESPISE_SKILLS.filter((skill) => !['Wrestling', 'Tactics', 'Anatomy'].includes(skill)).map(
        (skill) => [skill, 80],
      ),
    ),
    resists: { physical: [5, 50], fire: [5, 50], cold: [5, 50], poison: [5, 50], energy: [5, 50] },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    // The good army is blue, as the innocent are, but may be fought with no crime in it; the evil army is red.
    ...(kind.side === 'good' ? { initialInnocent: true } : {}),
    ...(kind.mind === 'archer' ? { ranged: { range: 8, effect: 0xf42 } } : {}),
    abilities: kind.mind === 'mage' ? [castsSpells()] : [],
    since: 'hs',
    onSpawn(self) {
      service(self)?.made(self);
    },
    onThink(self) {
      service(self)?.wildThink(self);
    },
    ...more,
  });
}
