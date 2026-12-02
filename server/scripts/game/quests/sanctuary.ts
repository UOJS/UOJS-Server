import { creature, item } from '@uojs/server/scripting';
import { chain, deliver, escort, mlQuest, mlQuester, obtain, slay } from './_ml-quests.ts';
import beotham from '../people/sanctuary/_beotham.ts';
import brae from '../people/sanctuary/_brae.ts';
import canir from '../people/sanctuary/_canir.ts';
import dallid from '../people/sanctuary/_dallid.ts';
import danoel from '../people/sanctuary/_danoel.ts';
import koole from '../people/sanctuary/_koole.ts';
import onallan from '../people/sanctuary/_onallan.ts';
import oolua from '../people/sanctuary/_oolua.ts';
import rollarn from '../people/sanctuary/_rollarn.ts';
import tallinin from '../people/sanctuary/_tallinin.ts';
import tiana from '../people/sanctuary/_tiana.ts';

/**
 * Mondain's Legacy's quests of Sanctuary, the city of the elves who left Heartwood: 50 quests, their chains, the
 * givers who offer them (each as its look in game/people/sanctuary/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'arch enemies',
  title: 1073085, // Arch Enemies
  description: 1073575,
  refuse: 1073580,
  uncomplete: 1073595,
  objectives: [slay('ratman archers', 10, ['ratman archer'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'arms race',
  title: 1074020, // Arms Race
  description: 1074114,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('crossbow', 'crossbows', 10, { image: 0x0f50 })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'bending the bow',
  title: 1074019, // Bending the Bow
  description: 1074113,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('bow', 'bows', 10, { image: 0x13b2 })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'breezes song',
  title: 1074052, // Breeze's Song
  description: 1074146,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('fancy wind chimes', 'fancy wind chimes', 10, { image: 0x2833 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'broken shaft',
  title: 1074018, // Broken Shaft
  description: 1074112,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('arrow', 'arrows', 10, { image: 0x0f3f })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'brotherly love',
  title: 1072369, // Brotherly Love
  description: 1072585,
  refuse: 1072587,
  uncomplete: 1072588,
  complete: 1074579,
  doneOnce: true,
  objectives: [
    deliver('personal letter ahie', 'letter', 1, 'ahie', 'Ahie (The Heartwood)', { seconds: 1800 }),
  ],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'building the better crossbow',
  title: 1074022, // Building the Better Crossbow
  description: 1074116,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('repeating crossbow', 'repeating crossbow', 10, { image: 0x26c3 })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'close enough',
  title: 1074544, // Close Enough
  description: 1074546,
  refuse: 1074063,
  uncomplete: 1074548,
  complete: 1074549,
  chain: 'gemkeeper warriors',
  next: 'taking the bull by the horns',
  objectives: [deliver('map fragment', 'fragment of a map', 1, 'canir', 'Canir (Sanctuary)')],
  rewards: [{ name: 1074876 }],
});

mlQuest({
  key: 'common brigands',
  title: 1073082, // Common Brigands
  description: 1073572,
  refuse: 1073580,
  uncomplete: 1073592,
  objectives: [slay('common brigands', 20, ['brigand', 'trapper', 'poacher', 'brigand cannibal'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'cowards',
  title: 1072689, // Cowards!
  description: 1072697,
  refuse: 1072684,
  uncomplete: 1072685,
  complete: 1075409,
  objectives: [slay('Ratmen Archers', 10, ['ratman archer'], { region: 'Sanctuary' })],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'cracking the whip',
  title: 1074295, // Cracking the Whip
  description: 1074300,
  refuse: 1074313,
  uncomplete: 1074317,
  complete: 1074321,
  chain: 'summon fiend',
  next: 'iron will',
  objectives: [obtain('stout whip', 'stout whip', 1, { image: 0x166f })],
  rewards: [{ name: 1075028 }],
});

mlQuest({
  key: 'discipline',
  title: 1072752, // Discipline
  description: 1072761,
  refuse: 1072767,
  uncomplete: 1072773,
  chain: 'spellweaving of sanctuary',
  next: 'needs of the many sanctuary',
  objectives: [slay('rats', 50, ['rat'], { region: 'Sanctuary' })],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'dish best served cold',
  title: 1072372, // A Dish Best Served Cold
  description: 1072657,
  refuse: 1072667,
  uncomplete: 1072668,
  objectives: [
    slay('orcs', 10, ['orc', 'orc engineer'], { region: 'Sanctuary' }),
    slay('orc bombers', 5, ['orc bomber'], { region: 'Sanctuary' }),
    slay('orc brutes', 3, ['orc brute'], { region: 'Sanctuary' }),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'emissary to the minotaur',
  title: 1074824, // Emissary to the Minotaur
  description: 1074825,
  refuse: 1074827,
  uncomplete: 1074828,
  complete: 1074829,
  chain: 'gemkeeper warriors',
  objectives: [obtain('minotaur artifact', 'minotaur artifacts', 3)],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'fey headgear',
  title: 1074043, // Fey Headgear
  description: 1074137,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('flower garland', 'flower garlands', 10, { image: 0x2306 })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'fiendish friends',
  title: 1074283, // Fiendish Friends
  description: 1074285,
  refuse: 1074287,
  uncomplete: 1074289,
  chain: 'summon fiend',
  next: 'cracking the whip',
  objectives: [slay('imps', 50, ['imp'])],
  rewards: [{ name: 1074873 }],
});

mlQuest({
  key: 'freedom',
  title: 1072367, // Freedom!
  description: 1072552,
  refuse: 1072553,
  uncomplete: 1072554,
  complete: 1072556,
  doneOnce: true,
  objectives: [escort('Sanctuary Entrance')],
  rewards: [{ item: 'stolen ring', name: 1073241 }],
});

mlQuest({
  key: 'impressive plaid',
  title: 1074044, // An Impressive Plaid
  description: 1074138,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('kilt', 'kilts', 10, { image: 0x1537 })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'improved crossbows',
  title: 1074021, // Improved Crossbows
  description: 1074115,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('heavy crossbow', 'heavy crossbows', 10, { image: 0x13fd })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'instrument of war',
  title: 1074055, // Instrument of War
  description: 1074149,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('broadsword', 'broadswords', 12, { image: 0x0f5e })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'inventive tools',
  title: 1074048, // Inventive Tools
  description: 1074142,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('tinker tools', "tinker's tools", 10, { image: 0x1eb8 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'iron will',
  title: 1074296, // Iron Will
  description: 1074302,
  refuse: 1074314,
  uncomplete: 1074318,
  chain: 'summon fiend',
  objectives: [slay('arcane daemon', 1, ['arcane daemon'])],
  rewards: [{ item: 0x2d58 /* summon fiend scroll */, name: 1071033 }],
  onRewarded: (who) => who.tellCliloc(1074322, undefined, { hue: 0x002a }),
});

