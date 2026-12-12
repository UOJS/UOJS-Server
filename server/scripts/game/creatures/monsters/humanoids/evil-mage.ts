import { castsSpells, creature, lootPack } from '@uojs/server/scripting';
import { EVIL_MAGE_NAMES, clothesToCorpse, hue, oneOf, wear } from '../../../people/_people.ts';

/**
 * An evil mage: always reckoned a murderer, it goes for
 * anyone near and casts as a mage. Before Third Dawn it is a man in a robe of
 * a neutral colour and sandals; from Third Dawn on it has the evil mage's own
 * body, and carries the robe and sandals in its pack. It carries six
 * reagents, and from Age of Shadows on, three times in eighteen, a scroll of
 * Blood Oath, Curse Weapon or Strangle. Now and then it carries a treasure
 * map of the first level, in every era. One
 * whom a player of fame may set free by Sacrifice (game/social/virtues.ts).
 *
 * It rummages through corpses.
 */

export default creature('evil mage', {
  name: 'an evil mage',
  bodies: [400],
  hits: [49, 63],
  damage: [5, 10],
  str: 93,
  dex: 103,
  int: 108,
  stepSeconds: 0.4,
  wrestling: 40,
  tactics: 76,
  skills: { 'Evaluating Intelligence': 88, Magery: 88, 'Resisting Spells': 86 },
  armor: 16,
  resists: { physical: [15, 20], fire: [5, 10], poison: [5, 10], energy: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  fame: 2500,
  treasureLevel: 1,
  karma: -2500,
  carves: { meat: 1 },
  sounds: { hurt: 0x436, death: 0x423 },
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('medium scrolls'),
    {
      item: [
        'black pearl',
        'bloodmoss',
        'garlic',
        'ginseng',
        'mandrake root',
        'nightshade',
        "spiders' silk",
        'sulfurous ash',
      ],
      amount: 6,
    },
    // Blood Oath, Curse Weapon and Strangle, the necromancer's scrolls.
    { item: [0x2261, 0x2263, 0x226a], chance: 3 / 18, since: 'aos' },
  ],
  onSpawn(self) {
    self.rename(oneOf(EVIL_MAGE_NAMES));
    self.setTitle('the evil mage');
    const robe = hue.neutral();
    if (self.engine.era.atLeast('td')) {
      self.setBody(124);
      self.data['packed'] = robe;
      self.redraw();
      return;
    }
    wear(self, 'robe', robe);
    wear(self, 'sandals');
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
    // What it carried in its pack, from Third Dawn on.
    if (corpse && typeof self.data['packed'] === 'number') {
      corpse.add(0x1f03, 1);
      for (const thing of corpse.contents())
        if (thing.graphic === 0x1f03 && thing.hue === 0) thing.setHue(self.data['packed']);
      corpse.add(0x170d, 1);
    }
  },
});
