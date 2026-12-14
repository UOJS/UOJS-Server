import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import type { Factions } from '../factions/index.ts';
import type { Pets } from '../../creatures/pets.ts';

/**
 * Ethics: the Heroes and the Evil, switched off unless the setting "Ethics
 * are open" turns them on.
 *
 * - Only a member of a faction may follow an ethic: a Hero is of the True
 *   Britannians or the Council of Mages and no murderer; one of the Evil is
 *   of Minax or the Shadowlords. One who is no longer eligible loses it.
 * - One joins by saying the ethic's words within two tiles of an ankh: "I
 *   will defend the virtues" for a Hero, "I am evil incarnate" for the Evil.
 *   Each starts with 5 life force and 5 history.
 * - Powers are spoken, and cost life force: Holy or Unholy Sense (0: how many
 *   of the other ethic are near, and the strongest's direction), Holy or
 *   Unholy Item (5: a worn weapon, armour, clothing or spellbook of no name
 *   of its own takes the ethic's colour, and only its followers may wear it
 *   or be handed it in a trade), Summon Familiar (5: a silver or dark wolf
 *   for an hour), Bless (15: ten to every stat for half an hour on oneself
 *   and one's allies within six tiles) or Blight (15: ten from every stat of
 *   those around one may harm), Holy or Unholy Shield (20: for an hour,
 *   creatures of no ethic, or of one's own, leave one alone, until one
 *   strikes one of them), and Holy or Unholy Steed (30: a silver or dark
 *   steed for an hour, which only its ethic's followers may ride). Holy and
 *   Vile Blade and Holy and Unholy Word have names, and do nothing.
 * - Life force is won from the other ethic: killing one of them on Felucca
 *   for faction kill points (or, where they are worth none, as their silver
 *   could be given) takes a fifth of theirs (at least one, to 100 at most),
 *   they losing half of what was taken; and killing one of the creatures
 *   that side with the other ethic on Felucca (daemons, arch daemons, pit
 *   fiends and ogre lords with the Evil, wisps and silver serpents with the
 *   Heroes) may add one, the likelier the less one has. History grows with
 *   every point won. Those creatures go for the other ethic's followers on
 *   Felucca, as their enemies.
 * - A follower is named with "(Hero)" or "(Evil)" after them, and so are
 *   the steed and familiar their powers summon.
 *
 * Bless and Blight take the place of a Bless or Curse spell's stat change
 * for their half hour, rather than lying beside it (the server keeps one
 * buff and one curse to a stat), and are not laid on one who has either
 * already. A power's lines are told to the speaker, not said over their
 * head. Staff see a follower's ethic, life force and history on the admin
 * panel's character page, and set, change or take them away
 * (POST /api/characters/ethic). Joining, leaving and life force won are
 * announced as "ethics.joined", "ethics.left" and "ethics.power". Offered
 * as "ethics".
 */

export type EthicKey = 'hero' | 'evil';

interface EthicDefinition {
  key: EthicKey;
  title: string;
  adjunct: string;
  hue: number;
  join: string;
  /** The factions whose members may follow it. */
  factions: readonly string[];
  /** The other ethic. */
  opposition: EthicKey;
  steed: string;
  familiar: string;
  words: string;
}

const ETHICS: Readonly<Record<EthicKey, EthicDefinition>> = {
  hero: {
    key: 'hero',
    title: 'Hero',
    adjunct: '(Hero)',
    hue: 0x482,
    join: 'I will defend the virtues',
    factions: ['true', 'council'],
    opposition: 'evil',
    steed: 'holysteed',
    familiar: 'holyfamiliar',
    words: 'holy',
  },
  evil: {
    key: 'evil',
    title: 'Evil',
    adjunct: '(Evil)',
    hue: 0x455,
    join: 'I am evil incarnate',
    factions: ['minax', 'shadow'],
    opposition: 'hero',
    steed: 'unholysteed',
    familiar: 'unholyfamiliar',
    words: 'unholy',
  },
};

/** The powers: what each costs, and its words. The Hero's and the Evil's share their costs. */
type PowerKey = 'sense' | 'item' | 'familiar' | 'blade' | 'bless' | 'shield' | 'steed' | 'word';
const POWERS: Readonly<
  Record<EthicKey, readonly { key: PowerKey; name: string; cost: number; phrase: string }[]>
