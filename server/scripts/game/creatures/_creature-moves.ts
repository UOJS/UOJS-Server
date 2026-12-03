import type { EraKey } from '@uojs/server/scripting';
import { METAL_AUTOMATONS } from '../features/kotl-city/_automatons.ts';

/**
 * The weapon special moves some creatures make of their own, by kind (the
 * "weapon-abilities" system, game/combat/weapon-abilities.ts, does them). A creature
 * chooses none from icons: as each of its swings begins it readies one of
 * its moves, at random, four times in ten (Miasma three times in four), and
 * the blow is that move in every way, paid for from its mana as a player's
 * is (a creature without the mana makes a plain blow). It needs no skill for
 * it, and no weapon that has it. Each from the era its creature came with.
 *
 * Age of Shadows' (the creatures of Doom and the Lost Lands): the abysmal
 * horror's Mortal Strike and Whirlwind Attack, the arcane daemon's and
 * moloch's Concussion Blow, the chaos daemon's Crushing Blow, the crystal
 * elemental's Bleed Attack, the demon knight's Crushing Blow, Double Strike
 * and Whirlwind Attack, the flesh golem's Bleed Attack, the flesh renderer's
 * Dismount and Paralyzing Blow, the gargoyle enforcer's Whirlwind Attack,
 * the gibberling's, the patchwork skeleton's and the treefellow's Dismount,
 * the impaler's Bleed Attack and Mortal Strike, the ravager's Crushing Blow
 * and Dismount, the shadow knight's Concussion Blow and Crushing Blow, the
 * wailing banshee's Mortal Strike.
 *
 * Samurai Empire's: Serado's, the yamandon's and the three yomotsu's Double
 * Strike, the deathwatch beetle's Crushing Blow, the revenant lion's and the
 * rune beetle's Bleed Attack, the ronin's Riding Swipe (eight swings in ten
 * at one who rides). (The hiryus' Dismount is their own,
 * _tokuno-creatures.ts.)
 *
 * Mondain's Legacy's: Coil's, Miasma's and Virulent's Mortal Strike, the cu
 * sidhe's, the greater dragon's and Lady Lissith's Bleed Attack, Lady
 * Marai's, Lurg's and Grim's Crushing Blow, Lady Sabrix's and Thrasher's Armor
 * Ignore, Malefic's, Meraktus's, the feral treefellow's and the tormented
 * minotaur's Dismount, Master Theophilus's, Silk's, the reptalon's and the
 * minotaurs' Paralyzing Blow, Pyre's and Rend's Bleed Attack and Paralyzing
 * Blow, the Red Death's Whirlwind Attack.
 *
 * These are the moves those creatures had in those years, before Time of
 * Legends' pet training gave many other creatures moves; where those years
 * and today differ (the crystal elemental's Bleed Attack, now a Paralyzing
 * Blow; the demon knight's Double Strike) the earlier is kept.
 *
 * Stygian Abyss's: its bosses' as the expansion's own publish names them
 * ("Special moves", 8 September 2009): Medusa's Mortal Strike, the Stygian
 * Dragon's Bladeweave and Talon Strike, the Slasher of Veils' Paralyzing
 * Blow (its Angry Fire and Mana Drain are its own abilities, not weapon
 * moves); and those of the Abyss's and Ter Mur's creatures: the sentinel
 * spider's Armor Ignore, the raptor's and the stone slith's Bleed Attack,
 * the Abyssal abomination's Mortal Strike and Whirlwind Attack, the fire
 * daemon renowned's Concussion Blow, the treefellow guardian's and the
 * skeletal lich's Dismount; the Void's: the void manifestation's and the
 * Gargish Rouser's Whirlwind Attack (the Gargish Outcast makes its thrown
 * weapon's two, game/creatures/monsters/humanoids/gargish-outcasts.ts); and the
 * rising colossus a mystic calls up, Armor Ignore and Crushing Blow.
 *
 * The Butcher's Mortal Strike and Bleed Attack, from Age of Shadows, when
 * weapon moves came.
 *
 * High Seas': Clockwork Exodus's Bleed Attack; Despise's armies (Publish
 * 78): the darkmane's and the unicorn's Armor Ignore, the hellion's and the
 * ursadane's Crushing Blow, the echidnite's and the divine guardian's
 * Concussion Blow, the birling blades' and the dendrite's Double Strike; the
 * giant turkey's Paralyzing Blow, Bleed Attack and Dismount; and
 * Paralithode's Dual Wield and Force of Nature.
 *
 * Time of Legends' (Publish 90): the Valley of Eodon's dinosaurs (the
 * allosaurus's Armor Pierce, Crushing Blow and Disarm, the anchisaur's Disarm
 * and Paralyzing Blow, the archaeosaurus's Bleed Attack and Talon Strike, the
 * dimetrosaur's Mortal Strike and Dismount, the gallusaurus's Block, the
 * saurosaurus's Concussion Blow), the Dragon Turtle's Dismount and its
 * hatchling's Bleed Attack, the wild tigers' Bleed Attack, and (Publish 92) the
 * Tyrannosaurus Rex's Armor Ignore; (Publish 94) the Kotl automatons' Paralyzing
 * Blow and Disarm, and (Publish 95) the blackrock automaton's with Armor Pierce. And Doom's rework (Publish 96: "updated
 * AIs, stats, and skills"): from it the impaler adds Armor Ignore and the
 * abysmal horror Block, and the demon knight gives up Double Strike, as
 * today's game has them (`later`). And from the pet-training publish (97) the
 * creatures it gave a move where they had none: the ballem's Crushing Blow,
 * the usagralem ballem's Double Strike, Whirlwind Attack and Crushing Blow,
 * the cave troll's Armor Ignore, the diseased blood elemental's and the frost
 * dragon's Bleed Attack, the clan scratch savage wolf's and the ice hound's
 * Paralyzing Blow, the frost mite's Cold Wind; the orc chopper's Whirlwind
 * Attack and Crushing Blow, the wight's Mortal Strike and Cold Wind, the wild
 * unicorn's Armor Ignore, the blood fox's and the leather wolf's Bleed Attack.
 *
 * A creature's own script may give it moves of its own in place of its
 * kind's (`weaponMoves` in its data): the Eodon tribesmen, the two of the
 * weapon each holds (game/features/valley-of-eodon/_tribes.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface CreatureMoves {
  readonly moves: readonly string[];
  readonly since: EraKey;
  /** How often it readies one, where not four times in ten. */
  readonly chance?: number;
  /** How often it readies one at someone riding, where that is likelier (the ronin's eight times in ten). */
  readonly riderChance?: number;
  /** The moves it has from a later era on, in place of these: Doom's bosses' from Time of Legends' rework. */
  readonly later?: { readonly since: EraKey; readonly moves: readonly string[] };
}

