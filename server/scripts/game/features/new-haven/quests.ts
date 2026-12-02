import { creature } from '@uojs/server/scripting';
import { apprentice, mlQuest, mlQuester, obtain, slay } from '../../quests/_ml-quests.ts';
import aldenArmstrong from './people/_alden-armstrong.ts';
import alefian from './people/_alefian.ts';
import andreasVesalius from './people/_andreas-vesalius.ts';
import avicenna from './people/_avicenna.ts';
import chiyo from './people/_chiyo.ts';
import churchill from './people/_churchill.ts';
import dimethro from './people/_dimethro.ts';
import gustar from './people/_gustar.ts';
import jacob from './people/_jacob.ts';
import jillian from './people/_jillian.ts';
import jockles from './people/_jockles.ts';
import jun from './people/_jun.ts';
import mithneral from './people/_mithneral.ts';
import recaro from './people/_recaro.ts';
import sarsmeaSmythe from './people/_sarsmea-smythe.ts';
import tylAriadne from './people/_tyl-ariadne.ts';
import walker from './people/_walker.ts';
import andric from './people/_andric.ts';
import asandos from './people/_asandos.ts';
import clairesse from './people/_clairesse.ts';
import gervis from './people/_gervis.ts';
import hargrove from './people/_hargrove.ts';
import kashiel from './people/_kashiel.ts';
import lowel from './people/_lowel.ts';
import lyle from './people/_lyle.ts';
import mugg from './people/_mugg.ts';
import nibbet from './people/_nibbet.ts';
import norton from './people/_norton.ts';

/**
 * Mondain's Legacy's quests of New Haven, on Trammel: its skill trainers and craftsmen: 37 quests, the
 * givers who offer them (each as its look in game/features/new-haven/people/
 * has it).
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'bakers dozen',
  title: 1075478, // Baker's Dozen
  description: 1075479,
  refuse: 1075480,
  uncomplete: 1072271,
  complete: 1075481,
  objectives: [obtain(0x103f /* cookie mix */, 'cookie mix', 5, { image: 0x103f })],
  rewards: [{ item: 'chefs satchel', name: 1074282 }],
});

mlQuest({
  key: 'battered bucklers',
  title: 1075511, // Battered Bucklers
  description: 1075512,
  refuse: 1075514,
  uncomplete: 1075515,
  complete: 1075516,
  objectives: [obtain('buckler', 'buckler', 10, { image: 0x1b73 })],
  rewards: [{ item: 'smiths satchel', name: 1074282 }],
});

mlQuest({
  key: 'becoming one with the shadows',
  title: 1078164, // Becoming One With The Shadows
  description: 1078168,
  refuse: 1078169,
  uncomplete: 1078170,
  complete: 1078172,
  doneOnce: true,
  completeMessage: 1078171,
  objectives: [apprentice('Hiding', 50, { area: 'Haven Dojo', enter: 1078166, leave: 1078167 })],
  rewards: [{ item: 'bag of smoke bombs', name: 1078173 }],
  canOffer: (who) => who.baseSkill('Hiding') < 50,
});

mlQuest({
  key: 'bruises bandages and blood',
  title: 1077676, // Bruises, Bandages and Blood
  description: 1077679,
  refuse: 1077680,
  uncomplete: 1077681,
  complete: 1077683,
  doneOnce: true,
  completeMessage: 1077682,
  objectives: [
    apprentice('Healing', 50, { area: 'Old Haven Training', enter: 1077677, leave: 1077678 }),
  ],
  rewards: [{ item: 'healers touch', name: 1077684 }],
  canOffer: (who) => who.baseSkill('Healing') < 50,
});

mlQuest({
  key: 'channeling the supernatural',
  title: 1078044, // Channeling the Supernatural
  description: 1078047,
  refuse: 1078048,
  uncomplete: 1078049,
  complete: 1078051,
  doneOnce: true,
  completeMessage: 1078050,
  objectives: [
    apprentice('Spirit Speak', 50, { area: 'Old Haven Training', enter: 1078045, leave: 1078046 }),
  ],
  rewards: [{ item: 'bag of necro reagents', name: 1078053 }],
  canOffer: (who) => who.baseSkill('Spirit Speak') < 50,
});

