import type { Being, Creature, CreatureScript } from '@uojs/server/scripting';
import { artifactChance, dressArtifact, earnedBy } from '../../../items/_artifacts.ts';
import { propertyOf } from '../../../items/_properties.ts';
import { CHEST_ARTIFACTS } from '../../../features/treasure-maps/_forgotten-treasures.ts';
import { PARAGON_ARTIFACTS, type Artifact } from '../../_paragon-artifacts.ts';
import { harm } from '../../_tokuno-creatures.ts';

/**
 * What the great beasts of the sea share.
 *
 * - The kraken's and the leviathan's water ball (`waterBall`): once a minute, at the foe it is
 *   fighting within twelve tiles and in its sight, a ball of water for three tenths of the foe's
 *   health as it stands, at least 10 and at most 40, all of it physical. In every era: the game's
 *   older and later references alike throw it, with nothing to say when it began.
 * - The leviathan's artifacts (`leviathanArtifacts`), from Age of Shadows on: as it dies, each who
 *   has earned a share of it (its killer, or from Samurai Empire on each with a right to its loot)
 *   has the paragons' chance of one of its twenty-two; and the fisher who raised it with a fabled
 *   net (`fisher` in its data, the fisher's serial), one in four besides, if they are still about.
 *   "As a reward for slaying the mighty leviathan, an artifact has been placed in your backpack."
 * - What a special salvage hook pulls up (`salvaged`), from High Seas on: a kraken, a sea serpent or
 *   a deep sea serpent as any other of its kind, but gone half an hour after it rises, and not
 *   kept over a restart.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the scripts
 * beside it.
 */

/** Seconds between water balls. */
const WATER_BALL_EVERY = 60;

export function waterBall(self: Creature): void {
  const foe = self.target;
  if (!foe || foe.dead || foe.gone || self.distanceTo(foe) > 12 || !self.lineTo(foe)) return;
  if (!self.ready('water ball', WATER_BALL_EVERY)) return;
  const amount = Math.trunc(Math.min(40, Math.max(10, foe.hits * 0.3)));
  self.shoot(foe, 0x36d4, { speed: 5 });
  harm(self, foe, amount, { physical: 100 });
}

/** One of the leviathan's artifacts: one made as the paragons' are, or a kind of item of its own. */
type LeviathanArtifact = { artifact: Artifact } | { kind: string };

const byKey = (list: readonly Artifact[], key: string): LeviathanArtifact => {
  const artifact = list.find((one) => one.key === key);
  if (!artifact) throw new Error(`no artifact ${key}`);
  return { artifact };
};

/** The leviathan's twenty-two: the decorations, then what is worn and wielded. */
export const LEVIATHAN_ARTIFACTS: readonly LeviathanArtifact[] = [
  { kind: 'candelabra of souls' },
  { artifact: { key: 'ghost ship anchor', cliloc: 1070816, graphic: 0x14f7, hues: [0x47e] } },
  byKey(PARAGON_ARTIFACTS, 'gold bricks'),
  byKey(PARAGON_ARTIFACTS, 'phillips wooden steed'),
  { kind: 'seahorse statuette' },
  { kind: 'ancient ship model of the hms cape' },
  { kind: 'admirals hearty rum' },
  ...[
    'alchemists bauble',
    'arctic death dealer',
    'blaze of death',
    'burglars bandana',
    'cavorting club',
    'enchanted titan leg bone',
    'gwennos harp',
    'iolos lute',
    'luna lance',
    'nights kiss',
    'nox rangers heavy crossbow',
    'polar bear mask',
    'violet courage',
  ].map((key) => byKey(PARAGON_ARTIFACTS, key)),
  byKey(CHEST_ARTIFACTS, 'captain quacklebushs cutlass'),
  byKey(CHEST_ARTIFACTS, 'dread pirate hat'),
];

/** Gives someone one of the leviathan's artifacts, in their pack or at their feet: false if none could be made. */
export function giveLeviathanArtifact(to: Being): boolean {
  // One of an item not of the era (the seahorse statuette, before Samurai Empire) is drawn again.
  const pool = [...LEVIATHAN_ARTIFACTS];
  while (pool.length > 0) {
    const one = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!;
    const what = 'kind' in one ? one.kind : one.artifact.graphic;
    const made = to.give(what, 1) ?? to.drop(what, 1);
    if (!made) continue;
    if ('artifact' in one) dressArtifact(made, one.artifact);
    to.tell(
      made.holder?.is(to)
        ? 'As a reward for slaying the mighty leviathan, an artifact has been placed in your backpack.'
        : 'As your backpack is full, your reward for destroying the legendary leviathan has been placed at your feet.',
    );
    return true;
  }
  return false;
}

/** How far from where it fell those it rewards may be. */
const REACH = 32;

/** As a leviathan dies: the artifacts of those who earned them, and of its fisher. */
export function leviathanArtifacts(self: Creature, killer: Being | undefined): void {
  const engine = self.engine;
  if (!engine.era.atLeast('aos') || self.summoned || self.noKillAwards) return;
  const fame = self.natural?.fame ?? 0;
  const fisher = self.data['fisher'];
  const at = { map: self.map, x: self.x, y: self.y, z: self.z };
  // Once the body is laid out and who has a right to its loot is known.
  engine.later(0, () => {
    const near = engine.beingsNear(at, REACH);
    const find = { being: (serial: number) => near.find((who) => who.serial === serial) };
    const rights = engine
      .service<{ lootingRights(victim: Being): number[] }>('corpses')
      ?.lootingRights(self);
    let fisherHad = false;
    for (const who of earnedBy(self, killer, find, rights))
      if (artifactChance(fame, propertyOf(who, 'luck')) > Math.random()) {
        giveLeviathanArtifact(who);
        if (who.serial === fisher) fisherHad = true;
      }
    const raiser = typeof fisher === 'number' && !fisherHad ? find.being(fisher) : undefined;
    if (raiser?.isPlayer && Math.random() < 0.25) giveLeviathanArtifact(raiser);
  });
}

/** How long one pulled up by a salvage hook stays, in seconds. */
const SALVAGED_FOR = 30 * 60;

/** A kind as another, but pulled up by a salvage hook: gone after half an hour, and at a restart. */
export function salvaged(script: CreatureScript): CreatureScript {
  return {
    ...script,
    since: 'hs',
    onSpawn(self) {
      script.onSpawn?.(self);
      self.after(SALVAGED_FOR, () => self.remove());
    },
    onRestore(self) {
      self.remove();
    },
  };
}