export const CREATURE_MOVES: Readonly<Record<string, CreatureMoves>> = {
  // Age of Shadows'.
  abysmalhorror: {
    moves: ['MortalStrike', 'WhirlwindAttack'],
    since: 'aos',
    later: { since: 'tol', moves: ['MortalStrike', 'WhirlwindAttack', 'Block'] },
  },
  arcanedaemon: { moves: ['ConcussionBlow'], since: 'aos' },
  chaosdaemon: { moves: ['CrushingBlow'], since: 'aos' },
  crystalelemental: { moves: ['BleedAttack'], since: 'aos' },
  demonknight: {
    moves: ['CrushingBlow', 'DoubleStrike', 'WhirlwindAttack'],
    since: 'aos',
    later: { since: 'tol', moves: ['CrushingBlow', 'WhirlwindAttack'] },
  },
  fleshgolem: { moves: ['BleedAttack'], since: 'aos' },
  fleshrenderer: { moves: ['Dismount', 'ParalyzingBlow'], since: 'aos' },
  gargoyleenforcer: { moves: ['WhirlwindAttack'], since: 'aos' },
  gibberling: { moves: ['Dismount'], since: 'aos' },
  impaler: {
    moves: ['BleedAttack', 'MortalStrike'],
    since: 'aos',
    later: { since: 'tol', moves: ['BleedAttack', 'MortalStrike', 'ArmorIgnore'] },
  },
  moloch: { moves: ['ConcussionBlow'], since: 'aos' },
  patchworkskeleton: { moves: ['Dismount'], since: 'aos' },
  ravager: { moves: ['CrushingBlow', 'Dismount'], since: 'aos' },
  shadowknight: { moves: ['ConcussionBlow', 'CrushingBlow'], since: 'aos' },
  treefellow: { moves: ['Dismount'], since: 'aos' },
  wailingbanshee: { moves: ['MortalStrike'], since: 'aos' },
  thebutcher: { moves: ['MortalStrike', 'BleedAttack'], since: 'aos' },
  // Samurai Empire's.
  deathwatchbeetle: { moves: ['CrushingBlow'], since: 'se' },
  revenantlion: { moves: ['BleedAttack'], since: 'se' },
  runebeetle: { moves: ['BleedAttack'], since: 'se' },
  serado: { moves: ['DoubleStrike'], since: 'se' },
  yamandon: { moves: ['DoubleStrike'], since: 'se' },
  yomotsuelder: { moves: ['DoubleStrike'], since: 'se' },
  yomotsupriest: { moves: ['DoubleStrike'], since: 'se' },
  yomotsuwarrior: { moves: ['DoubleStrike'], since: 'se' },
  // The ronin's Riding Swipe, Samurai Empire's own weapon move, readied eight times in ten at a rider.
  ronin: { moves: ['RidingSwipe'], since: 'se', riderChance: 0.8 },
  // Mondain's Legacy's.
  coil: { moves: ['MortalStrike'], since: 'ml' },
  cusidhe: { moves: ['BleedAttack'], since: 'ml' },
  feraltreefellow: { moves: ['Dismount'], since: 'ml' },
  greaterdragon: { moves: ['BleedAttack'], since: 'ml' },
  grim: { moves: ['CrushingBlow'], since: 'ml' },
  ladylissith: { moves: ['BleedAttack'], since: 'ml' },
  ladymarai: { moves: ['CrushingBlow'], since: 'ml' },
  ladysabrix: { moves: ['ArmorIgnore'], since: 'ml' },
  lurg: { moves: ['CrushingBlow'], since: 'ml' },
  malefic: { moves: ['Dismount'], since: 'ml' },
  mastertheophilus: { moves: ['ParalyzingBlow'], since: 'ml' },
  meraktus: { moves: ['Dismount'], since: 'ml' },
  miasma: { moves: ['MortalStrike'], since: 'ml', chance: 0.75 },
  minotaur: { moves: ['ParalyzingBlow'], since: 'ml' },
  minotaurcaptain: { moves: ['ParalyzingBlow'], since: 'ml' },
  minotaurscout: { moves: ['ParalyzingBlow'], since: 'ml' },
  pyre: { moves: ['BleedAttack', 'ParalyzingBlow'], since: 'ml' },
  reddeath: { moves: ['WhirlwindAttack'], since: 'ml' },
  rend: { moves: ['BleedAttack', 'ParalyzingBlow'], since: 'ml' },
  reptalon: { moves: ['ParalyzingBlow'], since: 'ml' },
  silk: { moves: ['ParalyzingBlow'], since: 'ml' },
  thrasher: { moves: ['ArmorIgnore'], since: 'ml' },
  tormentedminotaur: { moves: ['Dismount'], since: 'ml' },
  virulent: { moves: ['MortalStrike'], since: 'ml' },
  // Stygian Abyss's.
  medusa: { moves: ['MortalStrike'], since: 'sa' },
  stygiandragon: { moves: ['Bladeweave', 'TalonStrike'], since: 'sa' },
  slasherofveils: { moves: ['ParalyzingBlow'], since: 'sa' },
  sentinelspider: { moves: ['ArmorIgnore'], since: 'sa' },
  raptor: { moves: ['BleedAttack'], since: 'sa' },
  stoneslith: { moves: ['BleedAttack'], since: 'sa' },
  abyssalabomination: { moves: ['MortalStrike', 'WhirlwindAttack'], since: 'sa' },
  firedaemonrenowned: { moves: ['ConcussionBlow'], since: 'sa' },
  treefellowguardian: { moves: ['Dismount'], since: 'sa' },
  skeletallich: { moves: ['Dismount'], since: 'sa' },
  voidmanifestation: { moves: ['WhirlwindAttack'], since: 'sa' },
  gargishrouser: { moves: ['WhirlwindAttack'], since: 'sa' },
  risingcolossus: { moves: ['ArmorIgnore', 'CrushingBlow'], since: 'sa' },
  // High Seas': Clockwork Exodus's Bleed Attack (the Exodus Encounter, Publish 79).
  clockworkexodus: { moves: ['BleedAttack'], since: 'hs' },
  // Despise's armies (Publish 78), each ready with its move half the time.
  darkmane: { moves: ['ArmorIgnore'], since: 'hs', chance: 0.5 },
  despiseunicorn: { moves: ['ArmorIgnore'], since: 'hs', chance: 0.5 },
  hellion: { moves: ['CrushingBlow'], since: 'hs', chance: 0.5 },
  ursadane: { moves: ['CrushingBlow'], since: 'hs', chance: 0.5 },
  echidnite: { moves: ['ConcussionBlow'], since: 'hs', chance: 0.5 },
  divineguardian: { moves: ['ConcussionBlow'], since: 'hs', chance: 0.5 },
  birlingblades: { moves: ['DoubleStrike'], since: 'hs', chance: 0.5 },
  dendrite: { moves: ['DoubleStrike'], since: 'hs', chance: 0.5 },
  // The giant turkey, and Paralithode of Gravewater Lake, with the creature.
  giantturkey: { moves: ['ParalyzingBlow', 'BleedAttack', 'Dismount'], since: 'hs' },
  paralithode: { moves: ['DualWield', 'ForceOfNature'], since: 'hs' },
  // Time of Legends': the Valley of Eodon's (Publish 90). The allosaurus's "crushing jaws capable of
  // penetrating even the most protective of armors"; the wild tigers ready theirs half the time.
  allosaurus: { moves: ['ArmorPierce', 'CrushingBlow', 'Disarm'], since: 'tol' },
  anchisaur: { moves: ['Disarm', 'ParalyzingBlow'], since: 'tol' },
  archaeosaurus: { moves: ['BleedAttack', 'TalonStrike'], since: 'tol' },
  dimetrosaur: { moves: ['MortalStrike', 'Dismount'], since: 'tol' },
  gallusaurus: { moves: ['Block'], since: 'tol' },
  saurosaurus: { moves: ['ConcussionBlow'], since: 'tol' },
  dragonturtle: { moves: ['Dismount'], since: 'tol' },
  dragonturtlehatchling: { moves: ['BleedAttack'], since: 'tol' },
  wildtiger: { moves: ['BleedAttack'], since: 'tol', chance: 0.5 },
  // The Valley of One's Tyrannosaurus Rex (Publish 92).
  trex: { moves: ['ArmorIgnore'], since: 'tol' },
  // Shadowguard's (Publish 90): the Belfry's vile drakes, the Orchard's vile treefellows, and
  // Ozymandias, who "uses dismount".
  viledrake: { moves: ['DoubleStrike', 'TalonStrike'], since: 'tol' },
  viletreefellow: { moves: ['Dismount', 'ForceOfNature'], since: 'tol' },
  ozymandias: { moves: ['Dismount'], since: 'tol' },
  // A Spellweaving master's summoned reaper (game/skills/mastery-abilities.ts).
  summonedreaper: { moves: ['WhirlwindAttack'], since: 'tol' },
  wildwhitetiger: { moves: ['BleedAttack'], since: 'tol', chance: 0.5 },
  wildblacktiger: { moves: ['BleedAttack'], since: 'tol', chance: 0.5 },
  // The Kotl automaton of every metal (Publish 94), a third of the time; the blackrock automaton (Publish 95) "with
  // improved special moves and enhanced accuracy", Armor Pierce besides, nearly half the time.
  ...Object.fromEntries(
    ['kotlautomaton', ...METAL_AUTOMATONS.map(({ kind }) => kind.replaceAll(' ', ''))].map(
      (kind) => [kind, { moves: ['ParalyzingBlow', 'Disarm'], since: 'tol', chance: 0.33 }],
    ),
  ),
  blackrockautomaton: {
    moves: ['ParalyzingBlow', 'Disarm', 'ArmorPierce'],
    since: 'tol',
    chance: 0.45,
  },
  // Those the pet-training publish (97) gave a move of their own where they had none: the void's ballem and usagralem
  // ballem, Shame's cave troll and diseased blood elemental, the clan scratch savage wolf, and the creatures of the
  // ice: the frost dragon, the ice hound, and the frost mite with its Cold Wind.
  ballem: { moves: ['CrushingBlow'], since: 'tol' },
  usagralemballem: { moves: ['DoubleStrike', 'WhirlwindAttack', 'CrushingBlow'], since: 'tol' },
  cavetroll: { moves: ['ArmorIgnore'], since: 'tol' },
  diseasedbloodelemental: { moves: ['BleedAttack'], since: 'tol' },
  clanssw: { moves: ['ParalyzingBlow'], since: 'tol' },
  frostdragon: { moves: ['BleedAttack'], since: 'tol' },
  icehound: { moves: ['ParalyzingBlow'], since: 'tol' },
  frostmite: { moves: ['ColdWind'], since: 'tol' },
  // And from the same publish, older creatures and the newest of the wild.
  orcchopper: { moves: ['WhirlwindAttack', 'CrushingBlow'], since: 'tol' },
  wight: { moves: ['MortalStrike', 'ColdWind'], since: 'tol' },
  unicorn: { moves: ['ArmorIgnore'], since: 'tol' },
  bloodfox: { moves: ['BleedAttack'], since: 'tol' },
  leatherwolf: { moves: ['BleedAttack'], since: 'tol' },
  // The Treasures of the Sorcerer's Dungeon's leaders (Publish 98): the Jack in the Box's Armor Ignore and Bleed
  // Attack, the Abominable Snowman's Concussion Blow and Crushing Blow.
  jackinthebox: { moves: ['ArmorIgnore', 'BleedAttack'], since: 'tol' },
  abominablesnowman: { moves: ['ConcussionBlow', 'CrushingBlow'], since: 'tol' },
  // The Treasures of Khaldun's Blood (Endless Journey, Publish 101): Bleed Attack.
  khaldunblood: { moves: ['BleedAttack'], since: 'ej' },
};

/** How often a creature with moves readies one as a swing begins. */
export const CREATURE_MOVE_CHANCE = 0.4;
