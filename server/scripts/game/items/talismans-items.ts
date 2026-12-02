import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import type { Talismans } from './talismans.ts';
import { ML_ARTIFACT, dressMlArtifact } from '../features/ml-dungeons/_artifacts.ts';
import { TALISMAN_GRAPHICS } from './_talismans.ts';

/**
 * Talismans, from Mondain's Legacy on (game/items/talismans.ts says what
 * they do). Every thing of a talisman's four looks is one; made by its name,
 * "talisman" is a random one, as loot and rewards make them. Besides, the
 * talismans that are things of their own: the Bloodwood Spirit and the Totem
 * of the Void, two of the minor artifacts (game/features/ml-dungeons/_artifacts.ts), the Friends
 * of the Library's membership token, and the seven the library's sections
 * give.
 */

const talismans = (thing: Thing): Talismans | undefined =>
  thing.engine.service<Talismans>('talismans');

/** What every talisman does, asked of the talismans system. */
const hooks: Pick<ItemScript, 'onUse' | 'onEquip' | 'onUnequip' | 'onLook' | 'tooltip'> = {
  onUse: (thing, by) => talismans(thing)?.use(thing, by),
  onEquip: (thing, by) => talismans(thing)?.put(thing, by),
  onUnequip: (thing, by) => talismans(thing)?.takenOff(thing, by),
  onLook: (thing) => talismans(thing)?.look(thing),
  tooltip: (thing) => talismans(thing)?.tooltip(thing) ?? [],
};

/** A talisman that is a thing of its own: its colour and properties, and what it does as a talisman. */
const own = (key: string, graphic: number, hue: number, cliloc: number): ItemScript => ({
  graphic,
  since: 'ml',
  ...hooks,
  onCreate(thing) {
    const artifact = ML_ARTIFACT.get(key);
    if (artifact) dressMlArtifact(thing, artifact);
    else {
      thing.set('cliloc', cliloc);
      thing.setHue(hue);
    }
    talismans(thing)?.dress(thing, key);
  },
});

/**
 * The Britain Library's seven, rewards of its sections (game/features/collections/index.ts):
 * each with its name, look, properties and skills, and what
 * it does as a talisman (_talismans.ts's `ownTalisman`).
 */
const library = (
  key: string,
  graphic: number,
  cliloc: number,
  properties: Record<string, number>,
  skillBonuses: Record<string, number> = {},
): ItemScript => ({
  graphic,
  since: 'ml',
  ...hooks,
  onCreate(thing) {
    thing.set('cliloc', cliloc);
    thing.set('artifact', true);
    if (Object.keys(properties).length > 0) thing.set('properties', { ...properties });
    if (Object.keys(skillBonuses).length > 0) thing.set('skillBonuses', { ...skillBonuses });
    talismans(thing)?.dress(thing, key);
  },
});
const LIBRARY_TALISMANS = [
  item(
    'treatise on alchemy talisman',
    library('treatise on alchemy talisman', 0x2f58, 1073353, { enhancePotions: 15 }, { Magery: 5 }),
  ),
  item(
    'primer on arms talisman',
    library('primer on arms talisman', 0x2f59, 1073354, {
      strBonus: 1,
      regenHits: 2,
      damageIncrease: 20,
    }),
  ),
  item(
    'my book talisman',
    library('my book talisman', 0x2f5a, 1073355, { intBonus: 5, manaBonus: 2 }),
  ),
  item(
    'talking to wisps talisman',
    library(
      'talking to wisps talisman',
      0x2f5b,
      1073356,
      {},
      { 'Spirit Speak': 3, 'Evaluating Intelligence': 5 },
    ),
  ),
  item(
    'grammar of orchish talisman',
    library(
      'grammar of orchish talisman',
      0x2f59,
      1073358,
      {},
      { 'Resisting Spells': 5, Anatomy: 7 },
    ),
  ),
  // Its own name is the client's 1074892, though the library's window calls it by 1073359.
  item(
    'birds of britannia talisman',
    library(
      'birds of britannia talisman',
      0x2f5a,
      1074892,
      {},
      { 'Animal Taming': 5, 'Animal Lore': 5 },
    ),
  ),
  item(
    'life of a traveling minstrel talisman',
    library(
      'life of a traveling minstrel talisman',
      0x2f5a,
      1073360,
      {},
      { Provocation: 5, Musicianship: 5 },
    ),
  ),
];

export default [
  ...LIBRARY_TALISMANS,
  item('talisman', {
    graphic: TALISMAN_GRAPHICS[0],
    alsoGraphics: TALISMAN_GRAPHICS.slice(1),
    everyOne: true,
    since: 'ml',
    ...hooks,
    onCreate(thing) {
      if (thing.data['talisman'] === undefined) talismans(thing)?.dress(thing);
    },
  }),
  item('bloodwood spirit', own('bloodwood spirit', 0x2f5a, 0x27, 1075034)),
  item('totem of the void', own('totem of the void', 0x2f5b, 0x2d0, 1075035)),
  item('friend of the library token', own('friend of the library token', 0x2f58, 0x28a, 1073136)),
  // Stygian Abyss's Conjurer's Trinket, a slayer of the undead. (The Talisman of Goblin Slaying, a slayer of
  // goblins, is the reward of a quest: game/quests/sa-by-hand.ts.)
  item('conjurers trinket', {
    ...own('conjurers trinket', 0x2f58, 1157, 1094800),
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', 1094800);
      thing.setHue(1157);
      thing.set('artifact', true);
      thing.set('properties', { strBonus: 1, regenHits: 2, damageIncrease: 20, hitChance: 10 });
      talismans(thing)?.dress(thing, 'conjurers trinket');
    },
  }),
];
