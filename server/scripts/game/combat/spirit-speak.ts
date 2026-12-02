import { client, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * The dead and the living, and Spirit Speak.
 *
 * What a ghost says reaches the living as moans: each letter an "o" or an
 * "O", the spaces kept. The dead hear one another, staff hear everyone, and
 * so do those in contact with the netherworld. Creatures, being alive, hear
 * only the moans. From Age of Shadows on, a grandmaster of Spirit Speak
 * (a hundred points) within earshot makes the words plain to all who hear.
 * From Mondain's Legacy on, a ghost who is a grandmaster of Spirit Speak
 * speaks plainly to everyone.
 *
 * Before Age of Shadows, using Spirit Speak is a check from nothing to a
 * hundred: contact is made for a while (90 seconds for each 50 points, at
 * least 15), with a sound, and fades with word of it (502445). A failure
 * breaks any contact (502443). From Age of Shadows on it channels instead:
 * the speaker is held a moment, chants, and a second later heals from a body
 * within three tiles that has not been channelled or raised (1061287, the
 * body turning grey), or from their own spirit for ten mana (1061286): a
 * quarter of their skill and up to four more, if the attempt comes off
 * (their skill in a hundred). Being hurt meanwhile breaks it (500641), and
 * the skill may be used again at once.
 *
 * A failure ends the contact there and then, and each contact has its own
 * clock, so a later success is never cut short by an earlier one's timer,
 * nor the fading announced after it has already gone. Mondain's
 * Legacy's rule that a grandmaster ghost is always understood is not here.
 *
 * Offered as "spirit-speak".
 */

export interface SpiritSpeak {
  /** Whether someone hears the dead as they speak: staff, the dead, and those in contact with the netherworld. */
  hearsGhosts(who: Being): boolean;
  /** Before Age of Shadows: whether someone is in contact with the netherworld now. */
  inContact(who: Being): boolean;
  /** Before Age of Shadows: puts someone in contact with the netherworld for so many seconds, or (with 0) out of it. */
  contact(who: Being, seconds: number): void;
  /** From Age of Shadows on: begins channelling. False if they are already. */
  channel(who: Being): boolean;
  /** What someone's words are to those who hear them, if not as said. */
  garble(
    speaker: Being,
    hearers: readonly Being[],
    text: string,
  ): { text: string; understands(listener: Being): boolean } | undefined;
}

const SOUND = 0x24a;
/** The grey of a channelled body. */
const CHANNELLED_HUE = 0x835;

export default system(
  'spirit-speak',
  ({ engine, shard, provide, after, onHurt, onLogout }) => {
    /** Those in contact with the netherworld, and how to call the fading off. */
    const contacts = new Map<number, () => void>();
    /** Those channelling now, and how to call the healing off. */
    const channelling = new Map<number, () => void>();

    const hearsGhosts = (who: Being): boolean =>
      who.isStaff || who.dead || contacts.has(who.serial);

    function contact(who: Being, seconds: number): void {
      contacts.get(who.serial)?.();
      contacts.delete(who.serial);
      if (seconds <= 0) return;
      contacts.set(
        who.serial,
        after(seconds, () => {
          contacts.delete(who.serial);
          shard.being(who.serial)?.tellCliloc(502445); // You feel your contact with the neitherworld fading.
        }),
      );
    }

    function channel(who: Being): boolean {
      if (channelling.has(who.serial)) return false;
      if (!who.paralyzed) who.paralyze(1);
      who.animate(16, 7);
      for (const watcher of who.watchers()) watcher.tellCliloc(1062074, who); // Anh Mi Sah Ko
      who.sound(SOUND);
      channelling.set(
        who.serial,
        after(1, () => {
          channelling.delete(who.serial);
          const here = shard.being(who.serial);
          if (here && !here.dead) heal(here);
        }),
      );
      return true;
    }

    /** The channelling comes to its end: a body nearby, or their own mana, mends them if the attempt comes off. */
    function heal(who: Being): void {
      const body = engine
        .thingsNear(who, 3)
        .find(
          (thing: Thing) =>
            thing.graphic === client.corpse &&
            thing.data['channeled'] !== true &&
            thing.data['animated'] !== true,
        );
      const points = who.skill('Spirit Speak');
      const least = 1 + Math.trunc(points * 0.25);
      const mana = body ? 0 : 10;
      if (who.mana < mana) return who.tellCliloc(1061285); // You lack the mana required to use this skill.
      who.checkSkill('Spirit Speak', points / 120);
      if (Math.random() > points / 100) return who.tellCliloc(502443); // You fail your attempt at contacting the netherworld.
      if (body) {
        body.set('channeled', true);
        body.setHue(CHANNELLED_HUE);
      }
      who.setMana(who.mana - mana);
      who.tellCliloc(body ? 1061287 : 1061286); // You channel energy from a nearby corpse / your own spiritual energy to heal your wounds.
      who.heal(least + Math.floor(Math.random() * 5));
      who.effect(0x375a, { speed: 1, duration: 15 });
    }

    // From Age of Shadows on, a blow breaks the channelling.
    onHurt((who) => {
      const stop = channelling.get(who.serial);
      if (!stop) return;
      stop();
      channelling.delete(who.serial);
      if (who.isPlayer) who.tellCliloc(500641); // Your concentration is disturbed, thus ruining thy spell.
      who.effect(0x3735, { speed: 6, duration: 30 });
      who.sound(0x5c);
      who.waitBeforeSkill(0);
    });

    onLogout((who) => {
      contacts.get(who.serial)?.();
      contacts.delete(who.serial);
    });

    function garble(
      speaker: Being,
      hearers: readonly Being[],
      text: string,
    ): { text: string; understands(listener: Being): boolean } | undefined {
      if (!speaker.dead) return undefined;
      if (engine.era.atLeast('ml') && speaker.skill('Spirit Speak') >= 100) return undefined;
      if (
        engine.era.atLeast('aos') &&
        hearers.some((one) => !one.is(speaker) && one.skill('Spirit Speak') >= 100)
      )
        return undefined;
      const moans = [...text]
        .map((letter) => (letter === ' ' ? ' ' : Math.random() < 0.5 ? 'o' : 'O'))
        .join('');
      return { text: moans, understands: hearsGhosts };
    }

    provide('spirit-speak', {
      hearsGhosts,
      inContact: (who: Being) => contacts.has(who.serial),
      contact,
      channel,
      garble,
    } satisfies SpiritSpeak);
  },
  "The dead's words as moans to the living, and Spirit Speak: contact with the netherworld before Age of Shadows, channelling to heal from it on.",
);
