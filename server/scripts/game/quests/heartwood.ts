import { creature, item } from '@uojs/server/scripting';
import { chain, deliver, mlQuest, mlQuester, obtain, slay } from './_ml-quests.ts';
import acob from '../people/heartwood/_acob.ts';
import aeluva from '../people/heartwood/_aeluva.ts';
import ahie from '../people/heartwood/_ahie.ts';
import alejaha from '../people/heartwood/_alejaha.ts';
import aniel from '../people/heartwood/_aniel.ts';
import anolly from '../people/heartwood/_anolly.ts';
import aulan from '../people/heartwood/_aulan.ts';
import braen from '../people/heartwood/_braen.ts';
import brinnae from '../people/heartwood/_brinnae.ts';
import broolol from '../people/heartwood/_broolol.ts';
import caelas from '../people/heartwood/_caelas.ts';
import cailla from '../people/heartwood/_cailla.ts';
import calendor from '../people/heartwood/_calendor.ts';
import ciala from '../people/heartwood/_ciala.ts';
import cillitha from '../people/heartwood/_cillitha.ts';
import clehin from '../people/heartwood/_clehin.ts';
import cloorne from '../people/heartwood/_cloorne.ts';
import jusae from '../people/heartwood/_jusae.ts';
import landy from '../people/heartwood/_landy.ts';
import lohn from '../people/heartwood/_lohn.ts';
import mielan from '../people/heartwood/_mielan.ts';
import nillaen from '../people/heartwood/_nillaen.ts';
import olla from '../people/heartwood/_olla.ts';
import ryal from '../people/heartwood/_ryal.ts';
import salaenih from '../people/heartwood/_salaenih.ts';
import saril from '../people/heartwood/_saril.ts';
import siarra from '../people/heartwood/_siarra.ts';
import sleen from '../people/heartwood/_sleen.ts';
import synaeva from '../people/heartwood/_synaeva.ts';
import tamm from '../people/heartwood/_tamm.ts';
import thallary from '../people/heartwood/_thallary.ts';
import tholef from '../people/heartwood/_tholef.ts';
import tillanil from '../people/heartwood/_tillanil.ts';
import unoelil from '../people/heartwood/_unoelil.ts';
import vilo from '../people/heartwood/_vilo.ts';
import waelian from '../people/heartwood/_waelian.ts';

/**
 * Mondain's Legacy's quests of Heartwood, the elves’ city: 107 quests, their chains, the
 * givers who offer them (each as its look in game/people/heartwood/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'all that glitters is not good',
  title: 1073048, // All That Glitters is Not Good
  description: 1074654,
  refuse: 1074655,
  uncomplete: 1074656,
  complete: 1074657,
  objectives: [slay('shimmering effusion', 10, ['shimmering effusion'])],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'alliance',
  title: 1074294, // Alliance
  description: 1074298,
  refuse: 1074311,
  uncomplete: 1074316,
  complete: 1074320,
  chain: 'summon fey',
  objectives: [slay('reapers', 20, ['reaper'])],
  rewards: [{ item: 0x2d57 /* summon fey scroll */, name: 1071032 }],
  onRewarded: (who) => who.tellCliloc(1074320, undefined, { hue: 0x002a }),
});

