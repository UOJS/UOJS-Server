import { system, client, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import { PARAGON_ARTIFACTS, type Artifact } from './_paragon-artifacts.ts';
import { propertyOf } from '../items/_properties.ts';
import { artifactChance, dressArtifact, earnedBy } from '../items/_artifacts.ts';

/**
 * Paragons, from Age of Shadows on, and their chests.
 *
 * On Ilshenar a creature may be born a paragon: one time in twenty, more
 * often the more famed its kind (one in nineteen at 3,200 fame, and so on).
 * A paragon is golden, five times as hardy, a little stronger, a fifth
 * cleverer, quicker and more skilled, hits five harder, is worth four tenths
 * more fame and karma, mends forty points faster but never gets its wind
 * back. It is not a vendor, a pet or anything summoned, and nothing a boss
 * calls to its side; it cannot be tamed, and it never runs from a fight.
 *
 * When it dies, one time in ten it leaves a paragon chest of its kind's
 * treasure level: locked and trapped, with gold, scrolls, magic arms and
 * jewels, reagents and gems by the level, and a treasure map a level deeper
 * than its kind's, for Felucca or Trammel alike (from Endless Journey of
 * Publish 105's levels, and for any facet: "Maps from monster chests (such
 * as Ilshenar paragons) are random facet"). And each player with a right to its loot
 * (from Samurai Empire on, when the game first keeps who has one; before it
 * its killer) may be given one of the twenty-three paragon artifacts, each
 * rolling for their own: the more famed the paragon and the luckier the
 * player, the likelier (game/items/_artifacts.ts). From Mondain's Legacy on
 * one time in five it carries one of the chocolatiers' ingredients: cocoa
 * butter, cocoa liquor, a sack of sugar or vanilla.
 */

const HUE = 0x501;
const CHESTS = [0x09ab, 0x0e40, 0x0e41, 0x0e7c];
const CHEST_HUES = [0x0, 0x455, 0x47e, 0x89f, 0x8a5, 0x8ab, 0x966, 0x96d, 0x972, 0x973, 0x979];
const REAGENTS = [
  'black pearl',
  'bloodmoss',
  'garlic',
  'ginseng',
  'mandrake root',
  'nightshade',
  "spiders' silk",
  'sulfurous ash',
];
/**
 * What is never born a paragon: the champions of the champion spawns and the Harrower; the peerless masters; Mondain's
 * Legacy's named minibosses; and a few set pieces (the corporeal brume, the interred grizzle, Clockwork Exodus, and
 * Dupre's champion, knight and squire).
 */
const NEVER = new Set([
  // Champions, and the Harrower.
  'abyssalinfernal',
  'barracoon',
  'harrower',
  'ilhenir',
  'lordoaks',
  'mephitis',
  'meraktus',
  'neira',
  'primevallich',
  'rikktor',
  'semidar',
  'serado',
  'twaulo',
  // The peerless masters.
  'chiefparoxysmus',
  'crimsondragon',
  'dreadhorn',
  'ladymelisande',
  'monstrousinterredgrizzle',
  'shimmeringeffusion',
  'travesty',
  // Mondain's Legacy's named minibosses.
  'chiikkaha',
  'gnaw',
  'grobu',
  'guile',
  'irk',
  'ladyjennifyr',
  'ladylissith',
  'ladymarai',
  'ladysabrix',
  'lurg',
  'malefic',
  'masterjonath',
  'mastermikael',
  'mastertheophilus',
  'miasma',
  'mougguur',
  'pyre',
  'reddeath',
  'rend',
  'silk',
  'sirpatrick',
  'spite',
  'swoop',
  'szavetra',
  // Set pieces.
  'corporealbrume',
  'interredgrizzle',
  'clockworkexodus',
  'dupreschampion',
  'dupresknight',
  'dupressquire',
]);
/** The skill a paragon chest's lock takes, by level. */
const CHEST_SKILL = [0, 36, 76, 84, 92, 100, 100];

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);
const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];

/** The chocolatiers' ingredients a paragon may carry: each its graphic, its hue and the client's name for it. */
const CHOCOLATE_INGREDIENTS: readonly (readonly [number, number, number])[] = [
  [0x1044, 0, 1080005], // Cocoa butter
  [0x103f, 0, 1080007], // Cocoa liquor
  [0x1039, 1121, 1080003], // Sack of sugar
  [0x0e2a, 1122, 1080009], // Vanilla
];

