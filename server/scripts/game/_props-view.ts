import type { Being, Engine, Thing } from '@uojs/server/scripting';
import {
  BEING_PROPS,
  THING_PROPS,
  hex,
  liesInWorld,
  propOf,
  type BeingProp,
  type ThingProp,
} from './_props.ts';

/**
 * Everything a player, a creature or an item is, as [props and the panel's
 * Properties show it: worked out from what the scripts' handle on it can
 * read, so that a property added to a handle is shown with no change here.
 * What is known is put in its group and said well (a serial in hex, a map
 * by name, a creature or a thing as a link to its own properties); what is
 * not known is shown under "More", as it is.
 *
 * Not a system: a file whose name begins with an underscore is a helper for
 * the scripts beside it (props.ts, which offers it as the "props" service).
 */

/** What [props shows of one property. */
export interface PropLine {
  /** Its name, as [get and setting know it: "hits", "resists.fire", "skill.Magery", "data.paragon". */
  name: string;
  /** What it is called where it is shown: "Fire resistance", "Magery". */
  label: string;
  /** What it is now, said in words. */
  value: string;
  /** What sort of value it is, for how it is shown. */
  type: 'number' | 'text' | 'yes-no' | 'link' | 'list' | 'object' | 'none';
  /** It may be set: with what to type. */
  set?: string;
  /** What the box to set it is filled in with, where that is not the first word of its value: the whole of it, as it would be typed. */
  typed?: string;
  /** A list or record a script keeps, whose entries may be opened and set one by one. */
  opens?: 'list' | 'record';
  /** An entry inside such a list or record, which may be taken out. */
  removable?: boolean;
  /** Who or what it is, or they are, each of which may be opened in turn. */
  links?: readonly { serial: number; name: string }[];
}

/** A group of properties: one of [props's tabs. */
export interface PropGroup {
  key: string;
  title: string;
  lines: PropLine[];
}

/** Everything [props shows of one. */
export interface PropsView {
  serial: number;
  is: 'player' | 'creature' | 'thing';
  name: string;
  /** A line under the name: what it is, and where. */
  summary: string;
  /** What it looks like: an item's graphic and hue, or someone's body and hue. */
  graphic: number;
  hue: number;
  groups: PropGroup[];
  /** A list or record a script keeps, opened: where it is (its name), how it is said, and its entries. */
  inside?: PropsInside;
}

/** A list or record a script keeps, opened to be set entry by entry. */
export interface PropsInside {
  /** Its name, as its line has it: "data.book", "data.book.pages.2". */
  name: string;
  /** Said as a path: "book › pages › 3". */
  title: string;
  kind: 'list' | 'record';
  lines: PropLine[];
}

/** The groups, in their order, with their titles. */
export const GROUPS = [
  ['overview', 'Overview'],
  ['vitals', 'Stats'],
  ['combat', 'Combat'],
  ['skills', 'Skills'],
  ['worn', 'Worn'],
  ['status', 'Status'],
  ['place', 'Place'],
  ['relations', 'Relations'],
  ['kind', 'Kind'],
  ['item', 'Item'],
  ['data', 'Data'],
  ['more', 'More'],
] as const;
export type GroupKey = (typeof GROUPS)[number][0];

/**
 * Where on the body each layer is, in the order the Worn group shows them:
 * its name for [props and its words. What is above the mount (the bank box, a
 * shop's shelves) is not worn and not shown.
 */
const WORN_LAYERS: readonly (readonly [layer: number, key: string, label: string])[] = [
  [1, 'rightHand', 'Right hand'],
  [2, 'leftHand', 'Left hand'],
  [6, 'head', 'Head'],
  [15, 'face', 'Face'],
  [18, 'earrings', 'Earrings'],
  [10, 'neck', 'Neck'],
  [5, 'shirt', 'Shirt'],
  [13, 'chest', 'Chest'],
  [17, 'tunic', 'Tunic'],
  [22, 'robe', 'Robe'],
  [20, 'cloak', 'Cloak'],
  [19, 'arms', 'Arms'],
  [7, 'gloves', 'Gloves'],
  [14, 'bracelet', 'Bracelet'],
  [8, 'ring', 'Ring'],
  [9, 'talisman', 'Talisman'],
  [12, 'waist', 'Waist'],
  [4, 'pants', 'Pants'],
  [24, 'legs', 'Legs'],
  [23, 'skirt', 'Skirt or kilt'],
  [3, 'shoes', 'Shoes'],
  [11, 'hair', 'Hair'],
  [16, 'beard', 'Beard'],
  [21, 'backpack', 'Backpack'],
  [25, 'mount', 'Mount'],
];
const LAST_WORN_LAYER = 25;

/** What someone wears and holds, a line for each layer in the order of WORN_LAYERS, each to be opened in turn. */
function wornLines(engine: Engine, being: Being): PropLine[] {
  const on = new Map<number, Thing>();
  for (const { thing, layer } of being.worn())
    if (layer >= 1 && layer <= LAST_WORN_LAYER && !on.has(layer)) on.set(layer, thing);
  const known = new Set(WORN_LAYERS.map(([layer]) => layer));
  const order = [
    ...WORN_LAYERS,
    ...[...on.keys()]
      .filter((layer) => !known.has(layer))
      .map((layer) => [layer, `layer${layer}`, `Layer ${layer}`] as const),
  ];
  const lines: PropLine[] = [];
  for (const [layer, key, label] of order) {
    const thing = on.get(layer);
    if (!thing) continue;
    const name = thing.name || engine.tileInfo(thing.graphic).name || hex(thing.serial);
    lines.push({
      name: `worn.${key}`,
      label,
      value: `${name} (${hex(thing.serial)})`,
      type: 'link',
      links: [{ serial: thing.serial, name }],
    });
  }
  return lines;
}

