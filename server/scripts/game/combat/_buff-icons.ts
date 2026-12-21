import type { Being, EraKey } from '@uojs/server/scripting';

/**
 * The buff and debuff icons of Mondain's Legacy: the little pictures the
 * client draws by its status bar for what is on a player for now, each with
 * a title and a description in the client's own words, and for most a count
 * of the seconds left. Not a script itself (it begins with an underscore);
 * the buff-icons system shows them, and what causes each effect asks it to.
 *
 * Each is known here by a name. `icon` is the client's number for it,
 * `title` and `secondary` the client's words by number, and `keep` says it
 * stays through its owner's death, as the effect does.
 *
 * Stygian Abyss's follow Mondain's Legacy's: its six (0x419 to 0x41E), and
 * the bard masteries' six of Publish 66 (0x41F to 0x424); they are shown
 * only by what that era brings. Those of later eras say `since`: High
 * Seas' Publish 71 gave Healing, the Hit Lower debuffs and Consecrate
 * Weapon theirs, and its Publish 80 most of the rest (the forms, the
 * Bushido moves, the creatures' debuffs, criminal and heat of battle); an
 * effect older than its icon shows none before that era.
 */
export interface BuffIconKind {
  icon: number;
  title: number;
  secondary: number;
  keep?: boolean;
  /** The era the icon came with, where later than Mondain's Legacy: shown from it only. */
  since?: EraKey;
}