mlQuest({
  key: 'animated monstrosity',
  title: 1072990, // Animated Monstrosity
  description: 1073020,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('flesh golems', 12, ['flesh golem'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'arachnophobia',
  title: 1073079, // Arachnophobia
  description: 1073569,
  refuse: 1073580,
  uncomplete: 1073589,
  objectives: [
    slay('giant black widows', 12, ['giant black widow', 'lady lissith', 'lady sabrix', 'silk']),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'arch support',
  title: 1073882, // Arch Support
  description: 1074072,
  refuse: 1073921,
  uncomplete: 1073928,
  complete: 1073969,
  objectives: [obtain(0x0b5e /* foot stool */, 'foot stools', 10, { image: 0x0b5e })],
  rewards: [{ item: 'carpenters craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'beer goggles',
  title: 1073895, // Beer Goggles
  description: 1074085,
  refuse: 1073921,
  uncomplete: 1073941,
  complete: 1073971,
  objectives: [obtain('barrel tap', 'barrel tap', 25, { image: 0x1004 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'big job',
  title: 1072988, // A Big Job
  description: 1073017,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('ogres', 5, ['ogre']), slay('ettins', 5, ['ettin', 'moug guur'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'big worms',
  title: 1073088, // Big Worms
  description: 1073578,
  refuse: 1073580,
  uncomplete: 1073598,
  objectives: [slay('giant ice serpents', 10, ['ice serpent'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'birds of a feather',
  title: 1073007, // Birds of a Feather
  description: 1073022,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('harpies', 10, ['harpy', 'saliva', 'dazzled harpy'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'blood suckers',
  title: 1072997, // Blood Suckers
  description: 1073025,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('vampire bats', 10, ['vampire bat', 'ship bat'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'bloody nuisance',
  title: 1072992, // Bloody Nuisance
  description: 1073021,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('gore fiends', 10, ['gore fiend'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'bullfighting sort of',
  title: 1072247, // Bullfighting ... Sort Of
  description: 1072254,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('bulls', 10, ['bull'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'bullish',
  title: 1074550, // Bullish
  description: 1074552,
  refuse: 1074554,
  uncomplete: 1074555,
  complete: 1074556,
  chain: 'ancient world',
  next: 'lost civilization',
  objectives: [obtain('gaman horns', 'gaman horns', 20, { image: 0x1084 })],
  rewards: [{ name: 1074876 }],
});

mlQuest({
  key: 'caustic combo',
  title: 1073062, // Caustic Combo
  description: 1074693,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [
    slay('poison elementals', 3, ['poison elemental', 'shame greater poison elemental'], {
      region: 'Palace of Paroxysmus',
    }),
    slay('acid elementals', 6, ['toxic elemental'], { region: 'Palace of Paroxysmus' }),
  ],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'chill in the air',
  title: 1073663, // A Chill in the Air
  description: 1073702,
  refuse: 1073733,
  uncomplete: 1073743,
  objectives: [slay('ice elementals', 15, ['ice elemental'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'circle of life',
  title: 1073656, // Circle of Life
  description: 1073695,
  refuse: 1073733,
  uncomplete: 1073736,
  objectives: [slay('bog things', 8, ['bog thing', 'tangle'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'cold hearted',
  title: 1072991, // Cold Hearted
  description: 1073027,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [
    slay('giant ice serpents', 6, ['ice serpent']),
    slay('frost spiders', 6, ['frost spider']),
  ],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'creepy crawlies',
  title: 1072987, // Creepy Crawlies
  description: 1073016,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('giant spiders', 12, ['giant spider'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'cuts both ways',
  title: 1073913, // Cuts Both Ways
  description: 1074103,
  refuse: 1073921,
  uncomplete: 1073959,
  complete: 1073978,
  objectives: [obtain('broadsword', 'broadswords', 12, { image: 0x0f5e })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'daemonic prism',
  title: 1073053, // Daemonic Prism
  description: 1074668,
  refuse: 1074671,
  uncomplete: 1074672,
  complete: 1074673,
  objectives: [slay('crystal daemons', 3, ['crystal daemon'], { region: 'Prism of Light' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'dead man walking',
  title: 1072983, // Dead Man Walking
  description: 1073009,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('zombies', 5, ['zombie']), slay('skeletons', 5, ['skeleton'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'death to the ninja',
  title: 1072913, // Death to the Ninja!
  description: 1072967,
  refuse: 1072979,
  uncomplete: 1072980,
  objectives: [slay('elite ninjas', 10, ['elite ninja'], { region: 'TheCitadel' })],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'dragon protection',
  title: 1073915, // Dragon Protection
  description: 1074105,
  refuse: 1073921,
  uncomplete: 1073961,
  complete: 1073978,
  objectives: [obtain('dragon helm', 'dragon helms', 10, { image: 0x2645 })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'dreadhorn',
  title: 1074645, // Dreadhorn
  description: 1074646,
  refuse: 1074647,
  uncomplete: 1074648,
  complete: 1074649,
  objectives: [slay('dread horn', 1, ['dread horn'])],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'dust to dust',
  title: 1073074, // Dust to Dust
  description: 1073564,
  refuse: 1073580,
  uncomplete: 1073584,
  objectives: [
    slay('earth elementals', 12, [
      'earth elemental',
      'stone elemental',
      'greater earth elemental',
      'mud elemental',
      'molten earth elemental',
      'shame earth elemental',
    ]),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'evil eye',
  title: 1073084, // Evil Eye
  description: 1073574,
  refuse: 1073580,
  uncomplete: 1073594,
  objectives: [slay('gazers', 12, ['gazer', 'strange gazer'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'feather in yer cap',
  title: 1074738, // A Feather in Yer Cap
  description: 1074737,
  refuse: 1074736,
  uncomplete: 1074735,
  complete: 1074734,
  objectives: [obtain('salivas feather', "saliva's feather", 1)],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'filthy pests',
  title: 1072242, // Filthy Pests!
  description: 1072253,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('sewer rats', 10, ['sewerrat'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'fine feast',
  title: 1072243, // A Fine Feast.
  description: 1072261,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('sheep', 10, ['sheep'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'forced migration',
  title: 1072250, // Forced Migration
  description: 1072264,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('birds', 10, ['bird'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'forked tongue',
  title: 1073655, // Forked Tongue
  description: 1073694,
  refuse: 1073733,
  uncomplete: 1073735,
  allObjectives: false,
  objectives: [
    slay('ophidian knight-errants', 10, ['ophidian knight']),
    slay('ophidian mages', 10, ['ophidian mage']),
  ],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'forked tongues',
  title: 1072984, // Forked Tongues
  description: 1073013,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('lizardmen', 10, ['lizardman'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'friend of the fey',
  title: 1074284, // Friend of the Fey
  description: 1074286,
  refuse: 1074288,
  uncomplete: 1074290,
  complete: 1074292,
  chain: 'summon fey',
  next: 'token of friendship',
  objectives: [
    obtain('beads', 'beads', 1, { image: 0x108b }),
    obtain(0x09ec /* jar honey */, 'jar of honey', 1, { image: 0x09ec }),
  ],
  rewards: [{ name: 1074874 }],
});

mlQuest({
  key: 'friendly neighborhood spiderkiller',
  title: 1073662, // Friendly Neighborhood Spider-killer
  description: 1073701,
  refuse: 1073733,
  uncomplete: 1073742,
  objectives: [slay('dread spiders', 8, ['dread spider', 'malefic'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'frightmares',
  title: 1073000, // Frightmares
  description: 1073036,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('plague spawns', 10, ['plague spawn'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'from the gaultier collection',
  title: 1073905, // From the Gaultier Collection
  description: 1074095,
  refuse: 1073921,
  uncomplete: 1073951,
  complete: 1073976,
  objectives: [obtain('studded bustier arms', 'studded bustiers', 10, { image: 0x1c0c })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'gargoyles wrath',
  title: 1073658, // Gargoyle's Wrath
  description: 1073697,
  refuse: 1073733,
  uncomplete: 1073738,
  objectives: [slay('gargoyle enforcers', 6, ['gargoyle enforcer'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'gibber jabber',
  title: 1073004, // Gibber Jabber
  description: 1073023,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('gibberlings', 10, ['gibberling'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'glassy foe',
  title: 1073055, // Glassy Foe
  description: 1074669,
  refuse: 1074671,
  uncomplete: 1074672,
  complete: 1074673,
  objectives: [
    slay('crystal lattice seekers', 5, ['crystal lattice seeker'], { region: 'Prism of Light' }),
  ],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'hailstorm',
  title: 1073057, // Hailstorm
  description: 1074670,
  refuse: 1074671,
  uncomplete: 1074672,
  complete: 1074673,
  objectives: [slay('crystal vortices', 8, ['crystal vortex'], { region: 'Prism of Light' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'hero in the making',
  title: 1072246, // A Hero in the Making
  description: 1072257,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('mongbats', 10, ['mongbat', 'vampire mongbat'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'how many heads',
  title: 1073050, // How Many Heads?
  description: 1074674,
  refuse: 1074671,
  uncomplete: 1074672,
  complete: 1074673,
  objectives: [slay('crystal hydras', 3, ['crystal hydra'], { region: 'Prism of Light' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'hute couture',
  title: 1073901, // H'ute Couture
  description: 1074091,
  refuse: 1073921,
  uncomplete: 1073947,
  complete: 1073973,
  objectives: [obtain('flower garland', 'flower garlands', 10, { image: 0x2306 })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'impish delights',
  title: 1073077, // Impish Delights
  description: 1073567,
  refuse: 1073580,
  uncomplete: 1073587,
  objectives: [slay('imps', 12, ['imp'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'industrious as an ant lion',
  title: 1073665, // Industrious as an Ant Lion
  description: 1073704,
  refuse: 1073733,
  uncomplete: 1073745,
  objectives: [slay('ant lions', 12, ['ant lion'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'ingenious archery part one',
  title: 1073878, // Ingenious Archery, Part I
  description: 1074068,
  refuse: 1073921,
  uncomplete: 1073924,
  complete: 1073968,
  objectives: [obtain('crossbow', 'crossbows', 10, { image: 0x0f50 })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'ingenious archery part three',
  title: 1073880, // Ingenious Archery, Part III
  description: 1074070,
  refuse: 1073921,
  uncomplete: 1073926,
  complete: 1073968,
  objectives: [obtain('repeating crossbow', 'repeating crossbows', 10, { image: 0x26c3 })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'ingenious archery part two',
  title: 1073879, // Ingenious Archery, Part II
  description: 1074069,
  refuse: 1073921,
  uncomplete: 1073925,
  complete: 1073968,
  objectives: [obtain('heavy crossbow', 'heavy crossbows', 8, { image: 0x13fd })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'its elemental',
  title: 1073089, // It's Elemental
  description: 1073579,
  refuse: 1073580,
  uncomplete: 1073599,
  objectives: [
    slay('fire elementals', 4, ['fire elemental']),
    slay('water elementals', 4, [
      'water elemental',
      'vile water elemental',
      'hurricane elemental',
      'hp water elemental',
      'greater water elemental',
    ]),
    slay('earth elementals', 4, [
      'earth elemental',
      'stone elemental',
      'greater earth elemental',
      'mud elemental',
      'molten earth elemental',
      'shame earth elemental',
    ]),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'its ghastly job',
  title: 1073008, // It's a Ghastly Job
  description: 1073012,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('ghouls', 12, ['ghoul'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'king of bears',
  title: 1072996, // King of Bears
  description: 1073030,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('grizzly bears', 10, ['grizzly bear'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'lethal darts',
  title: 1073876, // Lethal Darts
  description: 1074066,
  refuse: 1073921,
  uncomplete: 1073922,
  complete: 1073968,
  restartDelay: 120,
  objectives: [obtain('bolt', 'crossbow bolts', 10, { image: 0x1bfb })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'lost civilization',
  title: 1074823, // Lost Civilization
  description: 1074825,
  refuse: 1074827,
  uncomplete: 1074828,
  complete: 1074829,
  chain: 'ancient world',
  objectives: [obtain('minotaur artifact', 'minotaur artifacts', 3)],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'making contribution heartwood',
  title: 1072798, // Making a Contribution - The Heartwood
  description: 1072765,
  refuse: 1072770,
  uncomplete: 1072777,
  complete: 1074158,
  chain: 'spellweaving of heartwood',
  next: 'unnatural creations',
  objectives: [
    obtain(0x1039 /* sack flour */, 'sack of flour', 1, { image: 0x1039 }),
    obtain(0x09ec /* jar honey */, 'jar of honey', 10, { image: 0x09ec }),
    obtain(0x097b /* fish steak */, 'fish steak', 20, { image: 0x097b }),
  ],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'message in bottle',
  title: 1073894, // Message in a Bottle
  description: 1074084,
  refuse: 1073921,
  uncomplete: 1073940,
  complete: 1073971,
  objectives: [obtain('bottle', 'empty bottles', 50, { image: 0x0f0e })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'mini swamp thing',
  title: 1073072, // Mini Swamp Thing
  description: 1073562,
  refuse: 1073580,
  uncomplete: 1073582,
  objectives: [slay('boglings', 20, ['bogling'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'molten reptiles',
  title: 1072989, // Molten Reptiles
  description: 1073018,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('lava lizards', 10, ['lava lizard'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'mongbat menace',
  title: 1073003, // Mongbat Menace!
  description: 1073033,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [
    slay('mongbats', 10, ['mongbat', 'vampire mongbat']),
    slay('greater mongbats', 4, ['greater mongbat']),
  ],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'necessitys mother',
  title: 1073906, // Necessity's Mother
  description: 1074096,
  refuse: 1073921,
  uncomplete: 1073952,
  complete: 1073977,
  objectives: [obtain('tinker tools', "tinker's tools", 10, { image: 0x1eb8 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'needs of many heartwood',
  title: 1072797, // Needs of the Many - The Heartwood
  description: 1072763,
  refuse: 1072768,
  uncomplete: 1072775,
  complete: 1074110,
  chain: 'spellweaving of heartwood',
  next: 'needs of many part heartwood',
  objectives: [obtain('cotton', 'bale of cotton', 10, { image: 0x0df9 })],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'needs of many part heartwood',
  title: 1072797, // Needs of the Many - The Heartwood
  description: 1072764,
  refuse: 1072769,
  uncomplete: 1072776,
  complete: 1074152,
  chain: 'spellweaving of heartwood',
  next: 'making contribution heartwood',
  objectives: [obtain('board', 'boards', 250, { image: 0x1bd7 })],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'new leadership',
  title: 1072905, // New Leadership
  description: 1072963,
  refuse: 1072973,
  uncomplete: 1072974,
  objectives: [
    slay("serpent's fang high executioner", 1, ['serpents fang high executioner'], {
      region: 'TheCitadel',
    }),
    slay("tiger's claw thief", 1, ['tigers claw thief', 'tigers claw master'], {
      region: 'TheCitadel',
    }),
    slay("dragon's flame mage", 1, ['dragons flame grand mage'], { region: 'TheCitadel' }),
  ],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'no good fish stealing',
  title: 1072251, // No Good, Fish Stealing ...
  description: 1072265,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('walruses', 10, ['walrus'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'nothing fancy',
  title: 1073911, // Nothing Fancy
  description: 1074101,
  refuse: 1073921,
  uncomplete: 1073957,
  complete: 1073978,
  objectives: [obtain('bascinet', 'bascinets', 15, { image: 0x140c })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'orc slaying',
  title: 1072986, // Orc Slaying
  description: 1073015,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('orcs', 8, ['orc', 'orc engineer']), slay('orc captains', 4, ['orc captain'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'orcish elite',
  title: 1073081, // Orcish Elite
  description: 1073571,
  refuse: 1073580,
  uncomplete: 1073591,
  objectives: [slay('orc bombers', 6, ['orc bomber']), slay('orc captain', 4, ['orc captain'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'overpopulation',
  title: 1072252, // Overpopulation
  description: 1072267,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('hinds', 10, ['hind', 'bravehorns mate'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'paroxysmus arcane daemons',
  title: 1073070, // Paroxysmus' Arcane Daemons
  description: 1074697,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('arcane daemons', 10, ['arcane daemon'], { region: 'Palace of Paroxysmus' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'paroxysmus daemons',
  title: 1073069, // Paroxysmus' Daemons
  description: 1074695,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('daemons', 10, ['daemon'], { region: 'Palace of Paroxysmus' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'paroxysmus moloch',
  title: 1073068, // Paroxysmus' Moloch
  description: 1074695,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('molochs', 3, ['moloch'], { region: 'Palace of Paroxysmus' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'paroxysmus succubi',
  title: 1073067, // Paroxysmus' Succubi
  description: 1074696,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('succubi', 3, ['succubus', 'szavetra'], { region: 'Palace of Paroxysmus' })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'patience',
  title: 1072753, // Patience
  description: 1072762,
  refuse: 1072767,
  uncomplete: 1072774,
  complete: 1074166,
  chain: 'spellweaving of heartwood',
  next: 'needs of many heartwood',
  objectives: [
    obtain('miniature mushroom', 'miniature mushrooms', 20, { image: 0x0d16, seconds: 3600 }),
  ],
  rewards: [{ name: 1074872 }],
});

mlQuest({
  key: 'plague lord',
  title: 1073061, // Plague Lord
  description: 1074692,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [
    slay('plague spawns', 10, ['plague spawn'], { region: 'Palace of Paroxysmus' }),
    slay('plague beasts', 3, ['plague beast'], { region: 'Palace of Paroxysmus' }),
  ],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'reptilian dentist',
  title: 1074280, // Reptilian Dentist
  description: 1074710,
  refuse: 1074723,
  uncomplete: 1074722,
  complete: 1074721,
  objectives: [obtain('coils fang', "coil's fang", 1)],
  rewards: [{ item: 'alchemist craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'roll the bones',
  title: 1073002, // Roll the Bones
  description: 1073011,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('patchwork skeletons', 8, ['patchwork skeleton'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'scale armor',
  title: 1074711, // Scale Armor
  description: 1074712,
  refuse: 1073580,
  uncomplete: 1074724,
  complete: 1074725,
  objectives: [
    obtain('thrashers tail', "thrasher's tail", 1),
    obtain('hydra scale', 'hydra scales', 10),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'shaking things up',
  title: 1073083, // Shaking Things Up
  description: 1073573,
  refuse: 1073580,
  uncomplete: 1073593,
  allObjectives: false,
  objectives: [
    slay('red solen warriors', 10, ['red solen warrior']),
    slay('black solen warriors', 10, ['black solen warrior']),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'simple bow',
  title: 1073877, // A Simple Bow
  description: 1074067,
  refuse: 1073921,
  uncomplete: 1073923,
  complete: 1073968,
  objectives: [obtain('bow', 'bows', 10, { image: 0x13b2 })],
  rewards: [{ item: 'fletcher craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'specimens',
  title: 1072999, // Specimens
  description: 1073032,
  refuse: 1072270,
  uncomplete: 1072271,
  allObjectives: false,
  objectives: [
    slay('red solen workers', 12, ['red solen worker']),
    slay('black solen workers', 12, ['black solen worker']),
  ],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'spirits',
  title: 1073076, // Spirits
  description: 1073566,
  refuse: 1073580,
  uncomplete: 1073586,
  allObjectives: false,
  objectives: [
    slay('spectres', 15, ['spectre']),
    slay('shades', 15, ['shade']),
    slay('wraiths', 15, ['wraith']),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'squishy',
  title: 1072998, // Squishy
  description: 1073031,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('slimes', 12, ['slime'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'stirring the nest',
  title: 1073087, // Stirring the Nest
  description: 1073577,
  refuse: 1073580,
  uncomplete: 1073597,
  allObjectives: false,
  objectives: [
    slay('red solen queens', 3, ['red solen queen']),
    slay('black solen queens', 3, ['black solen queen']),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'stop harping on me',
  title: 1073881, // Stop Harping on Me
  description: 1074071,
  refuse: 1073921,
  uncomplete: 1073927,
  complete: 1073969,
  objectives: [obtain('lap harp', 'lap harp', 20, { image: 0x0eb2 })],
  rewards: [{ item: 'carpenters craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'tale of tail',
  title: 1074726, // A Tale of Tail
  description: 1074727,
  refuse: 1074728,
  uncomplete: 1074729,
  complete: 1074730,
  objectives: [obtain('abscess tail', "abscess' tail", 1)],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'the afterlife',
  title: 1073073, // The Afterlife
  description: 1073563,
  refuse: 1073580,
  uncomplete: 1073583,
  objectives: [slay('mummies', 15, ['mummy'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'the ancient world',
  title: 1074534, // The Ancient World
  description: 1074535,
  refuse: 1074538,
  uncomplete: 1074539,
  complete: 1074542,
  chain: 'ancient world',
  next: 'the golden horn',
  completeMessage: 1074541,
  objectives: [obtain('map fragment', 'fragment of a map', 1)],
  rewards: [{ name: 1074876 }],
});

mlQuest({
  key: 'the bulwark',
  title: 1073912, // The Bulwark
  description: 1074102,
  refuse: 1073921,
  uncomplete: 1073958,
  complete: 1073978,
  objectives: [obtain('heater shield', 'heater shields', 10, { image: 0x1b76 })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'the far eye',
  title: 1073908, // The Far Eye
  description: 1074098,
  refuse: 1073921,
  uncomplete: 1073954,
  complete: 1073978,
  objectives: [obtain('spyglass', 'spyglasses', 20, { image: 0x14f5 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'the golden horn',
  title: 1074543, // The Golden Horn
  description: 1074545,
  refuse: 1074538,
  uncomplete: 1074547,
  complete: 1074549,
  chain: 'ancient world',
  next: 'bullish',
  objectives: [deliver('map fragment', 'fragment of a map', 1, 'braen', 'Braen (The Heartwood)')],
  rewards: [{ name: 1074876 }],
});

mlQuest({
  key: 'the king of clothing',
  title: 1073902, // The King of Clothing
  description: 1074092,
  refuse: 1073921,
  uncomplete: 1073948,
  complete: 1073974,
  objectives: [obtain('kilt', 'kilts', 10, { image: 0x1537 })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'the puffy shirt',
  title: 1073903, // The Puffy Shirt
  description: 1074093,
  refuse: 1073921,
  uncomplete: 1073949,
  complete: 1073973,
  objectives: [obtain('fancy shirt', 'fancy shirts', 10, { image: 0x1efd })],
  rewards: [{ item: 'tailors craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'the song of the wind',
  title: 1073910, // The Song of the Wind
  description: 1074100,
  refuse: 1073921,
  uncomplete: 1073956,
  complete: 1073980,
  objectives: [obtain('fancy wind chimes', 'fancy wind chimes', 10, { image: 0x2833 })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'theyll eat anything',
  title: 1072248, // They'll Eat Anything
  description: 1072262,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('pigs', 10, ['pig'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'theyre breeding like rabbits',
  title: 1072244, // They're Breeding Like Rabbits
  description: 1072259,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('rabbits', 10, ['rabbit'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'thinning the herd',
  title: 1072249, // Thinning the Herd
  description: 1072263,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('goats', 10, ['goat'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

mlQuest({
  key: 'three wishes',
  title: 1073660, // Three Wishes
  description: 1073699,
  refuse: 1073733,
  uncomplete: 1073740,
  objectives: [slay('efreets', 8, ['efreet'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'tick tock',
  title: 1073907, // Tick Tock
  description: 1074097,
  refuse: 1073921,
  uncomplete: 1073953,
  complete: 1073978,
  objectives: [obtain('clock', 'clock', 10, { image: 0x104b })],
  rewards: [{ item: 'tinkers craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'token of friendship',
  title: 1074293, // Token of Friendship
  description: 1074297,
  refuse: 1074310,
  uncomplete: 1074315,
  complete: 1074319,
  chain: 'summon fey',
  next: 'alliance',
  objectives: [deliver('gift for arielle', 'gift for Arielle', 1, 'arielle', 'Arielle')],
  rewards: [{ name: 1074874 }],
});

mlQuest({
  key: 'trog and his dog',
  title: 1074681, // A Trog and His Dog
  description: 1074680,
  refuse: 1074655,
  uncomplete: 1074682,
  complete: 1074683,
  objectives: [slay('lurg', 1, ['lurg']), slay('grobu', 1, ['grobu'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'troglodytes',
  title: 1074688, // Troglodytes!
  description: 1074689,
  refuse: 1074690,
  uncomplete: 1074691,
  objectives: [slay('troglodytes', 12, ['troglodyte', 'lurg'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'trolling for trolls',
  title: 1072985, // Trolling for Trolls
  description: 1073014,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('trolls', 10, ['troll', 'cave troll'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'undead mages',
  title: 1073080, // Undead Mages
  description: 1073570,
  refuse: 1073580,
  uncomplete: 1073590,
  allObjectives: false,
  objectives: [
    slay('bone mages', 10, ['bone magi', 'master jonath', 'master mikael']),
    slay('skeletal mages', 10, ['skeletal mage']),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'unholy construct',
  title: 1073666, // Unholy Construct
  description: 1073705,
  refuse: 1073733,
  uncomplete: 1073746,
  complete: 1073787,
  objectives: [slay('golems', 10, ['golem', 'gadgetry table golem', 'clay golem'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'unholy knights',
  title: 1073075, // Unholy Knights
  description: 1073565,
  refuse: 1073580,
  uncomplete: 1073585,
  allObjectives: false,
  objectives: [
    slay('bone knights', 16, ['bone knight']),
    slay('skeletal knights', 16, ['skeletal knight', 'lady jennifyr', 'lady marai', 'sir patrick']),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'voracious plants',
  title: 1073001, // Voracious Plants
  description: 1073024,
  refuse: 1073019,
  uncomplete: 1072271,
  objectives: [slay('corpsers', 8, ['corpser']), slay('swamp tentacles', 2, ['swamp tentacle'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'warrior caste',
  title: 1073078, // Warrior Caste
  description: 1073568,
  refuse: 1073580,
  uncomplete: 1073588,
  objectives: [slay('terathan warriors', 10, ['terathan warrior'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'wild boar cull',
  title: 1072245, // Wild Boar Cull
  description: 1072260,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('boars', 10, ['boar'])],
  rewards: [{ item: 'small trinket bag', name: 1072268 }],
});

chain('spellweaving of heartwood', [
  'patience',
  'needs of many heartwood',
  'needs of many part heartwood',
  'making contribution heartwood',
  'unnatural creations',
]);
chain('ancient world', ['the ancient world', 'the golden horn', 'bullish', 'lost civilization']);
chain('summon fey', ['friend of the fey', 'token of friendship', 'alliance']);

mlQuester('acob', {
  quests: [
    'overpopulation',
    'wild boar cull',
    'new leadership',
    'ex assassins',
    'extinguishing the flame',
    'death to the ninja',
    'crime and punishment',
  ],
});
mlQuester('aeluva', { quests: ['patience'] });
mlQuester('ahie', {
  quests: [
    'the king of clothing',
    'the puffy shirt',
    'from the gaultier collection',
    'hute couture',
  ],
});
mlQuester('alejaha', { quests: ['its elemental'] });
mlQuester('aniel', { quests: ['glassy foe', 'circle of life', 'dust to dust', 'arch support'] });
mlQuester('anolly', { quests: ['stop harping on me', 'the far eye', 'nothing fancy'] });
mlQuester('aulan', {
  quests: [
    'creepy crawlies',
    'voracious plants',
    'gibber jabber',
    'animated monstrosity',
    'birds of a feather',
    'frightmares',
    'molten reptiles',
    'bloody nuisance',
    'blood suckers',
  ],
});
mlQuester('braen', { quests: ['unholy construct'] });
mlQuester('brinnae', {
  quests: [
    'evil eye',
    'impish delights',
    'stirring the nest',
    'undead mages',
    'the afterlife',
    'friendly neighborhood spiderkiller',
    'gargoyles wrath',
    'three wishes',
    'forked tongue',
    'circle of life',
    'mongbat menace',
  ],
});
mlQuester('broolol', { quests: ['the ancient world'] });
mlQuester('caelas', { quests: ['warrior caste', 'big worms', 'its elemental', 'orcish elite'] });
mlQuester('cailla', {
  quests: [
    'king of bears',
    'specimens',
    'dead man walking',
    'spirits',
    'roll the bones',
    'its ghastly job',
    'troglodytes',
    'unholy knights',
    'friendly neighborhood spiderkiller',
    'feather in yer cap',
    'tale of tail',
    'trog and his dog',
  ],
});
mlQuester('calendor', { quests: ['dreadhorn'] });
mlQuester('ciala', { quests: ['glassy foe', 'circle of life', 'dust to dust', 'arch support'] });
mlQuester('cillitha', {
  quests: [
    'lethal darts',
    'simple bow',
    'ingenious archery part one',
    'ingenious archery part two',
    'ingenious archery part three',
    'stop harping on me',
  ],
});
mlQuester('clehin', {
  quests: ['creepy crawlies', 'mongbat menace', 'specimens', 'thinning the herd'],
});
mlQuester('cloorne', {
  quests: [
    'squishy',
    'big job',
    'trolling for trolls',
    'orc slaying',
    'cold hearted',
    'creepy crawlies',
    'forked tongues',
  ],
});
mlQuester('jusae', {
  quests: [
    'lethal darts',
    'simple bow',
    'ingenious archery part one',
    'ingenious archery part two',
    'ingenious archery part three',
    'stop harping on me',
  ],
});
mlQuester('landy', {
  quests: ['creepy crawlies', 'mongbat menace', 'specimens', 'thinning the herd'],
});
mlQuester('lohn', {
  quests: ['cuts both ways', 'dragon protection', 'nothing fancy', 'the bulwark'],
});
mlQuester('mielan', { quests: ['circle of life'] });
mlQuester('nillaen', {
  quests: [
    'paroxysmus succubi',
    'paroxysmus moloch',
    'paroxysmus daemons',
    'paroxysmus arcane daemons',
    'caustic combo',
    'plague lord',
  ],
});
mlQuester('olla', {
  quests: ['cuts both ways', 'dragon protection', 'nothing fancy', 'the bulwark'],
});
mlQuester('ryal', { quests: ['daemonic prism', 'how many heads', 'glassy foe', 'hailstorm'] });
mlQuester('salaenih', {
  quests: [
    'warrior caste',
    'shaking things up',
    'arachnophobia',
    'squishy',
    'big job',
    'voracious plants',
    'specimens',
    'cold hearted',
    'mini swamp thing',
    'animated monstrosity',
  ],
});
mlQuester('saril', {
  quests: [
    'theyre breeding like rabbits',
    'thinning the herd',
    'theyll eat anything',
    'no good fish stealing',
    'hero in the making',
    'wild boar cull',
    'forced migration',
    'bullfighting sort of',
    'fine feast',
    'overpopulation',
    'dead man walking',
    'forked tongues',
    'trolling for trolls',
    'filthy pests',
  ],
});
mlQuester('siarra', { quests: ['all that glitters is not good'] });
mlQuester('sleen', {
  quests: [
    'arch support',
    'stop harping on me',
    'the far eye',
    'necessitys mother',
    'tick tock',
    'from the gaultier collection',
    'reptilian dentist',
  ],
});
mlQuester('synaeva', { quests: ['friend of the fey'] });
mlQuester('tamm', {
  quests: [
    'theyre breeding like rabbits',
    'thinning the herd',
    'theyll eat anything',
    'no good fish stealing',
    'hero in the making',
    'wild boar cull',
    'forced migration',
    'bullfighting sort of',
    'fine feast',
    'overpopulation',
    'dead man walking',
    'forked tongues',
    'trolling for trolls',
  ],
});
mlQuester('thallary', {
  quests: ['scale armor', 'the puffy shirt', 'from the gaultier collection', 'hute couture'],
});
mlQuester('tholef', { quests: ['the song of the wind', 'beer goggles', 'message in bottle'] });
mlQuester('tillanil', { quests: ['the song of the wind', 'beer goggles', 'message in bottle'] });
mlQuester('unoelil', { quests: ['stop harping on me', 'the far eye', 'nothing fancy'] });
mlQuester('vilo', {
  quests: [
    'industrious as an ant lion',
    'chill in the air',
    'tale of tail',
    'dead man walking',
    'specimens',
    'friendly neighborhood spiderkiller',
    'its ghastly job',
    'unholy construct',
    'king of bears',
    'unholy knights',
    'feather in yer cap',
    'roll the bones',
  ],
});
mlQuester('waelian', {
  quests: [
    'arch support',
    'stop harping on me',
    'the far eye',
    'necessitys mother',
    'tick tock',
    'from the gaultier collection',
  ],
});

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('acob', acob),
  creature('aeluva', aeluva),
  creature('ahie', ahie),
  creature('alejaha', alejaha),
  creature('aniel', aniel),
  creature('anolly', anolly),
  creature('aulan', aulan),
  creature('braen', braen),
  creature('brinnae', brinnae),
  creature('broolol', broolol),
  creature('caelas', caelas),
  creature('cailla', cailla),
  creature('calendor', calendor),
  creature('ciala', ciala),
  creature('cillitha', cillitha),
  creature('clehin', clehin),
  creature('cloorne', cloorne),
  creature('jusae', jusae),
  creature('landy', landy),
  creature('lohn', lohn),
  creature('mielan', mielan),
  creature('nillaen', nillaen),
  creature('olla', olla),
  creature('ryal', ryal),
  creature('salaenih', salaenih),
  creature('saril', saril),
  creature('siarra', siarra),
  creature('sleen', sleen),
  creature('synaeva', synaeva),
  creature('tamm', tamm),
  creature('thallary', thallary),
  creature('tholef', tholef),
  creature('tillanil', tillanil),
  creature('unoelil', unoelil),
  creature('vilo', vilo),
  creature('waelian', waelian),
];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('abscess tail', { name: "Abscess' Tail", graphic: 0x1a9d, hue: 0x051d, since: 'ml' }), // 1074231
  item('coils fang', { name: "Coil's Fang", graphic: 0x10e8, hue: 0x0487, since: 'ml' }), // 1074229
  item('gaman horns', { name: 'Gaman Horns', graphic: 0x1084, hue: 0x0395, since: 'ml' }), // 1074557
  item('gift for arielle', { name: 'gift for arielle', graphic: 0x1882, hue: 0x02c4, since: 'ml' }), // 1074356
  item('hydra scale', { name: 'A hydra scale', graphic: 0x26b4, hue: 0x00c2, since: 'ml' }), // 1074760
  item('map fragment', { name: 'Fragment of a Map', graphic: 0x14ed, since: 'ml' }), // 1074533
  item('miniature mushroom', { name: 'Miniature mushroom', graphic: 0x0d16, since: 'ml' }), // 1073138
  item('minotaur artifact', {
    name: 'Minotaur Artifact',
    graphic: 0x0b46,
    alsoGraphics: [0x0b48, 0x09ed],
    hue: 0x0100,
    since: 'ml',
  }), // 1074826
  item('salivas feather', { name: "Saliva's Feather", graphic: 0x1020, hue: 0x005c, since: 'ml' }), // 1074234
  item('thrashers tail', { name: "Thrasher's Tail", graphic: 0x1a9d, hue: 0x0455, since: 'ml' }), // 1074230
];
