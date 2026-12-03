import { system, type Being, type Thing } from '@uojs/server/scripting';
import {
  PROPERTIES,
  PROPERTY,
  SKILL_BONUSES,
  SKILL_BONUS_MOST,
  gearOf,
  inEra,
  laidOf,
  KEPT_AT_ZERO,
  propertiesOf,
  propertyOf,
  skillBonusesOf,
} from './_properties.ts';
import { SLAYERS } from './_slayers.ts';

/** From Endless Journey, the seconds a skill raised by a thing put on in a fight with players waits (Publish 108). */
const PVP_SKILL_DELAY = 15;

/** Whose a later expansion's property is, in words for staff. */
const LATER_ERA = {
  ml: "Mondain's Legacy's",
  sa: "Stygian Abyss's",
  hs: "High Seas'",
  tol: "Time of Legends'",
  ej: "Endless Journey's",
} as const;

/** The resistances a thing may add to, and the most staff may give one thing of each (armour's own is its kind's, and this is on top). */
const RESIST_KINDS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
const RESIST_MOST = 30;

/**
 * Item properties that change the body itself, from Age of Shadows on: bonuses
 * to strength, dexterity and intelligence, to the most hit points, stamina and
 * mana, to skills, a Mage Weapon's lowered Magery, and seeing in the dark. From
 * Mondain's Legacy on what is worn adds at most 25 to a player's hit points, and
 * an elf's race gives them twenty mana more and sight in the dark, which are
 * put on here with what they wear. Put
 * on whenever what someone wears changes, and as they enter the game. From
 * Endless Journey a skill raised by something put on in a fight with other
 * players rises fifteen seconds later (Publish 108). What the
 * properties are, and how a total is reckoned, is in _properties.ts; the
 * rules of a fight and of Magery read the rest themselves.
 *
 * Staff give an item properties with [magic in the game, or from the panel
 * and the API (POST /v1/items/properties), both through what this system
 * offers as "item-properties".
 */