interface MagicItems {
  make(
    into: Thing,
    magic: { properties: number; intensity: readonly [number, number] },
    killer?: Being,
    exact?: boolean,
  ): Thing | undefined;
}
interface Locks {
  lock(chest: Thing, strength?: number): void;
  trap(chest: Thing, harm: number): void;
}

export default system(
  'paragons',
  ({ engine, shard, settings, use, provide, after, onSpawn, onDeath }) => {
    const mine = settings({
      map: {
        label: 'The map paragons are born on',
        help: 'They are born on Ilshenar (2).',
        type: 'number',
        default: 2,
        min: 0,
        max: 5,
      },
      chestPercent: {
        label: 'Chance a paragon carries a chest',
        type: 'number',
        default: 10,
        min: 0,
        max: 100,
        unit: '%',
      },
      artifacts: { label: 'Paragons give artifacts', type: 'boolean', default: true },
    });

    const isParagon = (who: Being): boolean => who.data['paragon'] === true;
    /** While above nought, nothing made is born a paragon: what a boss calls to its side (`notBorn`). */
    let holding = 0;

    /** One time in twenty, and oftener for the famed: one in twenty less one for each whole 3,200 of its fame. Never a champion nor the Harrower. */
    function born(creature: Creature): boolean {
      if (
        creature.isPlayer ||
        creature.map !== mine.map ||
        creature.shop ||
        creature.banker ||
        creature.summoned ||
        creature.masterSerial !== undefined ||
        creature.invulnerable ||
        NEVER.has(creature.kind) ||
        holding > 0 ||
        // Nor a pet made again (as the server starts, got down from, claimed from a stable), nor what magic calls up.
        use<{ readonly restoring: boolean }>('pets')?.restoring === true
      )
        return false;
      const fame = Math.min(32000, creature.natural?.fame ?? 0);
      return 1 / (20 - Math.trunc(fame / 3200)) > Math.random();
    }

    /** What a paragon has beyond its numbers: its mark, and its blows, pace and worth. */
    function mark(creature: Creature): void {
      creature.data['paragon'] = true;
      // A paragon cannot be tamed (a tamed one kept from before stays its master's).
      creature.data['untamable'] = true;
      creature.setBoost({ damage: 5, speed: 1.2, fame: 1.4, karma: 1.4 });
    }

    /** Makes a creature a paragon: golden, hardier, stronger, quicker, more skilled, and worth more. */
    function convert(creature: Creature): void {
      mark(creature);
      creature.setHue(HUE);
      creature.setBaseStat('str', Math.trunc(creature.rawStats.str * 1.05));
      creature.setBaseStat('int', Math.trunc(creature.rawStats.int * 1.2));
      creature.setBaseStat('dex', Math.trunc(creature.rawStats.dex * 1.2));
      for (const name of engine.skillNames()) {
        const points = creature.skill(name);
        if (points > 0) creature.setSkill(name, points * 1.2);
      }
      creature.setHitsMax(creature.hitsMax * 5);
      creature.setHits(creature.hitsMax);
      creature.setVitalsQuietly({ stam: creature.stamMax, mana: creature.manaMax });
      creature.showAfresh();
    }

    onSpawn((creature) => {
      if (born(creature)) convert(creature);
    });
    // A paragon saved before paragons were kept from taming is kept from it now.
    for (const creature of engine.creatures())
      if (isParagon(creature) && creature.data['untamable'] !== true)
        creature.data['untamable'] = true;

    provide('paragons', {
      /**
       * A tamed paragon made again (got down from, out of a stable, as the server starts) is a
       * paragon still, as the game keeps it: its mark and its boost, given back. Its colour and
       * numbers are the pet's own, kept with it, and already a paragon's.
       */
      restore: (creature: Creature) => mark(creature),
      /** Makes something with none of it born a paragon: a boss's helpers, called to its side. */
      notBorn<T>(make: () => T): T {
        holding++;
        try {
          return make();
        } finally {
          holding--;
        }
      },
    });

    /** The spread of properties for what a paragon chest holds. */
    function chestMagic(): { properties: number; intensity: readonly [number, number] } {
      const roll = random(15);
      if (roll < 1) return { properties: between(2, 6), intensity: [20, 70] };
      if (roll < 3) return { properties: between(2, 4), intensity: [20, 50] };
      if (roll < 6) return { properties: between(2, 3), intensity: [20, 40] };
      if (roll < 10) return { properties: between(1, 2), intensity: [10, 30] };
      return { properties: 1, intensity: [10, 20] };
    }

    /** A paragon chest of a level: locked, trapped, and full by the level. */
    function chest(into: Thing, owner: string, level: number): void {
      const before = new Set(into.contents().map((thing) => thing.serial));
      into.add(CHESTS[random(CHESTS.length)]!, 1);
      const box = into.contents().find((thing) => !before.has(thing.serial));
      if (!box) return;
      box.setHue(CHEST_HUES[random(CHEST_HUES.length)]!);
      box.rename(`${owner}'s treasure chest`);
      const locks = use<Locks>('locks');
      locks?.lock(box, Math.max(0, (CHEST_SKILL[level] ?? 100) - 10));
      locks?.trap(box, level * 25);
      box.add('gold', level * 200);
      for (let i = 0; i < level; i++) box.add(client.scrolls[random(64)]!, 1);
      const magic = use<MagicItems>('magic-items');
      for (let i = 0; i < level * 2; i++) magic?.make(box, chestMagic(), undefined, true);
      for (let i = 0; i < level; i++) box.add(REAGENTS[random(REAGENTS.length)]!, between(40, 60));
      for (let i = 0; i < level; i++) box.add(GEMS[random(GEMS.length)]!, 1);
      // A treasure map a level deeper than its kind's.
      const facets = engine.era.atLeast('ej')
        ? engine
            .maps()
            .filter((one) => one.open && one.id <= 5)
            .map((one) => one.id)
        : [0, 1];
      use<{ make(into: Thing, level: number, facet: number): Thing | undefined }>(
        'treasure-maps',
      )?.make(box, level + 1, facets[random(facets.length)] ?? 1);
    }

    /** Makes an artifact in someone's pack, or at their feet if it will not go in. */
    function give(to: Being, artifact: Artifact): void {
      const made = to.give(artifact.graphic, 1) ?? to.drop(artifact.graphic, 1);
      if (!made) return;
      dressArtifact(made, artifact);
      to.tell(
        made.holder?.is(to)
          ? 'As a reward for slaying the mighty paragon, an artifact has been placed in your backpack.'
          : 'As your backpack is full, your reward for destroying the legendary paragon has been placed at your feet.',
      );
      engine.announce('paragon.artifact', { ...engine.describe(to), artifact: artifact.key });
    }

    /**
     * From Mondain's Legacy on (the chocolatiers' Publish 55) a paragon carries one of their ingredients one time in
     * five: cocoa butter, cocoa liquor, a sack of sugar or vanilla.
     */
    function chocolateIngredient(into: Thing): void {
      const [graphic, hue, cliloc] = CHOCOLATE_INGREDIENTS[random(CHOCOLATE_INGREDIENTS.length)]!;
      const made = into.add(graphic, 1, { apart: true });
      if (!made) return;
      if (hue) made.setHue(hue);
      made.set('cliloc', cliloc);
    }

    onDeath((victim, killer) => {
      if (victim.isPlayer || !isParagon(victim) || victim.summoned) return;
      // One whose death gives nothing (a form that is shed) leaves nothing of a paragon's either.
      if (victim.noKillAwards) return;
      // The chest is in the body, as what the paragon carried.
      const level = victim.natural?.treasureLevel;
      const body = (): Thing | undefined =>
        shard
          .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
          .filter((thing) => thing.graphic === 0x2006)
          .at(-1);
      if (level !== undefined && level > 0 && Math.random() * 100 < mine.chestPercent) {
        const into = body();
        if (into) chest(into, victim.name, level);
      }
      if (engine.era.atLeast('ml') && Math.random() < 0.2) {
        const into = body();
        if (into) chocolateIngredient(into);
      }
      if (!mine.artifacts) return;
      // Each who has earned a share of its loot rolls for their own, once the body is laid out and who has a right to it is known.
      const fame = victim.natural?.fame ?? 0;
      after(0, () => {
        const rights = use<{ lootingRights(victim: Being): number[] }>('corpses')?.lootingRights(
          victim,
        );
        for (const who of earnedBy(victim, killer, shard, rights))
          if (artifactChance(fame, propertyOf(who, 'luck')) > Math.random())
            give(who, PARAGON_ARTIFACTS[random(PARAGON_ARTIFACTS.length)]!);
      });
    });
  },
  {
    about:
      'Paragons, from Age of Shadows on: stronger, golden creatures born on Ilshenar, with chests and artifacts for their killers.',
    since: 'aos',
  },
);
