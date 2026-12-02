import { system, type Being, type Thing } from '@uojs/server/scripting';
import { artifactChance, earnedBy } from '../../items/_artifacts.ts';
import { ML_ARTIFACT, ML_ARTIFACTS, ML_NAMED, ML_PEERLESS } from './_artifacts.ts';
import { propertyOf } from '../../items/_properties.ts';

/**
 * Mondain's Legacy's minor artifacts, from that expansion on: twenty-one
 * things (_artifacts.ts) that its named creatures and its peerless bosses
 * give.
 *
 * - When one of the twenty-six named creatures dies (Abscess, Coil, Lady
 *   Lissith, Master Theophilus and the rest), each living player with a right
 *   to its loot rolls for an artifact of their own, as a paragon's (the
 *   likelier the more famed the creature and the luckier the player,
 *   game/items/_artifacts.ts). Won, it is put in their pack ("An item has been placed in
 *   your backpack." and "For your valor in combating the fallen beast, a
 *   special artifact has been bestowed on you."), or if that is full their
 *   bank box (1072224), or at their feet (1072523).
 * - The four peerless bosses that give one (not the Shimmering Effusion,
 *   nor Travesty) leave it in their body one time in two, for anyone to wear
 *   (the peerless system asks `bossDrop(corpse)` as the body is filled).
 * - The Fey Leggings, the Helm of Swiftness and the Robe of the Equinox are
 *   for elves only ("Only Elves may use this."); from a peerless boss's body
 *   they are for anyone.
 *
 * Each artifact given is told as `ml.artifact` on the event stream (who, the
 * artifact's key, and the creature, or `peerless` with the body).
 *
 * Offered as "ml-artifacts": `give(to, key?)`, `make(into, key?, elvesToo?)`,
 * `bossDrop(corpse)`, `chance(fame, luck)`, `givesArtifact(kind)`,
 * `artifactOf(thing)`, `status()`.
 */

export interface MlArtifacts {
  /** One of the artifacts, at random or the one named by its key: in someone's pack, else their bank, else at their feet. */
  give(to: Being, key?: string): Thing | undefined;
  /** One of the artifacts made in a container; with `anyone`, not for elves only. */
  make(into: Thing, key?: string, anyone?: boolean): Thing | undefined;
  /** A peerless boss's body: one time in two, an artifact anyone may wear. What was made, if anything. */
  bossDrop(corpse: Thing): Thing | undefined;
  chance(fame: number, luck: number): number;
  givesArtifact(kind: string): boolean;
  artifactOf(thing: Thing): string | undefined;
  status(): Record<string, unknown>;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const bare = (kind: string): string => kind.toLowerCase().replace(/[^a-z]/g, '');

export default system(
  'ml-artifacts',
  ({ engine, shard, settings, use, after, onDeath, provide }) => {
    const mine = settings({
      named: {
        label: "Mondain's Legacy's named creatures give minor artifacts",
        type: 'boolean',
        default: true,
      },
      peerlessPercent: {
        label: 'Chance a peerless boss leaves a minor artifact in its body',
        type: 'number',
        default: 50,
        min: 0,
        max: 100,
        unit: '%',
      },
    });

    const named = new Set(ML_NAMED);
    const peerless = new Set(ML_PEERLESS);
    /** How many of each have been given since the server started, by key. */
    const given = new Map<string, number>();
    const counted = (key: string): void => void given.set(key, (given.get(key) ?? 0) + 1);

    /** Which of them to make, by its kind's name: at random (the Aegis of Grace a circlet one time in two), or the one named. */
    function kindToMake(key?: string): { key: string; kind: string } | undefined {
      const found = key ? ML_ARTIFACT.get(key) : ML_ARTIFACTS[random(ML_ARTIFACTS.length)];
      if (!found) return undefined;
      return {
        key: found.key,
        kind: found.alsoAs && Math.random() < 0.5 ? found.alsoAs : found.key,
      };
    }

    function make(into: Thing, key?: string, anyone = false): Thing | undefined {
      const which = kindToMake(key);
      const made = which && into.add(which.kind, 1);
      if (!made || !which) return undefined;
      if (anyone) made.set('elfOnly', undefined);
      counted(which.key);
      return made;
    }

    function give(to: Being, key?: string, from?: string): Thing | undefined {
      const which = kindToMake(key);
      if (!which) return undefined;
      const graphic = engine.named(which.kind)?.graphic ?? 0;
      to.sound(0x5b4);
      const pack = to.pack;
      let made: Thing | undefined;
      let where: 'pack' | 'bank' | 'feet';
      if (pack?.fits(graphic, 1) && (made = pack.add(which.kind, 1))) {
        where = 'pack';
        to.tellCliloc(1072223); // An item has been placed in your backpack.
        to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      } else if (to.bankBox.fits(graphic, 1) && (made = to.bankBox.add(which.kind, 1))) {
        where = 'bank';
        to.tellCliloc(1072224); // An item has been placed in your bank box.
        to.tellCliloc(1062317);
      } else {
        made = to.drop(which.kind, 1);
        where = 'feet';
        to.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      }
      if (!made) return undefined;
      counted(which.key);
      engine.announce('ml.artifact', {
        ...engine.describe(to),
        artifact: which.key,
        where,
        ...(from ? { from } : {}),
      });
      return made;
    }

    function bossDrop(corpse: Thing): Thing | undefined {
      if (Math.random() * 100 >= mine.peerlessPercent) return undefined;
      const made = make(corpse, undefined, true);
      const key = made && artifactOf(made);
      if (made && key)
        engine.announce('ml.artifact', { artifact: key, peerless: true, corpse: corpse.serial });
      return made;
    }

    const artifactOf = (thing: Thing): string | undefined => {
      const key = thing.data['mlArtifact'];
      return typeof key === 'string' ? key : undefined;
    };
    const givesArtifact = (kind: string): boolean => named.has(bare(kind));

    // A named creature's: each living player with a right to its loot rolls for their own, once the body is laid out.
    onDeath((victim, killer) => {
      if (!mine.named || victim.isPlayer || victim.summoned || victim.noKillAwards) return;
      const kind = bare(victim.kind);
      if (!named.has(kind) || peerless.has(kind)) return;
      const fame = victim.natural?.fame ?? 0;
      after(0, () => {
        const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
          victim,
        );
        for (const who of earnedBy(victim, killer, shard, rights, true))
          if (artifactChance(fame, propertyOf(who, 'luck')) > Math.random())
            give(who, undefined, kind);
      });
    });

    // The elves' own (`elfOnly`): only an elf may put one on, by the rule on who may wear what (game/people/race-equipment.ts).

    provide('ml-artifacts', {
      give: (to: Being, key?: string) => give(to, key),
      make,
      bossDrop,
      chance: artifactChance,
      givesArtifact,
      artifactOf,
      status: () => ({
        named: mine.named,
        peerlessPercent: mine.peerlessPercent,
        creatures: [...ML_NAMED],
        peerless: [...ML_PEERLESS],
        artifacts: ML_ARTIFACTS.map((one) => ({
          key: one.key,
          sort: one.sort,
          elfOnly: one.elfOnly === true,
          given: given.get(one.key) ?? 0,
        })),
      }),
    } satisfies MlArtifacts);
  },
  {
    about:
      "Mondain's Legacy's twenty-one minor artifacts, from that expansion on: from its named creatures, a chance for each player with a right to the loot, and from four of the peerless bosses' bodies.",
    since: 'ml',
  },
);
