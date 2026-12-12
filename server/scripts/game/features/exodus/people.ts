import { castsSpells, creature, lootPack, type Being } from '@uojs/server/scripting';
import { exodusSlain } from '../../creatures/monsters/constructs/_exodus.ts';
import { LAYER, bePerson, clothesToCorpse, hue } from '../../people/_people.ts';

/**
 * The people of High Seas' Exodus Encounter (Publish 79, 19 November 2012;
 * game/features/exodus/index.ts):
 *
 * - **Hunter, the Arch Zealot**, outside what used to be Ver Lor Reg (946,
 *   641): he cannot be harmed and keeps his place; his menu's entry (6146)
 *   opens his account of the ritual and its Keys (1153670 on), and a
 *   gargoyle who hands him a human's sacrificial dagger is given one for
 *   their talons.
 * - **The Exodus zealots** of the Exodus Dungeon: mages, always reckoned
 *   murderers, in a dark hooded shroud. A Key may be stolen from one ("For
 *   the light of touch the Keys may be stolen from Zealots within the depths
 *   of the Dungeon"): a grandmaster thief's rare steal, by the chance of
 *   stealing from monsters (game/skills/monster-stealing.ts).
 * - **Lord Dupre's knight, squire and champion**, at war with Exodus's
 *   minions there: of good standing, they fight those who set on them, the
 *   knight in plate, the squire in chain, the champion in gilded plate.
 *
 * The zealot is a man, as the game names him, and so of a man's body (the
 * game's own numbers give him a woman's).
 */

const archZealot = creature('exodus arch zealot', {
  name: 'Hunter the Arch Zealot',
  bodies: [400],
  hits: [100, 100],
  damage: [1, 1],
  str: 100,
  dex: 100,
  int: 100,
  aggroRange: 0,
  invulnerable: true,
  wears: [
    [0x2684, LAYER.outerTorso, 0xa91], // a hooded shroud of shadows
    [0x1711, LAYER.shoes, 0],
    [0x2040, LAYER.facialHair, 902],
  ],
  since: 'hs',
  onSpawn(self) {
    self.data['cantWalk'] = true;
    self.setHue(hue.skin());
  },
});

const zealot = creature('exodus zealot', {
  name: 'an exodus zealot',
  bodies: [400],
  hits: [325, 390],
  damage: [6, 12],
  str: 180,
  dex: 82,
  int: 282,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 90,
  anatomy: 85,
  skills: {
    'Resisting Spells': 60,
    Magery: 92.5,
    'Evaluating Intelligence': 90,
    Poisoning: 85,
  },
  armor: 30,
  resists: {
    physical: [30, 40],
    fire: [20, 30],
    cold: [35, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  notoriety: 'murderer',
  fame: 10000,
  karma: -10000,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich'), ...lootPack('medium scrolls')],
  since: 'hs',
  onSpawn(self) {
    bePerson(self, 'the Exodus Zealot', { skin: false });
    self.setHue(33875);
    self.dress(0x1711, LAYER.shoes);
    self.dress(0x2684, LAYER.outerTorso, { hue: 2702 });
  },
  onDeath(self, killer, corpse) {
    clothesToCorpse(self, corpse);
    exodusSlain(self, killer, corpse);
  },
});

/** One of Lord Dupre's men: what they share. */
function dupresMan(
  key: string,
  title: string,
  gear: readonly (readonly [number, number, number])[],
) {
  return creature(key, {
    name: title,
    bodies: [400],
    hits: [3900, 4100],
    damage: [22, 28],
    str: 195,
    dex: 62,
    int: 200,
    stepSeconds: 0.4,
    wrestling: 207,
    tactics: 207,
    skills: {
      'Evaluating Intelligence': 207,
      Magery: 207,
      Meditation: 197,
      'Resisting Spells': 110,
    },
    armor: 70,
    resists: {
      physical: [50, 70],
      fire: [50, 70],
      cold: [50, 70],
      poison: [50, 70],
      energy: [50, 70],
    },
    aggroRange: 0,
    poisonImmune: 4,
    notoriety: 'innocent',
    // Blue, but fought freely: no crime in it.
    initialInnocent: true,
    treasureLevel: 5,
    gold: [400, 600],
    since: 'hs',
    onSpawn(self) {
      bePerson(self, title);
      for (const [graphic, layer, colour] of gear) self.dress(graphic, layer, { hue: colour });
    },
    onDeath(self: Being, killer, corpse) {
      clothesToCorpse(self, corpse);
      exodusSlain(self, killer, corpse);
    },
  });
}

const PURPLE = 0x794;
const GOLD = 0x8a5;
const knight = dupresMan('dupres knight', 'the Knight', [
  [0x0f61, LAYER.oneHanded, 0], // longsword
  [0x1412, LAYER.helm, 0],
  [0x1410, LAYER.arms, 0],
  [0x1413, LAYER.neck, 0],
  [0x1414, LAYER.gloves, 0],
  [0x1411, LAYER.pants, 0],
  [0x1415, LAYER.innerTorso, 0],
  [0x1b74, LAYER.twoHanded, PURPLE], // a metal kite shield
  [0x1541, LAYER.middleTorso, PURPLE], // a body sash
]);
const squire = dupresMan('dupres squire', 'the Squire', [
  [0x13b9, LAYER.oneHanded, 0], // viking sword
  [0x13bf, LAYER.innerTorso, 0],
  [0x13be, LAYER.pants, 0],
  [0x1408, LAYER.helm, 0],
  [0x170b, LAYER.shoes, 1],
  [0x1414, LAYER.gloves, 0],
  [0x1b74, LAYER.twoHanded, 0x776],
  [0x1541, LAYER.middleTorso, PURPLE],
]);
const champion = dupresMan('dupres champion', 'the Champion', [
  [0x1441, LAYER.oneHanded, 0], // cutlass
  [0x1412, LAYER.helm, GOLD],
  [0x1410, LAYER.arms, GOLD],
  [0x1413, LAYER.neck, GOLD],
  [0x1414, LAYER.gloves, GOLD],
  [0x1411, LAYER.pants, GOLD],
  [0x1415, LAYER.innerTorso, GOLD],
  [0x1b74, LAYER.twoHanded, 0x776],
  [0x1541, LAYER.middleTorso, 0x486],
  [0x1515, LAYER.cloak, 0x486], // a dark purple cloak
]);

export default [archZealot, zealot, knight, squire, champion];
