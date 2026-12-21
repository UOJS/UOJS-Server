import {
  creature,
  item,
  system,
  type Being,
  type Creature,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import {
  deliver,
  escort,
  mlQuest,
  mlQuester,
  obtain,
  slay,
  variants,
  type MlQuests,
} from './_ml-quests.ts';
import { look } from '../people/_giver.ts';

/**
 * Stygian Abyss's quests with ways of their own, from Stygian Abyss on (the
 * rest are generated from the game's quest data into royal-city.ts,
 * holy-city.ts, game/features/underworld/quests.ts and vesper.ts beside this file):
 *
 * - "The Arisen" (Naxatilor the Seer, in the Holy City): ten of one of the
 *   Arisen, gargoyle shades (three times in ten), effete putrid gargoyles
 *   or effete undead gargoyles (seven in twenty each), for the Necklace of
 *   Diligence; once only, and
 *   not offered to one who may already enter the Abyss (uo.com: "will not
 *   be offered to characters that have completed Garamon's quest").
 * - "Boura, Boura" (Percolem the Hunter's first tier): fifteen lowland boura
 *   or twenty ruddy ones, as likely, for a dusty adventurer's backpack, half
 *   an hour before the next.
 * - "In The Weeds" (Farmer Nash): his pitchfork is somewhere in the creepy
 *   weeds of his field (922 to 931, 3864 to 3876 on Ter Mur), which stand
 *   there from the first time the quest is taken: a weed pulled from a tile
 *   away is gone, grows back ten minutes later, and one time in eighteen
 *   hides a snake, a mongbat, a silver serpent, a raptor or a ballem; three
 *   times in eighteen, one time in five, the pitchfork, for one on the
 *   quest who has not found it. (One field for all, where an
 *   emulator of the game lays one for every player who takes it and pulls
 *   everyone's up when anyone is done.)
 * - "Untangling the Web" (Vernix): twelve acid slugs or acid elementals,
 *   each filling his jars (1095055), for an acid popper.
 * - "A New Spin on Things" (Laifem's chain, from Dermott in Vesper): the
 *   book "Mastering the Art of Weaving" to Laifem; done, Laifem sells her
 *   decorative carpets to them (1113265), and only to such (1113266).
 * - Dermott the weaver, who stands in Vesper's tailor shop on Felucca and
 *   Trammel (the spawn files do not place him: spawn points of this file's
 *   "sa-givers" system); Laifem the weaver of the Royal City, a gargoyle,
 *   who sells carpets (people/townsfolk/laifem.ts).
 * - Garamon of the Underworld, who answers what is asked of him about the
 *   way into the Abyss (within two tiles): hello, secret, teleporter,
 *   vines, burn, abyss, stone guardian, key, parts, shadow of evil, shrine.
 * - "Gathering of Evidence" (Xeninlor the Security Advisor) and "Gathering
 *   Proof" (Prassel the Security Liason), in the Queen's court, from High
 *   Seas on (their words are of 2011, beside The Ritual's), each done
 *   once: a void crystal of corrupted arcane, spiritual and mystical
 *   essence, for the Resonant Shield of Vengeance and the Wind of
 *   Corruption, in a gargoyle's make from Xeninlor and a human's from
 *   Prassel. The crystals are left by the void manifestations the gargish
 *   rousers of the Abyss's three camps call up, each camp's its own.
 * - "The Lost Brightwhistle": Neville Brightwhistle, lost among the
 *   Underworld's goblins (he stands at 1150, 964 there, back three seconds
 *   after he is gone, and cannot be hurt), is led to the settlers' camp
 *   (1087 to 1095, 1127 to 1132) for a Talisman of Goblin Slaying. He calls
 *   to those coming near ("Please help me, where am I?"), and cries out now
 *   and then while someone is fighting whoever leads him. Once only; done, with
 *   Elder Dugan's "Missing", she offers "Ending the Threat"
 *   (game/features/underworld/quests.ts).
 */

const isAbyssBound = (who: Being): boolean => who.saved['abyssEntry'] === true;

// ---- The Arisen ------------------------------------------------------------------------

const ARISEN = [
  ['gargoyle shades', 'Gargoyle Shades', 'gargoyle shade', 30],
  ['effete putrid gargoyles', 'Effete Putrid Gargoyles', 'effete putrid gargoyle', 35],
  ['effete undead gargoyles', 'Effete Undead Gargoyles', 'effete undead gargoyle', 35],
] as const;
for (const [form, name, kind] of ARISEN)
  mlQuest({
    key: `the arisen, ${form}`,
    title: 1112538, // The Arisen
    description: 1112539,
    refuse: 1112540,
    uncomplete: 1112517,
    complete: 1112543,
    completeMessage: 1112542,
    doneOnce: true,
    recordAs: 'the arisen',
    objectives: [slay(name, 10, [kind])],
    rewards: [{ item: 'necklace of diligence', name: 1113137 }],
    canOffer: (who) => !isAbyssBound(who),
    since: 'sa',
  });
variants(
  'the arisen',
  ARISEN.map(([form]) => `the arisen, ${form}`),
  ARISEN.map(([, , , odds]) => odds),
);

// ---- Boura, Boura --------------------------------------------------------------------------

const BOURAS = [
  ['lowland', 'Lowland Bouras', 'lowland boura', 15],
  ['ruddy', 'Ruddy Bouras', 'ruddy boura', 20],
] as const;
for (const [form, name, kind, amount] of BOURAS)
  mlQuest({
    key: `boura boura, ${form}`,
    title: 1112784, // Boura, Boura
    description: 1112798,
    refuse: 1112799,
    uncomplete: 1112800,
    complete: 1112801,
    restartDelay: 1800,
    recordAs: 'boura boura',
    objectives: [slay(name, amount, [kind])],
    rewards: [{ item: 'dusty adventurers backpack', name: 1113189 }],
    since: 'sa',
  });
variants(
  'boura boura',
  BOURAS.map(([form]) => `boura boura, ${form}`),
);

// ---- In The Weeds ----------------------------------------------------------------------------

mlQuest({
  key: 'in the weeds',
  title: 1113499, // In The Weeds
  description: 1113500,
  refuse: 1113501,
  uncomplete: 1113502,
  complete: 1113503,
  objectives: [obtain('fn pitchfork', "Farmer Nash's Pitchfork", 1, { image: 0x0e87 })],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
  onAccept: (who) => who.engine.service<SaGivers>('sa-givers')?.sowWeeds(),
  since: 'sa',
});

// ---- Untangling the Web --------------------------------------------------------------------

mlQuest({
  key: 'untangling the web',
  title: 1095050, // Untangling the Web
  description: 1095052,
  refuse: 1095053,
  uncomplete: 1095054,
  complete: 1095057,
  completeMessage: 1095056, // Vernix's Jars are now full.
  objectives: [slay('Acid Creatures', 12, ['acid slug', 'acid elemental'])],
  rewards: [{ item: 'acid popper', name: 1095058 }],
  since: 'sa',
});

// ---- A New Spin on Things ----------------------------------------------------------------

mlQuest({
  key: 'new spin',
  title: 1113260, // A New Spin on Things
  description: 1113261,
  refuse: 1113262,
  uncomplete: 1113263,
  complete: 1113264,
  chain: 'laifem the weaver',
  restartDelay: 1800,
  doneOnce: true,
  objectives: [
    deliver(
      'mastering weaving',
      'Mastering the Art of Weaving',
      1,
      'laifem',
      'Laifem (Royal City)',
    ),
  ],
  rewards: [{ name: 1113250 }],
  onRewarded(who) {
    who.tellCliloc(1113265, undefined, { hue: 0x2a }); // ...and can now access her inventory of decorative carpets!
    who.save('laifemCarpets', true);
  },
  since: 'sa',
});

// ---- Gathering of Evidence, Gathering Proof ------------------------------------------------

const CRYSTALS = [
  ['void crystal of arcane essence', 'Void Crystal of Corrupted Arcane Essence'],
  ['void crystal of spiritual essence', 'Void Crystal of Corrupted Spiritual Essence'],
  ['void crystal of mystical essence', 'Void Crystal of Corrupted Mystical Essence'],
] as const;
for (const [key, title, makes] of [
  ['gathering of evidence', 1150316, ''], // Gathering of Evidence (Gargoyle Rewards)
  ['gathering proof', 1150384, ' human'], // Gathering Proof (Human Rewards)
] as const)
  mlQuest({
    key,
    title,
    description: 1150317,
    refuse: "That's a shame.",
    uncomplete: 1150319,
    complete: 1150320,
    doneOnce: true,
    objectives: CRYSTALS.map(([kind, name]) => obtain(kind, name, 1)),
    rewards: [
      { item: `resonant shield of vengeance${makes}`, name: 1150357 }, // Resonant Shield of Vengeance
      { item: `wind of corruption${makes}`, name: 1150358 }, // Wind of Corruption
    ],
    since: 'hs',
  });
mlQuester('xeninlor', { quests: ['gathering of evidence'], since: 'hs' });
mlQuester('prassel', { quests: ['gathering proof'], since: 'hs' });

/** The Abyss's three camps of outcasts (on Ter Mur's map), whose rousers' void manifestations leave the first, second and third crystal. */
const VOID_CAMPS = [
  { x: 485, y: 859 },
  { x: 1020, y: 223 },
  { x: 970, y: 291 },
] as const;
const CAMP_REACH = 60;

// ---- The Lost Brightwhistle ----------------------------------------------------------------

/** The settlers' camp at the Underworld's door, where Neville is bound. */
const ENCAMPMENT = 'NPC Encampment';
const UNDERWORLD_MAP = 5;
const NEVILLE_AT = { map: UNDERWORLD_MAP, x: 1150, y: 964, z: -42 } as const;
const NEVILLE_CRIES = [
  'Save Us',
  'Murder is being done!',
  'Protect me!',
  'a scoundrel is committing murder!',
  'Where are the guards! Help!',
  'Make haste',
  'Tisawful! Death! Ah!',
] as const;

mlQuest({
  key: 'the lost brightwhistle',
  title: 1095003, // The Lost Brightwhistle
  description: 1095005,
  refuse: 1095006,
  uncomplete: 1095007,
  complete: 1095008,
  doneOnce: true,
  objectives: [escort(ENCAMPMENT, { label: 1113623 })], // Human settler camp entrance
  rewards: [{ item: 'talisman of goblin slaying', name: 1095011 }], // Talisman of Goblin Slaying
  since: 'sa',
});
mlQuester('neville', {
  quests: ['the lost brightwhistle'],
  escort: true,
  callouts: [1095004], // Please help me, where am I?
  since: 'sa',
});

const nevilleLook = look({
  name: 'Neville Brightwhistle',
  female: false,
  hair: ['random', 'hair'],
  escort: true,
  since: 'sa',
  wears: [
    [0x170f, 3, 0x70a], // shoes
    [0x1539, 4, 0x1bb], // long pants
    [0x1efd, 5, 0x588], // a fancy shirt
  ],
});
const neville = creature('neville', {
  ...nevilleLook,
  // He is led as an escort is, but nothing harms him.
  invulnerable: true,
  onThink(self: Creature) {
    const master = self.master;
    if (!master || master.hidden || master.quarrels.aggressors.size === 0) return;
    const now = self.engine.now();
    if (now < Number(self.data['criesAt'] ?? 0)) return;
    self.data['criesAt'] = now + 20 + Math.floor(Math.random() * 11);
    self.say(NEVILLE_CRIES[Math.floor(Math.random() * NEVILLE_CRIES.length)]!);
  },
});

// ---- the things only these quests have ---------------------------------------------------

const things = [
  ...(
    [
      [CRYSTALS[0][0], 1150321, 1267],
      [CRYSTALS[1][0], 1150322, 1269],
      [CRYSTALS[2][0], 1150323, 2717],
    ] as const
  ).map(([key, cliloc, hue]) =>
    item(key, {
      graphic: 0x1f19,
      hue,
      since: 'hs',
      onCreate: (thing) => thing.set('cliloc', cliloc),
    }),
  ),
  item('talisman of goblin slaying', {
    graphic: 0x2f58,
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', 1095011); // Talisman of Goblin Slaying
      // A talisman as the talismans' system keeps one (game/items/talismans.ts): a slayer of goblins, twenty minutes to recharge.
      if (thing.data['talisman'] === undefined)
        thing.set('talisman', {
          maxCharges: 0,
          charges: 0,
          maxChargeTime: 1200,
          chargeTime: 0,
          slayer: 'goblin',
        });
    },
    onLook: () => ({ cliloc: 1095011 }),
  }),
  item('fn pitchfork', {
    graphic: 0x0e87,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1113498), // Farmer Nash's Pitchfork
  }),
  item('mastering weaving', {
    graphic: 0x1e20,
    hue: 744,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1113244), // Mastering the Art of Weaving
  }),
  item('creepy weeds', {
    name: 'Creepy Weeds',
    graphic: 0x0cb8,
    since: 'sa',
    onUse: (thing, by) => by.engine.service<SaGivers>('sa-givers')?.pullWeed(thing, by),
  }),
];

