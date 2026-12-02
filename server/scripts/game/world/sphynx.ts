import { system, type Being, type ResistKind } from '@uojs/server/scripting';
import { Sheet, previews } from '../_ui/index.ts';

/**
 * The Sphynx's fortunes, in Malas, from Age
 * of Shadows on. Asked about the future from the Sphynx's menu (within eight
 * tiles, and not by one whose fortune is already upon them), it offers to
 * read it for 5,000 gold; paid, it tells one of twenty fortunes, each good or
 * ill for a day:
 *
 * - more or less of one kind of resistance (physical, fire, cold, poison or
 *   energy): one to ten more, or one to fifteen less;
 * - luck, ten to fifty more or less, or ten to a hundred more or less;
 * - Enhance Potions, five to twenty-five more or less;
 * - Defense Chance Increase, one to ten more or less;
 * - Mana Regeneration, one to three more or less.
 *
 * The fortune lasts a day of real time, across leaving the game, and then
 * "The effects of the Sphynx have worn off." A fortune of bad luck is told in
 * its own words ("Your dreams of wealth shall vanish like smoke."), not in
 * those of deep wounds. The window says the gold comes from the pack, and so
 * it does: from the bank only if the pack has not enough.
 *
 * Offered as "sphynx".
 */

const PRICE = 5000;
const DAY = 24 * 3600 * 1000;
const RESISTS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];
/** The twenty fortunes: what each changes, by how much at least and at most, and the words for it. */
const FORTUNES: readonly {
  what: ResistKind | 'luck' | 'enhancePotions' | 'defendChance' | 'regenMana';
  range: readonly [number, number];
  cliloc: number;
}[] = [
  { what: 'physical', range: [1, 10], cliloc: 1060886 }, // Your endurance shall protect you from your enemies blows.
  { what: 'physical', range: [-15, -1], cliloc: 1060901 }, // Your wounds in battle shall run deep.
  { what: 'fire', range: [1, 10], cliloc: 1060887 }, // A smile will be upon your lips, as you gaze into the infernos.
  { what: 'fire', range: [-15, -1], cliloc: 1060902 }, // The fires of the abyss shall tear asunder your flesh!
  { what: 'cold', range: [1, 10], cliloc: 1060888 }, // The ice of ages will embrace you, and you will embrace it alike.
  { what: 'cold', range: [-15, -1], cliloc: 1060903 }, // Winter's touch shall be your undoing.
  { what: 'poison', range: [1, 10], cliloc: 1060889 }, // Your blood runs pure and strong.
  { what: 'poison', range: [-15, -1], cliloc: 1060904 }, // Your veins will freeze with poison's chill.
  { what: 'energy', range: [1, 10], cliloc: 1060890 }, // Your flesh shall endure the power of storms.
  { what: 'energy', range: [-15, -1], cliloc: 1060905 }, // The wise will seek to avoid the anger of storms.
  { what: 'luck', range: [10, 50], cliloc: 1060891 }, // Seek riches and they will seek you.
  { what: 'luck', range: [-50, -10], cliloc: 1060906 }, // Your dreams of wealth shall vanish like smoke.
  { what: 'enhancePotions', range: [5, 25], cliloc: 1060892 }, // The power of alchemy shall thrive within you.
  { what: 'enhancePotions', range: [-25, -5], cliloc: 1060907 }, // The strength of alchemy will fail you.
  { what: 'luck', range: [10, 100], cliloc: 1060893 }, // Fate smiles upon you this day.
  { what: 'luck', range: [-100, -10], cliloc: 1060908 }, // Only fools take risks in fate's shadow.
  { what: 'defendChance', range: [1, 10], cliloc: 1060894 }, // A keen mind in battle will help you avoid injury.
  { what: 'defendChance', range: [-10, -1], cliloc: 1060909 }, // Your lack of focus in battle shall be your undoing.
  { what: 'regenMana', range: [1, 3], cliloc: 1060895 }, // The flow of the ether is strong within you.
  { what: 'regenMana', range: [-3, -1], cliloc: 1060910 }, // Your connection with the ether is weak, take heed.
];
const SOURCE = 'sphynx fortune';

/** A fortune as it is kept with the character: what it changes, by how much, and until when (milliseconds since 1970). */
interface Fortune {
  what: (typeof FORTUNES)[number]['what'];
  value: number;
  until: number;
}

export interface Sphynx {
  /** The fortune upon someone, if one is. */
  fortuneOf(who: Being): Fortune | undefined;
  /** Reads someone's fortune: one of the twenty, upon them for a day, told by the Sphynx. */
  tell(who: Being, sphynx: Being): Fortune;
  /** Offers to read someone's fortune for its price. */
  offer(who: Being, sphynx: Being): void;
  menu(viewer: Being, target: Being): { cliloc: number; range: number; run: () => void }[];
}

/**
 * The Sphynx's offer, as the game sends it: the reading's price, a box to
 * tick to pay for it (left unticked, the offer is declined), and OKAY.
 */
