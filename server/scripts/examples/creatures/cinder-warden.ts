// What this file uses from the scripting API. The lower-case names are helpers
// (`creature` makes a kind of creature, `system` a system, and the rest are
// ready-made abilities and loot); the `type` names are only for TypeScript's
// checking and do nothing when the server runs.
import {
  castsSpells,
  creature,
  deathBurst,
  enrage,
  fireBreath,
  lootPack,
  regenerate,
  summon,
  system,
  type Ability,
  type Being,
  type Creature,
  type CreatureScript,
  type ResistKind,
} from '@uojs/server/scripting';
// The game's own libraries of creature abilities are scripts like any other, and a shard's creature may use them.
import { aura, fromEra, library } from '../../game/creatures/_monster-abilities.ts';

/**
 * The Cinder Warden: a showcase of what a creature's script can say and do,
 * one section at a time. It is a boss of living fire that fights in three
 * phases, calls hounds to its side, casts, breathes, speaks, and leaves a
 * staff of its own behind (items/emberheart-staff.ts).
 *
 * This one file holds four scripts, which is allowed: a file may export a list.
 *
 * - the warden itself;
 * - its cinder hounds, twice: once for the eras before Age of Shadows and
 *   once from it on, because they work differently (see "Eras" below);
 * - a small system, its herald, which tells the shard's event stream what the
 *   warden does: creatures and items have no event stream of their own, and
 *   ask a system to speak for them.
 *
 * Spawn it with "[spawn cinderwarden" (a name of several words is one word
 * to spawners and staff).
 *
 * A few things that recur below:
 * - Numbers written `0x...` are hexadecimal, as the client's own lists of
 *   graphics, hues, effects and sounds give them; `0x489` and `1161` are the
 *   same number written two ways.
 * - A pair `[min, max]` is a range: each time, a whole number from the first
 *   to the second, both included, is chosen at random.
 * - Distances are in tiles, times in seconds, and chances from 0 (never) to
 *   1 (always) unless a comment says per cent.
 */

// ---- settings: what those who run the shard may change from the panel, without touching this file ----
//
// Every creature has its numbers as settings already (hits, damage, skills,
// gold...). These are the warden's own besides. Read them each time they are
// wanted, never once at the top: a change on the panel takes effect at once.
//
// Each setting is named by its key (`staffChance`), which is how the script
// reads it. Every one has a `label` (its name on the panel), an optional
// `help` (the line under it), a `type`, and a `default` (its value until
// someone changes it). A `number` may have a `min` and `max` the panel keeps
// it within, and a `unit` shown beside it; a `choice` lists its `options`; a
// `text` may have a `maxLength` in letters; a `boolean` is on or off.

const SETTINGS = {
  // How likely, in per cent (0 never, 100 always), the warden's corpse is to hold the Emberheart Staff.
  staffChance: {
    label: 'Chance of the Emberheart Staff',
    help: 'How likely its body is to hold the staff that is its own.',
    type: 'number',
    default: 10,
    min: 0,
    max: 100,
    unit: '%',
  },
  // In its last phase it keeps calling hounds while fewer than this many of its own are near; 0 calls none that way.
  broodSize: {
    label: 'Most hounds at its side',
    help: 'Once badly hurt it keeps calling hounds, up to this many at once.',
    type: 'number',
    default: 4,
    min: 0,
    max: 12,
  },
  // How quickly it calls those hounds: one every 25 seconds if 'patient', every 12 if 'wrathful' (see onThink).
  temper: {
    label: 'Temper',
    help: 'How often, once badly hurt, it calls another hound: patient every 25 seconds, wrathful every 12.',
    type: 'choice',
    default: 'wrathful',
    options: ['patient', 'wrathful'],
  },
  // What it says aloud when a player comes into sight; "{name}" is replaced with that player's name.
  greeting: {
    label: 'What it says on seeing someone',
    help: '{name} is the name of whoever it has seen.',
    type: 'text',
    default: 'Another moth for the flame, {name}?',
    maxLength: 120,
  },
  // On (true), every player online is told who killed it; off, its death is only an event for webhooks.
  heraldDeath: {
    label: 'Tell everyone when it falls',
    help: 'A line every player in the game sees, naming who put it out.',
    type: 'boolean',
    default: true,
  },
} as const; // `as const` keeps each value exactly as written, so TypeScript can check the settings' types.