mlQuest({
  key: 'chop chop on the double',
  title: 1075537, // Chop Chop, On The Double!
  description: 1075538,
  refuse: 1072981,
  uncomplete: 1072271,
  complete: 1075539,
  restartDelay: 180,
  objectives: [obtain('log', 'log', 60, { image: 0x1bdd })],
  rewards: [{ item: 'lumberjacks satchel', name: 1074282 }],
});

mlQuest({
  key: 'cleansing old haven',
  title: 1077719, // Cleansing Old Haven
  description: 1077722,
  refuse: 1077723,
  uncomplete: 1077724,
  complete: 1077726,
  doneOnce: true,
  completeMessage: 1077725,
  objectives: [
    apprentice('Chivalry', 50, { area: 'Old Haven Training', enter: 1077720, leave: 1077721 }),
  ],
  rewards: [{ item: 'bulwark leggings', name: 1077727 }],
  canOffer: (who) => who.baseSkill('Chivalry') < 50,
});

mlQuest({
  key: 'clockwork puzzle',
  title: 1075535, // A clockwork puzzle
  description: 1075534,
  refuse: 1072981,
  uncomplete: 1072271,
  complete: 1075536,
  restartDelay: 180,
  objectives: [obtain('clock parts', 'clock parts', 5, { image: 0x104f })],
  rewards: [{ item: 'tinkers satchel', name: 1074282 }],
});

mlQuest({
  key: 'comfortable seating',
  title: 1075517, // Comfortable Seating
  description: 1075518,
  refuse: 1072687,
  uncomplete: 1075509,
  complete: 1074720,
  objectives: [obtain(0x0b5b /* bamboo chair */, 'straw chair', 1, { image: 0x0b5b })],
  rewards: [{ item: 'carpenters satchel', name: 1074282 }],
});

mlQuest({
  key: 'crushing bones and taking names',
  title: 1078070, // Crushing Bones and Taking Names
  description: 1078065,
  refuse: 1078066,
  uncomplete: 1078067,
  complete: 1078069,
  doneOnce: true,
  completeMessage: 1078068,
  objectives: [
    apprentice('Mace Fighting', 50, { area: 'Old Haven Training', enter: 1078063, leave: 1078064 }),
  ],
  rewards: [{ item: 'churchills war mace', name: 1078062 }],
  canOffer: (who) => who.baseSkill('Mace Fighting') < 50,
});

mlQuest({
  key: 'defying the arcane',
  title: 1077621, // Defying the Arcane
  description: 1077623,
  refuse: 1077624,
  uncomplete: 1077632,
  complete: 1077626,
  doneOnce: true,
  completeMessage: 1077625,
  objectives: [
    apprentice('Resisting Spells', 50, {
      area: 'Old Haven Training',
      enter: 1077494,
      leave: 1077588,
    }),
  ],
  rewards: [{ item: 'bracelet of resilience', name: 1077627 }],
  canOffer: (who) => who.baseSkill('Resisting Spells') < 50,
});

mlQuest({
  key: 'delicious fishes',
  title: 1075555, // Delicious Fishes
  description: 1075556,
  refuse: 1075558,
  uncomplete: 1075559,
  complete: 1075560,
  restartDelay: 180,
  objectives: [obtain([0x09cc, 0x09cd, 0x09ce, 0x09cf] /* fish */, 'fish', 5, { image: 0x09cc })],
  rewards: [{ item: 'peppercorn fishsteak', amount: 3, name: 1075557 }],
});

mlQuest({
  key: 'en guarde',
  title: 1078186, // En Guarde!
  description: 1078190,
  refuse: 1078191,
  uncomplete: 1078192,
  complete: 1078194,
  doneOnce: true,
  completeMessage: 1078193,
  objectives: [
    apprentice('Fencing', 50, { area: 'Old Haven Training', enter: 1078188, leave: 1078189 }),
  ],
  rewards: [{ item: 'recaros riposte', name: 1078195 }],
  canOffer: (who) => who.baseSkill('Fencing') < 50,
});

mlQuest({
  key: 'eyes of ranger',
  title: 1078211, // Eyes of a Ranger
  description: 1078217,
  refuse: 1078218,
  uncomplete: 1078219,
  complete: 1078221,
  doneOnce: true,
  completeMessage: 1078220,
  objectives: [
    apprentice('Tracking', 50, { area: 'Enhanced Tracking Skill', enter: 1078215, leave: 1078216 }),
  ],
  rewards: [{ item: 'walkers leggings', name: 1078222 }],
  canOffer: (who) => who.baseSkill('Tracking') < 50,
});

