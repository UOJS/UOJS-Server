/**
 * Everything a script may import:
 *
 *     import { creature, item, spell, skill, system, fireBreath } from '@uojs/server/scripting';
 *
 * See api.ts for what a script is and what it is handed, and abilities.ts
 * for the abilities that come with the server.
 */
export {
  CHARACTER_GROUPS,
  client,
  creature,
  item,
  skill,
  spell,
  system,
  untilScriptsRead,
} from './api.ts';
export { art, fonts } from './metrics.ts';
export type { FontOptions, Insets, MeasuredLine } from './metrics.ts';
export type {
  CharacterBooks,
  CreatureInfo,
  Engine,
  EquipmentLabel,
  EraInfo,
  LookLabel,
  Quarrel,
  StrikeOptions,
  SystemOptions,
  TooltipLine,
  Tooltips,
} from './api.ts';
export type { EraKey } from '../world/eras.ts';
export type {
  SpawnCue,
  SpawnEntry,
  SpawnMode,
  SpawnRect,
  SpawnStage,
  SpawnerSpec,
} from '../world/spawner-spec.ts';
export { SPAWNER_LIMITS, checkSpawnerSpec, effectiveEntries } from '../world/spawner-spec.ts';
export { placesIn, spawnersNear, type SpawnerNear } from '../world/spawner-near.ts';
export type { Decoration, DecorationList } from '../world/content.ts';
/** Whether an item's graphic is a spellbook of any school (Magery, Necromancy, Chivalry, Bushido, Ninjitsu, Spellweaving, Mysticism, Masteries). */
export { isSpellbook } from '../world/spellbook.ts';
export type {
  Access,
  Adjustments,
  ApiAction,
  ApiAnswer,
  ApiCharacter,
  ApiParam,
  ApiRead,
  ApiValues,
  CharacterGroup,
  CharacterMade,
  CharacterStart,
  CharacterView,
  CharacterViewSection,
  SystemApi,
  CommandScript,
  Picked,
  RegionScript,
  Rules,
  Season,
  Shape,
  Shard,
  Store,
  SystemKind,
  SystemTools,
  SystemWork,
  Verdict,
} from './api.ts';
export type { EffectBlend, EffectPlace, EffectSpec } from './api.ts';
export type {
  Alteration,
  MapView,
  NameParts,
  Recipe,
  ResistKind,
  SettingSpec,
  SettingSpecs,
  SettingValues,
  SpellInfo,
  Stat,
  Trade,
  Weapon,
} from './api.ts';
export type {
  Canvas,
  CanvasPart,
  Casting,
  SkillKind,
  SkillScript,
  SpellKind,
  SpellScript,
  SpellTarget,
  WindowAnswer,
} from './api.ts';
export type {
  Ability,
  Being,
  Creature,
  CreatureHooks,
  CreatureKind,
  CreatureScript,
  ItemHooks,
  ItemKind,
  ItemScript,
  Dice,
  Loot,
  Spot,
  Thing,
  Travel,
  WeaponNumbers,
  ResistNumbers,
} from './api.ts';
export {
  blink,
  castsSpells,
  deathBurst,
  enrage,
  fireBreath,
  manaDrain,
  poisonBite,
  regenerate,
  stomp,
  summon,
} from './abilities.ts';
export { LOOT_PACKS, lootPack } from './loot.ts';
