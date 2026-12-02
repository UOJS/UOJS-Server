import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Locks } from '../items/locks.ts';
import type { PuzzleChests } from '../items/puzzle-chests.ts';

/**
 * The fittings of the world's decoration (game/world/decoration.ts) that
 * are more than their look:
 *
 * - A sign or a fixture named in the client's own words (LocalizedSign and
 *   LocalizedStatic): called by its number, in every era.
 * - A keyword teleporter (KeywordTeleporter), unseen: speaking its word
 *   within its reach takes the speaker where it leads (the Skara Brae ferry's
 *   "cross", the shrine of Spirituality's "om om om", the Lost Lands'
 *   "recdu" and "recsu").
 * - A skill teleporter (SkillTeleporter), unseen: stepping onto it takes
 *   someone with enough of a skill where it leads (Wind's gate, which asks
 *   for 71.5 Magery); anyone else is told so.
 * - A warning (WarningItem) speaks over itself when a player comes within
 *   its reach; a hint (HintItem) says its warning to that player alone, and
 *   its hint to whoever uses it.
 * - The Deceit brazier (DeceitBrazier): used, it calls up a creature from
 *   among dozens, then cools for fifteen minutes. The world's decoration
 *   does not place it; staff do, with "[add deceit brazier".
 *
 * - A Khaldun puzzle chest (MetalGoldenPuzzleChest, StrongBoxPuzzle): used
 *   while locked, its puzzle; what it does is the "puzzle-chests" system's.
 *   One staff add ("[add puzzle chest") is filled, locked and given its
 *   puzzle as the decoration's are.
 * - A Malas mark container (MarkContainer), a pouch or a heap of bones: it
 *   takes nothing but recall runes, each marked, as it goes in, for the
 *   hidden place it leads to ("strange location"); one that locks itself
 *   locks again five minutes after it is opened.
 * - A serpent pillar (SerpentPillar): a ship within ten tiles whose crew
 *   says its word is carried to the far sea it leads to; the boats system's.
 * - From Stygian Abyss on: a resurrection gate (ResGate), which offers a
 *   ghost who steps into it life, as a shrine does; a moongate that leads
 *   always to one place (Moongate, the Tomb of Kings' gate to the Abyss);
 *   the Underworld's way into the Abyss (UnderworldTele), unseen, which takes
 *   only one who has done the Sacred Quest (quests/sacred-quest.ts) and
 *   tells anyone else they may not enter (1077196); and the Underworld's
 *   memorial stone (MemorialStone), which offers a ghost who comes beside it
 *   or uses it life, as an ankh does.
 *
 * What each does, unless said, is the "decoration" system's.
 */
export interface DecorationFixtures {
  useHint(hint: Thing, by: Being): void;
  stepTeleporter(teleporter: Thing, by: Being): void;
  useBrazier(brazier: Thing, by: Being): void;
  stepGate(gate: Thing, by: Being): void;
  offerLife(at: Thing, ghost: Being): void;
}
const fixtures = (by: Being): DecorationFixtures | undefined =>
  by.engine.service<DecorationFixtures>('decoration');

const localized = item('localized decoration', {
  graphic: 0x0bd2,
  onLook: (thing) => ({ cliloc: thing.label }),
});

const keywordTeleporter = item('keyword teleporter', { name: 'a teleporter', graphic: 0x1bc3 });
const skillTeleporter = item('skill teleporter', {
  name: 'a teleporter',
  graphic: 0x1bc3,
  onStep: (thing, by) => fixtures(by)?.stepTeleporter(thing, by),
});

const warning = item('warning item', { graphic: 0x12d9 });
const hint = item('hint item', {
  graphic: 0x0c2c,
  onUse: (thing, by) => fixtures(by)?.useHint(thing, by),
});

const brazier = item('deceit brazier', {
  graphic: 0x0e31,
  onLook: () => ({ cliloc: 1023633 }), // Brazier
  onUse: (thing, by) => fixtures(by)?.useBrazier(thing, by),
  // Put down by staff, it stays where it is put.
  onDrop(thing, by) {
    if (by.isStaff) thing.setFixed(true);
  },
});

const puzzleChest = item('puzzle chest', {
  graphic: 0x0e41,
  alsoGraphics: [0x0e40, 0x0e80, 0x09a8, 0x0e7c],
  onCreate: (chest) => chest.engine.service<PuzzleChests>('puzzle-chests')?.adopt(chest),
  onUse: (chest, by) => by.engine.service<PuzzleChests>('puzzle-chests')?.use(chest, by),
  onLook: (chest) =>
    chest.engine.service<Locks>('locks')?.isLocked(chest) ? `${chest.name} (locked)` : undefined,
});

const markContainer = item('mark container', {
  graphic: 0x0e79,
  alsoGraphics: [0x0eca],
  onUse(container, by) {
    const locks = by.engine.service<Locks>('locks');
    if (locks) locks.open(container, by);
    else by.lookIn(container);
  },
  onLook: (container) =>
    container.engine.service<Locks>('locks')?.isLocked(container)
      ? `${container.name} (locked)`
      : undefined,
});

const serpentPillar = item('serpent pillar', { graphic: 0x233f });

const resurrectionGate = item('resurrection gate', {
  name: 'a resurrection gate',
  graphic: 0x0f6c,
  hue: 0x2d1,
  ghosts: true,
  since: 'sa',
  onStep: (thing, by) => fixtures(by)?.offerLife(thing, by),
});
const fixedGate = item('fixed moongate', {
  name: 'a moongate',
  graphic: 0x0f6c,
  since: 'sa',
  onStep: (thing, by) => fixtures(by)?.stepGate(thing, by),
});
const abyssTeleporter = item('abyss teleporter', {
  name: 'a teleporter',
  graphic: 0x1bc3,
  since: 'sa',
  onStep: (thing, by) => fixtures(by)?.stepTeleporter(thing, by),
});
const memorialStone = item('memorial stone', {
  graphic: 0x117f,
  ghosts: true,
  since: 'sa',
  onLook: () => ({ cliloc: 1071563 }), // Memorial Stone
  onUse: (thing, by) => fixtures(by)?.offerLife(thing, by),
});

export default [
  localized,
  keywordTeleporter,
  skillTeleporter,
  warning,
  hint,
  brazier,
  puzzleChest,
  markContainer,
  serpentPillar,
  resurrectionGate,
  fixedGate,
  abyssTeleporter,
  memorialStone,
];
