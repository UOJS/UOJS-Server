import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import {
  COMPONENT_LIFESPAN,
  KEY_LIFESPAN,
  PUNCH_CARD_LIFESPAN,
  TOOLKIT_LIFESPAN,
  expiryOf,
  wallSeconds,
} from './_data.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import type { ExodusEncounter } from './index.ts';

/**
 * High Seas' Exodus Encounter (Publish 79, 27 November 2012): its things
 * (game/features/exodus/index.ts does what they do).
 *
 * - **The Keys**, each lasting a week: the exodus summoning altar (1153502),
 *   the exodus summoning rite (1153498), the robe of rite (1153510) and the
 *   exodus sacrificial dagger (1153500), with the gargoyles' dagger the Arch
 *   Zealot makes of a human one. Craftsmen make them (Carpentry,
 *   Inscription, Tailoring, Blacksmithy: the recipes are the content
 *   folder's), and the ingredients only they need: the nexus core
 *   (Alchemy, 1153501), gold dust (Alchemy, of a thousand gold, 1153504)
 *   and the small piece of blackrock a grandmaster miner turns up
 *   (1150016, game/crafting/gathering.ts).
 * - **The summoning tome** (1153602) the altar raises on a shrine, seven
 *   minutes, with its altar's four pieces beneath it.
 * - **Clockwork Exodus's artifacts**, as Publish 79 lists them: the Scroll of
 *   Valiant Commendation (1153521), the Bracers of Alchemical Devastation
 *   (1153523: Hit Fireball 35, as the notes have it, not Hit Lightning),
 *   Hygieia's Amulet (1153524), Asclepius (1153526, a 15 point bandage
 *   bonus, 1153525), the Clockwork Leggings (1153536: their resistances 5,
 *   3, 2, 3 and 2, the gargoyles' 8, 6, 5, 6 and 5, as the notes give them)
 *   and Dupre's Sword (1153551), each with its gargoyles' own; none takes a
 *   powder of fortifying (Update 1).
 * - **The death vortex** Exodus sends, a supply cache of the Exodus Dungeon,
 *   and the Nexus's puzzle: the mechanical component (1153865), the exotic
 *   toolkit (1153866), the Nexus's pieces (1152442), the punch card
 *   (1153867) and the keypunch reader (1153868).
 */
const service = (on: { engine: Thing['engine'] }): ExodusEncounter | undefined =>
  on.engine.service<ExodusEncounter>('exodus-encounter');

/** A thing that lasts so long once made, its time left in its tooltip as the game words it. */
function lasting(seconds: number): Pick<ItemScript, 'onCreate' | 'tooltip'> {
  return {
    onCreate(thing) {
      if (typeof thing.data['expires'] !== 'number') thing.set('expires', wallSeconds() + seconds);
      // Its time runs out wherever it is: on the ground, in a house, on a pack animal.
      service(thing)?.lasting(thing);
    },
    tooltip(thing) {
      const expires = thing.data['expires'];
      if (typeof expires !== 'number') return [];
      const left = Math.max(0, expiryOf(expires, thing.engine.now()) - wallSeconds());
      const [weeks, days, hours, minutes] = [
        Math.floor(left / 604800),
        Math.floor(left / 86400),
        Math.floor(left / 3600),
        Math.floor(left / 60),
      ];
      if (weeks > 1) return [{ cliloc: 1153092, args: String(weeks) }]; // Lifespan: ~1_val~ weeks
      if (days > 1) return [{ cliloc: 1153091, args: String(days) }]; // Lifespan: ~1_val~ days
      if (hours > 1) return [{ cliloc: 1153090, args: String(hours) }]; // Lifespan: ~1_val~ hours
      if (minutes > 1) return [{ cliloc: 1153089, args: String(minutes) }]; // Lifespan: ~1_val~ minutes
      return [{ cliloc: 1072517, args: String(left) }]; // Lifespan: ~1_val~ seconds
    },
  };
}

