import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { hueColour } from '../../src/admin/window-art.ts';
import { checkWindowPreview } from '../../src/admin/window-checks.ts';
import { ClientArt } from '../../src/world/client-art.ts';
import { loadMetrics, useClientMetrics } from '../../src/world/client-metrics.ts';
import { checkTheme, previewSets, themes, type CheckRule } from '../../scripts/game/_ui/index.ts';
// The game's scripts, read for what they declare: every window's previews.
import './game.ts';

/**
 * What the tests of the layout checker share (ui-checker.test.ts, and the parts of the check
 * against the client's own art, ui-checker-art-*.test.ts): the errors known and left, how
 * findings are held to them, and the check of every preview in every theme.
 */

/**
 * Errors the previews may have, each with why it is left: the game's own
 * windows kept as the game draws them, and what the tests' made-up art makes.
 * One the library's component of a game's window makes is known by the
 * component (the finding's `components`), for every window drawn with it;
 * the rest by the window.
 */
export const KNOWN: readonly ({
  rule: CheckRule;
  why: string;
  art?: 'made-up' | 'client';
} & ({ window: string } | { component: string }))[] = [
  {
    component: 'accessWindow house',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Set Access window: its round arrows (4005, 22 tall) are 20 apart",
  },
  {
    component: 'stoneConfirm',
    rule: 'outside',
    why: "the game's own stone confirmation: the box of OK (1006044), 80 wide from 250, reaches past its 297 width; the word does not",
  },
  {
    component: 'titledConfirm',
    rule: 'outside',
    why: "the game's own titled confirmation (1049004): the box of OK (1006044), 90 wide from 225, reaches past its 291 width; the two letters do not",
  },
  {
    component: 'selectionGrid',
    rule: 'outside',
    why: "the game's own selection grid: each name's box, 250 wide from 84 right of its button, reaches past the right-hand column's edge; the names do not",
  },
  {
    component: 'selectList',
    rule: 'outside',
    art: 'client',
    why: "the game's own Select Enchant: its corner items 6880 at -8,170 and 6881 at 192,170 (45 by 24) stand past its 260 by 187 edge, as the game places them",
  },
  {
    component: 'optionMenu',
    rule: 'outside',
    why: "the game's own menu of options (a veteran reward's choices, Dawn's Music Box): the boxes of CANCEL (1060051), 450 wide from 45, and of the title, 273 wide from 14, reach past its 273 width; the words do not",
  },
  {
    component: 'categoriesWindow',
    rule: 'outside',
    why: "the game's own imbuing look: its title's box (1079588), 520 wide from 10 in, reaches past the window's edge; the words do not",
  },
  {
    component: 'categoriesWindow',
    rule: 'overlap',
    art: 'client',
    why: "the game's own imbuing look: its selections' round arrows (4005, 22 tall) are 20 apart",
  },
  {
    component: 'valueConfirm',
    rule: 'outside',
    why: "the game's own imbuing look: its title's box (1079717), 520 wide from 10 in, and Imbue Item's (1114267), 120 wide from 425, reach past the window's edge; the words do not",
  },
  {
    component: 'valueConfirm',
    rule: 'overlap',
    art: 'made-up',
    why: "the tests' made-up art gives the value's arrow (0x1464) 28 across; the client's is narrower than the 20 between them",
  },
  {
    component: 'questItemInfo',
    rule: 'outside',
    why: "the game's own pictures of what a quest wants: the box of INFO (1011233), 120 wide from 67, reaches past its 160 width; the word does not",
  },
  {
    component: 'rewardsList',
    rule: 'duplicate-id',
    why: "the game's own rewards list: its Status button is on every page, numbered 2 on each, each standing for the same",
  },
  {
    window: 'mannequins',
    rule: 'outside',
    why: "the game's own Customize Body window of a mannequin: the boxes of Male and Female (1015327, 1015328), 180 wide from 205, reach past its 300 width; the words do not",
  },
  {
    window: 'mannequins',
    rule: 'overlap',
    why: "the game's own Customize Body window of a mannequin: its round buttons (4005, 4006, 22 tall) are 20 apart",
  },
  {
    window: 'mannequins',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Customize Body window of a mannequin: its round buttons (4005, 4006, 22 tall) are 20 apart",
  },
  {
    window: 'runic atlas',
    rule: 'overlap',
    art: 'made-up',
    why: "the tests' made-up art gives the gem (2103) 28 by 20; the client's is 11 by 11, and 18 apart they do not meet",
  },
  {
    window: 'trade order cancelled',
    rule: 'outside',
    why: "City Trades' own confirmation of a trade order given up: the box of OKAY (1006044), 120 wide from 195, reaches past its 291 width; the word does not",
  },
  {
    window: 'writ of lease read',
    rule: 'outside',
    why: "New Magincia's writ of lease as the game draws it: the box of WRIT OF LEASE (1150484), 200 wide from 90, reaches past its 285 width; the words do not",
  },
  {
    window: 'hair colour',
    rule: 'overlap',
    why: "the game's own Hair Color Selection: its boxes to tick (210) are 17 apart down each column of shades",
  },
  {
    window: 'hair colour',
    rule: 'outside',
    why: "the game's own hair dye windows: the title's box (1011013), 400 wide from 70, and the special dyes' Dye my hair / beard this color! (1011014, 1013007), 300 wide from 235, reach past their edges; the words do not",
  },
  {
    window: 'trade menu',
    rule: 'outside',
    why: "the game's own crafting windows: ALTER ITEM (1094726), 250 wide from 304, reaches past the 530 width, and MAKE NOW (1044151), 150 wide from 445 (440 greyed), past the item window's 530; the words do not",
  },
  {
    window: 'trade menu',
    rule: 'turn-page',
    why: "the game's own crafting item window: MAKE NOW, greyed for a thing not learnt, is a page button to page 0, which does nothing",
  },
  {
    window: 'trade menu',
    rule: 'overlap',
    art: 'client',
    why: "the game's own crafting window: its round buttons (4005, 22 tall) and item-detail buttons (4011) are 20 apart down each column, the ones at its foot too",
  },
  {
    window: 'bulk order',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own bulk order deed from Time of Legends: Worth ... turn in points and ... bank points (1157301) takes two lines in its box one line tall (300 by 20)",
  },
  {
    window: 'doom ferry',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own Chyloth invitation: Another player has paid Chyloth for your passage (1050047) takes two lines in its box 35 tall (360 by 35)",
  },
  {
    window: 'bazaar stall sign',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own bazaar stall sign: Next Available Stall (1150538, 100 by 18), HIRE COMMODITY BROKER (1150687, 150 by 18) and the recall rune's charge (1150458) take two lines in boxes one line tall",
  },
  {
    window: 'bazaar broker',
    rule: 'overlap',
    art: 'client',
    why: "the game's own commodity broker: each stock row's SELECT (4014), DOWN (252) and UP (250) buttons are 20 apart",
  },
  {
    window: 'bazaar broker',
    rule: 'contrast',
    art: 'client',
    why: "the game's own commodity broker: the picked row and its figures in yellow (0xFFE0) on the light 9300 backing",
  },
  {
    window: 'public moongates',
    rule: 'overlap',
    why: "the game's own Pick your destination: each facet's page draws that facet's button (2117) again over page 0's, at the same place",
  },
  {
    window: 'insurance menu',
    rule: 'outside',
    why: "the game's own insurance confirmation: the boxes of CANCEL (1060051) and ACCEPT (1073996), 450 wide from 40 and 148, reach past its 240 width; the words do not",
  },
  {
    window: 'ship security',
    rule: 'overlap',
    why: "the game's own High Seas security and grant-access windows: their round buttons (0xFA5, 22 tall) are 18 apart",
  },
  {
    window: 'ship security',
    rule: 'outside',
    why: "the game's own ship access list: its page arrows at 270,390 and 310,390 reach past the foot of its 320 by 385 frame",
  },
  {
    window: 'house sign',
    rule: 'outside',
    why: "the game's own house sign: Okay that is fine (1011277), 355 wide from 200, reaches past its 420 width; the words do not",
  },
  {
    window: 'house sign',
    rule: 'duplicate-id',
    why: "the game's own house sign: its sign type pages (4 and 5) each have Okay that is fine as button 18, both standing for the same",
  },
  {
    window: 'murder report',
    rule: 'outside',
    why: "the game's own murder report: the box of No (1046363), 300 wide from 400, reaches past its edge; the word does not",
  },
  {
    window: 'cannon',
    rule: 'overlap',
    why: "the game's own High Seas cannon window: its round buttons (0xFA5, 22 tall) are 20 apart",
  },
  {
    window: 'sphynx',
    rule: 'cut-off',
    why: "the game's own Sphynx offer: its first words, three lines in the client's font, are given a box 40 tall, which shows two",
  },
  {
    window: 'pet training progress',
    rule: 'outside',
    why: "animal training's own progress window: each pet's name box, 210 wide from 53, reaches past its 254 width; the names do not",
  },
  {
    window: 'pet training planning',
    rule: 'outside',
    why: "animal training's own planning window: its Property Weight box (150 wide from 510) reaches past its 654 width, and a plan of twenty runs its last rows past the foot, as the game's does",
  },
  {
    window: 'player vendor',
    rule: 'overlap',
    art: 'client',
    why: "the game's own vendor customization window: its round buttons (0xFA5, 22 tall) are 20 apart",
  },
  {
    window: 'vendor rental',
    rule: 'overlap',
    art: 'client',
    why: "the game's own refund offer: its two round buttons (0xFA5, 22 tall) are 20 apart",
  },
  {
    window: 'harpsichord songs',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Harpsichord Song Selection: its songs' round buttons (0xFA5, 22 tall) are 20 apart",
  },
  {
    window: 'activate this item',
    rule: 'outside',
    why: "the game's own Activate this item: the box of its words, 300 wide from 45, reaches past its 300 width; the words do not",
  },
  {
    window: 'insurance auto-renewal',
    rule: 'outside',
    why: "the game's own auto-renewal confirmation: the boxes of CANCEL and DISABLE IT!, 450 wide, reach past its 240 width; the words do not",
  },
  {
    window: 'runebook',
    rule: 'overlap',
    art: 'client',
    why: "the game's own runebook: the corner that turns back a page (2205, 37 by 27 at 125, 14) reaches over the left rune's Set default (160, 20), which is drawn after it and so is the one pressed",
  },
  {
    window: 'runebook',
    rule: 'overlap',
    art: 'made-up',
    why: "the tests' made-up art gives the gem (2103) 28 by 20; the client's is 11 by 11, and 15 apart they do not meet",
  },
  {
    window: 'armour refinement',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Refinement Crafting Options: its round arrows (4005, 22 tall) are 20 apart",
  },
  {
    window: 'imbuing',
    rule: 'outside',
    why: "the game's own imbuing windows: each title's box (1079588, 1079717, 1112402), 520 wide from 10 in, and Imbue Item's (1114267), 120 wide from 425, reach past the window's edge; the words do not",
  },
  {
    window: 'veterinarian',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own veterinarian's window: its first words (1113193) take two lines, 36 tall, in a box of 35",
  },
  {
    window: 'treasures of doom camp',
    rule: 'overlap',
    art: 'client',
    why: "the game's own conversations of Doom's camp: the choices' buttons (0x26B0, 22 tall) are 20 apart",
  },
  {
    window: 'treasures of doom camp',
    rule: 'outside',
    why: "the game's own prophetic manuscript: its words' box, 600 tall from 50, reaches past its 640 height; the words scroll within it",
  },
  {
    window: 'kotl city journal',
    rule: 'outside',
    why: "the game's own journal of Kotl City: its words' box, 600 tall from 50, reaches past its 640 height; the words scroll within it",
  },
  {
    window: 'mysterious statue',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own lore of Rising Tide's mysterious statue: its words (1158937) take sixteen lines in the client's font, in a box 228 tall, which shows twelve",
  },
  {
    window: 'community collection',
    rule: 'duplicate-id',
    why: "the community collections' own window: Rewards (numbered 1) and Status (2) are on every page the client turns, each standing for the same",
  },
  {
    window: 'bulk order rewards',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own bulk order rewards: each reward's name has a box one line tall (260 by 20), which a longer one (1157219) runs past",
  },
  {
    window: 'clean up britannia rewards',
    rule: 'outside',
    art: 'client',
    why: "the game's own Clean Up Britannia rewards: ten to a page 22 apart, where a tall reward's item on the last row (75 tall at 308) reaches past the foot of its 370",
  },
  {
    window: 'bounty board',
    rule: 'outside',
    why: "the game's own bounty board: the boxes of its notice (300 wide from 130 to 195) and of the pirates' names (400 wide from 110) reach past its 420 width; the words do not",
  },
  {
    window: 'exploring the deep scroll',
    rule: 'outside',
    why: "the game's own Exploring the Deep scrolls: the title's and author's boxes, 250 wide from 164 and 180, reach past its 400 width; the words do not",
  },
  {
    window: 'exodus arch zealot',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Arch Zealot's account: its topics' page buttons (0x26B0) are 20 apart and taller than that",
  },
  {
    window: 'exodus summoning tome',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own summoning tome: its words (1153607) take nine lines in its 161-tall box, with no scroll bar",
  },
  {
    window: 'heritage token',
    rule: 'outside',
    why: "the game's own Heritage Token window: each name's box, 250 wide from 84 right of its button, reaches past the right-hand column's edge; the names do not",
  },
  {
    window: 'heritage redeem',
    rule: 'outside',
    why: "the game's own question before a Heritage Token's choice: the box of OKAY (1011036), 100 wide from 215, reaches past its 291 width; the word does not",
  },
  {
    window: 'anniversary gift token',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own anniversary token window: the 19th's card (1156145, from and to filled in) takes two lines in its 20-tall box",
  },
  {
    window: 'peerless master key',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own small question on 9250: the entrance's words (1072526) take four lines in the client's font, in its box of 70",
  },
  {
    window: 'instance exit',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own Instance Exit: its warning (1113743) takes four lines in the client's font, in its box of 60",
  },
  {
    window: 'stygian lair offered',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own Monster's Lair offer: its words (1113738) take three lines in the client's font, in its box of 40",
  },
  {
    window: 'stygian lair offered',
    rule: 'outside',
    why: "the game's own Monster's Lair offer: the box of OK (1006044), 65 wide from 250, reaches past its 300 width; the two letters do not",
  },
  {
    window: 'seed box',
    rule: 'outside',
    why: "the game's own seed box: the box of its page number (1151850), 300 wide from 100, reaches past its 300 width; the words do not",
  },
  {
    window: 'plant',
    rule: 'outside',
    art: 'client',
    why: "the game's own plant windows: the client's art for the plant and its bowl's sides, placed where the game places it, runs past the window's 270 by 215 edges",
  },
  {
    window: 'house sign, Age of Shadows',
    rule: 'outside',
    why: "the game's own house sign from Age of Shadows: the boxes of CLOSE (1060675, 240 wide from 285) and of Change to Private and Change to Public (240 wide from 245) reach past its 420 width; the words do not",
  },
  {
    window: 'house sign, Age of Shadows',
    rule: 'overlap',
    art: 'client',
    why: "the game's own house sign from Age of Shadows: its round arrows (4005, 22 tall) are 20 apart, down its tabs, its pages and its lists",
  },
  {
    window: 'auction safe owner',
    rule: 'overlap',
    art: 'client',
    why: "the game's own auction safe: the length buttons (4014, 22 tall) at 345 are 20 apart",
  },
  {
    window: 'player bulletin board',
    rule: 'overlap',
    art: 'client',
    why: "the game's own bulletin board: staff's post button (1209 at 135, 242) lies over the Post message picture (5412 at 32, 183)",
  },
  {
    window: 'player bulletin board',
    rule: 'cut-off',
    why: "the game's own bulletin board: its title box is 180 by 23, one line, and a longer title (up to 255 letters) is cut",
  },
  {
    window: 'help menu',
    rule: 'outside',
    why: "the game's own help menu: each choice's words, 450 wide from 110, reach past its 540 width",
  },
  {
    window: 'stuck menu',
    rule: 'outside',
    why: "the game's own stuck menu: the boxes of its words (Chose a town:, each town, CANCEL), 250 to 335 wide, reach past its 270 width; the words do not",
  },
  {
    window: 'help message',
    rule: 'outside',
    why: "the game's own Message window: the box of its word (3001002), 65 wide from 34, reaches past its 92 width; the word does not",
  },
  {
    window: 'ml quest window',
    rule: 'outside',
    why: "Mondain's Legacy's own quest window: a slain objective's Location (312 wide from 223) and an objective's description (310 by 300 from 98) reach past its edge; their words do not",
  },
  {
    window: 'ml quest window',
    rule: 'contrast',
    why: "Mondain's Legacy's own quest window: a failed quest's title and Failed! are in the game's dark red (0x3C00) on its dark paper",
  },
  {
    window: 'test of humility',
    rule: 'outside',
    why: "the Cloak of Humility's own window: the box of its title (1075781), 330 wide from 160, reaches past its 470 width; the words do not",
  },
  {
    window: 'ritual book',
    rule: 'outside',
    why: "the game's own book (500): its corner to the next spread (502, 64 wide at 356) reaches past its 400 width, as the book's art does",
  },
  {
    window: 'color guard',
    rule: 'outside',
    why: "the Ritual's own Color Guard window: the box of CANCEL (1060051), 100 wide from 335, reaches past its 420 width; the word does not",
  },
  {
    window: 'choose your path',
    rule: 'outside',
    why: "the game's own Choose Your Path: the box of its title (1156340), 345 wide from 125, reaches past its 400 width; the words do not",
  },
  {
    window: 'choose your path',
    rule: 'overlap',
    why: "the game's own Choose Your Path: its round buttons (4005, 22 tall) are 20 apart",
  },
  {
    window: 'se guild',
    rule: 'outside',
    why: "the game's own guild window: another guild's kills (120 wide from 410) reach past its 520 width; the numbers do not",
  },
  {
    window: 'se guild',
    rule: 'turn-page',
    why: "the game's own guild lists: an arrow with no page before or after is a button to page 0, which does nothing",
  },
  {
    window: 'town cryer',
    rule: 'overlap',
    why: "the game's own Town Cryer: a line's change and remove buttons are 25 apart, and the city buttons 46 or so, narrower than their art",
  },
  {
    window: 'anvil of artifacts',
    rule: 'overlap',
    why: "the game's own Anvil of Artifacts: the boxes to type each resistance in are 18 apart, and taller than that",
  },
  {
    window: 'anvil of artifacts',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own Anvil of Artifacts: its tables' titles (Runic Exceptional Bonus) take two lines in their 18-tall boxes",
  },
  {
    window: 'arena',
    rule: 'outside',
    why: "the game's own arena menus: the boxes of the rules' values, 170 wide from 193, 220 and 395, reach past their windows' edges; the words do not",
  },
  {
    window: 'arena',
    rule: 'contrast',
    art: 'client',
    why: "the game's own Arena Menu - Details: the gate's words (1115874) in its red on the stone",
  },
  {
    window: 'arena question',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own arena questions: their long yes and no (1115821, 1115836...) take two lines in their 20-tall boxes",
  },
  {
    window: 'casino table',
    rule: 'outside',
    why: "the game's own Chuckles' Luck: the bet and what it is on, 150 wide from 142, reach past its 280 width; the words do not",
  },
  {
    window: 'casino table',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own dice tables: what was won (1153384) and Dice Rider's bet (1153629) take more lines than their 32-tall boxes",
  },
  {
    window: 'character statue maker',
    rule: 'outside',
    why: "the game's own Character Statue Maker: the boxes of its title (327 wide from 14) and of Sculpt (80 wide from 269) reach past its 327 width; the words do not",
  },
  {
    window: 'greater bracelet of binding',
    rule: 'outside',
    why: "the game's own greater bracelet: the box of its charges (1017337), 220 wide from 40, reaches past its 220 width; the words do not",
  },
  {
    window: 'repair bench',
    rule: 'outside',
    why: "the game's own repair bench: the boxes of Charges (190 wide from 213) and of its question's OK (120 wide from 195) reach past their windows' edges; the words do not",
  },
  {
    window: 'transmogrification potion',
    rule: 'outside',
    why: "the game's own transmogrification potion: the boxes of Set Destination Object (200 wide from 210) and of No (100 wide from 273) reach past their windows' edges; the words do not",
  },
  {
    window: 'transmogrification potion',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own transmogrification potion: what each potion does takes more lines than its box, with no scroll bar",
  },
  {
    window: 'veteran stat reward',
    rule: 'outside',
    why: "the game's own stat reward offer: the box of OK (1006044), 120 wide from 195, reaches past its 291 width; the word does not",
  },
  {
    window: 'weapon engraving tool',
    rule: 'outside',
    why: "the game's own engraver mended: the box of its answer (1076172, 1076177), 120 wide from 195, reaches past its 291 width; the words do not",
  },
  {
    window: 'crystal portal',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own crystal portal book: its pages' words take nine lines in their 160-tall boxes, with no scroll bar",
  },
  {
    window: 'enclosure lock',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own Enclosure Locking Mechanism: Attempt to pick the enclosure lock (1156492) takes two lines in its 32-tall box",
  },
  {
    window: 'red soulstone',
    rule: 'overlap',
    art: 'client',
    why: "the game's own soulstone windows: their two answers' buttons (0xFA5, 22 tall) are 20 apart",
  },
  {
    window: 'vault receipt',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own vault receipt: the rent's due date (1158648) takes two lines in its 18-tall box",
  },
  {
    window: 'recipe book',
    rule: 'outside',
    why: "the game's own recipe book: the boxes of Price (1062218) and Set or Buy (1062227, 1062219), 200 wide from 516 and 576, reach past its 620 width; the words do not",
  },
  {
    window: 'recipe book',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own recipe book: a long recipe's name, and Mondain's Legacy, take two lines in their 32-tall boxes",
  },
  {
    window: 'recipe book filter',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own recipe book filter: Mondain's Legacy, Stygian Abyss and Time of Legends take two lines in their 80-wide, 32-tall boxes",
  },
  {
    window: 'recipe book access',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Set Access window: its round arrows (4005, 22 tall) are 20 apart",
  },
  {
    window: 'bulk order book',
    rule: 'outside',
    why: "the game's own bulk order book: the boxes of Price (1062218) and Set or Buy (1062227, 1062219), 200 wide from 516 and 576, reach past its 620 width; the words do not",
  },
  {
    window: 'bulk order book filter',
    rule: 'cut-off',
    art: 'client',
    why: "the game's own bulk order book filter: Dull Copper and Shadow Iron take two lines in their 60-wide, 32-tall boxes",
  },
  {
    window: 'bulk order book access',
    rule: 'overlap',
    art: 'client',
    why: "the game's own Set Access window: its round arrows (4005, 22 tall) are 20 apart",
  },
  {
    window: 'interior decorator',
    rule: 'outside',
    why: "the game's own interior decorator: each word's box, 100 wide from 80, reaches past its 170 width; the words do not",
  },
  {
    window: 'telescope eyepiece',
    rule: 'outside',
    why: "the game's own eyepiece: the boxes of RA and DEC (1158489, 1158490), 50 tall from 651, reach past its 700 height; the words do not",
  },
  {
    window: 'well of souls ankh',
    rule: 'outside',
    why: "the game's own ankh of the Well of Souls: the box of Convert Existing Reward (1159365), 200 wide from 210, reaches past its 370 width; the words do not",
  },
  {
    window: "hawkwind's robe converted",
    rule: 'cut-off',
    art: 'client',
    why: "the game's own confirmation of a Hawkwind's robe converted: its words (1159368) take six lines in the box of 90 the classic confirmation gives them",
  },
];

