import { system, type Being } from '@uojs/server/scripting';
import { BUFF_ICONS, type BuffIconKind, type BuffIcons, type BuffKind } from './_buff-icons.ts';

/**
 * Buff and debuff icons, from Mondain's Legacy on: the pictures the client
 * draws by its status bar for what is on a player for now, a blessing or a
 * curse, a ward, a form, each with a title and a description, and for most
 * the seconds left counting down. What causes an effect shows its icon here
 * and takes it away when the effect ends; what they are is _buff-icons.ts.
 *
 * An icon that counts down is taken away when its time is up. Death takes
 * every icon away but those whose effect stays through it (Gift of Life,
 * and the protective spells that are on until cast again). Coming back
 * into the game, a player's client is sent again whatever is still on them.
 * Only a client of 5.0.2b or later draws them, and only from Mondain's
 * Legacy on are they sent.
 */
const ICON_NAMES = new Map<number, BuffKind>(
  (Object.entries(BUFF_ICONS) as [BuffKind, (typeof BUFF_ICONS)[BuffKind]][]).map(
    ([kind, info]) => [info.icon, kind],
  ),
);

export default system(
  'buff-icons',
  ({ engine, shard, provide, on, after, onDeath, onLogin }) => {
    /** What takes each timed icon away when its time is up, by player and icon: shown again, the old one is called off. */
    const timers = new Map<number, Map<number, () => void>>();

    const callOff = (who: Being, icon: number): void => {
      const mine = timers.get(who.serial);
      mine?.get(icon)?.();
      mine?.delete(icon);
      if (mine?.size === 0) timers.delete(who.serial);
    };

    /** Takes the icon away when its seconds are up, unless it is shown again or hidden first. */
    const expire = (who: Being, icon: number, seconds: number): void => {
      let mine = timers.get(who.serial);
      if (!mine) timers.set(who.serial, (mine = new Map()));
      const stop = after(seconds, () => {
        if (timers.get(who.serial)?.get(icon) !== stop) return;
        timers.get(who.serial)?.delete(icon);
        if (timers.get(who.serial)?.size === 0) timers.delete(who.serial);
        who.hideBuff(icon);
      });
      mine.set(icon, stop);
    };

    const icons: BuffIcons = {
      show(who, kind, options = {}) {
        if (!engine.era.atLeast('ml') || !who.isPlayer || who.gone) return;
        const info: BuffIconKind = BUFF_ICONS[kind];
        if (info.since && !engine.era.atLeast(info.since)) return;
        const seconds = Math.max(0, Math.ceil(options.seconds ?? 0));
        callOff(who, info.icon);
        who.showBuff(info.icon, {
          title: options.title ?? info.title,
          secondary: options.secondary ?? info.secondary,
          ...(seconds > 0 ? { seconds } : {}),
          ...(options.args && options.args.length > 0 ? { args: options.args.join('\t') } : {}),
        });
        // Taken away when the effect ends, to the moment; the client counts down whole seconds.
        if (seconds > 0) expire(who, info.icon, Math.max(0, options.seconds ?? 0));
      },
      hide(who, ...kinds) {
        for (const kind of kinds) {
          const { icon } = BUFF_ICONS[kind];
          callOff(who, icon);
          who.hideBuff(icon);
        }
      },
      shown: (who, kind) => who.buffs.some((shown) => shown.icon === BUFF_ICONS[kind].icon),
      nameOf: (icon) => ICON_NAMES.get(icon),
    };

    // Hidden, by skill or by spell, the hiding icon; seen again, it goes, and so does Invisibility's. A trance has its own.
    const named = (data: Record<string, unknown>): Being | undefined =>
      shard.being(Number(data['serial']));
    on('player.hidden', (data) => {
      const who = named(data);
      if (who?.hidden) icons.show(who, 'hiding');
    });
    on('player.revealed', (data) => {
      const who = named(data);
      if (who) icons.hide(who, 'hiding', 'invisibility');
    });
    on('player.meditation', (data) => {
      const who = named(data);
      if (!who) return;
      if (data['on'] === true && who.meditating) icons.show(who, 'active meditation');
      else icons.hide(who, 'active meditation');
    });

    // Death takes away every icon whose effect does not outlast it.
    onDeath((victim) => {
      for (const { icon } of victim.buffs) {
        const kind = ICON_NAMES.get(icon);
        if (kind && 'keep' in BUFF_ICONS[kind] && BUFF_ICONS[kind].keep) continue;
        callOff(victim, icon);
        victim.hideBuff(icon);
      }
    });

    // Back in the game, their client is told again what is on them, once it has been shown the world.
    onLogin(
      (player) =>
        void after(0, () => {
          if (!player.gone) player.showBuffsAgain();
        }),
    );

    // Read again, the icons still shown that count down are timed afresh. Of those that do not, what is plain on someone stays
    // (hidden, in a trance, a protective spell on, a criminal, a trade deal), and the rest go: what kept them was taken down
    // with the scripts (a form's workings among them, so its icon goes too).
    const stillSo: Partial<Record<BuffKind, (who: Being) => boolean>> = {
      criminal: (who) => who.criminal,
      'city trade deal': (who) => who.data['laid trade deal'] !== undefined,
      hiding: (who) => who.hidden,
      'active meditation': (who) => who.meditating,
      'reactive armor': (who) => who.resistMod('reactive armour') !== undefined,
      protection: (who) => who.resistMod('protection') !== undefined,
      'arch protection': (who) => who.resistMod('protection') !== undefined,
      'magic reflection': (who) => who.resistMod('magic reflection') !== undefined,
    };
    for (const who of shard.players())
      for (const shown of who.buffs) {
        const kind = ICON_NAMES.get(shown.icon);
        if (shown.seconds === undefined) {
          if (!kind || !stillSo[kind]?.(who)) who.hideBuff(shown.icon);
        } else if (shown.seconds <= 0) who.hideBuff(shown.icon);
        else expire(who, shown.icon, shown.seconds);
      }

    provide('buff-icons', icons);
  },
  "Mondain's Legacy's buff and debuff icons by the status bar: shown and taken away as effects begin and end, timed, ended by death unless the effect outlasts it, and sent again on coming back into the game.",
);