export function offerSheet(): Sheet<'answer'> {
  return new Sheet<'answer'>({ width: 395, height: 217, frame: 0 })
    .panel(0, 0, 395, 217, 0xe10)
    .html(
      30,
      20,
      340,
      40,
      'Interested in your fortune, are you?  The ancient Sphynx can read the future for you - for a price of course...',
    )
    .text(90, 70, '5000', 0x66d)
    .text(140, 70, 'gold coins')
    .html(
      30,
      105,
      340,
      40,
      'Do you accept this offer?  The funds will be withdrawn from your backpack.',
    )
    .check(30, 140, 'pay')
    .text(65, 145, 'Pay for the reading.')
    .text(65, 178, 'No thanks. I decide my own destiny!')
    .button(290, 175, 'answer', [0xf7, 0xf8]);
}

previews(
  'sphynx',
  { 'the offer': () => offerSheet() },
  {
    description: 'The Sphynx of Malas, from Age of Shadows: a fortune read for 5,000 gold.',
    file: import.meta.url,
  },
);

export default system(
  'sphynx',
  ({ engine, shard, provide, use, every, onLogin }) => {
    const fortuneOf = (who: Being): Fortune | undefined => {
      const kept = who.saved['sphynxFortune'] as Fortune | undefined;
      return kept && kept.until > Date.now() ? kept : undefined;
    };

    /** Lays the fortune on them for now, as a ward or a spell lays what it does. */
    function lay(who: Being, fortune: Fortune): void {
      if (RESISTS.includes(fortune.what as ResistKind))
        who.setResistMod(SOURCE, { [fortune.what]: fortune.value });
      else who.data[`laid ${SOURCE}`] = { [fortune.what]: fortune.value };
      who.refreshStatus();
    }

    function lift(who: Being): void {
      who.setResistMod(SOURCE, undefined);
      delete who.data[`laid ${SOURCE}`];
      who.refreshStatus();
    }

    function tell(who: Being, sphynx: Being): Fortune {
      const pick = FORTUNES[Math.floor(Math.random() * FORTUNES.length)]!;
      const [low, high] = pick.range;
      const fortune: Fortune = {
        what: pick.what,
        value: low + Math.floor(Math.random() * (high - low + 1)),
        until: Date.now() + DAY,
      };
      who.save('sphynxFortune', fortune);
      lay(who, fortune);
      who.tellCliloc(pick.cliloc, sphynx);
      engine.announce('sphynx.fortune', {
        who: engine.describe(who),
        what: fortune.what,
        value: fortune.value,
      });
      return fortune;
    }

    /** Takes the price from the pack, or from the bank where the pack has not enough. */
    const pay = (who: Being): boolean =>
      who.pay(PRICE) ||
      (use<{ takeFromBank(owner: Being, amount: number): boolean }>('trade')?.takeFromBank(
        who,
        PRICE,
      ) ??
        who.bankBox.takeGold(PRICE));

    function offer(who: Being, sphynx: Being): void {
      if (!engine.era.atLeast('aos') || fortuneOf(who)) return;
      offerSheet().showThen(who, (answer) => {
        if (answer?.pressed !== 'answer') return;
        if (!answer.on('pay')) return who.tellCliloc(1061007); // You decide against having your fortune told.
        if (fortuneOf(who)) return;
        if (!pay(who)) return who.tellCliloc(1061006); // You haven't got the coin to make the proper donation to the Sphynx.  Your fortune has not been read.
        tell(who, sphynx);
      });
    }

    function menu(
      viewer: Being,
      target: Being,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (target.kind !== 'sphynx' || viewer.dead || !engine.era.atLeast('aos')) return [];
      // Not offered to one whose fortune is upon them (the menu's entry is greyed).
      if (fortuneOf(viewer)) return [];
      return [{ cliloc: 3006199, range: 8, run: () => offer(viewer, target) }]; // Ask about the future
    }

    // A fortune lasts a day, whether its bearer is in the game or not.
    onLogin((who) => {
      const fortune = fortuneOf(who);
      if (fortune) lay(who, fortune);
      else if (who.saved['sphynxFortune'] !== undefined) {
        who.save('sphynxFortune', undefined);
        lift(who);
        who.tellCliloc(1060859); // The effects of the Sphynx have worn off.
      }
    });
    every(60, () => {
      for (const who of shard.players()) {
        if (who.saved['sphynxFortune'] === undefined || fortuneOf(who)) continue;
        who.save('sphynxFortune', undefined);
        lift(who);
        who.tellCliloc(1060859); // The effects of the Sphynx have worn off.
      }
    });

    provide('sphynx', { fortuneOf, tell, offer, menu } satisfies Sphynx);
  },
  {
    about:
      "The Sphynx of Malas reads fortunes for gold: a day's more or less of a resistance, luck, Enhance Potions, Defense Chance or Mana Regeneration.",
    since: 'aos',
  },
);
