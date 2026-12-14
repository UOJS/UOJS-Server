import { client, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * What a new character starts with, in every era.
 *
 * Everyone: a pack holding a book to write in, 1,000 gold, a candle and a
 * dagger (a gargish dagger for a gargoyle).
 *
 * Dressed, unless their profession dresses them: a human in a shirt, a fancy
 * shirt or a doublet, of the hue they chose; a woman in a skirt or a kilt, a
 * man in long or short trousers, of the hue they chose; and shoes of a
 * yellow hue. An elf in an elven shirt, trousers and boots; a gargoyle in a
 * gargish cloth chest and kilt.
 *
 * Then for each skill they start with, in the order they chose them, what
 * goes with it: a smith's tongs, two pickaxes, fifty ingots and an apron; a
 * mage's bag of fifty of each reagent, a scroll of each of the first three
 * circles, a book of eighteen spells in hand, a wizard's hat and a blue robe;
 * an archer's bow and twenty-five arrows; a fencer's kryss; a swordsman's
 * katana; and so on for every skill (SKILL_KITS). What goes in a hand goes
 * there if the hand is free, as the game's hands allow (one weapon at a time,
 * a two-handed one with nothing in the other hand), and in the pack if not.
 *
 * The professions dress for themselves, and their skills give nothing more:
 * - a warrior (1) has a leather tunic besides what their skills give;
 * - a necromancer (4, from Age of Shadows): a bone helm, a bone harvester,
 *   leather tunic, sleeves, gloves, gorget and leggings and a skirt, all of
 *   the necromancers' hue, sandals, a bag of fifty of each of their
 *   reagents, and their book holding Animate Dead, Evil Omen, Pain Spike,
 *   Summon Familiar and Wraith Form;
 * - a paladin (5, from Age of Shadows): a broadsword, a helmet, a plate
 *   gorget, ringmail sleeves, tunic and leggings, thigh boots, a cloak and a
 *   body sash, and the Book of Chivalry with all ten of its abilities;
 * - a samurai (6, from Samurai Empire): a hakama shita, a hakama and samurai
 *   tabi (all of hue 0x2C3), a tattsuke hakama (0x22D), a leather jingasa
 *   and a bokuto in hand, scissors, fifty bandages and a Book of Bushido;
 * - a ninja (7, from Samurai Empire): a kasa, a tattsuke hakama of one of
 *   seven hues, a hakama shita and ninja tabi (0x2C3), a tekagi in hand, a
 *   smoke bomb and a Book of Ninjitsu.
 * Each has the elves' and the gargoyles' own of these in their eras.
 *
 * Before Age of Shadows what a new character is given is newbied: it stays
 * with them when they die, as a blessed thing does. Only what does not pile
 * up is: gold, reagents, bandages and the like would make whatever is piled
 * on them newbied too. From Age of Shadows on, only the spellbooks are
 * blessed.
 *
 * And where they start: before Age of Shadows a young player in Haven (Publish 5 offered
 * them the tutorial or Haven; the tutorial is gone), the rest in the city chosen. From Age of Shadows on: a necromancer in Umbra, at
 * Mardoth's Tower on Malas; a paladin in Haven, by Uzeraan's Mansion; a
 * samurai at Haochi's grounds and a ninja at Emino's residence, by the dojos
 * of Malas, from Samurai Empire on; and a young player (game/social/young.ts) in Haven,
 * whatever city they chose; the rest in the city chosen. (Publish 17 has
 * every new character start in Haven or Umbra, but Publish 29 moved Britain's
 * starting inn, and the reference servers keep the city chosen: so do we.)
 * From Mondain's Legacy (Publish 44, 30 April 2007) everyone starts in New
 * Haven, whatever they chose, the professions too; but a gargoyle, in the
 * Royal City where Ter Mur is open (Publish 61). From High Seas (Publish 70,
 * 31 March 2011) everyone begins where they choose, the young too, New Haven
 * being only the city offered first.
 *
 * The profession chosen (0 advanced, 1 warrior, 2 magician, 3 blacksmith,
 * 4 necromancer, 5 paladin, 6 samurai, 7 ninja) is kept with the character
 * as `profession`.
 */

