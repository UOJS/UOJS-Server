// From the scripting API: `item` makes a kind of item; the `type` names are only for TypeScript's checking.
import { item, type Being, type ResistKind, type Thing } from '@uojs/server/scripting';
// The game's window library is a helper like any other: a shard's scripts import it from game/_ui.
// (`item as picture`: the library's `item`, a picture of an item, is renamed so as not to clash with the one above.)
import {
  button,
  column,
  item as picture,
  live,
  previews,
  row,
  text,
  window,
} from '../../game/_ui/index.ts';
// Only the type: the herald itself is asked for by name, as the game asks its systems.
import type { CinderHerald } from '../creatures/cinder-warden.ts';

/**
 * The Emberheart Staff: a showcase of what an item's script can say and do,
 * one section at a time. It is the Cinder Warden's own (creatures/cinder-warden.ts),
 * which leaves it on its body now and then, and it is for every era: where
 * the eras differ, it asks which it is in.
 *
 * - Held in both hands, it is a weapon with numbers of its own and magic of
 *   its era: properties, skill bonuses and resistances from Age of Shadows
 *   on; before it, pre-AOS magic of damage and accuracy, and what it does
 *   itself when put on, struck with and taken off.
 * - It holds embers, a count kept on the staff itself and saved with it.
 *   Double-clicked in hand it opens a window, drawn again as it is used:
 *   hurl a cinder at someone (a targeting cursor), or spend an ember to warm
 *   yourself. Either way the staff must cool before it burns again.
 * - Ember shards, which the warden carries, dropped onto the staff feed it an
 *   ember each. They pile up as one item, as reagents do.
 * - It binds to whoever first wields it: nobody else may take it in hand.
 *
 * Neither is made by a craftsman nor sold by any shop here, but either could
 * be: a shopkeeper lists a kind by its name with the rest of its wares
 * (`sells: [{ item: 'ember shard', price: 25 }]`, see creatures/herbalist.ts),
 * and staff make one with "[add emberheart staff".
 *
 * Numbers written `0x...` are hexadecimal, as the client's lists of graphics,
 * hues, effects and sounds give them. Distances are in tiles, times in seconds.
 */

// The staff's kind: the name it is made by ("[add emberheart staff") and its settings are filed under.
const KIND = 'emberheart staff';

// ---- settings: what those who run the shard may change from the panel ----
//
// Read them each time with `engine.settingsOf('item', name)`, never once at
// the top: a change on the panel takes effect at once. `byEra` gives a
// different default from an era on.
//
// Each has a `label` (its name on the panel), an optional `help` line, a
// `type` ('number', 'boolean', 'text' or 'choice') and a `default`. A number
// may have a `min` and `max` the panel keeps it within, and a `unit`.

const SETTINGS = {
  // How many embers a full staff holds: a new staff starts full, and shards and blows refill it up to this.
  embers: {
    label: 'Embers it holds',
    help: 'How many cinders a full staff has in it.',
    type: 'number',
    default: 5,
    min: 1,
    max: 20,
  },
  // Seconds after spending an ember before the same player may spend another: 10 before Age of Shadows, 6 from it on.
  cooldown: {
    label: 'Seconds it must cool',
    help: 'Between one use of its embers and the next.',
    type: 'number',
    default: 10,
    byEra: { aos: 6 },
    min: 1,
    max: 120,
    unit: 'seconds',
  },
  // Hit points of fire a hurled cinder does, before the target's fire resistance (from Age of Shadows on) reduces it.
  cinderHarm: {
    label: 'Harm of a cinder',
    type: 'number',
    default: 18,
    min: 1,
    max: 100,
  },
  // The farthest, in tiles, a cinder may be hurled; the target must also be in plain sight.
  reach: {
    label: 'How far a cinder flies',
    type: 'number',
    default: 10,
    min: 1,
    max: 18,
    unit: 'tiles',
  },
  // Before Age of Shadows: hit points added to every blow that lands (see onHit). Not used from Age of Shadows on.
  blowFire: {
    label: 'Fire on each blow before Age of Shadows',
    help: 'From Age of Shadows on half its harm is fire instead, which resistances reduce.',
    type: 'number',
    default: 4,
    min: 0,
    max: 30,
  },
  // On (true): the first player to wield it owns it, and no other player may. Off: anyone may wield any staff.
  binds: {
    label: 'Binds to whoever first wields it',
    type: 'boolean',
    default: true,
  },
} as const; // `as const` keeps each value exactly as written, so TypeScript can check the settings' types.