mlQuest({
  key: 'its hammer time',
  title: 1077732, // It's Hammer Time!
  description: 1077735,
  refuse: 1077736,
  uncomplete: 1077737,
  complete: 1077739,
  doneOnce: true,
  completeMessage: 1077738,
  objectives: [
    apprentice('Blacksmithy', 50, { area: "Gorge's Shop", enter: 1077733, leave: 1077734 }),
  ],
  rewards: [{ item: 'hammer of hephaestus', name: 1077740 }],
  canOffer: (who) => who.baseSkill('Blacksmithy') < 50,
});

mlQuest({
  key: 'know thine enemy',
  title: 1077685, // Knowing Thine Enemy
  description: 1077688,
  refuse: 1077689,
  uncomplete: 1077690,
  complete: 1077692,
  doneOnce: true,
  completeMessage: 1077691,
  objectives: [
    apprentice('Anatomy', 50, { area: 'Old Haven Training', enter: 1077686, leave: 1077687 }),
  ],
  rewards: [{ item: 'tunic of guarding', name: 1077693 }],
  canOffer: (who) => who.baseSkill('Anatomy') < 50,
});

mlQuest({
  key: 'more ore please',
  title: 1075530, // More Ore Please
  description: 1075529,
  refuse: 1075531,
  uncomplete: 1075532,
  complete: 1075533,
  objectives: [obtain('ore', 'iron ore', 5, { image: 0x19b9 })],
  rewards: [{ item: 'miners quest satchel', name: 1074282 }],
});

mlQuest({
  key: 'scholarly task',
  title: 1077603, // A Scholarly Task
  description: 1077604,
  refuse: 1077605,
  uncomplete: 1077629,
  complete: 1077607,
  doneOnce: true,
  completeMessage: 1077606,
  objectives: [
    apprentice('Evaluating Intelligence', 50, {
      area: 'Old Haven Training',
      enter: 1077491,
      leave: 1077585,
    }),
  ],
  rewards: [{ item: 'ring of the savant', name: 1077608 }],
  canOffer: (who) => who.baseSkill('Evaluating Intelligence') < 50,
});

mlQuest({
  key: 'scribing arcane knowledge',
  title: 1077615, // Scribing Arcane Knowledge
  description: 1077616,
  refuse: 1077617,
  uncomplete: 1077631,
  complete: 1077619,
  doneOnce: true,
  completeMessage: 1077618,
  objectives: [
    apprentice('Inscription', 50, { area: 'Haven Library', enter: 1077493, leave: 1077587 }),
  ],
  rewards: [{ item: 'hallowed spellbook', name: 1077620 }],
  canOffer: (who) => who.baseSkill('Inscription') < 50,
});