// ---- Dermott and Garamon --------------------------------------------------------------

const dermott = creature(
  'dermott',
  look({
    name: 'Dermott',
    title: 'the Weaver',
    female: false,
    hue: 0x83fc,
    hair: [0x2049, 0x459],
    beard: [0x2041, 0x459],
    wears: [
      [0x1711, 3, 0x901], // thigh boots
      [0x152e, 4, 0x730], // short pants
      [0x1517, 5, 0x1bb], // shirt
    ],
    since: 'sa',
  }),
);

const garamon = creature(
  'garamon',
  look({
    name: 'Garamon',
    female: false,
    hue: 0x841d,
    hair: [0x2044, 0x44e],
    beard: [0x204b, 0x44e],
    stats: [100, 100, 100],
    stands: true,
    wears: [
      [0x170f, 3, 1810], // shoes
      [0x1f03, 22, 946], // robe
    ],
    since: 'sa',
  }),
);

// Laifem's letter of introduction is delivered to him; he has no quest of his own.
mlQuester('dermott', { quests: [] });

/** What Garamon says to what he is asked. */
const GARAMON: Readonly<Record<string, string>> = {
  hello:
    'Greetings Adventurer! If you are seeking to enter the Abyss, I may be of assistance to you.',
  secret: 'He who pays close attention to the walls may notice something unusual.',
  teleporter: 'You will find many within the dungeon. They will facilitate your travels.',
  vines: 'Aaah yes! Tricky things they are. Try to find something that could burn through them.',
  burn: "I can tell you right away it's not fire based. Surely something within the dungeon will yield what you need.",
  abyss:
    'Its entrance is protected by stone guardians who will only grant passage to the carrier of a Tripartite Key!',
  'stone guardian':
    'They will not let you enter the Abyss unless you can present a Tripartite Key.',
  key: 'It is three parts that you must find, and reunite as one!',
  parts:
    'Two can be found hidden in secret rooms within the Underworld. The third you must take from a shadow of evil.',
  'shadow of evil':
    'A most foul traitor. Once you have the first two parts, challenge him for the third! He dwells beyond the void in the Shrine.',
  shrine: 'Find your way there through the dungeon. You must use a teleporter to reach it.',
};

