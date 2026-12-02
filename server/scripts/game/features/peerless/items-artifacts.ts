import { item, type Being, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * The artifacts of Mondain's Legacy's peerless bosses that are their own,
 * from that expansion on: each made on the plain thing it is and given its
 * name, colour and properties as it is made, as any artifact is
 * (game/items/_artifacts.ts). The bosses leave them in their bodies
 * (game/creatures/named/, and game/features/peerless/index.ts for the two any of
 * them may leave); the set pieces among their drops are
 * game/items/set-pieces.ts.
 *
 * - Lady Melisande's corroded hatchet: a hatchet, which hits half as hard.
 * - The Shimmering Effusion's crystalline ring.
 * - The Dread Horn's Dread Flute, an instrument of 700 uses that gets one
 *   back every fifteen minutes (game/skills/barding.ts), and Dread's
 *   Revenge, a kryss whose blows are poison.
 * - Travesty's Mark: a savage mask that raises two skills of one of fifteen
 *   pairs, drawn as it is made (Magery and Evaluating Intelligence, Animal
 *   Taming and Animal Lore, and so on).
 * - Chief Paroxysmus's Scepter, an exorcist's, whose blows are poison.
 * - From any of them: the fey leggings that anyone may wear (the named
 *   creatures' are for elves), and the crimson cincture, a half apron.
 */

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue?: number };
const LASTING = 255;

function artifact(
  key: string,
  graphic: number,
  cliloc: number,
  own: Own,
  more: Partial<ItemScript> = {},
): ReturnType<typeof item> {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue ?? 0], ...own };
  return item(key, {
    graphic,
    since: 'ml',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, made);
      thing.set('peerlessArtifact', key);
      more.onCreate?.(thing);
    },
  });
}

/** The Mark of Travesty's fifteen pairs of skills, one drawn as it is made. */
export const MARK_SKILLS: readonly (readonly [string, string])[] = [
  ['Evaluating Intelligence', 'Magery'],
  ['Animal Lore', 'Animal Taming'],
  ['Swordsmanship', 'Tactics'],
  ['Discordance', 'Musicianship'],
  ['Fencing', 'Tactics'],
  ['Chivalry', 'Resisting Spells'],
  ['Anatomy', 'Healing'],
  ['Ninjitsu', 'Stealth'],
  ['Bushido', 'Parrying'],
  ['Archery', 'Tactics'],
  ['Mace Fighting', 'Tactics'],
  ['Necromancy', 'Spirit Speak'],
  ['Stealth', 'Stealing'],
  ['Peacemaking', 'Musicianship'],
  ['Provocation', 'Musicianship'],
];

const play = (thing: Thing, by: Being): void =>
  by.engine.service<{ play(instrument: Thing, by: Being): void }>('barding')?.play(thing, by);

export const DREAD_FLUTE_USES = 700;

export default [
  artifact('melisandes corroded hatchet', 0x0f43, 1072115, {
    hue: 0x494,
    skillBonuses: { Lumberjacking: 5 },
    properties: { spellChanneling: 1, swingSpeed: 15, damageIncrease: -50, selfRepair: 4 },
  }),
  artifact('crystalline ring', 0x108a, 1075096, {
    hue: 0x480,
    skillBonuses: { Magery: 20, Focus: 20 },
    properties: { regenHits: 5, regenMana: 3, spellDamage: 20 },
  }),
  artifact(
    'dread flute',
    0x315c,
    1075089,
    { hue: 0x4f2 },
    {
      alsoGraphics: [0x315d],
      onUse: play,
      onCreate(thing) {
        thing.set('weight', 1);
        // An instrument of its own: a harp's sounds, played well and badly.
        thing.set('instrumentSounds', [0x58b, 0x58c]);
        thing.set('uses', DREAD_FLUTE_USES);
        thing.set('maxUses', DREAD_FLUTE_USES);
        thing.set('replenishMinutes', 15);
        thing.set('replenishedAt', Date.now());
      },
    },
  ),
  artifact('dreads revenge', 0x1401, 1072092, {
    hue: 0x3a,
    skillBonuses: { Fencing: 20 },
    properties: { hitPoisonArea: 30, hitChance: 15, swingSpeed: 50 },
    damageKinds: { poison: 100 },
    durability: LASTING,
  }),
  artifact(
    'mark of travesty',
    0x154b,
    1074493,
    {
      hue: 0x495,
      properties: { manaBonus: 8, regenHits: 3, selfRepair: 3 },
      baseResists: { physical: 8, fire: 5, cold: 11, poison: 20, energy: 15 },
      durability: LASTING,
    },
    {
      onCreate(thing) {
        const [one, two] = MARK_SKILLS[Math.floor(Math.random() * MARK_SKILLS.length)]!;
        thing.set('skillBonuses', { [one]: 10, [two]: 10 });
      },
    },
  ),
  artifact('scepter of the chief', 0x26bc, 1072080, {
    hue: 0x481,
    slayer: 'exorcism',
    properties: {
      regenHits: 2,
      reflectPhysical: 15,
      damageIncrease: 45,
      hitDispel: 100,
      hitLeechMana: 100,
    },
    damageKinds: { poison: 100 },
    durability: LASTING,
  }),
  artifact('human fey leggings', 0x13be, 1075041, {
    properties: { hitsBonus: 6, defendChance: 20, mageArmour: 1 },
    baseResists: { physical: 12, fire: 8, cold: 7, poison: 4, energy: 19 },
    durability: LASTING,
  }),
  artifact('crimson cincture', 0x153b, 1075043, {
    hue: 0x485,
    properties: { dexBonus: 5, hitsBonus: 10, regenHits: 2 },
  }),
];