export const BUFF_ICONS = {
  /** Knocked off a mount, or getting breath back after knocking another off: no riding for a while. */
  'dismount prevention': { icon: 0x3e9, title: 1075635, secondary: 1075636 },
  /** Disarmed: no weapon taken up for a while. */
  'no rearm': { icon: 0x3ea, title: 1075637, secondary: 1075638 },
  'night sight': { icon: 0x3ed, title: 1075643, secondary: 1075644 },
  /** A ninja's Death Strike, waiting to land: its bonus. */
  'death strike': { icon: 0x3ee, title: 1075645, secondary: 1075646 },
  'evil omen': { icon: 0x3ef, title: 1075647, secondary: 1075648 },
  /** Honourable combat begun against an opponent, shown to the one honouring. */
  honored: { icon: 0x3f0, title: 1075649, secondary: 1075650 },
  /** Perfection achieved against an honoured opponent: its bonus, and who. */
  'achieve perfection': { icon: 0x3f1, title: 1075651, secondary: 1075652 },
  'divine fury': { icon: 0x3f2, title: 1060589, secondary: 1075634 },
  /** Enemy of One: the bonus against the kind chosen. */
  'enemy of one': { icon: 0x3f3, title: 1075653, secondary: 1075654 },
  /** Hidden; moving quietly, it is titled Stealth. */
  hiding: { icon: 0x3f4, title: 1075655, secondary: 1075656 },
  'active meditation': { icon: 0x3f5, title: 1075657, secondary: 1075658 },
  /** Blood Oath on the caster: whom they are bound to. */
  'blood oath caster': { icon: 0x3f6, title: 1075659, secondary: 1075660 },
  /** Blood Oath on its target: who bound them. */
  'blood oath curse': { icon: 0x3f7, title: 1075661, secondary: 1075662 },
  'corpse skin': { icon: 0x3f8, title: 1075663, secondary: 1075664 },
  'mind rot': { icon: 0x3f9, title: 1075665, secondary: 1075666 },
  'pain spike': { icon: 0x3fa, title: 1075667, secondary: 1075668 },
  strangle: { icon: 0x3fb, title: 1075794, secondary: 1075795 },
  'gift of renewal': { icon: 0x3fc, title: 1031602, secondary: 1075797 },
  'attune weapon': { icon: 0x3fd, title: 1075798, secondary: 1075799 },
  thunderstorm: { icon: 0x3fe, title: 1075800, secondary: 1075801 },
  'essence of wind': { icon: 0x3ff, title: 1075802, secondary: 1075803 },
  'ethereal voyage': { icon: 0x400, title: 1031613, secondary: 1075805 },
  /** Gift of Life is there to bring them back from death, so it stays through it. */
  'gift of life': { icon: 0x401, title: 1031615, secondary: 1075807, keep: true },
  'arcane empowerment': { icon: 0x402, title: 1031616, secondary: 1075808 },
  'mortal strike': { icon: 0x403, title: 1075810, secondary: 1075811 },
  /** The protective spells from Age of Shadows on are on until cast again, and stay on through death. */
  'reactive armor': { icon: 0x404, title: 1075812, secondary: 1075813, keep: true },
  protection: { icon: 0x405, title: 1075814, secondary: 1075815, keep: true },
  'arch protection': { icon: 0x406, title: 1075816, secondary: 1075815, keep: true },
  'magic reflection': { icon: 0x407, title: 1075817, secondary: 1075818, keep: true },
  incognito: { icon: 0x408, title: 1075819, secondary: 1075820 },
  /** A disguise kit's. */
  disguised: { icon: 0x409, title: 1075821, secondary: 1075820 },
  /** A ninja's animal form: "a"/"an", and what. */
  'animal form': { icon: 0x40a, title: 1060612, secondary: 1075823 },
  /** Polymorph: the client's words for "a"/"an" and for the form, by number. */
  polymorph: { icon: 0x40b, title: 1075824, secondary: 1075823 },
  invisibility: { icon: 0x40c, title: 1075825, secondary: 1075826 },
  paralyze: { icon: 0x40d, title: 1075827, secondary: 1075828 },
  /** Poisoned: harm each time, and how many seconds apart. */
  poison: { icon: 0x40e, title: 1017383, secondary: 1075633 },
  bleed: { icon: 0x40f, title: 1075829, secondary: 1075830 },
  clumsy: { icon: 0x410, title: 1075831, secondary: 1075832 },
  'feeble mind': { icon: 0x411, title: 1075833, secondary: 1075834 },
  weaken: { icon: 0x412, title: 1075837, secondary: 1075838 },
  curse: { icon: 0x413, title: 1075835, secondary: 1075836 },
  'mass curse': { icon: 0x414, title: 1075839, secondary: 1075840 },
  agility: { icon: 0x415, title: 1075841, secondary: 1075842 },
  cunning: { icon: 0x416, title: 1075843, secondary: 1075844 },
  strength: { icon: 0x417, title: 1075845, secondary: 1075846 },
  bless: { icon: 0x418, title: 1075847, secondary: 1075848 },
  // Stygian Abyss's: Mysticism's Sleep, Stone Form, Spell Plague and Mass Sleep, a gargoyle's Berserk, and flight.
  sleep: { icon: 0x419, title: 1080139, secondary: 1080140 },
  'stone form': { icon: 0x41a, title: 1080145, secondary: 1080146 },
  'spell plague': { icon: 0x41b, title: 1031690, secondary: 1080167 },
  /** A gargoyle below half health: the weapon and spell damage it adds. */
  berserk: { icon: 0x41c, title: 1080449, secondary: 1115021 },
  'mass sleep': { icon: 0x41d, title: 1080139, secondary: 1080140 },
  /** A gargoyle in the air. */
  fly: { icon: 0x41e, title: 1112193, secondary: 1112567 },
  // The bard masteries' (Publish 66): the four songs on a bard's party, and the two on a bard's foe.
  /** Inspire: hit chance, spell damage, weapon damage and all damage more, in per cent. */
  inspire: { icon: 0x41f, title: 1115683, secondary: 1151951 },
  /** Invigorate: hit points, and strength, dexterity and intelligence, more. */
  invigorate: { icon: 0x420, title: 1115613, secondary: 1115730 },
  /** Resilience: hit point, stamina and mana regeneration. */
  resilience: { icon: 0x421, title: 1115614, secondary: 1115731 },
  /** Perseverance: defence chance, damage taken less, casting focus. */
  perseverance: { icon: 0x422, title: 1115615, secondary: 1115732 },
  /** Tribulation, on its target: hit chance and spell damage less, and the chance of a burst. */
  tribulation: { icon: 0x423, title: 1115740, secondary: 1115742 },
  /** Despair, on its target: strength less, and the harm each tick. */
  despair: { icon: 0x424, title: 1115741, secondary: 1115743 },
  // High Seas': a fish pie eaten (game/skills/sea-fishing.ts), described by the pie's own words.
  'fish pie': { icon: 0x426, title: 1116340, secondary: 1116340 },
  // High Seas' weapon moves, as its Publishes 71 and 81 reworked them (weapon-abilities.ts).
  /** Dual Wield: the chance of a second blow, in per cent. */
  'dual wield': { icon: 0x429, title: 1151294, secondary: 1151293 },
  /** Block: defence chance more, spell harm and blows less, and the blocker's own hit chance and harm less. */
  block: { icon: 0x42a, title: 1151291, secondary: 1151292 },
  // High Seas' Publish 71: the icons on a bard of the songs they sing on a foe (skills/masteries.ts).
  /** Despair, on the bard: the foe's strength less, and the harm each tick. */
  'despair caster': { icon: 0x42c, title: 1115741, secondary: 1115743 },
  /** Tribulation, on the bard: the foe, the harm of a burst, and its chance. */
  'tribulation caster': { icon: 0x433, title: 1115740, secondary: 1151388 },
  /** A Force Arrow's daze, on the one struck: how much less they defend. */
  'force arrow': { icon: 0x434, title: 1151285, secondary: 1151286 },
  /** A Feint, on the one feinting: against whom, and how much less of their harm. */
  feint: { icon: 0x437, title: 1151308, secondary: 1151307 },
  /** A Psychic Attack, on the one struck: spell harm less and mana cost more. */
  'psychic attack': { icon: 0x439, title: 1151296, secondary: 1151297 },
  /** An orange petal eaten: no poison stronger than regular takes hold for five minutes (game/features/plants/index.ts). */
  'orange petals': { icon: 0x44a, title: 1153785, secondary: 1153814 },
  /** Armour pierced: how much more harm it lets through. */
  'armor pierce': { icon: 0x461, title: 1028860, secondary: 1154367 },
  /** Slowed to a walk by a Frenzied Whirlwind (High Seas' Publish 81, beside the pierced armour's): "You suddenly find yourself unable to run." A Splintering Weapon's strike shows it too, titled 1154670. */
  slowed: { icon: 0x462, title: 1153804, secondary: 1152144 },
  // Time of Legends' (Publish 90): the Humility Hunt's lowered resistances, a Spirituality shield, and a pet embraced with Humility.
  'humility hunt': { icon: 0x467, title: 1025327, secondary: 1155806 },
  spirituality: { icon: 0x468, title: 1155824, secondary: 1155825 },
  humility: { icon: 0x469, title: 1156049, secondary: 1156050 },
  // The Dragon Turtle's bubbles (Publish 90): a resistance lowered (game/features/valley-of-eodon/_creatures.ts).
  'dragon turtle bubbles': { icon: 0x48d, title: 1156192, secondary: 1156192 },
  // Time of Legends' skill masteries (Publish 90): each ability's, and each passive's while its mastery is on (they stay through death, Publish 91).
  rampage: { icon: 0x46a, title: 1155929, secondary: 1155893 },
  stagger: { icon: 0x46b, title: 1155981, secondary: 1155982 },
  toughness: { icon: 0x46c, title: 1155985, secondary: 1155986 },
  thrust: { icon: 0x46d, title: 1155989, secondary: 1155990 },
  pierce: { icon: 0x46e, title: 1155994, secondary: 1155995 },
  /** Playing the Odds, on the archer's party. */
  'playing the odds': { icon: 0x46f, title: 1155913, secondary: 1155998 },
  'focused eye': { icon: 0x470, title: 1156003, secondary: 1156004 },
  onslaught: { icon: 0x471, title: 1156009, secondary: 1156010 },
  'elemental fury': { icon: 0x472, title: 1156018, secondary: 1156019 },
  /** On whom an Elemental Fury's pool is filling. */
  'elemental fury debuff': { icon: 0x473, title: 1155920, secondary: 1155920 },
  'called shot': { icon: 0x474, title: 1156025, secondary: 1156026 },
  knockout: { icon: 0x475, title: 1155931, secondary: 1156030, keep: true },
  /** Warrior's Gifts: hit chance, defence chance, strength and damage by the level learnt. */
  'warriors gifts': { icon: 0x476, title: 1156031, secondary: 1156032, keep: true },
  conduit: { icon: 0x477, title: 1155901, secondary: 1156053 },
  'mystic weapon': { icon: 0x479, title: 1155899, secondary: 1156055 },
  'mana shield': { icon: 0x47a, title: 1155902, secondary: 1156056 },
  'anticipate hit': { icon: 0x47b, title: 1155905, secondary: 1156057 },
  warcry: { icon: 0x47c, title: 1155906, secondary: 1156058 },
  shadow: { icon: 0x47d, title: 1155910, secondary: 1156059 },
  'white tiger form': { icon: 0x47e, title: 1155911, secondary: 1156060 },
  bodyguard: { icon: 0x47f, title: 1155924, secondary: 1156061 },
  'heightened senses': { icon: 0x480, title: 1155925, secondary: 1156062 },
  tolerance: { icon: 0x481, title: 1155926, secondary: 1156063 },
  'death ray': { icon: 0x482, title: 1155896, secondary: 1156085 },
  'death ray debuff': { icon: 0x483, title: 1155896, secondary: 1156086 },
  intuition: { icon: 0x484, title: 1155907, secondary: 1156089, keep: true },
  'enchanted summoning': { icon: 0x485, title: 1155904, secondary: 1156090, keep: true },
  'shield bash': { icon: 0x486, title: 1155923, secondary: 1156093 },
  whispering: { icon: 0x487, title: 1155932, secondary: 1156106 },
  'combat training': { icon: 0x488, title: 1155933, secondary: 1156107 },
  'injected strike debuff': { icon: 0x489, title: 1155927, secondary: 1156133 },
  'injected strike': { icon: 0x48a, title: 1155927, secondary: 1156163 },
  /** The archer's own Playing the Odds: their bow's reach is less. */
  'playing the odds debuff': { icon: 0x48c, title: 1155913, secondary: 1156091 },
  boarding: { icon: 0x48e, title: 1155934, secondary: 1156194, keep: true },
  potency: { icon: 0x48f, title: 1155928, secondary: 1156195, keep: true },
  'thrust debuff': { icon: 0x490, title: 1155989, secondary: 1156234 },
  'fists of fury': { icon: 0x491, title: 1155930, secondary: 1156256 },
  // High Seas' Publish 71: Healing and Veterinary on the healer (whom), the Hit Lower debuffs, Consecrate Weapon.
  /** Bandaging another or oneself: whom, counting down to the bandage's end. */
  healing: { icon: 0x42d, title: 1002082, secondary: 1151400, since: 'hs' },
  /** Bandaging a creature: whom. */
  veterinary: { icon: 0x44d, title: 1002167, secondary: 1151400, since: 'hs' },
  /** Struck by Hit Lower Attack: hit chance less, in per cent. */
  'hit lower attack': { icon: 0x427, title: 1151315, secondary: 1151314, since: 'hs' },
  /** Struck by Hit Lower Defense: defence chance less, in per cent. */
  'hit lower defense': { icon: 0x428, title: 1151313, secondary: 1151286, since: 'hs' },
  /** Consecrate Weapon: the chance of striking at the weakest resistance, and the damage more. */
  'consecrate weapon': { icon: 0x43a, title: 1151385, secondary: 1151386, since: 'hs' },
  /** A weapon's Focus (Weapon Focusing): the one focused on, and the damage more. */
  'weapon focusing': { icon: 0x431, title: 1151393, secondary: 1151394, since: 'hs' },
  /** The Runed Sash of Warding's ward: its kind, by the client's words. */
  warding: { icon: 0x432, title: 1151395, secondary: 1151396, since: 'hs' },
  /** The Surge Shield's surge: its kind. */
  surge: { icon: 0x436, title: 1151397, secondary: 1151398, since: 'hs' },
  /** A Talon Strike's wound, on the one struck: hit point regeneration less. */
  'talon strike': { icon: 0x438, title: 1028856, secondary: 1151309, since: 'hs' },
  // High Seas' Publish 80: the forms, the weapon spells, the Bushido moves, foods and charms.
  'grapes of wrath': { icon: 0x43b, title: 1032247, secondary: 1153762, since: 'hs' },
  'horrific beast': { icon: 0x43d, title: 1060514, secondary: 1153763, since: 'hs' },
  'lich form': { icon: 0x43e, title: 1060515, secondary: 1153767, since: 'hs' },
  'vampiric embrace': { icon: 0x43f, title: 1028812, secondary: 1153768, since: 'hs' },
  'wraith form': { icon: 0x464, title: 1060524, secondary: 1153829, since: 'hs' },
  'curse weapon': { icon: 0x440, title: 1060512, secondary: 1153780, since: 'hs' },
  'reaper form': { icon: 0x441, title: 1071034, secondary: 1153781, since: 'hs' },
  'immolating weapon': { icon: 0x442, title: 1071028, secondary: 1153782, since: 'hs' },
  /** Enchant: the description is the property's own (`secondary` given at each showing). */
  enchant: { icon: 0x443, title: 1080126, secondary: 1080126, since: 'hs' },
  /** Honorable Execution: the swing speed more for a kill (1153807), or the resistances less for a miss (1153808). */
  'honorable execution': { icon: 0x444, title: 1060595, secondary: 1153807, since: 'hs' },
  confidence: { icon: 0x445, title: 1060596, secondary: 1153809, since: 'hs' },
  evasion: { icon: 0x446, title: 1060597, secondary: 1153810, since: 'hs' },
  'counter attack': { icon: 0x447, title: 1060598, secondary: 1063266, since: 'hs' },
  'lightning strike': { icon: 0x448, title: 1060599, secondary: 1153811, since: 'hs' },
  'momentum strike': { icon: 0x449, title: 1060600, secondary: 1063268, since: 'hs' },
  /** Immune to most poisons (Vampiric Embrace, Stone Form). */
  'poison immunity': { icon: 0x44c, title: 1153785, secondary: 1153814, since: 'hs' },
  /** The Mana Phasing Orb readied: the next spell or move costs no mana. */
  'mana phase': { icon: 0x450, title: 1116158, secondary: 1153816, since: 'hs' },
  // Publish 80's debuffs of creatures' doing, and the two of the law.
  'fan dancer fire': { icon: 0x451, title: 1153787, secondary: 1153817, since: 'hs' },
  webbing: { icon: 0x453, title: 1153789, secondary: 1153825, since: 'hs' },
  'medusa stone': { icon: 0x454, title: 1153790, secondary: 1153825, since: 'hs' },
  'true fear': { icon: 0x455, title: 1153791, secondary: 1153827, since: 'hs' },
  'aura of nausea': { icon: 0x456, title: 1153792, secondary: 1153819, since: 'hs' },
  'howl of cacophony': { icon: 0x457, title: 1153793, secondary: 1153820, since: 'hs' },
  'rune beetle corruption': { icon: 0x45a, title: 1153796, secondary: 1153823, since: 'hs' },
  'bloodworm anemia': { icon: 0x45b, title: 1153797, secondary: 1153824, since: 'hs' },
  'rotworm blood disease': { icon: 0x45c, title: 1153798, secondary: 1153798, since: 'hs' },
  /** Fighting or fought: in the heat of battle, counting down. */
  'heat of battle': { icon: 0x45f, title: 1153801, secondary: 1153827, since: 'hs' },
  /** A criminal, while they are one. */
  criminal: { icon: 0x460, title: 1153802, secondary: 1153828, keep: true, since: 'hs' },
  /** The city's trade deal a loyal citizen enjoys: its kind, by the client's words. */
  'city trade deal': { icon: 0x466, title: 1154168, secondary: 1154169, keep: true, since: 'hs' },
  // Time of Legends': the Eodonian potions (by each potion's own name) and three weapon properties.
  'barrab hemolymph concentrate': { icon: 0x492, title: 1156724, secondary: 1156738, since: 'tol' },
  'jukari burn poultice': { icon: 0x493, title: 1156726, secondary: 1156739, since: 'tol' },
  'kurak ambushers essence': { icon: 0x494, title: 1156728, secondary: 1156740, since: 'tol' },
  'barako draft of might': { icon: 0x495, title: 1156729, secondary: 1156741, since: 'tol' },
  'urali trance tonic': { icon: 0x496, title: 1156734, secondary: 1156742, since: 'tol' },
  'sakkhra prophylaxis': { icon: 0x497, title: 1156732, secondary: 1156743, since: 'tol' },
  sparks: { icon: 0x498, title: 1157330, secondary: 1157361, since: 'tol' },
  swarm: { icon: 0x499, title: 1157328, secondary: 1157362, since: 'tol' },
  'bone breaker': { icon: 0x49a, title: 1157318, secondary: 1157363, since: 'tol' },
  'bone breaker immune': { icon: 0x49d, title: 1157318, secondary: 1157364, since: 'tol' },
  /** Endless Journey's (Publish 101): what of someone's is Caddellite infused, the weapon or spellbook in hand and the pet fed a treat (game/features/treasures-of-khaldun/index.ts). */
  'caddellite infused': { icon: 1186, title: 1158662, secondary: 1158677 },
  /** Endless Journey's (Publish 103): in the shape of a Mystical Polymorph Totem's costume, "You have been transformed into a ~1_NAME~." (game/features/store-items/polymorph-totem.ts). */
  'mystical polymorph totem': { icon: 1188, title: 1158780, secondary: 1158017 },
} as const satisfies Record<string, BuffIconKind>;