/** Never read, though a handle has them: one makes what it reads (a player's bank box), one is the engine itself. */
const NEVER_READ = new Set(['bankBox', 'engine']);
/** Read for another line already, or said there better. */
const SAID_ELSEWHERE = new Set([
  'x',
  'y',
  'z',
  'hitsMax',
  'stamMax',
  'manaMax',
  'masterSerial',
  'bankIfAny',
  'statLocks',
  'rawStats',
  'murders',
  'saved',
  'data',
  'natural',
  'resists',
  'boost',
  'spot',
  'arms',
  'seenBy',
  'address',
]);

/** Where each property is shown, by its name on the handle. */
const PLACE_OF: Readonly<Record<string, GroupKey>> = {
  // A being.
  name: 'overview',
  serial: 'overview',
  kind: 'overview',
  title: 'overview',
  body: 'overview',
  hue: 'overview',
  race: 'overview',
  female: 'overview',
  isPlayer: 'overview',
  isStaff: 'overview',
  staffRank: 'overview',
  account: 'overview',
  connected: 'overview',
  createdAt: 'overview',
  playedMs: 'overview',
  bodyType: 'overview',
  ghostBody: 'overview',
  hits: 'vitals',
  stam: 'vitals',
  mana: 'vitals',
  str: 'vitals',
  dex: 'vitals',
  int: 'vitals',
  statCap: 'vitals',
  gold: 'vitals',
  speed: 'vitals',
  warMode: 'combat',
  fighting: 'combat',
  target: 'combat',
  weapon: 'combat',
  armour: 'combat',
  armourValue: 'combat',
  shield: 'combat',
  shieldRating: 'combat',
  range: 'combat',
  hostile: 'combat',
  quarrels: 'combat',
  wards: 'combat',
  criminal: 'combat',
  murderer: 'combat',
  noKillAwards: 'combat',
  totalSkillCap: 'skills',
  skillReadyAt: 'skills',
  dead: 'status',
  paralyzed: 'status',
  poisoned: 'status',
  poisonLevel: 'status',
  hidden: 'status',
  frozen: 'status',
  invulnerable: 'status',
  casting: 'status',
  castingCircle: 'status',
  spellReadyAt: 'status',
  aiming: 'status',
  meditating: 'status',
  meditationHindered: 'status',
  meditationPenalty: 'status',
  busy: 'status',
  flying: 'status',
  summoned: 'status',
  overloaded: 'status',
  carrying: 'status',
  nightSightWorn: 'status',
  lightLevel: 'status',
  hidingMark: 'status',
  stealthSteps: 'status',
  movingUntil: 'status',
  buffs: 'status',
  map: 'place',
  facing: 'place',
  regions: 'place',
  town: 'place',
  house: 'place',
  besideHouse: 'place',
  home: 'place',
  overFlightPath: 'place',
  canLand: 'place',
  master: 'relations',
  pack: 'relations',
  held: 'relations',
  inHands: 'relations',
  shop: 'relations',
  banker: 'relations',
  spawner: 'relations',
  kindNotoriety: 'kind',
  abilities: 'kind',
  spells: 'kind',
  // A thing.
  clientName: 'overview',
  givenName: 'overview',
  madeAs: 'overview',
  graphic: 'overview',
  shownHue: 'overview',
  amount: 'overview',
  weight: 'overview',
  label: 'overview',
  exists: 'overview',
  container: 'place',
  holder: 'place',
  wornOn: 'place',
  inside: 'place',
  fixed: 'place',
  movable: 'place',
  isContainer: 'item',
  stackable: 'item',
  stacks: 'item',
  questItem: 'item',
  named: 'item',
  infused: 'item',
  ownTooltip: 'item',
  wearers: 'item',
};

/** What a property is called where it is shown, where its name does not say it well. */
const LABELS: Readonly<Record<string, string>> = {
  hits: 'Hit points',
  stam: 'Stamina',
  mana: 'Mana',
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence',
  statCap: 'Stat cap',
  isPlayer: 'Player',
  isStaff: 'Staff',
  staffRank: 'Staff rank',
  playedMs: 'Played',
  createdAt: 'Made',
  bodyType: 'Body type',
  ghostBody: 'Ghost body',
  warMode: 'War mode',
  armourValue: 'Armour rating',
  shieldRating: 'Shield rating',
  noKillAwards: 'No awards for its death',
  totalSkillCap: 'Skill cap, all skills',
  skillReadyAt: 'May use a skill again',
  poisonLevel: 'Poison level',
  castingCircle: 'Circle being cast',
  spellReadyAt: 'May cast again',
  meditationHindered: 'Meditation hindered',
  meditationPenalty: 'Meditation penalty',
  nightSightWorn: 'Night sight worn',
  lightLevel: 'Light level',
  hidingMark: 'Hiding mark',
  stealthSteps: 'Stealth steps',
  movingUntil: 'Moving until',
  besideHouse: 'Beside a house',
  overFlightPath: 'Over a flight path',
  canLand: 'Can land',
  inHands: 'In hands',
  kindNotoriety: "Kind's notoriety",
  clientName: "Client's name",
  givenName: 'Given name',
  madeAs: 'Made as',
  shownHue: 'Hue shown',
  wornOn: 'Worn on layer',
  isContainer: 'Container',
  questItem: 'Quest item',
  wearers: 'Worn by',
  ownTooltip: 'Tooltip lines',
  itemid: 'Graphic',
};