/** Where on the body, in the client's numbers: what a piece is worn on where the client's data does not say. */
const L = {
  oneHanded: 1,
  twoHanded: 2,
  shoes: 3,
  pants: 4,
  shirt: 5,
  helm: 6,
  gloves: 7,
  neck: 10,
  waist: 12,
  innerTorso: 13,
  middleTorso: 17,
  arms: 19,
  cloak: 20,
  outerTorso: 22,
  outerLegs: 23,
} as const;

type Race = 'human' | 'elf' | 'gargoyle';

/** The professions. */
const WARRIOR = 1;
const NECROMANCER = 4;
const PALADIN = 5;
const SAMURAI = 6;
const NINJA = 7;

const NECRO_HUE = 0x2c3;
const UMBRA = { map: 3, x: 2114, y: 1301, z: -50 };
const HAVEN_PALADIN = { map: 1, x: 3578, y: 2589, z: 0 };
/** Haven by Uzeraan's Mansion, to Mondain's Legacy; New Haven at its bank from it (as the start cities have them). */
const HAVEN = { map: 1, x: 3618, y: 2591, z: 0 };
const NEW_HAVEN = { map: 1, x: 3503, y: 2574, z: 14 };
/** Where samurai and ninja begin, on Malas: Haochi's grounds and Emino's residence, by the dojos. */
const SAMURAI_START = { map: 3, x: 368, y: 780, z: -1 };
const NINJA_START = { map: 3, x: 414, y: 823, z: -1 };
/** Ter Mur, where the core puts a gargoyle in the Royal City. */
const TER_MUR = 5;

const REAGENTS = [
  'black pearl',
  'bloodmoss',
  'garlic',
  'ginseng',
  'mandrake root',
  'nightshade',
  'sulfurous ash',
  'spiders silk',
];
const NECRO_REAGENTS = ['bat wing', 'daemon blood', 'pig iron', 'nox crystal', 'grave dust'];
/** The mage's book: Heal, Magic Arrow, Night Sight, Cure, Harm, Strength, Fireball, Poison, Teleport, Fire Field, Greater Heal and Lightning, and more of the first three circles. */
const MAGE_BOOK_SPELLS = 0x382a8c38n;
/** The necromancer's book: Animate Dead, Evil Omen, Pain Spike, Summon Familiar and Wraith Form. */
const NECRO_STARTING = [101, 105, 109, 112, 116];
const CHIVALRY = [201, 202, 203, 204, 205, 206, 207, 208, 209, 210];
/** A gargoyle's wooden shield, by its graphic: it is not among the plain items named. */
const GARGISH_WOODEN_SHIELD = 0x4200;
/** The mystic's book: Nether Bolt, Healing Stone, Enchant, Eagle Strike and Stone Form. */
const MYSTIC_STARTING = [678, 679, 681, 683, 685];
/** The ninja's tattsuke hakama is of one of these. */
const NINJA_HUES = [0x1a8, 0xec, 0x99, 0x90, 0xb5, 0x336, 0x89];
/** The scrolls of the first three circles, in the book's order: a mage starts with one of each circle. */
const CIRCLE_SCROLLS = [
  [
    'clumsy',
    'create food',
    'feeblemind',
    'heal',
    'magic arrow',
    'night sight',
    'reactive armor',
    'weaken',
  ],
  ['agility', 'cunning', 'cure', 'harm', 'magic trap', 'magic untrap', 'protection', 'strength'],
  [
    'bless',
    'fireball',
    'magic lock',
    'poison',
    'telekinesis',
    'teleport',
    'unlock',
    'wall of stone',
  ],
];

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;
/** A hue from one of the game's ranges of dye: fifty-four of each. */
const pinkHue = (): number => 1201 + Math.floor(Math.random() * 54);
const blueHue = (): number => 1301 + Math.floor(Math.random() * 54);
const yellowHue = (): number => 1701 + Math.floor(Math.random() * 54);
/** A hue the client offered for a shirt or trousers, kept to those a dye tub gives. */
const dyed = (hue: number): number => Math.min(1001, Math.max(2, hue & 0x3fff));

