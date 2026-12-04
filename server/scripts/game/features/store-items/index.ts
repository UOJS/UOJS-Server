import { system, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import {
  Sheet,
  accessWindow,
  facingSheet,
  previews,
  sample,
  windowKind,
  type Choice,
} from '../../_ui/index.ts';
import type { Houses } from '../../housing/houses.ts';
import type { Pets } from '../../creatures/pets.ts';
import { VESSEL_HOLDS, WHISTLE_MOVES, WHISTLE_RELINK_MS } from './_data.ts';
import { CASTLE_USES } from '../../housing/_hitching-posts.ts';
import type { Addons } from '../../housing/addons.ts';
import { warningSheet } from '../peerless/items-drops.ts';

/**
 * Endless Journey's Ultima Store items, to be had from staff (the store
 * itself is left out): each is made by its name, with "[add" or the API's
 * POST /api/items/create `kind`. What they do:
 *
 * - **The Virtue Shield** (Publish 99): blessed, 8 to every resistance,
 *   Spell Channeling and Defense Chance Increase 10, 255 durability; put on,
 *   it sparkles.
 * - **The decorative sets**: the Kitchen (Publish 104), Stable (107),
 *   Dungeon (108), Farm and Mage (109) Sets, each a container of its pieces,
 *   blessed and turned through their looks by a house's interior decorator.
 *   Their add-ons are deeds as any other (game/housing/addons.ts): the wash basin and
 *   metal tub are water for a recipe that needs it, the wood stove a fire to
 *   cook over (game/crafting/crafting.ts). Locked down in a house, the cow gives two raw
 *   ribs and the chicken two eggs once a day, the magic milk pail a mug of
 *   milk every thirty seconds (1159048 between), by whom their access level
 *   lets in (the owner at first; 1071539 when there is none to give, 1114298
 *   when not locked down); the wishing well fills a drink's empty vessel
 *   dropped on it with water (1010089). The horse is a monster statuette.
 * - **The decorative guildstones** (Publish 109): locked down or secure in a
 *   house (1112573), a co-owner's Update Guild Information (1159486) links
 *   it to their guild (1159488; 1159487 for one of none); used, it shows the
 *   guild's name, abbreviation, the shard it was made on and its leader, or
 *   says the guild is no more (1159489). Shard Bound.
 * - **The Capybara** (Publish 109): its statuette, used from the pack (1010095
 *   otherwise), warns that it is spent and the creature gone if released
 *   (1075084); broken, it becomes a capybara, a mount, its user's and bonded
 *   (1114321 with too many followers), which vanishes when let go.
 * - **The Enchanted Soulstone Vessel** (Publish 110: "Can store up to 20
 *   large soulstones ... It becomes account-bound once secured in a house"):
 *   a container of soulstones alone, "Account Bound Once Secured" (1159626);
 *   opened or filled only once secured in a house (1159625), when it binds
 *   to the account of the house's co-owner who first does so ("Owned by",
 *   1072304), and no other account's (1159624).
 * - **The Pet Whistle** (Publish 107: "account bound ... can only be used by
 *   the account that purchases it. It can be rebound to a new pet after one
 *   week"): bound to the account of the first who uses it; linked to a bonded
 *   pet of theirs (1159390, 1159373), its window has the pet attack, block,
 *   play dead, settle down, wait, eat or look about, while it is told to stay
 *   (1159389); Link Bonded Pet (1159393) again a week later (1159391,
 *   1159392).
 *
 * - **The Pet Castle** (Publish 110: "A house addon that works like a hitching
 *   post"): its deed (1159587) placed facing south or east in a house its
 *   user owns or co-owns, an add-on of two pieces in its deed's colour; it keeps a
 *   stable as a house's hitching post does (game/housing/house-hitching-posts.ts) from its
 *   menu, Stable and Claim All, by whom its access level lets in (the owner
 *   at first), thirty stalls of hitching rope, each pet claimed taking one
 *   (1071151 without), and a hitching rope makes it whole again (1071158;
 *   1038293 when it is): its deed keeps what is left.
 * - The transmogrification potions are transmogrification.ts's, the Anvil of
 *   Artifacts anvil-of-artifacts.ts's.
 * - The store's **Charger of the Fallen** (1075187) is an ethereal mount as
 *   any other, a solid one (game/items/ethereal-mounts.ts): made by the name
 *   "ethereal charger of the fallen".
 *
 * The **Mystical Polymorph Totem** (Publish 103) is polymorph-totem.ts's.
 *
 * The **Deluxe Starter Pack** (Publish 99) is starter-pack.ts's.
 *
 * Not here: the Cu Sidhe costumes (no source), and the Lasher (1157214), whose
 * statue becomes a living mount, as the capybara's does, and no ethereal.
 *
 * Offered as "store-items".
 */

export interface StoreItems {
  use(thing: Thing, by: Being): void;
  receive(thing: Thing, given: Thing, by: Being): boolean | undefined;
  tooltip(thing: Thing): readonly TooltipLine[];
  equipShield(shield: Thing, by: Being): void;
}

type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';
const DAY = 86_400_000;
const MILK_MS = 30_000;
const ACCESS = windowKind(0x7e50, import.meta.url, "a store item's Set Access"),
  GUILD = windowKind(0x7e51, import.meta.url, 'a decorative guildstone'),
  WHISTLE = windowKind(0x7e52, import.meta.url, 'the pet whistle'),
  CASTLE = windowKind(0x7e53, import.meta.url, "the pet castle's facing"),
  CAPYBARA = windowKind(0x7e54, import.meta.url, "the capybara statuette's warning");

/** The statuette's warning, as a creature's crystal's: it is spent, and the capybara, bonded, is gone if released. */
const capybaraWarning = (): Sheet<'confirm'> =>
  warningSheet({ text: 1075084, color: 0x7fff, kind: CAPYBARA });

/** What a decorative guildstone shows: its guild's name and abbreviation, the shard it was made on, its leader. */
export interface GuildView {
  name: string;
  abbreviation: string;
  shard: string;
  leader: string;
  /** The stone's own picture, either side of the leader. */
  graphic: number;
}

/** A decorative guildstone used: its guild, as the game's guildstone shows it. */
const guildSheet = (view: GuildView) =>
  new Sheet<never>({ width: 520, height: 245, frame: 0, kind: GUILD, at: [100, 100] })
    .panel(0, 0, 520, 245, 0x6db)
    .cliloc(10, 10, 500, 18, 1114513, { args: view.name, color: 0x7fff })
    .cliloc(10, 30, 500, 18, 1114513, { args: view.abbreviation, color: 0x7fff })
    .cliloc(10, 50, 500, 18, 1114513, { args: `A Guild Created On ${view.shard}`, color: 0x7fff })
    .cliloc(10, 150, 500, 18, 1114513, { args: view.leader, color: 0x1745 })
    .item(30, 150, view.graphic)
    .item(450, 150, view.graphic)
    .picture(5, 0, 0x15a0)
    .picture(425, 0, 0x15a0);

type WhistleMove = (typeof WHISTLE_MOVES)[number][1];
/** The pet whistle: its pet's name, and a button for each thing the pet may be told to do. */
function whistleSheet(pet: string): Sheet<WhistleMove> {
  const sheet = new Sheet<WhistleMove>({
    width: 255,
    height: 260,
    frame: 0,
    kind: WHISTLE,
    at: [100, 100],
  })
    .panel(0, 0, 255, 260, 0x5b4)
    .alpha(0, 0, 255, 260)
    .item(100, 39, 42215)
    .cliloc(40, 15, 200, 18, 1159360, { args: pet, color: 0x6a05 }); // Pet Whistle for ~1_name~
  WHISTLE_MOVES.forEach(([cliloc, move], i) =>
    sheet
      .button(41, 73 + i * 24, move, [0xfa5, 0xfa6])
      .cliloc(81, 73 + i * 24, 157, 22, cliloc, 0x76f2),
  );
  return sheet;
}

/** Who may use a stable or farm animal, the pail or a guildstone: the store items' Set Access. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];
const accessSheet = (now: Level) =>
  accessWindow({ look: 'plain', kind: ACCESS, choices: LEVELS, now });

/** The pet castle's deed: which way it faces. */
const castleSheet = () =>
  facingSheet<'south' | 'east'>({
    look: 'direction',
    kind: CASTLE,
    title: 1154194, // Choose a Facing:
    facings: [
      { value: 'south', cliloc: 1075386 }, // South
      { value: 'east', cliloc: 1075387 }, // East
    ],
  });

previews(
  'decorative guildstone',
  {
    linked: () =>
      guildSheet({
        name: 'The Order of the Silver Serpent',
        abbreviation: 'OSS',
        shard: 'UOJS',
        leader: sample.name(5),
        graphic: 0x0edd,
      }),
  },
  {
    description:
      "A decorative guildstone locked down in a house and linked to a guild: the guild's name, abbreviation, shard and leader.",
    file: import.meta.url,
  },
);
previews(
  'pet whistle',
  { linked: () => whistleSheet(sample.name(4)) },
  {
    description: 'The pet whistle, linked to a bonded pet told to stay: what the pet is to do.',
    file: import.meta.url,
  },
);
previews(
  'store item set access',
  { 'owner only': () => accessSheet('owner'), friends: () => accessSheet('friend') },
  {
    description:
      "Set Access of a store item locked down in a house: who may milk the cow, gather the chicken's eggs, or link the guildstone.",
    file: import.meta.url,
  },
);
previews(
  'pet castle facing',
  { asked: castleSheet },
  { description: "The pet castle's deed: whether it faces south or east.", file: import.meta.url },
);
previews(
  'capybara statuette warning',
  { asked: capybaraWarning },
  {
    description:
      'The capybara statuette double-clicked: spend it for a bonded capybara, gone if released, or leave it.',
    file: import.meta.url,
  },
);
const SOULSTONES = new Set(['red soulstone', 'soulstone', 'blue soulstone', 'green soulstone']);

export default system(
  'store-items',
  ({ engine, shard, provide, use, forbid, on, after }) => {
    const houses = (): Houses | undefined => use<Houses>('houses');
    const inPack = (thing: Thing, by: Being): boolean =>
      by.pack !== undefined && thing.isWithin(by.pack);
    const houseOf = (thing: Thing): number | undefined =>
      thing.spot && thing.map !== undefined
        ? engine.houseAt({ map: thing.map, ...thing.spot })?.serial
        : undefined;
    const lockedIn = (thing: Thing): number | undefined =>
      thing.data['lockedDown'] !== undefined || thing.data['secure'] !== undefined
        ? houseOf(thing)
        : undefined;
    const levelOf = (thing: Thing): Level => (thing.data['level'] as Level | undefined) ?? 'owner';
    const near = (thing: Thing, by: Being, range = 2): boolean =>
      thing.spot !== undefined &&
      thing.map === by.map &&
      by.distanceTo({ map: thing.map, ...thing.spot }) <= range;
    const may = (thing: Thing, by: Being, house: number): boolean =>
      by.isStaff || (houses()?.secureAccess(by, house, levelOf(thing)) ?? false);

    // ---- the stable and farm sets' animals and pail --------------------------------------------

    function produce(thing: Thing, by: Being, does: string): void {
      const house = thing.data['lockedDown'] !== undefined ? houseOf(thing) : undefined;
      if (house === undefined) return by.tellCliloc(1114298); // This must be locked down in order to use it.
      if (!near(thing, by) || !may(thing, by, house)) return;
      const next = Number(thing.data['nextUse'] ?? 0);
      if (next > Date.now()) return by.tellCliloc(does === 'milk' ? 1159048 : 1071539); // You need to wait a few moments... / Sorry. You cannot receive an item at this time.
      if (does === 'milk') {
        const mug = by.give('glass mug', 1);
        if (!mug) return by.tellCliloc(1078837); // Your backpack is full! Please make room and try again.
        const beverages = use<{
          fill(thing: Thing, drink: string, quantity: number): void;
        }>('beverages');
        beverages?.fill(mug, 'milk', 1);
        thing.set('nextUse', Date.now() + MILK_MS);
      } else {
        const made = by.give(does === 'cow' ? 0x09f1 : 0x09b5, 2);
        if (!made) return by.tellCliloc(1078837);
        thing.set('nextUse', Date.now() + DAY);
      }
      engine.announce('store-items.produced', {
        ...engine.describe(by),
        thing: thing.serial,
        what: does,
      });
    }

    // ---- the decorative guildstones -------------------------------------------------------

    type Guilds = {
      guildOf(who: Being): { id: string; name: string; abbreviation: string } | undefined;
      details?(id: string): { leader?: number } | undefined;
    };
    const guilds = (): Guilds | undefined => use<Guilds>('guilds-se') ?? use<Guilds>('guilds');
    function updateGuild(stone: Thing, by: Being): void {
      const guild = guilds()?.guildOf(by);
      if (!guild) return by.tellCliloc(1159487); // You must be in a guild to do this.
      stone.set('guild', { id: guild.id, name: guild.name, abbreviation: guild.abbreviation });
      by.tellCliloc(1159488); // The stone has been updated.
    }
    function showGuild(stone: Thing, by: Being): void {
      const linked = stone.data['guild'] as
        { id: string; name: string; abbreviation: string } | undefined;
      const details = linked ? guilds()?.details?.(linked.id) : undefined;
      if (!linked || !details) {
        if (linked) stone.set('guild', undefined);
        return by.tellCliloc(1159489); // The guild this stone is linked to is no longer valid.
      }
      const leader = details.leader !== undefined ? shard.nameOf(details.leader) : undefined;
      guildSheet({
        name: linked.name,
        abbreviation: linked.abbreviation,
        shard: engine.shardName,
        leader: leader ?? 'Unknown',
        graphic: stone.graphic,
      }).showThen(by, () => undefined);
    }

    // ---- the capybara ------------------------------------------------------------------------

    function useCapybara(statuette: Thing, by: Being): void {
      if (!inPack(statuette, by)) return by.tellCliloc(1010095); // This must be on your person to use.
      // This statuette will be destroyed when its trapped creature is summoned. The creature will be bonded to you but will disappear if released. ...
      capybaraWarning().showThen(by, (answer) => {
        if (answer?.pressed !== 'confirm' || !answer.on('break')) return;
        if (!statuette.exists || !inPack(statuette, by) || by.dead) return;
        const pets = use<Pets>('pets');
        const made = shard.spawn('capybara', { map: by.map, x: by.x, y: by.y, z: by.z });
        if (!made || !pets) return;
        if (pets.handsFull(by) + (made.natural?.petSlots ?? 1) > pets.hands) {
          engine.remove(made);
          return by.tellCliloc(1114321); // You have too many followers to control that pet.
        }
        pets.adopt(made, by);
        pets.bond(made);
        // Let go, it is gone.
        made.data['vanishes'] = true;
        statuette.remove();
        after(1, () => {
          if (made.dead || made.masterSerial !== by.serial) return;
          by.tellCliloc(502799, made); // It seems to accept you as master.
          by.tellCliloc(1049666); // Your pet has bonded with you!
        });
        engine.announce('store-items.capybara', { ...engine.describe(by), capybara: made.serial });
      });
    }
    on('pet.released', (data) => {
      const serial = (data['pet'] as { serial?: unknown } | undefined)?.serial;
      if (typeof serial !== 'number') return;
      // Once the letting go is done.
      after(0, () => {
        const pet = shard.being(serial);
        if (pet && pet.data['vanishes'] === true && pet.masterSerial === undefined)
          engine.remove(pet);
      });
    });

    // ---- the soulstone vessel ------------------------------------------------------------------

    const isSoulstone = (thing: Thing): boolean =>
      SOULSTONES.has(thing.kind ?? '') && !(thing.kind ?? '').includes('fragment');
    /**
     * Why a vessel is not someone's to open or fill: not yet bound to an account by being secured in a
     * house (it binds to the account of whoever secured it, a co-owner when they did), or another account's.
     */
    function vesselRefusal(vessel: Thing, by: Being): number | undefined {
      if (by.isStaff) return undefined;
      const bound = vessel.data['account'];
      if (typeof bound === 'string') return bound === by.account ? undefined : 1159624; // This item does not belong to this account.
      const securer = vessel.data['secure'] === undefined ? undefined : houses()?.securedBy(vessel);
      const account = securer === undefined ? undefined : engine.accountOfCharacter(securer);
      if (securer === undefined || account === undefined) return 1159625; // This item can only be used when secured within a house by its account owner.
      vessel.set('account', account);
      vessel.set('ownerName', shard.nameOf(securer) ?? '');
      return account === by.account ? undefined : 1159624;
    }
    forbid('put', (by, { thing, into }) => {
      if (!('graphic' in into) || into.kind !== 'enchanted soulstone vessel') return undefined;
      const refused = vesselRefusal(into as Thing, by);
      if (refused !== undefined) {
        by.tellCliloc(refused);
        return ' ';
      }
      if (!isSoulstone(thing)) {
        by.tellCliloc(1074836); // The container cannot hold that type of object.
        return ' ';
      }
      if (into.contents().length >= VESSEL_HOLDS) {
        by.tellCliloc(1080017); // That container cannot hold more items.
        return ' ';
      }
      return undefined;
    });
    /** Whether a whistle is bound to another account (it binds to its first user's when used). */
    function boundAway(thing: Thing, by: Being): boolean {
      const account = thing.data['account'];
      return typeof account === 'string' && account !== by.account && !by.isStaff;
    }
    forbid('use', (by, thing) => {
      if (thing.kind === 'enchanted soulstone vessel') {
        const refused = vesselRefusal(thing, by);
        if (refused === undefined) return undefined;
        by.tellCliloc(refused);
        return ' ';
      }
      if (thing.kind !== 'pet whistle' || !boundAway(thing, by)) return undefined;
      by.tellCliloc(1151920); // This item is Account Bound, you are not permitted to take this action.
      return ' ';
    });

    // ---- the pet whistle ------------------------------------------------------------------------

    /**
     * The pet a whistle is linked to, where it is its user's and in the world: found by the number a pet is
     * saved under, which stays with it however it comes back (a stable, a restart). A whistle linked before
     * that number was kept knows only a serial, good while it is still that pet's.
     */
    function linked(whistle: Thing, by: Being): Being | undefined {
      const pets = use<Pets>('pets');
      const id = whistle.data['petId'];
      if (typeof id === 'number')
        return pets ? pets.petsOf(by).find((pet) => !pet.gone && pets.idOf(pet) === id) : undefined;
      const old = shard.creature(Number(whistle.data['pet'] ?? 0));
      return old && !old.gone && old.masterSerial === by.serial ? old : undefined;
    }
    function useWhistle(whistle: Thing, by: Being): void {
      if (!inPack(whistle, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      if (whistle.data['account'] === undefined && by.account) whistle.set('account', by.account);
      const pet = linked(whistle, by);
      if (!pet) return link(whistle, by);
      whistleSheet(pet.name).showThen(by, (answer) => {
        const move = answer?.pressed;
        const now = linked(whistle, by);
        if (!move || !now || !whistle.exists) return;
        // Only a pet told to stay, and its master's, does as the whistle says.
        if (now.masterSerial !== by.serial || use<Pets>('pets')?.orderOf?.(now) !== 'stay')
          return by.tellCliloc(1159389); // You must command your pet to stay before using this item.
        engine.soundAt({ map: by.map, x: by.x, y: by.y, z: by.z }, 1665);
        now.animateAs(move);
      });
    }
    function link(whistle: Thing, by: Being): void {
      const next = Number(whistle.data['relinkAt'] ?? 0);
      if (next > Date.now()) {
        const seconds = Math.ceil((next - Date.now()) / 1000);
        return seconds > 60
          ? by.tellCliloc(1159391, undefined, { args: String(Math.ceil(seconds / 60)) }) // You must wait ~1_minutes~ minutes...
          : by.tellCliloc(1159392, undefined, { args: String(seconds) }); // You must wait ~1_seconds~ seconds...
      }
      by.tellCliloc(1159390); // Target a bonded pet to link this whistle.
      by.pickThen((picked) => {
        const pet = picked?.being;
        if (!whistle.exists) return;
        if (!inPack(whistle, by)) return by.tellCliloc(1060640); // The item must be in your backpack to use it.
        if (!pet || pet.masterSerial !== by.serial) return by.tellCliloc(1149667); // Invalid target.
        if (!use<Pets>('pets')?.isBonded(pet)) return by.tellCliloc(1159373); // This item can only be linked to a bonded pet.
        whistle.set('pet', pet.serial);
        whistle.set('petId', use<Pets>('pets')?.idOf(pet));
        whistle.set('petName', pet.name);
        whistle.set('relinkAt', Date.now() + WHISTLE_RELINK_MS);
        useWhistle(whistle, by);
      });
    }

    // ---- what is used, and its menu --------------------------------------------------------------

    function use_(thing: Thing, by: Being): void {
      const does = thing.data['does'];
      if (thing.kind === 'capybara statuette') return useCapybara(thing, by);
      if (thing.kind === 'pet castle deed') return useCastleDeed(thing, by);
      if (thing.kind === 'pet whistle') return useWhistle(thing, by);
      if (does === 'cow' || does === 'chicken' || does === 'milk') return produce(thing, by, does);
      if (does === 'guildstone') return showGuild(thing, by);
    }

    function receive(thing: Thing, given: Thing, by: Being): boolean | undefined {
      if (thing.data['does'] !== 'well') return undefined;
      if (thing.data['lockedDown'] === undefined || houseOf(thing) === undefined) {
        by.tellCliloc(1114298); // This must be locked down in order to use it.
        return false;
      }
      const beverages = use<{
        stateOf(
          thing: Thing,
        ): { quantity: number; vessel: { most: number; fillable: boolean } } | undefined;
        fill(thing: Thing, drink: string, quantity: number): void;
      }>('beverages');
      // Only an empty vessel is filled: a drink is not turned to water (and an empty one carries no poison).
      const state = beverages?.stateOf(given);
      if (!state || !state.vessel.fillable || state.quantity > 0) return false;
      beverages!.fill(given, 'water', state.vessel.most);
      by.tellCliloc(1010089); // You fill the container with water.
      return false;
    }

    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      const does = thing.data['does'];
      const entries: { cliloc: number; range: number; run: () => void }[] = [];
      const house = lockedIn(thing);
      if (
        does === 'guildstone' &&
        house !== undefined &&
        (viewer.isStaff || houses()?.coOwns(viewer, house))
      )
        entries.push({ cliloc: 1159486, range: 12, run: () => updateGuild(thing, viewer) }); // Update Guild Information
      if (
        (does === 'cow' || does === 'chicken' || does === 'milk' || does === 'guildstone') &&
        house !== undefined &&
        (viewer.isStaff || houses()?.owns(viewer, house))
      )
        entries.push({ cliloc: 3006203, range: 6, run: () => setLevel(viewer, thing) }); // Set Access Level
      if (thing.kind === 'pet castle piece') return castleMenu(viewer, thing);
      if (thing.kind === 'pet whistle' && thing.holder?.is(viewer))
        entries.push({
          cliloc: 1159393, // Link Bonded Pet
          range: 6,
          run: () => link(thing, viewer),
        });
      return entries;
    }
    function setLevel(by: Being, thing: Thing): void {
      accessSheet(levelOf(thing)).showThen(by, (answer) => {
        const level = answer?.pressed;
        if (!level || level === levelOf(thing)) return by.tellCliloc(1061281); // Access level unchanged.
        thing.set('level', level);
        by.tellCliloc(1061280); // New access level set.
      });
    }

    function tooltip(thing: Thing): readonly TooltipLine[] {
      if (thing.data['does'] === 'guildstone') {
        const guild = thing.data['guild'] as { name: string; abbreviation: string } | undefined;
        return [
          ...(guild
            ? [
                { cliloc: 1114778, args: guild.name },
                { cliloc: 1114778, args: guild.abbreviation },
              ]
            : []),
          { cliloc: 1155536 }, // Shard Bound
        ];
      }
      if (thing.kind === 'pet whistle')
        return [
          ...(typeof thing.data['petName'] === 'string'
            ? [{ cliloc: 1159360, args: thing.data['petName'] }]
            : []), // Pet Whistle for ~1_name~
          ...(thing.data['account'] !== undefined ? [{ cliloc: 1155526 }] : []), // Account Bound
        ];
      if (thing.kind === 'pet castle piece') {
        const head = castleHead(thing);
        return head ? [{ cliloc: 1060584, args: String(castleUses(head)) }] : []; // uses remaining: ~1_val~
      }
      if (thing.kind === 'pet castle deed')
        return [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? CASTLE_USES)) }];
      if (thing.kind === 'enchanted soulstone vessel')
        return [
          {
            cliloc: 1073841,
            args: `${thing.contents().length}\t${VESSEL_HOLDS}\t${Math.round(thing.contents().reduce((sum, one) => sum + one.weight, 0))}`,
          },
          ...(thing.data['account'] !== undefined
            ? [
                ...(typeof thing.data['ownerName'] === 'string'
                  ? [{ cliloc: 1072304, args: thing.data['ownerName'] }] // Owned by ~1_name~
                  : []),
                { cliloc: 1155526 }, // Account Bound
              ]
            : [{ cliloc: 1159626 }]), // Account Bound Once Secured
        ];
      return [];
    }

    // ---- the Pet Castle ------------------------------------------------------------------------

    /** Its two pieces facing south or east, from the tile aimed at. */
    const CASTLE_LOOKS: readonly (readonly [number, number, number][])[] = [
      [
        [42813, 1, 0],
        [42812, 0, 1],
      ],
      [
        [42810, 1, 0],
        [42811, 0, 1],
      ],
    ];
    const castleHead = (piece: Thing): Thing | undefined => {
      const head = shard.thing(Number(piece.data['castle'] ?? 0));
      return head?.exists ? head : undefined;
    };
    const castleUses = (head: Thing): number => Number(head.data['uses'] ?? CASTLE_USES);

    function useCastleDeed(deed: Thing, by: Being): void {
      if (!inPack(deed, by)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
      castleSheet().showThen(by, (answer) => {
        const look = answer?.pressed === 'south' ? 0 : answer?.pressed === 'east' ? 1 : -1;
        if (look < 0 || !deed.exists || !inPack(deed, by)) return;
        by.pickThen(
          (picked) => {
            const spot = picked?.spot;
            if (!spot || !deed.exists || !inPack(deed, by)) return;
            const z = spot.z ?? engine.standableZ({ map: by.map, x: spot.x, y: spot.y }) ?? by.z;
            const parts = CASTLE_LOOKS[look]!;
            let house: number | undefined;
            for (const [, dx, dy] of parts) {
              // On whatever floor of the house was picked.
              const fit = use<Addons>('addons')?.fitProblem(
                by,
                { map: by.map, x: spot.x + dx, y: spot.y + dy, z },
                undefined,
                0,
                true,
              );
              if (!fit) return;
              if ('problem' in fit) return by.tellCliloc(fit.problem);
              if (house !== undefined && fit.house !== house) return by.tellCliloc(500269); // You cannot build that there.
              house = fit.house;
            }
            if (house === undefined) return;
            const made: Thing[] = [];
            for (const [graphic, dx, dy] of parts) {
              const at = { map: by.map, x: spot.x + dx, y: spot.y + dy, z };
              const piece = shard.create('pet castle piece', at);
              if (!piece) return made.forEach((one) => one.remove());
              piece.place(at);
              if (piece.graphic !== graphic) engine.setGraphic(piece, graphic);
              if (deed.hue) piece.setHue(deed.hue);
              made.push(piece);
            }
            const head = made[0]!;
            for (const piece of made) piece.set('castle', head.serial);
            head.set('uses', Number(deed.data['uses'] ?? CASTLE_USES));
            if (deed.data['level'] !== undefined) head.set('level', deed.data['level']);
            use<Addons>('addons')?.adopt(made, 'pet castle deed', house, by, {
              answers: 'store-items',
            });
            deed.remove();
          },
          undefined,
          { ground: true },
        );
      });
    }

    /** Asked by game/housing/addons.ts when a piece is chopped: by its house's owner or whoever placed it, its deed back with its rope. */
    function chopped(by: Being, piece: Thing): void {
      const head = castleHead(piece);
      if (!head) return;
      const house = houseOf(head);
      const addons = use<Addons>('addons');
      if (
        !by.isStaff &&
        !(house !== undefined && houses()?.owns(by, house)) &&
        addons?.placedBy(head) !== by.serial
      )
        return by.tellCliloc(1113134); // You can only redeed items in your own house!
      const kept = { uses: castleUses(head), level: head.data['level'] };
      const taken = addons?.takeOff(head);
      if (!taken) return;
      const deed = by.give('pet castle deed', 1);
      deed?.set('uses', kept.uses);
      if (kept.level !== undefined) deed?.set('level', kept.level);
      if (taken.hue) deed?.setHue(taken.hue);
      by.tellCliloc(500461); // You destroy the item.
    }
    function falling(pieces: readonly Thing[]): Record<string, unknown> | undefined {
      const head = pieces[0] ? castleHead(pieces[0]) : undefined;
      return head ? { uses: castleUses(head), blessed: true } : undefined;
    }

    type Stables = {
      stableAt(who: Being, keeper: Thing, onStabled?: () => void): void;
      claimAt(who: Being, keeper: Thing, name?: string, onClaimed?: (count: number) => void): void;
    };
    function castleMenu(
      viewer: Being,
      piece: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      const head = castleHead(piece);
      if (!head || viewer.dead) return [];
      const house = houseOf(head);
      if (house === undefined) return [];
      const entries: { cliloc: number; range: number; run: () => void }[] = [];
      const ready = (): boolean => {
        if (engine.houseAt(viewer)?.serial !== house) return (viewer.tellCliloc(502092), false); // You must be in your house to do this.
        if (castleUses(head) <= 0) return (viewer.tellCliloc(1071151), false); // There is insufficient hitching rope. You must resupply it.
        if (!may(head, viewer, house)) return (viewer.tellCliloc(1061637), false); // You are not allowed to access this.
        return true;
      };
      entries.push({
        cliloc: 3006126, // Stable
        range: 12,
        run: () => ready() && use<Stables>('stables')?.stableAt(viewer, head),
      });
      entries.push({
        cliloc: 3006127, // Claim All
        range: 12,
        run: () =>
          ready() &&
          use<Stables>('stables')?.claimAt(viewer, head, undefined, (count) =>
            head.set('uses', Math.max(0, castleUses(head) - count)),
          ),
      });
      if (viewer.isStaff || houses()?.owns(viewer, house))
        entries.push({ cliloc: 3006203, range: 6, run: () => setLevel(viewer, head) }); // Set Access Level
      return entries;
    }
    /** A hitching rope aimed at a piece of a Pet Castle (game/housing/house-hitching-posts.ts): true if it was one. */
    function supply(target: Thing, rope: Thing, by: Being): boolean {
      if (target.kind !== 'pet castle piece') return false;
      const head = castleHead(target);
      if (!head) return true;
      if (castleUses(head) >= CASTLE_USES) {
        by.tellCliloc(1038293); // It looks almost new.
        return true;
      }
      head.set('uses', CASTLE_USES);
      rope.consume(1);
      by.tellCliloc(1071158, undefined, { args: 'Pet Castle' }); // You have successfully resupplied the ~1_POST~ with the hitching rope.
      return true;
    }

    function equipShield(_shield: Thing, by: Being): void {
      if (by.hidden) return;
      by.sound(0x1f7);
      engine.sparkle({ map: by.map, x: by.x, y: by.y, z: by.z }, 0x376a, 0);
    }

    provide('store-items', {
      use: use_,
      receive,
      tooltip,
      thingMenu,
      equipShield,
      supply,
      chopped,
      falling: (pieces: readonly Thing[]) => falling(pieces),
    } satisfies StoreItems & Record<string, unknown>);
  },
  {
    about:
      "Endless Journey's Ultima Store items, to be had from staff: the Virtue Shield, the Kitchen, Stable, Dungeon, Farm and Mage Sets, the decorative guildstones, the Capybara, the Enchanted Soulstone Vessel, the Pet Whistle and the Pet Castle.",
    since: 'ej',
  },
);