/** For a thing, where some of a being's groups would say it badly: its worth with the item, hidden with its place. */
const THING_PLACE_OF: Readonly<Record<string, GroupKey>> = { gold: 'item', hidden: 'place' };

/**
 * The order a group shows its lines in: as PLACE_OF lists them, what is
 * worked out besides beside what it goes with, and what is not known
 * after (skills, an item's arms and what scripts keep, in the order made).
 */
const ORDER: readonly string[] = (() => {
  const order = Object.keys(PLACE_OF);
  const after = (anchor: string, ...names: string[]): void => {
    order.splice(order.indexOf(anchor) + 1, 0, ...names);
  };
  after('statCap', 'statLocks', 'boost');
  after(
    'armourValue',
    'resists.physical',
    'resists.fire',
    'resists.cold',
    'resists.poison',
    'resists.energy',
  );
  after('murderer', 'kills', 'murders.short', 'fame', 'karma');
  after('frozen', 'squelched');
  after('facing', 'location');
  after('pack', 'bank');
  after('isContainer', 'contents');
  return order;
})();
const rankOf = (name: string): number => {
  const at = ORDER.indexOf(name);
  return at >= 0 ? at : ORDER.length;
};

/** Words for a name: "spellReadyAt" is "Spell ready at". */
export const labelOf = (name: string): string => {
  const said = LABELS[name];
  if (said) return said;
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[._]/g, ' ')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Serials, said in hex as the client says them; every other number (a body, a graphic, a hue) in decimal. */
const IN_HEX = new Set(['serial']);
/** Properties whose number is a time on the game's clock, in milliseconds. */
const CLOCK_MS = new Set(['spellReadyAt', 'skillReadyAt', 'movingUntil']);

/** The most of a value said in words: what is longer is cut, and the whole is to be had by asking for it alone. */
export const MOST_SAID = 400;

/** A creature or a thing, as a handle on one is: something with a serial and a name, to open in turn. */
const asLink = (value: unknown): { serial: number; name: string } | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const one = value as { serial?: unknown; name?: unknown; exists?: unknown; isPlayer?: unknown };
  if (typeof one.serial !== 'number' || typeof one.name !== 'string') return undefined;
  if (!('exists' in one) && !('isPlayer' in one)) return undefined;
  return { serial: one.serial, name: one.name || hex(one.serial) };
};

/** A value said in words: a handle as its name, a list and an object as their parts. */
function words(value: unknown, depth = 0): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number')
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  const link = asLink(value);
  if (link) return `${link.name} (${hex(link.serial)})`;
  if (depth > 2) return '…';
  if (Array.isArray(value)) return value.map((one) => words(one, depth + 1)).join(', ');
  // What is kept by a key each (quarrels, by serial) is said as a record is.
  if (value instanceof Map) return words(Object.fromEntries(value), depth);
  if (typeof value === 'object')
    return Object.entries(value as Record<string, unknown>)
      .filter(([, one]) => typeof one !== 'function' && one !== undefined)
      .map(([key, one]) => `${key}: ${words(one, depth + 1)}`)
      .join(', ');
  return String(value);
}

/** One line, said and sorted. */
function line(
  name: string,
  value: unknown,
  options: { label?: string; set?: string; engine?: Engine } = {},
): PropLine {
  const label =
    options.label ?? labelOf(name.includes('.') ? name.slice(name.indexOf('.') + 1) : name);
  const base = { name, label, ...(options.set !== undefined ? { set: options.set } : {}) };
  if (value === undefined || value === null || value === '')
    return { ...base, value: '', type: 'none' };
  const link = asLink(value);
  if (link) return { ...base, value: words(value), type: 'link', links: [link] };
  if (Array.isArray(value)) {
    const links = value.map(asLink).filter((one) => one !== undefined);
    return {
      ...base,
      value: value.length === 0 ? 'none' : words(value).slice(0, MOST_SAID),
      type: links.length > 0 ? 'link' : 'list',
      ...(links.length > 0 ? { links } : {}),
    };
  }
  if (typeof value === 'boolean') return { ...base, value: words(value), type: 'yes-no' };
  if (typeof value === 'number') {
    const short = name.slice(name.lastIndexOf('.') + 1);
    let said = words(value);
    if (IN_HEX.has(short)) said = hex(value);
    else if (short === 'map' && options.engine)
      said = `${options.engine.mapName(value)} (${value})`;
    else if (short === 'playedMs') said = duration(value);
    else if (short === 'createdAt')
      said = new Date(value).toISOString().slice(0, 16).replace('T', ' ');
    else if (CLOCK_MS.has(short) && options.engine) {
      const left = value - options.engine.now() * 1000;
      said = left > 0 ? `in ${duration(left)}` : 'now';
    }
    return { ...base, value: said, type: 'number' };
  }
  if (typeof value === 'object')
    return { ...base, value: words(value).slice(0, MOST_SAID), type: 'object' };
  return { ...base, value: words(value).slice(0, MOST_SAID), type: 'text' };
}