/** The instruments a bard may start with, one at random. */
const INSTRUMENTS = [
  'drums',
  'standing harp',
  'lap harp',
  'lute',
  'tambourine',
  'tambourine tassel',
];

/** A new character being kitted out: what is given, and how. */
interface Kit {
  readonly who: Being;
  readonly race: Race;
  readonly female: boolean;
  /** Before Age of Shadows: what does not pile up is newbied. */
  readonly newbied: boolean;
  readonly atLeast: (era: 'aos' | 'se' | 'ml' | 'sa') => boolean;
  /** Into the pack. */
  pack(what: string | number, amount?: number): Thing | undefined;
  /** On them, at the layer it is worn on, or in the pack if that is taken; with `must`, not at all if it cannot be worn. */
  wear(
    what: string | number,
    layer: number,
    options?: { hue?: number; must?: boolean },
  ): Thing | undefined;
}

function kitOf(who: Being, race: Race, atLeast: Kit['atLeast']): Kit {
  const newbied = !atLeast('aos');
  const keep = (thing: Thing | undefined): Thing | undefined => {
    if (thing && newbied && !thing.stackable) thing.set('blessed', true);
    return thing;
  };
  const inHand = (layer: number): Thing | undefined =>
    who.worn().find((one) => one.layer === layer)?.thing;
  /** The game's hands: one weapon at a time, and a weapon for both hands with nothing in the other. */
  const handsAllow = (thing: Thing, layer: number): boolean => {
    if (layer === L.oneHanded) return inHand(L.twoHanded)?.arms?.weapon === undefined;
    if (layer === L.twoHanded && thing.arms?.weapon) return inHand(L.oneHanded) === undefined;
    return true;
  };
  return {
    who,
    race,
    female: who.female,
    newbied,
    atLeast,
    pack: (what, amount = 1) => keep(who.give(what, amount)),
    wear(what, layer, options = {}) {
      const thing = who.give(what);
      if (!thing) return undefined;
      if (options.hue !== undefined) thing.setHue(options.hue);
      keep(thing);
      const at = thing.wornOn ?? layer;
      if (handsAllow(thing, at) && who.putOn(thing, at)) return thing;
      if (options.must) {
        thing.remove();
        return undefined;
      }
      return thing;
    },
  };
}

/** A robe of a hue: an elf's own, a woman's or a man's, from Mondain's Legacy on. */
function robe(kit: Kit, hue: number): void {
  if (kit.race === 'elf')
    kit.wear(kit.female ? 'female elven robe' : 'male elven robe', L.outerTorso, { hue });
  else kit.wear('robe', L.outerTorso, { hue });
}

/** By race: a human's, an elf's and a gargoyle's; nothing where the race has none. */
const byRace = (kit: Kit, human?: string, elf?: string, gargoyle?: string): string | undefined =>
  kit.race === 'elf' ? elf : kit.race === 'gargoyle' ? gargoyle : human;