/** A thing called by the client's words, of a look and colour, lasting so long if said. */
function named(
  key: string,
  cliloc: number,
  graphic: number,
  options: { hue?: number; lifespan?: number; more?: Partial<ItemScript> } = {},
) {
  const life = options.lifespan !== undefined ? lasting(options.lifespan) : undefined;
  const more = options.more ?? {};
  return item(key, {
    graphic,
    since: 'hs',
    ...(options.hue !== undefined ? { hue: options.hue } : {}),
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      life?.onCreate?.(thing);
      more.onCreate?.(thing);
    },
    tooltip(thing) {
      return [...(more.tooltip?.(thing) ?? []), ...(life?.tooltip?.(thing) ?? [])];
    },
  });
}

// ---- the Keys -----------------------------------------------------------------------------------

const keys = [
  named('exodus summoning alter', 1153502, 0x14f0, {
    lifespan: KEY_LIFESPAN,
    more: { onUse: (thing, by) => service(thing)?.useAltar(thing, by) },
  }),
  named('exodus summoning rite', 1153498, 0x2258, {
    hue: 1910,
    lifespan: KEY_LIFESPAN,
    more: { onUse: (thing, by) => service(thing)?.useRite(thing, by) },
  }),
  named('robeof rite', 1153510, 0x1f03, { hue: 2702, lifespan: KEY_LIFESPAN }),
  // An assassin's spike to fight with (10 to 12, two seconds).
  named('exodus sacrifical dagger', 1153500, 0x2d2d, {
    hue: 2500,
    lifespan: KEY_LIFESPAN,
    more: {
      alsoGraphics: [0x2d21],
      onUse: (thing, by) => service(thing)?.useDagger(thing, by),
      onCreate: (thing) => void thing.set('maxHits', 60),
    },
  }),
  named('exodus sacrifical gargish dagger', 1153500, 0x0902, {
    hue: 2500,
    lifespan: KEY_LIFESPAN,
    more: {
      alsoGraphics: [0x406a],
      race: 'gargoyle',
      gargoyles: true,
      onUse: (thing, by) => service(thing)?.useDagger(thing, by),
      onCreate: (thing) => void thing.set('maxHits', 60),
    },
  }),
  // What only the Keys are made of.
  named('nexus core', 1153501, 0x4b82),
  named('gold dust', 1153504, 0x4c09, { hue: 1177 }),
  named('small pieceof blackrock', 1150016, 0x0f28, { hue: 1175 }),
];

// ---- the summoning tome ----------------------------------------------------------------------

const tome = [
  named('exodus summoning tome', 1153602, 0x1c11, {
    hue: 1943,
    more: { onUse: (thing, by) => service(thing)?.useTome(thing, by) },
  }),
  // A piece of the altar beneath it.
  item('exodus tome altar piece', { name: 'altar', graphic: 0x03f7, hue: 2702, since: 'hs' }),
];

// ---- Clockwork Exodus's artifacts --------------------------------------------------------------

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue?: number };
const LASTING = 255;

function artifact(
  key: string,
  graphic: number,
  cliloc: number,
  own: Own,
  more: Partial<ItemScript> = {},
) {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue ?? 0], ...own };
  return item(key, {
    graphic,
    since: 'hs',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, made);
      // "Artifacts from The Exodus Encounter can no longer have Powder of Fortification applied" (Update 1).
      thing.set('noFortify', true);
      thing.set('hsArtifact', key);
      more.onCreate?.(thing);
    },
  });
}

const bracers: Own = {
  properties: { regenMana: 4, castRecovery: 3, mageArmour: 1, hitFireball: 35 },
  baseResists: { physical: 10, fire: 8, cold: 8, poison: 8, energy: 8 },
  durability: LASTING,
};
const leggings = (resists: readonly [number, number, number, number, number]): Own => ({
  hue: 0xa91,
  properties: { regenStam: 5, defendChance: 25, dexBonus: 5 },
  baseResists: {
    physical: resists[0],
    fire: resists[1],
    cold: resists[2],
    poison: resists[3],
    energy: resists[4],
  },
  durability: LASTING,
});
const sword: Own = {
  hue: 0xa91,
  properties: {
    strBonus: 10,
    hitChance: 25,
    swingSpeed: 35,
    damageIncrease: 100,
    hitManaDrain: 50,
  },
  durability: LASTING,
};
/** Asclepius: a fifteen point bonus to the healing skill a bandage is worked with while it is held (game/skills/bandaging.ts). */
const asclepius: Partial<ItemScript> = {
  onCreate: (thing) => void thing.set('bandageBonus', 15),
  tooltip: () => [{ cliloc: 1153525 }], // 15% Bandage Healing Bonus
};