/** Milliseconds said as days, hours, minutes and seconds. */
export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts = [d && `${d} d`, h && `${h} h`, m && `${m} min`, !d && !h && `${s % 60} s`];
  return parts.filter(Boolean).join(' ');
}

/** What may be set, and what to type for it: the properties [set knows. */
const SET_HINTS: Readonly<Record<string, string>> = {
  name: 'a name',
  body: 'a number, as 400',
  hue: 'a number, as 1153',
  itemid: 'a number, as 3922',
  str: 'a number from 1 to 65000',
  dex: 'a number from 1 to 65000',
  int: 'a number from 1 to 65000',
  hits: 'a number from 0 to 65000',
  stam: 'a number from 0 to 65000',
  mana: 'a number from 0 to 65000',
  fame: 'a number from 0 to 32000',
  karma: 'a number from -32000 to 32000',
  kills: 'a number from 0 to 1000',
  amount: 'a number from 1 to 60000',
  criminal: 'yes or no',
  frozen: 'yes or no',
  squelched: 'yes or no',
  hidden: 'yes or no',
  movable: 'yes or no',
  location: 'x, y or x, y, z: where to move it to',
  range:
    'a whole number of tiles from 0 to 100: where a creature stands becomes its home, to wander so far from',
  x: 'a number of tiles',
  y: 'a number of tiles',
  z: 'a height from -128 to 127',
  map: 'a map, by number or name, as 1 or Trammel',
};
/** A property of [set's by the name [props shows it under. */
const SETS_AS: Readonly<Record<string, string>> = { graphic: 'itemid' };

/**
 * What the handle reads that it may not be set to by staff, though it has a
 * setter: dying and coming back have more to them than the mark (a corpse, a
 * ghost), and aiming is the cursor's.
 */
const NOT_SET_HERE = new Set(['dead', 'aiming', 'fighting', 'gone']);

/** The handle's own setter for a value it reads ("hidden" by setHidden), where it takes that value alone. */
function setterOf(of: Being | Thing, name: string): ((value: unknown) => void) | undefined {
  if (NOT_SET_HERE.has(name) || name.includes('.')) return undefined;
  const fn = (of as unknown as Record<string, unknown>)[
    `set${name.charAt(0).toUpperCase()}${name.slice(1)}`
  ];
  return typeof fn === 'function' && fn.length === 1
    ? (fn as (value: unknown) => void).bind(of)
    : undefined;
}

/** A weapon's own numbers, where staff have given one weapon its own (game/world: weaponOf reads them). */
interface OwnWeapon {
  damage?: [number, number];
  speed?: number;
  strength?: number;
  range?: number;
}
const OWN_WEAPON = 'ownWeapon';

/** A weapon's and a piece of armour's numbers, each a line, set for this one alone. */
function armsLines(engine: Engine, thing: Thing): PropLine[] {
  const arms = thing.arms;
  if (!arms) return [];
  if ('weapon' in arms && arms.weapon) {
    const w = arms.weapon as {
      damage: readonly [number, number];
      speed: number;
      strength?: number;
      range: number;
      ranged: boolean;
      skill: string;
      twoHanded: boolean;
      aos?: { damage: readonly [number, number]; speed: number; strength?: number };
    };
    // The era's numbers: from Age of Shadows on its own where it has them.
    const now = engine.era.atLeast('aos') && w.aos ? w.aos : w;
    const own = thing.data[OWN_WEAPON] !== undefined;
    const said = own ? ' (its own)' : '';
    return [
      {
        ...line('arms.damage', `${now.damage[0]} - ${now.damage[1]}`, { label: `Damage${said}` }),
        set: 'the least and most, as 5 - 26',
        typed: `${now.damage[0]} - ${now.damage[1]}`,
      },
      { ...line('arms.speed', now.speed, { label: `Speed${said}` }), set: 'a number' },
      {
        ...line('arms.strength', now.strength ?? 0, { label: `Strength needed${said}` }),
        set: 'a number',
      },
      ...(w.ranged
        ? [{ ...line('arms.range', w.range, { label: `Range${said}` }), set: 'a number of tiles' }]
        : []),
      line('arms.skill', w.skill, { label: 'Skill' }),
      line('arms.twoHanded', w.twoHanded, { label: 'Two-handed' }),
    ];
  }
  const armour = arms as { armour: number; resists: Record<string, number> };
  return [
    { ...line('arms.armour', armour.armour, { label: 'Armour rating' }), set: 'a number' },
    ...Object.entries(armour.resists).map(([kind, value]) => ({
      ...line(`arms.resists.${kind}`, value, { label: `${labelOf(kind)} resistance` }),
      set: 'a number',
    })),
  ];
}