export const errorsOf = (
  checks: readonly {
    window: string;
    preview: string;
    theme?: string | null;
    findings: readonly {
      rule: string;
      severity: string;
      message: string;
      components?: readonly string[];
    }[];
  }[],
  art: 'made-up' | 'client',
) =>
  checks.flatMap((c) =>
    c.findings
      .filter((f) => f.severity === 'error')
      .filter(
        (f) =>
          !KNOWN.some(
            (k) =>
              ('component' in k
                ? (f.components ?? []).includes(k.component)
                : k.window === c.window) &&
              k.rule === f.rule &&
              (k.art ?? art) === art,
          ),
      )
      .map((f) => `${c.window}: ${c.preview} (${c.theme ?? 'by hand'}): ${f.rule}: ${f.message}`),
  );

/**
 * Every preview of the game's, each in every theme (a theme sample in its own). With `part` and
 * `parts`, only the sets of previews that fall to that part of so many: the check against the
 * client's art is long, and is done in parts side by side.
 */
export const everyOne = <C>(
  check: (window: string, preview: string, theme?: string) => C,
  part = 0,
  parts = 1,
): C[] =>
  previewSets()
    .filter((set) => !set.window.startsWith('ui test'))
    .filter((_set, index) => index % parts === part)
    .flatMap((set) =>
      set.previews.flatMap((one) =>
        set.window === 'theme sample'
          ? [check(set.window, one.name)]
          : themes().map((t) => check(set.window, one.name, t.name)),
      ),
    );

