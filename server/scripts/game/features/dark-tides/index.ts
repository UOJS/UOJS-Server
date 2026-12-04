import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import { writeCheck } from '../../economy/bank-check.ts';
import { directionTo } from '../../items/enchanted-sextant.ts';
import type { Pets } from '../../creatures/pets.ts';
import {
  quest,
  randomBrightHue,
  type Objective,
  type Quest,
  type Quests,
} from '../../quests/_quests.ts';
import { previews, reader, windowKind } from '../../_ui/index.ts';

/**
 * Dark Tides, the necromancer's quest, on Malas, from Age of Shadows on, offered until Mondain's Legacy's
 * Publish 44 (30 April 2007) ended the profession quests; whoever is on it then may finish it. A quest of the quest engine (game/quests/quests.ts), offered
 * only to necromancers (the profession chosen at creation), who begin by
 * Mardoth in Umbra.
 *
 * Mardoth, the Ancient Necromancer, offers it to a necromancer who comes up
 * to him or chooses Talk. Accepted, he gives a bag with a Horn of Retreat,
 * whose ten charges open a gate back to his tower (he recharges it, handed
 * it). The magical teleporter west of him leads where the quest is going:
 *
 * 1. Along the path of glowing runes to the tomb of Maabus, and within to
 *    his coffin; Animate Dead cast on it wakes him for a moment, and he tells
 *    of the Scroll of Calling the paladins took, kept in their Crystal Cave.
 * 2. The teleporter in the tomb leads to the cave, where Horus, the blind
 *    guardian, asks for the password kept in the Vault of Secrets in the
 *    paladins' City of Light. Mardoth explains how: necromancers cannot
 *    pass the vault's barrier, but a horde minion familiar can.
 * 3. Through the city by the glowing runes to the vault; there, the familiar
 *    summoned fetches the Scroll of Abraxus, and the necromancer takes it
 *    from its pack and reads it (the word is Urywen).
 * 4. Back to Horus (the teleporter outside the vault leads there), whose
 *    menu's Speak Password lets them through the cave's barrier. He asks
 *    them to kill five of the vermin, the skittering hoppers, and rewards
 *    that with a bag of 500 gold and a magic gold bracelet as they leave.
 *    The box in the cave holds the Calling of Kronus; another may be taken
 *    if it is lost.
 * 5. Mardoth sends them along the red lanterns to the Well of Tears, where
 *    the scroll is read: the necromancer is held for the rite, and a paladin
 *    comes through a moongate to stop them, following wherever they go.
 *    Whoever of the two dies, the rite is done: Mardoth rewards them with a
 *    bag of necromancer's reagents, a magic bone harvester that slays orcs,
 *    a bank check for 2,000 gold and an enchanted sextant, and sends them
 *    to the bank to cash the check; the banker's welcome ends the quest.
 *
 * Mardoth offers life to a ghost who comes near. The quest's scrolls are
 * quest items (they stay in the top of the pack). It may be taken once:
 * not again once done, nor once cancelled.
 *
 * Staff raise the quest's things with "[darktides" (the teleporters, the
 * coffin, the barriers and the box of scrolls, from the quest's decoration
 * file; Mardoth and Horus come from the world's spawns), take
 * them away with "[darktides remove" and see how it stands with "status".
 * Offered as "dark-tides".
 *
 * What is done differently: Mardoth recharges the horn for anyone on the
 * quest, as at Age of Shadows; from Stygian Abyss only for the young (the
 * rule, and its words 1114333, came then). From Mondain's Legacy the horn is
 * played only on Trammel and Malas (1076154). The paladin, lost if the server restarts while he is
 * about, comes again to whoever is left waiting for him. The barrier of the
 * cave keeps out players without Horus's leave but not their pets, and its
 * message is the server's plain words. The particles at the Calling
 * (graphic 0) show nothing in the 2D client and are left out; its quest
 * arrow is not used by this quest. The Codex of Wisdom's links in the text
 * are the client's own.
 */

export interface DarkTides {
  generate(): number;
  remove(): number;
  status(): { raised: boolean; things: number; players: number; paladins: number };
  stepTeleporter(thing: Thing, who: Being): void;
  useScrollBox(box: Thing, by: Being): void;
  useKronusScroll(scroll: Thing, by: Being): void;
  useAbraxusScroll(scroll: Thing, by: Being): void;
  useHorn(horn: Thing, by: Being): void;
  useHornGate(gate: Thing, who: Being): void;
  animateCoffin(caster: Being, piece: Thing): void;
}

const KEY = 'dark tides';
const MALAS = 3;
const TRAMMEL = 1;
const NECROMANCER = 4;
const DECORATION = 'Malas/dark tides quest.cfg';
const at = (x: number, y: number, z: number): Required<Spot> => ({ map: MALAS, x, y, z });

const TOWER = at(2103, 1319, -68);
const TOMB = at(2038, 1263, -90);
const CRYSTAL_CAVE = at(1194, 521, -90);
const CITY_OF_LIGHT = at(1091, 519, -90);
const PALADIN_GATE = at(2091, 1348, -90);
/** Where the Scroll of Abraxus lies in the vault, out of a necromancer's reach. */
const VAULT_SCROLL = at(1076, 450, -89);
/** The Well of Tears (2080, 1346, 10 by 10). */
const WELL: readonly [number, number, number, number] = [2080, 1346, 10, 10];
const inWell = (who: Being): boolean =>
  who.map === MALAS &&
  who.x >= WELL[0] &&
  who.y >= WELL[1] &&
  who.x < WELL[0] + WELL[2] &&
  who.y < WELL[1] + WELL[3];
/** Within so many tiles of a spot on Malas (a square). */
const near = (who: Being, x: number, y: number, range: number): boolean =>
  who.map === MALAS && Math.abs(who.x - x) <= range && Math.abs(who.y - y) <= range;

const BAG = 0x0e76;
const GOLD = 0x0eed;
const GOLD_BRACELET = 0x1086;
const BONE_HARVESTER = 0x26bb;
const REAGENTS: readonly (readonly [graphic: number, amount: number])[] = [
  [0x0f8a, 20],
  [0x0f8e, 20],
  [0x0f78, 25],
  [0x0f7d, 20],
  [0x0f8f, 20],
]; // pig iron, nox crystal, bat wing, daemon blood, grave dust
const KRONUS_SCROLL = 'kronus scroll';
const ABRAXUS_SCROLL = 'scroll of abraxus';
const ABRAXUS_WINDOW = windowKind(0x5a, import.meta.url, 'the Scroll of Abraxus');
const NOT_ENOUGH_ROOM = 1046260; // You need to clear some space in your inventory to continue with the quest.  Come back here when you have more space in your inventory.