// The warden's kind, as the server knows it: its name in `creature('cinder warden', ...)` below, run together into one word.
const KIND = 'cinderwarden';
// The warden's settings as they are now, panel changes included: `tuning(self)['staffChance']` and so on.
const tuning = (self: Being) => self.engine.settingsOf('creature', KIND);

// ---- the herald: the warden's events, through a system ----
//
// A system is a script that runs for the whole shard rather than for one
// creature or item. `system(name, setup, description)` makes one: `setup` runs
// once as the shard starts, and here only `provide`s an object other scripts
// may ask for by name. Staff may switch a system off on the panel, so those
// who ask for it must cope with its not being there.

/** What the herald offers the warden and its staff, under the name "cinder-warden". */
export interface CinderHerald {
  /** Sends out an event, as "cinder-warden.<type>", for webhooks and the API's event stream. */
  tell(type: string, data: Record<string, unknown>): void;
  /** The warden has fallen: an event, and a line for everyone if the shard wants one. */
  fallen(warden: Being, killer: Being | undefined): void;
}

const herald = system(
  // The system's name: its events go out as "cinder-warden.<type>", and the panel lists it by this name.
  'cinder-warden',
  // `shard` is the system's own handle on the shard (events, broadcasts), `engine` the game's, `provide` shares an object.
  ({ shard, engine, provide }) => {
    provide<CinderHerald>('cinder-warden', {
      tell: (type, data) => shard.emit(type, data),
      fallen(warden, killer) {
        // An event "cinder-warden.slain": the warden's serial (its unique number) and who killed it, if anyone.
        shard.emit('slain', {
          warden: warden.serial,
          killer: killer ? engine.describe(killer) : null,
        });
        // A line every player sees, if the warden's "Tell everyone when it falls" setting is on; 0x489 is its colour.
        if (tuning(warden)['heraldDeath'] === true)
          shard.broadcast(
            killer
              ? `The Cinder Warden has been put out by ${killer.name}!`
              : 'The Cinder Warden has guttered out.',
            0x489,
          );
      },
    });
  },
  // What the panel says the system is for.
  "The Cinder Warden's herald: tells the shard's event stream what the warden and its staff do.",
);

/**
 * Something for the herald to say, if it is there (it may have been switched off on the panel).
 * `type` is the event's name after "cinder-warden."; `data` what it carries, with the warden's serial added.
 */
const tell = (self: Being, type: string, data: Record<string, unknown> = {}): void =>
  self.engine.service<CinderHerald>('cinder-warden')?.tell(type, { warden: self.serial, ...data });

// ---- fire that is resisted as fire ----
//
// `damage` hurts plainly. The fight's system can also hurt by kinds of harm,
// which from Age of Shadows on the target's resistances reduce; before it,
// harm is harm. Telling the law who harmed whom keeps blame and retaliation right.

// What the game's "combat" system offers: `harm` hurts by kinds, each in per cent of the whole ({ fire: 100 } is all fire).
interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

// Burns `who` for `amount` hit points of fire, as the warden's doing.
function scorch(self: Being, who: Being, amount: number): void {
  self.engine.harmed(self, who);
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(who, amount, { fire: 100 }, self);
  else who.damage(amount, self); // no combat system: plain harm instead
}

// A whole number from `min` to `max`, both included, at random: roll(15, 25) is anything from 15 to 25.
const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

/** Whoever its fire may touch: living players, not staff, within `range` tiles (the hidden too). */
const foesNear = (self: Creature, range: number): Being[] =>
  self.nearby(range).filter((who) => who.isPlayer && !who.dead && !who.isStaff);

