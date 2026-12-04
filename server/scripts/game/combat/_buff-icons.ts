import type { Being } from '@uojs/server/scripting';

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
 * only by what that era brings. The icons after them came with later eras,
 * and are not here until those eras are.
 */
export interface BuffIconKind {
  icon: number;
  title: number;
  secondary: number;
  keep?: boolean;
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
  /** Slowed to a walk by a Frenzied Whirlwind (High Seas' Publish 81, beside the pierced armour's): "You suddenly find yourself unable to run." */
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