/** What goes with each skill a new character starts with, by the client's name for it. */
const SKILL_KITS: Readonly<Record<string, (kit: Kit) => void>> = {
  Alchemy(kit) {
    kit.pack('empty bottle', 4);
    kit.pack('mortar and pestle');
    robe(kit, pinkHue());
  },
  Anatomy(kit) {
    kit.pack(client.bandage, 3);
    robe(kit, yellowHue());
  },
  'Animal Lore'(kit) {
    const staff = byRace(kit, 'shepherds crook', 'wild staff');
    if (staff) kit.wear(staff, L.twoHanded);
    robe(kit, blueHue());
  },
  Archery(kit) {
    kit.pack('arrow', 25);
    const bow = byRace(kit, 'bow', 'elven composite longbow');
    if (bow) kit.wear(bow, L.twoHanded);
  },
  'Arms Lore'(kit) {
    const weapon = pick(
      kit.race === 'elf'
        ? ['leafblade', 'rune blade', 'diamond mace']
        : kit.race === 'gargoyle'
          ? ['blood blade', 'glass sword', 'disc mace']
          : ['kryss', 'katana', 'club'],
    );
    kit.wear(weapon, L.oneHanded);
  },
  Begging(kit) {
    const staff = byRace(kit, 'gnarled staff', 'wild staff', 'serpent stone staff');
    if (staff) kit.wear(staff, L.twoHanded);
  },
  Blacksmithy(kit) {
    kit.pack('tongs');
    kit.pack('pickaxe');
    kit.pack('pickaxe');
    kit.pack('iron ingot', 50);
    if (kit.race !== 'gargoyle') kit.wear('half apron', L.waist, { hue: yellowHue() });
  },
  Bushido(kit) {
    if (kit.race !== 'gargoyle') {
      kit.wear('hakama', L.outerLegs);
      kit.wear('kasa', L.helm);
    }
    kit.pack('book of bushido');
  },
  Fletching(kit) {
    kit.pack('board', 14);
    kit.pack('feather', 5);
    kit.pack('shaft', 5);
  },
  Camping(kit) {
    kit.pack('bedroll');
    kit.pack('kindling', 5);
  },
  Carpentry(kit) {
    kit.pack('board', 10);
    kit.pack('saw');
    if (kit.race !== 'gargoyle') kit.wear('half apron', L.waist, { hue: yellowHue() });
  },
  Cartography(kit) {
    for (let i = 0; i < 4; i++) kit.pack('blank map');
    kit.pack('sextant');
  },
  Cooking(kit) {
    kit.pack('kindling', 2);
    kit.pack('raw leg of lamb');
    kit.pack('raw chicken leg');
    kit.pack('raw fish steak');
    kit.pack('sack of flour');
    kit.pack('pitcher of water');
  },
  Chivalry(kit) {
    // From Mondain's Legacy on, anyone who starts with Chivalry has its book, not only a paladin.
    if (kit.atLeast('ml')) blessedBook(kit, 'book of chivalry', CHIVALRY);
  },
  'Detecting Hidden'(kit) {
    if (kit.race !== 'gargoyle') kit.wear('cloak', L.cloak, { hue: 0x455 });
  },
  Discordance(kit) {
    kit.pack(pick(INSTRUMENTS));
  },
  Fencing(kit) {
    const weapon = byRace(kit, 'kryss', 'leafblade', 'blood blade');
    if (weapon) kit.wear(weapon, L.oneHanded);
  },
  Fishing(kit) {
    kit.wear('fishing pole', L.oneHanded);
    const hue = yellowHue();
    if (kit.race === 'elf') kit.wear('circlet', L.helm, { hue });
    else if (kit.race === 'human') kit.wear('floppy hat', L.helm, { hue });
  },
  Healing(kit) {
    kit.pack(client.bandage, 50);
    kit.pack('scissors');
  },
  Herding(kit) {
    kit.wear(kit.race === 'elf' ? 'wild staff' : 'shepherds crook', L.twoHanded);
  },
  Hiding(kit) {
    if (kit.race !== 'gargoyle') kit.wear('cloak', L.cloak, { hue: 0x455 });
  },
  Inscription(kit) {
    kit.pack('blank scroll', 2);
    kit.pack('blue book');
  },
  'Item Identification'(kit) {
    const staff = byRace(kit, 'gnarled staff', 'wild staff', 'serpent stone staff');
    if (staff) kit.wear(staff, L.twoHanded);
  },
  Lockpicking(kit) {
    kit.pack('lockpick', 20);
  },
  Lumberjacking(kit) {
    kit.wear(kit.race === 'gargoyle' ? 'dual short axes' : 'hatchet', L.twoHanded);
  },
  'Mace Fighting'(kit) {
    const weapon = byRace(kit, 'club', 'diamond mace', 'disc mace');
    if (weapon) kit.wear(weapon, L.oneHanded);
  },
  Magery(kit) {
    const bag = kit.who.give('bag');
    for (const reagent of REAGENTS) {
      bag?.add(reagent, 50);
    }
    // One scroll of each of the first three circles, any of its eight.
    for (const circle of CIRCLE_SCROLLS) kit.pack(`${pick(circle)} scroll`);
    const book = kit.wear('spellbook', L.oneHanded);
    if (book) {
      kit.who.engine.setSpells(book, spellsOf(MAGE_BOOK_SPELLS));
      book.set('blessed', true);
    }
    if (kit.race === 'elf') kit.wear('circlet', L.helm);
    else if (kit.race === 'human') kit.wear('wizards hat', L.helm);
    robe(kit, blueHue());
  },
  Mining(kit) {
    kit.pack('pickaxe');
  },
  Musicianship(kit) {
    kit.pack(pick(INSTRUMENTS));
  },
  Necromancy(kit) {
    // From Mondain's Legacy on, anyone who starts with Necromancy has its reagents too.
    if (kit.atLeast('ml')) necroReagents(kit);
    blessedBook(kit, 'necromancer spellbook', NECRO_STARTING);
  },
  Ninjitsu(kit) {
    if (kit.race !== 'gargoyle') {
      kit.wear('hakama', L.outerLegs, { hue: NECRO_HUE });
      kit.wear('kasa', L.helm);
    }
    kit.pack('book of ninjitsu');
  },
  Parrying(kit) {
    kit.wear(kit.race === 'gargoyle' ? GARGISH_WOODEN_SHIELD : 'wooden shield', L.twoHanded);
  },
  Peacemaking(kit) {
    kit.pack(pick(INSTRUMENTS));
  },
  Poisoning(kit) {
    kit.pack('lesser poison potion');
    kit.pack('lesser poison potion');
  },
  Provocation(kit) {
    kit.pack(pick(INSTRUMENTS));
  },
  Snooping(kit) {
    kit.pack('lockpick', 20);
  },
  'Spirit Speak'(kit) {
    if (kit.race !== 'gargoyle') kit.wear('cloak', L.cloak, { hue: 0x455 });
  },
  Stealing(kit) {
    kit.pack('lockpick', 20);
  },
  Swordsmanship(kit) {
    const weapon = byRace(kit, 'katana', 'rune blade', 'glass sword');
    if (weapon) kit.wear(weapon, L.oneHanded);
  },
  Tactics(kit) {
    const weapon = byRace(kit, 'katana', 'rune blade', 'glass sword');
    if (weapon) kit.wear(weapon, L.oneHanded);
  },
  Tailoring(kit) {
    kit.pack('bolt of cloth');
    kit.pack('sewing kit');
  },
  Tinkering(kit) {
    kit.pack("tinker's tools");
    kit.pack('iron ingot', 50);
    kit.pack('axle');
    kit.pack('axle gears');
    kit.pack('springs');
    kit.pack('clock frame');
  },
  Tracking(kit) {
    if (kit.race === 'gargoyle') {
      kit.pack('skinning knife');
      return;
    }
    // Boots in place of shoes, and a skinning knife in hand.
    for (const { thing, layer } of kit.who.worn()) if (layer === L.shoes) thing.remove();
    kit.wear(kit.race === 'elf' ? 'elven boots' : 'boots', L.shoes, { hue: yellowHue() });
    kit.wear('skinning knife', L.oneHanded);
  },
  Veterinary(kit) {
    kit.pack(client.bandage, 5);
    kit.pack('scissors');
  },
  Wrestling(kit) {
    const gloves = byRace(kit, 'leather gloves', 'leaf gloves', 'gargish leather arms');
    if (gloves) kit.wear(gloves, kit.race === 'gargoyle' ? L.arms : L.gloves);
  },
  Throwing(kit) {
    if (kit.race === 'gargoyle') kit.wear('boomerang', L.twoHanded);
  },
  Mysticism(kit) {
    const book = kit.pack('mysticism book');
    if (book) kit.who.engine.setSpells(book, MYSTIC_STARTING);
  },
};