export type BuffKind = keyof typeof BUFF_ICONS;

/** What fills an icon's description's blanks, in order. */
export type BuffArgs = readonly (string | number)[];

/** What the buff-icons system offers the rest of the game under "buff-icons". */
export interface BuffIcons {
  /**
   * Shows a player an icon, from Mondain's Legacy on, in place of the same
   * one if it is shown: counting down `seconds` and taken away when they are
   * up, if they are said; otherwise until it is hidden. `title` and
   * `secondary` are other words of the client's for it, where one icon
   * stands for more than one thing (moving quietly is the hiding icon,
   * titled Stealth). Nothing for a creature, or before Mondain's Legacy.
   */
  show(
    who: Being,
    kind: BuffKind,
    options?: { seconds?: number; args?: BuffArgs; title?: number; secondary?: number },
  ): void;
  /** Takes an icon away. Nothing if it is not shown. */
  hide(who: Being, ...kinds: BuffKind[]): void;
  /** Whether an icon is shown to them. */
  shown(who: Being, kind: BuffKind): boolean;
  /** An icon's name here, by the client's number for it. */
  nameOf(icon: number): BuffKind | undefined;
}

/** The buff-icons system, if it is running: ask each time, as with `use`. */
export const buffIcons = (who: Being): BuffIcons | undefined =>
  who.engine.service<BuffIcons>('buff-icons');

/**
 * Takes icons away without the buff-icons system: for what ends an effect
 * while the scripts are being read again, before that system is running.
 */
export function hideBuffs(who: Being, ...kinds: BuffKind[]): void {
  for (const kind of kinds) who.hideBuff(BUFF_ICONS[kind].icon);
}
