import { system, type Being } from '@uojs/server/scripting';
import { buffIcons } from '../../combat/_buff-icons.ts';
import {
  ML_QUESTERS,
  ML_QUESTS,
  kindKey,
  type ApprenticeObjective,
  type Message,
  type MlQuests,
} from '../../quests/_ml-quests.ts';

/**
 * New Haven's apprentices, from Mondain's Legacy on: the skill trainers'
 * quests that ask for a skill raised to 50 (an `apprentice` objective of the
 * quests in game/features/new-haven/quests.ts), and the faster learning that goes
 * with them.
 *
 * While such a quest is held and its skill is not yet there, the skill comes
 * faster in the quest's own area of the island (the content's regions of the
 * sort 'apprentice': the old town's ruins for the fighters, mages and
 * healers, the mountains for the miner, the library, the dojo, the smithy
 * and the tinker's workshop, the whole island for the tracker): each gain is
 * two to four tenths of a point where it would be one, never past the
 * skill's cap or the total. Coming into the area the apprentice is told so,
 * in the quest's own words, and shown the Accelerated Skillgain icon (the
 * Arcane Empowerment picture, "Skill: ..."); leaving it they are told that
 * too, and the icon is taken away, as it is once the skill is raised, the
 * quest is resigned or it is no longer held. One who accepts a quest within
 * its area is told at once.
 *
 * The objective is done once the skill's base reaches what it asks, as the
 * skill is next used or improves, and the quest then goes back to its trainer
 * for its reward as any quest does.
 *
 * Told as new-haven.entered and new-haven.left (an apprentice coming into
 * their quest's area and leaving it) and new-haven.apprenticed (the skill
 * raised); offered as "new-haven", with `status()` for the panel and the API.
 */

/** The icon of Accelerated Skillgain: the Arcane Empowerment picture, titled "Accelerated Skillgain", "Skill: ~1_val~". */
const TITLE = 1078511;
const SECONDARY = 1078512;

/** An apprentice objective someone holds, not yet done: its quest, its place in the quest's list, and what it asks. */
interface Held {
  key: string;
  index: number;
  objective: ApprenticeObjective;
}

/** What the system offers under "new-haven". */
export interface NewHaven {
  /** Who holds an apprentice quest not yet done, by serial: each quest's key, its skill, its area, and whether they are in it now. */
  apprentices(): {
    serial: number;
    name: string;
    quests: { key: string; skill: string; area?: string; inArea: boolean }[];
  }[];
  /** The areas where apprentices learn faster, by name, as the quests name them. */
  areas(): string[];
  /** For the panel and the API: which Haven the world has (by its era) and its map has, the trainers standing, and the apprentices. */
  status(): {
    era: boolean;
    map: 'old haven' | 'new haven';
    trainers: number;
    standing: number;
    areas: string[];
    apprentices: ReturnType<NewHaven['apprentices']>;
  };
}