/** Sets a weapon's or armour's number for this one alone: a weapon's as its own, armour's by what it adds to its kind's. */
function setArms(thing: Thing, name: string, typed: string): string | undefined {
  const arms = thing.arms;
  if (!arms) return `"${name}" cannot be set: it is no weapon or armour.`;
  const field = name.slice('arms.'.length);
  if ('weapon' in arms && arms.weapon) {
    const own: OwnWeapon = { ...((thing.data[OWN_WEAPON] as OwnWeapon | undefined) ?? {}) };
    if (field === 'damage') {
      const two = /^\s*(\d+)\s*(?:-|to|,|\s)\s*(\d+)\s*$/.exec(typed);
      if (!two) return 'That must be the least and the most, as 5 - 26.';
      const [least, most] = [Number(two[1]), Number(two[2])];
      if (least > most || most > 1000)
        return 'The least must be no more than the most, at most 1000.';
      own.damage = [least, most];
    } else if (field === 'speed' || field === 'strength' || field === 'range') {
      const n = Number(typed.trim());
      if (!Number.isFinite(n) || n < 0 || n > 1000) return 'That must be a number from 0 to 1000.';
      own[field] = Math.round(n * 100) / 100;
    } else return `"${name}" cannot be set.`;
    thing.set(OWN_WEAPON, own);
    return undefined;
  }
  const n = Number(typed.trim());
  if (!Number.isInteger(n) || n < -100 || n > 1000) return 'That must be a whole number.';
  const armour = arms as { armour: number; resists: Record<string, number> };
  if (field === 'armour') {
    const added = Number(thing.data['armourBonus'] ?? 0);
    thing.set('armourBonus', added + (n - armour.armour) || undefined);
    return undefined;
  }
  const kind = /^resists\.(physical|fire|cold|poison|energy)$/.exec(field)?.[1];
  if (!kind) return `"${name}" cannot be set.`;
  const own = { ...((thing.data['resists'] as Record<string, number> | undefined) ?? {}) };
  own[kind] = (own[kind] ?? 0) + (n - (armour.resists[kind] ?? 0));
  if (own[kind] === 0) delete own[kind];
  thing.set('resists', Object.keys(own).length > 0 ? own : undefined);
  return undefined;
}

/** "yes" and "no" for what [set reads as "true" and "false". */
const asSetValue = (value: string): string =>
  /^(yes|on)$/i.test(value) ? 'true' : /^(no|off)$/i.test(value) ? 'false' : value;

/**
 * What scripts keep on one, as it would be typed to set it again: words as
 * they are, a number, yes or no, and a list or record as JSON. Nothing for
 * what cannot be typed: someone or something kept by reference, a function,
 * or what goes round in itself.
 */
function typedOf(value: unknown): { typed: string; set: string } | undefined {
  if (typeof value === 'string') return { typed: value, set: 'words' };
  if (typeof value === 'number')
    return Number.isFinite(value) ? { typed: String(value), set: 'a number' } : undefined;
  if (typeof value === 'boolean') return { typed: value ? 'yes' : 'no', set: 'yes or no' };
  if (value === undefined || value === null)
    return { typed: '', set: 'a value: words, a number, yes or no, or JSON' };
  if (typeof value !== 'object' || asLink(value)) return undefined;
  try {
    const json = JSON.stringify(value, (_key, one: unknown) => {
      if (typeof one === 'function' || (one && typeof one === 'object' && asLink(one)))
        throw new Error('not plain');
      return one;
    });
    return Array.isArray(value)
      ? { typed: json, set: 'a list in JSON, as [1, 2]' }
      : { typed: json, set: 'a record in JSON, as {"a": 1}' };
  } catch {
    return undefined;
  }
}

/** A value a script keeps on one, shown as any other, and settable where it can be typed. */
function dataLine(name: string, value: unknown, label: string): PropLine {
  const said = line(name, value, { label });
  const typed = typedOf(value);
  if (!typed) return said;
  const opens = plainKind(value);
  return { ...said, set: typed.set, typed: typed.typed, ...(opens ? { opens } : {}) };
}

/** Whether a kept value is a list or a record of plain values, which may be opened. */
function plainKind(value: unknown): 'list' | 'record' | undefined {
  if (Array.isArray(value)) return 'list';
  if (value && typeof value === 'object' && !asLink(value)) return 'record';
  return undefined;
}

// ---- inside what scripts keep -------------------------------------------------------------------

/** A key as a part of a name: its dots (and the mark that stands for them) written so as not to split it. */
const escapeKey = (key: string): string => key.replace(/%/g, '%25').replace(/\./g, '%2E');
const unescapeKey = (part: string): string => part.replace(/%2E/gi, '.').replace(/%25/g, '%');

/** A kept value's name in parts: where it is kept ("data" or "saved"), its key, and the way in from there. */
function partsOf(
  name: string,
): { where: 'data' | 'saved'; key: string; path: string[] } | undefined {
  const [where, key, ...path] = name.split('.');
  if ((where !== 'data' && where !== 'saved') || key === undefined || key === '') return undefined;
  return { where, key: unescapeKey(key), path: path.map(unescapeKey) };
}

/** The whole of what is kept under a key, and a way to keep it changed. */
function keptOf(
  of: Being | Thing,
  where: 'data' | 'saved',
  key: string,
): { value: unknown; keep: (value: unknown) => void } | undefined {
  const being = 'isPlayer' in of ? (of as Being) : undefined;
  if (where === 'saved') {
    if (!being?.isPlayer) return undefined;
    return { value: being.saved[key], keep: (value) => being.save(key, value) };
  }
  return {
    value: of.data[key],
    keep: (value) => {
      if (being) being.data[key] = value;
      else (of as Thing).set(key, value);
    },
  };
}