> = {
  hero: [
    { key: 'sense', name: 'Holy Sense', cost: 0, phrase: 'Drewrok Erstok' },
    { key: 'item', name: 'Holy Item', cost: 5, phrase: "Vidda K'balc" },
    { key: 'familiar', name: 'Summon Familiar', cost: 5, phrase: 'Trubechs Vingir' },
    { key: 'blade', name: 'Holy Blade', cost: 10, phrase: 'Erstok Reyam' },
    { key: 'bless', name: 'Bless', cost: 15, phrase: 'Erstok Ontawl' },
    { key: 'shield', name: 'Holy Shield', cost: 20, phrase: "Erstok K'blac" },
    { key: 'steed', name: 'Holy Steed', cost: 30, phrase: 'Trubechs Yeliab' },
    { key: 'word', name: 'Holy Word', cost: 100, phrase: 'Erstok Oostrac' },
  ],
  evil: [
    { key: 'sense', name: 'Unholy Sense', cost: 0, phrase: 'Drewrok Velgo' },
    { key: 'item', name: 'Unholy Item', cost: 5, phrase: "Vidda K'balc" },
    { key: 'familiar', name: 'Summon Familiar', cost: 5, phrase: 'Trubechs Vingir' },
    { key: 'blade', name: 'Vile Blade', cost: 10, phrase: 'Velgo Reyam' },
    { key: 'bless', name: 'Blight', cost: 15, phrase: 'Velgo Ontawl' },
    { key: 'shield', name: 'Unholy Shield', cost: 20, phrase: "Velgo K'blac" },
    { key: 'steed', name: 'Unholy Steed', cost: 30, phrase: 'Trubechs Yeliab' },
    { key: 'word', name: 'Unholy Word', cost: 100, phrase: 'Velgo Oostrac' },
  ],
};

/** The creatures that side with an ethic, by kind. */
const ALLEGIANCE: Readonly<Record<string, EthicKey>> = {
  daemon: 'evil',
  archdaemon: 'evil',
  pitfiend: 'evil',
  ogrelord: 'evil',
  wisp: 'hero',
  silverserpent: 'hero',
};

/** Felucca, where the factions are. */
const FACET = 0;
const SHIELD_MS = 60 * 60_000;
const SUMMON_SECONDS = 60 * 60;
const BLESS_SECONDS = 30 * 60;
const ANKHS = new Set([0x0002, 0x0003, 0x0004, 0x0005, 0x1d97, 0x1d98, 0x1e5c, 0x1e5d]);
const SPELLBOOKS = new Set([0x0efa, 0x2252, 0x2253, 0x238c, 0x23a0, 0x2d50]);
/** What is worn and is not clothing, arms or a book: a ring, a talisman, hair, a bracelet, a beard, earrings, the pack, a mount, the bank. */
const NOT_IMBUABLE_LAYERS = new Set([8, 9, 11, 14, 16, 18, 21, 25, 29]);

/** One who follows an ethic, as kept. */
interface Follower {
  ethic: EthicKey;
  power: number;
  history: number;
  steed?: number;
  familiar?: number;
  /** When their shield was raised, in real milliseconds. */
  shield?: number;
}

/** What this system offers under the name "ethics". */
export interface Ethics {
  /** Whether staff have opened the ethics (they are shut unless they do). */
  enabled(): boolean;
  /** Someone's ethic, with their life force and history; nothing if they follow none. */
  of(who: Being | number): (Follower & { shielded: boolean }) | undefined;
  /** Gives someone an ethic, or takes it away; and sets life force and history. Why not, if not. */
  set(
    who: Being | number,
    ethic: EthicKey | null,
    numbers?: { power?: number; history?: number },
  ): string | undefined;
  /** A faction kill: life force goes from the victim to the killer, if both follow an ethic. True if any went. */
  factionKill(killer: Being, victim: Being): boolean;
  /** The ethic a thing was imbued with, if any. */
  imbued(thing: Thing): EthicKey | undefined;
}

interface Factions2 extends Factions {
  factionOf(who: Being | number): string | undefined;
}
interface Parties {
  together(who: Being, other: number): boolean;
}
interface Guilds {
  relation(viewer: Being, target: Being): 'ally' | 'enemy' | undefined;
}