/** The coffin's pieces: their graphic full and empty, and where each lies from the coffin's spot (MaabusCoffin). */
const COFFIN_PIECES: readonly (readonly [full: number, empty: number, dx: number, dy: number])[] = [
  [0x1c2b, 0x1c2b, -1, -1],
  [0x1d16, 0x1c2c, 0, -1],
  [0x1d17, 0x1c2d, 1, -1],
  [0x1d51, 0x1c2e, 2, -1],
  [0x1d4e, 0x1c2a, 0, 0],
  [0x1d4d, 0x1c29, 1, 0],
  [0x1d4c, 0x1c28, 2, 0],
];

/** The class names in the quest's decoration file that are this quest line's to place, and the kinds they are here. */
const PLACED: Readonly<Record<string, string>> = {
  DarkTidesTeleporter: 'dark tides teleporter',
  CrystalCaveBarrier: 'crystal cave barrier',
  KronusScrollBox: 'kronus scroll box',
  VaultOfSecretsBarrier: 'vault of secrets barrier',
  MaabusCoffin: 'maabus coffin component',
};

interface Coffin {
  pieces: { serial: number; full: number; empty: number }[];
  spawn: Required<Spot>;
  maabus?: number;
}

const random = (n: number): number => Math.floor(Math.random() * n);

/** The Scroll of Abraxus read: the paladins' note on the Crystal Cave, with the password, on its scroll and seal. */
const abraxusScroll = () =>
  reader({
    kind: ABRAXUS_WINDOW,
    at: [150, 50],
    width: 400,
    height: 300,
    frame: 0,
    picture: { picture: 1228, x: 0, y: 0 },
  })
    .picture(340, 255, 9005)
    .cliloc(25, 36, 350, 210, 1060116, { color: 1, scroll: true }); // Security at the Crystal Cave... Urywen...

previews(
  'scroll of abraxus',
  { 'the note': () => abraxusScroll() },
  {
    description:
      "Dark Tides: the Scroll of Abraxus, fetched from the Vault of Secrets by a necromancer's familiar and read from the pack.",
    file: import.meta.url,
  },
);

