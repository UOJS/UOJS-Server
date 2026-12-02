/**
 * Effects for scripts: import from here, `'../_fx/index.ts'` from a domain's
 * folder, or `@uojs/server/fx` from a shard's own scripts.
 *
 * - shapes.ts: where an effect's tiles lie, step by step (`burst`, `ring`,
 *   `disc`, `line`, `cone`, `square`, `star`, `spiral`, `scatter`, `funnel`,
 *   `pillar`, `tiles`; `reversed`, `merged`, `shifted`);
 * - fx.ts: an effect as parts in time (`pattern`, `missile`, `lightning`,
 *   `atEach`, `sequence`, `together`, `repeat`, `wait`, `offsetBy`; `look`),
 *   and `plan`, which works out every shot of one before it is sent;
 * - play.ts: `play`, which puts a plan on the ground and sends it, telling
 *   the script as each tile is reached and each missile lands, moving with
 *   whoever it is on (`follow`) or seen by some alone (`seenBy`); `aura`,
 *   an effect over and over on someone; `playingNow` and `stopPlaying`;
 * - presets.ts: effects by name, for staff, the panel and other scripts
 *   (`effectPreset`, `presetOf`, `planPreset`);
 * - library.ts: the game's own (`explosion`, `wave`, `tornado`,
 *   `firePentagram`, `fireSpiral`, `holyNova`, `frostRing`, `meteorShower`,
 *   `lightningStorm`, `firework`);
 * - more.ts: more of them (`fieldWall`, `flamePillar`, `dragonBreath`,
 *   `chainLightning`, `rainOfArrows`, `arcaneMissiles`, `earthquake`,
 *   `summoningCircle`, `shockwave`, `healingCircle`, `teleportFlash`,
 *   `bloodSpray`, `confetti`, `vortex`, `meteor`);
 * - words.ts: words written on the ground in effects (`words`);
 * - definitions.ts: an effect written as plain data (JSON), for effects
 *   made on the panel (`fromDefinition`, `checkDefinition`).
 */
export * from './shapes.ts';
export * from './fx.ts';
export * from './play.ts';
export * from './presets.ts';
export * from './library.ts';
export * from './more.ts';
export * from './words.ts';
export * from './definitions.ts';
