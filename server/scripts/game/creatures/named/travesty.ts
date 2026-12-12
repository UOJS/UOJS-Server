import {
  creature,
  castsSpells,
  lootPack,
  type Ability,
  type Being,
  type Creature,
  type Thing,
} from '@uojs/server/scripting';
import { ninjaFighting, samuraiFighting } from '../_eastern-fighters.ts';
import type { Barding } from '../../skills/barding.ts';
import { between, died, dropIf, due, helper, putOff, random } from './_peerless.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Travesty, the peerless master of the Citadel, from Mondain's Legacy on (his
 * altar is game/features/peerless/index.ts). Goes for people on sight and fights as
 * a mage.
 *
 * Hurt, one time in ten (every twenty to forty-five seconds at most) he
 * casts Mirror Image; and one time in four, at least ten seconds after he
 * last did, he takes the shape of a player within five tiles, if he is not
 * already one: their body, colour, name ("(Travesty)" after it), hair and
 * beard, and a copy of everything they wear where he wears nothing; and he
 * fights as they do, by their skills (fifty or more): with a blade, a mace
 * or a spear hand to hand, with a bow, as a mage, a necromancer, a ninja or
 * a samurai (the last that fits, in that order, and a necromancer-mage for
 * one of both); with more than twenty Healing he binds his own wounds. A
 * minute later, or as he dies (or the server restarts), he is himself again,
 * and the copies are gone.
 *
 * Once, when his health falls below two thousand, four groups of the Black
 * Order (a mage of the Dragon's Flame, an assassin of the Serpent's Fang and
 * a thief of the Tiger's Claw) come to the corners of his room, and he
 * vanishes to another part of it.
 *
 * His body holds the Eye of the Travesty and Orders from Minax, one of his
 * sushi preparations, fine teakwood tray or collection of shells, a pet
 * parrot six times in ten, his tragic remains one time in ten, an imprisoned
 * dog and the Mark of Travesty one time in twenty each, and Maleki's Honor
 * one time in forty; with the peerless' shared drops, but no minor artifact.
 *
 * In the shape of a bard (one with more than fifty in Discordance,
 * Peacemaking or Provocation) he plays as they would: see `playBard`.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const NAME = 'Travesty';
const BODY = 264;
const NINJA_SPOTS = [
  [80, 1964, 0],
  [80, 1949, 0],
  [92, 1948, 0],
  [92, 1962, 0],
] as const;
const WARPS = [
  [71, 1939, 0],
  [71, 1955, 0],
  [69, 1972, 0],
  [86, 1971, 0],
  [103, 1972, 0],
  [86, 1939, 0],
  [102, 1938, 0],
] as const;
/** What is not copied of what someone wears: their pack and face, and anything at or beyond their mount. Hair and beard are copied, as their look. */
const NOT_COPIED = new Set([15, 21]);
type Style = 'mage' | 'melee' | 'archer' | 'necro' | 'ninja' | 'samurai' | 'necromage';

const styleOf = (self: Being): Style => (self.data['style'] as Style | undefined) ?? 'mage';
/** An ability that works only while he fights in a style it is for. */
function only(styles: readonly Style[], ability: Ability): Ability {
  const when = (self: Creature): boolean => styles.includes(styleOf(self));
  return {
    ...ability,
    name: `travesty's ${ability.name}`,
    ...(ability.think
      ? { think: (self, target) => (when(self) ? ability.think!(self, target) : undefined) }
      : {}),
    ...(ability.hit
      ? {
          hit: (self, target, damage) =>
            when(self) ? ability.hit!(self, target, damage) : undefined,
        }
      : {}),
    ...(ability.hurt
      ? { hurt: (self, by, amount) => (when(self) ? ability.hurt!(self, by, amount) : undefined) }
      : {}),
  };
}

/** The style his shape fights in, by its skills: the last of these that fits. */
function styleFor(who: Being): Style {
  const at = (skill: string): boolean => who.skill(skill) >= 50;
  let style: Style = 'mage';
  if (at('Swordsmanship') || at('Fencing') || at('Mace Fighting')) style = 'melee';
  if (at('Archery')) style = 'archer';
  if (at('Spellweaving')) style = 'mage';
  if (at('Magery')) style = 'mage';
  if (at('Necromancy')) style = 'necro';
  if (at('Ninjitsu')) style = 'ninja';
  if (at('Bushido')) style = 'samurai';
  if (at('Necromancy') && at('Magery')) style = 'necromage';
  return style;
}

function disguise(self: Creature): void {
  if (self.data['disguised']) return;
  const players = self.nearby(5).filter((who) => who.isPlayer && !who.isStaff && !who.dead);
  if (players.length === 0) return;
  const who = players[random(players.length)]!;
  self.setBody(who.body);
  self.setHue(who.hue);
  self.rename(`${who.name} (Travesty)`);
  const cloned: number[] = [];
  const mine = new Set(self.worn().map(({ layer }) => layer));
  for (const { thing, layer } of who.worn()) {
    if (layer >= 25 || NOT_COPIED.has(layer)) continue;
    if (mine.has(layer)) continue;
    cloned.push(self.dress(thing.graphic, layer, { hue: thing.hue, passing: true }).serial);
  }
  self.data['disguised'] = true;
  self.data['cloned'] = cloned;
  self.data['style'] = styleFor(who);
  self.data['heals'] = who.baseSkill('Healing') > 20;
  // A bard's shape plays as they would: each of the three they know past fifty.
  self.data['plays'] = (['Discordance', 'Peacemaking', 'Provocation'] as const).filter(
    (skill) => who.baseSkill(skill) > 50,
  );
  self.effect(0x376a, { speed: 1, duration: 14 });
  self.sound(0x511);
  self.redraw();
  putOff(self, 'body change', 10);
  const disguisedAt = self.engine.now();
  self.data['disguisedAt'] = disguisedAt;
  self.after(60, () => {
    if (self.data['disguisedAt'] === disguisedAt) restore(self);
  });
}

function restore(self: Creature, corpse?: Thing): void {
  if (!self.data['disguised']) return;
  const cloned = (self.data['cloned'] as number[] | undefined) ?? [];
  for (const { thing } of self.worn()) if (cloned.includes(thing.serial)) thing.remove();
  for (const thing of corpse?.contents() ?? []) if (cloned.includes(thing.serial)) thing.remove();
  for (const key of ['disguised', 'cloned', 'style', 'heals', 'plays', 'disguisedAt'])
    delete self.data[key];
  self.rename(NAME);
  self.setHue(0);
  self.setBody(BODY);
  self.redraw();
}

/** Binding his own wounds, in a shape that knows how: six and a half seconds, then cured or healed by his Healing and Anatomy. */
function bandage(self: Creature): void {
  if (
    !self.data['heals'] ||
    self.data['healing'] ||
    (self.hits >= self.hitsMax * 0.78 && !self.poisoned)
  )
    return;
  self.data['healing'] = true;
  self.after(6.5, () => {
    delete self.data['healing'];
    if (!self.data['heals'] || self.dead) return;
    const healing = self.skill('Healing');
    const anatomy = self.skill('Anatomy');
    if (self.poisoned) {
      const chance = (healing - 30) / 50 - (self.poisonLevel ?? 0) * 0.1;
      if (healing >= 60 && anatomy >= 60 && chance > Math.random()) self.cure(self);
      return;
    }
    if ((healing + 10) / 100 <= Math.random()) return;
    const least = anatomy / 10 + healing / 6 + 4;
    const most = anatomy / 8 + healing / 3 + 4 + 10;
    self.heal(Math.trunc(least + Math.random() * (most - least)));
  });
}

/**
 * Playing, in a bard's shape: now and then (one time in three as he thinks,
 * five to twelve and a half seconds apart for each) a song of discord at
 * whom he fights if they are not in discord already, else calming them if
 * they are not calm, else setting them (if they are a creature: a pet) upon
 * another near them; his own Musicianship and bard's skills played as a
 * creature plays (game/skills/barding.ts `perform`).
 */
function playBard(self: Creature): void {
  const plays = (self.data['plays'] as string[] | undefined) ?? [];
  const target = self.target;
  if (plays.length === 0 || !target || target.dead) return;
  const barding = self.engine.service<Barding>('barding');
  if (!barding) return;
  const tryOne = (skill: 'discordance' | 'peacemaking' | 'provocation', calm: boolean): boolean => {
    const known = {
      discordance: 'Discordance',
      peacemaking: 'Peacemaking',
      provocation: 'Provocation',
    }[skill];
    if (!plays.includes(known) || calm || !due(self, skill) || Math.random() >= 0.33) return false;
    barding.perform(self, skill, target);
    putOff(self, skill, 5 + Math.random() * 7.5);
    return true;
  };
  if (tryOne('discordance', barding.inDiscord(target))) return;
  if (tryOne('peacemaking', barding.pacified(target))) return;
  tryOne('provocation', false);
}

export default creature('travesty', {
  name: NAME,
  since: 'ml',
  bodies: [BODY],
  hits: [35000, 35000],
  damage: [11, 18],
  str: 925,
  dex: 925,
  int: 925,
  stepSeconds: 0.4,
  wrestling: 310,
  tactics: 110,
  anatomy: 110,
  skills: {
    'Resisting Spells': 110,
    Healing: 110,
    Poisoning: 110,
    'Detecting Hidden': 100,
    Hiding: 100,
    Parrying: 105,
    Magery: 110,
    'Evaluating Intelligence': 110,
    Meditation: 110,
    Necromancy: 110,
    'Spirit Speak': 110,
    Focus: 110,
    Spellweaving: 110,
    Bushido: 110,
    Ninjitsu: 110,
    Chivalry: 110,
    Musicianship: 110,
    Discordance: 110,
    Provocation: 110,
    Peacemaking: 110,
  },
  armor: 50,
  resists: {
    physical: [50, 70],
    fire: [50, 70],
    cold: [50, 70],
    poison: [50, 70],
    energy: [50, 70],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 30000,
  karma: -30000,
  treasureLevel: 5,
  sound: 1134,
  abilities: [
    only(['mage', 'necro', 'necromage'], castsSpells()),
    only(['ninja'], ninjaFighting()),
    only(['samurai'], samuraiFighting()),
  ],
  loot: [arcanistScrolls(1, 6), ...lootPack('super boss', 8)],
  onRestore(self) {
    // A restart ends a shape he had taken (what he copied of it was never saved) and a bandage he was binding.
    delete self.data['healing'];
    restore(self);
  },
  onHurt(self) {
    if (Math.random() < 0.1 && due(self, 'mirror image')) {
      self.cast('Mirror Image', { free: true });
      putOff(self, 'mirror image', between(20, 45));
    }
    if (Math.random() < 0.25 && due(self, 'body change')) disguise(self);
  },
  onThink(self) {
    bandage(self);
    playBard(self);
    // Once, below two thousand: the Black Order at the corners of the room, and he is elsewhere in it.
    if (!self.target || self.hits >= 2000) return;
    const service = self.engine.service<{ once(boss: Being, name: string): boolean }>('peerless');
    const first = service ? service.once(self, 'ninjas') : !self.data['ninjas'];
    if (!first) return;
    self.data['ninjas'] = true;
    for (const [x, y, z] of NINJA_SPOTS)
      for (const kind of ['dragons flame mage', 'serpents fang assassin', 'tigers claw thief'])
        helper(self, kind, { map: self.map, x, y, z });
    if (self.map === 3 && self.x >= 65 && self.x < 195 && self.y >= 1865 && self.y < 1990) {
      const [x, y, z] = WARPS[random(WARPS.length)]!;
      self.engine.teleport(self, { map: self.map, x, y, z });
    }
  },
  onDeath(self, _killer, corpse) {
    restore(self, corpse);
    if (corpse?.spot) {
      corpse.setAmount(BODY);
      corpse.setHue(0);
      corpse.place({ ...corpse.spot, map: corpse.map ?? self.map });
    }
    if (corpse) {
      corpse.add('eye of the travesty');
      corpse.add('orders from minax');
      corpse.add(
        [
          'travestys sushi preparations',
          'travestys fine teakwood tray',
          'travestys collection of shells',
        ][random(3)]!,
      );
      if (Math.random() < 0.6) corpse.add('pet parrot');
      if (Math.random() < 0.1) corpse.add('tragic remains of travesty');
      if (Math.random() < 0.05) corpse.add('imprisoned dog');
      if (Math.random() < 0.05) dropIf(self, corpse, 'mark of travesty');
      if (Math.random() < 0.025) dropIf(self, corpse, 'malekis honor');
    }
    died(self, corpse);
  },
});