export default system(
  'ethics',
  ({
    engine,
    shard,
    store,
    settings,
    provide,
    use,
    onSpeech,
    onDeath,
    onHarm,
    onLogin,
    onGearChange,
    onUseBeing,
    forbid,
    nameAs,
    after,
    every,
  }) => {
    const mine = settings({
      enabled: {
        label: 'Ethics are open',
        help: 'The Heroes and the Evil: members of factions take an ethic at an ankh, win life force from the other ethic, and spend it on powers. Off by default.',
        type: 'boolean',
        default: false,
      },
    });

    // ---- who follows what ---------------------------------------------------------

    const factionOf = (who: Being | number): string | undefined =>
      use<Factions2>('factions')?.factionOf(who);
    const serialOf = (who: Being | number): number => (typeof who === 'number' ? who : who.serial);
    /** Who may follow an ethic: the right faction, and for a Hero no murderer. */
    function eligible(who: Being | number, ethic: EthicKey): boolean {
      const faction = factionOf(who);
      if (!faction || !ETHICS[ethic].factions.includes(faction)) return false;
      if (ethic === 'hero' && typeof who !== 'number' && who.murderer) return false;
      return true;
    }
    /** A follower: one who is no longer eligible loses their ethic. */
    function followerOf(who: Being | number): Follower | undefined {
      const kept = store.get<Follower>(`player:${serialOf(who)}`);
      if (!kept) return undefined;
      // Without the factions (not loaded, or failed to load) nobody's eligibility can be known: what
      // is kept is left as it is, not taken away.
      if (!use<Factions2>('factions')) return kept;
      if (typeof who !== 'number' && !eligible(who, kept.ethic)) {
        leave(who, 'no longer eligible');
        return undefined;
      }
      return kept;
    }
    /** Whose ethic a creature has, through its master. */
    const ethicOf = (who: Being): EthicKey | undefined => {
      if (who.isPlayer) return followerOf(who)?.ethic;
      const master = who.masterSerial !== undefined ? shard.being(who.masterSerial) : undefined;
      return master?.isPlayer ? followerOf(master)?.ethic : undefined;
    };
    const keep = (serial: number, follower: Follower): void =>
      store.set(`player:${serial}`, follower);
    const shielded = (follower: Follower | undefined): boolean =>
      follower?.shield !== undefined && Date.now() < follower.shield + SHIELD_MS;

    function join(who: Being, ethic: EthicKey): void {
      keep(who.serial, { ethic, power: 5, history: 5 });
      who.effect(0x373a, { speed: 10, duration: 30 });
      who.sound(0x209);
      who.showAfresh();
      shard.emit('joined', { serial: who.serial, name: who.name, ethic });
    }

    function leave(who: Being | number, why: string): void {
      const serial = serialOf(who);
      const kept = store.get<Follower>(`player:${serial}`);
      if (!kept) return;
      store.delete(`player:${serial}`);
      if (typeof who !== 'number') who.showAfresh();
      shard.emit('left', { serial, name: shard.nameOf(serial) ?? '', ethic: kept.ethic, why });
    }

    function addPower(who: Being, follower: Follower, amount: number, why: string): void {
      keep(who.serial, {
        ...follower,
        power: follower.power + amount,
        history: follower.history + Math.max(0, amount),
      });
      if (amount !== 0)
        shard.emit('power', {
          serial: who.serial,
          name: who.name,
          ethic: follower.ethic,
          change: amount,
          power: follower.power + amount,
          why,
        });
    }

    // ---- joining, and the powers, by speech -------------------------------------------

    const said = (text: string, phrase: string): boolean =>
      text.trim().toLowerCase() === phrase.toLowerCase();

    onSpeech((speaker, text) => {
      if (!mine.enabled || !speaker.isPlayer || speaker.dead) return;
      const follower = followerOf(speaker);
      if (!follower) {
        for (const ethic of Object.values(ETHICS)) {
          if (!eligible(speaker, ethic.key) || !said(text, ethic.join)) continue;
          if (!engine.thingsNear(speaker, 2).some((thing) => ANKHS.has(thing.graphic))) continue;
          return join(speaker, ethic.key);
        }
        return;
      }
      const power = POWERS[follower.ethic].find((p) => said(text, p.phrase));
      if (!power) return;
      // Alive, and life force enough.
      if (follower.power < power.cost)
        return speaker.tell('You lack the power to invoke this ability.');
      invoke(speaker, follower, power);
    });

    /** A power done: its cost is paid. */
    function paid(who: Being, cost: number): void {
      const now = followerOf(who);
      if (now) keep(who.serial, { ...now, power: now.power - cost });
    }
    /** Alive, and life force enough, checked again at the end of a cursor. */
    const stillAble = (who: Being, cost: number): boolean => {
      const now = followerOf(who);
      if (!now || who.dead) return false;
      if (now.power < cost) {
        who.tell('You lack the power to invoke this ability.');
        return false;
      }
      return true;
    };

    function invoke(
      who: Being,
      follower: Follower,
      power: (typeof POWERS)[EthicKey][number],
    ): void {
      const ethic = ETHICS[follower.ethic];
      switch (power.key) {
        case 'sense':
          return sense(who, follower, power.cost);
        case 'item':
          who.tell('Which item do you wish to imbue?');
          return who.pickThen((picked) => imbue(who, picked?.thing, power.cost));
        case 'familiar':
          return summon(
            who,
            'familiar',
            ethic.familiar,
            power.cost,
            `You already have ${follower.ethic === 'hero' ? 'a holy' : 'an unholy'} familiar.`,
          );
        case 'steed':
          return summon(
            who,
            'steed',
            ethic.steed,
            power.cost,
            `You already have ${follower.ethic === 'hero' ? 'a holy' : 'an unholy'} steed.`,
          );
        case 'bless':
          who.tell(
            follower.ethic === 'hero'
              ? 'Where do you wish to bless?'
              : 'Where do you wish to blight?',
          );
          return who.pickThen(
            (picked) => {
              const spot =
                picked?.spot ??
                (picked?.being
                  ? {
                      map: picked.being.map,
                      x: picked.being.x,
                      y: picked.being.y,
                      z: picked.being.z,
                    }
                  : undefined);
              if (spot) area(who, follower.ethic, spot, power.cost);
            },
            undefined,
            { ground: true },
          );
        case 'shield': {
          const word = follower.ethic === 'hero' ? 'a holy' : 'an unholy';
          if (shielded(follower))
            return who.tell(`You are already under the protection of ${word} shield.`);
          keep(who.serial, { ...follower, shield: Date.now() });
          who.tell(`You are now under the protection of ${word} shield.`);
          return paid(who, power.cost);
        }
        // Holy and Vile Blade, Holy and Unholy Word: named, and they do nothing (nor cost anything).
        case 'blade':
        case 'word':
          return;
      }
    }

    /** Holy Sense and Unholy Sense. */
    function sense(who: Being, follower: Follower, cost: number): void {
      const opposed = ETHICS[follower.ethic].opposition;
      let count = 0;
      let primary: { who: Being; power: number } | undefined;
      for (const key of store.keys()) {
        if (!key.startsWith('player:')) continue;
        const other = shard.being(Number(key.slice(7)));
        const them = other && store.get<Follower>(key);
        if (
          !other ||
          !them ||
          them.ethic !== opposed ||
          other.map !== who.map ||
          other.dead ||
          !other.connected
        )
          continue;
        if (who.distanceTo(other) > Math.max(18, 18 + follower.power - them.power)) continue;
        if (!primary || them.power > primary.power) primary = { who: other, power: them.power };
        count++;
      }
      let text = `You sense ${count === 0 ? 'no' : count} ${count === 1 ? 'enemy' : 'enemies'}`;
      text += primary ? `, and a strong presense to the ${directionTo(who, primary.who)}.` : '.';
      who.tell(text);
      paid(who, cost);
    }

    /** Mobile.GetDirectionTo, in words. */
    function directionTo(from: Spot, to: Spot): string {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const ax = Math.abs(dx) * 11;
      const ay = Math.abs(dy) * 11;
      const ex = Math.abs(dx) * 5 >= ay; // mostly east or west
      const ey = Math.abs(dy) * 5 >= ax;
      if (ey && !ex) return dy < 0 ? 'north' : 'south';
      if (ex && !ey) return dx < 0 ? 'west' : 'east';
      if (dx < 0) return dy < 0 ? 'north-west' : 'south-west';
      return dy < 0 ? 'north-east' : 'south-east';
    }

    /** Holy Item and Unholy Item. */
    function imbue(who: Being, thing: Thing | undefined, cost: number): void {
      const follower = followerOf(who);
      if (!follower) return;
      if (!thing) return who.tell('You may not imbue that.');
      const worn = who.worn().find((one) => one.thing.serial === thing.serial);
      if (!worn) return who.tell('You may only imbue items you are wearing.');
      if (imbuedRaw(thing) !== undefined) return who.tell('That has already beem imbued.');
      const arms = engine.armsGraphics();
      const isArms =
        arms.weapons.includes(thing.graphic) ||
        arms.ranged.includes(thing.graphic) ||
        arms.armour.includes(thing.graphic) ||
        arms.shields.includes(thing.graphic);
      const isBook = SPELLBOOKS.has(thing.graphic);
      const isClothing =
        !NOT_IMBUABLE_LAYERS.has(worn.layer) &&
        worn.layer !== 1 &&
        worn.layer !== 2 &&
        worn.layer !== 10;
      if (!(isArms || isBook || isClothing) || thing.named)
        return who.tell('You may not imbue that.');
      if (!stillAble(who, cost)) return;
      thing.setHue(ETHICS[follower.ethic].hue);
      thing.set('ethic', follower.ethic);
      who.effect(0x375a, { speed: 10, duration: 20 });
      who.sound(0x209);
      paid(who, cost);
    }

    /** What a thing was imbued with, if it still has the ethic's colour (it is forgotten otherwise). */
    const imbuedRaw = (thing: Thing): EthicKey | undefined => {
      const ethic = thing.data['ethic'];
      return ethic === 'hero' || ethic === 'evil' ? ethic : undefined;
    };
    function imbued(thing: Thing): EthicKey | undefined {
      const ethic = imbuedRaw(thing);
      if (!ethic) return undefined;
      if (thing.hue !== ETHICS[ethic].hue) {
        thing.set('ethic', undefined);
        return undefined;
      }
      return ethic;
    }

    /** Summon Familiar and Holy or Unholy Steed: one at a time, for an hour. */
    function summon(
      who: Being,
      slot: 'familiar' | 'steed',
      kind: string,
      cost: number,
      already: string,
    ): void {
      const follower = followerOf(who);
      const pets = use<Pets>('pets');
      if (!follower || !pets) return;
      const have = follower[slot] !== undefined ? shard.being(follower[slot]!) : undefined;
      if (have && !have.dead) return who.tell(already);
      if (pets.summonProblem(who, kind)) return who.tellCliloc(1049645); // You have too many followers to summon that creature.
      const made = pets.summon(who, kind, SUMMON_SECONDS);
      if (!made) return;
      made.sound(0x217);
      keep(who.serial, { ...followerOf(who)!, [slot]: made.serial });
      paid(who, cost);
    }

    /** Bless and Blight: around the speaker, within six tiles. */
    function area(who: Being, ethic: EthicKey, spot: Spot, cost: number): void {
      if (!stillAble(who, cost)) return;
      const blessing = ethic === 'hero';
      const kind = blessing ? 'buff' : 'curse';
      let worked = false;
      for (const one of [who, ...who.nearby(6)]) {
        if (one.dead) continue;
        const harmable =
          !one.is(who) &&
          !one.invulnerable &&
          engine.forbidden('harm', who, one) === undefined &&
          !allied(who, one);
        // Bless: oneself and those not to be harmed; Blight: those who may be.
        if (blessing ? harmable : !harmable || one.is(who)) continue;
        if ((['str', 'dex', 'int'] as const).some((stat) => one.statMod(stat, kind) !== 0))
          continue;
        if (blessing) engine.helped(who, one);
        else engine.harmed(who, one);
        for (const stat of ['str', 'dex', 'int'] as const)
          one.setStatMod(stat, kind, blessing ? 10 : -10);
        after(BLESS_SECONDS, () => {
          const still = shard.being(one.serial);
          if (still)
            for (const stat of ['str', 'dex', 'int'] as const)
              if (still.statMod(stat, kind) === (blessing ? 10 : -10))
                still.setStatMod(stat, kind, 0);
        });
        one.effect(blessing ? 0x373a : 0x374a, { speed: 10, duration: 15 });
        one.sound(blessing ? 0x1ea : 0x1fb);
        worked = true;
      }
      if (!worked) {
        who.effect(0x3735, { speed: 6, duration: 30 });
        who.sound(0x5c);
        return;
      }
      engine.soundAt(spot, blessing ? 0x299 : 0x1fb);
      who.tell(blessing ? 'You consecrate the area.' : 'You curse the area.');
      paid(who, cost);
    }

    /** Those an area power spares: one's party, one's guild and its allies, and one's own pets. */
    function allied(who: Being, other: Being): boolean {
      if (other.masterSerial === who.serial) return true;
      if (other.isPlayer && use<Parties>('parties')?.together(who, other.serial)) return true;
      return other.isPlayer && use<Guilds>('guilds')?.relation(who, other) === 'ally';
    }

    // ---- shields, the creatures that side with an ethic, and steeds -----------------------

    forbid('harm', (by, target) => {
      if (!mine.enabled || by.isPlayer || by.masterSerial !== undefined) return undefined;
      const owner = target.isPlayer
        ? target
        : target.masterSerial !== undefined
          ? shard.being(target.masterSerial)
          : undefined;
      const follower = owner?.isPlayer ? followerOf(owner) : undefined;
      if (!follower || !shielded(follower)) return undefined;
      // A shielded follower is no enemy to a creature of no ethic, or of their own.
      const side = ALLEGIANCE[by.kind];
      return side === undefined || side === follower.ethic ? 'They are shielded.' : undefined;
    });

    // A shielded follower who strikes a creature that was no enemy loses the shield.
    onHarm((attacker, target) => {
      if (!mine.enabled || target.isPlayer) return;
      const owner = attacker.isPlayer
        ? attacker
        : attacker.masterSerial !== undefined
          ? shard.being(attacker.masterSerial)
          : undefined;
      const follower = owner?.isPlayer ? followerOf(owner) : undefined;
      if (!owner || !follower || !shielded(follower)) return;
      const side = ALLEGIANCE[target.kind];
      if (side === undefined || side === follower.ethic)
        keep(owner.serial, { ...follower, shield: undefined } as Follower);
    });

    // The creatures that side with an ethic go for the other's followers on Felucca, even those that fight only when attacked.
    every(2, () => {
      if (!mine.enabled) return;
      for (const key of store.keys()) {
        if (!key.startsWith('player:')) continue;
        const who = shard.being(Number(key.slice(7)));
        const follower = who && store.get<Follower>(key);
        if (!who || !follower || who.map !== FACET || who.dead || who.hidden || !who.connected)
          continue;
        for (const one of who.nearby(10)) {
          const side = ALLEGIANCE[one.kind];
          if (
            one.isPlayer ||
            side === undefined ||
            side === follower.ethic ||
            one.fighting ||
            one.dead ||
            one.masterSerial !== undefined
          )
            continue;
          if (engine.forbidden('harm', one, who) !== undefined || !one.lineTo(who)) continue;
          (one as Creature).attack(who);
        }
      }
    });

    // A steed of an ethic is ridden only by its followers.
    onUseBeing((by, target) => {
      const side =
        target.kind === ETHICS.hero.steed
          ? 'hero'
          : target.kind === ETHICS.evil.steed
            ? 'evil'
            : undefined;
      if (!side || !by.isPlayer) return undefined;
      if (ethicOf(by) !== side) {
        by.tell('You may not ride this steed.');
        return true;
      }
      return undefined;
    });

    // ---- imbued things: worn, and handed over, only by their ethic's followers ----------------

    forbid('equip', (by, thing) => {
      const ethic = imbued(thing);
      if (!ethic || ethicOf(by) === ethic || by.isStaff) return undefined;
      return ethic === 'hero'
        ? 'Only heros may wear this item.'
        : 'Only the evil may wear this item.';
    });
    forbid('trade', (by, offer) => {
      const ethic = offer.thing && imbued(offer.thing);
      if (!ethic || ethicOf(offer.to) === ethic) return undefined;
      return ethic === 'hero'
        ? 'Only heros may receive this item.'
        : 'Only the evil may receive this item.';
    });
    /** PlayerMobile's ValidateEquipment: what another ethic's follower may not wear goes into the pack. */
    function validate(who: Being): void {
      if (!mine.enabled || !who.isPlayer || who.isStaff) return;
      const pack = who.pack;
      if (!pack) return;
      const ethic = ethicOf(who);
      for (const { thing } of who.worn()) {
        const of = imbued(thing);
        if (of && of !== ethic) thing.putIn(pack);
      }
    }
    onLogin(validate);
    onGearChange(validate);

    // ---- life force from kills --------------------------------------------------------------

    /** A player killed for faction kill points: a fifth of the victim's, at least one, to a hundred at most. */
    function factionKill(killer: Being, victim: Being): boolean {
      if (!mine.enabled) return false;
      const k = followerOf(killer);
      const v = followerOf(victim);
      if (!k || !v || v.power <= 0) return false;
      let transfer = Math.max(1, Math.floor(v.power / 5));
      if (transfer > 100 - k.power) transfer = 100 - k.power;
      if (transfer <= 0) return false;
      keep(victim.serial, { ...v, power: v.power - Math.floor((transfer + 1) / 2) });
      addPower(killer, k, transfer, `killed ${victim.name}`);
      return true;
    }

    // A creature that sides with the other ethic, killed on Felucca: one more life force, the likelier the less one has.
    onDeath((victim, by) => {
      if (!mine.enabled || victim.isPlayer || victim.map !== FACET || victim.noKillAwards) return;
      const side = ALLEGIANCE[victim.kind];
      const killer = by?.master ?? by;
      if (!side || !killer?.isPlayer) return;
      const follower = followerOf(killer);
      if (!follower || follower.ethic === side || !factionOf(killer)) return;
      if (100 - follower.power > Math.floor(Math.random() * 100))
        addPower(killer, follower, 1, `killed ${victim.name}`);
    });

    // ---- names --------------------------------------------------------------------------------

    nameAs((who) => {
      if (who.isPlayer) {
        const follower = store.get<Follower>(`player:${who.serial}`);
        return follower ? { after: ETHICS[follower.ethic].adjunct } : undefined;
      }
      const side = [ETHICS.hero, ETHICS.evil].find(
        (e) => e.steed === who.kind || e.familiar === who.kind,
      );
      return side ? { after: side.adjunct } : undefined;
    });

    provide('ethics', {
      enabled: () => mine.enabled,
      of(who: Being | number) {
        const kept =
          typeof who === 'number' ? store.get<Follower>(`player:${who}`) : followerOf(who);
        return kept ? { ...kept, shielded: shielded(kept) } : undefined;
      },
      set(
        who: Being | number,
        ethic: EthicKey | null,
        numbers: { power?: number; history?: number } = {},
      ) {
        const serial = serialOf(who);
        if (ethic === null) {
          if (!store.get<Follower>(`player:${serial}`)) return 'They follow no ethic.';
          leave(who, 'taken away by staff');
          return undefined;
        }
        if (!eligible(who, ethic))
          return ethic === 'hero'
            ? 'Only a member of the True Britannians or the Council of Mages who is no murderer may be a Hero.'
            : 'Only a member of Minax or the Shadowlords may be Evil.';
        const kept = store.get<Follower>(`player:${serial}`);
        const next: Follower =
          kept && kept.ethic === ethic ? { ...kept } : { ethic, power: 5, history: 5 };
        if (numbers.power !== undefined)
          next.power = Math.max(0, Math.min(100, Math.round(numbers.power)));
        if (numbers.history !== undefined) next.history = Math.max(0, Math.round(numbers.history));
        keep(serial, next);
        if (!kept || kept.ethic !== ethic)
          shard.emit('joined', { serial, name: shard.nameOf(serial) ?? '', ethic, by: 'staff' });
        if (typeof who !== 'number') who.showAfresh();
        else shard.being(serial)?.showAfresh();
        return undefined;
      },
      factionKill,
      imbued,
    } satisfies Ethics);
  },
  'Ethics (switched off unless staff open them): the Heroes and the Evil, their life force and powers.',
);