export default system(
  'dark-tides',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    after,
    command,
    forbid,
    onArrive,
    onDeath,
    onGive,
    onLogin,
    onLogout,
  }) => {
    const quests = (): Quests | undefined => use<Quests>('quests');
    const pets = (): Pets | undefined => use<Pets>('pets');
    const questOf = (who: Being): Quest | undefined => {
      const q = quests()?.of(who);
      return q?.key === KEY ? q : undefined;
    };
    const malasOpen = (): boolean =>
      engine.era.atLeast('aos') && engine.maps().some((map) => map.id === MALAS && map.open);

    /** Whether something of a kind is anywhere in someone's pack (FindItemByType). */
    const packHas = (who: Being, kind: string): boolean => {
      const look = (inside: Thing, depth: number): boolean =>
        inside
          .contents()
          .some(
            (thing) =>
              thing.kind === kind || (depth < 16 && thing.isContainer && look(thing, depth + 1)),
          );
      return who.pack !== undefined && look(who.pack, 0);
    };
    /** On the way back to Mardoth with the Calling of Kronus, or to the well, and without it (HasLostCallingScroll). */
    const lostCallingScroll = (who: Being): boolean => {
      const q = questOf(who);
      if (
        !q ||
        !(
          q.inProgress('find mardoth about kronus') ||
          q.inProgress('find well of tears') ||
          q.inProgress('use calling scroll')
        )
      )
        return false;
      return !packHas(who, KRONUS_SCROLL);
    };
    /** A quest's bag in someone's pack (BaseQuester.GetNewContainer, PlaceInBackpack): nothing if it will not go in. */
    const newBag = (who: Being): Thing | undefined => {
      if (!who.pack?.fits(BAG, 1)) return undefined;
      const bag = who.give(BAG, 1);
      bag?.setHue(randomBrightHue());
      return bag;
    };
    /** Gives a weapon or a jewel three properties of 20% to 40% of their range (BaseRunicTool.ApplyAttributesTo). */
    const enchant = (thing: Thing | undefined, kind: 'weapon' | 'jewel'): void => {
      if (!thing) return;
      use<{
        enchant(
          thing: Thing,
          kind: string,
          magic: { properties: number; intensity: readonly [number, number] },
          luck?: number,
          crafted?: boolean,
          exact?: boolean,
        ): void;
      }>('magic-items')?.enchant(
        thing,
        kind,
        { properties: 3, intensity: [20, 40] },
        0,
        false,
        true,
      );
    };
    const carry = (who: Being, to: Required<Spot>): void => {
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (engine.teleport(who, to)) pets()?.bringAlong(who, from);
    };
    const sayCliloc = (speaker: Being, number: number, args?: string): void => {
      for (const listener of speaker.watchers())
        listener.tellCliloc(number, speaker, args === undefined ? undefined : { args });
    };

    /**
     * The gates open now, by serial. Each closes by a timer, which a shard
     * that stops does not keep: whatever is still listed as the scripts are
     * read is closed then.
     */
    const openGates = (): number[] => store.get<number[]>('gates') ?? [];
    const gateOpened = (gate: Thing): void => store.set('gates', [...openGates(), gate.serial]);
    function closeGate(gate: Thing): void {
      const rest = openGates().filter((serial) => serial !== gate.serial);
      if (rest.length > 0) store.set('gates', rest);
      else store.delete('gates');
      if (gate.exists) gate.remove();
    }
    after(0, () => {
      for (const serial of openGates()) shard.thing(serial)?.remove();
      store.delete('gates');
    });

    // ---- the quest -------------------------------------------------------------------------------

    quest({
      key: KEY,
      name: 1060095, // Dark Tides
      offer: 1060094, // <I>An old man who looks to be 200 years old from the looks of his translucently pale and heavily wrinkled skin...
      picture: 0x15b5,
      tutorial: true,
      restartDelay: Infinity,
      since: 'aos',
      // Offered no more from Mondain's Legacy: Publish 44 (30 April 2007) ended the profession quests, new players starting in New Haven.
      canOffer: (who) => who.saved['profession'] === NECROMANCER && !engine.era.atLeast('ml'),
      onAccept: (q) => q.addConversation('accept'),
      conversations: {
        accept: {
          message: 1049092, // <I><U>Important Quest Information</U></I>...
          onRead(q) {
            const bag = q.who.give(BAG, 1) ?? q.who.drop(BAG, 1);
            bag?.setHue(randomBrightHue());
            bag?.add('dark tides horn');
            q.addConversation('reanimate maabus');
          },
        },
        'reanimate maabus': {
          message: 1060099, // Excellent choice, young apprentice of evil!...
          info: [
            { name: 1026153, item: 6178 },
            { name: 1049117, item: 4036 },
            { name: 1048032, item: 3702 },
          ], // teleporter, Horn of Retreat, a bag
          onRead: (q) => void q.addObjective('find maabus tomb'),
        },
        maabus: {
          message: 1060103, // <I>Maabus emits an ear-crawling screech as his body reanimates...
          info: [{ name: 1026153, item: 6178 }], // teleporter
          onRead: (q) => void q.addObjective('find crystal cave'),
        },
        horus: { message: 1060105, onRead: (q) => void q.addObjective('find mardoth about vault') }, // <I>An old man, dressed in slightly tattered armor...
        'mardoth vault': {
          message: 1060107,
          onRead: (q) => void q.addObjective('find city of light'),
        }, // <I>Mardoth looks at you expectantly until you tell him that you failed to retrieve the scroll...
        'vault of secrets': {
          message: 1060110, // You have arrived in the Vault of Secrets...
          info: [{ name: 1023643, item: 8787 }], // spellbook
          onRead: (q) => void q.addObjective('fetch abraxus scroll'),
        },
        'abraxus scroll': {
          message: 1060114,
          onRead: (q) => void q.addObjective('read abraxus scroll'),
        }, // You have obtained the Scroll of Abraxus...
        'second horus': {
          message: 1060118,
          onRead: (q) => void q.addObjective('find calling scroll'),
        }, // Very well Paladin, you have proven to me your identity...
        heal: { message: 1061610 }, // You've just slain a creature.  Now is a good time to learn how to heal yourself as a Necromancer...
        'horus reward': { message: 1060717, logged: false }, // I thank you for going out of your way to clean out some of the vermin in that cave...
        'lost scroll mardoth': { message: 1062058, logged: false }, // You return without the scroll of Calling?  I'm afraid that won't do...
        'lost scroll well': { message: 1060129, logged: false }, // You have arrived at the well, but no longer have the scroll of calling...
        'mardoth kronus': {
          message: 1060121,
          onRead: (q) => void q.addObjective('find well of tears'),
        }, // You have returned with the scroll!  I knew I could count on you...
        'mardoth end': { message: 1060133, onRead: (q) => void q.addObjective('find bank') }, // You have done as I asked... I knew I could count on you from the moment you walked in here!...
        banker: { message: 1060137, onRead: (q) => q.complete() }, // <I>The banker smiles at you and greets you in a loud and robust voice...</I>...
        radar: { message: 1061692, logged: false }, // If you are leaving the tower, you should learn about the Radar Map...
      },
      objectives: {
        'find maabus tomb': {
          message: 1060124, // Step onto the teleporter near Mardoth and follow the path of glowing runes to the tomb of Maabus.
          check: (o) => void (near(o.quest.who, 2024, 1240, 3) && o.complete()),
          onComplete: (o) => void o.quest.addObjective('find maabus corpse'),
        },
        'find maabus corpse': {
          message: 1061142, // This is the tomb of Maabus.  Enter within and find the corpse of the ancient necromancer.
          check: (o) => void (near(o.quest.who, 2024, 1223, 3) && o.complete()),
          onComplete: (o) => void o.quest.addObjective('animate maabus corpse'),
        },
        'animate maabus corpse': {
          message: 1060102, // Re-animate the corpse of Maabus using your Animate Dead spell and question him about the Kronus rituals.
          info: [{ name: 1023643, item: 8787 }], // spellbook
          onComplete: (o) => o.quest.addConversation('maabus'),
        },
        'find crystal cave': {
          message: 1060104, // Take the teleporter in the corner of Maabus' tomb to the crystal cave where the calling scroll is kept.
          onComplete: (o) => o.quest.addConversation('horus'),
        },
        'find mardoth about vault': {
          message: 1060106, // Infiltrate the city of the Paladins and figure out a way into the Vault. See Mardoth for help with this objective.
          onComplete: (o) => o.quest.addConversation('mardoth vault'),
        },
        'find city of light': {
          message: 1060108, // Use the teleporter near Mardoth to be transported to the Paladin City of Light.
          check: (o) => void (near(o.quest.who, 1076, 519, 5) && o.complete()),
          onComplete: (o) => void o.quest.addObjective('find vault of secrets'),
        },
        'find vault of secrets': {
          message: 1060109, // Follow the road paved with glowing runes to find the Vault of Secrets...
          info: [{ name: 1023676, item: 3679 }], // glowing rune
          check: (o) => void (near(o.quest.who, 1072, 455, 1) && o.complete()),
          onComplete: (o) => o.quest.addConversation('vault of secrets'),
        },
        'fetch abraxus scroll': {
          message: 1060196, // Summon your Horde Minion familiar to fetch the scroll for you.
          check: sendFamiliar,
          onComplete: (o) => void o.quest.addObjective('retrieve abraxus scroll'),
        },
        'retrieve abraxus scroll': {
          message: 1060199, // Double click your Horde Minion to open his pack and retrieve the Scroll of Abraxus that he looted for you.
          // The scroll has come into their own pack (ScrollOfAbraxus.OnAdded).
          check: (o) => void (packHas(o.quest.who, ABRAXUS_SCROLL) && o.complete()),
          onComplete: (o) => o.quest.addConversation('abraxus scroll'),
        },
        'read abraxus scroll': {
          message: 1060125, // Find the Crystal Cave password by reading (double click) the golden scroll entitled "Scroll of Abraxus"...
          onComplete: (o) => void o.quest.addObjective('return to crystal cave'),
        },
        'return to crystal cave': {
          message: 1060115, // Now that you have the password, return to the Crystal Cave to speak with the guard there...
          info: [{ name: 1026153, item: 6178 }], // teleporter
          onComplete: (o) => void o.quest.addObjective('speak cave password'),
        },
        'speak cave password': {
          message: 1060117, // Speak the secret word that you read in the scroll stolen from the Vault to Horus the guard, using his context menu.
          onComplete: (o) => o.quest.addConversation('second horus'),
        },
        'find calling scroll': {
          message: 1060119, // Enter the Crystal Cave and find the Scroll of Calling.  The barrier will now allow you to pass.
          // The vermin may set upon a young necromancer until five are dead, and count until then, the scroll found or not.
          ignoresYoung: (o, creature) =>
            o.data['disposed'] !== true && creature.kind === 'skitteringhopper',
          killEvent: (o) => o.data['disposed'] !== true,
          onKill(o, victim) {
            if (victim.kind !== 'skitteringhopper') return;
            if (o.data['healShown'] !== true) {
              o.set('healShown', true);
              o.quest.addConversation('heal');
            }
            const killed = Number(o.data['killed'] ?? 0) + 1;
            o.set('killed', killed);
            if (killed >= 5) {
              o.set('disposed', true);
              o.quest.addObjective('find horus about reward');
            }
          },
          onComplete: (o) => void o.quest.addObjective('find mardoth about kronus'),
        },
        'find horus about reward': {
          message: 1060126, // You have disposed of the creatures as Horus has asked.  See him on your way out of the Crystal Cave to claim your reward.
          onComplete: (o) => o.quest.addConversation('horus reward'),
        },
        'find mardoth about kronus': {
          message: 1060127, // You have obtained the scroll of calling. See Mardoth for further instructions.
          onComplete: (o) => o.quest.addConversation('mardoth kronus'),
        },
        'find well of tears': {
          message: 1060128, // Follow the red lanterns to the Well of Tears where you will perform the calling of Kronus.
          check(o) {
            const who = o.quest.who;
            if (!inWell(who)) return o.set('inside', undefined);
            if (!lostCallingScroll(who)) return o.complete();
            if (o.data['inside'] !== true) o.quest.addConversation('lost scroll well');
            o.set('inside', true);
          },
          onComplete: (o) => void o.quest.addObjective('use calling scroll'),
        },
        'use calling scroll': {
          message: 1060130, // Use the Scroll of Calling (double click) near the Well of Tears to charge the waters for the arrival of Kronus.
          // The paladin who comes may set upon a young necromancer (DarkTidesQuest.IgnoreYoungProtection), for the rest of the quest.
          ignoresYoung: (_o, creature) => creature.kind === 'summonedpaladin',
        },
        'find mardoth end': {
          // Victory! You have done as Mardoth has asked of you... / Although you were slain by the cowardly paladin, you managed to complete the rite of calling as instructed. Return to Mardoth.
          message: (o) => (o.data['victory'] === true ? 1060131 : 1060132),
          onComplete: (o) => o.quest.addConversation('mardoth end'),
        },
        'find bank': {
          message: 1060134, // Use the enchanted sextant in your pack to locate the nearest bank.  Go there and speak with the Banker.
          check: (o) => void (near(o.quest.who, 2048, 1345, 5) && o.complete()),
          onComplete: (o) => void o.quest.addObjective('cash bank check'),
        },
        // Done when the check is cashed (game/economy/bank-check.ts).
        'cash bank check': {
          message: 1060644, // You have arrived at the Bank. Open your bank box and then cash the check that Mardoth gave you.
          onComplete: (o) => o.quest.addConversation('banker'),
        },
      },
    });

    // ---- Mardoth --------------------------------------------------------------------------------

    /** What Mardoth says to someone (Mardoth.OnTalk). */
    function mardothTalks(npc: Being, who: Being, fromMenu: boolean): void {
      const q = questOf(who);
      if (!q) {
        if (!quests()?.of(who) && quests()?.canOffer(who, KEY).ok) quests()?.offer(who, KEY);
        return;
      }
      if (lostCallingScroll(who)) return q.addConversation('lost scroll mardoth');
      for (const name of ['find mardoth about vault', 'find mardoth about kronus']) {
        const o = q.find(name);
        if (o && !o.completed) return o.complete();
      }
      const end = q.find('find mardoth end');
      if (end && !end.completed) {
        const bag = newBag(who);
        if (!bag) return who.tellCliloc(NOT_ENOUGH_ROOM);
        for (const [graphic, amount] of REAGENTS) bag.add(graphic, amount);
        const weapon = bag.add(BONE_HARVESTER, 1);
        // An orc slayer, which its properties may make another slayer (the slayer is set before them).
        weapon?.set('slayer', 'orc slaying');
        enchant(weapon, 'weapon');
        writeCheck(bag, 2000);
        bag.add('enchanted sextant');
        return end.complete();
      }
      if (fromMenu) {
        quests()?.focus(npc, who);
        who.tellCliloc(1061821); // Mardoth has nothing more for you at this time.
      }
    }

    // ---- Horus ----------------------------------------------------------------------------------

    /** Speak Password, from Horus's menu (Horus.OnPasswordSpoken). */
    function passwordSpoken(who: Being): void {
      if (who.dead) return;
      const o = questOf(who)?.find('speak cave password');
      if (o && !o.completed) return o.complete();
      who.tellCliloc(1060185); // Horus ignores you.
    }

    /** Someone comes within two tiles of Horus (Horus.OnMovement): back with the password, or for the reward. */
    function nearHorus(who: Being): void {
      const q = questOf(who);
      if (!q) return;
      const back = q.find('return to crystal cave');
      if (back && !back.completed) return back.complete();
      const reward = q.find('find horus about reward');
      if (!reward || reward.completed) return;
      const bag = newBag(who);
      if (!bag) return who.tellCliloc(NOT_ENOUGH_ROOM);
      bag.add(GOLD, 500);
      enchant(bag.add(GOLD_BRACELET, 1), 'jewel');
      reward.complete();
    }

    after(0, () => {
      quests()?.quester('mardoth', {
        autoTalkRange: () => 3,
        // Anyone who may be offered the quest; on it, once Mardoth has been asked about the vault.
        canTalk: (_npc, who) => {
          const q = quests()?.of(who);
          if (!q) return quests()?.canOffer(who, KEY).ok === true;
          return q.key === KEY && q.find('find mardoth about vault') !== undefined;
        },
        talk: mardothTalks,
      });
      quests()?.quester('horus', {
        autoTalkRange: () => 3,
        canTalk: (_npc, who) => questOf(who)?.inProgress('find crystal cave') === true,
        talk(_npc, who) {
          const o = questOf(who)?.find('find crystal cave');
          if (o && !o.completed) o.complete();
        },
        // Speak Password, for anyone on the quest: to be chosen only when it is time.
        menu(_npc, who) {
          const q = questOf(who);
          if (!q) return [];
          return [
            {
              cliloc: 6193,
              range: q.inProgress('speak cave password') ? 3 : -1,
              run: () => passwordSpoken(who),
            },
          ]; // Speak Password
        },
      });
    });

    // Where each player last stood, for who has just come near Horus or Mardoth.
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onLogin((who) => {
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      recoverPaladin(who);
    });
    onLogout((who) => void lastSpot.delete(who.serial));
    const cameNear = (
      who: Being,
      before: { map: number; x: number; y: number } | undefined,
      npc: Being,
      range: number,
    ): boolean =>
      who.map === npc.map &&
      Math.max(Math.abs(who.x - npc.x), Math.abs(who.y - npc.y)) <= range &&
      !(
        before &&
        before.map === npc.map &&
        Math.max(Math.abs(before.x - npc.x), Math.abs(before.y - npc.y)) <= range
      );

    onArrive((who) => {
      if (!who.isPlayer) return;
      const before = lastSpot.get(who.serial);
      lastSpot.set(who.serial, { map: who.map, x: who.x, y: who.y });
      if (who.map !== MALAS) return;
      for (const npc of who.nearby(4)) {
        if (npc.kind === 'horus' && !who.dead && cameNear(who, before, npc, 2)) nearHorus(who);
        // Mardoth offers life to a ghost who comes near, in his sight (Mardoth.OnMovement).
        if (
          npc.kind === 'mardoth' &&
          who.dead &&
          !who.frozen &&
          cameNear(who, before, npc, 4) &&
          npc.lineTo(who)
        )
          offerLife(npc, who);
      }
    });

    function offerLife(npc: Being, ghost: Being): void {
      if (engine.standableZ(ghost) === undefined && engine.groundAt(ghost) !== undefined)
        return ghost.tellCliloc(502391); // Thou can not be resurrected there!
      quests()?.focus(npc, ghost);
      ghost.hear(0x214);
      ghost.effect(0x376a, { speed: 10, duration: 16 });
      engine.offerResurrection(npc, ghost, () => {
        if (!npc.gone && ghost.dead && ghost.distanceTo(npc) <= 6) engine.resurrect(ghost);
      });
    }

    // Handed the horn, Mardoth recharges it (Mardoth.OnDragDrop), and hands it back.
    onGive((giver, receiver, thing) => {
      if (receiver.kind !== 'mardoth' || thing.kind !== 'dark tides horn' || !questOf(giver))
        return undefined;
      if (
        engine.era.atLeast('sa') &&
        use<{ isYoung(who: Being): boolean }>('young')?.isYoung(giver) !== true
      ) {
        giver.tellCliloc(1114333); // You must be young to have this item recharged.
        return false;
      }
      if (Number(thing.data['charges'] ?? 0) < 10) {
        thing.set('charges', 10);
        giver.tellCliloc(1049384, receiver); // I have recharged the item for you.
      } else giver.tellCliloc(1049385, receiver); // That doesn't need recharging yet.
      return false;
    });

    // ---- the teleporters --------------------------------------------------------------------------

    /** Where the teleporter leads someone now (DarkTidesTeleporter.GetDestination). */
    function destination(who: Being): Required<Spot> | undefined {
      const q = questOf(who);
      if (!q) return undefined;
      if (q.inProgress('find maabus tomb')) {
        q.addConversation('radar');
        return TOMB;
      }
      if (
        q.inProgress('find crystal cave') ||
        q.inProgress('return to crystal cave') ||
        lostCallingScroll(who)
      )
        return CRYSTAL_CAVE;
      if (q.inProgress('find city of light')) return CITY_OF_LIGHT;
      return undefined;
    }

    function stepTeleporter(_thing: Thing, who: Being): void {
      if (!who.isPlayer) return;
      const to = destination(who);
      if (!to) return who.tellCliloc(500309); // Nothing Happens.
      who.sound(0x1fe);
      carry(who, to);
    }

    // ---- the barriers -----------------------------------------------------------------------------

    forbid('step', (who, to) => {
      // The barriers are Malas's alone.
      if (who.isStaff || (to.map ?? who.map) !== MALAS) return undefined;
      const here = shard.thingsAt({ map: MALAS, x: to.x, y: to.y });
      const z = to.z ?? who.z;
      const on = (kind: string): boolean =>
        here.some((thing) => thing.kind === kind && Math.abs((thing.spot?.z ?? z) - z) <= 16);
      // The Crystal Cave's barrier lets through only those Horus has let pass (CrystalCaveBarrier.OnMoveOver).
      if (on('crystal cave barrier')) {
        if (questOf(who)?.find('speak cave password')?.completed) {
          who.tellCliloc(1060648); // With Horus' permission, you are able to pass through the barrier.
          return undefined;
        }
        return 'Without the permission of the guardian Horus, the magic of the barrier prevents your passage.'; // 1060649
      }
      // The Vault of Secrets keeps out necromancers (VaultOfSecretsBarrier.OnMoveOver).
      if (on('vault of secrets barrier') && who.saved['profession'] === NECROMANCER)
        return 'The wicked may not enter!'; // 1060188
      return undefined;
    });

    // ---- Maabus's coffin ----------------------------------------------------------------------------

    const coffins = (): Coffin[] => store.get<Coffin[]>('coffins') ?? [];
    const setGraphics = (coffin: Coffin, full: boolean): void => {
      for (const piece of coffin.pieces) {
        const thing = shard.thing(piece.serial);
        if (thing) engine.setGraphic(thing, full ? piece.full : piece.empty);
      }
    };
    /** Maabus lies down again (MaabusCoffin.Sleep). */
    function sleep(index: number): void {
      const list = coffins();
      const coffin = list[index];
      if (!coffin || coffin.maabus === undefined) return;
      const maabus = shard.creature(coffin.maabus, 'maabus');
      if (maabus) {
        engine.sparkle(maabus, 0x3728, 0x1fe);
        engine.remove(maabus);
      }
      delete coffin.maabus;
      setGraphics(coffin, true);
      store.set('coffins', list);
    }
    // One left awake when the scripts were last read, or the server stopped, lies down (MaabusCoffin.Deserialize).
    // He is not saved, so after a restart only his coffin is made full again.
    after(0, () => coffins().forEach((_c, i) => sleep(i)));

    /** Animate Dead, cast on the coffin (AnimateDeadSpell.Target, MaabusCoffin.Awake). */
    function animateCoffin(caster: Being, piece: Thing): void {
      const list = coffins();
      const index = list.findIndex((coffin) =>
        coffin.pieces.some((one) => one.serial === piece.serial),
      );
      const coffin = list[index];
      const o = questOf(caster)?.find('animate maabus corpse');
      if (!coffin || !o || o.completed) return;
      if (coffin.maabus === undefined) {
        setGraphics(coffin, false);
        // Awake only a few seconds: not saved.
        const maabus = shard.spawn('maabus', coffin.spawn, { passing: true });
        if (maabus) {
          // He stands where he rose for the few seconds he is awake.
          maabus.setHome(coffin.spawn, 0);
          maabus.data['cantWalk'] = true;
          maabus.face(directionTo(maabus, caster));
          coffin.maabus = maabus.serial;
          store.set('coffins', list);
          after(7.5, () => {
            if (!maabus.gone) engine.soundAt(maabus, 0x48e);
            after(2.5, () => sleep(index));
          });
        }
      }
      o.complete();
    }

    // ---- the Vault of Secrets and the horde minion ------------------------------------------------

    /** Familiars sent for the scroll, and until when they go before giving up (HordeMinionFamiliar.QuestOverride). */
    const fetching = new Map<number, number>();
    const minionOf = (who: Being): Being | undefined =>
      pets()
        ?.petsOf(who)
        .find((pet) => pet.kind === 'hordeminionfamiliar' && !pet.dead && !pet.gone);

    /** Near the vault with their horde minion, they will it to fetch the scroll (FetchAbraxusScrollObjective.CheckProgress). */
    function sendFamiliar(o: Objective): void {
      const who = o.quest.who;
      if (!near(who, 1076, 450, 5)) return;
      const minion = minionOf(who);
      if (
        !minion ||
        minion.map !== who.map ||
        minion.distanceTo(who) > 5 ||
        fetching.has(minion.serial)
      )
        return;
      who.tellCliloc(1060113); // You instinctively will your familiar to fetch the scroll for you.
      fetching.set(minion.serial, engine.now() + 30);
      pets()?.order(minion as Creature, 'stay');
    }

    every(0.2, () => {
      for (const [serial, until] of fetching) {
        const minion = shard.creature(serial, 'hordeminionfamiliar');
        if (!minion || minion.dead || minion.gone) {
          fetching.delete(serial);
          continue;
        }
        const done = (): void => {
          fetching.delete(serial);
          pets()?.order(minion, 'follow');
        };
        if (engine.now() > until) {
          done();
          continue;
        }
        if (minion.x !== VAULT_SCROLL.x || minion.y !== VAULT_SCROLL.y) {
          if (engine.now() < minion.movingUntil) continue;
          const way = directionTo(minion, VAULT_SCROLL);
          // Straight there, or round what is in the way.
          void (minion.step(way) || minion.step((way + 1) % 8) || minion.step((way + 7) % 8));
          continue;
        }
        // There: it takes the scroll and goes back to its master (HordeMinionFamiliar.OnThink).
        const master = minion.master;
        const fetch = master && questOf(master)?.find('fetch abraxus scroll');
        if (master && fetch && !fetch.completed) {
          // Its pack, which it may not have been given yet (game/creatures/pack-animals.ts): it waits for it.
          const pack = minion.pack;
          if (!pack) continue;
          const scroll = pack.add(ABRAXUS_SCROLL);
          if (scroll) quests()?.mark(scroll, KEY);
          fetch.complete();
        }
        done();
      }
    });

    function useAbraxusScroll(scroll: Thing, by: Being): void {
      if (!by.pack || !scroll.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      void abraxusScroll().show(by);
      const o = questOf(by)?.find('read abraxus scroll');
      if (o && !o.completed) o.complete();
    }

    // ---- the Crystal Cave -------------------------------------------------------------------------

    function useScrollBox(box: Thing, by: Being): void {
      const spot = box.spot;
      const q = questOf(by);
      if (q && spot && by.map === box.map && by.distanceTo(spot) <= 2) {
        // KronusScrollBox.OnDoubleClick.
        const o = q.find('find calling scroll');
        if ((o && !o.completed) || lostCallingScroll(by)) {
          const scroll = by.pack && by.pack.fits(0x227a, 1) ? by.give(KRONUS_SCROLL, 1) : undefined;
          if (scroll) {
            quests()?.mark(scroll, KEY);
            by.tellCliloc(1060120, undefined, { hue: 0x41 }); // You rummage through the scrolls until you find the Scroll of Calling.  You quickly put it in your pack.
            if (o && !o.completed) o.complete();
          } else by.tellCliloc(1060148, undefined, { hue: 0x41 }); // You were unable to take the scroll.
        }
      }
      if (by.canReach(box)) by.lookIn(box);
    }

    // ---- the Calling of Kronus at the Well of Tears ------------------------------------------------

    function useKronusScroll(scroll: Thing, by: Being): void {
      if (!scroll.holder?.is(by)) return;
      const q = questOf(by);
      if (!q) return;
      const hue = { hue: 0x41 };
      if (q.inProgress('find mardoth about kronus')) return by.tellCliloc(1060151, undefined, hue); // You read the scroll, but decide against performing the calling until you are instructed to do so by Mardoth.
      if (q.inProgress('find well of tears')) return by.tellCliloc(1060152, undefined, hue); // You must be at the Well of Tears in the city of Necromancers to use this scroll.
      if (!q.inProgress('use calling scroll')) return by.tellCliloc(1060150, undefined, hue); // A strange terror grips your heart as you attempt to read the scroll.  You decide it would be a bad idea to read it out loud.
      if (!inWell(by)) return by.tellCliloc(1060152, undefined, hue); // You must be at the Well of Tears in the city of Necromancers to use this scroll.
      q.find('use calling scroll')?.complete();
      scroll.remove();
      calling(by.serial);
    }

    /** The rite (KronusScroll.CallingTimer): six beats a second apart; they are held for the first five, and the waters stir at the fifth. */
    function calling(serial: number): void {
      for (let step = 0; step < 6; step++) {
        after(step, () => {
          const who = shard.being(serial);
          if (!who) return;
          // Gone from the game mid-rite, they are held no longer; the paladin comes as they return.
          if (who.gone) return who.setFrozen(false);
          const mounted = who.worn().some(({ layer }) => layer === 25);
          if (!mounted) who.animate(Math.random() < 0.5 ? 16 : 17, 7);
          if (step === 4) {
            engine.soundAt(who, 0x243);
            stirTheWaters();
          }
          if (step < 5) who.setFrozen(true);
          else {
            who.setFrozen(false);
            beginSummon(serial);
          }
        });
      }
    }

    /** Fifteen drops of light fall into the well, in its colours (0x36D4 moving, hued). */
    function stirTheWaters(): void {
      const centre = at(WELL[0] + WELL[2] / 2, WELL[1] + WELL[3] / 2, -90);
      const watchers = engine.beingsNear(centre, 18).filter((one) => one.isPlayer && one.connected);
      for (let i = 0; i < 15; i++) {
        const x = WELL[0] + random(WELL[2]);
        const y = WELL[1] + random(WELL[3]);
        const z = engine.standableZ(at(x, y, -90)) ?? -90;
        const fromZ = z + 5 + random(16);
        const hue = [0x481, 0x482, 0x489, 0x497, 0x66d][random(5)]!;
        const packet = hued(x, y, fromZ, x, y, z, hue);
        for (const one of watchers) one.send(packet);
      }
    }

    /** The client's hued effect (0xC0): a graphic moving from one spot to another, in a colour. */
    function hued(
      fx: number,
      fy: number,
      fz: number,
      tx: number,
      ty: number,
      tz: number,
      hue: number,
    ): Uint8Array {
      const p = new DataView(new ArrayBuffer(36));
      p.setUint8(0, 0xc0);
      p.setUint8(1, 0); // moving
      p.setUint32(2, 0);
      p.setUint32(6, 0);
      p.setUint16(10, 0x36d4);
      p.setUint16(12, fx);
      p.setUint16(14, fy);
      p.setInt8(16, Math.max(-128, Math.min(127, fz)));
      p.setUint16(17, tx);
      p.setUint16(19, ty);
      p.setInt8(21, Math.max(-128, Math.min(127, tz)));
      p.setUint8(22, 0); // speed
      p.setUint8(23, 0); // duration
      p.setUint16(24, 0);
      p.setUint8(26, 0); // fixed direction
      p.setUint8(27, 1); // explodes
      p.setUint32(28, hue);
      p.setUint32(32, 0);
      return new Uint8Array(p.buffer);
    }

    // ---- the paladin --------------------------------------------------------------------------------

    /** Each paladin about, by serial: the necromancer he hunts, and whether he is done. Kept across a reading of the scripts. */
    interface Hunt {
      necromancer: number;
      done?: boolean;
      /** When he was done, by the game's clock in seconds: he goes five seconds after. */
      doneAt?: number;
    }
    const paladins = (): Record<string, Hunt> => store.get<Record<string, Hunt>>('paladins') ?? {};
    const savePaladins = (all: Record<string, Hunt>): void => store.set('paladins', all);
    /** Those for whom a paladin is on his way. */
    const summoning = new Set<number>();

    /** Four seconds after the rite, a moongate opens by the well; two more, and the paladin calls out; three more, and he attacks (SummonedPaladin.SummonTimer). */
    function beginSummon(serial: number): void {
      if (summoning.has(serial)) return;
      summoning.add(serial);
      after(4, () => {
        const who = shard.being(serial);
        if (!who || who.gone) return void summoning.delete(serial);
        const gate = shard.create('summoned paladin moongate', PALADIN_GATE);
        if (gate) {
          gate.place(PALADIN_GATE);
          gate.setFixed(true);
          gateOpened(gate);
          after(10, () => closeGate(gate));
        }
        engine.soundAt(PALADIN_GATE, 0x20e);
        // Called up for the rite alone: not saved. One about as the server stops comes again (recoverPaladin).
        const paladin = shard.spawn('summoned paladin', PALADIN_GATE, { passing: true });
        if (!paladin) return void summoning.delete(serial);
        // Held in the gate until he attacks.
        paladin.setFrozen(true);
        paladin.data['cantWalk'] = true;
        savePaladins({ ...paladins(), [paladin.serial]: { necromancer: serial } });
        after(2, () => {
          const target = shard.being(serial);
          if (paladin.gone || !target) return void summoning.delete(serial);
          paladin.face(directionTo(paladin, target));
          sayCliloc(paladin, 1060122); // STOP WICKED ONE!
          after(3, () => {
            summoning.delete(serial);
            const necromancer = shard.being(serial);
            if (paladin.gone || !necromancer) return;
            paladin.setFrozen(false);
            delete paladin.data['cantWalk'];
            sayCliloc(paladin, 1060123); // I will slay you before I allow you to complete your evil rites!
            paladin.attack(necromancer);
          });
        });
      });
    }

    const endFor = (necromancer: Being | undefined, victory: boolean): void => {
      const q = necromancer && questOf(necromancer);
      if (q && !q.find('find mardoth end')) q.addObjective('find mardoth end', { victory });
    };

    // The paladin hunts his necromancer, follows them anywhere, and is done when they are dead (SummonedPaladin.OnThink).
    every(0.5, () => {
      const all = paladins();
      let changed = false;
      for (const [key, hunt] of Object.entries(all)) {
        const paladin = shard.creature(Number(key), 'summoned paladin');
        if (!paladin || paladin.dead || paladin.gone) {
          delete all[key];
          changed = true;
          continue;
        }
        if (hunt.done) {
          const since = engine.now() - (hunt.doneAt ?? 0);
          if (since >= 0 && since < 5) continue;
          engine.remove(paladin);
          delete all[key];
          changed = true;
          continue;
        }
        if (paladin.frozen) {
          // Held in his gate while he is on his way; with nobody left to loose him (the scripts read again meanwhile), he goes on.
          if (summoning.has(hunt.necromancer)) continue;
          paladin.setFrozen(false);
          delete paladin.data['cantWalk'];
        }
        const necromancer = shard.being(hunt.necromancer);
        if (!necromancer || necromancer.gone || !necromancer.connected) {
          engine.remove(paladin);
          delete all[key];
          changed = true;
          continue;
        }
        if (necromancer.dead) {
          endFor(necromancer, false);
          sayCliloc(paladin, 1060139, necromancer.name); // You have made my work easy for me, ~1_NAME~.  My task here is done.
          hunt.done = true;
          hunt.doneAt = engine.now();
          changed = true;
          paladin.stopFighting();
          continue;
        }
        if (
          necromancer.map !== paladin.map ||
          Math.hypot(necromancer.x - paladin.x, necromancer.y - paladin.y) > 11
        ) {
          engine.sparkle(paladin, 0x3728, 0);
          engine.sparkle(necromancer, 0x3728, 0);
          engine.teleport(paladin, {
            map: necromancer.map,
            x: necromancer.x,
            y: necromancer.y,
            z: necromancer.z,
          });
          paladin.sound(0x1fe);
          sayCliloc(paladin, 1060140); // You cannot escape me, knave of evil!
        }
        if (!paladin.target?.is(necromancer)) paladin.attack(necromancer);
      }
      if (changed) savePaladins(all);
    });

    // Slain, the rite is done in victory (SummonedPaladin.OnDeath).
    onDeath((victim) => {
      if (victim.isPlayer) return;
      const all = paladins();
      const hunt = all[String(victim.serial)];
      if (!hunt) return;
      delete all[String(victim.serial)];
      savePaladins(all);
      endFor(shard.being(hunt.necromancer), true);
    });

    /** Someone left waiting for a paladin who is not there (the server restarted while he was about): he comes again. */
    function recoverPaladin(who: Being): void {
      const q = questOf(who);
      const rite = q?.find('use calling scroll');
      if (!q || !rite?.completed || q.find('find mardoth end') || summoning.has(who.serial)) return;
      if (Object.values(paladins()).some((hunt) => hunt.necromancer === who.serial)) return;
      beginSummon(who.serial);
    }

    // ---- the Horn of Retreat -------------------------------------------------------------------------

    /** Horns being played, which open their gate five seconds later. */
    const playing = new Set<number>();

    /** HornOfRetreat.OnDoubleClick, for Dark Tides' horn, which leads to Mardoth's tower (DarkTidesHorn). */
    function useHorn(horn: Thing, by: Being): void {
      if (!by.pack || !horn.isWithin(by.pack)) return by.tellCliloc(1042001, horn); // That must be in your pack for you to use it.
      if (!questOf(by)) return by.tellCliloc(500309, horn); // Nothing Happens.
      // From Mondain's Legacy the horn is played only on Trammel and Malas.
      if (engine.era.atLeast('ml') && by.map !== TRAMMEL && by.map !== MALAS)
        return by.tellCliloc(1076154); // You can only use this in Trammel and Malas.
      if (playing.has(horn.serial)) return by.tellCliloc(1042144, horn); // This is currently in use.
      const charges = Math.max(0, Math.floor(Number(horn.data['charges'] ?? 0)));
      if (charges <= 0) return by.tellCliloc(1042544, horn); // This item is out of charges.
      by.animate(34, 7);
      by.sound(0xff);
      by.tellCliloc(1049115); // You play the horn and a sense of peace overcomes you...
      horn.set('charges', charges - 1);
      playing.add(horn.serial);
      const serial = by.serial;
      after(5, () => {
        playing.delete(horn.serial);
        const who = shard.being(serial);
        if (!who || who.gone) return;
        const where = { map: who.map, x: who.x, y: who.y, z: who.z };
        const gate = shard.create('horn of retreat moongate', where);
        if (!gate) return;
        gate.place(where);
        gate.setFixed(true);
        gate.setHue(horn.hue);
        gate.set('caster', serial);
        who.sound(0x20e);
        who.tellCliloc(1049102, gate, { args: who.name }); // Quickly ~1_NAME~! Onward through the gate!
        gateOpened(gate);
        after(10, () => closeGate(gate));
      });
    }

    /**
     * The Sanctuary Gate takes only whoever played the horn, and is gone
     * (HornOfRetreatMoongate.UseGate). It is a moongate, and keeps a
     * moongate's rules: nobody leaves the jail by it, nor carries a town's
     * sigil through, nor steps through mid-spell or dragging something.
     * (The young are not kept from it: it leads to Malas, not Felucca.)
     */
    function useHornGate(gate: Thing, who: Being): void {
      if (!who.isPlayer || who.dead || !gate.exists) return;
      if (use<{ inJail(at: Spot): boolean }>('jail')?.inJail(who)) return who.tellCliloc(1114345); // You'll need a better jailbreak plan than that!
      if (gate.data['caster'] !== who.serial) return;
      if (
        ['factions', 'vvv'].some(
          (name) => use<{ carriesSigil(who: Being): boolean }>(name)?.carriesSigil(who) === true,
        )
      )
        return who.tellCliloc(1061632); // You can't do that while carrying the sigil.
      if (who.casting || who.aiming) return who.tellCliloc(1049616); // You are too busy to do that at the moment.
      if (who.carrying) return who.tellCliloc(1071955); // You cannot teleport while dragging an object.
      closeGate(gate);
      carry(who, TOWER);
      who.sound(0x1fe);
    }

    // ---- placing the quest's things -------------------------------------------------------------------

    const placed = (): number[] => store.get<number[]>('placed') ?? [];
    const has = (kind: string, spot: Required<Spot>): boolean =>
      shard
        .thingsAt(spot)
        .some((thing) => thing.kind === kind && Math.abs((thing.spot?.z ?? spot.z) - spot.z) <= 2);
    /** "(2024, 1224, -90)", as the decoration file writes a point. */
    const point = (text: unknown): Required<Spot> | undefined => {
      const m = typeof text === 'string' ? /\((-?\d+),\s*(-?\d+),\s*(-?\d+)\)/.exec(text) : null;
      return m ? at(Number(m[1]), Number(m[2]), Number(m[3])) : undefined;
    };

    function put(kind: string, spot: Required<Spot>, things: number[]): Thing | undefined {
      if (has(kind, spot)) return undefined;
      const thing = shard.create(kind, spot);
      if (!thing) return undefined;
      // At the height the file says, as [Decorate places it, not on whatever surface is there.
      thing.place(spot);
      thing.setFixed(true);
      things.push(thing.serial);
      return thing;
    }

    /** Places the quest's things from its decoration file, where they are not already. How many were placed. */
    function generate(): number {
      if (!malasOpen()) return 0;
      const things = [...placed()];
      const before = things.length;
      const list = coffins();
      for (const decoration of engine.decoration().lists) {
        const kind = PLACED[decoration.type];
        if (decoration.file !== DECORATION || !kind) continue;
        for (const [x, y, z] of decoration.spots) {
          const spot = at(x, y, z);
          if (decoration.type === 'MaabusCoffin') {
            if (has(kind, at(x - 1, y - 1, z))) continue;
            const coffin: Coffin = {
              pieces: [],
              spawn: point(decoration.params?.['SpawnLocation']) ?? at(x + 1, y + 1, -90),
            };
            for (const [full, empty, dx, dy] of COFFIN_PIECES) {
              const piece = put(kind, at(x + dx, y + dy, z), things);
              if (!piece) continue;
              engine.setGraphic(piece, full);
              coffin.pieces.push({ serial: piece.serial, full, empty });
            }
            if (coffin.pieces.length > 0) list.push(coffin);
            continue;
          }
          const thing = put(kind, spot, things);
          if (!thing) continue;
          if (kind === 'vault of secrets barrier') thing.setHidden(true);
          if (kind === 'kronus scroll box') {
            // Forty of the necromancer's scrolls, at random, that may not be taken.
            for (let i = 0; i < 40; i++) thing.add(0x2260 + random(16))?.setFixed(true);
          }
        }
      }
      store.set('placed', things);
      store.set('coffins', list);
      return things.length - before;
    }

    function remove(): number {
      coffins().forEach((_c, i) => sleep(i));
      let taken = 0;
      for (const serial of placed()) {
        const thing = shard.thing(serial);
        if (thing) {
          thing.remove();
          taken++;
        }
      }
      store.delete('placed');
      store.delete('coffins');
      return taken;
    }

    const status = (): { raised: boolean; things: number; players: number; paladins: number } => {
      const things = placed().filter((serial) => shard.thing(serial)).length;
      return {
        raised: things > 0,
        things,
        players: shard.players().filter((who) => questOf(who)).length,
        paladins: Object.keys(paladins()).length,
      };
    };

    command('darktides', {
      access: 'admin',
      usage: 'darktides [remove | status]',
      help: "places the things of Dark Tides, the necromancer's quest, on Malas (the teleporters, Maabus's coffin, the Crystal Cave's barrier and box of scrolls, the Vault of Secrets' barrier); with remove takes them away; with status says how it stands",
      run(by, args) {
        if (args[0] === 'remove') return by.tell(`Took away ${remove()} of Dark Tides' things.`);
        if (args[0] === 'status') {
          const s = status();
          return by.tell(
            s.raised
              ? `Dark Tides: ${s.things} things placed; ${s.players} players on the quest; ${s.paladins} paladins about.`
              : "Dark Tides' things are not placed.",
          );
        }
        if (!malasOpen())
          return by.tell(
            'Dark Tides is on Malas, which this world does not have open (it comes with Age of Shadows).',
          );
        by.tell(`Placed ${generate()} of Dark Tides' things.`);
      },
    });

    provide('dark-tides', {
      generate,
      remove,
      status,
      stepTeleporter,
      useScrollBox,
      useKronusScroll,
      useAbraxusScroll,
      useHorn,
      useHornGate,
      animateCoffin,
    } satisfies DarkTides);
  },
  {
    about:
      "Dark Tides, the necromancer's quest on Malas: Mardoth, Maabus's tomb, the Crystal Cave and Horus, the Vault of Secrets, the Calling of Kronus at the Well of Tears.",
    since: 'aos',
    // Where someone is as they come into the game is read once a jail or a house being designed has put them where they belong.
    after: ['house-design', 'jail'],
  },
);