mlQuest({
  key: 'shot an arrow into the air',
  title: 1075486, // I Shot an Arrow Into the Air...
  description: 1075482,
  refuse: 1075483,
  uncomplete: 1075484,
  objectives: [slay('sheep', 10, ['sheep'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'split ends',
  title: 1075506, // Split Ends
  description: 1075507,
  refuse: 1075508,
  uncomplete: 1072271,
  complete: 1072272,
  objectives: [obtain('arrow', 'arrow', 20, { image: 0x0f3f })],
  rewards: [{ item: 'fletchers satchel', name: 1074282 }],
});

mlQuest({
  key: 'stitch in time',
  title: 1075523, // A Stitch in Time
  description: 1075522,
  refuse: 1075526,
  uncomplete: 1075527,
  complete: 1075528,
  restartDelay: 120,
  objectives: [obtain('fancy dress', 'fancy dress', 1, { image: 0x1eff })],
  rewards: [
    { item: 'old ring', name: 1075524 },
    { item: 'old necklace', name: 1075525 },
  ],
});

mlQuest({
  key: 'stopping the world',
  title: 1077597, // Stopping the World
  description: 1077598,
  refuse: 1077599,
  uncomplete: 1077628,
  complete: 1077601,
  doneOnce: true,
  completeMessage: 1077600,
  objectives: [
    apprentice('Meditation', 50, { area: 'Old Haven Training', enter: 1077490, leave: 1077584 }),
  ],
  rewards: [{ item: 'philosophers hat', name: 1077602 }],
  canOffer: (who) => who.baseSkill('Meditation') < 50,
});

mlQuest({
  key: 'swift as an arrow',
  title: 1078201, // Swift as an Arrow
  description: 1078205,
  refuse: 1078206,
  uncomplete: 1078207,
  complete: 1078209,
  doneOnce: true,
  completeMessage: 1078208,
  objectives: [
    apprentice('Archery', 50, { area: 'Old Haven Training', enter: 1078203, leave: 1078204 }),
  ],
  rewards: [{ item: 'heartseeker', name: 1078210 }],
  canOffer: (who) => who.baseSkill('Archery') < 50,
});

mlQuest({
  key: 'the allure of dark magic',
  title: 1078036, // The Allure of Dark Magic
  description: 1078039,
  refuse: 1078040,
  uncomplete: 1078041,
  complete: 1078043,
  doneOnce: true,
  completeMessage: 1078042,
  objectives: [
    apprentice('Necromancy', 50, { area: 'Old Haven Training', enter: 1078037, leave: 1078038 }),
  ],
  rewards: [{ item: 'complete necromancer spellbook', name: 1078052 }],
  canOffer: (who) => who.baseSkill('Necromancy') < 50,
});

mlQuest({
  key: 'the art of stealth',
  title: 1078154, // The Art of Stealth
  description: 1078158,
  refuse: 1078159,
  uncomplete: 1078160,
  complete: 1078162,
  doneOnce: true,
  completeMessage: 1078161,
  objectives: [
    apprentice('Ninjitsu', 50, { area: 'Old Haven Training', enter: 1078156, leave: 1078157 }),
  ],
  rewards: [{ item: 'silver serpent blade', name: 1078163 }],
  canOffer: (who) => who.baseSkill('Ninjitsu') < 50,
});

mlQuest({
  key: 'the art of war',
  title: 1077667, // The Art of War
  description: 1077670,
  refuse: 1077671,
  uncomplete: 1077672,
  complete: 1077674,
  doneOnce: true,
  completeMessage: 1077673,
  objectives: [
    apprentice('Tactics', 50, { area: 'Old Haven Training', enter: 1077668, leave: 1077669 }),
  ],
  rewards: [{ item: 'arms of armstrong', name: 1077675 }],
  canOffer: (who) => who.baseSkill('Tactics') < 50,
});

mlQuest({
  key: 'the delucians lost mine',
  title: 1077750, // The Delucian�s Lost Mine
  description: 1077753,
  refuse: 1077754,
  uncomplete: 1077755,
  complete: 1077757,
  doneOnce: true,
  completeMessage: 1077756,
  objectives: [
    apprentice('Mining', 50, { area: 'Haven Mountains', enter: 1077751, leave: 1077752 }),
  ],
  rewards: [{ item: 'jacobs pickaxe', name: 1077758 }],
  canOffer: (who) => who.baseSkill('Mining') < 50,
});

mlQuest({
  key: 'the inner warrior',
  title: 1077696, // The Inner Warrior
  description: 1077699,
  refuse: 1077700,
  uncomplete: 1077701,
  complete: 1077703,
  doneOnce: true,
  completeMessage: 1077702,
  objectives: [
    apprentice('Focus', 50, { area: 'Old Haven Training', enter: 1077697, leave: 1077698 }),
  ],
  rewards: [{ item: 'clasp of concentration', name: 1077695 }],
  canOffer: (who) => who.baseSkill('Focus') < 50,
});

mlQuest({
  key: 'the mages apprentice',
  title: 1077576, // The Mage's Apprentice
  description: 1077577,
  refuse: 1077578,
  uncomplete: 1077579,
  complete: 1077581,
  doneOnce: true,
  completeMessage: 1077580,
  objectives: [
    apprentice('Magery', 50, { area: 'Old Haven Training', enter: 1077489, leave: 1077583 }),
  ],
  rewards: [{ item: 'ember staff', name: 1077582 }],
  canOffer: (who) => who.baseSkill('Magery') < 50,
});

mlQuest({
  key: 'the pen is mightier',
  title: 1075542, // The Pen is Mightier
  description: 1075543,
  refuse: 1075546,
  uncomplete: 1075547,
  complete: 1075548,
  restartDelay: 180,
  objectives: [obtain(0x1f4c /* recall scroll */, 'recall scroll', 5, { image: 0x1f4c })],
  rewards: [{ item: 'red leather book', name: 1075545 }],
});

mlQuest({
  key: 'the right tool for the job',
  title: 1077741, // The Right Tool for the Job
  description: 1077744,
  refuse: 1077745,
  uncomplete: 1077746,
  complete: 1077748,
  doneOnce: true,
  completeMessage: 1077747,
  objectives: [
    apprentice('Tinkering', 50, {
      area: 'Springs And Things Workshop',
      enter: 1077742,
      leave: 1077743,
    }),
  ],
  rewards: [{ item: 'amelias toolbox', name: 1077749 }],
  canOffer: (who) => who.baseSkill('Tinkering') < 50,
});

mlQuest({
  key: 'the rudiments of self defense',
  title: 1077609, // The Rudiments of Self Defense
  description: 1077610,
  refuse: 1077611,
  uncomplete: 1077630,
  complete: 1077613,
  doneOnce: true,
  completeMessage: 1077612,
  objectives: [
    apprentice('Wrestling', 50, { area: 'Old Haven Training', enter: 1077492, leave: 1077586 }),
  ],
  rewards: [{ item: 'gloves of safeguarding', name: 1077614 }],
  canOffer: (who) => who.baseSkill('Wrestling') < 50,
});

mlQuest({
  key: 'the way of the blade',
  title: 1077658, // The way of The Blade
  description: 1077661,
  refuse: 1077662,
  uncomplete: 1077663,
  complete: 1077665,
  doneOnce: true,
  completeMessage: 1077664,
  objectives: [
    apprentice('Swordsmanship', 50, { area: 'Old Haven Training', enter: 1077659, leave: 1077660 }),
  ],
  rewards: [{ item: 'jockles quicksword', name: 1077666 }],
  canOffer: (who) => who.baseSkill('Swordsmanship') < 50,
});

mlQuest({
  key: 'the way of the samurai',
  title: 1078007, // The Way of the Samurai
  description: 1078010,
  refuse: 1078011,
  uncomplete: 1078012,
  complete: 1078014,
  doneOnce: true,
  completeMessage: 1078013,
  objectives: [
    apprentice('Bushido', 50, { area: 'Old Haven Training', enter: 1078008, leave: 1078009 }),
  ],
  rewards: [{ item: 'the dragons tail', name: 1078015 }],
  canOffer: (who) => who.baseSkill('Bushido') < 50,
});

mlQuest({
  key: 'thou and thine shield',
  title: 1077704, // Thou and Thine Shield
  description: 1077707,
  refuse: 1077708,
  uncomplete: 1077709,
  complete: 1077711,
  doneOnce: true,
  completeMessage: 1077710,
  objectives: [
    apprentice('Parrying', 50, { area: 'Old Haven Training', enter: 1077705, leave: 1077706 }),
  ],
  rewards: [{ item: 'escutcheon de ariadne', name: 1077694 }],
  canOffer: (who) => who.baseSkill('Parrying') < 50,
});

mlQuest({
  key: 'walking silently',
  title: 1078174, // Walking Silently
  description: 1078178,
  refuse: 1078179,
  uncomplete: 1078180,
  complete: 1078182,
  doneOnce: true,
  completeMessage: 1078181,
  objectives: [
    apprentice('Stealth', 50, { area: 'Old Haven Training', enter: 1078176, leave: 1078177 }),
  ],
  rewards: [{ item: 'twilight jacket', name: 1078183 }],
  canOffer: (who) => who.baseSkill('Stealth') < 50,
});

mlQuester('aelorn', { quests: ['cleansing old haven'], callouts: [1078133], nothing: 1077772 });
mlQuester('alden armstrong', { quests: ['the art of war'], callouts: [1078136], nothing: 1077772 });
mlQuester('alefian', { quests: ['defying the arcane'], callouts: [1078130], nothing: 1077772 });
mlQuester('amelia', {
  quests: ['the right tool for the job'],
  callouts: [1078123],
  nothing: 1077772,
});
mlQuester('andreas vesalius', {
  quests: ['know thine enemy'],
  callouts: [1078138],
  nothing: 1077772,
});
mlQuester('avicenna', {
  quests: ['bruises bandages and blood'],
  callouts: [1078137],
  nothing: 1077772,
});
mlQuester('chiyo', {
  quests: ['becoming one with the shadows'],
  callouts: [1078165],
  nothing: 1077772,
});
mlQuester('churchill', {
  quests: ['crushing bones and taking names'],
  callouts: [1078141],
  nothing: 1077772,
});
mlQuester('dimethro', {
  quests: ['the rudiments of self defense'],
  callouts: [1078128],
  nothing: 1077772,
});
mlQuester('george hephaestus', {
  quests: ['its hammer time'],
  callouts: [1078122],
  nothing: 1077772,
});
mlQuester('gustar', { quests: ['stopping the world'], callouts: [1078126], nothing: 1077772 });
mlQuester('hamato', { quests: ['the way of the samurai'], callouts: [1078134], nothing: 1077772 });
mlQuester('jacob', { quests: ['the delucians lost mine'], callouts: [1078124], nothing: 1077772 });
mlQuester('jillian', {
  quests: ['scribing arcane knowledge'],
  callouts: [1078129],
  nothing: 1077772,
});
mlQuester('jockles', { quests: ['the way of the blade'], callouts: [1078135], nothing: 1077772 });
mlQuester('jun', { quests: ['walking silently'], callouts: [1078175], nothing: 1077772 });
mlQuester('kaelynna', { quests: ['the mages apprentice'], callouts: [1078125], nothing: 1077772 });
mlQuester('mithneral', { quests: ['scholarly task'], callouts: [1078127], nothing: 1077772 });
mlQuester('morganna', {
  quests: ['channeling the supernatural'],
  callouts: [1078132],
  nothing: 1077772,
});
mlQuester('mulcivikh', {
  quests: ['the allure of dark magic'],
  callouts: [1078131],
  nothing: 1077772,
});
mlQuester('recaro', { quests: ['en guarde'], callouts: [1078187], nothing: 1077772 });
mlQuester('robyn', { quests: ['swift as an arrow'], callouts: [1078202], nothing: 1077772 });
mlQuester('ryuichi', { quests: ['the art of stealth'], callouts: [1078155], nothing: 1077772 });
mlQuester('sarsmea smythe', {
  quests: ['the inner warrior'],
  callouts: [1078139],
  nothing: 1077772,
});
mlQuester('tyl ariadne', {
  quests: ['thou and thine shield'],
  callouts: [1078140],
  nothing: 1077772,
});
mlQuester('walker', {
  quests: ['eyes of ranger'],
  callouts: [1078212, 1078213, 1078214],
  nothing: 1077772,
});
mlQuester('andric', { quests: ['split ends'] });
mlQuester('asandos', { quests: ['bakers dozen'] });
mlQuester('clairesse', { quests: ['stitch in time'] });
mlQuester('gervis', { quests: ['battered bucklers'] });
mlQuester('hargrove', { quests: ['chop chop on the double'] });
mlQuester('kashiel', { quests: ['shot an arrow into the air'] });
mlQuester('lowel', { quests: ['comfortable seating'] });
mlQuester('lyle', { quests: ['the pen is mightier'] });
mlQuester('mugg', { quests: ['more ore please'] });
mlQuester('nibbet', { quests: ['clockwork puzzle'] });
mlQuester('norton', { quests: ['delicious fishes'] });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('alden armstrong', aldenArmstrong),
  creature('alefian', alefian),
  creature('andreas vesalius', andreasVesalius),
  creature('avicenna', avicenna),
  creature('chiyo', chiyo),
  creature('churchill', churchill),
  creature('dimethro', dimethro),
  creature('gustar', gustar),
  creature('jacob', jacob),
  creature('jillian', jillian),
  creature('jockles', jockles),
  creature('jun', jun),
  creature('mithneral', mithneral),
  creature('recaro', recaro),
  creature('sarsmea smythe', sarsmeaSmythe),
  creature('tyl ariadne', tylAriadne),
  creature('walker', walker),
  creature('andric', andric),
  creature('asandos', asandos),
  creature('clairesse', clairesse),
  creature('gervis', gervis),
  creature('hargrove', hargrove),
  creature('kashiel', kashiel),
  creature('lowel', lowel),
  creature('lyle', lyle),
  creature('mugg', mugg),
  creature('nibbet', nibbet),
  creature('norton', norton),
];