/** The client folder the AOS shard reads (or UOJS_CLIENT_DIR's): where there is none, the checks against it are skipped. */
export function clientFolder(): string | undefined {
  const named = process.env['UOJS_CLIENT_DIR'];
  if (named) return existsSync(named) ? named : undefined;
  try {
    const config = JSON.parse(
      readFileSync(new URL('../../shards/aos/config.json', import.meta.url), 'utf8'),
    ) as { uoDataDir?: unknown };
    const dir = typeof config.uoDataDir === 'string' ? config.uoDataDir : undefined;
    return dir && existsSync(join(dir, 'hues.mul')) ? dir : undefined;
  } catch {
    return undefined;
  }
}

/**
 * One part of so many of the check against the client's own fonts and art: every preview that
 * falls to it, in every theme, has no error but the known ones; and, in the first part, every
 * theme has its tones as the client draws them. Drawing every window with the client's art takes
 * some minutes in all, so it is split into parts, each a test file of its own, which the runner
 * runs side by side.
 */
export function clientArtChecks(part: number, parts: number): void {
  const CLIENT = clientFolder();
  describe(
    `against the client's own fonts and art, part ${part + 1} of ${parts}`,
    { skip: CLIENT ? false : 'no client folder' },
    () => {
      test('every preview in every theme has no error (the known ones listed), and every theme its tones as the client draws them', (t) => {
        const metrics = loadMetrics(
          CLIENT as string,
          join(tmpdir(), 'uojs-test-client-metrics.json'),
        );
        assert.ok(metrics);
        const was = useClientMetrics(metrics);
        try {
          const assets = new ClientArt(CLIENT as string);
          const checks = everyOne(
            (w, p, theme) =>
              checkWindowPreview(w, p, { assets, ...(theme !== undefined ? { theme } : {}) }),
            part,
            parts,
          );
          assert.ok(checks.length > 0);
          assert.deepEqual(errorsOf(checks, 'client'), []);
          if (part === 0) {
            const hues = assets.hues();
            const tones = themes()
              .filter((one) => !one.name.startsWith('ui test'))
              .flatMap((one) =>
                checkTheme(one, { hueRgb: (hue) => hueColour(hues, hue) }).map((f) => f.message),
              );
            assert.deepEqual(tones, []);
          }
          const warnings = new Map<string, number>();
          for (const c of checks)
            for (const f of c.findings)
              if (f.severity === 'warning') warnings.set(f.rule, (warnings.get(f.rule) ?? 0) + 1);
          t.diagnostic(`warnings: ${[...warnings].map(([rule, n]) => `${rule} ${n}`).join(', ')}`);
        } finally {
          useClientMetrics(was);
        }
      });
    },
  );
}