// ---- the system -------------------------------------------------------------------------------

/** Farmer Nash's field of creepy weeds: from its north-west corner, ten across and thirteen down. */
const FIELD = { map: 5, x: 922, y: 3864, z: -40, across: 10, down: 13 } as const;
const REGROW_SECONDS = 600;
/** What may hide in a weed pulled, one time in eighteen each. */
const LURKERS = ['snake', 'mongbat', 'silverserpent', 'raptor', 'ballem'] as const;
/** Vesper's tailor shop, where Dermott stands, on Felucca and Trammel. */
const DERMOTT_AT = { x: 2961, y: 621, z: 0 } as const;

export interface SaGivers {
  /** Lays Farmer Nash's field of weeds, if it is not there. */
  sowWeeds(): number;
  pullWeed(weed: Thing, by: Being): void;
  /** Takes the field away again. */
  reap(): number;
  spawnPoints(): readonly unknown[];
  status(): unknown;
}

const saGivers = system(
  'sa-givers',
  ({ engine, shard, store, provide, use, forbid, onDeath, onSpeech, every, region }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const ml = (): MlQuests | undefined => use<MlQuests>('ml-quests');
    const open = (): boolean => engine.maps().some((map) => map.id === FIELD.map && map.open);

    // ---- Farmer Nash's weeds ----

    /** Each tile of the field by "x y": the weed standing there, or when it grows back (by the real clock). */
    const field = (): Record<string, { weed?: number; back?: number }> => store.get('field') ?? {};
    function sow(x: number, y: number): number | undefined {
      const at: Spot = { map: FIELD.map, x, y, z: FIELD.z };
      const weed = shard.create('creepy weeds', at);
      if (!weed) return undefined;
      weed.place(at);
      weed.setFixed(true);
      return weed.serial;
    }
    function sowWeeds(): number {
      if (!sa() || !open() || Object.keys(field()).length > 0) return 0;
      const all: Record<string, { weed?: number; back?: number }> = {};
      let sown = 0;
      for (let dx = 0; dx < FIELD.across; dx++)
        for (let dy = 0; dy < FIELD.down; dy++) {
          const serial = sow(FIELD.x + dx, FIELD.y + dy);
          if (serial === undefined) continue;
          all[`${FIELD.x + dx} ${FIELD.y + dy}`] = { weed: serial };
          sown++;
        }
      store.set('field', all);
      return sown;
    }
    function reap(): number {
      let taken = 0;
      for (const tile of Object.values(field())) {
        const weed = tile.weed !== undefined ? shard.thing(tile.weed) : undefined;
        if (weed?.exists) {
          weed.remove();
          taken++;
        }
      }
      store.delete('field');
      return taken;
    }
    function pullWeed(weed: Thing, by: Being): void {
      const at = weed.spot;
      const map = weed.map;
      if (!at || map === undefined || by.dead) return;
      if (by.distanceTo(at) > 1) return by.tellCliloc(1019045); // I can't reach that.
      const all = field();
      const key = `${at.x} ${at.y}`;
      weed.remove();
      if (all[key]) {
        all[key] = { back: Date.now() + REGROW_SECONDS * 1000 };
        store.set('field', all);
      }
      const roll = Math.floor(Math.random() * 18);
      if (roll < LURKERS.length) {
        engine.makeCreature(LURKERS[roll]!, { map, ...at }, 8);
        return;
      }
      if (roll !== 5 && roll !== 10 && roll !== 15) return;
      if (Math.random() >= 0.2 || !ml()?.holds(by, 'in the weeds')) return;
      if ((by.pack?.contents() ?? []).some((one) => one.kind === 'fn pitchfork')) return;
      by.give('fn pitchfork', 1) ?? by.drop('fn pitchfork', 1);
      by.tell(
        "You find Farmer Nash's pitchfork under one of the brambles of weeds. You pick up the pitchfork and put it in your backpack.",
      );
    }
    // What was pulled grows back.
    every(30, () => {
      const all = field();
      let changed = false;
      for (const [key, tile] of Object.entries(all)) {
        if (tile.back === undefined || tile.back > Date.now()) continue;
        const [x, y] = key.split(' ').map(Number);
        const serial = sow(x!, y!);
        all[key] = serial !== undefined ? { weed: serial } : { back: Date.now() + 60_000 };
        changed = true;
      }
      if (changed) store.set('field', all);
    });

    // ---- Vernix's jars ----

    onDeath((victim, killer) => {
      if (!sa() || victim.isPlayer || !killer?.isPlayer) return;
      if (victim.kind !== 'acidslug' && victim.kind !== 'acidelemental') return;
      const held = ml()
        ?.held(killer)
        .find((q) => q.key === 'untangling the web');
      if (held && !held.completed) killer.tellCliloc(1095055); // You collect acid from the creature into the jar.
    });

    // ---- the void crystals ----

    // A void manifestation leaves the crystal of the camp it was called up in.
    onDeath((victim) => {
      if (!engine.era.atLeast('hs') || victim.isPlayer || victim.kind !== 'voidmanifestation')
        return;
      if (victim.map !== UNDERWORLD_MAP || victim.summoned || victim.noKillAwards) return;
      const camp = VOID_CAMPS.findIndex(
        (at) => Math.max(Math.abs(at.x - victim.x), Math.abs(at.y - victim.y)) <= CAMP_REACH,
      );
      const crystal = CRYSTALS[camp]?.[0];
      if (!crystal) return;
      const spot = { map: victim.map, x: victim.x, y: victim.y, z: victim.z };
      // Into its body, once that lies there; on the ground where it left none.
      engine.later(0, () => {
        const corpse = shard
          .thingsAt(spot)
          .filter((thing) => thing.graphic === 0x2006)
          .at(-1);
        if (!corpse?.add(crystal)) shard.create(crystal, spot);
      });
    });

    // ---- the settlers' camp, where Neville is led ----

    region(ENCAMPMENT, [[1087, 1127, 9, 6]], { map: UNDERWORLD_MAP });

    // ---- Laifem's carpets ----

    forbid('buy', (buyer, vendor) => {
      if (!sa() || vendor.kind !== 'laifem' || buyer.isStaff) return undefined;
      return buyer.saved['laifemCarpets'] === true
        ? undefined
        : "I'm sorry, but I don't have any carpets to sell you yet."; // 1113266
    });

    // ---- Garamon ----

    onSpeech((speaker, text) => {
      if (!sa() || !speaker.isPlayer || speaker.dead) return;
      const npc = speaker.nearby(2).find((one) => one.kind === 'garamon');
      if (!npc) return;
      if (isAbyssBound(speaker))
        return speaker.tell('You have completed the Sacred Quest already!');
      const said = text.trim().toLowerCase();
      const answer = GARAMON[said];
      if (answer) npc.say(answer);
    });

    // ---- Dermott's place ----

    const points = [
      ...[0, 1].map((map) => ({
        id: `sa-giver-dermott-${map === 0 ? 'felucca' : 'trammel'}`,
        name: "Dermott the weaver (Laifem's letter)",
        map,
        ...DERMOTT_AT,
        range: 2,
        max: 1,
        minDelay: 5,
        maxDelay: 10,
        entries: [{ kind: 'dermott', max: 1 }],
        since: 'sa' as const,
      })),
      {
        id: 'sa-giver-neville',
        name: 'Neville Brightwhistle (The Lost Brightwhistle)',
        ...NEVILLE_AT,
        range: 5,
        max: 1,
        minDelay: 3,
        maxDelay: 5,
        entries: [{ kind: 'neville', max: 1 }],
        since: 'sa' as const,
      },
    ];

    function status(): unknown {
      const tiles = Object.values(field());
      return {
        weeds: {
          sown: tiles.length > 0,
          standing: tiles.filter((tile) => tile.weed !== undefined).length,
          growing: tiles.filter((tile) => tile.back !== undefined).length,
        },
        laifemCustomers: shard.players().filter((who) => who.saved['laifemCarpets'] === true)
          .length,
      };
    }

    provide('sa-givers', {
      sowWeeds,
      pullWeed,
      reap,
      spawnPoints: () => points,
      status,
    } satisfies SaGivers);
  },
  {
    since: 'sa',
    about:
      "Stygian Abyss's quests with ways of their own: Farmer Nash's creepy weeds, Vernix's jars, Laifem's carpets, Garamon's counsel, Dermott's place in Vesper, the void crystals of the Queen's security advisors, and Neville Brightwhistle's way out of the Underworld.",
  },
);

export default [...things, dermott, garamon, neville, saGivers];