// ---- an ability of its own ----
//
// An ability is an object with a name and any of think, hit, hurt and death.
// Written once, it can be given to any creature. This one only does anything
// in the warden's last phase.
//
// - think(self, target): each time the creature thinks while it has someone to fight;
// - hit(self, target, damage): when one of its blows lands (return a number to change the harm);
// - hurt(self, by, amount): when it is hurt and lives;
// - death(self, killer): when it dies.

const cinderNova: Ability = {
  // The name it is listed by wherever the creature's abilities are shown.
  name: 'cinder nova',
  think(self) {
    // Only in phase 3, and only once every 20 seconds: `ready(name, seconds)` is true at most once per that many seconds.
    if (Number(self.data['phase'] ?? 1) < 3 || !self.ready('cinder nova', 20)) return;
    // While it draws the fire in it holds its blows (see onSwing).
    self.data['inhaling'] = true;
    self.emote('draws the flames about it into itself');
    self.sound(0x15f); // the client's sound number
    // Two seconds later, if it is still in the world: a timer of its own.
    self.after(2, () => {
      self.data['inhaling'] = false;
      // The client's effect 0x3709 (a column of flame) on itself: `speed` and `duration` are the client's frame timings.
      self.effect(0x3709, { speed: 10, duration: 30 });
      self.sound(0x208);
      // Every player within 3 tiles takes 15 to 25 fire. Change the 3 for a wider blast, the numbers for more or less harm.
      for (const who of foesNear(self, 3)) scorch(self, who, roll(15, 25));
    });
  },
};

// An aura from the game's library: as it thinks, fight or no, heat hurts those about it.
// The heat aura burns those within 5 tiles for 7 fire, at most once every 5 seconds, from Lord Blackthorn's Revenge on.
// `HEAT.ability` names it among the warden's abilities; `HEAT.think` is what does the burning (called from onThink).
const HEAT = aura('heat');

// ---- its phases ----
//
// Above two thirds of its health it fights hand to hand. Below, it takes to
// the air and hurls cinders from afar while its hounds come. Below a third it
// lands, burns hotter and faster, and keeps calling hounds.
//
// The phase it is in is kept in `self.data['phase']` (1, 2 or 3). `data` is a
// place for a script's own notes on a creature; it lasts as long as the creature.

// The phase its health says it should be in: `hits` is its health now, `hitsMax` its most.
const phaseOf = (self: Being): 1 | 2 | 3 =>
  self.hits > (self.hitsMax * 2) / 3 ? 1 : self.hits > self.hitsMax / 3 ? 2 : 3;

// What changes as it enters phase 2 or 3. Changes made here last while it lives and are not saved.
function enterPhase(self: Creature, phase: 2 | 3): void {
  self.data['phase'] = phase;
  self.effect(0x3709, { speed: 10, duration: 30 });
  if (phase === 2) {
    self.say('You only fan the flames!');
    // A creature can change how it fights while it lives: now it shoots from seven tiles off.
    // `range` is in tiles; `effect` is the graphic seen to fly at its target (0x36d4, a fireball).
    self.setRanged({ range: 7, effect: 0x36d4 });
  } else {
    self.say('Burn with me!');
    self.setRanged(undefined); // back to its kind's way: hand to hand
    self.setDamageTypes({ fire: 100 }); // all fire now (read from Age of Shadows on)
    self.setBoost({ speed: 1.25 }); // a quarter quicker to step and to swing
  }
  tell(self, 'phase', { phase }); // an event "cinder-warden.phase", with the phase it is now in
}

/**
 * The hounds within 18 tiles that are still its own: not tamed by anyone.
 * `kind` is a creature's kind run into one word; `masterSerial` is its owner's, if it has one.
 */
const broodOf = (self: Creature): Being[] =>
  self.nearby(18).filter((who) => who.kind === 'cinderhound' && who.masterSerial === undefined);