mlQuest({
  key: 'lazy humans',
  title: 1074024, // Lazy Humans
  description: 1074118,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain(0x0b5e /* foot stool */, 'foot stools', 10, { image: 0x0b5e })],
  rewards: [{ item: 'carpenters craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'leader of the pack',
  title: 1072560, // Leader of the Pack
  description: 1072574,
  refuse: 1072575,
  uncomplete: 1072576,
  complete: 1072577,
  chain: 'mini bosses',
  next: 'sayonara szavetra',
  objectives: [slay('chiikkaha', 1, ['chiikkaha'], { region: 'Sanctuary' })],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'leather and lace',
  title: 1074047, // Leather and Lace
  description: 1074141,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('studded bustier arms', 'studded bustiers', 10, { image: 0x1c0c })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'making contribution sanctuary',
  title: 1072755, // Making a Contribution - Sanctuary
  description: 1072764,
  refuse: 1072769,
  uncomplete: 1072776,
  complete: 1074152,
  chain: 'spellweaving of sanctuary',
  next: 'supplies for sanctuary',
  objectives: [obtain('board', 'boards', 250, { image: 0x1bd7 })],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'marauders',
  title: 1072374, // Marauders
  description: 1072686,
  refuse: 1072687,
  uncomplete: 1072688,
  chain: 'marauders',
  next: 'the brains of the operation',
  objectives: [slay('ogres', 10, ['ogre'], { region: 'Sanctuary' })],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'moug guur must die',
  title: 1072368, // Moug-Guur Must Die
  description: 1072561,
  refuse: 1072571,
  uncomplete: 1072572,
  complete: 1072573,
  chain: 'mini bosses',
  next: 'leader of the pack',
  objectives: [slay('moug-guur', 1, ['moug guur'], { region: 'Sanctuary' })],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'music to my ears',
  title: 1074023, // Music to my Ears
  description: 1074117,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('lap harp', 'lap harp', 10, { image: 0x0eb2 })],
  rewards: [{ item: 'carpenters craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'needs of the many sanctuary',
  title: 1072754, // Needs of the Many - Sanctuary
  description: 1072763,
  refuse: 1072768,
  uncomplete: 1072775,
  complete: 1074110,
  chain: 'spellweaving of sanctuary',
  next: 'making contribution sanctuary',
  objectives: [obtain('cotton', 'bale of cotton', 10, { image: 0x0df9 })],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'new cloak',
  title: 1074684, // New Cloak
  description: 1074685,
  refuse: 1074655,
  uncomplete: 1074686,
  complete: 1074687,
  objectives: [obtain('grobus fur', "grobu's fur", 1)],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'nice shirt',
  title: 1074045, // A Nice Shirt
  description: 1074139,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('fancy shirt', 'fancy shirt', 10, { image: 0x1efd })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'pixie dust to dust',
  title: 1073661, // Pixie dust to dust
  description: 1073700,
  refuse: 1073733,
  uncomplete: 1073741,
  objectives: [slay('pixies', 10, ['pixie'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'proof of the deed',
  title: 1072339, // Proof of the Deed
  description: 1072340,
  refuse: 1072342,
  uncomplete: 1072343,
  complete: 1072344,
  objectives: [obtain('severed human ears', 'severed human ears', 20, { image: 0x312f })],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'sayonara szavetra',
  title: 1072375, // Sayonara, Szavetra
  description: 1072578,
  refuse: 1072579,
  uncomplete: 1072581,
  complete: 1072582,
  chain: 'mini bosses',
  objectives: [slay('szavetra', 1, ['szavetra'], { region: 'Sanctuary' })],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'spring cleaning',
  title: 1072373, // Spring Cleaning
  description: 1072674,
  refuse: 1072684,
  uncomplete: 1072685,
  complete: 1075384,
  objectives: [slay('Ratmen', 15, ['ratman'], { region: 'Sanctuary' })],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'supplies for sanctuary',
  title: 1072756, // Supplies for Sanctuary
  description: 1072765,
  refuse: 1072770,
  uncomplete: 1072777,
  complete: 1074158,
  chain: 'spellweaving of sanctuary',
  next: 'the human blight',
  objectives: [
    obtain(0x1039 /* sack flour */, 'sack of flour', 1, { image: 0x1039 }),
    obtain(0x09ec /* jar honey */, 'jar of honey', 10, { image: 0x09ec }),
    obtain(0x097b /* fish steak */, 'fish steak', 20, { image: 0x097b }),
  ],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'taking the bull by the horns',
  title: 1074551, // Taking the Bull by the Horns
  description: 1074553,
  refuse: 1074554,
  uncomplete: 1074555,
  complete: 1074556,
  chain: 'gemkeeper warriors',
  next: 'emissary to the minotaur',
  objectives: [obtain('gaman horns', 'gaman horns', 20, { image: 0x1084 })],
  rewards: [{ name: 1074876 }],
});

mlQuest({
  key: 'tapping the keg',
  title: 1074037, // Tapping the Keg
  description: 1074131,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('barrel tap', 'barrel taps', 10, { image: 0x1004 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'the bigger they are',
  title: 1072694, // The Bigger They Are ...
  description: 1072713,
  refuse: 1072714,
  uncomplete: 1072715,
  chain: 'marauders',
  objectives: [slay('titans', 3, ['titan'], { region: 'Sanctuary' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'the brains of the operation',
  title: 1072692, // The Brains of the Operation
  description: 1072707,
  refuse: 1072708,
  uncomplete: 1072709,
  chain: 'marauders',
  next: 'the brawn',
  objectives: [slay('ogre lords', 10, ['ogre lord'], { region: 'Sanctuary' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'the brawn',
  title: 1072693, // The Brawn
  description: 1072710,
  refuse: 1072711,
  uncomplete: 1072712,
  chain: 'marauders',
  next: 'the bigger they are',
  objectives: [slay('cyclops', 6, ['cyclops'], { region: 'Sanctuary' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'the glass eye',
  title: 1074050, // The Glass Eye
  description: 1074144,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('spyglass', 'spyglasses', 10, { image: 0x14f5 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'the perils of farming',
  title: 1073664, // The Perils of Farming
  description: 1073703,
  refuse: 1073733,
  uncomplete: 1073744,
  objectives: [slay('whipping vines', 15, ['whipping vine'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'the shield',
  title: 1074054, // The Shield
  description: 1074148,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('heater shield', 'heater shields', 10, { image: 0x1b76 })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'token of love',
  title: 1072690, // Token of Love
  description: 1072698,
  refuse: 1072699,
  uncomplete: 1072700,
  complete: 1074582,
  doneOnce: true,
  objectives: [obtain('stolen ring', "A ring engraved: 'Beloved Ciala'", 1, { image: 0x1f09 })],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'trouble on the wing',
  title: 1072371, // Trouble on the Wing
  description: 1072593,
  refuse: 1072594,
  uncomplete: 1072595,
  objectives: [slay('gargoyles', 12, ['gargoyle'], { region: 'Sanctuary' })],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'vermin',
  title: 1072995, // Vermin
  description: 1073029,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('ratmen', 12, ['ratman'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'waiting to be filled',
  title: 1074036, // Waiting to be Filled
  description: 1074130,
  refuse: 1074063,
  uncomplete: 1074064,
  complete: 1074065,
  objectives: [obtain('bottle', 'empty bottles', 20, { image: 0x0f0e })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'warriors of the gemkeeper',
  title: 1074536, // Warriors of the Gemkeeper
  description: 1074537,
  refuse: 1074063,
  uncomplete: 1074540,
  complete: 1074542,
  chain: 'gemkeeper warriors',
  next: 'close enough',
  completeMessage: 1074541,
  objectives: [obtain('map fragment', 'fragment of a map', 1)],
  rewards: [{ name: 1074876 }],
});

chain('summon fiend', ['fiendish friends', 'cracking the whip', 'iron will']);
chain('mini bosses', ['moug guur must die', 'leader of the pack', 'sayonara szavetra']);
chain('marauders', [
  'marauders',
  'the brains of the operation',
  'the brawn',
  'the bigger they are',
]);
chain('spellweaving of sanctuary', [
  'discipline',
  'needs of the many sanctuary',
  'making contribution sanctuary',
  'supplies for sanctuary',
  'the human blight',
]);
chain('gemkeeper warriors', [
  'warriors of the gemkeeper',
  'close enough',
  'taking the bull by the horns',
  'emissary to the minotaur',
]);

mlQuester('beotham', {
  quests: [
    'broken shaft',
    'bending the bow',
    'arms race',
    'improved crossbows',
    'building the better crossbow',
  ],
});
mlQuester('brae', { quests: ['all that glitters is not good', 'fiendish friends'] });
mlQuester('canir', { quests: ['troglodytes', 'trog and his dog'] });
mlQuester('dallid', {
  quests: ['tapping the keg', 'breezes song', 'waiting to be filled', 'moug guur must die'],
});
mlQuester('danoel', {
  quests: [
    'reptilian dentist',
    'tick tock',
    'nothing fancy',
    'instrument of war',
    'the shield',
    'the glass eye',
    'music to my ears',
    'lazy humans',
    'inventive tools',
    'leather and lace',
    'spring cleaning',
    'cowards',
    'token of love',
  ],
});
mlQuester('koole', {
  quests: ['dish best served cold', 'trouble on the wing', 'marauders', 'discipline'],
});
mlQuester('onallan', { quests: ['marauders', 'proof of the deed'] });
mlQuester('oolua', {
  quests: [
    'paroxysmus succubi',
    'paroxysmus moloch',
    'paroxysmus daemons',
    'paroxysmus arcane daemons',
    'caustic combo',
    'plague lord',
    'orc slaying',
    'dreadhorn',
    'pixie dust to dust',
  ],
});
mlQuester('rollarn', {
  quests: [
    'daemonic prism',
    'how many heads',
    'glassy foe',
    'hailstorm',
    'warriors of the gemkeeper',
    'brotherly love',
  ],
});
mlQuester('tallinin', {
  quests: [
    'impressive plaid',
    'nice shirt',
    'leather and lace',
    'fey headgear',
    'scale armor',
    'new cloak',
  ],
});
mlQuester('tiana', {
  quests: [
    'marauders',
    'chill in the air',
    'industrious as an ant lion',
    'the perils of farming',
    'unholy construct',
    'dish best served cold',
    'common brigands',
    'arch enemies',
    'trolling for trolls',
    'dead man walking',
    'forked tongues',
    'vermin',
  ],
});
mlQuester('lenley', { quests: ['freedom'], escort: true });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('beotham', beotham),
  creature('brae', brae),
  creature('canir', canir),
  creature('dallid', dallid),
  creature('danoel', danoel),
  creature('koole', koole),
  creature('onallan', onallan),
  creature('oolua', oolua),
  creature('rollarn', rollarn),
  creature('tallinin', tallinin),
  creature('tiana', tiana),
];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('grobus fur', { name: "Grobu's Fur", graphic: 0x11f4, hue: 0x0455, since: 'ml' }), // 1074676
  item('personal letter ahie', {
    name: 'A personal letter addressed to: Ahie',
    graphic: 0x14ed,
    since: 'ml',
  }), // 1073128
  item('severed human ears', {
    name: 'severed human ears',
    graphic: 0x312f,
    alsoGraphics: [0x3130],
    since: 'ml',
  }),
  item('stolen ring', { name: 'A ring engraved: "Beloved Ciala"', graphic: 0x1f09, since: 'ml' }), // 1073124
  item('stout whip', { name: 'Stout Whip', graphic: 0x166f, since: 'ml' }), // 1074812
];
