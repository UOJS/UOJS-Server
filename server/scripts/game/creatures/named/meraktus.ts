import { creature, item, lootPack, type Being, type Thing } from '@uojs/server/scripting';
import { earthquake } from './_champions.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Meraktus, from Mondain's Legacy on. Goes for people on sight.
 * No poison up to regular harms it. Its body yields 2 meat, 10 hides.
 * Four tormented minotaurs come with it, a second after it does. One blow in
 * five that lands is an earthquake: everyone within eight tiles takes six
 * tenths of the hit points they have left, ten at least and seventy-five at
 * most (_champions.ts).
 * Its body holds eight of the peerless' resources (blight, scourge, taint,
 * putrefaction, corruption, muculent), a mallet and chisel, up to four random
 * talismans, one of a minotaur hedge, a pile of bones and a ball of light
 * yarn, the chains of the tormented one time in two, and the crimson cincture
 * one time in forty.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const random = (n: number): number => Math.floor(Math.random() * n);

/** A thing of several looks, one of them drawn as it is made. */
const ornament = (
  key: string,
  name: string,
  first: number,
  looks: number,
): ReturnType<typeof item> =>
  item(key, {
    name,
    graphic: first,
    alsoGraphics: Array.from({ length: looks - 1 }, (_, i) => first + 1 + i),
    since: 'ml',
    onCreate(thing) {
      const look = first + random(looks);
      if (look !== first) thing.engine.setGraphic(thing, look);
    },
  });

const minotaurHedge = ornament('minotaur hedge', 'minotaur hedge', 3215, 4);
const tormentedChains = ornament('tormented chains', 'chains of the tormented', 6663, 2);
const bonePile = ornament('bone pile', 'a pile of bones', 0x1b09, 8);

const meraktus = creature('meraktus', {
  name: 'Meraktus',
  since: 'ml',
  bodies: [263],
  hue: 0x835,
  hits: [4100, 4200],
  damage: [16, 30],
  str: 1429,
  dex: 361,
  int: 130,
  stepSeconds: 0.2,
  wrestling: 103,
  tactics: 112,
  anatomy: 0,
  skills: { 'Resisting Spells': 109.2 },
  armor: 28,
  resists: {
    physical: [65, 90],
    fire: [65, 70],
    cold: [50, 60],
    poison: [40, 60],
    energy: [50, 55],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  carves: { meat: 2, hides: 10 },
  sound: 680,
  sounds: { idle: 0x596, anger: 0x597, attack: 0x599, hurt: 0x59a, death: 0x59c },
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('super boss', 5),
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'] },
    { item: 'mallet and chisel' },
  ],
  onDeath(self, _killer, corpse) {
    if (!corpse) return;
    const talismans = self.engine.service<{ random(into: Thing | Being): Thing | undefined }>(
      'talismans',
    );
    for (let i = 0, n = random(5); i < n; i++) talismans?.random(corpse);
    corpse.add(['minotaur hedge', 'bone pile', 'light yarn'][random(3)]!);
    if (Math.random() < 0.5) corpse.add('tormented chains');
    if (Math.random() < 0.025 && self.engine.named('crimson cincture'))
      corpse.add('crimson cincture');
  },
  onSpawn(self) {
    self.setTitle('the Tormented');
    self.after(1, () => {
      if (!self.gone && !self.dead) self.spawn('tormented minotaur', { count: 4 });
    });
  },
  onHit: (self) => earthquake(self),
});

export default [meraktus, minotaurHedge, tormentedChains, bonePile];