// The staff's settings as they are now, panel changes included: `tuning(staff)['reach']` and so on.
const tuning = (thing: Thing) => thing.engine.settingsOf('item', KIND);

// ---- what is kept on the staff ----
//
// `thing.data` is saved with the item and there after a restart; `thing.set`
// changes it. What is kept here: its embers, who it is bound to, who took it
// from the warden, and how many cinders it has hurled in all.
//
// The keys used: 'embers' (a number), 'bound' (a Bound, below), 'wonBy' (the
// name of whoever killed the warden for it, set by the warden's script) and
// 'cinders' (a number). A key never set reads as `undefined`, which `??` below
// replaces with a starting value.

/** Who a staff is bound to: their serial (the unique number every player and thing has) and their name, for showing. */
interface Bound {
  serial: number;
  name: string;
}

// The embers in it now: if none were ever set, it counts as full.
const embersOf = (staff: Thing): number => Number(staff.data['embers'] ?? tuning(staff)['embers']);
// The most it may hold: the "Embers it holds" setting.
const mostEmbers = (staff: Thing): number => Number(tuning(staff)['embers']);
// Who it is bound to, or `undefined` if nobody yet.
const boundTo = (staff: Thing): Bound | undefined => staff.data['bound'] as Bound | undefined;

/** Who may wield it: anyone, until it is bound; then its owner, and staff. */
const mayWield = (staff: Thing, by: Being): boolean => {
  const bound = boundTo(staff);
  return !tuning(staff)['binds'] || !bound || bound.serial === by.serial || by.isStaff;
};

// ---- its cooling ----
//
// The game's clock (`engine.now()`, in seconds) is the one to time things by:
// it is the server's, and stands still when the server does. A wait this
// short is kept on the one who used it (`data` on a Being lasts while they
// are in the game) and not saved.

// The key on the player's `data` under which the moment their cooling ends is kept.
const COOLING = 'emberheart cooling';
// Whole seconds left before they may spend another ember: 0 if they may now.
const waitOf = (by: Being): number =>
  Math.max(0, Math.ceil(Number(by.data[COOLING] ?? 0) - by.engine.now()));
// Starts their cooling: it ends "Seconds it must cool" from now.
const cool = (staff: Thing, by: Being): void => {
  by.data[COOLING] = by.engine.now() + Number(tuning(staff)['cooldown']);
};

/**
 * An event on the shard's stream, through the warden's herald, if it is there.
 * It goes out as "cinder-warden.<type>", with the staff's serial added to `data`.
 */
const tell = (staff: Thing, type: string, data: Record<string, unknown>): void =>
  staff.engine.service<CinderHerald>('cinder-warden')?.tell(type, { staff: staff.serial, ...data });

// ---- what it does ----

// What the game's "combat" system offers: `harm` hurts by kinds, each in per cent of the whole ({ fire: 100 } is all fire).
interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

/** Spends an ember. False, and they are told why, if it cannot be spent now. */
function spend(staff: Thing, by: Being): boolean {
  const wait = waitOf(by);
  if (wait > 0) {
    by.tell(`The staff is still cooling: ${wait} seconds more.`);
    return false;
  }
  const embers = embersOf(staff);
  if (embers <= 0) {
    by.tell('The staff is cold. Feed it an ember shard.');
    return false;
  }
  staff.set('embers', embers - 1);
  cool(staff, by);
  return true;
}

/**
 * Hurls a cinder at someone picked with a targeting cursor. Returns the line
 * to show in the window: what came of it, or why not ('' if they were told already).
 */
