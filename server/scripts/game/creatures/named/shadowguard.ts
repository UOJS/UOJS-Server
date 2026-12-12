import { castsSpells, creature, lootPack, type Creature } from '@uojs/server/scripting';
import { LAYER, bePerson, hue, wear } from '../../people/_people.ts';
import { lieutenantDied, lieutenantOrder, shadowguard } from './_shadowguard.ts';

/**
 * Shadowguard's people, from Time of Legends (game/features/shadowguard/index.ts):
 *
 * - **The Bar's pirates**, "the Pirate": men in a tricorne hat, fancy shirt,
 *   short pants and boots, with an executioner's axe; always reckoned
 *   murderers. Each gives back to whoever harms it, as harm of no kind,
 *   thirty-seven in a hundred of what it took, unless it was a bottle that
 *   struck it. **Shanty**, the last of them, gives nothing back.
 * - **Ensorcelled armour**: plate in a dark grey, with a halberd and a half
 *   apron, that goes for the weakest about it. Its body is "a magical
 *   corpse"; in the Armory, two times in three, a corrupt phylactery lies
 *   where it fell.
 * - **Minax**, the Enchantress, on the Roof: a mage in a dark cloak and
 *   studded leather, who keeps to her dais. Nothing harms her there.
 * - **Anon**, the Mage, the first of her lieutenants as chance has it: a mage
 *   in a robe and a wizard's hat with a gnarled staff, who takes the form of
 *   an elemental of what strikes him (an earth elemental's for a blow mostly
 *   physical, a fire, ice, poison or energy elemental's for the rest) and in
 *   it drinks that share of each blow as health, and is himself again a
 *   minute later; he calls up elder gazers, evil mages and wisps.
 * - **Ozymandias**, the Lord of Castle Barataria: an archer on a lesser
 *   hiryu, in a leather do and suneate, bone arms and waraji, who knocks
 *   riders off; struck off his hiryu he fights on foot, and it fights
 *   beside him. He calls up lesser hiryus, elite ninjas and tsuki wolves.
 *
 * Juo'nar and Virtuebane are their own scripts.
 */

const ARROW = 0x0f42;
const DARK_PLATE = 0x96d;

const pirateStats = {
  bodies: [400],
  damage: [15, 21] as const,
  str: 393,
  dex: 158,
  int: 168,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 125,
  anatomy: 125,
  resists: {
    physical: [35, 45] as const,
    fire: [25, 30] as const,
    cold: [25, 30] as const,
    poison: [10, 20] as const,
    energy: [10, 20] as const,
  },
  aggroRange: 10,
  notoriety: 'murderer' as const,
  since: 'tol' as const,
};

function dressPirate(self: Creature, title: string, named?: string): void {
  bePerson(self, title, { beard: 0.5 });
  if (named) self.rename(`${named} ${title}`);
  wear(self, 'boots', hue.neutral());
  wear(self, 'shortPants');
  wear(self, 'fancyShirt');
  self.dress(0x171b, LAYER.helm); // a tricorne hat
  self.dress(0x0f45, LAYER.twoHanded); // an executioner's axe
}

const pirate = creature('shadowguard pirate', {
  ...pirateStats,
  name: 'a pirate',
  flees: 0.2,
  fleesByChance: true,
  hits: [1200, 1200],
  skills: { 'Resisting Spells': 88 },
  fame: 5000,
  karma: -5000,
  loot: lootPack('rich', 3),
  onSpawn: (self) => dressPirate(self, 'the Pirate'),
  onHurt(self, by, amount) {
    // What harms it is harmed back, a share of it, unless it was a bottle, or a pirate's own giving back.
    if (!by || amount <= 0 || self.data['noReflect'] || by.data['reflecting']) return;
    self.data['reflecting'] = true;
    by.damage(Math.max(1, Math.trunc(amount * 0.37)), self);
    delete self.data['reflecting'];
    by.sound(0x1f1);
  },
});

