import {
  creature,
  type Being,
  type Creature,
  type CreatureScript,
  type Thing,
} from '@uojs/server/scripting';
import { bePerson, clothesToCorpse, hue, oneOf, sayCliloc, wear } from '../_people.ts';

/**
 * The guards of Order and of Chaos: in plate, with a viking sword and their
 * side's shield, a doublet, tunic or sash and, for a woman, a skirt or kilt,
 * all of undyed colours. They fight only whoever attacks them, and hard: a
 * thousand hit points, 120 in their arts.
 *
 * Asked within two paces for an "order shield" or a "chaos shield", the
 * guard of that side hands one to a member of a guild of its side, unless
 * they have one in their pack (in a bag in it too) or in hand already ("Why dost thou ask about
 * virtue guards when thou art one?"); anyone else is told to sign up with
 * such a guild. Their sword and shield are not to be had from their bodies:
 * they cannot be moved. What the shields themselves do is
 * items/order-shield.ts.
 */

interface Guilds {
  guildOf(who: Being): { id: string } | undefined;
  details(id: string): { type: 'standard' | 'order' | 'chaos' } | undefined;
}

/** Each side's shield, by graphic, what it is asked for by, and what the guard says to anyone not of its side. */
const SIDES = {
  order: { shield: 0x1bc4, words: 'order shield', signup: 1007141 }, // Sign up with a guild of order if thou art interested.
  chaos: { shield: 0x1bc3, words: 'chaos shield', signup: 1007140 }, // Sign up with a guild of chaos if thou art interested.
} as const;

/** The type of someone's guild, if they are in one. */
export const guildType = (who: Being): 'standard' | 'order' | 'chaos' | undefined => {
  const guilds = who.engine.service<Guilds>('guilds');
  const id = guilds?.guildOf(who)?.id;
  return id === undefined ? undefined : guilds?.details(id)?.type;
};

function guard(side: keyof typeof SIDES): CreatureScript {
  const { shield, words, signup } = SIDES[side];
  return {
    name: `a guard of ${side}`,
    bodies: [400, 401],
    hits: [1000, 1000],
    damage: [15, 19],
    str: 1000,
    dex: 1000,
    int: 1000,
    stepSeconds: 1.6,
    wrestling: 120,
    tactics: 120,
    anatomy: 120,
    skills: { Swordsmanship: 120, 'Resisting Spells': 120, 'Detecting Hidden': 100 },
    armor: 50,
    aggroRange: 0,
    flees: 0.2,
    fleesByChance: true,
    notoriety: 'innocent',
    gold: [250, 500],
    onSpawn(self: Creature) {
      bePerson(self, 'the guard', { beard: 0.5 });
      wear(self, self.female ? 'femalePlateChest' : 'plateChest');
      wear(self, 'plateArms');
      wear(self, 'plateLegs');
      wear(
        self,
        self.female
          ? oneOf(['doublet', 'bodySash'] as const)
          : oneOf(['doublet', 'tunic', 'bodySash'] as const),
        hue.nondyed(),
      );
      if (self.female) wear(self, oneOf(['skirt', 'kilt'] as const), hue.nondyed());
      wear(self, 'vikingSword').set('keptOnDeath', true);
      wear(self, side === 'order' ? 'orderShield' : 'chaosShield').set('keptOnDeath', true);
    },
    onSpeech(self, speaker, text) {
      if (
        !speaker.isPlayer ||
        speaker.dead ||
        self.distanceTo(speaker) > 2 ||
        !text.toLowerCase().includes(words)
      )
        return;
      if (guildType(speaker) !== side) return sayCliloc(self, signup);
      // Anywhere in the pack, its bags and pouches too, or in hand.
      const within = (box: Thing): boolean =>
        box.contents().some((thing) => thing.graphic === shield || within(thing));
      const has =
        (speaker.pack !== undefined && within(speaker.pack)) ||
        speaker.inHands.some((thing) => thing.graphic === shield);
      if (has) return sayCliloc(self, 1007110); // Why dost thou ask about virtue guards when thou art one?
      if (!speaker.pack?.fits(shield, 1)) return speaker.tellCliloc(502868); // Your backpack is too full.
      sayCliloc(self, 1007101 + Math.floor(Math.random() * 5)); // Hail and well met! (or another greeting)
      sayCliloc(self, 1007139); // I see you are in need of our shield, Here you go.
      const given = speaker.give(side === 'order' ? 'order shield' : 'chaos shield');
      // Blessed before Age of Shadows.
      if (given && !self.engine.era.atLeast('aos')) given.set('blessed', true);
    },
    onDeath(self, _killer, corpse) {
      clothesToCorpse(self, corpse);
    },
  };
}

export default [creature('order guard', guard('order')), creature('chaos guard', guard('chaos'))];