function hurl(staff: Thing, by: Being, target: Being): string {
  if (target.is(by)) return 'You think better of it.';
  if (target.dead) return 'There is no warmth left in that one to take.';
  // No farther than the "How far a cinder flies" setting, and with a clear line to them.
  if (by.distanceTo(target) > Number(tuning(staff)['reach']) || !by.lineTo(target))
    return 'That is too far away, or out of sight.';
  // The shard's rules have their say first (a sanctuary where nobody may be harmed, for one).
  const forbidden = by.engine.forbidden('harm', by, target);
  if (forbidden) return forbidden;
  if (!spend(staff, by)) return '';
  staff.set('cinders', Number(staff.data['cinders'] ?? 0) + 1); // its count of cinders hurled, shown in the window
  // A fireball (graphic 0x36d4) flies from them to the target at speed 7, with sound 0x15e as it bursts.
  by.engine.fly(by, target, 0x36d4, 7, 0x15e);
  // Harm of fire, as the fight reckons it, told to the law so that blame follows.
  by.engine.harmed(by, target);
  const harm = Number(tuning(staff)['cinderHarm']);
  const combat = by.engine.service<Combat>('combat');
  if (combat) combat.harm(target, harm, { fire: 100 }, by);
  else target.damage(harm, by); // no combat system: plain harm instead
  tell(staff, 'cinder', { by: by.serial, target: target.serial, harm });
  return `The cinder strikes ${target.name}.`;
}

/** Spends an ember to mend 10 hit points and give back 20 stamina. Returns the line for the window, as `hurl` does. */
function warm(staff: Thing, by: Being): string {
  if (!spend(staff, by)) return '';
  by.heal(10, by); // hit points mended
  by.refresh(20); // stamina given back
  by.effect(0x376a, { speed: 9, duration: 32 }); // sparkles about them
  by.sound(0x1f2);
  return 'Warmth spreads through you.';
}

// ---- its window ----
//
// Laid out by the server from boxes (game/_ui): words and pictures in rows
// and columns, each button standing for a value of the script's own. `live`
// keeps it open: each answer gives the state it is drawn again with.
//
// Sizes and gaps are in pixels. Words' `hue`s are the client's colour numbers.

// What each of its buttons stands for: the answer says which was pressed.
type Press = 'hurl' | 'warm' | 'close';
// What the window is drawn from, besides the staff: its state, kept while it is open.
interface Shown {
  /** What the last thing done came to, shown at the foot. */
  note?: string;
}
// Everything the window shows, as plain values: read from the staff and its holder in the game,
// or made up for a preview (below), so the window can be drawn without either.
interface StaffView {
  graphic: number;
  hue: number;
  embers: number;
  most: number;
  /** Seconds before it burns again: 0 when ready. */
  wait: number;
  /** Who it is bound to, by name: nobody yet if left out. */
  bound?: string;
  cinders: number;
  note?: string;
}

// Which kind of window this is, by a number of the script's own from 1 to 65535. A player has one
// window of a kind open at a time, so drawing it again replaces the one open; give each window its own.
const WINDOW_KIND = 0x7e51;

// What the window shows of a staff, as `by` sees it now.
const viewOf = (staff: Thing, by: Being, shown: Shown): StaffView => ({
  graphic: staff.graphic,
  hue: staff.hue,
  embers: embersOf(staff),
  most: mostEmbers(staff),
  wait: waitOf(by),
  ...(boundTo(staff) ? { bound: (boundTo(staff) as Bound).name } : {}),
  cinders: Number(staff.data['cinders'] ?? 0),
  ...(shown.note ? { note: shown.note } : {}),
});