const shanty = creature('shanty the pirate', {
  ...pirateStats,
  name: 'Shanty',
  flees: 0.2,
  fleesByChance: true,
  hits: [10000, 10000],
  wrestling: 120,
  tactics: 120,
  skills: { 'Resisting Spells': 120, Fencing: 120, 'Mace Fighting': 120, Swordsmanship: 120 },
  fame: 15000,
  karma: -15000,
  loot: lootPack('filthy rich', 3),
  onSpawn: (self) => dressPirate(self, 'the Pirate', 'Shanty'),
});

const ensorcelled = creature('ensorcelled armor', {
  name: 'ensorcelled armor',
  bodies: [400],
  hits: [386, 400],
  damage: [15, 21],
  str: 393,
  dex: 158,
  int: 168,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 125,
  anatomy: 125,
  skills: {
    Swordsmanship: 125,
    Fencing: 62,
    'Mace Fighting': 46,
    Poisoning: 71,
    'Resisting Spells': 88,
    Lumberjacking: 125,
  },
  resists: {
    physical: [35, 45],
    fire: [25, 30],
    cold: [25, 30],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  fame: 8500,
  karma: -8500,
  sound: 412,
  loot: lootPack('rich', 3),
  since: 'tol',
  onSpawn(self) {
    for (const [graphic, layer] of [
      [0x1408, LAYER.helm],
      [0x1410, LAYER.arms],
      [0x1411, LAYER.pants],
      [0x1415, LAYER.innerTorso],
      [0x1413, LAYER.neck],
      [0x1414, LAYER.gloves],
      [0x143e, LAYER.twoHanded],
    ] as const)
      self.dress(graphic, layer, { hue: DARK_PLATE });
    self.dress(0x153b, LAYER.waist, { hue: 728 });
  },
  onThink(self) {
    // It goes for the weakest about it.
    if (!self.ready('weakest', 3)) return;
    const prey = self.prey(10);
    if (prey.length === 0) return;
    const weakest = prey.reduce((low, one) => (one.hits < low.hits ? one : low));
    if (!weakest.is(self.target)) self.attack(weakest);
  },
  onDeath(self, _killer, corpse) {
    corpse?.rename('a magical corpse');
    shadowguard(self)?.died(self, corpse);
  },
});

const minax = creature('lady minax', {
  name: 'Minax',
  bodies: [401],
  hits: [386, 400],
  damage: [15, 21],
  str: 393,
  dex: 158,
  int: 168,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 125,
  anatomy: 125,
  skills: {
    Magery: 125,
    'Evaluating Intelligence': 125,
    Meditation: 125,
    Swordsmanship: 125,
    'Resisting Spells': 88,
  },
  resists: {
    physical: [35, 45],
    fire: [25, 30],
    cold: [25, 30],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  abilities: [castsSpells()],
  since: 'tol',
  onSpawn(self) {
    self.setHue(hue.skin());
    self.dress(0x203c, LAYER.hair, { hue: hue.hair() });
    self.rename('Minax the Enchantress');
    self.dress(0x1515, LAYER.cloak, { hue: 1157 });
    self.dress(0x170b, LAYER.shoes, { hue: 1175 });
    self.dress(0x1c02, LAYER.innerTorso, { hue: 1175 }); // a woman's studded tunic
    self.dress(0x13c6, LAYER.gloves, { hue: 1157 });
  },
});

/** The lieutenants' own: hits, fame and the rest, as Shadowguard's bosses all have them. */
const lieutenant = {
  hits: [9500, 10000] as const,
  stepSeconds: 0.3,
  aggroRange: 10,
  poisonImmune: 4,
  notoriety: 'murderer' as const,
  fame: 32000,
  karma: -32000,
  // Only the last of them keeps it (game/features/shadowguard/index.ts).
  loot: lootPack('super boss', 7),
  since: 'tol' as const,
  onOrder: lieutenantOrder,
};

const anon = creature('anon', {
  ...lieutenant,
  name: 'Anon',
  bodies: [400],
  damage: [14, 17],
  flees: 0.2,
  fleesByChance: true,
  str: 175,
  dex: 150,
  int: 188,
  wrestling: 230,
  tactics: 118,
  skills: {
    'Resisting Spells': 130,
    Magery: 120,
    'Evaluating Intelligence': 150,
    Meditation: 120,
  },
  resists: {
    physical: [65, 70],
    fire: [65, 70],
    cold: [65, 70],
    poison: [65, 70],
    energy: [65, 70],
  },
  abilities: [castsSpells()],
  onSpawn(self) {
    self.setHue(hue.skin());
    self.dress(0x203c, LAYER.hair, { hue: hue.hair() });
    self.rename('Anon the Mage');
    self.dress(0x1f03, LAYER.outerTorso, { hue: 1320 }); // a robe
    self.dress(0x1718, LAYER.helm, { hue: 1320 }); // a wizard's hat
    self.dress(0x13f8, LAYER.twoHanded, { hue: 1320 }); // a gnarled staff
    self.dress(0x13c6, LAYER.gloves, { hue: 1320 });
  },
  onThink: (self) => shadowguard(self)?.anonThinks(self),
  onOrder(self, what, about) {
    if (what === 'got melee attack' && about) shadowguard(self)?.anonStruck(self, about);
    lieutenantOrder(self, what, about);
  },
  onDeath: (self, _killer, corpse) => lieutenantDied(self, corpse),
});

const ozymandias = creature('ozymandias', {
  ...lieutenant,
  name: 'Ozymandias',
  bodies: [400],
  damage: [25, 32],
  flees: 0.2,
  fleesByChance: true,
  str: 225,
  dex: 225,
  int: 238,
  wrestling: 150,
  tactics: 125,
  anatomy: 100,
  skills: { Archery: 150, 'Resisting Spells': 110 },
  resists: {
    physical: [60, 70],
    fire: [20, 30],
    cold: [60, 70],
    poison: [60, 70],
    energy: [60, 70],
  },
  ranged: { range: 10, effect: ARROW },
  onSpawn(self) {
    self.setHue(hue.skin());
    self.dress(0x2040, LAYER.facialHair, { hue: hue.hair() }); // a goatee
    // "Ozymandias the Lord of Castle Barataria": a name of thirty letters at most is his own alone.
    self.rename('Ozymandias');
    self.dress(0x277a, LAYER.innerTorso); // a leather do
    self.dress(0x2786, LAYER.pants); // leather suneate
    self.dress(0x144e, LAYER.arms); // bone arms
    self.dress(0x2796, LAYER.shoes); // waraji
    self.dress(0x27a5, LAYER.twoHanded); // a yumi
    self.dress(0x3e94, LAYER.mount); // his lesser hiryu
  },
  onThink(self) {
    const target = self.target;
    if (!target) return;
    // Struck off his hiryu, it fights beside him.
    const mounted = self.worn().some(({ layer }) => layer === LAYER.mount);
    if (!mounted && !self.data['hiryuDown']) {
      self.data['hiryuDown'] = true;
      const [hiryu] = self.spawn('lesser hiryu', { passing: true });
      hiryu?.attack(target);
    }
    // At hand he takes up his scimitar, further off his bow.
    if (Math.random() >= 0.1 || !self.ready('weapon', 10)) return;
    const held = self
      .worn()
      .find(({ layer }) => layer === LAYER.oneHanded || layer === LAYER.twoHanded);
    const close = self.distanceTo(target) <= 1;
    if (close && held?.thing.graphic !== 0x13b6) {
      held?.thing.remove();
      self.dress(0x13b6, LAYER.oneHanded); // a scimitar
    } else if (!close && held?.thing.graphic !== 0x27a5) {
      held?.thing.remove();
      self.dress(0x27a5, LAYER.twoHanded);
    }
  },
  onDeath: (self, _killer, corpse) => lieutenantDied(self, corpse),
});

export default [pirate, shanty, ensorcelled, minax, anon, ozymandias];