/** What is at a way into a value: the value itself where the way is empty; nothing where it goes nowhere. */
function at(value: unknown, path: readonly string[]): { found: unknown } | undefined {
  let here = value;
  for (const part of path) {
    if (Array.isArray(here)) {
      const i = Number(part);
      if (!Number.isInteger(i) || i < 0 || i >= here.length) return undefined;
      here = here[i];
    } else if (plainKind(here) === 'record' && Object.hasOwn(here as object, part)) {
      here = (here as Record<string, unknown>)[part];
    } else return undefined;
  }
  return { found: here };
}

/** A copy of a value with what is at a way in changed (or, `remove`, taken out). */
function changedAt(value: unknown, path: readonly string[], to: unknown, remove = false): unknown {
  if (path.length === 0) return to;
  const [part, ...rest] = path as [string, ...string[]];
  if (Array.isArray(value)) {
    const copy = [...value];
    const i = Number(part);
    if (rest.length === 0 && remove) copy.splice(i, 1);
    else copy[i] = changedAt(copy[i], rest, to, remove);
    return copy;
  }
  const copy = { ...(value as Record<string, unknown>) };
  if (rest.length === 0 && remove) delete copy[part];
  else copy[part] = changedAt(copy[part], rest, to, remove);
  return copy;
}

/** A list's or record's entries, each a line of its own: set one by one, opened where it is a list or record in turn, taken out. */
export function insideOf(of: Being | Thing, name: string): PropsInside | undefined {
  const parts = partsOf(name);
  if (!parts) return undefined;
  const kept = keptOf(of, parts.where, parts.key);
  const there = kept && at(kept.value, parts.path);
  const kind = there && plainKind(there.found);
  if (!there || !kind) return undefined;
  const entries: [string, unknown][] =
    kind === 'list'
      ? (there.found as unknown[]).map((one, i) => [String(i), one])
      : Object.entries(there.found as Record<string, unknown>);
  const said = (part: string): string => (/^\d+$/.test(part) ? String(Number(part) + 1) : part);
  return {
    name,
    title: [parts.key, ...parts.path.map(said)].join(' › '),
    kind,
    lines: entries.map(([key, one]) => ({
      ...dataLine(`${name}.${escapeKey(key)}`, one, kind === 'list' ? said(key) : key),
      removable: true,
    })),
  };
}

/** Adds an entry to a list a script keeps (at its end), or to a record by a key: read as JSON, or else as words. */
export function addEntry(
  of: Being | Thing,
  name: string,
  typed: string,
  key?: string,
): string | undefined {
  const parts = partsOf(name);
  const kept = parts && keptOf(of, parts.where, parts.key);
  const there = kept && at(kept.value, parts.path);
  const kind = there && plainKind(there.found);
  if (!parts || !kept || !there || !kind) return `"${name}" is no list or record to add to.`;
  const read = readTyped(undefined, typed.trim());
  if ('why' in read) return read.why;
  if (kind === 'list') {
    const list = there.found as unknown[];
    kept.keep(changedAt(kept.value, [...parts.path, String(list.length)], read.value));
    return undefined;
  }
  const named = key?.trim();
  if (!named) return 'Give the new entry a name.';
  if (Object.hasOwn(there.found as object, named)) return `There is already an entry "${named}".`;
  kept.keep(changedAt(kept.value, [...parts.path, named], read.value));
  return undefined;
}

/** Takes an entry out of a list or record a script keeps. */
export function removeEntry(of: Being | Thing, name: string): string | undefined {
  const parts = partsOf(name);
  const kept = parts && keptOf(of, parts.where, parts.key);
  if (!parts || !kept || parts.path.length === 0 || !at(kept.value, parts.path))
    return `"${name}" is no entry that can be taken out.`;
  kept.keep(changedAt(kept.value, parts.path, undefined, true));
  return undefined;
}

/**
 * A value typed for one a script keeps, read as the kind it is now: a
 * number stays a number, yes or no a truth, words words, a list a list and a
 * record a record. What had no value takes JSON, or else words.
 */