const artifacts = [
  artifact('bracers of alchemical devastation', 0x144e, 1153523, bracers),
  artifact('gargish alchemical devastation bracers', 0x0302, 1153523, bracers),
  artifact('hygieias amulet', 0x1088, 1153524, { skillBonuses: { Alchemy: 10 } }),
  artifact('asclepius', 0x13f8, 1153526, { durability: LASTING }, asclepius),
  artifact('gargish asclepius', 0x48b8, 1153526, { durability: LASTING }, asclepius),
  artifact('clockwork leggings', 0x1411, 1153536, leggings([5, 3, 2, 3, 2])),
  artifact('gargish clockwork leggings', 0x030e, 1153536, leggings([8, 6, 5, 6, 5])),
  artifact('dupres sword', 0x13b9, 1153551, sword),
  artifact('gargish dupres sword', 0x0900, 1153551, sword),
  item('scroll of valiant commendation', {
    name: 'scroll of valiant commendation',
    graphic: 0x46ae,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1153521); // Scroll of Valiant Commendation [Replica]
      thing.set('artifact', true);
      thing.set('hsArtifact', 'scroll of valiant commendation');
    },
    onUse: (thing, by) => service(thing)?.useCommendation(thing, by),
    tooltip(thing) {
      const owner = thing.data['owner'];
      return typeof owner === 'string'
        ? [
            { cliloc: 1152706, args: owner }, // Rewarded to ~1_name~
            { cliloc: 1152707 }, // Presented for Exceptional Bravery During the Siege of Exodus City.
          ]
        : [{ cliloc: 1152708 }]; // Double click to permanently gain +5 to your maximum stats
    },
  }),
];

// ---- the fight's and the dungeon's ------------------------------------------------------------

const others = [
  item('death vortex', {
    name: 'a death vortex',
    graphic: 0x3789,
    hue: 2070,
    since: 'hs',
    passing: true,
    onStep: (thing, who) => service(thing)?.vortex(thing, who),
  }),
  // A supply cache, hidden until someone keen finds it, locked and trapped.
  item('exodus chest', {
    graphic: 0x2df3,
    hue: 2700,
    since: 'hs',
    onCreate: (thing) => void thing.set('lockable', true),
  }),
];

// ---- the Nexus ---------------------------------------------------------------------------------

const nexus = [
  named('mechanical component', 1153865, 0x2dd7, {
    hue: 2500,
    lifespan: COMPONENT_LIFESPAN,
    more: {
      onUse: (thing, by) => service(thing)?.useComponent(thing, by),
      // Blessed, as every thing that lasts only so long is, but the keys and the punch card.
      onCreate: (thing) => void thing.set('blessed', true),
    },
  }),
  named('exotic toolkit', 1153866, 0x1eb9, {
    hue: 2500,
    lifespan: TOOLKIT_LIFESPAN,
    more: {
      onUse: (thing, by) => service(thing)?.useToolkit(thing, by),
      onCreate: (thing) => void thing.set('blessed', true),
    },
  }),
  named('exodus nexus', 1152442, 19326, {
    more: { onUse: (thing, by) => service(thing)?.useNexus(thing, by) },
  }),
  named('punch card', 1153867, 0x0ff4, { lifespan: PUNCH_CARD_LIFESPAN }),
  named('keypunch reader', 1153868, 0x280d, {
    hue: 2500,
    more: {
      onReceive: (thing: Thing, given: Thing, by: Being) =>
        service(thing)?.feedReader(thing, given, by),
    },
  }),
];

export default [...keys, ...tome, ...artifacts, ...others, ...nexus];