/** The spells of a 64-bit set, where bit 0 is the first spell, numbered from one. */
function spellsOf(set: bigint): number[] {
  const spells: number[] = [];
  for (let i = 0; i < 64; i++) if ((set >> BigInt(i)) & 1n) spells.push(i + 1);
  return spells;
}

function blessedBook(kit: Kit, name: string, spells: readonly number[]): void {
  const book = kit.who.give(name);
  if (!book) return;
  kit.who.engine.setSpells(book, spells);
  book.set('blessed', true);
}

function necroReagents(kit: Kit): void {
  const bag = kit.who.give('bag');
  for (const reagent of NECRO_REAGENTS) {
    const pile = bag?.add(reagent, 50);
    if (pile && kit.newbied) pile.set('blessed', true);
  }
}

/** The everyday clothes of one whose profession does not dress them. */
function clothe(kit: Kit, shirtHue: number, pantsHue: number): void {
  if (kit.race === 'elf') {
    kit.wear('elven shirt', L.shirt, { hue: dyed(shirtHue), must: true });
    kit.wear('elven pants', L.pants, { hue: dyed(pantsHue), must: true });
    kit.wear('elven boots', L.shoes, { must: true });
    return;
  }
  if (kit.race === 'gargoyle') {
    kit.wear('gargish cloth chest armor', L.innerTorso, { hue: dyed(shirtHue) });
    kit.wear('gargish cloth kilt armor', L.outerLegs, { hue: dyed(pantsHue) });
    return;
  }
  const shirt = pick([
    ['shirt', L.shirt],
    ['fancy shirt', L.shirt],
    ['doublet', L.middleTorso],
  ] as const);
  kit.wear(shirt[0], shirt[1], { hue: dyed(shirtHue), must: true });
  const pants = kit.female
    ? pick([
        ['skirt', L.outerLegs],
        ['kilt', L.outerLegs],
      ] as const)
    : pick([
        ['long pants', L.pants],
        ['short pants', L.pants],
      ] as const);
  kit.wear(pants[0], pants[1], { hue: dyed(pantsHue), must: true });
  kit.wear('shoes', L.shoes, { hue: yellowHue(), must: true });
}