// The window, from what it shows.
function draw(view: StaffView) {
  const { embers, wait, bound, cinders } = view;
  return window<Press>(
    // Its title, its width in pixels (its height is as much as its contents need), its kind, and the gap between its parts.
    { title: 'The Emberheart Staff', width: 300, kind: WINDOW_KIND, gap: 8 },
    // A row: the staff's picture on the left, lines about it on the right, centred against each other.
    row(
      { gap: 10, align: 'center' },
      picture(view.graphic, { hue: view.hue, box: [44, 60] }), // the staff's own art and colour, in a 44 by 60 box
      column(
        { gap: 4 },
        // Yellow while it has embers, red when it is cold.
        text(`Embers: ${embers} of ${view.most}`, { hue: embers > 0 ? 0x35 : 0x22 }),
        text(wait > 0 ? `Cooling: ${wait} seconds` : 'Ready to burn', {
          hue: wait > 0 ? 0x3b2 : 0x44, // grey while cooling, green when ready
        }),
        // `&&`: these lines are shown only when there is something to say; otherwise they are left out.
        bound !== undefined && text(`Bound to ${bound}`),
        cinders > 0 && text(`Cinders hurled: ${cinders}`),
      ),
    ),
    // The last thing done, wrapped to the window's width; left out if there is none.
    view.note ? text(view.note, { wrap: true, width: 'grow' }) : undefined,
    // Each button: the value it stands for, and its words.
    button<Press>('hurl', { label: 'Hurl a cinder' }),
    button<Press>('warm', { label: 'Warm yourself' }),
    // `art`: the client's pictures for the button, up and pressed (4017 and 4019, its cancel button).
    button<Press>('close', { art: [4017, 4019], label: 'Put it away' }),
  );
}

// Previews: the window drawn from made-up values, for the panel's Windows page (and the layout
// checker and the tests). Nothing in the world is touched. `leads` says which preview a button
// goes on to, by what it stands for, so the page (and "Show me in the game") can be clicked
// through as a player would: here, from a staff ready to burn to what warming or hurling shows.
const ready: StaffView = {
  graphic: 0x0df0,
  hue: 0x489,
  embers: 5,
  most: 5,
  wait: 0,
  bound: 'Lyra',
  cinders: 2,
};
previews(
  'emberheart staff',
  {
    ready: { draw: () => draw(ready), leads: { warm: 'warmed', hurl: 'a cinder hurled' } },
    warmed: () => draw({ ...ready, embers: 4, wait: 6, note: 'Warmth spreads through you.' }),
    'a cinder hurled': () =>
      draw({ ...ready, embers: 4, wait: 6, cinders: 3, note: 'The cinder strikes Bram.' }),
    'cold, not yet bound': {
      draw: () => draw({ graphic: 0x0df0, hue: 0x489, embers: 0, most: 5, wait: 0, cinders: 0 }),
      description: 'No embers left, and nobody has wielded it yet.',
    },
  },
  {
    description: "The Emberheart Staff's window, opened with the staff in hand.",
    file: import.meta.url,
  },
);

// Whether `by` has this staff in their hands now.
const inHand = (staff: Thing, by: Being): boolean =>
  by.inHands.some((held) => held.serial === staff.serial);

// Opens the staff's window to `by`, and keeps it open as they use it.
function open(staff: Thing, by: Being): void {
  const shown = live<Shown, Press>(by, {
    state: {}, // what it is first drawn from: no note yet
    // Drawn afresh each time; nothing shows none, which is where a check that they may still use it goes.
    draw: (state) => {
      if (!staff.exists || !inHand(staff, by))
        return void by.tell('You must hold the staff to use it.');
      return draw(viewOf(staff, by, state));
    },
    // A button was pressed: return the state to draw it again with, or `undefined` to leave it closed.
    answer: ({ pressed }) => {
      if (pressed === 'warm') return { note: warm(staff, by) || undefined };
      if (pressed === 'close') return undefined;
      // A targeting cursor: the window is put away meanwhile and drawn again after, with what came of it.
      by.pickThen(
        (picked) => {
          const note = picked?.being ? hurl(staff, by, picked.being) : 'You lower the staff.';
          shown.show({ note: note || undefined });
        },
        'Hurl a cinder at whom?', // the words shown with the cursor
        { ground: false, mood: 'harmful' }, // people and things only, not the ground; a harmful (red) cursor
      );
      return undefined;
    },
  });
}

// ---- the staff ----
//
// An item's script: what it is, and its behaviour. `item(name, {...})` makes
// a kind of item that staff, loot and other scripts make by that name.