// ---- the warden ----
//
// A creature's script: its numbers and its behaviour. Anything left out is
// the server's default for it. Its numbers (hits, damage, skills, gold...)
// are settings on the panel too, so a shard may tune them without editing this file.

const warden: CreatureScript = {
  // Identity: what it is called, what it looks like, and how it sounds.
  name: 'the Cinder Warden', // the name players see over it and in its corpse's name
  bodies: [9], // the client's body numbers it may appear as (9, a daemon); several, and each one made picks one
  hue: 0x489, // its colour, by the client's hue number; 0 (or none) leaves the body its own colour
  sound: 357, // the first of its five: idle, roused, attacking, hurt and dying follow

  // Its numbers. Hit points are as Age of Shadows has them; before it, the
  // game gives a creature five thirds as many (a setting of the creatures system).
  hits: [1200, 1400], // its most health: each one spawned gets a number in this range
  damage: [22, 28], // the harm of one of its blows, least and most, before tactics, strength and armour change it
  swingSeconds: 2.2, // seconds between its blows: lower swings faster
  stepSeconds: 0.5, // seconds a step takes it when it is not chasing: lower wanders faster
  str: 800, // strength: scales the harm of its blows
  dex: 120, // dexterity: its stamina
  int: 600, // intelligence: its mana, which its spells and some abilities spend
  // Its fighting skills, in points (0 to 100, or up to 120 or more for a boss):
  wrestling: 110, // how likely its bare-handed blows are to land, and how hard it is to hit
  tactics: 110, // how much harder its blows land
  anatomy: 80, // a little more harm to every blow
  // Any other skill it has, by the skill's name as the client lists it, in points:
  skills: {
    Magery: 100, // which spells it reaches for: a circle for every 12.5 points, so at 100 all eight
    'Evaluating Intelligence': 100, // how hard its spells hit
    'Resisting Spells': 120, // how much of the harm of spells cast at it it shrugs off
    Meditation: 80, // how quickly its mana comes back
  },
  armor: 60, // its armour rating: higher takes more off every blow it is dealt
  // From Age of Shadows on: what it shrugs off of each kind of harm (each one
  // made finds its own in the range), and what its blows are made of.
  // Resistances are in per cent (70 at most for a player, but a creature may
  // have more); a kind left out is 0. Before Age of Shadows these are not read.
  resists: {
    physical: [55, 65], // blows of weapons and claws
    fire: [80, 90], // its own element: little fire hurts it
    cold: [10, 20], // its weakness: cold spells and weapons do the most to it
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, fire: 50 }, // its blows, in per cent of each kind; the shares should come to 100
  poisonImmune: 2, // greater poison and anything weaker does nothing to it
  bleedImmune: true, // bleeding (a weapon's special move, some creatures' bites) does nothing to it
  dispels: true, // sends back whatever was summoned to fight it

  // How it behaves. It goes for players within ten tiles (0 would be one that
  // only fights back), which makes it red; `notoriety` would name it otherwise.
  aggroRange: 10,
  pack: 'cinder', // when one of the pack is hurt, those near it join in
  ignoresYoungProtection: true, // from Mondain's Legacy on, the young are not spared it
  // Nearly beaten, it may break off and run as a fighter does: now and then, not always.
  flees: 0.08, // the share of its health (0.08: 8% or less) at which it may run; leave it out and it never runs
  fleesByChance: true, // runs one time in ten as it thinks, more against a healthier foe, rather than always as an animal does

  // What its killer gains a share of, and the chest a paragon of its kind would carry.
  fame: 18000, // fame is gained by killing it; more fame, more gained
  karma: -18000, // below 0 for an evil thing: killing it gains karma; above 0, and killing it loses some
  treasureLevel: 5, // from 0 to 6: the level of treasure chest a paragon (a stronger, golden version) of its kind carries

  // ---- abilities: the server's own, the game's library's, and its own ----
  //
  // Each one is made by a helper whose options all have defaults; any left
  // out takes that default. Add, remove or reorder them freely.
  abilities: [
    // As a mage, by its Magery: harm, and a heal for itself. `every`: 4 to 7 seconds between spells;
    // `healsBelow`: it heals itself at or below this share of its health (0.2, a fifth). Needs mana for each.
    castsSpells({ every: [4, 7], healsBelow: 0.2 }),
    // A fireball at whoever it fights, once every 15 seconds, for 25 to 35 harm, from up to 8 tiles away, if it can see them.
    fireBreath({ every: 15, damage: [25, 35], range: 8 }),
    // Once in its life, at or below two thirds of its health: 2 'cinder hound's appear and attack its foe, as it says the line.
    summon('cinder hound', { below: 2 / 3, count: 2, says: 'Rise, my embers!' }),
    // At or below a third of its health its blows land 40% harder (`bonus` 0.4); `emote` is shown once, as it happens.
    enrage({ below: 1 / 3, bonus: 0.4, emote: 'blazes white-hot' }),
    // While hurt, it mends 10 to 20 hit points every 10 seconds.
    regenerate({ every: 10, amount: [10, 20] }),
    // As it dies it bursts, hurting every player within 3 tiles for 20 to 30.
    deathBurst({ damage: [20, 30], range: 3 }),
    // From the game's library, and only from Samurai Empire on: before it, it is named and does nothing.
    // Angry Fire: one landed blow in ten, at most every 30 seconds and for 30 mana, also burns for 30 to 40
    // (mostly physical, some fire and energy).
    fromEra('se', library('AngryFire')),
    HEAT.ability, // names the heat aura among its abilities; the burning itself is in onThink
    cinderNova, // its own, written above
  ],

  // ---- loot: by the pack, always, by chance, one of several, and by era ----
  gold: [800, 1200], // gold on its corpse, least and most, besides what the loot packs add
  // Each line of `loot` is one thing that may be on its corpse:
  // - `item`: a kind by its name (or several, of which one is picked);
  // - `amount`: how many, a number or a range (1 if left out);
  // - `chance`: how likely, from 0 to 1 (always, if left out);
  // - `since` / `until`: only from an era on, or only before one.
  loot: [
    // The game's own loot packs, which change by era as the game's creatures' do. The packs, poorest to richest:
    // 'poor', 'meager', 'average', 'rich', 'filthy rich', 'ultra rich', 'super boss'; and the small ones
    // 'gems', 'potions', 'low scrolls', 'medium scrolls', 'high scrolls', 'wands'.
    ...lootPack('filthy rich'),
    ...lootPack('gems', 2), // the second number gives the pack that many times over
    { item: 'ember shard', amount: [3, 6] }, // always: a kind of the staff's file
    { item: 'sulfurous ash', amount: [10, 20] }, // always: a plain thing, by name
    { item: ['ruby', 'amber'], amount: [1, 3], chance: 0.5 }, // half the time, one or the other
    // A magic thing of the era's lists, from Age of Shadows on: up to five properties, between 40% and 100% strong, jewels likeliest.
    {
      magic: {
        properties: 5, // the most magic properties it may have
        intensity: [40, 100], // how strong each property is, in per cent of its range; the killer's luck helps
        // How likely each sort of thing is, by weight: here a jewel is twice as likely as a weapon or armour,
        // and bows and shields never come. Leave `kinds` out for any sort alike.
        kinds: { weapon: 1, ranged: 0, armour: 1, shield: 0, jewel: 2 },
      },
      chance: 0.3, // three times in ten
      since: 'aos', // only from Age of Shadows on
    },
    // Before it, two greater heal potions in its place.
    { item: 'greater heal potion', amount: 2, until: 'aos' }, // `until: 'aos'`: before Age of Shadows only
  ],
  // The unique drop is in onDeath, below, where its chance is a setting.

  settings: SETTINGS, // the settings above, offered on the panel under this creature

  // ---- the moments it has a say in ----
  //
  // Each `on...` is a hook: the server calls it when that happens to the
  // warden. Every one is optional. `self` is always the warden itself.

  // It has just come into the world (spawned by a spawner, by staff, or by a script).
  onSpawn(self) {
    self.data['phase'] = 1;
    // Weapon special moves (from Age of Shadows on): readied at random as its swings begin, paid for from its mana.
    // By the moves' names as the game knows them; leave this out and it uses its kind's own, if any.
    self.data['weaponMoves'] = ['MortalStrike', 'CrushingBlow'];
    tell(self, 'risen', { map: self.map, x: self.x, y: self.y }); // where it rose: which map, and its spot on it
  },

  // Each time it thinks: a few times a second while a player is near, never when none is.
  onThink(self) {
    // The aura works as it thinks, fight or no; an aura is thought for by its creature's own script.
    HEAT.think(self);
    const foe = self.target; // whoever it is fighting, if anyone
    if (!foe || foe.dead) return;
    const phase = Number(self.data['phase'] ?? 1);
    // From the air, a spell of the book now and then: cast as any caster does, with no reagents.
    // At most once every 18 seconds; `at` aims it, `free` needs no reagents (it still takes mana and can fail).
    if (phase === 2 && !self.casting && self.ready('flame strike', 18))
      self.cast('Flame Strike', { at: foe, free: true });
    // Badly hurt, more hounds, as often as its temper says and never more than the setting allows.
    const every = tuning(self)['temper'] === 'patient' ? 25 : 12; // seconds between hounds
    if (phase === 3 && broodOf(self).length < Number(tuning(self)['broodSize'])) {
      if (!self.ready('call hound', every)) return;
      self.emote('tears a hound out of its own flames');
      // `spawn` makes one beside it (pass `{ count: n }` for more); each sets on its foe at once.
      for (const hound of self.spawn('cinder hound')) hound.attack(foe);
    }
  },

  // A player has come within eight tiles, in its sight. Not called again for the same player for half a minute.
  onNotice(self, who) {
    self.say(String(tuning(self)['greeting']).replaceAll('{name}', who.name));
  },

  // Someone spoke within earshot: `speaker` is who, `text` what they said.
  onSpeech(self, speaker, text) {
    // Only those within 8 tiles, and never its own words.
    if (self.distanceTo(speaker) > 8 || speaker.is(self)) return;
    // `/.../i` is a pattern that matches regardless of capitals; `\b` marks the edge of a word.
    if (/\b(who|what) are you\b/i.test(text))
      self.say('I was the hearth of a city. The city is ash. I keep what is left.');
    else if (/\bmercy\b/i.test(text))
      self.say(self.target?.is(speaker) ? 'Fire knows no mercy.' : 'Then walk away while you can.');
  },

  // Someone double-clicked it from close by: `by` is who.
  onUse(self, by) {
    // Double-clicked from close by: what you can tell of it by looking.
    const phase = Number(self.data['phase'] ?? 1);
    // `tell` is a line only they see.
    by.tell(
      phase === 1
        ? 'It burns steadily, at its ease.'
        : phase === 2
          ? 'Its flames gutter and leap.'
          : 'It is burning itself out, and all the fiercer for it.',
    );
  },

  // It is about to swing at its target.
  onSwing(self) {
    // Return false and it does not swing, this time.
    if (self.data['inhaling'] === true) return false;
  },

  // One of its blows has landed on `target` for `damage` hit points.
  onHit(self, target, damage) {
    // A blow that lands may set its target alight: three more burns, a second apart.
    // One blow in four (0.25), and no more than once every 6 seconds; each burn is 2 to 4 fire.
    if (Math.random() < 0.25 && self.ready('ignite', 6)) {
      target.tell('You are set alight!');
      for (let second = 1; second <= 3; second++)
        self.after(second, () => !target.dead && scorch(self, target, roll(2, 4)));
    }
    // Returning a number changes how hard the blow lands; nothing leaves it as it was.
    return damage;
  },

  // It has been hurt and lives.
  onHurt(self) {
    // Its phases, as its health crosses each third: one great blow past both goes through each in turn.
    for (let next = Number(self.data['phase'] ?? 1) + 1; next <= phaseOf(self); next++)
      enterPhase(self, next as 2 | 3);
  },

  // It has been told to do something: `what` is the order's name, `about` whom it concerns, if anyone.
  onOrder(self, what, about) {
    // The server tells a creature that runs from a fight so ("fleeing"); another script may order it with `order`.
    if (what === 'fleeing') self.say(`The embers will remember you, ${about?.name ?? 'thief'}.`);
  },

  // It has died: `killer` is who killed it (if anyone), `corpse` its body, to put things in.
  onDeath(self, killer, corpse) {
    // The unique drop: the staff, by a chance the shard sets, marked with who earned it.
    // `Math.random() * 100` is from 0 up to 100, so a setting of 10 drops it one time in ten.
    if (corpse && Math.random() * 100 < Number(tuning(self)['staffChance'])) {
      const staff = corpse.add('emberheart staff');
      if (staff && killer) staff.set('wonBy', killer.name); // read by the staff's tooltip
    }
    // Its hounds gutter out with it: all but those someone has tamed.
    for (const hound of broodOf(self)) {
      hound.effect(0x3728, { speed: 10, duration: 10 }); // a puff of smoke
      self.engine.remove(hound); // gone from the world: no corpse, no loot
    }
    self.engine.service<CinderHerald>('cinder-warden')?.fallen(self, killer);
  },
};