/** What a profession dresses in and is given. */
function professionKit(kit: Kit, profession: number): void {
  const { race } = kit;
  if (profession === WARRIOR) {
    const tunic = byRace(kit, 'leather chest', 'leaf chest', 'gargish leather chest');
    if (tunic) kit.wear(tunic, L.innerTorso);
    return;
  }
  if (profession === NECROMANCER) {
    necroReagents(kit);
    if (race !== 'gargoyle') kit.wear('bone helm', L.helm);
    const necro = { hue: NECRO_HUE };
    if (race === 'elf') {
      kit.wear('elven machete', L.oneHanded);
      kit.wear('leaf chest', L.innerTorso, necro);
      kit.wear('leaf arms', L.arms, necro);
      kit.wear('leaf gloves', L.gloves, necro);
      kit.wear('leaf gorget', L.neck, necro);
      kit.wear('elven pants', L.pants, necro);
      kit.wear('elven boots', L.shoes);
    } else if (race === 'human') {
      kit.wear('bone harvester', L.oneHanded);
      kit.wear('leather chest', L.innerTorso, necro);
      kit.wear('leather arms', L.arms, necro);
      kit.wear('leather gloves', L.gloves, necro);
      kit.wear('leather gorget', L.neck, necro);
      kit.wear('leather legs', L.pants, necro);
      kit.wear('skirt', L.outerLegs, necro);
      kit.wear('sandals', L.shoes, { hue: 0x8fd });
    } else {
      kit.wear('glass sword', L.oneHanded);
      kit.wear('gargish leather chest', L.innerTorso, necro);
      kit.wear('gargish leather arms', L.arms, necro);
      kit.wear('gargish leather legs', L.pants, necro);
      kit.wear('gargish leather kilt', L.outerLegs, necro);
    }
    blessedBook(kit, 'necromancer spellbook', NECRO_STARTING);
    return;
  }
  if (profession === PALADIN) {
    if (race === 'elf') {
      kit.wear('elven machete', L.oneHanded);
      kit.wear('winged helm', L.helm);
      kit.wear('leaf gorget', L.neck);
      kit.wear('leaf arms', L.arms);
      kit.wear('leaf chest', L.innerTorso);
      kit.wear('leaf legs', L.pants);
      kit.wear('elven boots', L.shoes);
    } else if (race === 'human') {
      kit.wear('broadsword', L.oneHanded);
      kit.wear('helmet', L.helm);
      kit.wear('plate gorget', L.neck);
      kit.wear('ringmail arms', L.arms);
      kit.wear('ringmail chest', L.innerTorso);
      kit.wear('ringmail legs', L.pants);
      kit.wear('thigh boots', L.shoes, { hue: 0x748 });
      kit.wear('cloak', L.cloak, { hue: 0xcf });
      kit.wear('body sash', L.middleTorso, { hue: 0xcf });
    } else {
      kit.wear('dread sword', L.oneHanded);
      kit.wear('gargish plate chest', L.innerTorso);
      kit.wear('gargish plate arms', L.arms);
      kit.wear('gargish plate legs', L.pants);
      kit.wear('gargish plate kilt', L.outerLegs);
    }
    blessedBook(kit, 'book of chivalry', CHIVALRY);
    return;
  }
  if (profession === SAMURAI) {
    if (race === 'gargoyle') {
      kit.wear('glass sword', L.oneHanded);
      kit.wear('gargish plate chest', L.innerTorso);
      kit.wear('gargish plate arms', L.arms);
      kit.wear('gargish plate legs', L.pants);
      kit.wear('gargish plate kilt', L.outerLegs);
    } else {
      kit.wear('hakama shita', L.outerTorso, { hue: NECRO_HUE });
      kit.wear('hakama', L.outerLegs, { hue: NECRO_HUE });
      kit.wear('samurai tabi', L.shoes, { hue: NECRO_HUE });
      kit.wear('tattsuke hakama', L.pants, { hue: 0x22d });
      kit.wear('bokuto', L.oneHanded);
      kit.wear(race === 'elf' ? 'raven helm' : 'leather jingasa', L.helm);
    }
    kit.pack('scissors');
    kit.pack(client.bandage, 50);
    kit.pack('book of bushido');
    return;
  }
  if (profession === NINJA) {
    const hue = pick(NINJA_HUES);
    if (race === 'gargoyle') {
      kit.wear('gargish dagger', L.oneHanded);
      kit.wear('gargish cloth chest armor', L.innerTorso, { hue });
      kit.wear('gargish cloth arms armor', L.arms, { hue });
      kit.wear('gargish cloth legs armor', L.pants, { hue });
      kit.wear('gargish cloth kilt armor', L.outerLegs, { hue });
    } else {
      kit.wear('kasa', L.helm);
      kit.wear('tattsuke hakama', L.pants, { hue });
      kit.wear('hakama shita', L.outerTorso, { hue: NECRO_HUE });
      kit.wear('ninja tabi', L.shoes, { hue: NECRO_HUE });
      kit.wear(
        race === 'elf' ? 'assassin spike' : 'tekagi',
        race === 'elf' ? L.oneHanded : L.twoHanded,
      );
    }
    kit.pack('smoke bomb');
    kit.pack('book of ninjitsu');
  }
}