export default system(
  'item-properties',
  ({ engine, shard, onLogin, onLogout, onGearChange, onDeath, command, provide, use }) => {
    /** The skills each being has had raised by what they wear, and by how much now, so a skill no longer raised can be let go. */
    const raised = new Map<number, Map<string, number>>();
    /** From Endless Journey: until when (the game's seconds) a player's skill raised by a thing put on in a fight with players is held back, by person and skill. */
    const heldBack = new Map<number, Map<string, number>>();
    const ml = (): boolean => engine.era.atLeast('ml');

    /** Whether someone is in a fight with another player: a quarrel either way with one, as the law keeps them. */
    const fightingPlayers = (who: Being): boolean =>
      [...who.quarrels.aggressors.keys(), ...who.quarrels.aggressed.keys()].some(
        (serial) => shard.being(serial)?.isPlayer === true,
      );

    /**
     * Puts on what someone's gear does to the body. `equipped` for a change of
     * what they wear: from Endless Journey (Publish 108: "While players are in
     * combat with other players equipping +skill items will have a 15-second
     * delay to increasing skill") a skill raised by something put on in a
     * fight with players rises only fifteen seconds on.
     */
    function apply(who: Being, equipped = false): void {
      if (who.gone) return;
      // Stats and vitals are worked out again only when what is worn changes them.
      let changed = false;
      for (const [stat, key] of [
        ['str', 'strBonus'],
        ['dex', 'dexBonus'],
        ['int', 'intBonus'],
      ] as const) {
        const bonus = propertyOf(who, key);
        if (who.statMod(stat, 'items') === bonus) continue;
        who.setStatMod(stat, 'items', bonus);
        changed = true;
      }
      for (const [vital, key] of [
        ['hits', 'hitsBonus'],
        ['stam', 'stamBonus'],
        ['mana', 'manaBonus'],
      ] as const) {
        let bonus = propertyOf(who, key);
        if (ml() && who.isPlayer) {
          // From Mondain's Legacy on, what is worn adds at most 25 hit points to a player's most,
          // and an elf has twenty more mana than their intelligence gives.
          if (vital === 'hits') bonus = Math.min(25, bonus);
          if (vital === 'mana' && who.race === 'elf') bonus += 20;
        }
        // A bard's Invigorate adds hit points beyond what is worn, and beyond its cap (game/skills/masteries.ts).
        if (vital === 'hits') bonus += laidOf(who, 'masteryHits');
        if (who.vitalMod(vital) === bonus) continue;
        who.setVitalMod(vital, bonus);
        changed = true;
      }

      const skills = new Map<string, number>();
      // From Endless Journey a player under a bard's Discordance has nothing from their things added to their skills (game/skills/barding.ts).
      const silenced =
        use<{ silencesGear(who: Being): boolean }>('barding')?.silencesGear(who) === true;
      if (!silenced)
        for (const thing of gearOf(who))
          for (const [skill, amount] of Object.entries(skillBonusesOf(thing)))
            skills.set(skill, (skills.get(skill) ?? 0) + amount);
      // A Mage Weapon in hand lowers Magery by its own amount.
      const mage = who.weapon.thing
        ? Number(
            (who.weapon.thing.data['properties'] as Record<string, unknown> | undefined)?.[
              'mageWeapon'
            ] ?? 0,
          )
        : 0;
      if (mage > 0) skills.set('Magery', (skills.get('Magery') ?? 0) - mage);
      const before = raised.get(who.serial) ?? new Map<string, number>();
      const held = heldBack.get(who.serial) ?? new Map<string, number>();
      const now = engine.now();
      const pvp = engine.era.atLeast('ej') && who.isPlayer && fightingPlayers(who);
      for (const [skill, amount] of [...skills]) {
        const had = before.get(skill) ?? 0;
        if (!pvp || amount <= had) {
          held.delete(skill);
          continue;
        }
        const until = held.get(skill);
        if (until === undefined && !equipped) continue;
        if (until !== undefined && now >= until) {
          held.delete(skill);
          continue;
        }
        if (until === undefined) {
          held.set(skill, now + PVP_SKILL_DELAY);
          engine.later(PVP_SKILL_DELAY, () => apply(who));
        }
        // Held back for now at what it was.
        if (had === 0) skills.delete(skill);
        else skills.set(skill, had);
      }
      if (held.size > 0) heldBack.set(who.serial, held);
      else heldBack.delete(who.serial);
      for (const skill of before.keys())
        if (!skills.has(skill)) who.setSkillMod(`items:${skill}`, skill, undefined);
      for (const [skill, amount] of skills) who.setSkillMod(`items:${skill}`, skill, amount);
      // Kept only for whoever has a skill raised, so that the many who have none hold nothing here.
      if (skills.size > 0) raised.set(who.serial, skills);
      else raised.delete(who.serial);

      // From Mondain's Legacy on an elf sees in the dark as if they wore Night Sight.
      who.setNightSightWorn(
        propertyOf(who, 'nightSight') > 0 || (ml() && who.isPlayer && who.race === 'elf'),
      );
      if (changed) who.recomputeStats();
      // Luck, and what the rules read, show on the status bar.
      else who.refreshStatus();
    }

    onLogin((who) => apply(who));
    // What was kept of someone who has left is let go: it is worked out again as they come back.
    onLogout((who) => {
      raised.delete(who.serial);
      heldBack.delete(who.serial);
    });
    onGearChange((who) => apply(who, true));
    // A creature that dies leaves its gear with its body: what its gear raised is let go, and what was kept of it, so that nothing is held for the many that never come back (one that does, a bonded pet, is worked out again as its gear changes).
    onDeath((victim) => {
      if (victim.isPlayer) return;
      for (const skill of raised.get(victim.serial)?.keys() ?? [])
        victim.setSkillMod(`items:${skill}`, skill, undefined);
      raised.delete(victim.serial);
      heldBack.delete(victim.serial);
    });

    /** Whether a property is of the world's era. */
    const current = (info: (typeof PROPERTIES)[number]): boolean =>
      inEra(info, (era) => engine.era.atLeast(era));
    /** A property by its key or its name, any case and spacing. */
    const squash = (text: string): string => text.toLowerCase().replace(/[^a-z]/g, '');
    const findProperty = (said: string) =>
      PROPERTIES.find(
        (info) => squash(info.key) === squash(said) || squash(info.name) === squash(said),
      );
    const findSkill = (said: string): string | undefined =>
      engine.skillNames().find((name) => squash(name) === squash(said));
    /** A resistance by its name, with or without "resist" after it. */
    const findResist = (said: string): string | undefined =>
      RESIST_KINDS.find(
        (kind) =>
          squash(said) === kind ||
          squash(said) === `${kind}resist` ||
          squash(said) === `${kind}resistance`,
      );

    /**
     * Changes what a thing has: each property, skill and resistance to its new
     * amount, 0 taking it off; for a weapon its slayer (by name, or "none")
     * and the share of its harm of each kind; the rest stay. A problem, said
     * in words, and nothing changed, if any of it will not do.
     */
    function change(
      thing: Thing,
      properties: Readonly<Record<string, number>> = {},
      skills: Readonly<Record<string, number>> = {},
      resists: Readonly<Record<string, number>> = {},
      weapon: { readonly slayer?: string; readonly damage?: Readonly<Record<string, number>> } = {},
    ): string | undefined {
      if (!thing.arms && !gearLike(thing))
        return 'Only something that is worn or wielded can have properties: a weapon, armour, a shield, a jewel or clothing.';
      // A spellbook may be a slayer too: from Samurai Empire on its slayer has its say on the spells cast with it in hand (game/magic/magic-rules-aos.ts).
      const book = [0x0efa, 0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50].includes(thing.graphic);
      if (
        (weapon.damage !== undefined && !thing.arms?.weapon) ||
        (weapon.slayer !== undefined && !thing.arms?.weapon && !book)
      )
        return 'Only a weapon (or, for a slayer, a spellbook) is a slayer, or deals harm of other kinds.';
      const slayer = weapon.slayer === undefined ? undefined : weapon.slayer.trim().toLowerCase();
      if (slayer !== undefined && slayer !== 'none' && !SLAYERS.has(slayer))
        return `There is no slayer called "${weapon.slayer}": ${[...SLAYERS.keys()].join(', ')}.`;
      const kinds = {
        ...((thing.data['damageKinds'] as Record<string, number> | undefined) ?? {}),
      };
      for (const [said, amount] of Object.entries(weapon.damage ?? {})) {
        const kind = findResist(said);
        if (!kind || kind === 'physical')
          return `A weapon deals harm of fire, cold, poison or energy besides physical: not "${said}".`;
        if (!Number.isInteger(amount) || amount < 0 || amount > 100)
          return 'A share of harm must be a whole number from 0 to 100.';
        if (amount === 0) delete kinds[kind];
        else kinds[kind] = amount;
      }
      if (Object.values(kinds).reduce((sum, n) => sum + n, 0) > 100)
        return 'Its kinds of harm come to more than a hundred per cent.';
      const own = { ...propertiesOf(thing) };
      for (const [said, amount] of Object.entries(properties)) {
        const info = PROPERTY.get(said) ?? findProperty(said);
        if (!info) return `There is no property called "${said}".`;
        // A later expansion's property is not to be had before it (taking one off always is).
        if ((amount !== 0 || KEPT_AT_ZERO.has(info.key)) && amount >= 0 && !current(info))
          return `${info.name} is ${LATER_ERA[info.since ?? 'ml']}, a later era than the world's.`;
        if (!Number.isInteger(amount) || amount < info.least || amount > info.most)
          return `${info.name} must be a whole number from ${info.least} to ${info.most}${info.flag ? ' (1 for on, 0 for off)' : ''}.`;
        // Mage Weapon is there at 0 (-0 Skill): -1 takes it off.
        if (KEPT_AT_ZERO.has(info.key) ? amount < 0 : amount === 0) delete own[info.key];
        else own[info.key] = amount;
      }
      const raised = { ...skillBonusesOf(thing) };
      for (const [said, amount] of Object.entries(skills)) {
        const skill = findSkill(said);
        if (!skill) return `There is no skill called "${said}".`;
        if (!Number.isInteger(amount) || amount < 0 || amount > SKILL_BONUS_MOST)
          return `A skill bonus must be a whole number from 0 to ${SKILL_BONUS_MOST}.`;
        if (amount === 0) delete raised[skill];
        else raised[skill] = amount;
      }
      if (Object.keys(raised).length > SKILL_BONUSES)
        return `One thing raises at most ${SKILL_BONUSES} skills.`;
      const kept = thing.data['resists'];
      const added: Record<string, number> =
        kept && typeof kept === 'object' ? { ...(kept as Record<string, number>) } : {};
      for (const [said, amount] of Object.entries(resists)) {
        const kind = findResist(said);
        if (!kind)
          return `There is no resistance called "${said}": physical, fire, cold, poison or energy.`;
        if (!Number.isInteger(amount) || amount < -RESIST_MOST || amount > RESIST_MOST)
          return `A resistance it adds must be a whole number from ${-RESIST_MOST} to ${RESIST_MOST}.`;
        if (amount === 0) delete added[kind];
        else added[kind] = amount;
      }
      thing.set('resists', Object.keys(added).length > 0 ? added : undefined);
      if (slayer !== undefined) thing.set('slayer', slayer === 'none' ? undefined : slayer);
      if (weapon.damage !== undefined)
        thing.set('damageKinds', Object.keys(kinds).length > 0 ? kinds : undefined);
      thing.set('properties', Object.keys(own).length > 0 ? own : undefined);
      thing.set('skillBonuses', Object.keys(raised).length > 0 ? raised : undefined);
      return undefined;
    }

    /** Worn things that are not arms: jewels and clothing, by the layers they go on. */
    const gearLike = (thing: Thing): boolean => thing.wornOn !== undefined;

    /** What a thing has, in words: "Hit Chance Increase 10, Spell Channeling, Magery +5". */
    function describe(thing: Thing): string {
      const own = propertiesOf(thing);
      const words = PROPERTIES.filter((info) => own[info.key] !== undefined).map((info) =>
        info.flag ? info.name : `${info.name} ${own[info.key]}`,
      );
      for (const [skill, amount] of Object.entries(skillBonusesOf(thing)))
        words.push(`${skill} +${amount}`);
      const slayer = thing.data['slayer'];
      if (typeof slayer === 'string') words.push(`${slayer} slayer`);
      const kinds = thing.data['damageKinds'];
      if (kinds && typeof kinds === 'object')
        for (const [kind, share] of Object.entries(kinds as Record<string, number>))
          words.push(`${share}% ${kind} damage`);
      const added = thing.data['resists'];
      if (!thing.arms?.armour && added && typeof added === 'object') {
        for (const kind of RESIST_KINDS) {
          const amount = (added as Record<string, unknown>)[kind];
          if (typeof amount === 'number' && amount !== 0) words.push(`${kind} resist ${amount}`);
        }
      }
      return words.join(', ');
    }

    provide('item-properties', {
      /** Every property there is, for those who set them, and how many skills a thing may raise and by how much. */
      list: () => ({
        properties: PROPERTIES.filter(current).map(
          ({ key, name, about, least, most, flag, since }) => ({
            key,
            name,
            about,
            least,
            most,
            flag: flag === true,
            ...(since ? { since } : {}),
          }),
        ),
        skills: { count: SKILL_BONUSES, most: SKILL_BONUS_MOST, names: engine.skillNames() },
        resists: { kinds: RESIST_KINDS, most: RESIST_MOST },
        slayers: [...SLAYERS.keys()],
        damage: ['fire', 'cold', 'poison', 'energy'],
      }),
      change,
      describe,
      /** Puts on again what someone's gear, and what is laid on them (an animal form's hit points), do to the body. */
      refresh: (who: Being) => apply(who),
    });

    command('magic', {
      access: 'gm',
      usage:
        'magic <property, skill or resistance> <amount> | magic slayer <name or none> | magic <fire, cold, poison or energy> damage <share>',
      help: 'gives a weapon, armour or a jewel a property, raises a skill or adds a resistance, makes a weapon a slayer or deal harm of another kind, then asks which thing: "magic hit chance increase 10", "magic Magery 5", "magic fire resist 8", "magic slayer orc slaying", "magic fire damage 30"; 0 or none takes it off',
      async run(by, args) {
        // A slayer, by name.
        if (args[0]?.toLowerCase() === 'slayer' && args.length > 1) {
          const name = args.slice(1).join(' ');
          const picked = await by.pick('Which weapon?');
          if (!picked?.thing) return by.tell('That is not a thing.');
          const problem = change(picked.thing, {}, {}, {}, { slayer: name });
          return by.tell(problem ?? `It has ${describe(picked.thing) || 'no properties'}.`);
        }
        // A share of its harm of another kind.
        if (args.length === 3 && args[1]?.toLowerCase() === 'damage') {
          const share = Number(args[2]);
          const picked = await by.pick('Which weapon?');
          if (!picked?.thing) return by.tell('That is not a thing.');
          const problem = change(picked.thing, {}, {}, {}, { damage: { [args[0] ?? '']: share } });
          return by.tell(problem ?? `It has ${describe(picked.thing) || 'no properties'}.`);
        }
        const amount = Number(args.at(-1));
        const said = args.slice(0, -1).join(' ');
        if (args.length < 2 || !Number.isInteger(amount)) {
          by.tell(
            'Usage: [magic <property, skill or resistance> <amount>. Properties: ' +
              PROPERTIES.filter(current)
                .map((info) => info.name)
                .join(', ') +
              '.',
          );
          return;
        }
        const info = findProperty(said);
        const skill = info ? undefined : findSkill(said);
        const resist = info || skill ? undefined : findResist(said);
        if (!info && !skill && !resist)
          return by.tell(`There is no property, skill or resistance called "${said}".`);
        const picked = await by.pick('Which thing?');
        const thing = picked?.thing;
        if (!thing) return by.tell('That is not a thing.');
        const problem = info
          ? change(thing, { [info.key]: amount })
          : skill
            ? change(thing, {}, { [skill]: amount })
            : change(thing, {}, {}, { [resist ?? '']: amount });
        if (problem) return by.tell(problem);
        const now = describe(thing);
        by.tell(now ? `It has ${now}.` : 'It has no properties.');
      },
    });
    // Whoever is in the game when the scripts are read wears what they wear.
    for (const who of shard.everyone()) apply(who);
  },
  {
    about:
      'What magic items do to whoever wears them, from Age of Shadows on: stat, hit point, stamina, mana and skill bonuses, Mage Weapon, Night Sight.',
    since: 'aos',
    // It asks the necromancy system for its forms as it starts: that must be up first.
    after: ['necromancy'],
  },
);