// ---- its hounds, in two eras ----
//
// Where eras differ in a number, a setting's `byEra` or `engine.era.atLeast`
// says so in one script. Where they differ in how a thing works, it is two
// scripts of the same name, each with its `since` or `until`: only the one
// for the shard's era is in use. Before Age of Shadows a cinder hound is a
// wild thing that bursts into sparks as it dies; from Age of Shadows on a
// tamer may take one, once it has been beaten down.
//
// The eras by key, oldest first: 't2a', 'uor', 'td', 'lbr', 'aos', 'se', 'ml',
// 'sa', 'hs', 'tol', 'ej'. `since: 'aos'` is Age of Shadows and every era after
// it; `until: 'aos'` is every era before it, not Age of Shadows itself.

// What both hounds share; each one below adds to it (`...HOUND` copies these in). See the warden's fields above for what each is.
const HOUND: CreatureScript = {
  name: 'a cinder hound',
  bodies: [98], // a hell hound's body
  hue: 0x489, // the warden's own colour
  sound: 229,
  hits: [70, 90],
  damage: [9, 13],
  str: 120,
  dex: 90,
  int: 40,
  wrestling: 75,
  tactics: 75,
  armor: 30,
  aggroRange: 8, // goes for players within 8 tiles
  pack: 'cinder', // the warden's pack: hurt one and the others near it join in
  fame: 1500,
  karma: -1500,
  gold: [20, 40],
};

// Before Age of Shadows: a wild thing, which bursts as it dies (4 to 8 harm to players within 1 tile).
const houndBeforeAos = creature('cinder hound', {
  ...HOUND,
  until: 'aos',
  abilities: [deathBurst({ damage: [4, 8], range: 1 })],
});

// From Age of Shadows on: resistances, fiery blows, and a tamer may take one.
const houndFromAos = creature('cinder hound', {
  ...HOUND,
  since: 'aos',
  resists: {
    physical: [30, 40],
    fire: [70, 80],
    cold: [0, 10],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 20, fire: 80 }, // its bite is four parts fire to one of physical
  taming: 85.1, // the least Animal Taming skill, in points, it takes to tame one; leave it out and it cannot be tamed
  petSlots: 2, // how many of its master's five pet slots it takes up (1 if left out)
  subdueBeforeTame: true, // it must first be beaten down to a tenth of its health, and taming it costs it half its stats
});

// What this file gives the server: the warden (by the name 'cinder warden'), both hounds, and the herald.
export default [creature('cinder warden', warden), houndBeforeAos, houndFromAos, herald];