interface Fresh {
  profession: number;
  race: Race;
  /** The skills they chose, by the client's number, in the order chosen. */
  skills: number[];
  shirtHue: number;
  pantsHue: number;
  /** A script of the shard's own chose where they begin (`onNewCharacter`): they are sent nowhere else. */
  placed: boolean;
}

export default system('starting-kits', ({ engine, on, onLogin, use }) => {
  /** Who has just been made, and how, until they first come into the world. */
  const fresh = new Map<number, Fresh>();
  on('character.created', (data) => {
    const skills = Array.isArray(data['skills']) ? (data['skills'] as unknown[]) : [];
    const race = data['race'];
    fresh.set(Number(data['serial']), {
      profession: Number(data['profession'] ?? 0),
      race: race === 'elf' || race === 'gargoyle' ? race : 'human',
      skills: skills
        .map((one) => (Array.isArray(one) ? Number(one[0]) : Number.NaN))
        .filter(Number.isInteger),
      shirtHue: Number(data['shirtHue'] ?? 0),
      pantsHue: Number(data['pantsHue'] ?? 0),
      placed: data['placed'] === true,
    });
  });

  /** A profession of an era the world is not yet in is none: the character is made as one who chose their own skills. */
  const professionNow = (profession: number): number =>
    profession <= 3 ||
    (profession <= PALADIN && engine.era.atLeast('aos')) ||
    (profession <= NINJA && engine.era.atLeast('se'))
      ? profession
      : 0;

  function give(who: Being, made: Fresh): void {
    const kit = kitOf(who, made.race, (era) => engine.era.atLeast(era));
    const profession = professionNow(made.profession);
    kit.pack('red book');
    who.give('gold', 1000);
    kit.pack('candle');
    kit.pack(made.race === 'gargoyle' ? 'gargish dagger' : 'dagger');
    // A profession of their own dresses them; the rest are dressed as everyone is.
    if (profession <= 3) clothe(kit, made.shirtHue, made.pantsHue);
    professionKit(kit, profession);
    if (profession >= NECROMANCER) return;
    // In the order chosen; where that is not known, in the client's order of skills.
    const chosen = made.skills.length > 0 ? made.skills : client.skills.map((_name, id) => id);
    for (const id of chosen) {
      const name = client.skills[id];
      // Their own points: not the twenty a human counts as having at anything from Mondain's Legacy.
      if (name && who.baseSkill(name) > 0) SKILL_KITS[name]?.(kit);
    }
  }

  onLogin((who) => {
    const made = fresh.get(who.serial);
    if (made === undefined) return;
    fresh.delete(who.serial);
    // Kept for good: the quests offered a new player go by it (game/quests/quests.ts).
    who.save('profession', made.profession);
    give(who, made);
    if (made.placed) return;
    // Before Age of Shadows a young player is offered Haven as they come in (Publish 5, 27 April 2000: "the option
    // to go through the tutorial or go directly to Haven"); the tutorial gone, they go straight there, to the era's
    // Haven, the one Help's way to Haven leads to (game/social/help.ts). Everyone else begins in the city chosen.
    if (!engine.era.atLeast('aos')) {
      if (use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) !== true) return;
      const haven = engine.cities().find((city) => city.name === 'Haven');
      // Only to a Haven under Trammel's rules: one moved to Felucca, Trammel closed, would leave them unspared.
      if (
        haven &&
        engine.maps().some((one) => one.id === haven.map && one.open && one.trammelRules)
      )
        engine.teleport(who, haven);
      return;
    }
    // Where else they start is of Age of Shadows on, as are the professions that start elsewhere.
    // From Mondain's Legacy (Publish 44, 30 April 2007) the professions start where anyone else does: their quests are offered no more.
    const profession = engine.era.atLeast('ml') ? 0 : professionNow(made.profession);
    const samuraiEmpire = engine.era.atLeast('se');
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const haven = engine.era.atLeast('ml') ? NEW_HAVEN : HAVEN;
    // Until High Seas' Publish 70 let everyone begin where they chose: from Age of Shadows the young are sent to Haven, and from Mondain's Legacy everyone to New Haven but a gargoyle in the Royal City.
    // A gargoyle the core put in the Royal City stays there, young or not (Publish 61).
    const sent = !engine.era.atLeast('hs') && !(made.race === 'gargoyle' && open(TER_MUR));
    const everyone = sent && engine.era.atLeast('ml');
    const young = sent && use<{ isYoung(who: Being): boolean }>('young')?.isYoung(who) === true;
    const start =
      profession === NECROMANCER && open(UMBRA.map)
        ? UMBRA
        : profession === PALADIN
          ? HAVEN_PALADIN
          : profession === SAMURAI && samuraiEmpire && open(SAMURAI_START.map)
            ? SAMURAI_START
            : profession === NINJA && samuraiEmpire && open(NINJA_START.map)
              ? NINJA_START
              : everyone || young || profession === NECROMANCER
                ? haven
                : undefined;
    if (start && open(start.map)) engine.teleport(who, start);
  });
});