const staff = item(KIND, {
  // Its look. It is held in both hands because the client's data for its
  // graphic (a black staff) says so: `thing.wornOn` reads the layer.
  name: 'the Emberheart Staff', // what players see it called
  graphic: 0x0df0, // the client's item graphic: its look on the ground, in a pack and in hand
  hue: 0x489, // its colour, by the client's hue number; 0 (or none) is the graphic's own

  // As a weapon, its own numbers: before Age of Shadows, then its numbers and
  // its two special moves from it on, and from Mondain's Legacy its swing in seconds.
  weapon: {
    skill: 'Mace Fighting', // the skill it is fought with: "Swordsmanship", "Mace Fighting", "Fencing", "Archery" or "Wrestling"
    damage: [10, 34], // the harm of one blow, least and most, before skills and strength add to it
    speed: 35, // how quickly it swings: higher is faster (a katana is 58, a halberd 25)
    strength: 35, // the strength needed to wield it
    action: 12, // swung two-handed
    hitSound: 0x233, // the client's sound when a blow lands
    missSound: 0x239, // and when one misses
    // From Age of Shadows on, these take the place of the numbers above.
    aos: {
      damage: [14, 17],
      speed: 39,
      strength: 35,
      // Its two special moves, primary and secondary, by the game's names for them.
      abilities: ['WhirlwindAttack', 'ParalyzingBlow'],
      // From Mondain's Legacy on: its swing as `seconds` between blows (lower is faster) in place of `speed`.
      ml: { damage: [14, 17], seconds: 2.75, strength: 35 },
    },
  },

  settings: SETTINGS, // the settings above, offered on the panel under this item

  // ---- the moments it has a say in ----
  //
  // Each `on...` is a hook: the server calls it when that happens to the
  // staff. Every one is optional. `staff` is always the staff itself.

  // It has just been made by its kind's name.
  onCreate(staff) {
    // Made by its name (as loot, by staff, from the API): what every one of them has.
    staff.set('weight', 6); // in stones
    staff.set('embers', mostEmbers(staff)); // it starts full
    staff.set('hits', 150); // its condition, and the most it can have
    staff.set('maxHits', 150);
    if (staff.engine.era.atLeast('aos')) {
      // Magic as Age of Shadows has it, read by the game's item-properties system and the fight.
      staff.set('properties', {
        spellChanneling: 1, // a spell may be cast with it in hand
        castSpeed: 1, // faster casting 1: each spell a quarter of a second quicker to cast
        spellDamage: 10, // the wielder's harmful spells do 10% more
        hitFireball: 25, // a blow casts a fireball one time in four
        intBonus: 5, // 5 more intelligence while it is held
        nightSight: 1, // the wielder sees in the dark
        luck: 100, // 100 more luck: better loot from the wielder's kills
      });
      // Points added to the wielder's skills while it is held.
      staff.set('skillBonuses', { Magery: 5, 'Evaluating Intelligence': 5 });
      staff.set('resists', { fire: 10, cold: -5 }); // what it adds to its wielder's resistances
      staff.set('damageKinds', { fire: 50 }); // half its harm is fire
    } else {
      // Before it, pre-AOS magic: each a level from 1 to 5. A damage level of 3 is "force" (of ruin, might,
      // force, power, vanquishing): 5 more harm to each blow, before scaling. Accuracy 2 is "surpassingly
      // accurate": 10 more points of its skill while it is used.
      staff.set('oldMagic', { damage: 3, accuracy: 2 });
    }
  },

  // Someone has taken it in hand: `by` is who.
  onEquip(staff, by) {
    if (!mayWield(staff, by)) {
      by.tell(`The staff knows ${boundTo(staff)?.name}, and sears your hands. You put it away.`);
      by.stow(staff); // back into their pack
      return;
    }
    // The first player to wield it, if the "Binds" setting is on: it is theirs from now on.
    if (tuning(staff)['binds'] && !boundTo(staff) && by.isPlayer) {
      staff.set('bound', { serial: by.serial, name: by.name } satisfies Bound);
      by.tell('The staff warms to your touch. It is yours now, and nobody else may wield it.');
      tell(staff, 'bound', { to: by.serial });
    }
    by.effect(0x3709, { speed: 10, duration: 30 }); // a column of flame about them
    by.sound(0x208);
    // From Age of Shadows on, its properties do this (the item-properties system); before it, the staff itself.
    if (!staff.engine.era.atLeast('aos')) {
      // 5 more Magery while held, under the staff's name, so that onUnequip can take that one off again.
      by.setSkillMod(KIND, 'Magery', 5);
      // Night sight while held; noted on them only if the staff gave it, so it takes away only its own.
      if (!by.nightSightWorn) {
        by.setNightSightWorn(true);
        by.data['emberheart sight'] = true;
      }
    }
  },

  // Someone has put it away or taken it off: undoes what onEquip gave them.
  onUnequip(_staff, by) {
    by.setSkillMod(KIND, 'Magery', undefined); // `undefined` takes the staff's Magery off
    if (by.data['emberheart sight'] === true) {
      by.setNightSightWorn(false);
      delete by.data['emberheart sight'];
    }
  },

  // A blow with it has landed on `target` for `damage` hit points; `_wielder` (unused here) is who swung.
  onHit(staff, _wielder, target, damage) {
    // One blow in five fans an ember into it, up to its most.
    if (Math.random() < 0.2 && embersOf(staff) < mostEmbers(staff))
      staff.set('embers', embersOf(staff) + 1);
    target.effect(0x3709, { speed: 10, duration: 20 });
    // Before Age of Shadows a few points of fire on top of the blow; from it on, its damageKinds see to that.
    // What is returned is how hard the blow lands.
    return staff.engine.era.atLeast('aos') ? damage : damage + Number(tuning(staff)['blowFire']);
  },

  // Someone within reach has double-clicked it.
  onUse(staff, by) {
    if (!inHand(staff, by)) return by.tell('You must hold the staff to use it.');
    if (!mayWield(staff, by)) return by.tell('The staff will not burn for you.');
    open(staff, by);
  },

  // `by` has dropped `given` onto it.
  onReceive(staff, given, by) {
    // Something dropped onto it: an ember shard is taken (true: one is used up), anything else treated as on any item.
    // Returning false refuses it, and it goes back where it came from.
    if (given.kind !== 'ember shard') return;
    if (embersOf(staff) >= mostEmbers(staff)) {
      by.tell('The staff is full.');
      return false;
    }
    staff.set('embers', embersOf(staff) + 1);
    by.tell('The staff drinks in the ember.');
    by.sound(0x15f);
    return true;
  },

  // Someone has looked at it (single-clicked): return what it is called, or nothing for its plain name.
  onLook(staff) {
    // Before Age of Shadows there are no tooltips, so its name says how many embers it has.
    if (!staff.engine.era.atLeast('aos')) return `${staff.name} (${embersOf(staff)} embers)`;
  },

  // The lines of its tooltip (from Age of Shadows on), asked again whenever the staff changes.
  tooltip(staff) {
    // From Age of Shadows on, lines of its own under its properties: the client's words, by number.
    // `cliloc` is the number of a line in the client's own text; `args` fills its blank.
    const bound = boundTo(staff);
    const wonBy = staff.data['wonBy'];
    return [
      { cliloc: 1060584, args: String(embersOf(staff)) }, // uses remaining: ~1_val~
      ...(bound ? [{ cliloc: 1042971, args: `Bound to ${bound.name}` }] : []), // ~1_NOTHING~
      ...(typeof wonBy === 'string'
        ? [{ cliloc: 1042971, args: `Taken from the Cinder Warden by ${wonBy}` }]
        : []),
    ];
  },

  // Its hour on the ground is up: return false and it stays another hour; nothing, and it decays as any item.
  // Left on the ground, a bound staff does not rot away: its owner may come back for it.
  onDecay: (staff) => (boundTo(staff) ? false : undefined),
});

// ---- the ember shard ----
//
// The smallest an item's script can be: a name, a graphic, a hue, and one hook.

const shard = item('ember shard', {
  name: 'ember shard',
  // A reagent's graphic, which piles up; its own colour keeps it from piling with plain sulfurous ash.
  graphic: 0x0f8c,
  hue: 0x489,
  // Double-clicked: a hint of what it is for. Feeding the staff is the staff's onReceive, above.
  onUse: (_shard, by) => by.tell('Drop it onto the Emberheart Staff to feed it an ember.'),
});

// What this file gives the server: both kinds of item.
export default [staff, shard];