export default system(
  'new-haven',
  ({ engine, shard, use, provide, adjust, every, after, onArrive, onLogin, onLogout }) => {
    const quests = (): MlQuests | undefined => use<MlQuests>('ml-quests');

    /** The apprentice objectives someone holds that are not yet done. */
    function held(who: Being): Held[] {
      if (!who.isPlayer) return [];
      const out: Held[] = [];
      for (const q of quests()?.held(who) ?? []) {
        if (q.completed || q.failed) continue;
        q.def.objectives.forEach((objective, index) => {
          if (objective.kind === 'apprentice' && !q.objectives[index]?.completed)
            out.push({ key: q.key, index, objective });
        });
      }
      return out;
    }

    const inArea = (who: Being, objective: ApprenticeObjective): boolean =>
      objective.area !== undefined &&
      engine
        .areasAt({ map: who.map, x: who.x, y: who.y, z: who.z })
        .some((area) => area.name === objective.area);

    const tell = (who: Being, message: Message | undefined): void => {
      if (typeof message === 'number') who.tellCliloc(message);
      else if (typeof message === 'string') who.tell(message);
    };

    /** The quests whose areas each apprentice is in, by serial; and those shown the icon by this system. */
    const inside = new Map<number, Set<string>>();
    const iconShown = new Set<number>();

    /** Done, where the skill has got there. True if it was. */
    function checkDone(who: Being, one: Held): boolean {
      if (who.baseSkill(one.objective.skill) < one.objective.cap) return false;
      quests()?.progress(who, one.key, one.index, 1);
      shard.emit('apprenticed', {
        ...engine.describe(who),
        quest: one.key,
        skill: one.objective.skill,
      });
      return true;
    }

    /** Brings someone's areas, words and icon up to date with where they stand and what they hold. */
    function sync(who: Being): void {
      if (!who.isPlayer) return;
      const mine = held(who).filter((one) => !checkDone(who, one));
      const was = inside.get(who.serial) ?? new Set<string>();
      const now = new Set<string>();
      let skill: string | undefined;
      for (const one of mine) {
        const about = {
          ...engine.describe(who),
          quest: one.key,
          skill: one.objective.skill,
          area: one.objective.area,
        };
        if (!inArea(who, one.objective)) {
          if (was.has(one.key)) {
            tell(who, one.objective.leave);
            shard.emit('left', about);
          }
          continue;
        }
        now.add(one.key);
        skill ??= one.objective.skill;
        if (!was.has(one.key)) {
          tell(who, one.objective.enter);
          shard.emit('entered', about);
        }
      }
      if (now.size > 0) inside.set(who.serial, now);
      else inside.delete(who.serial);
      const icons = buffIcons(who);
      if (skill !== undefined && !who.dead) {
        if (!iconShown.has(who.serial) || !icons?.shown(who, 'arcane empowerment')) {
          icons?.show(who, 'arcane empowerment', {
            title: TITLE,
            secondary: SECONDARY,
            args: [skill],
          });
          iconShown.add(who.serial);
        }
      } else if (iconShown.has(who.serial)) {
        icons?.hide(who, 'arcane empowerment');
        iconShown.delete(who.serial);
      }
    }

    /** Whether someone is learning a skill as an apprentice, in its area, now. */
    const quickened = (who: Being, skill: string): boolean =>
      held(who).some((one) => one.objective.skill === skill && inArea(who, one.objective));

    // A gain in the area is two to four tenths; and whether the skill has got there is asked as it is used and as it improves.
    adjust('skillGainAmount', (who, skill, tenths) => {
      if (!who.isPlayer) return tenths;
      const faster = quickened(who, skill);
      after(0, () => {
        if (!who.gone) sync(who);
      });
      return faster ? tenths * (2 + Math.floor(Math.random() * 3)) : tenths;
    });
    adjust('skillGain', (who, skill, chance) => {
      if (who.isPlayer)
        for (const one of held(who)) if (one.objective.skill === skill) checkDone(who, one);
      return chance;
    });

    onArrive((who) => {
      if (who.isPlayer && (inside.has(who.serial) || held(who).length > 0)) sync(who);
    });
    onLogin((who) => {
      inside.delete(who.serial);
      iconShown.delete(who.serial);
      sync(who);
    });
    onLogout((who) => {
      inside.delete(who.serial);
      iconShown.delete(who.serial);
    });
    // Accepting, resigning, dying and coming back, being moved: looked at again every two seconds.
    every(2, () => {
      for (const who of shard.players())
        if (inside.has(who.serial) || iconShown.has(who.serial) || held(who).length > 0) sync(who);
    });

    /** The quests' givers of New Haven: those whose quests are apprentice quests, or New Haven's craftsmen's. */
    const trainerKinds = (): Set<string> => {
      const keys = new Set(
        [...ML_QUESTS.values()]
          .filter((def) => def.objectives.some((o) => o.kind === 'apprentice'))
          .map((def) => def.key),
      );
      return new Set(
        [...ML_QUESTERS.entries()]
          .filter(([, def]) => def.quests.some((key) => keys.has(key)))
          .map(([kind]) => kind),
      );
    };
    const status: NewHaven = {
      status: () => {
        const kinds = trainerKinds();
        return {
          era: engine.era.atLeast('ml'),
          map: engine.haven,
          trainers: kinds.size,
          standing: engine.creatures().filter((c) => kinds.has(kindKey(c.kind))).length,
          areas: status.areas(),
          apprentices: status.apprentices(),
        };
      },
      apprentices: () =>
        shard
          .players()
          .map((who) => ({
            serial: who.serial,
            name: who.name,
            quests: held(who).map((one) => ({
              key: one.key,
              skill: one.objective.skill,
              ...(one.objective.area !== undefined ? { area: one.objective.area } : {}),
              inArea: inArea(who, one.objective),
            })),
          }))
          .filter((one) => one.quests.length > 0),
      areas: () => [
        ...new Set(
          [...ML_QUESTS.values()].flatMap((def) =>
            def.objectives.flatMap((o) => (o.kind === 'apprentice' && o.area ? [o.area] : [])),
          ),
        ),
      ],
    };
    provide('new-haven', status);
  },
  {
    about:
      "New Haven's apprentices: the skill trainers' quests to raise a skill to 50, faster in their areas of the island, with the Accelerated Skillgain icon.",
    since: 'ml',
  },
);