function readTyped(now: unknown, typed: string): { value: unknown } | { why: string } {
  if (typeof now === 'number') {
    const n = Number(typed);
    return typed !== '' && Number.isFinite(n) ? { value: n } : { why: 'That must be a number.' };
  }
  if (typeof now === 'boolean') {
    if (/^(yes|on|true)$/i.test(typed)) return { value: true };
    if (/^(no|off|false)$/i.test(typed)) return { value: false };
    return { why: 'That must be yes or no.' };
  }
  if (typeof now === 'string') return { value: typed };
  let parsed: unknown;
  try {
    parsed = JSON.parse(typed);
  } catch {
    if (now === undefined || now === null) return { value: typed };
    return { why: 'That is not JSON: a list as [1, 2], a record as {"a": 1}.' };
  }
  if (Array.isArray(now) && !Array.isArray(parsed))
    return { why: 'That must be a list, as [1, 2].' };
  if (
    now &&
    typeof now === 'object' &&
    !Array.isArray(now) &&
    (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
  )
    return { why: 'That must be a record, as {"a": 1}.' };
  return { value: parsed };
}

/** Every property of one, grouped. Nothing for a serial nothing has. */
export function describe(engine: Engine, of: Being | Thing, inside?: string): PropsView {
  const groups = new Map<GroupKey, PropLine[]>(GROUPS.map(([key]) => [key, []]));
  const add = (group: GroupKey, one: PropLine): void => void groups.get(group)!.push(one);
  const being = 'isPlayer' in of ? (of as Being) : undefined;
  const thing = being ? undefined : (of as Thing);
  const props: Readonly<Record<string, BeingProp | ThingProp>> = being ? BEING_PROPS : THING_PROPS;
  const settable = (name: string, value: unknown): string | undefined => {
    const key = SETS_AS[name] ?? name;
    const prop = propOf(props, key);
    if (prop?.set)
      return being && (prop as BeingProp).settableFor?.(being) === false
        ? undefined
        : (SET_HINTS[key] ?? 'a value');
    // Whatever else it has a setter for, as the kind of value it is now.
    return setterOf(of, name) ? typedOf(value)?.set : undefined;
  };
  const read = (name: string): unknown => {
    try {
      return (of as unknown as Record<string, unknown>)[name];
    } catch {
      return undefined;
    }
  };

  // What the handle reads, as it reads it: every getter there is, but the few that are never read or are said below.
  const members = Object.getPrototypeOf(Object.getPrototypeOf(of)) as object;
  const names = new Set([
    ...Object.entries(Object.getOwnPropertyDescriptors(members))
      .filter(([, d]) => d.get)
      .map(([key]) => key),
    ...Object.entries(Object.getOwnPropertyDescriptors(of))
      .filter(([, d]) => d.get)
      .map(([key]) => key),
  ]);
  for (const name of [...names].sort()) {
    if (NEVER_READ.has(name) || SAID_ELSEWHERE.has(name)) continue;
    const value = read(name);
    if (typeof value === 'function') continue;
    const set = settable(name, value);
    const group = (thing ? THING_PLACE_OF[name] : undefined) ?? PLACE_OF[name] ?? 'more';
    const said = line(name, value, { engine, ...(set ? { set } : {}) });
    // Words set by a setter of the handle's own start the box whole.
    const typed = set && typeof value === 'string' ? { typed: value } : {};
    add(group, { ...said, ...typed });
  }

  if (being) {
    // Out of what something else: the most of each vital, its stats as learnt, its spot, its murders.
    const most = (vital: 'hits' | 'stam' | 'mana', max: number) => {
      const at = groups.get('vitals')!.find((one) => one.name === vital);
      if (at) at.value = `${at.value} / ${max}`;
    };
    most('hits', being.hitsMax);
    most('stam', being.stamMax);
    most('mana', being.manaMax);
    const raw = being.rawStats;
    for (const stat of ['str', 'dex', 'int'] as const) {
      const at = groups.get('vitals')!.find((one) => one.name === stat);
      if (at && raw[stat] !== being[stat]) at.value = `${at.value} (${raw[stat]} learnt)`;
    }
    add('vitals', line('statLocks', being.statLocks, { label: 'Stat locks' }));
    const boost = (being as unknown as { boost?: unknown }).boost;
    if (boost) add('vitals', line('boost', boost, { label: 'Boost' }));
    add(
      'place',
      line('location', `${being.x}, ${being.y}, ${being.z}`, {
        label: 'Location',
        set: SET_HINTS['location'],
      }),
    );
    for (const [kind, value] of Object.entries(being.resists ?? {}))
      add('combat', line(`resists.${kind}`, value, { label: `${labelOf(kind)} resistance` }));
    add('combat', line('kills', being.murders.long, { label: 'Murders', set: SET_HINTS['kills'] }));
    add('combat', line('murders.short', being.murders.short, { label: 'Murders fading soon' }));
    if (being.isPlayer) {
      add(
        'combat',
        line('fame', Number(being.saved['fame'] ?? 0), { label: 'Fame', set: SET_HINTS['fame'] }),
      );
      add(
        'combat',
        line('karma', Number(being.saved['karma'] ?? 0), {
          label: 'Karma',
          set: SET_HINTS['karma'],
        }),
      );
      add(
        'status',
        line('squelched', being.saved['squelched'] === true, {
          label: 'Squelched',
          set: SET_HINTS['squelched'],
        }),
      );
    }
    const bank = being.bankIfAny;
    if (bank) add('relations', line('bank', bank, { label: 'Bank box' }));
    // Skills: those it has any of, each to be set.
    for (const name of engine.skillNames()) {
      const points = being.skill(name);
      if (points <= 0) continue;
      const learnt = being.baseSkill(name);
      const said =
        learnt !== points
          ? `${points.toFixed(1)} (${learnt.toFixed(1)} learnt)`
          : points.toFixed(1);
      add('skills', {
        name: `skill.${name}`,
        label: name,
        value: `${said} of ${being.skillCap(name).toFixed(1)}`,
        type: 'number',
        set: 'points, as 85.5',
      });
    }
    for (const one of wornLines(engine, being)) add('worn', one);
    // What its kind's script says of it: the numbers and words, one by one.
    const natural = being.natural as unknown as Record<string, unknown> | undefined;
    if (natural)
      for (const [key, value] of Object.entries(natural).sort(([a], [b]) => a.localeCompare(b)))
        if (typeof value !== 'function' && value !== undefined)
          add('kind', line(`natural.${key}`, value, { engine }));
    for (const [key, value] of Object.entries(being.saved ?? {}))
      if (!['fame', 'karma', 'squelched'].includes(key))
        add('data', dataLine(`saved.${key}`, value, `${key} (saved)`));
  }
  if (thing) {
    const spot = thing.spot;
    // Where it lies may be set; what is carried or in a container is moved with what holds it.
    const lying = liesInWorld(thing);
    if (spot)
      add(
        'place',
        line('location', `${spot.x}, ${spot.y}, ${spot.z ?? 0}`, {
          label: 'Location',
          ...(lying ? { set: SET_HINTS['location'] } : {}),
        }),
      );
    if (!lying) for (const one of groups.get('place') ?? []) if (one.name === 'map') delete one.set;
    if (thing.isContainer) {
      const inside = thing.contents();
      add('item', line('contents', inside.slice(0, 40), { label: `Contents (${inside.length})` }));
    }
    for (const one of armsLines(engine, thing)) add('item', one);
  }
  for (const [key, value] of Object.entries(of.data ?? {}))
    add('data', dataLine(`data.${key}`, value, key));

  // Each group in its order, what has nothing to say last; the rest kept in the order they came.
  for (const lines of groups.values()) {
    const came = new Map(lines.map((one, i) => [one, i]));
    lines.sort(
      (a, b) =>
        Number(a.type === 'none') - Number(b.type === 'none') ||
        rankOf(a.name) - rankOf(b.name) ||
        came.get(a)! - came.get(b)!,
    );
  }

  const is = being ? (being.isPlayer ? 'player' : 'creature') : 'thing';
  const where = (map: number | undefined, x: number | undefined, y: number | undefined) =>
    map === undefined || x === undefined ? 'not in the world' : `${engine.mapName(map)} ${x}, ${y}`;
  const summary = being
    ? `${being.isPlayer ? `player${being.account ? ` of ${being.account}` : ''}` : being.kind || 'creature'} · ${hex(being.serial)} · ${where(being.map, being.x, being.y)}`
    : `${thing!.kind ?? 'item'} · ${hex(thing!.serial)} · ${
        thing!.holder
          ? `held by ${thing!.holder.name}`
          : thing!.container
            ? `in ${thing!.container.name}`
            : where(thing!.map, thing!.spot?.x, thing!.spot?.y)
      }`;
  return {
    serial: of.serial,
    is,
    name: of.name || (thing ? engine.tileInfo(thing.graphic).name : '') || hex(of.serial),
    summary,
    graphic: being ? being.body : thing!.graphic,
    hue: being ? being.hue : thing!.hue,
    ...(inside && insideOf(of, inside) ? { inside: insideOf(of, inside)! } : {}),
    groups: GROUPS.map(([key, title]) => ({ key, title, lines: groups.get(key)! })).filter(
      (group) => group.lines.length > 0,
    ),
  };
}

/** Sets a property by the name [props shows it under, from what was typed: why not, or nothing when it was set. */
export function setProp(of: Being | Thing, name: string, typed: string): string | undefined {
  // What a script keeps: read as the kind of value it is now, and kept as such.
  const parts = partsOf(name);
  if (parts) {
    const kept = keptOf(of, parts.where, parts.key);
    if (!kept) return `"${name}" cannot be set.`;
    const there = at(kept.value, parts.path);
    if (!there) return `There is nothing at "${name}" now.`;
    const now = there.found;
    if (now !== undefined && now !== null && !typedOf(now))
      return `"${name}" is someone or something kept by reference, and cannot be typed.`;
    const read = readTyped(now, typed.trim());
    if ('why' in read) return read.why;
    kept.keep(changedAt(kept.value, parts.path, read.value));
    return undefined;
  }
  const value = asSetValue(typed.trim());
  if (!value) return 'Type a value.';
  const being = 'isPlayer' in of ? (of as Being) : undefined;
  if (being && name.toLowerCase().startsWith('skill.')) {
    // Any skill by its name in any case, whether they have any of it or not.
    const asked = name.slice('skill.'.length).toLowerCase();
    const skill = being.engine.skillNames().find((one) => one.toLowerCase() === asked);
    if (!skill) return `There is no skill "${name.slice('skill.'.length)}".`;
    const points = Number(value);
    const most = being.skillCap(skill);
    if (!Number.isFinite(points) || points < 0 || points > most)
      return `That must be a number of points from 0 to ${most}.`;
    being.setSkill(skill, Math.round(points * 10) / 10);
    return undefined;
  }
  if (!being && name.startsWith('arms.')) return setArms(of as Thing, name, typed);
  const key = SETS_AS[name] ?? name;
  const prop = being ? propOf(BEING_PROPS, key) : propOf(THING_PROPS, key);
  if (prop?.set)
    return being
      ? (prop as BeingProp).set!(being, value)
      : (prop as ThingProp).set!(of as Thing, value);
  // Whatever else it has a setter for, read as the kind of value it is now.
  const setter = setterOf(of, name);
  if (setter) {
    const now = (of as unknown as Record<string, unknown>)[name];
    if (now !== undefined && now !== null && !typedOf(now))
      return `"${name}" is someone or something, and cannot be typed.`;
    const read = readTyped(now, typed.trim());
    if ('why' in read) return read.why;
    try {
      setter(read.value);
    } catch (error) {
      return `That would not do: ${error instanceof Error ? error.message : String(error)}`;
    }
    return undefined;
  }
  return `"${name}" cannot be set.`;
}
